import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Features from "./routes/[[lang]]/features.tsx"
import Pricing from "./routes/[[lang]]/pricing.tsx"
import Terms from "./routes/[[lang]]/terms.tsx"
import { languageMiddleware, pageMiddleware } from "./middleware.ts"
import { listSeparator, localePath, pathLanguage, segmentLanguage } from "./languages.ts"
import { handler as confirmPage } from "./routes/[[lang]]/subscribe/confirm.ts"
import {
  DEFAULT_LANGUAGE,
  isSiteLanguage,
  type Language,
  LANGUAGES,
  SITE_LANGUAGES,
  siteLanguage,
  sitePath,
} from "@domain/identity"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"
import { catalogPrice } from "./components/catalog.tsx"

const config: MpaConfig = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const site = config.webAppOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

/** A page component, typed for `App.route`. */
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** A page behind the language guard at the address shape `routes/[[lang]]/` gives it. */
const guarded = new App<State>()
  .get("{/:lang}?/pricing", languageMiddleware, (ctx) => ctx.text(`pricing`))
  .handler()

/** Real pages behind the website's middleware, `_app` and root layout, as in production. */
const pages = new App<State>()
  .use(pageMiddleware(config, () => Promise.reject(new Error(`no API`)), () => true))
  .appWrapper(view(AppWrapper))
  .layout("*", view(Layout))
  .route("{/:lang}?/features", { component: view(Features) })
  .route("{/:lang}?/pricing", { component: view(Pricing) })
  .route("{/:lang}?/terms", { component: view(Terms) })
  .handler()

/** The guard behind the website's middleware, with the home page at both its addresses. */
const routed = new App<State>()
  .use(pageMiddleware(config, () => Promise.reject(new Error(`no API`)), () => true))
  .get("/", (ctx) => ctx.text(`home`))
  .get("{/:lang}?/pricing", languageMiddleware, (ctx) => ctx.text(`pricing`))
  .post("{/:lang}?/pricing", languageMiddleware, (ctx) => ctx.text(`posted`))
  .get("/:lang", languageMiddleware, (ctx) => ctx.text(`home`))
  .handler()

async function get(app: typeof guarded, path: string) {
  const response = await app(new Request(`${site}${path}`), info)
  return {
    status: response.status,
    location: response.headers.get(`location`),
    html: await response.text(),
  }
}

describe("the language segment of an address (#276)", () => {
  it("serves each language at its own prefix and the default one without a prefix", () => {
    expect(segmentLanguage(undefined)).toEqual({ kind: `serve`, language: `en` })
    for (const language of SITE_LANGUAGES.filter((language) => language !== `en`)) {
      expect(segmentLanguage(language)).toEqual({ kind: `serve`, language })
    }
  })

  it("answers 200 for each language the website serves and 404 for every other one (#2757)", async () => {
    for (const language of LANGUAGES) {
      const { status } = await get(routed, localePath(language, `/pricing`))
      expect([language, status]).toEqual([language, SITE_LANGUAGES.includes(language) ? 200 : 404])
    }
  })

  it("redirects the default language's own prefix", () => {
    expect(segmentLanguage(`en`)).toEqual({ kind: `redirect` })
  })

  it("refuses anything that is not exactly a served language", () => {
    for (
      const segment of [
        ``,
        `xx`,
        `..`,
        `.`,
        `%2E%2E`,
        `de%2F..`,
        `de/..`,
        `__proto__`,
        `constructor`,
        `toString`,
        `PT-br`,
        `pt-br`,
        `DE`,
        `de `,
        `en-US`,
      ]
    ) {
      expect(segmentLanguage(segment), segment).toEqual({ kind: `missing` })
    }
  })

  it("reads a page's language and its path from the address alone", () => {
    // A prefix the website serves is read as a language; any other stays part of the path.
    expect(pathLanguage(`/de/pricing`)).toEqual(
      isSiteLanguage(`de`)
        ? { language: `de`, path: `/pricing` }
        : { language: `en`, path: `/de/pricing` },
    )
    expect(pathLanguage(`/pt-BR`)).toEqual(
      isSiteLanguage(`pt-BR`)
        ? { language: `pt-BR`, path: `/` }
        : { language: `en`, path: `/pt-BR` },
    )
    expect(pathLanguage(`/pricing`)).toEqual({ language: `en`, path: `/pricing` })
    expect(pathLanguage(`/PT-br/pricing`)).toEqual({ language: `en`, path: `/PT-br/pricing` })
    expect(pathLanguage(`/__proto__/pricing`)).toEqual({
      language: `en`,
      path: `/__proto__/pricing`,
    })
  })

  it("builds each language's address of a page, keeping a fragment on the home page", () => {
    expect(localePath(`en`, `/pricing`)).toBe(`/pricing`)
    expect(localePath(`de`, `/pricing`)).toBe(`/de/pricing`)
    expect(localePath(`ar`, `/`)).toBe(`/ar`)
    expect(localePath(`ru`, `/#status`)).toBe(`/ru#status`)
  })
})

describe("languageMiddleware", () => {
  it("lets the default language and every served language through", async () => {
    for (const language of SITE_LANGUAGES) {
      const { status } = await get(guarded, localePath(language, `/pricing`))
      expect(status, language).toBe(200)
    }
  })

  it("answers /en/… with a 301 to the address without the prefix, keeping the query", async () => {
    const { status, location } = await get(guarded, `/en/pricing?plan=team`)

    expect(status).toBe(301)
    expect(location).toBe(`/pricing?plan=team`)
  })

  it("answers 404 for an unknown or wrongly written language, and for an empty segment", async () => {
    for (
      const path of [
        `/xx/pricing`,
        `/PT-br/pricing`,
        `/__proto__/pricing`,
        `/constructor/pricing`,
        `/de%2F..%2Fadmin/pricing`,
        `/%2E%2E%2Fde/pricing`,
      ]
    ) {
      const { status } = await get(guarded, path)
      expect(status, path).toBe(404)
    }
  })

  it("serves //pricing as /pricing, since the server collapses repeated slashes before it routes", async () => {
    expect((await get(guarded, `//pricing`)).status).toBe(200)
    expect((await get(pages, `//pricing`)).html).toContain(
      `<link rel="canonical" href="${site}/pricing"`,
    )
  })

  it("serves /../pricing as /pricing, since the URL parser resolves the dot segment first", async () => {
    expect(new URL(`${site}/%2E%2E/pricing`).pathname).toBe(`/pricing`)
    expect((await get(guarded, `/%2E%2E/pricing`)).status).toBe(200)
  })
})

describe("an address that ends in a slash", () => {
  it("answers 301 to the address without the slash, keeping the query, and that address answers 200", async () => {
    const cases = [
      [`en`, `/pricing/`, `/pricing`],
      [`de`, `/de/pricing/?plan=team`, `/de/pricing?plan=team`],
      [`de`, `/de/`, `/de`],
    ] as const
    for (const [, path, target] of cases.filter(([language]) => isSiteLanguage(language))) {
      const { status, location } = await get(routed, path)
      expect(status, path).toBe(301)
      expect(location, path).toBe(target)
      expect((await get(routed, target)).status, target).toBe(200)
    }
  })

  it("keeps the redirect on this site when the address starts with two slashes", async () => {
    const { status, location } = await get(routed, `//evil.com/`)

    expect(status).toBe(301)
    expect(location).toBe(`/evil.com`)
  })

  it("leaves a POST alone, since a 301 would turn it into a GET", async () => {
    const post = new Request(`${site}/pricing/`, {
      method: `POST`,
      headers: { origin: site, "sec-fetch-site": `same-origin` },
    })

    const response = await routed(post, info)

    expect(response.status).not.toBe(403)
    expect(response.status).not.toBe(301)
  })
})

describe("a page's head in each language", () => {
  it("names the page's language and direction on <html>", async () => {
    const cases = [
      [`en`, `/pricing`, `ltr`],
      [`de`, `/de/pricing`, `ltr`],
      [`ar`, `/ar/pricing`, `rtl`],
    ] as const
    for (const [language, path, dir] of cases.filter(([language]) => isSiteLanguage(language))) {
      expect((await get(pages, path)).html).toContain(`<html lang="${language}" dir="${dir}"`)
    }
  })

  it("links every language version and x-default, and points the canonical at its own language", {
    ignore: !isSiteLanguage(`de`),
  }, async () => {
    const { html } = await get(pages, `/de/features`)

    if (SITE_LANGUAGES.length > 1) {
      for (const language of SITE_LANGUAGES) {
        expect(html).toContain(
          `<link rel="alternate" hreflang="${language}" href="${site}${
            localePath(language, `/features`)
          }"`,
        )
      }
      expect(html).toContain(`<link rel="alternate" hreflang="x-default" href="${site}/features"`)
    } else {
      expect(html).not.toContain(`rel="alternate" hreflang=`)
    }
    expect(html).toContain(`<link rel="canonical" href="${site}/de/features"`)
    expect(html).toContain(`<meta property="og:locale" content="de_DE"`)
  })

  it("names every other language by its full Open Graph locale (#1881)", async () => {
    const locales: Record<Language, string> = {
      en: `en_US`,
      ru: `ru_RU`,
      es: `es_ES`,
      de: `de_DE`,
      "pt-BR": `pt_BR`,
      ar: `ar_AR`,
      fr: `fr_FR`,
      ja: `ja_JP`,
      "zh-CN": `zh_CN`,
    }
    const cases = [[`en`, `/pricing`], [`de`, `/de/pricing`]] as const

    for (const [own, path] of cases.filter(([language]) => isSiteLanguage(language))) {
      const { html } = await get(pages, path)
      const named = [...html.matchAll(/<meta property="og:locale:alternate" content="([^"]+)"/g)]
        .map(([, locale]) => locale)

      expect(named.sort(), path).toEqual(
        SITE_LANGUAGES.filter((language) => language !== own).map((language) => locales[language])
          .sort(),
      )
    }
  })

  it("translates the title and description", { ignore: !isSiteLanguage(`de`) }, async () => {
    const { html } = await get(pages, `/de/pricing`)

    expect(html).toContain(
      `<title>Pursekin-Preise: Cloud 4\u00a0$ im Monat, selbst hosten gratis</title>`,
    )
    expect(html).toContain(
      `<meta name="description" content="Die Pursekin-Cloud kostet 4 $ im Monat oder 40 $ im Jahr pro Haushalt`,
    )
    expect(html).not.toContain(`Pursekin pricing`)
  })

  it("writes the prices as the page's language writes US dollars", async () => {
    const { html } = await get(pages, `/es/pricing`)
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, ``).trim()

    expect(h1).toBe(`4 US$ al mes para todo tu hogar`)
    expect(html).toContain(`o 40 US$ al año: 2 meses gratis`)
  })

  it("ends only a right-to-left catalog price with a left-to-right mark", () => {
    expect(catalogPrice(8000, `EUR`, `de`, { decimals: 0 })).toBe(`8.000 €`)
    expect(catalogPrice(8000, `EUR`, `ar`, { decimals: 0 })).toBe(`‏8,000 €‎`)
  })

  it("joins two phrases with the language's own comma", () => {
    expect(listSeparator(`ar`)).toBe(`، `)
    expect(listSeparator(`ja`)).toBe(`、`)
    expect(listSeparator(`zh-CN`)).toBe(`，`)
    expect(listSeparator(`en`)).toBe(`, `)
    expect(listSeparator(`de`)).toBe(`, `)
  })

  it("keeps a legal page English at a translated address, says so, and names no alternates", {
    ignore: !isSiteLanguage(`de`),
  }, async () => {
    const { status, html } = await get(pages, `/de/terms`)

    expect(status).toBe(200)
    expect(html).toContain(`<html lang="de" dir="ltr"`)
    expect(html).toContain(`Diese Seite gibt es nur auf Englisch.`)
    expect(html).toContain(`<link rel="canonical" href="${site}/terms"`)
    expect(html).not.toContain(`rel="alternate" hreflang=`)
  })
})

describe("the confirm page a mail links", () => {
  it("serves the confirm page a subscriber's mail links, whatever language they asked in (#1119)", async () => {
    const api = () => Promise.resolve(Response.json({ state: `confirm`, email: `a@example.com` }))
    const app = new App<State>()
      .use(pageMiddleware(config, api, () => true))
      .appWrapper(view(AppWrapper))
      .layout("*", view(Layout))
      .get("{/:lang}?/subscribe/confirm", languageMiddleware, confirmPage.GET!)
      .handler()

    for (const language of LANGUAGES) {
      // The address `libs/server/jobs/subscriber-mail.ts` puts in the mail.
      const path = `${sitePath(siteLanguage(language), ``)}/subscribe/confirm?list=news&token=t`
      const { status, html } = await get(app, path)

      expect(status, language).toBe(200)
      expect(html, language).toContain(
        `<html lang="${isSiteLanguage(language) ? language : DEFAULT_LANGUAGE}"`,
      )
    }
    expect((await get(app, `/de/subscribe/confirm?list=news&token=t`)).status)
      .toBe(isSiteLanguage(`de`) ? 200 : 404)
  })
})

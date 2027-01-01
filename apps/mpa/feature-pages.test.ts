import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Features from "./routes/[[lang]]/features.tsx"
import { FEATURE_NOT_FOUND, handler as feature } from "./routes/[[lang]]/features/[slug].tsx"
import {
  FEATURE_PAGES as KEYED_PAGES,
  type FeaturePage,
  featurePageIn,
  featurePageSections,
} from "./features-data.tsx"
import { type Feature, tiers } from "./feature-tiers.tsx"
import type { Site } from "./use-site.tsx"
import { isSiteLanguage, type Language, LANGUAGES } from "@domain/identity"
import { localePath, SITE_LANGUAGES, siteTranslator } from "./languages.ts"
import { pageMiddleware } from "./middleware.ts"
import type { State } from "./utils.ts"
import { siteEnglishText } from "@ui/newsletter/site-text.ts"
import { HISTORY_APPS } from "@ui/imports/history-import.tsx"

/** Per language, the words that point up or down the page ("see below"). */
const POINTS_UP_OR_DOWN: Record<Language, RegExp> = {
  en: /\b(above|below)\b/i,
  de: /(?<!\p{L})(oben|unten)(?!\p{L})/iu,
  es: /(?<!\p{L})(arriba|abajo)(?!\p{L})/iu,
  fr: /ci-dessus|ci-dessous|plus haut|plus bas/i,
  "pt-BR": /(?<!\p{L})(acima|abaixo)(?!\p{L})/iu,
  ru: /(?<!\p{L})(выше|ниже)(?!\p{L})/iu,
  ar: /أعلاه|أدناه/,
  ja: /上記|下記/,
  "zh-CN": /上文|下文|上述|如下/,
}

const english = siteEnglishText()
/** The feature pages in English. */
const FEATURE_PAGES = KEYED_PAGES.map((page) => featurePageIn(english, page))

const config = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
  billing: true,
}
const site = config.webAppOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

const handler = new App<State>()
  .use(
    pageMiddleware(config, () => Promise.reject(new Error("the page called the API")), () => true),
  )
  .appWrapper(view(AppWrapper))
  .layout("*", view(Layout))
  .route("{/:lang}?/features", { component: view(Features) })
  .get("{/:lang}?/features/:slug", feature.GET!)
  .handler()

async function get(path: string) {
  const response = await handler(new Request(`${site}${path}`), info)
  return {
    status: response.status,
    location: response.headers.get("location"),
    html: await response.text(),
  }
}

/** The width and height of a lossy WebP, the only kind `screenshots/capture.ts` writes. */
function webpSize(file: Uint8Array): { width: number; height: number } {
  const chunk = new TextDecoder().decode(file.subarray(12, 16))
  if (chunk !== `VP8 `) throw new Error(`expected a lossy WebP, found the chunk "${chunk}"`)
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
}

function jsonLdGraph(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
}

/** The sections a page draws: the ids of its `<section>`s, in order. */
function sectionIds(html: string): string[] {
  return [...html.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1])
}

/** The fragments the page's "On this page" list links to. */
function onThisPage(html: string): string[] {
  const nav = html.match(/<nav aria-label="On this page"[\s\S]*?<\/nav>/)?.[0] ?? ``
  return [...new Set([...nav.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]))]
}

describe("the feature pages", () => {
  it("every page has its screenshot's four files, at the height the page declares", async () => {
    for (const { slug, shot } of KEYED_PAGES) {
      for (const theme of [`light`, `dark`]) {
        for (const width of [780, 390]) {
          const url = new URL(`static/shots/${shot.name}-${theme}-${width}.webp`, import.meta.url)
          const size = webpSize(await Deno.readFile(url))
          expect({ slug, ...size }).toEqual({
            slug,
            width,
            height: Math.round(shot.height * width / 780),
          })
        }
      }
    }
  })

  it("every page draws its screenshot with words in the page's language", async () => {
    for (const language of SITE_LANGUAGES) {
      const prefix = language === `en` ? `` : `/${language}`
      const t = siteTranslator(language)
      for (const page of KEYED_PAGES) {
        const { html } = await get(`${prefix}/features/${page.slug}`)
        const article = html.slice(html.indexOf(`<article`))
        const header = article.slice(0, article.indexOf(`</header>`))
        expect(header).toContain(`src="/shots/${page.shot.name}-light-780.webp`)
        expect(header).toContain(`width="780" height="${page.shot.height}"`)
        expect(header).toContain(`alt="${t.t(page.shot.alt).replaceAll(`"`, `&quot;`)}"`)
        expect(header).toContain(t.t(page.shot.caption))
      }
    }
  })

  it("draws each feature page in its fixed order, with On this page listing exactly those sections", async () => {
    for (const page of FEATURE_PAGES) {
      const { status, html } = await get(`/features/${page.slug}`)

      expect(status, page.slug).toBe(200)
      const drawn = sectionIds(html).filter((id) =>
        [`what`, `how`, `limits`, `questions`].includes(id)
      )
      expect(onThisPage(html), page.slug).toEqual(drawn)
      expect(drawn[0], page.slug).toBe(`what`)
    }
  })

  it("draws each page's Not built yet items under Limits, each with its issue link when it has one", async () => {
    // `tiers` reads only the translator and the language.
    const features = tiers({ t: english, language: `en` } as Site).flatMap((tier) => tier.features)
    for (const page of FEATURE_PAGES) {
      const { html } = await get(`/features/${page.slug}`)
      const limits = html.match(/<section id="limits"[\s\S]*?<\/section>/)?.[0] ?? ``
      const notYet = features.find((feature) => feature.id === (page.feature ?? page.slug))!
        .notYet ?? []

      expect(onThisPage(html).includes(`limits`), page.slug).toBe(notYet.length > 0)
      expect(limits.match(/<li/g)?.length ?? 0, page.slug).toBe(notYet.length)
      const links = [
        ...limits.matchAll(
          /href="(https:\/\/github\.com\/spy4x\/(?:pursekin|seed)\/issues\/\d+)"/g,
        ),
      ].map((match) => match[1])
      expect(links, page.slug).toEqual(notYet.flatMap(({ issue }) => issue ? [issue] : []))
    }
  })

  it("links each page to the public demo's guest start, kept away from crawlers", async () => {
    for (const page of FEATURE_PAGES) {
      const { html } = await get(`/features/${page.slug}`)

      expect(html, page.slug).toMatch(
        /<a href="https:\/\/app\.example\.com\/try" rel="nofollow"[^>]*data-e2e="feature-page-demo"/,
      )
    }
  })

  it("invites to try a feature in the demo only where a demo guest can use it", async () => {
    // A guest uploads no file, invites nobody and hosts nothing.
    const lookOnly = [`households`, `telegram-bot`, `import`, `no-bank-login`, `self-hosting`]
    for (const page of FEATURE_PAGES) {
      const { html } = await get(`/features/${page.slug}`)
      const link = html.match(/data-e2e="feature-page-demo"[^>]*>([\s\S]*?)<\/a>/)?.[1]
        .replace(/<[^>]*>/g, ``).trim()

      expect(link, page.slug).toBe(
        lookOnly.includes(page.slug)
          ? `Look around the demo, no account needed`
          : `Try it in the demo, no account needed`,
      )
    }
  })

  it("sends the demo link to the demo's own host when one is set", async () => {
    const withDemo = new App<State>()
      .use(
        pageMiddleware(
          { ...config, demoOrigin: `https://demo.example.com` },
          () => Promise.reject(new Error("the page called the API")),
          () => true,
        ),
      )
      .appWrapper(view(AppWrapper))
      .layout("*", view(Layout))
      .get("{/:lang}?/features/:slug", feature.GET!)
      .handler()
    const html = await (await withDemo(new Request(`${site}/features/households`), info)).text()

    expect(html).toContain(`<a href="https://demo.example.com/try" rel="nofollow"`)
  })

  it("keeps each title under 60 characters with the site's name, and each description under 155, in every language", () => {
    for (const language of SITE_LANGUAGES) {
      for (const page of KEYED_PAGES.map((keys) => featurePageIn(siteTranslator(language), keys))) {
        const label = `${language} ${page.slug}`
        expect(`${page.title} · Pursekin`.length, `${label}: ${page.title}`).toBeLessThan(60)
        expect(page.description.length, `${label}: ${page.description}`).toBeLessThan(155)
      }
    }
    for (const page of FEATURE_PAGES) {
      expect(page.description, page.slug).not.toMatch(/\bfree\b/i)
    }
  })

  it("lists only the sections that have something to say", () => {
    const page = FEATURE_PAGES[0]
    const feature: Feature = {
      id: page.slug,
      nav: page.name,
      title: ``,
      lead: ``,
      facts: [`One fact`],
      code: { label: ``, href: `` },
    }
    const empty: FeaturePage = { ...page, how: [], questions: [] }

    expect(featurePageSections(english, empty, feature).map(({ id }) => id)).toEqual([`what`])
    expect(
      featurePageSections(english, page, { ...feature, notYet: [{ label: `X` }] })
        .map(({ id }) => id),
    ).toEqual([`what`, `how`, `limits`, `questions`])
  })

  it("answers /features/admin with a 404 in every language, as Pursekin has no admin page", async () => {
    for (const path of [`/features/admin`, `/de/features/admin`]) {
      expect((await get(path)).status, path).toBe(404)
    }
  })

  it("answers a slug that names a property every object has with a 404, not a crash", async () => {
    for (const slug of [`constructor`, `toString`, `__proto__`, `hasOwnProperty`]) {
      expect((await get(`/features/${slug}`)).status, slug).toBe(404)
    }
  })

  it("shows the day each page last changed, as its Last updated line", async () => {
    for (const page of FEATURE_PAGES) {
      const { html } = await get(`/features/${page.slug}`)
      const line = html.match(
        /data-e2e="feature-page-updated"[^>]*>\s*Last updated <time datetime="([^"]+)">([^<]+)<\/time>/,
      )

      expect(line?.[1], page.slug).toBe(page.updated)
      const shown = new Date(`${line?.[2]} UTC`)
      expect(shown.toISOString().slice(0, 10), `${page.slug}: ${line?.[2]}`).toBe(page.updated)
    }
  })

  it("keeps the code link's arrow on the line of the path's last part", async () => {
    for (const page of FEATURE_PAGES) {
      const { html } = await get(`/features/${page.slug}`)
      const link = html.match(/data-e2e="feature-page-code"[\s\S]*?<\/a>/)?.[0] ?? ``

      expect(link, page.slug).toMatch(/<span class="whitespace-nowrap">[^/<\s]+\/?<svg[^>]*>/)
    }
  })

  it("answers another language's address in that language, its language picker keeping the page", {
    ignore: !isSiteLanguage(`fr`),
  }, async () => {
    const { status, html } = await get(`/fr/features/households`)

    expect(status).toBe(200)
    expect(html).toMatch(/<html [^>]*lang="fr"/)
    // The language picker goes to the same page in German, not to /de/features.
    expect(html.includes(`<a href="/de/features/households" hreflang="de"`)).toBe(
      isSiteLanguage(`de`),
    )
  })

  it("keeps a French page's links to the other feature pages in French", {
    ignore: !isSiteLanguage(`fr`),
  }, async () => {
    const { html } = await get(`/fr/features/households`)
    const band = html.match(/id="other-features-title"[\s\S]*?data-e2e="feature-page-all"/)?.[0] ??
      ``
    const others = [...band.matchAll(/<a [^>]*href="([^"]*\/features\/[^"#]+)"/g)]
      .map((match) => match[1])

    expect(others.length).toBeGreaterThanOrEqual(3)
    for (const href of others) expect(href).toMatch(/^\/fr\/features\//)
  })

  it("offers the next three pages under Other features, and statement import first on the page about no bank login", async () => {
    for (const [index, page] of FEATURE_PAGES.entries()) {
      const next = [1, 2, 3].map((step) =>
        FEATURE_PAGES[(index + step) % FEATURE_PAGES.length].slug
      )
      const { html } = await get(`/features/${page.slug}`)
      const band =
        html.match(/id="other-features-title"[\s\S]*?data-e2e="feature-page-all"/)?.[0] ??
          ``
      const offered = [...band.matchAll(/<a [^>]*href="\/features\/([^"#]+)"/g)]
        .map((match) => match[1])

      expect([...new Set(offered)], page.slug).toEqual(
        page.slug === `no-bank-login` ? [`import`, ...next.slice(0, 2)] : next,
      )
    }
  })

  it("answers an unknown feature with a 404 that leads to every feature", async () => {
    const { status, html } = await get(`/features/not-a-feature`)

    expect(status).toBe(404)
    const text = html.replaceAll(`&#39;`, `'`)
    expect(text).toMatch(new RegExp(`<h1[^>]*>${english.t(FEATURE_NOT_FOUND.title)}</h1>`))
    expect(text).toContain(english.t(FEATURE_NOT_FOUND.description))
    expect(html).toMatch(/<a [^>]*href="\/features"[^>]*>[\s\S]*?See all features/)
    expect(html).toMatch(/<meta name="robots" content="noindex/)
  })

  const prefixes = [``, `/ru`, `/de`]
  for (const prefix of prefixes.filter((p) => p === `` || isSiteLanguage(p.slice(1)))) {
    it(`names one language prefix in the canonical address and language links of a missing feature at ${prefix}/features (#1475)`, async () => {
      const { status, html } = await get(`${prefix}/features/no-such-xyz`)

      expect(status).toBe(404)
      expect(html).toContain(`<link rel="canonical" href="${site}${prefix}/features/no-such-xyz"`)
      const languageLinks = [...html.matchAll(/<a [^>]*hreflang="([^"]+)"[^>]*>/g)]
      expect(languageLinks.length).toBeGreaterThan(0)
      for (const [link, language] of languageLinks) {
        const own = language === `en` ? `` : `/${language}`
        expect(link).toContain(`href="${own}/features/no-such-xyz"`)
      }
    })
  }

  it("describes each page as about Pursekin, with its trail and its visible questions", async () => {
    for (const page of FEATURE_PAGES) {
      const graph = jsonLdGraph((await get(`/features/${page.slug}`)).html)
      const types = graph.map((entity) => entity["@type"])

      expect(types, page.slug).toEqual(
        expect.arrayContaining([`WebPage`, `BreadcrumbList`, `FAQPage`]),
      )
      const webPage = graph.find((entity) => entity["@type"] === `WebPage`)!
      const software = graph.find((entity) =>
        [entity["@type"]].flat().includes(`SoftwareApplication`)
      )!
      expect(webPage.about, page.slug).toEqual({ "@id": software["@id"] })
      expect(software.name, page.slug).toBe(`Pursekin`)
      const trail = graph.find((entity) => entity["@type"] === `BreadcrumbList`) as {
        itemListElement: { name: string }[]
      }
      expect(trail.itemListElement.map(({ name }) => name), page.slug).toEqual(
        [`Pursekin`, `Features`, page.name],
      )
      const faq = graph.find((entity) => entity["@type"] === `FAQPage`) as {
        mainEntity: { name: string }[]
      }
      expect(faq.mainEntity.map(({ name }) => name)).toEqual(page.questions.map((q) => q.question))
    }
  })

  it("describes a translated page in its own language, with its trail in that language", {
    ignore: !isSiteLanguage(`de`),
  }, async () => {
    const german = siteTranslator(`de`)
    const graph = jsonLdGraph((await get(`/de/features/budgets`)).html)
    const webPage = graph.find((entity) => entity["@type"] === `WebPage`)!
    const trail = graph.find((entity) => entity["@type"] === `BreadcrumbList`) as {
      itemListElement: { name: string }[]
    }

    expect(webPage.inLanguage).toBe(`de`)
    expect(webPage.url).toBe(`${site}/de/features/budgets`)
    const names = trail.itemListElement.map(({ name }) => name)
    expect(names[1]).toBe(german.t(`SiteNav.features`))
    expect(names.at(-1)).toBe(german.t(`FeaturePageBudgets.name`))
    expect(names[1]).not.toBe(english.t(`SiteNav.features`))
  })

  it("starts every answer with Yes, No or Not yet in every language, in words that stand alone", () => {
    for (const page of FEATURE_PAGES) {
      expect(page.questions.length, page.slug).toBeGreaterThanOrEqual(3)
      expect(page.questions.length, page.slug).toBeLessThanOrEqual(5)
      for (const { answer } of [...page.questions, { answer: page.answer }]) {
        expect(answer, page.slug).not.toMatch(/\b(above|below|see)\b/i)
      }
    }
    // Chinese echoes the question's verb instead of a fixed yes or no.
    const openings: Record<Language, RegExp> = {
      en: /^(Yes|No|Not yet)\. /,
      ru: /^(Да|Нет|Пока нет)\. /,
      es: /^(Sí|No|Todavía no)\. /,
      de: /^(Ja|Nein|Noch nicht)\. /,
      "pt-BR": /^(Sim|Não|Ainda não)\. /,
      ar: /^(نعم|لا|ليس بعد)\. /,
      fr: /^(Oui|Non|Pas encore)\. /,
      ja: /^(はい|いいえ|まだです)。\S/,
      "zh-CN": /^(可以|不会|是的|不能|还不能|还没有|需要|不是|能|不用|会)。\S/,
    }
    for (const language of SITE_LANGUAGES) {
      for (const page of KEYED_PAGES.map((keys) => featurePageIn(siteTranslator(language), keys))) {
        for (const { answer } of [...page.questions, { answer: page.answer }]) {
          expect(answer, `${language} ${page.slug}`).toMatch(openings[language])
        }
      }
    }
  })

  it("ends the answer about bringing your history with the cloud's paid plan, which a self-hosted copy leaves out, in every language", () => {
    const page = KEYED_PAGES.find(({ slug }) => slug === `import`)!
    for (const language of SITE_LANGUAGES) {
      const [cloud, copy] = [true, false].map((billing) =>
        featurePageIn(siteTranslator(language), page, billing).questions
          .find(({ id }) => id === `faq-history`)!.answer
      )
      expect(cloud.startsWith(copy), language).toBe(true)
      const plan = cloud.slice(copy.length)
      expect(plan, language).toContain(`Pursekin`)
      expect(copy, language).not.toContain(plan.trim())
      for (const name of HISTORY_APPS) expect(copy, language).toContain(name)
    }
  })

  it("answers each /features question in words that stand alone, with no pointer up or down the page, in every language", async () => {
    expect(Object.keys(POINTS_UP_OR_DOWN).sort(), `a language has no words in the table`)
      .toEqual([...LANGUAGES].sort())
    for (const language of SITE_LANGUAGES) {
      const faq = jsonLdGraph((await get(localePath(language, `/features`))).html)
        .find((entity) => entity["@type"] === `FAQPage`) as {
          mainEntity: { name: string; acceptedAnswer: { text: string } }[]
        }

      expect(faq.mainEntity.length, language).toBeGreaterThan(0)
      for (const { name, acceptedAnswer } of faq.mainEntity) {
        expect(acceptedAnswer.text, `${language}: ${name}`).not.toMatch(
          POINTS_UP_OR_DOWN[language],
        )
      }
    }
  })

  it("names every bot command, /transfer included, on the Telegram bot page and its /features section, with transfers no longer under Limits (#348)", async () => {
    const page = (await get(`/features/telegram-bot`)).html
    const section = (await get(`/features`)).html
      .match(/<section id="telegram-bot"[\s\S]*?<\/section>/)?.[0] ?? ``
    const limits = page.match(/<section id="limits"[\s\S]*?<\/section>/)?.[0] ?? ``

    for (const command of [`/expense`, `/income`, `/transfer`, `/balance`, `/month`]) {
      expect(page, command).toContain(command)
      expect(section, command).toContain(command)
    }
    expect(limits).not.toMatch(/transfer/i)
    expect(section).not.toMatch(/Recording a transfer/)
  })

  it("lists the AI review on /features after repeating entries, with its not-yet item, in every language's words", async () => {
    const keys = [
      `FeatureAiReview.title`,
      `FeatureAiReview.lead`,
      `FeatureAiReview.fact1`,
      `FeatureAiReview.fact2`,
      `FeatureAiReview.fact3`,
      `FeatureAiReview.fact4`,
      `FeatureAiReview.notYetCloud`,
      `FeatureAiReview.code`,
    ] as const
    for (const language of SITE_LANGUAGES) {
      const t = siteTranslator(language)
      const { html } = await get(language === `en` ? `/features` : `/${language}/features`)
      const section = (html.match(/<section id="ai-review"[\s\S]*?<\/section>/)?.[0] ?? ``)
        .replaceAll(`&#39;`, `'`).replaceAll(`&quot;`, `"`)

      expect(html.indexOf(`<section id="ai-review"`), language).toBeGreaterThan(
        html.indexOf(`<section id="recurring"`),
      )
      expect(html.indexOf(`<section id="ai-review"`), language).toBeLessThan(
        html.indexOf(`<section id="multi-currency"`),
      )
      const link = html.match(/href="#ai-review"[^>]*>([\s\S]*?)<\/a>/)?.[1]
      expect(link, `${language} contents link`).toContain(t.t(`FeatureAiReview.nav`))
      for (const key of keys) {
        expect(section, `${language} ${key}`).toContain(t.t(key))
        if (language !== `en`) expect(t.t(key), `${language} ${key}`).not.toBe(english.t(key))
      }
    }
  })

  it("links every feature page from its section on /features, in the page's language", async () => {
    const cases = [[`/features`, ``], [`/de/features`, `/de`]] as const
    for (const [path, prefix] of cases.filter(([, p]) => p === `` || isSiteLanguage(p.slice(1)))) {
      const { html } = await get(path)

      for (const keys of KEYED_PAGES) {
        const section = html.match(
          new RegExp(`<section id="${keys.feature ?? keys.slug}"[\\s\\S]*?</section>`),
        )?.[0] ?? ``
        expect(section, `${path} ${keys.slug}`).toMatch(
          new RegExp(`<a href="${prefix}/features/${keys.slug}"[^>]*data-e2e="feature-more-link"`),
        )
      }
    }
  })

  it("plays the realtime and offline loops beside live sync and the shortcuts loop beside transactions on /features", async () => {
    const { html } = await get(`/features`)
    const loopsIn = (id: string) =>
      [...(html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))?.[0] ?? ``)
        .matchAll(/data-e2e="loop-([a-z]+)"/g)].map((match) => match[1])

    expect(loopsIn(`live-sync`)).toEqual([`realtime`, `offline`])
    expect(loopsIn(`transactions`)).toEqual([`shortcuts`])
    expect([...html.matchAll(/data-e2e="loop-/g)].length).toBe(3)
  })

  it("plays the realtime and offline loops on the live sync page, and no loop on any other feature page", async () => {
    for (const page of KEYED_PAGES) {
      const { html } = await get(`/features/${page.slug}`)
      const loops = [...html.matchAll(/data-e2e="loop-([a-z]+)"/g)].map((match) => match[1])

      expect(loops, page.slug).toEqual(page.slug === `live-sync` ? [`realtime`, `offline`] : [])
    }
  })
})

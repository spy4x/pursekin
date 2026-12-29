import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as hub } from "./routes/[[lang]]/alternatives/index.tsx"
import { handler as comparison } from "./routes/[[lang]]/alternatives/[slug].tsx"
import { handler as feature } from "./routes/[[lang]]/features/[slug].tsx"
import { planPrice } from "./household.ts"
import { alternativeIn, alternativePath, ALTERNATIVES_UPDATED, rivals } from "./alternatives.ts"
import { ALTERNATIVES as KEYED } from "./alternatives-data.ts"
import { featurePath } from "./features-data.tsx"
import { SITE_PAGES } from "./pages.ts"
import { SITE_LANGUAGES, siteTranslator } from "./languages.ts"
import { pageMiddleware } from "./middleware.ts"
import type { State } from "./utils.ts"
import { siteEnglishText } from "@ui/newsletter/site-text.ts"
import { importKindView } from "@ui/imports/import-kinds.ts"
import { HISTORY_APPS } from "@ui/imports/history-import.tsx"
import { findPlan, PRO_PLAN_ID } from "@domain/billing"

const english = siteEnglishText()
/** The comparisons in English. */
const ALTERNATIVES = KEYED.map((page) => alternativeIn(english, page))

const site = `https://www.example.com`
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The comparison pages behind the website's middleware, with the newsletter and billing on or off. */
function siteWith(newsletter: () => boolean, billing = true) {
  return new App<State>()
    .use(
      pageMiddleware(
        {
          apiUrl: "http://api:8000",
          webAppOrigin: site,
          apiOrigin: "https://app.example.com",
          billing,
        },
        () => Promise.resolve(Response.json({ ticket: "page-ticket" })),
        newsletter,
      ),
    )
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .get("{/:lang}?/alternatives", hub.GET!)
    .get("{/:lang}?/alternatives/:slug", comparison.GET!)
    .get("{/:lang}?/features/:slug", feature.GET!)
    .handler()
}
const handler = siteWith(() => true)
/** The same pages while the API takes no subscriptions. */
const withoutNewsletter = siteWith(() => false)
/** The same pages on a self-hosted copy that sells nothing. */
const withoutBilling = siteWith(() => true, false)

async function get(path: string, app = handler) {
  const response = await app(
    new Request(`${site}${path}`, { headers: { accept: "text/html" } }),
    info,
  )
  return { status: response.status, html: await response.text() }
}

/** The "Moving from …" section of a comparison page. */
function movingSection(html: string): string {
  return html.match(/<section id="moving"[\s\S]*?<\/section>/)?.[0] ?? ``
}

/** The opening tag of the link marked `data-e2e="<name>"`, if the page has one. */
function linkMarked(html: string, name: string): string | undefined {
  return html.match(new RegExp(`<a\\b[^>]*data-e2e="${name}"[^>]*>`))?.[0]
}

function jsonLdGraph(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .flatMap((match) => JSON.parse(match[1])["@graph"])
}

/** Text as the HTML escapes it, for a match against the page. */
function escaped(text: string): string {
  return text.replaceAll(`&`, `&amp;`).replaceAll(`'`, `&#39;`).replaceAll(`"`, `&quot;`)
}

describe("the comparison pages", () => {
  it("gives every row a source on each other tool's own https site, never on Pursekin's", () => {
    for (const page of KEYED) {
      for (const row of page.rows) {
        const label = `${page.slug}: ${row.capability}`
        // A page with one rival dates a row by one source in the table; a page with several gives
        // one per rival, in column order, under it.
        const sources = page.competitors ? row.sources : row.source && [row.source]
        expect(sources?.length, label).toBe(rivals(page).length)
        expect(page.competitors ? row.source : row.sources, label).toBeUndefined()
        for (const source of sources ?? []) {
          expect(source.label, label).toBeTruthy()
          const url = new URL(source.href)
          expect(url.protocol, label).toBe(`https:`)
          expect(url.hostname, label).not.toMatch(/(^|\.)pursekin\.com$/)
        }
      }
      for (const [tag, href] of Object.entries(page.betterLinks)) {
        expect(new URL(href).protocol, `${page.slug} ${tag}`).toBe(`https:`)
      }
    }
  })

  it("links each row's source to the site of the tool in that column", () => {
    /** The sites each tool owns: a domain with its subdomains, or a GitHub account. */
    const ownSites: Record<string, string[]> = {
      "Firefly III": [`firefly-iii.org`, `github.com/firefly-iii`],
      "Actual Budget": [`actualbudget.org`, `github.com/actualbudget`],
      "Sure": [`sure.am`, `github.com/we-promise`],
      "YNAB": [`ynab.com`],
      "Monarch Money": [`monarch.com`],
      "Copilot Money": [`copilot.money`],
      "Zenmoney": [`zenmoney.ru`],
      "CoinKeeper": [`coinkeeper.me`],
      "Spendee": [`spendee.com`],
    }
    /** The host of `href`, followed by the account on GitHub. */
    const siteOf = (href: string) => {
      const url = new URL(href)
      return url.hostname === `github.com`
        ? `github.com/${url.pathname.split(`/`)[1]}`
        : url.hostname
    }
    for (const page of KEYED) {
      for (const row of page.rows) {
        const sources = row.sources ?? (row.source ? [row.source] : [])
        rivals(page).forEach(({ name }, i) => {
          const label = `${page.slug}: ${row.capability}: ${name}`
          const site = siteOf(sources[i]?.href ?? ``)
          expect(ownSites[name], `${label} has no sites listed in this test`).toBeDefined()
          expect(
            ownSites[name].some((own) => site === own || site.endsWith(`.${own}`)),
            `${label} links to ${site}`,
          ).toBe(true)
        })
      }
    }
  })

  it("makes the demo the header's one filled button, followed by the note that it needs no account", async () => {
    const { html } = await get(`/alternatives/actual-budget`)
    const header = html.match(/<header class="flex min-w-0[\s\S]*?<\/header>/)?.[0] ?? ``
    const demo = linkMarked(header, `alternative-demo`)

    expect(demo).toContain(`href="https://app.example.com/try"`)
    expect(demo).toContain(`rel="nofollow"`)
    expect(demo).toContain(`bg-primary-fill`)
    expect(demo).toContain(`min-h-11`)
    expect(demo).toContain(`data-umami-event="try-demo"`)
    expect(demo).toContain(`data-umami-event-from="alternative-actual-budget"`)
    expect(header).toContain(english.t(`AudiencePage.demoNote`))
    // The site's own header has its sign-up button; the page's content has one filled button.
    const main = html.match(/<main[\s\S]*?<\/main>/)?.[0] ?? ``
    expect(main.match(/<a\b[^>]*bg-primary-fill[^>]*>/g)).toHaveLength(1)
  })

  it("offers sign-up in the app in the closing band, with the newsletter on or off", async () => {
    for (const app of [undefined, withoutNewsletter]) {
      const { status, html } = await get(`/alternatives/actual-budget`, app)
      const band = html.match(/<section[^>]*id="next-steps"[\s\S]*?<\/section>/)?.[0] ?? ``
      const link = linkMarked(band, `alternative-signup`)

      expect(status).toBe(200)
      expect(link).toContain(`href="https://app.example.com/sign-up"`)
      expect(link).toContain(`data-umami-event="sign-up"`)
      expect(link).toContain(`data-umami-event-from="alternative-actual-budget"`)
      expect(band.indexOf(`data-e2e="alternative-signup"`))
        .toBeLessThan(band.indexOf(`data-e2e="alternative-band-demo"`))
      expect(band).not.toContain(`#footer-news`)
    }
  })

  it("draws every row's source as a link in the table of a page with one other tool", async () => {
    for (const page of ALTERNATIVES.filter(({ competitors }) => !competitors)) {
      const { html } = await get(`/alternatives/${page.slug}`)
      const table = html.match(/<table[\s\S]*?<\/table>/)?.[0] ?? ``
      for (const row of page.rows) {
        expect(table, row.capability).toContain(`href="${row.source!.href}"`)
        expect(table, row.capability).toContain(escaped(row.source!.label))
      }
      expect(html, page.slug).not.toContain(`data-e2e="alternative-sources"`)
    }
  })

  it("lists under the table, for each row of a page with several other tools, a link to each one's source, in every language", async () => {
    const pages = KEYED.filter(({ competitors }) => competitors)
    expect(pages.map(({ slug }) => slug)).toEqual([`firefly-iii-vs-actual-budget-vs-sure`])
    for (const language of SITE_LANGUAGES) {
      for (const page of pages.map((keys) => alternativeIn(siteTranslator(language), keys))) {
        const { html } = await get(alternativePath(page.slug, language))
        const glance = html.match(/<section id="glance"[\s\S]*?<\/section>/)?.[0] ?? ``
        const table = glance.match(/<table[\s\S]*?<\/table>/)?.[0] ?? ``
        const list = glance.match(/data-e2e="alternative-sources"[\s\S]*?<\/dl>/)?.[0] ?? ``
        const items = [...list.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)]

        expect(glance.indexOf(`data-e2e="alternative-sources"`)).toBeGreaterThan(
          glance.indexOf(`</table>`),
        )
        expect(table, `${language}: the table links no source`).not.toContain(`<a `)
        expect(items.map(([, capability]) => capability), language).toEqual(
          page.rows.map(({ capability }) => escaped(capability)),
        )
        for (const [index, row] of page.rows.entries()) {
          const links = [...items[index][2].matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)]
          expect(links.map(([, href, text]) => [href, text]), `${language} ${row.capability}`)
            .toEqual(row.sources!.map(({ href, label }) => [href, escaped(label)]))
        }
      }
    }
  })

  it("titles the columns Pursekin, Firefly III, Actual Budget and Sure (the Maybe Finance fork)", async () => {
    const { html } = await get(`/alternatives/firefly-iii-vs-actual-budget-vs-sure`)
    const head = html.match(/<thead[\s\S]*?<\/thead>/)?.[0] ?? ``
    const columns = [...head.matchAll(/<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)]
      .map(([, cell]) => cell.match(/^<span[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? cell.trim())

    expect(columns).toEqual(
      [`Capability`, `Pursekin`, `Firefly III`, `Actual Budget`, `Sure (the Maybe Finance fork)`],
    )
  })

  it("names every other tool in the answer's first sentence, in every language", () => {
    for (const language of SITE_LANGUAGES) {
      for (const page of KEYED.map((keys) => alternativeIn(siteTranslator(language), keys))) {
        const first = page.answer.split(/(?<=[.。!?؟])\s*/)[0]
        for (const { name } of rivals(page)) {
          expect(first, `${language} ${page.slug}: ${page.answer}`).toContain(name)
        }
      }
    }
  })

  it("lists the hub and every comparison in the page list, dated by the day its rows were checked", () => {
    const listed = new Map(SITE_PAGES.map((page) => [page.path, page.updated]))

    expect(listed.get(`/alternatives`)).toBe(ALTERNATIVES_UPDATED)
    for (const page of KEYED) {
      expect(listed.get(`/alternatives/${page.slug}`), page.slug).toBe(page.checked)
    }
    expect(ALTERNATIVES_UPDATED).toBe(`2026-12-29`)
    expect(KEYED.map(({ checked }) => checked)).toEqual(
      [
        `2026-11-19`,
        `2026-11-19`,
        `2026-11-18`,
        `2026-12-20`,
        `2026-12-20`,
        `2026-12-20`,
        `2026-12-11`,
        `2026-12-11`,
        `2026-12-29`,
        `2026-12-20`,
      ],
    )
  })

  it("titles the hub and its heading for people searching for alternatives to YNAB and Monarch Money", async () => {
    const { html } = await get(`/alternatives`)

    expect(html).toContain(
      `<title>Open-source YNAB and Monarch Money alternatives · Pursekin</title>`,
    )
    expect(html).toMatch(
      /<h1[^>]*>\s*Open-source alternatives to YNAB, Monarch Money and more\s*<\/h1>/,
    )
  })

  it("lists YNAB, then Actual Budget, then Firefly III, then Monarch Money, then Copilot Money, then Maybe Finance, then Zenmoney, then CoinKeeper, then Spendee, then the three self-hosted tools on the hub", async () => {
    const { html } = await get(`/alternatives`)
    const list = html.match(/data-e2e="alternatives-list"[\s\S]*?<\/ul>/)?.[0] ?? ``

    expect([...list.matchAll(/href="\/alternatives\/([^"]+)"/g)].map((match) => match[1])).toEqual(
      [
        `ynab-multiple-currencies`,
        `actual-budget`,
        `firefly-iii`,
        `monarch-money-europe`,
        `copilot-money-android-europe`,
        `maybe-finance-alternative`,
        `zenmoney-alternative`,
        `coinkeeper-alternative`,
        `spendee`,
        `firefly-iii-vs-actual-budget-vs-sure`,
      ],
    )
  })

  it("quotes the cloud's yearly price from the plan catalog", () => {
    const plan = findPlan(PRO_PLAN_ID)!
    const price = planPrice(plan.yearlyAmount!, plan.currency, `en`)
    const wholePrice = new RegExp(`${price.replace(`$`, `\\$`)}(?![.,]?\\d)`)

    for (
      const key of [
        `AlternativeYnab.rowPriceNote`,
        `AlternativeYnab.costAnswer`,
        `AlternativeActual.costAnswer`,
        `AlternativeMonarch.rowPriceNote`,
        `AlternativeMonarch.costAnswer`,
        `AlternativeCopilot.rowPriceNote`,
        `AlternativeCopilot.costAnswer`,
        `AlternativeMaybe.costAnswer`,
        `AlternativeZenmoney.costAnswer`,
        `AlternativeCoinkeeper.costAnswer`,
        `AlternativeSpendee.rowPriceNote`,
        `AlternativeSpendee.costAnswer`,
        `AlternativeFireflyActualSure.costAnswer`,
      ]
    ) {
      expect(english.t(key), key).toContain(`${price} a year`)
      for (const language of SITE_LANGUAGES) {
        expect(siteTranslator(language).t(key), `${language} ${key}`).toMatch(wholePrice)
      }
    }
  })

  it("answers an unknown comparison, or a property every object has, with the feature pages' 404", async () => {
    for (
      const path of [`/alternatives/ynab-x`, `/de/alternatives/nope`, `/alternatives/constructor`]
    ) {
      const { status, html } = await get(path)
      expect(status, path).toBe(404)
      expect(html, path).toContain(`data-e2e="feature-page-missing"`)
    }
  })

  it("describes each page with exactly its visible questions, its trail and its checked date", async () => {
    for (const page of ALTERNATIVES) {
      const { html } = await get(`/alternatives/${page.slug}`)
      const graph = jsonLdGraph(html)
      const faq = graph.find((entity) => entity["@type"] === `FAQPage`) as {
        mainEntity: { name: string; acceptedAnswer: { text: string } }[]
      }
      const questions = html.match(/<section id="questions"[\s\S]*?<\/section>/)?.[0] ?? ``
      const visible = [...questions.matchAll(/<summary[^>]*>([\s\S]*?)<\/summary>/g)]
        .map((match) => match[1].replace(/<[^>]+>/g, ``).trim())

      expect(visible.length, page.slug).toBe(page.questions.length)
      expect(faq.mainEntity.map(({ name }) => escaped(name))).toEqual(visible)
      expect(faq.mainEntity.map(({ acceptedAnswer }) => acceptedAnswer.text))
        .toEqual(page.questions.map(({ answer }) => answer))
      const webPage = graph.find((entity) => entity["@type"] === `WebPage`)!
      expect(webPage.dateModified, page.slug).toBe(page.checked)
      const trail = graph.find((entity) => entity["@type"] === `BreadcrumbList`) as {
        itemListElement: { name: string }[]
      }
      expect(trail.itemListElement.map(({ name }) => name)).toEqual(
        [`Pursekin`, `Alternatives`, page.competitor],
      )
      expect(graph.map((entity) => entity["@type"])).not.toContain(`Review`)
      expect(html).not.toContain(`AggregateRating`)
    }
  })

  it("describes the hub as a collection that lists every comparison", async () => {
    const graph = jsonLdGraph((await get(`/de/alternatives`)).html)
    const collection = graph.find((entity) => entity["@type"] === `CollectionPage`)!
    const list = graph.find((entity) => entity["@type"] === `ItemList`) as {
      "@id": string
      itemListElement: { url: string }[]
    }

    expect(collection.mainEntity).toEqual({ "@id": list["@id"] })
    expect(collection.dateModified).toBe(ALTERNATIVES_UPDATED)
    expect(list.itemListElement.map(({ url }) => url)).toEqual(
      KEYED.map(({ slug }) => `${site}/de/alternatives/${slug}`),
    )
  })

  it("lists each comparison on the hub with its title as a link and its checked date", async () => {
    const { status, html } = await get(`/alternatives`)

    expect(status).toBe(200)
    for (const page of ALTERNATIVES) {
      expect(html).toMatch(
        new RegExp(`<a href="/alternatives/${page.slug}"[^>]*>${escaped(page.title)}</a>`),
      )
      expect(html).toContain(`<time datetime="${page.checked}">`)
    }
  })

  it("keeps each title under 60 characters with the site's name, and each description under 155, in every language", () => {
    for (const language of SITE_LANGUAGES) {
      const t = siteTranslator(language)
      const hub = {
        slug: `hub`,
        title: t.t(`Alternatives.title`),
        description: t.t(`Alternatives.description`),
      }
      for (const page of [hub, ...KEYED.map((keys) => alternativeIn(t, keys))]) {
        const label = `${language} ${page.slug}`
        const title = page.title.includes(`Pursekin`) ? page.title : `${page.title} · Pursekin`
        expect(title.length, `${label}: ${title}`).toBeLessThan(60)
        expect(page.description.length, `${label}: ${page.description}`).toBeLessThan(155)
      }
    }
  })

  it("claims statement import for Pursekin only once the app has a screen for it", () => {
    const rows = KEYED.flatMap((page) => page.rows)
    const screen = importKindView(`bank-statement`, { notes: true })
    for (
      const key of [
        `AlternativeFirefly.rowImport`,
        `AlternativeActual.rowImport`,
        `AlternativeFireflyActualSure.rowImport`,
      ]
    ) {
      const row = rows.find((row) => row.capability === key)
      expect(row?.values[0], key).toBe(screen === null ? `no` : `yes`)
    }
  })

  it("marks Pursekin's investments row partial with a note, and never says it has no investment tracking", () => {
    const rows = KEYED.flatMap((page) => page.rows).filter(({ capability }) =>
      capability.endsWith(`.rowInvestments`)
    )
    expect(rows.length).toBe(3)
    for (const row of rows) {
      expect(row.values[0], row.capability).toBe(`partial`)
      expect(row.note, row.capability).toBeDefined()
    }
    for (const page of ALTERNATIVES) {
      expect(JSON.stringify(page), page.slug).not.toMatch(/no investment tracking/i)
      expect(JSON.stringify(page), page.slug).not.toMatch(/not in the accounts total/i)
    }
  })

  it("never says statement import is missing once the app has a screen for it", () => {
    const screen = importKindView(`bank-statement`, { notes: true })
    for (const page of ALTERNATIVES) {
      if (screen !== null) expect(page.fit, page.slug).not.toMatch(/import/i)
    }
  })

  it("links the moving paragraph to the history import only for an app the import reads, in every language", async () => {
    for (const language of SITE_LANGUAGES) {
      for (const page of ALTERNATIVES) {
        const label = `${language} ${page.slug}`
        const { html } = await get(alternativePath(page.slug, language))
        const moving = movingSection(html)
        // The guide is written in English only, so the other languages open their own import page.
        const target = language === `en`
          ? `/docs/import-from-another-app#which-file-to-export`
          : `${featurePath(`import`, language)}#faq-history`
        const link = `href="${target}"`
        const importable = ({ name }: { name: string }) => HISTORY_APPS.includes(name)

        expect(moving, label).not.toBe(``)
        if (rivals(page).some(importable)) expect(moving, label).toContain(link)
        else expect(moving, label).not.toContain(link)
        // On a page with several tools, no sentence about one the import cannot read links to it.
        const sentences = moving.split(/(?<=[.。!?؟])\s*/)
        for (const { name } of rivals(page).filter((rival) => !importable(rival))) {
          for (const sentence of sentences.filter((sentence) => sentence.includes(name))) {
            expect(sentence, `${label} ${name}`).not.toContain(link)
          }
        }
      }
    }
  })

  it("says plainly on the three-tool page that a Sure history cannot be imported yet", () => {
    expect(HISTORY_APPS).not.toContain(`Sure`)
    expect(english.t(`AlternativeFireflyActualSure.moving`)).toContain(
      `Pursekin cannot import a Sure export yet`,
    )
  })

  it("says plainly on the Maybe Finance page that neither a Maybe nor a Sure history can be imported yet", () => {
    expect(HISTORY_APPS).not.toContain(`Maybe Finance`)
    expect(HISTORY_APPS).not.toContain(`Sure`)
    expect(english.t(`AlternativeMaybe.moving`)).toContain(
      `Pursekin cannot import a Maybe Finance or Sure export yet`,
    )
  })

  it("says plainly on the CoinKeeper page that a CoinKeeper history cannot be imported yet", () => {
    expect(HISTORY_APPS).not.toContain(`CoinKeeper`)
    expect(english.t(`AlternativeCoinkeeper.moving`)).toContain(
      `Pursekin cannot import a CoinKeeper export yet`,
    )
  })

  it("says on the Zenmoney page that Zenmoney's free plan syncs banks, citing its AI page", () => {
    const page = ALTERNATIVES.find(({ slug }) => slug === `zenmoney-alternative`)
    const row = page?.rows.find(({ note }) => note?.includes(`banks`))
    expect(row?.source?.href).toBe(`https://zenmoney.ru/ai/`)
    expect(row?.note).toContain(`on its free plan`)
  })

  it("answers “Zenmoney or CoinKeeper?” on both the Zenmoney and the CoinKeeper page, in every language", () => {
    for (const slug of [`zenmoney-alternative`, `coinkeeper-alternative`]) {
      const keys = KEYED.find((page) => page.slug === slug)
      expect(keys, slug).toBeDefined()
      for (const language of SITE_LANGUAGES) {
        const page = alternativeIn(siteTranslator(language), keys!)
        const versus = page.questions.find(({ id }) => id === `faq-zenmoney-or-coinkeeper`)
        expect(versus?.question, `${language} ${slug}`).toContain(`CoinKeeper`)
        expect(versus?.answer, `${language} ${slug}`).toContain(`CoinKeeper`)
        if (language === `ru`) expect(versus?.question).toBe(`Дзен-мани или CoinKeeper?`)
      }
    }
  })

  it("says on the Spendee page, in every language, that Spendee Premium costs less a year than Pursekin's cloud", () => {
    const plan = findPlan(PRO_PLAN_ID)!
    expect(plan.yearlyAmount).toBeGreaterThan(3599)
    expect(english.t(`AlternativeSpendee.costAnswer`)).toContain(`more than Spendee Premium`)
    expect(english.t(`AlternativeSpendee.rowPriceNote`)).toContain(`Spendee costs less`)
    for (const language of SITE_LANGUAGES) {
      const t = siteTranslator(language)
      for (const key of [`rowPriceNote`, `costAnswer`, `costAnswerSelfHosted`, `better`]) {
        expect(t.t(`AlternativeSpendee.${key}`), `${language} ${key}`).toMatch(/\$35[.,]99/)
      }
      for (
        const key of [
          `rowPriceNote`,
          `rowPriceNoteSelfHosted`,
          `costAnswer`,
          `costAnswerSelfHosted`,
        ]
      ) {
        expect(t.t(`AlternativeSpendee.${key}`), `${language} ${key}`).toMatch(/\$27[.,]99/)
      }
    }
  })

  it("gives the move as steps on the Spendee page only, in order between the plan and the end, in every language", async () => {
    for (const language of SITE_LANGUAGES) {
      const t = siteTranslator(language)
      for (const { slug } of KEYED) {
        const label = `${language} ${slug}`
        const moving = movingSection((await get(alternativePath(slug, language))).html)
        const steps = [...moving.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map(([, title]) => title)
        if (slug !== `spendee`) {
          expect(moving, label).not.toContain(`<ol`)
          expect(steps, label).toEqual([])
          continue
        }
        expect(steps, label).toEqual(
          [`stepExport`, `stepImport`, `stepBalances`, `stepClose`].map((key) =>
            t.t(`AlternativeSpendee.${key}`)
          ),
        )
        const items = moving.match(/<li[\s\S]*?<\/li>/g) ?? []
        for (
          const [index, key] of [`stepExport`, `stepImport`, `stepBalances`, `stepClose`].entries()
        ) {
          const text = t.t(`AlternativeSpendee.${key}Text`)
          expect(items[index], `${label} ${key}`).toContain(text.split(`<`)[0].slice(0, 40))
        }
        const plan = moving.indexOf(`data-e2e="alternative-import-plan"`)
        expect(plan, label).toBeGreaterThan(moving.indexOf(`disconnect-bank-account`))
        expect(moving.indexOf(`<ol`), label).toBeGreaterThan(plan)
        const importStep = moving.match(/<li[\s\S]*?<\/li>/g)?.[1]
        expect(importStep, label).toContain(
          language === `en`
            ? `href="/docs/import-from-another-app#which-file-to-export"`
            : `href="${featurePath(`import`, language)}#faq-history"`,
        )
      }
    }
  })

  it("says that the import needs a paid plan on the cloud only where the app can be imported, and never with billing off", async () => {
    for (const language of SITE_LANGUAGES) {
      const sentence = siteTranslator(language).t(`Alternative.importPlan`)
      for (const page of ALTERNATIVES) {
        const label = `${language} ${page.slug}`
        const address = alternativePath(page.slug, language)
        const importable = rivals(page).some(({ name }) => HISTORY_APPS.includes(name))
        const cloud = movingSection((await get(address)).html)
        expect(cloud.includes(sentence), label).toBe(importable)
        const copy = movingSection((await get(address, withoutBilling)).html)
        expect(copy, label).not.toBe(``)
        expect(copy, label).not.toContain(sentence)
      }
    }
  })

  it("names what a Spendee export leaves behind: old entries on the free plan, labels, budgets and starting balances", () => {
    const moving = [`stepExportText`, `stepBalancesText`]
      .map((key) => english.t(`AlternativeSpendee.${key}`)).join(` `)
    for (const lost of [`365 days`, `Labels`, `budgets`, `starting balances`]) {
      expect(moving).toContain(lost)
    }
    for (const language of SITE_LANGUAGES) {
      expect(siteTranslator(language).t(`AlternativeSpendee.stepExportText`), language)
        .toContain(`365`)
    }
  })

  it("links Spendee's help for the export period and for what removing a bank connection deletes, in every language", async () => {
    expect(english.t(`AlternativeSpendee.stepExportText`)).toContain(
      `Last 365 days, or All History if you pay Spendee`,
    )
    for (const language of SITE_LANGUAGES) {
      const { html } = await get(alternativePath(`spendee`, language))
      const moving = movingSection(html)
      for (const page of [`export-data`, `disconnect-bank-account`]) {
        expect(moving, language).toContain(`href="https://www.spendee.com/help/${page}/"`)
      }
    }
  })

  it("marks Pursekin without on the Spendee page for each thing only Spendee has", () => {
    const page = KEYED.find(({ slug }) => slug === `spendee`)
    const without = page?.rows.filter(({ values }) => values[0] === `no` && values[1] === `yes`)
    expect(without?.map(({ capability }) => english.t(capability))).toEqual([
      `Automatic bank sync`,
      `Apps in the App Store and Google Play`,
      `Fills in a transaction from a photo of the receipt`,
      `Lets you choose which accounts to share`,
    ])
  })

  it("links each feature page to the first comparison on the hub that names it, in the page's language", async () => {
    const expected = {
      "multi-currency": { slug: `ynab-multiple-currencies`, competitor: `YNAB` },
      "live-sync": { slug: `ynab-multiple-currencies`, competitor: `YNAB` },
      "self-hosting": { slug: `actual-budget`, competitor: `Actual Budget` },
      households: { slug: `firefly-iii`, competitor: `Firefly III` },
    }

    expect(Object.keys(expected).sort()).toEqual(
      [...new Set(KEYED.flatMap((p) => p.features))].sort(),
    )
    for (const [feature, { slug, competitor }] of Object.entries(expected)) {
      const { html } = await get(`/fr/features/${feature}`)
      const line = html.match(/data-e2e="feature-page-comparison"[\s\S]*?<\/p>/)?.[0] ?? ``
      expect(line, feature).toContain(`href="/fr/alternatives/${slug}"`)
      expect(line, feature).toContain(competitor)
    }
    const { html } = await get(`/features/transfers`)
    expect(html).not.toContain(`data-e2e="feature-page-comparison"`)
  })
})

/**
 * The website of a self-hosted copy, where billing is off, sells nothing. The pages come from its
 * own sitemap, so a new page is checked without a change here.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { PAID_PLANS, periodsOf, priceOf, PRODUCTS } from "@domain/billing"
import { App } from "@spy4x/preact-server"
import { localePath, SITE_LANGUAGES, siteTranslator } from "./languages.ts"
import { pageMiddleware } from "./middleware.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import About, { handler as about } from "./routes/[[lang]]/about.tsx"
import { handler as alternativesHub } from "./routes/[[lang]]/alternatives/index.tsx"
import { handler as alternativePage } from "./routes/[[lang]]/alternatives/[slug].tsx"
import { handler as changelog } from "./routes/[[lang]]/changelog.tsx"
import Contact, { handler as contact } from "./routes/[[lang]]/contact.tsx"
import ApiDocs, { handler as apiDocs } from "./routes/[[lang]]/docs/api.tsx"
import DocsIndex from "./routes/[[lang]]/docs/index.tsx"
import { handler as doc } from "./routes/[[lang]]/docs/[slug].tsx"
import Features from "./routes/[[lang]]/features.tsx"
import { handler as featurePage } from "./routes/[[lang]]/features/[slug].tsx"
import { handler as audiencePage } from "./routes/[[lang]]/for/[slug].tsx"
import Pricing, { handler as pricing } from "./routes/[[lang]]/pricing.tsx"
import Privacy from "./routes/[[lang]]/privacy.tsx"
import Security, { handler as security } from "./routes/[[lang]]/security.tsx"
import { handler as subscribe } from "./routes/[[lang]]/subscribe/index.ts"
import Terms, { handler as terms } from "./routes/[[lang]]/terms.tsx"
import Home from "./routes/index.tsx"
import { handler as llmsFull } from "./routes/llms-full.txt.ts"
import { handler as llms } from "./routes/llms.txt.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import { PERSON_JSON_LD } from "./site.tsx"
import type { State } from "./utils.ts"

const SITE = `https://www.example.com`

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The website of a self-hosted copy; with `billing`, the cloud's. */
function website(billing = false) {
  const config = {
    apiUrl: `http://api:8000`,
    webAppOrigin: SITE,
    apiOrigin: `https://app.example.com`,
    billing,
  }
  const api = () => Promise.resolve(Response.json({ ticket: `page-ticket` }))
  const app = new App<State>()
    .use(pageMiddleware(config, api, () => true))
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .route(`/`, { component: view(Home) })
    .route(`{/:lang}?/features`, { component: view(Features) })
    .get(`{/:lang}?/features/:slug`, featurePage.GET!)
    .get(`{/:lang}?/for/:slug`, audiencePage.GET!)
    .get(`{/:lang}?/alternatives`, alternativesHub.GET!)
    .get(`{/:lang}?/alternatives/:slug`, alternativePage.GET!)
    .route(`{/:lang}?/pricing`, { component: view(Pricing), handler: pricing })
    .route(`{/:lang}?/about`, { component: view(About), handler: about })
    .route(`{/:lang}?/security`, { component: view(Security), handler: security })
    .route(`{/:lang}?/contact`, { component: view(Contact), handler: contact })
    .route(`{/:lang}?/privacy`, { component: view(Privacy) })
    .route(`{/:lang}?/terms`, { component: view(Terms), handler: terms })
    .route(`{/:lang}?/docs/api`, { component: view(ApiDocs), handler: apiDocs })
    .route(`{/:lang}?/docs`, { component: view(DocsIndex) })
    .get(`{/:lang}?/docs/:slug`, doc.GET!)
    .get(`{/:lang}?/changelog`, changelog.GET!)
    .get(`{/:lang}?/subscribe`, subscribe.GET!)
    .get(`/llms.txt`, llms.GET!)
    .get(`/llms-full.txt`, llmsFull.GET!)
    .get(`/sitemap.xml`, sitemap.GET!)
    .route(`/:lang`, { component: view(Home) })
    .handler()
  const info = {
    remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
    completed: Promise.resolve(),
  } as Deno.ServeHandlerInfo<Deno.NetAddr>
  return (path: string) =>
    app(new Request(`${SITE}${path}`, { headers: { accept: `text/html` } }), info)
}

/** Every amount Pursekin charges, in whole dollars. */
const PRICES = [
  ...PAID_PLANS.flatMap((plan) => periodsOf(plan).map((period) => priceOf(plan, period)!)),
  ...PRODUCTS.map(({ amount }) => amount),
].map((cents) => cents / 100)

/** One of {@link PRICES} next to its dollar sign, on the side the page's language puts it. */
const PRICE = new RegExp(
  `\\$\\s?(?:${PRICES.join(`|`)})(?![\\d,]|\\.\\d)|(?<![\\d.,])(?:${
    PRICES.join(`|`)
  })\\s?(?:US)?\\$`,
)

/** What only the cloud offers, in each language: the refund, paying once, the plan by its name. */
const OFFER: Record<(typeof SITE_LANGUAGES)[number], RegExp> = {
  en: /money[-‑]back|lifetime plan|founding|pay once|Household plan/i,
  ru: /возврат денег|тариф навсегда|заплатить один раз|тариф Household/i,
  de: /Geld[-‑]zurück|Lifetime|einmalig zahlen|Tarif Household/i,
  fr: /remboursé|paiement à vie|payer une seule fois|forfait Household/i,
  es: /garantía de reembolso|pago de por vida|paga una sola vez|plan Household/i,
  "pt-BR": /garantia de reembolso|vitalício|pague uma única vez|plano Household/i,
  ar: /ضمان استرداد|لخطة مدى الحياة|ادفع مرة واحدة|خطة Household/,
  ja: /返金保証|買い切り(?:プラン|も選べます)|Household プラン/,
  "zh-CN": /无理由退款|终身套餐|一次性付款|Household 套餐/,
}

/** The cloud's plan, its Billing tab and the refund of a payment; a refunded purchase is neither. */
const CLOUD_PLAN =
  /\bplans?\b|Billing(?:\*\*|<\/strong>)? tab|the refund\b|payment back|money[- ]back/i

/** `body` as it is read: entities and the invisible marks of right-to-left text taken out. */
const readable = (body: string) =>
  body.replaceAll(/[\u2066-\u2069\u200e\u200f]/g, ``).replaceAll(`&#36;`, `$`)
    .replaceAll(/&nbsp;|\u00a0|\u202f/g, ` `)

/** A link to `path` on this website or on Pursekin's own; other tools have a `/pricing` too. */
const linkTo = (path: string) =>
  new RegExp(`(?:["(]|(?:example|pursekin)\\.com)(?:/[a-zA-Z-]{2,5})?${path}(?=["#?)\\s<]|$)`)

/** What `body` offers for money, each find with the words around it. */
function offersIn(body: string): string[] {
  const text = readable(body)
  return [
    PRICE,
    ...Object.values(OFFER),
    linkTo(`/pricing`),
    linkTo(`/sign-up`),
    linkTo(`/terms`),
  ].flatMap((pattern) => {
    const at = text.search(pattern)
    return at < 0 ? [] : [text.slice(Math.max(0, at - 60), at + 60)]
  })
}

/** The cloud by its name, in each language. */
const CLOUD: Record<(typeof SITE_LANGUAGES)[number], RegExp> = {
  en: /\bcloud\b/i,
  ru: /облак|облач/i,
  de: /\bCloud\b/i,
  fr: /\bcloud\b/i,
  es: /\bnube\b|\bcloud\b/i,
  "pt-BR": /\bnuvem\b|\bcloud\b/i,
  ar: /سحاب|\bcloud\b/i,
  ja: /クラウド|\bcloud\b/i,
  "zh-CN": /云|\bcloud\b/i,
}

/** Every address of the copy's sitemap. */
async function sitemapOf(get: ReturnType<typeof website>): Promise<string[]> {
  return [...(await (await get(`/sitemap.xml`)).text()).matchAll(/<loc>(.*?)<\/loc>/g)]
    .map(([, address]) => new URL(address).pathname)
}

describe(`the website of a self-hosted copy, with billing off`, () => {
  it(`names no NeatSoft but as the author's employer, and speaks of no cloud`, async () => {
    const get = website()
    const sitemap = await sitemapOf(get)
    const guides = sitemap.filter((path) => path.startsWith(`/docs/`) && path !== `/docs/api`)
    const pages = [
      ...sitemap,
      ...SITE_LANGUAGES.flatMap((language) => guides.map((path) => localePath(language, path))),
      ...guides.map((path) => `${path}.md`),
      `/llms.txt`,
      `/llms-full.txt`,
    ]
    const missing = SITE_LANGUAGES.flatMap((language) =>
      [`/pricing`, `/docs/nope`, `/nope/nope`].map((path) => localePath(language, path))
    )
    // The author's structured data says where he works, which is true on any copy.
    const employer = JSON.stringify(PERSON_JSON_LD.worksFor)
    const found: Record<string, string> = {}
    for (const path of new Set([...pages, ...missing])) {
      const response = await get(path)
      expect(response.status, path).toBe(missing.includes(path) ? 404 : 200)
      // Russian says of Firefly III, not of Pursekin, that its maker offers no cloud version.
      const text = readable(await response.text()).replaceAll(employer, ``)
        .replaceAll(`не предлагает облачную версию`, ``)
        // The one thing a guide may say of the cloud: who joins a household by signing up.
        .replaceAll(`and on the cloud that already puts them`, ``)
      const language = SITE_LANGUAGES.find((entry) => path.split(`/`)[1] === entry) ?? `en`
      // The changelog is the project's history.
      const history = path.endsWith(`/changelog`)
      for (const pattern of [/neatsoft/i, ...(history ? [] : [CLOUD[language]])]) {
        const at = text.search(pattern)
        if (at >= 0) found[path] = text.slice(Math.max(0, at - 70), at + 50)
      }
    }
    expect(found).toEqual({})
  })

  it(`says on /privacy who decides about the data, and names no company of the cloud`, async () => {
    const get = website()
    const html = readable(await (await get(`/privacy`)).text())
    expect(html).toContain(`Whoever runs this copy decides what happens to the data in it.`)
    expect(html).not.toMatch(/NeatSoft|Stripe|Hetzner|Vietnam|Singapore|@pursekin\.com|\bLink,/)
    for (const [, description] of html.matchAll(/name="description" content="([^"]*)"/g)) {
      expect(description).toContain(`this self-hosted copy`)
    }
    expect(await (await get(`/llms.txt`)).text()).toContain(`Privacy on this copy of Pursekin`)
  })

  it(`names on /privacy what a copy may send out or keep, and when a download needs files`, async () => {
    const html = readable(await (await website()(`/privacy`)).text())
    for (
      const words of [
        `every notification the app sends you`,
        `An error tracker`,
        `count a few events in the app`,
        `request logs`,
        `subscribe to its newsletter`,
        `if this copy has file storage`,
      ]
    ) expect(html).toContain(words)
  })

  it(`shows on /privacy the sections about stored data and cookies, as the cloud does`, async () => {
    for (const billing of [false, true]) {
      const html = await (await website(billing)(`/privacy`)).text()
      for (
        const words of [
          `id="stores"`,
          `Your browser&#39;s push address`,
          `id="cookies"`,
          `no advertising or tracking cookies`,
        ]
      ) expect(html, `billing ${billing}`).toContain(words)
    }
  })

  it(`says on /privacy what is kept of a receipt and that operators see its memo, on a copy and the cloud`, async () => {
    for (const billing of [false, true]) {
      const html = readable(await (await website(billing)(`/privacy`)).text())
      for (
        const words of [
          `Receipts you attach to a transaction: the file, its name, type and size`,
          `The only memo they show is that of a transaction with a receipt`,
        ]
      ) expect(html, `billing ${billing}`).toContain(words)
      expect(html, `billing ${billing}`).not.toContain(`no memos`)
    }
  })

  it(`says on /privacy which notifications a linked Telegram chat receives, on a copy and the cloud`, async () => {
    for (const billing of [false, true]) {
      const html = readable(await (await website(billing)(`/privacy`)).text())
      const connections = html.slice(html.indexOf(`>Connections</h3>`)).split(/<h[23]/)[0]
      for (
        const words of [
          `carries every notification the app sends you`,
          `bill reminders with the bill, its amount`,
          `daily budget message`,
          `unlink the bot`,
        ]
      ) expect(connections, `billing ${billing}`).toContain(words)
    }
  })

  it(`says on /privacy that a blog post's pictures may load from another site`, async () => {
    for (const billing of [false, true]) {
      const html = readable(await (await website(billing)(`/privacy`)).text())
      expect(html, `billing ${billing}`).toMatch(
        /pictures may load from another site, which then sees your IP address/,
      )
    }
  })

  it(`starts the first guide with the currency, on the copy's own server first`, async () => {
    const get = website()
    for (const path of [`/docs/first-steps`, `/docs/first-steps.md`, `/llms-full.txt`]) {
      const text = await (await get(path)).text()
      expect(text, path).not.toMatch(/choose a plan|no paid plan|pay for a plan/i)
      expect(text, path).toMatch(/whoever runs Pursekin for you, or on/)
    }
    const markdown = await (await get(`/docs/first-steps.md`)).text()
    expect(markdown.match(/^\d+\. /gm)).toEqual([`1. `, `2. `, `3. `, `4. `])
    expect(markdown).toContain(`\n1. Choose your main currency.`)
  })

  it(`says nothing of a plan in any guide, and keeps no marker`, async () => {
    const get = website()
    const guides = (await sitemapOf(get))
      .filter((path) => path.startsWith(`/docs/`) && path !== `/docs/api`)
    const found: Record<string, string> = {}
    for (
      const path of [`/docs`, ...guides, ...guides.map((path) => `${path}.md`), `/llms-full.txt`]
    ) {
      // CoinGecko's own plans, in the guide about exchange rates, and YNAB's export button and page.
      const text = readable(await (await get(path)).text())
        .replaceAll(/<wbr[^>]*>/g, ``)
        .replaceAll(/Demo\s+plan|the\s+plan\s+does\s+not|Export\s+Plan|export-plan-data/g, ``)
      const at = text.search(CLOUD_PLAN)
      if (at >= 0) found[path] = text.slice(Math.max(0, at - 70), at + 50)
      expect(text, path).not.toMatch(/(?:<!--|&lt;!--)\s*\/?cloud/)
    }
    const list = await (await get(`/llms.txt`)).text()
    const docs = list.split(/^## /m).find((section) => section.startsWith(`Docs\n`))
    expect(docs).toContain(`/docs/export-and-leave`)
    expect(docs).not.toMatch(CLOUD_PLAN)
    expect(found).toEqual({})
  })

  /** A page as read, its long codes' break points taken out. */
  const reference = async (get: ReturnType<typeof website>, path: string) =>
    readable(await (await get(path)).text()).replaceAll(/<wbr[^>]*>/g, ``)

  it(`names no plan in the API reference, in any language`, async () => {
    const get = website()
    for (const language of SITE_LANGUAGES) {
      const address = localePath(language, `/docs/api`)
      const html = await reference(get, address)
      expect(html, address).toContain(`TOKEN_INVALID`)
      expect(html, address).not.toContain(`PLAN_LIMIT_REACHED`)
      const at = html.search(CLOUD_PLAN)
      expect(at < 0 ? `` : html.slice(Math.max(0, at - 70), at + 50), address).toBe(``)
    }
  })

  it(`keeps the plan's limit in the cloud's API reference, without the markers`, async () => {
    const html = await reference(website(true), `/docs/api`)
    expect(html).toContain(`PLAN_LIMIT_REACHED`)
    expect(html).toContain(`what its plan allows`)
    expect(html).toContain(`whatever the group&#39;s plan`)
    expect(html).not.toMatch(/(?:<!--|&lt;!--)\s*\/?cloud/)
  })

  it(`keeps what the guides say of the plan on the cloud, without the markers`, async () => {
    const get = website(true)
    for (const path of [`/docs/import-statement`, `/docs/import-statement.md`, `/llms-full.txt`]) {
      const text = await (await get(path)).text()
      expect(text, path).toContain(`On the cloud, the household needs a plan.`)
      expect(text, path).not.toMatch(/(?:<!--|&lt;!--)\s*\/?cloud/)
    }
    for (const path of [`/docs`, `/llms.txt`]) {
      expect(await (await get(path)).text(), path).toContain(`cancel the plan`)
    }
  })

  it(`has no footer column with a single link`, async () => {
    const html = await (await website()(`/`)).text()
    const footer = html.slice(html.indexOf(`<footer`))
    const columns = [...footer.matchAll(/<nav aria-label="([^"]*)"[\s\S]*?<\/nav>/g)]
    expect(columns.length).toBeGreaterThan(1)
    for (const [column, title] of columns) {
      expect(column.match(/<li/g)!.length, title).toBeGreaterThan(1)
    }
    expect(footer).toContain(`href="/privacy"`)
  })

  it(`says a household holds up to 100 goals, and nothing of plans`, async () => {
    for (const language of SITE_LANGUAGES) {
      const address = localePath(language, `/features/goals`)
      const html = await (await website()(address)).text()
      const answer = siteTranslator(language).t(`FeaturePageGoals.answer`)
      expect(html, address).toContain(`100`)
      expect(html, address).not.toContain(answer.split(/(?<=[.。])\s*/).filter(Boolean).at(-1)!)
    }
  })

  it(`shows no price, no offer and no link to buy on any page of its sitemap`, async () => {
    const get = website()
    const addresses = [...(await (await get(`/sitemap.xml`)).text()).matchAll(/<loc>(.*?)<\/loc>/g)]
      .map(([, address]) => new URL(address).pathname)
    for (const language of SITE_LANGUAGES) {
      expect(addresses).toContain(localePath(language, `/for/couples`))
    }
    const guides = addresses.filter((path) => path.startsWith(`/docs/`) && path !== `/docs/api`)
    const found: Record<string, string[]> = {}
    for (
      const path of [
        ...addresses,
        ...guides.map((path) => `${path}.md`),
        `/llms.txt`,
        `/llms-full.txt`,
      ]
    ) {
      const response = await get(path)
      const offers = offersIn(await response.text())
      expect(response.status, path).toBe(200)
      if (offers.length > 0) found[path] = offers
    }
    expect(
      found,
      `With billing off a page must sell nothing: leave these words out when \`state.billing\` is false.`,
    ).toEqual({})
  })

  it(`has no pricing page and no terms of the cloud in any language`, async () => {
    const get = website()
    const listed = await (await get(`/sitemap.xml`)).text() + await (await get(`/llms.txt`)).text()
    for (const path of [`/pricing`, `/terms`]) {
      for (const language of SITE_LANGUAGES) {
        const address = localePath(language, path)
        expect((await get(address)).status, address).toBe(404)
        const home = await (await get(localePath(language, `/`))).text()
        expect(home, address).not.toContain(`href="${address}"`)
      }
      expect(listed).not.toContain(`${SITE}${path}`)
    }
  })

  it(`says nothing about paying for the cloud, which the cloud's website does say`, async () => {
    const copy = website()
    const cloud = website(true)
    for (
      const [path, ...keys] of [
        [`/for/individuals`, `AudienceIndividuals.q2`, `AudienceIndividuals.blockBody`],
        [`/for/couples`, `AudienceCouples.q3`, `AudienceCouples.blockNote`],
        [`/features`, `FeatureBudgets.fact3`, `FeatureRecurring.fact3`],
        [`/features/budgets`, `FeaturePageBudgets.planQuestion`, `FeatureBudgets.fact3`],
        [`/features/goals`, `FeaturePageGoals.planQuestion`],
        [`/features`, `FeatureGoals.fact3`, `FeatureAiReview.notYetCloud`],
        [`/features/self-hosting`, `FeaturePageSelfHosting.moveQuestion`],
        [`/for/families`, `AudienceFamilies.q3`, `AudienceFamilies.q4`],
        [`/features/telegram-bot`, `FeaturePageTelegramBot.costAnswer`],
        [`/features/import`, `FeaturePageImport.historyAnswer`],
        [`/alternatives/spendee`, `AlternativeSpendee.payAnswer`],
      ]
    ) {
      for (const language of SITE_LANGUAGES) {
        const address = localePath(language, path)
        const [free, paid] = await Promise.all(
          [copy, cloud].map(async (get) => await (await get(address)).text()),
        )
        for (const key of keys) {
          // The words up to the first price, which the page fills in.
          const words = siteTranslator(language).t(key).split(/[{<"&']/)[0]
          expect(paid.includes(words), `the cloud's ${address} says "${words}"`).toBe(true)
          expect(free.includes(words), `a copy's ${address} says "${words}"`).toBe(false)
        }
      }
    }
  })

  it(`still names what another tool costs, and says Pursekin is free to self-host`, async () => {
    const html = await (await website()(`/alternatives/ynab-multiple-currencies`)).text()
    const text = html
      .replace(/<script[\s\S]*?<\/script>/g, ` `)
      .replace(/<\/?span\b[^>]*>/g, ``)
      .replace(/<[^>]+>/g, ` `)
    const about = (words: string) => text.slice(text.lastIndexOf(words)).slice(0, 80)
    expect(about(`Pursekin: free`)).toContain(`Pursekin: free to self-host. YNAB: $109 a year`)
    expect(about(`Pursekin is free`)).toMatch(/^Pursekin is free to self-host under AGPL-3\.0\.\s/)
  })
})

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

describe(`the website of a self-hosted copy, with billing off`, () => {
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
      ]
    ) {
      for (const language of SITE_LANGUAGES) {
        const address = localePath(language, path)
        const [free, paid] = await Promise.all(
          [copy, cloud].map(async (get) => await (await get(address)).text()),
        )
        for (const key of keys) {
          // The words up to the first price, which the page fills in.
          const words = siteTranslator(language).t(key).split(/[{<"&]/)[0]
          expect(paid.includes(words), `the cloud's ${address} says "${words}"`).toBe(true)
          expect(free.includes(words), `a copy's ${address} says "${words}"`).toBe(false)
        }
      }
    }
  })

  it(`still names what another tool costs, and says Pursekin is free to self-host`, async () => {
    const html = await (await website()(`/alternatives/ynab-multiple-currencies`)).text()
    const text = html.replace(/<script[\s\S]*?<\/script>/g, ` `).replace(/<[^>]+>/g, ` `)
    const about = (words: string) => text.slice(text.lastIndexOf(words)).slice(0, 80)
    expect(about(`Pursekin: free`)).toContain(`Pursekin: free to self-host. YNAB: $109 a year`)
    expect(about(`Pursekin is free`)).toMatch(/^Pursekin is free to self-host under AGPL-3\.0\.\s/)
  })
})

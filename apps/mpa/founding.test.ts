/** The founding price on the website: which offers it may show, where, and in what words. */
import { expect } from "@std/expect"
import { afterAll, beforeAll, describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { type Plan, PLANS, PRO_PLAN_ID, PRODUCTS } from "@domain/billing"
import { App } from "@spy4x/preact-server"
import { createApi } from "./api.ts"
import { foundingFaq } from "./components/founding-words.ts"
import { readFoundingOffers } from "./founding.ts"
import { planPrice } from "./household.ts"
import { localePath, SITE_LANGUAGES, siteTranslator } from "./languages.ts"
import { pageMiddleware } from "./middleware.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as audiencePage } from "./routes/[[lang]]/for/[slug].tsx"
import Pricing, { handler as pricing } from "./routes/[[lang]]/pricing.tsx"
import Terms, { handler as terms, TERMS_HEAD } from "./routes/[[lang]]/terms.tsx"
import Home from "./routes/index.tsx"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import type { State } from "./utils.ts"

// Each test sets the founding rate it needs, so it holds whether or not the catalog sells one.
const HOUSEHOLD = PLANS.find((plan) => plan.id === PRO_PLAN_ID)!
const founding = { places: 100, amount: 300, yearlyAmount: 3000 }
const FOUNDING: readonly Plan[] = [{ ...HOUSEHOLD, founding }]
const REGULAR: readonly Plan[] = [{ ...HOUSEHOLD, founding: undefined }]
const offer = (remaining: number) => ({ planId: PRO_PLAN_ID, places: 100, remaining })

/** What the website shows of `plans` when the offers endpoint answers `answer`, and what it asked. */
async function read(
  answer: (signal: AbortSignal) => Promise<Response>,
  plans?: readonly Plan[],
) {
  const asked: string[] = []
  const api = createApi({
    apiUrl: `http://api:8000`,
    request: new Request(`https://www.example.com/pricing`),
    remoteAddress: `192.0.2.7`,
    fetch: (input, init) => {
      asked.push(new URL(String(input)).pathname)
      return answer(init!.signal!)
    },
    log: () => {},
  })
  return { offers: await readFoundingOffers(api, plans), asked }
}

const offering = (...offers: unknown[]) => () => Promise.resolve(Response.json({ offers }))

describe(`the website's founding price`, () => {
  it(`asks nothing while the catalog has no founding rate`, async () => {
    expect(await read(offering(offer(63)), REGULAR)).toEqual({ offers: [], asked: [] })
  })

  it(`reads the offers of a plan with a founding rate`, async () => {
    expect(await read(offering(offer(63)), FOUNDING)).toEqual({
      offers: [offer(63)],
      asked: [`/api/billing/offers`],
    })
  })

  const without: [string, (signal: AbortSignal) => Promise<Response>][] = [
    [`no place is left`, offering(offer(0))],
    [`billing is off`, offering()],
    [`the offer is for a plan with no founding rate`, offering({ ...offer(63), planId: `other` })],
    [`the API fails`, () => Promise.resolve(new Response(null, { status: 500 }))],
    [`the answer is unreadable`, () => Promise.resolve(Response.json({ offers: `?` }))],
    [
      `the API takes longer than 300 ms`,
      (signal) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(async () => resolve(await offering(offer(63))()), 1_000)
          signal.addEventListener(`abort`, () => {
            clearTimeout(timer)
            reject(signal.reason)
          })
        }),
    ],
  ]
  for (const [name, answer] of without) {
    it(`has no offer when ${name}`, async () => {
      expect((await read(answer, FOUNDING)).offers).toEqual([])
    })
  }

  it(`explains the offer in households, with both prices`, async () => {
    // The question reads the catalog itself; each test file has its own copy of it.
    const before = HOUSEHOLD.founding
    Object.assign(HOUSEHOLD, { founding })
    const { answerText } = foundingFaq(siteTranslator(`en`), offer(63))
    Object.assign(HOUSEHOLD, { founding: before })

    expect(answerText).toContain(
      `The founding price is $3 a month or $30 a year, instead of $4 a month or $40 a year, for ` +
        `the first 100 households that subscribe at it.`,
    )
    expect(answerText).toContain(`holds a place for 40 minutes`)
  })
})

const SITE = `https://www.example.com`
/** The last second the lifetime price has an end date, then the first moment it has none. */
const LIFETIME_ENDS = `2027-01-10T23:59:59Z`
const LIFETIME_STAYS = `2027-01-11T00:00:00Z`

/** `text` with single plain spaces and without the invisible marks of right-to-left text. */
const plain = (text: string) =>
  text.replaceAll(/[\u2066-\u2069\u200e\u200f]/g, ``).replace(/\s+/g, ` `)

/** The words of `html` as a reader or a screen reader gets them. */
const textOf = (html: string) =>
  plain(
    html.replace(/<script[\s\S]*?<\/script>/g, ``).replace(/<\/?(?:s|bdi|span)\b[^>]*>/g, ``)
      .replace(/<[^>]+>/g, ` `)
      .replaceAll(`&#39;`, `'`).replaceAll(`&quot;`, `"`).replaceAll(`&amp;`, `&`),
  )

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The website at `now`, its offers endpoint answering `answer`, and what it asked there. */
async function visit(
  path: string,
  answer: (signal: AbortSignal) => Promise<Response>,
  { now = LIFETIME_STAYS, billing = true, products = PRODUCTS } = {},
) {
  let asked = 0
  const api = (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).endsWith(`/api/billing/offers`)) {
      return Promise.resolve(Response.json({ ticket: `page-ticket` }))
    }
    asked++
    return answer(init!.signal!)
  }
  const config = {
    apiUrl: `http://api:8000`,
    webAppOrigin: SITE,
    apiOrigin: `https://app.example.com`,
    billing,
    products: billing ? products : [],
  }
  const get = new App<State>()
    .use(pageMiddleware(config, api, () => true))
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .route(`/`, { component: view(Home) })
    .route(`{/:lang}?/pricing`, { component: view(Pricing), handler: pricing })
    .route(`/terms`, { component: view(Terms), handler: terms })
    .get(`{/:lang}?/for/:slug`, audiencePage.GET!)
    .get(`/sitemap.xml`, sitemap.GET!)
    .route(`/:lang`, { component: view(Home) })
    .handler()
  const info = {
    remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
    completed: Promise.resolve(),
  } as Deno.ServeHandlerInfo<Deno.NetAddr>
  using _time = new FakeTime(now)
  const response = await get(
    new Request(`${SITE}${path}`, { headers: { accept: `text/html` } }),
    info,
  )
  return { html: await response.text(), asked }
}

/** The Subscription card and the Lifetime card, each from its heading through its link. */
function cardsOf(html: string): string[] {
  const [, section] = html.match(/<section\b[^>]*id="(?:cost|plans)"[^>]*>([\s\S]*?)<\/section>/)!
  return section.split(/<h[23]\b/).slice(1).map((card) => `<h3 ${card.split(`</a>`)[0]}`)
    .filter((card) => card.includes(`data-umami-event="sign-up"`))
}

/** What search engines and link previews read: the head and the structured data. */
const forSearch = (html: string) =>
  plain([
    html.match(/<title>[\s\S]*?<\/title>/)![0],
    ...html.match(/<meta [^>]*>/g)!,
    ...html.match(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g)!,
  ].join(`\n`))

/** Whether the card's link is the page's filled button, the mark of the recommended plan. */
const recommended = (card: string) => card.includes(`bg-primary-fill`)

const PRICE_PAGES = [`/`, `/pricing`]

/** Gives the household plan `rate` for the tests of one `describe`, then what it had before. */
function sellAt(rate: Plan["founding"]) {
  const before = HOUSEHOLD.founding
  beforeAll(() => void Object.assign(HOUSEHOLD, { founding: rate }))
  afterAll(() => void Object.assign(HOUSEHOLD, { founding: before }))
}

describe(`the website while the plan has a founding rate`, () => {
  sellAt(founding)

  for (const path of PRICE_PAGES) {
    it(`shows both founding prices, the regular ones and the places left on ${path}`, async () => {
      for (const remaining of [100, 63, 1]) {
        const [card] = cardsOf((await visit(path, offering(offer(remaining)))).html)
        const text = textOf(card)

        expect(text).toContain(`$3 a month, regular price $4`)
        expect(text).toContain(`or $30 a year, regular price $40`)
        expect(text).toContain(`Founding price: ${remaining} of 100 places left.`)
        expect(text)
          .toContain(`Keep this price while you stay subscribed on the same billing period`)
      }
    })

    it(`names no other subscription price in the text around the cards of ${path}`, async () => {
      for (const plans of [{ now: LIFETIME_ENDS }, { now: LIFETIME_STAYS }, { products: [] }]) {
        const { html } = await visit(path, offering(offer(63)), plans)
        const text = textOf(html).replaceAll(/regular price \$\d+/g, ``)
          .replace(`instead of $4 a month or $40 a year`, ``)
        const main = text.slice(text.indexOf(`Skip to`))

        expect(main).toMatch(/\$3 a month(, | or )\$30 a year/)
        expect(main).not.toMatch(/\$4\b|\$40\b/)
      }
    })

    it(`keeps the regular prices for search engines on ${path}`, async () => {
      const search = forSearch((await visit(path, offering(offer(63)))).html)
      const { html } = await visit(path, offering(offer(0)))

      expect(search).toBe(forSearch(html))
      expect(search).toContain(`$4 a month`)
      expect(search).not.toMatch(/founding|\$3\b|\$30\b/i)
    })

    it(`recommends on ${path} the lifetime plan while its price ends, then the subscription`, async () => {
      for (const remaining of [63, 0]) {
        const cards = async (now: string) =>
          cardsOf((await visit(path, offering(offer(remaining)), { now })).html).map(recommended)

        expect(await cards(LIFETIME_ENDS)).toEqual([false, true])
        expect(await cards(LIFETIME_STAYS)).toEqual([true, false])
      }
    })

    it(`shows the regular prices and no trace of the offer on ${path} without a place`, async () => {
      const failing = () => Promise.resolve(new Response(null, { status: 500 }))
      for (const answer of [offering(offer(0)), failing, offering()]) {
        const { html } = await visit(path, answer)

        expect(textOf(cardsOf(html)[0])).toContain(`$4 a month`)
        expect(textOf(html)).not.toMatch(/founding|regular price|\$3\b|\$30\b/i)
      }
    })
  }

  it(`says beside the home page's opening price how many households it is for`, async () => {
    const limit = `The monthly and yearly prices are for the first 100 households.`
    for (const plans of [{ now: LIFETIME_ENDS }, { now: LIFETIME_STAYS }, { products: [] }]) {
      const shown = await visit(`/`, offering(offer(63)), plans)
      const hidden = await visit(`/`, offering(offer(0)), plans)

      expect(textOf(shown.html)).toContain(`30-day money-back guarantee. ${limit}`)
      expect(textOf(hidden.html)).not.toContain(limit)
    }
  })

  it(`shows the offer in every language`, async () => {
    for (const language of SITE_LANGUAGES) {
      for (const page of PRICE_PAGES) {
        const path = localePath(language, page)
        const [card] = cardsOf((await visit(path, offering(offer(63)))).html)
        const struck = [...card.matchAll(/<s>([\s\S]*?)<\/s>/g)].map(([, price]) => textOf(price))
        const usd = (amount: number) => plain(planPrice(amount, `USD`, language))

        expect(struck.map((price) => price.trim()), path).toEqual([usd(400), usd(4000)])
        expect(textOf(card), path).toContain(usd(300))
        expect(textOf(card), path).toContain(usd(3000))
        expect(textOf(card), path).toMatch(/63.*100|100.*63/)
      }
    }
  })

  it(`writes every Arabic price in one order, in the sentences as in the cards`, async () => {
    for (const path of PRICE_PAGES.map((page) => localePath(`ar`, page))) {
      const { html } = await visit(path, offering(offer(63)))
      const prices = html.match(/\u2066?\u200f\d+\u00a0US\$\u200e?/g)!

      expect(new Set(prices), path).toEqual(
        new Set([3, 4, 30, 40, 149].map((price) => `\u200f${price}\u00a0US$\u200e`)),
      )
    }
  })

  it(`spaces the Japanese prices of one card alike, and no sentence after its full stop`, async () => {
    const { html } = await visit(`/ja`, offering(offer(63)))
    const [card] = cardsOf(html)

    expect(textOf(card)).toContain(`月額 $3`)
    expect(textOf(card)).toContain(`または年額 $30`)
    expect(textOf(html)).toContain(`日間の返金保証付き。月額と年額の料金は`)
    expect(textOf((await visit(`/zh-CN`, offering(offer(63)))).html)).toMatch(
      /。月付和年付价格适用/,
    )
  })

  it(`puts a space after a Japanese price inside a sentence, and none before a word`, async () => {
    const { html } = await visit(`/ja/pricing`, offering(offer(63)), { now: LIFETIME_ENDS })

    expect(textOf(html)).toContain(
      `通常月額 $4 または年額 $40 のところ、月額 $3 または年額 $30 です。`,
    )
    expect(textOf(html)).toContain(`までは一括 $99、その後は $149 です。`)
  })

  it(`answers "What is the founding price?" on /pricing`, async () => {
    const text = textOf((await visit(`/pricing`, offering(offer(63)))).html)

    expect(text).toContain(`What is the founding price?`)
    expect(text).toContain(
      `The founding price is $3 a month or $30 a year, instead of $4 a month or $40 a year, for ` +
        `the first 100 households that subscribe at it.`,
    )
  })

  it(`compares paying once with the founding prices`, async () => {
    const text = textOf((await visit(`/pricing`, offering(offer(63)))).html)

    expect(text).toContain(`a month costs $3.`)
    expect(text).toContain(`$149 is less than 5 years at $30 a year.`)
  })

  it(`reads the places once, and only for a page that shows the plans`, async () => {
    for (const path of [`/`, `/pricing`, `/de`, `/de/pricing`]) {
      expect((await visit(path, offering(offer(63)))).asked, path).toBe(1)
    }
    for (const path of [`/terms`, `/for/couples`, `/sitemap.xml`]) {
      expect((await visit(path, offering(offer(63)))).asked, path).toBe(0)
    }
  })

  it(`asks nothing and names no price while billing is off`, async () => {
    const { html, asked } = await visit(`/`, offering(offer(63)), { billing: false })

    expect(asked).toBe(0)
    expect(textOf(html)).not.toMatch(/founding|\$3\b/i)
    expect((await visit(`/pricing`, offering(offer(63)), { billing: false })).html)
      .not.toMatch(/founding|\$3\b/i)
  })

  it(`promises the founding price in the terms, even with no place left`, async () => {
    const text = textOf((await visit(`/terms`, offering(offer(0)))).html)

    expect(text).toContain(
      `The founding price is $3 a month or $30 a year for the first 100 households that subscribe ` +
        `at it. I do not raise that price while the subscription continues on the same billing ` +
        `period; it ends for good if the subscription ends or you switch between monthly and yearly.`,
    )
    expect(text).toContain(`or $3 a month or $30 a year at the founding price`)
    expect(text).toContain(`Except for the founding price, if the price changes, I email you`)
    expect(text).toContain(
      `$40 today, then $40 every year until you cancel, or $30 today, then $30 every year at the ` +
        `founding price.`,
    )
    expect(text).toContain(
      `$4 today, then $4 every month until you cancel, or $3 today, then $3 every month at the ` +
        `founding price.`,
    )
  })

  it(`dates the terms, on the page and in the sitemap, on the day the offer entered them`, async () => {
    const text = textOf((await visit(`/terms`, offering())).html)
    const { html: xml } = await visit(`/sitemap.xml`, offering())

    expect(text).toContain(`11 January 2027: the founding price`)
    expect(xml).toMatch(/\/terms<\/loc>\s*<lastmod>2027-01-11/)
  })

  it(`dates the terms on their last change when they change after the offer entered them`, async () => {
    const { updated } = TERMS_HEAD
    Object.assign(TERMS_HEAD, { updated: `2027-03-01` })
    try {
      const text = textOf((await visit(`/terms`, offering())).html)
      const { html: xml } = await visit(`/sitemap.xml`, offering())

      expect(text).toContain(`Last updated 1 March 2027`)
      expect(xml).toMatch(/\/terms<\/loc>\s*<lastmod>2027-03-01/)
    } finally {
      Object.assign(TERMS_HEAD, { updated })
    }
  })
})

describe(`the website while the plan has no founding rate`, () => {
  sellAt(undefined)

  it(`asks for no places and names no founding price, in the terms either`, async () => {
    for (const path of [...PRICE_PAGES, `/terms`]) {
      const { html, asked } = await visit(path, offering(offer(63)))

      expect(asked, path).toBe(0)
      expect(textOf(html), path).not.toMatch(/founding|\$3\b|\$30\b/i)
    }
  })

  it(`keeps the terms' price sentences and date as they are`, async () => {
    const text = textOf((await visit(`/terms`, offering())).html)
    const { html: xml } = await visit(`/sitemap.xml`, offering())

    expect(text).toContain(`If the price changes, I email you at least 30 days before`)
    expect(text).toContain(`$40 today, then $40 every year until you cancel. A yearly plan`)
    expect(text).toContain(`$4 today, then $4 every month until you cancel. A monthly plan`)
    expect(xml).toMatch(/\/terms<\/loc>\s*<lastmod>2026-12-29/)
  })
})

describe(`the families page`, () => {
  it(`takes the cloud's member limit from the plan in every language`, async () => {
    const limits = HOUSEHOLD.entitlements.limits
    const members = limits.maxMembers
    Object.assign(limits, { maxMembers: 37 })
    try {
      for (const language of SITE_LANGUAGES) {
        const path = localePath(language, `/for/families`)
        const text = textOf((await visit(path, offering())).html)
        expect(text.split(`37`).length - 1, path).toBe(2)
      }
    } finally {
      Object.assign(limits, { maxMembers: members })
    }
  })
})

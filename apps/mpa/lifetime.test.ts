import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { PRO_PLAN_ID, PRODUCTS } from "@domain/billing"
import { App } from "@spy4x/preact-server"
import { ALTERNATIVES } from "./alternatives-data.ts"
import { AUDIENCE_PAGES } from "./audience-data.ts"
import { HOUSEHOLD, planPrice } from "./household.ts"
import { localePath, SITE_LANGUAGES } from "./languages.ts"
import { lifetimeOffer } from "./lifetime.ts"
import { pageMiddleware } from "./middleware.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as alternativePage } from "./routes/[[lang]]/alternatives/[slug].tsx"
import { handler as audiencePage } from "./routes/[[lang]]/for/[slug].tsx"
import Pricing, { handler as pricing } from "./routes/[[lang]]/pricing.tsx"
import Terms from "./routes/[[lang]]/terms.tsx"
import Home from "./routes/index.tsx"
import { handler as llms } from "./routes/llms.txt.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import type { State } from "./utils.ts"

const SITE = `https://www.example.com`
/** The last second of the launch price, then the first moment of the later one. */
const BEFORE = `2027-01-10T23:59:59Z`
const AFTER = `2027-01-11T00:00:00Z`

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/**
 * The website, charging through a billing provider unless `billing` is off, selling `products`,
 * with the demo at `demoOrigin` when it has a host of its own.
 */
function website(
  { billing = true, products = PRODUCTS, demoOrigin }: {
    billing?: boolean
    products?: typeof PRODUCTS
    demoOrigin?: string
  } = {},
) {
  const config = {
    apiUrl: `http://api:8000`,
    webAppOrigin: SITE,
    apiOrigin: `https://app.example.com`,
    billing,
    products,
    demoOrigin,
  }
  const ticketApi = () => Promise.resolve(Response.json({ ticket: `page-ticket` }))
  const app = new App<State>()
    .use(pageMiddleware(config, ticketApi, () => true))
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .route(`/`, { component: view(Home) })
    .route(`{/:lang}?/pricing`, { component: view(Pricing), handler: pricing })
    .get(`{/:lang}?/for/:slug`, audiencePage.GET!)
    .get(`{/:lang}?/alternatives/:slug`, alternativePage.GET!)
    .route(`/terms`, { component: view(Terms) })
    .get(`/llms.txt`, llms.GET!)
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

type Website = ReturnType<typeof website>

/** What `read` gives when the server's clock shows `now`. */
async function at<T>(now: string, read: () => Promise<T>): Promise<T> {
  using _time = new FakeTime(now)
  return await read()
}

const body = async (get: Website, path: string) => await (await get(path)).text()

/** `text` with single plain spaces and without the invisible marks of right-to-left text. */
const plain = (text: string) =>
  text.replaceAll(/[\u2066-\u2069\u200e\u200f]/g, ``).replace(/\s+/g, ` `)

/** The words of `html` as a reader sees them, without its scripts. */
const textOf = (html: string) =>
  plain(
    html.replace(/<script[\s\S]*?<\/script>/g, ` `).replace(/<[^>]+>/g, ` `)
      .replaceAll(`&#39;`, `'`).replaceAll(`&quot;`, `"`).replaceAll(`&amp;`, `&`),
  )

/** Each plan from its own heading through its action, in reading order. */
function cardsOf(html: string): string[] {
  const section = html.match(/<section\b[^>]*id="(?:cost|plans)"[^>]*>([\s\S]*?)<\/section>/)
  if (!section) throw new Error(`Missing pricing section`)
  return section[1].split(/<h[23]\b/).slice(1)
    .map((card) => card.split(`</a>`)[0])
    .filter((card) => card.includes(`data-e2e="pricing-`))
}

/** The offers of the page's structured data that are paid once. */
function lifetimeOffers(html: string): Record<string, unknown>[] {
  const [, json] = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)!
  const graph = (JSON.parse(json)["@graph"] ?? [JSON.parse(json)]) as Record<string, unknown>[]
  const { offers } = graph.find((entity) => entity.offers)! as {
    offers: Record<string, unknown>[]
  }
  return offers.filter(({ name }) => String(name).includes(`lifetime`))
}

const usd = (amount: number, language: string) => plain(planPrice(amount, `USD`, language))

describe(`the lifetime plan on the website`, () => {
  it(`shows the price the checkout charges at that moment, on the pricing page and the home page, in every language`, async () => {
    // One website for both moments, so an answer kept in memory would show.
    const get = website()
    for (const [now, price, later] of [[BEFORE, 9900, 14900], [AFTER, 14900, null]] as const) {
      for (const language of SITE_LANGUAGES) {
        for (const path of [`/pricing`, `/`]) {
          const address = localePath(language, path)
          const html = await at(now, () => body(get, address))
          const cards = cardsOf(html)
          expect(cards.length, address).toBe(3)
          const [subscription, card] = cards.map(textOf)
          expect(subscription, address).toContain(usd(HOUSEHOLD.amount, language))
          expect(subscription, address).toContain(usd(HOUSEHOLD.yearlyAmount!, language))
          expect(subscription, address).not.toContain(usd(price, language))
          const hero = html.match(/<main\b[\s\S]*?<section\b/)
          if (!hero) throw new Error(`Missing hero before the first section at ${address}`)
          expect(textOf(hero[0]), address).toContain(usd(price, language))

          expect(card, `${now} ${address}`).toContain(usd(price, language))
          const struck = cards[1].match(/<s>(.*?)<\/s>/)
          expect(struck ? textOf(struck[1]).trim() : null, address)
            .toBe(later === null ? null : usd(later, language))
          if (later !== null) {
            const beforeStrike = textOf(cards[1].split(`<s>`)[0])
            expect(beforeStrike, address).toMatch(/,\s+[^,\s][^,]*$/)
            expect(plain(cards[1].match(/<bdi>(.*?)<\/bdi>/)?.[1] ?? ``), address)
              .toBe(usd(price, language))
          }
          expect(card.includes(usd(14900, language)), `${now} ${address}`)
            .toBe(price === 14900 || later === 14900)
          expect(card.includes(`(UTC)`) || card.includes(`（UTC）`), `${now} ${address}`)
            .toBe(later !== null)
          if (later === null) expect(card, address).not.toContain(usd(9900, language))
        }
      }
    }
  })

  it(`gives Lifetime its own heading, full price and sign-up link on both pages`, async () => {
    const get = website()
    for (const path of [`/pricing`, `/`]) {
      const html = await at(BEFORE, () => body(get, path))
      const [subscription, lifetime, selfHost] = cardsOf(html)
      expect(subscription).toMatch(/>Subscription<\/h[23]>/)
      expect(lifetime).toMatch(/>Lifetime<\/h[23]>/)
      expect(textOf(lifetime)).toContain(`$99 once`)
      expect(textOf(selfHost)).toContain(`Free`)
      for (const card of [subscription, lifetime]) {
        expect(card).toContain(`href="https://app.example.com/sign-up"`)
        expect(card).toContain(`data-umami-event="sign-up"`)
        expect(card).toContain(`Create an account`)
      }
      expect(lifetime).toContain(`data-umami-event-plan="lifetime"`)
      expect(subscription).not.toContain(`data-umami-event-plan="lifetime"`)
      expect(cardsOf(await body(website({ products: [] }), path))).toHaveLength(2)
    }
  })

  it(`says until which day the launch price holds and what follows it, then says nothing about it`, async () => {
    const get = website()

    expect(textOf(cardsOf(await at(BEFORE, () => body(get, `/pricing`)))[1]))
      .toContain(`$99 once through 10 January 2027 (UTC), then $149.`)
    expect(textOf(await at(AFTER, () => body(get, `/pricing`)))).not.toMatch(/\$99|January 2027 \(/)
  })

  it(`describes one lifetime price to search engines: today's, until its last second`, async () => {
    const get = website()
    const offer = (price: number) => ({
      "@type": `Offer`,
      name: `Household, lifetime (one payment)`,
      description: expect.any(String),
      price,
      priceCurrency: `USD`,
      priceSpecification: {
        "@type": `PriceSpecification`,
        price,
        priceCurrency: `USD`,
        valueAddedTaxIncluded: true,
      },
    })
    for (const path of [`/pricing`, `/`]) {
      expect(lifetimeOffers(await at(BEFORE, () => body(get, path))), path)
        .toEqual([{ ...offer(99), priceValidUntil: BEFORE }])
      expect(lifetimeOffers(await at(AFTER, () => body(get, path))), path).toEqual([offer(149)])
    }
  })

  it(`says on the pricing page that only the owner can export when you stop paying`, async () => {
    const html = textOf(await at(BEFORE, () => body(website(), `/pricing`)))

    expect(html).toContain(`If you subscribe and stop paying, your data stays.`)
    expect(html).toContain(`The owner can export it at any time.`)
    expect(html).not.toContain(`delete it and export it`)
  })

  it(`answers how it compares with the subscription from the prices of that moment`, async () => {
    const get = website()

    expect(textOf(await at(BEFORE, () => body(get, `/pricing`))))
      .toContain(`$99 is less than 3 years at $40 a year.`)
    expect(textOf(await at(AFTER, () => body(get, `/pricing`))))
      .toContain(`$149 is less than 4 years at $40 a year.`)
  })

  it(`names the one-time purchase in the page's title and description, never its amount, in every language`, async () => {
    const get = website()
    const withoutIt = website({ products: [] })
    const headOf = (html: string) => ({
      title: textOf(html.match(/<title>([\s\S]*?)<\/title>/)![1]),
      description: textOf(html.match(/<meta name="description" content="([^"]*)"/)![1]),
    })
    for (const language of SITE_LANGUAGES) {
      const path = localePath(language, `/pricing`)
      const { title, description } = headOf(await at(BEFORE, () => body(get, path)))
      const plainHead = headOf(await body(withoutIt, path))

      expect(title, `${language}: the title must name the one-time purchase`)
        .not.toBe(plainHead.title)
      expect(description, `${language}: the description must name the one-time purchase`)
        .not.toBe(plainHead.description)
      expect(title.length, `${language}: ${title}`).toBeLessThanOrEqual(60)
      expect(description.length, `${language}: ${description}`).toBeLessThanOrEqual(155)
      expect(`${title} ${description}`, language).toContain(usd(HOUSEHOLD.amount, language))
      expect(`${title} ${description}`, language).not.toMatch(/99|149/)
    }
    expect(await at(BEFORE, () => body(get, `/pricing`)))
      .toContain(`<title>Pursekin pricing: $4 a month or a one-time purchase`)
  })

  it(`dates each page that names the price by itself on the day the price changes`, async () => {
    const get = website()
    const dates = async (now: string) =>
      Object.fromEntries(
        [...(await at(now, () => body(get, `/sitemap.xml`)))
          .matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
          .map(([, address, date]) => [address.slice(SITE.length), date.slice(0, 10)]),
      )
    const before = await dates(BEFORE)
    const after = await dates(AFTER)

    for (
      const [path, day] of [
        [`/`, `2026-12-29`],
        [`/pricing`, `2026-12-29`],
        [`/for/couples`, `2026-12-28`],
        [`/ru/pricing`, `2026-12-29`],
      ]
    ) {
      expect(before[path], path).toBe(day)
      expect(after[path], path).toBe(`2027-01-11`)
    }
    expect(after[`/for/expats`]).toBe(before[`/for/expats`])
    expect(textOf(await at(AFTER, () => body(get, `/pricing`)))).toContain(`Updated 11 Jan 2027`)
  })

  it(`lets no browser or proxy show a page, the sitemap or llms.txt again without asking`, async () => {
    const get = website()
    for (const path of [`/`, `/pricing`, `/for/couples`, `/sitemap.xml`, `/llms.txt`]) {
      expect((await get(path)).headers.get(`cache-control`), path).toBe(`no-cache`)
    }
  })

  it(`links "Or pay once" to the prices on the couples page and on the comparisons with paid apps, and nowhere else`, async () => {
    const get = website()
    const linked: string[] = []
    for (
      const path of [
        ...AUDIENCE_PAGES.map(({ slug }) => `/for/${slug}`),
        ...ALTERNATIVES.map(({ slug }) => `/alternatives/${slug}`),
        `/ru/alternatives/coinkeeper-alternative`,
        `/ru/alternatives/zenmoney-alternative`,
      ]
    ) {
      const link = (await body(get, path)).match(/<a[^>]*data-e2e="pay-once"[^>]*>/)?.[0]
      if (!link) continue
      linked.push(path)
      expect(link, path).toMatch(/href="(\/ru)?\/pricing"/)
    }
    expect(linked.sort()).toEqual([
      `/alternatives/coinkeeper-alternative`,
      `/alternatives/copilot-money-android-europe`,
      `/alternatives/monarch-money-europe`,
      `/alternatives/spendee`,
      `/alternatives/ynab-multiple-currencies`,
      `/for/couples`,
      `/ru/alternatives/coinkeeper-alternative`,
    ])
  })

  it(`names today's price on the couples page, in its block and in its answer`, async () => {
    const get = website()
    for (const [now, price] of [[BEFORE, `$99`], [AFTER, `$149`]]) {
      const text = textOf(await at(now, () => body(get, `/for/couples`)))
      expect(text.split(`$4 a month or $40 a year, or ${price} once`).length - 1, now).toBe(2)
    }
  })

  it(`is on no page but the terms while its prices are not set`, async () => {
    const get = website({ products: [] })
    for (
      const path of [`/`, `/pricing`, `/for/couples`, `/alternatives/ynab-multiple-currencies`]
    ) {
      const html = await body(get, path)
      expect(textOf(html), path).not.toMatch(/lifetime|\$99|\$149|\bpay(ing)? once\b/i)
      expect(html, path).not.toContain(`data-e2e="pay-once"`)
    }
  })

  it(`states in the terms the amounts, the deadline and the notice the checkout and the site use`, async () => {
    const [launch, later] = PRODUCTS.filter(({ grantsPlan }) => grantsPlan === PRO_PLAN_ID)
    const terms = textOf(await body(website(), `/terms`))
    const last = new Date(launch.availableUntil!.getTime() - 1000)
    const day = new Intl.DateTimeFormat(`en-GB`, { dateStyle: `long`, timeZone: `UTC` })

    expect(terms).toContain(
      `The lifetime plan costs ${usd(later.amount, `en`)}, or ${usd(launch.amount, `en`)} if you ` +
        `open the checkout by the end of ${day.format(last)} (UTC).`,
    )
    expect(terms).toContain(`One household of up to ${HOUSEHOLD.entitlements.limits.maxMembers} `)
    expect(terms).toContain(`If you ask within ${HOUSEHOLD.refundDays} days of paying once`)
    expect(terms).toContain(`I email you at least 90 days before`)
  })
})

describe(`the pricing page's demo button`, () => {
  it(`follows the plan cards, leads to the demo's host and is described by its note`, async () => {
    for (const products of [PRODUCTS, []]) {
      const html = await body(
        website({ products, demoOrigin: `https://demo.example.com` }),
        `/pricing`,
      )
      const demo = html.match(/<a\b[^>]*data-e2e="pricing-demo"[^>]*>/)?.[0] ?? ``
      const note = demo.match(/aria-describedby="([^"]+)"/)?.[1]

      expect(demo).toContain(`href="https://demo.example.com/try"`)
      expect(demo).toContain(`data-umami-event="try-demo"`)
      expect(demo).toContain(`data-umami-event-from="pricing"`)
      expect(demo).not.toContain(`bg-primary-fill`)
      expect(html).toMatch(new RegExp(`<p id="${note}"[^>]*>Sample data, no account needed.</p>`))
      expect(html.indexOf(demo)).toBeGreaterThan(html.lastIndexOf(`data-umami-event="sign-up"`))
      expect(html.indexOf(demo)).toBeLessThan(html.indexOf(`id="faq"`))
    }
  })
})

describe(`the website while billing is off`, () => {
  it(`has no pricing page, and no page, sitemap or llms.txt names one`, async () => {
    const get = website({ billing: false, products: [] })

    expect((await get(`/pricing`)).status).toBe(404)
    expect((await get(`/de/pricing`)).status).toBe(404)
    for (const path of [`/`, `/for/couples`, `/sitemap.xml`, `/llms.txt`]) {
      expect(await body(get, path), path).not.toMatch(/\/pricing\b/)
    }
  })
})

describe(`lifetimeOffer`, () => {
  it(`is the price of the moment, with its last day and the price after it only when there are any`, () => {
    expect(lifetimeOffer(PRODUCTS, new Date(BEFORE))).toEqual({
      amount: 9900,
      currency: `USD`,
      until: new Date(AFTER),
      laterAmount: 14900,
    })
    expect(lifetimeOffer(PRODUCTS, new Date(AFTER)))
      .toEqual({ amount: 14900, currency: `USD`, since: `2027-01-11` })
    expect(lifetimeOffer(PRODUCTS.slice(0, 1), new Date(AFTER))).toBeUndefined()
  })
})

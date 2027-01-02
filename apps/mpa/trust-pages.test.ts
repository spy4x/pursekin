import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { PRODUCTS } from "@domain/billing"
import { dataExportSectionsOf } from "@server/jobs/data-export-sections.ts"
import { App } from "@spy4x/preact-server"
import { contactLinksMiddleware } from "./contact-links.ts"
import { HOUSEHOLD, householdValues } from "./household.ts"
import { localePath, SITE_LANGUAGES, siteTranslator } from "./languages.ts"
import { pageMiddleware } from "./middleware.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import About, { handler as about } from "./routes/[[lang]]/about.tsx"
import Contact, { handler as contact } from "./routes/[[lang]]/contact.tsx"
import Pricing, { handler as pricing } from "./routes/[[lang]]/pricing.tsx"
import Privacy from "./routes/[[lang]]/privacy.tsx"
import Security, { handler as security } from "./routes/[[lang]]/security.tsx"
import { handler as feature } from "./routes/[[lang]]/features/[slug].tsx"
import Terms from "./routes/[[lang]]/terms.tsx"
import Home from "./routes/index.tsx"
import { handler as llms } from "./routes/llms.txt.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import type { State } from "./utils.ts"

const SITE = `https://www.example.com`
const TRUST_PAGES = [`/about`, `/security`, `/contact`]
const SECURITY_MAIL = `mailto:hi@pursekin.com?subject=Security`

/** Vietnam's large cities as the site's languages write them. */
const CITY =
  /H[aà] ?N[oộó][iï]|H[oồô][ -]Ch[ií][ -]Minh|S[aà][iï][ -]?g[oò]n|(Da|Đà) ?N[aẵ]ng|Хано[йяею]|Хошимин|Сайгон|Дананг|هانوي|هو تشي منه|سايغون|دا نانغ|ハノイ|ホーチミン|サイゴン|ダナン|河内|胡志明|西贡|岘港/iu

/** Where a person lives, in the words of each language. */
const HOME: Record<(typeof SITE_LANGUAGES)[number], RegExp> = {
  en: /\b(home|house|flat|apartment)\b/i,
  ru: /(?<!\p{L})(дом|дома|доме|домой|квартир\p{L}*)(?!\p{L})/iu,
  es: /(?<!\p{L})(casa|piso|apartamento|departamento|vivienda)(?!\p{L})/iu,
  de: /(?<!\p{L})(zu ?hause|haus|hause|wohnung|apartment)(?!\p{L})/iu,
  "pt-BR": /(?<!\p{L})(casa|apartamento|residência)(?!\p{L})/iu,
  ar: /منزل|شقة|شقتي|(?<!\p{L})(ال|ب)?بيتي?(?!\p{L})/u,
  fr: /(?<!\p{L})(maison|chez moi|appartement|domicile|logement)(?!\p{L})/iu,
  ja: /自宅|我が家|家に|家で|アパート|マンション/u,
  "zh-CN": /家里|家中|在家|我家|公寓|住宅|住所/u,
}

/** The sentence that says Pursekin's cloud uses no AI today, in each language. */
const NO_AI_TODAY: Record<(typeof SITE_LANGUAGES)[number], string> = {
  en: `Pursekin's cloud uses no AI today.`,
  ru: `Сейчас облако Pursekin не использует ИИ.`,
  es: `Hoy la nube de Pursekin no usa IA.`,
  de: `Die Pursekin-Cloud nutzt derzeit keine KI.`,
  "pt-BR": `Hoje a nuvem do Pursekin não usa IA.`,
  ar: `لا تستخدم سحابة Pursekin أي ذكاء اصطناعي اليوم.`,
  fr: `Le cloud de Pursekin n’utilise aucune IA aujourd’hui.`,
  ja: `Pursekin のクラウドは現在、AI を使っていません。`,
  "zh-CN": `Pursekin 云端目前不使用任何 AI。`,
}

/** The words of the privacy page that stand for each section of a person's data export. */
const EXPORT_WORDS: Record<string, string> = {
  profile: `your name`,
  preferences: `your preferences`,
  weekly_digest: `weekly digest setting`,
  sign_in_methods: `sign-in methods with their email addresses`,
  sessions: `the devices you signed in on`,
  account_activity: `the record of your sign-ins and account changes`,
  push_devices: `the devices that get your notifications`,
  telegram: `your linked Telegram account`,
  groups: `each household's name and your role in it`,
  tags: `and tags`,
  finance_accounts: `the accounts`,
  finance_categories: `categories`,
  finance_entries: `categories, transactions with`,
  finance_entry_parts: `the parts of split ones`,
  finance_transfers: `transfers`,
  finance_budgets: `transfers, budgets`,
  finance_budget_methods: `the budgeting method you chose`,
  finance_budget_moves: `money you moved between budgets`,
  finance_goals: `savings goals`,
  finance_positions: `investment positions`,
  finance_recurring_rules: `recurring transactions`,
  bill_reminders: `your bill reminder`,
  budget_messages: `budget message settings`,
  finance_payee_memory: `the payee memory`,
  finance_statement_formats: `saved statement layouts`,
  attachments: `each file you attached`,
  group_activity: `what you did in a household`,
  invitations_sent: `the invitations you sent`,
  invitations_accepted: `or accepted`,
  notifications: `your notifications in the app`,
  api_tokens: `your API tokens and the apps you approved`,
  app_credentials: `the credentials you created for apps`,
  subscriptions: `the plans of the households you own`,
  personal_subscription: `your own plan`,
  gifted_plans: `plans you got as a gift`,
  newsletters: `newsletter subscriptions`,
  blog_posts: `blog posts you wrote`,
  imports: `each import you started`,
  feedback: `the feedback you sent`,
  feedback_replies: `the replies to it`,
  data_exports: `your earlier downloads`,
}

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The website as it serves these pages, with the operator's contact `links`. */
async function website(
  {
    billing = true,
    products = [] as typeof PRODUCTS,
    links = [] as unknown[],
    livePosts = new Set<string>(),
  } = {},
) {
  const config = {
    apiUrl: `http://api:8000`,
    webAppOrigin: SITE,
    apiOrigin: `https://app.example.com`,
    billing,
    products,
  }
  const api = ((input: string | URL | Request) =>
    Promise.resolve(
      new URL(new Request(input).url).pathname === `/api/contact-links`
        ? Response.json({ links })
        : Response.json({ ticket: `page-ticket` }),
    )) as typeof globalThis.fetch
  const app = new App<State>()
    .use(pageMiddleware(config, api, () => true))
    .use(await contactLinksMiddleware(config, api))
    .use((ctx) => {
      ctx.state.livePosts = livePosts
      return ctx.next()
    })
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .route(`/`, { component: view(Home) })
    .route(`{/:lang}?/about`, { component: view(About), handler: about })
    .route(`{/:lang}?/security`, { component: view(Security), handler: security })
    .route(`{/:lang}?/contact`, { component: view(Contact), handler: contact })
    .route(`{/:lang}?/pricing`, { component: view(Pricing), handler: pricing })
    .route(`/privacy`, { component: view(Privacy) })
    .route(`/terms`, { component: view(Terms) })
    .get(`{/:lang}?/features/:slug`, feature.GET!)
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

type Website = Awaited<ReturnType<typeof website>>

const body = async (get: Website, path: string) => await (await get(path)).text()

/** The `tag` element of the page, its last one. */
const part = (html: string, tag: string) =>
  html.slice(html.lastIndexOf(`<${tag}`), html.lastIndexOf(`</${tag}>`))

/** The words of `html` as a reader sees them, without the invisible marks of right-to-left text. */
const textOf = (html: string) =>
  html.replace(/<script[\s\S]*?<\/script>/g, ` `).replace(/<[^>]+>/g, ` `)
    .replaceAll(`&#39;`, `'`).replaceAll(`&quot;`, `"`).replaceAll(`&amp;`, `&`)
    .replaceAll(/[\u2066-\u2069\u200e\u200f]/g, ``).replace(/\s+/g, ` `)

/** The address and usage event of every link of `html`. */
const linksOf = (html: string) =>
  [...html.matchAll(/<a\b[^>]*>/g)].map(([tag]) => {
    const attribute = (name: string) =>
      tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1].replaceAll(`&amp;`, `&`)
    return {
      href: attribute(`href`),
      event: attribute(`data-umami-event`),
      from: attribute(`data-umami-event-from`),
      kind: attribute(`data-umami-event-kind`),
    }
  })

const hrefs = (html: string) => linksOf(html).map(({ href }) => href)

/** The entities of the page's structured data. */
const jsonLd = (html: string): Record<string, unknown>[] =>
  JSON.parse(
    html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)![1],
  )["@graph"]

describe(`the about, security and contact pages`, () => {
  it(`answer in every language, each in its own words`, async () => {
    const get = await website()
    for (const path of TRUST_PAGES) {
      const headings = new Set<string>()
      for (const language of SITE_LANGUAGES) {
        const response = await get(localePath(language, path))
        const html = await response.text()

        expect(response.status, `${language} ${path}`).toBe(200)
        const found = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)]
        expect(found, `${language} ${path}`).toHaveLength(1)
        headings.add(found[0][1])
      }
      expect(headings.size, path).toBe(SITE_LANGUAGES.length)
    }
  })

  it(`are in the sitemap and in the footer of every language, in the footer's order`, async () => {
    const get = await website()
    const xml = await body(get, `/sitemap.xml`)
    for (const language of SITE_LANGUAGES) {
      const footer = hrefs(part(await body(get, localePath(language, `/`)), `footer`))
      const company = [`/about`, `/contact`, `/security`, `/privacy`, `/terms`]
        .map((path) => localePath(language, path))

      expect(footer.filter((href) => company.includes(href!)), language).toEqual(company)
      for (const path of TRUST_PAGES) {
        expect(xml).toContain(`<loc>${SITE}${localePath(language, path)}</loc>`)
      }
    }
    for (const path of TRUST_PAGES) {
      expect(await body(get, `/llms.txt`)).toContain(`(${SITE}${path})`)
    }
  })

  it(`do not exist, and nothing links to them, while billing is off`, async () => {
    const get = await website({ billing: false })
    for (const language of SITE_LANGUAGES) {
      for (const path of TRUST_PAGES) {
        const address = localePath(language, path)
        expect((await get(address)).status, address).toBe(404)
      }
    }
    for (const path of [`/`, `/de`, `/privacy`, `/terms`, `/sitemap.xml`, `/llms.txt`]) {
      expect(await body(get, path), path)
        .not.toMatch(/(?:example\.com|href=")(?:\/[a-zA-Z-]{2,5})?\/(?:about|security|contact)\b/)
    }
  })

  it(`name their place under the home page in the structured data, and the company on /about`, async () => {
    const get = await website()
    for (const path of TRUST_PAGES) {
      const html = await body(get, localePath(`de`, path))
      const trail = jsonLd(html).find((node) => node[`@type`] === `BreadcrumbList`)
      expect(JSON.stringify(trail), path).toContain(`${SITE}/de`)
      expect(html, path).not.toContain(`FAQPage`)
    }
    const graph = jsonLd(await body(get, `/about`))
    const person = graph.find((node) => node[`@type`] === `Person`)!
    const company = graph.find((node) => node[`@type`] === `Organization`)!
    expect(company).toMatchObject({
      "@id": `https://neatsoft.dev/#org`,
      name: `NeatSoft PTE LTD`,
      founder: { "@id": person[`@id`] },
    })
  })
})

describe(`the links to the trust pages`, () => {
  it(`end at a section the page has, in every language`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const at = (path: string) => localePath(language, path)
      const expected: [from: string, to: string][] = [
        [at(`/contact`), `${at(`/security`)}#report`],
        [at(`/pricing`), `${at(`/about`)}#if-it-closes`],
        [at(`/security`), `#limits`],
        [at(`/security`), `${at(`/privacy`)}#processors`],
      ]
      for (const [from, to] of expected) {
        expect(hrefs(part(await body(get, from), `main`)), from).toContain(to)
        const [page, id] = to.split(`#`)
        const target = page.endsWith(`/privacy`) ? `/privacy` : page || from
        expect(await body(get, target), to).toMatch(new RegExp(`<(section|h2)[^>]* id="${id}"`))
      }
    }
  })

  it(`stand where a visitor doubts: the home page, the plan card and the privacy page`, async () => {
    const get = await website()
    const home = part(await body(get, `/de`), `main`)
    const section = (html: string, id: string) =>
      html.match(new RegExp(`<section[^>]* id="${id}"[\\s\\S]*?</section>`))?.[0] ?? ``

    expect(hrefs(section(home, `trust`))).toContain(`/de/security`)
    expect(hrefs(section(home, `who`))).toContain(`/de/about`)
    expect(hrefs(section(home, `cost`))).toContain(`/de/security`)
    expect(hrefs(section(await body(get, `/de/pricing`), `plans`))).toContain(`/de/security`)
    expect(hrefs(part(await body(get, `/privacy`), `main`))).toContain(`/security`)
  })

  it(`lead from the security page's bank section to the page on using no bank login`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const html = await body(get, localePath(language, `/security`))
      const bank = html.match(/<section[^>]* id="bank"[\s\S]*?<\/section>/)?.[0] ?? ``
      const page = localePath(language, `/features/no-bank-login`)
      expect(hrefs(bank), language).toContain(page)
      const response = await get(page)
      await response.body?.cancel()
      expect(response.status, page).toBe(200)
    }
  })
})

describe(`the contact links`, () => {
  it(`report a security problem by email with the subject filled in, in every language`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const html = await body(get, localePath(language, `/security`))
      const mails = hrefs(part(html, `main`)).filter((href) => href?.startsWith(`mailto:`))

      expect(mails.length, language).toBeGreaterThan(0)
      expect(new Set(mails), language).toEqual(new Set([SECURITY_MAIL]))
    }
  })

  it(`count what a message is about, and never its address or text`, async () => {
    const get = await website()
    const contacts = async (path: string) =>
      linksOf(part(await body(get, path), `main`)).filter(({ event }) => event === `contact`)
        .map(({ href, kind }) => `${kind} ${href}`)

    expect(new Set(await contacts(`/contact`))).toEqual(
      new Set([
        `email mailto:hi@pursekin.com`,
        `privacy mailto:privacy@pursekin.com`,
        `bug https://github.com/spy4x/pursekin/issues`,
      ]),
    )
    expect(new Set(await contacts(`/security`))).toEqual(new Set([`security ${SECURITY_MAIL}`]))
    expect(new Set(await contacts(`/about`))).toEqual(new Set([`email mailto:hi@pursekin.com`]))
  })

  it(`of the operator stand on the contact page, and take no room while there are none`, async () => {
    const link = { kind: `telegram`, value: `my_shop`, label: null }
    const withLink = part(await body(await website({ links: [link] }), `/contact`), `main`)
    const without = part(await body(await website(), `/contact`), `main`)

    expect(hrefs(withLink)).toContain(`https://t.me/my_shop`)
    expect(withLink).toContain(`data-e2e="contact-links"`)
    expect(without).not.toContain(`data-e2e="contact-links"`)
  })
})

describe(`the about page`, () => {
  const original = `/blog/what-the-first-version-of-my-finance-app-got-wrong`
  const story = async (get: Website, path: string) =>
    (await body(get, path)).match(/<section[^>]* id="first-version"[\s\S]*?<\/section>/)![0]

  it(`keeps the first version story without a link until the article is live`, async () => {
    for (const livePosts of [new Set<string>(), new Set([`/blog/another-post`])]) {
      const get = await website({ livePosts })
      for (const path of [`/about`, `/de/about`]) {
        const section = await story(get, path)
        expect(section).toContain(`<p>`)
        expect(hrefs(section)).toEqual([])
      }
    }
  })

  it(`links each live version at its own address before falling back to English`, async () => {
    const livePosts = new Set([original, `/de${original}-de`, `/pt-BR${original}-pt-br`])
    const get = await website({ livePosts })
    expect(hrefs(await story(get, `/about`))).toEqual([original])
    expect(hrefs(await story(get, `/de/about`))).toEqual([`/de${original}-de`])
    expect(hrefs(await story(get, `/pt-BR/about`))).toEqual([`/pt-BR${original}-pt-br`])
    const fallback = await story(get, `/fr/about`)
    expect(hrefs(fallback)).toEqual([original])
    expect(fallback.replace(/<[^>]+>/g, ``)).toMatch(/\S \(English\)/)
  })

  it(`names the plan's prices, members and refund days from the catalog in every language`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const { monthly, yearly } = householdValues(language)
      const earns = textOf(
        (await body(get, localePath(language, `/about`)))
          .match(/<section[^>]* id="earns"[\s\S]*?<\/section>/)![0],
      )
      const facts = [
        monthly,
        yearly,
        String(HOUSEHOLD.entitlements.limits.maxMembers),
        String(HOUSEHOLD.refundDays),
      ].map(textOf)
      expect(facts.filter((fact) => !earns.includes(fact)), `${language}: ${earns}`).toEqual([])
    }
  })

  it(`takes those numbers as values of the message, so no language types them by hand`, () => {
    for (const language of SITE_LANGUAGES) {
      const t = siteTranslator(language)
      const values = { monthly: `M`, yearly: `Y`, members: 77, days: 88, email: `E` }
      expect(t.t(`AboutEarns.plan`, values), language).toContain(`77`)
      expect(t.t(`AboutEarns.plan`, values), language).not.toMatch(/\b6\b/)
      expect(t.t(`AboutEarns.refund`, values), language).toContain(`88`)
      expect(t.t(`AboutEarns.refund`, values), language).not.toMatch(/\b30\b/)
    }
  })

  it(`offers paying once only while a lifetime plan is sold`, async () => {
    const once = siteTranslator(`en`).t(`AboutEarns.once`)

    expect(textOf(await body(await website(), `/about`))).not.toContain(once)
    expect(textOf(await body(await website({ products: PRODUCTS }), `/about`))).toContain(once)
  })

  it(`links the guide on what moves in the same item as the import promise, in every language`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const closes = (await body(get, localePath(language, `/about`)))
        .match(/<section[^>]* id="if-it-closes"[\s\S]*?<\/section>/)![0]
      const promise = siteTranslator(language).parts(`AboutCloses.import`)[0]
      const item = closes.match(/<li>[\s\S]*?<\/li>/g)!
        .find((item) => textOf(item).includes(textOf(String(promise)).trim()))
      const guide = localePath(language, `/docs/export-and-leave#export-the-household`)

      expect(hrefs(item ?? ``), `${language}: ${textOf(closes)}`).toEqual([guide])
    }
  })

  it(`promises the notice before the cloud closes that the terms promise`, async () => {
    const get = await website()
    const notice = /close the cloud, I (?:will )?email you at least (\d+) days before/
    const [, onAbout] = textOf(await body(get, `/about`)).match(notice)!
    const [, inTerms] = textOf(await body(get, `/terms`)).match(notice)!

    expect(onAbout).toBe(inTerms)
  })
})

describe(`the English pages`, () => {
  it(`write "email", never "e-mail"`, async () => {
    const get = await website({ products: PRODUCTS })
    for (const path of [`/`, ...TRUST_PAGES, `/pricing`, `/privacy`, `/terms`]) {
      expect(await body(get, path), path).not.toMatch(/e-mail/i)
    }
  })
})

describe(`the demo button of the trust pages`, () => {
  it(`says which page it was pressed on`, async () => {
    const get = await website()
    for (const [path, from] of [[`/about`, `about`], [`/security`, `security`]]) {
      const demo = linksOf(part(await body(get, path), `main`))
        .filter(({ event }) => event === `try-demo`)
      expect(demo.map((link) => link.from), path).toEqual([from])
    }
  })
})

describe(`the pages about AI`, () => {
  it(`say on /security, in every language, that Pursekin's cloud uses no AI today`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const html = await body(get, localePath(language, `/security`))
      expect(textOf(part(html, `main`)), language).toContain(NO_AI_TODAY[language])
    }
  })

  it(`say the same on /privacy, and list DeepSeek apart from what a person turns on`, async () => {
    const html = await body(await website(), `/privacy`)
    const groups = html.split(/<h[23]/)
    const turnedOn = groups.find((group) => group.includes(`Only when you turn it on`))!
    const deepSeek = groups.find((group) => group.includes(`<strong>DeepSeek</strong>`))!

    expect(turnedOn).toContain(`<strong>Telegram</strong>`)
    expect(turnedOn).not.toContain(`DeepSeek`)
    expect(textOf(deepSeek)).toContain(`receives nothing, because ${NO_AI_TODAY.en}`)
  })
})

describe(`the security page`, () => {
  it(`gives every limit a heading of its own under "What Pursekin does not have"`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      const html = await body(get, localePath(language, `/security`))
      const limits = html.match(/<section[^>]* id="limits"[\s\S]*?<\/section>/)![0]
      expect(limits.match(/<h3/g), language).toHaveLength(8)
    }
  })

  it(`names no place of the server beyond the country, in every language`, async () => {
    const get = await website()
    for (const language of SITE_LANGUAGES) {
      for (const path of TRUST_PAGES) {
        const text = textOf(part(await body(get, localePath(language, path)), `main`))
        expect(text, `${language} ${path}`).not.toMatch(CITY)
        expect(text, `${language} ${path}`).not.toMatch(HOME[language])
      }
    }
  })

  it(`claims no team and no certificate in English`, async () => {
    const get = await website()
    for (const path of TRUST_PAGES) {
      const text = textOf(part(await body(get, path), `main`))
      expect(text, path).not.toMatch(
        /\b(we|our|office|city|GDPR|compliant|audited|bank-level)\b/i,
      )
    }
  })
})

describe("the privacy page's account of Download my data", () => {
  for (const billing of [true, false]) {
    it(`names every kind of record in the ZIP, with billing ${billing ? `on` : `off`}`, async () => {
      const sections = dataExportSectionsOf({ on: false }).map(({ name }) => name)
      expect(Object.keys(EXPORT_WORDS).sort()).toEqual([...sections].sort())

      const app = await website({ billing })
      const html = await (await app(`/privacy`)).text()
      const zip = html.slice(html.indexOf(`The ZIP holds`), html.indexOf(`not in the ZIP`))
        .replace(/\s+/g, ` `).replaceAll(`&#39;`, `'`)
      const missing = sections.filter((name) => !zip.includes(EXPORT_WORDS[name]))
      expect(missing).toEqual([])
    })
  }
})

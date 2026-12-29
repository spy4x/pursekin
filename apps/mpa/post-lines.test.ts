import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { denoFileSystem } from "@spy4x/platform/server/deno-fs"
import { App } from "@spy4x/preact-server"
import { type Language, LANGUAGES } from "@domain/identity"
import { readSeedPosts } from "@server/blog/seed-posts.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import { handler as hub } from "./routes/[[lang]]/alternatives/index.tsx"
import { handler as comparison } from "./routes/[[lang]]/alternatives/[slug].tsx"
import { handler as feature } from "./routes/[[lang]]/features/[slug].tsx"
import { handler as audience } from "./routes/[[lang]]/for/[slug].tsx"
import { blogLinkMiddleware } from "./blog.ts"
import { POST_LINES } from "./components/post-line.tsx"
import { pageMiddleware } from "./middleware.ts"
import type { State } from "./utils.ts"

const site = `https://www.example.com`
const config = {
  apiUrl: `http://api:8000`,
  webAppOrigin: site,
  apiOrigin: `https://app.example.com`,
}
const info = {
  remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

const YNAB = `does-ynab-support-multiple-currencies`
const SELF_HOSTED = `best-self-hosted-budget-apps`
const ENVELOPES = `envelope-vs-zero-based-budgeting`
const FINANZGURU = `finanzguru-alternative-open-source`
const FAMILY_BUDGET = `kak-vesti-semeynyy-byudzhet`
const HAUSHALTSBUCH = `haushaltsbuch-selbst-hosten`
const SPLIT_BILLS = `how-to-split-bills-as-a-couple-based-on-income`
const TELEGRAM_BOT = `track-expenses-in-a-telegram-bot`
const SPREADSHEET = `multi-currency-budget-spreadsheet`

/** Reads the post line of a page while the blog's API lists `slugs` as live posts in `language`. */
function siteWith(slugs: string[], language = `en`) {
  return siteWithPosts(slugs.map((slug) => ({ slug, language, title: slug })))
}

/** Reads the post lines of a page while the blog's API lists `live` as its posts. */
async function siteWithPosts(live: { slug: string; language: string; title: string }[]) {
  const html = await pagesWithPosts(live)
  return async (path: string) => postLines(await html(path))
}

/** The post lines in `html`, each as its text and where it links to. */
function postLines(html: string) {
  return [...html.matchAll(/<p\b[^>]*data-e2e="post-line"[^>]*>([\s\S]*?)<\/p>/g)]
    .map(([, line]) => ({
      text: line.replace(/<[^>]*>/g, ``),
      href: line.match(/href="([^"]*)"/)?.[1],
    }))
}

/** Reads the HTML of a page while the blog's API lists `live` as its posts. */
async function pagesWithPosts(live: { slug: string; language: string; title: string }[]) {
  const posts = live.map(({ slug, language, title }) => ({
    slug,
    language,
    title,
    description: slug,
    topic: null,
    publishedAt: `2026-12-28T06:00:00.000Z`,
    updatedAt: null,
    readingMinutes: 4,
    coverUrl: null,
    coverFile: null,
  }))
  const handler = new App<State>()
    .use(pageMiddleware(config, () => Promise.resolve(Response.json({ ticket: `t` })), () => true))
    .use(await blogLinkMiddleware(config, () => Promise.resolve(Response.json({ posts }))))
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .get(`{/:lang}?/alternatives`, hub.GET!)
    .get(`{/:lang}?/alternatives/:slug`, comparison.GET!)
    .get(`{/:lang}?/features/:slug`, feature.GET!)
    .get(`{/:lang}?/for/:slug`, audience.GET!)
    .handler()
  return async (path: string) => {
    const response = await handler(
      new Request(`${site}${path}`, { headers: { accept: `text/html` } }),
      info,
    )
    expect(response.status).toBe(200)
    return await response.text()
  }
}

type EnglishPath = Exclude<
  keyof typeof POST_LINES,
  `/${`de` | `ru` | `es` | `fr` | `pt-BR` | `ja` | `ar` | `zh-CN`}/${string}`
>

describe(`the lines that send a reader to a blog post`, () => {
  it(`link the post from each page where a reader would want it`, async () => {
    const lines = await siteWith([
      YNAB,
      SELF_HOSTED,
      ENVELOPES,
      SPLIT_BILLS,
      TELEGRAM_BOT,
      SPREADSHEET,
    ])

    const expected: Record<EnglishPath, { text: string; slug: string }> = {
      "/alternatives": {
        text: `Want to host it yourself? Read about the best self-hosted budget apps.`,
        slug: SELF_HOSTED,
      },
      "/alternatives/ynab-multiple-currencies": {
        text: `Staying on YNAB? Read how to use multiple currencies in YNAB.`,
        slug: YNAB,
      },
      "/alternatives/actual-budget": {
        text: `Staying on Actual Budget with more than one currency? ` +
          `See how the Actual Budget workaround plays out over a month.`,
        slug: YNAB,
      },
      "/alternatives/firefly-iii-vs-actual-budget-vs-sure": {
        text: `For a wider list that includes ezBookkeeping, see the best self-hosted budget apps.`,
        slug: SELF_HOSTED,
      },
      "/features/multi-currency": {
        text: `From the blog: does YNAB support multiple currencies?`,
        slug: YNAB,
      },
      "/features/budgets": {
        text: `Not sure which method suits you? ` +
          `Compare envelope budgeting vs zero-based budgeting.`,
        slug: ENVELOPES,
      },
      "/features/self-hosting": {
        text: `Still choosing what to host? Here you can compare the best self-hosted budget apps.`,
        slug: SELF_HOSTED,
      },
      "/features/telegram-bot": {
        text: `Rather use another bot, or none? Read how to track expenses in a Telegram bot.`,
        slug: TELEGRAM_BOT,
      },
      "/for/couples": {
        text: `Two different salaries? Read how to split bills as a couple based on income.`,
        slug: SPLIT_BILLS,
      },
      "/for/expats": {
        text: `Prefer a spreadsheet? Take our free budget template for several currencies.`,
        slug: SPREADSHEET,
      },
    }
    for (const [path, { text, slug }] of Object.entries(expected)) {
      expect({ path, lines: await lines(path) }).toEqual({
        path,
        lines: [{ text, href: `/blog/${slug}` }],
      })
    }
  })

  it(`link a German post from the German pages only`, async () => {
    const lines = await siteWith([FINANZGURU, HAUSHALTSBUCH], `de`)
    const href = `/de/blog/${FINANZGURU}`

    expect(await lines(`/de/alternatives`)).toEqual([{
      text: `Du kommst von einer deutschen App? ` +
        `Lies den Vergleich: Finanzguru-Alternativen mit Open Source.`,
      href,
    }])
    const hosting = `/de/blog/${HAUSHALTSBUCH}`
    expect(await lines(`/de/alternatives/firefly-iii-vs-actual-budget-vs-sure`)).toEqual([{
      text: `Was Strom und Server im Monat kosten, steht hier: Haushaltsbuch selbst hosten.`,
      href: hosting,
    }])
    expect(await lines(`/de/features/self-hosting`)).toEqual([{
      text: `Du überlegst noch? Hier steht, was es kostet, ein Haushaltsbuch selbst zu hosten.`,
      href: hosting,
    }])
    expect(await lines(`/alternatives`)).toEqual([])
    expect(await lines(`/for/couples`)).toEqual([])
    expect(await lines(`/features/self-hosting`)).toEqual([])
  })

  it(`link a Russian post from the Russian pages only`, async () => {
    const lines = await siteWith([FAMILY_BUDGET], `ru`)
    const href = `/ru/blog/${FAMILY_BUDGET}`

    expect(await lines(`/ru/features/budgets`)).toEqual([{
      text: `Не знаете, какие лимиты поставить? ` +
        `Прочитайте, как вести семейный бюджет, с таблицей и примером на месяц.`,
      href,
    }])
    expect(await lines(`/ru/for/families`)).toEqual([{
      text: `Начинаете с нуля? Посмотрите, как вести семейный бюджет в таблице.`,
      href,
    }])
    expect(await lines(`/for/couples`)).toEqual([])
    expect(await lines(`/for/families`)).toEqual([])
  })

  it(`link the post on splitting bills from the couples page of each language that has it`, async () => {
    const expected = {
      es: {
        text:
          `¿Cobráis distinto? Aquí tenéis cómo dividir los gastos en pareja según los ingresos.`,
        slug: `como-dividir-los-gastos-en-pareja-segun-ingresos`,
      },
      fr: {
        text:
          `Deux salaires différents ? Voici comment partager les dépenses au prorata des revenus.`,
        slug: `comment-partager-les-depenses-en-couple-au-prorata`,
      },
      "pt-BR": {
        text:
          `Salários diferentes? Veja como dividir as contas do casal de forma proporcional à renda.`,
        slug: `como-dividir-as-contas-do-casal-proporcional-a-renda`,
      },
      ja: {
        text: `手取りに差がある二人には、共働きの生活費を収入の割合で分担する計算方法をどうぞ。`,
        slug: `tomobataraki-seikatsuhi-buntan`,
      },
      de: {
        text:
          `Ihr verdient unterschiedlich viel? So könnt ihr die Kosten als Paar nach Gehalt aufteilen.`,
        slug: `kosten-aufteilen-paar-nach-gehalt`,
      },
      ru: {
        text: `Доходы разные? Посчитайте, как делить расходы в паре по доходу.`,
        slug: `kak-delit-rashody-po-dohodu`,
      },
      ar: {
        text: `هل يختلف راتباكما؟ إليكما طريقة تقسيم المصاريف بين الزوجين حسب الدخل.`,
        slug: `taqsim-almasarif-bayn-alzawjayn`,
      },
      "zh-CN": {
        text: `两个人收入不一样？看看同居费用怎么按收入比例分摊。`,
        slug: `qinglv-tongju-feiyong-anshouru-fentan`,
      },
    }
    for (const [language, { text, slug }] of Object.entries(expected)) {
      const lines = await siteWith([slug], language)
      const path = `/${language}/for/couples`
      expect({ path, lines: await lines(path) }).toEqual({
        path,
        lines: [{ text, href: `/${language}/blog/${slug}` }],
      })
      expect(await lines(`/for/couples`)).toEqual([])
    }
  })

  it(`link the budget spreadsheet from the expats page of each language that has it`, async () => {
    const expected = {
      de: {
        text:
          `Lieber eine Tabelle? Hier ist eine kostenlose Haushaltsbuch-Vorlage für mehrere Währungen.`,
        slug: `haushaltsbuch-excel-vorlage-mehrere-waehrungen`,
      },
      es: {
        text:
          `¿Prefieres una hoja de cálculo? Descarga la plantilla gratis de presupuesto familiar en varias monedas.`,
        slug: `plantilla-presupuesto-familiar-varias-monedas`,
      },
      fr: {
        text:
          `Vous préférez un tableur ? Voici un tableau de budget Excel gratuit pour plusieurs devises.`,
        slug: `tableau-budget-excel-plusieurs-devises`,
      },
      "pt-BR": {
        text: `Prefere uma planilha? Baixe o modelo grátis de gastos mensais em várias moedas.`,
        slug: `planilha-de-gastos-em-varias-moedas`,
      },
      ja: {
        text: `表計算で管理したい方には、外貨対応の無料の家計簿テンプレートをどうぞ。`,
        slug: `gaika-taio-kakeibo-template`,
      },
      ar: {
        text: `هل تفضّل جدول Excel؟ إليك قالبًا مجانيًا للمصاريف الشهرية بعدة عملات.`,
        slug: `jadwal-almasarif-alshahriya-excel`,
      },
      "zh-CN": {
        text: `更习惯用表格？试试免费的多币种家庭收支表。`,
        slug: `duobizhong-jiating-shouzhibiao`,
      },
      ru: {
        text: `Привыкли к таблицам? Возьмите бесплатный шаблон учёта расходов в разных валютах.`,
        slug: `tablica-ucheta-rashodov-v-raznyh-valyutah`,
      },
    }
    for (const [language, { text, slug }] of Object.entries(expected)) {
      const lines = await siteWith([slug], language)
      const path = `/${language}/for/expats`
      expect({ path, lines: await lines(path) }).toEqual({
        path,
        lines: [{ text, href: `/${language}/blog/${slug}` }],
      })
    }
  })

  it(`link the post on Telegram bots from the bot's page of each language that has it`, async () => {
    const expected = {
      es: {
        text: `¿Otro bot, o ninguno? Lee cómo llevar tus gastos con un bot de Telegram.`,
        slug: `bot-de-telegram-para-gastos`,
      },
      fr: {
        text: `Un autre bot, ou aucun ? Voyez comment suivre son budget avec un bot Telegram.`,
        slug: `bot-telegram-budget-depenses`,
      },
      "pt-BR": {
        text: `Outro bot, ou nenhum? Leia como controlar os gastos com um bot no Telegram.`,
        slug: `bot-de-gastos-no-telegram`,
      },
      ja: {
        text:
          `ほかのボットや、ボットなしの方法も知りたい方は、Telegramのボットで家計簿をつける方法をどうぞ。`,
        slug: `telegram-kakeibo-bot`,
      },
      de: {
        text:
          `Lieber ein anderer Bot oder gar keiner? Lies, wie du Ausgaben mit einem Telegram-Bot trackst.`,
        slug: `ausgaben-tracken-telegram-bot`,
      },
      ru: {
        text:
          `Нужен другой бот или никакой? Прочитайте, как выбрать телеграм-бота для учёта расходов.`,
        slug: `telegram-bot-dlya-ucheta-rashodov`,
      },
      ar: {
        text: `تفضّل بوتًا آخر، أو لا بوت أصلًا؟ اقرأ كيف تسجّل المصاريف في بوت تيليجرام.`,
        slug: `tasjil-almasarif-bot-telegram`,
      },
      "zh-CN": {
        text: `想用别的机器人，或者干脆不用？看看 Telegram 记账机器人怎么选。`,
        slug: `telegram-jizhang-jiqiren`,
      },
    }
    for (const [language, { text, slug }] of Object.entries(expected)) {
      const lines = await siteWith([slug], language)
      const path = `/${language}/features/telegram-bot`
      expect({ path, lines: await lines(path) }).toEqual({
        path,
        lines: [{ text, href: `/${language}/blog/${slug}` }],
      })
      expect(await lines(`/features/telegram-bot`)).toEqual([])
    }
  })

  it(`are absent on a German page while only the English posts are live`, async () => {
    const lines = await siteWith([
      YNAB,
      SELF_HOSTED,
      ENVELOPES,
      SPLIT_BILLS,
      TELEGRAM_BOT,
      SPREADSHEET,
    ])

    for (const path of Object.keys(POST_LINES)) {
      const german = `/de${path.replace(/^\/(de|ru|es|fr|pt-BR|ja|ar|zh-CN)\//, `/`)}`
      expect({ german, lines: await lines(german) }).toEqual({ german, lines: [] })
    }
  })

  it(`are absent while the post they name is not live, whatever else the blog has`, async () => {
    const lines = await siteWith([YNAB])

    expect(await lines(`/features/multi-currency`)).toHaveLength(1)
    expect(await lines(`/for/expats`)).toEqual([])
    expect(await lines(`/features/self-hosting`)).toEqual([])
    expect(await lines(`/alternatives`)).toEqual([])
  })
})

/** The repository's own posts: which article a slug is a translation of, and its title. */
const seedPosts = (await readSeedPosts(denoFileSystem)).map(({ fields, translationOf }) => ({
  slug: fields.slug,
  language: fields.language,
  title: fields.title,
  original: translationOf ?? fields.slug,
}))

const ZENMONEY = `kak-perenesti-dannye-iz-dzen-mani`
const WITHDRAWALS = `how-to-track-atm-withdrawals-in-a-budget`
const SHARED_BUDGET = `share-a-budget-without-sharing-every-transaction`
const EVERY_LANGUAGE: readonly Language[] = LANGUAGES
const TRANSLATED = EVERY_LANGUAGE.filter((language) => language !== `en`)

/** Each page that names a guide by its title, the guide's original, and the languages it does so in. */
const GUIDE_PLACEMENTS: [path: string, original: string, languages: readonly Language[]][] = [
  [`/alternatives/ynab-multiple-currencies`, YNAB, TRANSLATED],
  [`/alternatives`, SELF_HOSTED, TRANSLATED.filter((language) => language !== `de`)],
  [
    `/alternatives/firefly-iii-vs-actual-budget-vs-sure`,
    SELF_HOSTED,
    TRANSLATED.filter((language) => language !== `de`),
  ],
  [`/alternatives/actual-budget`, SELF_HOSTED, TRANSLATED],
  [`/alternatives/zenmoney-alternative`, ZENMONEY, EVERY_LANGUAGE],
  [`/features/transfers`, WITHDRAWALS, EVERY_LANGUAGE],
  [`/features/multi-currency`, YNAB, TRANSLATED],
  [`/features/budgets`, ENVELOPES, TRANSLATED.filter((language) => language !== `ru`)],
  [`/features/self-hosting`, SELF_HOSTED, TRANSLATED.filter((language) => language !== `de`)],
  [`/for/couples`, SHARED_BUDGET, EVERY_LANGUAGE],
]

const address = (language: Language, path: string) =>
  language === `en` ? path : `/${language}${path}`

describe(`the lines that name a guide by its title`, () => {
  it(`link the guide's edition in the page's language, on each page and in each language`, async () => {
    const lines = await siteWithPosts(seedPosts)
    for (const [path, original, languages] of GUIDE_PLACEMENTS) {
      for (const language of languages) {
        const page = address(language, path)
        const guide = seedPosts.find((post) =>
          post.original === original && post.language === language
        )!
        const line = (await lines(page)).at(-1)
        expect({ page, href: line?.href }).toEqual({
          page,
          href: address(language, `/blog/${guide.slug}`),
        })
        expect(line?.text.endsWith(guide.title)).toBe(true)
      }
    }
  })

  it(`are absent while only that edition is missing, with every other post live`, async () => {
    for (const language of EVERY_LANGUAGE) {
      const placements = GUIDE_PLACEMENTS.filter(([, , languages]) => languages.includes(language))
      const missing = new Set(placements.map(([, original]) => original))
      const lines = await siteWithPosts(
        seedPosts.filter((post) => post.language !== language || !missing.has(post.original)),
      )
      for (const [path] of placements) {
        const page = address(language, path)
        // The couples page keeps its first line, on splitting bills.
        expect({ page, count: (await lines(page)).length })
          .toEqual({ page, count: path === `/for/couples` ? 1 : 0 })
      }
    }
  })

  it(`read as a sentence in Arabic, French and Japanese`, async () => {
    const lines = await siteWithPosts(seedPosts)

    expect(await lines(`/ar/alternatives/ynab-multiple-currencies`)).toEqual([{
      text: `من المدونة: هل يدعم YNAB أكثر من عملة في ميزانية واحدة؟`,
      href: `/ar/blog/does-ynab-support-multiple-currencies-ar`,
    }])
    expect(await lines(`/fr/alternatives/ynab-multiple-currencies`)).toEqual([{
      text: `Sur le blog\u00a0: Peut-on gérer plusieurs devises dans YNAB\u00a0?`,
      href: `/fr/blog/does-ynab-support-multiple-currencies-fr`,
    }])
    expect(await lines(`/ja/alternatives/ynab-multiple-currencies`)).toEqual([{
      text: `ブログから：YNABで複数の通貨を管理できる？`,
      href: `/ja/blog/does-ynab-support-multiple-currencies-ja`,
    }])
  })

  it(`give the couples page a second line under its own block, after the one on splitting bills`, async () => {
    const lines = await siteWithPosts(seedPosts)

    expect(await lines(`/ar/for/couples`)).toEqual([
      {
        text: `هل يختلف راتباكما؟ إليكما طريقة تقسيم المصاريف بين الزوجين حسب الدخل.`,
        href: `/ar/blog/taqsim-almasarif-bayn-alzawjayn`,
      },
      {
        text: `من المدونة: ميزانية الأسرة المشتركة دون كشف كل مصروف`,
        href: `/ar/blog/mizaniyat-alusra-wa-khususiyat-almasarif`,
      },
    ])
    expect(await lines(`/ar/for/families`)).toEqual([])
  })

  it(`leave the pages with a line of their own as they were`, async () => {
    const lines = await siteWithPosts(seedPosts)
    const hrefs = async (path: string) => (await lines(path)).map(({ href }) => href)

    expect(await hrefs(`/alternatives`)).toEqual([`/blog/${SELF_HOSTED}`])
    expect(await hrefs(`/alternatives/ynab-multiple-currencies`)).toEqual([`/blog/${YNAB}`])
    expect(await hrefs(`/alternatives/actual-budget`)).toEqual([`/blog/${YNAB}`])
    expect(await hrefs(`/de/alternatives`)).toEqual([`/de/blog/${FINANZGURU}`])
    expect(await hrefs(`/de/alternatives/firefly-iii-vs-actual-budget-vs-sure`))
      .toEqual([`/de/blog/${HAUSHALTSBUCH}`])
    expect(await hrefs(`/de/features/self-hosting`)).toEqual([`/de/blog/${HAUSHALTSBUCH}`])
    expect(await hrefs(`/ru/features/budgets`)).toEqual([`/ru/blog/${FAMILY_BUDGET}`])
  })

  it(`come before the link to the code on every feature page that has one`, async () => {
    const html = await pagesWithPosts(seedPosts)
    for (const slug of [`multi-currency`, `budgets`, `self-hosting`, `telegram-bot`, `transfers`]) {
      const page = await html(`/de/features/${slug}`)
      const line = page.indexOf(`data-e2e="post-line"`)
      expect({ slug, line: line > 0, first: line < page.indexOf(`data-e2e="feature-page-code"`) })
        .toEqual({ slug, line: true, first: true })
    }
  })

  it(`link the guide on leaving Zenmoney from the section on moving over`, async () => {
    const html = await pagesWithPosts(seedPosts)
    const page = await html(`/ru/alternatives/zenmoney-alternative`)
    const moving = page.match(/<section id="moving"[\s\S]*?<\/section>/)?.[0] ?? ``

    expect(postLines(moving).map(({ href }) => href)).toEqual([`/ru/blog/${ZENMONEY}`])
    expect(postLines(page)).toHaveLength(1)
  })
})

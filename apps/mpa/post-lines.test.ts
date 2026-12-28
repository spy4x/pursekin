import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App } from "@spy4x/preact-server"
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

/** Reads the post line of a page while the blog's API lists `slugs` as live posts in `language`. */
async function siteWith(slugs: string[], language = `en`) {
  const posts = slugs.map((slug) => ({
    slug,
    language,
    title: slug,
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
  /** The page's post lines, each as its text and where it links to. */
  return async (path: string) => {
    const response = await handler(
      new Request(`${site}${path}`, { headers: { accept: `text/html` } }),
      info,
    )
    expect(response.status).toBe(200)
    const html = await response.text()
    return [...html.matchAll(/<p\b[^>]*data-e2e="post-line"[^>]*>([\s\S]*?)<\/p>/g)]
      .map(([, line]) => ({
        text: line.replace(/<[^>]*>/g, ``),
        href: line.match(/href="([^"]*)"/)?.[1],
      }))
  }
}

type EnglishPath = Exclude<
  keyof typeof POST_LINES,
  `/${`de` | `ru` | `es` | `fr` | `pt-BR` | `ja` | `ar` | `zh-CN`}/${string}`
>

describe(`the lines that send a reader to a blog post`, () => {
  it(`link the post from each page where a reader would want it`, async () => {
    const lines = await siteWith([YNAB, SELF_HOSTED, ENVELOPES, SPLIT_BILLS])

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
      "/for/couples": {
        text: `Two different salaries? Read how to split bills as a couple based on income.`,
        slug: SPLIT_BILLS,
      },
      "/for/expats": {
        text: `From the blog: budgeting in two currencies with YNAB.`,
        slug: YNAB,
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

  it(`are absent on a German page while only the English posts are live`, async () => {
    const lines = await siteWith([YNAB, SELF_HOSTED, ENVELOPES, SPLIT_BILLS])

    for (const path of Object.keys(POST_LINES)) {
      const german = `/de${path.replace(/^\/(de|ru|es|fr|pt-BR|ja|ar|zh-CN)\//, `/`)}`
      expect({ german, lines: await lines(german) }).toEqual({ german, lines: [] })
    }
  })

  it(`are absent while the post they name is not live, whatever else the blog has`, async () => {
    const lines = await siteWith([YNAB])

    expect(await lines(`/for/expats`)).toHaveLength(1)
    expect(await lines(`/features/self-hosting`)).toEqual([])
    expect(await lines(`/alternatives`)).toEqual([])
  })
})

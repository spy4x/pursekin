import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { denoFileSystem } from "@spy4x/platform/server/deno-fs"
import { BLOG_INTRO_MAX_LENGTH } from "@domain/blog"
import {
  loadsBlogPostFiles,
  parseSeedPost,
  readSeedPosts,
  SEED_TLDR_MAX,
  SEED_TLDR_MIN,
  type SeedPost,
  SeedPostError,
} from "./seed-posts.ts"

/**
 * A valid post file named `<slug>.md`, with `extra` front matter lines and no `omit` keys. A
 * translation (an `extra` line `translationOf:`) gets no cover, as it shares its original's.
 */
function file(slug = `hello`, extra: string[] = [], omit: string[] = []): [string, string] {
  const translation = extra.some((line) => line.startsWith(`translationOf:`))
  const lines = [
    `slug: ${slug}`,
    `language: en`,
    `title: Hello`,
    `description: A short description.`,
    `tldr:`,
    `  - One.`,
    `  - Two.`,
    `intro: The sentences that open the newsletter.`,
    ...(translation ? [] : [`cover: covers/${slug}.svg`]),
    `coverAlt: A seedling in a pot.`,
    `author: Anton Shubin`,
    `publishAt: 2026-11-01T09:00:00Z`,
  ].filter((line) => !omit.includes(line.split(`:`)[0].trim()))
    .filter((line) => !(omit.includes(`tldr`) && line.startsWith(`  - `)))
    .concat(extra)
  return [`${slug}.md`, `---\n${lines.join(`\n`)}\n---\n\nThe body.\n`]
}

/** A folder holding `files`, as the loader reads one. */
function folder(files: [string, string][]) {
  const byName = new Map(files)
  return {
    readDir: () =>
      Promise.resolve(
        [...byName.keys()].map((name) => ({ name, isFile: true, isDirectory: false })),
      ),
    readText: (path: string) => Promise.resolve(byName.get(path.split(`/`).pop()!) ?? null),
  }
}

/**
 * Phrases that open a paragraph about the post itself ("This post is for…"), in every language
 * the posts use. A post opens with its point instead: `owner-voice`, "Every text".
 */
const SELF_DESCRIPTIONS = Object.values({
  en: [
    `This post is`,
    `In this post`,
    `I'll show`,
    `What is it about?`,
    `Who is it for?`,
    `It is for`,
  ],
  ru: [`Этот текст для`, `Статья для`, `Пост для`, `В этом посте`],
  es: [`Este artículo es para`, `Esto es para`, `Este post sirve`, `Es para`],
  de: [
    `Dieser Beitrag ist für`,
    `Dieser Artikel ist für`,
    `Dieser Text ist für`,
    `Der Beitrag richtet sich`,
    `Sie richtet sich an`,
  ],
  "pt-BR": [`Este texto é para`, `Este post é para`, `É para quem`],
  ar: [`هذا المقال ل`, `المقال للمطوّرين`],
  fr: [`Cet article s'adresse`, `Ce billet s'adresse`, `Elle s'adresse`],
  ja: [`この記事は`, `この記事の読者は`, `この記事では`, `対象は`],
  "zh-CN": [`这篇文章写给`],
}).flat()

/**
 * Each paragraph of the post's intro and opening (its body before the first `## ` heading) that
 * starts with a phrase about the post itself, as `<file>: <paragraph>`.
 */
function selfDescriptions(post: SeedPost): string[] {
  const opening = post.fields.bodyMd.split(/^## /m)[0]
  return [post.fields.intro ?? ``, ...opening.split(/\n\s*\n/)]
    .map((paragraph) => paragraph.trim().replaceAll(`’`, `'`))
    .filter((paragraph) => SELF_DESCRIPTIONS.some((phrase) => paragraph.startsWith(phrase)))
    .map((paragraph) => `${post.file}: ${paragraph}`)
}

/** A post whose body is `body`, and whose intro is `intro` when given. */
function postWith(body: string, intro?: string): SeedPost {
  const [name, text] = intro ? file(`hello`, [`intro: ${intro}`], [`intro`]) : file()
  return parseSeedPost(name, text.replace(`The body.\n`, body))
}

/** Every post file of Pursekin's, sorted; a new post adds its own line. */
const PURSEKIN_POSTS: string[] = [
  `ausgaben-tracken-telegram-bot.md`,
  `best-self-hosted-budget-apps-ar.md`,
  `best-self-hosted-budget-apps-de.md`,
  `best-self-hosted-budget-apps-es.md`,
  `best-self-hosted-budget-apps-fr.md`,
  `best-self-hosted-budget-apps-ja.md`,
  `best-self-hosted-budget-apps-pt-br.md`,
  `best-self-hosted-budget-apps-ru.md`,
  `best-self-hosted-budget-apps-zh-cn.md`,
  `best-self-hosted-budget-apps.md`,
  `bot-de-gastos-no-telegram.md`,
  `bot-de-telegram-para-gastos.md`,
  `bot-telegram-budget-depenses.md`,
  `budget-commun-en-couple-sans-tout-montrer.md`,
  `comment-partager-les-depenses-en-couple-au-prorata.md`,
  `como-anotar-gastos-em-dinheiro-saque.md`,
  `como-dividir-as-contas-do-casal-proporcional-a-renda.md`,
  `como-dividir-los-gastos-en-pareja-segun-ingresos.md`,
  `como-llevar-las-cuentas-en-pareja-sin-compartirlo-todo.md`,
  `como-organizar-as-financas-do-casal-sem-mostrar-tudo.md`,
  `control-de-gastos-en-efectivo-retiros-cajero.md`,
  `does-ynab-support-multiple-currencies-ar.md`,
  `does-ynab-support-multiple-currencies-de.md`,
  `does-ynab-support-multiple-currencies-es.md`,
  `does-ynab-support-multiple-currencies-fr.md`,
  `does-ynab-support-multiple-currencies-ja.md`,
  `does-ynab-support-multiple-currencies-pt-br.md`,
  `does-ynab-support-multiple-currencies-ru.md`,
  `does-ynab-support-multiple-currencies-zh-cn.md`,
  `does-ynab-support-multiple-currencies.md`,
  `duobizhong-jiating-shouzhibiao.md`,
  `envelope-vs-zero-based-budgeting-ar.md`,
  `envelope-vs-zero-based-budgeting-de.md`,
  `envelope-vs-zero-based-budgeting-es.md`,
  `envelope-vs-zero-based-budgeting-fr.md`,
  `envelope-vs-zero-based-budgeting-ja.md`,
  `envelope-vs-zero-based-budgeting-pt-br.md`,
  `envelope-vs-zero-based-budgeting-ru.md`,
  `envelope-vs-zero-based-budgeting-zh-cn.md`,
  `envelope-vs-zero-based-budgeting.md`,
  `finanzguru-alternative-open-source-ar.md`,
  `finanzguru-alternative-open-source-en.md`,
  `finanzguru-alternative-open-source-es.md`,
  `finanzguru-alternative-open-source-fr.md`,
  `finanzguru-alternative-open-source-ja.md`,
  `finanzguru-alternative-open-source-pt-br.md`,
  `finanzguru-alternative-open-source-ru.md`,
  `finanzguru-alternative-open-source-zh-cn.md`,
  `finanzguru-alternative-open-source.md`,
  `fuqi-jizhang-bu-gongkai-mei-yi-bi.md`,
  `gaika-taio-kakeibo-template.md`,
  `gemeinsames-haushaltsbuch-ohne-alles-zu-teilen.md`,
  `haushaltsbuch-bargeld-abheben.md`,
  `haushaltsbuch-excel-vorlage-mehrere-waehrungen.md`,
  `haushaltsbuch-selbst-hosten-ar.md`,
  `haushaltsbuch-selbst-hosten-en.md`,
  `haushaltsbuch-selbst-hosten-es.md`,
  `haushaltsbuch-selbst-hosten-fr.md`,
  `haushaltsbuch-selbst-hosten-ja.md`,
  `haushaltsbuch-selbst-hosten-pt-br.md`,
  `haushaltsbuch-selbst-hosten-ru.md`,
  `haushaltsbuch-selbst-hosten-zh-cn.md`,
  `haushaltsbuch-selbst-hosten.md`,
  `how-to-split-bills-as-a-couple-based-on-income.md`,
  `how-to-track-atm-withdrawals-in-a-budget.md`,
  `jadwal-almasarif-alshahriya-excel.md`,
  `kak-delit-rashody-po-dohodu.md`,
  `kak-perenesti-dannye-iz-dzen-mani-ar.md`,
  `kak-perenesti-dannye-iz-dzen-mani-de.md`,
  `kak-perenesti-dannye-iz-dzen-mani-en.md`,
  `kak-perenesti-dannye-iz-dzen-mani-es.md`,
  `kak-perenesti-dannye-iz-dzen-mani-fr.md`,
  `kak-perenesti-dannye-iz-dzen-mani-ja.md`,
  `kak-perenesti-dannye-iz-dzen-mani-pt-br.md`,
  `kak-perenesti-dannye-iz-dzen-mani-zh-cn.md`,
  `kak-perenesti-dannye-iz-dzen-mani.md`,
  `kak-vesti-semeynyy-byudzhet-ar.md`,
  `kak-vesti-semeynyy-byudzhet-de.md`,
  `kak-vesti-semeynyy-byudzhet-en.md`,
  `kak-vesti-semeynyy-byudzhet-es.md`,
  `kak-vesti-semeynyy-byudzhet-fr.md`,
  `kak-vesti-semeynyy-byudzhet-ja.md`,
  `kak-vesti-semeynyy-byudzhet-pt-br.md`,
  `kak-vesti-semeynyy-byudzhet-zh-cn.md`,
  `kak-vesti-semeynyy-byudzhet.md`,
  `kak-vesti-uchet-nalichnyh-deneg.md`,
  `kakeibo-atm-hikidashi.md`,
  `kakeibo-fufu-kyoyu-betsu-saifu.md`,
  `kosten-aufteilen-paar-nach-gehalt.md`,
  `mizaniyat-alusra-wa-khususiyat-almasarif.md`,
  `multi-currency-budget-spreadsheet.md`,
  `planilha-de-gastos-em-varias-moedas.md`,
  `plantilla-presupuesto-familiar-varias-monedas.md`,
  `qinglv-tongju-feiyong-anshouru-fentan.md`,
  `qu-qian-zenme-jizhang.md`,
  `share-a-budget-without-sharing-every-transaction.md`,
  `sovmestnyy-byudzhet-i-lichnye-raskhody.md`,
  `suivre-depenses-en-especes-retrait-budget.md`,
  `tableau-budget-excel-plusieurs-devises.md`,
  `tablica-ucheta-rashodov-v-raznyh-valyutah.md`,
  `taqsim-almasarif-bayn-alzawjayn.md`,
  `tasjil-almasarif-bot-telegram.md`,
  `tasjil-almasarif-sahb-naqdi.md`,
  `telegram-bot-dlya-ucheta-rashodov.md`,
  `telegram-jizhang-jiqiren.md`,
  `telegram-kakeibo-bot.md`,
  `tomobataraki-seikatsuhi-buntan.md`,
  `track-expenses-in-a-telegram-bot.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-ar.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-de.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-es.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-fr.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-ja.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-pt-br.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-ru.md`,
  `what-the-first-version-of-my-finance-app-got-wrong-zh-cn.md`,
  `what-the-first-version-of-my-finance-app-got-wrong.md`,
]

describe(`Seed's post files`, () => {
  it(`holds only the posts listed as Pursekin's, so a Seed sync brought none of Seed's`, async () => {
    // `.seed/skip` keeps Seed's posts out; one that slipped in would go live on Pursekin's blog.
    const posts = await readSeedPosts(denoFileSystem)
    expect(posts.map((post) => post.file).sort()).toEqual(PURSEKIN_POSTS)
  })

  it(`load with BLOG_POST_FILES or DEMO_MODE set to exactly "true", and otherwise not`, () => {
    expect(loadsBlogPostFiles({ BLOG_POST_FILES: `true`, DEMO_MODE: `` })).toBe(true)
    expect(loadsBlogPostFiles({ BLOG_POST_FILES: ``, DEMO_MODE: `true` })).toBe(true)
    for (const off of [undefined, ``, `false`, `1`, `TRUE`, `yes`]) {
      expect(loadsBlogPostFiles({ BLOG_POST_FILES: off, DEMO_MODE: off }), String(off)).toBe(false)
    }
  })

  it(`reads the front matter into the blog's fields, with newsletter off by default`, () => {
    const post = parseSeedPost(...file())

    expect(post).toMatchObject({
      fields: {
        slug: `hello`,
        language: `en`,
        title: `Hello`,
        tldr: [`One.`, `Two.`],
        intro: `The sentences that open the newsletter.`,
        coverAlt: `A seedling in a pot.`,
        coverUrl: null,
        relatedFeature: null,
      },
      coverFile: `hello.svg`,
      author: `Anton Shubin`,
      publishAt: new Date(`2026-11-01T09:00:00Z`),
      newsletter: false,
      translationOf: null,
    })
    expect(post.fields.bodyMd).toBe(`The body.\n`)
  })

  it(`reads an author link, and none when the file has no authorUrl`, () => {
    const linked = parseSeedPost(...file(`hello`, [`authorUrl: https://example.com/about`]))
    expect(linked.fields.authorUrl).toBe(`https://example.com/about`)
    expect(parseSeedPost(...file()).fields.authorUrl).toBeNull()
  })

  it(`fails on an author link that is not https, naming the file`, () => {
    expect(() => parseSeedPost(...file(`hello`, [`authorUrl: http://example.com/about`])))
      .toThrow(`hello.md: authorUrl: Enter a full https:// link`)
  })

  it(`reads a quoted date as well as an unquoted one`, () => {
    const post = parseSeedPost(
      ...file(`hello`, [`publishAt: "2026-12-01T09:00:00Z"`], [`publishAt`]),
    )

    expect(post.publishAt).toEqual(new Date(`2026-12-01T09:00:00Z`))
  })

  it(`fails on a file without front matter`, () => {
    expect(() => parseSeedPost(`hello.md`, `# Hello\n`)).toThrow(SeedPostError)
  })

  it(`fails on a missing required field, naming the file`, () => {
    expect(() => parseSeedPost(...file(`hello`, [], [`author`]))).toThrow(`hello.md: author`)
  })

  it(`fails on an unknown field, such as a misspelt one`, () => {
    expect(() => parseSeedPost(...file(`hello`, [`newsleter: true`]))).toThrow(`newsleter`)
  })

  it(`fails on a language the apps do not ship`, () => {
    expect(() => parseSeedPost(...file(`hello`, [`language: it`], [`language`]))).toThrow(
      SeedPostError,
    )
  })

  it(`fails on a field past the blog's own limit`, () => {
    const intro = [`intro: ${`a`.repeat(BLOG_INTRO_MAX_LENGTH + 1)}`]

    expect(() => parseSeedPost(...file(`hello`, intro, [`intro`]))).toThrow(
      `hello.md: intro: Keep the intro to`,
    )
  })

  it(`requires ${SEED_TLDR_MIN} to ${SEED_TLDR_MAX} "In short" points (#733)`, () => {
    const points = (n: number) => [
      `tldr:`,
      ...Array.from({ length: n }, (_, i) => `  - Point ${i}.`),
    ]
    for (const n of [SEED_TLDR_MIN - 1, SEED_TLDR_MAX + 1]) {
      expect(() => parseSeedPost(...file(`hello`, points(n), [`tldr`]))).toThrow(
        `hello.md: tldr: ${SEED_TLDR_MIN} to ${SEED_TLDR_MAX} points`,
      )
    }
    for (const n of [SEED_TLDR_MIN, SEED_TLDR_MAX]) {
      expect(parseSeedPost(...file(`hello`, points(n), [`tldr`])).fields.tldr).toHaveLength(n)
    }
  })

  it(`requires an intro and a cover description (#733)`, () => {
    expect(() => parseSeedPost(...file(`hello`, [], [`intro`]))).toThrow(`hello.md: intro`)
    expect(() => parseSeedPost(...file(`hello`, [`intro: " "`], [`intro`]))).toThrow(
      `hello.md: intro: two or three sentences`,
    )
    expect(() => parseSeedPost(...file(`hello`, [], [`coverAlt`]))).toThrow(`hello.md: coverAlt`)
    expect(() => parseSeedPost(...file(`hello`, [`coverAlt: " "`], [`coverAlt`]))).toThrow(
      `hello.md: coverAlt: what the cover shows`,
    )
  })

  it(`requires an SVG or WebP cover in covers/ of an original, and refuses one on a translation (#733)`, () => {
    expect(() => parseSeedPost(...file(`hello`, [], [`cover`]))).toThrow(
      `hello.md: cover: every post has one`,
    )
    // A product keeps its WebP covers until it redraws them.
    expect(parseSeedPost(...file(`hello`, [`cover: covers/hello.webp`], [`cover`])).coverFile)
      .toBe(`hello.webp`)
    for (
      const cover of [`covers/hello.png`, `hello.svg`, `covers/../hello.svg`, `/covers/a.svg`]
    ) {
      expect(() => parseSeedPost(...file(`hello`, [`cover: ${cover}`], [`cover`]))).toThrow(
        `hello.md: cover: an SVG or WebP file in covers/`,
      )
    }
    const translated = file(`hallo`, [
      `language: de`,
      `translationOf: hello`,
      `cover: covers/x.webp`,
    ], [
      `language`,
    ])
    expect(() => parseSeedPost(...translated)).toThrow(`hallo.md: cover: a translation shares`)
  })

  it(`gives a translation its original's cover, and a Dev.to cross-post only to an original (#733)`, async () => {
    const files = [
      file(`hello`, [`devto: true`]),
      file(`hallo`, [`language: de`, `translationOf: hello`, `devto: true`], [`language`]),
    ]
    const posts = await readSeedPosts(folder(files), `/posts`)
    expect(posts.map(({ file, coverFile, devto }) => ({ file, coverFile, devto }))).toEqual([
      { file: `hallo.md`, coverFile: `hello.svg`, devto: false },
      { file: `hello.md`, coverFile: `hello.svg`, devto: true },
    ])
    expect(parseSeedPost(...file()).devto).toBe(false)
  })

  it(`fails on a slug that is no slug`, () => {
    expect(() =>
      parseSeedPost(`Hello World.md`, file(`Hello World`, [`cover: covers/x.webp`], [`cover`])[1])
    ).toThrow(
      `Hello World.md: slug: Use lowercase`,
    )
  })

  it(`fails on a file named other than its slug`, () => {
    expect(() => parseSeedPost(`other.md`, file(`hello`)[1])).toThrow(`hello.md`)
  })

  it(`fails on a post with no body`, () => {
    const [name, text] = file()

    expect(() => parseSeedPost(name, text.replace(`The body.\n`, ``))).toThrow(`no body`)
  })

  it(`fails on a translation of a post no file holds`, async () => {
    const files = [file(`hallo`, [`language: de`, `translationOf: hello`], [`language`])]

    await expect(readSeedPosts(folder(files), `/posts`)).rejects.toThrow(`no post file hello.md`)
  })

  it(`fails on a translation in the original's language`, async () => {
    const files = [file(`hello`), file(`hello-again`, [`translationOf: hello`])]

    await expect(readSeedPosts(folder(files), `/posts`)).rejects.toThrow(`same language`)
  })

  it(`fails on a translation of a translation`, async () => {
    const files = [
      file(`hello`),
      file(`hallo`, [`language: de`, `translationOf: hello`], [`language`]),
      file(`hola`, [`language: es`, `translationOf: hallo`], [`language`]),
    ]

    await expect(readSeedPosts(folder(files), `/posts`)).rejects.toThrow(`is a translation itself`)
  })

  it(`fails on two translations of one post into the same language`, async () => {
    const files = [
      file(`hello`),
      file(`hallo`, [`language: de`, `translationOf: hello`], [`language`]),
      file(`guten-tag`, [`language: de`, `translationOf: hello`], [`language`]),
    ]

    await expect(readSeedPosts(folder(files), `/posts`)).rejects.toThrow(`another de translation`)
  })

  it(`skips the folder's README and files that are not Markdown`, async () => {
    const files: [string, string][] = [file(`hello`), [`README.md`, `# Posts\n`], [`x.txt`, `x`]]

    expect((await readSeedPosts(folder(files), `/posts`)).map((post) => post.file)).toEqual([
      `hello.md`,
    ])
  })
})

describe(`A post's opening (#1155)`, () => {
  it(`no post file opens with a paragraph about the post itself`, async () => {
    const posts = await readSeedPosts(denoFileSystem)
    expect(posts.flatMap(selfDescriptions)).toEqual([])
  })

  const examples = {
    en: `This post is for founders who fixed an account with raw SQL.`,
    ru: `Этот текст для основателей и разработчиков.`,
    es: `Este artículo es para quien construye un producto para equipos.`,
    de: `Dieser Beitrag ist für Entwickler, die Ctrl+K einbauen.`,
    "pt-BR": `Este texto é para quem está colocando Ctrl+K no próprio app.`,
    ar: `هذا المقال للمطوّرين الذين يضيفون Ctrl+K إلى تطبيقهم.`,
    fr: `Cet article s’adresse aux développeurs qui ajoutent Ctrl+K.`,
    ja: `この記事は、Ctrl+Kを付けようとしている開発者のためのものです。`,
    "zh-CN": `这篇文章写给正在加 Ctrl+K 的开发者。`,
  }
  for (const [language, paragraph] of Object.entries(examples)) {
    it(`flags an opening paragraph about the post in ${language}, naming the file`, () => {
      const post = postWith(`Seed ships a palette.\n\n${paragraph}\n\n## How\n\nText.\n`)
      expect(selfDescriptions(post)).toEqual([`hello.md: ${paragraph.replaceAll(`’`, `'`)}`])
    })
  }

  // A second paragraph can name its readers without the word "post".
  const readers = {
    en: `It is for developers weighing a SaaS starter.`,
    es: `Es para desarrolladores que están eligiendo un SaaS starter.`,
    de: `Sie richtet sich an alle, die einen SaaS-Starter auswählen.`,
    "pt-BR": `É para quem desenvolve e está escolhendo um SaaS starter.`,
    ar: `المقال للمطوّرين الذين يختارون قالب SaaS.`,
    fr: `Elle s'adresse aux développeurs qui choisissent un SaaS starter.`,
    ja: `対象は、SaaSスターターを選んでいる開発者です。`,
  }
  for (const [language, paragraph] of Object.entries(readers)) {
    it(`flags an opening paragraph about its readers in ${language}`, () => {
      const post = postWith(`You can build on a starter.\n\n${paragraph}\n\n## Why?\n\nText.\n`)
      expect(selfDescriptions(post)).toEqual([`hello.md: ${paragraph}`])
    })
  }

  it(`flags an intro that starts with a phrase about the post`, () => {
    const post = postWith(`Seed ships a palette.\n`, `In this post I'll show the palette.`)
    expect(selfDescriptions(post)).toEqual([`hello.md: In this post I'll show the palette.`])
  })

  it(`passes an opening that names the phrase only inside a paragraph`, () => {
    const post = postWith(`Seed ships a palette. This post is about it.\n\n## How\n\nText.\n`)
    expect(selfDescriptions(post)).toEqual([])
  })

  it(`passes a paragraph about the post after the first heading`, () => {
    const post = postWith(`Seed ships a palette.\n\n## Who is it for?\n\nThis post is for you.\n`)
    expect(selfDescriptions(post)).toEqual([])
  })
})

/** Code, link targets, HTML tags, bare addresses and table separators: text that is not prose. */
const NOT_PROSE =
  /```[\s\S]*?```|`[^`\n]*`|\]\([^)]*\)|<[^>\n]*>|https?:\/\/\S+|^[ \t]*\|(?:[ \t]*:?-{3,}:?[ \t]*\|)+[ \t]*$/gm

/** A space or single line break that is not a non-breaking space (U+00A0). */
const BREAKABLE_SPACE = `(?:[ \\t]+|[ \\t]*\\n[ \\t]*)`

/** Matches French punctuation or `€` after a digit separated by a breakable space. */
const BREAKABLE_FRENCH = new RegExp(
  `.{0,20}(?:\\S${BREAKABLE_SPACE}[?!:;»]|«${BREAKABLE_SPACE}|\\d${BREAKABLE_SPACE}€).{0,10}`,
  `g`,
)

/** Each place in `post` where a line break could leave French punctuation alone on a line. */
function breakableFrenchPunctuation(post: SeedPost): string[] {
  const { title, description, intro, tldr, bodyMd } = post.fields
  const texts = [title, description, intro ?? ``, ...tldr, bodyMd]
  return texts.flatMap((text) =>
    [...text.replace(NOT_PROSE, ``).matchAll(BREAKABLE_FRENCH)]
      .map(([place]) => `${post.file}: put a non-breaking space (U+00A0) in "${place}"`)
  )
}

describe(`A French post's punctuation`, () => {
  it(`never starts a line alone, in any French post`, async () => {
    const posts = (await readSeedPosts(denoFileSystem)).filter((post) =>
      post.fields.language === `fr`
    )
    expect(posts.length).toBeGreaterThan(0)
    expect(posts.flatMap(breakableFrenchPunctuation)).toEqual([])
  })

  it(`flags a line break after « and before ? : or »`, () => {
    expect(breakableFrenchPunctuation(postWith(`puis «\nImporter`)).length).toBe(1)
    expect(breakableFrenchPunctuation(postWith(`mot\n?`)).length).toBe(1)
    expect(breakableFrenchPunctuation(postWith(`mot \n:`)).length).toBe(1)
    expect(breakableFrenchPunctuation(postWith(`fin\n»`)).length).toBe(1)
  })

  it(`flags an ordinary space before : in description`, () => {
    const [name, text] = file(`hello`, [`description: "Budget : le guide."`], [`description`])
    expect(breakableFrenchPunctuation(parseSeedPost(name, text)).length).toBe(1)
  })

  it(`flags an ordinary space or line break before € in a French amount`, () => {
    expect(breakableFrenchPunctuation(postWith(`Un repas à 50 €.`)).length).toBe(1)
    expect(breakableFrenchPunctuation(postWith(`Un café à 10,50\n€.`)).length).toBe(1)
  })

  it(`passes a markdown table with a left-aligned separator`, () => {
    const table = `| Col | Val |\n| :--- | ---: |\n| A | 10\u00A0€ |`
    expect(breakableFrenchPunctuation(postWith(table))).toEqual([])
  })

  it(`passes a markdown image after a paragraph break`, () => {
    expect(breakableFrenchPunctuation(postWith(`Texte.\n\n![Alt](/img.svg)`))).toEqual([])
  })

  it(`passes a table cell with a currency symbol before digits`, () => {
    expect(breakableFrenchPunctuation(postWith(`| €2,000 | €0.98 |`)).length).toBe(0)
  })
})

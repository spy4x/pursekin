import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { findPlan, PRO_PLAN_ID } from "@domain/billing"
import type { PublicBlogPostSummary } from "@domain/blog"
import type { Language } from "@domain/identity"
import { App } from "@spy4x/preact-server"
import { blogLinkMiddleware } from "./blog.ts"
import type { MpaConfig } from "./config.ts"
import { householdValues } from "./household.ts"
import { localePath, SITE_LANGUAGES, siteTranslator } from "./languages.ts"
import { LOOP_FILES } from "./loops.ts"
import { pageMiddleware } from "./middleware.ts"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import Home from "./routes/index.tsx"
import { handler as languageGuard } from "./routes/[lang]/_middleware.ts"
import type { State } from "./utils.ts"

const config: MpaConfig = {
  apiUrl: `http://api:8000`,
  webAppOrigin: `https://www.example.com`,
  apiOrigin: `https://app.example.com`,
  demoOrigin: `https://demo.example.com`,
}
const info = {
  remoteAddr: { transport: `tcp`, hostname: `192.0.2.7`, port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** A live post of the `day`th of December. */
const post = (day: number, language: Language = `en`): PublicBlogPostSummary => ({
  slug: `${language}-post-${day}`,
  language,
  title: `${language} post ${day}`,
  description: `What post ${day} says.`,
  publishedAt: new Date(Date.UTC(2026, 11, day)).toISOString(),
  updatedAt: null,
  topic: null,
  coverUrl: null,
  coverFile: null,
  readingMinutes: 3,
})

/** The home page's markup, with the API answering `posts` as the blog's live posts. */
async function home(
  { posts = [], billing = true, language = `en` }: {
    posts?: PublicBlogPostSummary[]
    billing?: boolean
    language?: Language
  } = {},
): Promise<string> {
  const api = ((input: string | URL | Request) =>
    Promise.resolve(
      new URL(new Request(input).url).pathname === `/api/blog/posts`
        ? Response.json({ posts })
        : Response.json({ ticket: `page-ticket` }),
    )) as typeof globalThis.fetch
  const handler = new App<State>()
    .use(pageMiddleware({ ...config, billing }, api, () => true))
    .use(await blogLinkMiddleware(config, api))
    .appWrapper(view(AppWrapper))
    .layout(`*`, view(Layout))
    .route(`/`, { component: view(Home) })
    .route(`/:lang`, { component: view(Home) }, { middlewares: [languageGuard] })
    .handler()
  const response = await handler(
    new Request(`${config.webAppOrigin}${localePath(language, `/`)}`, {
      headers: { accept: `text/html` },
    }),
    info,
  )
  expect(response.status).toBe(200)
  return await response.text()
}

const mainOf = (html: string) => html.slice(html.indexOf(`<main`), html.indexOf(`</main>`))

/** The hero: everything in the page's content above its first band. */
const heroOf = (html: string) => mainOf(html).split(`<section`)[0]

/** What a reader sees of `html`: no tags, one space between words. */
const textOf = (html: string) =>
  html.replace(/<[^>]+>/g, ` `).replaceAll(`&quot;`, `"`).replaceAll(`&#39;`, `'`)
    .replaceAll(`&amp;`, `&`).replace(/\s+/g, ` `).trim()

/** The tones of the page from the top: the hero, which is plain, then each band. */
function tones(html: string): string[] {
  const bands = [...mainOf(html).matchAll(/<section\b[^>]*class="(scroll-mt-16 py-12[^"]*)"/g)]
    .map(([, classes]) =>
      classes.includes(`bg-surface`) ? `alt` : classes.includes(`site-glow`) ? `glow` : `plain`
    )
  return [`plain`, ...bands]
}

/** The entities of the page's structured data. */
function jsonLd(html: string): Record<string, unknown>[] {
  const script = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)!
  return JSON.parse(script[1])[`@graph`]
}

const POSTS = [post(5), post(4), post(3), post(2)]

describe(`the home page`, () => {
  it(`says what Pursekin is and offers the demo as the first screen's one filled button`, async () => {
    const html = await home()
    const firstScreen = html.slice(0, html.indexOf(`<section`))
    const filled = [...firstScreen.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag)
      .filter((tag) => tag.includes(`bg-primary-fill`))

    expect(textOf(heroOf(html))).toContain(`All your money in one total, in any currency`)
    expect(textOf(heroOf(html))).toContain(
      `Pursekin is an open-source, multi-currency budget app for couples, families and ` +
        `individuals. Each account keeps its own currency`,
    )
    expect(filled).toHaveLength(1)
    expect(filled[0]).toContain(`href="https://demo.example.com/try"`)
    expect(filled[0]).toContain(`data-e2e="home-demo"`)
    expect(firstScreen).toContain(`data-e2e="site-sign-up"`)
    expect(firstScreen).toContain(`data-e2e="home-sign-up"`)
  })

  it(`names the plan's price from the catalog in the hero, the plan card and the description`, async () => {
    const plan = findPlan(PRO_PLAN_ID)!
    const dollars = (amount: number) => `$${amount / 100}`
    const html = await home()

    expect(textOf(heroOf(html))).toContain(
      `${dollars(plan.amount)} a month or ${dollars(plan.yearlyAmount!)} a year for a household ` +
        `of up to ${plan.entitlements.limits.maxMembers}, tax included. ` +
        `${plan.refundDays}-day money-back guarantee.`,
    )
    expect(mainOf(html)).toContain(`data-e2e="pricing-signup"`)
    expect(html.match(/<meta name="description" content="([^"]*)"/)![1])
      .toContain(`${dollars(plan.amount)} a month for up to`)
  })

  it(`sells nothing while billing is off`, async () => {
    // The whole document: head tags, header, content, footer and structured data. `US$` is a
    // sample account's balance in a picture's description.
    const selling =
      /\/sign-up|(?<!US)\$\d|P1M|you pay|paying|refund|money-back|free trial|paid plan/i
    const html = await home({ billing: false })

    expect(html.match(selling)?.[0]).toBeUndefined()
    expect(await home()).toMatch(selling)
    expect(mainOf(html)).toContain(`data-e2e="home-demo"`)
    expect(mainOf(html)).toContain(`data-e2e="home-self-host"`)
  })

  it(`names no price and links no sign-up in any language while billing is off`, async () => {
    for (const language of SITE_LANGUAGES) {
      const html = await home({ language, billing: false })
      const { monthly, yearly } = householdValues(language)
      const found = [`/sign-up`, monthly, yearly].filter((text) => html.includes(text))

      expect({ language, found }).toEqual({ language, found: [] })
    }
  })

  it(`names the button that creates an account the same way across the page`, async () => {
    for (const language of SITE_LANGUAGES) {
      const html = await home({ language })
      const buttons = [...html.matchAll(/<a\b[^>]*\/sign-up"[^>]*>([\s\S]*?)<\/a>/g)]
        .map(([tag, label]) => ({ header: tag.includes(`site-sign-up`), label: textOf(label) }))
        // The English header is shorter on purpose: "Sign up".
        .filter(({ header }) => !(header && language === `en`))

      expect(buttons.length).toBeGreaterThanOrEqual(language === `en` ? 3 : 4)
      expect({ language, labels: [...new Set(buttons.map(({ label }) => label))] })
        .toEqual({ language, labels: [buttons[0].label] })
    }
  })

  it(`shows the three newest posts of the page's language`, async () => {
    const main = mainOf(await home({ posts: [...POSTS, post(1, `de`)] }))

    expect([...main.matchAll(/href="(\/blog\/[^"]+)"/g)].map(([, href]) => href))
      .toEqual([`/blog/en-post-5`, `/blog/en-post-4`, `/blog/en-post-3`])
    expect(main).toContain(`id="blog"`)
  })

  it(`leaves the blog out in a language with no post`, async () => {
    expect(mainOf(await home())).not.toContain(`id="blog"`)
    expect(mainOf(await home({ posts: POSTS, language: `de` }))).not.toContain(`id="blog"`)
  })

  it(`never gives two neighbouring bands the same tone, whatever bands are there`, async () => {
    for (const posts of [[], POSTS]) {
      for (const billing of [true, false]) {
        const found = tones(await home({ posts, billing }))
        expect(found.length).toBeGreaterThan(3)
        found.slice(1).forEach((tone, index) =>
          expect(tone, `posts ${posts.length}, billing ${billing}: ${found}`).not.toBe(found[index])
        )
      }
    }
  })

  for (const language of SITE_LANGUAGES) {
    it(`gives search engines the questions it shows (${language})`, async () => {
      const html = await home({ language })
      const main = mainOf(html)
      const faq = textOf(main.slice(main.indexOf(`id="faq"`)))
      const { mainEntity } = jsonLd(html).find((entity) => entity[`@type`] === `FAQPage`) as {
        mainEntity: { name: string; acceptedAnswer: { text: string } }[]
      }

      expect(mainEntity).toHaveLength(7)
      for (const { name, acceptedAnswer } of mainEntity) {
        expect(faq).toContain(textOf(name))
        expect(faq).toContain(textOf(acceptedAnswer.text))
        // A name in braces is a value nobody passed.
        expect(acceptedAnswer.text).not.toMatch(/[{}]/)
      }
    })
  }

  it(`has one h1 and no heading that skips a level`, async () => {
    const levels = [...mainOf(await home({ posts: POSTS })).matchAll(/<h([1-6])\b/g)]
      .map(([, level]) => Number(level))

    expect(levels[0]).toBe(1)
    expect(levels.filter((level) => level === 1)).toHaveLength(1)
    levels.slice(1).forEach((level, index) => expect(level - levels[index]).toBeLessThanOrEqual(1))
  })

  it(`loads the hero's picture first and every other one late, each with its size and words`, async () => {
    const pictures = [...mainOf(await home({ posts: POSTS })).matchAll(/<img\b[^>]*>/g)]
      .map(([tag]) => tag)
      // The maker's photo is decoration beside his name, so it has no words.
      .filter((tag) => !tag.includes(`/anton/`))

    expect(pictures[0]).toContain(`/shots/home-accounts-light-780.webp`)
    expect(pictures[0]).toContain(`loading="eager"`)
    for (const [index, tag] of pictures.entries()) {
      expect(tag).toMatch(/\balt="[^"]/)
      expect(tag).toMatch(/\bwidth="\d+"/)
      expect(tag).toMatch(/\bheight="\d+"/)
      if (index > 0) expect(tag).toContain(`loading="lazy"`)
    }
  })

  it(`links the header to signing in, and offers the newsletter once, in the footer`, async () => {
    const html = await home()

    expect(html.slice(0, html.indexOf(`<main`)))
      .toContain(`href="https://app.example.com/sign-in"`)
    expect(html.match(/<form\b[^>]*data-analytics-submit="newsletter-subscribe"/g)).toHaveLength(1)
    expect(html.indexOf(`footer-subscribe-email`)).toBeGreaterThan(html.indexOf(`</main>`))
  })

  it(`gives the clip a dark still for a dark page, its dark files on disk`, async () => {
    const dark = (await home()).match(/<source[^>]*realtime-loop-dark-720\.webp[^>]*>/)?.[0] ?? ``

    expect(dark).toContain(`prefers-color-scheme: dark`)
    for (const name of [`realtime-loop-dark.webm`, `realtime-loop-dark.mp4`]) {
      expect(LOOP_FILES).toContain(name)
      expect((await Deno.stat(new URL(`./media/video/${name}`, import.meta.url))).isFile).toBe(true)
    }
  })

  it(`writes the Arabic price as the plan cards do, its currency sign beside US`, async () => {
    const hero = heroOf(await home({ language: `ar` }))

    expect(textOf(hero)).toContain(siteTranslator(`ar`).t(`HomeHero.title`))
    expect(hero).toMatch(/\u200f\d+\u00a0US\$\u200e/)
    expect(hero).not.toMatch(/\u2066[^\u2069]*US\$/)
  })

  it(`reads the Arabic definition right to left inside the hero's sentence`, () => {
    // The sentence isolates it, and an isolated text takes the direction of its first letter.
    expect(siteTranslator(`ar`).t(`HomeHero.definition`)).toMatch(/^\p{Script=Arabic}/u)
  })
})

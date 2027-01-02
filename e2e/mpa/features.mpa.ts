/// <reference lib="deno.ns" />
import { expect, type Page, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"

const REPOSITORY = `https://github.com/spy4x/pursekin`
/** The repository root, where each code link's path must exist. */
const ROOT = new URL(`../../`, import.meta.url)
/** The sections of `/features`: what works today, then the questions. */
const SECTIONS = [
  `accounts`,
  `categories`,
  `transactions`,
  `transfers`,
  `budgets`,
  `goals`,
  `recurring`,
  `ai-review`,
  `multi-currency`,
  `sign-in`,
  `teams`,
  `live-sync`,
  `telegram-bot`,
  `import`,
  `no-bank-login`,
  `export`,
  `languages`,
  `deploy`,
  `faq`,
] as const

/** Runs axe-core over the whole page and returns each violation's rule and the elements it hit. */
async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).analyze()
  return result.violations.map((v) =>
    `${v.id}: ${v.nodes.map((node) => node.target.join(` `)).join(`, `)}`
  )
}

test.describe(`without JavaScript`, () => {
  test.use({ javaScriptEnabled: false })

  test(`the features page shows its heading and every in-page link lands on a section`, async ({ page }) => {
    await page.goto(`/features`)
    await expect(page.getByRole(`heading`, { level: 1 })).toHaveText(
      `What Pursekin does today, and what comes next`,
    )

    const hrefs = await page.getByRole(`navigation`, { name: `On this page` }).getByRole(`link`)
      .evaluateAll((links) => links.map((link) => link.getAttribute(`href`)!))
    expect(hrefs).toEqual(SECTIONS.map((id) => `#${id}`))
    for (const href of hrefs) {
      await expect(page.locator(`section${href}`), href).toHaveCount(1)
    }
  })

  test(`every code link opens a site docs page or a repository file or folder that exists`, async ({ page }) => {
    await page.goto(`/features`)
    const hrefs = await page.locator(`[data-e2e=feature-code-link]`)
      .evaluateAll((links) => links.map((link) => link.getAttribute(`href`)!))
    expect(hrefs.length).toBe(SECTIONS.length - 1)
    for (const href of hrefs) {
      const doc = href.match(/^\/docs\/([a-z0-9-]+)$/)
      if (doc) {
        expect(Deno.statSync(new URL(`docs/${doc[1]}.md`, ROOT)).isFile, href).toBe(true)
        expect((await page.request.get(href)).status(), href).toBe(200)
        continue
      }
      const match = href.match(new RegExp(`^${REPOSITORY}/(tree|blob)/main/(.+)$`))
      expect(match, href).not.toBeNull()
      const info = Deno.statSync(new URL(match![2], ROOT))
      expect(info.isDirectory, href).toBe(match![1] === `tree`)
    }
  })

  test(`a linked block's other links sit above its stretched heading link`, async ({ page }) => {
    await page.goto(`/features`)
    const links = page.locator(
      `section[data-e2e^=feature-] div:has(> h3 a[data-e2e=feature-more-link]) a:not(h3 a)`,
    )
    const count = await links.count()
    expect(count, `inner links found`).toBeGreaterThanOrEqual(8)
    const covered: string[] = []
    for (let i = 0; i < count; i++) {
      const link = links.nth(i)
      await link.scrollIntoViewIfNeeded()
      // A click lands on the element at the link's first line box, which may be the heading link.
      const hit = await link.evaluate((el) => {
        const rect = el.getClientRects()[0]
        const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return el.contains(top)
      })
      if (!hit) covered.push((await link.getAttribute(`href`))!)
    }
    expect(covered, `links a click would not reach, covered by the heading link`).toEqual([])
  })

  test(`the admin panel's old screenshots are gone`, async ({ page }) => {
    for (const theme of [`light`, `dark`]) {
      for (const width of [1280, 640]) {
        const path = `/shots/admin-overview-${theme}-${width}.webp`
        expect((await page.request.get(path)).status(), path).toBe(404)
      }
    }
  })

  test(`the features page fits a 375 px phone with no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`/features`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  })

  test(`the live sync page shows the realtime loop's poster, named by what the clip shows`, async ({ page }) => {
    await page.goto(`/features/live-sync`)
    await expect(
      page.locator(`[data-e2e=loop-realtime]`).getByRole(`img`, {
        name: /An expense of €64\.50 added in the left window moves the Travel budget/,
      }),
    ).toBeVisible()
  })
})

// Through the built server's own routing, which a unit test that calls a handler cannot see.
for (const path of [`/compare`, `/admin`, `/mvp`, `/features/admin`, `/de/compare`, `/de/admin`]) {
  test(`${path} answers a plain 404`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 })

    expect(response.status()).toBe(404)
  })
}

test(`the video route answers a byte range of every loop and of the demo video`, async ({ request }) => {
  const files = [
    `realtime-loop-light.webm`,
    `realtime-loop-light.mp4`,
    ...[`realtime`, `offline`, `shortcuts`].flatMap((loop) =>
      [`webm`, `mp4`].map((ext) => `${loop}-loop-dark.${ext}`)
    ),
    `demo.webm`,
    `demo.mp4`,
  ]
  for (const name of files) {
    const response = await request.get(`/video/${name}`, { headers: { Range: `bytes=0-99` } })
    expect(response.status(), name).toBe(206)
    expect((await response.body()).byteLength, name).toBe(100)
  }
  for (const removed of [`offline-loop-light.webm`, `shortcuts-loop-light.webm`]) {
    const response = await request.get(`/video/${removed}`)
    expect(response.status(), removed).toBe(404)
  }
})

test(`a dark features page plays a dark clip for every loop`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: `dark` })
  await page.goto(`/features`)
  for (const loop of [`realtime`, `offline`, `shortcuts`] as const) {
    const clip = page.locator(`[data-e2e=loop-${loop}] video`)
    await clip.scrollIntoViewIfNeeded()

    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentSrc))
      .toContain(`/video/${loop}-loop-dark.`)
  }
})

for (const theme of [`light`, `dark`] as const) {
  test(`a ${theme} page plays the home page's clip recorded in ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto(`/`)
    const clip = page.locator(`[data-e2e=loop-realtime] video`)
    await clip.scrollIntoViewIfNeeded()

    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentSrc))
      .toContain(`/video/realtime-loop-${theme}.`)
  })
}

// axe-core runs as a script in the page, so these checks keep JavaScript on: /theme.js then picks
// the theme the device asks for, as it does for most visitors.
for (const scheme of [`light`, `dark`] as const) {
  test.describe(`in the ${scheme} theme`, () => {
    test.use({ colorScheme: scheme })

    for (const width of [375, 1280]) {
      test(`axe finds no accessibility problem in the ${scheme} theme at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`/features`)
        // The dark tokens apply once /theme.js marks the root; check the page that people see.
        const root = expect(page.locator(`html`))
        await (scheme === `dark` ? root : root.not).toHaveClass(/\bdark\b/)
        expect(await violations(page)).toEqual([])
      })
    }
  })
}

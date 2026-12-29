import { expect, type Locator, test } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import en from "../../i18n/site/en.ts"
import ru from "../../i18n/site/ru.ts"
import es from "../../i18n/site/es.ts"
import de from "../../i18n/site/de.ts"
import ptBr from "../../i18n/site/pt-BR.ts"
import ar from "../../i18n/site/ar.ts"
import fr from "../../i18n/site/fr.ts"
import ja from "../../i18n/site/ja.ts"
import zhCn from "../../i18n/site/zh-CN.ts"

/**
 * One page per language: its address, the English page's address (`x-default`), its
 * direction and its heading from the language's catalog.
 */
const PAGES = [
  {
    language: `en`,
    path: `/features`,
    english: `/features`,
    dir: `ltr`,
    heading: en[`FeaturesHero.title`],
  },
  {
    language: `ru`,
    path: `/ru/features`,
    english: `/features`,
    dir: `ltr`,
    heading: ru[`FeaturesHero.title`],
  },
  { language: `es`, path: `/es`, english: `/`, dir: `ltr`, heading: es[`HomeHero.title`] },
  {
    language: `de`,
    path: `/de/features`,
    english: `/features`,
    dir: `ltr`,
    heading: de[`FeaturesHero.title`],
  },
  { language: `pt-BR`, path: `/pt-BR`, english: `/`, dir: `ltr`, heading: ptBr[`HomeHero.title`] },
  {
    language: `ar`,
    path: `/ar/features`,
    english: `/features`,
    dir: `rtl`,
    heading: ar[`FeaturesHero.title`],
  },
  { language: `fr`, path: `/fr`, english: `/`, dir: `ltr`, heading: fr[`HomeHero.title`] },
  {
    language: `ja`,
    path: `/ja/features`,
    english: `/features`,
    dir: `ltr`,
    heading: ja[`FeaturesHero.title`],
  },
  {
    language: `zh-CN`,
    path: `/zh-CN/features`,
    english: `/features`,
    dir: `ltr`,
    heading: zhCn[`FeaturesHero.title`],
  },
] as const

test.describe(`the website in every language, without JavaScript`, () => {
  test.use({ javaScriptEnabled: false })

  for (const { language, path, english, dir, heading } of PAGES) {
    test(`${path} answers in ${language}, with its own canonical address and every alternate`, async ({ page }) => {
      const response = await page.goto(path)

      expect(response?.status()).toBe(200)
      await expect(page.locator(`html`)).toHaveAttribute(`lang`, language)
      await expect(page.locator(`html`)).toHaveAttribute(`dir`, dir)
      await expect(page.getByRole(`heading`, { level: 1 })).toHaveText(heading)
      const canonical = await page.locator(`link[rel=canonical]`).getAttribute(`href`)
      expect(new URL(canonical!).pathname).toBe(path)
      await expect(page.locator(`link[rel=alternate][hreflang]`)).toHaveCount(10)
      const fallback = await page.locator(`link[rel=alternate][hreflang=x-default]`)
        .getAttribute(`href`)
      expect(new URL(fallback!).pathname).toBe(english)
    })
  }

  test(`the footer's language picker opens the same page in another language`, async ({ page }) => {
    await page.goto(`/ar/pricing`)
    await page.locator(`[data-e2e=site-languages] a[hreflang=de]`).click()

    await expect(page).toHaveURL(/\/de\/pricing$/)
    await expect(page.getByRole(`heading`, { level: 1 })).toHaveText(de[`PricingHero.titleOnce`])
    await expect(page.locator(`#plans`).getByText(`4 $ im Monat`, { exact: true })).toBeVisible()
  })

  test(`the header's language menu opens the same page in another language`, async ({ page }) => {
    await page.goto(`/pricing`)
    const menu = page.locator(`[data-e2e=site-header-languages]`)
    await menu.locator(`summary`).click()
    await menu.locator(`a[hreflang=zh-CN]`).click()

    await expect(page).toHaveURL(/\/zh-CN\/pricing$/)
    await expect(page.getByRole(`heading`, { level: 1 })).toHaveText(zhCn[`PricingHero.titleOnce`])
    await expect(page.locator(`#plans`).getByText(`每月 US$4`, { exact: true })).toBeVisible()
  })

  for (const { language, path } of PAGES) {
    test(`${path} does not scroll sideways on a 320 px phone, and still offers every language`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(path)

      expect(await page.evaluate(() => document.documentElement.scrollWidth), language).toBe(320)
      await expect(page.locator(`[data-e2e=site-languages]`)).toBeVisible()
    })
  }

  test(`a legal page stays English at a translated address and says so`, async ({ page }) => {
    await page.goto(`/de/terms`)

    await expect(page.locator(`[data-e2e=english-only]`)).toHaveText(
      de[`LegalPage.englishOnly`],
    )
    await expect(page.locator(`link[rel=alternate][hreflang]`)).toHaveCount(0)
  })

  test(`/en/pricing answers 301 to /pricing, and /xx/pricing answers 404`, async ({ request }) => {
    const english = await request.get(`/en/pricing`, { maxRedirects: 0 })
    expect(english.status()).toBe(301)
    expect(english.headers()[`location`]).toBe(`/pricing`)

    expect((await request.get(`/xx/pricing`, { maxRedirects: 0 })).status()).toBe(404)
  })

  test(`an address with a trailing slash answers 301 to the address without it`, async ({ request }) => {
    for (
      const [path, target] of [[`/pricing/`, `/pricing`], [`/de/pricing/`, `/de/pricing`], [
        `/de/`,
        `/de`,
      ]]
    ) {
      const answer = await request.get(path, { maxRedirects: 0 })
      expect(answer.status(), path).toBe(301)
      expect(answer.headers()[`location`], path).toBe(target)
      expect((await request.get(target, { maxRedirects: 0 })).status(), target).toBe(200)
    }
  })
})

// axe-core runs in the page, so this check needs JavaScript.
test(`an Arabic page, read right to left, has no accessibility violations`, async ({ page }) => {
  await page.goto(`/ar`)

  const result = await new AxeBuilder({ page }).analyze()
  expect(result.violations.map((v) => v.id)).toEqual([])
})

/**
 * How a link's text and its arrow sit on the page: the text's lines, whether the arrow is on the
 * last one, the space between the last word and the arrow in reading direction, and the height.
 */
function arrowPlace(link: Locator) {
  return link.evaluate((element) => {
    const text = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let last = text.nextNode() as Text
    while (text.nextNode()) {
      if ((text.currentNode as Text).data.trim()) last = text.currentNode as Text
    }
    const range = element.ownerDocument.createRange()
    range.selectNodeContents(last)
    const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size
    const word = /\S+\s*$/.exec(last.data)!
    range.setStart(last, word.index)
    range.setEnd(last, last.data.trimEnd().length)
    const end = range.getBoundingClientRect()
    const arrow = element.querySelector(`svg`)!.getBoundingClientRect()
    const middle = (arrow.top + arrow.bottom) / 2
    return {
      lines,
      onLastLine: middle > end.top && middle < end.bottom,
      gap: getComputedStyle(element).direction === `rtl`
        ? end.left - arrow.right
        : arrow.left - end.right,
      height: element.getBoundingClientRect().height,
    }
  })
}

for (const path of [`/ru`, `/ar`]) {
  test(`${path}: a link is 44 px high on a phone, and its arrow follows its last word when it wraps`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    const link = page.locator(`[data-e2e=home-self-host]`)

    const short = await arrowPlace(link)
    expect(short.lines).toBe(1)
    expect(short.height).toBeGreaterThanOrEqual(44)
    // The text three times over, so it wraps whatever the translation's length.
    await link.evaluate((element) => {
      const text = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        .nextNode() as Text
      text.data = Array(3).fill(text.data.trim()).join(` `)
    })
    // Every width, so that one of them has room for the last word but not for the arrow.
    for (let width = 160; width <= 320; width += 4) {
      await link.evaluate((element, width) => element.style.maxWidth = `${width}px`, width)
      const long = await arrowPlace(link)
      expect(long.lines, `lines at ${width} px`).toBeGreaterThan(1)
      expect(long.onLastLine, `the arrow is on the last line at ${width} px`).toBe(true)
      expect(long.gap, `the arrow is after the last word at ${width} px`).toBeGreaterThanOrEqual(0)
      expect(long.gap, `the arrow is next to the last word at ${width} px`).toBeLessThan(10)
    }
  })
}

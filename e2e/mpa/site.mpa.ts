import { expect, test } from "@playwright/test"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"

// The public website is plain links and forms: a visitor needs no script to get through it.
test.use({ javaScriptEnabled: false })

test("a visitor without JavaScript reads what Pursekin is on the home page and subscribes there", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Pursekin is a free, open-source (AGPL\u20113.0) finance tracker for a person or a family, in any mix of currencies: self-host it, or wait for the paid cloud.",
  )

  // The hero's "Get notified", the first of the two in the content.
  await page.getByRole("main").getByRole("link", { name: "Get notified" }).first().click()
  await expect(page).toHaveURL("/#newsletter")
  // A fresh address each run: the per-address limit allows three confirm mails an hour.
  const email = `mpa-site-${uuidV7().slice(-8)}@example.com`
  await page.locator("[data-e2e=home-subscribe-email]").fill(email)
  // The API mails only for a form opened at least two seconds before its post.
  await page.waitForTimeout(2_000)
  await page.locator("[data-e2e=home-subscribe-submit]").click()
  // The website answered the post with a redirect, so a reload asks for no second mail.
  await expect(page).toHaveURL("/subscribe?state=sent")
  await expect(page.locator("[data-e2e=subscribe-sent]")).toBeVisible()
})

test("robots.txt points crawlers at a sitemap that lists the features page", async ({ request, baseURL }) => {
  const robots = await request.get("/robots.txt")
  expect(robots.ok()).toBe(true)
  expect(await robots.text()).toContain(`Sitemap: ${new URL(baseURL!).origin}/sitemap.xml`)

  const sitemap = await request.get("/sitemap.xml")
  expect(sitemap.ok()).toBe(true)
  expect(await sitemap.text()).toContain(`<loc>${new URL(baseURL!).origin}/features</loc>`)
})

test("the home page fits a 375 px phone with no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/")

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})

test("the features page fits a 320 px phone in every site language, menu button included", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto("/features")
  // Every served language, as the site's own `hreflang` alternates list them (`SITE_LANGUAGES`).
  const paths = await page.locator(`link[rel=alternate][hreflang]:not([hreflang=x-default])`)
    .evaluateAll((links) => links.map((link) => new URL((link as HTMLLinkElement).href).pathname))
  expect(paths.length).toBeGreaterThan(1)

  const misfits: string[] = []
  for (const path of paths) {
    await page.goto(path)
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    const menu = await page.locator(`header [data-e2e=site-header-menu-button]`).boundingBox()
    // Arabic puts the button on the left, so both edges must be on screen.
    const left = menu?.x ?? NaN
    const right = menu ? menu.x + menu.width : NaN
    if (overflow > 0 || !(left >= 0 && right <= 320)) {
      misfits.push(
        `${path}: scrolls ${overflow} px sideways, menu button spans ${left}–${right} px`,
      )
    }
  }
  expect(misfits).toEqual([])
})

test("a keyboard user skips the header: the first Tab shows the skip link and Enter lands on the content", async ({ page }) => {
  await page.goto("/privacy")

  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Skip to content" })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/#main$/)
  await expect(page.getByRole("main")).toBeFocused()
})

for (const path of ["/privacy", "/terms"]) {
  test(`${path} keeps "On this page" in view below the sticky header at 1440 px, and in the text's flow at 390 px (#832)`, async ({ page }) => {
    const toc = page.locator(`nav[data-e2e="on-this-page"]`)
    const article = page.locator("main article")

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(path)
    await article.evaluate((el) => el.lastElementChild!.scrollIntoView({ block: "end" }))
    await expect(toc).toBeInViewport({ ratio: 1 })
    const header = (await page.getByRole("banner").boundingBox())!
    expect((await toc.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    expect(await toc.evaluate((el) => getComputedStyle(el.parentElement!).position)).toBe("static")
    const tocBox = (await toc.boundingBox())!
    expect(tocBox.y + tocBox.height).toBeLessThanOrEqual((await article.boundingBox())!.y)
  })
}

test("a legal page underlines links in its text but not a heading's anchor or a link inside a heading (#832)", async ({ page }) => {
  await page.goto("/privacy")
  // Prose with `anchors` puts `<a data-prose-anchor>` right after each heading, outside it.
  await page.evaluate(() => {
    const heading = document.querySelector("main article h2")!
    heading.insertAdjacentHTML(
      "afterend",
      `<a data-prose-anchor="" href="#x" data-e2e="anchor">#</a>`,
    )
    heading.insertAdjacentHTML("beforeend", ` <a href="#x" data-e2e="heading-link">link</a>`)
  })
  const line = (selector: string) =>
    page.locator(selector).first().evaluate((el) => getComputedStyle(el).textDecorationLine)

  expect(await line(`main article p a[href="mailto:privacy@pursekin.com"]`)).toBe("underline")
  expect(await line(`[data-e2e="anchor"]`)).not.toBe("underline")
  expect(await line(`[data-e2e="heading-link"]`)).not.toBe("underline")
})

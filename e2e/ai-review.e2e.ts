/**
 * The household's AI review: its switch in the group's settings and the section at the end of the
 * overview. The server asks the fake AI provider of `deno task e2e:local`. The app asks over HTTP,
 * so the specs count, hold and answer the requests there.
 */
import { AxeBuilder } from "@axe-core/playwright"
import { type APIRequestContext, type Page, type Route } from "@playwright/test"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"
import { AI_REVIEW_CATEGORY, aiReviewFigures } from "./fixtures/walk-states.ts"

const apiBase = "http://app.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"

/** How a held or faked request is answered. */
type Answer = (route: Route) => void | Promise<void>

/**
 * Watches the review requests `page` sends. `answer` takes the next ones over; unset, they go to
 * the server. A socket frame naming the review counts too, so a second transport is caught. Must
 * run before the page opens its socket.
 */
async function reviewRequests(page: Page) {
  const requests: { sent: number; answer?: Answer } = { sent: 0 }
  await page.route("**/api/call/insights.review", (route) => {
    requests.sent++
    return requests.answer ? requests.answer(route) : route.continue()
  })
  page.on("websocket", (socket) =>
    socket.on("framesent", ({ payload }) => {
      const frame = JSON.parse(String(payload)) as { name?: string }
      if (frame.name === "insights.review") requests.sent++
    }))
  return requests
}

/** A new owner, signed in on `page`, of a paid group with figures to review and its switch off. */
async function household(page: Page, request: APIRequestContext, email: string, refuse?: string) {
  const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
    headers,
    data: { email, password },
  })
  expect(signedUp.ok(), await signedUp.text()).toBe(true)
  await signIn(page, email, password)
  const groupId = uuidV7()
  const created = await page.request.post(`${apiBase}/api/groups`, {
    headers,
    data: { id: groupId, name: "Family" },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(page.request, apiBase, groupId)
  const figures = await aiReviewFigures(page.request, apiBase, groupId, refuse)
  const selected = await page.request.put(`${apiBase}/api/groups/selected`, {
    headers,
    data: { groupId },
  })
  expect(selected.ok(), await selected.text()).toBe(true)
  return { groupId, ...figures }
}

/** Loads `url` and waits until the header says the socket is online, in the page's language. */
async function open(page: Page, url: string, online = "Online"): Promise<void> {
  const status = page.locator("[data-e2e=shell-ws-status]")
  await gotoApp(page, url, status)
  await expect(status).toHaveText(online)
}

/** Turns the group's AI review on from its settings, which read "Off" until then. */
async function turnOn(page: Page, groupId: string): Promise<void> {
  await open(page, `/groups/${groupId}`)
  const row = page.locator("[data-e2e=group-ai-review-row]")
  await expect(row.locator("[data-e2e=group-ai-review-value]")).toHaveText("Off")
  await row.getByRole("switch").click()
  await expect(row.locator("[data-e2e=group-ai-review-value]")).toHaveText("On")
}

/** The page's axe-core violations at WCAG 2.1 A and AA plus best practice, as `id: targets`. */
async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
    .analyze()
  return result.violations.map((violation) =>
    `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`
  )
}

/** How far the page scrolls sideways, in px. */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function cleanup(request: APIRequestContext, email: string): Promise<void> {
  const response = await request.post(`${apiBase}/api/test/cleanup-user`, {
    data: { login: email },
  })
  expect.soft(response.status(), await response.text()).toBe(200)
}

test.describe("the AI review", () => {
  test.describe.configure({ timeout: 120_000 })

  test("an owner turns it on, asks by keyboard and follows each finding to its transactions", async ({ page, request }) => {
    const email = `e2e-ai-review-${uuidV7().slice(-8)}@example.com`
    try {
      const requests = await reviewRequests(page)
      const { groupId, cleaningId, groceriesId, month } = await household(page, request, email)

      const section = page.locator("[data-e2e=ai-review]")
      await open(page, "/overview")
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      await expect(section).toHaveCount(0)
      await turnOn(page, groupId)
      expect(await axeViolations(page)).toEqual([])
      await page.getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Overview" }).click()
      await expect(section).toBeVisible()
      expect(requests.sent).toBe(0)

      let release = () => {}
      requests.answer = (route) => {
        release = () => void route.continue()
      }
      const button = section.locator("[data-e2e=ai-review-request]")
      const focused = () => button.evaluate((element) => element === document.activeElement)
      for (let tab = 0; tab < 100 && !(await focused()); tab++) await page.keyboard.press("Tab")
      await expect(button).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(section.locator("[data-e2e=ai-review-live]")).toHaveText("Reviewing…")
      await expect(section.locator("[data-e2e=ai-review-waiting]")).toBeVisible()
      await expect(button).toBeFocused()
      // A second press while the first is out would spend a second review.
      await page.keyboard.press("Enter")
      await expect.poll(() => requests.sent).toBe(1)
      release()
      requests.answer = undefined
      await expect(section.locator("[data-e2e=ai-review-found]")).toBeFocused()
      expect(requests.sent).toBe(1)

      const findings = section.locator("[data-e2e=ai-review-finding]")
      await expect(findings).toHaveCount(3)
      expect(await axeViolations(page)).toEqual([])
      await page.setViewportSize({ width: 360, height: 844 })
      expect(await overflow(page)).toBeLessThanOrEqual(0)
      // Give the virtual list room to render all nine transactions and their day headings.
      await page.setViewportSize({ width: 1280, height: 2400 })

      const lastDay = new Date(Date.parse(`${month(0)}-01`) - 86_400_000).toISOString().slice(0, 10)
      const rows = page.locator("[data-e2e=transaction-row] [data-e2e=transaction-category]")
      const links = [
        { category: cleaningId, from: month(-1), rows: [AI_REVIEW_CATEGORY] },
        { category: groceriesId, from: month(-12), rows: Array(4).fill("Groceries") },
        { category: null, from: month(-12), rows: null },
      ]
      for (const [index, link] of links.entries()) {
        await findings.nth(index).locator("[data-e2e=ai-review-link]").click()
        await expect(page).toHaveURL(/\/transactions\?/)
        const query = new URL(page.url()).searchParams
        expect([query.get("category"), query.get("from"), query.get("to")])
          .toEqual([link.category, `${link.from}-01`, lastDay])
        // Every entry of the household is in the last twelve months: four, four and a salary.
        if (link.rows) await expect(rows).toHaveText(link.rows)
        else await expect(rows).toHaveCount(9)
        await page.goBack()
        await expect(findings).toHaveCount(3)
      }

      await open(page, "/profile/region")
      await page.locator("[data-e2e=preferences-language-change]").click()
      const dialog = page.locator("[data-e2e=language-dialog]")
      await dialog.getByRole("option", { name: "العربية", exact: true }).click()
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
      await dialog.locator("[data-e2e=language-dialog-done]").click()
      await page.setViewportSize({ width: 360, height: 844 })
      await open(page, "/overview", "متصل")
      await button.click()
      await expect(findings).toHaveCount(3)
      expect(await overflow(page)).toBeLessThanOrEqual(0)
    } finally {
      await cleanup(request, email)
    }
  })

  test("offline sends nothing, and each refusal reads as its own message", async ({ context, page, request }) => {
    const email = `e2e-ai-refused-${uuidV7().slice(-8)}@example.com`
    try {
      const requests = await reviewRequests(page)
      const { groupId } = await household(page, request, email, `Refuse ${uuidV7().slice(-6)}`)
      await turnOn(page, groupId)

      const section = page.locator("[data-e2e=ai-review]")
      const button = section.locator("[data-e2e=ai-review-request]")
      const failure = section.locator("[data-e2e=ai-review-failure]")
      await open(page, "/overview")
      await expect(button).toBeEnabled()
      await context.setOffline(true)
      await expect(section.locator("[data-e2e=ai-review-offline]"))
        .toHaveText("You need a connection to get a review.")
      await expect(button).toBeDisabled()
      await button.click({ force: true })
      expect(requests.sent).toBe(0)
      await context.setOffline(false)

      // The provider fails for real: the fake refuses a `Refuse` category.
      const providerHost = new URL(process.env.E2E_LLM_URL!).host
      await open(page, "/overview")
      await button.click()
      await expect(failure).toContainText(`\u2066${providerHost}\u2069 didn't return a review`)
      await expect(section.locator("[data-e2e=ai-review-retry]")).toBeVisible()
      // A client that sends again does so within its backoff of a few seconds.
      await page.waitForTimeout(5_000)
      expect(requests.sent).toBe(1)

      const caps = [
        ["HOUSEHOLD_LIMIT", "This group has used all its AI reviews for this month"],
        ["SERVER_LIMIT", "This server has used all its AI reviews for this month"],
      ]
      for (const [code, title] of caps) {
        requests.answer = (route) =>
          route.fulfill({
            status: 403,
            json: { error: { code: "forbidden", message: "Refused", details: { code } } },
          })
        await open(page, "/overview")
        await button.click()
        await expect(failure).toContainText(title)
        await expect(section.locator("[data-e2e=ai-review-retry]")).toHaveCount(0)
      }
      expect(requests.sent).toBe(3)

      // The connection drops mid-review: the review may have started, so it is not sent again.
      requests.sent = 0
      let drop = () => {}
      requests.answer = (route) => {
        drop = () => void route.abort("connectionreset")
      }
      await open(page, "/overview")
      await button.click()
      await expect.poll(() => requests.sent).toBe(1)
      drop()
      await expect(failure).toContainText("Couldn't get the review")
      await page.waitForTimeout(5_000)
      expect(requests.sent).toBe(1)
    } finally {
      await cleanup(request, email)
    }
  })
})

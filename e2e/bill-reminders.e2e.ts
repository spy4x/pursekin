/**
 * Bill reminders: a member picks "3 days before" in the household's settings and still sees it
 * after a reload, a viewer does the same, Escape closes the dialog and gives focus back to Change,
 * and the admin panel's Repeating entries page lists that member's choice.
 */
import { type APIRequestContext, type Page } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { openGroup, openGroups } from "./fixtures/groups.ts"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"

const apiBase = "http://app.localhost"
const adminBase = "http://admin.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"

/** The WCAG A and AA rules axe-core checks the section against. */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

const VIEWER = 1
const OPERATOR = 2

async function cleanup(request: APIRequestContext, email: string): Promise<void> {
  const response = await request.post(`${apiBase}/api/test/cleanup-user`, {
    data: { login: email },
  })
  expect.soft(response.status(), await response.text()).toBe(200)
}

async function signUp(request: APIRequestContext, email: string): Promise<void> {
  const response = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
    headers,
    data: { email, password },
  })
  expect(response.ok(), await response.text()).toBe(true)
}

async function signInOnline(page: Page, email: string): Promise<void> {
  await signIn(page, email, password)
  await expect(page.locator("[data-e2e=shell-ws-status]")).toHaveText("Online")
}

/** Opens the open household's settings page from the groups list. */
async function openSettings(page: Page, name: string): Promise<void> {
  await openGroups(page)
  await openGroup(page, name)
  await expect(page.locator("[data-e2e=bill-reminder-value]")).toBeVisible()
}

/** Picks "3 days before" in the dialog and saves; the row then shows it. */
async function chooseThreeDays(page: Page): Promise<void> {
  await page.locator("[data-e2e=bill-reminder-change]").click()
  await page.getByRole("radio", { name: `3 days before` }).check()
  await page.locator("[data-e2e=bill-reminder-save]").click()
  await expect(page.locator("[data-e2e=bill-reminder-saved]")).toBeVisible()
  await expect(page.locator("[data-e2e=bill-reminder-value]")).toHaveText(`3 days before`)
}

test.describe("bill reminders", () => {
  test.describe.configure({ timeout: 180_000 })

  test("a member and a viewer each choose a lead, it survives a reload, and the admin sees both", async ({ browser, request }) => {
    const owner = "e2e_reminders_owner@example.com"
    const viewer = "e2e_reminders_viewer@example.com"
    const operator = "e2e_reminders_operator@example.com"
    const baseURL = test.info().project.use.baseURL
    for (const email of [owner, viewer, operator]) await cleanup(request, email)
    const ownerContext = await browser.newContext({ baseURL })
    const viewerContext = await browser.newContext({ baseURL })
    const adminContext = await browser.newContext({ baseURL: adminBase })
    try {
      for (const email of [owner, viewer, operator]) await signUp(request, email)
      const promoted = await request.post(`${apiBase}/api/test/set-role`, {
        data: { login: operator, role: OPERATOR },
      })
      expect(promoted.ok(), await promoted.text()).toBe(true)

      const ownerPage = await ownerContext.newPage()
      await signInOnline(ownerPage, owner)
      const groupId = uuidV7()
      const created = await ownerPage.request.post(`${apiBase}/api/groups`, {
        headers,
        data: { id: groupId, name: "Reminder team", timeZone: `UTC` },
      })
      expect(created.status(), await created.text()).toBe(201)
      await payForGroup(ownerPage.request, apiBase, groupId)
      const added = await request.post(`${apiBase}/api/test/add-member`, {
        data: { login: viewer, groupId, role: VIEWER },
      })
      expect(added.status(), await added.text()).toBe(200)

      await openSettings(ownerPage, "Reminder team")
      await expect(ownerPage.locator("[data-e2e=bill-reminder-value]")).toHaveText(`Off`)

      // Escape closes the dialog and gives focus back to Change.
      const change = ownerPage.locator("[data-e2e=bill-reminder-change]")
      await change.click()
      await expect(ownerPage.locator("[data-e2e=bill-reminder-dialog]")).toBeVisible()
      await ownerPage.keyboard.press(`Escape`)
      await expect(ownerPage.locator("[data-e2e=bill-reminder-dialog]")).toHaveCount(0)
      await expect(change).toBeFocused()

      await chooseThreeDays(ownerPage)
      await ownerPage.reload()
      await expect(ownerPage.locator("[data-e2e=bill-reminder-value]")).toHaveText(
        `3 days before`,
      )

      // The e-mail switch: reached from Change with Tab, turned on with Space, still on after a reload.
      const email = ownerPage.locator("#bill-reminder-email")
      await expect(email).toBeEnabled()
      await expect(email).toHaveAttribute("aria-checked", "false")
      await change.focus()
      await ownerPage.keyboard.press("Tab")
      await expect(email).toBeFocused()
      await ownerPage.keyboard.press("Space")
      await expect(email).toHaveAttribute("aria-checked", "true")
      await expect(email).toBeFocused()
      await ownerPage.reload()
      await expect(email).toHaveAttribute("aria-checked", "true")
      const { violations } = await new AxeBuilder({ page: ownerPage })
        .include("[data-e2e=bill-reminder]").withTags(WCAG_TAGS).analyze()
      expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])

      const viewerPage = await viewerContext.newPage()
      await signInOnline(viewerPage, viewer)
      await openSettings(viewerPage, "Reminder team")
      await expect(viewerPage.locator("[data-e2e=bill-reminder-value]")).toHaveText(`Off`)
      await chooseThreeDays(viewerPage)
      await viewerPage.reload()
      await expect(viewerPage.locator("[data-e2e=bill-reminder-value]")).toHaveText(
        `3 days before`,
      )

      const ops = await adminContext.newPage()
      await gotoApp(ops, `${adminBase}/sign-in`, ops.locator("[data-e2e=auth-form-login]"))
      await ops.locator("[data-e2e=auth-form-login]").fill(operator)
      await ops.locator("[data-e2e=auth-form-password]").fill(password)
      await ops.locator("[data-e2e=auth-form-submit]").click()
      await expect(ops.locator("[data-e2e=admin-dashboard-title]")).toBeVisible()
      await gotoApp(ops, `${adminBase}/recurring`, ops.locator("[data-e2e=admin-bill-reminders]"))
      const rows = ops.locator("[data-e2e=admin-bill-reminder-member]", {
        hasText: `Reminder team`,
      })
      await expect(rows).toHaveCount(2)
      for (const address of [owner, viewer]) {
        await expect(rows.filter({ hasText: address })).toContainText(`3 days before`)
      }
      // Only the owner turned e-mail on.
      await expect(rows.filter({ hasText: owner })).toContainText(`Also by e-mail`)
      await expect(rows.filter({ hasText: viewer })).not.toContainText(`Also by e-mail`)
    } finally {
      await ownerContext.close()
      await viewerContext.close()
      await adminContext.close()
      for (const email of [owner, viewer, operator]) await cleanup(request, email)
    }
  })
})

test("a forged reminder link asks first, then says it is not recognised", async ({ page }) => {
  await gotoApp(
    page,
    "/reminders/unsubscribe?token=forged",
    page.locator("[data-e2e=reminder-unsubscribe-submit]"),
  )
  await page.locator("[data-e2e=reminder-unsubscribe-submit]").click()
  await expect(page.locator("[data-e2e=reminder-unsubscribe-not-recognised]")).toBeVisible()
})

test("a reminder link without a token is not recognised, and posts nothing", async ({ page }) => {
  const posts: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url())
  })

  await gotoApp(
    page,
    "/reminders/unsubscribe",
    page.locator("[data-e2e=reminder-unsubscribe-not-recognised]"),
  )

  expect(posts.filter((url) => url.includes("/api/bill-reminders/"))).toEqual([])
})

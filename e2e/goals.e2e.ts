/**
 * Savings goals: a member adds, edits and deletes a goal, and deleting the last one leaves the
 * empty page; a viewer of the household reads the goals with no way to change them.
 */
import { type Page } from "@playwright/test"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { cleanup, password, selectedGroup, signUp } from "./fixtures/tags.ts"

const apiBase = "http://app.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const VIEWER = 1

async function signInOnline(page: Page, email: string): Promise<void> {
  await signIn(page, email, password)
  await expect(page.locator("[data-e2e=shell-ws-status]")).toHaveText("Online")
}

/** Opens `/goals` and waits until the selected household's goals are read. */
async function openGoals(page: Page, group: string): Promise<void> {
  await gotoApp(page, "/goals", page.getByRole("heading", { level: 1, name: "Goals" }))
  await expect(page.locator("[data-e2e=goals-group]")).toHaveText(group)
}

test.describe("savings goals", () => {
  test.describe.configure({ timeout: 120_000 })

  test("a member adds, edits and deletes a goal, and the last one gone leaves the empty page", async ({ browser, request }) => {
    const user = "e2e_goals_member@example.com"
    await cleanup(request, user)
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL })
    try {
      await signUp(request, user)
      const page = await context.newPage()
      await signInOnline(page, user)
      await selectedGroup(page, "Goal team")
      await openGoals(page, "Goal team")
      await expect(page.locator("[data-e2e=goals-empty]")).toContainText("No goals yet")

      await page.locator("[data-e2e=goals-new]").click()
      await expect(page).toHaveURL("/goals/new")
      await page.locator("[data-e2e=goal-name]").fill("Trip to Japan")
      await page.locator("#goal-target").fill("1000")
      await page.locator("#goal-saved").fill("250")
      await page.locator("[data-e2e=goal-date]").fill("2030-06-01")
      await page.locator("[data-e2e=goal-save]").click()
      await expect(page).toHaveURL("/goals")
      const row = page.locator("[data-e2e=goals-list] li", { hasText: "Trip to Japan" })
      // Each amount sits between direction-isolating marks (U+2068, U+2069).
      await expect(row.locator("[data-e2e=goal-meta]")).toContainText(
        /^⁨?€250\.00⁩? saved · ⁨?€750\.00⁩? left/,
      )
      await expect(row.locator("[data-e2e=goal-percent]")).toHaveText("25%")
      await expect(row.getByRole("progressbar", { name: /^⁨?Trip to Japan⁩?: 25% saved$/ }))
        .toBeVisible()

      await row.getByRole("link", { name: "Trip to Japan" }).click()
      await expect(page.locator("#goal-saved")).toHaveValue(/250/)
      await page.locator("#goal-saved").fill("1200")
      await page.locator("[data-e2e=goal-save]").click()
      await expect(page).toHaveURL("/goals")
      await expect(row.locator("[data-e2e=goal-reached]")).toHaveText("Reached")
      await expect(row.locator("[data-e2e=goal-percent]")).toHaveText("100%")

      await row.getByRole("link", { name: "Trip to Japan" }).click()
      const menu = page.locator("[data-e2e=goal-editor-menu]")
      await menu.click()
      await page.locator("[data-e2e=goal-delete]").click()
      await expect(page.locator("[data-e2e=goal-delete-dialog]"))
        .toContainText("Delete Trip to Japan?")
      await page.locator("[data-e2e=goal-delete-cancel]").click()
      await expect(menu).toBeFocused()
      await menu.click()
      await page.locator("[data-e2e=goal-delete]").click()
      await page.locator("[data-e2e=goal-delete-confirm]").click()
      await expect(page).toHaveURL("/goals")
      await expect(page.locator("[data-e2e=goals-empty]")).toContainText("No goals yet")
      await expect(page.locator("[data-e2e=goals-new-empty]")).toBeVisible()
    } finally {
      await context.close()
      await cleanup(request, user)
    }
  })

  test("a viewer reads the household's goals with no New goal, no links and no form", async ({ browser, request }) => {
    const owner = "e2e_goals_owner@example.com"
    const viewer = "e2e_goals_viewer@example.com"
    for (const email of [owner, viewer]) await cleanup(request, email)
    const baseURL = test.info().project.use.baseURL
    const ownerContext = await browser.newContext({ baseURL })
    const viewerContext = await browser.newContext({ baseURL })
    try {
      for (const email of [owner, viewer]) await signUp(request, email)
      const ownerPage = await ownerContext.newPage()
      await signInOnline(ownerPage, owner)
      const groupId = await selectedGroup(ownerPage, "Viewed goals")
      const added = await request.post(`${apiBase}/api/test/add-member`, {
        data: { login: viewer, groupId, role: VIEWER },
      })
      expect(added.status(), await added.text()).toBe(200)
      const goalId = uuidV7()
      const me = await ownerPage.request.get(`${apiBase}/api/auth/me`)
      const created = await ownerPage.request.post(`${apiBase}/api/call/goal.create`, {
        headers: {
          ...headers,
          "x-realtime-user": String((await me.json()).id),
          "idempotency-key": uuidV7(),
        },
        data: {
          groupId,
          id: goalId,
          name: "Safety cushion",
          targetAmount: 500_000,
          savedAmount: 100_000,
          currency: "EUR",
          targetDate: null,
        },
      })
      expect(created.ok(), await created.text()).toBe(true)

      const page = await viewerContext.newPage()
      await signInOnline(page, viewer)
      const selected = await page.request.put(`${apiBase}/api/groups/selected`, {
        headers,
        data: { groupId },
      })
      expect(selected.ok(), await selected.text()).toBe(true)
      await openGoals(page, "Viewed goals")
      const row = page.locator("[data-e2e=goals-list] li", { hasText: "Safety cushion" })
      await expect(row.locator("[data-e2e=goal-percent]")).toHaveText("20%")
      await expect(page.locator("[data-e2e=goals-read-only]")).toBeVisible()
      await expect(page.locator("[data-e2e=goals-new]")).toHaveCount(0)
      await expect(page.locator("[data-e2e=goals-list] a")).toHaveCount(0)

      await gotoApp(page, `/goals/${goalId}`, page.locator("[data-e2e=goal-facts]"))
      await expect(page.locator("[data-e2e=goal-facts]")).toContainText("€5,000.00")
      await expect(page.locator("main form")).toHaveCount(0)
      await expect(page.locator("[data-e2e=goal-editor-menu]")).toHaveCount(0)
    } finally {
      await ownerContext.close()
      await viewerContext.close()
      for (const email of [owner, viewer]) await cleanup(request, email)
    }
  })
})

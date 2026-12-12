/**
 * Savings goals with no network: the list a device read once online still shows after a reload
 * offline. The app starts from the service worker's cache, so this spec runs against the built SPA
 * (`OFFLINE_SPECS` in `infra/scripts/e2e-local-plan.ts`).
 */
import { type Page } from "@playwright/test"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { cleanup, password, selectedGroup, signUp } from "./fixtures/tags.ts"

async function signInOnline(page: Page, email: string): Promise<void> {
  await signIn(page, email, password)
  await expect(page.locator("[data-e2e=shell-ws-status]")).toHaveText("Online")
}

test.describe("savings goals", () => {
  test.describe.configure({ timeout: 90_000 })

  test("the goals read once online still show after an offline reload", async ({ browser, request }) => {
    const user = "e2e_goals_offline@example.com"
    await cleanup(request, user)
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL })
    try {
      await signUp(request, user)
      const page = await context.newPage()
      await signInOnline(page, user)
      await selectedGroup(page, "Offline goals")
      const heading = page.getByRole("heading", { level: 1, name: "Goals" })
      await gotoApp(page, "/goals/new", page.locator("[data-e2e=goal-name]"))
      await page.locator("[data-e2e=goal-name]").fill("Laptop")
      await page.locator("#goal-target").fill("1500")
      await page.locator("[data-e2e=goal-save]").click()
      await expect(heading).toBeVisible()
      const row = page.locator("[data-e2e=goals-list] li", { hasText: "Laptop" })
      await expect(row.locator("[data-e2e=goal-percent]")).toHaveText("0%")
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      // A load the service worker controls, so the offline reload below is served from its cache.
      await gotoApp(page, "/goals", heading)
      await expect(row).toBeVisible()

      await context.setOffline(true)
      await page.reload()
      await expect(page.locator("[data-e2e=shell-ws-status]")).not.toHaveText("Online")
      await expect(page.locator("[data-e2e=goals-group]")).toHaveText("Offline goals")
      await expect(row.locator("[data-e2e=goal-meta]")).toContainText(/€1,500\.00⁩? left/)
    } finally {
      await context.close()
      await cleanup(request, user)
    }
  })
})

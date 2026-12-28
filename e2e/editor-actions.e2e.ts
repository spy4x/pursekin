/**
 * The buttons that end an editor, on a phone: Cancel first and Save last, as in every other form of
 * the app (https://github.com/spy4x/pursekin/issues/1219).
 */
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { openAccounts } from "./fixtures/groups.ts"
import { cleanup, password, selectedGroup, signUp } from "./fixtures/tags.ts"

test("on a phone every editor ends with its save button below cancel", async ({ browser, request }) => {
  test.setTimeout(120_000)
  const user = "e2e_editor_actions@example.com"
  await cleanup(request, user)
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
  })
  try {
    await signUp(request, user)
    const page = await context.newPage()
    await signIn(page, user, password)
    await selectedGroup(page, "Phone team")

    // Money can only be entered or moved once there are accounts, and shares need an investment one.
    await openAccounts(page, "Phone team")
    let investment = ""
    for (const [name, kind] of [["Wallet", "Bank"], ["Broker", "Investment"]]) {
      await page.locator("[data-e2e=account-new]").click()
      await page.locator("[data-e2e=account-kind]").selectOption({ label: kind })
      await page.locator("[data-e2e=account-name-input]").fill(name)
      const currency = page.locator("[data-e2e=account-currency-field] input")
      await currency.fill("EUR")
      await currency.press("Enter")
      await page.locator("[data-e2e=account-save]").click()
      await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]{36}$/)
      investment = new URL(page.url()).pathname
      await page.locator("[data-e2e=page-back]").click()
      await expect(page).toHaveURL("/accounts")
    }

    for (
      const [path, editor] of [
        ["/accounts/new", "account"],
        ["/categories/new", "category"],
        ["/goals/new", "goal"],
        ["/recurring/new", "recurring"],
        ["/transactions/new", "transaction"],
        ["/transfers/new", "transfer"],
        [`${investment}/positions/new`, "position"],
      ]
    ) {
      const save = page.locator(`[data-e2e=${editor}-save]`)
      await gotoApp(page, path, save)
      const saveBox = await save.boundingBox()
      const cancelBox = await page.locator(`[data-e2e=${editor}-cancel]`).boundingBox()
      expect.soft(
        saveBox!.y,
        `${path}: Save must sit below Cancel on a phone, so order the buttons cancel, then save`,
      ).toBeGreaterThanOrEqual(cancelBox!.y + cancelBox!.height)
    }
  } finally {
    await context.close()
    await cleanup(request, user)
  }
})

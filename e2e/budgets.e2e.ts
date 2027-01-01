import { type APIRequestContext, type Page } from "@playwright/test"
import { expect, test } from "./fixtures/stack.ts"
import { signIn } from "./fixtures/app.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { openBudgets, openGroup, openGroups } from "./fixtures/groups.ts"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"

const apiBase = "http://app.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"

const VIEWER = 1
const EXPENSE = 1
const INCOME = 2
const ENVELOPES = 2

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

/** Runs one operation as the page's signed-in person, the way the app's HTTP transport does. */
async function call(page: Page, name: string, data: unknown) {
  const me = await page.request.get(`${apiBase}/api/auth/me`)
  expect(me.ok(), await me.text()).toBe(true)
  const response = await page.request.post(`${apiBase}/api/call/${name}`, {
    headers: {
      ...headers,
      "x-realtime-user": String((await me.json()).id),
      "idempotency-key": uuidV7(),
    },
    data,
  })
  expect(response.ok(), `${name}: ${await response.text()}`).toBe(true)
  return (await response.json()).result
}

/**
 * A paid household in euros, the household's default, made by the page's person, with one euro
 * account and the expense category Groceries. `viewer`, when given, joins it as a viewer.
 */
async function household(
  owner: Page,
  request: APIRequestContext,
  name: string,
  viewer?: string,
): Promise<{ groupId: string; accountId: string; groceries: string }> {
  const groupId = uuidV7()
  const created = await owner.request.post(`${apiBase}/api/groups`, {
    headers,
    // Pinned to UTC, the zone `monthFromNow` counts in; left out, it would be the browser's.
    data: { id: groupId, name, timeZone: `UTC` },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(owner.request, apiBase, groupId)
  if (viewer) {
    const added = await request.post(`${apiBase}/api/test/add-member`, {
      data: { login: viewer, groupId, role: VIEWER },
    })
    expect(added.status(), await added.text()).toBe(200)
  }
  const accountId = uuidV7()
  await call(owner, `account.create`, {
    groupId,
    id: accountId,
    name: "Wallet",
    kind: 1,
    currency: "EUR",
    startingBalance: 0,
  })
  const groceries = uuidV7()
  await call(owner, `category.create`, {
    groupId,
    id: groceries,
    name: "Groceries",
    kind: EXPENSE,
    icon: "shopping-cart",
    color: "#16a34a",
    parentId: null,
  })
  return { groupId, accountId, groceries }
}

/** `YYYY-MM` of the month `offset` months from this one, in UTC: the household's time zone. */
function monthFromNow(offset: number): string {
  const now = new Date()
  const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
  return at.toISOString().slice(0, 7)
}

/** A button's name that ends in Groceries, which the page isolates for right-to-left text. */
const named = (action: string) => new RegExp(`^${action} ⁨?Groceries⁩?$`)

test.describe("budgets", () => {
  test.describe.configure({ timeout: 120_000 })

  test("a limit an editor sets, then an expense and a refund, move the bar on another member's open tab without a reload", async ({ browser, request }) => {
    const owner = "e2e_budgets_live_owner@example.com"
    const viewer = "e2e_budgets_live_viewer@example.com"
    const baseURL = test.info().project.use.baseURL
    for (const email of [owner, viewer]) await cleanup(request, email)
    const ownerContext = await browser.newContext({ baseURL })
    const viewerContext = await browser.newContext({ baseURL })
    try {
      for (const email of [owner, viewer]) await signUp(request, email)
      const ownerPage = await ownerContext.newPage()
      await signInOnline(ownerPage, owner)
      const { groupId, accountId, groceries } = await household(
        ownerPage,
        request,
        "Budget team",
        viewer,
      )
      const entry = (kind: number, amount: number) =>
        call(ownerPage, `transaction.create`, {
          groupId,
          id: uuidV7(),
          accountId,
          categoryId: groceries,
          kind,
          amount,
          currency: "EUR",
        })
      await entry(EXPENSE, 40_000)

      // The viewer's tab counts its page loads, so a reload, which would read the month on its
      // own, fails the test instead of passing it.
      const viewerPage = await viewerContext.newPage()
      let viewerLoads = 0
      viewerPage.on("load", () => viewerLoads++)
      await signInOnline(viewerPage, viewer)
      await openBudgets(viewerPage, "Budget team")
      const viewerRow = viewerPage.locator(`[data-e2e=budget-${groceries}]`)
      await expect(viewerRow.locator("[data-e2e=budget-spent]")).toHaveText("€400.00 spent")
      await expect(viewerPage.locator("[data-e2e=budgets-read-only]")).toBeVisible()
      await expect(viewerRow.getByRole("button")).toHaveCount(0)
      const loadsBefore = viewerLoads
      const meter = viewerRow.getByRole("meter")

      await openBudgets(ownerPage, "Budget team")
      const set = ownerPage.getByRole("button", { name: named("Set a limit on") })
      await set.click()
      const dialog = ownerPage.locator("[data-e2e=budget-dialog]")
      await expect(dialog.getByRole("heading")).toHaveText(/^⁨?Groceries⁩? limit$/)
      // The dialog opens on its one field, so the limit can be typed at once.
      await expect(dialog.getByLabel("Monthly limit")).toBeFocused()
      await dialog.getByLabel("Monthly limit").fill("500")
      await dialog.getByLabel("Monthly limit").press("Enter")
      await expect(dialog).toHaveCount(0)
      await expect(ownerPage.locator("[data-e2e=budget-saved]")).toContainText(
        "€500.00 a month",
      )
      // Focus goes back to the row's button, which is now the pencil.
      await expect(ownerPage.getByRole("button", { name: named("Change the limit on") }))
        .toBeFocused()

      await expect(meter).toHaveAttribute("data-state", "near", { timeout: 5_000 })
      await expect(meter).toContainText("€400.00 of €500.00, 80%")

      await entry(EXPENSE, 15_000)
      await expect(meter).toHaveAttribute("data-state", "over", { timeout: 5_000 })
      await expect(meter).toContainText("€550.00 of €500.00")
      await expect(meter).toContainText("€50.00 over the limit")

      // A refund is income in an expense category: it takes the spending back under the limit.
      await entry(INCOME, 25_000)
      await expect(meter).toHaveAttribute("data-state", "under", { timeout: 5_000 })
      await expect(meter).toContainText("€300.00 of €500.00, 60%")
      await expect(meter).toContainText("€200.00 left")

      expect(viewerLoads).toBe(loadsBefore)
    } finally {
      await ownerContext.close()
      await viewerContext.close()
      for (const email of [owner, viewer]) await cleanup(request, email)
    }
  })

  test("an owner's switch to envelopes redraws a partner's open tab, and assigning, spending and clearing move both figures there", async ({ browser, request }) => {
    const owner = "e2e_budgets_envelopes_owner@example.com"
    const viewer = "e2e_budgets_envelopes_viewer@example.com"
    const baseURL = test.info().project.use.baseURL
    for (const email of [owner, viewer]) await cleanup(request, email)
    const ownerContext = await browser.newContext({ baseURL })
    const viewerContext = await browser.newContext({ baseURL })
    try {
      for (const email of [owner, viewer]) await signUp(request, email)
      const ownerPage = await ownerContext.newPage()
      await signInOnline(ownerPage, owner)
      const { groupId, accountId, groceries } = await household(
        ownerPage,
        request,
        "Envelope team",
        viewer,
      )
      const salary = uuidV7()
      await call(ownerPage, `category.create`, {
        groupId,
        id: salary,
        name: "Salary",
        kind: INCOME,
        icon: "briefcase",
        color: "#2563eb",
        parentId: null,
      })
      const entry = (categoryId: string, kind: number, amount: number) =>
        call(ownerPage, `transaction.create`, {
          groupId,
          id: uuidV7(),
          accountId,
          categoryId,
          kind,
          amount,
          currency: "EUR",
        })
      await entry(salary, INCOME, 100_000)

      // The partner's tab counts its page loads: a reload would read the month on its own.
      const viewerPage = await viewerContext.newPage()
      let viewerLoads = 0
      viewerPage.on("load", () => viewerLoads++)
      await signInOnline(viewerPage, viewer)
      await openBudgets(viewerPage, "Envelope team")
      await expect(viewerPage.locator(`[data-e2e=budget-${groceries}]`)).toBeVisible()
      await expect(viewerPage.locator("[data-e2e=envelopes-ready]")).toHaveCount(0)
      const loadsBefore = viewerLoads

      await openGroups(ownerPage)
      await openGroup(ownerPage, "Envelope team")
      await ownerPage.locator("[data-e2e=budget-method-change]").click()
      await ownerPage.getByRole("radio", { name: /^Envelopes/ }).check()
      await ownerPage.locator("[data-e2e=budget-method-use]").click()
      await expect(ownerPage.locator("[data-e2e=budget-method-value]")).toHaveText("Envelopes")

      const ready = viewerPage.locator("[data-e2e=envelopes-ready-amount]")
      const row = viewerPage.locator(`[data-e2e=envelope-${groceries}]`)
      await expect(ready).toHaveText("€1,000.00", { timeout: 5_000 })
      await expect(row.locator("[data-e2e=envelope-figures]")).toHaveText("Nothing assigned")
      // A viewer reads the envelopes but cannot assign.
      await expect(viewerPage.locator("[data-e2e=envelopes-assign-money]")).toHaveCount(0)
      await expect(row.getByRole("button")).toHaveCount(0)

      await openBudgets(ownerPage, "Envelope team")
      const assign = async (amount: string) => {
        await ownerPage.getByRole("button", { name: named("Assign to") }).click()
        await ownerPage.locator("#assign-amount").fill(amount)
        await ownerPage.locator("[data-e2e=assign-save]").click()
        await expect(ownerPage.locator("#assign-amount")).toHaveCount(0)
      }
      await assign("300")
      await expect(ready).toHaveText("€700.00", { timeout: 5_000 })
      await expect(row.locator("[data-e2e=envelope-available]")).toHaveText("€300.00")

      await entry(groceries, EXPENSE, 10_000)
      await expect(row.locator("[data-e2e=envelope-available]")).toHaveText("€200.00", {
        timeout: 5_000,
      })
      await expect(row.locator("[data-e2e=envelope-figures]")).toHaveText(
        /^Assigned ⁨?€300\.00⁩? · Spent ⁨?€100\.00⁩?$/,
      )
      await expect(ready).toHaveText("€700.00")

      // A refund takes the spending back, and clearing the envelope gives its money back.
      await entry(groceries, INCOME, 10_000)
      await expect(row.locator("[data-e2e=envelope-available]")).toHaveText("€300.00", {
        timeout: 5_000,
      })
      await assign("0")
      await expect(row.locator("[data-e2e=envelope-figures]")).toHaveText("Nothing assigned", {
        timeout: 5_000,
      })
      await expect(ready).toHaveText("€1,000.00")

      expect(viewerLoads).toBe(loadsBefore)
    } finally {
      await ownerContext.close()
      await viewerContext.close()
      for (const email of [owner, viewer]) await cleanup(request, email)
    }
  })

  test("stepping back a month shows that month's limit and spending, read-only, and this month keeps its own", async ({ page, request }) => {
    const owner = "e2e_budgets_months@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signInOnline(page, owner)
      const { groupId, accountId, groceries } = await household(page, request, "Past months")
      const before = monthFromNow(-1)
      const limit = (month: string, amount: number) =>
        call(page, `budget.set`, {
          groupId,
          categoryId: groceries,
          month,
          amount,
          currency: "EUR",
          expectedVersion: null,
        })
      await limit(before, 30_000)
      await limit(monthFromNow(0), 60_000)
      await call(page, `transaction.create`, {
        groupId,
        id: uuidV7(),
        accountId,
        categoryId: groceries,
        kind: EXPENSE,
        amount: 12_000,
        currency: "EUR",
        date: `${before}-15`,
      })

      await openBudgets(page, "Past months")
      const meter = page.locator(`[data-e2e=budget-${groceries}]`).getByRole("meter")
      await expect(meter).toContainText("€0.00 of €600.00, 0%")
      await expect(page.getByRole("button", { name: named("Change the limit on") }))
        .toBeVisible()

      await page.keyboard.press("[")
      await expect(meter).toContainText("€120.00 of €300.00, 40%")
      await expect(page.locator("[data-e2e=budgets-past]")).toBeVisible()
      await expect(page.getByRole("button", { name: /limit on Groceries/ })).toHaveCount(0)

      // The shortcuts dialog names the stepper's keys, which hovering it was the only way to learn.
      await page.keyboard.press("?")
      const list = page.getByRole("dialog", { name: "Keyboard shortcuts" })
      for (const name of ["Previous month", "Next month", "This month"]) {
        await expect(list.getByText(name, { exact: true })).toBeVisible()
      }
      await page.keyboard.press("Escape")
      await expect(list).toBeHidden()

      await page.keyboard.press(".")
      await expect(meter).toContainText("€0.00 of €600.00, 0%")
      await expect(page.locator("[data-e2e=budgets-past]")).toHaveCount(0)

      // On a past month the stepper binds "this month" too, and `t` still opens a new transaction.
      await page.keyboard.press("[")
      await expect(page.locator("[data-e2e=budgets-past]")).toBeVisible()
      await page.keyboard.press("t")
      await expect(page).toHaveURL(/^[^?]*\/transactions\/new(\?|$)/)
    } finally {
      await cleanup(request, owner)
    }
  })

  test("a subcategory's dialog says what its parent's limit leaves, and refuses a cent more under the field (R20)", async ({ page, request }) => {
    const owner = "e2e_budgets_cap@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signInOnline(page, owner)
      const { groupId } = await household(page, request, "Capped")
      const category = async (name: string, parentId: string | null) => {
        const id = uuidV7()
        await call(page, `category.create`, {
          groupId,
          id,
          name,
          kind: EXPENSE,
          icon: "utensils",
          color: "#c2410c",
          parentId,
        })
        return id
      }
      const food = await category("Food", null)
      const market = await category("Market", food)
      const coffee = await category("Coffee", food)
      const limit = (categoryId: string, amount: number) =>
        call(page, `budget.set`, {
          groupId,
          categoryId,
          month: monthFromNow(0),
          amount,
          currency: "EUR",
          expectedVersion: null,
        })
      await limit(food, 30_000)
      await limit(market, 20_000)

      await openBudgets(page, "Capped")
      await page.locator(`[data-e2e=budget-${coffee}]`).getByRole("button").click()
      const dialog = page.locator("[data-e2e=budget-dialog]")
      const field = dialog.getByLabel("Monthly limit")
      await expect(dialog.locator("[data-e2e=budget-allowance]"))
        .toHaveText(/^Up to €100\.00 left in ⁨?Food⁩?\.$/)
      await field.fill("101")
      await field.press("Enter")
      await expect(dialog.locator("#budget-amount-error"))
        .toHaveText(/^That's more than ⁨?Food⁩? has left\. Type up to €100\.00\.$/)
      await expect(field).toHaveAttribute("aria-invalid", "true")
      await expect(field).toBeFocused()

      await field.fill("100")
      await field.press("Enter")
      await expect(dialog).toHaveCount(0)
      await expect(page.locator(`[data-e2e=budget-${coffee}]`).getByRole("meter"))
        .toContainText("€0.00 of €100.00")
    } finally {
      await cleanup(request, owner)
    }
  })

  test("m moves money between two envelopes without touching ready to assign, and Move it back returns it", async ({ page, request }) => {
    const owner = "e2e_budgets_move@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signInOnline(page, owner)
      const { groupId, accountId, groceries } = await household(page, request, "Move team")
      const eatingOut = uuidV7()
      const salary = uuidV7()
      for (
        const [id, name, kind] of [[eatingOut, "Eating out", EXPENSE], [
          salary,
          "Salary",
          INCOME,
        ]] as const
      ) {
        await call(page, `category.create`, {
          groupId,
          id,
          name,
          kind,
          icon: "briefcase",
          color: "#2563eb",
          parentId: null,
        })
      }
      await call(page, `transaction.create`, {
        groupId,
        id: uuidV7(),
        accountId,
        categoryId: salary,
        kind: INCOME,
        amount: 100_000,
        currency: "EUR",
      })
      await call(page, `budget.method.set`, { groupId, method: ENVELOPES, expectedVersion: null })
      for (const [categoryId, amount] of [[groceries, 30_000], [eatingOut, 10_000]] as const) {
        await call(page, `budget.set`, {
          groupId,
          categoryId,
          month: monthFromNow(0),
          amount,
          currency: "EUR",
          expectedVersion: null,
        })
      }

      await openBudgets(page, "Move team")
      const ready = page.locator("[data-e2e=envelopes-ready-amount]")
      const available = (id: string) =>
        page.locator(`[data-e2e=envelope-${id}] [data-e2e=envelope-available]`)
      await expect(ready).toHaveText("€600.00")
      await expect(available(groceries)).toHaveText("€300.00")
      await expect(available(eatingOut)).toHaveText("€100.00")

      await test.step("Assign and Move follow the connection", async () => {
        const assign = page.locator("[data-e2e=envelopes-assign-money]")
        const move = page.locator("[data-e2e=envelopes-move-money]")
        await expect(assign).toBeVisible()
        await expect(move).toBeVisible()
        await assign.click()
        const dialog = page.locator("[data-e2e=assign-dialog]")
        await expect(dialog).toBeVisible()
        // The browser keeps an open socket through `setOffline`, so the server closes it first.
        const closed = await request.post(`${apiBase}/api/test/close-sockets`, {
          data: { login: owner },
        })
        expect(closed.status(), await closed.text()).toBe(200)
        await page.context().setOffline(true)
        // Move money goes while the Assign dialog, open when the connection dropped, stays.
        await expect(move).toBeHidden()
        await expect(dialog).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(dialog).toBeHidden()
        await expect(assign).toBeHidden()

        // Opened offline, the page has only the saved copy, and a fresh read follows the connection.
        await page.getByRole("link", { name: "Accounts", exact: true }).click()
        await expect(page).toHaveURL("/accounts")
        await page.goBack()
        await expect(available(groceries)).toHaveText("€300.00")
        await expect(assign).toBeHidden()
        await expect(move).toBeHidden()
        await page.context().setOffline(false)
        await expect(assign).toBeVisible()
        await expect(move).toBeVisible()
      })

      await pressOnPage(page, "m")
      await expect(page.locator("#move-from")).toBeFocused()
      await page.locator("#move-from").selectOption(groceries)
      await page.locator("#move-to").selectOption(eatingOut)
      await page.locator("#move-amount").fill("50")
      await test.step("the open Move dialog stays through a dropped connection", async () => {
        await page.context().setOffline(true)
        // The page behind the dialog has heard of the drop once its Assign money is gone.
        await expect(page.locator("[data-e2e=envelopes-assign-money]")).toBeHidden()
        await expect(page.locator("#move-amount")).toBeFocused()
        await expect(page.locator("#move-amount")).toHaveValue("50")
        await page.context().setOffline(false)
        await expect(page.locator("[data-e2e=envelopes-assign-money]")).toBeVisible()
      })
      await page.locator("[data-e2e=move-save]").click()
      await expect(page.locator("#move-from")).toHaveCount(0)
      await expect(available(groceries)).toHaveText("€250.00")
      await expect(available(eatingOut)).toHaveText("€150.00")
      await expect(ready).toHaveText("€600.00")

      await page.locator("[data-e2e=budget-move-back]").click()
      await expect(page.locator("[data-e2e=budget-moved-back]")).toBeVisible()
      await expect(available(groceries)).toHaveText("€300.00")
      await expect(available(eatingOut)).toHaveText("€100.00")
      await expect(ready).toHaveText("€600.00")

      await pressOnPage(page, "?")
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toContainText(
        "Move money",
      )
    } finally {
      await cleanup(request, owner)
    }
  })

  test("money moves out of an archived envelope, with no Move it back", async ({ page, request }) => {
    const owner = "e2e_budgets_move_archived@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signInOnline(page, owner)
      const { groupId, groceries } = await household(page, request, "Archive team")
      const eatingOut = uuidV7()
      await call(page, `category.create`, {
        groupId,
        id: eatingOut,
        name: "Eating out",
        kind: EXPENSE,
        icon: "utensils",
        color: "#c2410c",
        parentId: null,
      })
      await call(page, `budget.method.set`, { groupId, method: ENVELOPES, expectedVersion: null })
      for (const [categoryId, amount] of [[groceries, 30_000], [eatingOut, 10_000]] as const) {
        await call(page, `budget.set`, {
          groupId,
          categoryId,
          month: monthFromNow(0),
          amount,
          currency: "EUR",
          expectedVersion: null,
        })
      }
      await call(page, `category.archive`, { groupId, id: eatingOut, version: 1, archived: true })

      await openBudgets(page, "Archive team")
      const available = page.locator(
        `[data-e2e=envelope-${groceries}] [data-e2e=envelope-available]`,
      )
      const archived = page.locator("[data-e2e=envelopes-archived]")
      await expect(available).toHaveText("€300.00")
      await archived.locator("summary").click()
      await expect(archived.locator("li")).toContainText("€100.00")

      await pressOnPage(page, "m")
      await page.locator("#move-from").selectOption(eatingOut)
      await page.locator("#move-to").selectOption(groceries)
      await page.locator("#move-amount").fill("40")
      await page.locator("[data-e2e=move-save]").click()
      await expect(page.locator("#move-from")).toHaveCount(0)
      await expect(available).toHaveText("€340.00")
      await expect(archived.locator("li")).toContainText("€60.00")
      await expect(page.locator("[data-e2e=budget-moved]")).toBeVisible()
      await expect(page.locator("[data-e2e=budget-move-back]")).toHaveCount(0)
      await expect(page.locator("[data-e2e=envelopes-move-money]")).toBeFocused()
    } finally {
      await cleanup(request, owner)
    }
  })

  // `budget.method.set` takes no month, so the household runs envelopes from this month on and
  // the test works in next month, whose last month is this one.
  test("Assign the same fills only the envelope with no amount, a second press changes nothing, and the dialog offers last month's amount; a viewer gets neither", async ({ browser, request }) => {
    const owner = "e2e_budgets_same_owner@example.com"
    const viewer = "e2e_budgets_same_viewer@example.com"
    const baseURL = test.info().project.use.baseURL
    for (const email of [owner, viewer]) await cleanup(request, email)
    const ownerContext = await browser.newContext({ baseURL })
    const viewerContext = await browser.newContext({ baseURL })
    try {
      for (const email of [owner, viewer]) await signUp(request, email)
      const page = await ownerContext.newPage()
      await signInOnline(page, owner)
      const { groupId, groceries } = await household(page, request, "Same team", viewer)
      const eatingOut = uuidV7()
      await call(page, `category.create`, {
        groupId,
        id: eatingOut,
        name: "Eating out",
        kind: EXPENSE,
        icon: "briefcase",
        color: "#2563eb",
        parentId: null,
      })
      await call(page, `budget.method.set`, { groupId, method: ENVELOPES, expectedVersion: null })
      const assign = (categoryId: string, month: string, amount: number) =>
        call(page, `budget.set`, {
          groupId,
          categoryId,
          month,
          amount,
          currency: "EUR",
          expectedVersion: null,
        })
      await assign(groceries, monthFromNow(0), 30_000)
      await assign(eatingOut, monthFromNow(0), 10_000)
      await assign(groceries, monthFromNow(1), 25_000)

      await openBudgets(page, "Same team")
      await pressOnPage(page, "]")
      await expect(page.locator("[data-e2e=budgets-future]")).toBeVisible()
      const figures = (id: string) =>
        page.locator(`[data-e2e=envelope-${id}] [data-e2e=envelope-figures]`)
      await expect(figures(eatingOut)).toContainText(/Assigned ⁨?€0\.00⁩?/)
      const action = page.locator("[data-e2e=envelopes-assign-same]")
      const label = (await action.textContent()) ?? ``
      expect(label).toMatch(/^Assign the same as \S+ \d{4}$/)
      const lastMonth = label.replace(`Assign the same as `, ``)

      await action.click()
      await expect(page.locator("[data-e2e=budget-assigned-same]")).toContainText(
        `Assigned 1 envelope the same as ${lastMonth}.`,
      )
      await expect(figures(eatingOut)).toContainText(/Assigned ⁨?€100\.00⁩?/)
      await expect(figures(groceries)).toContainText(/Assigned ⁨?€250\.00⁩?/)

      await action.click()
      await expect(page.locator("[data-e2e=budget-assigned-same-none]")).toContainText(
        "Every envelope already had an amount. Nothing changed.",
      )
      await expect(figures(eatingOut)).toContainText(/Assigned ⁨?€100\.00⁩?/)
      await expect(figures(groceries)).toContainText(/Assigned ⁨?€250\.00⁩?/)

      const opener = page.locator(`[data-e2e=envelope-${groceries}] [data-e2e=envelope-assign]`)
      await opener.click()
      const fill = page.locator("[data-e2e=assign-same-fill]")
      await expect(fill).toHaveText(new RegExp(`^Same as ${lastMonth} \\(⁨?€300\\.00⁩?\\)$`))
      await fill.click()
      await expect(page.locator("#assign-amount")).toHaveValue(/^300(\.00)?$/)
      await page.keyboard.press("Escape")
      await expect(page.locator("[data-e2e=assign-dialog]")).toHaveCount(0)
      await expect(opener).toBeFocused()

      const viewerPage = await viewerContext.newPage()
      await signInOnline(viewerPage, viewer)
      await openBudgets(viewerPage, "Same team")
      await pressOnPage(viewerPage, "]")
      await expect(viewerPage.locator("[data-e2e=budgets-future]")).toBeVisible()
      await expect(viewerPage.locator("[data-e2e=envelopes-list]")).toBeVisible()
      await expect(viewerPage.locator("[data-e2e=envelopes-assign-same]")).toHaveCount(0)
    } finally {
      await ownerContext.close()
      await viewerContext.close()
      for (const email of [owner, viewer]) await cleanup(request, email)
    }
  })
})

/** Presses a single-key shortcut with focus on the page, not in a field or on a button. */
async function pressOnPage(page: Page, key: string): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(key)
}

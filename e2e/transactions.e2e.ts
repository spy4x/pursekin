/**
 * The quick entry: on any page, `t` opens a new transaction with every field but the amount taken
 * from the person's last one, so typing an amount and pressing Enter adds it and goes back to the
 * page the person was on.
 */
import { type APIRequestContext, type Page } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { expect, test } from "./fixtures/stack.ts"
import { signIn } from "./fixtures/app.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { openAccounts, openCategories } from "./fixtures/groups.ts"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"
import { TagsPage } from "./fixtures/tags.ts"

const apiBase = "http://app.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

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

/** Creates a household on the paid plan as the page's user: the free plan allows no entries. */
async function household(page: Page, name: string): Promise<void> {
  const groupId = uuidV7()
  const created = await page.request.post(`${apiBase}/api/groups`, {
    headers,
    data: { id: groupId, name },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(page.request, apiBase, groupId)
}

const rail = (page: Page) => page.getByRole("navigation", { name: "Main navigation" })
const amount = (page: Page) => page.locator("[data-e2e=transaction-amount-field] input[type=text]")
const chosen = (page: Page, field: string) =>
  page.locator(`select[data-e2e=transaction-${field}] option:checked`)

test.describe("transactions", () => {
  test("t on the accounts page, an amount and Enter add an entry like the last one and go back to the accounts; a tag picked on an entry filters the list", async ({ page, request }) => {
    const owner = "e2e_transactions_quick@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signIn(page, owner, password)
      await expect(page.locator("[data-e2e=shell-ws-status]")).toHaveText("Online")
      await household(page, "Daily money")

      await openCategories(page, "Daily money")
      await page.locator("[data-e2e=category-new]").click()
      await page.locator("[data-e2e=category-name-input]").fill("Coffee")
      await page.locator("[data-e2e=category-save]").click()
      await expect(page.locator("[data-e2e=category-save]")).toHaveCount(0)

      await openAccounts(page, "Daily money")
      await page.locator("[data-e2e=account-new]").click()
      await page.locator("[data-e2e=account-name-input]").fill("Wallet")
      const currency = page.locator("[data-e2e=account-currency-field] input")
      await currency.fill("EUR")
      await currency.press("Enter")
      await page.locator("[data-e2e=account-save]").click()
      await expect(page.locator("[data-e2e=account-save]")).toHaveCount(0)
      await page.getByRole("link", { name: "Back to accounts" }).click()
      await page.locator("[data-e2e=account-new]").click()
      await page.locator("[data-e2e=account-name-input]").fill("Card")
      await currency.fill("USD")
      await currency.press("Enter")
      await page.locator("[data-e2e=account-save]").click()
      await expect(page.locator("[data-e2e=account-save]")).toHaveCount(0)

      // The first entry, from the list: nothing to take a category from yet.
      await rail(page).getByRole("link", { name: "Transactions" }).click()
      await expect(page).toHaveURL("/transactions")
      await page.locator("[data-e2e=transaction-new-empty]").click()
      await expect(amount(page)).toBeFocused()
      // No default account and no last entry: the editor starts with the first account, and the
      // amount's currency follows the account the person picks.
      const amountField = page.locator("[data-e2e=transaction-amount-field]")
      await expect(chosen(page, "account")).toHaveText("\u2068Card\u2069 · \u2068USD\u2069")
      await expect(amountField).toContainText("Currency: US Dollar")
      // A refused entry left untouched and cancelled opens again without its errors.
      const cancel = page.locator("[data-e2e=transaction-cancel]")
      await amount(page).press("Enter")
      await expect(amount(page)).toHaveAttribute("aria-invalid", "true")
      await cancel.click()
      await expect(page).toHaveURL("/transactions")
      await page.locator("[data-e2e=transaction-new-empty]").click()
      await expect(amount(page)).toBeFocused()
      await expect(amount(page)).not.toHaveAttribute("aria-invalid", "true")
      // Cancel on an edited draft asks first, and Stay keeps the edit.
      await amount(page).fill("4.50")
      await cancel.click()
      await page.getByRole("button", { name: "Keep editing" }).click()
      await expect(amount(page)).toHaveValue("4.50")
      await page.locator("select[data-e2e=transaction-account]").selectOption({
        label: "\u2068Wallet\u2069 · \u2068EUR\u2069",
      })
      await expect(amountField).toContainText("Currency: Euro")
      // Enter with no category shows the editor's own message, not the browser's.
      await amount(page).fill("4.50")
      await amount(page).press("Enter")
      const category = page.locator("select[data-e2e=transaction-category]")
      await expect(page.getByText("Choose a category.")).toBeVisible()
      await expect(category).toBeFocused()
      await category.selectOption({ label: "Coffee" })
      // A refused save moves focus from Save to the field it names.
      const memo = page.locator("[data-e2e=transaction-memo]")
      await memo.fill("Latte‮")
      await page.locator("[data-e2e=transaction-save]").click()
      await expect(memo).toBeFocused()
      await expect(page.getByText("The memo has a hidden character")).toBeVisible()
      await memo.fill("Latte")
      await page.locator("[data-e2e=transaction-save]").click()
      await expect(page).toHaveURL("/transactions")
      await expect(page.locator("[data-e2e=transaction-row]")).toHaveCount(1)

      // The quick entry from another page: only the amount is typed.
      await rail(page).getByRole("link", { name: "Accounts" }).click()
      await expect(page).toHaveURL("/accounts")
      await page.keyboard.press("t")
      await expect(page).toHaveURL(/\/transactions\/new/)
      await expect(amount(page)).toBeFocused()
      await expect(chosen(page, "account")).toHaveText("\u2068Wallet\u2069 · \u2068EUR\u2069")
      await expect(chosen(page, "category")).toHaveText("Coffee")
      await expect(page.locator("[data-e2e=transaction-kind] [aria-checked=true]")).toHaveText(
        "Expense",
      )
      await page.keyboard.type("3")
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL("/accounts")

      await rail(page).getByRole("link", { name: "Transactions" }).click()
      const rows = page.locator("[data-e2e=transaction-row]")
      await expect(rows).toHaveCount(2)
      await expect(rows.first()).toHaveAttribute("aria-label", "Expense of €3.00 in Coffee, Today")
      await expect(rows.first().locator("[data-e2e=transaction-meta]")).toHaveText("Wallet · You")
      await expect(rows.nth(1)).toHaveAttribute("aria-label", "Expense of €4.50 in Coffee, Today")

      // A tag picked on an entry shows on its row, and the Tag filter keeps only that entry.
      const tags = new TagsPage(page)
      await tags.open()
      await tags.create("Trip")
      await rail(page).getByRole("link", { name: "Transactions" }).click()
      await rows.nth(1).click()
      await page.locator("[data-e2e=transaction-tags-picker]").getByText("Trip", { exact: true })
        .click()
      await page.locator("[data-e2e=transaction-save]").click()
      await expect(page).toHaveURL("/transactions")
      await expect(rows.nth(1).locator("[data-e2e=note-tag]")).toHaveText(["Trip"])
      await expect(rows.first().locator("[data-e2e=note-tag]")).toHaveCount(0)
      await page.locator("[data-e2e=filter-tag]").click()
      await page.locator("[role=menu] [role^=menuitem]").filter({ hasText: "Trip" }).click()
      await expect(page).toHaveURL(/[?&]tag=/)
      await expect(rows).toHaveCount(1)
      await expect(rows.first()).toHaveAttribute("aria-label", "Expense of €4.50 in Coffee, Today")
    } finally {
      await cleanup(request, owner)
    }
  })

  test("an entry is split into two categories, saved, and shows both parts when opened again (#704)", async ({ page, request }) => {
    const owner = "e2e_transactions_split@example.com"
    const longName = "Groceries, household supplies and everything for the weekend"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signIn(page, owner, password)
      await expect(page.locator("[data-e2e=shell-ws-status]")).toHaveText("Online")
      await household(page, "Split money")

      await openCategories(page, "Split money")
      for (const name of ["Coffee", longName]) {
        await page.locator("[data-e2e=category-new]").click()
        await page.locator("[data-e2e=category-name-input]").fill(name)
        await page.locator("[data-e2e=category-save]").click()
        await expect(page.locator("[data-e2e=category-save]")).toHaveCount(0)
        await page.locator("main").getByRole("link", { name: "Categories" }).click()
      }
      await openAccounts(page, "Split money")
      await page.locator("[data-e2e=account-new]").click()
      await page.locator("[data-e2e=account-name-input]").fill("Wallet")
      const currency = page.locator("[data-e2e=account-currency-field] input")
      await currency.fill("EUR")
      await currency.press("Enter")
      await page.locator("[data-e2e=account-save]").click()
      await expect(page.locator("[data-e2e=account-save]")).toHaveCount(0)

      await page.goto("/transactions/new")
      await expect(amount(page)).toBeFocused()
      // The quick entry stays as it was: one category, and one button to split.
      await expect(page.locator("[data-e2e=transaction-parts]")).toHaveCount(0)
      await expect(page.locator("[data-e2e=transaction-split]")).toHaveCount(1)

      await amount(page).fill("1234567.89")
      await page.locator("select[data-e2e=transaction-category]").selectOption({ label: "Coffee" })
      await page.locator("[data-e2e=transaction-split]").click()
      const parts = page.locator("[data-e2e=transaction-part]")
      await expect(parts).toHaveCount(2)
      const partAmount = (at: number) => parts.nth(at).locator("input[type=text]")
      const partCategory = page.locator("select[data-e2e=transaction-part-category-1]")
      await expect(chosen(page, "category")).toHaveText("Coffee")
      await partCategory.selectOption({ label: longName })

      // Save goes nowhere until the parts add up, and the focus moves to how much is left.
      const left = page.locator("[data-e2e=transaction-parts-left]")
      const save = page.locator("[data-e2e=transaction-save]")
      await partAmount(0).fill("1000000")
      await partAmount(1).fill("200000")
      await expect(left).toContainText("34,567.89")
      await save.click()
      await expect(left).toBeFocused()
      // Enter says the same as Save, on the part that lacks its category.
      await partCategory.selectOption("")
      await partAmount(1).fill("234567.89")
      await expect(left).toContainText("€0.00")
      await partAmount(1).press("Enter")
      await expect(partCategory).toBeFocused()
      await expect(parts.nth(1)).toContainText("Choose a category.")
      await partCategory.selectOption({ label: longName })

      const { violations } = await new AxeBuilder({ page })
        .include("[data-e2e=transaction-parts]").withTags(WCAG_TAGS).analyze()
      expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])

      await save.click()
      await expect(page).toHaveURL("/transactions")
      await expect(page.locator("[data-e2e=transaction-category]")).toContainText("+ 1 more")
      await page.locator("[data-e2e=transaction-row]").click()
      await expect(parts).toHaveCount(2)
      await expect(chosen(page, "category")).toHaveText("Coffee")
      await expect(partAmount(0)).toHaveValue(/^1,?000,?000\.00$/)
      await expect(page.locator("select[data-e2e=transaction-part-category-1] option:checked"))
        .toHaveText(longName)
      await expect(partAmount(1)).toHaveValue(/^234,?567\.89$/)

      // #709: the list's category filter finds the entry by its second part's category too.
      await page.goBack()
      await expect(page).toHaveURL("/transactions")
      await page.locator("[data-e2e=filter-category]").click()
      await page.locator("[role=menu] [role^=menuitem]").filter({ hasText: longName }).click()
      await expect(page).toHaveURL(/[?&]category=/)
      await expect(page.locator("[data-e2e=transaction-row]")).toHaveCount(1)
    } finally {
      await cleanup(request, owner)
    }
  })
})

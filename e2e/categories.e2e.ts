import { type APIRequestContext, type Page } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { expectFitsInLanguages, expectNotCovered } from "@jsr/spy4x__preact-playwright"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { openAccounts, openCategories } from "./fixtures/groups.ts"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"

const apiBase = "http://app.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"

const VIEWER = 1

interface ServerCategory {
  id: string
  name: string
  parentId: string | null
  archivedAt: string | null
}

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

/** Creates a paid household as the page's user; `viewer`, when given, joins it as a viewer. */
async function household(
  owner: Page,
  request: APIRequestContext,
  name: string,
  viewer?: string,
): Promise<string> {
  const groupId = uuidV7()
  const created = await owner.request.post(`${apiBase}/api/groups`, {
    headers,
    data: { id: groupId, name },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(owner.request, apiBase, groupId)
  if (viewer) {
    const added = await request.post(`${apiBase}/api/test/add-member`, {
      data: { login: viewer, groupId, role: VIEWER },
    })
    expect(added.status(), await added.text()).toBe(200)
  }
  return groupId
}

async function serverCategories(page: Page, groupId: string): Promise<ServerCategory[]> {
  const response = await page.request.get(`${apiBase}/api/groups/${groupId}/categories`)
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).categories
}

const CATEGORY_URL = /\/categories\/[0-9a-f-]{36}$/

/** Types a name into the open editor, saves it and goes back to the list. */
async function saveNamed(page: Page, name: string): Promise<void> {
  await page.locator("[data-e2e=category-name-input]").fill(name)
  await page.locator("[data-e2e=category-save]").click()
  await expect(page).toHaveURL(CATEGORY_URL)
  await expect(page.locator("[data-e2e=category-save]")).toHaveCount(0)
  await page.locator("[data-e2e=page-back]").click()
  await expect(page).toHaveURL("/categories")
}

/** The row menu of the category named `name`. */
function menuOf(page: Page, name: string) {
  return page.locator("li", { has: page.getByRole("link", { name, exact: true }) })
    .locator("[data-e2e=category-menu]")
}

test.describe("categories", () => {
  test.describe.configure({ timeout: 120_000 })

  test("a category and its subcategory made by the owner show in a viewer's open tab without a reload, and archiving the parent takes both away until it comes back", async ({ browser, request }) => {
    const owner = "e2e_categories_live_owner@example.com"
    const viewer = "e2e_categories_live_viewer@example.com"
    const baseURL = test.info().project.use.baseURL
    for (const email of [owner, viewer]) await cleanup(request, email)
    const ownerContext = await browser.newContext({ baseURL })
    const viewerContext = await browser.newContext({ baseURL })
    try {
      for (const email of [owner, viewer]) await signUp(request, email)
      const ownerPage = await ownerContext.newPage()
      await signInOnline(ownerPage, owner)
      const groupId = await household(ownerPage, request, "Spending team", viewer)

      // The viewer's tab counts its page loads, so a reload, which would read the categories on
      // its own, fails the test instead of passing it.
      const viewerPage = await viewerContext.newPage()
      let viewerLoads = 0
      viewerPage.on("load", () => viewerLoads++)
      await signInOnline(viewerPage, viewer)
      await openCategories(viewerPage, "Spending team")
      await expect(viewerPage.locator("[data-e2e=categories-read-only]")).toBeVisible()
      await expect(viewerPage.locator("[data-e2e=category-new]")).toHaveCount(0)
      const loadsBefore = viewerLoads
      const viewerNames = viewerPage.locator("[data-e2e=category-name] bdi")

      await openCategories(ownerPage, "Spending team")
      await ownerPage.locator("[data-e2e=category-new]").click()
      await expect(ownerPage).toHaveURL("/categories/new")
      await saveNamed(ownerPage, "Food")
      await expect(viewerNames).toHaveText(["Food"], { timeout: 5_000 })

      // Add subcategory from Food's menu opens the editor with Food as its parent.
      await menuOf(ownerPage, "Food").click()
      await ownerPage.locator("[data-e2e=category-menu-add-child]:visible").click()
      await expect(ownerPage).toHaveURL(/\/categories\/new\?parent=/)
      await expect(ownerPage.locator("[data-e2e=category-parent] input")).toHaveValue("Food")
      await saveNamed(ownerPage, "Groceries")
      const ownerNames = ownerPage.locator("[data-e2e=category-name] bdi")
      await expect(ownerNames).toHaveText(["Food", "Groceries"])
      await expect(viewerNames).toHaveText(["Food", "Groceries"], { timeout: 5_000 })
      // The viewer's row menus hold the Transactions link and nothing that changes a category.
      await menuOf(viewerPage, "Food").click()
      await expect(viewerPage.locator("[role=menuitem]:visible")).toHaveText(["Transactions"])
      await viewerPage.keyboard.press("Escape")
      const food = (await serverCategories(ownerPage, groupId)).find((c) => c.name === "Food")!
      const groceries = (await serverCategories(ownerPage, groupId))
        .find((c) => c.name === "Groceries")!
      expect(groceries.parentId).toBe(food.id)

      // A sibling's name, in other letter case, is refused (D3).
      await ownerPage.locator("[data-e2e=category-new]").click()
      await ownerPage.locator("[data-e2e=category-name-input]").fill("FOOD")
      await ownerPage.locator("[data-e2e=category-save]").click()
      await expect(
        ownerPage.getByText(/There is already an expense category called \u2068?FOOD\u2069?\./),
      )
        .toBeVisible()
      await expect(ownerPage).toHaveURL("/categories/new")
      // Leaving with the refused name typed asks first.
      await ownerPage.locator("[data-e2e=category-cancel]").first().click()
      await ownerPage.getByRole("button", { name: "Discard", exact: true }).click()
      await expect(ownerPage).toHaveURL("/categories")

      // Archiving Food asks first, naming Groceries, and then takes both away.
      await menuOf(ownerPage, "Food").click()
      await ownerPage.locator("[data-e2e=category-archive]:visible").click()
      const dialog = ownerPage.locator("[data-e2e=category-archive-dialog]")
      await expect(dialog).toContainText("Groceries")
      await ownerPage.locator("[data-e2e=category-archive-confirm]").click()
      await expect(ownerNames).toHaveCount(0)
      await expect(viewerNames).toHaveCount(0, { timeout: 5_000 })
      const archived = await serverCategories(ownerPage, groupId)
      expect(archived.map((c) => c.name).sort()).toEqual(["Food", "Groceries"])
      expect(archived.every((c) => c.archivedAt !== null)).toBe(true)

      // Unarchiving Food brings Groceries back with it (D2).
      await ownerPage.locator("[data-e2e=categories-menu]").click()
      await ownerPage.locator("[data-e2e=categories-toggle-archived]").click()
      await menuOf(ownerPage, "Food").click()
      await ownerPage.locator("[data-e2e=category-unarchive]:visible").click()
      await expect(viewerNames).toHaveText(["Food", "Groceries"], { timeout: 5_000 })
      const back = await serverCategories(ownerPage, groupId)
      expect(back.map((c) => c.name).sort()).toEqual(["Food", "Groceries"])
      expect(back.every((c) => c.archivedAt === null)).toBe(true)

      expect(viewerLoads).toBe(loadsBefore)
    } finally {
      await ownerContext.close()
      await viewerContext.close()
      for (const email of [owner, viewer]) await cleanup(request, email)
    }
  })

  test("a 60-character name and a long unbroken alias leave the editor without sideways scroll on a 390 px phone", async ({ page, request }) => {
    const owner = "e2e_categories_long_name@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signInOnline(page, owner)
      await household(page, request, "Long names")
      await openCategories(page, "Long names")
      await page.setViewportSize({ width: 390, height: 800 })
      await page.locator("[data-e2e=category-new]").click()
      const name = "W".repeat(60)
      await page.locator("[data-e2e=category-name-input]").fill(name)
      // The colour preview repeats the name, cut short to the field's width.
      await expect(page.locator("[data-e2e=color-field-preview] bdi")).toHaveText(name)
      const aliases = page.locator("#category-aliases")
      for (
        const alias of ["Lidl", "Пятёрочка", "Hypermarché-Leclerc-Saint-Jean-de-Luz-Centre-Ville"]
      ) {
        await aliases.fill(alias)
        await aliases.press("Enter")
      }
      await expect(page.locator("[data-e2e=category-aliases] li")).toHaveCount(3)
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(390)
    } finally {
      await cleanup(request, owner)
    }
  })

  test("the last category previews this month's total on hover or i, passes axe in both themes and keeps touch navigation", async ({ browser, request }) => {
    test.setTimeout(240_000)
    const email = `e2e-categories-preview-${uuidV7().slice(-8)}@example.com`
    const context = await browser.newContext({ baseURL: apiBase, hasTouch: true })
    try {
      await signUp(request, email)
      const page = await context.newPage()
      await signInOnline(page, email)
      const groupId = await household(page, request, "Family")
      await openAccounts(page, "Family")
      await page.locator("[data-e2e=account-new]").click()
      await page.locator("[data-e2e=account-name-input]").fill("Wallet")
      const currency = page.locator("[data-e2e=account-currency-field] input")
      await currency.fill("EUR")
      await currency.press("Enter")
      await page.locator("[data-e2e=account-save]").click()
      await expect(page.locator("[data-e2e=account-save]")).toHaveCount(0)

      // An English name on every page, the Arabic one too, long enough to be cut short.
      const spent = "Groceries"
      const earned = "Zebra consulting " + "x".repeat(40)
      await openCategories(page, "Family")
      for (
        const [url, name] of [["/categories/new", spent], ["/categories/new?kind=income", earned]]
      ) {
        await gotoApp(page, url, page.locator("[data-e2e=category-name-input]"))
        await saveNamed(page, name)
      }
      const made = await serverCategories(page, groupId)
      for (const [name, sum] of [[spent, "12.50"], [earned, "1234567.89"]]) {
        const id = made.find((category) => category.name === name)!.id
        const amount = page.locator("[data-e2e=transaction-amount-field] input[type=text]")
        await gotoApp(page, `/transactions/new?category=${id}`, amount)
        await amount.fill(sum)
        await page.locator("[data-e2e=transaction-save]").click()
        await expect(page.locator("[data-e2e=transaction-save]")).toHaveCount(0)
      }

      await openCategories(page, "Family")
      const names = page.locator("[data-e2e=category-name]")
      await expect(names).toHaveCount(2)
      const last = names.last()
      const card = page.locator("[data-hover-card]:popover-open")
      await page.setViewportSize({ width: 1440, height: 900 })
      // The name alone opens the card, never the row's empty space beside it.
      expect((await names.first().boundingBox())!.width).toBeLessThan(200)
      await names.first().hover()
      await expect(card).toContainText("Expense")
      await expect(card.locator("[data-e2e=category-month]")).toContainText("12.50")
      // The open card covers the row below, so it closes first.
      await page.mouse.move(0, 0)
      await expect(card).toHaveCount(0)
      await last.hover()
      await expect(card.locator("bdi").first()).toHaveText(earned)
      await expect(card).toContainText("Income")
      await expect(card.locator("[data-e2e=category-month]")).toContainText("1,234,567.89")
      await page.mouse.move(0, 0)
      await expect(card).toHaveCount(0)
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme })
        await last.press("i")
        await expect(card.getByRole("link").first()).toBeFocused()
        const axe = await new AxeBuilder({ page }).include("[data-hover-card]")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
        expect(axe.violations, colorScheme).toEqual([])
        await page.keyboard.press("Escape")
        await expect(card).toHaveCount(0)
        await expect(last).toBeFocused()
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await expectFitsInLanguages(page, {
        languages: ["en", "ru", "es", "de", "pt-BR", "fr", "ja", "zh-CN", "ar"],
        open: async (language) => {
          if (language !== "en") {
            await page.keyboard.press("Escape")
            await page.locator("[data-e2e=rail-shell-more]").click()
            await page.locator("[data-e2e=app-shell-sheet-language]").click()
            await page.locator(`[data-e2e=language-dialog] [data-value="${language}"]`).click()
            await expect(page.locator("html")).toHaveAttribute("lang", language)
            await page.locator("[data-e2e=language-dialog-done]").click()
          }
          await expect(page.locator("html")).toHaveAttribute("lang", language)
          await expect(names).toHaveCount(2)
          await last.scrollIntoViewIfNeeded()
          await last.press("i")
          await expect(card.getByRole("link")).toHaveCount(3)
          await expect(card.locator("[data-e2e=category-month]")).toBeVisible()
          for (const link of await card.getByRole("link").all()) await expectNotCovered(link)
        },
        target: () => page.locator("[data-hover-card]:popover-open > div"),
      })
      await page.keyboard.press("Escape")
      const menu = page.locator("[data-e2e=category-menu]").last()
      await expectNotCovered(last)
      await expectNotCovered(menu)
      await menu.tap()
      await expect(page.locator("[data-e2e=category-menu-add]:visible")).toBeVisible()
      await page.keyboard.press("Escape")
      await last.tap()
      await expect(page).toHaveURL(CATEGORY_URL)
    } finally {
      await context.close()
      await cleanup(request, email)
    }
  })

  test("archiving a parent from its own page asks first, Escape keeps it, and confirming archives its subcategory too", async ({ page, request }) => {
    const owner = "e2e_categories_editor_archive@example.com"
    await cleanup(request, owner)
    try {
      await signUp(request, owner)
      await signInOnline(page, owner)
      const groupId = await household(page, request, "Archive here")
      await openCategories(page, "Archive here")
      await page.locator("[data-e2e=category-new]").click()
      await saveNamed(page, "Food")
      await menuOf(page, "Food").click()
      await page.locator("[data-e2e=category-menu-add-child]:visible").click()
      await saveNamed(page, "Groceries")
      await page.getByRole("link", { name: "Food", exact: true }).click()
      await expect(page).toHaveURL(CATEGORY_URL)

      const menu = page.locator("[data-e2e=category-editor-menu]")
      const dialog = page.locator("[data-e2e=category-archive-dialog]")
      await menu.click()
      await page.locator("[data-e2e=category-editor-archive]:visible").click()
      await expect(dialog).toContainText("Groceries")
      // Focus starts on Cancel so pressing Enter cannot archive the category by accident.
      await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(dialog).toHaveCount(0)
      await expect(menu).toBeFocused()
      const active = await serverCategories(page, groupId)
      expect(active.map((c) => c.name).sort()).toEqual(["Food", "Groceries"])
      expect(active.every((c) => c.archivedAt === null)).toBe(true)

      await menu.click()
      await page.locator("[data-e2e=category-editor-archive]:visible").click()
      await page.locator("[data-e2e=category-archive-confirm]").click()
      await expect(page.locator("[data-e2e=category-summary]")).toContainText("Archived")
      const archived = await serverCategories(page, groupId)
      expect(archived.map((c) => c.name).sort()).toEqual(["Food", "Groceries"])
      expect(archived.every((c) => c.archivedAt !== null)).toBe(true)
    } finally {
      await cleanup(request, owner)
    }
  })
})

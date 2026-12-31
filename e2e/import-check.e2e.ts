import { Buffer } from "node:buffer"
import { AxeBuilder } from "@axe-core/playwright"
import type { APIRequestContext, Page } from "@playwright/test"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"

/**
 * The check screen of an import, on a phone and wider: a person reads each row's date, amount, category and
 * status without scrolling sideways, for another app's history and for a bank statement. A person
 * whose saved match no longer fits is told to upload the file again.
 */

const apiBase = "http://app.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"
const BANK = 2
const EXPENSE = 1
const INCOME = 2
/** The household's spending category, long enough to wrap on a phone. */
const SPENDING = "Books, paper and everything else for the school year"
const PAY = "Pay"

const LONG_PAYEE =
  "Internationale Buchhandlung und Schreibwaren Nord GmbH und Co. Kommanditgesellschaft"
/** What a bank writes under a payment: one long word with nowhere to break. */
const REFERENCE =
  "EREF+202601031234567890123456789012MREF+DE98ZZZ09999999999CRED+DE98ZZZ09999999999SVWZ+2026"

const YNAB = `"Account","Flag","Date","Payee","Category Group/Category","Category Group",` +
  `"Category","Memo","Outflow","Inflow","Cleared"\n` +
  `"Checking","","03/14/2024","${LONG_PAYEE}","Everyday expenses: Books and paper",` +
  `"Everyday expenses","Books and paper","${REFERENCE}","$1,234,567.89","$0.00","Cleared"\n` +
  `"Checking","","03/15/2024","Cafe","Food: Eating out","Food","Eating out","Lunch","$12.34",` +
  `"$0.00","Cleared"\n`

const FIREFLY =
  `group_id,journal_id,type,currency_code,amount,foreign_currency_code,foreign_amount,` +
  `description,date,source_name,source_iban,source_type,destination_name,destination_iban,` +
  `destination_type,category,tags,notes\n` +
  `1,1,Withdrawal,EUR,'-1234567.89,,,Books,2024-03-01T00:00:00+01:00,Checking,,Asset account,` +
  `${LONG_PAYEE},,Expense account,Books and paper,,${REFERENCE}\n` +
  `2,2,Transfer,EUR,500.00,USD,462.10,Saving,2024-03-03T00:00:00+01:00,Checking,,Asset account,` +
  `Dollar savings for the long summer holiday,,Asset account,,,\n`

const STATEMENT = `Date,Description,Amount,Currency,Balance\n` +
  `2026-01-02,Salary,2500000.00,EUR,2500000.00\n` +
  `2026-01-03,${LONG_PAYEE} ${REFERENCE},-1234567.89,EUR,1265432.11\n`

test.use({ viewport: { width: 390, height: 844 } })
test.describe.configure({ timeout: 180_000 })

/** Runs one operation as the page's signed-in person, the way the app's HTTP transport does. */
async function call(page: Page, name: string, data: unknown): Promise<void> {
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
}

/** A new person signed in, with a paid household that has a Checking account in euros. */
async function household(page: Page, request: APIRequestContext, email: string) {
  const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
    headers,
    data: { email, password },
  })
  expect(signedUp.ok(), await signedUp.text()).toBe(true)
  await signIn(page, email, password)
  const groupId = uuidV7()
  const created = await page.request.post(`${apiBase}/api/groups`, {
    headers,
    data: { id: groupId, name: `Check ${uuidV7().slice(-6)}` },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(page.request, apiBase, groupId)
  const accountId = uuidV7()
  await call(page, "account.create", {
    groupId,
    id: accountId,
    name: "Checking",
    kind: BANK,
    currency: "EUR",
    startingBalance: 0,
  })
  for (const [name, kind] of [[SPENDING, EXPENSE], [PAY, INCOME]] as const) {
    await call(page, "category.create", {
      groupId,
      id: uuidV7(),
      name,
      kind,
      icon: "tag",
      color: "#3b82f6",
      parentId: null,
    })
  }
  const selected = await page.request.put(`${apiBase}/api/groups/selected`, {
    headers,
    data: { groupId },
  })
  expect(selected.ok(), await selected.text()).toBe(true)
  // Only once the app holds the selected household does a picker upload into it.
  const status = page.locator("[data-e2e=shell-ws-status]")
  await gotoApp(page, "/accounts", status)
  await expect(status).toHaveText("Online")
  await expect(page.locator("main")).toContainText("Checking")
  return { groupId, accountId }
}

/** Uploads `text` on the picker at `path` and waits for the import to be read. */
async function upload(page: Page, path: string, name: string, text: string): Promise<void> {
  await page.goto(path)
  // A statement asks for a category for each sign; another app's file names its own.
  if (path.includes("bank-statement")) {
    for (const [sign, label] of [["expense", SPENDING], ["income", PAY]]) {
      const select = page.locator(`[data-e2e=statement-${sign}-category]`)
      await expect(select.locator("option", { hasText: label })).toHaveCount(1)
      await select.selectOption({ label })
      await expect(select.locator("option:checked")).toHaveText(label)
    }
  }
  await page.locator("input[type=file]").setInputFiles({
    name,
    mimeType: "text/csv",
    buffer: Buffer.from(text),
  })
  await expect(page).toHaveURL(/\/imports\/[0-9a-f-]{36}$/)
  await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")
}

/** Switches the theme and waits for the colours to settle, so axe never measures them half way. */
async function switchTheme(page: Page, colorScheme: "light" | "dark"): Promise<void> {
  await page.emulateMedia({ colorScheme })
  await expect(page.locator("html")).toHaveCSS("color-scheme", colorScheme)
  await page.evaluate(() =>
    Promise.allSettled(
      document.getAnimations().filter((one) => one instanceof CSSTransition).map((one) =>
        one.finished
      ),
    )
  )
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

/** Expects every row's cells inside the list, and nothing on the page to scroll sideways. */
async function expectReadable(page: Page, headers: readonly string[], count = 2): Promise<void> {
  const rows = page.locator("[data-e2e=import-review-row]")
  await expect(rows).toHaveCount(count)
  await expect(page.getByRole("columnheader")).toHaveText([...headers])
  // Below 1024 px a row is a rounded card, and its cells drop the table's own padding.
  const card = page.viewportSize()!.width < 1024
  const cell = rows.first().locator("td").first()
  if (card) {
    await expect(rows.first()).not.toHaveCSS("border-top-left-radius", "0px")
    await expect(cell).toHaveCSS("padding-top", "0px")
  } else await expect(cell).not.toHaveCSS("padding-top", "0px")
  const sideways = await page.evaluate(() =>
    [document.scrollingElement!, ...document.querySelectorAll("main *")]
      .filter((element) => {
        const { overflowX } = getComputedStyle(element)
        const scrolls = overflowX === "auto" || overflowX === "scroll" ||
          element === document.scrollingElement
        return scrolls && element.scrollWidth > element.clientWidth
      })
      .map((element) => `${element.tagName}.${element.className}`)
  )
  expect(sideways, `at ${page.viewportSize()?.width} px`).toEqual([])
  const list = (await page.locator("[data-e2e=import-review]").boundingBox())!
  for (const row of await rows.all()) {
    for (const cell of await row.locator("th, td").all()) {
      const box = await cell.boundingBox()
      if (!box || box.height === 0) continue
      const text = await cell.innerText()
      expect(box.x, text).toBeGreaterThanOrEqual(list.x)
      expect(box.x + box.width, text).toBeLessThanOrEqual(list.x + list.width + 1)
      expect(await cell.evaluate((node) => node.scrollWidth <= node.clientWidth), text).toBe(true)
    }
  }
}

test.describe("checking an import on a phone and wider", () => {
  test("a person reads every row of a YNAB, a Firefly III and a statement file without scrolling sideways", async ({ page, request }) => {
    test.setTimeout(180_000)
    const email = `e2e-import-check-${uuidV7().slice(-8)}@example.com`
    try {
      const { accountId } = await household(page, request, email)
      const files = [
        {
          path: "/imports/new?kind=app-history",
          name: "ynab.csv",
          text: YNAB,
          texts: ["Payee", "Account"],
        },
        {
          path: "/imports/new?kind=app-history",
          name: "firefly.csv",
          text: FIREFLY,
          texts: ["Payee", "Account"],
        },
        {
          path: `/imports/new?kind=bank-statement&accountId=${accountId}`,
          name: "january.csv",
          text: STATEMENT,
          texts: ["Memo"],
        },
      ]
      for (const { path, name, text, texts } of files) {
        await test.step(name, async () => {
          await upload(page, path, name, text)
          const headers = ["Line", "Date", "Amount", "Category", ...texts]
          await expectReadable(page, headers)
          await expect(page.locator("[data-e2e=import-review]")).toContainText("1,234,567.89")
          for (const colorScheme of ["light", "dark"] as const) {
            await switchTheme(page, colorScheme)
            expect(await axeViolations(page), colorScheme).toEqual([])
          }
          // The same file again: every row now says why it is left out.
          await page.locator("[data-e2e=import-submit]").click()
          await expect(page.locator("[data-e2e=import-step]"))
            .toHaveAttribute("data-status", "committed")
          await upload(page, path, name, text)
          await expectReadable(page, [...headers, "Status"])
          await expect(page.locator("[data-e2e=import-review-status]"))
            .toHaveText(["Saved before", "Saved before"])
          expect(await axeViolations(page)).toEqual([])
          // A tablet keeps the cards; a laptop and a desktop draw a table with every column in view.
          for (const width of [768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 })
            await expectReadable(page, [...headers, "Status"])
          }
          await page.setViewportSize({ width: 390, height: 844 })
        })
      }
      await test.step("the next statement repeats two saved rows and adds one", async () => {
        const { path, name } = files[2]
        const added = `2026-02-03,${LONG_PAYEE} ${REFERENCE},-1000000.00,EUR,265432.11\n`
        await upload(page, path, name, STATEMENT + added)
        // The new row has a category to choose, next to the saved rows' reasons.
        await expect(page.locator("[data-e2e=import-review-row] select")).toHaveCount(1)
        for (const width of [390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          await expectReadable(page, ["Line", "Date", "Amount", "Category", "Memo", "Status"], 3)
        }
        // Russian has the widest words and dates of the site's languages.
        await page.evaluate(() => localStorage.setItem("language", "ru"))
        await page.reload()
        await expect(page.locator("html")).toHaveAttribute("lang", "ru")
        const russian = ["Строка", "Дата", "Сумма", "Категория", "Комментарий", "Статус"]
        for (const width of [390, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: 900 })
          await expectReadable(page, russian, 3)
        }
      })
    } finally {
      const response = await request.post(`${apiBase}/api/test/cleanup-user`, {
        data: { login: email },
      })
      expect.soft(response.status(), await response.text()).toBe(200)
    }
  })

  test("a preview whose saved match no longer fits asks for the file again and offers no import", async ({ page, request }) => {
    const email = `e2e-import-check-${uuidV7().slice(-8)}@example.com`
    try {
      await household(page, request, email)
      // What the server answers when a deploy changed the kind's fields after the file was read.
      await page.route("**/imports/*/check", (route) =>
        route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ error: { message: "Unknown field", code: "INVALID_REQUEST" } }),
        }))
      await upload(page, "/imports/new?kind=app-history", "ynab.csv", YNAB)
      const outdated = page.locator("[data-e2e=import-outdated]")
      await expect(outdated).toContainText("out of date")
      await expect(page.locator("[data-e2e=import-submit]")).toHaveCount(0)
      await expect(page.locator("[data-e2e=import-cancel]")).toBeVisible()
      expect(await axeViolations(page)).toEqual([])
      await outdated.getByRole("link", { name: "Choose another file" }).click()
      await expect(page).toHaveURL("/imports/new?kind=app-history")
    } finally {
      const response = await request.post(`${apiBase}/api/test/cleanup-user`, {
        data: { login: email },
      })
      expect.soft(response.status(), await response.text()).toBe(200)
    }
  })
})

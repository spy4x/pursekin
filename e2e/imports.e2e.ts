import { Buffer } from "node:buffer"
import { readFile } from "node:fs/promises"
import process from "node:process"
import { AxeBuilder } from "@axe-core/playwright"
import { type APIRequestContext, type BrowserContext, type Page } from "@playwright/test"
import { expect, test } from "./fixtures/stack.ts"
import { gotoApp, signIn } from "./fixtures/app.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { openNotes } from "./fixtures/groups.ts"
import { payForGroup, signUpWithCode } from "./fixtures/sign-up.ts"

/**
 * Importing notes from a CSV: an editor uploads a file with one bad row, matches a column, sees the
 * problem by its spreadsheet line, imports the rest as one batch and undoes it. An operator then
 * finds the import in the admin app by its status and counts, without the file's content. A second
 * upload of the same file skips the titles the group has, until the person imports one anyway. A
 * ready import the person cancels is gone from the picker and from the server.
 * Importing a bank statement: an owner opens it from the account's menu, imports and undoes it,
 * and a viewer of the same household gets no upload and no Undo. A statement no built-in layout
 * reads asks for its columns, which the owner answers by keyboard; the next file with that header
 * skips the question. Importing another app's history:
 * a member opens it from the Accounts page, sees what the save creates by name, and undoes it.
 */

const apiBase = "http://app.localhost"
const adminBase = "http://admin.localhost"
const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"
const OPERATOR = 2

// Tall enough that every row is on screen: the notes list draws only the rows in view.
test.use({ viewport: { width: 1280, height: 1600 } })

// Two apps, a read job and a commit job: past the config's 60 s on a busy dev server.
test.describe.configure({ timeout: 120_000 })

async function cleanup(request: APIRequestContext, email: string): Promise<void> {
  const response = await request.post(`${apiBase}/api/test/cleanup-user`, {
    data: { login: email },
  })
  expect.soft(response.status(), await response.text()).toBe(200)
}

/** Line 1 names the columns; line 3 has no title. "Details" is no body name, so it is mapped by hand. */
const CSV = `Title,Details\nGroceries,milk and eggs\n,an orphan body\nHoliday plan,beach\n`

/** A new person signed in on `page`, with a paid group of their own. */
async function editorWithGroup(page: Page, request: APIRequestContext, email: string) {
  const groupName = `Import ${uuidV7().slice(-6)}`
  const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
    headers,
    data: { email, password },
  })
  expect(signedUp.ok(), await signedUp.text()).toBe(true)
  await signIn(page, email, password)
  const groupId = uuidV7()
  const created = await page.request.post(`${apiBase}/api/groups`, {
    headers,
    data: { id: groupId, name: groupName },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(page.request, apiBase, groupId)
  return { groupName, groupId }
}

/** Uploads `csv` on the notes picker and waits until the import is read. */
async function upload(page: Page, csv: string): Promise<void> {
  await page.locator("input[type=file]").setInputFiles({
    name: "plan.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  })
  await expect(page).toHaveURL(/\/imports\/[0-9a-f-]{36}$/)
  await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")
}

test.describe("importing notes from a file", () => {
  test("an editor imports a CSV with one bad row as one batch, undoes it, and an operator sees only its counts", async ({ page, browser, request }) => {
    const email = `e2e-import-${uuidV7().slice(-8)}@example.com`
    let admin: BrowserContext | null = null
    try {
      const { groupName } = await editorWithGroup(page, request, email)

      // The notes menu leads to the picker of the notes kind.
      await openNotes(page, groupName)
      await page.locator("[data-e2e=notes-menu]").click()
      await page.locator("[data-e2e=notes-import]").click()
      await expect(page).toHaveURL("/imports/new?kind=notes")
      await expect(page.getByRole("heading", { level: 1, name: "Import notes" })).toBeVisible()

      await upload(page, CSV)
      const importId = page.url().split("/").at(-1)!

      // Matching the body column checks every row again, with no button to press.
      await expect(page.locator("#import-mapper-title")).toHaveValue("0")
      await page.locator("#import-mapper-body").selectOption("1")
      await expect(page.locator("[data-e2e=import-check]")).toHaveText(
        "2 of 3 rows can be imported.",
      )
      // Counted as a spreadsheet counts: the header is line 1, so the bad row is line 3.
      await expect(page.getByRole("button", { name: /Line 3/ })).toBeVisible()

      await page.locator("[data-e2e=import-submit]").click()
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute(
        "data-status",
        "committed",
      )
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("2 notes imported")
      await expect(page.locator("[data-e2e=import-left-out]")).toBeVisible()

      await page.locator("[data-e2e=import-go]").click()
      const titles = page.locator("[data-e2e=note-item-title]")
      // Saved in one transaction, so their order in the list is not the test's to fix.
      await expect(titles).toHaveCount(2)
      expect((await titles.allInnerTexts()).toSorted()).toEqual(["Groceries", "Holiday plan"])

      // Undo, behind a confirmation; focus lands on the new heading once the dialog closes.
      await page.goBack()
      await page.locator("[data-e2e=import-undo]").click()
      const dialog = page.locator("[data-e2e=import-undo-dialog]")
      await dialog.getByRole("button", { name: "Delete 2 notes", exact: true }).click()
      const heading = page.locator("[data-e2e=import-heading]")
      await expect(heading).toHaveText("Import undone")
      await expect(heading).toBeFocused()

      // The batch left the live list for the deleted notes.
      await page.locator("[data-e2e=import-show-removed]").click()
      await expect(page.locator("[data-e2e=notes-deleted-banner]")).toBeVisible()
      await expect(titles).toHaveCount(2)
      await page.locator("[data-e2e=notes-show-live]").click()
      await expect(titles).toHaveCount(0)

      // The operator's list: the import's status and counts, never its file or cells.
      const promoted = await request.post(`${apiBase}/api/test/set-role`, {
        data: { login: email, role: OPERATOR },
      })
      expect(promoted.ok(), await promoted.text()).toBe(true)
      admin = await browser.newContext({ baseURL: adminBase })
      const ops = await admin.newPage()
      await ops.goto(`${adminBase}/sign-in`)
      await ops.locator("[data-e2e=auth-form-login]").fill(email)
      await ops.locator("[data-e2e=auth-form-password]").fill(password)
      await ops.locator("[data-e2e=auth-form-submit]").click()
      await expect(ops.locator("[data-e2e=admin-dashboard-title]")).toBeVisible()
      await ops.getByRole("link", { name: "Imports" }).first().click()
      await expect(ops).toHaveURL(`${adminBase}/imports`)
      // A choice chip hides its radio, so the chip's label takes the click.
      await ops.locator("label", { has: ops.locator("[data-e2e=admin-imports-chip-undone]") })
        .click()
      await expect(ops).toHaveURL(`${adminBase}/imports?status=undone`)
      const row = ops.locator("tr", { has: ops.locator(`[data-e2e=admin-import-${importId}]`) })
      await expect(row.locator("[data-e2e=admin-import-group]")).toHaveText(groupName)
      // A wide window shows the status and counts in their columns, after the phone line's copy.
      await expect(row.locator("[data-e2e=admin-import-status]").last()).toHaveAttribute(
        "data-status",
        "undone",
      )
      await expect(row.locator("[data-e2e=admin-import-counts]").last()).toHaveText(
        "3 rows · 2 saved · 1 left out",
      )
      const shown = await ops.locator("main").innerText()
      for (const secret of ["plan.csv", "Groceries", "milk and eggs", "an orphan body"]) {
        expect(shown).not.toContain(secret)
      }
    } finally {
      await admin?.close()
      await cleanup(request, email)
    }
  })

  test("importing the same file again skips the notes the group has, and Import anyway saves one", async ({ page, request }) => {
    const email = `e2e-import-${uuidV7().slice(-8)}@example.com`
    const file = `Title,Body\nGroceries,milk and eggs\nHoliday plan,beach\n`
    try {
      const { groupName } = await editorWithGroup(page, request, email)
      await openNotes(page, groupName)
      await page.goto("/imports/new?kind=notes")
      await upload(page, file)
      await page.locator("[data-e2e=import-submit]").click()
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("2 notes imported")

      // The second upload of the same file: both titles are taken, so both rows are skipped.
      await page.goto("/imports/new?kind=notes")
      await upload(page, file)
      const statuses = page.locator("[data-e2e=import-review-status]")
      await expect(statuses).toHaveText([
        "A note with this title exists",
        "A note with this title exists",
      ])
      await expect(page.locator("[data-e2e=import-review-summary]")).toHaveText(
        "0 to import · 2 skipped",
      )
      // Line 2 is the first row: the header is line 1.
      await page.getByRole("checkbox", { name: "Import anyway, line 2" }).check()
      await expect(page.locator("[data-e2e=import-review-summary]")).toHaveText(
        "1 to import · 1 skipped",
      )
      await page.locator("[data-e2e=import-submit]").click()
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("1 note imported")

      await page.locator("[data-e2e=import-go]").click()
      const titles = page.locator("[data-e2e=note-item-title]")
      await expect(titles).toHaveCount(3)
      expect((await titles.allInnerTexts()).toSorted()).toEqual(
        ["Groceries", "Groceries", "Holiday plan"],
      )
    } finally {
      await cleanup(request, email)
    }
  })

  test("an editor cancels a ready import, lands on the picker without it, and the server has it no more", async ({ page, request }) => {
    const email = `e2e-import-${uuidV7().slice(-8)}@example.com`
    try {
      const { groupName, groupId } = await editorWithGroup(page, request, email)
      await openNotes(page, groupName)
      await page.goto("/imports/new?kind=notes")
      await upload(page, CSV)
      const importId = page.url().split("/").at(-1)!

      await page.locator("[data-e2e=import-cancel]").click()
      const dialog = page.locator("[data-e2e=import-cancel-dialog]")
      await expect(dialog).toContainText("Cancel this import?")
      await dialog.locator("[data-e2e=confirm-dialog-confirm]").click()

      await expect(page).toHaveURL("/imports/new?kind=notes")
      await expect(page.getByRole("heading", { level: 1, name: "Import notes" })).toBeVisible()
      await expect(page.locator(`a[href="/imports/${importId}"]`)).toHaveCount(0)
      const gone = await page.request.get(`${apiBase}/api/groups/${groupId}/imports/${importId}`)
      expect(gone.status(), await gone.text()).toBe(404)
    } finally {
      await cleanup(request, email)
    }
  })
})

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

/** Selects the household and opens `url` in the app, with the socket online. */
async function openApp(page: Page, groupId: string, url: string): Promise<void> {
  const selected = await page.request.put(`${apiBase}/api/groups/selected`, {
    headers,
    data: { groupId },
  })
  expect(selected.ok(), await selected.text()).toBe(true)
  const status = page.locator("[data-e2e=shell-ws-status]")
  await gotoApp(page, url, status)
  await expect(status).toHaveText("Online")
}

const VIEWER = 1
const BANK = 2
const EXPENSE = 1
const INCOME = 2

/** A built-in CSV layout, with balances that add up: one salary in, one grocery bill out. */
const STATEMENT = `Date,Description,Amount,Currency,Balance\n` +
  `2026-01-02,Salary,2500.00,EUR,3500.00\n` +
  `2026-01-03,Grocer,-84.37,EUR,3415.63\n`

test.describe("importing a bank statement", () => {
  test("an owner imports a statement from the account's menu and undoes it, and a viewer gets neither the upload nor the Undo", async ({ browser, page, request }) => {
    const email = `e2e-statement-${uuidV7().slice(-8)}@example.com`
    const viewer = `e2e-statement-viewer-${uuidV7().slice(-8)}@example.com`
    let viewerContext: BrowserContext | null = null
    try {
      for (const login of [email, viewer]) {
        const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
          headers,
          data: { email: login, password },
        })
        expect(signedUp.ok(), await signedUp.text()).toBe(true)
      }
      await signIn(page, email, password)
      const groupId = uuidV7()
      const created = await page.request.post(`${apiBase}/api/groups`, {
        headers,
        data: { id: groupId, name: `Statement ${uuidV7().slice(-6)}` },
      })
      expect(created.status(), await created.text()).toBe(201)
      await payForGroup(page.request, apiBase, groupId)
      const added = await request.post(`${apiBase}/api/test/add-member`, {
        data: { login: viewer, groupId, role: VIEWER },
      })
      expect(added.status(), await added.text()).toBe(200)
      const accountId = uuidV7()
      await call(page, `account.create`, {
        groupId,
        id: accountId,
        name: "Checking",
        kind: BANK,
        currency: "EUR",
        startingBalance: 100_000,
      })
      for (const [name, kind] of [["Food", EXPENSE], ["Pay", INCOME]] as const) {
        await call(page, `category.create`, {
          groupId,
          id: uuidV7(),
          name,
          kind,
          icon: "tag",
          color: "#3b82f6",
          parentId: null,
        })
      }

      // The account's menu leads to the statement picker with this account chosen.
      await openApp(page, groupId, `/accounts/${accountId}`)
      await page.locator("[data-e2e=account-editor-menu]").click()
      await page.locator("[data-e2e=account-editor-import]").click()
      await expect(page).toHaveURL(`/imports/new?kind=bank-statement&accountId=${accountId}`)
      await expect(page.getByRole("heading", { level: 1, name: "Import a bank statement" }))
        .toBeVisible()
      await expect(page.locator("[data-e2e=statement-account]")).toHaveValue(accountId)
      await page.locator("[data-e2e=statement-expense-category]").selectOption({ label: "Food" })
      await page.locator("[data-e2e=statement-income-category]").selectOption({ label: "Pay" })

      await page.locator("input[type=file]").setInputFiles({
        name: "january.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(STATEMENT),
      })
      await expect(page).toHaveURL(/\/imports\/[0-9a-f-]{36}$/)
      const importUrl = new URL(page.url()).pathname
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")

      // Each row takes its sign's category from the upload unless the person picks another.
      const categories = page.locator("[data-e2e=statement-row-category]")
      await expect(categories).toHaveCount(2)
      await expect(categories.nth(0)).toHaveValue("")
      await expect(categories.nth(0).locator("option").first()).toHaveText("Pay (default)")
      await expect(categories.nth(1).locator("option").first()).toHaveText("Food (default)")

      const submit = page.locator("[data-e2e=import-submit]")
      await expect(submit).toHaveText("Import 2 transactions")
      await submit.click()
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute(
        "data-status",
        "committed",
      )
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("2 transactions imported")

      // A viewer finds no import in the account's menu, no upload, and no Undo on the import.
      viewerContext = await browser.newContext({ baseURL: test.info().project.use.baseURL })
      const peek = await viewerContext.newPage()
      await signIn(peek, viewer, password)
      await openApp(peek, groupId, `/accounts/${accountId}`)
      await expect(peek.locator("[data-e2e=account-name-input]")).toBeDisabled()
      await expect(peek.locator("[data-e2e=account-editor-menu]")).toHaveCount(0)
      await peek.goto(`/imports/new?kind=bank-statement&accountId=${accountId}`)
      await expect(peek.locator("[data-e2e=import-viewer]")).toBeVisible()
      await expect(peek.locator("input[type=file]")).toHaveCount(0)
      await expect(peek.locator("[data-e2e=statement-account]")).toHaveCount(0)
      await peek.goto(importUrl)
      await expect(peek.locator("main")).toBeVisible()
      await expect(peek.locator("[data-e2e=import-undo]")).toHaveCount(0)
      await expect(peek.locator("[data-e2e=import-submit]")).toHaveCount(0)

      // Undo, behind a confirmation, moves the batch to the deleted transactions.
      await page.locator("[data-e2e=import-undo]").click()
      const dialog = page.locator("[data-e2e=import-undo-dialog]")
      await dialog.getByRole("button", { name: "Delete 2 transactions", exact: true }).click()
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("Import undone")
      await page.locator("[data-e2e=import-show-removed]").click()
      await expect(page).toHaveURL("/transactions?deleted=1")
    } finally {
      await viewerContext?.close()
      for (const login of [email, viewer]) await cleanup(request, login)
    }
  })

  test("an owner maps an unknown statement's columns by keyboard, and the next file with its header skips the question", async ({ browser, page, request }) => {
    // Two signed-in devices, two axe runs, a read, a save and a second read.
    test.setTimeout(180_000)
    const email = `e2e-statement-map-${uuidV7().slice(-8)}@example.com`
    let arabic: BrowserContext | null = null
    try {
      const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
        headers,
        data: { email, password },
      })
      expect(signedUp.ok(), await signedUp.text()).toBe(true)
      await signIn(page, email, password)
      const groupId = uuidV7()
      const created = await page.request.post(`${apiBase}/api/groups`, {
        headers,
        data: { id: groupId, name: `Harbour ${uuidV7().slice(-6)}` },
      })
      expect(created.status(), await created.text()).toBe(201)
      await payForGroup(page.request, apiBase, groupId)
      const accountId = uuidV7()
      await call(page, `account.create`, {
        groupId,
        id: accountId,
        name: "Harbour",
        kind: BANK,
        currency: "EUR",
        startingBalance: 100_000,
      })
      for (const [name, kind] of [["Food", EXPENSE], ["Pay", INCOME]] as const) {
        await call(page, `category.create`, {
          groupId,
          id: uuidV7(),
          name,
          kind,
          icon: "tag",
          color: "#3b82f6",
          parentId: null,
        })
      }

      // No built-in profile reads these headers, so the column screen asks, with the guess filled.
      await page.setViewportSize({ width: 390, height: 800 })
      const picker = `/imports/new?kind=bank-statement&accountId=${accountId}`
      await openApp(page, groupId, picker)
      await chooseCategories(page)
      await page.locator("input[type=file]").setInputFiles(HARBOUR_CSV)
      await expect(page).toHaveURL(/\/imports\/[0-9a-f-]{36}$/)
      const importUrl = new URL(page.url()).pathname
      await expect(page.locator("[data-e2e=import-input-reason]"))
        .toHaveAttribute("data-reason", "map-columns")
      const mapper = page.locator("[data-e2e=statement-columns]")
      await expect(mapper.locator("#statement-columns-dateColumn")).toHaveValue("0")
      await expect(mapper.locator("#statement-columns-amountColumn")).toHaveValue("3")
      await expect(mapper.locator("#statement-columns-payeeColumn")).toHaveValue("")
      expect(await axeViolations(page)).toEqual([])

      // The same screen in Arabic, on a device that chose it.
      arabic = await browser.newContext({
        baseURL: test.info().project.use.baseURL,
        locale: "ar-EG",
        viewport: { width: 390, height: 800 },
      })
      await arabic.addInitScript(() => localStorage.setItem("language", "ar"))
      const peek = await arabic.newPage()
      await signIn(peek, email, password)
      await gotoApp(peek, importUrl, peek.locator("[data-e2e=statement-columns]"))
      await expect(peek.locator("html")).toHaveAttribute("lang", "ar")
      await expect(peek.locator("#statement-columns-dateColumn")).toHaveValue("0")
      expect(await axeViolations(peek)).toEqual([])
      // Signing in there saved Arabic for the person, the first language their record got; English
      // comes back for the rest, so the steps below read the English words.
      await expect(page.locator("html")).toHaveAttribute("lang", "ar")
      await call(page, `preferences.save`, {
        version: 1,
        value: {
          theme: "system",
          language: "en",
          locale: null,
          timeZone: null,
          hourCycle: null,
          firstDay: null,
          overview: [],
        },
      })
      await expect(page.locator("html")).toHaveAttribute("lang", "en")

      // Keyboard only: each select moves down its options to the column the field reads.
      await mapper.locator("#statement-columns-payeeColumn").focus()
      for (
        const [key, steps] of [["payeeColumn", 2], ["memoColumn", 3], ["balanceColumn", 5]] as const
      ) {
        const select = mapper.locator(`#statement-columns-${key}`)
        await expect(select).toBeFocused()
        for (let step = 0; step < steps; step++) await page.keyboard.press("ArrowDown")
        await page.keyboard.press("Tab")
      }
      await expect(mapper.locator("#statement-columns-payeeColumn")).toHaveValue("1")
      await expect(mapper.locator("#statement-columns-memoColumn")).toHaveValue("2")
      await expect(mapper.locator("#statement-columns-balanceColumn")).toHaveValue("4")
      await expect(mapper).toContainText("Example Employer")
      const readAgain = page.locator("[data-e2e=import-read-again]")
      await readAgain.focus()
      await page.keyboard.press("Enter")
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")

      // The answer kept the upload's categories: each row offers its sign's one as the default.
      const categories = page.locator("[data-e2e=statement-row-category]")
      await expect(categories).toHaveCount(2)
      await expect(categories.nth(0).locator("option").first()).toHaveText("Pay (default)")
      await expect(categories.nth(1).locator("option").first()).toHaveText("Food (default)")
      const submit = page.locator("[data-e2e=import-submit]")
      await expect(submit).toHaveText("Import 2 transactions")
      await submit.click()
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("2 transactions imported")

      // Saving kept the format: a later file with the same header goes straight to its rows.
      const header = (await readFile(HARBOUR_CSV, "utf8")).split("\n")[0]
      await openApp(page, groupId, picker)
      await chooseCategories(page)
      await page.locator("input[type=file]").setInputFiles({
        name: "december.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(`${header}\n01.12.2026;Corner Shop;Bread;-3,10;3.412,53\n`),
      })
      await expect(page).toHaveURL(/\/imports\/[0-9a-f-]{36}$/)
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")
      await expect(page.locator("[data-e2e=statement-columns]")).toHaveCount(0)
      await expect(page.locator("[data-e2e=import-submit]")).toHaveText("Import 1 transaction")
    } finally {
      await arabic?.close()
      await cleanup(request, email)
    }
  })

  test("an owner sees the masked sample before anything is sent, lets AI read an unknown format, and the next file of that format needs no call", async ({ page, request }) => {
    test.setTimeout(180_000)
    const email = `e2e-statement-ai-${uuidV7().slice(-8)}@example.com`
    const run = runTag({ refuse: false })
    try {
      const { groupId, accountId } = await ownerWithAccount(page, request, email)
      await page.setViewportSize({ width: 390, height: 800 })
      const picker = `/imports/new?kind=bank-statement&accountId=${accountId}`
      await openApp(page, groupId, picker)
      await chooseCategories(page)
      await page.locator("input[type=file]").setInputFiles(aiStatement(run, AI_ROWS))
      await expect(page.locator("[data-e2e=import-input-reason]"))
        .toHaveAttribute("data-reason", "map-columns")

      // Opening the consent panel shows what would be sent, and sends nothing.
      const providerHost = new URL(process.env.E2E_LLM_URL!).host
      await page.getByRole("button", { name: "Let AI read the format" }).click()
      const consent = page.locator("[data-e2e=statement-ai-consent]")
      await expect(consent.getByRole("heading")).toHaveText(`What will be sent to ${providerHost}`)
      await expect(consent.getByRole("heading")).toBeFocused()
      const sample = page.getByRole("region", { name: `The sample for ${providerHost}` })
      await expect(sample).toContainText(masked(run))
      await expect(sample).not.toContainText("Kaufhaus")
      expect(await llmCount(request, run)).toBe(0)
      expect(await axeViolations(page)).toEqual([])

      // Sending reads the file with the AI's columns: one request, then the usual preview.
      await page.getByRole("button", { name: "Send this sample" }).click()
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")
      expect(await llmCount(request, run)).toBe(1)
      const submit = page.locator("[data-e2e=import-submit]")
      await expect(submit).toHaveText("Import 3 transactions")
      await submit.click()
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("3 transactions imported")

      // The household keeps the format: a later file with the same header asks nothing.
      await openApp(page, groupId, picker)
      await chooseCategories(page)
      await page.locator("input[type=file]").setInputFiles(
        aiStatement(run, `06.01.2026;06.01.2026;Quellwasser Laden;-3,10;2393,03\n`),
      )
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")
      await expect(page.locator("[data-e2e=statement-columns]")).toHaveCount(0)
      await expect(page.locator("[data-e2e=import-submit]")).toHaveText("Import 1 transaction")
      expect(await llmCount(request, run)).toBe(1)
    } finally {
      await cleanup(request, email)
    }
  })

  test("an AI reply that does not read every row fills the column choice with its guess", async ({ page, request }) => {
    test.setTimeout(120_000)
    const email = `e2e-statement-ai-refused-${uuidV7().slice(-8)}@example.com`
    const run = runTag({ refuse: true })
    try {
      const { groupId, accountId } = await ownerWithAccount(page, request, email)
      await openApp(page, groupId, `/imports/new?kind=bank-statement&accountId=${accountId}`)
      await chooseCategories(page)
      await page.locator("input[type=file]").setInputFiles(aiStatement(run, AI_ROWS))
      await page.getByRole("button", { name: "Let AI read the format" }).click()
      await page.getByRole("button", { name: "Send this sample" }).click()
      await expect(page.locator("[data-e2e=statement-ai-notice]")).toHaveText(
        `The AI's answer did not read every row. Check the columns below, then press "Read again".`,
      )
      const mapper = page.locator("[data-e2e=statement-columns]")
      await expect(mapper.locator("#statement-columns-dateColumn")).toHaveValue("1")
      await expect(mapper.locator("#statement-columns-amountColumn")).toHaveValue("3")
      expect(await llmCount(request, run)).toBe(1)
    } finally {
      await cleanup(request, email)
    }
  })
})

/** Signs `email` up as the owner of a paid household with a euro bank account and two categories. */
async function ownerWithAccount(page: Page, request: APIRequestContext, email: string) {
  const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
    headers,
    data: { email, password },
  })
  expect(signedUp.ok(), await signedUp.text()).toBe(true)
  await signIn(page, email, password)
  const groupId = uuidV7()
  const created = await page.request.post(`${apiBase}/api/groups`, {
    headers,
    data: { id: groupId, name: `Ostwind ${uuidV7().slice(-6)}` },
  })
  expect(created.status(), await created.text()).toBe(201)
  await payForGroup(page.request, apiBase, groupId)
  const accountId = uuidV7()
  await call(page, `account.create`, {
    groupId,
    id: accountId,
    name: "Ostwind",
    kind: BANK,
    currency: "EUR",
    startingBalance: 100_000,
  })
  for (const [name, kind] of [["Food", EXPENSE], ["Pay", INCOME]] as const) {
    await call(page, `category.create`, {
      groupId,
      id: uuidV7(),
      name,
      kind,
      icon: "tag",
      color: "#3b82f6",
      parentId: null,
    })
  }
  return { groupId, accountId }
}

/** Three rows whose running totals add up; the second has no value date. */
const AI_ROWS = `02.01.2026;02.01.2026;Kaufhaus Ostwind;-84,37;2415,63\n` +
  `03.01.2026;;Zebulon Gasworks;-12,00;2403,63\n` +
  `05.01.2026;06.01.2026;Pfefferkorn Apotheke;-7,50;2396,13\n`

/**
 * A run tag for the fake AI provider (`infra/scripts/e2e-local-llm.ts`): 24 random letters, whose
 * pattern of capitals survives the masking. One that starts with a capital gets a reply that does
 * not read the file.
 */
function runTag({ refuse }: { refuse: boolean }): string {
  const letters = [...crypto.getRandomValues(new Uint8Array(24))].map((byte) =>
    byte % 2 ? `Q` : `q`
  )
  letters[0] = refuse ? `Q` : `q`
  return letters.join(``)
}

/** `run` as the masked sample writes it: every capital an X, every other letter an x. */
function masked(run: string): string {
  return run.replace(/[A-Z]/g, `X`).replace(/[a-z]/g, `x`)
}

/**
 * An invented bank's export no profile knows, two lines above its header. The account holder's
 * cell holds the run tag, so the fake AI provider counts this test's requests apart.
 */
function aiStatement(run: string, rows: string) {
  return {
    name: "ostwind.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      `Kontoinhaber;${run};;;\nIBAN;DE89370400440532013000;;;\n` +
        `Booked on;Value date;Counterparty;Sum;Running total\n${rows}`,
    ),
  }
}

/** How many requests the fake AI provider got for `run`. */
async function llmCount(request: APIRequestContext, run: string): Promise<number> {
  const base = process.env.E2E_LLM_URL
  if (!base) throw new Error(`E2E_LLM_URL is not set: run this spec with deno task e2e:local`)
  const response = await request.get(`${base}/count?run=${masked(run)}`)
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).count
}

/**
 * An invented bank's export whose headers no built-in profile knows. The path is relative to the
 * repository root, where Playwright runs (see `newestMigration` in `admin-system.e2e.ts`).
 */
const HARBOUR_CSV = `e2e/fixtures/harbour-bank.csv`

/**
 * Picks Food and Pay as the statement picker's categories. Both arrive with the household's data,
 * which can re-draw the selects, so each choice is checked to have held.
 */
async function chooseCategories(page: Page): Promise<void> {
  for (const [kind, label] of [["expense", "Food"], ["income", "Pay"]] as const) {
    const select = page.locator(`[data-e2e=statement-${kind}-category]`)
    await expect(select.locator("option", { hasText: label })).toHaveCount(1)
    await select.selectOption({ label })
    await expect(select.locator("option:checked")).toHaveText(label)
  }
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
/**
 * Wallet by BudgetBakers' export of one month, as `PHONE_APP_EXPORTS` in
 * `libs/server/transactions/history-fixtures.ts` writes it: lunch in Food, a salary, and 100.00
 * moved from Checking to Savings as the transfer's two rows.
 */
const WALLET = [
  `account;category;currency;amount;ref_currency_amount;type;payment_type;note;date;transfer;payee;labels`,
  `Checking;Food;EUR;12.34;12.34;Expenses;CASH;Lunch;2024-03-15T12:00:00.000Z;false;Cafe;work`,
  `Checking;Salary;EUR;2500.00;2500.00;Income;TRANSFER;March salary;2024-03-16T09:00:00.000Z;false;Employer;`,
  `Checking;Transfer, withdraw;EUR;100.00;100.00;Expenses;TRANSFER;Saving;2024-03-17T10:00:00.000Z;true;;`,
  `Savings;Transfer, withdraw;EUR;100.00;100.00;Income;TRANSFER;Saving;2024-03-17T10:00:00.000Z;true;;`,
].join(`\n`) + `\n`

test.describe("importing another app's history", () => {
  test("a member imports another app's history from the Accounts page and undoes it", async ({ page, request }) => {
    const email = `e2e-history-${uuidV7().slice(-8)}@example.com`
    try {
      const signedUp = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
        headers,
        data: { email, password },
      })
      expect(signedUp.ok(), await signedUp.text()).toBe(true)
      await signIn(page, email, password)
      const groupId = uuidV7()
      const created = await page.request.post(`${apiBase}/api/groups`, {
        headers,
        data: { id: groupId, name: `History ${uuidV7().slice(-6)}` },
      })
      expect(created.status(), await created.text()).toBe(201)
      await payForGroup(page.request, apiBase, groupId)
      await call(page, `account.create`, {
        groupId,
        id: uuidV7(),
        name: "Checking",
        kind: BANK,
        currency: "EUR",
        startingBalance: 0,
      })

      // The Accounts page's More actions lead to the picker, which names the apps it reads.
      await openApp(page, groupId, `/accounts`)
      await page.locator("[data-e2e=accounts-menu]").click()
      await page.locator("[data-e2e=accounts-import-history]").click()
      await expect(page).toHaveURL(`/imports/new?kind=app-history`)
      await expect(page.getByRole("heading", { level: 1, name: "Import from another app" }))
        .toBeVisible()
      await expect(page.locator("[data-e2e=history-apps] li")).toHaveCount(8)
      // The app names stay untranslated; the export each names can be translated.
      await expect(page.locator("[data-e2e=history-app][translate=no]")).toHaveCount(8)
      await expect(page.locator("[data-e2e=history-apps] [translate=no]")).toHaveCount(8)
      await expect(page.locator("[data-e2e=history-apps] li").first()).toHaveText(
        "Firefly III — its transactions CSV export",
      )

      await page.locator("input[type=file]").setInputFiles({
        name: "wallet.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(WALLET),
      })
      await expect(page).toHaveURL(/\/imports\/[0-9a-f-]{36}$/)
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute("data-status", "ready")

      // The review names the account a row matched and what a save creates, never an id.
      const review = page.locator("[data-e2e=import-review]")
      await expect(review).toContainText("New: Savings")
      await expect(review).toContainText("New: Food")
      await expect(review).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-7/)

      const submit = page.locator("[data-e2e=import-submit]")
      await expect(submit).toHaveText("Import 3 entries")
      await submit.click()
      await expect(page.locator("[data-e2e=import-step]")).toHaveAttribute(
        "data-status",
        "committed",
      )
      // The count is the entries alone, never the account and categories the save created.
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("3 entries imported")

      // Undo, behind a confirmation, moves the entries to the deleted transactions.
      await page.locator("[data-e2e=import-undo]").click()
      const dialog = page.locator("[data-e2e=import-undo-dialog]")
      await dialog.getByRole("button", { name: "Delete 3 entries", exact: true }).click()
      await expect(page.locator("[data-e2e=import-heading]")).toHaveText("Import undone")
      await expect(page.locator("[data-e2e=import-undone]")).toHaveText(
        "The entries from this import were removed. Accounts and categories you used since stay.",
      )
      await page.locator("[data-e2e=import-show-removed]").click()
      await expect(page).toHaveURL("/transactions?deleted=1")
    } finally {
      await cleanup(request, email)
    }
  })
})

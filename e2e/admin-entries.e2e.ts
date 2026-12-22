import type { BrowserContext } from "@playwright/test"
import { expect, test } from "./fixtures/stack.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { signIn } from "./fixtures/app.ts"
import { openAccounts } from "./fixtures/groups.ts"
import { signUpWithCode } from "./fixtures/sign-up.ts"
import { WALK_STATES } from "./fixtures/walk-states.ts"

/**
 * The admin app's Entries page: an operator sees how many split entries a household has and how
 * many there are in all. The household makes one split entry and one plain entry in the browser, as
 * a person does, so only the split one is counted.
 */

// In double quotes: `deno task e2e:local` adds its ports to these two strings only in that form.
const appBase = "http://app.localhost"
const adminBase = "http://admin.localhost"
const headers = { origin: appBase, "sec-fetch-site": `same-origin` }
const password = `Passw0rd!`
const OPERATOR = 2
// The household the `split` walk state makes: its one split entry is saved in its Wallet account.
const HOUSEHOLD = `Family`

test.describe(`the admin app's entries`, () => {
  test(`an operator sees one split entry on the household and in the key numbers, not the plain one`, async ({ browser, request }) => {
    const email = `e2e-admin-entries-${uuidV7().slice(-8)}@example.com`
    let admin: BrowserContext | null = null
    let person: BrowserContext | null = null
    try {
      const signedUp = await signUpWithCode(request, `${appBase}/api/auth/password/sign-up`, {
        headers,
        data: { email, password },
      })
      expect(signedUp.ok(), await signedUp.text()).toBe(true)
      // The state makes the household, its categories and account, and its one split entry.
      await WALK_STATES.split.setup({ request, browser, email, password, appBase, adminBase })
      const groups = await request.get(`${appBase}/api/groups`)
      const groupId = (await groups.json()).groups
        .find((group: { id: string; name: string }) => group.name === HOUSEHOLD).id
      const promoted = await request.post(`${appBase}/api/test/set-role`, {
        data: { login: email, role: OPERATOR },
      })
      expect(promoted.ok(), await promoted.text()).toBe(true)

      person = await browser.newContext({ baseURL: appBase })
      const page = await person.newPage()
      await signIn(page, email, password)
      await openAccounts(page, HOUSEHOLD)
      await page.goto(`/transactions/new`)
      await page.locator(`[data-e2e=transaction-amount-field] input[type=text]`).fill(`7`)
      await page.locator(`select[data-e2e=transaction-category]`).selectOption({
        label: `Groceries`,
      })
      await page.locator(`[data-e2e=transaction-save]`).click()
      await page.waitForURL(`**/transactions`)

      admin = await browser.newContext({ baseURL: adminBase })
      const ops = await admin.newPage()
      await ops.goto(`${adminBase}/sign-in`)
      await ops.locator(`[data-e2e=auth-form-login]`).fill(email)
      await ops.locator(`[data-e2e=auth-form-password]`).fill(password)
      await ops.locator(`[data-e2e=auth-form-submit]`).click()
      await expect(ops.locator(`[data-e2e=admin-dashboard-title]`)).toBeVisible()
      await ops.getByRole(`navigation`, { name: `Admin sections` })
        .getByRole(`link`, { name: `Entries`, exact: true }).click()
      await expect(ops.locator(`[data-e2e=admin-entries-title]`)).toBeVisible()

      // The stack is shared with other specs, so the household's own row says how many it has.
      const row = ops.locator(`[data-e2e=admin-entries-household]`)
        .filter({ has: ops.locator(`a[href="/groups/${groupId}"]`) })
      await expect(row.locator(`[data-e2e=admin-entries-household-split]`)).toHaveText(`1 split`)
      await expect(row).toContainText(`2 entries`)
      // Other specs may add split entries, so the key number is at least this household's one.
      await expect(ops.locator(`[data-e2e=admin-entries-stats]`)).toContainText(
        /Split entries[1-9]/,
      )
      await expect(ops.locator(`[data-e2e=admin-entries-month-split]`).last()).not.toHaveText(
        `0 split`,
      )
    } finally {
      await person?.close()
      await admin?.close()
      const cleaned = await request.post(`${appBase}/api/test/cleanup-user`, {
        data: { login: email },
      })
      expect.soft(cleaned.status(), await cleaned.text()).toBe(200)
    }
  })
})

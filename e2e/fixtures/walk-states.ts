import type { APIRequestContext, APIResponse, Browser } from "@playwright/test"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"

/**
 * The states `deno task screens --state <name>` can prepare before its shots: the registry
 * {@link WALK_STATES}. A product adds its own state as one more entry here.
 *
 * `infra/scripts/screen-walk.ts` reads the names through `parseWalkArgs` with Deno's narrow
 * permissions, which cannot load Playwright, so this file imports Playwright's types only and each
 * setup imports the e2e helpers it needs when it runs.
 */

/** What a state's setup gets, once per language of the walk. */
export interface WalkStateContext {
  /** The spec's API client, signed in as the walk's account until the setup returns. */
  request: APIRequestContext
  browser: Browser
  /** The walk's account, which the browser signs in as after the setup. */
  email: string
  /** The password of the walk's account; give it to any account the setup signs up too. */
  password: string
  appBase: string
  adminBase: string
}

/** What a state's setup answers. */
export interface WalkStateResult {
  /** The values of the route's `:name` placeholders, such as `{ group: "<id>" }`. */
  params?: Record<string, string>
  /** Other logins the setup made, which the walk deletes with its own account. */
  cleanup?: string[]
}

/** One state of the registry. */
export interface WalkState {
  /** One line for the usage text and the docs. */
  description: string
  setup(ctx: WalkStateContext): Promise<WalkStateResult>
}

/** A supervisor: the least operator role that gives a plan. */
const SUPERVISOR = 3
const EDITOR = 2

export const WALK_STATES: Record<string, WalkState> = {
  gift: {
    description: `the account owns a new group an operator gave the paid plan; :group is its id`,
    async setup(ctx) {
      const group = await newGroup(ctx.request, ctx.appBase, `Family`)
      const operator = await signUp(ctx, `operator`)
      await ok(
        ctx.request.post(`${ctx.appBase}/api/test/set-role`, {
          data: { login: operator, role: SUPERVISOR },
        }),
        `promote ${operator}`,
      )
      // The operator's request goes from the admin page: the browser resolves `admin.localhost`.
      const admin = await ctx.browser.newContext({ baseURL: ctx.adminBase })
      try {
        const ops = await admin.newPage()
        await ops.goto(`/sign-in`)
        await ops.locator(`[data-e2e=auth-form-login]`).fill(operator)
        await ops.locator(`[data-e2e=auth-form-password]`).fill(ctx.password)
        await ops.locator(`[data-e2e=auth-form-submit]`).click()
        await ops.locator(`[data-e2e=admin-dashboard-title]`).waitFor()
        const endsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        const answer = await ops.evaluate(
          async ([url, data]) => {
            const response = await fetch(url, {
              method: `POST`,
              headers: { "content-type": `application/json` },
              body: JSON.stringify(data),
            })
            return `${response.status} ${await response.text()}`
          },
          [
            `/api/admin/billing/${group}/gift`,
            { idempotencyKey: uuidV7(), planId: `pro`, reason: `Family`, endsAt },
          ] as const,
        )
        if (!answer.startsWith(`200 `)) throw new Error(`gift to ${group}: ${answer}`)
      } finally {
        await admin.close()
      }
      return { params: { group }, cleanup: [operator] }
    },
  },
  member: {
    description: `the account is an editor of another new account's group; :group is its id`,
    async setup(ctx) {
      const { payForGroup } = await import(`./sign-up.ts`)
      const owner = await ctx.browser.newContext()
      try {
        const login = await signUp({ ...ctx, request: owner.request }, `owner`)
        const group = await newGroup(owner.request, ctx.appBase, `Team`)
        await payForGroup(owner.request, ctx.appBase, group)
        await ok(
          ctx.request.post(`${ctx.appBase}/api/test/add-member`, {
            data: { login: ctx.email, groupId: group, role: EDITOR },
          }),
          `add ${ctx.email} to ${group}`,
        )
        return { params: { group }, cleanup: [login] }
      } finally {
        await owner.close()
      }
    },
  },
  positions: {
    description:
      `the account's group holds an investment account with five positions: one with a long ticker, a huge quantity (too large to value) and a long exchange, one with a long value, one with a current price, one with a month-old price and one with no price`,
    async setup(ctx) {
      const { payForGroup } = await import(`./sign-up.ts`)
      const { signIn } = await import(`./app.ts`)
      const { openAccounts } = await import(`./groups.ts`)
      const name = `Family`
      const group = await newGroup(ctx.request, ctx.appBase, name)
      await payForGroup(ctx.request, ctx.appBase, group)
      const person = await ctx.browser.newContext({ baseURL: ctx.appBase })
      try {
        const page = await person.newPage()
        await signIn(page, ctx.email, ctx.password)
        await openAccounts(page, name)
        await page.locator(`[data-e2e=account-new]`).click()
        await page.locator(`[data-e2e=account-name-input]`).fill(`Broker`)
        await page.locator(`[data-e2e=account-kind]`).selectOption({ label: `Investment` })
        const currency = page.locator(`[data-e2e=account-currency-field] input`)
        await currency.fill(`USD`)
        await currency.press(`Enter`)
        await page.locator(`[data-e2e=account-save]`).click()
        await page.locator(`[data-e2e=positions]`).waitFor()
        const positions = [
          [`VWRL`, `LSE`, `12.5`, `100.5`],
          [`BRK.B-ABCDEFGHIJ`, `NASDAQ-STOCKHOLM-NORTH-EXCHANGE`, `999999999999.99999999`, ``],
          [`7203`, ``, `100`, `2850`],
          [`LONGVALUE`, `NYSE`, `50000000`, ``],
          [`NOPRICE`, ``, `5`, ``],
        ]
        for (const [ticker, exchange, quantity, cost] of positions) {
          await page.locator(`[data-e2e=position-add], [data-e2e=position-add-empty]`).click()
          await page.locator(`[data-e2e=position-ticker]`).fill(ticker)
          await page.locator(`[data-e2e=position-exchange]`).fill(exchange)
          await page.locator(`[data-e2e=position-quantity]`).fill(quantity)
          if (cost) await page.locator(`#position-cost`).fill(cost)
          await page.locator(`[data-e2e=position-save]`).click()
          await page.locator(`[data-e2e=positions]`).waitFor()
        }
        // No development stack has a Twelve Data key: the prices are stored as the daily job would.
        const today = new Date()
        const monthAgo = new Date(today.getTime() - 30 * 86_400_000)
        const day = (date: Date) => date.toISOString().slice(0, 10)
        const prices = [
          [`VWRL`, `LSE`, `98.4`, `USD`, day(today)],
          [`BRK.B-ABCDEFGHIJ`, `NASDAQ-STOCKHOLM-NORTH-EXCHANGE`, `500000`, `USD`, day(today)],
          [`7203`, ``, `2850`, `JPY`, day(monthAgo)],
          [`LONGVALUE`, `NYSE`, `1234567.89`, `USD`, day(today)],
        ]
        for (const [ticker, exchange, price, currency, date] of prices) {
          await ok(
            ctx.request.post(`${ctx.appBase}/api/test/security-price`, {
              data: { ticker, exchange, price, currency, date },
            }),
            `price ${ticker}`,
          )
        }
        const id = page.url().split(`/accounts/`)[1]
        return { params: { group, account: id } }
      } finally {
        await person.close()
      }
    },
  },
  split: {
    description:
      `the account's group holds one expense split across two categories, the first with a long name`,
    async setup(ctx) {
      const { payForGroup } = await import(`./sign-up.ts`)
      const { signIn } = await import(`./app.ts`)
      const { openAccounts, openCategories } = await import(`./groups.ts`)
      const name = `Family`
      const group = await newGroup(ctx.request, ctx.appBase, name)
      await payForGroup(ctx.request, ctx.appBase, group)
      // Entries are written through the app's sync, so a browser makes them as a person does.
      const person = await ctx.browser.newContext({ baseURL: ctx.appBase })
      try {
        const page = await person.newPage()
        await signIn(page, ctx.email, ctx.password)
        await openCategories(page, name)
        const longName = `Household cleaning supplies and detergents`
        for (const category of [`Groceries`, longName]) {
          await page.locator(`[data-e2e=category-new]`).click()
          await page.locator(`[data-e2e=category-name-input]`).fill(category)
          await page.locator(`[data-e2e=category-save]`).click()
          await page.locator(`[data-e2e=category-save]`).waitFor({ state: `detached` })
          await page.locator(`main`).getByRole(`link`, { name: `Categories` }).click()
        }
        await openAccounts(page, name)
        await page.locator(`[data-e2e=account-new]`).click()
        await page.locator(`[data-e2e=account-name-input]`).fill(`Wallet`)
        const currency = page.locator(`[data-e2e=account-currency-field] input`)
        await currency.fill(`EUR`)
        await currency.press(`Enter`)
        await page.locator(`[data-e2e=account-save]`).click()
        await page.locator(`[data-e2e=account-save]`).waitFor({ state: `detached` })

        await page.goto(`/transactions/new`)
        const amount = page.locator(`[data-e2e=transaction-amount-field] input[type=text]`)
        await amount.fill(`50`)
        await page.locator(`select[data-e2e=transaction-category]`).selectOption({
          label: longName,
        })
        await page.locator(`[data-e2e=transaction-split]`).click()
        await page.locator(`select[data-e2e=transaction-part-category-1]`).selectOption({
          label: `Groceries`,
        })
        const parts = page.locator(`[data-e2e=transaction-part] input[type=text]`)
        await parts.nth(0).fill(`30`)
        await parts.nth(1).fill(`20`)
        await page.locator(`[data-e2e=transaction-save]`).click()
        await page.waitForURL(`**/transactions`)
      } finally {
        await person.close()
      }
      return {}
    },
  },
  finance: {
    description:
      `the account's group holds a bank account, an overdrawn card, an asset and a liability; :group is its id`,
    async setup(ctx) {
      const { payForGroup } = await import(`./sign-up.ts`)
      const { signIn } = await import(`./app.ts`)
      const { openAccounts } = await import(`./groups.ts`)
      const name = `Family`
      const group = await newGroup(ctx.request, ctx.appBase, name)
      await payForGroup(ctx.request, ctx.appBase, group)
      // Accounts are written through the app's sync, so a browser makes them as a person does.
      const person = await ctx.browser.newContext({ baseURL: ctx.appBase })
      try {
        const page = await person.newPage()
        await signIn(page, ctx.email, ctx.password)
        await openAccounts(page, name)
        const accounts = [
          [`Bank`, `Checking`, `2500`],
          [`Card`, `Credit card`, `-340.75`],
          [`Asset`, `Car`, `9000`],
          [`Liability`, `Loan`, `-12000`],
        ]
        for (const [kind, account, balance] of accounts) {
          await page.locator(`[data-e2e=account-new]`).click()
          await page.locator(`[data-e2e=account-kind]`).selectOption({ label: kind })
          await page.locator(`[data-e2e=account-name-input]`).fill(account)
          const currency = page.locator(`[data-e2e=account-currency-field] input`)
          await currency.fill(`EUR`)
          await currency.press(`Enter`)
          await page.locator(`[data-e2e=account-starting-balance] input[type=text]`).fill(balance)
          await page.locator(`[data-e2e=account-save]`).click()
          await page.locator(`[data-e2e=account-save]`).waitFor({ state: `detached` })
          await page.locator(`[data-e2e=page-back]`).click()
          await page.waitForURL(`**/accounts`)
        }
      } finally {
        await person.close()
      }
      return { params: { group } }
    },
  },
}

/** Signs a new account up on `ctx.request`, which it leaves signed in, and answers its login. */
async function signUp(ctx: WalkStateContext, who: string): Promise<string> {
  const { signUpWithCode } = await import(`./sign-up.ts`)
  const email = `e2e-walk-${who}-${uuidV7().slice(-8)}@example.com`
  await ok(
    signUpWithCode(ctx.request, `${ctx.appBase}/api/auth/password/sign-up`, {
      headers: sameOrigin(ctx.appBase),
      data: { email, password: ctx.password },
    }),
    `sign up ${email}`,
  )
  return email
}

/** Creates a group, on the free plan, as the account signed in on `request`; answers its id. */
async function newGroup(request: APIRequestContext, appBase: string, name: string) {
  const id = uuidV7()
  await ok(
    request.post(`${appBase}/api/groups`, { headers: sameOrigin(appBase), data: { id, name } }),
    `create group ${name}`,
  )
  return id
}

function sameOrigin(appBase: string) {
  return { origin: appBase, "sec-fetch-site": `same-origin` }
}

/** Throws with the answer's status and body unless it is a success. */
async function ok(pending: Promise<APIResponse>, what: string): Promise<void> {
  const response = await pending
  if (!response.ok()) throw new Error(`${what}: ${response.status()} ${await response.text()}`)
}

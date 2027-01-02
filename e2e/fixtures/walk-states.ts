import type { APIRequestContext, APIResponse, Browser, Page } from "@playwright/test"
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
  /** Run once per language, after the route loaded and before the shots. */
  act?(page: Page): Promise<void>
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
  comments: {
    description:
      `a live post with three waiting comments, long names and bodies, by the account; :slug is its address`,
    async setup(ctx) {
      const { liveWithWaitingComments } = await import(`./blog-comments.ts`)
      const operator = await signUp(ctx, `operator`)
      await ok(
        ctx.request.post(`${ctx.appBase}/api/test/set-role`, {
          data: { login: operator, role: SUPERVISOR },
        }),
        `promote ${operator}`,
      )
      // The walk's account writes the comments, with a name as long as the profile allows.
      await ok(
        ctx.request.patch(`${ctx.appBase}/api/users/me`, {
          headers: sameOrigin(ctx.appBase),
          data: {
            firstName: `Bartholomew-Alexander-Maximilian-Featherstonehaugh`,
            lastName: `Montgomery-Cholmondeley-Wolfeschlegelstein`,
          },
        }),
        `name ${ctx.email}`,
      )
      let slug = ``
      const admin = await ctx.browser.newContext({ baseURL: ctx.adminBase })
      try {
        const ops = await admin.newPage()
        await ops.goto(`/sign-in`)
        await ops.locator(`[data-e2e=auth-form-login]`).fill(operator)
        await ops.locator(`[data-e2e=auth-form-password]`).fill(ctx.password)
        await ops.locator(`[data-e2e=auth-form-submit]`).click()
        await ops.locator(`[data-e2e=admin-dashboard-title]`).waitFor()
        const unbroken = `x`.repeat(80)
        slug = await liveWithWaitingComments(
          ops,
          ctx.request,
          ctx.appBase,
          {
            title:
              `What we learned running a self-hosted product for two years: backups, upgrades and the incident nobody saw coming`,
          },
          [
            `${`A long, honest comment that keeps going. `.repeat(46)}${unbroken}`,
            `First line of a reply.\nSecond line, after a break.\n\nA third, after a blank one.`,
            `Looks fine: <b>bold</b> and [a link](https://example.com) stay as typed.`,
          ],
        )
      } finally {
        await admin.close()
      }
      return { params: { slug }, cleanup: [operator] }
    },
  },
  review: {
    description:
      `a post with a long cut, its review and thumbnail candidates, for an admin route; :post is its id`,
    async setup(ctx) {
      const { callAdmin, longReview, sendCandidates, sendCut, sendReview } = await import(
        `./blog-video.ts`
      )
      const operator = await signUp(ctx, `operator`)
      await ok(
        ctx.request.post(`${ctx.appBase}/api/test/set-role`, {
          data: { login: operator, role: SUPERVISOR },
        }),
        `promote ${operator}`,
      )
      const post = uuidV7()
      const admin = await ctx.browser.newContext({ baseURL: ctx.adminBase })
      try {
        const ops = await admin.newPage()
        await ops.goto(`/sign-in`)
        await ops.locator(`[data-e2e=auth-form-login]`).fill(operator)
        await ops.locator(`[data-e2e=auth-form-password]`).fill(ctx.password)
        await ops.locator(`[data-e2e=auth-form-submit]`).click()
        await ops.locator(`[data-e2e=admin-dashboard-title]`).waitFor()
        const created = await callAdmin(ops, `POST`, `/api/admin/blog/posts`, {
          id: post,
          title: `A form that never loses what you typed`,
          slug: `review-${post.slice(-12)}`,
          description: `A post with a video.`,
          bodyMd: `A post with a video.`,
        })
        if (created.status !== 201) {
          throw new Error(`create post: ${created.status} ${JSON.stringify(created.json)}`)
        }
        const secret = await sendCut(ops, ctx.request, post, ctx.password)
        await sendReview(ops, post, secret, longReview())
        const names = [1, 2, 3].flatMap((n) => [`thumb-${n}`, `thumb-${n}-text`])
        await sendCandidates(ops, post, secret, names)
        const chosen = await callAdmin(
          ops,
          `POST`,
          `/api/admin/blog/posts/${post}/videos/video/thumbnail-candidates/thumb-2/choose`,
          { cutVersion: 1 },
        )
        if (chosen.status !== 200) {
          throw new Error(`choose: ${chosen.status} ${JSON.stringify(chosen.json)}`)
        }
      } finally {
        await admin.close()
      }
      return { params: { post }, cleanup: [operator] }
    },
  },
  purchases: {
    description: `the account owns a long-named Pro group with several purchases; :group is its id`,
    async setup(ctx) {
      const { BILLING_WEBHOOK_PATH, purchaseEvent, stripeSignature, subscriptionWebhook } =
        await import(`./billing.ts`)
      const group = await newGroup(
        ctx.request,
        ctx.appBase,
        `Grandma Featherstonehaugh's Sunday Allotment and Beekeeping Society`,
      )
      // On a paid plan, so the admin app has a billing page for it.
      await ok(
        ctx.request.post(
          `${ctx.appBase}${BILLING_WEBHOOK_PATH}`,
          await subscriptionWebhook(group, `active`),
        ),
        `paid plan for ${group}`,
      )
      const day = 24 * 60 * 60
      const now = Math.floor(Date.now() / 1000)
      for (
        const purchase of [
          // A product no longer in the catalog shows its id.
          { productId: `founding-member-credits-${`x`.repeat(40)}`, createdAt: now - 90 * day },
          { quantity: 100, createdAt: now - 30 * day },
          { quantity: 3, createdAt: now - day },
          { createdAt: now },
        ]
      ) {
        const data = purchaseEvent({ reference: group, ...purchase })
        await ok(
          ctx.request.post(`${ctx.appBase}${BILLING_WEBHOOK_PATH}`, {
            headers: {
              "content-type": `application/json`,
              "stripe-signature": await stripeSignature(data),
            },
            data,
          }),
          `purchase for ${group}`,
        )
      }
      return { params: { group } }
    },
  },
  unpaid: {
    description: `the account owns a group whose first charge failed; :group is its id`,
    async setup(ctx) {
      const { BILLING_WEBHOOK_PATH, subscriptionWebhook } = await import(`./billing.ts`)
      const group = await newGroup(ctx.request, ctx.appBase, `Studio Nord`)
      await ok(
        ctx.request.post(
          `${ctx.appBase}${BILLING_WEBHOOK_PATH}`,
          await subscriptionWebhook(group, `past_due`),
        ),
        `failed first charge for ${group}`,
      )
      return { params: { group } }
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
  marks: {
    description: `the account also owns three groups: colour and emoji, colour only, and neither`,
    async setup(ctx) {
      const { pay } = await import(`./sign-up.ts`)
      const styled = { color: `#7e22ce`, emoji: `📚` }
      const first = await newGroup(ctx.request, ctx.appBase, `Book club`, styled)
      // Paid, so the account stays within the Free plan's cap on owned groups.
      await pay(ctx.request, ctx.appBase, first)
      await newGroup(ctx.request, ctx.appBase, `Garden`, { color: `#15803d` })
      await newGroup(ctx.request, ctx.appBase, `Neighbourhood association of the old town quarter`)
      return {}
    },
  },
  referral: {
    description:
      `another new account's group has a pending referral of a third one, for an admin route; :group is its id`,
    async setup(ctx) {
      const owner = await ctx.browser.newContext()
      const friend = await ctx.browser.newContext()
      try {
        const referrer = await signUp({ ...ctx, request: owner.request }, `referrer`)
        const group = await newGroup(owner.request, ctx.appBase, `Club`)
        const response = await owner.request.get(`${ctx.appBase}/api/groups/${group}/billing`)
        const answer = await response.text()
        const code = response.ok() ? JSON.parse(answer).billing.referralCode : null
        if (!code) throw new Error(`referral code of ${group}: ${response.status()} ${answer}`)
        const referred = await signUp({ ...ctx, request: friend.request }, `referred`, code)
        return { params: { group }, cleanup: [referrer, referred] }
      } finally {
        await owner.close()
        await friend.close()
      }
    },
  },
  "ai-review": {
    description:
      `the account owns a paid group with the AI review on and figures to review; on the overview the review is asked for; :group is its id`,
    async setup(ctx) {
      const { payForGroup } = await import(`./sign-up.ts`)
      const group = await newGroup(ctx.request, ctx.appBase, `Family`)
      await payForGroup(ctx.request, ctx.appBase, group)
      await aiReviewFigures(ctx.request, ctx.appBase, group)
      await call(ctx.request, ctx.appBase, `household.updateSettings`, {
        groupId: group,
        baseCurrency: `EUR`,
        version: 1,
        aiReview: true,
      })
      await ok(
        ctx.request.put(`${ctx.appBase}/api/groups/selected`, {
          headers: sameOrigin(ctx.appBase),
          data: { groupId: group },
        }),
        `select ${group}`,
      )
      return { params: { group } }
    },
    async act(page) {
      const button = page.locator(`[data-e2e=ai-review-request]`)
      // The group's settings have the switch and no button.
      await button.or(page.locator(`[data-e2e=group-ai-review]`)).first().waitFor()
      if (await button.count() === 0) return
      await button.click()
      await page.locator(`[data-e2e=ai-review-findings]`).waitFor()
    },
  },
}

/** The long category name of {@link aiReviewFigures}, whose spending grew. */
export const AI_REVIEW_CATEGORY = `Household cleaning supplies and detergents`

/** What {@link aiReviewFigures} wrote, for a spec that checks what a finding links to. */
export interface AiReviewFigures {
  cleaningId: string
  groceriesId: string
  /** `YYYY-MM` of the month `offset` months from this one, in UTC. */
  month(offset: number): string
}

/**
 * Gives the group an account in EUR and the figures a review finds something in: a category that
 * grew last month, a monthly repeating expense and an income, so it has a growth, a repeating
 * charge and a savings fact. `request` is signed in as a member who may write them; the group's
 * main currency becomes EUR and its AI switch stays off. `refuse` adds a grown category of that
 * name, which the fake AI provider fails on when it starts with `Refuse`.
 */
export async function aiReviewFigures(
  request: APIRequestContext,
  appBase: string,
  groupId: string,
  refuse?: string,
): Promise<AiReviewFigures> {
  const now = new Date()
  const month = (offset: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString()
      .slice(0, 7)
  const send = (name: string, data: Record<string, unknown>) =>
    call(request, appBase, name, { groupId, ...data })
  await send(`household.updateSettings`, { baseCurrency: `EUR`, version: 0 })
  const accountId = uuidV7()
  await send(`account.create`, {
    id: accountId,
    name: `Wallet`,
    kind: 1,
    currency: `EUR`,
    startingBalance: 0,
  })
  const category = async (name: string, kind = 1) => {
    const id = uuidV7()
    await send(`category.create`, {
      id,
      name,
      kind,
      icon: `shopping-cart`,
      color: `#16a34a`,
      parentId: null,
    })
    return id
  }
  const entry = (categoryId: string, offset: number, amount: number, kind = 1) =>
    send(`transaction.create`, {
      id: uuidV7(),
      accountId,
      categoryId,
      kind,
      amount,
      currency: `EUR`,
      date: `${month(offset)}-05`,
    })
  const cleaningId = await category(AI_REVIEW_CATEGORY)
  const groceriesId = await category(`Groceries`)
  for (const offset of [-4, -3, -2]) {
    await entry(cleaningId, offset, 4_000)
    await entry(groceriesId, offset, 20_000)
  }
  await entry(cleaningId, -1, 12_000)
  await entry(groceriesId, -1, 15_000)
  await entry(await category(`Salary`, 2), -1, 300_000, 2)
  // From next month, so the job makes no entry of it that would show under a finding's link.
  await send(`recurring.create`, {
    id: uuidV7(),
    accountId,
    categoryId: groceriesId,
    kind: 1,
    amount: 999,
    currency: `EUR`,
    rrule: `FREQ=MONTHLY;BYMONTHDAY=1`,
    startDate: `${month(1)}-01`,
  })
  if (refuse) {
    const id = await category(refuse)
    await entry(id, -2, 3_000)
    await entry(id, -1, 5_000)
  }
  return { cleaningId, groceriesId, month }
}

/**
 * Signs a new account up on `ctx.request`, which it leaves signed in, and answers its login; with
 * `referral`, through the link of that code.
 */
async function signUp(ctx: WalkStateContext, who: string, referral?: string): Promise<string> {
  const { signUpWithCode } = await import(`./sign-up.ts`)
  const email = `e2e-walk-${who}-${uuidV7().slice(-8)}@example.com`
  await ok(
    signUpWithCode(
      ctx.request,
      `${ctx.appBase}/api/auth/password/sign-up`,
      {
        headers: sameOrigin(ctx.appBase),
        data: { email, password: ctx.password },
      },
      {},
      referral,
    ),
    `sign up ${email}`,
  )
  return email
}

/** Creates a group, on the free plan, as the account signed in on `request`; answers its id. */
async function newGroup(
  request: APIRequestContext,
  appBase: string,
  name: string,
  look: { color?: string; emoji?: string } = {},
) {
  const id = uuidV7()
  const data = { id, name, ...look }
  await ok(
    request.post(`${appBase}/api/groups`, { headers: sameOrigin(appBase), data }),
    `create group ${name}`,
  )
  return id
}

function sameOrigin(appBase: string) {
  return { origin: appBase, "sec-fetch-site": `same-origin` }
}

/** Runs the operation `name` as the account signed in on `request`, as the app does. */
async function call(
  request: APIRequestContext,
  appBase: string,
  name: string,
  data: unknown,
): Promise<void> {
  const me = await request.get(`${appBase}/api/auth/me`)
  if (!me.ok()) throw new Error(`auth/me: ${me.status()} ${await me.text()}`)
  await ok(
    request.post(`${appBase}/api/call/${name}`, {
      headers: {
        ...sameOrigin(appBase),
        "x-realtime-user": String((await me.json()).id),
        "idempotency-key": uuidV7(),
      },
      data,
    }),
    name,
  )
}

/** Throws with the answer's status and body unless it is a success. */
async function ok(pending: Promise<APIResponse>, what: string): Promise<void> {
  const response = await pending
  if (!response.ok()) throw new Error(`${what}: ${response.status()} ${await response.text()}`)
}

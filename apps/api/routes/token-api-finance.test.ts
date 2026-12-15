import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { Hono } from "hono"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { createKvStore } from "@spy4x/platform/rate-limit"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createIdempotencyMiddleware, MemoryIdempotencyStore } from "@spy4x/server/idempotency"
import {
  AccountGetQuery,
  AccountKind,
  AccountListQuery,
  type ListedAccount,
} from "@domain/accounts"
import { ApiTokenAccess } from "@domain/api-tokens"
import { FREE_PLAN_ID } from "@domain/billing"
import {
  CategoryGetQuery,
  CategoryKind,
  CategoryListQuery,
  DEFAULT_CATEGORY_ICON,
} from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { UserMFAStatus } from "@domain/identity"
import { TransactionCreateCommand, TransactionKind } from "@domain/transactions"
import { TransferCreateCommand } from "@domain/transfers"
import type { LiveApiToken } from "@server/api-tokens/api-tokens.ts"
import { NOTES_OFF, NOTES_ON, type NotesSetup } from "@server/notes/setup.ts"
import { createSessionGate } from "../cqrs/session-gate.ts"
import { useCommandMiddleware } from "../cqrs/command-middleware.ts"
import { createEntitlementGate } from "../cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../cqrs/entitlement-needs.ts"
import { tokenMessagesOf } from "../cqrs/token-scope.ts"
import { createTokenApiResources } from "../features/token-api-resources.ts"
import { createAccountGetHandler, createAccountListHandler } from "../features/accounts/handlers.ts"
import {
  createCategoryGetHandler,
  createCategoryListHandler,
} from "../features/categories/handlers.ts"
import { createTransactionCreateHandler } from "../features/transactions/handlers.ts"
import { createTransferCreateHandler } from "../features/transfers/handlers.ts"
import { MemoryAccountRepository } from "../_testing/memory-accounts.ts"
import { MemoryCategoryRepository } from "../_testing/memory-categories.ts"
import { MemoryTransactionRepository } from "../_testing/memory-transactions.ts"
import { MemoryTransferRepository } from "../_testing/memory-transfers.ts"
import { roles } from "../_testing/memory-notes.ts"
import { testUsage } from "../../../libs/domain/billing/test-plans.ts"
import { buildAuthData } from "../_testing/fake-auth.ts"
import { apiError } from "../_testing/api-error.ts"
import type { APIContext } from "../_types.ts"
import { createTokenRateLimits } from "../middlewares/token-rate-limits.ts"
import { createTokenApiRoute } from "./token-api.ts"

/**
 * The token API's finance resources (accounts, categories, entries and transfers) over real
 * buses, the real session gate, idempotency store and entitlement gate, and the real handlers,
 * with the records in memory. Only the token lookup is a stand-in;
 * `tests/integration/api-tokens.integration.test.ts` covers it.
 */

const API = `http://app.example.com/api/v1`
const groupId = `0193b6a0-0000-7000-8000-000000000001`
/** A group the owner belongs to as well, but no token here is for. */
const otherGroupId = `0193b6a0-0000-7000-8000-000000000002`
/** A group where the owner is only a viewer. */
const viewerGroupId = `0193b6a0-0000-7000-8000-000000000003`
const yenId = `0193b6a0-0000-7000-8000-000000000011`
const dollarId = `0193b6a0-0000-7000-8000-000000000012`
const deletedAccountId = `0193b6a0-0000-7000-8000-000000000013`
const otherAccountId = `0193b6a0-0000-7000-8000-000000000014`
const viewerAccountId = `0193b6a0-0000-7000-8000-000000000015`
const postedAccountId = `0193b6a0-0000-7000-8000-000000000016`
const groceriesId = `0193b6a0-0000-7000-8000-000000000021`
const otherCategoryId = `0193b6a0-0000-7000-8000-000000000022`
const salaryId = `0193b6a0-0000-7000-8000-000000000023`
const OWNER = 1
/** The fixed instant the handlers fill a missing date from. */
const NOW = new Date(`2026-11-05T09:00:00.000Z`)

const READER = `tpl_reader000000000000000`
const WRITER = `tpl_writer000000000000000`
const VIEWER = `tpl_viewer000000000000000`
/** A read-write token of a member who is only a viewer in its group. */
const VIEWER_WRITER = `tpl_vwriter00000000000000`

function live(id: string, group: string, access: ApiTokenAccess): LiveApiToken {
  return { id, userId: OWNER, userMfa: UserMFAStatus.NOT_CONFIGURED, groupId: group, access }
}

const TOKENS = new Map<string, LiveApiToken>([
  [READER, live(`token-reader`, groupId, ApiTokenAccess.READ)],
  [WRITER, live(`token-writer`, groupId, ApiTokenAccess.WRITE)],
  [VIEWER, live(`token-viewer`, viewerGroupId, ApiTokenAccess.READ)],
  [VIEWER_WRITER, live(`token-viewer-writer`, viewerGroupId, ApiTokenAccess.WRITE)],
])

/**
 * The accounts with the live entries added to each balance, as Postgres sums them, so a create
 * can be read back through `GET /accounts/:id`. Transfers are left out: no test here reads a
 * balance after one.
 */
class EntryBalanceAccounts extends MemoryAccountRepository {
  constructor(readonly entries: MemoryTransactionRepository) {
    super()
  }

  override async get(group: string, id: string): Promise<ListedAccount | null> {
    const found = await super.get(group, id)
    if (found === null) return null
    const moved = [...this.entries.transactions.values()]
      .filter((entry) => entry.accountId === id && entry.deletedAt === null)
      .reduce((sum, entry) => sum + entry.accountAmount, 0)
    return { ...found, balance: found.startingBalance + moved }
  }
}

function memoryKv() {
  const entries = new Map<string, unknown>()
  return createKvStore({
    backend: {
      get: (key) => Promise.resolve(entries.get(key)),
      set: (key, value) => Promise.resolve(void entries.set(key, value)),
      delete: (key) => Promise.resolve(void entries.delete(key)),
    },
  })
}

function account(group: string, id: string, name: string, currency: string, balance: number) {
  return {
    groupId: group,
    id,
    name,
    kind: AccountKind.BANK,
    currency,
    startingBalance: balance,
    allowance: null,
  }
}

function category(group: string, id: string, name: string, kind = CategoryKind.EXPENSE) {
  return {
    groupId: group,
    id,
    name,
    kind,
    icon: DEFAULT_CATEGORY_ICON,
    color: `#22aa66`,
    parentId: null,
    allowance: null,
  }
}

/**
 * The token API with `notes`, over a household that keeps yen and dollars (its base currency is
 * the default, so at least one account is not in it), a deleted account, and records of a group
 * its owner belongs to but no token is for.
 */
async function buildApp(notes: NotesSetup = NOTES_OFF) {
  const memberships: Record<string, GroupRole> = {
    [`${groupId}:${OWNER}`]: GroupRole.OWNER,
    [`${otherGroupId}:${OWNER}`]: GroupRole.OWNER,
    [`${viewerGroupId}:${OWNER}`]: GroupRole.VIEWER,
  }
  const groups = roles(memberships)
  /** Every rate the server looked up, as `base:quote:date`; each lookup finds 150. */
  const rateLookups: string[] = []
  const lookupRate = (base: string, quote: string, date: string) => {
    rateLookups.push(`${base}:${quote}:${date}`)
    return Promise.resolve({ base, quote, rate: `150`, date, source: `test` })
  }
  const accountList = [
    account(groupId, yenId, `Wallet`, `JPY`, 500),
    account(groupId, dollarId, `Bank`, `USD`, 1250),
    account(groupId, deletedAccountId, `Closed`, `EUR`, 0),
    account(otherGroupId, otherAccountId, `Other`, `EUR`, 7),
    account(viewerGroupId, viewerAccountId, `Shared`, `EUR`, 9),
  ]
  const categoryList = [
    category(groupId, groceriesId, `Groceries`),
    category(groupId, salaryId, `Salary`, CategoryKind.INCOME),
    category(otherGroupId, otherCategoryId, `Other`),
  ]
  const references = new Map(
    accountList.map((a) => [
      a.id,
      { groupId: a.groupId, currency: a.currency, deleted: a.id === deletedAccountId },
    ]),
  )
  const transactions = new MemoryTransactionRepository({
    accounts: references,
    categories: new Map(categoryList.map((c) => [c.id, { groupId: c.groupId, kind: c.kind }])),
    timeZones: new Map(),
    rates: lookupRate,
  })
  const transfers = new MemoryTransferRepository({
    accounts: references,
    timeZones: new Map(),
    rates: lookupRate,
    roleOf: groups.roleOf,
  })
  const accounts = new EntryBalanceAccounts(transactions)
  const categories = new MemoryCategoryRepository()
  for (const created of accountList) await accounts.create(created, OWNER)
  await accounts.delete({ groupId, id: deletedAccountId, expectedVersion: 1 }, OWNER)
  for (const created of categoryList) await categories.create(created, OWNER)

  const resources = createTokenApiResources({
    notes,
    noteListCursor: { encode: () => Promise.reject(), decode: () => Promise.reject() },
  })
  const sessionGate = createSessionGate([], tokenMessagesOf(resources))
  const commands = new CommandBus()
  commands.use(sessionGate)
  useCommandMiddleware(commands, {
    idempotency: createIdempotencyMiddleware({ store: new MemoryIdempotencyStore({}) }),
    entitlements: createEntitlementGate({
      billingEnabled: false,
      planOf: () => Promise.resolve(FREE_PLAN_ID),
      roleOf: groups.roleOf,
      usage: testUsage(),
    }, ENTITLEMENT_NEEDS),
  })
  const writes = { transactions, transfers, groups, now: () => NOW }
  commands.register(TransactionCreateCommand, createTransactionCreateHandler(writes))
  commands.register(TransferCreateCommand, createTransferCreateHandler(writes))
  const queries = new QueryBus()
  queries.use(sessionGate)
  queries.register(AccountListQuery, createAccountListHandler({ accounts, groups }))
  queries.register(AccountGetQuery, createAccountGetHandler({ accounts, groups }))
  queries.register(CategoryListQuery, createCategoryListHandler({ categories, groups }))
  queries.register(CategoryGetQuery, createCategoryGetHandler({ categories, groups }))
  const stores = new Map<string, ReturnType<typeof memoryKv>>()
  const limits = createTokenRateLimits({
    windowMs: 60_000,
    limit: 100,
    store: (name) => stores.get(name) ?? stores.set(name, memoryKv()).get(name)!,
    onStoreError: (error) => {
      throw error
    },
  })
  const route = createTokenApiRoute({
    authenticate: (_c, presented) => Promise.resolve(TOKENS.get(presented ?? ``) ?? null),
    commandBus: commands,
    queryBus: queries,
    limitByIp: limits.failuresByIp,
    limitByToken: limits.byToken,
    auditRefusal: () => Promise.resolve(),
    reportError: (_c, error) => {
      throw error
    },
  }, resources)
  const app = new Hono<APIContext>().basePath(`/api`)
  app.use(`*`, async (c, next) => {
    c.set(`requestId`, `req-test-1`)
    c.set(`auth`, buildAuthData())
    await next()
  })
  app.route(`/v1`, route)
  const get = (path: string, token = READER) =>
    app.request(`${API}${path}`, {
      headers: { "x-real-ip": `198.51.100.7`, authorization: `Bearer ${token}` },
    })
  const post = (
    path: string,
    body: unknown,
    { token = WRITER, key }: { token?: string; key?: string } = {},
  ) =>
    app.request(`${API}${path}`, {
      method: `POST`,
      headers: {
        "x-real-ip": `198.51.100.7`,
        authorization: `Bearer ${token}`,
        "content-type": `application/json`,
        ...(key === undefined ? {} : { "idempotency-key": key }),
      },
      body: typeof body === `string` ? body : JSON.stringify(body),
    })
  return {
    app,
    get,
    post,
    accounts,
    resources,
    transactions,
    transfers,
    memberships,
    rateLookups,
  }
}

/** An expense of `amount` in `currency`, groceries, in `accountId`, with a new id. */
function expense(accountId: string, amount: number, currency: string, extra = {}) {
  return {
    id: uuidV7(),
    accountId,
    categoryId: groceriesId,
    kind: TransactionKind.EXPENSE,
    amount,
    currency,
    ...extra,
  }
}

/** A transfer of `sentAmount` from `from` to `to`, with a new id. */
function transfer(from: string, to: string, sentAmount: number, extra = {}) {
  return { id: uuidV7(), fromAccountId: from, toAccountId: to, sentAmount, ...extra }
}

const ENTRIES = `/groups/${groupId}/entries`
const TRANSFERS = `/groups/${groupId}/transfers`

async function reason(response: Response): Promise<string> {
  return (await apiError(response)).reason ?? ``
}

/**
 * Every GET route of the finance resources, by its pattern, with a path this file can call. A
 * route that reads entries or transfers adds itself here: the rates test fails on a route missing.
 */
const ROUTES: Record<string, string> = {
  "/groups/:groupId/accounts": `/groups/${groupId}/accounts`,
  "/groups/:groupId/accounts/:accountId": `/groups/${groupId}/accounts/${dollarId}`,
  "/groups/:groupId/categories": `/groups/${groupId}/categories`,
  "/groups/:groupId/categories/:categoryId": `/groups/${groupId}/categories/${groceriesId}`,
}

/** The dotted path of every key of `value` that matches `pattern`, at any depth. */
function keysMatching(value: unknown, pattern: RegExp, at = ``): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => keysMatching(item, pattern, `${at}[${i}]`))
  }
  if (value === null || typeof value !== `object`) return []
  return Object.entries(value).flatMap(([key, inner]) => [
    ...(pattern.test(key) ? [`${at}.${key}`] : []),
    ...keysMatching(inner, pattern, `${at}.${key}`),
  ])
}

describe(`token API accounts and categories`, () => {
  it(`lists the group's accounts with a read-only token, each balance in its own currency`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/accounts`)
    expect(response.status).toBe(200)
    const { accounts } = await response.json() as {
      accounts: { id: string; currency: string; balance: number }[]
    }
    expect(accounts.map(({ id, currency, balance }) => ({ id, currency, balance }))).toEqual([
      { id: dollarId, currency: `USD`, balance: 1250 },
      { id: yenId, currency: `JPY`, balance: 500 },
    ])
  })

  it(`reads one account by id with a read-only token`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/accounts/${yenId}`)
    expect(response.status).toBe(200)
    const { account } = await response.json() as {
      account: { name: string; currency: string; balance: number }
    }
    expect([account.name, account.currency, account.balance]).toEqual([`Wallet`, `JPY`, 500])
  })

  it(`answers 404 for a deleted account and leaves it out of the list`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/accounts/${deletedAccountId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`ACCOUNT_NOT_FOUND`)
    const list = await (await get(`/groups/${groupId}/accounts`)).json() as {
      accounts: { id: string }[]
    }
    expect(list.accounts.map((a) => a.id)).not.toContain(deletedAccountId)
  })

  it(`lists the group's categories and reads one with a read-only token`, async () => {
    const { get } = await buildApp()
    const list = await get(`/groups/${groupId}/categories`)
    expect(list.status).toBe(200)
    expect((await list.json() as { categories: { id: string }[] }).categories.map((c) => c.id))
      .toEqual([groceriesId, salaryId])
    const one = await get(`/groups/${groupId}/categories/${groceriesId}`)
    expect(one.status).toBe(200)
    expect((await one.json() as { category: { name: string } }).category.name).toBe(`Groceries`)
  })

  it(`refuses a path naming another group, even one its owner belongs to, with 403 TOKEN_SCOPE`, async () => {
    const { get } = await buildApp()
    for (
      const path of [
        `accounts`,
        `accounts/${otherAccountId}`,
        `categories`,
        `categories/${otherCategoryId}`,
      ]
    ) {
      const response = await get(`/groups/${otherGroupId}/${path}`)
      expect([path, response.status]).toEqual([path, 403])
      expect(await reason(response)).toBe(`TOKEN_SCOPE`)
    }
  })

  it(`answers 404 for an account or a category of another group`, async () => {
    const { get } = await buildApp()
    const account = await get(`/groups/${groupId}/accounts/${otherAccountId}`)
    expect(account.status).toBe(404)
    expect(await reason(account)).toBe(`ACCOUNT_NOT_FOUND`)
    const category = await get(`/groups/${groupId}/categories/${otherCategoryId}`)
    expect(category.status).toBe(404)
    expect(await reason(category)).toBe(`CATEGORY_NOT_FOUND`)
  })

  it(`refuses a malformed group id or record id with 400 INVALID_REQUEST`, async () => {
    const { get } = await buildApp()
    for (
      const path of [
        `/groups/not-a-uuid/accounts`,
        `/groups/not-a-uuid/accounts/${yenId}`,
        `/groups/${groupId}/accounts/not-a-uuid`,
        `/groups/not-a-uuid/categories`,
        `/groups/not-a-uuid/categories/${groceriesId}`,
        `/groups/${groupId}/categories/not-a-uuid`,
      ]
    ) {
      const response = await get(path)
      expect([path, response.status]).toEqual([path, 400])
      expect(await reason(response)).toBe(`INVALID_REQUEST`)
    }
  })

  it(`lets a viewer's token read its group's accounts and categories`, async () => {
    const { get } = await buildApp()
    const list = await get(`/groups/${viewerGroupId}/accounts`, VIEWER)
    expect(list.status).toBe(200)
    expect((await list.json() as { accounts: { id: string }[] }).accounts.map((a) => a.id))
      .toEqual([viewerAccountId])
    expect((await get(`/groups/${viewerGroupId}/categories`, VIEWER)).status).toBe(200)
  })

  it(`creates no account for a POST with a read-write token: there is no such route`, async () => {
    const { app, accounts } = await buildApp()
    const before = accounts.accounts.size
    const response = await app.request(`${API}/groups/${groupId}/accounts`, {
      method: `POST`,
      headers: {
        "x-real-ip": `198.51.100.7`,
        authorization: `Bearer ${WRITER}`,
        "content-type": `application/json`,
      },
      body: JSON.stringify(account(groupId, postedAccountId, `New`, `USD`, 1)),
    })
    expect(response.status).toBe(404)
    expect(accounts.accounts.size).toBe(before)
  })

  it(`serves accounts and categories with the notes off, and answers 404 on the notes`, async () => {
    const { get } = await buildApp(NOTES_OFF)
    expect((await get(`/groups/${groupId}/accounts`)).status).toBe(200)
    expect((await get(`/groups/${groupId}/categories`)).status).toBe(200)
    expect((await get(`/groups/${groupId}/notes`)).status).toBe(404)
  })

  it(`serves accounts and categories with the notes on too`, async () => {
    const { get } = await buildApp(NOTES_ON)
    expect((await get(`/groups/${groupId}/accounts`)).status).toBe(200)
    expect((await get(`/groups/${groupId}/categories`)).status).toBe(200)
  })

  // Amounts stay in each record's own currency: no answer carries an exchange rate, a converted
  // total or a base currency. A boolean `converted` flag on a future entry is allowed; it matches
  // none of these words. Pursekin runs with the notes off, so the notes' routes are not walked.
  it(`answers no rate, total or base currency on any route`, async () => {
    const { get, resources } = await buildApp()
    const served = resources.flatMap((resource) =>
      resource.routes({ commandBus: new CommandBus(), queryBus: new QueryBus() }).routes
        .filter((route) => route.method === `GET`).map((route) => route.path)
    )
    expect(served.toSorted()).toEqual(Object.keys(ROUTES).toSorted())
    for (const path of Object.values(ROUTES)) {
      const response = await get(path)
      expect([path, response.status]).toEqual([path, 200])
      expect([path, keysMatching(await response.json(), /rate|total|base/i)]).toEqual([path, []])
    }
  })
})

interface EntryAnswer {
  transaction: { id: string; amount: number; accountAmount: number; converted: boolean }
}
interface TransferAnswer {
  transfer: { id: string; sentAmount: number; receivedAmount: number; converted: boolean }
}

describe(`token API entry and transfer creates`, () => {
  it(`refuses both creates with a read-only token with 403 TOKEN_SCOPE and stores nothing`, async () => {
    const { post, transactions, transfers } = await buildApp()
    const entry = await post(ENTRIES, expense(yenId, 500, `JPY`), { token: READER })
    expect(entry.status).toBe(403)
    expect(await reason(entry)).toBe(`TOKEN_SCOPE`)
    const moved = await post(TRANSFERS, transfer(yenId, dollarId, 500, { receivedAmount: 334 }), {
      token: READER,
    })
    expect(moved.status).toBe(403)
    expect(await reason(moved)).toBe(`TOKEN_SCOPE`)
    expect([transactions.transactions.size, transfers.transfers.size]).toEqual([0, 0])
  })

  it(`stores 500 yen and 1250 cents exactly as sent, and the balances read them back (R1, R2)`, async () => {
    const { get, post } = await buildApp()
    for (
      const [accountId, amount, currency] of [[yenId, 500, `JPY`], [dollarId, 1250, `USD`]] as const
    ) {
      const response = await post(ENTRIES, expense(accountId, amount, currency))
      expect([currency, response.status]).toEqual([currency, 201])
      const { transaction } = await response.json() as EntryAnswer
      expect([transaction.amount, transaction.accountAmount, transaction.converted])
        .toEqual([-amount, -amount, false])
      // Each account started with exactly the amount its expense took.
      const read = await get(`/groups/${groupId}/accounts/${accountId}`)
      expect((await read.json() as { account: { balance: number } }).account.balance).toBe(0)
    }
  })

  it(`refuses an entry in another currency without its account amount, and never looks a rate up`, async () => {
    const { post, transactions, rateLookups } = await buildApp()
    const refused = await post(ENTRIES, expense(yenId, 1250, `USD`))
    expect(refused.status).toBe(400)
    const error = await apiError(refused)
    expect(error.reason).toBe(`INVALID_REQUEST`)
    expect(error.fields?.accountAmount?.code).toBe(`required`)
    expect(transactions.transactions.size).toBe(0)

    const stated = await post(ENTRIES, expense(yenId, 1250, `USD`, { accountAmount: 1875 }))
    expect(stated.status).toBe(201)
    const body = await stated.json() as EntryAnswer
    expect([body.transaction.amount, body.transaction.accountAmount, body.transaction.converted])
      .toEqual([-1250, -1875, false])
    expect(keysMatching(body, /rate|total|base/i)).toEqual([])
    expect(rateLookups).toEqual([])
  })

  it(`refuses a transfer across currencies without its received amount, and never looks a rate up`, async () => {
    const { post, transfers, rateLookups } = await buildApp()
    const refused = await post(TRANSFERS, transfer(dollarId, yenId, 1000))
    expect(refused.status).toBe(400)
    const error = await apiError(refused)
    expect(error.reason).toBe(`INVALID_REQUEST`)
    expect(error.fields?.receivedAmount?.code).toBe(`required`)
    expect(transfers.transfers.size).toBe(0)

    const stated = await post(TRANSFERS, transfer(dollarId, yenId, 1000, { receivedAmount: 1490 }))
    expect(stated.status).toBe(201)
    const body = await stated.json() as TransferAnswer
    expect([body.transfer.sentAmount, body.transfer.receivedAmount, body.transfer.converted])
      .toEqual([1000, 1490, false])
    expect(keysMatching(body, /rate|total|base/i)).toEqual([])
    expect(rateLookups).toEqual([])
  })

  it(`refuses a viewer's read-write token with 403 ROLE_INSUFFICIENT on both creates (R16)`, async () => {
    const { post, transactions, transfers } = await buildApp()
    const entry = await post(
      `/groups/${viewerGroupId}/entries`,
      expense(viewerAccountId, 9, `EUR`),
      { token: VIEWER_WRITER },
    )
    expect(entry.status).toBe(403)
    expect(await reason(entry)).toBe(`ROLE_INSUFFICIENT`)
    const moved = await post(
      `/groups/${viewerGroupId}/transfers`,
      transfer(viewerAccountId, yenId, 9),
      { token: VIEWER_WRITER },
    )
    expect(moved.status).toBe(403)
    expect(await reason(moved)).toBe(`ROLE_INSUFFICIENT`)
    expect([transactions.transactions.size, transfers.transfers.size]).toEqual([0, 0])
  })

  it(`refuses the next create at once when the token's owner is no longer a member (R16)`, async () => {
    const { post, transactions, transfers, memberships } = await buildApp()
    expect((await post(ENTRIES, expense(yenId, 500, `JPY`))).status).toBe(201)
    delete memberships[`${groupId}:${OWNER}`]

    const entry = await post(ENTRIES, expense(yenId, 500, `JPY`))
    expect(entry.status).toBe(404)
    expect(await reason(entry)).toBe(`GROUP_NOT_FOUND`)
    const moved = await post(TRANSFERS, transfer(yenId, dollarId, 500, { receivedAmount: 334 }))
    expect(moved.status).toBe(404)
    expect(await reason(moved)).toBe(`GROUP_NOT_FOUND`)
    expect([transactions.transactions.size, transfers.transfers.size]).toEqual([1, 0])
  })

  it(`answers 404 for an account or a category of another household, and stores nothing (R17)`, async () => {
    const { post, transactions, transfers } = await buildApp()
    const account = await post(ENTRIES, expense(otherAccountId, 7, `EUR`))
    expect(account.status).toBe(404)
    expect(await reason(account)).toBe(`ACCOUNT_NOT_FOUND`)
    const category = await post(
      ENTRIES,
      expense(yenId, 500, `JPY`, { categoryId: otherCategoryId }),
    )
    expect(category.status).toBe(404)
    expect(await reason(category)).toBe(`CATEGORY_NOT_FOUND`)
    const moved = await post(
      TRANSFERS,
      transfer(dollarId, otherAccountId, 1000, { receivedAmount: 9 }),
    )
    expect(moved.status).toBe(404)
    expect(await reason(moved)).toBe(`ACCOUNT_NOT_FOUND`)
    expect([transactions.transactions.size, transfers.transfers.size]).toEqual([0, 0])
  })

  it(`refuses an expense in an income category with 400 CATEGORY_KIND_MISMATCH`, async () => {
    const { post, transactions } = await buildApp()
    const response = await post(ENTRIES, expense(yenId, 500, `JPY`, { categoryId: salaryId }))
    expect(response.status).toBe(400)
    expect(await reason(response)).toBe(`CATEGORY_KIND_MISMATCH`)
    expect(transactions.transactions.size).toBe(0)
  })

  it(`refuses a transfer from an account to itself with 400 TRANSFER_SAME_ACCOUNT`, async () => {
    const { post, transfers } = await buildApp()
    const response = await post(TRANSFERS, transfer(yenId, yenId, 500))
    expect(response.status).toBe(400)
    expect(await reason(response)).toBe(`TRANSFER_SAME_ACCOUNT`)
    expect(transfers.transfers.size).toBe(0)
  })

  it(`makes one entry for two creates with the same Idempotency-Key, answering the first again`, async () => {
    const { post, transactions } = await buildApp()
    const body = expense(yenId, 500, `JPY`)
    const first = await post(ENTRIES, body, { key: `entry-key-1` })
    const second = await post(ENTRIES, body, { key: `entry-key-1` })
    expect([first.status, second.status]).toEqual([201, 201])
    expect(await second.json()).toEqual(await first.json())
    expect(transactions.transactions.size).toBe(1)
  })

  it(`makes one transfer for two creates with the same Idempotency-Key, answering the first again`, async () => {
    const { post, transfers } = await buildApp()
    const body = transfer(yenId, dollarId, 500, { receivedAmount: 334 })
    const first = await post(TRANSFERS, body, { key: `transfer-key-1` })
    const second = await post(TRANSFERS, body, { key: `transfer-key-1` })
    expect([first.status, second.status]).toEqual([201, 201])
    expect(await second.json()).toEqual(await first.json())
    expect(transfers.transfers.size).toBe(1)
  })

  it(`refuses a create in a group the token was not made for with 403 TOKEN_SCOPE`, async () => {
    const { post, transactions, transfers } = await buildApp()
    const entry = await post(`/groups/${otherGroupId}/entries`, expense(otherAccountId, 7, `EUR`))
    expect(entry.status).toBe(403)
    expect(await reason(entry)).toBe(`TOKEN_SCOPE`)
    const moved = await post(
      `/groups/${otherGroupId}/transfers`,
      transfer(otherAccountId, yenId, 7),
    )
    expect(moved.status).toBe(403)
    expect(await reason(moved)).toBe(`TOKEN_SCOPE`)
    expect([transactions.transactions.size, transfers.transfers.size]).toEqual([0, 0])
  })

  it(`refuses a malformed group id, a body that is not JSON or an unknown field with 400`, async () => {
    const { post, transactions, transfers } = await buildApp()
    const cases: [string, unknown][] = [
      [`/groups/not-a-uuid/entries`, expense(yenId, 500, `JPY`)],
      [`/groups/not-a-uuid/transfers`, transfer(yenId, dollarId, 500, { receivedAmount: 334 })],
      [ENTRIES, `{not json`],
      [TRANSFERS, `{not json`],
      // The group comes from the path: a body that names one is refused, not obeyed.
      [ENTRIES, expense(yenId, 500, `JPY`, { groupId: otherGroupId })],
      [TRANSFERS, transfer(yenId, dollarId, 500, { receivedAmount: 334, groupId: otherGroupId })],
      [ENTRIES, expense(yenId, 500, `JPY`, { rate: `1` })],
    ]
    for (const [path, body] of cases) {
      const response = await post(path, body)
      expect([path, response.status]).toEqual([path, 400])
      expect([path, await reason(response)]).toEqual([path, `INVALID_REQUEST`])
    }
    expect([transactions.transactions.size, transfers.transfers.size]).toEqual([0, 0])
  })
})

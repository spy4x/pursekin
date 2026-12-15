import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { Hono } from "hono"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { createKvStore } from "@spy4x/platform/rate-limit"
import { AccountGetQuery, AccountKind, AccountListQuery } from "@domain/accounts"
import { ApiTokenAccess } from "@domain/api-tokens"
import {
  CategoryGetQuery,
  CategoryKind,
  CategoryListQuery,
  DEFAULT_CATEGORY_ICON,
} from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { UserMFAStatus } from "@domain/identity"
import { TransactionGetQuery, TransactionKind, TransactionListQuery } from "@domain/transactions"
import type { LiveApiToken } from "@server/api-tokens/api-tokens.ts"
import { NOTES_OFF, NOTES_ON, type NotesSetup } from "@server/notes/setup.ts"
import { createTransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import { createSessionGate } from "../cqrs/session-gate.ts"
import { tokenMessagesOf } from "../cqrs/token-scope.ts"
import { createTokenApiResources } from "../features/token-api-resources.ts"
import { createAccountGetHandler, createAccountListHandler } from "../features/accounts/handlers.ts"
import {
  createCategoryGetHandler,
  createCategoryListHandler,
} from "../features/categories/handlers.ts"
import {
  createTransactionGetHandler,
  createTransactionListHandler,
} from "../features/transactions/handlers.ts"
import { MemoryAccountRepository } from "../_testing/memory-accounts.ts"
import { MemoryCategoryRepository } from "../_testing/memory-categories.ts"
import { MemoryTransactionRepository } from "../_testing/memory-transactions.ts"
import { roles } from "../_testing/memory-notes.ts"
import { buildAuthData } from "../_testing/fake-auth.ts"
import { apiError } from "../_testing/api-error.ts"
import type { APIContext } from "../_types.ts"
import { createTokenRateLimits } from "../middlewares/token-rate-limits.ts"
import { createTokenApiRoute } from "./token-api.ts"

/**
 * The token API's finance resources (accounts and categories) over real buses, the real session
 * gate and the real handlers, with the records in memory. Only the token lookup is a stand-in;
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
/** An income category the entries know of; the category list is not asked about it. */
const salaryId = `0193b6a0-0000-7000-8000-000000000023`
const viewerCategoryId = `0193b6a0-0000-7000-8000-000000000024`
const tagId = `0193b6a0-0000-7000-8000-000000000041`
/** The household's live entries, by date: e1 11-01, e2 and e3 11-03, e4 11-05. */
const e1 = `0193b6a0-0000-7000-8000-000000000031`
const e2 = `0193b6a0-0000-7000-8000-000000000032`
const e3 = `0193b6a0-0000-7000-8000-000000000033`
const e4 = `0193b6a0-0000-7000-8000-000000000034`
/** An entry of the household, deleted. */
const deletedEntryId = `0193b6a0-0000-7000-8000-000000000035`
const otherEntryId = `0193b6a0-0000-7000-8000-000000000036`
const viewerEntryId = `0193b6a0-0000-7000-8000-000000000037`
const postedEntryId = `0193b6a0-0000-7000-8000-000000000038`
const OWNER = 1
const COOKIE_SECRET = `unit-test-only-cookie-secret-0123456789abcdef`

const READER = `tpl_reader000000000000000`
const WRITER = `tpl_writer000000000000000`
const VIEWER = `tpl_viewer000000000000000`

function live(id: string, group: string, access: ApiTokenAccess): LiveApiToken {
  return { id, userId: OWNER, userMfa: UserMFAStatus.NOT_CONFIGURED, groupId: group, access }
}

const TOKENS = new Map<string, LiveApiToken>([
  [READER, live(`token-reader`, groupId, ApiTokenAccess.READ)],
  [WRITER, live(`token-writer`, groupId, ApiTokenAccess.WRITE)],
  [VIEWER, live(`token-viewer`, viewerGroupId, ApiTokenAccess.READ)],
])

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

function category(group: string, id: string, name: string) {
  return {
    groupId: group,
    id,
    name,
    kind: CategoryKind.EXPENSE,
    icon: DEFAULT_CATEGORY_ICON,
    color: `#22aa66`,
    parentId: null,
    allowance: null,
  }
}

function entry(
  group: string,
  id: string,
  accountId: string,
  categoryId: string,
  kind: TransactionKind,
  amount: number,
  currency: string,
  date: string,
) {
  return {
    groupId: group,
    id,
    accountId,
    categoryId,
    kind,
    amount,
    currency,
    memo: ``,
    date,
    allowance: null,
  }
}

/** Entries in memory, over the same accounts and categories as the records above. */
async function entriesOf() {
  const expense = CategoryKind.EXPENSE
  const transactions = new MemoryTransactionRepository({
    accounts: new Map([
      [yenId, { groupId, currency: `JPY` }],
      [dollarId, { groupId, currency: `USD` }],
      [otherAccountId, { groupId: otherGroupId, currency: `EUR` }],
      [viewerAccountId, { groupId: viewerGroupId, currency: `EUR` }],
    ]),
    categories: new Map([
      [groceriesId, { groupId, kind: expense }],
      [salaryId, { groupId, kind: CategoryKind.INCOME }],
      [otherCategoryId, { groupId: otherGroupId, kind: expense }],
      [viewerCategoryId, { groupId: viewerGroupId, kind: expense }],
    ]),
    timeZones: new Map(),
    rates: () => Promise.resolve(null),
  })
  const EXPENSE = TransactionKind.EXPENSE
  for (
    const input of [
      {
        ...entry(groupId, e1, yenId, groceriesId, EXPENSE, 300, `JPY`, `2026-11-01`),
        tagIds: [tagId],
      },
      entry(groupId, e2, dollarId, groceriesId, EXPENSE, 1500, `USD`, `2026-11-03`),
      entry(groupId, e3, dollarId, salaryId, TransactionKind.INCOME, 50000, `USD`, `2026-11-03`),
      entry(groupId, e4, yenId, groceriesId, EXPENSE, 200, `JPY`, `2026-11-05`),
      entry(groupId, deletedEntryId, yenId, groceriesId, EXPENSE, 9, `JPY`, `2026-11-04`),
      entry(
        otherGroupId,
        otherEntryId,
        otherAccountId,
        otherCategoryId,
        EXPENSE,
        7,
        `EUR`,
        `2026-11-02`,
      ),
      entry(
        viewerGroupId,
        viewerEntryId,
        viewerAccountId,
        viewerCategoryId,
        EXPENSE,
        5,
        `EUR`,
        `2026-11-02`,
      ),
    ]
  ) await transactions.create(input, OWNER)
  await transactions.delete({ groupId, id: deletedEntryId, expectedVersion: 1 }, OWNER)
  return transactions
}

/**
 * The token API with `notes`, over a household that keeps yen and dollars (its base currency is
 * the default, so at least one account is not in it), a deleted account, a deleted entry, and
 * records of a group its owner belongs to but no token is for.
 */
async function buildApp(notes: NotesSetup = NOTES_OFF) {
  const groups = roles({
    [`${groupId}:${OWNER}`]: GroupRole.OWNER,
    [`${otherGroupId}:${OWNER}`]: GroupRole.OWNER,
    [`${viewerGroupId}:${OWNER}`]: GroupRole.VIEWER,
  })
  const accounts = new MemoryAccountRepository()
  const categories = new MemoryCategoryRepository()
  await accounts.create(account(groupId, yenId, `Wallet`, `JPY`, 500), OWNER)
  await accounts.create(account(groupId, dollarId, `Bank`, `USD`, 1250), OWNER)
  await accounts.create(account(groupId, deletedAccountId, `Closed`, `EUR`, 0), OWNER)
  await accounts.delete({ groupId, id: deletedAccountId, expectedVersion: 1 }, OWNER)
  await accounts.create(account(otherGroupId, otherAccountId, `Other`, `EUR`, 7), OWNER)
  await accounts.create(account(viewerGroupId, viewerAccountId, `Shared`, `EUR`, 9), OWNER)
  await categories.create(category(groupId, groceriesId, `Groceries`), OWNER)
  await categories.create(category(otherGroupId, otherCategoryId, `Other`), OWNER)

  const transactions = await entriesOf()
  const cursor = await createTransactionListCursor(COOKIE_SECRET)
  const resources = createTokenApiResources({
    notes,
    noteListCursor: { encode: () => Promise.reject(), decode: () => Promise.reject() },
    transactionListCursor: cursor,
  })
  const sessionGate = createSessionGate([], tokenMessagesOf(resources))
  const commands = new CommandBus()
  commands.use(sessionGate)
  const queries = new QueryBus()
  queries.use(sessionGate)
  queries.register(AccountListQuery, createAccountListHandler({ accounts, groups }))
  queries.register(AccountGetQuery, createAccountGetHandler({ accounts, groups }))
  queries.register(CategoryListQuery, createCategoryListHandler({ categories, groups }))
  queries.register(CategoryGetQuery, createCategoryGetHandler({ categories, groups }))
  const entryDependencies = { transactions, groups, now: () => new Date(`2026-11-06T00:00:00Z`) }
  queries.register(TransactionListQuery, createTransactionListHandler(entryDependencies))
  queries.register(TransactionGetQuery, createTransactionGetHandler(entryDependencies))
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
  return { app, get, accounts, transactions, cursor, resources }
}

interface EntryPage {
  transactions: { id: string; tagIds: string[] }[]
  nextCursor: string | null
}

/** The ids of one page of the household's entries, and its next cursor. */
async function entryPage(
  get: (path: string, token?: string) => Response | Promise<Response>,
  query: string,
  token = READER,
  group = groupId,
): Promise<{ ids: string[]; nextCursor: string | null }> {
  const response = await get(`/groups/${group}/entries${query}`, token)
  expect([query, response.status]).toEqual([query, 200])
  const page = await response.json() as EntryPage
  return { ids: page.transactions.map((t) => t.id), nextCursor: page.nextCursor }
}

async function reason(response: Response): Promise<string> {
  return (await apiError(response)).reason ?? ``
}

/**
 * Every GET route of the finance resources, by its pattern, with a path this file can call. The
 * entries and the transfers add theirs here: the rates test fails on a route missing.
 */
const ROUTES: Record<string, string> = {
  "/groups/:groupId/accounts": `/groups/${groupId}/accounts`,
  "/groups/:groupId/accounts/:accountId": `/groups/${groupId}/accounts/${dollarId}`,
  "/groups/:groupId/categories": `/groups/${groupId}/categories`,
  "/groups/:groupId/categories/:categoryId": `/groups/${groupId}/categories/${groceriesId}`,
  "/groups/:groupId/entries": `/groups/${groupId}/entries`,
  "/groups/:groupId/entries/:entryId": `/groups/${groupId}/entries/${e3}`,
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
      .toEqual([groceriesId])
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
  // total or a base currency. An entry's boolean `converted` flag is allowed; it matches none of
  // these words. Pursekin runs with the notes off, so the notes' routes are not walked.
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

describe(`token API entries`, () => {
  it(`lists the group's live entries with a read-only token, newest date first, then larger id`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries`)
    expect(response.status).toBe(200)
    const page = await response.json() as EntryPage
    expect(page.transactions.map((t) => t.id)).toEqual([e4, e3, e2, e1])
    expect(page.nextCursor).toBeNull()
    expect(page.transactions.at(-1)!.tagIds).toEqual([tagId])
  })

  it(`follows nextCursor to the next page, across a day split between pages, and to the end`, async () => {
    const { get } = await buildApp()
    const first = await entryPage(get, `?limit=2`)
    expect(first.ids).toEqual([e4, e3])
    expect(first.nextCursor).not.toBeNull()
    const second = await entryPage(get, `?limit=2&cursor=${first.nextCursor}`)
    expect(second).toEqual({ ids: [e2, e1], nextCursor: null })
  })

  it(`filters by from, to, account, category and kind, and keeps filters while paging`, async () => {
    const { get } = await buildApp()
    const cases: [string, string[]][] = [
      [`?from=2026-11-03`, [e4, e3, e2]],
      [`?to=2026-11-03`, [e3, e2, e1]],
      [`?from=2026-11-03&to=2026-11-03`, [e3, e2]],
      [`?accountId=${yenId}`, [e4, e1]],
      [`?categoryId=${salaryId}`, [e3]],
      [`?kind=2`, [e3]],
      [`?kind=1`, [e4, e2, e1]],
    ]
    for (const [query, ids] of cases) {
      expect([query, (await entryPage(get, query)).ids]).toEqual([query, ids])
    }
    const first = await entryPage(get, `?kind=1&limit=1`)
    const second = await entryPage(get, `?kind=1&limit=1&cursor=${first.nextCursor}`)
    expect([first.ids, second.ids]).toEqual([[e4], [e2]])
  })

  it(`reads one entry by id with its own amounts only`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries/${e2}`)
    expect(response.status).toBe(200)
    const { transaction } = await response.json() as {
      transaction: { amount: number; currency: string; accountAmount: number; converted: boolean }
    }
    const { amount, currency, accountAmount, converted } = transaction
    expect({ amount, currency, accountAmount, converted }).toEqual({
      amount: -1500,
      currency: `USD`,
      accountAmount: -1500,
      converted: false,
    })
  })

  it(`answers 404 for a deleted entry and leaves it out of the list`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries/${deletedEntryId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`TRANSACTION_NOT_FOUND`)
    expect((await entryPage(get, ``)).ids).not.toContain(deletedEntryId)
  })

  it(`refuses a path naming another group, even one its owner belongs to, with 403 TOKEN_SCOPE`, async () => {
    const { get } = await buildApp()
    for (const path of [`entries`, `entries/${otherEntryId}`]) {
      const response = await get(`/groups/${otherGroupId}/${path}`)
      expect([path, response.status]).toEqual([path, 403])
      expect(await reason(response)).toBe(`TOKEN_SCOPE`)
    }
  })

  it(`answers 404 TRANSACTION_NOT_FOUND for an entry id of another group, and never lists it`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries/${otherEntryId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`TRANSACTION_NOT_FOUND`)
    expect((await entryPage(get, ``)).ids).not.toContain(otherEntryId)
  })

  it(`refuses a malformed id, date, kind, limit, period, cursor or parameter with 400`, async () => {
    const { get } = await buildApp()
    const list = `/groups/${groupId}/entries`
    const cases: [string, string][] = [
      [`/groups/not-a-uuid/entries`, `INVALID_REQUEST`],
      [`/groups/not-a-uuid/entries/${e1}`, `INVALID_REQUEST`],
      [`${list}/not-a-uuid`, `INVALID_REQUEST`],
      [`${list}?from=2026-02-30`, `INVALID_REQUEST`],
      [`${list}?to=yesterday`, `INVALID_REQUEST`],
      [`${list}?from=2026-11-05&to=2026-11-01`, `INVALID_REQUEST`],
      [`${list}?accountId=not-a-uuid`, `INVALID_REQUEST`],
      [`${list}?categoryId=not-a-uuid`, `INVALID_REQUEST`],
      [`${list}?kind=3`, `INVALID_REQUEST`],
      [`${list}?kind=expense`, `INVALID_REQUEST`],
      [`${list}?limit=0`, `INVALID_REQUEST`],
      [`${list}?limit=101`, `INVALID_REQUEST`],
      [`${list}?form=2026-11-01`, `INVALID_REQUEST`],
      [`${list}?cursor=not-a-cursor`, `INVALID_CURSOR`],
    ]
    for (const [path, expected] of cases) {
      const response = await get(path)
      expect([path, response.status, await reason(response)]).toEqual([path, 400, expected])
    }
  })

  it(`refuses a cursor signed for another group or another user with 400 INVALID_CURSOR`, async () => {
    const { get, cursor } = await buildApp()
    const key = { date: `2026-11-03`, id: e3 }
    for (
      const presented of [
        await cursor.encode(OWNER, viewerGroupId, key),
        await cursor.encode(OWNER + 1, groupId, key),
      ]
    ) {
      const response = await get(`/groups/${groupId}/entries?cursor=${presented}`)
      expect(response.status).toBe(400)
      expect(await reason(response)).toBe(`INVALID_CURSOR`)
    }
    // The same key, signed for this user and group, is honoured.
    const own = await cursor.encode(OWNER, groupId, key)
    expect((await entryPage(get, `?cursor=${own}`)).ids).toEqual([e2, e1])
  })

  it(`lets a viewer's token list and read its group's entries`, async () => {
    const { get } = await buildApp()
    expect((await entryPage(get, ``, VIEWER, viewerGroupId)).ids).toEqual([viewerEntryId])
    const one = await get(`/groups/${viewerGroupId}/entries/${viewerEntryId}`, VIEWER)
    expect(one.status).toBe(200)
  })

  it(`creates no entry for a POST with a read-write token: there is no such route`, async () => {
    const { app, transactions } = await buildApp()
    const before = transactions.transactions.size
    const response = await app.request(`${API}/groups/${groupId}/entries`, {
      method: `POST`,
      headers: {
        "x-real-ip": `198.51.100.7`,
        authorization: `Bearer ${WRITER}`,
        "content-type": `application/json`,
      },
      body: JSON.stringify(
        entry(
          groupId,
          postedEntryId,
          yenId,
          groceriesId,
          TransactionKind.EXPENSE,
          1,
          `JPY`,
          `2026-11-06`,
        ),
      ),
    })
    expect(response.status).toBe(404)
    expect(transactions.transactions.size).toBe(before)
  })
})

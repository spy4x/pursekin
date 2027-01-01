/**
 * The token API's finance resources (accounts, categories, entries, repeating rules and transfers) over real
 * buses, the real session gate, idempotency store and entitlement gate, and the real handlers,
 * with the records in memory, for `routes/token-api-finance*.test.ts`. Only the token lookup is a
 * stand-in; `tests/integration/api-tokens.integration.test.ts` covers it.
 *
 * @module
 */

import { expect } from "@std/expect"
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
import {
  TransactionCreateCommand,
  TransactionGetQuery,
  TransactionKind,
  TransactionListQuery,
} from "@domain/transactions"
import { RecurringRuleCreateCommand } from "@domain/recurring"
import { TransferCreateCommand, TransferGetQuery, TransferListQuery } from "@domain/transfers"
import type { LiveApiToken } from "@server/api-tokens/api-tokens.ts"
import { NOTES_OFF, type NotesSetup } from "@server/notes/setup.ts"
import { createTransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import { createTransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import { createSessionGate } from "../cqrs/session-gate.ts"
import { useCommandMiddleware } from "../cqrs/command-middleware.ts"
import { createGuestGate } from "../cqrs/guest-gate.ts"
import {
  createEntitlementGate,
  type EntitlementGateDependencies,
} from "../cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../cqrs/entitlement-needs.ts"
import { tokenMessagesOf } from "../cqrs/token-scope.ts"
import { createTokenApiResources } from "../features/token-api-resources.ts"
import { createAccountGetHandler, createAccountListHandler } from "../features/accounts/handlers.ts"
import {
  createCategoryGetHandler,
  createCategoryListHandler,
} from "../features/categories/handlers.ts"
import { createRecurringRuleCreateHandler } from "../features/recurring/handlers.ts"
import {
  createTransactionCreateHandler,
  createTransactionGetHandler,
  createTransactionListHandler,
} from "../features/transactions/handlers.ts"
import {
  createTransferCreateHandler,
  createTransferGetHandler,
  createTransferListHandler,
} from "../features/transfers/handlers.ts"
import { MemoryAccountRepository } from "./memory-accounts.ts"
import { MemoryCategoryRepository } from "./memory-categories.ts"
import { MemoryRecurringRuleRepository } from "./memory-recurring-rules.ts"
import { MemoryTransactionRepository } from "./memory-transactions.ts"
import { MemoryTransferRepository } from "./memory-transfers.ts"
import { roles } from "./memory-notes.ts"
import { buildAuthData } from "./fake-auth.ts"
import { apiError } from "./api-error.ts"
import type { APIContext } from "../_types.ts"
import { OpenReads } from "../middlewares/open-reads.ts"
import { createTokenRateLimits } from "../middlewares/token-rate-limits.ts"
import { createTokenApiRoute } from "../routes/token-api.ts"

export const API = `http://app.example.com/api/v1`
export const groupId = `0193b6a0-0000-7000-8000-000000000001`
/** A group the owner belongs to as well, but no token here is for. */
export const otherGroupId = `0193b6a0-0000-7000-8000-000000000002`
/** A group where the owner is only a viewer. */
export const viewerGroupId = `0193b6a0-0000-7000-8000-000000000003`
export const yenId = `0193b6a0-0000-7000-8000-000000000011`
export const dollarId = `0193b6a0-0000-7000-8000-000000000012`
export const deletedAccountId = `0193b6a0-0000-7000-8000-000000000013`
export const otherAccountId = `0193b6a0-0000-7000-8000-000000000014`
export const viewerAccountId = `0193b6a0-0000-7000-8000-000000000015`
export const postedAccountId = `0193b6a0-0000-7000-8000-000000000016`
/** The household's third account, so a transfer can leave out the yen or the dollars. */
export const savingsId = `0193b6a0-0000-7000-8000-000000000017`
/** The other group's second account, so that group can hold a transfer. */
const otherSavingsId = `0193b6a0-0000-7000-8000-000000000018`
export const groceriesId = `0193b6a0-0000-7000-8000-000000000021`
export const otherCategoryId = `0193b6a0-0000-7000-8000-000000000022`
export const salaryId = `0193b6a0-0000-7000-8000-000000000023`
const viewerCategoryId = `0193b6a0-0000-7000-8000-000000000024`
export const homeId = `0193b6a0-0000-7000-8000-000000000025`
export const tagId = `0193b6a0-0000-7000-8000-000000000041`
/** The household's live entries, by date: e1 11-01, e2 and e3 11-03, e4 11-05. */
export const e1 = `0193b6a0-0000-7000-8000-000000000031`
export const e2 = `0193b6a0-0000-7000-8000-000000000032`
export const e3 = `0193b6a0-0000-7000-8000-000000000033`
export const e4 = `0193b6a0-0000-7000-8000-000000000034`
/** An entry of the household, deleted. */
export const deletedEntryId = `0193b6a0-0000-7000-8000-000000000035`
export const otherEntryId = `0193b6a0-0000-7000-8000-000000000036`
export const viewerEntryId = `0193b6a0-0000-7000-8000-000000000037`
/**
 * The household's live transfers, by date: t1 11-01 yen to dollars, t2 11-03 dollars to savings,
 * t3 11-03 savings to yen, t4 11-05 dollars to yen.
 */
export const t1 = `0193b6a0-0000-7000-8000-000000000051`
export const t2 = `0193b6a0-0000-7000-8000-000000000052`
export const t3 = `0193b6a0-0000-7000-8000-000000000053`
export const t4 = `0193b6a0-0000-7000-8000-000000000054`
/** A transfer of the household, deleted. */
export const deletedTransferId = `0193b6a0-0000-7000-8000-000000000055`
export const otherTransferId = `0193b6a0-0000-7000-8000-000000000056`
export const OWNER = 1
/** The fixed instant the handlers fill a missing date from. */
const NOW = new Date(`2026-11-05T09:00:00.000Z`)
const COOKIE_SECRET = `unit-test-only-cookie-secret-0123456789abcdef`

export const READER = `tpl_reader000000000000000`
export const WRITER = `tpl_writer000000000000000`
export const VIEWER = `tpl_viewer000000000000000`
/** A read-write token of a member who is only a viewer in its group. */
export const VIEWER_WRITER = `tpl_vwriter00000000000000`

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

  override async list(group: string, deleted = false): Promise<ListedAccount[]> {
    return (await super.list(group, deleted)).map((found) => this.#withEntries(found))
  }

  override async get(group: string, id: string): Promise<ListedAccount | null> {
    const found = await super.get(group, id)
    return found === null ? null : this.#withEntries(found)
  }

  #withEntries(found: ListedAccount): ListedAccount {
    const moved = [...this.entries.transactions.values()]
      .filter((entry) => entry.accountId === found.id && entry.deletedAt === null)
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

/** An account's create input. */
export function account(
  group: string,
  id: string,
  name: string,
  currency: string,
  balance: number,
) {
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

/** Stores the household's entries, of the accounts and categories `buildApp` makes. */
async function seedEntries(transactions: MemoryTransactionRepository) {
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
}

/**
 * Stores the household's transfers, each across currencies with its received amount stated, so
 * seeding looks no rate up.
 */
async function seedTransfers(transfers: MemoryTransferRepository) {
  const move = (
    group: string,
    id: string,
    fromAccountId: string,
    toAccountId: string,
    sentAmount: number,
    receivedAmount: number,
    date: string,
  ) => ({
    groupId: group,
    id,
    fromAccountId,
    toAccountId,
    sentAmount,
    receivedAmount,
    memo: ``,
    date,
    allowance: null,
  })
  for (
    const input of [
      move(groupId, t1, yenId, dollarId, 300, 200, `2026-11-01`),
      move(groupId, t2, dollarId, savingsId, 1000, 1000, `2026-11-03`),
      move(groupId, t3, savingsId, yenId, 500, 750, `2026-11-03`),
      move(groupId, t4, dollarId, yenId, 100, 150, `2026-11-05`),
      move(groupId, deletedTransferId, yenId, dollarId, 9, 6, `2026-11-04`),
      move(otherGroupId, otherTransferId, otherAccountId, otherSavingsId, 7, 7, `2026-11-02`),
    ]
  ) await transfers.create(input, OWNER)
  await transfers.delete({ groupId, id: deletedTransferId, expectedVersion: 1 }, OWNER)
}

/**
 * The token API with `notes`, over a household that keeps yen and dollars (its base currency is
 * the default, so at least one account is not in it), a deleted account, a deleted entry, and
 * records of a group its owner belongs to but no token is for. `usage` is the test plan catalog's
 * (`testUsage()`), which only a test file may import. With `billingEnabled` the household has no
 * paid plan.
 */
export async function buildFinanceApp(
  usage: EntitlementGateDependencies[`usage`],
  notes: NotesSetup = NOTES_OFF,
  billingEnabled = false,
) {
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
    account(groupId, savingsId, `Savings`, `USD`, 0),
    account(groupId, deletedAccountId, `Closed`, `EUR`, 0),
    account(otherGroupId, otherAccountId, `Other`, `EUR`, 7),
    account(otherGroupId, otherSavingsId, `Other savings`, `EUR`, 0),
    account(viewerGroupId, viewerAccountId, `Shared`, `EUR`, 9),
  ]
  const categoryList = [
    category(groupId, groceriesId, `Groceries`),
    category(groupId, salaryId, `Salary`, CategoryKind.INCOME),
    category(groupId, homeId, `Home`),
    category(otherGroupId, otherCategoryId, `Other`),
  ]
  const references = new Map(
    accountList.map((a) => [
      a.id,
      { groupId: a.groupId, currency: a.currency, deleted: a.id === deletedAccountId },
    ]),
  )
  const categoryReferences = new Map([
    ...categoryList.map((c) => [c.id, { groupId: c.groupId, kind: c.kind }] as const),
    // Only the viewer's entry is filed under it; the category list is not asked about it.
    [viewerCategoryId, { groupId: viewerGroupId, kind: CategoryKind.EXPENSE }],
  ])
  const recurring = new MemoryRecurringRuleRepository({
    accounts: references,
    categories: categoryReferences,
  })
  const transactions = new MemoryTransactionRepository({
    accounts: references,
    categories: categoryReferences,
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
  await seedEntries(transactions)
  const seeded = transactions.transactions.size
  /** How many entries the test stored, past the household's own. */
  const storedEntries = () => transactions.transactions.size - seeded
  await seedTransfers(transfers)
  const seededTransfers = transfers.transfers.size
  /** How many transfers the test stored, past the household's own. */
  const storedTransfers = () => transfers.transfers.size - seededTransfers

  const cursor = await createTransactionListCursor(COOKIE_SECRET)
  const transferCursor = await createTransferListCursor(COOKIE_SECRET)
  const resources = createTokenApiResources({
    notes,
    filesOn: true,
    noteListCursor: { encode: () => Promise.reject(), decode: () => Promise.reject() },
    activityCursor: { encode: () => Promise.reject(), decode: () => Promise.reject() },
    exportByUser: (_c, next) => next(),
    transactionListCursor: cursor,
    transferListCursor: transferCursor,
  })
  const sessionGate = createSessionGate([], tokenMessagesOf(resources))
  const commands = new CommandBus()
  commands.use(sessionGate)
  useCommandMiddleware(commands, {
    guests: createGuestGate({ isGuest: () => Promise.resolve(false) }),
    idempotency: createIdempotencyMiddleware({ store: new MemoryIdempotencyStore({}) }),
    entitlements: createEntitlementGate({
      billingEnabled,
      planOf: () => Promise.resolve(FREE_PLAN_ID),
      roleOf: groups.roleOf,
      usage,
    }, ENTITLEMENT_NEEDS),
  })
  const writes = { transactions, transfers, groups, now: () => NOW }
  commands.register(TransactionCreateCommand, createTransactionCreateHandler(writes))
  commands.register(
    RecurringRuleCreateCommand,
    createRecurringRuleCreateHandler({ rules: recurring, groups }),
  )
  commands.register(TransferCreateCommand, createTransferCreateHandler(writes))
  const queries = new QueryBus()
  queries.use(sessionGate)
  queries.register(AccountListQuery, createAccountListHandler({ accounts, groups }))
  queries.register(AccountGetQuery, createAccountGetHandler({ accounts, groups }))
  queries.register(CategoryListQuery, createCategoryListHandler({ categories, groups }))
  queries.register(CategoryGetQuery, createCategoryGetHandler({ categories, groups }))
  const entryDependencies = { transactions, groups, now: () => new Date(`2026-11-06T00:00:00Z`) }
  queries.register(TransactionListQuery, createTransactionListHandler(entryDependencies))
  queries.register(TransactionGetQuery, createTransactionGetHandler(entryDependencies))
  queries.register(TransferListQuery, createTransferListHandler(writes))
  queries.register(TransferGetQuery, createTransferGetHandler(writes))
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
    authenticateGrant: () => Promise.resolve(null),
    resourceMetadataUrl: `https://app.example.com/.well-known/oauth-protected-resource/api/v1/mcp`,
    commandBus: commands,
    queryBus: queries,
    limitByIp: limits.failuresByIp,
    limitByToken: limits.byToken,
    auditRefusal: () => Promise.resolve(),
    countCall: () => Promise.resolve(),
    openReads: new OpenReads(),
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
    storedEntries,
    storedTransfers,
    storedRules: () => recurring.rules.size,
    cursor,
    transferCursor,
    transfers,
    memberships,
    rateLookups,
    categoryReferences,
  }
}

/** A page of `GET /entries`, as far as these tests read it. */
export interface EntryPage {
  transactions: { id: string; tagIds: string[] }[]
  nextCursor: string | null
}

/** The ids of one page of the household's entries, and its next cursor. */
export async function entryPage(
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

/** The ids of one page of the household's transfers, and its next cursor. */
export async function transferPage(
  get: (path: string, token?: string) => Response | Promise<Response>,
  query: string,
): Promise<{ ids: string[]; nextCursor: string | null }> {
  const response = await get(`/groups/${groupId}/transfers${query}`)
  expect([query, response.status]).toEqual([query, 200])
  const page = await response.json() as { transfers: { id: string }[]; nextCursor: string | null }
  return { ids: page.transfers.map((t) => t.id), nextCursor: page.nextCursor }
}

/** An expense of `amount` in `currency`, groceries, in `accountId`, with a new id. */
export function expense(accountId: string, amount: number, currency: string, extra = {}) {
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
export function transfer(from: string, to: string, sentAmount: number, extra = {}) {
  return { id: uuidV7(), fromAccountId: from, toAccountId: to, sentAmount, ...extra }
}

export const ENTRIES = `/groups/${groupId}/entries`
export const TRANSFERS = `/groups/${groupId}/transfers`
export const RULES = `/groups/${groupId}/recurring-rules`

/** The `reason` of an error answer, or an empty string. */
export async function reason(response: Response): Promise<string> {
  return (await apiError(response)).reason ?? ``
}

/** The dotted path of every key of `value` that matches `pattern`, at any depth. */
export function keysMatching(value: unknown, pattern: RegExp, at = ``): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => keysMatching(item, pattern, `${at}[${i}]`))
  }
  if (value === null || typeof value !== `object`) return []
  return Object.entries(value).flatMap(([key, inner]) => [
    ...(pattern.test(key) ? [`${at}.${key}`] : []),
    ...keysMatching(inner, pattern, `${at}.${key}`),
  ])
}

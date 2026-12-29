/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import type postgres from "postgres"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { createMemoryOutboxStore, createPromiseLock } from "@spy4x/realtime/outbox"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createIdempotencyMiddleware, PostgresIdempotencyStore } from "@spy4x/server/idempotency"
import { AccountKind } from "@domain/accounts"
import { ApiTokenAccess } from "@domain/api-tokens"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { RecurringRuleCreateCommand } from "@domain/recurring"
import { TransactionCreateCommand, TransactionKind } from "@domain/transactions"
import { mintApiToken } from "@server/api-tokens/api-tokens.ts"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresRecurringRuleRepository } from "@server/recurring/postgres-recurring-rule-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { createTransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import { createEntryQueue, type DraftPayload } from "../../apps/extension/src/entry-queue.ts"
import { useCommandMiddleware } from "../../apps/api/cqrs/command-middleware.ts"
import { createGuestGate } from "../../apps/api/cqrs/guest-gate.ts"
import { createEntitlementGate } from "../../apps/api/cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../../apps/api/cqrs/entitlement-needs.ts"
import { createSessionGate } from "../../apps/api/cqrs/session-gate.ts"
import { tokenMessagesOf } from "../../apps/api/cqrs/token-scope.ts"
import { createRecurringRuleCreateHandler } from "../../apps/api/features/recurring/handlers.ts"
import { createRecurringTokenResource } from "../../apps/api/features/recurring/token-resource.ts"
import { createTransactionCreateHandler } from "../../apps/api/features/transactions/handlers.ts"
import { createTransactionsTokenResource } from "../../apps/api/features/transactions/token-resource.ts"
import { OpenReads } from "../../apps/api/middlewares/open-reads.ts"
import { createTokenApiRoute } from "../../apps/api/routes/token-api.ts"
import { createApiTokens } from "../../apps/api/services/api-tokens.ts"
import { AppDbBase } from "../../apps/api/services/db-base.ts"
import type { APIContext } from "../../apps/api/_types.ts"
import { testUsage } from "../../libs/domain/billing/test-plans.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The Clipper's queue of saved drafts against the real token routes, idempotency store and tables
 * in Postgres: a draft saved offline adds one entry, or one repeating entry. Needs "DB_HOST", "DB_USER", "DB_PASS" and "DB_NAME"
 * (recipe in docs/handoff.md); it fails when they are missing.
 */

const SERVER = `http://app.example.com`
const TOKEN_KEY = `integration-test-only-api-token-key-0123456789`
const COOKIE_SECRET = `integration-test-only-cookie-secret-0123456789`

/** The token routes of the entries and the repeating ones, wired as `cqrs/+init.ts` wires the bus. */
async function buildApp(sql: postgres.Sql) {
  const tokens = createApiTokens({
    db: new AppDbBase({ sql }),
    key: TOKEN_KEY,
    checkPassword: () => Promise.reject(new Error(`this test creates no token through the API`)),
    countPasswordCheck: (_userId, check) => check(),
    mayAuditRefusal: () => Promise.resolve(true),
    logError: (message, error) => {
      throw new Error(`${message}: ${error}`)
    },
  })
  const roleOf = async (groupId: string, userId: number) =>
    (await sql<{ role: number }[]>`
      SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
    `)[0]?.role ?? null
  const resources = [
    createTransactionsTokenResource(await createTransactionListCursor(COOKIE_SECRET)),
    createRecurringTokenResource(),
  ]
  const commands = new CommandBus()
  commands.use(createSessionGate([], tokenMessagesOf(resources)))
  useCommandMiddleware(commands, {
    guests: createGuestGate({ isGuest: () => Promise.resolve(false) }),
    idempotency: createIdempotencyMiddleware({
      store: new PostgresIdempotencyStore(sql),
      onStoreFailure: (error) => {
        throw error
      },
    }),
    entitlements: createEntitlementGate({
      billingEnabled: false,
      planOf: () => Promise.reject(new Error(`billing is off`)),
      roleOf,
      usage: testUsage(),
    }, ENTITLEMENT_NEEDS),
  })
  commands.register(
    TransactionCreateCommand,
    createTransactionCreateHandler({
      transactions: new PostgresTransactionRepository(sql),
      groups: { roleOf },
      now: () => new Date(),
    }),
  )
  commands.register(
    RecurringRuleCreateCommand,
    createRecurringRuleCreateHandler({
      rules: new PostgresRecurringRuleRepository(sql, () => new Date(`2026-03-04`)),
      groups: { roleOf },
    }),
  )
  const passThrough = (_c: unknown, next: () => Promise<void>) => next()
  const app = new Hono<APIContext>().basePath(`/api`)
  app.use(`*`, async (c, next) => (c.set(`requestId`, uuidV7()), await next()))
  app.route(
    `/v1`,
    createTokenApiRoute({
      authenticate: (c, presented) => tokens.authenticate(c, presented),
      authenticateGrant: () => Promise.resolve(null),
      resourceMetadataUrl:
        `https://app.example.com/.well-known/oauth-protected-resource/api/v1/mcp`,
      commandBus: commands,
      queryBus: new QueryBus(),
      limitByIp: passThrough,
      limitByToken: passThrough,
      auditRefusal: (c, tokenId, reason) => tokens.auditRefusal(c, tokenId, reason),
      countCall: () => Promise.resolve(),
      openReads: new OpenReads(),
      reportError: (_c, error) => {
        throw error
      },
    }, resources),
  )
  return app
}

/** An offline Clipper of a new household, whose server's first answer will be lost. */
async function offlineClipper(sql: postgres.Sql) {
  const app = await buildApp(sql)
  const { groupId, editor } = await team(sql)
  const { secret, hash } = await mintApiToken(TOKEN_KEY)
  await new AppDbBase({ sql }).apiTokens.create({
    id: uuidV7(),
    userId: editor,
    groupId,
    name: `Clipper`,
    hash,
    access: ApiTokenAccess.WRITE,
    expiresAt: null,
  })
  const { account } = await new PostgresAccountRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `Main`,
    kind: AccountKind.BANK,
    currency: `EUR`,
    startingBalance: 0,
    allowance: null,
  }, editor)
  const { category } = await new PostgresCategoryRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `Pharmacy`,
    kind: CategoryKind.EXPENSE,
    icon: `utensils` as CategoryIcon,
    color: `#c2410c`,
    parentId: null,
    allowance: null,
  }, editor)
  const statuses: number[] = []
  const network = { online: false, loseAnswer: true }
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await app.request(String(input), init)
    statuses.push(response.status)
    if (network.loseAnswer) {
      network.loseAnswer = false
      throw new TypeError(`Failed to fetch`)
    }
    return response
  }
  const queue = createEntryQueue({ server: SERVER, token: secret, groupId }, {
    store: createMemoryOutboxStore<DraftPayload, { version: number }>(),
    lock: createPromiseLock(),
    canSend: () => network.online,
    fetcher,
  })
  const fields = {
    accountId: account.id,
    categoryId: category.id,
    kind: TransactionKind.EXPENSE,
    amount: 12_50,
    currency: `EUR`,
    date: `2026-03-04`,
    memo: `Pfefferkorn Apotheke`,
  }
  return { queue, network, statuses, fields, groupId }
}

Deno.test(`a Clipper draft saved offline adds one entry when the connection returns`, async () => {
  await withSchema(async (sql) => {
    const { queue, network, statuses, fields, groupId } = await offlineClipper(sql)
    const id = uuidV7()

    // Saved offline; the connection returns and the first answer is lost; sent again.
    const outcome = await queue.save(id, {
      fields,
      value: { ...fields, accountAmount: null, tagIds: [], parts: [] },
    })
    network.online = true
    await queue.flush()
    await queue.flush()

    expect(outcome).toEqual({ kind: `kept`, reason: `offline` })
    expect(statuses).toEqual([201, 201])
    expect(await queue.reload()).toEqual([])
    const rows = await sql<
      { id: string }[]
    >`SELECT id FROM transactions WHERE group_id = ${groupId}`
    expect(rows.map((row) => row.id)).toEqual([id])
  })
})

Deno.test(`a repeating draft whose answer was lost adds one rule and no entry`, async () => {
  await withSchema(async (sql) => {
    const { queue, network, statuses, fields, groupId } = await offlineClipper(sql)
    const { date, ...entry } = fields
    const id = uuidV7()

    await queue.save(id, {
      fields: { ...entry, rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=4`, startDate: date },
      value: { ...fields, accountAmount: null, tagIds: [], parts: [] },
      repeat: { every: `month`, on: true },
    })
    network.online = true
    await queue.flush()
    await queue.flush()

    expect(statuses).toEqual([201, 201])
    expect(await queue.reload()).toEqual([])
    const [stored] = await sql`
      SELECT
        (SELECT array_agg(id::text) FROM recurring_rules WHERE group_id = ${groupId}) AS rules,
        (SELECT count(*)::int FROM transactions WHERE group_id = ${groupId}) AS entries
    `
    expect(stored).toEqual({ rules: [id], entries: 0 })
  })
})

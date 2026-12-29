/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { type LimitKey, type Plan, PlanError } from "@domain/billing"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import {
  ImportCommitCommand,
  ImportCreateCommand,
  ImportError,
  ImportGetQuery,
  ImportMayCreateQuery,
  ImportStatus,
  type ImportSummary,
  importUpload,
} from "@domain/imports"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { limitUsageOf } from "@server/billing/limit-usage.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { importCommitJob, type ImportJobSetup, importReadJob } from "@server/imports/import-jobs.ts"
import { importKinds } from "@server/imports/registry.ts"
import { PostgresRecurringRuleRepository } from "@server/recurring/postgres-recurring-rule-repository.ts"
import { FIREFLY_ROWS, fireflyCsv } from "@server/transactions/history-fixtures.ts"
import { historyImportKind } from "@server/transactions/history-import.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { TEST_FREE_PLAN, testLimits } from "../../libs/domain/billing/test-plans.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { team, withSchema } from "./group-team.ts"
import { actor, handlers, job } from "./import-helpers.ts"

/**
 * A household's plan and its three imports (bank statement, app history, positions), against a real
 * Postgres: which of them is refused before its file is taken, and what a refused save keeps. The
 * rules every kind shares are in `import-plan.integration.test.ts`. Every household here is on the
 * free plan, whose limits each test sets. Needs the same database variables as the other import
 * tests.
 */

const KINDS = importKinds({ on: false })
const FINANCE_LIMITS = [
  `maxAccounts`,
  `maxCategories`,
  `maxTransactions`,
  `maxRecurringRules`,
] as const

/** Billing on, with a free plan that allows `limits` and no cap on anything else. */
function plan(limits: Partial<Record<LimitKey, number>>): ImportJobSetup {
  const free: Plan = {
    ...TEST_FREE_PLAN,
    entitlements: { ...TEST_FREE_PLAN.entitlements, limits: testLimits(null, limits) },
  }
  return { kinds: KINDS, billingEnabled: true, graceDays: 0, plans: [free] }
}

/** Billing on with Pursekin's own catalog, where a household that pays nothing may add nothing. */
const LAPSED: ImportJobSetup = { kinds: KINDS, billingEnabled: true, graceDays: 0 }
const NO_BILLING: ImportJobSetup = { kinds: KINDS, billingEnabled: false, graceDays: 0 }

/** What `run` was refused with: the code, and the plan limit when the plan refused it. */
async function refusalOf(run: () => Promise<unknown>) {
  try {
    await run()
    return null
  } catch (error) {
    if (error instanceof PlanError) return { code: error.code, limit: error.entitlement }
    if (error instanceof ImportError) return { code: error.code }
    throw error
  }
}

/** A household with one account, one category, one entry and one recurring rule. */
async function household(sql: postgres.Sql) {
  const members = await team(sql)
  const { groupId, owner } = members
  const accountId = (await new PostgresAccountRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `Bank`,
    kind: AccountKind.BANK,
    currency: `EUR`,
    startingBalance: 0,
    allowance: null,
  }, owner)).account.id
  const categoryId = (await new PostgresCategoryRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `Groceries`,
    kind: CategoryKind.EXPENSE,
    icon: `utensils` as CategoryIcon,
    color: `#c2410c`,
    parentId: null,
    allowance: null,
  }, owner)).category.id
  const entry = {
    groupId,
    accountId,
    categoryId,
    kind: TransactionKind.EXPENSE,
    amount: 1_000,
    currency: `EUR`,
    memo: `Typed by hand`,
    allowance: null,
  }
  await new PostgresTransactionRepository(sql).create(
    { ...entry, id: uuidV7(), date: `2026-01-02` } as Parameters<
      PostgresTransactionRepository[`create`]
    >[0],
    owner,
  )
  await new PostgresRecurringRuleRepository(sql).create(
    {
      ...entry,
      id: uuidV7(),
      accountAmount: null,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1`,
      startDate: `2027-01-01`,
      endDate: null,
      count: null,
    } as Parameters<PostgresRecurringRuleRepository[`create`]>[0],
    owner,
  )
  return { ...members, options: { accountId, expenseCategoryId: categoryId } }
}

/** What a save writes to, counted in the household. */
async function records(sql: postgres.Sql, groupId: string) {
  const usage = limitUsageOf(sql)
  return {
    accounts: await usage.maxAccounts!(groupId),
    categories: await usage.maxCategories!(groupId),
    transactions: await usage.maxTransactions!(groupId),
  }
}

Deno.test("finance limits: each one counts the household's own records and never another's", async () => {
  await withSchema(async (sql) => {
    const used = await household(sql)
    const empty = await team(sql)
    const usage = limitUsageOf(sql)
    for (const limit of FINANCE_LIMITS) {
      expect([limit, await usage[limit]!(used.groupId)]).toEqual([limit, 1])
      expect([limit, await usage[limit]!(empty.groupId)]).toEqual([limit, 0])
    }
  })
})

Deno.test("finance imports: a household with no room for a transaction is refused before a statement or history file, and never before positions", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, viewer, stranger } = await household(sql)
    const roomy = await team(sql)
    const may = (kind: string, setup: ImportJobSetup, userId = editor, group = groupId) =>
      refusalOf(() =>
        handlers(sql, KINDS, setup).mayCreate(
          new ImportMayCreateQuery({ actor: actor(userId), groupId: group, kind }),
        )
      )
    const reached = { code: `PLAN_LIMIT_REACHED`, limit: `maxTransactions` }
    for (const kind of [`bank-statement`, `app-history`]) {
      expect(await may(kind, plan({ maxTransactions: 1 }))).toEqual(reached)
      expect(await may(kind, LAPSED)).toEqual(reached)
      // Somebody who may not import learns nothing of the plan.
      expect(await may(kind, LAPSED, viewer)).toEqual({ code: `ROLE_INSUFFICIENT` })
      expect(await may(kind, LAPSED, stranger)).toEqual({ code: `GROUP_NOT_FOUND` })
      // Room for one more lets the file in, whatever other households hold.
      expect(await may(kind, plan({ maxTransactions: 2 }))).toBeNull()
      expect(await may(kind, plan({ maxTransactions: 1 }), roomy.editor, roomy.groupId)).toBeNull()
      // The accounts and categories a file needs are known only once it is read.
      expect(await may(kind, plan({ maxAccounts: 1, maxCategories: 1 }))).toBeNull()
      expect(await may(kind, NO_BILLING)).toBeNull()
    }
    expect(await may(`positions`, LAPSED)).toBeNull()
  })
})

for (
  const [name, limit] of [
    [`accounts`, `maxAccounts`],
    [`categories`, `maxCategories`],
    [`transactions`, `maxTransactions`],
  ] as const
) {
  Deno.test(`history import: a save past the plan's ${name} writes nothing, keeps the file, and saves once the plan has room`, async () => {
    await withSchema(async (sql) => {
      const { groupId, editor } = await household(sql)
      const before = await records(sql, groupId)
      const kinds = [historyImportKind]
      const setup = plan({ [limit]: 2 })
      const small = handlers(sql, kinds, setup)
      const created = await small.create(
        new ImportCreateCommand({
          actor: actor(editor),
          groupId,
          kind: `app-history`,
          fileName: `export.csv`,
          file: await importUpload(fireflyCsv(FIREFLY_ROWS)),
          options: { currency: `EUR` },
        }),
      )
      await importReadJob(sql, kinds)(job(created.id))
      const mapping = Object.fromEntries(
        historyImportKind.fields.map((field, index) => [field.key, index]),
      )
      const save = async (at: ImportJobSetup): Promise<ImportSummary> => {
        const api = handlers(sql, kinds, at)
        await api.commit(
          new ImportCommitCommand({ actor: actor(editor), groupId, importId: created.id, mapping }),
        )
        await importCommitJob(sql, at)(job(created.id))
        return await api.get(
          new ImportGetQuery({ actor: actor(editor), groupId, importId: created.id }),
        )
      }

      expect(await save(setup)).toMatchObject({
        status: ImportStatus.READY,
        failure: null,
        savedCount: null,
        refusal: { entitlement: limit, limit: 2, tooMany: true, cleared: false },
        preview: { mapping },
      })
      expect(await records(sql, groupId)).toEqual(before)

      expect(await save(NO_BILLING)).toMatchObject({
        status: ImportStatus.COMMITTED,
        savedCount: 4,
        refusal: null,
      })
    })
  })
}

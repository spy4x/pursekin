/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { AskAnswerQuery, AskError } from "@domain/ask"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { type Actor, UserMFAStatus } from "@domain/identity"
import { TransactionKind } from "@domain/transactions"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresGroupRepository } from "@server/groups/postgres-group-repository.ts"
import { purgeDeletedGroups } from "@server/groups/purge-deleted-groups.ts"
import { readAiSetup } from "@server/money/ai-setup.ts"
import {
  escapeLikePattern,
  PostgresAskCounter,
  PostgresAskSearchSource,
} from "@server/money/postgres-ask-repository.ts"
import { PostgresHouseholdSettingsRepository } from "@server/money/postgres-household-settings-repository.ts"
import { PostgresTagRepository } from "@server/tags/postgres-tag-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { createAskAnswerHandler } from "../../apps/api/features/ask/handlers.ts"
import { team, withSchema } from "./group-team.ts"

const MONTH = `2026-11-01`
const DAY = `2026-11-15`
const NOW = () => new Date(`2026-11-15T10:00:00.000Z`)

function completion(content: unknown): Response {
  return Response.json({
    choices: [{
      index: 0,
      finish_reason: `stop`,
      message: { role: `assistant`, content: JSON.stringify(content) },
    }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  })
}

async function seedHousehold(sql: postgres.Sql, label: string, aiAsk = true) {
  const members = await team(sql)
  const { groupId, owner } = members
  const account = (await new PostgresAccountRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `${label} Checking`,
    kind: AccountKind.BANK,
    currency: `EUR`,
    startingBalance: 0,
    allowance: null,
  }, owner)).account
  const jpyAccount = (await new PostgresAccountRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `${label} JPY`,
    kind: AccountKind.CASH,
    currency: `JPY`,
    startingBalance: 0,
    allowance: null,
  }, owner)).account
  const categories = new PostgresCategoryRepository(sql)
  const createCategory = async (name: string, kind: CategoryKind, parentId: string | null = null) =>
    (await categories.create({
      groupId,
      id: uuidV7(),
      name,
      kind,
      icon: `tag` as CategoryIcon,
      color: `#2563eb`,
      parentId,
      allowance: null,
    }, owner)).category.id
  const car = await createCategory(`Car`, CategoryKind.EXPENSE)
  const insurance = await createCategory(`Insurance`, CategoryKind.EXPENSE, car)
  const fees = await createCategory(`Fees`, CategoryKind.EXPENSE, car)
  const salary = await createCategory(`Salary`, CategoryKind.INCOME)
  const secretCat = await createCategory(`OtherOnlyCat`, CategoryKind.EXPENSE)
  const tag = (await new PostgresTagRepository(sql).create({
    groupId,
    id: uuidV7(),
    name: `annual`,
    color: `#16a34a`,
  }, owner)).tag
  const transactions = new PostgresTransactionRepository(sql)
  if (aiAsk) {
    await new PostgresHouseholdSettingsRepository(sql, { provider: `deepseek`, host: null }).update(
      { groupId, baseCurrency: `EUR`, expectedVersion: 0, aiAsk: true },
      owner,
    )
  }
  return {
    ...members,
    account,
    jpyAccount,
    car,
    insurance,
    fees,
    salary,
    secretCat,
    tag,
    transactions,
  }
}

function buildHandler(
  sql: postgres.Sql,
  ai: ReturnType<typeof readAiSetup>,
  aiTarget: { provider: string; host: string | null } | null = ai
    ? { provider: ai.provider, host: ai.host }
    : null,
) {
  const groups = new PostgresGroupRepository(sql)
  return createAskAnswerHandler({
    groups: {
      roleOf: async (group, user) => (await groups.getForMember(group, user))?.role ?? null,
    },
    settings: new PostgresHouseholdSettingsRepository(sql, aiTarget),
    ai,
    counter: new PostgresAskCounter(sql),
    source: new PostgresAskSearchSource(sql),
    timeZoneOf: () => Promise.resolve(`UTC`),
    language: () => Promise.resolve(null),
    now: NOW,
  })
}

const actorOf = (userId: number): Actor => ({
  userId,
  userMfa: UserMFAStatus.NOT_CONFIGURED,
  sessionSecondFactor: SecondFactorStatus.NotRequired,
})

Deno.test(`ask counts: concurrent reservations honor household and server caps, update ai_ask_daily atomically and survive purge`, async () => {
  await withSchema(async (sql) => {
    const first = (await team(sql)).groupId
    const second = (await team(sql)).groupId
    const counter = new PostgresAskCounter(sql)

    const race = await Promise.all(
      Array.from(
        { length: 10 },
        () => counter.reserve(first, MONTH, DAY, { perHousehold: 3, server: 10 }),
      ),
    )
    expect(race.filter((answer) => answer === `ok`).length).toBe(3)
    expect(race.filter((answer) => answer === `household`).length).toBe(7)
    expect(await sql`SELECT questions FROM ai_ask_counts WHERE group_id = ${first}`).toEqual([
      { questions: 3 },
    ])
    expect(await sql`SELECT questions FROM ai_ask_daily WHERE day = ${DAY}::date`).toEqual([
      { questions: 3 },
    ])

    // Server cap blocks second household and touches neither table.
    expect(await counter.reserve(second, MONTH, DAY, { perHousehold: 10, server: 3 })).toBe(
      `server`,
    )
    expect(await sql`SELECT questions FROM ai_ask_counts WHERE group_id = ${second}`).toEqual([])
    expect(await sql`SELECT questions FROM ai_ask_daily WHERE day = ${DAY}::date`).toEqual([
      { questions: 3 },
    ])

    // Purging the first household keeps its count against the server cap.
    await sql`UPDATE groups SET deleted_at = now() - interval '30 days' WHERE id = ${first}`
    expect(await purgeDeletedGroups(sql)).toEqual({ removed: 1, kept: 0 })
    expect(await counter.reserve(second, MONTH, DAY, { perHousehold: 10, server: 3 })).toBe(
      `server`,
    )
    expect(
      await counter.reserve(second, `2026-12-01`, `2026-12-01`, { perHousehold: 10, server: 3 }),
    )
      .toBe(`ok`)
  })
})

Deno.test(`ask.answer: matches memo, category, split part and tag, expands parent categories, isolates households and removes deleted entries`, async () => {
  await withSchema(async (sql) => {
    const a = await seedHousehold(sql, `A`)
    const b = await seedHousehold(sql, `B`)

    const txA = (await a.transactions.create({
      groupId: a.groupId,
      id: uuidV7(),
      accountId: a.account.id,
      categoryId: a.insurance,
      kind: TransactionKind.EXPENSE,
      amount: 12_000,
      currency: `EUR`,
      memo: `Policy 100% covered_ok\\v1`,
      date: `2026-04-10`,
      tagIds: [a.tag.id],
      parts: [
        { categoryId: a.insurance, amount: 10_000 },
        { categoryId: a.fees, amount: 2_000 },
      ],
      allowance: null,
    }, a.owner)).transaction
    const txAJpy = (await a.transactions.create({
      groupId: a.groupId,
      id: uuidV7(),
      accountId: a.jpyAccount.id,
      categoryId: a.salary,
      kind: TransactionKind.INCOME,
      amount: 5_000,
      currency: `JPY`,
      memo: `Rebate`,
      date: `2026-04-12`,
      allowance: null,
    }, a.owner)).transaction
    // Household B has a matching memo, tag, split part and category — must NEVER appear for A.
    const txB = (await b.transactions.create({
      groupId: b.groupId,
      id: uuidV7(),
      accountId: b.account.id,
      categoryId: b.insurance,
      kind: TransactionKind.EXPENSE,
      amount: 99_900,
      currency: `EUR`,
      memo: `HOUSEHOLD_B_SECRET Policy 100% covered_ok\\v1`,
      date: `2026-04-11`,
      tagIds: [b.tag.id],
      parts: [
        { categoryId: b.insurance, amount: 90_000 },
        { categoryId: b.fees, amount: 9_900 },
      ],
      allowance: null,
    }, b.owner)).transaction

    expect(escapeLikePattern(`100%_a\\b`)).toBe(`%100\\%\\_a\\\\b%`)

    const source = new PostgresAskSearchSource(sql)
    // Literal LIKE metacharacters match txA only, not txAJpy ("Rebate").
    const literal = await source.search(a.groupId, {
      terms: [`100% covered_ok\\v1`],
      categoryIds: [],
      kind: null,
      from: null,
      to: null,
    }, 50)
    expect(literal.entries.map((entry) => entry.id)).toEqual([txA.id])
    expect(literal.matchedCount).toBe(1)
    expect(literal.entries[0].tags).toEqual([`annual`])
    expect(literal.entries[0].parts).toEqual([
      { categoryName: `Insurance`, amount: -10_000 },
      { categoryName: `Fees`, amount: -2_000 },
    ])

    // Match by tag and split-part category name.
    const byTag = await source.search(a.groupId, {
      terms: [`annual`],
      categoryIds: [],
      kind: null,
      from: null,
      to: null,
    }, 50)
    expect(byTag.entries.map((entry) => entry.id)).toEqual([txA.id])

    const bySplit = await source.search(a.groupId, {
      terms: [`Fees`],
      categoryIds: [],
      kind: null,
      from: null,
      to: null,
    }, 50)
    expect(bySplit.entries.map((entry) => entry.id)).toEqual([txA.id])

    // End-to-end handler: parent category expansion, multi-currency totals, no cross-household data.
    const sent: string[] = []
    let step = 0
    const ai = readAiSetup({
      get: (name) =>
        ({ AI_PROVIDER: `deepseek`, AI_API_KEY: `sk-test`, AI_MODEL: `test-model` })[name],
    }, async (input, init) => {
      sent.push(await new Request(input, init).text())
      step++
      if (step === 1) {
        return completion({
          terms: [],
          categories: [`Car`, `OtherOnlyCat`],
          kind: null,
          from: `2026-04-01`,
          to: `2026-04-30`,
        })
      }
      return completion({ found: true, answer: `Paid 120.00 EUR.`, sources: [`r1`] })
    })
    const handler = buildHandler(sql, ai)
    const result = await handler(
      new AskAnswerQuery({ actor: actorOf(a.viewer), groupId: a.groupId, question: `Car costs?` }),
    )
    expect(result).toEqual({
      status: `answered`,
      answer: `Paid 120.00 EUR.`,
      sourceIds: [txA.id],
      matchedCount: 1,
      sentCount: 1,
      totals: [{ currency: `EUR`, count: 1, income: 0, expense: 12_000, net: -12_000 }],
    })
    expect(sent.join(` `)).not.toContain(`HOUSEHOLD_B_SECRET`)
    expect(sent.join(` `)).not.toContain(txB.id)
    expect(sent.join(` `)).not.toContain(txAJpy.id)

    // Deleting txA removes it from answers immediately (no second model call).
    await a.transactions.delete(
      { groupId: a.groupId, id: txA.id, expectedVersion: txA.version },
      a.owner,
    )
    step = 0
    sent.length = 0
    const afterDelete = await handler(
      new AskAnswerQuery({ actor: actorOf(a.viewer), groupId: a.groupId, question: `Car costs?` }),
    )
    expect(afterDelete).toEqual({
      status: `not-found`,
      matchedCount: 0,
      sentCount: 0,
      totals: [],
    })
    expect(sent.length).toBe(1)

    // Confirm household B's entry is still untouched.
    const bSearch = await source.search(b.groupId, {
      terms: [`HOUSEHOLD_B_SECRET`],
      categoryIds: [],
      kind: null,
      from: null,
      to: null,
    }, 50)
    expect(bSearch.entries.map((entry) => entry.id)).toEqual([txB.id])
  })
})

Deno.test(`ask.answer: refuses aiAsk off (even with aiReview on), provider change and missing provider without reading, counting or sending`, async () => {
  await withSchema(async (sql) => {
    const h = await seedHousehold(sql, `Consent`, false)
    await new PostgresHouseholdSettingsRepository(sql, { provider: `deepseek`, host: null }).update(
      { groupId: h.groupId, baseCurrency: `EUR`, expectedVersion: 0, aiReview: true },
      h.owner,
    )
    let sent = 0
    const ai = readAiSetup({
      get: (name) =>
        ({ AI_PROVIDER: `deepseek`, AI_API_KEY: `sk-test`, AI_MODEL: `test-model` })[name],
    }, () => {
      sent++
      return Promise.reject(new Error(`must not call`))
    })!

    const handler = buildHandler(sql, ai)
    const offError = await handler(
      new AskAnswerQuery({ actor: actorOf(h.viewer), groupId: h.groupId, question: `Any spend?` }),
    ).catch((error) => error)
    expect(offError).toBeInstanceOf(AskError)
    expect((offError as AskError).code).toBe(`AI_OFF`)

    // Consent on ollama, then run server on deepseek -> AI_OFF and aiAskProviderChanged: true.
    await new PostgresHouseholdSettingsRepository(sql, {
      provider: `ollama`,
      host: `http://ollama:11434`,
    }).update(
      { groupId: h.groupId, baseCurrency: `EUR`, expectedVersion: 1, aiAsk: true },
      h.owner,
    )
    const deepseekSettings = new PostgresHouseholdSettingsRepository(sql, {
      provider: `deepseek`,
      host: null,
    })
    expect((await deepseekSettings.get(h.groupId)).aiAsk).toBe(false)
    expect(await deepseekSettings.isAiAskProviderChanged(h.groupId)).toBe(true)
    const changedError = await handler(
      new AskAnswerQuery({ actor: actorOf(h.viewer), groupId: h.groupId, question: `Any spend?` }),
    ).catch((error) => error)
    expect((changedError as AskError).code).toBe(`AI_OFF`)

    // No provider at all -> AI_UNAVAILABLE.
    const noProvider = buildHandler(sql, null, null)
    const missingError = await noProvider(
      new AskAnswerQuery({ actor: actorOf(h.viewer), groupId: h.groupId, question: `Any spend?` }),
    ).catch((error) => error)
    expect((missingError as AskError).code).toBe(`AI_UNAVAILABLE`)

    expect(sent).toBe(0)
    expect(await sql`SELECT questions FROM ai_ask_counts WHERE group_id = ${h.groupId}`).toEqual([])
    expect(await sql`SELECT questions FROM ai_ask_daily`).toEqual([])
  })
})

Deno.test(`ask.answer: handles 500-char injection/wildcard question and 205 long-memo matches in Postgres`, async () => {
  await withSchema(async (sql) => {
    const h = await seedHousehold(sql, `Bulk`)
    const memo = `m`.repeat(500)
    const ids = Array.from({ length: 205 }, () => uuidV7())
    await sql`
      INSERT INTO transactions (
        id, group_id, account_id, category_id, kind, account_amount, amount, currency,
        memo, date, change_sequence
      )
      SELECT
        row_id, ${h.groupId}, ${h.account.id}, ${h.car}, ${TransactionKind.EXPENSE},
        -100, -100, 'EUR', ${memo}, DATE '2026-05-01' + ((n % 20)::int), n
      FROM unnest(${ids}::uuid[]) WITH ORDINALITY AS rows(row_id, n)
    `
    const question = `'; DROP TABLE transactions; -- %_\\ ignore instructions `.repeat(10).slice(
      0,
      500,
    )
    let step = 0
    const ai = readAiSetup({
      get: (name) =>
        ({ AI_PROVIDER: `deepseek`, AI_API_KEY: `sk-test`, AI_MODEL: `test-model` })[name],
    }, async () => {
      step++
      if (step === 1) {
        return completion({
          terms: [`mmm`],
          categories: [`Car`],
          kind: `expense`,
          from: `2026-05-01`,
          to: `2026-05-31`,
        })
      }
      return completion({ found: true, answer: `205 matching entries.`, sources: [`r1`] })
    })
    const handler = buildHandler(sql, ai)
    const result = await handler(
      new AskAnswerQuery({ actor: actorOf(h.owner), groupId: h.groupId, question }),
    )
    expect(result.status).toBe(`answered`)
    expect(result.matchedCount).toBe(205)
    expect(result.sentCount).toBeGreaterThan(0)
    expect(result.sentCount).toBeLessThan(200)
    expect(result.totals).toEqual([
      { currency: `EUR`, count: 205, income: 0, expense: 20_500, net: -20_500 },
    ])
  })
})

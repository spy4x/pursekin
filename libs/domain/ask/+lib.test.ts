import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { type } from "arktype"
import { CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import {
  ASK_QUESTION_MAX_LENGTH,
  type AskCategory,
  AskError,
  askPlanSchema,
  buildAskFacts,
  formatAskRecord,
  parseAskRequest,
  planMessages,
  resolveSearchPlan,
} from "./+lib.ts"

const groupId = `7b6d8d6c-1af5-4f04-8ae4-b1ee5d111002`

function errorCode(run: () => unknown): string | null {
  try {
    run()
    return null
  } catch (error) {
    if (error instanceof AskError) return error.code
    throw error
  }
}

describe(`parseAskRequest`, () => {
  it(`trims the question and accepts optional language and 500 characters`, () => {
    const exact = `q`.repeat(ASK_QUESTION_MAX_LENGTH)
    expect(parseAskRequest({ groupId, question: `  ${exact}  `, language: `de` })).toEqual({
      groupId,
      question: exact,
      language: `de`,
    })
  })

  it(`refuses blank, overlong, raw-oversized, bad groupId, unknown language and extra fields`, () => {
    const bad: unknown[] = [
      { groupId, question: `` },
      { groupId, question: `   \t\n  ` },
      { groupId, question: `q`.repeat(ASK_QUESTION_MAX_LENGTH + 1) },
      { groupId, question: ` `.repeat(2_001) },
      { groupId: `not-a-uuid`, question: `coffee?` },
      { groupId, question: `coffee?`, language: `xx` },
      { groupId, question: `coffee?`, userId: 1 },
    ]
    for (const value of bad) {
      expect(errorCode(() => parseAskRequest(value))).toBe(`INVALID_REQUEST`)
    }
  })
})

describe(`askPlanSchema and resolveSearchPlan`, () => {
  const categories: AskCategory[] = [
    { id: `cat-car`, name: `Car`, parentId: null, kind: CategoryKind.EXPENSE },
    { id: `cat-insurance`, name: `Insurance`, parentId: `cat-car`, kind: CategoryKind.EXPENSE },
    { id: `cat-roadside`, name: `Roadside`, parentId: `cat-insurance`, kind: CategoryKind.EXPENSE },
    { id: `cat-salary`, name: `Salary`, parentId: null, kind: CategoryKind.INCOME },
  ]

  it(`validates a bounded plan and rejects malformed plans`, () => {
    const good = {
      terms: [`car`, `auto`],
      categories: [`Car`],
      kind: `expense`,
      from: `2026-01-01`,
      to: `2026-12-31`,
    }
    expect(askPlanSchema(good)).toEqual(good)
    expect(askPlanSchema({ ...good, extra: true })).toBeInstanceOf(type.errors)
    expect(askPlanSchema({ ...good, from: `2026/01/01` })).toBeInstanceOf(type.errors)
    expect(askPlanSchema({ ...good, terms: [``] })).toBeInstanceOf(type.errors)
    expect(askPlanSchema({ ...good, terms: Array.from({ length: 21 }, (_, i) => `t${i}`) }))
      .toBeInstanceOf(type.errors)
  })

  it(`deduplicates terms, scopes categories to household descendants, drops invalid dates and swaps reversed bounds`, () => {
    const resolved = resolveSearchPlan(
      {
        terms: [` Car `, `car`, `AUTO`, `   `],
        categories: [`  car `, `Foreign Household Category`],
        kind: `expense`,
        from: `2026-12-31`,
        to: `2026-01-01`,
      },
      categories,
    )
    expect(resolved).toEqual({
      terms: [`Car`, `AUTO`],
      categoryIds: [`cat-car`, `cat-insurance`, `cat-roadside`],
      kind: TransactionKind.EXPENSE,
      from: `2026-01-01`,
      to: `2026-12-31`,
    })

    const badDates = resolveSearchPlan(
      {
        terms: [],
        categories: [`salary`],
        kind: `income`,
        from: `2026-02-31`,
        to: `2026-13-01`,
      },
      categories,
    )
    expect(badDates).toEqual({
      terms: [],
      categoryIds: [`cat-salary`],
      kind: TransactionKind.INCOME,
      from: null,
      to: null,
    })
  })
})

describe(`planMessages, formatAskRecord and buildAskFacts`, () => {
  it(`passes question, today, language and household categories as JSON user data`, () => {
    const messages = planMessages(
      `What did we pay for car insurance?`,
      `2027-01-02`,
      [{ name: `Car` }, { name: `Insurance` }],
      `fr`,
    )
    expect(messages[0].role).toBe(`system`)
    expect(messages[1].role).toBe(`user`)
    expect(JSON.parse(messages[1].content)).toEqual({
      today: `2027-01-02`,
      language: `fr`,
      question: `What did we pay for car insurance?`,
      categories: [`Car`, `Insurance`],
    })
  })

  it(`formats entries with currency-specific decimals and optional split parts, tags and memo`, () => {
    expect(formatAskRecord({
      id: `tx-1`,
      date: `2026-05-10`,
      kind: TransactionKind.EXPENSE,
      amount: -12_550,
      currency: `EUR`,
      categoryName: `Car`,
      accountName: `Checking`,
      memo: `Annual policy`,
      parts: [
        { categoryName: `Insurance`, amount: -10_000 },
        { categoryName: `Fees`, amount: -2_550 },
      ],
      tags: [`annual`, `vehicle`],
    })).toEqual({
      id: `tx-1`,
      fields: {
        date: `2026-05-10`,
        kind: `expense`,
        amount: `-125.50 EUR`,
        category: `Car`,
        account: `Checking`,
        parts: `Insurance: -100.00 EUR, Fees: -25.50 EUR`,
        tags: `annual, vehicle`,
        memo: `Annual policy`,
      },
    })

    expect(formatAskRecord({
      id: `tx-2`,
      date: `2026-06-01`,
      kind: TransactionKind.INCOME,
      amount: 5_000,
      currency: `JPY`,
      categoryName: `Salary`,
      accountName: `Cash`,
      memo: ``,
      parts: [],
      tags: [],
    })).toEqual({
      id: `tx-2`,
      fields: {
        date: `2026-06-01`,
        kind: `income`,
        amount: `5000 JPY`,
        category: `Salary`,
        account: `Cash`,
      },
    })
  })

  it(`builds server-computed summary facts per currency with language and date`, () => {
    expect(
      buildAskFacts(
        3,
        [
          { currency: `EUR`, count: 2, income: 0, expense: 12_550, net: -12_550 },
          { currency: `JPY`, count: 1, income: 5_000, expense: 0, net: 5_000 },
        ],
        `2027-01-02`,
        `es`,
      ),
    ).toEqual([
      `Today's date: 2027-01-02`,
      `Matching entries in the household ledger: 3`,
      `Total for EUR across all 2 matching entries: income 0.00 EUR, expense 125.50 EUR, net -125.50 EUR`,
      `Total for JPY across all 1 matching entries: income 5000 JPY, expense 0 JPY, net 5000 JPY`,
      `Answer in the language with the code "es".`,
    ])
  })
})

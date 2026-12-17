import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import {
  assertCanReadTransactions,
  assertCanWriteTransactions,
  assertEntryReferences,
  assertPartCategories,
  deriveAmounts,
  entryChange,
  entryDefaults,
  type EntryRateLookup,
  type Ledger,
  LEDGER_MAX_DAYS,
  type LedgerCategory,
  monthWidgetDays,
  monthWidgetResult,
  parsePayeeMemoryExportEntry,
  parseStatementFormatExportEntry,
  parseTransactionExportEntry,
  parseTransactionRequest,
  PAYEE_KEY_MAX_LENGTH,
  payeeMemoryExportProblems,
  STATEMENT_FORMAT_MASKED_SAMPLE_MAX_LENGTH,
  statementFormatExportProblems,
  summarizeLedger,
  summarizeLedgerDays,
  summarizeLedgerMonths,
  TRANSACTION_MEMO_MAX_LENGTH,
  TRANSACTION_PARTS_MAX,
  TRANSACTION_TAG_MAX,
  transactionCreatePayloadSchema,
  TransactionError,
  type TransactionFields,
  TransactionKind,
  transactionLedgerPayloadSchema,
  transactionPartsProblem,
  transactionReferenceProblems,
  transactionUpdatePayloadSchema,
} from "./+lib.ts"

const groupId = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"
const id = "019a5b0e-1af5-7f04-8ae4-b1ee5d113001"
const accountId = "019a5b0e-1af5-7f04-8ae4-b1ee5d112001"
const categoryId = "019a5b0e-1af5-7f04-8ae4-b1ee5d114001"
const base = {
  groupId,
  id,
  accountId,
  categoryId,
  kind: TransactionKind.EXPENSE,
  amount: 1234,
  currency: "USD",
}

function rate(base: string, quote: string, value: string, date = "2026-11-01"): ExchangeRate {
  return { base, quote, rate: value, date, source: "test" }
}

/** A lookup that answers from `table`, keyed `BASE:QUOTE:DATE`, and records every call. */
function lookupFrom(table: Record<string, string>): EntryRateLookup & { calls: string[] } {
  const calls: string[] = []
  const lookup = (base: string, quote: string, date: string) => {
    calls.push(`${base}:${quote}:${date}`)
    const value = table[`${base}:${quote}:${date}`]
    return Promise.resolve(value === undefined ? null : rate(base, quote, value, date))
  }
  return Object.assign(lookup, { calls })
}

/** The code of the error `run` throws, or `undefined` when it does not throw. */
function codeOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (error) {
    return (error as { code?: string }).code
  }
}

/** The code `promise` rejects with, or `undefined` when it resolves. */
async function asyncCodeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise
  } catch (error) {
    return (error as { code?: string }).code
  }
}

const fields = (overrides: Partial<TransactionFields> = {}): TransactionFields => ({
  accountId,
  categoryId,
  kind: TransactionKind.EXPENSE,
  amount: 1000,
  currency: "USD",
  memo: "",
  date: "2026-11-05",
  ...overrides,
})

describe("parsing a transaction request", () => {
  it("keeps a positive whole amount in the smallest unit and trims the memo", () => {
    const parsed = parseTransactionRequest(transactionCreatePayloadSchema, {
      ...base,
      memo: "  Lunch  ",
      date: "2026-11-05",
    })

    expect(parsed).toEqual({ ...base, memo: "Lunch", date: "2026-11-05" })
  })

  it("refuses an amount that is not a whole number above zero (R1, R5)", () => {
    for (const amount of [12.34, 0, -5, "1234", Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, amount }))
        .toThrow("amount")
    }
    for (const accountAmount of [0.5, 0, -1]) {
      expect(() =>
        parseTransactionRequest(transactionCreatePayloadSchema, { ...base, accountAmount })
      ).toThrow("accountAmount")
    }
  })

  it("accepts the largest exact amount and no larger (R3)", () => {
    const amount = Number.MAX_SAFE_INTEGER

    expect(parseTransactionRequest(transactionCreatePayloadSchema, { ...base, amount }).amount)
      .toBe(amount)
  })

  it("refuses fields the server sets: the sign, the conversion flag, the author (R18)", () => {
    for (
      const extra of [{ converted: true }, { createdByUserId: 1 }, { sign: -1 }, { version: 3 }]
    ) {
      expect(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, ...extra }))
        .toThrow("must be removed")
    }
  })

  it("refuses a kind other than expense or income", () => {
    for (const kind of [0, 3, "1"]) {
      expect(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, kind }))
        .toThrow("kind")
    }
  })

  it("takes a calendar date only: no time, no impossible day (R14)", () => {
    for (const date of ["2026-02-30", "2026-11-05T10:00:00Z", "05.11.2026", "2026-13-01"]) {
      expect(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, date }))
        .toThrow("date")
    }
  })

  it("counts a memo in characters, keeps a line break and refuses invisible characters", () => {
    const memo = "💶".repeat(TRANSACTION_MEMO_MAX_LENGTH)

    expect(parseTransactionRequest(transactionCreatePayloadSchema, { ...base, memo }).memo).toBe(
      memo,
    )
    expect(parseTransactionRequest(transactionCreatePayloadSchema, { ...base, memo: "a\nb" }).memo)
      .toBe("a\nb")
    expect(() =>
      parseTransactionRequest(transactionCreatePayloadSchema, { ...base, memo: memo + "💶" })
    ).toThrow("at most")
    for (const bad of ["a\u0000b", "a​b", "a‮b"]) {
      expect(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, memo: bad }))
        .toThrow("control or invisible")
    }
  })

  it("needs the version on an update", () => {
    expect(() => parseTransactionRequest(transactionUpdatePayloadSchema, base)).toThrow("version")
  })

  it("needs the memo and the date on an update, so an edit never falls back to today or no memo", () => {
    const edit = { ...base, memo: "Lunch", date: "2026-11-05", version: 1 }
    const { memo: _memo, ...noMemo } = edit
    const { date: _date, ...noDate } = edit

    expect(parseTransactionRequest(transactionUpdatePayloadSchema, edit).date).toBe("2026-11-05")
    expect(() => parseTransactionRequest(transactionUpdatePayloadSchema, noMemo)).toThrow("memo")
    expect(() => parseTransactionRequest(transactionUpdatePayloadSchema, noDate)).toThrow("date")
  })

  it("takes a listed coin as the currency paid, and refuses a coin that is not listed", () => {
    for (const currency of ["BTC", "ETH"]) {
      expect(
        parseTransactionRequest(transactionCreatePayloadSchema, { ...base, currency }).currency,
      )
        .toBe(currency)
    }
    for (const currency of ["DOGE", "btc"]) {
      expect(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, currency }))
        .toThrow("currency")
    }
  })

  it("takes a ledger period that runs forward and spans at most a leap year", () => {
    const period = (from: string, to: string) =>
      parseTransactionRequest(transactionLedgerPayloadSchema, { groupId, from, to })

    expect(period("2024-01-01", "2024-12-31")).toEqual({
      groupId,
      from: "2024-01-01",
      to: "2024-12-31",
    })
    expect(period("2026-11-05", "2026-11-05").from).toBe("2026-11-05")
    expect(() => period("2026-11-05", "2026-11-04")).toThrow("runs forward")
    expect(() => period("2024-01-01", "2025-01-01")).toThrow(`${LEDGER_MAX_DAYS} days`)
  })
})

describe("the tags of a transaction request", () => {
  const tag = (n: number) => `019a5b0e-1af5-7f04-8ae4-${String(n).padStart(12, "0")}`
  const edit = { ...base, memo: "", date: "2026-11-05", version: 1 }

  it("leaves the tags out when the request names none, so an update keeps them", () => {
    expect(parseTransactionRequest(transactionCreatePayloadSchema, base)).not.toHaveProperty(
      "tagIds",
    )
    expect(parseTransactionRequest(transactionUpdatePayloadSchema, edit)).not.toHaveProperty(
      "tagIds",
    )
  })

  it("keeps an empty list, which clears the tags of an update", () => {
    expect(parseTransactionRequest(transactionUpdatePayloadSchema, { ...edit, tagIds: [] }).tagIds)
      .toEqual([])
  })

  it("collapses a repeated tag id to one", () => {
    const tagIds = [tag(1), tag(2), tag(1)]
    expect(parseTransactionRequest(transactionCreatePayloadSchema, { ...base, tagIds }).tagIds)
      .toEqual([tag(1), tag(2)])
  })

  it(`takes ${TRANSACTION_TAG_MAX} distinct tags, and ${TRANSACTION_TAG_MAX} more when repeated`, () => {
    const tagIds = Array.from({ length: TRANSACTION_TAG_MAX }, (_, n) => tag(n))
    const twice = [...tagIds, ...tagIds]
    expect(
      parseTransactionRequest(transactionCreatePayloadSchema, { ...base, tagIds: twice }).tagIds,
    )
      .toEqual(tagIds)
  })

  it(`refuses ${TRANSACTION_TAG_MAX + 1} distinct tags with a field error, on a create and an update`, () => {
    const tagIds = Array.from({ length: TRANSACTION_TAG_MAX + 1 }, (_, n) => tag(n))
    for (
      const [schema, value] of [
        [transactionCreatePayloadSchema, { ...base, tagIds }],
        [transactionUpdatePayloadSchema, { ...edit, tagIds }],
      ] as const
    ) {
      try {
        parseTransactionRequest(schema, value)
        throw new Error("expected a refusal")
      } catch (error) {
        expect(error).toBeInstanceOf(TransactionError)
        expect((error as TransactionError).code).toBe("INVALID_REQUEST")
        expect((error as TransactionError).fields).toEqual({
          tagIds: { code: "transactionTags", values: { rule: TRANSACTION_TAG_MAX } },
        })
      }
    }
  })

  it("refuses 10,000 distinct tags in the parse, before a repository could read one", () => {
    const tagIds = Array.from({ length: 10_000 }, (_, n) => tag(n))
    expect(
      codeOf(() => parseTransactionRequest(transactionCreatePayloadSchema, { ...base, tagIds })),
    )
      .toBe("INVALID_REQUEST")
  })

  it("refuses a tag id that is not a UUID", () => {
    expect(() =>
      parseTransactionRequest(transactionCreatePayloadSchema, { ...base, tagIds: ["work"] })
    ).toThrow("tagIds")
  })
})

describe("who may read and write entries (R16)", () => {
  it("lets every member read and answers a stranger that the group does not exist", () => {
    for (const role of [GroupRole.VIEWER, GroupRole.EDITOR, GroupRole.ADMIN, GroupRole.OWNER]) {
      expect(() => assertCanReadTransactions(role)).not.toThrow()
    }
    expect(() => assertCanReadTransactions(null)).toThrow("Group not found")
  })

  it("lets an editor and above write, and refuses a viewer", () => {
    for (const role of [GroupRole.EDITOR, GroupRole.ADMIN, GroupRole.OWNER]) {
      expect(() => assertCanWriteTransactions(role)).not.toThrow()
    }
    expect(codeOf(() => assertCanWriteTransactions(GroupRole.VIEWER))).toBe("ROLE_INSUFFICIENT")
    expect(codeOf(() => assertCanWriteTransactions(null))).toBe("GROUP_NOT_FOUND")
  })
})

describe("what an entry points at (R12, R17)", () => {
  const account = { currency: "USD" }
  const expenseCategory = { kind: CategoryKind.EXPENSE }
  const incomeCategory = { kind: CategoryKind.INCOME }

  it("answers an account or a category outside the household as not found", () => {
    expect(
      codeOf(() =>
        assertEntryReferences(TransactionKind.EXPENSE, { account: null, category: expenseCategory })
      ),
    ).toBe("ACCOUNT_NOT_FOUND")
    expect(
      codeOf(() => assertEntryReferences(TransactionKind.EXPENSE, { account, category: null })),
    )
      .toBe("CATEGORY_NOT_FOUND")
  })

  it("refuses an expense in an income category", () => {
    expect(
      codeOf(() =>
        assertEntryReferences(TransactionKind.EXPENSE, { account, category: incomeCategory })
      ),
    ).toBe("CATEGORY_KIND_MISMATCH")
  })

  it("takes an income in an income category, and in an expense category as a refund", () => {
    for (const category of [incomeCategory, expenseCategory]) {
      expect(() => assertEntryReferences(TransactionKind.INCOME, { account, category })).not
        .toThrow()
    }
    expect(() =>
      assertEntryReferences(TransactionKind.EXPENSE, { account, category: expenseCategory })
    ).not.toThrow()
  })
})

describe("the amounts the server stores (R4, R5, R6)", () => {
  const noRates = lookupFrom({})

  it("makes an expense negative and an income positive, whatever the request held (R5)", async () => {
    expect(await deriveAmounts(fields(), "USD", null, noRates)).toEqual({
      accountAmount: -1000,
      amount: -1000,
      converted: false,
    })
    expect(
      await deriveAmounts(fields({ kind: TransactionKind.INCOME }), "USD", null, noRates),
    ).toEqual({ accountAmount: 1000, amount: 1000, converted: false })
  })

  it("refuses a different account amount in the account's own currency", async () => {
    expect(await asyncCodeOf(deriveAmounts(fields({ accountAmount: 999 }), "USD", null, noRates)))
      .toBe("INVALID_REQUEST")
    expect(await deriveAmounts(fields({ accountAmount: 1000 }), "USD", null, noRates))
      .toEqual({ accountAmount: -1000, amount: -1000, converted: false })
  })

  it("keeps both amounts as stated for a manual rate and asks no rate (R4)", async () => {
    const lookup = lookupFrom({})

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, accountAmount: 3321 }),
        "USD",
        null,
        lookup,
      ),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: false })
    expect(lookup.calls).toEqual([])
  })

  it("converts a missing account amount at the rate of the entry's date and marks it (R6)", async () => {
    // 5000 JPY at 0.0066423 USD each is 33.2115 USD, 3321 cents rounded.
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(fields({ currency: "JPY", amount: 5000 }), "USD", null, lookup),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: true })
    expect(lookup.calls).toEqual(["JPY:USD:2026-11-05"])
  })

  it("answers NO_RATE when no rate reaches the entry's date, never a rate of 1 (R8)", async () => {
    expect(await asyncCodeOf(deriveAmounts(fields({ currency: "JPY" }), "USD", null, noRates)))
      .toBe("NO_RATE")
  })

  it("scales a coin by its own 8 decimals when it converts, both ways", async () => {
    // 0.5 BTC (50000000 units) at 60000 USD is 30000.00 USD; 12.34 USD at 0.00002 BTC is
    // 0.0002468 BTC, 24680 units. With 2 decimals for BTC both would be a million times off.
    const lookup = lookupFrom({ "BTC:USD:2026-11-05": "60000", "USD:BTC:2026-11-05": "0.00002" })

    expect(
      await deriveAmounts(fields({ currency: "BTC", amount: 50_000_000 }), "USD", null, lookup),
    ).toEqual({ accountAmount: -3_000_000, amount: -50_000_000, converted: true })
    expect(await deriveAmounts(fields({ amount: 1234 }), "BTC", null, lookup)).toEqual({
      accountAmount: -24_680,
      amount: -1234,
      converted: true,
    })
  })

  it("answers NO_RATE for a coin with no price, and takes it at a manual rate", async () => {
    expect(await asyncCodeOf(deriveAmounts(fields({ currency: "BTC" }), "USD", null, noRates)))
      .toBe("NO_RATE")
    expect(
      await deriveAmounts(
        fields({ currency: "BTC", amount: 50_000_000, accountAmount: 3_000_000 }),
        "USD",
        null,
        noRates,
      ),
    ).toEqual({ accountAmount: -3_000_000, amount: -50_000_000, converted: false })
  })

  it("refuses a conversion that rounds to nothing or that no longer fits", async () => {
    await expect(
      deriveAmounts(
        fields({ currency: "JPY", amount: 1 }),
        "BHD",
        null,
        lookupFrom({ "JPY:BHD:2026-11-05": "0.0001" }),
      ),
    ).rejects.toThrow("rounds to zero")
    await expect(
      deriveAmounts(
        fields({ currency: "EUR", amount: Number.MAX_SAFE_INTEGER }),
        "USD",
        null,
        lookupFrom({ "EUR:USD:2026-11-05": "2" }),
      ),
    ).rejects.toThrow("too large")
  })

  it("keeps the stored account amount on an edit that leaves the money as it was (R4)", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, memo: "new memo" }),
        "USD",
        previous,
        lookup,
      ),
    ).toEqual({ accountAmount: -3300, amount: -5000, converted: false })
    expect(lookup.calls).toEqual([])
  })

  it("converts again when the edit changes the date or the amount", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({
      "JPY:USD:2026-11-04": "0.0066",
      "JPY:USD:2026-11-05": "0.0066423",
    })

    expect(
      (await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, date: "2026-11-04" }),
        "USD",
        previous,
        lookup,
      )).accountAmount,
    ).toBe(-3300)
    expect(
      await deriveAmounts(fields({ currency: "JPY", amount: 6000 }), "USD", previous, lookup),
    ).toEqual({ accountAmount: -3985, amount: -6000, converted: true })
    expect(lookup.calls).toEqual(["JPY:USD:2026-11-04", "JPY:USD:2026-11-05"])
  })
})

describe(`the amounts of an entry the server may not convert (a token's)`, () => {
  it(`still converts a missing account amount when converting is not turned off`, async () => {
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(fields({ currency: `JPY`, amount: 5000 }), `USD`, null, lookup, true),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: true })
    expect(lookup.calls).toEqual([`JPY:USD:2026-11-05`])
  })

  it(`refuses a missing account amount in another currency without asking a rate`, async () => {
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    const error = await deriveAmounts(
      fields({ currency: `JPY`, amount: 5000 }),
      `USD`,
      null,
      lookup,
      false,
    ).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(TransactionError)
    expect((error as TransactionError).code).toBe(`INVALID_REQUEST`)
    expect((error as TransactionError).fields).toEqual({ accountAmount: { code: `required` } })
    expect(lookup.calls).toEqual([])
  })

  it(`keeps a stated account amount, or the amount in the account's currency`, async () => {
    const lookup = lookupFrom({})

    expect(
      await deriveAmounts(
        fields({ currency: `JPY`, amount: 5000, accountAmount: 3321 }),
        `USD`,
        null,
        lookup,
        false,
      ),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: false })
    expect(await deriveAmounts(fields(), `USD`, null, lookup, false))
      .toEqual({ accountAmount: -1000, amount: -1000, converted: false })
    expect(lookup.calls).toEqual([])
  })
})

describe("the ledger summary", () => {
  const food = "019a5b0e-1af5-7f04-8ae4-b1ee5d114001"
  const groceries = "019a5b0e-1af5-7f04-8ae4-b1ee5d114002"
  const rent = "019a5b0e-1af5-7f04-8ae4-b1ee5d114003"
  const salary = "019a5b0e-1af5-7f04-8ae4-b1ee5d114004"
  const categories: LedgerCategory[] = [
    { id: food, kind: CategoryKind.EXPENSE, parentId: null },
    { id: groceries, kind: CategoryKind.EXPENSE, parentId: food },
    { id: rent, kind: CategoryKind.EXPENSE, parentId: null },
    { id: salary, kind: CategoryKind.INCOME, parentId: null },
  ]
  const period = { currency: "EUR", from: "2026-11-01", to: "2026-11-30" }

  it("adds income, spending per category with parents including children, and net (R13)", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: salary, currency: "EUR", date: "2026-11-01", amount: 300000 },
        { categoryId: groceries, currency: "EUR", date: "2026-11-02", amount: -4000 },
        { categoryId: food, currency: "EUR", date: "2026-11-03", amount: -1000 },
        { categoryId: rent, currency: "EUR", date: "2026-11-03", amount: -100000 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger).toEqual({
      ...period,
      income: 300000,
      spending: 105000,
      net: 195000,
      categories: [
        { categoryId: rent, spending: 100000, converted: false },
        { categoryId: food, spending: 5000, converted: false },
        { categoryId: groceries, spending: 4000, converted: false },
      ],
      leftOut: [],
      incomeLeftOut: [],
      spendingLeftOut: [],
      rateDate: null,
      incomeRateDate: null,
      spendingRateDate: null,
      tooLarge: false,
    })
  })

  it("lowers a category's spending by a refund and does not count it as income (R12)", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: groceries, currency: "EUR", date: "2026-11-02", amount: -4000 },
        { categoryId: groceries, currency: "EUR", date: "2026-11-04", amount: 1500 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger.income).toBe(0)
    expect(ledger.spending).toBe(2500)
    expect(ledger.net).toBe(-2500)
    expect(ledger.categories).toEqual([
      { categoryId: food, spending: 2500, converted: false },
      { categoryId: groceries, spending: 2500, converted: false },
    ])
  })

  it("marks a category converted when any of its rows needed a rate, a parent through its child's", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: groceries, currency: "USD", date: "2026-11-02", amount: -1000 },
        { categoryId: food, currency: "EUR", date: "2026-11-02", amount: -500 },
        { categoryId: rent, currency: "EUR", date: "2026-11-03", amount: -100000 },
      ],
      categories,
      period,
      lookupFrom({ "USD:EUR:2026-11-02": "0.9" }),
    )

    expect(ledger.categories).toEqual([
      { categoryId: rent, spending: 100000, converted: false },
      { categoryId: food, spending: 1400, converted: true },
      { categoryId: groceries, spending: 900, converted: true },
    ])
  })

  it("converts each row at its own date's rate, never adding yen to dollars (legacy §4.2)", async () => {
    // 100.00 USD on the 2nd at 0.9 is 90.00 EUR; 10000 JPY on the 3rd at 0.006 is 60.00 EUR.
    const lookup = lookupFrom({
      "USD:EUR:2026-11-02": "0.9",
      "JPY:EUR:2026-11-03": "0.006",
    })
    const ledger = await summarizeLedger(
      [
        { categoryId: rent, currency: "USD", date: "2026-11-02", amount: -10000 },
        { categoryId: rent, currency: "JPY", date: "2026-11-03", amount: -10000 },
      ],
      categories,
      period,
      lookup,
    )

    expect(ledger.spending).toBe(15000)
    expect(lookup.calls.sort()).toEqual(["JPY:EUR:2026-11-03", "USD:EUR:2026-11-02"])
  })

  it("names a currency with no rate and leaves it out, never as 0 (R8)", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: rent, currency: "EUR", date: "2026-11-02", amount: -1000 },
        { categoryId: rent, currency: "THB", date: "2026-11-02", amount: -50000 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger.spending).toBe(1000)
    expect(ledger.leftOut).toEqual(["THB"])
  })

  it("names a rateless currency under the side it affects: income, or spending with refunds", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: salary, currency: "THB", date: "2026-11-02", amount: 50000 },
        { categoryId: rent, currency: "VND", date: "2026-11-02", amount: -50000 },
        { categoryId: groceries, currency: "USD", date: "2026-11-03", amount: 700 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger.incomeLeftOut).toEqual(["THB"])
    expect(ledger.spendingLeftOut).toEqual(["USD", "VND"])
    expect(ledger.leftOut).toEqual(["THB", "USD", "VND"])
  })

  it("names the newest rate date the sums used, and none when nothing was converted (R6)", async () => {
    const lookup: EntryRateLookup = (base, quote, date) =>
      // The rate of the 5th is the newest one there is: a later entry is converted at it.
      Promise.resolve(rate(base, quote, "0.9", date > "2026-11-05" ? "2026-11-05" : date))
    const converted = await summarizeLedger(
      [
        { categoryId: rent, currency: "USD", date: "2026-11-03", amount: -1000 },
        { categoryId: rent, currency: "USD", date: "2026-11-09", amount: -1000 },
        { categoryId: salary, currency: "USD", date: "2026-11-04", amount: 1000 },
      ],
      categories,
      period,
      lookup,
    )
    const plain = await summarizeLedger(
      [{ categoryId: rent, currency: "EUR", date: "2026-11-09", amount: -1000 }],
      categories,
      period,
      lookup,
    )
    const rateless = await summarizeLedger(
      [{ categoryId: rent, currency: "THB", date: "2026-11-09", amount: -1000 }],
      categories,
      period,
      lookupFrom({}),
    )

    expect(converted).toMatchObject({
      rateDate: "2026-11-05",
      incomeRateDate: "2026-11-04",
      spendingRateDate: "2026-11-05",
    })
    expect(plain).toMatchObject({ rateDate: null, incomeRateDate: null, spendingRateDate: null })
    expect(rateless).toMatchObject({ rateDate: null, spendingRateDate: null })
  })

  it("converts a coin row by its 8 decimals, and names a coin with no price", async () => {
    // 0.5 BTC at 55000 EUR is 27500.00 EUR; the ETH row has no price and is left out.
    const ledger = await summarizeLedger(
      [
        { categoryId: rent, currency: "BTC", date: "2026-11-02", amount: -50_000_000 },
        { categoryId: rent, currency: "ETH", date: "2026-11-02", amount: -10_000_000 },
      ],
      categories,
      period,
      lookupFrom({ "BTC:EUR:2026-11-02": "55000" }),
    )

    expect(ledger.spending).toBe(2_750_000)
    expect(ledger.leftOut).toEqual(["ETH"])
  })

  it("reports a sum past the exact range as too large instead of a wrong number", async () => {
    const ledger = await summarizeLedger(
      [
        {
          categoryId: salary,
          currency: "EUR",
          date: "2026-11-01",
          amount: Number.MAX_SAFE_INTEGER,
        },
        {
          categoryId: salary,
          currency: "EUR",
          date: "2026-11-02",
          amount: Number.MAX_SAFE_INTEGER,
        },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger).toMatchObject({ income: null, spending: null, net: null, tooLarge: true })
  })

  it("cuts a run of months into one ledger per month, each as it reads alone, an empty month included", async () => {
    const rows = [
      { categoryId: salary, currency: "EUR", date: "2026-10-31", amount: 1000 },
      { categoryId: rent, currency: "EUR", date: "2026-11-01", amount: -500 },
      { categoryId: groceries, currency: "USD", date: "2027-01-31", amount: -200 },
    ]
    const lookup = lookupFrom({ "USD:EUR:2027-01-31": "0.5" })

    const months = await summarizeLedgerMonths(
      rows,
      categories,
      { currency: "EUR", from: "2026-10-01", to: "2027-01-31" },
      lookup,
    )
    const alone = await Promise.all(
      [["2026-10-01", "2026-10-31"], ["2026-11-01", "2026-11-30"], [
        "2026-12-01",
        "2026-12-31",
      ], ["2027-01-01", "2027-01-31"]].map(([from, to]) =>
        summarizeLedger(
          rows.filter((row) => row.date >= from && row.date <= to),
          categories,
          { currency: "EUR", from, to },
          lookup,
        )
      ),
    )

    expect(months).toEqual(alone)
    expect(months.map((month) => [month.from, month.income, month.spending])).toEqual([
      ["2026-10-01", 1000, 0],
      ["2026-11-01", 0, 500],
      ["2026-12-01", 0, 0],
      ["2027-01-01", 0, 100],
    ])
  })

  it("cuts a run of days into one ledger per day, each as it reads alone, an empty day included", async () => {
    const rows = [
      { categoryId: rent, currency: "EUR", date: "2026-11-29", amount: -500 },
      { categoryId: salary, currency: "EUR", date: "2026-11-29", amount: 1000 },
      { categoryId: groceries, currency: "USD", date: "2026-12-01", amount: -200 },
      { categoryId: food, currency: "THB", date: "2026-12-01", amount: -900 },
    ]
    const lookup = lookupFrom({ "USD:EUR:2026-12-01": "0.5" })

    const days = await summarizeLedgerDays(
      rows,
      categories,
      { currency: "EUR", from: "2026-11-29", to: "2026-12-01" },
      lookup,
    )
    const alone = await Promise.all(
      ["2026-11-29", "2026-11-30", "2026-12-01"].map((day) =>
        summarizeLedger(
          rows.filter((row) => row.date === day),
          categories,
          { currency: "EUR", from: day, to: day },
          lookup,
        )
      ),
    )

    expect(days).toEqual(alone)
    expect(days.map((day) => [day.from, day.to, day.spending, day.spendingLeftOut])).toEqual([
      ["2026-11-29", "2026-11-29", 500, []],
      ["2026-11-30", "2026-11-30", 0, []],
      ["2026-12-01", "2026-12-01", 100, ["THB"]],
    ])
  })
})

/** A day's ledger as the month widget reads it: only its spending side matters. */
function dayLedger(
  date: string,
  spending: number | null,
  extra: Partial<Ledger> = {},
): Ledger {
  return {
    currency: "USD",
    from: date,
    to: date,
    income: 0,
    spending,
    net: spending === null ? null : -spending,
    categories: [],
    leftOut: [],
    incomeLeftOut: [],
    spendingLeftOut: [],
    rateDate: null,
    incomeRateDate: null,
    spendingRateDate: null,
    tooLarge: spending === null,
    ...extra,
  }
}

/** One ledger per day from the first of last month to `today`, each spending `spent(date)`. */
function monthLedgers(today: string, spent: (date: string) => number): Ledger[] {
  const { from } = monthWidgetDays(today)
  const ledgers: Ledger[] = []
  for (let at = Date.parse(`${from}T00:00:00Z`);; at += 86_400_000) {
    const date = new Date(at).toISOString().slice(0, 10)
    ledgers.push(dayLedger(date, spent(date)))
    if (date === today) return ledgers
  }
}

describe("spending so far, this month against last", () => {
  it("reads from the first of last month to today", () => {
    expect(monthWidgetDays("2026-12-08")).toEqual({
      from: "2026-11-01",
      monthStart: "2026-12-01",
      to: "2026-12-08",
    })
    expect(monthWidgetDays("2027-01-01")).toEqual({
      from: "2026-12-01",
      monthStart: "2027-01-01",
      to: "2027-01-01",
    })
  })

  it("runs each month's total day by day and compares with last month on the same day number", () => {
    const ledgers = monthLedgers("2026-12-03", (date) => Number(date.slice(8)) * 100)

    const result = monthWidgetResult(ledgers, {
      currency: "USD",
      today: "2026-12-03",
      previous: true,
    })

    expect(result.days).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"])
    expect(result.current).toEqual([100, 300, 600])
    expect(result.previousDays).toHaveLength(30)
    expect(result.previous?.slice(0, 4)).toEqual([100, 300, 600, 1000])
    expect(result.previous?.at(-1)).toBe(46500)
    expect(result.compare).toEqual({ date: "2026-11-03", amount: 600, wholeMonth: false })
    expect(result.tooLarge).toBe(false)
  })

  it("compares the 31st of March with the whole of February, in a common year and a leap year", () => {
    for (const [today, days] of [["2027-03-31", 28], ["2028-03-31", 29]] as const) {
      const ledgers = monthLedgers(today, () => 100)

      const result = monthWidgetResult(ledgers, { currency: "USD", today, previous: true })

      expect(result.previousDays).toHaveLength(days)
      expect(result.compare).toEqual({
        date: `${today.slice(0, 4)}-02-${days}`,
        amount: days * 100,
        wholeMonth: true,
      })
      expect(result.current.at(-1)).toBe(3100)
    }
  })

  it("compares the 28th of March with the 28th of February, a day and not the whole month", () => {
    const result = monthWidgetResult(monthLedgers("2027-03-28", () => 100), {
      currency: "USD",
      today: "2027-03-28",
      previous: true,
    })

    expect(result.compare).toEqual({ date: "2027-02-28", amount: 2800, wholeMonth: false })
  })

  it("draws no previous month and no comparison for a household that started this month", () => {
    const result = monthWidgetResult(monthLedgers("2026-12-08", () => 100), {
      currency: "USD",
      today: "2026-12-08",
      previous: false,
    })

    expect(result.previous).toBeNull()
    expect(result.compare).toBeNull()
    expect(result.current.at(-1)).toBe(800)
  })

  it("keeps a previous month with no spending as zeros, not as missing", () => {
    const result = monthWidgetResult(
      monthLedgers("2026-12-08", (date) => date >= "2026-12-01" ? 100 : 0),
      { currency: "USD", today: "2026-12-08", previous: true },
    )

    expect(result.previous?.every((value) => value === 0)).toBe(true)
    expect(result.compare).toEqual({ date: "2026-11-08", amount: 0, wholeMonth: false })
  })

  it("draws one point per month's line on the 1st", () => {
    const result = monthWidgetResult(monthLedgers("2027-01-01", () => 100), {
      currency: "USD",
      today: "2027-01-01",
      previous: true,
    })

    expect(result.days).toEqual(["2027-01-01"])
    expect(result.current).toEqual([100])
    expect(result.compare).toEqual({ date: "2026-12-01", amount: 100, wholeMonth: false })
  })

  it("lets a refund bigger than the spending take the running total below zero", () => {
    const result = monthWidgetResult(
      monthLedgers("2026-12-02", (date) => date === "2026-12-01" ? -5000 : 100),
      { currency: "USD", today: "2026-12-02", previous: false },
    )

    expect(result.current).toEqual([-5000, -4900])
  })

  it("names every currency left out and the newest rate date of either month", () => {
    const ledgers = monthLedgers("2026-12-02", () => 100)
    ledgers[3] = dayLedger(ledgers[3].from, 100, {
      spendingLeftOut: ["THB"],
      spendingRateDate: "2026-11-04",
    })
    ledgers.at(-1)!.spendingLeftOut = ["VND", "THB"]

    const result = monthWidgetResult(ledgers, {
      currency: "USD",
      today: "2026-12-02",
      previous: true,
    })

    expect(result.spendingLeftOut).toEqual(["THB", "VND"])
    expect(result.spendingRateDate).toBe("2026-11-04")
    expect(result.converted).toBe(true)
  })

  it("leaves out what last month left out when it draws no last month", () => {
    const ledgers = monthLedgers("2026-12-02", () => 100)
    ledgers[3] = dayLedger(ledgers[3].from, 100, {
      spendingLeftOut: ["THB"],
      spendingRateDate: "2026-11-04",
    })

    const result = monthWidgetResult(ledgers, {
      currency: "USD",
      today: "2026-12-02",
      previous: false,
    })

    expect(result.spendingLeftOut).toEqual([])
    expect(result.converted).toBe(false)
  })

  it("is too large when a day is, or when a running total passes the largest exact number", () => {
    const withDay = monthLedgers("2026-12-02", () => 100)
    withDay[2] = dayLedger(withDay[2].from, null)
    const withSum = monthLedgers(
      "2026-12-02",
      (date) => date >= "2026-12-01" ? Number.MAX_SAFE_INTEGER : 0,
    )

    for (const ledgers of [withDay, withSum]) {
      const result = monthWidgetResult(ledgers, {
        currency: "USD",
        today: "2026-12-02",
        previous: true,
      })

      expect(result).toMatchObject({ tooLarge: true, current: [], previous: null, compare: null })
    }
  })
})

describe("an entry in a household's export file", () => {
  const entry = {
    id,
    accountId,
    categoryId,
    kind: TransactionKind.EXPENSE,
    accountAmount: -1450,
    amount: -1330,
    currency: "EUR",
    converted: true,
    memo: "Lunch",
    date: "2026-11-02",
    createdAt: "2026-11-02T10:00:00.000Z",
    updatedAt: "2026-11-02T10:00:00.000Z",
  }

  it("keeps both signed amounts, the currency and the conversion flag as stored (R4)", () => {
    expect(parseTransactionExportEntry(entry)).toEqual({
      ...entry,
      createdAt: new Date(entry.createdAt),
      updatedAt: new Date(entry.updatedAt),
    })
    const income = { ...entry, kind: TransactionKind.INCOME, accountAmount: 1, amount: 2 }
    expect(parseTransactionExportEntry(income).amount).toBe(2)
  })

  it("refuses amounts whose sign does not follow the kind, and a zero amount (R5)", () => {
    expect(() => parseTransactionExportEntry({ ...entry, amount: 1330 })).toThrow(
      "the amount of an expense must be below zero",
    )
    expect(() => parseTransactionExportEntry({ ...entry, accountAmount: 0 })).toThrow(
      "the account amount of an expense must be below zero",
    )
    expect(() =>
      parseTransactionExportEntry({ ...entry, kind: TransactionKind.INCOME, amount: 1330 })
    ).toThrow("the account amount of an income must be above zero")
  })

  it("refuses an amount past the exact range, a field an entry lacks, a memo a write refuses and an impossible date", () => {
    expect(() => parseTransactionExportEntry({ ...entry, amount: -(2 ** 53) })).toThrow()
    expect(() => parseTransactionExportEntry({ ...entry, version: 3 })).toThrow("does not have")
    expect(() => parseTransactionExportEntry({ ...entry, memo: "a\u200bb" })).toThrow(
      "control or invisible",
    )
    expect(() => parseTransactionExportEntry({ ...entry, date: "2026-02-30" })).toThrow()
  })

  it("keeps the entry's tags by their file ids, and reads a file written before entries had tags", () => {
    const tagIds = ["019a5b0e-1af5-7f04-8ae4-b1ee5d115001"]
    expect(parseTransactionExportEntry({ ...entry, tagIds }).tagIds).toEqual(tagIds)
    expect(parseTransactionExportEntry(entry)).not.toHaveProperty("tagIds")
  })

  it(`refuses an entry with more than ${TRANSACTION_TAG_MAX} tags before the schema reads each one`, () => {
    const tagIds = Array.from({ length: 10_000 }, () => "not a uuid")
    expect(() => parseTransactionExportEntry({ ...entry, tagIds })).toThrow(
      `at most ${TRANSACTION_TAG_MAX} tags`,
    )
  })

  describe("split into parts", () => {
    const other = "019a5b0e-1af5-7f04-8ae4-b1ee5d114002"
    const parts = [
      { categoryId, amount: -1000, accountAmount: -1100 },
      { categoryId: other, amount: -330, accountAmount: -350 },
    ]
    const partsCode = (value: unknown) => {
      try {
        parseTransactionExportEntry({ ...entry, parts: value })
      } catch (error) {
        return (error as TransactionError).fields?.parts?.code
      }
      return null
    }

    it("parses an entry with no parts key as not split", () => {
      expect(parseTransactionExportEntry(entry)).not.toHaveProperty("parts")
    })

    it("parses an empty parts list as not split", () => {
      expect(partsCode([])).toBeNull()
    })

    it("keeps a valid split's parts in order", () => {
      expect(parseTransactionExportEntry({ ...entry, parts }).parts).toEqual(parts)
    })

    it("refuses one part as partsCount", () => {
      expect(partsCode([{ ...parts[0], amount: -1330, accountAmount: -1450 }])).toBe("partsCount")
    })

    it(`refuses more than ${TRANSACTION_PARTS_MAX} parts as partsCount before the schema reads each one`, () => {
      expect(partsCode(Array.from({ length: TRANSACTION_PARTS_MAX + 1 }, () => "x"))).toBe(
        "partsCount",
      )
    })

    it("refuses the same category twice as partsDuplicate", () => {
      expect(partsCode([parts[0], { ...parts[1], categoryId }])).toBe("partsDuplicate")
    })

    it("refuses part amounts that do not add up to the amount as partsSum", () => {
      expect(partsCode([parts[0], { ...parts[1], amount: -300 }])).toBe("partsSum")
    })

    it("refuses part account amounts that do not add up to the account amount as partsSum", () => {
      expect(partsCode([parts[0], { ...parts[1], accountAmount: -340 }])).toBe("partsSum")
    })

    it("refuses a first part that is not the entry's category as partsCategory", () => {
      expect(partsCode([parts[1], parts[0]])).toBe("partsCategory")
    })

    it("refuses a part amount with the wrong sign or zero on parts", () => {
      expect(partsCode([parts[0], { ...parts[1], amount: 330 }])).toBe("sign")
      expect(partsCode([{ ...parts[0], amount: -1330 }, { ...parts[1], amount: 0 }])).toBe("sign")
      expect(partsCode([parts[0], { ...parts[1], accountAmount: 350 }])).toBe("sign")
    })

    it("accepts a part account amount of 0 when the others carry the sum", () => {
      const split = [
        { categoryId, amount: -1000, accountAmount: -1450 },
        { categoryId: other, amount: -330, accountAmount: 0 },
      ]
      expect(parseTransactionExportEntry({ ...entry, parts: split }).parts).toEqual(split)
    })

    it("refuses an extra key in a part", () => {
      expect(() =>
        parseTransactionExportEntry({ ...entry, parts: [{ ...parts[0], x: 1 }, parts[1]] })
      )
        .toThrow("does not have")
    })

    const references = (kinds: Record<string, CategoryKind>) => ({
      account: () => ({ currency: "USD" }),
      category: (fileId: string) => (kinds[fileId] ? { kind: kinds[fileId] } : null),
    })
    const split = { ...entry, parts, categoryId }
    const kinds = {
      [categoryId]: CategoryKind.EXPENSE,
      [other]: CategoryKind.EXPENSE,
    }

    it("reports a part category missing from the file as notFound on parts", () => {
      const { [other]: _, ...without } = kinds
      expect(transactionReferenceProblems([split], references(without))).toMatchObject([
        { index: 0, issue: { code: "notFound", field: "parts" } },
      ])
    })

    it("reports a part category of the wrong kind as kindMismatch on parts", () => {
      expect(
        transactionReferenceProblems(
          [split],
          references({ ...kinds, [other]: CategoryKind.INCOME }),
        ),
      ).toMatchObject([{ index: 0, issue: { code: "kindMismatch", field: "parts" } }])
    })

    it("reports a part account amount that differs from its amount in the account's own currency", () => {
      const own = {
        ...split,
        currency: "USD",
        converted: false,
        amount: -1450,
        accountAmount: -1450,
      }
      own.parts = [
        { categoryId, amount: -1000, accountAmount: -1000 },
        { categoryId: other, amount: -450, accountAmount: -440 },
      ]
      expect(transactionReferenceProblems([own], references(kinds))).toMatchObject([
        { index: 0, issue: { code: "mismatch", field: "parts" } },
      ])
    })

    it("accepts a valid split in another currency than the account's", () => {
      expect(transactionReferenceProblems([split], references(kinds))).toEqual([])
    })
  })
})

describe("where a new entry starts", () => {
  const open = (id: string, isDefault = false) => ({ id, isDefault, archivedAt: null })
  const first = open("a")
  const main = open("b", true)
  const closed = { id: "c", isDefault: false, archivedAt: new Date("2026-11-01") }

  it("follows the person's last entry while its account is open", () => {
    const last = { accountId: "a", categoryId: "x" }

    expect(entryDefaults(last, [main, first])).toEqual({ last, account: first })
  })

  it("starts in the default account when the last entry's account is archived or gone", () => {
    for (const accountId of ["c", "z"]) {
      expect(entryDefaults({ accountId }, [first, main, closed])).toEqual({
        last: null,
        account: main,
      })
    }
  })

  it("starts in the default account, else the first open one, else none, with no last entry", () => {
    expect(entryDefaults(null, [first, main])).toEqual({ last: null, account: main })
    expect(entryDefaults(null, [closed, first])).toEqual({ last: null, account: first })
    expect(entryDefaults(null, [{ ...main, archivedAt: new Date() }, closed])).toEqual({
      last: null,
      account: null,
    })
  })
})

describe("a remembered payee in a household's export file", () => {
  const entry = {
    id: "0190a000-0000-7000-8000-000000000001",
    payeeKey: "coffee bar",
    categoryId: "0190a000-0000-7000-8000-000000000002",
    createdAt: "2026-11-02T10:00:00.000Z",
    updatedAt: "2026-11-02T10:00:00.000Z",
  }

  it("keeps the payee key and the category", () => {
    expect(parsePayeeMemoryExportEntry(entry)).toMatchObject({
      payeeKey: "coffee bar",
      categoryId: entry.categoryId,
    })
  })

  it("refuses an empty or too long key, hidden characters and a field it lacks", () => {
    expect(() => parsePayeeMemoryExportEntry({ ...entry, payeeKey: "" })).toThrow()
    expect(() =>
      parsePayeeMemoryExportEntry({ ...entry, payeeKey: "a".repeat(PAYEE_KEY_MAX_LENGTH + 1) })
    ).toThrow()
    expect(() => parsePayeeMemoryExportEntry({ ...entry, payeeKey: "a​b" })).toThrow(
      "control or invisible",
    )
    expect(() => parsePayeeMemoryExportEntry({ ...entry, userId: 3 })).toThrow("does not have")
  })

  it("names each payee a file remembers twice", () => {
    expect(payeeMemoryExportProblems([entry, { ...entry }, { ...entry, payeeKey: "other" }]))
      .toEqual([{ index: 1, problem: "the payee is remembered twice" }])
  })
})

describe(`a saved statement format in a household's export file`, () => {
  const headerKey = `a`.repeat(64)
  const otherHeaderKey = `b`.repeat(64)
  const profile = {
    id: `0190a000-0000-7000-8000-000000000010`,
    name: `Columns chosen in Pursekin`,
    encoding: `utf-8`,
    delimiter: `,`,
    headerLine: 1,
    date: { column: 0, pattern: `YYYY-MM-DD` },
    amount: { column: 1 },
    numberFormat: { decimal: `.`, group: `` },
    negatives: [`minus`],
    currency: { code: `EUR` },
    fingerprint: { headers: [`date`, `amount`], columns: 2, delimiter: `,` },
  }
  const entry = {
    id: `0190a000-0000-7000-8000-000000000011`,
    headerKey,
    profile,
    learnedByAi: true,
    maskedSample: `Date,Amount\n9999-99-99,-99.99`,
    createdAt: `2026-11-02T10:00:00.000Z`,
    updatedAt: `2026-11-02T10:00:00.000Z`,
  }

  it(`keeps the header key, profile, AI fields and timestamps`, () => {
    const parsed = parseStatementFormatExportEntry(entry)
    expect(parsed).toMatchObject({
      id: entry.id,
      headerKey,
      profile,
      learnedByAi: true,
      maskedSample: entry.maskedSample,
    })
    expect(parsed.createdAt).toBeInstanceOf(Date)
    expect(parsed.updatedAt).toBeInstanceOf(Date)
  })

  it(`accepts a format written without the optional AI fields`, () => {
    const { learnedByAi: _, maskedSample: __, ...minimal } = entry
    expect(parseStatementFormatExportEntry(minimal)).toMatchObject({
      id: entry.id,
      headerKey,
      profile,
    })
  })

  it(`refuses a bad header key, an invalid profile, unstorable characters and extra fields`, () => {
    expect(() => parseStatementFormatExportEntry({ ...entry, headerKey: `abc` })).toThrow()
    expect(() => parseStatementFormatExportEntry({ ...entry, headerKey: `A`.repeat(64) }))
      .toThrow()
    expect(() => parseStatementFormatExportEntry({ ...entry, headerKey: `g`.repeat(64) }))
      .toThrow()
    expect(() => parseStatementFormatExportEntry({ ...entry, profile: {} })).toThrow(
      `the format is not valid`,
    )
    expect(() =>
      parseStatementFormatExportEntry({ ...entry, profile: { ...profile, headerLine: 0 } })
    ).toThrow(`the format is not valid`)
    expect(() =>
      parseStatementFormatExportEntry({
        ...entry,
        profile: { ...profile, name: `Bad\u0000Bank` },
      })
    ).toThrow(`cannot be stored`)
    expect(() =>
      parseStatementFormatExportEntry({
        ...entry,
        maskedSample: `x`.repeat(STATEMENT_FORMAT_MASKED_SAMPLE_MAX_LENGTH + 1),
      })
    ).toThrow()
    expect(() => parseStatementFormatExportEntry({ ...entry, maskedSample: `Date\u0000Amount` }))
      .toThrow(`cannot be stored`)
    expect(() => parseStatementFormatExportEntry({ ...entry, updatedByUserId: 3 })).toThrow(
      `does not have`,
    )
  })

  it(`names each format whose header key repeats`, () => {
    expect(
      statementFormatExportProblems([
        entry,
        { ...entry },
        { ...entry, headerKey: otherHeaderKey },
      ]),
    ).toEqual([{
      index: 1,
      problem: `another saved statement format has the same header`,
      issue: { code: `duplicate`, field: `headerKey` },
    }])
  })
})

describe(`an entry form's change`, () => {
  const currencies: Record<string, string> = { euros: `EUR`, dollars: `USD`, pounds: `GBP` }
  const kinds: Record<string, CategoryKind> = {
    food: CategoryKind.EXPENSE,
    salary: CategoryKind.INCOME,
  }
  const references = {
    accountCurrency: (id: string) => currencies[id],
    categoryKind: (id: string) => kinds[id],
  }
  const income = {
    kind: TransactionKind.INCOME,
    accountId: `euros` as string | null,
    currency: `EUR` as string | null,
    accountAmount: null as number | null,
    categoryId: `salary` as string | null,
    memo: `Pay`,
  }
  const converted: typeof income = { ...income, currency: `USD`, accountAmount: 900 }

  it(`keeps a category that fits the new kind`, () => {
    const current = { ...income, categoryId: `food` }
    expect(entryChange(current, { kind: TransactionKind.EXPENSE }, references).categoryId)
      .toBe(`food`)
  })

  it(`clears a category that does not fit the new kind`, () => {
    expect(entryChange(income, { kind: TransactionKind.EXPENSE }, references).categoryId).toBe(null)
  })

  it(`leaves no category, or one it does not know, as it was on a kind change`, () => {
    for (const categoryId of [null, `gone`]) {
      const current = { ...income, categoryId }
      expect(entryChange(current, { kind: TransactionKind.EXPENSE }, references).categoryId)
        .toBe(categoryId)
    }
  })

  it(`brings the new account's currency when the currency was the old account's`, () => {
    expect(entryChange(income, { accountId: `dollars` }, references).currency).toBe(`USD`)
    const none = { ...income, currency: null }
    expect(entryChange(none, { accountId: `dollars` }, references).currency).toBe(`USD`)
  })

  it(`keeps a currency the person picked over the old account's on an account change`, () => {
    const current = { ...income, currency: `GBP` }
    expect(entryChange(current, { accountId: `dollars` }, references).currency).toBe(`GBP`)
  })

  it(`takes the currency changed together with the account`, () => {
    expect(entryChange(income, { accountId: `dollars`, currency: `GBP` }, references).currency)
      .toBe(`GBP`)
  })

  it(`drops the account amount when the account changes`, () => {
    const changed = entryChange(converted, { accountId: `pounds` }, references)
    expect(changed).toMatchObject({ currency: `USD`, accountAmount: null })
  })

  it(`drops the account amount when the currency becomes the account's`, () => {
    expect(entryChange(converted, { currency: `EUR` }, references).accountAmount).toBe(null)
  })

  it(`keeps the account amount when the currency stays another than the account's`, () => {
    expect(entryChange(converted, { currency: `GBP` }, references).accountAmount).toBe(900)
  })

  it(`drops the account amount when the currency is cleared`, () => {
    expect(entryChange(converted, { currency: null }, references).accountAmount).toBe(null)
  })

  it(`keeps the fields it does not normalize`, () => {
    expect(entryChange(income, { memo: `Bonus` }, references)).toEqual({ ...income, memo: `Bonus` })
  })
})

describe("splitting an entry across categories (#113)", () => {
  const other = "019a5b0e-1af5-7f04-8ae4-b1ee5d114002"
  const third = "019a5b0e-1af5-7f04-8ae4-b1ee5d114003"
  const split = (parts: unknown, amount = 100) => ({ ...base, amount, parts })
  const parts70 = [{ categoryId, amount: 70 }, { categoryId: other, amount: 30 }]

  /** The field error `parts` the parser refuses `value` with, or `undefined` when it passes. */
  function partsErrorOf(value: unknown) {
    try {
      parseTransactionRequest(transactionCreatePayloadSchema, value)
    } catch (error) {
      expect((error as TransactionError).code).toBe("INVALID_REQUEST")
      return (error as TransactionError).fields?.parts
    }
  }

  it(`keeps two parts in the order sent, and takes an empty list as "not split"`, () => {
    expect(parseTransactionRequest(transactionCreatePayloadSchema, split(parts70)).parts)
      .toEqual(parts70)
    expect(partsErrorOf(split([]))).toBeUndefined()
    expect(partsErrorOf(base)).toBeUndefined()
  })

  it(`refuses 1 part and ${TRANSACTION_PARTS_MAX + 1} parts as partsCount`, () => {
    const many = Array.from({ length: TRANSACTION_PARTS_MAX + 1 }, (_, n) => ({
      categoryId: n === 0 ? categoryId : `019a5b0e-1af5-7f04-8ae4-b1ee5d11${5000 + n}`,
      amount: 1,
    }))
    const code = { code: "partsCount", values: { rule: TRANSACTION_PARTS_MAX } }
    expect(partsErrorOf(split([{ categoryId, amount: 100 }]))).toEqual(code)
    expect(partsErrorOf(split(many, many.length))).toEqual(code)
    expect(partsErrorOf(split(many.slice(0, TRANSACTION_PARTS_MAX), TRANSACTION_PARTS_MAX)))
      .toBeUndefined()
  })

  it(`refuses a category twice as partsDuplicate`, () => {
    expect(partsErrorOf(split([{ categoryId, amount: 70 }, { categoryId, amount: 30 }])))
      .toEqual({ code: "partsDuplicate" })
  })

  it(`refuses parts that add up to less or more than the amount as partsSum`, () => {
    for (const second of [29, 31]) {
      expect(
        partsErrorOf(split([{ categoryId, amount: 70 }, { categoryId: other, amount: second }])),
      )
        .toEqual({ code: "partsSum" })
    }
  })

  it(`adds 20 parts of the largest amount without overflow, and refuses them as partsSum`, () => {
    const parts = Array.from({ length: TRANSACTION_PARTS_MAX }, (_, n) => ({
      categoryId: n === 0 ? categoryId : `019a5b0e-1af5-7f04-8ae4-b1ee5d11${5000 + n}`,
      amount: Number.MAX_SAFE_INTEGER,
    }))
    expect(partsErrorOf(split(parts, Number.MAX_SAFE_INTEGER))).toEqual({ code: "partsSum" })
  })

  it(`refuses a first part that is not the entry's category as partsCategory`, () => {
    expect(partsErrorOf(split([{ categoryId: other, amount: 70 }, { categoryId, amount: 30 }])))
      .toEqual({ code: "partsCategory" })
  })

  it(`refuses a part with a sign, a fraction or a field the schema lacks`, () => {
    for (
      const part of [{ categoryId, amount: -70 }, { categoryId, amount: 70.5 }, {
        categoryId,
        amount: 70,
        memo: "x",
      }]
    ) {
      expect(() =>
        parseTransactionRequest(
          transactionCreatePayloadSchema,
          split([part, { categoryId: other, amount: 30 }]),
        )
      ).toThrow(TransactionError)
    }
  })

  it(`answers a part's category outside the household as not found, and one of the wrong kind as a mismatch, on field parts`, () => {
    const kinds = new Map([[categoryId, CategoryKind.EXPENSE], [other, CategoryKind.INCOME]])
    const check = (ids: string[]) => () => assertPartCategories(TransactionKind.EXPENSE, ids, kinds)
    expect(codeOf(check([categoryId, third]))).toBe("CATEGORY_NOT_FOUND")
    expect(codeOf(check([categoryId, other]))).toBe("CATEGORY_KIND_MISMATCH")
    expect(codeOf(check([categoryId]))).toBeUndefined()
    try {
      check([categoryId, other])()
    } catch (error) {
      expect((error as TransactionError).fields).toEqual({ parts: { code: "kindMismatch" } })
    }
  })

  it(`tells a stored split from a new amount or category: transactionPartsProblem`, () => {
    expect(transactionPartsProblem(parts70, 100, categoryId)).toBeNull()
    expect(transactionPartsProblem(parts70, 101, categoryId)).toBe("partsSum")
    expect(transactionPartsProblem(parts70, 100, other)).toBe("partsCategory")
  })
})

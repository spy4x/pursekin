import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import {
  assertCanReadTransactions,
  assertCanWriteTransactions,
  parseTransactionRequest,
  transactionCreatePayloadSchema,
  transactionLedgerPayloadSchema,
  transactionPartsProblem,
  transactionUpdatePayloadSchema,
} from "./schemas.ts"
import { assertPartCategories } from "./fields.ts"
import {
  LEDGER_MAX_DAYS,
  TRANSACTION_MEMO_MAX_LENGTH,
  TRANSACTION_PARTS_MAX,
  TRANSACTION_TAG_MAX,
} from "./limits.ts"
import { TransactionError } from "./errors.ts"
import { TransactionKind } from "./transaction.ts"
import { base, categoryId, codeOf, groupId } from "./test-helpers.ts"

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

  it("accepts null accountAmount on an update to clear an own rate, and refuses it on create", () => {
    const edit = { ...base, memo: "Lunch", date: "2026-11-05", version: 1, accountAmount: null }
    expect(parseTransactionRequest(transactionUpdatePayloadSchema, edit).accountAmount).toBe(null)
    expect(() =>
      parseTransactionRequest(transactionCreatePayloadSchema, { ...base, accountAmount: null })
    ).toThrow("accountAmount")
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

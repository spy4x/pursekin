import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import {
  parsePayeeMemoryExportEntry,
  parseStatementFormatExportEntry,
  parseTransactionExportEntry,
  PAYEE_KEY_MAX_LENGTH,
  payeeMemoryExportProblems,
  STATEMENT_FORMAT_MASKED_SAMPLE_MAX_LENGTH,
  statementFormatExportProblems,
  transactionReferenceProblems,
} from "./export-file.ts"
import { TRANSACTION_PARTS_MAX, TRANSACTION_TAG_MAX } from "./limits.ts"
import { TransactionError } from "./errors.ts"
import { TransactionKind } from "./transaction.ts"
import { accountId, categoryId, id } from "./test-helpers.ts"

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

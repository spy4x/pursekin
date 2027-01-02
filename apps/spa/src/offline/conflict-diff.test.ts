import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { TransactionKind } from "@domain/transactions"
import app from "@i18n/app/en.ts"
import appAr from "@i18n/app/ar.ts"
import type { TransactionItem } from "../state/transactions.ts"
import type { TransferItem } from "../state/transfers.ts"
import type { TransactionPayload } from "./transactions-cache.ts"
import type { TransferPayload } from "./transfers-cache.ts"
import {
  conflictCopyText,
  type ConflictLookups,
  listSeparator,
  transactionDiffs,
  transferCurrencies,
  transferDiffs,
} from "./conflict-diff.ts"

const en = createTranslator({ language: `en`, catalogs: [{ source: app }] })
const ar = createTranslator({ language: `ar`, catalogs: [{ source: app, translation: appAr }] })

const lookups: ConflictLookups = {
  accounts: new Map([
    ["a-eur", { name: "Checking EUR", currency: "EUR" }],
    ["a-usd", { name: "Travel USD", currency: "USD" }],
    ["a-gbp", { name: "Savings GBP", currency: "GBP" }],
  ]),
  categories: new Map([
    ["c-food", "Groceries"],
    ["c-home", "Household"],
  ]),
  tags: new Map([
    ["tag-1", "Shared"],
    ["tag-2", "Trip"],
  ]),
}

const emptyLookups: ConflictLookups = {
  accounts: new Map(),
  categories: new Map(),
  tags: new Map(),
}

function txPayload(overrides: Partial<TransactionPayload> = {}): TransactionPayload {
  return {
    groupId: "g-1",
    accountId: "a-eur",
    categoryId: "c-food",
    kind: TransactionKind.EXPENSE,
    amount: 10000,
    currency: "EUR",
    accountAmount: null,
    memo: "Shop",
    date: "2026-11-12",
    accountCurrency: "EUR",
    tagIds: [],
    parts: [],
    ...overrides,
  }
}

function txServer(overrides: Partial<TransactionItem> = {}): TransactionItem {
  return {
    id: "t-1",
    groupId: "g-1",
    accountId: "a-eur",
    categoryId: "c-food",
    kind: TransactionKind.EXPENSE,
    amount: -10000,
    currency: "EUR",
    accountAmount: -10000,
    converted: false,
    memo: "Shop",
    date: "2026-11-12",
    tagIds: [],
    parts: [],
    version: 2,
    changeSequence: "2",
    createdByUserId: 7,
    updatedByUserId: 8,
    createdAt: "2026-11-12T08:00:00.000Z",
    updatedAt: "2026-11-12T09:00:00.000Z",
    ...overrides,
  }
}

function trPayload(overrides: Partial<TransferPayload> = {}): TransferPayload {
  return {
    groupId: "g-1",
    fromAccountId: "a-eur",
    toAccountId: "a-gbp",
    sentAmount: 5000,
    receivedAmount: null,
    memo: "Move",
    date: "2026-11-12",
    fromCurrency: "EUR",
    toCurrency: "GBP",
    ...overrides,
  }
}

function trServer(overrides: Partial<TransferItem> = {}): TransferItem {
  return {
    id: "x-1",
    groupId: "g-1",
    fromAccountId: "a-eur",
    toAccountId: "a-gbp",
    sentAmount: 5000,
    receivedAmount: 4200,
    converted: true,
    memo: "Move",
    date: "2026-11-12",
    version: 2,
    changeSequence: "2",
    createdByUserId: 7,
    updatedByUserId: 8,
    createdAt: "2026-11-12T08:00:00.000Z",
    updatedAt: "2026-11-12T09:00:00.000Z",
    ...overrides,
  }
}

describe("transactionDiffs", () => {
  it("reports differing account and category with cached names and unknown fallbacks", () => {
    const cached = transactionDiffs(
      en,
      txPayload({ accountId: "a-eur", categoryId: "c-food" }),
      txServer({ accountId: "a-usd", categoryId: "c-home" }),
      lookups,
      "en",
    )
    expect(cached.map((r) => r.field)).toEqual(["account", "category"])
    expect(cached[0].mine).toEqual({ kind: "text", text: "Checking EUR", userText: true })
    expect(cached[0].theirs).toEqual({ kind: "text", text: "Travel USD", userText: true })
    expect(cached[1].mine).toEqual({ kind: "text", text: "Groceries", userText: true })
    expect(cached[1].theirs).toEqual({ kind: "text", text: "Household", userText: true })

    const unknown = transactionDiffs(
      en,
      txPayload({ accountId: "a-missing", categoryId: "c-missing" }),
      txServer({ accountId: "a-usd", categoryId: "c-home" }),
      emptyLookups,
      "en",
    )
    expect(unknown[0].mine).toEqual({ kind: "text", text: "Unknown account", muted: true })
    expect(unknown[1].mine).toEqual({ kind: "text", text: "Unknown category", muted: true })
  })

  it("handles splits: split vs not split, negative server amounts, and legacy undefined parts", () => {
    const splitVsNone = transactionDiffs(
      en,
      txPayload({
        parts: [{ categoryId: "c-food", amount: 6000 }, { categoryId: "c-home", amount: 4000 }],
      }),
      txServer({ parts: [] }),
      lookups,
      "en",
    )
    expect(splitVsNone).toHaveLength(1)
    expect(splitVsNone[0].field).toBe("split")
    expect(splitVsNone[0].minePlain).toBe("Groceries €60.00, Household €40.00")
    expect(splitVsNone[0].theirs).toEqual({ kind: "text", text: "Not split", muted: true })

    const negServer = transactionDiffs(
      en,
      txPayload({ parts: [{ categoryId: "c-food", amount: 5000 }] }),
      txServer({ parts: [{ categoryId: "c-food", amount: -6000, accountAmount: -6000 }] }),
      lookups,
      "en",
    )
    expect(negServer[0].theirs).toEqual({
      kind: "split",
      parts: [{ category: "Groceries", unknownCategory: false, amount: "€60.00" }],
    })

    const sameAbs = transactionDiffs(
      en,
      txPayload({ parts: [{ categoryId: "c-food", amount: 10000 }] }),
      txServer({ parts: [{ categoryId: "c-food", amount: -10000, accountAmount: -10000 }] }),
      lookups,
      "en",
    )
    expect(sameAbs).toEqual([])

    const legacy = transactionDiffs(
      en,
      txPayload({ parts: undefined }),
      txServer({ parts: [{ categoryId: "c-food", amount: -10000, accountAmount: -10000 }] }),
      lookups,
      "en",
    )
    expect(legacy).toEqual([])
  })

  it("handles tags: order-insensitive equality, unknown tag count, and legacy undefined tagIds", () => {
    const equalSets = transactionDiffs(
      en,
      txPayload({ tagIds: ["tag-2", "tag-1", "tag-2"] }),
      txServer({ tagIds: ["tag-1", "tag-2"] }),
      lookups,
      "en",
    )
    expect(equalSets).toEqual([])

    const changed = transactionDiffs(
      en,
      txPayload({ tagIds: ["tag-1", "missing-a", "missing-b"] }),
      txServer({ tagIds: [] }),
      lookups,
      "en",
    )
    expect(changed).toHaveLength(1)
    expect(changed[0].mine).toEqual({
      kind: "tags",
      names: ["Shared"],
      unknownCount: 2,
    })
    expect(changed[0].minePlain).toBe("Shared, 2 unknown tags")
    expect(changed[0].theirs).toEqual({ kind: "text", text: "No tags", muted: true })

    const legacy = transactionDiffs(
      en,
      txPayload({ tagIds: undefined }),
      txServer({ tagIds: ["tag-1"] }),
      lookups,
      "en",
    )
    expect(legacy).toEqual([])
  })

  it("reports kind differences and returns empty when only date, amount, or memo differs", () => {
    const kindDiff = transactionDiffs(
      en,
      txPayload({ kind: TransactionKind.EXPENSE }),
      txServer({ kind: TransactionKind.INCOME }),
      lookups,
      "en",
    )
    expect(kindDiff).toHaveLength(1)
    expect(kindDiff[0].field).toBe("kind")
    expect(kindDiff[0].minePlain).toBe("Expense")
    expect(kindDiff[0].theirs).toEqual({ kind: "text", text: "Income" })

    const noDiff = transactionDiffs(
      en,
      txPayload({ memo: "A", amount: 100, date: "2026-11-01" }),
      txServer({ memo: "B", amount: -200, date: "2026-11-02" }),
      lookups,
      "en",
    )
    expect(noDiff).toEqual([])
  })
})

describe("transferCurrencies and transferDiffs", () => {
  it("resolves server currencies from cache and returns empty when moved to an unknown account", () => {
    const known = transferCurrencies(
      trPayload({ fromAccountId: "a-eur", toAccountId: "a-gbp" }),
      trServer({ fromAccountId: "a-usd", toAccountId: "a-eur" }),
      lookups,
    )
    expect(known).toEqual({ mineFrom: "EUR", mineTo: "GBP", theirsFrom: "USD", theirsTo: "EUR" })

    const unknown = transferCurrencies(
      trPayload({ fromAccountId: "a-eur", toAccountId: "a-gbp" }),
      trServer({ fromAccountId: "a-missing", toAccountId: "a-missing-2" }),
      lookups,
    )
    expect(unknown).toEqual({ mineFrom: "EUR", mineTo: "GBP", theirsFrom: "", theirsTo: "" })
  })

  it("skips received on plain same-currency transfers and identical auto-converted transfers", () => {
    const sameCurrency = transferDiffs(
      en,
      trPayload({
        fromAccountId: "a-eur",
        toAccountId: "a-eur",
        fromCurrency: "EUR",
        toCurrency: "EUR",
        sentAmount: 5000,
        receivedAmount: null,
        memo: "Mine",
      }),
      trServer({
        fromAccountId: "a-eur",
        toAccountId: "a-eur",
        sentAmount: 7000,
        receivedAmount: 7000,
        converted: false,
        memo: "Theirs",
      }),
      lookups,
      "en",
    )
    expect(sameCurrency).toEqual([])

    const sameAutoConverted = transferDiffs(
      en,
      trPayload({ memo: "Mine" }),
      trServer({ memo: "Theirs", converted: true }),
      lookups,
      "en",
    )
    expect(sameAutoConverted).toEqual([])
  })

  it("shows received when auto-converted transfer changed or explicit received amounts differ", () => {
    const autoChanged = transferDiffs(
      en,
      trPayload({ sentAmount: 6000, receivedAmount: null }),
      trServer({ sentAmount: 5000, receivedAmount: 4200, converted: true }),
      lookups,
      "en",
    )
    expect(autoChanged).toHaveLength(1)
    expect(autoChanged[0].field).toBe("received")
    expect(autoChanged[0].mine).toEqual({
      kind: "text",
      text: "Converted at the day's rate",
      muted: true,
    })
    expect(autoChanged[0].theirs).toEqual({ kind: "money", text: "£42.00" })

    const explicitDiff = transferDiffs(
      en,
      trPayload({ receivedAmount: 4300 }),
      trServer({ receivedAmount: 4200, converted: false }),
      lookups,
      "en",
    )
    expect(explicitDiff[0].mine).toEqual({ kind: "money", text: "£43.00" })
    expect(explicitDiff[0].theirs).toEqual({ kind: "money", text: "£42.00" })

    const unknownToCurrency = transferDiffs(
      en,
      trPayload({ receivedAmount: 4300 }),
      trServer({ toAccountId: "a-missing", receivedAmount: 4200, converted: false }),
      lookups,
      "en",
    )
    const received = unknownToCurrency.find((r) => r.field === "received")
    expect(received?.theirs).toEqual({ kind: "text", text: "Unknown currency", muted: true })
  })
})

describe("conflictCopyText and listSeparator", () => {
  it("appends plain-text diff lines without bidi marks and uses Arabic comma for ar", () => {
    const diffs = transactionDiffs(
      en,
      txPayload({ accountId: "a-eur", tagIds: ["tag-1", "tag-2"] }),
      txServer({ accountId: "a-usd", tagIds: [] }),
      lookups,
      "en",
    )
    const text = conflictCopyText("2026-11-12 · €100.00 · Shop", diffs)
    expect(text).toBe(
      "2026-11-12 · €100.00 · Shop\nAccount: Checking EUR\nTags: Shared, Trip",
    )
    expect(text).not.toMatch(/[\u2068\u2069\u200e\u200f]/)
    expect(conflictCopyText("Only line", [])).toBe("Only line")

    expect(listSeparator("ar")).toBe("، ")
    expect(listSeparator("en")).toBe(", ")
    const arDiffs = transactionDiffs(
      ar,
      txPayload({ tagIds: ["tag-1", "tag-2"] }),
      txServer({ tagIds: [] }),
      lookups,
      "ar",
    )
    expect(arDiffs[0].minePlain).toBe("Shared، Trip")
  })
})

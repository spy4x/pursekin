import type { Translator } from "@spy4x/platform/universal/i18n"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import { amountDecimals } from "@domain/money"
import { TransactionKind } from "@domain/transactions"
import type { TransactionItem } from "../state/transactions.ts"
import type { TransferItem } from "../state/transfers.ts"
import type { TransactionPayload } from "./transactions-cache.ts"
import type { TransferPayload } from "./transfers-cache.ts"

/** Device-cached names and currencies used to describe offline conflict diffs. */
export interface ConflictLookups {
  accounts: ReadonlyMap<string, { name: string; currency: string }>
  categories: ReadonlyMap<string, string>
  tags: ReadonlyMap<string, string>
}

export type ConflictDiffField =
  | "account"
  | "category"
  | "split"
  | "tags"
  | "kind"
  | "from"
  | "to"
  | "received"

export type ConflictDiffValue =
  | { kind: "text"; text: string; muted?: boolean; userText?: boolean }
  | { kind: "money"; text: string }
  | { kind: "split"; parts: { category: string; unknownCategory?: boolean; amount: string }[] }
  | { kind: "tags"; names: string[]; unknownCount: number }

export interface ConflictDiffRow {
  field: ConflictDiffField
  label: string
  mine: ConflictDiffValue
  theirs: ConflictDiffValue
  /** Unmarked plain text for the "Copy my text" clipboard output. */
  minePlain: string
}

export function listSeparator(locale: string): string {
  return locale.startsWith("ar") ? "، " : ", "
}

function moneyText(amount: number, currency: string, locale: string): string {
  return formatMoney(Math.abs(amount), currency, locale, { decimals: amountDecimals(currency) })
}

function accountValue(
  t: Translator<string>,
  id: string,
  lookups: ConflictLookups,
): ConflictDiffValue & { kind: "text" } {
  const account = lookups.accounts.get(id)
  return account
    ? { kind: "text", text: account.name, userText: true }
    : { kind: "text", text: t.t(`OfflineStatus.unknownAccount`), muted: true }
}

function categoryValue(
  t: Translator<string>,
  id: string,
  lookups: ConflictLookups,
): ConflictDiffValue & { kind: "text" } {
  const name = lookups.categories.get(id)
  return name
    ? { kind: "text", text: name, userText: true }
    : { kind: "text", text: t.t(`OfflineStatus.unknownCategory`), muted: true }
}

function kindValue(
  t: Translator<string>,
  kind: TransactionKind,
): ConflictDiffValue & { kind: "text" } {
  return {
    kind: "text",
    text: kind === TransactionKind.INCOME
      ? t.t(`TransactionEditor.income`)
      : t.t(`TransactionEditor.expense`),
  }
}

function splitValue(
  t: Translator<string>,
  parts: readonly { categoryId: string; amount: number }[],
  currency: string,
  lookups: ConflictLookups,
  locale: string,
): { value: ConflictDiffValue; plain: string } {
  if (parts.length === 0) {
    const text = t.t(`OfflineStatus.notSplit`)
    return { value: { kind: "text", text, muted: true }, plain: text }
  }
  const formatted = parts.map((part) => {
    const category = lookups.categories.get(part.categoryId)
    return {
      category: category ?? t.t(`OfflineStatus.unknownCategory`),
      unknownCategory: category === undefined,
      amount: moneyText(part.amount, currency, locale),
    }
  })
  const plain = formatted
    .map((part) => `${part.category} ${part.amount}`)
    .join(listSeparator(locale))
  return { value: { kind: "split", parts: formatted }, plain }
}

function tagsValue(
  t: Translator<string>,
  tagIds: readonly string[],
  lookups: ConflictLookups,
  locale: string,
): { value: ConflictDiffValue; plain: string } {
  const unique = [...new Set(tagIds)]
  if (unique.length === 0) {
    const text = t.t(`OfflineStatus.noTags`)
    return { value: { kind: "text", text, muted: true }, plain: text }
  }
  const names: string[] = []
  let unknownCount = 0
  for (const id of unique) {
    const name = lookups.tags.get(id)
    if (name !== undefined) names.push(name)
    else unknownCount++
  }
  const plainParts = [...names]
  if (unknownCount > 0) {
    plainParts.push(t.t(`OfflineStatus.unknownTags`, { count: unknownCount }))
  }
  return {
    value: { kind: "tags", names, unknownCount },
    plain: plainParts.join(listSeparator(locale)),
  }
}

function sameParts(
  a: readonly { categoryId: string; amount: number }[],
  b: readonly { categoryId: string; amount: number }[],
): boolean {
  if (a.length !== b.length) return false
  return a.every((part, i) => part.categoryId === b[i].categoryId && part.amount === b[i].amount)
}

function sameTagSet(a: readonly string[], b: readonly string[]): boolean {
  const setA = new Set(a)
  const setB = new Set(b)
  if (setA.size !== setB.size) return false
  for (const id of setA) if (!setB.has(id)) return false
  return true
}

/**
 * Returns one row for each transaction field (beyond date, amount, and memo) that differs between
 * the queued edit and the server's version. Legacy edits that omit `parts` or `tagIds` leave those
 * fields unchanged and are skipped.
 */
export function transactionDiffs(
  t: Translator<string>,
  payload: TransactionPayload,
  server: TransactionItem,
  lookups: ConflictLookups,
  locale: string,
): ConflictDiffRow[] {
  const rows: ConflictDiffRow[] = []
  if (payload.accountId !== server.accountId) {
    const mine = accountValue(t, payload.accountId, lookups)
    rows.push({
      field: "account",
      label: t.t(`Transactions.account`),
      mine,
      theirs: accountValue(t, server.accountId, lookups),
      minePlain: mine.text,
    })
  }
  if (payload.categoryId !== server.categoryId) {
    const mine = categoryValue(t, payload.categoryId, lookups)
    rows.push({
      field: "category",
      label: t.t(`Transactions.category`),
      mine,
      theirs: categoryValue(t, server.categoryId, lookups),
      minePlain: mine.text,
    })
  }
  if (payload.parts !== undefined) {
    const mineParts = payload.parts.map((p) => ({
      categoryId: p.categoryId,
      amount: Math.abs(p.amount),
    }))
    const theirsParts = (server.parts ?? []).map((p) => ({
      categoryId: p.categoryId,
      amount: Math.abs(p.amount),
    }))
    if (!sameParts(mineParts, theirsParts)) {
      const mine = splitValue(t, mineParts, payload.currency, lookups, locale)
      const theirs = splitValue(t, theirsParts, server.currency, lookups, locale)
      rows.push({
        field: "split",
        label: t.t(`TransactionEditor.split`),
        mine: mine.value,
        theirs: theirs.value,
        minePlain: mine.plain,
      })
    }
  }
  if (payload.tagIds !== undefined && !sameTagSet(payload.tagIds, server.tagIds)) {
    const mine = tagsValue(t, payload.tagIds, lookups, locale)
    const theirs = tagsValue(t, server.tagIds, lookups, locale)
    rows.push({
      field: "tags",
      label: t.t(`TagParts.list`),
      mine: mine.value,
      theirs: theirs.value,
      minePlain: mine.plain,
    })
  }
  if (payload.kind !== server.kind) {
    const mine = kindValue(t, payload.kind)
    rows.push({
      field: "kind",
      label: t.t(`Transactions.kind`),
      mine,
      theirs: kindValue(t, server.kind),
      minePlain: mine.text,
    })
  }
  return rows
}

/**
 * Resolves the "from" and "to" currencies for both sides of a transfer conflict. When the server
 * moved a transfer to an account that is not in the device cache, its currency is `""` rather than
 * reusing the queued write's currency.
 */
export function transferCurrencies(
  payload: TransferPayload,
  server: TransferItem,
  lookups: ConflictLookups,
): { mineFrom: string; mineTo: string; theirsFrom: string; theirsTo: string } {
  return {
    mineFrom: lookups.accounts.get(payload.fromAccountId)?.currency ?? payload.fromCurrency,
    mineTo: lookups.accounts.get(payload.toAccountId)?.currency ?? payload.toCurrency,
    theirsFrom: lookups.accounts.get(server.fromAccountId)?.currency ??
      (server.fromAccountId === payload.fromAccountId ? payload.fromCurrency : ""),
    theirsTo: lookups.accounts.get(server.toAccountId)?.currency ??
      (server.toAccountId === payload.toAccountId ? payload.toCurrency : ""),
  }
}

function receivedValue(
  t: Translator<string>,
  amount: number,
  currency: string,
  locale: string,
): { value: ConflictDiffValue; plain: string } {
  if (!currency) {
    const text = t.t(`OfflineStatus.unknownCurrency`)
    return { value: { kind: "text", text, muted: true }, plain: text }
  }
  const text = moneyText(amount, currency, locale)
  return { value: { kind: "money", text }, plain: text }
}

/**
 * Returns one row for each transfer field (beyond date, sent amount, and memo) that differs
 * between the queued edit and the server's version.
 */
export function transferDiffs(
  t: Translator<string>,
  payload: TransferPayload,
  server: TransferItem,
  lookups: ConflictLookups,
  locale: string,
): ConflictDiffRow[] {
  const rows: ConflictDiffRow[] = []
  const { mineFrom, mineTo, theirsFrom, theirsTo } = transferCurrencies(payload, server, lookups)
  if (payload.fromAccountId !== server.fromAccountId) {
    const mine = accountValue(t, payload.fromAccountId, lookups)
    rows.push({
      field: "from",
      label: t.t(`TransferEditor.from`),
      mine,
      theirs: accountValue(t, server.fromAccountId, lookups),
      minePlain: mine.text,
    })
  }
  if (payload.toAccountId !== server.toAccountId) {
    const mine = accountValue(t, payload.toAccountId, lookups)
    rows.push({
      field: "to",
      label: t.t(`TransferEditor.to`),
      mine,
      theirs: accountValue(t, server.toAccountId, lookups),
      minePlain: mine.text,
    })
  }
  const mineSameCurrency = Boolean(mineFrom && mineTo && mineFrom === mineTo)
  const theirsSameCurrency = Boolean(theirsFrom && theirsTo && theirsFrom === theirsTo)
  const mineEffectiveReceived = payload.receivedAmount ??
    (mineSameCurrency ? payload.sentAmount : null)
  const bothPlainSameCurrency = mineSameCurrency && theirsSameCurrency &&
    mineEffectiveReceived === payload.sentAmount && server.receivedAmount === server.sentAmount &&
    mineTo === theirsTo
  if (!bothPlainSameCurrency) {
    if (mineEffectiveReceived === null) {
      const sameAutoConverted = server.converted &&
        payload.fromAccountId === server.fromAccountId &&
        payload.toAccountId === server.toAccountId &&
        payload.sentAmount === server.sentAmount &&
        payload.date === server.date
      if (!sameAutoConverted) {
        const mineText = t.t(`OfflineStatus.convertedAtRate`)
        rows.push({
          field: "received",
          label: t.t(`TransferSpreadsheet.receivedAmount`),
          mine: { kind: "text", text: mineText, muted: true },
          theirs: receivedValue(t, server.receivedAmount, theirsTo, locale).value,
          minePlain: mineText,
        })
      }
    } else if (mineEffectiveReceived !== server.receivedAmount || mineTo !== theirsTo) {
      const mine = receivedValue(t, mineEffectiveReceived, mineTo, locale)
      rows.push({
        field: "received",
        label: t.t(`TransferSpreadsheet.receivedAmount`),
        mine: mine.value,
        theirs: receivedValue(t, server.receivedAmount, theirsTo, locale).value,
        minePlain: mine.plain,
      })
    }
  }
  return rows
}

/** Builds the unmarked plain-text clipboard value for a conflict's "Copy my text" button. */
export function conflictCopyText(mine: string, diffs: readonly ConflictDiffRow[]): string {
  if (diffs.length === 0) return mine
  return [mine, ...diffs.map((row) => `${row.label}: ${row.minePlain}`)].join("\n")
}

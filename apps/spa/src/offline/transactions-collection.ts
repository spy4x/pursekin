import {
  classifyByCode,
  type Collection,
  type CollectionDefinition,
} from "@spy4x/realtime/collections"
import type { OutboxStore, SendFailure } from "@spy4x/realtime/outbox"
import { knownAmounts, TRANSACTION_TAG_MAX, TransactionKind } from "@domain/transactions"
import type { TransactionItem, TransactionsDependencies } from "../state/transactions.ts"
import {
  type TransactionEntry,
  type TransactionPayload,
  type TransactionsCache,
  transactionsQueueDatabase,
} from "./transactions-cache.ts"
import { aggregateCollection, aggregateOps } from "./aggregate-collection.ts"
import { type DeviceCopy, pullOrKeep, withHiddenTags } from "./device-copy.ts"
import { TAGS_COLLECTION } from "./tags-collection.ts"

/**
 * The entries adapter: what is the entries' own about being offline-writable (ADR 003, level 3),
 * as `notes-collection.ts` is for notes. The accounts and categories an entry names are level 2:
 * they are never queued, so only the tags an entry names hold it back. A queued entry whose account or
 * category is gone by the time it is sent is the library's ordinary refusal, kept as a conflict
 * with its own reason ({@link goneReference}) so the list can offer another account or category.
 */

/** The collection's name in the queue. */
export const TRANSACTIONS_COLLECTION = "transactions"

/** The entries as a collection: an entry is the entity and the row, what was typed the payload. */
export type TransactionsCollection = Collection<
  TransactionPayload,
  TransactionItem,
  TransactionItem
>

/** What {@link transactionsCollection} is built from. */
export interface TransactionsCollectionOptions {
  /** The queue's owner: the database is named for them, and a queued entry is shown as theirs. */
  userId: number
  /** The device's copy of the entries, kept in step with the server's answers. */
  cache: TransactionsCache
  /** A queue to use instead of IndexedDB: the tests, which have none. */
  store?: OutboxStore<TransactionPayload, TransactionItem>
}

/**
 * The reason a queued entry is refused when the account or category it names is gone: the
 * conflict's message, a key of the `app` catalog.
 */
export const REFERENCE_GONE = {
  account: `TransactionSync.accountGone`,
  category: `TransactionSync.categoryGone`,
} as const

/** What a queued entry names that the server no longer has. */
export type GoneReference = keyof typeof REFERENCE_GONE

const classifyByServerCode = classifyByCode({
  version: "VERSION_CONFLICT",
  notFound: "TRANSACTION_NOT_FOUND",
  alreadyExists: "ID_ALREADY_EXISTS",
})

/**
 * Reads a failed entry call: unreachable (try later) or the server's refusal and its code. A
 * refusal because the account or category is gone carries {@link REFERENCE_GONE}'s key instead of
 * the server's English words.
 */
export function classifyTransactionError(error: unknown): SendFailure {
  const failure = classifyByServerCode(error)
  if (failure.kind !== "rejected") return failure
  const code = (error as { details?: { code?: unknown } }).details?.code
  if (code === "ACCOUNT_NOT_FOUND") return { kind: "rejected", message: REFERENCE_GONE.account }
  if (code === "CATEGORY_NOT_FOUND") return { kind: "rejected", message: REFERENCE_GONE.category }
  return failure
}

/**
 * The account or category a conflicted entry names that the server no longer has, or `null` for
 * an entry that is waiting, or in conflict for another reason.
 */
export function goneReference(entry: TransactionEntry): GoneReference | null {
  if (entry.status !== "conflict") return null
  const message = entry.conflict?.message
  if (message === REFERENCE_GONE.account) return "account"
  if (message === REFERENCE_GONE.category) return "category"
  return null
}

/**
 * The amounts a queued entry shows with before the server answers. In the account's own currency
 * both are the same; with a stated account amount that one is used; otherwise the server converts
 * later, so the entry shows as converted with no account amount yet (`0`), or with the one it had
 * when nothing that decides it changed.
 */
export function queuedAmounts(
  payload: TransactionPayload,
  previous?: TransactionItem,
): Pick<TransactionItem, "amount" | "accountAmount" | "converted"> {
  const known = knownAmounts(
    {
      ...payload,
      accountAmount: payload.clearAccountAmount ? null : payload.accountAmount ?? undefined,
    },
    payload.accountCurrency,
    previous ?? null,
  )
  if (known !== null) return known
  const sign = payload.kind === TransactionKind.EXPENSE ? -1 : 1
  return { amount: sign * payload.amount, accountAmount: 0, converted: true }
}

/**
 * The parts a queued write shows: signed like the entry, each with its share of the account's
 * amount, which only an estimate until the server has converted it.
 */
function queuedParts(
  payload: TransactionPayload,
  previous?: TransactionItem,
): TransactionItem["parts"] {
  const { amount, accountAmount } = queuedAmounts(payload, previous)
  return payload.parts?.map((part) => {
    const signed = Math.sign(amount) * part.amount
    return {
      categoryId: part.categoryId,
      amount: signed,
      accountAmount: amount === 0 ? 0 : Math.round(signed * accountAmount / amount),
    }
  })
}

/**
 * The entries of one user as an offline-writable collection, queued in
 * `offline:user:<id>:transactions-outbox`.
 */
export function transactionsCollection(
  { userId, cache, store }: TransactionsCollectionOptions,
): CollectionDefinition<TransactionPayload, TransactionItem, TransactionItem> {
  return aggregateCollection<TransactionPayload, TransactionItem>({
    userId,
    cache,
    store,
    name: TRANSACTIONS_COLLECTION,
    database: transactionsQueueDatabase(userId),
    command: "transaction",
    // The account's currency is the device's own note; the server reads it from the account.
    fields: (payload, kind) => {
      let accountAmount: { accountAmount?: number | null } = {}
      if (typeof payload.accountAmount === "number") {
        accountAmount = { accountAmount: payload.accountAmount }
      } else if (kind === "update" && payload.clearAccountAmount) {
        accountAmount = { accountAmount: null }
      }
      return {
        accountId: payload.accountId,
        categoryId: payload.categoryId,
        kind: payload.kind,
        amount: payload.amount,
        currency: payload.currency,
        ...accountAmount,
        memo: payload.memo,
        date: payload.date,
        ...(payload.tagIds === undefined ? {} : { tagIds: payload.tagIds }),
        ...(payload.parts === undefined ? {} : { parts: payload.parts }),
      }
    },
    classify: classifyTransactionError,
    // Keys of the `app` catalog, shown by `OfflineStatus` in the person's language at that time. A
    // refusal that carries the server's own words (no rate for the date) keeps those instead of
    // `rejected`; an account or category gone carries its own key (`classifyTransactionError`).
    messages: {
      version: `TransactionSync.version`,
      gone: `TransactionSync.gone`,
      rejected: `TransactionSync.rejected`,
    },
    // An entry created offline shows with version 0: the server has not seen it.
    queuedItem: (entry, base) => ({
      ...base,
      accountId: entry.payload.accountId,
      categoryId: entry.payload.categoryId,
      kind: entry.payload.kind,
      ...queuedAmounts(entry.payload),
      currency: entry.payload.currency,
      memo: entry.payload.memo,
      date: entry.payload.date,
      tagIds: entry.payload.tagIds ?? [],
      parts: queuedParts(entry.payload),
      deletedAt: null,
    }),
    applyEdit: (transaction, entry) => ({
      ...transaction,
      accountId: entry.payload.accountId,
      categoryId: entry.payload.categoryId,
      kind: entry.payload.kind,
      ...queuedAmounts(entry.payload, transaction),
      currency: entry.payload.currency,
      memo: entry.payload.memo,
      date: entry.payload.date,
      tagIds: entry.payload.tagIds ?? transaction.tagIds,
      parts: queuedParts(entry.payload, transaction) ?? transaction.parts,
    }),
    // An entry names its tags as a note does (ADR 003, section 5): it waits for a tag still in the
    // queue, and loses the reference when that tag will never exist. A delete names none.
    dependencies: {
      parents: [TAGS_COLLECTION],
      on: (entry) =>
        entry.kind === "delete" ? [] : (entry.payload.tagIds ?? []).map((entityId) => ({
          collection: TAGS_COLLECTION,
          entityId,
        })),
      without: (payload, parent) =>
        payload.tagIds === undefined
          ? payload
          : { ...payload, tagIds: payload.tagIds.filter((id) => id !== parent.entityId) },
    },
  })
}

/** What the entries dependencies need of the running layer. */
export interface TransactionsLayer {
  copy: Pick<DeviceCopy, "pull" | "drop" | "cursor">
  transactionsCache: TransactionsCache
  transactions: TransactionsCollection
}

/**
 * Puts the device's copy and the queue behind the transactions store's dependencies, as
 * `offlineNotes` does: a read pulls what changed and answers from the copy with the queued writes
 * applied; a write is queued and sent at once when the server is reachable. The deleted list and
 * a restore need the server; Undo of a delete still on the device takes it back from the queue.
 * Without a running layer every call goes to `online` untouched.
 */
export function offlineTransactions(
  online: TransactionsDependencies,
  current: () => TransactionsLayer | null,
): TransactionsDependencies {
  function payloadOf(
    input: Parameters<TransactionsDependencies["create"]>[0],
  ): TransactionPayload {
    return {
      groupId: input.groupId,
      accountId: input.accountId,
      categoryId: input.categoryId,
      kind: input.kind,
      amount: input.amount,
      currency: input.currency,
      accountAmount: typeof input.accountAmount === "number" ? input.accountAmount : null,
      ...(input.accountAmount === null ? { clearAccountAmount: true as const } : {}),
      memo: input.memo,
      date: input.date,
      tagIds: input.tagIds,
      parts: input.parts,
      accountCurrency: input.accountCurrency,
    }
  }

  const ops = aggregateOps<
    TransactionsLayer,
    TransactionPayload,
    TransactionItem,
    Parameters<TransactionsDependencies["create"]>[0]
  >({
    parts: (layer) => ({ cache: layer.transactionsCache, collection: layer.transactions }),
    label: "transaction",
    payload: payloadOf,
    tombstone: (groupId, known) => ({
      groupId,
      accountId: known?.accountId ?? "",
      categoryId: known?.categoryId ?? "",
      kind: known?.kind ?? TransactionKind.EXPENSE,
      amount: Math.abs(known?.amount ?? 0),
      currency: known?.currency ?? "",
      accountAmount: null,
      memo: known?.memo ?? "",
      date: known?.date ?? "",
      accountCurrency: "",
    }),
  })

  return {
    ...online,
    async fetchList(groupId, publish, onUnavailable) {
      const layer = current()
      if (!layer) return await online.fetchList(groupId)
      publish?.(await ops.list(layer, groupId))
      const pulled = await pullOrKeep(layer, groupId, true)
      const rows = await ops.list(layer, groupId)
      if (!pulled && rows.length === 0 && await layer.copy.cursor(groupId) === undefined) {
        onUnavailable?.()
      }
      return rows
    },
    readSent: (groupId, id) => ops.readSent(current(), groupId, id),
    async create(input) {
      const layer = current()
      return layer ? { transaction: await ops.create(layer, input) } : await online.create(input)
    },
    async update(input) {
      const layer = current()
      if (!layer) return await online.update(input)
      const tagIds = await withHiddenTags(layer.transactionsCache, input, TRANSACTION_TAG_MAX)
      return { transaction: await ops.update(layer, tagIds ? { ...input, tagIds } : input) }
    },
    async delete(input) {
      const layer = current()
      if (!layer) return await online.delete(input)
      await ops.delete(layer, input)
    },
    async restore(input) {
      const layer = current()
      // Undo of a delete that has not left the device takes the queued delete back.
      if (layer && await layer.transactions.outbox.withdraw(input.id)) {
        const transaction = await ops.find(layer, input.groupId, input.id)
        if (transaction) return { transaction }
      }
      const result = await online.restore(input)
      if (layer) await layer.transactionsCache.put(result.transaction)
      return result
    },
  }
}

export type { TransactionEntry }

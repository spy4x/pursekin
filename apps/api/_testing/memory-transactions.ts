import type { CategoryKind } from "@domain/categories"
import { assertRoomFor } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import { allocate } from "@spy4x/platform/universal/money"
import {
  assertEntryReferences,
  checkEntryParts,
  deriveAmounts,
  type EntryRateLookup,
  type Ledger,
  type LedgerRow,
  summarizeLedger,
  summarizeLedgerDays,
  summarizeLedgerMonths,
  type Transaction,
  TRANSACTION_LIST_MAX,
  type TransactionCreateInput,
  type TransactionDeleteInput,
  TransactionError,
  type TransactionFields,
  type TransactionKind,
  type TransactionListFilters,
  type TransactionListPage,
  type TransactionListResult,
  type TransactionPart,
  type TransactionRepository,
  type TransactionRestoreInput,
  type TransactionUpdateInput,
  TransactionVersionConflictError,
  type TransactionWriteResult,
} from "@domain/transactions"

const AT = new Date("2026-11-02T10:00:00.000Z")

/** What the twin knows of a household's accounts and categories, keyed by id. */
export interface MemoryEntryReferences {
  accounts: Map<string, { groupId: string; currency: string; deleted?: boolean }>
  categories: Map<string, { groupId: string; kind: CategoryKind; parentId?: string | null }>
  /** Each household's time zone; one missing is UTC. */
  timeZones: Map<string, string>
  rates: EntryRateLookup
}

/**
 * Entries in memory, with the Postgres repository's rules: an id, an account and a category are
 * looked up inside their group, the stored amounts come from the same {@link deriveAmounts}, and
 * a write at another version is refused with the current one. The role check under the lock and
 * the race with a removal need Postgres; the integration tests hold them.
 */
export class MemoryTransactionRepository implements TransactionRepository {
  readonly transactions = new Map<string, Transaction>()
  writes = 0
  #sequence = 1

  constructor(readonly references: MemoryEntryReferences) {}

  get(groupId: string, id: string): Promise<Transaction | null> {
    const entry = this.#find(groupId, id)
    return Promise.resolve(entry && entry.deletedAt === null ? entry : null)
  }

  /** The Postgres list's order and keyset: date, then id, both descending; live entries only. */
  list(
    groupId: string,
    filters: TransactionListFilters,
    page: TransactionListPage,
  ): Promise<TransactionListResult> {
    const limit = Math.max(1, Math.min(TRANSACTION_LIST_MAX, page.limit))
    const { from, to, accountId, categoryId, kind } = filters
    const { after } = page
    const rows = [...this.transactions.values()]
      .filter((entry) =>
        entry.groupId === groupId && entry.deletedAt === null &&
        (from === undefined || entry.date >= from) && (to === undefined || entry.date <= to) &&
        (accountId === undefined || entry.accountId === accountId) &&
        (categoryId === undefined || entry.categoryId === categoryId ||
          entry.parts.some((part) => part.categoryId === categoryId)) &&
        (kind === undefined || entry.kind === kind) &&
        (!after || entry.date < after.date || (entry.date === after.date && entry.id < after.id))
      )
      .sort((a, b) => b.date.localeCompare(a.date) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
    const transactions = rows.slice(0, limit)
    const last = transactions.at(-1)
    return Promise.resolve({
      transactions,
      nextPageKey: rows.length > limit && last ? { date: last.date, id: last.id } : null,
    })
  }

  listDeleted(groupId: string, limit: number): Promise<Transaction[]> {
    const deleted = [...this.transactions.values()]
      .filter((entry) => entry.groupId === groupId && entry.deletedAt !== null)
      // Every delete here is stamped at one instant, so the later write breaks the tie.
      .sort((a, b) =>
        b.deletedAt!.getTime() - a.deletedAt!.getTime() ||
        Number(b.changeSequence) - Number(a.changeSequence)
      )
    return Promise.resolve(deleted.slice(0, limit))
  }

  count(groupId: string): Promise<number> {
    return Promise.resolve(
      [...this.transactions.values()].filter((entry) =>
        entry.groupId === groupId && entry.deletedAt === null
      ).length,
    )
  }

  firstDate(groupId: string): Promise<string | null> {
    const dates = [...this.transactions.values()]
      .filter((entry) => entry.groupId === groupId && entry.deletedAt === null)
      .map((entry) => entry.date)
      .sort()
    return Promise.resolve(dates[0] ?? null)
  }

  timeZoneOf(groupId: string): Promise<string | null> {
    return Promise.resolve(this.references.timeZones.get(groupId) ?? "UTC")
  }

  /** Every entry here is created at one instant, so the later write is the newer one. */
  latest(groupId: string, userId: number, kind: TransactionKind): Promise<Transaction | null> {
    const mine = [...this.transactions.values()]
      .filter((entry) =>
        entry.groupId === groupId && entry.createdByUserId === userId && entry.kind === kind &&
        entry.deletedAt === null
      )
      .sort((a, b) => Number(b.changeSequence) - Number(a.changeSequence))
    return Promise.resolve(mine[0] ?? null)
  }

  async create(input: TransactionCreateInput, actorId: number): Promise<TransactionWriteResult> {
    const existing = this.transactions.get(input.id)
    if (existing) {
      const same = existing.groupId === input.groupId && existing.createdByUserId === actorId &&
        existing.deletedAt === null && existing.accountId === input.accountId &&
        existing.categoryId === input.categoryId && existing.kind === input.kind &&
        Math.abs(existing.amount) === input.amount && existing.currency === input.currency &&
        existing.memo === input.memo && existing.date === input.date
      if (same) return { transaction: existing, created: false }
      throw new TransactionError("ID_ALREADY_EXISTS", "taken")
    }
    const references = this.#referencesOf(input)
    assertEntryReferences(input.kind, references)
    const amounts = await deriveAmounts(
      input,
      references.account.currency,
      null,
      this.references.rates,
      input.convert ?? true,
    )
    if (input.allowance !== null) {
      assertRoomFor(
        "maxTransactions",
        input.allowance,
        await this.count(input.groupId),
        GroupRole.EDITOR,
      )
    }
    const parts = await this.#parts(input, [], amounts)
    const entry: Transaction = {
      id: input.id,
      groupId: input.groupId,
      accountId: input.accountId,
      categoryId: input.categoryId,
      kind: input.kind,
      ...amounts,
      currency: input.currency,
      memo: input.memo,
      date: input.date,
      // The fake holds no tags, so it keeps every id it is given, in id order.
      tagIds: [...input.tagIds ?? []].sort(),
      parts,
      version: 1,
      changeSequence: String(this.#sequence++),
      createdByUserId: actorId,
      updatedByUserId: actorId,
      createdAt: AT,
      updatedAt: AT,
      deletedAt: null,
    }
    this.transactions.set(entry.id, entry)
    this.writes++
    return { transaction: entry, created: true }
  }

  async update(input: TransactionUpdateInput, actorId: number): Promise<Transaction> {
    const current = this.#live(input.groupId, input.id, input.expectedVersion)
    const references = this.#referencesOf(input)
    assertEntryReferences(input.kind, references)
    const amounts = await deriveAmounts(
      input,
      references.account.currency,
      current,
      this.references.rates,
      input.convert ?? true,
    )
    const parts = await this.#parts(input, current.parts, amounts)
    return this.#write({
      ...current,
      accountId: input.accountId,
      categoryId: input.categoryId,
      kind: input.kind,
      ...amounts,
      currency: input.currency,
      memo: input.memo,
      date: input.date,
      tagIds: input.tagIds === undefined ? current.tagIds : [...input.tagIds].sort(),
      parts,
      updatedByUserId: actorId,
    })
  }

  delete(input: TransactionDeleteInput, actorId: number): Promise<Transaction> {
    const current = this.#live(input.groupId, input.id, input.expectedVersion)
    return Promise.resolve(this.#write({ ...current, deletedAt: AT, updatedByUserId: actorId }))
  }

  async restore(input: TransactionRestoreInput, actorId: number): Promise<Transaction> {
    const current = this.#find(input.groupId, input.id)
    if (!current || current.deletedAt === null) {
      throw new TransactionError("TRANSACTION_NOT_FOUND", "Transaction not found")
    }
    if (input.allowance !== null) {
      assertRoomFor(
        "maxTransactions",
        input.allowance,
        await this.count(input.groupId),
        GroupRole.EDITOR,
      )
    }
    return this.#write({ ...current, deletedAt: null, updatedByUserId: actorId })
  }

  async ledger(groupId: string, currency: string, from: string, to: string): Promise<Ledger> {
    const { rows, categories } = this.#ledgerRows(groupId, currency, from, to)
    return await summarizeLedger(rows, categories, { currency, from, to }, this.references.rates)
  }

  async ledgerDays(groupId: string, currency: string, from: string, to: string): Promise<Ledger[]> {
    const { rows, categories } = this.#ledgerRows(groupId, currency, from, to)
    return await summarizeLedgerDays(
      rows,
      categories,
      { currency, from, to },
      this.references.rates,
    )
  }

  async ledgerMonths(
    groupId: string,
    currency: string,
    from: string,
    to: string,
  ): Promise<Ledger[]> {
    const { rows, categories } = this.#ledgerRows(groupId, currency, from, to)
    return await summarizeLedgerMonths(
      rows,
      categories,
      { currency, from, to },
      this.references.rates,
    )
  }

  #ledgerRows(groupId: string, currency: string, from: string, to: string) {
    const rows: LedgerRow[] = [...this.transactions.values()]
      .filter((entry) =>
        entry.groupId === groupId && entry.deletedAt === null && entry.date >= from &&
        entry.date <= to
      )
      .flatMap((entry) => {
        const own = entry.currency === currency
        const row = {
          currency: own ? currency : this.references.accounts.get(entry.accountId)!.currency,
          date: entry.date,
        }
        const amountOf = (of: { amount: number; accountAmount: number }) =>
          own ? of.amount : of.accountAmount
        return entry.parts.length > 0
          ? entry.parts.map((part) => ({
            ...row,
            categoryId: part.categoryId,
            amount: amountOf(part),
          }))
          : [{ ...row, categoryId: entry.categoryId, amount: amountOf(entry) }]
      })
    const categories = [...this.references.categories]
      .filter(([, category]) => category.groupId === groupId)
      .map(([id, category]) => ({ id, kind: category.kind, parentId: category.parentId ?? null }))
    return { rows, categories }
  }

  #find(groupId: string, id: string): Transaction | null {
    const entry = this.transactions.get(id)
    return entry && entry.groupId === groupId ? entry : null
  }

  #live(groupId: string, id: string, version: number): Transaction {
    const current = this.#find(groupId, id)
    if (!current || current.deletedAt !== null) {
      throw new TransactionError("TRANSACTION_NOT_FOUND", "Transaction not found")
    }
    if (current.version !== version) throw new TransactionVersionConflictError(current.version)
    return current
  }

  #referencesOf(input: { groupId: string; accountId: string; categoryId: string }) {
    const account = this.references.accounts.get(input.accountId)
    const category = this.references.categories.get(input.categoryId)
    return {
      account: account && account.groupId === input.groupId && !account.deleted
        ? { currency: account.currency }
        : null,
      category: category && category.groupId === input.groupId ? { kind: category.kind } : null,
    }
  }

  /** The parts to store, checked as Postgres does ({@link checkEntryParts}) and signed and shared. */
  async #parts(
    input: TransactionFields & { groupId: string },
    stored: readonly TransactionPart[],
    amounts: { amount: number; accountAmount: number },
  ): Promise<TransactionPart[]> {
    const parts = await checkEntryParts(input, stored, (ids) =>
      Promise.resolve(
        new Map(
          ids.flatMap((id) => {
            const category = this.references.categories.get(id)
            return category?.groupId === input.groupId ? [[id, category.kind] as const] : []
          }),
        ),
      ))
    const shares = parts.length ? allocate(amounts.accountAmount, parts.map((p) => p.amount)) : []
    return parts.map((part, index) => ({
      categoryId: part.categoryId,
      amount: Math.sign(amounts.amount) * part.amount,
      accountAmount: shares[index],
    }))
  }

  #write(entry: Transaction): Transaction {
    const written = {
      ...entry,
      version: entry.version + 1,
      changeSequence: String(this.#sequence++),
      updatedAt: AT,
    }
    this.transactions.set(written.id, written)
    this.writes++
    return written
  }
}

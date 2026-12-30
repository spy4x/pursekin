import type { CommandHandler, QueryHandler } from "@spy4x/platform/cqrs"
import {
  assertCanReadTransactions,
  assertCanWriteTransactions,
  categoryWidgetResult,
  monthWidgetDays,
  monthWidgetResult,
  TRANSACTION_DELETED_LIST_MAX,
  type TransactionCategoryWidgetQuery,
  TransactionCreateCommand,
  TransactionDeleteCommand,
  TransactionError,
  type TransactionFields,
  TransactionGetQuery,
  TransactionLatestQuery,
  TransactionLedgerQuery,
  TransactionListDeletedQuery,
  type TransactionListQuery,
  type TransactionMonthWidgetQuery,
  type TransactionRepository,
  type TransactionRequestFields,
  TransactionRestoreCommand,
  TransactionUpdateCommand,
  type TransactionWidgetQuery,
} from "@domain/transactions"
import { groupTimeZone, overviewPeriods } from "@domain/groups"
import type { HouseholdSettings } from "@domain/money"
import type { CategoryRepository } from "@domain/categories"
import type { GroupRoleLookup } from "@domain/notes"
import { isoDateInTz } from "@spy4x/time/tz"

/**
 * What every entry handler needs: the entries, the actor's role in the household, and the clock
 * that says what "today" is when an entry comes without a date.
 */
export interface TransactionHandlerDependencies {
  transactions: TransactionRepository
  groups: GroupRoleLookup
  /** The current instant; a test passes a fixed one. */
  now: () => Date
}

/** What the ledger reads besides the entries: the household's base currency. */
export interface TransactionLedgerDependencies extends TransactionHandlerDependencies {
  settings: { get(groupId: string): Promise<Pick<HouseholdSettings, "baseCurrency">> }
}

/**
 * Throws unless the entitlement gate set the plan's cap on the command: a bus without the gate
 * would add entries to a household that has no plan, so it fails closed.
 */
function assertGated(
  allowance: number | null | undefined,
  command: string,
): asserts allowance is number | null {
  if (allowance === undefined) {
    throw new Error(`${command} reached its handler without the entitlement gate`)
  }
}

/**
 * The fields a create stores, with the server's defaults: no memo is an empty one, and no date is
 * today in the household's time zone (R14), so a member in Berlin and one in Singapore file a
 * 23:30 expense on the same day.
 */
async function entryFields(
  { transactions, now }: TransactionHandlerDependencies,
  groupId: string,
  data: TransactionRequestFields,
): Promise<TransactionFields> {
  const date = data.date ??
    isoDateInTz(now(), groupTimeZone({ timeZone: await transactions.timeZoneOf(groupId) }))
  return {
    accountId: data.accountId,
    categoryId: data.categoryId,
    kind: data.kind,
    amount: data.amount,
    currency: data.currency,
    ...(data.accountAmount !== undefined && { accountAmount: data.accountAmount }),
    memo: data.memo ?? "",
    date,
    ...(data.tagIds !== undefined && { tagIds: data.tagIds }),
    ...(data.parts !== undefined && { parts: data.parts }),
  }
}

/**
 * The entry handlers. Each one decides who may act before it touches an entry: every member reads,
 * an editor or above writes, and a stranger is told the household does not exist. The repository
 * checks the role again inside each write's transaction, so a write that races a removal or a
 * demotion is refused too. Session strength is checked earlier, by the session gate.
 */
export function createTransactionCreateHandler(
  dependencies: TransactionHandlerDependencies,
): CommandHandler<TransactionCreateCommand> {
  return async ({ data, allowance }) => {
    assertGated(allowance, "TransactionCreateCommand")
    assertCanWriteTransactions(await dependencies.groups.roleOf(data.groupId, data.actor.userId))
    return await dependencies.transactions.create(
      {
        allowance,
        groupId: data.groupId,
        id: data.id,
        requestId: data.requestId,
        // A token is served no rate: its entry in another currency states the amount.
        convert: data.actor.token === undefined,
        ...await entryFields(dependencies, data.groupId, data),
      },
      data.actor.userId,
    )
  }
}

export function createTransactionUpdateHandler(
  dependencies: TransactionHandlerDependencies,
): CommandHandler<TransactionUpdateCommand> {
  return async ({ data }) => {
    assertCanWriteTransactions(await dependencies.groups.roleOf(data.groupId, data.actor.userId))
    // An edit names every field (the schema requires the memo and the date), so nothing it does
    // not name is filled with a default here.
    const transaction = await dependencies.transactions.update(
      {
        groupId: data.groupId,
        id: data.id,
        expectedVersion: data.version,
        requestId: data.requestId,
        convert: data.actor.token === undefined,
        accountId: data.accountId,
        categoryId: data.categoryId,
        kind: data.kind,
        amount: data.amount,
        currency: data.currency,
        ...(data.accountAmount !== undefined && { accountAmount: data.accountAmount }),
        memo: data.memo,
        date: data.date,
        // Left out, the entry keeps its tags.
        ...(data.tagIds !== undefined && { tagIds: data.tagIds }),
        // Left out, the entry keeps its parts, checked again against the new fields.
        ...(data.parts !== undefined && { parts: data.parts }),
      },
      data.actor.userId,
    )
    return { transaction }
  }
}

export function createTransactionDeleteHandler(
  { transactions, groups }: TransactionHandlerDependencies,
): CommandHandler<TransactionDeleteCommand> {
  return async ({ data }) => {
    assertCanWriteTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const transaction = await transactions.delete(
      {
        groupId: data.groupId,
        id: data.id,
        expectedVersion: data.version,
        requestId: data.requestId,
      },
      data.actor.userId,
    )
    return { transaction }
  }
}

export function createTransactionRestoreHandler(
  { transactions, groups }: TransactionHandlerDependencies,
): CommandHandler<TransactionRestoreCommand> {
  return async ({ data, allowance, allowances }) => {
    assertGated(allowance, "TransactionRestoreCommand")
    const accountAllowance = allowances?.maxAccounts
    assertGated(accountAllowance, "TransactionRestoreCommand")
    assertCanWriteTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const transaction = await transactions.restore(
      {
        accountAllowance,
        allowance,
        groupId: data.groupId,
        id: data.id,
        requestId: data.requestId,
      },
      data.actor.userId,
    )
    return { transaction }
  }
}

export function createTransactionGetHandler(
  { transactions, groups }: TransactionHandlerDependencies,
): QueryHandler<TransactionGetQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const transaction = await transactions.get(data.groupId, data.id)
    if (!transaction) throw new TransactionError("TRANSACTION_NOT_FOUND", "Transaction not found")
    return { transaction }
  }
}

/**
 * A page of the household's live entries, for every member who reads. The role is checked first,
 * so a stranger gets the get's refusal before a filter is even looked at.
 */
export function createTransactionListHandler(
  { transactions, groups }: TransactionHandlerDependencies,
): QueryHandler<TransactionListQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const { from, to } = data.filters
    // `YYYY-MM-DD` strings sort as the dates they name.
    if (from !== undefined && to !== undefined && from > to) {
      throw new TransactionError("INVALID_REQUEST", "The period ends before it starts", {
        to: { code: "after", values: { rule: from } },
      })
    }
    return await transactions.list(data.groupId, data.filters, data.page)
  }
}

/** The household's deleted entries that can still be restored, for every member who reads. */
export function createTransactionListDeletedHandler(
  { transactions, groups }: TransactionHandlerDependencies,
): QueryHandler<TransactionListDeletedQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    return {
      transactions: await transactions.listDeleted(data.groupId, TRANSACTION_DELETED_LIST_MAX),
    }
  }
}

/** The actor's own newest entry of a kind in the household, for a new entry's defaults. */
export function createTransactionLatestHandler(
  { transactions, groups }: TransactionHandlerDependencies,
): QueryHandler<TransactionLatestQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    return {
      transaction: await transactions.latest(data.groupId, data.actor.userId, data.kind),
    }
  }
}

/** The household's income, spending per category and net for a period, in its base currency. */
export function createTransactionLedgerHandler(
  { transactions, groups, settings }: TransactionLedgerDependencies,
): QueryHandler<TransactionLedgerQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const { baseCurrency } = await settings.get(data.groupId)
    return { ledger: await transactions.ledger(data.groupId, baseCurrency, data.from, data.to) }
  }
}

/**
 * Net, Income and Spending on the overview: the household's ledger for the range and, when the
 * household has an entry dated on or before the previous period's first day, the ledger of that
 * period, both through the repository's `ledger`. A stranger is told the household does not
 * exist before anything is read.
 */
export function createTransactionWidgetHandler(
  { transactions, groups, settings }: TransactionLedgerDependencies,
): QueryHandler<TransactionWidgetQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const periods = overviewPeriods({ from: data.from, to: data.to })
    if (!periods) throw new TransactionError("INVALID_REQUEST", "The range is invalid")
    const { baseCurrency } = await settings.get(data.groupId)
    const read = async (from: string, to: string) => {
      const { categories: _categories, incomeCategories: _incomeCategories, ...figures } =
        await transactions.ledger(data.groupId, baseCurrency, from, to)
      return figures
    }
    const first = await transactions.firstDate(data.groupId)
    const { current, previous } = periods
    return {
      current: await read(current.from, current.to),
      previous: first !== null && first <= previous.from
        ? await read(previous.from, previous.to)
        : null,
    }
  }
}

/** What "Where did the money go?" reads besides the ledger: the household's category names. */
export interface TransactionCategoryWidgetDependencies extends TransactionLedgerDependencies {
  categories: Pick<CategoryRepository, "list">
}

/**
 * "Where did the money go?" on the overview: the household's ledger for the range, through the
 * repository's `ledger`, by top-level category ({@link categoryWidgetResult}), named from the
 * household's own categories. No previous period: the card has no comparison. A stranger is told
 * the household does not exist before anything is read.
 */
export function createTransactionCategoryWidgetHandler(
  { transactions, groups, settings, categories }: TransactionCategoryWidgetDependencies,
): QueryHandler<TransactionCategoryWidgetQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const periods = overviewPeriods({ from: data.from, to: data.to })
    if (!periods) throw new TransactionError("INVALID_REQUEST", "The range is invalid")
    const { baseCurrency } = await settings.get(data.groupId)
    const { from, to } = periods.current
    const [ledger, named] = await Promise.all([
      transactions.ledger(data.groupId, baseCurrency, from, to),
      categories.list(data.groupId),
    ])
    return categoryWidgetResult(ledger, named)
  }
}

/**
 * "Spending so far" on the overview: one ledger per day from the first of last month to today,
 * through the repository's `ledgerDays`, run into totals by {@link monthWidgetResult}. Today is the
 * household's (R14), as a new entry's date is, so a member whose device sits in another zone sees
 * the household's month; the overview's range and zone are checked and otherwise unused. Last
 * month is drawn only when the household's first entry is dated before this month. A stranger is
 * told the household does not exist before anything is read.
 */
export function createTransactionMonthWidgetHandler(
  { transactions, groups, settings, now }: TransactionLedgerDependencies,
): QueryHandler<TransactionMonthWidgetQuery> {
  return async ({ data }) => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    const zone = groupTimeZone({ timeZone: await transactions.timeZoneOf(data.groupId) })
    const today = isoDateInTz(now(), zone)
    const { from, monthStart } = monthWidgetDays(today)
    const { baseCurrency } = await settings.get(data.groupId)
    const [ledgers, first] = await Promise.all([
      transactions.ledgerDays(data.groupId, baseCurrency, from, today),
      transactions.firstDate(data.groupId),
    ])
    return monthWidgetResult(ledgers, {
      currency: baseCurrency,
      today,
      previous: first !== null && first < monthStart,
    })
  }
}

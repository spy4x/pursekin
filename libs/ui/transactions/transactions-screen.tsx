import { type ComponentChildren, Fragment, type JSX } from "preact"
import { useEffect, useMemo, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { Card } from "@spy4x/preact-ui/card"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { FilterBar, type FilterBarMenu } from "@spy4x/preact-ui/filter-bar"
import { useFormat, When } from "@spy4x/preact-ui/format"
import { Rich } from "@spy4x/preact-ui/i18n"
import { Input } from "@spy4x/preact-ui/input"
import { Stack } from "@spy4x/preact-ui/layout"
import { Link } from "@spy4x/preact-ui/link"
import { MoneyDisplay } from "@spy4x/preact-ui/money-display"
import { PageAction, PageHeader } from "@spy4x/preact-ui/page-header"
import { VirtualList } from "@spy4x/preact-ui/virtual-list"
import { ConfirmDialog } from "@spy4x/preact-ui/confirm-dialog"
import { DropdownItem } from "@spy4x/preact-ui/dropdown"
import { IconExclamationCircle, IconPlus } from "@spy4x/preact-icons"
import { relativeDayLabel } from "@spy4x/time/locale"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { PlanRefusal } from "@domain/billing"
import { CategoryKind } from "@domain/categories"
import { amountDecimals } from "@domain/money"
import {
  TRANSACTION_DELETED_LIST_MAX,
  TRANSACTION_RESTORE_DAYS,
  TransactionKind,
} from "@domain/transactions"
import { TRANSFER_DELETED_LIST_MAX } from "@domain/transfers"
import { ListCard, ListEmpty, NoGroup, type NotesGroup } from "../notes/notes-screen.tsx"
import {
  byDay,
  EntryAmount,
  filterTransactions,
  hasFilters,
  isTransfer,
  type ListKind,
  type ListRow,
  rowCategory,
  type TransactionAccount,
  type TransactionCategory,
  type TransactionFilters,
  type TransactionRow,
  TRANSFERS_KIND,
} from "./transaction-parts.tsx"
import { moneyText, TransferAccounts, TransferListRow } from "../transfers/transfer-parts.tsx"
import {
  ACCOUNT_PATHS,
  type Navigate,
  RECURRING_PATHS,
  TRANSACTION_PATHS,
  TRANSFER_PATHS,
} from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { type Message, messageText } from "../shell/message.ts"
import { PlanRefusalNotice } from "../billing/plan-refusal.tsx"
import { NoteTags, type TagRow } from "../notes/tag-parts.tsx"

/** The most tags a row shows before the rest fold into "+N". */
const ROW_TAGS = 3

export interface TransactionsScreenProps {
  /** `null` while the group is not known yet (loading), or when the person is not a member. */
  group: NotesGroup | null
  /** Shown under the page header: the offline status. */
  intro?: ComponentChildren
  /** The household's live entries and transfers, newest first. */
  rows: readonly ListRow[]
  /** The deleted entries and transfers while that view is shown, else `null`. */
  deleted: readonly ListRow[] | null
  /** The server cut the deleted entries or transfers off at its limit, so the list says so. */
  deletedFull?: boolean
  accounts: readonly TransactionAccount[]
  categories: readonly TransactionCategory[]
  /** The household's tags: a row shows its own, and the filter bar offers them. Left out, none. */
  tags?: readonly TagRow[]
  loading: boolean
  /** The list was read at least once, from the server or the device's copy. */
  loaded: boolean
  /** The device has no network. With nothing read yet, the page says there is no copy. */
  offline: boolean
  /** The device has no saved copy for this household and could not reach the server. */
  offlineUnavailable?: boolean
  listError: Message | null
  /** The plan's refusal of a restore, shown in place of `listError`. */
  listPlan?: PlanRefusal | null
  filters: TransactionFilters
  onFiltersChange?: (next: Partial<TransactionFilters>) => void
  onClearFilters?: () => void
  /** Today in the household's zone, `YYYY-MM-DD`, for the "Today" and "Yesterday" headings. */
  today: string
  /**
   * The key that opens the new transaction, as the platform writes it ("T"). Left out where it
   * does nothing: single keys off, or a device with no keyboard. Given, the first-run hint names it
   * and the header's New transaction shows and announces it.
   */
  newKey?: string
  onShowDeleted?: (show: boolean) => void
  onRestore?: (id: string) => void
  /** The entry or transfer whose restore is in flight. */
  pendingId?: string | null
  /**
   * Drops a queued entry or transfer the server refused (`TransactionRow.gone`,
   * `TransferRow.gone`) from this device, once the person confirms. A rejection keeps the row and
   * says the discard failed.
   */
  onDiscard?: (id: string) => Promise<void>
  navigate?: Navigate
}

/**
 * A household's transactions at `/transactions`: newest first, under a heading per day, with memo
 * search and the account, category, kind and date filters in the address. Each row opens the
 * entry's page. `?deleted=1` shows the deleted entries and transfers with Restore instead. A
 * viewer sees the same list without "Add transaction" or the deleted view.
 */
export function TransactionsScreen(props: TransactionsScreenProps): JSX.Element {
  const { group, navigate } = props
  const t = useAppText()
  if (!group) {
    return (
      <Page>
        <PageHeader title={t.t(`Transactions.title`)} />
        <NoGroup loading={props.loading} navigate={navigate} />
      </Page>
    )
  }
  const canWrite = group.canWrite
  const trash = props.deleted !== null
  return (
    <Page>
      <PageHeader
        title={trash ? t.t(`Transactions.deletedTitle`) : t.t(`Transactions.title`)}
        subtitle={group.name}
        subtitleDataE2E="transactions-group"
        back={trash ? { href: TRANSACTION_PATHS.list, label: t.t(`Transactions.back`) } : undefined}
        navigate={trash ? () => props.onShowDeleted?.(false) : navigate}
        action={canWrite && !trash && (
          <PageAction
            label={t.t(`Transactions.add`)}
            Icon={IconPlus}
            href={TRANSACTION_PATHS.new}
            navigate={navigate}
            keyshortcuts={props.newKey ? [`t`] : undefined}
            dataE2E="transaction-new"
          />
        )}
        menuDataE2E="transactions-menu"
        menu={!trash && (
          <>
            {canWrite && (
              <DropdownItem href={TRANSFER_PATHS.new} navigate={navigate} dataE2E="transfer-new">
                {t.t(`Transfers.new`)}
              </DropdownItem>
            )}
            <DropdownItem
              href={RECURRING_PATHS.list}
              navigate={navigate}
              dataE2E="transactions-recurring"
            >
              {t.t(`Frame.recurring`)}
            </DropdownItem>
          </>
        )}
      />
      <Stack>
        {props.intro}
        {!canWrite && (
          <p class="text-sm text-muted" data-e2e="transactions-read-only">
            {t.t(`Transactions.readOnly`)}
          </p>
        )}
        {props.listPlan
          ? <PlanRefusalNotice groupId={group.id} refusal={props.listPlan} navigate={navigate} />
          : <ErrorState message={messageText(t, props.listError)} />}
        {trash ? <Trash {...props} rows={props.deleted!} /> : <Live {...props} />}
      </Stack>
    </Page>
  )
}

/** The live list: the filter bar, then one card per day, or the empty state that fits. */
function Live(props: TransactionsScreenProps): JSX.Element {
  const t = useAppText()
  const { filters } = props
  const canWrite = props.group!.canWrite
  // A new array each render would lay the list out again on every keystroke elsewhere.
  const shown = useMemo(() => filterTransactions(props.rows, filters), [props.rows, filters])
  const filtered = hasFilters(filters) || filters.q.trim() !== ""
  const discard = useDiscard(props)
  return (
    <>
      {(props.rows.length > 0 || filtered) && (
        <TransactionsFilterBar {...props} count={shown.length} />
      )}
      {shown.length > 0
        ? <Days {...props} rows={shown} discard={discard.control} />
        : <Empty {...props} canWrite={canWrite} filtered={filtered} />}
      {canWrite && (
        <div>
          <Link
            href={TRANSACTION_PATHS.deleted}
            navigate={props.navigate}
            class="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:underline sm:min-h-9"
            data-e2e="transactions-show-deleted"
          >
            {t.t(`Transactions.showDeleted`)}
          </Link>
        </div>
      )}
      {discard.dialog}
    </>
  )
}

/** What the list shows with no row to show, most specific first. */
function Empty(
  props: TransactionsScreenProps & { canWrite: boolean; filtered: boolean },
): JSX.Element {
  const t = useAppText()
  const { canWrite, navigate } = props
  if (props.rows.length === 0 && props.loading) {
    return <ListEmpty title={t.t(`Transactions.loading`)} />
  }
  if (props.rows.length === 0 && (props.offlineUnavailable || (!props.loaded && props.offline))) {
    return (
      <div data-e2e="transactions-no-copy">
        <ListEmpty
          title={t.t(`Transactions.noCopy`)}
          description={t.t(`Transactions.noCopyHint`)}
        />
      </div>
    )
  }
  if (props.rows.length > 0 && props.filters.q.trim() !== "" && !hasFilters(props.filters)) {
    return (
      <div data-e2e="transactions-search-empty">
        <ListEmpty
          title={t.t(`Transactions.searchEmpty`, { query: props.filters.q.trim() })}
          description={t.t(`Transactions.searchEmptyHint`)}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => props.onFiltersChange?.({ q: "" })}
              data-e2e="transactions-clear-search"
            >
              {t.t(`Transactions.clearSearch`)}
            </Button>
          }
        />
      </div>
    )
  }
  if (props.filters.kind === TRANSFERS_KIND) {
    return (
      <div data-e2e="transfers-empty">
        <ListEmpty
          title={t.t(`Transfers.empty`)}
          description={t.t(`Transfers.emptyHint`)}
          action={canWrite && (
            <Button
              href={TRANSFER_PATHS.new}
              navigate={navigate}
              variant="secondary"
              data-e2e="transfer-new-empty"
            >
              {t.t(`Transfers.new`)}
            </Button>
          )}
        />
      </div>
    )
  }
  if (props.rows.length > 0 && props.filtered) {
    return (
      <div data-e2e="transactions-filtered-empty">
        <ListEmpty
          title={t.t(`Transactions.filteredEmpty`)}
          description={t.t(`Transactions.filteredEmptyHint`)}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={props.onClearFilters}
              data-e2e="transactions-clear-filters"
            >
              {t.t(`Transactions.clearFilters`)}
            </Button>
          }
        />
      </div>
    )
  }
  if (!canWrite) {
    return (
      <div data-e2e="transactions-empty">
        <ListEmpty title={t.t(`Transactions.emptyViewer`)} />
      </div>
    )
  }
  if (props.accounts.every((account) => account.archived)) {
    return (
      <div data-e2e="transactions-no-account">
        <ListEmpty
          title={t.t(`Transactions.noAccount`)}
          description={t.t(`Transactions.noAccountHint`)}
          action={
            <Button
              href={ACCOUNT_PATHS.new}
              navigate={navigate}
              variant="secondary"
              data-e2e="transactions-add-account"
            >
              {t.t(`Transactions.addAccount`)}
            </Button>
          }
        />
      </div>
    )
  }
  return (
    <div data-e2e="transactions-empty">
      <ListEmpty
        title={t.t(`Transactions.empty`)}
        description={props.newKey
          ? t.t(`Transactions.emptyHint`, { key: props.newKey })
          : t.t(`Transactions.emptyHintNoKey`)}
        action={
          <Button
            href={TRANSACTION_PATHS.new}
            navigate={navigate}
            variant="secondary"
            data-e2e="transaction-new-empty"
          >
            {t.t(`Transactions.add`)}
          </Button>
        }
      />
    </div>
  )
}

/** The search, the account, category and kind menus, the date range and how many entries show. */
function TransactionsFilterBar(
  props: TransactionsScreenProps & { count: number },
): JSX.Element {
  const t = useAppText()
  const { filters } = props
  const change = (next: Partial<TransactionFilters>) => props.onFiltersChange?.(next)
  const menus: FilterBarMenu[] = []
  if (props.accounts.length > 1) {
    menus.push({
      id: "account",
      label: t.t(`Transactions.account`),
      anyLabel: t.t(`Transactions.allAccounts`),
      options: props.accounts.map((account) => ({ value: account.id, label: account.name })),
      value: filters.accountId,
      onChange: (accountId) => change({ accountId }),
    })
  }
  if (props.categories.length > 0) {
    menus.push({
      id: "category",
      label: t.t(`Transactions.category`),
      anyLabel: t.t(`Transactions.allCategories`),
      options: props.categories.map((category) => ({ value: category.id, label: category.name })),
      value: filters.categoryId,
      onChange: (categoryId) => change({ categoryId }),
    })
  }
  const tags = props.tags ?? []
  if (tags.length > 0) {
    const entries = props.rows.filter((row) => !isTransfer(row)) as TransactionRow[]
    const counts = new Map<string, number>()
    for (const row of entries) {
      for (const id of new Set(row.tagIds)) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    menus.push({
      id: "tag",
      label: t.t(`Transactions.tag`),
      anyLabel: t.t(`Transactions.allTags`),
      options: tags.map((tag) => ({
        value: tag.id,
        label: tag.name,
        count: counts.get(tag.id) ?? 0,
      })),
      value: filters.tagId,
      onChange: (tagId) => change({ tagId }),
    })
  }
  menus.push({
    id: "kind",
    label: t.t(`Transactions.kind`),
    anyLabel: t.t(`Transactions.anyKind`),
    options: [
      { value: String(TransactionKind.EXPENSE), label: t.t(`Transactions.expenses`) },
      { value: String(TransactionKind.INCOME), label: t.t(`Transactions.income`) },
      { value: String(TRANSFERS_KIND), label: t.t(`Transactions.transfers`) },
    ],
    value: filters.kind === null ? null : String(filters.kind),
    onChange: (kind) => change({ kind: kind === null ? null : Number(kind) as ListKind }),
  })
  // Only an overview card's link sets this, so it is offered only to be taken off again.
  if (filters.counts !== null) {
    menus.push({
      id: "counts",
      label: t.t(`Transactions.countedAs`),
      options: [
        { value: String(CategoryKind.EXPENSE), label: t.t(`MoneyWidgets.spendingTitle`) },
        { value: String(CategoryKind.INCOME), label: t.t(`MoneyWidgets.incomeTitle`) },
      ],
      value: String(filters.counts),
      onChange: (counts) =>
        change({ counts: counts === null ? null : Number(counts) as CategoryKind }),
    })
  }
  return (
    <div class="flex flex-col gap-3" data-e2e="transactions-filter-bar">
      <FilterBar
        search={{
          value: filters.q,
          onChange: (q) => change({ q }),
          label: t.t(`Transactions.search`),
          placeholder: t.t(`Transactions.search`),
        }}
        filters={menus}
        onClear={props.onClearFilters}
        clearLabel={t.t(`Transactions.clearFilters`)}
      />
      {
        /* The date range sits under the menus. On a phone each label sits above its field, two
          fields to a row, so "From date" never wraps; wider, the labels sit beside the fields at
          the menus' height, and the count closes the row. */
      }
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <div class="grid w-full grid-flow-col grid-cols-2 grid-rows-[auto_auto] gap-x-3 gap-y-1 sm:flex sm:w-auto sm:min-w-0 sm:items-center sm:gap-2">
          <label for="transactions-from" class="text-muted sm:whitespace-nowrap">
            {t.t(`Transactions.from`)}
          </label>
          <Input
            id="transactions-from"
            type="date"
            name="from"
            class="h-11 min-w-0 text-sm sm:h-8 sm:w-40"
            value={filters.from}
            max={filters.to || undefined}
            onChange={(e) => change({ from: e.currentTarget.value })}
            data-e2e="transactions-from"
          />
          <label for="transactions-to" class="text-muted sm:whitespace-nowrap">
            {t.t(`Transactions.to`)}
          </label>
          <Input
            id="transactions-to"
            type="date"
            name="to"
            class="h-11 min-w-0 text-sm sm:h-8 sm:w-40"
            value={filters.to}
            min={filters.from || undefined}
            onChange={(e) => change({ to: e.currentTarget.value })}
            data-e2e="transactions-to"
          />
        </div>
        <p aria-live="polite" class="text-muted tabular-nums" data-e2e="transactions-count">
          {t.t(filters.kind === TRANSFERS_KIND ? `Transfers.count` : `Transactions.count`, {
            count: props.count,
          })}
        </p>
      </div>
    </div>
  )
}

/** Approximate heights until the list measures each heading and row. */
const ESTIMATES = { heading: 40, row: 76 }

type DayItem =
  | { kind: "heading"; key: string; date: string; first: boolean }
  | { kind: "row"; key: string; row: ListRow; heading: string; first: boolean; last: boolean }

/** Window individual entries, even when a whole import falls on one day. */
function Days(
  props: TransactionsScreenProps & { rows: ListRow[]; discard?: DiscardControl },
): JSX.Element {
  const t = useAppText()
  const { locale } = useFormat()
  const accountId = props.filters.accountId
  const items = useMemo(() => {
    const items: DayItem[] = []
    for (const { date, rows } of byDay(props.rows)) {
      const heading = `transactions-day-${date}-${rows[0].id}`
      items.push({ kind: "heading", key: heading, date, first: items.length === 0 })
      rows.forEach((row, index) => {
        items.push({
          kind: "row",
          key: row.id,
          row,
          heading,
          first: index === 0,
          last: index === rows.length - 1,
        })
      })
    }
    return items
  }, [props.rows])
  return (
    <VirtualList
      items={items}
      estimates={ESTIMATES}
      renderItem={(item) => {
        if (item.kind === "heading") {
          return (
            <section class={item.first ? "pb-2" : "pt-4 pb-2"}>
              <h2
                id={item.key}
                class="px-1 text-xs font-semibold uppercase tracking-wide text-muted"
              >
                {relativeDayLabel(item.date, props.today, locale)}
              </h2>
            </section>
          )
        }
        const { row, heading, first, last } = item
        // Join the card edges at row boundaries, leaving one divider between neighbours.
        return (
          <Card
            class={`${first ? "" : "rounded-t-none"} ${last ? "" : "rounded-b-none border-b-0"}`}
            style={{ clipPath: `inset(${first ? -16 : 0}px -16px ${last ? -16 : 0}px)` }}
          >
            <ul
              aria-labelledby={heading}
              data-e2e="transaction-list"
              class={`${first ? "*:rounded-t-[var(--radius-primary,0.5rem)]" : ""} ${
                last ? "*:rounded-b-[var(--radius-primary,0.5rem)]" : ""
              }`}
            >
              {isTransfer(row)
                ? (
                  <TransferListRow
                    row={row}
                    today={props.today}
                    accountId={accountId}
                    navigate={props.navigate}
                    describedBy={row.gone ? `transfer-problem-${row.id}` : undefined}
                  >
                    {row.gone && (
                      <Refused
                        id={row.id}
                        problem={`transfer-problem-${row.id}`}
                        message={t.t(`TransferSync.accountGone`)}
                        pickHref={TRANSFER_PATHS.transfer(row.id)}
                        pickLabel={t.t(`Transactions.pickAccount`)}
                        navigate={props.navigate}
                        discard={props.discard}
                      />
                    )}
                  </TransferListRow>
                )
                : (
                  <Row
                    row={row}
                    today={props.today}
                    tags={props.tags ?? []}
                    navigate={props.navigate}
                    discard={props.discard}
                  />
                )}
            </ul>
          </Card>
        )
      }}
    />
  )
}

/** "Expense of €4.50 in Coffee, Today": what a screen reader says for a row. */
export function rowName(
  t: Translator<string>,
  row: TransactionRow,
  locale: string,
  today: string,
): string {
  return t.t(`Transactions.rowName`, {
    kind: row.kind === TransactionKind.INCOME
      ? t.t(`TransactionEditor.income`)
      : t.t(`TransactionEditor.expense`),
    amount: money(Math.abs(row.amount), row.currency, locale),
    category: rowCategory(t, row),
    date: relativeDayLabel(row.date, today, locale),
  })
}

function money(amount: number, currency: string, locale: string): string {
  return formatMoney(amount, currency, locale, { decimals: amountDecimals(currency) })
}

/**
 * One entry, a link to its page: the category and the amount, then the memo, the account and who
 * added it. An entry in another currency than its account's shows the account's amount too. A
 * queued entry the server refused because its account or category is gone says so under it, with
 * a way to pick another one (its page) or to discard it.
 */
function Row(
  { row, today, tags, navigate, discard }: {
    row: TransactionRow
    today: string
    tags: readonly TagRow[]
    navigate?: Navigate
    discard?: DiscardControl
  },
): JSX.Element {
  const t = useAppText()
  const { locale } = useFormat()
  const meta = [row.memo, row.accountName, row.author].filter((part) => part)
  const problem = `transaction-problem-${row.id}`
  const tagged = `transaction-tags-${row.id}`
  const details = `transaction-meta-${row.id}`
  const converted = `transaction-account-amount-${row.id}`
  const otherCurrency = row.currency !== row.accountCurrency
  // The link's name is the row's summary; its memo line, the account's amount, its tags' names and
  // a refusal are read after it. The labels' own list is named "Tags", which a description would
  // read instead of the names.
  const tagNames = tags.filter((tag) => row.tagIds?.includes(tag.id)).map((tag) => tag.name)
  const shownTags = tagNames.length > 0
  const describedBy = [
    meta.length > 0 && details,
    otherCurrency && converted,
    shownTags && tagged,
    row.gone && problem,
  ].filter(Boolean).join(" ")
  return (
    <li data-e2e={`transaction-${row.id}`}>
      <Link
        href={TRANSACTION_PATHS.transaction(row.id)}
        navigate={navigate}
        aria-label={rowName(t, row, locale, today)}
        aria-describedby={describedBy || undefined}
        class="flex min-h-14 items-start gap-3 px-4 py-3 hover:bg-hover focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:px-6"
        data-e2e="transaction-row"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          {/* A split row wraps whole: a clamp would cut "+ 2 more" off a long name. */}
          {/* Its message isolates the name; a <bdi> around it all would misorder it in Arabic. */}
          <span
            class={`break-words font-medium ${row.otherParts ? `` : `line-clamp-2`}`}
            data-e2e="transaction-category"
          >
            {row.otherParts ? rowCategory(t, row) : <bdi>{row.categoryName}</bdi>}
          </span>
          {meta.length > 0 && (
            <span
              id={details}
              class="line-clamp-2 break-words text-sm text-muted"
              data-e2e="transaction-meta"
            >
              {meta.map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && " · "}
                  <bdi>{part}</bdi>
                </Fragment>
              ))}
            </span>
          )}
          {shownTags && (
            <div data-e2e="transaction-tags">
              <span id={tagged} class="sr-only" translate={false}>{tagNames.join(", ")}</span>
              <NoteTags tagIds={row.tagIds} tags={tags} max={ROW_TAGS} />
            </div>
          )}
        </div>
        <div class="flex shrink-0 flex-col items-end gap-1 text-end">
          <EntryAmount
            amount={row.amount}
            currency={row.currency}
            class="font-medium"
          />
          {otherCurrency && (
            <span id={converted} class="text-sm text-muted" data-e2e="transaction-account-amount">
              {row.queued && row.converted
                ? t.t(`Transactions.convertLater`)
                : t.t(row.converted ? `Transactions.convertedIn` : `Transactions.amountIn`, {
                  amount: money(row.accountAmount, row.accountCurrency, locale),
                  account: row.accountName,
                })}
            </span>
          )}
        </div>
      </Link>
      {row.gone && (
        <Refused
          id={row.id}
          problem={problem}
          message={t.t(
            row.gone === "account" ? `TransactionSync.accountGone` : `TransactionSync.categoryGone`,
          )}
          pickHref={TRANSACTION_PATHS.transaction(row.id, row.gone)}
          pickLabel={t.t(
            row.gone === "account" ? `Transactions.pickAccount` : `Transactions.pickCategory`,
          )}
          navigate={navigate}
          discard={discard}
        />
      )}
    </li>
  )
}

/**
 * Under a queued entry's or transfer's row that the server refused because something it names is
 * gone: the reason (`problem` is its id, for the row's link to name), a way to pick another one on
 * its page, and Discard.
 */
function Refused(
  { id, problem, message, pickHref, pickLabel, navigate, discard }: {
    id: string
    problem: string
    message: string
    pickHref: string
    pickLabel: string
    navigate?: Navigate
    discard?: DiscardControl
  },
): JSX.Element {
  const t = useAppText()
  return (
    <div class="flex flex-col gap-2 px-4 pb-3 sm:px-6" data-e2e="transaction-conflict">
      <p class="flex items-start gap-2 text-sm text-danger">
        <IconExclamationCircle class="mt-px size-4 shrink-0" />
        <span id={problem} data-e2e="transaction-conflict-message">{message}</span>
      </p>
      <div class="flex flex-wrap gap-2">
        <Button
          href={pickHref}
          navigate={navigate}
          variant="secondary"
          class="min-h-11 sm:min-h-9"
          data-e2e="transaction-conflict-pick"
        >
          {pickLabel}
        </Button>
        {discard && (
          <Button
            type="button"
            variant="outline"
            class="min-h-11 sm:min-h-9"
            data-e2e="transaction-conflict-discard"
            onClick={(event) => discard.ask(id, event.currentTarget)}
          >
            {t.t(`Transactions.discard`)}
          </Button>
        )}
      </div>
      {discard?.failedId === id && (
        <p
          role="alert"
          class="flex items-start gap-2 text-sm text-danger"
          data-e2e="transaction-discard-failed"
        >
          <IconExclamationCircle class="mt-px size-4 shrink-0" />
          {t.t(`Transactions.discardFailed`)}
        </p>
      )}
    </div>
  )
}

/** The deleted entries and transfers with Restore, and when they go for good. */
function Trash(
  props: Omit<TransactionsScreenProps, "rows"> & { rows: readonly ListRow[] },
): JSX.Element {
  const t = useAppText()
  const { locale } = useFormat()
  const canWrite = props.group!.canWrite
  // A deleted transfer can arrive before the accounts are read; with neither account known it
  // has no currency to show its amount in, so it waits until they are.
  const rows = props.rows.filter((row) => !isTransfer(row) || row.fromCurrency !== ``)
  return (
    <>
      <div class="flex flex-col gap-2 text-sm text-muted">
        <p data-e2e="transactions-deleted-hint">
          {t.t(`Transactions.deletedHint`, { days: TRANSACTION_RESTORE_DAYS })}
        </p>
        {props.deletedFull && (
          <p data-e2e="transactions-deleted-full">
            {t.t(`Transactions.deletedFull`, {
              transactions: TRANSACTION_DELETED_LIST_MAX,
              transfers: TRANSFER_DELETED_LIST_MAX,
            })}
          </p>
        )}
      </div>
      {rows.length === 0
        ? (
          <ListEmpty
            title={props.loading ? t.t(`Transactions.loading`) : t.t(`Transactions.deletedEmpty`)}
          />
        )
        : (
          <ListCard dataE2E="transaction-trash">
            {rows.map((row) => {
              const transfer = isTransfer(row)
              const label = transfer
                ? t.t(`TransferRow.what`, {
                  amount: moneyText(row.sentAmount, row.fromCurrency, locale),
                  from: row.fromAccountName,
                  to: row.toAccountName,
                })
                : t.t(`Transactions.amountInCategory`, {
                  amount: money(Math.abs(row.amount), row.currency, locale),
                  category: rowCategory(t, row),
                })
              return (
                <li
                  key={row.id}
                  class="flex min-h-14 items-center gap-3 px-4 py-3 sm:px-6"
                  data-e2e={`${transfer ? `transfer` : `transaction`}-${row.id}`}
                >
                  <div class="flex min-w-0 flex-1 flex-col gap-1">
                    {transfer
                      ? <TransferAccounts from={row.fromAccountName} to={row.toAccountName} />
                      : (
                        <span
                          class={`break-words font-medium ${row.otherParts ? `` : `line-clamp-2`}`}
                        >
                          {row.otherParts ? rowCategory(t, row) : <bdi>{row.categoryName}</bdi>}
                        </span>
                      )}
                    {row.deletedAt && (
                      <span class="text-sm text-muted">
                        <Rich
                          parts={t.parts(`Transactions.deletedOn`, { date: `` })}
                          tags={{ date: () => <When at={row.deletedAt!} /> }}
                        />
                      </span>
                    )}
                  </div>
                  {transfer
                    ? (
                      <MoneyDisplay
                        amount={row.sentAmount}
                        currency={row.fromCurrency}
                        decimals={amountDecimals(row.fromCurrency)}
                        tone="plain"
                        class="shrink-0 tabular-nums"
                      />
                    )
                    : <EntryAmount amount={row.amount} currency={row.currency} class="shrink-0" />}
                  {canWrite && props.onRestore && (
                    <Button
                      type="button"
                      variant="outline"
                      class="min-h-11 shrink-0 sm:min-h-9"
                      onClick={() => props.onRestore!(row.id)}
                      busy={props.pendingId === row.id}
                      busyLabel={t.t(`Transactions.restoring`)}
                      aria-label={t.t(`Transactions.restoreNamed`, { name: label })}
                      data-e2e="transaction-restore"
                    >
                      {t.t(`Transactions.restore`)}
                    </Button>
                  )}
                </li>
              )
            })}
          </ListCard>
        )}
    </>
  )
}

/** The page's content, in the column the app's frame sets: never a width of its own. */
function Page({ children }: { children?: ComponentChildren }): JSX.Element {
  return <div class="flex flex-col gap-8">{children}</div>
}

/**
 * The Discard of a refused entry's row: `ask` opens the question before it, from the button that
 * asked; `failedId` is the entry whose last discard failed, which says so under its buttons.
 */
interface DiscardControl {
  ask: (id: string, button: HTMLElement) => void
  failedId: string | null
}

/** Where focus goes once a discarded row is gone: the next row's link, else the page heading. */
interface FocusAfterDiscard {
  id: string
  next: HTMLElement | null
  heading: HTMLElement | null
}

/**
 * Discard behind a confirmation: the entry never reached the server, so nothing brings it back.
 * Cancel leaves focus on the Discard button (the dialog restores it). A confirmed discard moves
 * focus, once the row has left the list, to the row after it (or before it, at the end), or to
 * the page heading when none is left, since the button that had it is gone. A failed discard
 * keeps the row and says so under it.
 */
function useDiscard(
  props: TransactionsScreenProps,
): { control?: DiscardControl; dialog: JSX.Element | null } {
  const t = useAppText()
  const [asking, setAsking] = useState<{ id: string; button: HTMLElement } | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  const [focusAfter, setFocusAfter] = useState<FocusAfterDiscard | null>(null)
  useEffect(() => {
    if (!focusAfter || props.rows.some((row) => row.id === focusAfter.id)) return
    const heading = focusAfter.heading
    if (heading && !heading.hasAttribute(`tabindex`)) heading.tabIndex = -1
    const target = focusAfter.next?.isConnected ? focusAfter.next : heading
    target?.focus()
    setFocusAfter(null)
  }, [focusAfter, props.rows])
  const onDiscard = props.onDiscard
  if (!onDiscard) return { dialog: null }
  const confirm = () => {
    if (!asking) return
    const { id, button } = asking
    setAsking(null)
    const page = button.closest(`main`) ?? button.ownerDocument
    const links = [
      ...page.querySelectorAll<HTMLElement>(
        `a[data-e2e=transaction-row], a[data-e2e=transfer-row]`,
      ),
    ]
    const at = links.findIndex((link) => link.closest(`li`) === button.closest(`li`))
    setFocusAfter({
      id,
      next: links[at + 1] ?? links[at - 1] ?? null,
      heading: page.querySelector<HTMLElement>(`h1`),
    })
    onDiscard(id).catch(() => {
      setFocusAfter(null)
      setFailedId(id)
    })
  }
  return {
    control: {
      ask: (id, button) => {
        setFailedId(null)
        setAsking({ id, button })
      },
      failedId,
    },
    dialog: asking && (
      <ConfirmDialog
        title={t.t(`Transactions.discardTitle`)}
        message={t.t(`Transactions.discardMessage`)}
        confirmLabel={t.t(`Transactions.discardConfirm`)}
        cancelLabel={t.t(`Transactions.discardCancel`)}
        tone="danger"
        onConfirm={confirm}
        onCancel={() => setAsking(null)}
        dataE2E="transaction-discard-dialog"
        confirmDataE2E="transaction-discard-confirm"
        cancelDataE2E="transaction-discard-cancel"
      />
    ),
  }
}

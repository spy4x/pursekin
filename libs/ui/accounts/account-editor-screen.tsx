import type { ComponentChildren, JSX } from "preact"
import { useEffect, useMemo, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { CurrencyField } from "@spy4x/preact-ui/currency-field"
import { DropdownItem } from "@spy4x/preact-ui/dropdown"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { Input, Select } from "@spy4x/preact-ui/input"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { Stack } from "@spy4x/preact-ui/layout"
import { MoneyDisplay } from "@spy4x/preact-ui/money-display"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { Notice } from "@spy4x/preact-ui/notice"
import { PageAction, PageHeader } from "@spy4x/preact-ui/page-header"
import { IconPencilSquare } from "@spy4x/preact-icons"
import { FactList } from "@spy4x/preact-ui/fact-list"
import { TagInput } from "@spy4x/preact-ui/tag-input"
import { isolate } from "@spy4x/preact-ui/bdi"
import { currencyOptions, formatMoney } from "@spy4x/platform/universal/money-core"
import {
  ACCOUNT_AMOUNT_MAX,
  ACCOUNT_NAME_MAX_LENGTH,
  AccountKind,
  isValuedKind,
} from "@domain/accounts"
import { amountDecimals, balanceInCurrency, COINS, isCoin } from "@domain/money"
import { ListEmpty, NoGroup, type NotesGroup, useWaited } from "../notes/notes-screen.tsx"
import { type AccountRow, BalanceTooLarge, kindName, kindOptions } from "./account-parts.tsx"
import { FORM_WIDTH } from "../notes/tag-editor-screen.tsx"
import { ACCOUNT_PATHS, IMPORT_PATHS, type Navigate, ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { type Message, messageText } from "../shell/message.ts"
import { PlanRefusalNotice } from "../billing/plan-refusal.tsx"
import { BANK_STATEMENT_IMPORT_KIND } from "@domain/transactions"
import type { PlanRefusal } from "@domain/billing"

/** What the account's fields show: what the person typed, or the account as saved. */
export interface AccountFormValue {
  name: string
  kind: AccountKind
  /** `null` until a currency is chosen. */
  currency: string | null
  /** In the currency's smallest unit; `null` while the field is empty. */
  startingBalance: number | null
  /** The person's other words for it, which search matches too. */
  aliases: string[]
}

/** The errors of the account editor: per field, and for the form as a whole. */
export interface AccountFormErrors {
  name: Message | null
  /** A refusal of the aliases: too many, too long, or a character that is not allowed. */
  aliases?: Message | null
  currency: Message | null
  /** A saved account's amount was left empty. */
  startingBalance?: Message | null
  form: Message | null
  /** The household's plan refused the new account; shown with a way to the plan. */
  plan?: PlanRefusal | null
}

export interface AccountEditorScreenProps {
  /** `null` while the group is not known yet (loading), or when the person is not a member. */
  group: NotesGroup | null
  /** The group, or the edited account, is still being read. */
  loading: boolean
  /** The account is not in this household: gone, never there, or another household's. */
  notFound: boolean
  /** The account being edited, as saved, or `null` on the create page. */
  account: AccountRow | null
  value: AccountFormValue
  onChange?: (value: AccountFormValue) => void
  errors: AccountFormErrors
  /** Why a change from the page's menu was refused, or the accounts not read: shown next to the menu. */
  listError?: Message | null
  saving: boolean
  /** The fields differ from the saved account; an existing account shows Save only then. */
  dirty: boolean
  onSave?: () => void
  onRevert?: () => void
  /** The currencies the household's accounts use, offered first in the picker. */
  recentCurrencies?: readonly string[]
  /** A change from the page's menu is in flight. */
  pending?: boolean
  onArchive?: (archived: boolean) => void
  onSetDefault?: (isDefault: boolean) => void
  onDelete?: () => void
  /** The device has no network: changes are refused until it is back, which the page says. */
  offline?: boolean
  /** Opens "Update value" for a saved asset or liability; left out for a viewer. */
  onUpdateValue?: () => void
  /** `u` opens "Update value" (single-key shortcuts are on): the action shows the key. */
  valueKey?: boolean
  /** What sits below the form: an investment account's positions. */
  positions?: ComponentChildren
  navigate?: Navigate
}

/**
 * One account on a page of its own, at `/accounts/new` and `/accounts/:id`: name, aliases, kind,
 * currency and starting balance, nothing else. The starting balance is typed in the chosen currency and refuses
 * more decimals than it has. A saved account's header shows its balance, and its menu holds "Make
 * default", "Archive" and "Delete". A viewer sees the fields read-only.
 */
export function AccountEditorScreen(props: AccountEditorScreenProps): JSX.Element {
  const { group, navigate } = props
  const t = useAppText()
  const back = { href: ACCOUNT_PATHS.list, label: t.t(`AccountEditor.back`) }
  const waited = useWaited(props.loading)
  if (!group || props.notFound || (props.loading && !props.account)) {
    return (
      <Page>
        <PageHeader
          back={back}
          navigate={navigate}
          title={t.t(`AccountEditor.title`)}
          subtitle={group?.name}
        />
        {!group && !props.loading && <NoGroup loading={false} navigate={navigate} />}
        {group && props.notFound && (
          <div data-e2e="account-not-found">
            <ListEmpty
              title={t.t(`AccountEditor.notFound`)}
              description={messageText(t, props.errors.form ?? props.listError ?? null) ??
                t.t(`AccountEditor.notFoundHint`)}
              action={
                <Button href={ACCOUNT_PATHS.list} navigate={navigate} variant="outline">
                  {t.t(`AccountEditor.back`)}
                </Button>
              }
            />
          </div>
        )}
        {props.loading && waited && (
          <div data-e2e="account-loading">
            <p role="status" class="sr-only">{t.t(`AccountEditor.loading`)}</p>
            <LoadingSkeleton rows={2} class={FORM_WIDTH} />
          </div>
        )}
      </Page>
    )
  }
  return <Editor {...props} group={group} />
}

function Editor(props: AccountEditorScreenProps & { group: NotesGroup }): JSX.Element {
  const { group, account, value, onChange, errors, saving, navigate } = props
  const t = useAppText()
  const canWrite = group.canWrite
  // A refused save focuses the first field with an error, in the page's order. `attempt` makes the
  // same refusal focus again; the errors object is new on every render, so it cannot say that.
  const [attempt, setAttempt] = useState(0)
  const fields = useRef<HTMLFieldSetElement>(null)
  const refused = errors.name
    ? "account-name"
    : errors.aliases
    ? "account-aliases"
    : errors.currency
    ? "account-currency"
    : errors.startingBalance
    ? "account-starting-balance"
    : null
  useEffect(() => {
    if (refused) fields.current?.querySelector<HTMLElement>(`#${refused}`)?.focus()
  }, [attempt, refused])
  // A crypto account offers only the listed coins, every other kind only ISO currencies.
  const crypto = value.kind === AccountKind.CRYPTO
  // The saved kind decides, not the draft: a kind changed in the form is not saved yet.
  const valued = account !== null && isValuedKind(account.kind)
  const options = useMemo(
    () => currencyOptions(t.language, COINS).filter((option) => isCoin(option.code) === crypto),
    [t.language, crypto],
  )
  const { locale } = useFormat()
  /** Says why a currency change emptied the starting balance, until the person types one. */
  const [cleared, setCleared] = useState<string | null>(null)
  /** Says what a kind switch emptied, until the person chooses a currency or switches again. */
  const [kindCleared, setKindCleared] = useState<string | null>(null)
  function changeCurrency(currency: string | null): void {
    const { startingBalance: amount, currency: from } = value
    // The saved currency hides an asset's amount again, so the saved amount returns with it.
    const kept = valued && currency === account.currency
      ? account.startingBalance
      : balanceInCurrency(amount, from, currency)
    setKindCleared(null)
    setCleared(
      kept === undefined && amount !== null && from !== null && currency !== null
        ? t.t(`AccountEditor.amountCleared`, {
          amount: formatMoney(amount, from, locale, { decimals: amountDecimals(from) }),
          currency,
        })
        : null,
    )
    onChange?.({ ...value, currency, startingBalance: kept ?? null })
  }
  /** A kind the chosen currency does not fit (a coin on a bank account) empties the currency. */
  function changeKind(kind: AccountKind): void {
    const { startingBalance: amount, currency } = value
    const wantsCoin = kind === AccountKind.CRYPTO
    const fits = currency === null || isCoin(currency) === wantsCoin
    setCleared(null)
    if (account && (currency === null || !fits) && isCoin(account.currency) === wantsCoin) {
      const { currency, startingBalance } = account
      setKindCleared(null)
      onChange?.({ ...value, kind, currency, startingBalance })
      return
    }
    setKindCleared(
      fits ? null : amount === null || amount === 0
        ? t.t(`AccountEditor.kindClearedCurrency`, {
          kind: kindName(t, kind),
          currency: isolate(currency),
        })
        : t.t(`AccountEditor.kindClearedAmount`, {
          kind: kindName(t, kind),
          currency: isolate(currency),
          amount: isolate(
            formatMoney(amount, currency, locale, { decimals: amountDecimals(currency) }),
          ),
        }),
    )
    onChange?.(
      fits ? { ...value, kind } : { ...value, kind, currency: null, startingBalance: null },
    )
  }
  // The server's error wins over the notice a kind switch left.
  const currencyError = messageText(t, errors.currency) ?? kindCleared
  const amountError = messageText(t, errors.startingBalance ?? null)
  const startingError = amountError ?? cleared
  const showFooter = canWrite && (account === null || props.dirty)
  const action = valued && !account.archived && canWrite && props.onUpdateValue && (
    <PageAction
      label={account.kind === AccountKind.LIABILITY
        ? t.t(`AccountValue.titleLiability`)
        : t.t(`AccountValue.titleAsset`)}
      Icon={IconPencilSquare}
      onClick={props.onUpdateValue}
      disabled={props.offline}
      keyshortcuts={props.valueKey ? [`u`] : undefined}
      dataE2E="account-update-value"
    />
  )
  // An existing asset's or liability's starting balance moves with each value update, so it means
  // nothing to a person; its balance is changed through "Update value" instead. A changed currency
  // shows the field, since it may have cleared the amount. There, and on a new one, the field is the
  // value today: the server refuses a new currency once an account has entries.
  const startingField = !valued || value.currency !== account.currency
  const valueToday = account === null || valued
  const startingLabel = valueToday && value.kind === AccountKind.ASSET
    ? t.t(`AccountEditor.valueNow`)
    : valueToday && value.kind === AccountKind.LIABILITY
    ? t.t(`AccountEditor.balanceNow`)
    : t.t(`AccountEditor.startingBalance`)
  const menu = canWrite && account && (
    <>
      {!account.archived && account.kind !== AccountKind.CRYPTO && (
        <DropdownItem
          href={IMPORT_PATHS.new(BANK_STATEMENT_IMPORT_KIND.id, { accountId: account.id })}
          navigate={navigate}
          dataE2E="account-editor-import"
        >
          {t.t(`Accounts.importStatement`)}
        </DropdownItem>
      )}
      {!account.archived && props.onSetDefault && (
        <DropdownItem
          onClick={() => props.onSetDefault!(!account.isDefault)}
          disabled={props.pending}
          dataE2E="account-editor-default"
        >
          {account.isDefault ? t.t(`Accounts.clearDefault`) : t.t(`Accounts.makeDefault`)}
        </DropdownItem>
      )}
      {props.onArchive && (
        <DropdownItem
          onClick={() => props.onArchive!(!account.archived)}
          disabled={props.pending}
          dataE2E="account-editor-archive"
        >
          {account.archived ? t.t(`Accounts.unarchive`) : t.t(`Accounts.archive`)}
        </DropdownItem>
      )}
      {props.onDelete && (
        <DropdownItem
          onClick={props.onDelete}
          disabled={props.pending}
          danger
          dataE2E="account-editor-delete"
        >
          {t.t(`Accounts.delete`)}
        </DropdownItem>
      )}
    </>
  )
  // The library's plain title truncates to one line; a long account name wraps to two instead, as
  // the spec's lists do, and the full name stays the heading's tooltip. No `block` on the span: it
  // would replace the clamp's own display and let the name run past two lines.
  return (
    <Page>
      <PageHeader
        back={{ href: ACCOUNT_PATHS.list, label: t.t(`AccountEditor.back`) }}
        navigate={navigate}
        title={account ? account.name : t.t(`AccountEditor.new`)}
        heading={
          <span dir="auto" class="line-clamp-2 break-words [text-align:match-parent]">
            {account ? account.name : t.t(`AccountEditor.new`)}
          </span>
        }
        titleDataE2E="account-title"
        subtitle={account ? <Summary account={account} /> : group.name}
        subtitleDataE2E="account-summary"
        action={action}
        menuDataE2E="account-editor-menu"
        menu={menu}
      />
      <ErrorState message={messageText(t, props.listError ?? null)} />
      {canWrite && props.offline && (
        <div data-e2e="account-offline">
          <Notice title={t.t(`AccountEditor.offlineTitle`)}>{t.t(`AccountEditor.offline`)}</Notice>
        </div>
      )}
      {!canWrite && (
        <p class="text-sm text-muted" data-e2e="account-read-only">
          {t.t(`Accounts.readOnly`)}
        </p>
      )}
      <ScreenForm
        pending={saving}
        onSubmit={() => {
          if (account !== null && !props.dirty) return
          props.onSave?.()
          setAttempt((count) => count + 1)
        }}
      >
        <Stack class={FORM_WIDTH}>
          <fieldset ref={fields} disabled={!canWrite} class="contents">
            <Stack>
              <Field
                id="account-name"
                label={t.t(`AccountEditor.name`)}
                error={messageText(t, errors.name)}
                required
              >
                <Input
                  data-e2e="account-name-input"
                  name="name"
                  autocomplete="off"
                  maxLength={ACCOUNT_NAME_MAX_LENGTH}
                  placeholder={t.t(`AccountEditor.namePlaceholder`)}
                  value={value.name}
                  onInput={(e) => onChange?.({ ...value, name: e.currentTarget.value })}
                  required
                />
              </Field>
              {/* A viewer reads the aliases as text, as on a category: no chips to remove. */}
              {!canWrite && value.aliases.length > 0 && (
                <div data-e2e="account-aliases">
                  <FactList
                    facts={[{
                      label: t.t(`AccountEditor.aliases`),
                      value: (
                        <span class="inline-flex flex-wrap gap-x-2">
                          {value.aliases.map((alias) => <bdi key={alias}>{alias}</bdi>)}
                        </span>
                      ),
                    }]}
                  />
                </div>
              )}
              {canWrite && (
                <div data-e2e="account-aliases">
                  <Field
                    id="account-aliases"
                    label={t.t(`AccountEditor.aliases`)}
                    hint={t.t(`AccountEditor.aliasesHint`)}
                    error={messageText(t, errors.aliases ?? null)}
                  >
                    {(wiring) => (
                      <TagInput
                        id={wiring.id}
                        aria-describedby={wiring["aria-describedby"]}
                        aria-invalid={Boolean(errors.aliases)}
                        value={value.aliases}
                        onChange={(aliases) => onChange?.({ ...value, aliases })}
                        placeholder={t.t(`AccountEditor.aliasesPlaceholder`)}
                        tagsLabel={t.t(`AccountEditor.aliases`)}
                        removeLabel={(alias) =>
                          t.t(`AccountEditor.aliasRemove`, { alias: isolate(alias) })}
                        addedMessage={(alias) =>
                          t.t(`AccountEditor.aliasAdded`, { alias: isolate(alias) })}
                        removedMessage={(alias) =>
                          t.t(`AccountEditor.aliasRemoved`, { alias: isolate(alias) })}
                        duplicateMessage={(alias) =>
                          t.t(`AccountEditor.aliasDuplicate`, { alias: isolate(alias) })}
                      />
                    )}
                  </Field>
                </div>
              )}
              <Field id="account-kind" label={t.t(`AccountEditor.kind`)}>
                <Select
                  name="kind"
                  data-e2e="account-kind"
                  value={String(value.kind)}
                  onChange={(e) => changeKind(Number(e.currentTarget.value) as AccountKind)}
                  options={kindOptions(t)}
                />
              </Field>
              <Field
                id="account-currency"
                label={t.t(`AccountEditor.currency`)}
                error={currencyError}
                required
              >
                {
                  /* The wiring goes to the search input itself, not the test hook around it, so a
                    screen reader hears the message on the input. */
                }
                {(wiring) => (
                  <div data-e2e="account-currency-field">
                    <CurrencyField
                      id={wiring.id}
                      aria-describedby={wiring["aria-describedby"]}
                      aria-invalid={currencyError !== null}
                      value={value.currency}
                      onChange={changeCurrency}
                      options={options}
                      recent={props.recentCurrencies}
                    />
                  </div>
                )}
              </Field>
              {/* The test hook stays outside Field, which would wire a wrapper instead of the input. */}
              {startingField && (
                <div data-e2e="account-starting-balance">
                  <Field
                    id="account-starting-balance"
                    label={startingLabel}
                    error={startingError}
                    hint={value.currency === null
                      ? t.t(`AccountEditor.chooseCurrencyFirst`)
                      : value.kind === AccountKind.LIABILITY
                      ? t.t(`AccountEditor.liabilityHint`)
                      : value.kind === AccountKind.ASSET && valueToday
                      ? t.t(`AccountEditor.assetHint`)
                      : t.t(`AccountEditor.startingBalanceHint`)}
                  >
                    {(wiring) => (
                      <MoneyInput
                        id={wiring.id}
                        aria-describedby={wiring["aria-describedby"]}
                        aria-invalid={startingError !== null}
                        // An amount needs its currency's decimals to be drawn, so the field stays
                        // empty, and disabled, until a currency is chosen.
                        value={value.currency === null ? null : value.startingBalance}
                        onChange={(startingBalance) => {
                          setCleared(null)
                          onChange?.({ ...value, startingBalance })
                        }}
                        currency={value.currency ?? ""}
                        decimals={value.currency === null
                          ? undefined
                          : amountDecimals(value.currency)}
                        disabled={value.currency === null}
                        min={-ACCOUNT_AMOUNT_MAX}
                        max={ACCOUNT_AMOUNT_MAX}
                        placeholder="0"
                        invalidMessage={t.t(`AccountEditor.amountInvalid`)}
                        tooLargeMessage={t.t(`AccountEditor.amountTooLarge`)}
                        rangeMessage={() => t.t(`AccountEditor.amountTooLarge`)}
                        decimalsMessage={(decimals) =>
                          decimals === 0
                            ? t.t(`AccountEditor.amountNoDecimals`, {
                              currency: value.currency ?? "",
                            })
                            : t.t(`AccountEditor.amountDecimals`, {
                              count: decimals,
                              currency: value.currency ?? "",
                            })}
                      />
                    )}
                  </Field>
                </div>
              )}
            </Stack>
          </fieldset>
          {errors.plan
            ? <PlanRefusalNotice groupId={group.id} refusal={errors.plan} navigate={navigate} />
            : (
              <ErrorState
                message={messageText(t, errors.form) ?? (startingField ? null : amountError)}
              />
            )}
          {showFooter && (
            <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
              {account
                ? (
                  <Button
                    type="button"
                    variant="ghost"
                    class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                    data-e2e="account-cancel"
                    onClick={props.onRevert}
                  >
                    {t.t(`AccountEditor.discard`)}
                  </Button>
                )
                : (
                  <Button
                    href={ACCOUNT_PATHS.list}
                    navigate={navigate}
                    variant="ghost"
                    class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                    data-e2e="account-cancel"
                  >
                    {t.t(`AccountEditor.cancel`)}
                  </Button>
                )}
              <Button
                type="submit"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                data-e2e="account-save"
                busy={saving}
                busyLabel={account ? t.t(`AccountEditor.saving`) : t.t(`AccountEditor.creating`)}
              >
                {account ? t.t(`AccountEditor.save`) : t.t(`AccountEditor.create`)}
              </Button>
            </div>
          )}
        </Stack>
      </ScreenForm>
      {props.positions}
    </Page>
  )
}

/**
 * A saved account's balance, and "Default" or "Archived" when either holds. An asset with a value
 * date reads "Value €4,300.00 · as of 1 Dec 2026", a liability "Balance −€12,400.00 · as of …".
 */
function Summary({ account }: { account: AccountRow }): JSX.Element {
  const t = useAppText()
  const format = useFormat()
  const dated = !!account.valueSetOn && isValuedKind(account.kind)
  return (
    <span>
      {account.balance === null
        ? (
          <>
            {t.t(`AccountEditor.balance`)} <BalanceTooLarge />
          </>
        )
        : dated
        ? t.t(
          account.kind === AccountKind.LIABILITY
            ? `AccountEditor.balanceSummary`
            : `AccountEditor.valueSummary`,
          {
            amount: isolate(
              formatMoney(account.balance, account.currency, format.locale, {
                decimals: amountDecimals(account.currency),
              }),
            ),
            date: format.utc().date(account.valueSetOn!),
          },
        )
        : (
          <>
            {t.t(`AccountEditor.balance`)}{" "}
            <MoneyDisplay
              amount={account.balance}
              currency={account.currency}
              decimals={amountDecimals(account.currency)}
              tone="negative"
            />
          </>
        )}
      {account.isDefault && ` · ${t.t(`Accounts.defaultBadge`)}`}
      {account.archived && ` · ${t.t(`Accounts.archivedBadge`)}`}
    </span>
  )
}

/** The page's content, in the column the app's frame sets: never a width of its own. */
function Page({ children }: { children?: ComponentChildren }): JSX.Element {
  return <Stack gap="xl">{children}</Stack>
}

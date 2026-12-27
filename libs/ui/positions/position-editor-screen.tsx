import type { JSX } from "preact"
import { useMemo, useState } from "preact/hooks"
import { Isolated } from "@spy4x/preact-ui/bdi"
import { Button } from "@spy4x/preact-ui/button"
import { ConfirmDialog } from "@spy4x/preact-ui/confirm-dialog"
import { CurrencyField } from "@spy4x/preact-ui/currency-field"
import { DropdownItem } from "@spy4x/preact-ui/dropdown"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { Input } from "@spy4x/preact-ui/input"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { Stack } from "@spy4x/preact-ui/layout"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { PageHeader } from "@spy4x/preact-ui/page-header"
import { POSITION_COST_MAX } from "@domain/positions"
import { amountDecimals } from "@domain/money"
import { ListEmpty, NoGroup, type NotesGroup, useWaited } from "../notes/notes-screen.tsx"
import { FORM_WIDTH } from "../notes/tag-editor-screen.tsx"
import {
  positionCurrencyOptions,
  type PositionEditorErrors,
  type PositionEditorValue,
  type PositionRow,
} from "./position-parts.ts"
import { ACCOUNT_PATHS, type Navigate, ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { messageText } from "../shell/message.ts"
import { useCurrencyChange } from "../groups/currency-change.ts"

export interface PositionEditorScreenProps {
  group: NotesGroup | null
  /** The account the position belongs to: Back and Cancel lead to its page. */
  accountId: string
  /** The account's name, shown on Back; unknown while the accounts are read. */
  accountName?: string
  /** The account is not in this household: the page says so instead of a missing position. */
  accountMissing?: boolean
  loading: boolean
  /** The position is not in this account: deleted, never there, or another account's. */
  notFound: boolean
  /** The position being edited, or `null` on the create page. */
  position: PositionRow | null
  value: PositionEditorValue
  onChange?: (next: Partial<PositionEditorValue>) => void
  errors: PositionEditorErrors
  saving: boolean
  /** The fields differ from the saved position; an existing position shows Save only then. */
  dirty: boolean
  onSave?: () => void
  /** Deletes the position; called once the person confirmed. */
  onDelete?: () => void
  /** A delete is in flight. */
  pending?: boolean
  recentCurrencies?: readonly string[]
  navigate?: Navigate
}

/**
 * One position on a page of its own, at `/accounts/:id/positions/new` and `.../:positionId`: its
 * ticker, exchange, quantity, currency and average cost per unit. Delete sits in the page's menu
 * and asks first. A viewer sees the same fields, read-only.
 */
export function PositionEditorScreen(props: PositionEditorScreenProps): JSX.Element {
  const { group, position, value, errors, saving, navigate } = props
  const t = useAppText()
  const [asking, setAsking] = useState(false)
  const waited = useWaited(props.loading)
  const options = useMemo(() => positionCurrencyOptions(t.language), [t.language])
  const money = useCurrencyChange(value, [`averageCost`], (next) => props.onChange?.(next))
  const back = props.accountMissing
    ? { href: ACCOUNT_PATHS.list, label: t.t(`AccountEditor.back`) }
    : {
      href: ACCOUNT_PATHS.account(props.accountId),
      label: props.accountName ?? t.t(`AccountEditor.title`),
    }
  if (!group || props.notFound || (props.loading && !position)) {
    return (
      <Stack gap="xl">
        <PageHeader
          back={back}
          navigate={navigate}
          title={t.t(`PositionEditor.title`)}
          subtitle={group?.name}
        />
        {!group && !props.loading && <NoGroup loading={false} navigate={navigate} />}
        {group && props.notFound && (
          <div data-e2e="position-not-found">
            <ListEmpty
              title={props.accountMissing
                ? t.t(`AccountEditor.notFound`)
                : t.t(`PositionEditor.notFound`)}
              description={props.accountMissing
                ? t.t(`AccountEditor.notFoundHint`)
                : t.t(`PositionEditor.notFoundHint`)}
              action={
                <Button href={back.href} navigate={navigate} variant="outline">
                  {back.label}
                </Button>
              }
            />
          </div>
        )}
        {props.loading && waited && (
          <div data-e2e="position-loading">
            <p role="status" class="sr-only">{t.t(`PositionEditor.loading`)}</p>
            <LoadingSkeleton rows={4} class={FORM_WIDTH} />
          </div>
        )}
      </Stack>
    )
  }
  const { canWrite } = group
  const change = (next: Partial<PositionEditorValue>) => props.onChange?.(next)
  const showFooter = canWrite && (position === null || props.dirty)
  const decimals = amountDecimals(value.currency)
  return (
    <Stack gap="xl">
      <PageHeader
        back={back}
        navigate={navigate}
        title={position ? position.ticker : t.t(`PositionEditor.new`)}
        titleDataE2E="position-editor-title"
        subtitle={group.name}
        menuDataE2E="position-editor-menu"
        menu={canWrite && position && props.onDelete && (
          <DropdownItem
            onClick={() => setAsking(true)}
            disabled={props.pending}
            danger
            dataE2E="position-delete"
          >
            {t.t(`PositionEditor.delete`)}
          </DropdownItem>
        )}
      />
      {!canWrite && (
        <p class="text-sm text-muted" data-e2e="positions-read-only">
          {t.t(`Positions.readOnly`)}
        </p>
      )}
      <ScreenForm
        pending={saving}
        onSubmit={() => {
          if (showFooter) props.onSave?.()
        }}
      >
        <Stack class={FORM_WIDTH}>
          <fieldset disabled={!canWrite} class="contents">
            <div class="flex flex-col gap-4" data-e2e="position-editor">
              <Field
                id="position-ticker"
                label={t.t(`PositionEditor.ticker`)}
                error={messageText(t, errors.ticker)}
                required
              >
                <Input
                  name="ticker"
                  autocomplete="off"
                  autocapitalize="characters"
                  maxLength={16}
                  class="uppercase"
                  data-e2e="position-ticker"
                  value={value.ticker}
                  onInput={(e) => change({ ticker: e.currentTarget.value.toUpperCase() })}
                  required
                />
              </Field>
              <Field
                id="position-exchange"
                label={t.t(`PositionEditor.exchange`)}
                error={messageText(t, errors.exchange)}
              >
                <Input
                  name="exchange"
                  autocomplete="off"
                  autocapitalize="characters"
                  maxLength={32}
                  class="uppercase"
                  data-e2e="position-exchange"
                  value={value.exchange}
                  onInput={(e) => change({ exchange: e.currentTarget.value.toUpperCase() })}
                />
              </Field>
              <Field
                id="position-quantity"
                label={t.t(`PositionEditor.quantity`)}
                error={messageText(t, errors.quantity)}
                required
              >
                <Input
                  name="quantity"
                  inputMode="decimal"
                  autocomplete="off"
                  data-e2e="position-quantity"
                  value={value.quantity}
                  onInput={(e) => change({ quantity: e.currentTarget.value })}
                  required
                />
              </Field>
              {/* Above the cost: a new currency reads the cost typed so far in its units. */}
              <Field
                id="position-currency"
                label={t.t(`TransactionEditor.currency`)}
                error={messageText(t, errors.currency)}
                required
              >
                {(wiring) => (
                  <CurrencyField
                    id={wiring.id}
                    aria-describedby={wiring["aria-describedby"]}
                    value={value.currency}
                    onChange={money.changeCurrency}
                    options={options}
                    recent={props.recentCurrencies}
                  />
                )}
              </Field>
              <Field
                id="position-cost"
                label={t.t(`PositionEditor.averageCost`)}
                error={messageText(t, errors.averageCost) ?? money.cleared.averageCost}
              >
                {(wiring) => (
                  <MoneyInput
                    id={wiring.id}
                    aria-describedby={wiring["aria-describedby"]}
                    aria-invalid={errors.averageCost !== null || !!money.cleared.averageCost}
                    name="averageCost"
                    value={value.averageCost}
                    onChange={(averageCost) => {
                      money.typed(`averageCost`)
                      change({ averageCost })
                    }}
                    currency={value.currency}
                    decimals={decimals}
                    min={0}
                    max={POSITION_COST_MAX}
                    placeholder="0"
                    invalidMessage={t.t(`AccountEditor.amountInvalid`)}
                    tooLargeMessage={t.t(`AccountEditor.amountTooLarge`)}
                    rangeMessage={() => t.t(`AccountEditor.amountTooLarge`)}
                    decimalsMessage={(count: number) =>
                      count === 0
                        ? t.t(`AccountEditor.amountNoDecimals`, { currency: value.currency })
                        : t.t(`AccountEditor.amountDecimals`, { count, currency: value.currency })}
                  />
                )}
              </Field>
            </div>
          </fieldset>
          <ErrorState message={messageText(t, errors.form)} />
          {showFooter && (
            <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                href={back.href}
                navigate={navigate}
                variant="ghost"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                data-e2e="position-cancel"
              >
                {t.t(`TransactionEditor.cancel`)}
              </Button>
              <Button
                type="submit"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                data-e2e="position-save"
                busy={saving}
                busyLabel={t.t(`PositionEditor.saving`)}
              >
                {position ? t.t(`PositionEditor.save`) : t.t(`Positions.add`)}
              </Button>
            </div>
          )}
        </Stack>
      </ScreenForm>
      {asking && position && (
        <ConfirmDialog
          title={
            <Isolated
              message={(name) => t.t(`PositionEditor.deleteTitle`, { name })}
              value={position.ticker}
            />
          }
          message={t.t(`PositionEditor.deleteMessage`)}
          confirmLabel={t.t(`PositionEditor.delete`)}
          cancelLabel={t.t(`TransactionEditor.cancel`)}
          tone="danger"
          dataE2E="position-delete-dialog"
          confirmDataE2E="position-delete-confirm"
          cancelDataE2E="position-delete-cancel"
          onConfirm={() => {
            setAsking(false)
            props.onDelete?.()
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </Stack>
  )
}

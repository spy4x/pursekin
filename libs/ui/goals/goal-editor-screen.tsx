import type { ComponentChildren, JSX } from "preact"
import { useMemo, useState } from "preact/hooks"
import { Isolated } from "@spy4x/preact-ui/bdi"
import { Button } from "@spy4x/preact-ui/button"
import { Card } from "@spy4x/preact-ui/card"
import { ConfirmDialog } from "@spy4x/preact-ui/confirm-dialog"
import { CurrencyField } from "@spy4x/preact-ui/currency-field"
import { DropdownItem } from "@spy4x/preact-ui/dropdown"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { Input } from "@spy4x/preact-ui/input"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { Stack } from "@spy4x/preact-ui/layout"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { PageHeader } from "@spy4x/preact-ui/page-header"
import { dayLabel } from "@spy4x/time/locale"
import { GOAL_AMOUNT_MAX, GOAL_NAME_MAX_LENGTH } from "@domain/goals"
import { amountDecimals } from "@domain/money"
import { ListEmpty, NoGroup, type NotesGroup, useWaited } from "../notes/notes-screen.tsx"
import { FORM_WIDTH } from "../notes/tag-editor-screen.tsx"
import {
  goalAmount,
  goalCurrencyOptions,
  type GoalEditorErrors,
  type GoalEditorValue,
  type GoalRow,
} from "./goal-parts.ts"
import { GOAL_PATHS, type Navigate, ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { messageText } from "../shell/message.ts"
import { useCurrencyChange } from "../groups/currency-change.ts"

export interface GoalEditorScreenProps {
  group: NotesGroup | null
  loading: boolean
  /** The goal is not in this household: deleted, never there, or another household's. */
  notFound: boolean
  /** The goal being edited, or `null` on the create page. */
  goal: GoalRow | null
  value: GoalEditorValue
  onChange?: (next: Partial<GoalEditorValue>) => void
  errors: GoalEditorErrors
  saving: boolean
  /** The fields differ from the saved goal; an existing goal shows Save only then. */
  dirty: boolean
  onSave?: () => void
  /** Deletes the goal; called once the person confirmed. */
  onDelete?: () => void
  /** A delete is in flight. */
  pending?: boolean
  recentCurrencies?: readonly string[]
  navigate?: Navigate
}

/**
 * One savings goal on a page of its own, at `/goals/new` and `/goals/:id`: its name, target, what
 * is saved, its currency and the date to reach it by. Delete sits in the page's menu and asks
 * first. A viewer sees the goal as text.
 */
export function GoalEditorScreen(props: GoalEditorScreenProps): JSX.Element {
  const { group, navigate } = props
  const t = useAppText()
  const back = { href: GOAL_PATHS.list, label: t.t(`GoalEditor.back`) }
  const waited = useWaited(props.loading)
  if (!group || props.notFound || (props.loading && !props.goal)) {
    return (
      <Stack gap="xl">
        <PageHeader
          back={back}
          navigate={navigate}
          title={t.t(`GoalEditor.title`)}
          subtitle={group?.name}
        />
        {!group && !props.loading && <NoGroup loading={false} navigate={navigate} />}
        {group && props.notFound && (
          <div data-e2e="goal-not-found">
            <ListEmpty
              title={t.t(`GoalEditor.notFound`)}
              description={t.t(`GoalEditor.notFoundHint`)}
              action={
                <Button href={GOAL_PATHS.list} navigate={navigate} variant="outline">
                  {t.t(`GoalEditor.back`)}
                </Button>
              }
            />
          </div>
        )}
        {props.loading && waited && (
          <div data-e2e="goal-loading">
            <p role="status" class="sr-only">{t.t(`GoalEditor.loading`)}</p>
            <LoadingSkeleton rows={4} class={FORM_WIDTH} />
          </div>
        )}
      </Stack>
    )
  }
  return group.canWrite
    ? <Editor {...props} group={group} back={back} />
    : <ReadOnly {...props} group={group} back={back} />
}

type Shown = GoalEditorScreenProps & {
  group: NotesGroup
  back: { href: string; label: string }
}

function Editor(props: Shown): JSX.Element {
  const { group, goal, value, errors, saving, navigate } = props
  const t = useAppText()
  const [asking, setAsking] = useState(false)
  const change = (next: Partial<GoalEditorValue>) => props.onChange?.(next)
  const money = useCurrencyChange(value, [`targetAmount`, `savedAmount`], change)
  const options = useMemo(() => goalCurrencyOptions(t.language), [t.language])
  const decimals = amountDecimals(value.currency)
  const showFooter = goal === null || props.dirty
  /** The words a money field says when its text is not an amount of this currency. */
  const amountMessages = {
    invalidMessage: t.t(`AccountEditor.amountInvalid`),
    tooLargeMessage: t.t(`AccountEditor.amountTooLarge`),
    rangeMessage: () => t.t(`AccountEditor.amountTooLarge`),
    decimalsMessage: (count: number) =>
      count === 0
        ? t.t(`AccountEditor.amountNoDecimals`, { currency: value.currency })
        : t.t(`AccountEditor.amountDecimals`, { count, currency: value.currency }),
  }
  return (
    <Stack gap="xl">
      <PageHeader
        back={props.back}
        navigate={navigate}
        title={goal ? t.t(`GoalEditor.title`) : t.t(`GoalEditor.new`)}
        titleDataE2E="goal-editor-title"
        subtitle={group.name}
        menuDataE2E="goal-editor-menu"
        menu={goal && props.onDelete && (
          <DropdownItem
            onClick={() => setAsking(true)}
            disabled={props.pending}
            danger
            dataE2E="goal-delete"
          >
            {t.t(`GoalEditor.delete`)}
          </DropdownItem>
        )}
      />
      <ScreenForm
        pending={saving}
        onSubmit={() => {
          if (showFooter) props.onSave?.()
        }}
      >
        <Stack class={FORM_WIDTH}>
          <div class="flex flex-col gap-4" data-e2e="goal-editor">
            <Field
              id="goal-name"
              label={t.t(`GoalEditor.name`)}
              error={messageText(t, errors.name)}
              required
            >
              <Input
                name="name"
                autocomplete="off"
                maxLength={GOAL_NAME_MAX_LENGTH}
                data-e2e="goal-name"
                value={value.name}
                onInput={(e) => change({ name: e.currentTarget.value })}
                required
              />
            </Field>
            {/* Above the amounts: a new currency reads the amounts typed so far in its units. */}
            <Field
              id="goal-currency"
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
              id="goal-target"
              label={t.t(`GoalEditor.target`)}
              error={messageText(t, errors.targetAmount) ?? money.cleared.targetAmount}
              required
            >
              {(wiring) => (
                <MoneyInput
                  id={wiring.id}
                  aria-describedby={wiring["aria-describedby"]}
                  aria-invalid={errors.targetAmount !== null || !!money.cleared.targetAmount}
                  name="targetAmount"
                  class="text-lg"
                  value={value.targetAmount}
                  onChange={(targetAmount) => {
                    money.typed(`targetAmount`)
                    change({ targetAmount })
                  }}
                  currency={value.currency}
                  decimals={decimals}
                  min={0}
                  max={GOAL_AMOUNT_MAX}
                  placeholder="0"
                  {...amountMessages}
                />
              )}
            </Field>
            <Field
              id="goal-saved"
              label={t.t(`GoalEditor.saved`)}
              error={messageText(t, errors.savedAmount) ?? money.cleared.savedAmount}
            >
              {(wiring) => (
                <MoneyInput
                  id={wiring.id}
                  aria-describedby={wiring["aria-describedby"]}
                  aria-invalid={errors.savedAmount !== null || !!money.cleared.savedAmount}
                  name="savedAmount"
                  value={value.savedAmount}
                  onChange={(savedAmount) => {
                    money.typed(`savedAmount`)
                    change({ savedAmount })
                  }}
                  currency={value.currency}
                  decimals={decimals}
                  min={0}
                  max={GOAL_AMOUNT_MAX}
                  placeholder="0"
                  {...amountMessages}
                />
              )}
            </Field>
            <Field
              id="goal-date"
              label={t.t(`GoalEditor.date`)}
              error={messageText(t, errors.targetDate)}
              hint={t.t(`GoalEditor.dateHint`)}
            >
              <Input
                type="date"
                name="targetDate"
                class="min-w-0"
                data-e2e="goal-date"
                value={value.targetDate}
                onChange={(e) => change({ targetDate: e.currentTarget.value })}
              />
            </Field>
          </div>
          <ErrorState message={messageText(t, errors.form)} />
          {showFooter && (
            <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                href={props.back.href}
                navigate={navigate}
                variant="ghost"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                data-e2e="goal-cancel"
              >
                {t.t(`TransactionEditor.cancel`)}
              </Button>
              <Button
                type="submit"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                data-e2e="goal-save"
                busy={saving}
                busyLabel={t.t(`GoalEditor.saving`)}
              >
                {goal ? t.t(`GoalEditor.save`) : t.t(`GoalEditor.create`)}
              </Button>
            </div>
          )}
        </Stack>
      </ScreenForm>
      {asking && goal && (
        <ConfirmDialog
          title={
            <Isolated
              message={(name) => t.t(`GoalEditor.deleteTitle`, { name })}
              value={goal.name}
            />
          }
          message={t.t(`GoalEditor.deleteMessage`)}
          confirmLabel={t.t(`GoalEditor.delete`)}
          cancelLabel={t.t(`TransactionEditor.cancel`)}
          tone="danger"
          dataE2E="goal-delete-dialog"
          confirmDataE2E="goal-delete-confirm"
          cancelDataE2E="goal-delete-cancel"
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

/** A viewer's page: the goal as text, with no form, no Save and no menu. */
function ReadOnly(props: Shown): JSX.Element {
  const { group, goal, navigate } = props
  const t = useAppText()
  const { locale } = useFormat()
  const rows: [string, ComponentChildren][] = goal
    ? [
      [t.t(`GoalEditor.name`), <bdi key="name">{goal.name}</bdi>],
      [t.t(`GoalEditor.target`), goalAmount(goal.targetAmount, goal.currency, locale)],
      [t.t(`GoalEditor.saved`), goalAmount(goal.savedAmount, goal.currency, locale)],
      ...(goal.targetDate
        ? [[t.t(`GoalEditor.date`), dayLabel(goal.targetDate, locale)]] as [string, string][]
        : []),
    ]
    : []
  return (
    <Stack gap="xl">
      <PageHeader
        back={props.back}
        navigate={navigate}
        title={goal ? t.t(`GoalEditor.title`) : t.t(`GoalEditor.new`)}
        titleDataE2E="goal-editor-title"
        subtitle={group.name}
      />
      <p class="text-sm text-muted" data-e2e="goals-read-only">{t.t(`Goals.readOnly`)}</p>
      {goal && (
        <Card class={FORM_WIDTH}>
          <dl class="divide-y divide-subtle" data-e2e="goal-facts">
            {rows.map(([label, shown]) => (
              <div key={label} class="flex min-h-14 flex-col gap-1 px-4 py-3 sm:px-6">
                <dt class="text-sm text-muted">{label}</dt>
                <dd class="break-words font-medium">{shown}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </Stack>
  )
}

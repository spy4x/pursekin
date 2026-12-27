import type { JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Rich } from "@spy4x/preact-ui/i18n"
import { Stack } from "@spy4x/preact-ui/layout"
import { Modal } from "@spy4x/preact-ui/modal"
import { Notice } from "@spy4x/preact-ui/notice"
import { TOUCH_TARGET } from "@spy4x/preact-ui/page-header"
import { Radio } from "@spy4x/preact-ui/radio"
import { SettingGroup, SettingList, SettingRow } from "@spy4x/preact-ui/setting-row"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import { BudgetMethod } from "@domain/budgets"
import { ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"

/** The query that opens the switch dialog on the group's General tab, for an admin or the owner. */
export const CHOOSE_METHOD_QUERY = `method=choose`

/** The household's method in its current month, as the section shows it. */
export interface BudgetMethodSectionView {
  /** The current month, `YYYY-MM`. */
  month: string
  method: BudgetMethod
  /** The current month's own method row's version, `null` when it has none. */
  version: number | null
  /** The previous month's method, known only when the current month has a row of its own. */
  previous: BudgetMethod | null
}

export interface BudgetMethodSectionProps {
  /** `null` until the first read answers. */
  view: BudgetMethodSectionView | null
  loadError?: string | null
  /** The person is an admin or the owner, who may switch the method. */
  canChange: boolean
  /** The browser has no network: a switch cannot be sent. */
  offline: boolean
  /** The method chosen in the open dialog, or `null` while it is closed. */
  choice: BudgetMethod | null
  onOpen(): void
  onClose(): void
  onChoose(method: BudgetMethod): void
  onSave(): void
  saving: boolean
  /** Why the last switch was refused, shown in the dialog, or `null`. */
  error: string | null
  /** Another member switched while the dialog was open. */
  changedElsewhere: boolean
}

/** `December 2026` for `2026-12`, in the page's language. */
export function monthLabel(t: Translator<string>, month: string): string {
  return periodLabel(periodOf(PeriodUnit.Month, `${month}-01`), t.language)
}

/** The name of a method, "Monthly limits" or "Envelopes". */
export function methodName(t: Translator<string>, method: BudgetMethod): string {
  return t.t(method === BudgetMethod.ENVELOPES ? `BudgetMethod.envelopes` : `BudgetMethod.limits`)
}

/**
 * What switching to `choice` from the current month on does, one sentence each. Each sentence
 * follows the domain (`budgetMethodAt`, `envelopeRunStart`, `envelopeMonth`): a switch back to
 * envelopes in a month that already switched away from them, after a month of envelopes,
 * continues that month's envelopes rather than starting empty.
 */
export function methodEffects(
  t: Translator<string>,
  view: BudgetMethodSectionView,
  choice: BudgetMethod,
): string[] {
  const month = monthLabel(t, view.month)
  const past = t.t(`BudgetMethod.effectPast`, { month })
  const everyone = t.t(`BudgetMethod.effectEveryone`)
  if (choice === BudgetMethod.LIMITS) {
    return [past, t.t(`BudgetMethod.effectLimits`), t.t(`BudgetMethod.effectCarry`), everyone]
  }
  if (view.previous === BudgetMethod.ENVELOPES) {
    const [year, number] = view.month.split(`-`).map(Number)
    const previous = new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7)
    return [
      past,
      t.t(`BudgetMethod.effectContinue`, { month, previous: monthLabel(t, previous) }),
      everyone,
    ]
  }
  return [
    past,
    t.t(`BudgetMethod.effectStart`, { month }),
    t.t(`BudgetMethod.effectIncome`, { month }),
    everyone,
  ]
}

/**
 * The "Budgets" section of a group's General tab, built as the "Money" one: the method in one
 * row with the hint under it. An admin or the owner gets "Change", which opens the dialog; anyone
 * else reads the value and who may change it. Offline, "Change" is disabled and says why.
 */
export function BudgetMethodSection(props: BudgetMethodSectionProps): JSX.Element {
  const { view, canChange, offline, choice } = props
  const t = useAppText()
  const change = useRef<HTMLButtonElement>(null)
  const hidden = (text: string) => <span class="sr-only">{text}</span>
  const dialogOpen = choice !== null
  // A dialog opened by a link had no trigger to hand focus back to, so it goes to "Change" here.
  const wasOpen = useRef(dialogOpen)
  useEffect(() => {
    if (wasOpen.current && !dialogOpen) change.current?.focus()
    wasOpen.current = dialogOpen
  }, [dialogOpen])
  return (
    <div class="mt-8 max-w-md">
      <SettingGroup title={t.t(`BudgetMethod.section`)} dataE2E="budget-method">
        <SettingList>
          <SettingRow
            label={t.t(`BudgetMethod.label`)}
            dataE2E="budget-method-row"
            value={
              <span data-e2e="budget-method-value">
                {view === null ? `…` : methodName(t, view.method)}
              </span>
            }
            action={canChange && (
              <Button
                ref={change}
                type="button"
                variant="secondary"
                size="sm"
                class={TOUCH_TARGET}
                disabled={offline || view === null}
                aria-describedby={offline ? `budget-method-offline` : undefined}
                onClick={props.onOpen}
                data-e2e="budget-method-change"
              >
                <Rich parts={t.parts(`BudgetMethod.change`)} tags={{ hidden }} />
              </Button>
            )}
          />
        </SettingList>
        <p class="text-sm text-muted">{t.t(`BudgetMethod.hint`)}</p>
        {!canChange && (
          <p class="text-sm text-muted" data-e2e="budget-method-read-only">
            {t.t(`BudgetMethod.readOnly`)}
          </p>
        )}
        {canChange && offline && (
          <p id="budget-method-offline" class="text-sm text-muted" data-e2e="budget-method-offline">
            {t.t(`BudgetMethod.offline`)}
          </p>
        )}
        <ErrorState message={props.loadError ?? null} dataE2E="budget-method-load-error" />
        {canChange && view && choice !== null && (
          <MethodDialog {...props} view={view} choice={choice} />
        )}
      </SettingGroup>
    </div>
  )
}

/**
 * The switch dialog: the two methods as radios, each with what it means; what the choice does from
 * the current month on; a partner's switch or a refusal; then "Use … from {month}" and "Cancel".
 * The method in use reads "In use" and cannot be submitted. The dialog is the confirmation:
 * nothing is lost, and switching back in the same month undoes it.
 */
function MethodDialog(
  props: BudgetMethodSectionProps & { view: BudgetMethodSectionView; choice: BudgetMethod },
): JSX.Element {
  const { view, choice, saving } = props
  const t = useAppText()
  const month = monthLabel(t, view.month)
  const inUse = choice === view.method
  const options = [
    { method: BudgetMethod.LIMITS, hint: `BudgetMethod.limitsHint` },
    { method: BudgetMethod.ENVELOPES, hint: `BudgetMethod.envelopesHint` },
  ]
  return (
    <Modal
      open
      onClose={props.onClose}
      title={t.t(`BudgetMethod.label`)}
      cancelLabel={t.t(`EmailScreen.close`)}
      dataE2E="budget-method-dialog"
    >
      <ScreenForm pending={saving} onSubmit={() => !inUse && props.onSave()}>
        <Stack>
          <fieldset class="flex flex-col gap-1">
            <legend class="sr-only">{t.t(`BudgetMethod.label`)}</legend>
            {options.map(({ method, hint }) => (
              <Radio
                key={method}
                name="budget-method"
                value={String(method)}
                checked={choice === method}
                autoFocus={choice === method}
                onChange={() => props.onChoose(method)}
                aria-describedby={`budget-method-hint-${method}`}
                labelClass="min-h-11 items-start! py-2"
                class="mt-1"
                data-e2e={`budget-method-${
                  method === BudgetMethod.LIMITS ? "limits" : "envelopes"
                }`}
              >
                <span class="flex flex-col gap-1">
                  <span class="font-medium">{methodName(t, method)}</span>
                  <span id={`budget-method-hint-${method}`} class="text-sm font-normal text-muted">
                    {t.t(hint)}
                  </span>
                </span>
              </Radio>
            ))}
          </fieldset>
          {!inUse && (
            <div class="text-sm" data-e2e="budget-method-effects">
              <p class="font-medium">{t.t(`BudgetMethod.from`, { month })}</p>
              <ul class="mt-1 list-disc space-y-1 ps-6">
                {methodEffects(t, view, choice).map((effect) => <li key={effect}>{effect}</li>)}
              </ul>
            </div>
          )}
          {props.changedElsewhere && (
            <Notice tone="info" data-e2e="budget-method-elsewhere">
              {t.t(`BudgetMethod.changedElsewhere`)}
            </Notice>
          )}
          <ErrorState focusOnAppear message={props.error} dataE2E="budget-method-error" />
          <DialogActions>
            <Button type="button" variant="ghost" onClick={props.onClose}>
              {t.t(`GroupEditor.cancel`)}
            </Button>
            <Button
              type="submit"
              disabled={inUse}
              busy={saving}
              busyLabel={t.t(`PasswordResetScreen.saving`)}
              data-e2e="budget-method-use"
            >
              {inUse ? t.t(`BudgetMethod.inUse`) : t.t(
                choice === BudgetMethod.ENVELOPES
                  ? `BudgetMethod.useEnvelopes`
                  : `BudgetMethod.useLimits`,
                { month },
              )}
            </Button>
          </DialogActions>
        </Stack>
      </ScreenForm>
    </Modal>
  )
}

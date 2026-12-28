import type { JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { isolate } from "@spy4x/preact-ui/bdi"
import { Rich } from "@spy4x/preact-ui/i18n"
import { Select } from "@spy4x/preact-ui/input"
import { Stack } from "@spy4x/preact-ui/layout"
import { Modal } from "@spy4x/preact-ui/modal"
import { TOUCH_TARGET } from "@spy4x/preact-ui/page-header"
import { Radio } from "@spy4x/preact-ui/radio"
import { SettingGroup, SettingList, SettingRow } from "@spy4x/preact-ui/setting-row"
import { useFormat } from "@spy4x/preact-ui/format"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { Formatters } from "@spy4x/time/format"
import { ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"

/** The hour a member who turns the message on starts with. */
export const BUDGET_MESSAGE_DEFAULT_HOUR = 8

/** The hours of the day, 0 to 23. */
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

export interface BudgetMessageSectionProps {
  /** The member's current choice, `hour: null` (off) included; `null` here until the first read. */
  view: { hour: number | null } | null
  loadError?: string | null
  /** The browser has no network: a save cannot be sent. */
  offline: boolean
  /** Whether the dialog is open. */
  dialogOpen: boolean
  /** The hour picked in the open dialog, `null` for off. */
  choice: number | null
  onOpen(): void
  onClose(): void
  onChoose(hour: number | null): void
  onSave(): void
  saving: boolean
  /** Why the last save was refused, shown in the dialog, or `null`. */
  error: string | null
}

/**
 * The name of a choice: "Off", or the hour as a time of day in the person's region format and
 * clock ("9:00 PM"), isolated so a right-to-left sentence keeps it whole. The hour is the
 * household's wall clock, so a fixed UTC day shows it as is, whatever the person's zone or the
 * date's daylight saving.
 */
export function budgetMessageName(
  t: Translator<string>,
  format: Formatters,
  hour: number | null,
): string {
  if (hour === null) return t.t(`BudgetMessage.off`)
  return isolate(format.utc().time(Date.UTC(2000, 0, 1, hour)))
}

/**
 * The "Daily budget message" section of a group's General tab, built as the "Bill reminders" one:
 * the member's own choice in one row and a "Change" button that opens the dialog. Every role may
 * change their own choice. Offline, "Change" is disabled and says why.
 */
export function BudgetMessageSection(props: BudgetMessageSectionProps): JSX.Element {
  const { view, offline, dialogOpen } = props
  const t = useAppText()
  const format = useFormat()
  const change = useRef<HTMLButtonElement>(null)
  const hidden = (text: string) => <span class="sr-only">{text}</span>
  const wasOpen = useRef(dialogOpen)
  useEffect(() => {
    if (wasOpen.current && !dialogOpen) change.current?.focus()
    wasOpen.current = dialogOpen
  }, [dialogOpen])
  return (
    <div class="mt-8 max-w-md">
      <SettingGroup title={t.t(`BudgetMessage.section`)} dataE2E="budget-message">
        <SettingList>
          <SettingRow
            label={t.t(`BudgetMessage.label`)}
            dataE2E="budget-message-row"
            value={
              <span data-e2e="budget-message-value">
                {view === null ? `…` : budgetMessageName(t, format, view.hour)}
              </span>
            }
            action={
              <Button
                ref={change}
                type="button"
                variant="secondary"
                size="sm"
                class={TOUCH_TARGET}
                disabled={offline || view === null}
                aria-describedby={offline ? `budget-message-offline` : undefined}
                onClick={props.onOpen}
                data-e2e="budget-message-change"
              >
                <Rich parts={t.parts(`BudgetMessage.change`)} tags={{ hidden }} />
              </Button>
            }
          />
        </SettingList>
        <p class="text-sm text-muted">{t.t(`BudgetMessage.help`)}</p>
        {offline && (
          <p
            id="budget-message-offline"
            class="text-sm text-muted"
            data-e2e="budget-message-offline"
          >
            {t.t(`BudgetMessage.offline`)}
          </p>
        )}
        <ErrorState message={props.loadError ?? null} dataE2E="budget-message-load-error" />
        {view && dialogOpen && <MessageDialog {...props} />}
      </SettingGroup>
    </div>
  )
}

/** The dialog: "Off" or "On" as radios, the time of day, then "Save" and "Cancel". */
function MessageDialog(props: BudgetMessageSectionProps): JSX.Element {
  const { choice, saving } = props
  const t = useAppText()
  const format = useFormat()
  const on = choice !== null
  return (
    <Modal
      open
      onClose={props.onClose}
      title={t.t(`BudgetMessage.section`)}
      cancelLabel={t.t(`EmailScreen.close`)}
      dataE2E="budget-message-dialog"
    >
      <ScreenForm pending={saving} onSubmit={props.onSave}>
        <Stack>
          <fieldset class="flex flex-col gap-1">
            <legend class="sr-only">{t.t(`BudgetMessage.label`)}</legend>
            {[false, true].map((isOn) => (
              <Radio
                key={String(isOn)}
                name="budget-message"
                value={String(isOn)}
                checked={on === isOn}
                autoFocus={on === isOn}
                onChange={() => props.onChoose(isOn ? choice ?? BUDGET_MESSAGE_DEFAULT_HOUR : null)}
                labelClass="min-h-11 py-2"
                data-e2e={`budget-message-option-${isOn ? "on" : "off"}`}
              >
                {t.t(isOn ? `BudgetMessage.on` : `BudgetMessage.off`)}
              </Radio>
            ))}
          </fieldset>
          <Field id="budget-message-hour" label={t.t(`BudgetMessage.time`)}>
            <Select
              name="hour"
              data-e2e="budget-message-hour"
              disabled={!on}
              value={String(choice ?? BUDGET_MESSAGE_DEFAULT_HOUR)}
              onChange={(e) => props.onChoose(Number(e.currentTarget.value))}
              options={HOURS.map((hour) => ({
                value: String(hour),
                label: budgetMessageName(t, format, hour),
              }))}
            />
          </Field>
          <p class="text-sm text-muted">{t.t(`BudgetMessage.help`)}</p>
          <ErrorState focusOnAppear message={props.error} dataE2E="budget-message-error" />
          <DialogActions>
            <Button type="button" variant="ghost" onClick={props.onClose}>
              {t.t(`GroupEditor.cancel`)}
            </Button>
            <Button
              type="submit"
              busy={saving}
              busyLabel={t.t(`PasswordResetScreen.saving`)}
              data-e2e="budget-message-save"
            >
              {t.t(`BudgetMessage.save`)}
            </Button>
          </DialogActions>
        </Stack>
      </ScreenForm>
    </Modal>
  )
}

import type { JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Rich } from "@spy4x/preact-ui/i18n"
import { Stack } from "@spy4x/preact-ui/layout"
import { Modal } from "@spy4x/preact-ui/modal"
import { TOUCH_TARGET } from "@spy4x/preact-ui/page-header"
import { Radio } from "@spy4x/preact-ui/radio"
import { SettingGroup, SettingList, SettingRow } from "@spy4x/preact-ui/setting-row"
import { ToggleSwitch } from "@spy4x/preact-ui/toggle-switch"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { BillReminderDays } from "@domain/money"
import { ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"

/** The dialog's choices in order: off, the day itself, then days ahead. */
export const BILL_REMINDER_CHOICES: (BillReminderDays | null)[] = [null, 0, 1, 3, 7]

export interface BillReminderSectionProps {
  /** The member's current choice, `null` (off) included; `null` here until the first read answers. */
  view: { daysBefore: BillReminderDays | null; email: boolean } | null
  loadError?: string | null
  /** The browser has no network: a save cannot be sent. */
  offline: boolean
  /** Whether the dialog is open. */
  dialogOpen: boolean
  /** The choice picked in the open dialog. */
  choice: BillReminderDays | null
  onOpen(): void
  onClose(): void
  onChoose(daysBefore: BillReminderDays | null): void
  onSave(): void
  saving: boolean
  /** Why the last save was refused, shown in the dialog, or `null`. */
  error: string | null
  /** The e-mail switch was flipped to `on`; saved at once. */
  onEmail(on: boolean): void
  /** Why the last switch save failed, shown under the list, or `null`. */
  emailError: string | null
}

/** The name of a choice: "Off", "On the day", "3 days before". */
export function billReminderName(t: Translator<string>, daysBefore: BillReminderDays | null) {
  if (daysBefore === null) return t.t(`BillReminder.off`)
  if (daysBefore === 0) return t.t(`BillReminder.onTheDay`)
  return t.t(`BillReminder.daysBefore`, { count: daysBefore })
}

/**
 * The "Bill reminders" section of a group's General tab, built as the "Budgets" one: the member's
 * own choice in one row and a "Change" button that opens the dialog. Every role may change their
 * own choice. Offline, "Change" is disabled and says why.
 */
export function BillReminderSection(props: BillReminderSectionProps): JSX.Element {
  const { view, offline, dialogOpen } = props
  const t = useAppText()
  const reminderOn = view !== null && view.daysBefore !== null
  const change = useRef<HTMLButtonElement>(null)
  const hidden = (text: string) => <span class="sr-only">{text}</span>
  const wasOpen = useRef(dialogOpen)
  useEffect(() => {
    if (wasOpen.current && !dialogOpen) change.current?.focus()
    wasOpen.current = dialogOpen
  }, [dialogOpen])
  return (
    <div class="mt-8 max-w-md">
      <SettingGroup title={t.t(`BillReminder.section`)} dataE2E="bill-reminder">
        <SettingList>
          <SettingRow
            label={t.t(`BillReminder.label`)}
            dataE2E="bill-reminder-row"
            value={
              <span data-e2e="bill-reminder-value">
                {view === null ? `…` : billReminderName(t, view.daysBefore)}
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
                aria-describedby={offline ? `bill-reminder-offline` : undefined}
                onClick={props.onOpen}
                data-e2e="bill-reminder-change"
              >
                <Rich parts={t.parts(`BillReminder.change`)} tags={{ hidden }} />
              </Button>
            }
          />
          <SettingRow
            label={t.t(`BillReminder.email`)}
            dataE2E="bill-reminder-email-row"
            value={
              <span id="bill-reminder-email-hint">
                {t.t(reminderOn ? `BillReminder.emailHint` : `BillReminder.emailNeedsReminder`)}
              </span>
            }
            action={
              <ToggleSwitch
                id="bill-reminder-email"
                ariaLabel={t.t(`BillReminder.email`)}
                aria-describedby="bill-reminder-email-hint"
                value={view?.email ?? false}
                onChange={props.onEmail}
                disabled={offline || !reminderOn}
              />
            }
          />
        </SettingList>
        <ErrorState message={props.emailError} dataE2E="bill-reminder-email-error" />
        <p class="text-sm text-muted">{t.t(`BillReminder.help`)}</p>
        {offline && (
          <p id="bill-reminder-offline" class="text-sm text-muted" data-e2e="bill-reminder-offline">
            {t.t(`BillReminder.offline`)}
          </p>
        )}
        <ErrorState message={props.loadError ?? null} dataE2E="bill-reminder-load-error" />
        {view && dialogOpen && <ReminderDialog {...props} />}
      </SettingGroup>
    </div>
  )
}

/** The dialog: the five choices as radios, the one-line help, then "Save" and "Cancel". */
function ReminderDialog(props: BillReminderSectionProps): JSX.Element {
  const { choice, saving } = props
  const t = useAppText()
  return (
    <Modal
      open
      onClose={props.onClose}
      title={t.t(`BillReminder.section`)}
      cancelLabel={t.t(`EmailScreen.close`)}
      dataE2E="bill-reminder-dialog"
    >
      <ScreenForm pending={saving} onSubmit={props.onSave}>
        <Stack>
          <fieldset class="flex flex-col gap-1">
            <legend class="sr-only">{t.t(`BillReminder.label`)}</legend>
            {BILL_REMINDER_CHOICES.map((days) => (
              <Radio
                key={String(days)}
                name="bill-reminder"
                value={String(days)}
                checked={choice === days}
                autoFocus={choice === days}
                onChange={() => props.onChoose(days)}
                labelClass="min-h-11 py-2"
                data-e2e={`bill-reminder-option-${days ?? "off"}`}
              >
                {billReminderName(t, days)}
              </Radio>
            ))}
          </fieldset>
          <p class="text-sm text-muted">{t.t(`BillReminder.help`)}</p>
          <ErrorState focusOnAppear message={props.error} dataE2E="bill-reminder-error" />
          <DialogActions>
            <Button type="button" variant="ghost" onClick={props.onClose}>
              {t.t(`GroupEditor.cancel`)}
            </Button>
            <Button
              type="submit"
              busy={saving}
              busyLabel={t.t(`PasswordResetScreen.saving`)}
              data-e2e="bill-reminder-save"
            >
              {t.t(`BillReminder.save`)}
            </Button>
          </DialogActions>
        </Stack>
      </ScreenForm>
    </Modal>
  )
}

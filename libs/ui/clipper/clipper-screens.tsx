import type { ComponentChildren, JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Badge } from "@spy4x/preact-ui/badge"
import { Button } from "@spy4x/preact-ui/button"
import { isolate } from "@spy4x/preact-ui/bdi"
import { ConfirmDialog } from "@spy4x/preact-ui/confirm-dialog"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { Input } from "@spy4x/preact-ui/input"
import { Stack } from "@spy4x/preact-ui/layout"
import { Modal } from "@spy4x/preact-ui/modal"
import { Notice } from "@spy4x/preact-ui/notice"
import { PageHeader } from "@spy4x/preact-ui/page-header"
import { PasswordInput } from "@spy4x/preact-ui/password-input"
import { ToggleField } from "@spy4x/preact-ui/toggle-field"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import { dayLabel } from "@spy4x/time/locale"
import { RruleFreq } from "@spy4x/time/rrule"
import { amountDecimals } from "@domain/money"
import { useAppText } from "../shell/i18n.ts"
import { type Message, messageText } from "../shell/message.ts"
import { ScreenForm } from "../shell/progressive.tsx"
import {
  previewDates,
  type RecurringEditorValue,
  repeatSentence,
} from "../recurring/recurring-parts.tsx"

/** What the connect form's fields hold, as typed. */
export interface ClipperConnectValue {
  /** The server's address. */
  server: string
  token: string
  /** The household's address in the app, or its bare id. */
  group: string
}

/** The connect form's errors: one per field, and one for the form. */
export interface ClipperConnectErrors {
  server: Message | null
  token: Message | null
  group: Message | null
  form: Message | null
}

export interface ClipperConnectScreenProps {
  value: ClipperConnectValue
  onChange: (next: Partial<ClipperConnectValue>) => void
  errors: ClipperConnectErrors
  /** The check of the connection is in flight. */
  pending: boolean
  onConnect: () => void
}

/** Full-width buttons with a 44 px touch target: the popup is a phone's width. */
const ACTION = `min-h-11 w-full`

/** Moves focus to the screen wrapper on mount when `active` is true, so focus never stays on body. */
function useScreenFocus(active = true) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (active) ref.current?.focus()
  }, [])
  return ref
}

/**
 * The Clipper's first screen, while it holds no connection: the server, an API token and the
 * household, which the person pastes from the app because a token cannot name its own household.
 * Connect checks all three with the server before anything is kept.
 */
export function ClipperConnectScreen(props: ClipperConnectScreenProps): JSX.Element {
  const { value, errors, onChange } = props
  const t = useAppText()
  // A refused connect moves focus to the first field it names, top to bottom.
  const fields = useRef<HTMLDivElement>(null)
  const named = ([`server`, `token`, `group`] as const).filter((field) => errors[field])
  const screenRef = useScreenFocus(named.length === 0)
  useEffect(() => {
    if (named.length) fields.current?.querySelector<HTMLElement>(`#clipper-${named[0]}`)?.focus()
  }, [named.join(` `)])
  return (
    <div ref={screenRef} tabIndex={-1} class="outline-hidden">
      <Stack gap="lg">
        <PageHeader title={t.t(`Clipper.connectTitle`)} />
        <p class="text-sm text-muted">{t.t(`Clipper.connectIntro`)}</p>
        <ScreenForm pending={props.pending} onSubmit={props.onConnect}>
          <div ref={fields}>
            <Stack>
              <Field
                id="clipper-server"
                label={t.t(`Clipper.server`)}
                hint={t.t(`Clipper.serverHint`)}
                error={messageText(t, errors.server)}
                required
              >
                {(wiring) => (
                  <Input
                    {...wiring}
                    aria-required="true"
                    aria-invalid={errors.server !== null}
                    type="text"
                    inputMode="url"
                    name="server"
                    dir="ltr"
                    autocomplete="url"
                    value={value.server}
                    onInput={(e) => onChange({ server: e.currentTarget.value })}
                    data-e2e="clipper-server"
                  />
                )}
              </Field>
              <Field
                id="clipper-token"
                label={t.t(`Clipper.token`)}
                hint={t.t(`Clipper.tokenHint`)}
                error={messageText(t, errors.token)}
                required
              >
                {(wiring) => (
                  <PasswordInput
                    {...wiring}
                    aria-required="true"
                    aria-invalid={errors.token !== null}
                    name="token"
                    autocomplete="off"
                    spellcheck={false}
                    value={value.token}
                    onInput={(e) => onChange({ token: e.currentTarget.value })}
                    data-e2e="clipper-token"
                  />
                )}
              </Field>
              <Field
                id="clipper-group"
                label={t.t(`Clipper.group`)}
                hint={t.t(`Clipper.groupHint`)}
                error={messageText(t, errors.group)}
                required
              >
                {(wiring) => (
                  <Input
                    {...wiring}
                    aria-required="true"
                    aria-invalid={errors.group !== null}
                    name="group"
                    dir="ltr"
                    autocomplete="off"
                    spellcheck={false}
                    value={value.group}
                    onInput={(e) => onChange({ group: e.currentTarget.value })}
                    data-e2e="clipper-group"
                  />
                )}
              </Field>
              <ErrorState message={messageText(t, errors.form)} focusOnAppear />
              <Button
                type="submit"
                class={ACTION}
                busy={props.pending}
                busyLabel={t.t(`Clipper.connecting`)}
                data-e2e="clipper-connect"
              >
                {t.t(`Clipper.connect`)}
              </Button>
            </Stack>
          </div>
        </ScreenForm>
      </Stack>
    </div>
  )
}

export interface ClipperProblemScreenProps {
  /** Heading for the problem; defaults to `Clipper.problemTitle`. */
  title?: Message
  /** Why the stored connection did not work. */
  message: Message
  /** Shown when trying again may help: the server was unreachable, not a refusal. */
  onRetry?: () => void
  /** The connection's line with Disconnect. */
  footer: ComponentChildren
}

/** Whether `message` refuses the person's role: a new token would be refused the same way. */
export function isRoleRefusal(message: Message): boolean {
  return typeof message === `object` && `error` in message &&
    message.error.reason === `ROLE_INSUFFICIENT`
}

/** The stored connection failed its check when the popup opened: why, and what to do. */
export function ClipperProblemScreen(props: ClipperProblemScreenProps): JSX.Element {
  const t = useAppText()
  const screenRef = useScreenFocus()
  return (
    <div ref={screenRef} tabIndex={-1} class="outline-hidden">
      <Stack gap="lg">
        <PageHeader title={messageText(t, props.title ?? null) ?? t.t(`Clipper.problemTitle`)} />
        <div data-e2e="clipper-problem">
          <Notice tone="danger" urgent>{messageText(t, props.message)}</Notice>
        </div>
        {!props.onRetry && (
          <p class="text-sm text-muted" data-e2e="clipper-problem-next">
            {t.t(isRoleRefusal(props.message) ? `Clipper.problemNextRole` : `Clipper.problemNext`)}
          </p>
        )}
        {props.onRetry && (
          <Button class={ACTION} onClick={props.onRetry} data-e2e="clipper-retry">
            {t.t(`Clipper.retry`)}
          </Button>
        )}
        {props.footer}
      </Stack>
    </div>
  )
}

export interface ClipperRepeatProps {
  /** The repeating entry a save would add while the switch is on. */
  value: RecurringEditorValue
  on: boolean
  onChange: (on: boolean) => void
  /** Today's date on this device, `YYYY-MM-DD`. */
  today: string
}

/**
 * The switch that saves a subscription as a repeating entry instead of one entry. While on, it says
 * how the entry repeats and from which date, and that past dates are added too.
 */
export function ClipperRepeat({ value, on, onChange, today }: ClipperRepeatProps): JSX.Element {
  const t = useAppText()
  const { locale } = useFormat()
  const [first] = on ? previewDates(value, 1) : []
  const base = first && t.t(`Clipper.repeatHint`, {
    repeat: repeatSentence(value, t)!,
    date: dayLabel(first, locale),
  })
  const hint = base && (first < today ? t.t(`Clipper.repeatPast`, { hint: base }) : base)
  return (
    <div data-e2e="clipper-repeat">
      <ToggleField
        id="clipper-repeat"
        label={value.freq === RruleFreq.Weekly
          ? t.t(`Clipper.repeatWeek`)
          : value.freq === RruleFreq.Yearly
          ? t.t(`Clipper.repeatYear`)
          : t.t(`Clipper.repeatMonth`)}
        value={on}
        onChange={onChange}
        description={hint}
      />
    </div>
  )
}

export interface ClipperSavedScreenProps {
  /** Where the app shows it, opened in a tab of its own: the popup cannot show it. */
  href: string
  /** A repeating entry was added, not one entry. */
  repeats: boolean
  footer: ComponentChildren
}

/** The entry, or the repeating one, was added: says so, and opens it in the app. */
export function ClipperSavedScreen(props: ClipperSavedScreenProps): JSX.Element {
  const t = useAppText()
  const screenRef = useScreenFocus()
  return (
    <div ref={screenRef} tabIndex={-1} class="outline-hidden">
      <Stack gap="lg">
        <PageHeader title={t.t(`Clipper.savedTitle`)} />
        <div data-e2e="clipper-saved">
          <Notice tone="success" live>
            {props.repeats ? t.t(`Clipper.savedRepeat`) : t.t(`Clipper.saved`)}
          </Notice>
        </div>
        <Button href={props.href} target="_blank" class={ACTION} data-e2e="clipper-open">
          {t.t(`Clipper.open`)}
        </Button>
        {props.footer}
      </Stack>
    </div>
  )
}

export interface ClipperFooterProps {
  /** The server's host, such as `app.pursekin.com`. */
  host: string
  /** Forgets the connection: the token, the household and the remembered defaults. */
  onDisconnect: () => void
  /** Disconnect cannot be pressed, while a save still needs the connection. */
  disabled?: boolean
  /** Gives Disconnect primary emphasis, such as on a non-retryable problem screen. */
  primary?: boolean
}

/** Which server the Clipper is connected to, with Disconnect: under every connected screen. */
export function ClipperFooter(
  { host, onDisconnect, disabled, primary }: ClipperFooterProps,
): JSX.Element {
  const t = useAppText()
  return (
    <div class="flex items-center justify-between gap-3 border-t border-subtle pt-3 text-sm text-muted">
      <div class="flex min-w-0 flex-col">
        <span>{t.t(`Clipper.connectedTo`)}</span>
        <bdi
          dir="ltr"
          translate={false}
          class="block max-w-full self-start truncate text-start"
          title={host}
        >
          {host}
        </bdi>
      </div>
      <Button
        id="clipper-disconnect"
        variant={primary ? `primary` : `ghost`}
        class="min-h-11 shrink-0"
        onClick={onDisconnect}
        disabled={disabled}
        data-e2e="clipper-disconnect"
      >
        {t.t(`Clipper.disconnect`)}
      </Button>
    </div>
  )
}

/** The draft was saved on this device: it goes out later, either when online or on next open. */
export function ClipperKeptScreen(
  props: { footer: ComponentChildren; reason?: `offline` | `server` },
): JSX.Element {
  const t = useAppText()
  const screenRef = useScreenFocus()
  return (
    <div ref={screenRef} tabIndex={-1} class="outline-hidden">
      <Stack gap="lg">
        <PageHeader title={t.t(`Clipper.keptTitle`)} />
        <div data-e2e="clipper-kept">
          {props.reason === `server`
            ? <Notice tone="warning" urgent>{t.t(`Clipper.keptServer`)}</Notice>
            : <Notice live>{t.t(`Clipper.kept`)}</Notice>}
        </div>
        {props.footer}
      </Stack>
    </div>
  )
}

/** A draft the server refused: what it was and why it was not added. */
export interface ClipperRefusedDraft {
  id: string
  memo: string
  /** In the currency's smallest unit. */
  amount: number
  currency: string
  reason: Message
  /** Whether the draft adds a repeating entry rather than one entry. */
  repeats?: boolean
}

export interface ClipperSummaryProps {
  /** How many drafts wait to be sent. */
  pending: number
  /** Whether every waiting draft repeats. */
  pendingRepeating?: boolean
  /** How many refused drafts are listed below. */
  refused: number
  /** Whether every refused draft repeats. */
  refusedRepeating?: boolean
  /** Takes the person to that list; without it, the list is not on the screen yet. */
  onSeeWhy?: () => void
}

/**
 * The top of the popup: how many drafts wait to be sent and how many weren't added, with a way down
 * to those. Its live region is there before the first draft, because a screen reader skips a region
 * that appears with its text.
 */
export function ClipperSummary({
  pending,
  pendingRepeating,
  refused,
  refusedRepeating,
  onSeeWhy,
}: ClipperSummaryProps): JSX.Element {
  const t = useAppText()
  const waitingKey = pendingRepeating ? `Clipper.waitingRepeat` : `Clipper.waiting`
  const notAddedKey = refusedRepeating ? `Clipper.notAddedRepeat` : `Clipper.notAdded`
  return (
    // Out of the layout while empty, so it takes no gap above the screen.
    <div
      class={pending || refused ? `mb-4 flex flex-col gap-2` : `sr-only`}
      data-e2e="clipper-summary"
    >
      <div role="status" aria-live="polite" class="sr-only">
        {pending > 0 && <p>{t.t(waitingKey, { count: pending })}</p>}
        {refused > 0 && <p>{t.t(notAddedKey, { count: refused })}</p>}
      </div>
      {pending > 0 && (
        <div data-e2e="clipper-waiting">
          <Notice live={false}>{t.t(waitingKey, { count: pending })}</Notice>
        </div>
      )}
      {refused > 0 && (
        <div data-e2e="clipper-not-added">
          <Notice
            tone="danger"
            live={false}
            action={onSeeWhy
              ? (
                <Button
                  variant="outline"
                  class="min-h-11"
                  onClick={onSeeWhy}
                  data-e2e="clipper-see-why"
                >
                  {t.t(`Clipper.seeWhy`)}
                </Button>
              )
              : undefined}
          >
            {t.t(notAddedKey, { count: refused })}
          </Notice>
        </div>
      )}
    </div>
  )
}

export interface ClipperDraftsProps {
  refused: readonly ClipperRefusedDraft[]
  /** Opens a refused draft in the form; without it, no form can be offered. */
  onEdit?: (id: string) => void
  onDelete: (id: string) => void
  /** Edit and Delete cannot be pressed, while a save runs. */
  disabled?: boolean
}

/** A refused draft's memo and amount, as a person reads them. */
function useDraftText(): (draft: ClipperRefusedDraft) => { memo: string; amount: string } {
  const t = useAppText()
  const { locale } = useFormat()
  return (draft) => ({
    memo: draft.memo || t.t(`Clipper.noMemo`),
    amount: isolate(formatMoney(draft.amount, draft.currency, locale, {
      decimals: amountDecimals(draft.currency),
    })),
  })
}

/** Each draft the server refused, with why, Edit and Delete. */
export function ClipperDrafts(props: ClipperDraftsProps): JSX.Element | null {
  const t = useAppText()
  const text = useDraftText()
  if (!props.refused.length) return null
  return (
    <section
      aria-labelledby="clipper-refused"
      class="border-t border-subtle pt-4"
      data-e2e="clipper-refused"
    >
      <h2
        id="clipper-refused"
        tabIndex={-1}
        class="w-fit rounded-sm scroll-mt-4 text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-focus focus:ring-offset-2 focus:ring-offset-focus"
      >
        {t.t(`Clipper.refusedTitle`)}
      </h2>
      <ul>
        {props.refused.map((draft) => (
          <li key={draft.id} class="border-b border-subtle py-2 text-sm last:border-0">
            <div class="flex items-start justify-between gap-3">
              <span
                id={`clipper-draft-${draft.id}`}
                class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
              >
                <bdi class="min-w-0 break-words">{text(draft).memo}</bdi>
                {draft.repeats && (
                  <>
                    {` `}
                    <Badge text={t.t(`Clipper.repeatingBadge`)} tone="neutral" variant="outline" />
                  </>
                )}
              </span>
              <span class="shrink-0 tabular-nums">{text(draft).amount}</span>
            </div>
            <p class="text-muted">{messageText(t, draft.reason)}</p>
            <div class="flex justify-end gap-2">
              {props.onEdit && (
                <Button
                  variant="ghost"
                  class="min-h-11"
                  onClick={() => props.onEdit!(draft.id)}
                  disabled={props.disabled}
                  aria-describedby={`clipper-draft-${draft.id}`}
                  data-e2e="clipper-draft-edit"
                >
                  {t.t(`Clipper.edit`)}
                </Button>
              )}
              <Button
                variant="ghost"
                class="min-h-11"
                onClick={() =>
                  props.onDelete(draft.id)}
                disabled={props.disabled}
                aria-describedby={`clipper-draft-${draft.id}`}
                data-e2e="clipper-draft-delete"
              >
                {t.t(`Clipper.delete`)}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export interface ClipperReplaceDialogProps {
  /** The refused draft the person asked to open while the form has edits. */
  draft: ClipperRefusedDraft
  onReplace: () => void
  onCancel: () => void
}

/** Asks before opening a refused draft replaces what the person entered in the form. */
export function ClipperReplaceDialog(props: ClipperReplaceDialogProps): JSX.Element {
  const t = useAppText()
  const text = useDraftText()
  const { memo, amount } = text(props.draft)
  return (
    <ConfirmDialog
      tone="danger"
      title={t.t(`Clipper.replaceTitle`)}
      confirmLabel={t.t(`Clipper.replaceConfirm`)}
      cancelLabel={t.t(`Clipper.replaceCancel`)}
      closeLabel={t.t(`Clipper.replaceCancel`)}
      onConfirm={props.onReplace}
      onCancel={props.onCancel}
      dataE2E="clipper-replace"
      confirmDataE2E="clipper-replace-confirm"
      cancelDataE2E="clipper-replace-cancel"
    >
      <p class="text-sm text-muted break-words">
        {t.t(`Clipper.replaceBody`, { memo: isolate(memo), amount })}
      </p>
    </ConfirmDialog>
  )
}

export interface ClipperDeleteDialogProps {
  /** The refused draft the person asked to delete. */
  draft: ClipperRefusedDraft
  /** Deleting it failed. */
  error: Message | null
  onDelete: () => void
  onCancel: () => void
}

/** Asks before a draft is deleted: it exists nowhere but on this device. */
export function ClipperDeleteDialog(props: ClipperDeleteDialogProps): JSX.Element {
  const t = useAppText()
  const text = useDraftText()
  const { memo, amount } = text(props.draft)
  return (
    <ConfirmDialog
      tone="danger"
      title={t.t(props.draft.repeats ? `Clipper.deleteRepeatTitle` : `Clipper.deleteTitle`)}
      confirmLabel={t.t(props.draft.repeats ? `Clipper.deleteRepeat` : `Clipper.deleteEntry`)}
      cancelLabel={t.t(`Clipper.deleteCancel`)}
      // The same name as Cancel, so no second, corner control with an English name is drawn.
      closeLabel={t.t(`Clipper.deleteCancel`)}
      onConfirm={props.onDelete}
      onCancel={props.onCancel}
      dataE2E="clipper-delete"
      confirmDataE2E="clipper-delete-confirm"
      cancelDataE2E="clipper-delete-cancel"
    >
      <Stack>
        <p class="text-sm text-muted break-words">
          {t.t(`Clipper.deleteBody`, { memo: isolate(memo), amount })}
        </p>
        <ErrorState message={messageText(t, props.error)} />
      </Stack>
    </ConfirmDialog>
  )
}

export interface ClipperDisconnectDialogProps {
  /** The server's host, such as `app.pursekin.com`. */
  host: string
  onConfirm: () => void
  onCancel: () => void
}

/** Asks before disconnecting when no drafts wait, since tokens are shown only once. */
export function ClipperDisconnectDialog(props: ClipperDisconnectDialogProps): JSX.Element {
  const t = useAppText()
  return (
    <ConfirmDialog
      tone="danger"
      title={t.t(`Clipper.disconnectTitle`, { host: isolate(props.host) })}
      confirmLabel={t.t(`Clipper.disconnect`)}
      cancelLabel={t.t(`Clipper.leaveClose`)}
      closeLabel={t.t(`Clipper.leaveClose`)}
      onConfirm={props.onConfirm}
      onCancel={props.onCancel}
      dataE2E="clipper-disconnect-dialog"
      confirmDataE2E="clipper-disconnect-confirm"
      cancelDataE2E="clipper-disconnect-cancel"
    >
      <p class="text-sm text-muted">{t.t(`Clipper.disconnectBody`)}</p>
    </ConfirmDialog>
  )
}

export interface ClipperLeaveDialogProps {
  /** Disconnect was pressed while drafts are on this device. */
  open: boolean
  /** The storage could not be read, so entries may still be there. */
  unreadable?: boolean
  /** Deleting them failed. */
  error: Message | null
  onKeep: () => void
  onDelete: () => void
  /** Escape or Close: stays connected. */
  onClose: () => void
}

/** What becomes of the drafts when the person disconnects: kept for this household, or deleted. */
export function ClipperLeaveDialog(props: ClipperLeaveDialogProps): JSX.Element {
  const t = useAppText()
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={t.t(props.unreadable ? `Clipper.unreadTitle` : `Clipper.leaveTitle`)}
      cancelLabel={t.t(`Clipper.leaveClose`)}
      dataE2E="clipper-leave"
    >
      <Stack>
        <p class="text-sm text-muted">
          {t.t(props.unreadable ? `Clipper.unreadBody` : `Clipper.leaveBody`)}
        </p>
        <ErrorState message={messageText(t, props.error)} />
        <DialogActions>
          <Button
            type="button"
            variant="danger-ghost"
            class="min-h-11 w-full sm:min-h-9 sm:w-auto"
            onClick={props.onDelete}
            data-e2e="clipper-drafts-delete"
          >
            {t.t(`Clipper.deleteDrafts`)}
          </Button>
          <Button
            type="button"
            class="min-h-11 w-full sm:min-h-9 sm:w-auto"
            onClick={props.onKeep}
            data-e2e="clipper-drafts-keep"
          >
            {t.t(`Clipper.keepDrafts`)}
          </Button>
        </DialogActions>
      </Stack>
    </Modal>
  )
}

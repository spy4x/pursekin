import type { ComponentChildren, JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { Input } from "@spy4x/preact-ui/input"
import { Stack } from "@spy4x/preact-ui/layout"
import { Notice } from "@spy4x/preact-ui/notice"
import { PageHeader } from "@spy4x/preact-ui/page-header"
import { PasswordInput } from "@spy4x/preact-ui/password-input"
import { useAppText } from "./i18n.ts"
import { type Message, messageText } from "./message.ts"
import { ScreenForm } from "./progressive.tsx"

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
  useEffect(() => {
    if (named.length) fields.current?.querySelector<HTMLElement>(`#clipper-${named[0]}`)?.focus()
  }, [named.join(` `)])
  return (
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
              <Input
                type="url"
                name="server"
                dir="ltr"
                autocomplete="url"
                value={value.server}
                onInput={(e) => onChange({ server: e.currentTarget.value })}
                data-e2e="clipper-server"
              />
            </Field>
            <Field
              id="clipper-token"
              label={t.t(`Clipper.token`)}
              hint={t.t(`Clipper.tokenHint`)}
              error={messageText(t, errors.token)}
              required
            >
              <PasswordInput
                name="token"
                autocomplete="off"
                spellcheck={false}
                value={value.token}
                onInput={(e) => onChange({ token: e.currentTarget.value })}
                data-e2e="clipper-token"
              />
            </Field>
            <Field
              id="clipper-group"
              label={t.t(`Clipper.group`)}
              hint={t.t(`Clipper.groupHint`)}
              error={messageText(t, errors.group)}
              required
            >
              <Input
                name="group"
                dir="ltr"
                autocomplete="off"
                spellcheck={false}
                value={value.group}
                onInput={(e) => onChange({ group: e.currentTarget.value })}
                data-e2e="clipper-group"
              />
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
  )
}

export interface ClipperProblemScreenProps {
  /** Why the stored connection did not work. */
  message: Message
  /** Shown when trying again may help: the server was unreachable, not a refusal. */
  onRetry?: () => void
  /** The connection's line with Disconnect. */
  footer: ComponentChildren
}

/** The stored connection failed its check when the popup opened: why, and what to do. */
export function ClipperProblemScreen(props: ClipperProblemScreenProps): JSX.Element {
  const t = useAppText()
  return (
    <Stack gap="lg">
      <PageHeader title={t.t(`Clipper.problemTitle`)} />
      <div data-e2e="clipper-problem">
        <Notice tone="danger" urgent>{messageText(t, props.message)}</Notice>
      </div>
      {props.onRetry && (
        <Button class={ACTION} onClick={props.onRetry} data-e2e="clipper-retry">
          {t.t(`Clipper.retry`)}
        </Button>
      )}
      {props.footer}
    </Stack>
  )
}

export interface ClipperSavedScreenProps {
  /** The household's entries in the app, opened in a tab of its own: the popup cannot show it. */
  href: string
  footer: ComponentChildren
}

/** The entry was added: says so, and opens it in the app. */
export function ClipperSavedScreen(props: ClipperSavedScreenProps): JSX.Element {
  const t = useAppText()
  return (
    <Stack gap="lg">
      <PageHeader title={t.t(`Clipper.savedTitle`)} />
      <div data-e2e="clipper-saved">
        <Notice tone="success" live>{t.t(`Clipper.saved`)}</Notice>
      </div>
      <Button href={props.href} target="_blank" class={ACTION} data-e2e="clipper-open">
        {t.t(`Clipper.open`)}
      </Button>
      {props.footer}
    </Stack>
  )
}

export interface ClipperFooterProps {
  /** The server's host, such as `app.pursekin.com`. */
  host: string
  /** Forgets the connection: the token, the household and the remembered defaults. */
  onDisconnect: () => void
  /** Disconnect cannot be pressed, while a save still needs the connection. */
  disabled?: boolean
}

/** Which server the Clipper is connected to, with Disconnect: under every connected screen. */
export function ClipperFooter({ host, onDisconnect, disabled }: ClipperFooterProps): JSX.Element {
  const t = useAppText()
  return (
    <div class="flex items-center justify-between gap-3 border-t border-subtle pt-3 text-sm text-muted">
      <span class="min-w-0 truncate">
        {t.t(`Clipper.connectedTo`, { host })}
      </span>
      <Button
        variant="ghost"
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

/**
 * The Clipper's popup: connect once, then on every click check the household's AI, read the page
 * only when it is on, and offer the entry prefilled or blank. Before Save the server gets the AI
 * check, the accounts, the categories and, with the AI on, the page's visible text: nothing else.
 *
 * @module
 */
import type { JSX } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import type { PurchaseDraft } from "@spy4x/bank-statements/purchase"
import { LoadingSpinner } from "@spy4x/preact-ui/loading-spinner"
import { Notice } from "@spy4x/preact-ui/notice"
import { deviceFormat } from "@spy4x/time/format"
import { todayInTz } from "@spy4x/time/tz"
import { entryChange } from "@domain/transactions"
import { PRODUCT_NAME } from "@ui/brand.ts"
import {
  type ClipperConnectErrors,
  ClipperConnectScreen,
  ClipperFooter,
  ClipperProblemScreen,
  ClipperSavedScreen,
} from "@ui/clipper-screens.tsx"
import { useAppText } from "@ui/i18n.ts"
import { type Message, messageText } from "@ui/message.ts"
import {
  TransactionEditorScreen,
  type TransactionEditorValue,
} from "@ui/transaction-editor-screen.tsx"
import { clearUnfitParts } from "../../../spa/src/state/transaction-parts.ts"
import { type AiState, ApiFailure, type Connection, type EntryFields, tokenApi } from "../api.ts"
import { allowServer, forget, keep, kept, openTab, pageText } from "../browser.ts"
import { DEFAULT_SERVER, groupIdFrom, serverOrigin } from "../connection.ts"
import {
  draftValue,
  entryFields,
  type EntryLists,
  entryReferences,
  NO_ENTRY_ERRORS,
  refusalErrors,
} from "../entry-form.ts"

type Phase =
  | { at: `loading` }
  | { at: `connect` }
  | { at: `problem`; message: Message; retry: boolean }
  | { at: `entry`; lists: EntryLists; notice: Message }
  | { at: `saved` }

const BLANK_CONNECT = { server: DEFAULT_SERVER, token: ``, group: `` }
const NO_CONNECT_ERRORS: ClipperConnectErrors = {
  server: null,
  token: null,
  group: null,
  form: null,
}

/** Refusals that the same connection gets again on a retry: only Disconnect helps. */
const LASTING = [`TOKEN_INVALID`, `TOKEN_SCOPE`, `GROUP_NOT_FOUND`, `ROLE_INSUFFICIENT`]

function failureOf(cause: unknown): ApiFailure {
  return cause instanceof ApiFailure ? cause : new ApiFailure(`UNREACHABLE`)
}

function said(failure: ApiFailure): Message {
  return failure.answer ? { error: failure.answer } : `Clipper.unreachable`
}

/**
 * The draft read from the page, and the notice that says where the form's values came from. The
 * page is read only with the AI on; a page the browser keeps closed, or a read that fails, leaves
 * the entry blank.
 */
async function pageDraft(
  api: ReturnType<typeof tokenApi>,
  ai: AiState,
): Promise<{ draft: PurchaseDraft | null; notice: Message }> {
  if (ai === `off`) return { draft: null, notice: `Reason.AI_OFF` }
  if (ai === `unavailable`) return { draft: null, notice: `Reason.AI_UNAVAILABLE` }
  const text = await pageText()
  if (text === null) return { draft: null, notice: `Clipper.pageBlocked` }
  try {
    const draft = await api.read(text)
    return { draft, notice: draft ? `Clipper.readNotice` : `Clipper.nothingNotice` }
  } catch (cause) {
    const failure = failureOf(cause)
    return { draft: null, notice: failure.answer ? said(failure) : `Clipper.readFailed` }
  }
}

/**
 * Why `connection` cannot be kept, under the field to fix; `null` when its AI check passed. A
 * token refused for its scope is either read-only or another household's: a list read tells them
 * apart, since a read-only token may read its own household.
 */
async function connectErrors(connection: Connection): Promise<ClipperConnectErrors | null> {
  const api = tokenApi(connection)
  try {
    await api.probe()
    return null
  } catch (cause) {
    const failure = failureOf(cause)
    switch (failure.reason) {
      case `TOKEN_INVALID`:
        return { ...NO_CONNECT_ERRORS, token: `Reason.TOKEN_INVALID` }
      case `TOKEN_SCOPE`: {
        const readOnly = await api.accounts().then(() => true, () => false)
        return readOnly
          ? { ...NO_CONNECT_ERRORS, token: `Clipper.readOnly` }
          : { ...NO_CONNECT_ERRORS, group: `Clipper.wrongGroup` }
      }
      case `GROUP_NOT_FOUND`:
        return { ...NO_CONNECT_ERRORS, group: `Reason.GROUP_NOT_FOUND` }
      default:
        return { ...NO_CONNECT_ERRORS, form: said(failure) }
    }
  }
}

/** The popup, from the kept connection or the connect form to the saved entry. */
export function ClipperView(): JSX.Element {
  const t = useAppText()
  const [connection, setConnection] = useState<Connection | null>(null)
  const [phase, setPhase] = useState<Phase>({ at: `loading` })
  const [form, setForm] = useState(BLANK_CONNECT)
  const [formErrors, setFormErrors] = useState(NO_CONNECT_ERRORS)
  const [pending, setPending] = useState(false)
  const [value, setValue] = useState<TransactionEditorValue | null>(null)
  const [errors, setErrors] = useState(NO_ENTRY_ERRORS)
  const [saving, setSaving] = useState(false)
  const save = useRef<(entry: EntryFields) => Promise<string>>()

  async function open(next: Connection): Promise<void> {
    setConnection(next)
    setPhase({ at: `loading` })
    const api = tokenApi(next)
    try {
      const ai = await api.probe()
      const [accounts, categories, read, last] = await Promise.all([
        api.accounts(),
        api.categories(),
        pageDraft(api, ai),
        kept(),
      ])
      const lists = {
        accounts: accounts.filter((account) => !account.archived),
        categories: categories.filter((category) => !category.archived),
      }
      const today = todayInTz(deviceFormat().timeZone)
      save.current = api.entrySave()
      setValue(draftValue({ ...lists, draft: read.draft, kept: last, today }))
      setErrors(NO_ENTRY_ERRORS)
      setPhase({ at: `entry`, lists, notice: read.notice })
    } catch (cause) {
      const failure = failureOf(cause)
      setPhase({ at: `problem`, message: said(failure), retry: !LASTING.includes(failure.reason) })
    }
  }

  useEffect(() => {
    void kept().then((last) =>
      last.connection ? open(last.connection) : setPhase({ at: `connect` })
    )
  }, [])

  async function connect(): Promise<void> {
    const server = serverOrigin(form.server)
    const token = form.token.trim()
    const groupId = groupIdFrom(form.group)
    if (!server || !token || !groupId) {
      setFormErrors({
        server: server ? null : `Clipper.serverInvalid`,
        token: token ? null : `Clipper.tokenRequired`,
        group: groupId ? null : `Clipper.groupInvalid`,
        form: null,
      })
      return
    }
    // Asked first: the browser grants a host only during the click.
    const allowed = allowServer(server)
    setPending(true)
    setFormErrors(NO_CONNECT_ERRORS)
    try {
      if (!(await allowed)) {
        setFormErrors({ ...NO_CONNECT_ERRORS, form: `Clipper.permissionDenied` })
        return
      }
      const next = { server, token, groupId }
      const refused = await connectErrors(next)
      if (refused) {
        setFormErrors(refused)
        return
      }
      await keep({ connection: next })
      setForm(BLANK_CONNECT)
      await open(next)
    } finally {
      setPending(false)
    }
  }

  async function disconnect(): Promise<void> {
    await forget()
    setConnection(null)
    setValue(null)
    setPhase({ at: `connect` })
  }

  async function saveEntry(lists: EntryLists): Promise<void> {
    if (!value || !save.current) return
    const checked = entryFields(value, lists)
    if (`errors` in checked) {
      setErrors(checked.errors)
      return
    }
    setSaving(true)
    setErrors(NO_ENTRY_ERRORS)
    try {
      await save.current(checked.fields)
      await keep({ accountId: checked.fields.accountId, categoryId: checked.fields.categoryId })
      setPhase({ at: `saved` })
    } catch (cause) {
      setErrors(refusalErrors(failureOf(cause)))
    } finally {
      setSaving(false)
    }
  }

  const footer = connection && (
    <ClipperFooter
      host={new URL(connection.server).host}
      onDisconnect={disconnect}
      disabled={saving}
    />
  )
  switch (phase.at) {
    case `loading`:
      return (
        <>
          <h1 class="sr-only">{`${PRODUCT_NAME} Clipper`}</h1>
          <LoadingSpinner class="mx-auto my-16" />
        </>
      )
    case `connect`:
      return (
        <ClipperConnectScreen
          value={form}
          onChange={(next) => setForm({ ...form, ...next })}
          errors={formErrors}
          pending={pending}
          onConnect={connect}
        />
      )
    case `problem`:
      return (
        <ClipperProblemScreen
          message={phase.message}
          onRetry={phase.retry && connection ? () => open(connection) : undefined}
          footer={footer}
        />
      )
    case `saved`:
      return (
        <ClipperSavedScreen
          href={`${connection!.server}/transactions?group=${connection!.groupId}`}
          footer={footer}
        />
      )
    case `entry`: {
      const { lists } = phase
      const references = entryReferences(lists)
      return (
        <>
          <TransactionEditorScreen
            group={{
              id: connection!.groupId,
              name: new URL(connection!.server).host,
              canWrite: true,
            }}
            loading={false}
            notFound={false}
            transaction={null}
            value={value!}
            onChange={(next) => {
              const changed = entryChange(value!, next, references)
              setValue(
                next.kind === undefined ? changed : {
                  ...changed,
                  parts: clearUnfitParts(changed.parts, changed.kind, references.categoryKind),
                },
              )
            }}
            errors={errors}
            accounts={lists.accounts}
            categories={lists.categories}
            saving={saving}
            dirty
            accountAmountRequired
            onSave={() => saveEntry(lists)}
            backHref={`/transactions?group=${connection!.groupId}`}
            navigate={(href) => openTab(`${connection!.server}${href}`)}
            notice={
              <div data-e2e="clipper-notice">
                <Notice live>{messageText(t, phase.notice)}</Notice>
              </div>
            }
          />
          {footer}
        </>
      )
    }
  }
}

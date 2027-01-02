/**
 * The Clipper's popup: connect once, then on every click check the household's AI, read the page
 * only when it is on, and offer the entry prefilled or blank. Before Save the server gets the AI
 * check, the household, the accounts, the categories and, with the AI on, the page's visible text.
 * Every Save goes through the queue of `entry-queue.ts`; what waits there is sent while the popup is
 * open.
 *
 * @module
 */
import type { JSX } from "preact"
import { useEffect, useMemo, useState } from "preact/hooks"
import type { PurchaseDraft } from "@spy4x/bank-statements/purchase"
import { LoadingSpinner } from "@spy4x/preact-ui/loading-spinner"
import { Notice } from "@spy4x/preact-ui/notice"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { deviceFormat } from "@spy4x/time/format"
import { todayInTz } from "@spy4x/time/tz"
import { entryChange } from "@domain/transactions"
import { PRODUCT_NAME } from "@ui/shell/brand.ts"
import {
  type ClipperConnectErrors,
  ClipperConnectScreen,
  ClipperDeleteDialog,
  ClipperDisconnectDialog,
  ClipperDrafts,
  ClipperFooter,
  ClipperKeptScreen,
  ClipperLeaveDialog,
  ClipperProblemScreen,
  type ClipperRefusedDraft,
  ClipperRepeat,
  ClipperReplaceDialog,
  ClipperSavedScreen,
  ClipperSummary,
  isRoleRefusal,
} from "@ui/clipper/clipper-screens.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { type Message, messageText } from "@ui/shell/message.ts"
import {
  TransactionEditorScreen,
  type TransactionEditorValue,
} from "@ui/transactions/transaction-editor-screen.tsx"
import { errorsAfterChange } from "@ui/transactions/transaction-errors.ts"
import { clearUnfitParts } from "../../../spa/src/state/transaction-parts.ts"
import { type AiState, ApiFailure, type Connection, failureMessage, tokenApi } from "../api.ts"
import { allowServer, closePopup, forget, forgetServer, keep, kept, pageText } from "../browser.ts"
import { DEFAULT_SERVER, groupIdFrom, serverOrigin } from "../connection.ts"
import {
  draftValue,
  entryFields,
  type EntryLists,
  entryReferences,
  NO_ENTRY_ERRORS,
  repeatValue,
} from "../entry-form.ts"
import {
  CONNECTION_REFUSALS,
  createEntryQueue,
  type Draft,
  type DraftRepeat,
  type EntryQueue,
  isRepeatingDraft,
  type QueuePorts,
  refusalOf,
} from "../entry-queue.ts"

type Phase =
  | { at: `loading` }
  | { at: `connect` }
  | { at: `problem`; title?: Message; message: Message; retry: boolean }
  | { at: `entry`; lists: EntryLists; notice: Message | null }
  /** `repeats`: a repeating entry was saved, not one entry. */
  | { at: `kept`; id: string; repeats: boolean; reason: `offline` | `server` }
  | { at: `saved`; repeats: boolean }

const BLANK_CONNECT = { server: DEFAULT_SERVER, token: ``, group: `` }
const NO_CONNECT_ERRORS: ClipperConnectErrors = {
  server: null,
  token: null,
  group: null,
  form: null,
}

function failureOf(cause: unknown): ApiFailure {
  return cause instanceof ApiFailure ? cause : new ApiFailure(`UNREACHABLE`)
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
    return { draft: null, notice: failure.answer ? failureMessage(failure) : `Clipper.readFailed` }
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
        return { ...NO_CONNECT_ERRORS, group: failureMessage(failure) }
      default:
        return { ...NO_CONNECT_ERRORS, form: failureMessage(failure) }
    }
  }
}

/** The form's field a refusal names, `null` when it names neither. */
function fieldToFix(refusal: Message): `account` | `category` | null {
  const reason = typeof refusal === `object` && `error` in refusal ? refusal.error.reason : ``
  if (reason?.startsWith(`ACCOUNT_`)) return `account`
  return reason?.startsWith(`CATEGORY_`) ? `category` : null
}

/** A refused draft as its row and its delete dialog show it. */
function listed(draft: Draft): ClipperRefusedDraft {
  return {
    id: draft.entityId,
    memo: draft.payload.fields.memo,
    amount: draft.payload.fields.amount,
    currency: draft.payload.fields.currency,
    reason: refusalOf(draft),
    repeats: isRepeatingDraft(draft),
  }
}

const today = (lists: EntryLists) => todayInTz(lists.timeZone ?? deviceFormat().timeZone)

/** Sends what waits; storage that fails shows on the next Save. */
function send(queue: EntryQueue): void {
  queue.flush().catch((error) => console.error(`Clipper: the waiting drafts were not sent`, error))
}

/**
 * The popup, from the kept connection or the connect form to the saved entry. `queuePorts` replaces
 * what the queue takes from the browser.
 */
export function ClipperView({ queuePorts }: { queuePorts?: QueuePorts }): JSX.Element {
  const t = useAppText()
  const [connection, setConnection] = useState<Connection | null>(null)
  const [phase, setPhase] = useState<Phase>({ at: `loading` })
  const [form, setForm] = useState(BLANK_CONNECT)
  const [formErrors, setFormErrors] = useState(NO_CONNECT_ERRORS)
  const [pending, setPending] = useState(false)
  const [value, setValue] = useState<TransactionEditorValue | null>(null)
  const [keepCurrency, setKeepCurrency] = useState(false)
  /** The page's repeat and its switch, `null` when the page named none. */
  const [repeat, setRepeat] = useState<DraftRepeat | null>(null)
  const [errors, setErrors] = useState(NO_ENTRY_ERRORS)
  const [saving, setSaving] = useState(false)
  const [lists, setLists] = useState<EntryLists | null>(null)
  const [drafts, setDrafts] = useState<readonly Draft[]>([])
  /** Why Disconnect asks first: no drafts, drafts wait, or unreadable storage. */
  const [leaving, setLeaving] = useState<`empty` | `waiting` | `unreadable` | null>(null)
  /** The form holds a refused draft opened again. */
  const [reopened, setReopened] = useState(false)
  const [leaveError, setLeaveError] = useState<Message | null>(null)
  /** The id of the draft in the form, made once, so a second press adds nothing. */
  const [draftId, setDraftId] = useState(``)
  /** The field a reopened draft's refusal names, which the form focuses instead of the amount. */
  const [focusField, setFocusField] = useState<`account` | `category` | null>(null)
  /** JSON snapshot of the form when `showEntry` opened it, to tell if the person changed it. */
  const [baseline, setBaseline] = useState(``)
  /** The refused draft waiting for confirmation before it replaces edited form values. */
  const [replacing, setReplacing] = useState<Draft | null>(null)
  /** The refused draft whose deletion is asked about. */
  const [deleting, setDeleting] = useState<Draft | null>(null)
  const [deleteError, setDeleteError] = useState<Message | null>(null)
  const [deletions, setDeletions] = useState(0)
  const queue = useMemo(
    () => connection && createEntryQueue(connection, queuePorts),
    [connection],
  )

  useEffect(() => {
    if (!queue) return
    const stop = queue.subscribe(setDrafts)
    const flush = () => send(queue)
    flush()
    addEventListener(`online`, flush)
    return () => {
      stop()
      removeEventListener(`online`, flush)
      setDrafts([])
    }
  }, [queue])

  /** A new `id` remounts the form, which then takes focus and scrolls into view. */
  function showEntry(
    next: EntryLists,
    form: TransactionEditorValue,
    notice: Message | null,
    repeat: DraftRepeat | null,
    keepCurrency: boolean,
    id = uuidV7(),
    field: `account` | `category` | null = null,
  ): void {
    setDraftId(id)
    setReopened(false)
    setFocusField(field)
    setLists(next)
    setValue(form)
    setKeepCurrency(keepCurrency)
    setRepeat(repeat)
    setBaseline(JSON.stringify({ value: form, repeatOn: repeat?.on ?? false }))
    setErrors(NO_ENTRY_ERRORS)
    setPhase({ at: `entry`, lists: next, notice })
  }

  /** A refused draft back in the form, under its own id, with why it was refused. */
  function edit(draft: Draft): void {
    const refusal = refusalOf(draft)
    const { value, repeat = null } = draft.payload
    showEntry(lists!, value, null, repeat, true, draft.entityId, fieldToFix(refusal))
    setReopened(true)
    setErrors({ ...NO_ENTRY_ERRORS, form: refusal })
  }

  async function deleteDraft(): Promise<void> {
    try {
      await queue!.remove(deleting!)
    } catch {
      setDeleteError(`Clipper.deleteEntryFailed`)
      return
    }
    setDeleting(null)
    setDeletions(deletions + 1)
  }

  // The pressed Delete is gone with its row, so focus moves on once the dialog has closed.
  useEffect(() => {
    if (deletions) document.getElementById(`clipper-disconnect`)?.focus()
  }, [deletions])

  // A draft refused while its "kept" screen is up goes back into the form.
  const keptDraft = phase.at === `kept`
    ? drafts.find((draft) => draft.entityId === phase.id)
    : undefined
  useEffect(() => {
    if (keptDraft?.status === `conflict`) edit(keptDraft)
  }, [keptDraft?.status])

  async function open(next: Connection): Promise<void> {
    setConnection(next)
    setPhase({ at: `loading` })
    const api = tokenApi(next)
    try {
      const ai = await api.probe()
      const [accounts, categories, timeZone, read, last] = await Promise.all([
        api.accounts(),
        api.categories(),
        api.timeZone(),
        pageDraft(api, ai),
        kept().catch((error) => {
          console.error(`Clipper: the kept settings were not read`, error)
          return {}
        }),
      ])
      const live = {
        timeZone,
        accounts: accounts.filter((account) => !account.archived),
        categories: categories.filter((category) => !category.archived),
      }
      // Only the next opening without a connection needs them: the live form opens either way.
      await keep({ lists: { ...live, server: next.server, groupId: next.groupId } }).catch((
        error,
      ) => console.error(`Clipper: the lists were not kept`, error))
      showEntry(
        live,
        draftValue({ ...live, draft: read.draft, kept: last, today: today(live) }),
        read.notice,
        read.draft?.repeat ? { every: read.draft.repeat, on: true } : null,
        !!read.draft?.currency,
      )
    } catch (cause) {
      const failure = failureOf(cause)
      const last = await kept().catch((error) => {
        console.error(`Clipper: the kept settings were not read`, error)
        return null
      })
      if (!last) {
        setPhase({
          at: `problem`,
          title: `Clipper.storageTitle`,
          message: `Clipper.storageFailed`,
          retry: true,
        })
        return
      }
      // Another household's accounts must not be offered for this one.
      const own = last.lists?.server === next.server && last.lists.groupId === next.groupId
        ? last.lists
        : null
      if (failure.reason === `UNREACHABLE` && own) {
        const form = draftValue({ ...own, draft: null, kept: last, today: today(own) })
        showEntry(own, form, `Clipper.offline`, null, false)
        return
      }
      const retry = !CONNECTION_REFUSALS.includes(failure.reason)
      setPhase({ at: `problem`, message: failureMessage(failure), retry })
    }
  }

  function load(): void {
    setPhase({ at: `loading` })
    void kept().then(
      (last) => (last.connection ? open(last.connection) : setPhase({ at: `connect` })),
      () =>
        setPhase({
          at: `problem`,
          title: `Clipper.storageTitle`,
          message: `Clipper.storageFailed`,
          retry: true,
        }),
    )
  }

  useEffect(() => {
    load()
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
    const found = await queue!.inspect().catch((error) => {
      console.error(`Clipper: the queue could not be checked`, error)
      return `unreadable` as const
    })
    setLeaveError(null)
    setLeaving(found)
  }

  async function confirmEmptyDisconnect(): Promise<void> {
    const found = await queue!.destroyIfEmpty().catch((error) => {
      console.error(`Clipper: the queue stayed`, error)
      return `deleted` as const
    })
    if (found !== `deleted`) {
      setLeaveError(null)
      setLeaving(found)
      return
    }
    await leave()
  }

  async function deleteAndLeave(): Promise<void> {
    try {
      await queue!.destroy()
    } catch {
      setLeaveError(`Clipper.deleteFailed`)
      return
    }
    await leave()
  }

  async function leave(): Promise<void> {
    const server = connection?.server
    await forget()
    if (server) await forgetServer(server)
    setLeaving(null)
    setConnection(null)
    setValue(null)
    setLists(null)
    setPhase({ at: `connect` })
  }

  async function saveEntry(lists: EntryLists): Promise<void> {
    if (!value || !queue) return
    const every = repeat?.on ? repeat.every : null
    const repeats = every !== null
    const checked = entryFields(value, { ...lists, today: today(lists) }, every)
    if (`errors` in checked) {
      setErrors(checked.errors)
      return
    }
    setSaving(true)
    setErrors(NO_ENTRY_ERRORS)
    const id = draftId
    try {
      const payload = { fields: checked.fields, value, ...(repeat && { repeat }) }
      const outcome = await queue.save(id, payload, reopened)
      if (outcome.kind === `refused`) {
        setErrors({ ...NO_ENTRY_ERRORS, form: outcome.message })
        return
      }
      // The entry is saved by now: only the next form's defaults are at stake.
      await keep({ accountId: checked.fields.accountId, categoryId: checked.fields.categoryId })
        .catch((error) => console.error(`Clipper: the last choices were not kept`, error))
      setPhase(
        outcome.kind === `sent`
          ? { at: `saved`, repeats }
          : outcome.kind === `kept`
          ? { at: `kept`, id, repeats, reason: outcome.reason }
          : { at: `problem`, message: outcome.message, retry: false },
      )
    } catch {
      setErrors({ ...NO_ENTRY_ERRORS, form: `Clipper.notSaved` })
    } finally {
      setSaving(false)
    }
  }

  const draftOf = (id: string) => drafts.find((draft) => draft.entityId === id)!
  const formChanged = phase.at === `entry` && value !== null &&
    JSON.stringify({ value, repeatOn: repeat?.on ?? false }) !== baseline
  // The draft open in the form is not listed, so it cannot be deleted or reopened from under it.
  const refused = drafts.filter((draft) =>
    draft.status === `conflict` && !(phase.at === `entry` && draft.entityId === draftId)
  )
  const footer = connection && (
    <>
      <ClipperDrafts
        refused={refused.map(listed)}
        disabled={saving}
        onEdit={lists
          ? (id) => {
            const draft = draftOf(id)
            if (formChanged) setReplacing(draft)
            else edit(draft)
          }
          : undefined}
        onDelete={(id) => {
          setDeleteError(null)
          setDeleting(draftOf(id))
        }}
      />
      {replacing && (
        <ClipperReplaceDialog
          draft={listed(replacing)}
          onReplace={() => {
            const draft = replacing
            setReplacing(null)
            edit(draft)
          }}
          onCancel={() => setReplacing(null)}
        />
      )}
      {deleting && (
        <ClipperDeleteDialog
          draft={listed(deleting)}
          error={deleteError}
          onDelete={deleteDraft}
          onCancel={() => setDeleting(null)}
        />
      )}
      <ClipperFooter
        host={new URL(connection.server).host}
        onDisconnect={disconnect}
        disabled={saving}
        primary={phase.at === `problem` && !phase.retry && !isRoleRefusal(phase.message)}
      />
      {leaving === `empty` && (
        <ClipperDisconnectDialog
          host={new URL(connection.server).host}
          onConfirm={confirmEmptyDisconnect}
          onCancel={() => setLeaving(null)}
        />
      )}
      <ClipperLeaveDialog
        open={leaving === `waiting` || leaving === `unreadable`}
        unreadable={leaving === `unreadable`}
        error={leaveError}
        onKeep={leave}
        onDelete={deleteAndLeave}
        onClose={() => setLeaving(null)}
      />
    </>
  )
  const savedScreen = (repeats: boolean) => (
    <ClipperSavedScreen
      href={`${connection!.server}/${repeats ? `recurring` : `transactions`}?group=${
        connection!.groupId
      }`}
      repeats={repeats}
      footer={footer}
    />
  )
  const screen = (): JSX.Element => {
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
            title={phase.title}
            message={phase.message}
            onRetry={phase.retry
              ? () => {
                if (connection) {
                  send(queue!)
                  void open(connection)
                } else {
                  load()
                }
              }
              : undefined}
            footer={footer}
          />
        )
      case `saved`:
        return savedScreen(phase.repeats)
      case `kept`:
        // Gone from the queue: it was sent.
        return keptDraft
          ? <ClipperKeptScreen reason={phase.reason} footer={footer} />
          : savedScreen(phase.repeats)
      case `entry`: {
        const { lists } = phase
        const references = entryReferences(lists)
        return (
          <>
            <TransactionEditorScreen
              key={draftId}
              focusField={focusField}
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
                if (next.currency !== undefined) setKeepCurrency(next.currency !== null)
                const changed = entryChange(
                  value!,
                  keepCurrency && next.accountId !== undefined
                    ? { currency: value!.currency, ...next }
                    : next,
                  references,
                )
                setErrors(errorsAfterChange(errors, value!, changed))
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
              onCancel={closePopup}
              stickyFooter
              notice={
                <>
                  {phase.notice !== null && (
                    <div data-e2e="clipper-notice">
                      <Notice live>{messageText(t, phase.notice)}</Notice>
                    </div>
                  )}
                  {repeat && (
                    <ClipperRepeat
                      value={repeatValue(value!, repeat.every)}
                      on={repeat.on}
                      onChange={(on) => {
                        setRepeat({ ...repeat, on })
                        // The repeat's own refusals no longer hold; Save checks the rest again.
                        setErrors({
                          ...errors,
                          parts: null,
                          date: null,
                          form: errors.form === `Clipper.repeatPlanLimit` ? null : errors.form,
                        })
                      }}
                      today={today(lists)}
                    />
                  )}
                </>
              }
            />
            {footer}
          </>
        )
      }
    }
  }
  // Outside the switch, so its live region stays mounted through every phase.
  const pendingDrafts = drafts.filter((draft) =>
    draft.status === `pending` && !(saving && draft.entityId === draftId)
  )
  return (
    <>
      <ClipperSummary
        pending={pendingDrafts.length}
        pendingRepeating={pendingDrafts.length > 0 && pendingDrafts.every(isRepeatingDraft)}
        refused={refused.length}
        refusedRepeating={refused.length > 0 && refused.every(isRepeatingDraft)}
        onSeeWhy={phase.at === `loading` ? undefined : () => {
          const heading = document.getElementById(`clipper-refused`)!
          heading.focus()
          heading.scrollIntoView({ block: `start` })
        }}
      />
      {screen()}
    </>
  )
}

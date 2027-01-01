/**
 * The Clipper's client of the token API (docs/token-api.md): the AI probe, the purchase read, the
 * accounts and categories, and the entry's add. Web standards only, with `fetch` injected so the
 * tests need no network. The token travels in the `Authorization` header and nowhere else: never
 * in an address, a body or an error.
 *
 * @module
 */

import type { PurchaseDraft } from "@spy4x/bank-statements/purchase"
import type { CategoryKind } from "@domain/categories"
import { groupTimeZone } from "@domain/groups"
import type { RecurringRuleRequestFields } from "@domain/recurring"
import type { TransactionKind } from "@domain/transactions"
import type { ErrorAnswer, Message } from "@ui/shell/message.ts"
import type {
  TransactionAccount,
  TransactionCategory,
} from "@ui/transactions/transaction-parts.tsx"

/** Where the extension sends its calls, as the person entered them when connecting. */
export interface Connection {
  /** The server's origin, such as `https://app.pursekin.com`. */
  server: string
  /** A _Read and write_ API token, `tpl_…`. */
  token: string
  /** The household the token was made for. */
  groupId: string
}

/** Whether the household's AI reads pages: on, switched off, or the server has none. */
export type AiState = `on` | `off` | `unavailable`

/** What a save sends: an expense or income as `POST …/entries` takes it, without its id. */
export interface EntryFields {
  accountId: string
  categoryId: string
  kind: TransactionKind
  amount: number
  currency: string
  accountAmount?: number
  date: string
  memo: string
  parts?: { categoryId: string; amount: number }[]
}

/** What `POST /groups/{groupId}/recurring-rules` takes besides the rule's id. */
export type RuleFields = RecurringRuleRequestFields & { memo: string }

/**
 * A call the server refused or never answered. `reason` is the API's (`TOKEN_INVALID`,
 * `AI_OFF`, …), or `UNREACHABLE` when no answer with one came back; `answer` is the API's refusal,
 * which a screen translates with its field errors.
 */
export class ApiFailure extends Error {
  constructor(public readonly reason: string, public readonly answer?: ErrorAnswer) {
    super(`The server refused the call: ${reason}`)
    this.name = `ApiFailure`
  }
}

/** The Clipper's own words for a refusal about the household, `null` for any other `reason`. */
export function householdRefusal(reason: string | undefined): Message | null {
  if (reason === `GROUP_NOT_FOUND`) return `Clipper.groupNotFound`
  return reason === `PLAN_LIMIT_REACHED` ? `Clipper.planLimit` : null
}

/** What a screen says about `failure`. */
export function failureMessage(failure: ApiFailure): Message {
  return householdRefusal(failure.reason) ??
    (failure.answer ? { error: failure.answer } : `Clipper.unreachable`)
}

/** How long a call may take before it counts as unreachable; a page read waits for the AI. */
const TIMEOUT_MS = 15_000

/** The token API of one household, called with `fetcher`. */
export function tokenApi(connection: Connection, fetcher: typeof fetch = fetch) {
  const base = `${connection.server}/api/v1/groups/${connection.groupId}`

  async function call<T>(
    path: string,
    init: { body?: unknown; key?: string; timeout?: false } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${connection.token}` }
    if (init.body !== undefined) headers[`content-type`] = `application/json`
    if (init.key) headers[`idempotency-key`] = init.key
    let response: Response
    try {
      response = await fetcher(`${base}${path}`, {
        method: init.body === undefined ? `GET` : `POST`,
        headers,
        credentials: `omit`,
        signal: init.timeout === false ? undefined : AbortSignal.timeout(TIMEOUT_MS),
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
    } catch (_error) {
      throw new ApiFailure(`UNREACHABLE`)
    }
    const answer = await response.json().catch(() => null)
    // A page that is not the API's, such as a hotel's sign-in, is no answer.
    if (response.ok && answer !== null) return answer as T
    const error = answer?.error
    if (typeof error?.reason !== `string`) throw new ApiFailure(`UNREACHABLE`)
    const { message, code, reason, fields } = error
    throw new ApiFailure(reason, { message, code, status: response.status, reason, fields })
  }

  type ReadAnswer = { status: `read`; draft: PurchaseDraft } | { status: `refused` }

  return {
    /**
     * Whether the household's AI is on, from a read of blank text: the server checks the token,
     * the role and both AI switches, then refuses the blank text without counting a read.
     */
    async probe(): Promise<AiState> {
      try {
        await call(`/clips/read`, { body: { text: `` } })
        return `on`
      } catch (error) {
        if (error instanceof ApiFailure && error.reason === `AI_OFF`) return `off`
        if (error instanceof ApiFailure && error.reason === `AI_UNAVAILABLE`) return `unavailable`
        throw error
      }
    },

    /** The draft the server's AI read from `text`, or `null` when it read no purchase. */
    async read(text: string): Promise<PurchaseDraft | null> {
      const answer = await call<ReadAnswer>(`/clips/read`, { body: { text }, timeout: false })
      return answer.status === `read` ? answer.draft : null
    },

    /** The household's time zone, with the same fallback as the app's editor. */
    async timeZone(): Promise<string> {
      const { group } = await call<{ group: { timeZone?: string } }>(``)
      return groupTimeZone(group)
    },

    /** Every account of the household, archived ones marked. */
    async accounts(): Promise<TransactionAccount[]> {
      const { accounts } = await call<{
        accounts: { id: string; name: string; currency: string; archivedAt: string | null }[]
      }>(`/accounts`)
      return accounts.map((account) => ({
        id: account.id,
        name: account.name,
        currency: account.currency,
        archived: account.archivedAt !== null,
      }))
    },

    /** Every category of the household, archived ones marked. */
    async categories(): Promise<TransactionCategory[]> {
      const { categories } = await call<{
        categories: {
          id: string
          name: string
          kind: CategoryKind
          parentId: string | null
          archivedAt: string | null
        }[]
      }>(`/categories`)
      return categories.map((category) => ({
        id: category.id,
        name: category.name,
        kind: category.kind,
        parentId: category.parentId,
        archived: category.archivedAt !== null,
      }))
    },

    /**
     * Adds one expense or income under `id`, with `key` as its `Idempotency-Key`: the same pair
     * again adds nothing.
     */
    async addEntry(id: string, entry: EntryFields, key: string): Promise<void> {
      const answer = await call<{ transaction?: { id?: string } }>(`/entries`, {
        body: { ...entry, id },
        key,
      })
      // A 200 without this entry is not the route's answer, so the draft waits.
      if (answer.transaction?.id !== id) throw new ApiFailure(`UNREACHABLE`)
    },

    /** Adds a repeating entry under `id`, once per `key`, as {@link addEntry} adds an entry. */
    async addRule(id: string, rule: RuleFields, key: string): Promise<void> {
      const answer = await call<{ rule?: { id?: string } }>(`/recurring-rules`, {
        body: { ...rule, id },
        key,
      })
      if (answer.rule?.id !== id) throw new ApiFailure(`UNREACHABLE`)
    },
  }
}

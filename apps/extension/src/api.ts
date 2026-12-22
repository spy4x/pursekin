/**
 * The Clipper's client of the token API (docs/token-api.md): the AI probe, the purchase read, the
 * accounts and categories, and the entry's save. Web standards only, with `fetch` injected so the
 * tests need no network. The token travels in the `Authorization` header and nowhere else: never
 * in an address, a body or an error.
 *
 * @module
 */

import type { PurchaseDraft } from "@spy4x/bank-statements/purchase"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { CategoryKind } from "@domain/categories"
import type { TransactionKind } from "@domain/transactions"
import type { ErrorAnswer } from "@ui/message.ts"
import type { TransactionAccount, TransactionCategory } from "@ui/transaction-parts.tsx"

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

/** The token API of one household, called with `fetcher`. */
export function tokenApi(connection: Connection, fetcher: typeof fetch = fetch) {
  const base = `${connection.server}/api/v1/groups/${connection.groupId}`

  async function call<T>(path: string, init: { body?: unknown; key?: string } = {}): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${connection.token}` }
    if (init.body !== undefined) headers[`content-type`] = `application/json`
    if (init.key) headers[`idempotency-key`] = init.key
    let response: Response
    try {
      response = await fetcher(`${base}${path}`, {
        method: init.body === undefined ? `GET` : `POST`,
        headers,
        credentials: `omit`,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
    } catch (_error) {
      throw new ApiFailure(`UNREACHABLE`)
    }
    const answer = await response.json().catch(() => null)
    if (response.ok) return answer as T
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
      const answer = await call<ReadAnswer>(`/clips/read`, { body: { text } })
      return answer.status === `read` ? answer.draft : null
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
     * The save of one draft. Its entry id and `Idempotency-Key` are made once, here, so a retry
     * after a failure or a timeout sends both again and the server adds one entry. A second call
     * while one is in flight shares it. Resolves the entry's id.
     */
    entrySave(): (entry: EntryFields) => Promise<string> {
      const id = uuidV7()
      const key = uuidV7()
      let inFlight: Promise<string> | null = null
      return (entry) => {
        inFlight ??= call(`/entries`, { body: { ...entry, id }, key })
          .then(() => id)
          .finally(() => inFlight = null)
        return inFlight
      }
    },
  }
}

/**
 * The AI read of an import's columns as the page asks for it (`docs/imports.md`, "Reading an
 * unknown format with AI"): `statement.aiSample` and `statement.aiSend` over the app's calls.
 *
 * @module
 */
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import type { RetryOptions } from "@spy4x/realtime/calls"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  StatementAiError,
  type StatementAiErrorCode,
  type StatementAiResult,
  type StatementAiSample,
} from "@domain/transactions"
import type { StatementAiPort } from "@ui/imports/statement-ai-read.tsx"

/** The app's calls, as `callQuery` and `callCommandOverHttp` in `modules.ts` make them. */
export interface StatementAiCalls {
  query<T>(name: string, payload: unknown): Promise<T>
  command<T>(name: string, payload: unknown, options: RetryOptions): Promise<T>
}

/**
 * One try, and up to two and a half minutes for it: a provider can take a minute or two to answer.
 * Each press is paid for and counted against the monthly allowance, so it is never sent again by
 * itself; one try stops the retries, and going over HTTP alone stops the resend after a dropped
 * socket. Each press gets its own UUIDv7 idempotency key.
 */
export const STATEMENT_AI_CALL: RetryOptions = {
  attempts: 1,
  timeoutMs: 150_000,
  newKey: uuidV7,
}

const CODES: readonly StatementAiErrorCode[] = [
  `AI_UNAVAILABLE`,
  `PROVIDER_CHANGED`,
  `HOUSEHOLD_LIMIT`,
  `SERVER_LIMIT`,
  `PROVIDER_FAILED`,
]

/** A refusal whose reason is one of the AI read's codes becomes its `StatementAiError`. */
function ownError(error: unknown): unknown {
  if (!(error instanceof RealtimeRequestError)) return error
  const code = CODES.find((candidate) => candidate === error.reason)
  return code ? new StatementAiError(code, error.message) : error
}

/**
 * The AI read of import `importId` in group `groupId`. Each `send` is one press: one try with its
 * own idempotency key, never retried automatically. A send that reads the file calls `refresh`, so
 * the page shows the import being read again; a send that loses the connection also tries `refresh`
 * once before rethrowing, so the page can pick up a read the server finished.
 */
export function createStatementAiPort(
  groupId: string,
  importId: string,
  calls: StatementAiCalls,
  refresh: () => void | Promise<void>,
): StatementAiPort {
  const payload = { groupId, importId }
  return {
    async sample() {
      try {
        return await calls.query<StatementAiSample>(`statement.aiSample`, payload)
      } catch (error) {
        throw ownError(error)
      }
    },
    async send(provider?: string, target?: string) {
      let result: StatementAiResult
      try {
        result = await calls.command<StatementAiResult>(
          `statement.aiSend`,
          {
            ...payload,
            ...(provider ? { provider } : {}),
            ...(target ? { target } : {}),
          },
          STATEMENT_AI_CALL,
        )
      } catch (error) {
        if (error instanceof ConnectionLostError) {
          try {
            await refresh()
          } catch {
            // Keep the original connection error even if reloading the import fails.
          }
          throw error
        }
        throw ownError(error)
      }
      if (result.status === `read`) await refresh()
      return result
    },
  }
}

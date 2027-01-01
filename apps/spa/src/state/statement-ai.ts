/**
 * The AI read of an import's columns as the page asks for it (`docs/imports.md`, "Reading an
 * unknown format with AI"): `statement.aiSample` and `statement.aiSend` over the app's calls.
 *
 * @module
 */
import { RealtimeRequestError } from "@spy4x/realtime"
import type { RetryOptions } from "@spy4x/realtime/calls"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  StatementAiError,
  type StatementAiErrorCode,
  type StatementAiResult,
  type StatementAiSample,
} from "@domain/transactions"
import type { StatementAiPort } from "@ui/imports/statement-ai-read.tsx"

/** The app's calls, as `callQuery` and `callCommand` in `modules.ts` make them. */
export interface StatementAiCalls {
  query<T>(name: string, payload: unknown): Promise<T>
  command<T>(name: string, payload: unknown, options: RetryOptions): Promise<T>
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
 * The AI read of import `importId` in group `groupId`. Each `send` is one press: its own
 * idempotency key, kept only across that press's automatic retries. A send that reads the file
 * calls `refresh`, so the page shows the import being read again.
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
          { newKey: uuidV7 },
        )
      } catch (error) {
        throw ownError(error)
      }
      if (result.status === `read`) await refresh()
      return result
    },
  }
}

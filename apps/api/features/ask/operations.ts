import { AskAnswerQuery, type AskAnswerResult, parseAskRequest } from "@domain/ask"
import type { Actor } from "@domain/identity"
import type { Operations } from "@spy4x/realtime/operations"
import type { OperationBuses } from "../operation-buses.ts"

/** What Ask Pursekin needs from the app: the query bus. */
export interface AskOperationDependencies {
  answer(query: AskAnswerQuery): Promise<AskAnswerResult>
}

/** {@link createAskOperations} with `ask.answer` dispatched on the query bus. */
export function askOperationsOnBuses(
  { queryBus }: Pick<OperationBuses, `queryBus`>,
): Operations<Actor> {
  return createAskOperations({ answer: (query) => queryBus.execute(query) })
}

/**
 * The Ask Pursekin query operation. The socket and `POST /api/call/ask.answer` both serve it; no
 * API token may send it (`cqrs/token-scope.ts` lists it nowhere).
 */
export function createAskOperations(dependencies: AskOperationDependencies): Operations<Actor> {
  return {
    "ask.answer": {
      kind: `query`,
      handle: async ({ actor, payload }) => {
        const input = parseAskRequest(payload)
        return await dependencies.answer(new AskAnswerQuery({ actor, ...input }))
      },
    },
  }
}

import {
  parseStatementAiRequest,
  parseStatementAiSendRequest,
  type StatementAiResult,
  type StatementAiSample,
  StatementAiSampleQuery,
  StatementAiSendCommand,
} from "@domain/transactions"
import type { Actor } from "@domain/identity"
import type { Operations } from "@spy4x/realtime/operations"
import type { OperationBuses } from "../operation-buses.ts"

/** What the AI statement read's requests need from the app: the buses. */
export interface StatementAiOperationDependencies {
  sample(query: StatementAiSampleQuery): Promise<StatementAiSample>
  send(command: StatementAiSendCommand): Promise<StatementAiResult>
}

/** {@link createStatementAiOperations} with each request dispatched on its bus. */
export function statementAiOperationsOnBuses(
  { commandBus, queryBus }: OperationBuses,
): Operations<Actor> {
  return createStatementAiOperations({
    sample: (query) => queryBus.execute(query),
    send: (command) => commandBus.execute(command),
  })
}

/**
 * The AI statement read's requests (`docs/imports.md`, "Reading an unknown format with AI"). The
 * socket and `POST /api/call/<name>` both serve this list. Each parses its payload and dispatches
 * on a bus; who may ask is decided in the handler. No API token may send them
 * (`cqrs/token-scope.ts` lists them nowhere), so a script never spends an AI read.
 */
export function createStatementAiOperations(
  dependencies: StatementAiOperationDependencies,
): Operations<Actor> {
  return {
    "statement.aiSample": {
      kind: "query",
      handle: async ({ actor, payload }) =>
        await dependencies.sample(
          new StatementAiSampleQuery({ actor, ...parseStatementAiRequest(payload) }),
        ),
    },
    "statement.aiSend": {
      kind: "command",
      // An idempotency key makes a retried send answer the first one's result, never send again.
      handle: async ({ actor, requestId, payload, idempotencyKey }) =>
        await dependencies.send(
          new StatementAiSendCommand({
            actor,
            ...parseStatementAiSendRequest(payload),
            requestId,
            idempotencyKey,
          }),
        ),
    },
  }
}

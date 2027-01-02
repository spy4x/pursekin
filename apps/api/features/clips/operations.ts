import { EntryReadCommand, type EntryReadResult, parseEntryReadRequest } from "@domain/transactions"
import type { Actor } from "@domain/identity"
import type { Operations } from "@spy4x/realtime/operations"
import type { OperationBuses } from "../operation-buses.ts"

/** What the entry read's request needs from the app: the command bus. */
export interface EntryReadOperationDependencies {
  read(command: EntryReadCommand): Promise<EntryReadResult>
}

/** {@link createEntryReadOperations} with the request dispatched on its bus. */
export function entryReadOperationsOnBuses({ commandBus }: OperationBuses): Operations<Actor> {
  return createEntryReadOperations({ read: (command) => commandBus.execute(command) })
}

/**
 * The typed line's read. The socket and `POST /api/call/entry.read` both serve it. No API token
 * may send it (`cqrs/token-scope.ts` lists it nowhere), so a script never spends an AI read.
 */
export function createEntryReadOperations(
  dependencies: EntryReadOperationDependencies,
): Operations<Actor> {
  return {
    "entry.read": {
      kind: "command",
      // With an idempotency key, a resend of an answered request gets the same answer and calls no
      // provider. A resend after a failure, or after the first run's claim lapses, may call it.
      handle: async ({ actor, requestId, payload, idempotencyKey }) =>
        await dependencies.read(
          new EntryReadCommand({
            actor,
            ...parseEntryReadRequest(payload),
            requestId,
            idempotencyKey,
          }),
        ),
    },
  }
}

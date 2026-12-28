import {
  parsePositionRequest,
  type Position,
  PositionCreateCommand,
  positionCreatePayloadSchema,
  PositionDeleteCommand,
  positionDeletePayloadSchema,
  positionListPayloadSchema,
  PositionListQuery,
  PositionUpdateCommand,
  positionUpdatePayloadSchema,
  type PositionWriteResult,
} from "@domain/positions"
import type { Actor } from "@domain/identity"
import type { Operations } from "@spy4x/realtime/operations"
import type { OperationBuses } from "../operation-buses.ts"

/** What the position requests need from the app: the buses. */
export interface PositionOperationDependencies {
  create(command: PositionCreateCommand): Promise<PositionWriteResult>
  update(command: PositionUpdateCommand): Promise<{ position: Position }>
  delete(command: PositionDeleteCommand): Promise<{ position: Position }>
  list(query: PositionListQuery): Promise<{ positions: Position[] }>
}

/** {@link createPositionOperations} with each request dispatched on its bus. */
export function positionOperationsOnBuses(
  { commandBus, queryBus }: OperationBuses,
): Operations<Actor> {
  return createPositionOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    list: (query) => queryBus.execute(query),
  })
}

/**
 * The position commands and queries, listed once. The socket and `POST /api/call/<name>` both
 * serve this list. Each one parses its payload and dispatches on the bus; who may do what is
 * decided in the handlers.
 */
export function createPositionOperations(
  dependencies: PositionOperationDependencies,
): Operations<Actor> {
  return {
    "position.create": {
      kind: "command",
      handle: async ({ actor, requestId, payload, idempotencyKey }) => {
        const input = parsePositionRequest(positionCreatePayloadSchema, payload)
        return await dependencies.create(
          new PositionCreateCommand({ actor, ...input, requestId, idempotencyKey }),
        )
      },
    },
    "position.update": {
      kind: "command",
      handle: async ({ actor, requestId, payload, idempotencyKey }) => {
        const input = parsePositionRequest(positionUpdatePayloadSchema, payload)
        return await dependencies.update(
          new PositionUpdateCommand({ actor, ...input, requestId, idempotencyKey }),
        )
      },
    },
    "position.delete": {
      kind: "command",
      handle: async ({ actor, requestId, payload, idempotencyKey }) => {
        const input = parsePositionRequest(positionDeletePayloadSchema, payload)
        return await dependencies.delete(
          new PositionDeleteCommand({ actor, ...input, requestId, idempotencyKey }),
        )
      },
    },
    "position.list": {
      kind: "query",
      handle: async ({ actor, payload }) => {
        const input = parsePositionRequest(positionListPayloadSchema, payload)
        return await dependencies.list(new PositionListQuery({ actor, ...input }))
      },
    },
  }
}

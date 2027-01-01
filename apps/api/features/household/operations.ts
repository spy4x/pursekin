import {
  type BillReminder,
  HouseholdBillReminderQuery,
  HouseholdSetBillReminderCommand,
  householdSetBillReminderPayloadSchema,
  type HouseholdSettings,
  householdSettingsPayloadSchema,
  HouseholdSettingsQuery,
  type HouseholdSettingsView,
  HouseholdUpdateSettingsCommand,
  householdUpdateSettingsPayloadSchema,
  parseHouseholdRequest,
} from "@domain/money"
import {
  type BudgetMessage,
  budgetMessageReadPayloadSchema,
  budgetMessageSetPayloadSchema,
  HouseholdBudgetMessageQuery,
  HouseholdSetBudgetMessageCommand,
  parseBudgetRequest,
} from "@domain/budgets"
import type { Actor } from "@domain/identity"
import type { Operations } from "@spy4x/realtime/operations"
import type { OperationBuses } from "../operation-buses.ts"

/** What the household requests need from the app: the buses. */
export interface HouseholdOperationDependencies {
  updateSettings(command: HouseholdUpdateSettingsCommand): Promise<{ settings: HouseholdSettings }>
  settings(query: HouseholdSettingsQuery): Promise<HouseholdSettingsView>
  setBillReminder(command: HouseholdSetBillReminderCommand): Promise<BillReminder>
  billReminder(query: HouseholdBillReminderQuery): Promise<BillReminder>
  setBudgetMessage(command: HouseholdSetBudgetMessageCommand): Promise<BudgetMessage>
  budgetMessage(query: HouseholdBudgetMessageQuery): Promise<BudgetMessage>
}

/** {@link createHouseholdOperations} with each request dispatched on its bus. */
export function householdOperationsOnBuses(
  { commandBus, queryBus }: OperationBuses,
): Operations<Actor> {
  return createHouseholdOperations({
    updateSettings: (command) => commandBus.execute(command),
    settings: (query) => queryBus.execute(query),
    setBillReminder: (command) => commandBus.execute(command),
    billReminder: (query) => queryBus.execute(query),
    setBudgetMessage: (command) => commandBus.execute(command),
    budgetMessage: (query) => queryBus.execute(query),
  })
}

/**
 * The household commands and queries. The socket and `POST /api/call/<name>` both serve this
 * list, so they have no REST route. Each one parses its payload and dispatches on the bus; who may
 * do what is decided in the handlers.
 */
export function createHouseholdOperations(
  dependencies: HouseholdOperationDependencies,
): Operations<Actor> {
  return {
    "household.updateSettings": {
      kind: "command",
      handle: async ({ actor, requestId, payload, idempotencyKey }) => {
        const input = parseHouseholdRequest(householdUpdateSettingsPayloadSchema, payload)
        return await dependencies.updateSettings(
          new HouseholdUpdateSettingsCommand({ actor, ...input, requestId, idempotencyKey }),
        )
      },
    },
    "household.setBillReminder": {
      kind: "command",
      handle: async ({ actor, payload }) => {
        const input = parseHouseholdRequest(householdSetBillReminderPayloadSchema, payload)
        return await dependencies.setBillReminder(
          new HouseholdSetBillReminderCommand({ actor, ...input }),
        )
      },
    },
    "household.billReminder": {
      kind: "query",
      handle: async ({ actor, payload }) => {
        const input = parseHouseholdRequest(householdSettingsPayloadSchema, payload)
        return await dependencies.billReminder(new HouseholdBillReminderQuery({ actor, ...input }))
      },
    },
    "household.setBudgetMessage": {
      kind: "command",
      handle: async ({ actor, payload }) => {
        const input = parseBudgetRequest(budgetMessageSetPayloadSchema, payload)
        return await dependencies.setBudgetMessage(
          new HouseholdSetBudgetMessageCommand({ actor, ...input }),
        )
      },
    },
    "household.budgetMessage": {
      kind: "query",
      handle: async ({ actor, payload }) => {
        const input = parseBudgetRequest(budgetMessageReadPayloadSchema, payload)
        return await dependencies.budgetMessage(
          new HouseholdBudgetMessageQuery({ actor, ...input }),
        )
      },
    },
    "household.settings": {
      kind: "query",
      handle: async ({ actor, payload }) => {
        const input = parseHouseholdRequest(householdSettingsPayloadSchema, payload)
        return await dependencies.settings(new HouseholdSettingsQuery({ actor, ...input }))
      },
    },
  }
}

import { type Actor, GuestReminderKind } from "@domain/identity"
import { createOperationRateLimits } from "../middlewares/operation-rate-limits.ts"
import { createRedisRateLimitStore } from "@spy4x/server/kv"
import type { Operations } from "@spy4x/realtime/operations"
import { groupOperationsOnBuses } from "../features/groups/operations.ts"
import { onboardingOperationsOnBuses } from "../features/onboarding/operations.ts"
import { preferencesOperationsOnBuses } from "../features/preferences/operations.ts"
import { weeklyDigestOperationsOnBuses } from "../features/weekly-digest/operations.ts"
import { profileOperationsOnBuses } from "../features/profile/operations.ts"
import { pushOperationsOnBuses } from "../features/push/operations.ts"
import { pictureOperationsOnBuses } from "../features/profile/picture.ts"
import { createAccountOperations } from "../features/accounts/operations.ts"
import { createCategoryOperations } from "../features/categories/operations.ts"
import { createTransactionOperations } from "../features/transactions/operations.ts"
import { createTransferOperations } from "../features/transfers/operations.ts"
import { createBudgetOperations } from "../features/budgets/operations.ts"
import { createGoalOperations } from "../features/goals/operations.ts"
import { createPositionOperations } from "../features/positions/operations.ts"
import { createHouseholdOperations } from "../features/household/operations.ts"
import { createInsightsOperations } from "../features/insights/operations.ts"
import { createStatementAiOperations } from "../features/statement-ai/operations.ts"
import { createRecurringRuleOperations } from "../features/recurring/operations.ts"
import { createNotesOperations } from "../features/notes/switch.ts"
import { attachmentOperationsOnBuses } from "../features/attachments/attachments.ts"
import { attachmentKinds } from "@server/attachments/registry.ts"
import { tagOperationsOnBuses } from "../features/tags/operations.ts"
import { signIn } from "./auth.ts"
import { kv } from "./cache.ts"
import { commandBus } from "./commandBus.ts"
import { config } from "./config.ts"
import { db } from "./db.ts"
import { groupListCursor } from "./group-list-cursor.ts"
import { log } from "./log.ts"
import { noteListCursor } from "./note-list-cursor.ts"
import { queryBus } from "./queryBus.ts"
import { Realtime } from "./realtime.ts"

/** The per-person budget both adapters spend from; they `identify` each call's caller. */
export const operationRateLimits = createOperationRateLimits({
  budget: config.operationBudget,
  store: (keyPrefix) => createRedisRateLimitStore(kv, { keyPrefix }),
  onStoreError: (error) => log("error: operation rate limit store failed and was let pass", error),
})

/** What every feature's operations dispatch through. */
const buses = { commandBus, queryBus }

/**
 * Everything the API can be asked to do by name (`note.create`). Each aggregate lists its own
 * operations once, and two adapters serve this one table: the socket ({@link realtime}) and
 * `POST /api/call/<name>` (`routes/call.ts`). Every call spends the caller's operation budget.
 */
export const operations: Operations<Actor> = operationRateLimits.limit({
  ...groupOperationsOnBuses({ ...buses, cursor: groupListCursor }),
  ...profileOperationsOnBuses(buses),
  ...onboardingOperationsOnBuses(buses),
  ...preferencesOperationsOnBuses(buses),
  ...weeklyDigestOperationsOnBuses(buses),
  ...pushOperationsOnBuses(buses),
  // Tags stay on with NOTES=false: a product tags its own records without the notes.
  ...tagOperationsOnBuses(buses),
  // Off with NOTES=false: none, so their names are refused as unknown operations.
  ...createNotesOperations(config.notes, {
    ...buses,
    cursor: noteListCursor,
    // A guest's first note gets the reminder to keep it; sent once, and only to guests.
    noteCreated: (userId) => signIn.guests.remind(userId, GuestReminderKind.FirstNote),
  }),
  // Every attachment kind's operations: `attachment.*` for the notes' kind, off with NOTES=false.
  ...attachmentOperationsOnBuses(attachmentKinds(config.notes), buses),
  ...pictureOperationsOnBuses(buses),
  ...createAccountOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    archive: (command) => commandBus.execute(command),
    setDefault: (command) => commandBus.execute(command),
    setValue: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    restore: (command) => commandBus.execute(command),
    list: (query) => queryBus.execute(query),
    get: (query) => queryBus.execute(query),
    total: (query) => queryBus.execute(query),
    widget: (query) => queryBus.execute(query),
  }),
  ...createCategoryOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    archive: (command) => commandBus.execute(command),
    list: (query) => queryBus.execute(query),
    get: (query) => queryBus.execute(query),
  }),
  ...createTransactionOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    restore: (command) => commandBus.execute(command),
    get: (query) => queryBus.execute(query),
    listDeleted: (query) => queryBus.execute(query),
    ledger: (query) => queryBus.execute(query),
    widget: (query) => queryBus.execute(query),
    categoryWidget: (query) => queryBus.execute(query),
    monthWidget: (query) => queryBus.execute(query),
  }),
  ...createTransferOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    restore: (command) => commandBus.execute(command),
    get: (query) => queryBus.execute(query),
    listDeleted: (query) => queryBus.execute(query),
  }),
  ...createBudgetOperations({
    set: (command) => commandBus.execute(command),
    setMethod: (command) => commandBus.execute(command),
    move: (command) => commandBus.execute(command),
    assignSame: (command) => commandBus.execute(command),
    month: (query) => queryBus.execute(query),
    widget: (query) => queryBus.execute(query),
  }),
  ...createGoalOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    list: (query) => queryBus.execute(query),
  }),
  ...createPositionOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    list: (query) => queryBus.execute(query),
  }),
  ...createHouseholdOperations({
    updateSettings: (command) => commandBus.execute(command),
    settings: (query) => queryBus.execute(query),
    setBillReminder: (command) => commandBus.execute(command),
    billReminder: (query) => queryBus.execute(query),
    setBudgetMessage: (command) => commandBus.execute(command),
    budgetMessage: (query) => queryBus.execute(query),
  }),
  ...createInsightsOperations({ review: (query) => queryBus.execute(query) }),
  ...createStatementAiOperations({
    sample: (query) => queryBus.execute(query),
    send: (command) => commandBus.execute(command),
  }),
  ...createRecurringRuleOperations({
    create: (command) => commandBus.execute(command),
    update: (command) => commandBus.execute(command),
    delete: (command) => commandBus.execute(command),
    restore: (command) => commandBus.execute(command),
    skip: (command) => commandBus.execute(command),
    get: (query) => queryBus.execute(query),
    list: (query) => queryBus.execute(query),
  }),
})

/** The API's one realtime socket service; see {@link Realtime}. */
export const realtime = new Realtime({
  entitledSession: (sessionId) => signIn.entitledSession(sessionId),
  memberUserIds: (groupId) => db.group.listMemberUserIds(groupId),
  operations,
  identify: operationRateLimits.identify,
  log,
})

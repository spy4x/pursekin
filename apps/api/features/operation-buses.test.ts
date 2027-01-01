import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { UserMFAStatus } from "@domain/identity"
import { attachmentKinds } from "@server/attachments/registry.ts"
import { NOTES_ON } from "@server/notes/setup.ts"
import { accountOperationsOnBuses } from "./accounts/operations.ts"
import { attachmentOperationsOnBuses } from "./attachments/attachments.ts"
import { budgetOperationsOnBuses } from "./budgets/operations.ts"
import { categoryOperationsOnBuses } from "./categories/operations.ts"
import { goalOperationsOnBuses } from "./goals/operations.ts"
import { feedbackOperationsOnBuses } from "./feedback/operations.ts"
import { groupOperationsOnBuses } from "./groups/operations.ts"
import { householdOperationsOnBuses } from "./household/operations.ts"
import { insightsOperationsOnBuses } from "./insights/operations.ts"
import { entryReadOperationsOnBuses } from "./clips/operations.ts"
import { createNotesOperations } from "./notes/switch.ts"
import { positionOperationsOnBuses } from "./positions/operations.ts"
import { recurringRuleOperationsOnBuses } from "./recurring/operations.ts"
import { statementAiOperationsOnBuses } from "./statement-ai/operations.ts"
import { transactionOperationsOnBuses } from "./transactions/operations.ts"
import { transferOperationsOnBuses } from "./transfers/operations.ts"
import { onboardingOperationsOnBuses } from "./onboarding/operations.ts"
import { preferencesOperationsOnBuses } from "./preferences/operations.ts"
import { profileOperationsOnBuses } from "./profile/operations.ts"
import { pictureOperationsOnBuses } from "./profile/picture.ts"
import { pushOperationsOnBuses } from "./push/operations.ts"
import { tagOperationsOnBuses } from "./tags/operations.ts"
import { weeklyDigestOperationsOnBuses } from "./weekly-digest/operations.ts"

/** A bus that records the class of every message. A detached `execute` would throw. */
class RecordingBus {
  received: string[] = []

  execute(message: object): Promise<never> {
    this.received.push(message.constructor.name)
    return Promise.resolve({} as never)
  }
}

const actor = {
  userId: 7,
  userMfa: UserMFAStatus.NOT_CONFIGURED,
  sessionSecondFactor: SecondFactorStatus.NotRequired,
}
const groupId = `0190f3a0-0000-7000-8000-000000000001`
const otherGroupId = `0190f3a0-0000-7000-8000-000000000002`
const id = `0190f3a0-0000-7000-8000-000000000003`
const group = { groupId }
const record = { groupId, id }
const versioned = { ...record, version: 1 }
const tag = { ...record, name: `Urgent`, color: `#7c3aed` }
const note = { ...record, title: `Title`, body: `` }
const widget = { groupId, from: `2026-01-01`, to: `2026-01-31`, timeZone: `UTC` }
const attached = { groupId, noteId: id }
const subscription = {
  endpoint: `https://push.example/endpoint`,
  expirationTime: null,
  keys: { auth: `auth-key`, p256dh: `p256dh-key` },
}
const account = { ...record, name: `Cash`, kind: 1, currency: `USD`, startingBalance: 0 }
const category = {
  ...record,
  name: `Food`,
  kind: 1,
  icon: `shopping-cart`,
  color: `#7c3aed`,
  parentId: null,
}
const entry = { accountId: id, categoryId: id, kind: 1, amount: 100, currency: `USD` }
const dated = { memo: ``, date: `2026-01-15` }
const transfer = { ...record, fromAccountId: id, toAccountId: otherGroupId, sentAmount: 100 }
const month = { groupId, month: `2026-01` }
const goal = { ...record, name: `Trip`, targetAmount: 100, savedAmount: 0 }
const position = { ...record, ticker: `VWCE`, quantity: `1`, currency: `EUR` }
const rule = { ...record, ...entry, rrule: `FREQ=MONTHLY;BYMONTHDAY=15`, startDate: `2026-01-15` }
const statement = { groupId, importId: id }

/** Every operation: its name, a payload it accepts, and the bus and message it must dispatch. */
const OPERATIONS: ReadonlyArray<[string, unknown, `command` | `query`, string]> = [
  [`group.create`, { id: groupId, name: `Team` }, `command`, `GroupCreateCommand`],
  [`group.list`, undefined, `query`, `GroupListQuery`],
  [`group.get`, group, `query`, `GroupGetQuery`],
  [`group.select`, group, `command`, `GroupSelectCommand`],
  [`group.selected`, undefined, `query`, `GroupSelectedQuery`],
  [`group.rename`, { groupId, name: `Team` }, `command`, `GroupRenameCommand`],
  [
    `group.updateDetails`,
    { groupId, description: ``, color: null, emoji: null },
    `command`,
    `GroupUpdateDetailsCommand`,
  ],
  [`group.delete`, group, `command`, `GroupDeleteCommand`],
  [`group.restore`, group, `command`, `GroupRestoreCommand`],
  [`group.deleted`, undefined, `query`, `GroupDeletedListQuery`],
  [`group.members`, group, `query`, `GroupMembersQuery`],
  [`group.changes`, { groupId, after: 0 }, `query`, `GroupChangesQuery`],
  [`group.setRole`, { groupId, userId: 2, role: 1 }, `command`, `GroupMemberRoleCommand`],
  [`group.removeMember`, { groupId, userId: 2 }, `command`, `GroupMemberRemoveCommand`],
  [`group.leave`, group, `command`, `GroupLeaveCommand`],
  [`group.moveAll`, { groupId, toGroupId: otherGroupId }, `command`, `GroupMoveAllCommand`],
  [`profile.get`, undefined, `query`, `UserProfileGetQuery`],
  [`profile.update`, { firstName: `Ada`, lastName: `King` }, `command`, `UserProfileUpdateCommand`],
  [`onboarding.get`, undefined, `query`, `OnboardingGetQuery`],
  [`onboarding.dismiss`, undefined, `command`, `OnboardingMarkCommand`],
  [`onboarding.tour-seen`, undefined, `command`, `OnboardingMarkCommand`],
  [`preferences.get`, undefined, `query`, `PreferencesGetQuery`],
  [`preferences.save`, { version: 0, value: {} }, `command`, `PreferencesSaveCommand`],
  [
    `preferences.device`,
    { timeZone: `UTC`, locale: `en-US` },
    `command`,
    `PreferencesDeviceCommand`,
  ],
  [`weekly-digest.get`, undefined, `query`, `WeeklyDigestGetQuery`],
  [`weekly-digest.save`, { on: false }, `command`, `WeeklyDigestSaveCommand`],
  [`feedback.send`, { message: `Hi`, page: `/notes` }, `command`, `FeedbackSendCommand`],
  [`push.register`, { deviceId: `device-1`, subscription }, `command`, `PushRegisterCommand`],
  [`push.remove`, { deviceId: `device-1` }, `command`, `PushRemoveCommand`],
  [`push.list`, undefined, `query`, `PushListQuery`],
  [`tag.create`, tag, `command`, `TagCreateCommand`],
  [`tag.update`, { ...tag, version: 1 }, `command`, `TagUpdateCommand`],
  [`tag.delete`, versioned, `command`, `TagDeleteCommand`],
  [`tag.get`, record, `query`, `TagGetQuery`],
  [`tag.list`, group, `query`, `TagListQuery`],
  [`note.create`, note, `command`, `NoteCreateCommand`],
  [`note.update`, { ...note, version: 1 }, `command`, `NoteUpdateCommand`],
  [`note.delete`, versioned, `command`, `NoteDeleteCommand`],
  [`note.restore`, record, `command`, `NoteRestoreCommand`],
  [`note.move`, { groupId, toGroupId: otherGroupId, noteIds: [id] }, `command`, `NoteMoveCommand`],
  [`note.list`, group, `query`, `NoteListQuery`],
  [`note.get`, record, `query`, `NoteGetQuery`],
  [`note.locate`, { id }, `query`, `NoteLocateQuery`],
  [`note.search`, { q: `title` }, `query`, `NoteSearchQuery`],
  [`note.widget.total`, widget, `query`, `NoteTotalWidgetQuery`],
  [`note.widget.added`, widget, `query`, `NoteAddedWidgetQuery`],
  [`note.widget.series`, widget, `query`, `NoteSeriesWidgetQuery`],
  [
    `attachment.sign`,
    { ...attached, name: `a.png`, contentType: `image/png`, size: 1 },
    `command`,
    `AttachmentSignCommand`,
  ],
  [`attachment.confirm`, record, `command`, `AttachmentConfirmCommand`],
  [`attachment.cancel`, record, `command`, `AttachmentCancelCommand`],
  [`attachment.remove`, record, `command`, `AttachmentRemoveCommand`],
  [`attachment.list`, attached, `query`, `AttachmentListQuery`],
  [`attachment.download`, record, `query`, `AttachmentDownloadQuery`],
  [
    `receipt.sign`,
    { groupId, transactionId: id, name: `a.png`, contentType: `image/png`, size: 1 },
    `command`,
    `AttachmentSignCommand`,
  ],
  [`receipt.confirm`, record, `command`, `AttachmentConfirmCommand`],
  [`receipt.cancel`, record, `command`, `AttachmentCancelCommand`],
  [`receipt.remove`, record, `command`, `AttachmentRemoveCommand`],
  [`receipt.list`, { groupId, transactionId: id }, `query`, `AttachmentListQuery`],
  [`receipt.download`, record, `query`, `AttachmentDownloadQuery`],
  [`picture.sign`, { contentType: `image/png`, size: 1 }, `command`, `PictureSignCommand`],
  [`picture.confirm`, { id }, `command`, `PictureConfirmCommand`],
  [`picture.cancel`, { id }, `command`, `PictureCancelCommand`],
  [`picture.remove`, undefined, `command`, `PictureRemoveCommand`],
  [`account.create`, account, `command`, `AccountCreateCommand`],
  [`account.update`, { ...account, version: 1 }, `command`, `AccountUpdateCommand`],
  [`account.archive`, { ...versioned, archived: true }, `command`, `AccountArchiveCommand`],
  [`account.setDefault`, { ...versioned, isDefault: true }, `command`, `AccountSetDefaultCommand`],
  [`account.setValue`, { ...versioned, value: 100 }, `command`, `AccountSetValueCommand`],
  [`account.delete`, versioned, `command`, `AccountDeleteCommand`],
  [`account.restore`, record, `command`, `AccountRestoreCommand`],
  [`account.get`, record, `query`, `AccountGetQuery`],
  [`account.list`, group, `query`, `AccountListQuery`],
  [`account.total`, group, `query`, `AccountTotalQuery`],
  [`account.widget.balances`, widget, `query`, `AccountWidgetQuery`],
  [`category.create`, category, `command`, `CategoryCreateCommand`],
  [`category.update`, { ...category, version: 1 }, `command`, `CategoryUpdateCommand`],
  [`category.archive`, { ...versioned, archived: true }, `command`, `CategoryArchiveCommand`],
  [`category.get`, record, `query`, `CategoryGetQuery`],
  [`category.list`, group, `query`, `CategoryListQuery`],
  [`transaction.create`, { ...record, ...entry }, `command`, `TransactionCreateCommand`],
  [
    `transaction.update`,
    { ...versioned, ...entry, ...dated },
    `command`,
    `TransactionUpdateCommand`,
  ],
  [`transaction.delete`, versioned, `command`, `TransactionDeleteCommand`],
  [`transaction.restore`, record, `command`, `TransactionRestoreCommand`],
  [`transaction.get`, record, `query`, `TransactionGetQuery`],
  [`transaction.listDeleted`, group, `query`, `TransactionListDeletedQuery`],
  [
    `transaction.ledger`,
    { groupId, from: `2026-01-01`, to: `2026-01-31` },
    `query`,
    `TransactionLedgerQuery`,
  ],
  [`transaction.widget.ledger`, widget, `query`, `TransactionWidgetQuery`],
  [`transaction.widget.categories`, widget, `query`, `TransactionCategoryWidgetQuery`],
  [`transaction.widget.month`, widget, `query`, `TransactionMonthWidgetQuery`],
  [`transfer.create`, transfer, `command`, `TransferCreateCommand`],
  [`transfer.update`, { ...transfer, ...dated, version: 1 }, `command`, `TransferUpdateCommand`],
  [`transfer.delete`, versioned, `command`, `TransferDeleteCommand`],
  [`transfer.restore`, record, `command`, `TransferRestoreCommand`],
  [`transfer.get`, record, `query`, `TransferGetQuery`],
  [`transfer.listDeleted`, group, `query`, `TransferListDeletedQuery`],
  [
    `budget.set`,
    { ...month, categoryId: id, amount: 100, expectedVersion: null },
    `command`,
    `BudgetSetCommand`,
  ],
  [
    `budget.method.set`,
    { groupId, method: 1, expectedVersion: null },
    `command`,
    `BudgetMethodSetCommand`,
  ],
  [
    `budget.move`,
    { ...month, id, fromCategoryId: id, toCategoryId: otherGroupId, amount: 100 },
    `command`,
    `BudgetMoveCommand`,
  ],
  [`budget.assign.same`, month, `command`, `BudgetAssignSameCommand`],
  [`budget.month`, group, `query`, `BudgetMonthQuery`],
  [`budget.widget.month`, widget, `query`, `BudgetWidgetQuery`],
  [`goal.create`, goal, `command`, `GoalCreateCommand`],
  [
    `goal.update`,
    { ...goal, currency: `EUR`, targetDate: null, version: 1 },
    `command`,
    `GoalUpdateCommand`,
  ],
  [`goal.delete`, versioned, `command`, `GoalDeleteCommand`],
  [`goal.list`, group, `query`, `GoalListQuery`],
  [`position.create`, { ...position, accountId: id }, `command`, `PositionCreateCommand`],
  [
    `position.update`,
    { ...position, exchange: null, averageCost: null, version: 1 },
    `command`,
    `PositionUpdateCommand`,
  ],
  [`position.delete`, versioned, `command`, `PositionDeleteCommand`],
  [`position.list`, { groupId, accountId: id }, `query`, `PositionListQuery`],
  [
    `household.updateSettings`,
    { groupId, baseCurrency: `EUR`, version: 0 },
    `command`,
    `HouseholdUpdateSettingsCommand`,
  ],
  [
    `household.setBillReminder`,
    { groupId, daysBefore: 1 },
    `command`,
    `HouseholdSetBillReminderCommand`,
  ],
  [`household.billReminder`, group, `query`, `HouseholdBillReminderQuery`],
  [
    `household.setBudgetMessage`,
    { groupId, hour: 9 },
    `command`,
    `HouseholdSetBudgetMessageCommand`,
  ],
  [`household.budgetMessage`, group, `query`, `HouseholdBudgetMessageQuery`],
  [`household.settings`, group, `query`, `HouseholdSettingsQuery`],
  [`insights.review`, group, `query`, `InsightsReviewQuery`],
  [`statement.aiSample`, statement, `query`, `StatementAiSampleQuery`],
  [`statement.aiSend`, statement, `command`, `StatementAiSendCommand`],
  [`entry.read`, { groupId, text: `coffee`, today: `2026-01-15` }, `command`, `EntryReadCommand`],
  [`recurring.create`, rule, `command`, `RecurringRuleCreateCommand`],
  [
    `recurring.update`,
    { ...rule, memo: ``, version: 1 },
    `command`,
    `RecurringRuleUpdateCommand`,
  ],
  [`recurring.delete`, versioned, `command`, `RecurringRuleDeleteCommand`],
  [`recurring.restore`, record, `command`, `RecurringRuleRestoreCommand`],
  [`recurring.skip`, { ...record, date: `2026-01-15` }, `command`, `RecurringRuleSkipCommand`],
  [`recurring.get`, record, `query`, `RecurringRuleGetQuery`],
  [`recurring.list`, group, `query`, `RecurringRuleListQuery`],
]

/** Every feature's operations over one pair of recording buses. */
function build() {
  const buses = { commandBus: new RecordingBus(), queryBus: new RecordingBus() }
  // No list here is given a cursor or answered with a next page.
  const cursor = {
    encode: () => Promise.reject(new Error(`not used`)),
    decode: () => Promise.reject(new Error(`not used`)),
  }
  const operations = {
    ...groupOperationsOnBuses({ ...buses, cursor }),
    ...profileOperationsOnBuses(buses),
    ...onboardingOperationsOnBuses(buses),
    ...preferencesOperationsOnBuses(buses),
    ...weeklyDigestOperationsOnBuses(buses),
    ...feedbackOperationsOnBuses(buses),
    ...pushOperationsOnBuses(buses),
    ...tagOperationsOnBuses(buses),
    ...createNotesOperations(NOTES_ON, {
      ...buses,
      cursor,
      noteCreated: () => Promise.resolve(),
    }),
    ...attachmentOperationsOnBuses(attachmentKinds(NOTES_ON), buses),
    ...pictureOperationsOnBuses(buses),
    ...accountOperationsOnBuses(buses),
    ...categoryOperationsOnBuses(buses),
    ...transactionOperationsOnBuses(buses),
    ...transferOperationsOnBuses(buses),
    ...budgetOperationsOnBuses(buses),
    ...goalOperationsOnBuses(buses),
    ...positionOperationsOnBuses(buses),
    ...householdOperationsOnBuses(buses),
    ...insightsOperationsOnBuses(buses),
    ...statementAiOperationsOnBuses(buses),
    ...entryReadOperationsOnBuses(buses),
    ...recurringRuleOperationsOnBuses(buses),
  }
  return { operations, buses }
}

describe(`the features' operations over the buses`, () => {
  it(`lists every built operation in the table below`, () => {
    expect(OPERATIONS.map(([name]) => name).sort()).toEqual(Object.keys(build().operations).sort())
  })

  it(`dispatches each operation's message on its own bus`, async () => {
    for (const [name, payload, bus, message] of OPERATIONS) {
      const { operations, buses } = build()
      await operations[name].handle({
        actor,
        requestId: `req`,
        signal: new AbortController().signal,
        idempotencyKey: `key`,
        payload,
      })
      expect({
        name,
        command: buses.commandBus.received,
        query: buses.queryBus.received,
      }).toEqual({ name, command: [], query: [], [bus]: [message] })
    }
  })
})

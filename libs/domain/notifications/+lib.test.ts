import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import {
  NOTIFICATION_PAGE_DEFAULT,
  NOTIFICATION_PAGE_MAX,
  NotificationError,
  NotificationKind,
  notificationMessage,
  type NotificationPayload,
  parseNotificationId,
  parseNotificationLimit,
} from "./+lib.ts"

function codeOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (error) {
    if (error instanceof NotificationError) return error.code
    throw error
  }
}

describe("notificationMessage", () => {
  const firstNote = `Keep the note you just wrote`
  for (
    const [scenario, payload, sentence] of [
      [`kind 1`, { kind: 1 }, `reminderFirstNote`],
      [`kind 2`, { kind: 2 }, `reminderThirdVisit`],
      [`kind 3`, { kind: 3 }, `reminderInvite`],
      [`kind over a conflicting title`, { kind: 2, title: firstNote }, `reminderThirdVisit`],
      [`kind with edited wording`, { kind: 3, title: `Invite a friend` }, `reminderInvite`],
      [`original note title`, { title: firstNote }, `reminderFirstNote`],
      [
        `original visit title`,
        { title: `Open this account on your other devices` },
        `reminderThirdVisit`,
      ],
      [
        `original invite title`,
        { title: `Add a sign-in method to invite people` },
        `reminderInvite`,
      ],
      [`unknown kind with original title`, { kind: 4, title: firstNote }, `reminderFirstNote`],
      [`unknown kind and title`, { kind: 4, title: `New reminder` }, `reminderKeep`],
      [`empty payload`, {}, `reminderKeep`],
      [`string kind`, { kind: `1` }, `reminderKeep`],
      [`prototype name as title`, { title: `constructor` }, `reminderKeep`],
    ] as const
  ) {
    it(`reads a guest reminder with ${scenario}`, () => {
      expect(notificationMessage({ kind: NotificationKind.GuestReminder, payload }))
        .toEqual({ key: `NotificationsScreen.${sentence}` })
    })
  }

  it("picks the invitation's sentence by its role, with the group's name", () => {
    expect(notificationMessage({
      kind: NotificationKind.InvitationReceived,
      payload: { groupName: "Family", role: "editor" },
    })).toEqual({ key: "NotificationsScreen.invitedEditor", group: "Family" })
  })

  it("tells the new role after a change, and any role it does not know as a change", () => {
    expect(notificationMessage({
      kind: NotificationKind.RoleChanged,
      payload: { groupName: "Family", from: "viewer", to: "admin" },
    })).toEqual({ key: "NotificationsScreen.roleAdmin", group: "Family" })
    expect(notificationMessage({
      kind: NotificationKind.RoleChanged,
      payload: { groupName: "Family", to: "captain" },
    })).toEqual({ key: "NotificationsScreen.roleChanged", group: "Family" })
  })

  it("picks an unnamed sentence with no group slot when the payload lost the group name", () => {
    expect(notificationMessage({
      kind: NotificationKind.InvitationReceived,
      payload: { role: "editor" },
    })).toEqual({ key: "NotificationsScreen.invitedUnnamed" })
    expect(notificationMessage({
      kind: NotificationKind.RoleChanged,
      payload: { groupName: "   ", to: "admin" },
    })).toEqual({ key: "NotificationsScreen.roleChangedUnnamed" })
    expect(notificationMessage({ kind: NotificationKind.RemovedFromGroup, payload: {} }))
      .toEqual({ key: "NotificationsScreen.removedUnnamed" })
    expect(notificationMessage({ kind: NotificationKind.OwnershipReceived, payload: {} }))
      .toEqual({ key: "NotificationsScreen.ownedUnnamed" })
  })

  it("names the day the export expires, when it is a date", () => {
    expect(notificationMessage({
      kind: NotificationKind.DataExportReady,
      payload: { expiresAt: "2026-10-30T10:00:00.000Z" },
    })).toEqual({
      key: "NotificationsScreen.exportReadyUntil",
      until: new Date("2026-10-30T10:00:00.000Z"),
    })
    expect(notificationMessage({ kind: NotificationKind.DataExportReady, payload: {} }))
      .toEqual({ key: "NotificationsScreen.exportReady" })
  })

  it("says a bill is due in some days, or today, with its title and amount", () => {
    const payload = { groupName: "Family", title: "Rent", amount: 120000, currency: "EUR" }
    const bill = { title: "Rent", amount: 120000, currency: "EUR", days: 3 }
    expect(
      notificationMessage({
        kind: NotificationKind.BillUpcoming,
        payload: { ...payload, days: 3 },
      }),
    )
      .toEqual({ key: "NotificationsScreen.billDue", group: "Family", bill })
    expect(
      notificationMessage({
        kind: NotificationKind.BillUpcoming,
        payload: { ...payload, days: 0 },
      }),
    )
      .toEqual({
        key: "NotificationsScreen.billToday",
        group: "Family",
        bill: { ...bill, days: 0 },
      })
  })

  it("reads a bill reminder with missing facts as a neutral line", () => {
    const incomplete: NotificationPayload[] = [{}, { groupName: "Family", title: "Rent", days: 3 }]
    for (const payload of incomplete) {
      expect(notificationMessage({ kind: NotificationKind.BillUpcoming, payload }))
        .toEqual({ key: "NotificationsScreen.unknown" })
    }
  })

  it("says what is left to spend, or how far over budget, with the amount's size alone", () => {
    const payload = { groupName: "Family", currency: "EUR" }
    expect(
      notificationMessage({
        kind: NotificationKind.BudgetDaily,
        payload: { ...payload, amount: 4500 },
      }),
    ).toEqual({
      key: "NotificationsScreen.budgetLeft",
      group: "Family",
      budget: { amount: 4500, currency: "EUR" },
    })
    expect(
      notificationMessage({
        kind: NotificationKind.BudgetDaily,
        payload: { ...payload, amount: 0 },
      }).key,
    ).toBe("NotificationsScreen.budgetLeft")
    expect(
      notificationMessage({
        kind: NotificationKind.BudgetDaily,
        payload: { ...payload, amount: -1200 },
      }),
    ).toEqual({
      key: "NotificationsScreen.budgetOver",
      group: "Family",
      budget: { amount: 1200, currency: "EUR" },
    })
  })

  it("reads a budget message with a missing or mistyped fact as a neutral line", () => {
    const incomplete: NotificationPayload[] = [
      {},
      { groupName: "Family", currency: "EUR" },
      { groupName: "Family", amount: 5 },
      { currency: "EUR", amount: 5 },
      { groupName: "Family", currency: "EUR", amount: "5" },
    ]
    for (const payload of incomplete) {
      expect(notificationMessage({ kind: NotificationKind.BudgetDaily, payload }))
        .toEqual({ key: "NotificationsScreen.unknown" })
    }
  })

  it("reads a recurring catch-up for a single day or a range of dates", () => {
    expect(
      notificationMessage({
        kind: NotificationKind.RecurringCaughtUp,
        payload: { groupName: "Family", count: 1, from: "2027-01-01", to: "2027-01-01" },
      }),
    ).toEqual({
      key: "NotificationsScreen.recurringCaughtUpDay",
      group: "Family",
      caughtUp: { count: 1, from: "2027-01-01", to: "2027-01-01" },
    })
    expect(
      notificationMessage({
        kind: NotificationKind.RecurringCaughtUp,
        payload: { groupName: "Family", count: 3, from: "2027-01-01", to: "2027-01-03" },
      }),
    ).toEqual({
      key: "NotificationsScreen.recurringCaughtUpRange",
      group: "Family",
      caughtUp: { count: 3, from: "2027-01-01", to: "2027-01-03" },
    })
  })

  it("reads a malformed recurring catch-up payload as a neutral line", () => {
    const invalid: NotificationPayload[] = [
      {},
      { groupName: " ", count: 1, from: "2027-01-01", to: "2027-01-01" },
      { groupName: "Family", count: 0, from: "2027-01-01", to: "2027-01-01" },
      { groupName: "Family", count: 1.5, from: "2027-01-01", to: "2027-01-01" },
      { groupName: "Family", count: "2", from: "2027-01-01", to: "2027-01-01" },
      { groupName: "Family", count: 2, from: "2027-02-31", to: "2027-03-01" },
      { groupName: "Family", count: 2, from: "2027-01-03", to: "2027-01-01" },
      { groupName: "Family", count: 2, from: "not-a-date", to: "2027-01-01" },
      { groupName: "Family", count: 2, from: "2027-01-01" },
    ]
    for (const payload of invalid) {
      expect(notificationMessage({ kind: NotificationKind.RecurringCaughtUp, payload }))
        .toEqual({ key: "NotificationsScreen.unknown" })
    }
  })

  it("reads a kind it does not know as a neutral line", () => {
    expect(notificationMessage({ kind: "from.the.future", payload: {} }))
      .toEqual({ key: "NotificationsScreen.unknown" })
  })
})

describe("notification request parsing", () => {
  it("accepts a positive integer id", () => {
    expect(parseNotificationId("42")).toBe("42")
  })

  it("accepts the largest bigint id and refuses one above it", () => {
    expect(parseNotificationId("9223372036854775807")).toBe("9223372036854775807")
    for (const big of ["9223372036854775808", "9999999999999999999"]) {
      expect(codeOf(() => parseNotificationId(big))).toBe("INVALID_REQUEST")
    }
  })

  it("refuses an id that is not a plain positive integer", () => {
    for (const bad of ["", "0", "-1", "1.5", "abc", "1 OR 1=1", "01", 5, null, undefined]) {
      expect(codeOf(() => parseNotificationId(bad))).toBe("INVALID_REQUEST")
    }
  })

  it("defaults the page size and refuses sizes outside 1 to the maximum", () => {
    expect(parseNotificationLimit(undefined)).toBe(NOTIFICATION_PAGE_DEFAULT)
    expect(parseNotificationLimit(String(NOTIFICATION_PAGE_MAX))).toBe(NOTIFICATION_PAGE_MAX)
    for (const bad of ["0", String(NOTIFICATION_PAGE_MAX + 1), "-3", "x", "1e2"]) {
      expect(codeOf(() => parseNotificationLimit(bad))).toBe("INVALID_REQUEST")
    }
  })
})

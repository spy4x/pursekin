import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import {
  type Budget,
  BudgetBand,
  type BudgetLimit,
  BudgetLimitSource,
  BudgetMethod,
  type BudgetMonth,
  type BudgetRow,
} from "@domain/budgets"
import { isUuid } from "@spy4x/platform/universal/uuid"
import {
  BUDGET_MESSAGES,
  type BudgetMoveInput,
  type BudgetsDependencies,
  type BudgetSetInput,
  createBudgetsStore,
} from "./budgets.ts"
import type { LocalReads } from "../modules.ts"
import { memoryReads } from "./memory-reads.ts"

const groupId = "g-1"

function row(categoryId: string, limit: BudgetLimit | null, over: Partial<BudgetRow> = {}) {
  return {
    categoryId,
    parentId: null,
    limit,
    source: limit ? BudgetLimitSource.OWN : null,
    spending: 0,
    currency: limit?.currency ?? "EUR",
    band: limit ? BudgetBand.GREEN : null,
    percent: limit ? 0 : null,
    leftOut: [],
    ...over,
  } as BudgetRow
}

function month(at: string, rows: BudgetRow[]): BudgetMonth {
  return { month: at, from: `${at}-01`, to: `${at}-28`, baseCurrency: "EUR", rows } as BudgetMonth
}

const conflict = (currentVersion: number) =>
  new RealtimeRequestError("conflict", "Changed", { code: "VERSION_CONFLICT", currentVersion })

/**
 * A store over a fake server: `server` holds each month's rows, `set` records every write and
 * answers with the next version unless `refuse` names an error for the next one.
 */
function harness(overrides: Partial<BudgetsDependencies> = {}, device?: LocalReads) {
  const server = new Map<string, BudgetRow[]>([
    ["2026-11", [row("food", { amount: 50_000, currency: "EUR" }), row("rent", null)]],
    ["2026-10", [row("food", { amount: 30_000, currency: "EUR" }), row("rent", null)]],
  ])
  const writes: BudgetSetInput[] = []
  const refusals: Error[] = []
  let version = 1
  const store = createBudgetsStore({
    month: (_group, at) => Promise.resolve(month(at, server.get(at) ?? [])),
    set(input) {
      writes.push(input)
      const refusal = refusals.shift()
      if (refusal) return Promise.reject(refusal)
      return Promise.resolve({ budget: { version: ++version } })
    },
    move: () => Promise.reject(new Error("This test moves no money")),
    assignSame: () => Promise.reject(new Error("This test assigns nothing from last month")),
    ...overrides,
  }, device)
  return { store, server, writes, refuse: (error: Error) => refusals.push(error) }
}

describe("budgets store", () => {
  it("opens a household's month and reads another month when stepped to", async () => {
    const { store } = harness()
    await store.open(groupId, "2026-11")
    expect(store.budgets.value?.rows[0].limit?.amount).toBe(50_000)
    await store.open(groupId, "2026-10")
    expect(store.month.value).toBe("2026-10")
    expect(store.budgets.value?.rows[0].limit?.amount).toBe(30_000)
  })

  it("drops an older read of the same month that answers after a newer one", async () => {
    let release!: () => void
    const held = new Promise<void>((resolve) => release = resolve)
    let calls = 0
    const { store } = harness({
      month: async (_group, at) => {
        const first = ++calls === 1
        if (first) await held
        return month(at, [row("food", { amount: first ? 10_000 : 20_000, currency: "EUR" })])
      },
    })
    const slow = store.open(groupId, "2026-11")
    await store.refresh()
    release()
    await slow
    expect(store.budgets.value?.rows[0].limit?.amount).toBe(20_000)
    expect(store.loading.value).toBe(false)
  })

  it("keeps the device's copy of each month apart: one month's copy never shows under another", async () => {
    const device = memoryReads(() => 1_000)
    const online = harness({}, device)
    await online.store.open(groupId, "2026-11")
    const offline = harness({ month: () => Promise.reject(new TypeError("offline")) }, device)
    await offline.store.open(groupId, "2026-10")
    expect(offline.store.budgets.value).toBeNull()
    await offline.store.open(groupId, "2026-11")
    expect(offline.store.budgets.value?.rows[0].limit?.amount).toBe(50_000)
    expect(offline.store.savedAt.value).toBe(1_000)
  })

  it("drops the answer of a month that is no longer on screen", async () => {
    let release!: () => void
    const held = new Promise<void>((resolve) => release = resolve)
    const { store } = harness({
      month: async (_group, at) => {
        if (at === "2026-10") await held
        return month(at, [row(at, null)])
      },
    })
    const slow = store.open(groupId, "2026-10")
    await store.open(groupId, "2026-11")
    release()
    await slow
    expect(store.budgets.value?.month).toBe("2026-11")
  })

  it("says the month could not be loaded when the read fails", async () => {
    const { store } = harness({
      month: () => Promise.reject(new Error("Down")),
    })
    await store.open(groupId, "2026-11")
    expect(store.budgets.value).toBeNull()
    expect(store.error.value).toBe(BUDGET_MESSAGES.load)
  })

  it("opens the dialog on the category's own limit, else empty in the base currency", async () => {
    const { store } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    expect(store.form.value).toMatchObject({ amount: 50_000, currency: "EUR", conflict: false })
    store.startEdit("rent")
    expect(store.form.value).toMatchObject({ amount: null, currency: "EUR", base: null })
  })

  it("starts a parent whose limit is its children's sum empty: the sum is not its own", async () => {
    const { store } = harness()
    await store.open(groupId, "2026-11")
    store.budgets.value = month("2026-11", [
      row("food", { amount: 9_000, currency: "EUR" }, { source: BudgetLimitSource.CHILDREN }),
    ])
    store.startEdit("food")
    expect(store.form.value).toMatchObject({ amount: null, base: null })
  })

  it("asks for an amount before sending an empty limit", async () => {
    const { store, writes } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("rent")
    expect(await store.save()).toBe(false)
    expect(store.form.value).toMatchObject({ amountError: BUDGET_MESSAGES.required, error: null })
    expect(writes).toEqual([])
    store.change(1_000)
    expect(store.form.value?.amountError).toBeNull()
  })

  it("saves a limit from the month on screen, then sends the version it answered next time", async () => {
    const { store, writes } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("rent")
    store.change(120_000)
    expect(await store.save()).toBe(true)
    expect(store.form.value).toBeNull()
    expect(writes[0]).toEqual({
      groupId,
      categoryId: "rent",
      month: "2026-11",
      amount: 120_000,
      currency: "EUR",
      expectedVersion: null,
    })
    store.startEdit("rent")
    store.change(130_000)
    await store.save()
    expect(writes[1].expectedVersion).toBe(2)
  })

  it("removes a limit with no amount and no currency", async () => {
    const { store, writes } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    expect(await store.remove()).toBe(true)
    expect(writes[0]).toEqual({
      groupId,
      categoryId: "food",
      month: "2026-11",
      amount: null,
      expectedVersion: null,
    })
  })

  it("saves again at the current version when the row moved on but its limit did not", async () => {
    const { store, writes, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(55_000)
    refuse(conflict(7))
    expect(await store.save()).toBe(true)
    expect(writes.map((write) => write.expectedVersion)).toEqual([null, 7])
    expect(store.form.value).toBeNull()
  })

  it("sends nothing more when the read after a conflict fails, and a retry is refused again", async () => {
    let reads = 0
    const { store, writes, refuse } = harness({
      month: (_group, at) =>
        ++reads === 1
          ? Promise.resolve(month(at, [row("food", { amount: 50_000, currency: "EUR" })]))
          : Promise.reject(new TypeError("network")),
    })
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(55_000)
    refuse(conflict(3))
    expect(await store.save()).toBe(false)
    expect(writes.map((write) => [write.amount, write.expectedVersion])).toEqual([[55_000, null]])
    expect(store.form.value).toMatchObject({ amount: 55_000, error: BUDGET_MESSAGES.save })
    // The version the conflict named was not taken on an unread limit.
    refuse(conflict(3))
    await store.save()
    expect(writes.map((write) => write.expectedVersion)).toEqual([null, null])
  })

  it("sends nothing more when the read after a conflict comes from the device's copy", async () => {
    const device = memoryReads()
    let reads = 0
    const { store, writes, refuse } = harness({
      month: (_group, at) =>
        ++reads === 1
          ? Promise.resolve(month(at, [row("food", { amount: 50_000, currency: "EUR" })]))
          : Promise.reject(new TypeError("network")),
    }, device)
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(55_000)
    refuse(conflict(3))
    expect(await store.save()).toBe(false)
    expect(store.savedAt.value).not.toBeNull()
    expect(writes).toHaveLength(1)
    expect(store.form.value).toMatchObject({ amount: 55_000, error: BUDGET_MESSAGES.save })
  })

  it("keeps the dialog open on someone else's limit when it changed meanwhile", async () => {
    const { store, server, writes, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(55_000)
    server.set("2026-11", [row("food", { amount: 70_000, currency: "EUR" }), row("rent", null)])
    refuse(conflict(4))
    expect(await store.save()).toBe(false)
    expect(writes).toHaveLength(1)
    expect(store.form.value).toMatchObject({ amount: 70_000, conflict: true, error: null })
    // Saving now sends the version the conflict named.
    await store.save()
    expect(writes[1]).toMatchObject({ amount: 70_000, expectedVersion: 4 })
  })

  it("shows the plan's refusal in the dialog, not a generic error", async () => {
    const plan = {
      code: "PLAN_FEATURE_MISSING",
      entitlement: "budgets",
      limit: null,
      canUpgrade: true,
    }
    const { store, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("rent")
    store.change(1_000)
    refuse(new RealtimeRequestError("forbidden", "No plan", plan))
    expect(await store.save()).toBe(false)
    expect(store.form.value?.plan).not.toBeNull()
    expect(store.form.value?.error).toBeNull()
  })

  it("says the category is gone when it was archived meanwhile, and reads the month again", async () => {
    const { store, server, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("rent")
    store.change(1_000)
    server.set("2026-11", [row("food", { amount: 50_000, currency: "EUR" })])
    refuse(new RealtimeRequestError("conflict", "Archived", { code: "CATEGORY_ARCHIVED" }))
    expect(await store.save()).toBe(false)
    expect(store.form.value?.error).toBe(BUDGET_MESSAGES.gone)
    expect(store.budgets.value?.rows).toHaveLength(1)
  })

  it("shows a limit past its parent's allowance under the amount with the bound, not a generic error, and reads the month again (R20)", async () => {
    const { store, server, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("rent")
    store.change(10_001)
    const bound = { amount: 10_000, currency: "EUR", leftOut: [] }
    server.set("2026-11", [row("food", { amount: 50_000, currency: "EUR" })])
    refuse(
      new RealtimeRequestError("conflict", "Over", { code: "BUDGET_OVER_PARENT", bound }),
    )

    expect(await store.save()).toBe(false)
    expect(store.form.value).toMatchObject({
      amount: 10_001,
      bound: { code: "BUDGET_OVER_PARENT", limit: bound },
      error: null,
    })
    expect(store.budgets.value?.rows).toHaveLength(1)
    store.change(10_000)
    expect(store.form.value?.bound).toBeNull()
  })

  it("shows a parent's limit under its subcategories' sum under the amount with that sum (R20)", async () => {
    const { store, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(1_000)
    const bound = { amount: 20_000, currency: "EUR", leftOut: ["JPY"] }
    refuse(
      new RealtimeRequestError("conflict", "Under", { code: "BUDGET_UNDER_CHILDREN", bound }),
    )

    expect(await store.save()).toBe(false)
    expect(store.form.value?.bound).toEqual({ code: "BUDGET_UNDER_CHILDREN", limit: bound })
  })

  it("tells a failed save from a failed removal", async () => {
    const { store, refuse } = harness()
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    refuse(new Error("Down"))
    await store.save()
    expect(store.form.value?.error).toBe(BUDGET_MESSAGES.save)
    refuse(new Error("Down"))
    await store.remove()
    expect(store.form.value?.error).toBe(BUDGET_MESSAGES.remove)
  })
})

/**
 * An envelope row: `assigned` is the envelope's total, its subcategories' included, and
 * `available` is what it holds, `assigned` unless given.
 */
function envelopeRow(
  categoryId: string,
  assigned: number,
  parentId: string | null = null,
  available = assigned,
) {
  return row(categoryId, null, {
    parentId,
    envelope: { assigned, movedIn: 0, movedOut: 0, spent: 0, available },
  })
}

/**
 * A fake server in envelope mode for 2026-12: `assigned` holds each category's own amount, and
 * a parent's envelope sums its children's, as `budget.month` does. `method` can be switched. Rent
 * spent 30.00 with nothing assigned, so it is overspent; every move changes what both hold.
 */
function envelopeHarness() {
  const state = {
    method: BudgetMethod.ENVELOPES,
    assigned: new Map<string, number>([["food", 10_000], ["eating-out", 5_000]]),
    archived: 2_000,
    /** What moves added to each envelope, less what they took. */
    moved: new Map<string, number>(),
  }
  const writes: BudgetSetInput[] = []
  const moves: BudgetMoveInput[] = []
  const sames: { groupId: string; month: string }[] = []
  const refusals: Error[] = []
  let reads = 0
  const own = (id: string) => state.assigned.get(id) ?? 0
  const delta = (id: string) => state.moved.get(id) ?? 0
  const store = createBudgetsStore({
    month: (_group, at) => {
      reads++
      const food = own("food") + own("eating-out") + state.archived
      return Promise.resolve({
        ...month(at, [
          envelopeRow("food", food, null, food + delta("food") + delta("eating-out")),
          envelopeRow(
            "eating-out",
            own("eating-out"),
            "food",
            own("eating-out") + delta("eating-out"),
          ),
          envelopeRow("rent", own("rent"), null, own("rent") - 3_000 + delta("rent")),
        ]),
        method: state.method,
        methodVersion: null,
        readyToAssign: 100_000,
        archivedEnvelopes: [{
          categoryId: "snacks",
          parentId: "food",
          envelope: { assigned: 2_000, movedIn: 0, movedOut: 0, spent: 0, available: 2_000 },
        }],
      })
    },
    set(input) {
      writes.push(input)
      const refusal = refusals.shift()
      if (refusal) return Promise.reject(refusal)
      if (input.amount === null) state.assigned.delete(input.categoryId)
      else state.assigned.set(input.categoryId, input.amount)
      return Promise.resolve({ budget: { version: writes.length + 1 } })
    },
    move(input) {
      moves.push(input)
      const refusal = refusals.shift()
      if (refusal) return Promise.reject(refusal)
      state.moved.set(input.fromCategoryId, delta(input.fromCategoryId) - input.amount)
      state.moved.set(input.toCategoryId, delta(input.toCategoryId) + input.amount)
      return Promise.resolve()
    },
    async assignSame(input) {
      sames.push(input)
      const refusal = refusals.shift()
      if (refusal) throw refusal
      // Rent assigned 40.00 last month and has nothing yet; Eating out keeps its own 50.00.
      const last: [string, number][] = [["rent", 40_000], ["eating-out", 7_000]]
      const filled = last.filter(([id]) => own(id) === 0)
      for (const [id, amount] of filled) state.assigned.set(id, amount)
      return {
        budgets: filled.map(([categoryId]) =>
          ({ categoryId, month: input.month, version: 7 }) as unknown as Budget
        ),
      }
    },
  })
  return {
    store,
    state,
    writes,
    moves,
    sames,
    reads: () => reads,
    refuse: (error: Error) => refusals.push(error),
  }
}

/** What an envelope of the month on screen holds. */
const availableIn = (store: ReturnType<typeof createBudgetsStore>, categoryId: string) =>
  store.budgets.value?.rows.find((item) => item.categoryId === categoryId)?.envelope?.available

describe("budgets store in envelope mode", () => {
  it("opens the assign dialog on a parent's own amount, without its subcategories' and archived ones'", async () => {
    const { store } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign("food")
    expect(store.assignForm.value?.amount).toBe(10_000)
    expect(store.assignForm.value?.base).toBe(10_000)
    store.chooseAssignCategory("rent")
    expect(store.assignForm.value).toMatchObject({ categoryId: "rent", amount: null, base: 0 })
  })

  it("asks for a category before sending, when the dialog opened with none", async () => {
    const { store, writes } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign(null)
    store.changeAssign(3_000)
    expect(await store.assign()).toBe(false)
    expect(store.assignForm.value?.categoryError).toBe(BUDGET_MESSAGES.assignCategory)
    expect(writes).toEqual([])
  })

  it("assigns an amount in the main currency for the month on screen", async () => {
    const { store, writes } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign("rent")
    store.changeAssign(80_000)
    expect(await store.assign()).toBe(true)
    expect(writes).toEqual([{
      groupId,
      categoryId: "rent",
      month: "2026-12",
      amount: 80_000,
      currency: "EUR",
      expectedVersion: null,
    }])
    expect(store.assignForm.value).toBeNull()
    expect(store.budgets.value?.rows[2].envelope?.assigned).toBe(80_000)
  })

  it("clears the assignment for 0 or an empty field, sending no amount", async () => {
    const { store, writes } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign("eating-out")
    store.changeAssign(0)
    await store.assign()
    store.startAssign("food")
    store.changeAssign(null)
    await store.assign()
    expect(writes.map(({ amount, currency }) => ({ amount, currency }))).toEqual([
      { amount: null, currency: undefined },
      { amount: null, currency: undefined },
    ])
  })

  it("keeps the dialog open on someone else's amount when it changed meanwhile", async () => {
    const { store, state, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign("rent")
    store.changeAssign(40_000)
    state.assigned.set("rent", 60_000)
    refuse(conflict(3))
    expect(await store.assign()).toBe(false)
    expect(store.assignForm.value).toMatchObject({ amount: 60_000, base: 60_000, conflict: true })
  })

  it("says the category is gone when it was archived meanwhile, and anything else as a failure", async () => {
    const { store, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign("rent")
    store.changeAssign(1_000)
    refuse(new RealtimeRequestError("not_found", "Archived", { code: "CATEGORY_ARCHIVED" }))
    await store.assign()
    expect(store.assignForm.value?.error).toBe(BUDGET_MESSAGES.assignGone)
    refuse(new Error("Down"))
    await store.assign()
    expect(store.assignForm.value?.error).toBe(BUDGET_MESSAGES.assign)
  })

  it("closes an open dialog unsaved when a partner switched the month's method, and says which", async () => {
    const { store, state } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startAssign("rent")
    state.method = BudgetMethod.LIMITS
    await store.refresh()
    expect(store.assignForm.value).toBeNull()
    expect(store.interrupted.value).toBe(BudgetMethod.LIMITS)
    expect(store.budgets.value?.method).toBe(BudgetMethod.LIMITS)
  })

  it("redraws a switched month with no dialog open without saying anything", async () => {
    const { store, state } = envelopeHarness()
    await store.open(groupId, "2026-12")
    state.method = BudgetMethod.LIMITS
    await store.refresh()
    expect(store.budgets.value?.method).toBe(BudgetMethod.LIMITS)
    expect(store.interrupted.value).toBeNull()
  })
})

describe("budgets store moving money", () => {
  it("opens Move money with nothing chosen and a version 7 move id", async () => {
    const { store } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove(null)
    expect(store.moveForm.value).toMatchObject({
      fromCategoryId: null,
      toCategoryId: null,
      amount: null,
    })
    expect(isUuid(store.moveForm.value?.id, 7)).toBe(true)
  })

  it("opens Move money from an overspent row with that row as To and the overspend as the amount", async () => {
    const { store } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    expect(store.moveForm.value).toMatchObject({
      fromCategoryId: null,
      toCategoryId: "rent",
      amount: 3_000,
    })
  })

  it("moves by a parent's own balance, not its family's", async () => {
    // Food itself holds 0.00; its Market is at -50.00, so Food's family total is -50.00 too.
    const envelope = (available: number) => ({
      assigned: 0,
      movedIn: 0,
      movedOut: 0,
      spent: 0,
      available,
    })
    const { store } = harness({
      month: (_group, at) =>
        Promise.resolve({
          ...month(at, [
            row("food", null, { envelope: envelope(-5_000) }),
            row("market", null, { parentId: "food", envelope: envelope(-5_000) }),
          ]),
          method: BudgetMethod.ENVELOPES,
          methodVersion: null,
        }),
    })
    await store.open(groupId, "2026-11")
    store.startMove("food")
    expect(store.moveForm.value).toMatchObject({ toCategoryId: "food", amount: null })
    store.startMove("market")
    expect(store.moveForm.value).toMatchObject({ toCategoryId: "market", amount: 5_000 })
  })

  it("empties To when From becomes the envelope To holds", async () => {
    const { store } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    store.changeMove({ fromCategoryId: "food" })
    expect(store.moveForm.value?.toCategoryId).toBe("rent")
    store.changeMove({ fromCategoryId: "rent" })
    expect(store.moveForm.value).toMatchObject({ fromCategoryId: "rent", toCategoryId: null })
  })

  it("asks for From, To and an amount above zero before sending, and sends nothing", async () => {
    const { store, moves } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove(null)
    store.changeMove({ amount: 0 })
    expect(await store.move()).toBeNull()
    expect(store.moveForm.value).toMatchObject({
      fromError: BUDGET_MESSAGES.moveFrom,
      toError: BUDGET_MESSAGES.moveTo,
      amountError: BUDGET_MESSAGES.moveAmount,
    })
    store.changeMove({ fromCategoryId: "food", toCategoryId: "rent", amount: null })
    expect(store.moveForm.value).toMatchObject({ fromError: null, toError: null })
    expect(await store.move()).toBeNull()
    expect(store.moveForm.value?.amountError).toBe(BUDGET_MESSAGES.moveAmount)
    expect(moves).toEqual([])
  })

  it("moves an amount between two envelopes of the month on screen, closes and reads it again", async () => {
    const { store, moves } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    const id = store.moveForm.value!.id
    store.changeMove({ fromCategoryId: "eating-out" })
    const moved = await store.move()
    expect(moves).toEqual([{
      id,
      groupId,
      month: "2026-12",
      fromCategoryId: "eating-out",
      toCategoryId: "rent",
      amount: 3_000,
    }])
    expect(moved).toEqual({
      groupId,
      month: "2026-12",
      fromCategoryId: "eating-out",
      toCategoryId: "rent",
      amount: 3_000,
    })
    expect(store.moveForm.value).toBeNull()
    expect(availableIn(store, "rent")).toBe(0)
    expect(availableIn(store, "eating-out")).toBe(2_000)
  })

  it("sends a move that takes From below zero: that is a warning, never a block", async () => {
    const { store, moves } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove(null)
    store.changeMove({ fromCategoryId: "eating-out", toCategoryId: "rent", amount: 8_000 })
    expect(await store.move()).not.toBeNull()
    expect(moves).toHaveLength(1)
    expect(availableIn(store, "eating-out")).toBe(-3_000)
  })

  it("sends a retry of a failed move with the same move id, so the server can answer it once", async () => {
    const { store, moves, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    store.changeMove({ fromCategoryId: "food" })
    refuse(new Error("Down"))
    expect(await store.move()).toBeNull()
    expect(store.moveForm.value?.error).toBe(BUDGET_MESSAGES.move)
    expect(await store.move()).not.toBeNull()
    expect(moves).toHaveLength(2)
    expect(moves[1].id).toBe(moves[0].id)
  })

  it("moves the money back with From and To swapped, the same amount and a new move id", async () => {
    const { store, moves } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    store.changeMove({ fromCategoryId: "food" })
    const moved = await store.move()
    expect(await store.moveBack(moved!)).toBeNull()
    expect(moves[1]).toMatchObject({
      groupId,
      month: "2026-12",
      fromCategoryId: "rent",
      toCategoryId: "food",
      amount: 3_000,
    })
    expect(isUuid(moves[1].id, 7)).toBe(true)
    expect(moves[1].id).not.toBe(moves[0].id)
    expect(availableIn(store, "rent")).toBe(-3_000)
  })

  it("says why moving the money back failed", async () => {
    const { store, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    store.changeMove({ fromCategoryId: "food" })
    const moved = await store.move()
    refuse(new Error("Down"))
    expect(await store.moveBack(moved!)).toBe(BUDGET_MESSAGES.moveBack)
  })

  for (const code of ["CATEGORY_NOT_FOUND", "CATEGORY_ARCHIVED"]) {
    it(`says an envelope is gone on ${code}, reads the month again and keeps the dialog open`, async () => {
      const { store, refuse, reads } = envelopeHarness()
      await store.open(groupId, "2026-12")
      store.startMove("rent")
      store.changeMove({ fromCategoryId: "food" })
      const before = reads()
      refuse(new RealtimeRequestError("not_found", "Gone", { code }))
      expect(await store.move()).toBeNull()
      expect(store.moveForm.value?.error).toBe(BUDGET_MESSAGES.moveGone)
      expect(reads()).toBe(before + 1)
    })
  }

  it("shows the plan's refusal in the move dialog, not a generic error", async () => {
    const { store, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    store.changeMove({ fromCategoryId: "food" })
    refuse(
      new RealtimeRequestError("forbidden", "No plan", {
        code: "PLAN_FEATURE_MISSING",
        entitlement: "budgets",
        limit: null,
        canUpgrade: true,
      }),
    )
    expect(await store.move()).toBeNull()
    expect(store.moveForm.value?.plan).not.toBeNull()
    expect(store.moveForm.value?.error).toBeNull()
  })
})

describe("budgets store assigning the same as last month", () => {
  it("fills the month shown, reads it again and resolves how many envelopes it filled", async () => {
    const { store, sames, reads } = envelopeHarness()
    await store.open(groupId, "2026-12")
    const before = reads()
    expect(await store.assignSame()).toBe(1)
    expect(sames).toEqual([{ groupId, month: "2026-12" }])
    expect(reads()).toBe(before + 1)
    expect(availableIn(store, "rent")).toBe(37_000)
    expect(store.sameFailure.value).toBeNull()
  })

  it("resolves 0 when every envelope already had an amount", async () => {
    const { store, sames } = envelopeHarness()
    await store.open(groupId, "2026-12")
    await store.assignSame()
    expect(await store.assignSame()).toBe(0)
    expect(sames.length).toBe(2)
  })

  it("sends once while a send is still on its way", async () => {
    const { store, sames } = envelopeHarness()
    await store.open(groupId, "2026-12")
    const [first, second] = await Promise.all([store.assignSame(), store.assignSame()])
    expect([first, second]).toEqual([1, null])
    expect(sames.length).toBe(1)
  })

  it("sends a filled envelope's next change at the version the fill answered with", async () => {
    const { store, writes } = envelopeHarness()
    await store.open(groupId, "2026-12")
    await store.assignSame()
    store.startAssign("rent")
    store.changeAssign(45_000)
    expect(await store.assign()).toBe(true)
    expect(writes[0].expectedVersion).toBe(7)
  })

  it("says why it failed, and shows the plan's refusal instead of a generic error", async () => {
    const { store, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    refuse(new Error("Down"))
    expect(await store.assignSame()).toBeNull()
    expect(store.sameFailure.value).toEqual({ error: BUDGET_MESSAGES.assignSame, plan: null })
    refuse(
      new RealtimeRequestError("forbidden", "No plan", {
        code: "PLAN_FEATURE_MISSING",
        entitlement: "budgets",
        limit: null,
        canUpgrade: true,
      }),
    )
    expect(await store.assignSame()).toBeNull()
    expect(store.sameFailure.value?.plan?.entitlement).toBe("budgets")
    expect(store.sameFailure.value?.error).toBeNull()
    expect(await store.assignSame()).toBe(1)
    expect(store.sameFailure.value).toBeNull()
  })

  it("forgets a failure when another month opens", async () => {
    const { store, refuse } = envelopeHarness()
    await store.open(groupId, "2026-12")
    refuse(new Error("Down"))
    await store.assignSame()
    await store.open(groupId, "2027-01")
    expect(store.sameFailure.value).toBeNull()
  })
})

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
import { type BudgetSetInput, createBudgetsStore } from "./budgets.ts"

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

function envelopeRow(
  categoryId: string,
  assigned: number,
  parentId: string | null,
  available: number,
) {
  return row(categoryId, null, {
    parentId,
    envelope: { assigned, movedIn: 0, movedOut: 0, spent: assigned - available, available },
  })
}

function month(at: string, rows: BudgetRow[]): BudgetMonth {
  return { month: at, from: `${at}-01`, to: `${at}-28`, baseCurrency: "EUR", rows } as BudgetMonth
}

const conflict = (currentVersion: number) =>
  new RealtimeRequestError("conflict", "Changed", { code: "VERSION_CONFLICT", currentVersion })

describe("stale budget save answers", () => {
  it("does not silently retry assign after a conflict when the household switched during set", async () => {
    const setAnswer = Promise.withResolvers<{ budget: { version: number } }>()
    const writes: BudgetSetInput[] = []
    let monthReads = 0
    const store = createBudgetsStore({
      month: (forGroup, at) => {
        monthReads++
        return Promise.resolve({
          ...month(at, forGroup === "g-2" ? [] : [envelopeRow("food", 0, null, 0)]),
          method: BudgetMethod.ENVELOPES,
          methodVersion: null,
          readyToAssign: 100_000,
          archivedEnvelopes: [],
        })
      },
      set(input) {
        writes.push(input)
        return setAnswer.promise
      },
      move: () => Promise.reject(new Error("unused")),
      assignSame: () => Promise.reject(new Error("unused")),
    })
    await store.open(groupId, "2026-12")
    store.startAssign("food")
    store.changeAssign(20_000)

    const assigning = store.assign()
    await store.open("g-2", "2026-12")
    setAnswer.reject(conflict(4))

    expect(await assigning).toBe(false)
    expect(writes.length).toBe(1)
    expect(monthReads).toBe(2)
    expect(store.assignForm.value).toBeNull()
  })

  it("does not silently retry assign after a conflict when the dialog closed during reread", async () => {
    const reread = Promise.withResolvers<BudgetMonth>()
    const setAnswer = Promise.withResolvers<{ budget: { version: number } }>()
    const writes: BudgetSetInput[] = []
    let monthReads = 0
    const store = createBudgetsStore({
      month: (_forGroup, at) => {
        monthReads++
        if (monthReads === 2) return reread.promise
        return Promise.resolve({
          ...month(at, [envelopeRow("food", 10_000, null, 10_000)]),
          method: BudgetMethod.ENVELOPES,
          methodVersion: null,
          readyToAssign: 100_000,
          archivedEnvelopes: [],
        })
      },
      set(input) {
        writes.push(input)
        return setAnswer.promise
      },
      move: () => Promise.reject(new Error("unused")),
      assignSame: () => Promise.reject(new Error("unused")),
    })
    await store.open(groupId, "2026-12")
    store.startAssign("food")
    store.changeAssign(20_000)

    const assigning = store.assign()
    setAnswer.reject(conflict(4))
    await new Promise((resolve) => setTimeout(resolve, 0))
    store.closeAssign()
    reread.resolve({
      ...month("2026-12", [envelopeRow("food", 10_000, null, 10_000)]),
      method: BudgetMethod.ENVELOPES,
      methodVersion: null,
      readyToAssign: 100_000,
      archivedEnvelopes: [],
    })

    expect(await assigning).toBe(false)
    expect(writes.length).toBe(1)
    expect(store.assignForm.value).toBeNull()
  })

  it("does not silently retry write after a conflict when the household switched during set", async () => {
    const setAnswer = Promise.withResolvers<{ budget: { version: number } }>()
    const writes: BudgetSetInput[] = []
    let monthReads = 0
    const store = createBudgetsStore({
      month: (forGroup, at) => {
        monthReads++
        return Promise.resolve(month(at, forGroup === "g-2" ? [] : [row("food", null)]))
      },
      set(input) {
        writes.push(input)
        return setAnswer.promise
      },
      move: () => Promise.reject(new Error("unused")),
      assignSame: () => Promise.reject(new Error("unused")),
    })
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(60_000)

    const saving = store.save()
    await store.open("g-2", "2026-11")
    setAnswer.reject(conflict(4))

    expect(await saving).toBe(false)
    expect(writes.length).toBe(1)
    expect(monthReads).toBe(2)
    expect(store.form.value).toBeNull()
  })

  it("does not silently retry write after a conflict when the dialog closed during reread", async () => {
    const reread = Promise.withResolvers<BudgetMonth>()
    const setAnswer = Promise.withResolvers<{ budget: { version: number } }>()
    const writes: BudgetSetInput[] = []
    let monthReads = 0
    const store = createBudgetsStore({
      month: (_forGroup, at) => {
        monthReads++
        if (monthReads === 2) return reread.promise
        return Promise.resolve(
          month(at, [row("food", { amount: 50_000, currency: "EUR" })]),
        )
      },
      set(input) {
        writes.push(input)
        return setAnswer.promise
      },
      move: () => Promise.reject(new Error("unused")),
      assignSame: () => Promise.reject(new Error("unused")),
    })
    await store.open(groupId, "2026-11")
    store.startEdit("food")
    store.change(60_000)

    const saving = store.save()
    setAnswer.reject(conflict(4))
    await new Promise((resolve) => setTimeout(resolve, 0))
    store.closeForm()
    reread.resolve(month("2026-11", [row("food", { amount: 50_000, currency: "EUR" })]))

    expect(await saving).toBe(false)
    expect(writes.length).toBe(1)
    expect(store.form.value).toBeNull()
  })

  it("does not clear a new household's move dialog or set an error on it when an earlier move finishes", async () => {
    const moveAnswer = Promise.withResolvers<void>()
    const store = createBudgetsStore({
      month: (_g, at) =>
        Promise.resolve({
          ...month(at, [
            envelopeRow("food", 10_000, null, 10_000),
            envelopeRow("rent", 5_000, null, 5_000),
          ]),
          method: BudgetMethod.ENVELOPES,
          methodVersion: null,
          readyToAssign: 100_000,
          archivedEnvelopes: [],
        }),
      set: () => Promise.resolve({ budget: { version: 2 } }),
      move: () => moveAnswer.promise,
      assignSame: () => Promise.reject(new Error("unused")),
    })
    await store.open(groupId, "2026-12")
    store.startMove("rent")
    store.changeMove({ fromCategoryId: "food", amount: 1_000 })

    const moving = store.move()
    await store.open("g-2", "2026-12")
    store.startMove("food")
    moveAnswer.resolve()

    await moving
    expect(store.moveForm.value?.toCategoryId).toBe("food")
  })

  it("does not set sameFailure on a newly opened household when an earlier assignSame fails", async () => {
    const answer = Promise.withResolvers<{ budgets: Budget[] }>()
    const store = createBudgetsStore({
      month: (_g, at) =>
        Promise.resolve({
          ...month(at, [envelopeRow("food", 10_000, null, 10_000)]),
          method: BudgetMethod.ENVELOPES,
          methodVersion: null,
          readyToAssign: 100_000,
          archivedEnvelopes: [],
        }),
      set: () => Promise.resolve({ budget: { version: 2 } }),
      move: () => Promise.reject(new Error("unused")),
      assignSame: () => answer.promise,
    })
    await store.open(groupId, "2026-12")

    const same = store.assignSame()
    await store.open("g-2", "2026-12")
    answer.reject(new Error("Down"))

    expect(await same).toBeNull()
    expect(store.sameFailure.value).toBeNull()
  })

  it("does not refresh a newly opened household after moveBack finishes", async () => {
    const moveAnswer = Promise.withResolvers<void>()
    let monthReads = 0
    const store = createBudgetsStore({
      month: (_g, at) => {
        monthReads++
        return Promise.resolve({
          ...month(at, [envelopeRow("food", 10_000, null, 10_000)]),
          method: BudgetMethod.ENVELOPES,
          methodVersion: null,
          readyToAssign: 100_000,
          archivedEnvelopes: [],
        })
      },
      set: () => Promise.resolve({ budget: { version: 2 } }),
      move: () => moveAnswer.promise,
      assignSame: () => Promise.reject(new Error("unused")),
    })
    await store.open(groupId, "2026-12")
    const back = store.moveBack({
      groupId,
      month: "2026-12",
      fromCategoryId: "food",
      toCategoryId: "rent",
      amount: 1_000,
    })
    await store.open("g-2", "2026-12")
    const readsAfterSwitch = monthReads
    moveAnswer.resolve()

    await back
    expect(monthReads).toBe(readsAfterSwitch)
  })
})

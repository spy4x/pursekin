import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import { BudgetMethod, type BudgetMonth } from "@domain/budgets"
import { type BudgetMethodDependencies, createBudgetMethodStore } from "./budget-method.ts"
import { memoryReads } from "./memory-reads.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const { LIMITS, ENVELOPES } = BudgetMethod

/** A month as `budget.month` answers it, with only what the store reads filled in. */
const monthOf = (month: string, method: BudgetMethod, methodVersion: number | null) =>
  ({
    month,
    from: `${month}-01`,
    to: `${month}-28`,
    baseCurrency: "EUR",
    rows: [],
    method,
    methodVersion,
    rateDate: null,
  }) satisfies BudgetMonth

/**
 * A server whose current month is 2026-12, holding that month's method and its own row's version,
 * and November's method. It records the months read and the switches sent.
 */
function server(
  start: { method?: BudgetMethod; version?: number | null; november?: BudgetMethod },
) {
  let method = start.method ?? LIMITS
  let version = start.version ?? null
  const november = start.november ?? method
  const reads: (string | undefined)[] = []
  const sent: { method: BudgetMethod; expectedVersion: number | null }[] = []
  const dependencies: BudgetMethodDependencies = {
    month(_groupId, month) {
      reads.push(month)
      return Promise.resolve(
        month === "2026-11"
          ? monthOf("2026-11", november, null)
          : monthOf("2026-12", method, version),
      )
    },
    set(input) {
      sent.push({ method: input.method, expectedVersion: input.expectedVersion })
      if (input.expectedVersion !== version) {
        return Promise.reject(
          new RealtimeRequestError("conflict", "Changed", {
            code: "VERSION_CONFLICT",
            currentVersion: version,
          }),
        )
      }
      method = input.method
      version = (version ?? 0) + 1
      return Promise.resolve({ method: { month: "2026-12", method, version } })
    },
  }
  return {
    dependencies,
    reads,
    sent,
    /** A partner switches the current month to `next`. */
    switchedElsewhere(next: BudgetMethod) {
      method = next
      version = (version ?? 0) + 1
    },
  }
}

describe("the budgeting method store", () => {
  it("reads the household's current month and its method, without November when the month has no row of its own", async () => {
    const fake = server({ method: ENVELOPES })
    const store = createBudgetMethodStore(fake.dependencies)
    await store.open(HOME)
    expect(store.view.value).toEqual({
      month: "2026-12",
      method: ENVELOPES,
      version: null,
      previous: null,
    })
    expect(fake.reads).toEqual([undefined])
  })

  it("reads November's method too when December was switched, since switching back may continue November's envelopes", async () => {
    const fake = server({ method: LIMITS, version: 1, november: ENVELOPES })
    const store = createBudgetMethodStore(fake.dependencies)
    await store.open(HOME)
    expect(store.view.value?.previous).toBe(ENVELOPES)
    expect(fake.reads).toEqual([undefined, "2026-11"])
  })

  it("opens the dialog on the other method and switches with the month's version", async () => {
    const fake = server({ method: LIMITS, version: 2 })
    const store = createBudgetMethodStore(fake.dependencies)
    await store.open(HOME)
    store.openDialog()
    expect(store.dialog.value?.choice).toBe(ENVELOPES)
    expect(await store.save()).toBe(ENVELOPES)
    expect(fake.sent).toEqual([{ method: ENVELOPES, expectedVersion: 2 }])
    expect(store.dialog.value).toBeNull()
    expect(store.view.value?.method).toBe(ENVELOPES)
  })

  it("sends no version when the current month has no method row of its own", async () => {
    const fake = server({ method: LIMITS })
    const store = createBudgetMethodStore(fake.dependencies)
    await store.open(HOME)
    store.openDialog()
    await store.save()
    expect(fake.sent).toEqual([{ method: ENVELOPES, expectedVersion: null }])
  })

  it("shows a partner's switch when the server refuses a stale version, with their method chosen", async () => {
    const fake = server({ method: LIMITS })
    const store = createBudgetMethodStore(fake.dependencies)
    await store.open(HOME)
    store.openDialog()
    fake.switchedElsewhere(ENVELOPES)
    expect(await store.save()).toBeNull()
    expect(store.dialog.value?.choice).toBe(ENVELOPES)
    expect(store.changedElsewhere.value).toBe(true)
    expect(store.view.value?.version).toBe(1)
    expect(store.saveError.value).toBeNull()
  })

  it("shows a partner's switch that a read brings in while the dialog is open", async () => {
    const fake = server({ method: LIMITS })
    const store = createBudgetMethodStore(fake.dependencies)
    await store.open(HOME)
    store.openDialog()
    expect(store.changedElsewhere.value).toBe(false)
    fake.switchedElsewhere(ENVELOPES)
    await store.refresh()
    expect(store.changedElsewhere.value).toBe(true)
    expect(store.dialog.value?.choice).toBe(ENVELOPES)
  })

  it("says why a refused switch failed, and keeps the dialog open", async () => {
    const store = createBudgetMethodStore({
      month: () => Promise.resolve(monthOf("2026-12", LIMITS, null)),
      set: () =>
        Promise.reject(
          new RealtimeRequestError("forbidden", "Only an admin or the owner can change it", {
            code: "ROLE_INSUFFICIENT",
          }),
        ),
    })
    await store.open(HOME)
    store.openDialog()
    expect(await store.save()).toBeNull()
    expect(store.saveError.value).toBe("Only an admin or the owner can change it")
    expect(store.dialog.value).not.toBeNull()
  })

  it("keeps the method on the device, so the section shows it with no server", async () => {
    const device = memoryReads(() => 1_000)
    await createBudgetMethodStore(server({ method: ENVELOPES }).dependencies, device).open(HOME)
    const offline = createBudgetMethodStore({
      month: () => Promise.reject(new TypeError("Failed to fetch")),
      set: () => Promise.reject(new Error("unused")),
    }, device)
    await offline.open(HOME)
    expect(offline.view.value?.method).toBe(ENVELOPES)
    expect(offline.loadError.value).toBeNull()
  })

  it("forgets the group and the dialog on reset", async () => {
    const store = createBudgetMethodStore(server({}).dependencies)
    await store.open(HOME)
    store.openDialog()
    store.reset()
    expect(store.view.value).toBeNull()
    expect(store.dialog.value).toBeNull()
    expect(store.groupId.value).toBeNull()
  })
})

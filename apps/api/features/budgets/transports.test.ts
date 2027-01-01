import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { drainMicrotasks, FakeClock, FakeSocket } from "@spy4x/realtime/testing"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { PRO_PLAN_ID } from "@domain/billing"
import {
  BudgetAssignSameCommand,
  BudgetBand,
  BudgetLimitSource,
  BudgetMethod,
  BudgetMethodSetCommand,
  BudgetMonthQuery,
  BudgetMoveCommand,
  BudgetSetCommand,
  BudgetWidgetQuery,
} from "@domain/budgets"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { TransactionKind } from "@domain/transactions"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createSessionGate } from "../../cqrs/session-gate.ts"
import { createEntitlementGate } from "../../cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../../cqrs/entitlement-needs.ts"
import { buildAuthData } from "../../_testing/fake-auth.ts"
import { type MemoryBudgetCategory, MemoryBudgetRepository } from "../../_testing/memory-budgets.ts"
import { MemoryTransactionRepository } from "../../_testing/memory-transactions.ts"
import {
  API_URL,
  mountRoute,
  sameOriginHeaders,
  WEB_APP_URL,
} from "../../_testing/mutation-requests.ts"
import { checkedError } from "../../_testing/api-error.ts"
import { createCallRoute } from "../../routes/call.ts"
import { Realtime, toRequestError } from "../../services/realtime.ts"
import { TEST_PLANS, testUsage } from "../../../../libs/domain/billing/test-plans.ts"
import {
  createBudgetAssignSameHandler,
  createBudgetMethodSetHandler,
  createBudgetMonthHandler,
  createBudgetMoveHandler,
  createBudgetSetHandler,
  createBudgetWidgetHandler,
} from "./handlers.ts"
import { createBudgetOperations } from "./operations.ts"

/**
 * Budgets over every transport, as the API wires them: one pair of buses, the gates and the real
 * handlers over in-memory budgets and entries. The socket and the call route are two adapters of
 * one operations table, so every scenario runs through both and expects the same answer. The race
 * with a member's removal and the SQL need Postgres and are in `tests/integration/`.
 */

const groupId = uuidV7()
const otherGroupId = uuidV7()
const usdAccount = uuidV7()
const jpyAccount = uuidV7()
const food = uuidV7()
const groceries = uuidV7()
const salary = uuidV7()
const old = uuidV7()
const otherCategory = uuidV7()
const otherSecond = uuidV7()
const OWNER = 1
const VIEWER = 2
const EDITOR = 3
const ADMIN = 4
const STRANGER = 9
/** 16:30 UTC on 30 November: already 1 December in Singapore, the household's zone. */
const NOW = new Date("2026-11-30T16:30:00.000Z")

function stack() {
  /** The instant the handlers read; a test moves it to switch methods in a later month. */
  const clock = { now: NOW }
  const memberships: Record<string, GroupRole> = {
    [`${groupId}:${OWNER}`]: GroupRole.OWNER,
    [`${groupId}:${VIEWER}`]: GroupRole.VIEWER,
    [`${groupId}:${EDITOR}`]: GroupRole.EDITOR,
    [`${groupId}:${ADMIN}`]: GroupRole.ADMIN,
    [`${otherGroupId}:${OWNER}`]: GroupRole.OWNER,
  }
  const groups = {
    roleOf: (group: string, user: number) =>
      Promise.resolve(memberships[`${group}:${user}`] ?? null),
  }
  const categories = new Map<string, MemoryBudgetCategory>([
    [food, { groupId, kind: CategoryKind.EXPENSE }],
    [groceries, { groupId, kind: CategoryKind.EXPENSE, parentId: food }],
    [salary, { groupId, kind: CategoryKind.INCOME }],
    [old, { groupId, kind: CategoryKind.EXPENSE, archived: true }],
    [otherCategory, { groupId: otherGroupId, kind: CategoryKind.EXPENSE }],
    [otherSecond, { groupId: otherGroupId, kind: CategoryKind.EXPENSE }],
  ])
  const timeZones = new Map([[groupId, "Asia/Singapore"]])
  const budgets = new MemoryBudgetRepository(categories, timeZones)
  const transactions = new MemoryTransactionRepository({
    accounts: new Map([
      [usdAccount, { groupId, currency: "USD" }],
      [jpyAccount, { groupId, currency: "JPY" }],
    ]),
    categories,
    timeZones,
    rates: () => Promise.resolve(null),
  })
  const dependencies = {
    budgets,
    groups,
    settings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
    ledger: (group: string, currency: string, from: string, to: string) =>
      transactions.ledger(group, currency, from, to),
    ledgerMonths: (group: string, currency: string, from: string, to: string) =>
      transactions.ledgerMonths(group, currency, from, to),
    rate: () => Promise.resolve(null),
    rateRun: () => Promise.resolve(() => Promise.resolve(null)),
    now: () => clock.now,
  }
  const commands = new CommandBus()
  commands.use(createSessionGate([]))
  commands.use(createEntitlementGate({
    billingEnabled: true,
    plans: TEST_PLANS,
    planOf: () => Promise.resolve(PRO_PLAN_ID),
    roleOf: (group, user) => groups.roleOf(group, user),
    usage: testUsage({}),
  }, ENTITLEMENT_NEEDS))
  commands.register(BudgetSetCommand, createBudgetSetHandler(dependencies))
  commands.register(BudgetMethodSetCommand, createBudgetMethodSetHandler(dependencies))
  commands.register(BudgetMoveCommand, createBudgetMoveHandler(dependencies))
  commands.register(BudgetAssignSameCommand, createBudgetAssignSameHandler(dependencies))
  const queries = new QueryBus()
  queries.use(createSessionGate([]))
  queries.register(BudgetMonthQuery, createBudgetMonthHandler(dependencies))
  // The widget's own scenarios are in `widgets.test.ts`; here it only meets the transports.
  queries.register(
    BudgetWidgetQuery,
    createBudgetWidgetHandler({ ...dependencies, categories: { list: () => Promise.resolve([]) } }),
  )
  const operations = createBudgetOperations({
    set: (command) => commands.execute(command),
    setMethod: (command) => commands.execute(command),
    move: (command) => commands.execute(command),
    assignSame: (command) => commands.execute(command),
    month: (query) => queries.execute(query),
    widget: (query) => queries.execute(query),
  })
  /** Takes the member out of the household, as the owner's removal does. */
  const remove = (group: string, user: number) => delete memberships[`${group}:${user}`]
  /** An expense of `amount` cents in a category, written straight into the entries. */
  const spend = async (categoryId: string, amount: number, date: string, currency = "USD") => {
    await transactions.create({
      groupId,
      id: uuidV7(),
      accountId: currency === "JPY" ? jpyAccount : usdAccount,
      categoryId,
      kind: amount < 0 ? TransactionKind.INCOME : TransactionKind.EXPENSE,
      amount: Math.abs(amount),
      currency,
      date,
      memo: "",
      allowance: null,
    }, OWNER)
  }
  return { budgets, categories, clock, operations, remove, spend }
}

type Stack = ReturnType<typeof stack>

/** An answer in the socket's frame shape, whichever adapter carried the call. */
type Answer =
  | { kind: "server.result"; payload: unknown }
  | { kind: "server.error"; code: string; message: string; details?: unknown }
  | undefined

/** One adapter of the operations table, signed in as one user. */
interface Transport {
  command(name: string, payload: unknown): Promise<Answer>
  query(name: string, payload: unknown): Promise<Answer>
  shutdown(): void
}

function socket(stack: Stack, userId: number): Transport {
  const auth = buildAuthData({ user: { id: userId }, session: { id: userId * 10, userId } })
  const realtime = new Realtime({
    clock: new FakeClock(),
    entitledSession: () => Promise.resolve(auth),
    memberUserIds: () => Promise.resolve([]),
    operations: stack.operations,
    log: () => {},
  })
  const ws = new FakeSocket("wss://app.example.com/api/ws")
  ws.openFromPeer()
  realtime.attach(ws, auth)
  let sent = 0
  const send = async (frame: Record<string, unknown>) => {
    const id = `request-${++sent}`
    ws.receive(JSON.stringify({ ...frame, id }))
    let answer: Record<string, unknown> | undefined
    for (let drains = 0; !answer && drains < 10; drains++) {
      await drainMicrotasks()
      answer = ws.frames().find((candidate) =>
        (candidate as { requestId?: string }).requestId === id
      ) as Record<string, unknown> | undefined
    }
    if (!answer) throw new Error(`No answer to ${String(frame.name)} on the socket`)
    const { requestId: _requestId, ...rest } = answer
    return rest as Answer
  }
  return {
    command: (name, payload) =>
      send({ kind: "client.command", name, payload, idempotencyKey: `key-${name}-${sent}` }),
    query: (name, payload) => send({ kind: "client.query", name, payload }),
    shutdown: () => realtime.shutdown(),
  }
}

/** `POST /api/call/<name>`, as the page's HTTP calls module sends it. */
function callRoute(stack: Stack, userId: number): Transport {
  const app = mountRoute(
    "/call",
    createCallRoute({
      operations: stack.operations,
      mapError: toRequestError,
      log: () => {},
      expectedOrigin: WEB_APP_URL,
    }),
    buildAuthData({ user: { id: userId }, session: { id: userId * 10, userId } }),
  )
  let sent = 0
  const send = async (name: string, payload: unknown, headers: Record<string, string>) => {
    const response = await app.request(`${API_URL}/call/${name}`, {
      method: "POST",
      headers: { ...sameOriginHeaders, "x-realtime-user": String(userId), ...headers },
      body: JSON.stringify(payload),
    })
    const body = await response.json()
    if (response.ok) return { kind: "server.result", payload: body.result } as Answer
    return { kind: "server.error", ...checkedError(body) } as Answer
  }
  return {
    command: (name, payload) => send(name, payload, { "idempotency-key": `key-${name}-${++sent}` }),
    query: (name, payload) => send(name, payload, {}),
    shutdown: () => {},
  }
}

const TRANSPORTS = [["the socket", socket], ["the call route", callRoute]] as const

/** A 500.00 limit on food from November, as a person first sets it. */
const limit = (overrides: Record<string, unknown> = {}) => ({
  groupId,
  categoryId: food,
  month: "2026-11",
  amount: 50000,
  expectedVersion: null,
  ...overrides,
})

const refused = (status: string, code: string) => ({
  kind: "server.error",
  code: status,
  details: { code },
})

interface MonthPayload {
  budgets: {
    month: string
    from: string
    to: string
    rows: { categoryId: string; limit: unknown; source: unknown; spending: number }[]
  }
}

const monthOf = (answer: Answer) => (answer as { payload: MonthPayload }).payload.budgets

/** The bar of one category in a month's answer. */
const rowOf = (answer: Answer, categoryId: string) =>
  monthOf(answer).rows.find((row) => row.categoryId === categoryId)

for (const [via, open] of TRANSPORTS) {
  describe(`budgets over ${via}`, () => {
    it("sets a limit in the household's base currency and shows it with the month's spending (R12)", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await s.spend(food, 12000, "2026-11-05")
      await s.spend(groceries, 30000, "2026-11-06")

      const set = await as.command("budget.set", limit())
      const month = await as.query("budget.month", { groupId, month: "2026-11" })

      expect(set).toMatchObject({
        kind: "server.result",
        payload: {
          budget: {
            groupId,
            categoryId: food,
            month: "2026-11",
            amount: 50000,
            currency: "USD",
            version: 1,
            createdByUserId: EDITOR,
          },
        },
      })
      expect(rowOf(month, food)).toEqual({
        categoryId: food,
        parentId: null,
        limit: { amount: 50000, currency: "USD" },
        source: BudgetLimitSource.OWN,
        spending: 42000,
        currency: "USD",
        band: BudgetBand.YELLOW,
        percent: 84,
        leftOut: [],
        rateDate: null,
      })
      expect(rowOf(month, groceries)).toMatchObject({ limit: null, spending: 30000, band: null })
      expect(monthOf(month).rows.map((row) => row.categoryId)).toEqual([food, groceries])
      as.shutdown()
    })

    it("takes a limit in another currency as sent", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const set = await as.command("budget.set", limit({ currency: "EUR" }))

      expect(set).toMatchObject({ payload: { budget: { amount: 50000, currency: "EUR" } } })
      as.shutdown()
    })

    it("shows the current month in the household's time zone when no month is named (R14)", async () => {
      const s = stack()
      const as = open(s, VIEWER)

      const month = await as.query("budget.month", { groupId })

      expect(monthOf(month)).toMatchObject({
        month: "2026-12",
        from: "2026-12-01",
        to: "2026-12-31",
      })
      as.shutdown()
    })

    it("keeps a limit for the months after it, without carrying the unspent part over", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await as.command("budget.set", limit())
      await s.spend(food, 10000, "2026-11-05")
      await s.spend(food, 7000, "2026-12-05")

      const december = await as.query("budget.month", { groupId, month: "2026-12" })

      expect(rowOf(december, food)).toMatchObject({
        limit: { amount: 50000, currency: "USD" },
        spending: 7000,
        percent: 14,
      })
      as.shutdown()
    })

    it("changes a month's limit without touching the month before it", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await as.command("budget.set", limit({ month: "2026-10", amount: 40000 }))

      const november = await as.command("budget.set", limit({ amount: 60000 }))
      const october = await as.query("budget.month", { groupId, month: "2026-10" })
      const january = await as.query("budget.month", { groupId, month: "2027-01" })

      expect(november).toMatchObject({ payload: { budget: { amount: 60000, version: 1 } } })
      expect(rowOf(october, food)).toMatchObject({ limit: { amount: 40000, currency: "USD" } })
      expect(rowOf(january, food)).toMatchObject({ limit: { amount: 60000, currency: "USD" } })
      as.shutdown()
    })

    it("removes a limit from a month on, which an archived category allows", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await as.command("budget.set", limit())

      const removed = await as.command(
        "budget.set",
        limit({ month: "2026-12", amount: null }),
      )
      const archived = await as.command(
        "budget.set",
        limit({ categoryId: old, month: "2026-12", amount: null }),
      )
      const december = await as.query("budget.month", { groupId, month: "2026-12" })
      const november = await as.query("budget.month", { groupId, month: "2026-11" })

      expect(removed).toMatchObject({ payload: { budget: { amount: null, currency: null } } })
      expect(archived).toMatchObject({ payload: { budget: { categoryId: old, amount: null } } })
      expect(rowOf(december, food)).toMatchObject({ limit: null, band: null })
      expect(rowOf(november, food)).toMatchObject({ limit: { amount: 50000 } })
      as.shutdown()
    })

    it("compares a parent without its own limit with its children's limits (R13)", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await as.command("budget.set", limit({ categoryId: groceries, amount: 20000 }))
      await s.spend(groceries, 5000, "2026-11-06")

      const month = await as.query("budget.month", { groupId, month: "2026-11" })

      expect(rowOf(month, food)).toMatchObject({
        limit: { amount: 20000, currency: "USD" },
        source: BudgetLimitSource.CHILDREN,
        spending: 5000,
      })
      as.shutdown()
    })

    it("leaves a child archived mid-month out of its parent's limit and spending when the limit comes from the children", async () => {
      const s = stack()
      const cafes = uuidV7()
      s.categories.set(cafes, { groupId, kind: CategoryKind.EXPENSE, parentId: food })
      const as = open(s, EDITOR)
      await as.command("budget.set", limit({ categoryId: groceries, amount: 20000 }))
      await as.command("budget.set", limit({ categoryId: cafes, amount: 10000 }))
      await s.spend(groceries, 5000, "2026-11-06")
      await s.spend(cafes, 4000, "2026-11-07")
      s.categories.set(cafes, {
        groupId,
        kind: CategoryKind.EXPENSE,
        parentId: food,
        archived: true,
      })

      const month = await as.query("budget.month", { groupId, month: "2026-11" })

      expect(rowOf(month, cafes)).toBeUndefined()
      expect(rowOf(month, food)).toMatchObject({
        limit: { amount: 20000, currency: "USD" },
        source: BudgetLimitSource.CHILDREN,
        spending: 5000,
      })
      as.shutdown()
    })

    it("refuses a subcategory's limit past what its parent's own limit leaves, naming that allowance (R20)", async () => {
      const s = stack()
      const cafes = uuidV7()
      s.categories.set(cafes, { groupId, kind: CategoryKind.EXPENSE, parentId: food })
      const as = open(s, EDITOR)
      await as.command("budget.set", limit({ amount: 30000 }))
      await as.command("budget.set", limit({ categoryId: groceries, amount: 20000 }))

      const over = await as.command("budget.set", limit({ categoryId: cafes, amount: 10001 }))
      const month = await as.query("budget.month", { groupId, month: "2026-11" })
      const exact = await as.command("budget.set", limit({ categoryId: cafes, amount: 10000 }))

      expect(over).toEqual({
        kind: "server.error",
        code: "conflict",
        message: "The limit is more than its parent category's limit leaves",
        reason: "BUDGET_OVER_PARENT",
        details: {
          code: "BUDGET_OVER_PARENT",
          bound: { amount: 10000, currency: "USD", leftOut: [] },
        },
      })
      expect(rowOf(month, cafes)).toMatchObject({
        allowance: { amount: 10000, currency: "USD", leftOut: [] },
      })
      expect(rowOf(month, food)).not.toHaveProperty("allowance")
      expect(exact).toMatchObject({ payload: { budget: { amount: 10000 } } })
      expect(s.budgets.writes).toBe(3)
      as.shutdown()
    })

    it("refuses lowering a parent's own limit below its subcategories' limits, naming their sum, and never a removal (R20)", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await as.command("budget.set", limit({ amount: 30000 }))
      await as.command("budget.set", limit({ categoryId: groceries, amount: 20000 }))

      const under = await as.command("budget.set", limit({ amount: 19999, expectedVersion: 1 }))
      const removal = await as.command("budget.set", limit({ amount: null, expectedVersion: 1 }))

      expect(under).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: {
          code: "BUDGET_UNDER_CHILDREN",
          bound: { amount: 20000, currency: "USD", leftOut: [] },
        },
      })
      expect(removal).toMatchObject({ payload: { budget: { amount: null, version: 2 } } })
      as.shutdown()
    })

    it("puts no cap on a subcategory whose parent's limit is its subcategories' sum (R20)", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const set = await as.command("budget.set", limit({ categoryId: groceries, amount: 999999 }))
      const month = await as.query("budget.month", { groupId, month: "2026-11" })

      expect(set).toMatchObject({ payload: { budget: { amount: 999999 } } })
      expect(rowOf(month, groceries)).not.toHaveProperty("allowance")
      as.shutdown()
    })

    it("refuses a set at a version the month's row no longer has, with the current one", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      await as.command("budget.set", limit())

      const stale = await as.command("budget.set", limit({ amount: 70000 }))
      const fresh = await as.command("budget.set", limit({ amount: 70000, expectedVersion: 1 }))

      expect(stale).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: { code: "VERSION_CONFLICT", currentVersion: 1 },
      })
      expect(fresh).toMatchObject({ payload: { budget: { amount: 70000, version: 2 } } })
      as.shutdown()
    })

    it("refuses an income, an archived, another household's or an unknown category (R12, R17)", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const answers = [
        await as.command("budget.set", limit({ categoryId: salary })),
        await as.command("budget.set", limit({ categoryId: old })),
        await as.command("budget.set", limit({ categoryId: otherCategory })),
        await as.command("budget.set", limit({ categoryId: uuidV7() })),
      ]

      expect(answers).toMatchObject([
        refused("bad_request", "BUDGET_INCOME_CATEGORY"),
        refused("conflict", "CATEGORY_ARCHIVED"),
        refused("not_found", "CATEGORY_NOT_FOUND"),
        refused("not_found", "CATEGORY_NOT_FOUND"),
      ])
      expect(s.budgets.writes).toBe(0)
      as.shutdown()
    })

    it("refuses a malformed payload before it reaches the budgets", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const answers = [
        await as.command("budget.set", limit({ amount: null, currency: "USD" })),
        await as.command("budget.set", limit({ amount: 0 })),
        await as.command("budget.set", limit({ amount: 12.5 })),
        await as.command("budget.set", limit({ month: "2026-13" })),
        await as.command("budget.set", limit({ currency: "XBT1" })),
        await as.command("budget.set", limit({ version: 1 })),
        await as.query("budget.month", { groupId, month: "2026-11-01" }),
      ]

      expect(answers).toMatchObject(
        Array(7).fill(refused("bad_request", "INVALID_REQUEST")),
      )
      expect(s.budgets.writes).toBe(0)
      as.shutdown()
    })

    it("lets a viewer read the month but not change a limit (R16)", async () => {
      const s = stack()
      const as = open(s, VIEWER)

      const set = await as.command("budget.set", limit())
      const removal = await as.command("budget.set", limit({ amount: null }))
      const month = await as.query("budget.month", { groupId, month: "2026-11" })

      expect(set).toMatchObject(refused("forbidden", "ROLE_INSUFFICIENT"))
      expect(removal).toMatchObject(refused("forbidden", "ROLE_INSUFFICIENT"))
      expect(month).toMatchObject({ kind: "server.result" })
      expect(s.budgets.writes).toBe(0)
      as.shutdown()
    })

    it("answers a stranger and a removed member as if the household did not exist, on the overview's budgets widget too (R16)", async () => {
      const s = stack()
      const stranger = open(s, STRANGER)
      const editor = open(s, EDITOR)
      s.remove(groupId, EDITOR)

      const widget = { groupId, from: "2026-11-01", to: "2026-11-30", timeZone: "UTC" }
      const answers = [
        await stranger.command("budget.set", limit()),
        await stranger.query("budget.month", { groupId }),
        await stranger.query("budget.widget.month", widget),
        await editor.command("budget.set", limit()),
        await editor.query("budget.month", { groupId }),
        await editor.query("budget.widget.month", widget),
      ]

      expect(answers).toMatchObject(Array(6).fill(refused("not_found", "GROUP_NOT_FOUND")))
      expect(s.budgets.writes).toBe(0)
      stranger.shutdown()
      editor.shutdown()
    })
  })

  describe(`budgeting methods and envelopes over ${via}`, () => {
    /** Switches the household's method, as its owner by default. */
    const switchTo = (
      as: Transport,
      method: BudgetMethod,
      expectedVersion: number | null = null,
    ) => as.command("budget.method.set", { groupId, method, expectedVersion })

    /** A move of 50.00 from Food to Groceries in December. */
    const move = (overrides: Record<string, unknown> = {}) => ({
      id: moveId,
      groupId,
      month: "2026-12",
      fromCategoryId: food,
      toCategoryId: groceries,
      amount: 5000,
      ...overrides,
    })
    const moveId = uuidV7()

    it("lets the owner and an admin switch from the household's current month, and refuses an editor and a viewer", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      const admin = open(s, ADMIN)
      const editor = open(s, EDITOR)
      const viewer = open(s, VIEWER)
      const stranger = open(s, STRANGER)

      const refusals = [
        await switchTo(editor, BudgetMethod.ENVELOPES),
        await switchTo(viewer, BudgetMethod.ENVELOPES),
        await switchTo(stranger, BudgetMethod.ENVELOPES),
      ]
      const switched = await switchTo(owner, BudgetMethod.ENVELOPES)
      const back = await switchTo(admin, BudgetMethod.LIMITS, 1)

      expect(refusals).toMatchObject([
        refused("forbidden", "ROLE_INSUFFICIENT"),
        refused("forbidden", "ROLE_INSUFFICIENT"),
        refused("not_found", "GROUP_NOT_FOUND"),
      ])
      // 16:30 UTC on 30 November is already December in Singapore.
      expect(switched).toMatchObject({
        kind: "server.result",
        payload: {
          method: { groupId, month: "2026-12", method: BudgetMethod.ENVELOPES, version: 1 },
        },
      })
      expect(back).toMatchObject({
        payload: { method: { month: "2026-12", method: BudgetMethod.LIMITS, version: 2 } },
      })
      expect(s.budgets.writes).toBe(2)
      for (const as of [owner, admin, editor, viewer, stranger]) as.shutdown()
    })

    it("caps no envelope's assignment by its parent's, and shows no allowance, in a month of envelopes (R20)", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      await switchTo(owner, BudgetMethod.ENVELOPES)
      await owner.command("budget.set", limit({ month: "2026-12", amount: 100 }))

      const child = await owner.command(
        "budget.set",
        limit({ categoryId: groceries, month: "2026-12", amount: 20000 }),
      )
      const month = await owner.query("budget.month", { groupId, month: "2026-12" })

      expect(child).toMatchObject({ payload: { budget: { amount: 20000 } } })
      expect(rowOf(month, groceries)).not.toHaveProperty("allowance")
      // An assignment is no limit: the rows carry no Limits-mode figures.
      for (const category of [food, groceries]) {
        expect(rowOf(month, category)).toMatchObject({
          limit: null,
          source: null,
          band: null,
          percent: null,
        })
      }
      owner.shutdown()
    })

    it("refuses a switch at a version the current month's row no longer has, with the current one", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      await switchTo(owner, BudgetMethod.ENVELOPES)

      const stale = await switchTo(owner, BudgetMethod.LIMITS)

      expect(stale).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: { code: "VERSION_CONFLICT", currentVersion: 1 },
      })
      owner.shutdown()
    })

    it("tells an income with no rate from money the envelopes lack", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      await switchTo(owner, BudgetMethod.ENVELOPES)
      await s.spend(salary, -9000, "2026-12-01", "JPY")

      const december = await owner.query("budget.month", { groupId })

      expect(monthOf(december)).toMatchObject({ envelopeLeftOut: ["JPY"], availableLeftOut: [] })
      owner.shutdown()
    })

    it("reads a month of envelopes: ready to assign, and each envelope's assigned, moves, spending and balance", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      const editor = open(s, EDITOR)
      await switchTo(owner, BudgetMethod.ENVELOPES)
      await editor.command("budget.set", limit({ month: "2026-12", amount: 40000 }))
      await s.spend(salary, -100000, "2026-12-01")
      await s.spend(groceries, 10000, "2026-12-02")
      const moved = await editor.command("budget.move", move())

      const december = await editor.query("budget.month", { groupId })

      expect(moved).toMatchObject({
        kind: "server.result",
        payload: { move: { id: moveId, amount: 5000, currency: "USD", createdByUserId: EDITOR } },
      })
      expect(monthOf(december)).toMatchObject({
        month: "2026-12",
        method: BudgetMethod.ENVELOPES,
        methodVersion: 1,
        readyToAssign: 60000,
        envelopeLeftOut: [],
      })
      // Food's own envelope holds 400 less the 50 moved out; Groceries is 50 in and 100 spent.
      expect(rowOf(december, food)).toMatchObject({
        envelope: {
          assigned: 40000,
          movedIn: 5000,
          movedOut: 5000,
          spent: 10000,
          available: 30000,
        },
      })
      expect(rowOf(december, groceries)).toMatchObject({
        envelope: { assigned: 0, movedIn: 5000, movedOut: 0, spent: 10000, available: -5000 },
      })
      owner.shutdown()
      editor.shutdown()
    })

    it("keeps an envelope archived after its assignment in ready to assign and lists it as archived", async () => {
      const s = stack()
      const trips = uuidV7()
      s.categories.set(trips, { groupId, kind: CategoryKind.EXPENSE })
      const owner = open(s, OWNER)
      await switchTo(owner, BudgetMethod.ENVELOPES)
      await owner.command(
        "budget.set",
        limit({ categoryId: trips, month: "2026-12", amount: 40000 }),
      )
      await s.spend(salary, -100000, "2026-12-01")
      await s.spend(trips, 10000, "2026-12-02")
      s.categories.set(trips, { groupId, kind: CategoryKind.EXPENSE, archived: true })

      const december = await owner.query("budget.month", { groupId })

      // The 400 assigned to Trips still leaves 600 of the 1000 income to assign.
      expect(monthOf(december)).toMatchObject({
        readyToAssign: 60000,
        archivedEnvelopes: [{
          categoryId: trips,
          parentId: null,
          envelope: { assigned: 40000, spent: 10000, available: 30000 },
        }],
      })
      expect(rowOf(december, trips)).toBeUndefined()
      owner.shutdown()
    })

    it("keeps every past month as it read when the method switches back and forth", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      await owner.command("budget.set", limit())
      await owner.command("budget.set", limit({ month: "2026-12", amount: 30000 }))
      await s.spend(food, 12000, "2026-11-05")
      await s.spend(food, 1000, "2026-12-05")
      const novemberBefore = await owner.query("budget.month", { groupId, month: "2026-11" })

      await switchTo(owner, BudgetMethod.ENVELOPES)
      const decemberUnder = await owner.query("budget.month", { groupId, month: "2026-12" })
      s.clock.now = new Date("2027-01-15T12:00:00.000Z")
      await switchTo(owner, BudgetMethod.LIMITS)
      const january = await owner.query("budget.month", { groupId, month: "2027-01" })
      s.clock.now = new Date("2027-02-15T12:00:00.000Z")
      await switchTo(owner, BudgetMethod.ENVELOPES)
      const february = await owner.query("budget.month", { groupId, month: "2027-02" })

      const novemberAfter = await owner.query("budget.month", { groupId, month: "2026-11" })
      const decemberAfter = await owner.query("budget.month", { groupId, month: "2026-12" })
      expect(monthOf(novemberBefore)).toMatchObject({ method: BudgetMethod.LIMITS })
      expect(novemberAfter).toEqual(novemberBefore)
      expect(decemberAfter).toEqual(decemberUnder)
      expect(rowOf(decemberAfter, food)).toMatchObject({
        envelope: { assigned: 30000, spent: 1000, available: 29000 },
        limit: null,
        band: null,
      })
      expect(monthOf(january)).toMatchObject({ method: BudgetMethod.LIMITS, methodVersion: 1 })
      expect(monthOf(january)).not.toHaveProperty("readyToAssign")
      expect(rowOf(january, food)).not.toHaveProperty("envelope")
      expect(rowOf(january, food)).toMatchObject({
        limit: { amount: 30000, currency: "USD" },
        source: BudgetLimitSource.OWN,
        band: BudgetBand.GREEN,
        percent: 0,
      })
      // A new run starts in February: nothing December left over is carried across January.
      expect(rowOf(february, food)).toMatchObject({ envelope: { assigned: 0, available: 0 } })
      expect(monthOf(february)).toMatchObject({ readyToAssign: 0 })
      owner.shutdown()
    })

    it("moves money once when a move is retried with its id, and refuses the id with other fields or in another household", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      const editor = open(s, EDITOR)
      const otherOwner = open(s, OWNER)
      await switchTo(owner, BudgetMethod.ENVELOPES)

      const first = await editor.command("budget.move", move())
      const retry = await editor.command("budget.move", move())
      const changed = await editor.command("budget.move", move({ amount: 6000 }))
      const elsewhere = await otherOwner.command(
        "budget.move",
        move({ groupId: otherGroupId, fromCategoryId: otherCategory, toCategoryId: otherSecond }),
      )
      const december = await editor.query("budget.month", { groupId })

      expect(retry).toEqual(first)
      expect([changed, elsewhere]).toMatchObject([
        refused("conflict", "ID_ALREADY_EXISTS"),
        refused("conflict", "ID_ALREADY_EXISTS"),
      ])
      expect(s.budgets.moves.size).toBe(1)
      expect(rowOf(december, groceries)).toMatchObject({ envelope: { movedIn: 5000 } })
      for (const as of [owner, editor, otherOwner]) as.shutdown()
    })

    it("refuses a move by a viewer, into the envelope it comes from or an archived one, or with an income, another household's or unknown category, and moves money out of an archived one", async () => {
      const s = stack()
      const viewer = open(s, VIEWER)
      const editor = open(s, EDITOR)

      const answers = [
        await viewer.command("budget.move", move()),
        await editor.command("budget.move", move({ toCategoryId: food })),
        await editor.command("budget.move", move({ toCategoryId: salary })),
        await editor.command("budget.move", move({ toCategoryId: old })),
        await editor.command("budget.move", move({ toCategoryId: otherCategory })),
        await editor.command("budget.move", move({ fromCategoryId: uuidV7() })),
        await editor.command("budget.move", move({ fromCategoryId: salary })),
        // From is checked first: its refusal answers, whatever is wrong with To.
        await editor.command(
          "budget.move",
          move({ fromCategoryId: otherCategory, toCategoryId: old }),
        ),
      ]

      expect(answers).toMatchObject([
        refused("forbidden", "ROLE_INSUFFICIENT"),
        refused("bad_request", "INVALID_REQUEST"),
        refused("bad_request", "BUDGET_INCOME_CATEGORY"),
        refused("conflict", "CATEGORY_ARCHIVED"),
        refused("not_found", "CATEGORY_NOT_FOUND"),
        refused("not_found", "CATEGORY_NOT_FOUND"),
        refused("bad_request", "BUDGET_INCOME_CATEGORY"),
        refused("not_found", "CATEGORY_NOT_FOUND"),
      ])
      expect(s.budgets.writes).toBe(0)

      await editor.command("budget.move", move({ fromCategoryId: old }))

      expect([...s.budgets.moves.values()]).toMatchObject([
        { fromCategoryId: old, toCategoryId: groceries, amount: 5000 },
      ])
      viewer.shutdown()
      editor.shutdown()
    })
  })

  describe(`assigning the same as last month over ${via}`, () => {
    /**
     * A household on envelopes from December 2026, with December's assignments: Food 400 USD,
     * Groceries 300 EUR, Rent 1000, Gifts 70 and Trips 50, Trips archived since. January already
     * has Rent at 1200, Fun at 20 (nothing in December) and Gifts set then removed.
     */
    async function december(s: Stack) {
      const rent = uuidV7()
      const fun = uuidV7()
      const gifts = uuidV7()
      const trips = uuidV7()
      for (const id of [rent, fun, gifts, trips]) {
        s.categories.set(id, { groupId, kind: CategoryKind.EXPENSE })
      }
      const owner = open(s, OWNER)
      await owner.command("budget.method.set", {
        groupId,
        method: BudgetMethod.ENVELOPES,
        expectedVersion: null,
      })
      const assign = (categoryId: string, month: string, amount: number | null, more = {}) =>
        owner.command("budget.set", limit({ categoryId, month, amount, ...more }))
      await assign(food, "2026-12", 40000)
      await assign(groceries, "2026-12", 30000, { currency: "EUR" })
      await assign(rent, "2026-12", 100000)
      await assign(gifts, "2026-12", 7000)
      await assign(trips, "2026-12", 5000)
      await assign(rent, "2027-01", 120000)
      await assign(fun, "2027-01", 2000)
      await assign(gifts, "2027-01", 1000)
      await assign(gifts, "2027-01", null, { expectedVersion: 1 })
      s.categories.set(trips, { groupId, kind: CategoryKind.EXPENSE, archived: true })
      owner.shutdown()
      return { rent, fun, gifts, trips }
    }

    /** The household's January rows with an amount, by category. */
    const january = (s: Stack) =>
      Object.fromEntries(
        [...s.budgets.budgets.values()]
          .filter((row) => row.month === "2027-01" && row.amount !== null)
          .map((row) => [row.categoryId, { amount: row.amount, currency: row.currency }]),
      )

    it("fills each envelope assigned last month and empty this month with last month's amount and currency, a removed one included, skipping an archived one", async () => {
      const s = stack()
      const c = await december(s)
      const editor = open(s, EDITOR)
      const writes = s.budgets.writes

      const filled = await editor.command("budget.assign.same", { groupId, month: "2027-01" })

      const written = (filled as { payload: { budgets: { categoryId: string }[] } }).payload
        .budgets
      expect(written.map((row) => row.categoryId).sort()).toEqual(
        [food, groceries, c.gifts].sort(),
      )
      expect(written).toEqual(expect.arrayContaining([
        expect.objectContaining({ categoryId: food, amount: 40000, currency: "USD", version: 1 }),
        expect.objectContaining({
          categoryId: groceries,
          amount: 30000,
          currency: "EUR",
          version: 1,
        }),
        expect.objectContaining({
          categoryId: c.gifts,
          amount: 7000,
          currency: "USD",
          version: 3,
          updatedByUserId: EDITOR,
        }),
      ]))
      expect(january(s)).toEqual({
        [food]: { amount: 40000, currency: "USD" },
        [groceries]: { amount: 30000, currency: "EUR" },
        [c.rent]: { amount: 120000, currency: "USD" },
        [c.fun]: { amount: 2000, currency: "USD" },
        [c.gifts]: { amount: 7000, currency: "USD" },
      })
      expect(s.budgets.writes).toBe(writes + 3)
      editor.shutdown()
    })

    it("changes nothing when run a second time", async () => {
      const s = stack()
      await december(s)
      const editor = open(s, EDITOR)
      await editor.command("budget.assign.same", { groupId, month: "2027-01" })
      const before = january(s)
      const writes = s.budgets.writes

      const again = await editor.command("budget.assign.same", { groupId, month: "2027-01" })

      expect(again).toMatchObject({ kind: "server.result", payload: { budgets: [] } })
      expect(january(s)).toEqual(before)
      expect(s.budgets.writes).toBe(writes)
      editor.shutdown()
    })

    it("fills nothing in the first month of envelopes, after a month of limits", async () => {
      const s = stack()
      const owner = open(s, OWNER)
      await owner.command("budget.set", limit())
      await owner.command("budget.method.set", {
        groupId,
        method: BudgetMethod.ENVELOPES,
        expectedVersion: null,
      })
      const writes = s.budgets.writes

      const first = await owner.command("budget.assign.same", { groupId, month: "2026-12" })

      expect(first).toMatchObject({ kind: "server.result", payload: { budgets: [] } })
      expect(s.budgets.writes).toBe(writes)
      owner.shutdown()
    })

    it("refuses a month of limits on its month, a viewer, a stranger and a malformed payload, writing nothing", async () => {
      const s = stack()
      await december(s)
      const owner = open(s, OWNER)
      const viewer = open(s, VIEWER)
      const stranger = open(s, STRANGER)
      const writes = s.budgets.writes

      const limits = await owner.command("budget.assign.same", { groupId, month: "2026-11" })
      const answers = [
        await viewer.command("budget.assign.same", { groupId, month: "2027-01" }),
        await stranger.command("budget.assign.same", { groupId, month: "2027-01" }),
        await owner.command("budget.assign.same", { groupId, month: "2027-01", amount: 1 }),
        await owner.command("budget.assign.same", { groupId, month: "2027-13" }),
        await owner.command("budget.assign.same", { groupId }),
      ]

      expect(limits).toMatchObject({
        ...refused("bad_request", "INVALID_REQUEST"),
        fields: { month: { code: "notEnvelopes" } },
      })
      expect(answers).toMatchObject([
        refused("forbidden", "ROLE_INSUFFICIENT"),
        refused("not_found", "GROUP_NOT_FOUND"),
        refused("bad_request", "INVALID_REQUEST"),
        refused("bad_request", "INVALID_REQUEST"),
        refused("bad_request", "INVALID_REQUEST"),
      ])
      expect(s.budgets.writes).toBe(writes)
      for (const as of [owner, viewer, stranger]) as.shutdown()
    })

    it("lists last month's assignments in an envelope month after one, and none after a month of limits or in one", async () => {
      const s = stack()
      const c = await december(s)
      const owner = open(s, OWNER)
      // November, a month of limits, has a row too: December still lists none.
      await owner.command("budget.set", limit())

      const read = async (month: string) =>
        monthOf(await owner.query("budget.month", { groupId, month })) as {
          lastMonthAssignments?: unknown[]
        }
      const [november, firstEnvelopes, second] = await Promise.all(
        ["2026-11", "2026-12", "2027-01"].map(read),
      )

      expect(november).not.toHaveProperty("lastMonthAssignments")
      expect(firstEnvelopes).not.toHaveProperty("lastMonthAssignments")
      const byCategory = (rows: unknown[] = []) =>
        [...rows as { categoryId: string }[]].sort((a, b) => a.categoryId < b.categoryId ? -1 : 1)
      expect(byCategory(second.lastMonthAssignments)).toEqual(byCategory([
        { month: "2026-12", categoryId: food, amount: 40000, currency: "USD" },
        { month: "2026-12", categoryId: groceries, amount: 30000, currency: "EUR" },
        { month: "2026-12", categoryId: c.rent, amount: 100000, currency: "USD" },
        { month: "2026-12", categoryId: c.gifts, amount: 7000, currency: "USD" },
        { month: "2026-12", categoryId: c.trips, amount: 5000, currency: "USD" },
      ]))
      owner.shutdown()
    })
  })
}

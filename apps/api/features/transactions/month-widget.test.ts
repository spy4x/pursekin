import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import {
  MONTH_WIDGET_OPERATION,
  type MonthWidgetResult,
  TransactionKind,
  TransactionMonthWidgetQuery,
} from "@domain/transactions"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { MemoryTransactionRepository } from "../../_testing/memory-transactions.ts"
import { createTransactionMonthWidgetHandler } from "./handlers.ts"
import { createTransactionOperations } from "./operations.ts"

/**
 * "Spending so far" over the in-memory twin of the entries: today is the household's, last month
 * is drawn only once the household recorded before this month, a currency with no rate is named
 * and never counted, and a stranger reads nothing. The SQL is in
 * `tests/integration/month-overview.integration.test.ts`.
 */

const groupId = uuidV7()
const otherGroupId = uuidV7()
const usdAccount = uuidV7()
const eurAccount = uuidV7()
const thbAccount = uuidV7()
const otherAccount = uuidV7()
const food = uuidV7()
const salary = uuidV7()
const otherFood = uuidV7()
const OWNER = 1
const VIEWER = 2
const STRANGER = 9
/** 8 December 2026, midday in Singapore. */
const DECEMBER_8 = new Date("2026-12-08T04:00:00.000Z")

/** EUR at 1.1 USD on each day; THB has none. */
function rates(base: string, quote: string, date: string): Promise<ExchangeRate | null> {
  return Promise.resolve(
    base === "EUR" && quote === "USD" ? { base, quote, rate: "1.1", date, source: "test" } : null,
  )
}

function household(
  { now = DECEMBER_8, zone = "Asia/Singapore" as string | null } = {},
) {
  const roles: Record<string, GroupRole> = {
    [`${groupId}:${OWNER}`]: GroupRole.OWNER,
    [`${groupId}:${VIEWER}`]: GroupRole.VIEWER,
    [`${otherGroupId}:${OWNER}`]: GroupRole.OWNER,
  }
  const transactions = new MemoryTransactionRepository({
    accounts: new Map([
      [usdAccount, { groupId, currency: "USD" }],
      [eurAccount, { groupId, currency: "EUR" }],
      [thbAccount, { groupId, currency: "THB" }],
      [otherAccount, { groupId: otherGroupId, currency: "USD" }],
    ]),
    categories: new Map([
      [food, { groupId, kind: CategoryKind.EXPENSE, parentId: null }],
      [salary, { groupId, kind: CategoryKind.INCOME, parentId: null }],
      [otherFood, { groupId: otherGroupId, kind: CategoryKind.EXPENSE, parentId: null }],
    ]),
    timeZones: new Map(),
    rates,
  })
  const reads: string[] = []
  const counted = Object.assign(Object.create(transactions), {
    timeZoneOf: (group: string) => {
      reads.push(`zone`)
      return Promise.resolve(group === groupId ? zone : null)
    },
    firstDate: (group: string) => {
      reads.push(`first`)
      return transactions.firstDate(group)
    },
    ledgerDays: (...args: Parameters<typeof transactions.ledgerDays>) => {
      reads.push(`days ${args[2]}..${args[3]}`)
      return transactions.ledgerDays(...args)
    },
  }) as MemoryTransactionRepository
  const handler = createTransactionMonthWidgetHandler({
    transactions: counted,
    groups: { roleOf: (group, user) => Promise.resolve(roles[`${group}:${user}`] ?? null) },
    settings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
    now: () => now,
  })
  const add = (
    date: string,
    amount: number,
    {
      accountId = usdAccount,
      currency = "USD",
      categoryId = food,
      kind = TransactionKind.EXPENSE,
    } = {},
  ) =>
    transactions.create({
      groupId: accountId === otherAccount ? otherGroupId : groupId,
      id: uuidV7(),
      accountId,
      categoryId,
      kind,
      amount,
      currency,
      memo: "",
      date,
      allowance: null,
    }, OWNER)
  /** The overview asks with its own range and the device's zone; neither decides the month. */
  const read = (userId = OWNER): Promise<MonthWidgetResult> =>
    handler({
      data: {
        actor: { userId } as TransactionMonthWidgetQuery["data"]["actor"],
        groupId,
        from: "2026-01-01",
        to: "2026-01-31",
        timeZone: "America/New_York",
      },
    } as TransactionMonthWidgetQuery)
  return { reads, add, read }
}

describe(`"Spending so far" read`, () => {
  it("answers a household with no entries with zeros this month and no last month", async () => {
    const result = await household().read()

    expect(result.days).toHaveLength(8)
    expect(result.current.every((value) => value === 0)).toBe(true)
    expect(result.previous).toBeNull()
    expect(result.compare).toBeNull()
  })

  it("draws no last month for a household whose first entry is this month", async () => {
    const h = household()
    await h.add("2026-12-01", 1000)
    await h.add("2026-12-05", 500)

    const result = await h.read()

    expect(result.previous).toBeNull()
    expect(result.compare).toBeNull()
    expect(result.current).toEqual([1000, 1000, 1000, 1000, 1500, 1500, 1500, 1500])
  })

  it("compares this month with last month's running total on the same day", async () => {
    const h = household()
    await h.add("2026-11-02", 3000)
    await h.add("2026-11-20", 9000)
    await h.add("2026-12-03", 1000)
    await h.add("2026-12-08", 4000, { categoryId: salary, kind: TransactionKind.INCOME })

    const result = await h.read()

    expect(result.previousDays).toHaveLength(30)
    expect(result.previous?.at(-1)).toBe(12000)
    expect(result.current.at(-1)).toBe(1000)
    expect(result.compare).toEqual({ date: "2026-11-08", amount: 3000, wholeMonth: false })
  })

  it("draws last month as zeros for a household that started before it and spent nothing in it", async () => {
    const h = household()
    await h.add("2026-10-15", 3000)
    await h.add("2026-12-02", 1000)

    const result = await h.read()

    expect(result.previous).toHaveLength(30)
    expect(result.previous?.every((value) => value === 0)).toBe(true)
    expect(result.compare).toEqual({ date: "2026-11-08", amount: 0, wholeMonth: false })
  })

  it("names a currency with no rate and never counts it, as zero or at a rate of 1", async () => {
    const h = household()
    await h.add("2026-12-02", 1000)
    await h.add("2026-12-03", 50000, { accountId: thbAccount, currency: "THB" })

    const result = await h.read()

    expect(result.current.at(-1)).toBe(1000)
    expect(result.spendingLeftOut).toEqual(["THB"])
    expect(result.converted).toBe(false)
  })

  it("converts a foreign entry at its day's rate and names the newest rate date", async () => {
    const h = household()
    await h.add("2026-12-04", 1000, { accountId: eurAccount, currency: "EUR" })

    const result = await h.read()

    expect(result.current.at(-1)).toBe(1100)
    expect(result.converted).toBe(true)
    expect(result.spendingRateDate).toBe("2026-12-04")
  })

  it("cuts the month in the household's zone, not the device's: in Singapore it is already January", async () => {
    const h = household({ now: new Date("2026-12-31T17:00:00.000Z") })
    await h.add("2026-12-31", 700)

    const result = await h.read()

    expect(result.today).toBe("2027-01-01")
    expect(result.days).toEqual(["2027-01-01"])
    expect(result.previous?.at(-1)).toBe(700)
    expect(h.reads).toContain("days 2026-12-01..2027-01-01")
  })

  it("falls back to UTC for a household with no zone stored, as a new entry's date does", async () => {
    const h = household({ now: new Date("2026-12-31T17:00:00.000Z"), zone: null })

    const result = await h.read()

    expect(result.today).toBe("2026-12-31")
    expect(result.days).toHaveLength(31)
  })

  it("never counts another household's rows", async () => {
    const h = household()
    await h.add("2026-12-02", 1000)
    await h.add("2026-12-02", 99900, { accountId: otherAccount, categoryId: otherFood })

    expect((await h.read()).current.at(-1)).toBe(1000)
  })

  it("lets a viewer read, and tells a stranger the household does not exist before reading anything", async () => {
    const h = household()
    await h.add("2026-12-02", 1000)

    expect((await h.read(VIEWER)).current.at(-1)).toBe(1000)
    h.reads.length = 0
    const refusal = await h.read(STRANGER).then(() => null, (error) => error)

    expect(refusal).toMatchObject({ code: "GROUP_NOT_FOUND" })
    expect(h.reads).toEqual([])
  })
})

describe(`"Spending so far" operation`, () => {
  const operations = createTransactionOperations(
    {
      monthWidget: (query) => Promise.resolve(query.data as unknown as MonthWidgetResult),
    } as Parameters<typeof createTransactionOperations>[0],
  )
  const handle = (payload: unknown) =>
    operations[MONTH_WIDGET_OPERATION].handle(
      {
        actor: { userId: OWNER },
        payload,
      } as Parameters<(typeof operations)[string]["handle"]>[0],
    )
  const base = { groupId, from: "2026-11-09", to: "2026-12-08", timeZone: "Asia/Singapore" }

  it("passes on the overview's widget payload as every widget gets it", async () => {
    expect(await handle(base)).toMatchObject(base)
  })

  it("refuses an unknown zone and an extra field", async () => {
    for (const payload of [{ ...base, timeZone: "Mars/Olympus" }, { ...base, extra: 1 }]) {
      expect(await Promise.resolve(handle(payload)).then(() => null, (error) => error))
        .toMatchObject({ code: "INVALID_REQUEST" })
    }
  })
})

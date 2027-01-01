import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import {
  type EntryRateLookup,
  type Ledger,
  type LedgerCategory,
  type LedgerRow,
  summarizeLedger,
  summarizeLedgerMonths,
} from "@domain/transactions"
import { endOfMonth } from "@spy4x/time/date"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import {
  type ArchivedEnvelope,
  assertBudgetCategory,
  assertBudgetFits,
  assertCanReadBudgets,
  assertCanSetBudgetMethod,
  assertCanWriteBudgets,
  BUDGET_AMOUNT_MAX,
  BUDGET_WIDGET_IDS,
  BUDGET_WIDGETS,
  budgetAllowance,
  type BudgetAssignment,
  budgetAssignSamePayloadSchema,
  BudgetBand,
  budgetBand,
  BudgetBoundError,
  type BudgetCategory,
  budgetExportProblems,
  budgetLeft,
  type BudgetLimit,
  BudgetLimitSource,
  BudgetMethod,
  budgetMethodAt,
  budgetMethodExportProblems,
  budgetMethodSetPayloadSchema,
  type BudgetMonth,
  budgetMonth,
  budgetMonthPayloadSchema,
  budgetMovePayloadSchema,
  budgetMoveReferenceProblems,
  type BudgetMoveTotal,
  budgetReferenceProblems,
  type BudgetRow,
  budgetSetPayloadSchema,
  budgetStanding,
  budgetWidgetMonth,
  countedEnvelopes,
  ENVELOPE_RUN_MAX_MONTHS,
  envelopeMonth,
  envelopeRunStart,
  ownFigures,
  parseBudgetExportEntry,
  parseBudgetMethodExportEntry,
  parseBudgetMoveExportEntry,
  parseBudgetRequest,
  parseBudgetWidgetRequest,
  rowsInExpenseCategories,
} from "./+lib.ts"

const groupId = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"
const food = "019a5b0e-1af5-7f04-8ae4-b1ee5d114001"
const groceries = "019a5b0e-1af5-7f04-8ae4-b1ee5d114002"
const cafes = "019a5b0e-1af5-7f04-8ae4-b1ee5d114003"
const rent = "019a5b0e-1af5-7f04-8ae4-b1ee5d114004"
const salary = "019a5b0e-1af5-7f04-8ae4-b1ee5d114005"
const setPayload = {
  groupId,
  categoryId: food,
  month: "2026-11",
  amount: 50000,
  currency: "EUR",
  expectedVersion: null,
}

function codeOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (error) {
    return (error as { code?: string }).code
  }
  return undefined
}

function rate(base: string, quote: string, value: string, date: string): ExchangeRate {
  return { base, quote, rate: value, date, source: "test" }
}

/** The household's categories as the ledger sorts them: Food with two children, Rent and Salary. */
const LEDGER_CATEGORIES: LedgerCategory[] = [
  { id: food, kind: CategoryKind.EXPENSE, parentId: null },
  { id: groceries, kind: CategoryKind.EXPENSE, parentId: food },
  { id: cafes, kind: CategoryKind.EXPENSE, parentId: food },
  { id: rent, kind: CategoryKind.EXPENSE, parentId: null },
  { id: salary, kind: CategoryKind.INCOME, parentId: null },
]
const CATEGORIES: BudgetCategory[] = LEDGER_CATEGORIES
  .filter((category) => category.kind === CategoryKind.EXPENSE)
  .map(({ id, parentId }) => ({
    id,
    parentId,
    archived: false,
  }))
/** {@link CATEGORIES} with the given ones archived. */
const archiving = (...ids: string[]): BudgetCategory[] =>
  CATEGORIES.map((category) => ({ ...category, archived: ids.includes(category.id) }))

/**
 * The month's readers over `rows`, through the real ledger summary, and the rate lookups made.
 * Rates are keyed `BASE:QUOTE:DATE`; the ledger asks for the latest earlier day's, as Postgres
 * does, here only the exact day.
 */
function readers(rows: LedgerRow[], rates: Record<string, string> = {}) {
  const ledgerCalls: string[] = []
  const rateCalls: string[] = []
  const lookup: EntryRateLookup = (base, quote, date) => {
    rateCalls.push(`${base}:${quote}:${date}`)
    const value = rates[`${base}:${quote}:${date}`]
    return Promise.resolve(value === undefined ? null : rate(base, quote, value, date))
  }
  return {
    ledgerCalls,
    rateCalls,
    ledger: (currency: string): Promise<Ledger> => {
      ledgerCalls.push(currency)
      return summarizeLedger(rows, LEDGER_CATEGORIES, {
        currency,
        from: "2026-11-01",
        to: "2026-11-30",
      }, lookup)
    },
    rate: lookup,
  }
}

function november(limits: Record<string, BudgetLimit>, today = "2026-12-05") {
  return {
    month: "2026-11",
    from: "2026-11-01",
    to: "2026-11-30",
    today,
    baseCurrency: "EUR",
    categories: CATEGORIES,
    limits: new Map(Object.entries(limits)),
  }
}

const eur = (amount: number): BudgetLimit => ({ amount, currency: "EUR" })
const spent = (categoryId: string, amount: number, currency = "EUR", date = "2026-11-10") => ({
  categoryId,
  currency,
  date,
  amount: -amount,
})

describe("the band of a bar (R15)", () => {
  it("turns yellow at 80%, orange at 95%, stays orange at exactly 100% and turns red past it", () => {
    const bands = [79, 80, 94, 95, 100, 101].map((spending) => budgetBand(spending, 100))

    expect(bands).toEqual([
      { band: BudgetBand.GREEN, percent: 79 },
      { band: BudgetBand.YELLOW, percent: 80 },
      { band: BudgetBand.YELLOW, percent: 94 },
      { band: BudgetBand.ORANGE, percent: 95 },
      { band: BudgetBand.ORANGE, percent: 100 },
      { band: BudgetBand.RED, percent: 101 },
    ])
  })

  it("reads 100.01% as red though the whole percent says 100, and 79.99% as green", () => {
    expect(budgetBand(10001, 10000)).toEqual({ band: BudgetBand.RED, percent: 100 })
    expect(budgetBand(7999, 10000)).toEqual({ band: BudgetBand.GREEN, percent: 79 })
  })

  it("reports a whole percent rounded down, and refunds past the spending as 0%", () => {
    expect(budgetBand(41200, 50000)).toEqual({ band: BudgetBand.YELLOW, percent: 82 })
    expect(budgetBand(-500, 50000)).toEqual({ band: BudgetBand.GREEN, percent: 0 })
  })

  it("compares the largest safe amounts exactly, where one unit past the limit is red", () => {
    expect(budgetBand(BUDGET_AMOUNT_MAX, BUDGET_AMOUNT_MAX)).toEqual({
      band: BudgetBand.ORANGE,
      percent: 100,
    })
    expect(budgetBand(BUDGET_AMOUNT_MAX - 1, BUDGET_AMOUNT_MAX - 2)).toEqual({
      band: BudgetBand.RED,
      percent: 100,
    })
  })
})

describe("the budget.set payload", () => {
  it("takes a month's limit, a removal, and no currency for the base currency", () => {
    const { currency: _currency, ...noCurrency } = setPayload
    expect(parseBudgetRequest(budgetSetPayloadSchema, setPayload)).toEqual(setPayload)
    expect(parseBudgetRequest(budgetSetPayloadSchema, noCurrency)).toEqual(noCurrency)
    expect(
      parseBudgetRequest(budgetSetPayloadSchema, {
        ...noCurrency,
        amount: null,
        expectedVersion: 2,
      }),
    ).toMatchObject({ amount: null, expectedVersion: 2 })
  })

  it("refuses a month that is not YYYY-MM, a day, or year 0", () => {
    for (const month of ["2026-13", "2026-00", "2026-1", "2026-11-01", "0000-01", "Nov 2026"]) {
      expect(codeOf(() => parseBudgetRequest(budgetSetPayloadSchema, { ...setPayload, month })))
        .toBe("INVALID_REQUEST")
    }
  })

  it("refuses an amount of zero, below zero, fractional or past the safe range", () => {
    for (const amount of [0, -1, 12.5, BUDGET_AMOUNT_MAX + 2, "500"]) {
      expect(codeOf(() => parseBudgetRequest(budgetSetPayloadSchema, { ...setPayload, amount })))
        .toBe("INVALID_REQUEST")
    }
  })

  it("refuses a currency the money table does not know, and a currency with no amount", () => {
    const answers = [
      { ...setPayload, currency: "ABC" },
      { ...setPayload, currency: "BTC" },
      { ...setPayload, currency: "eur" },
      { ...setPayload, amount: null },
    ].map((payload) => codeOf(() => parseBudgetRequest(budgetSetPayloadSchema, payload)))

    expect(answers).toEqual(Array(4).fill("INVALID_REQUEST"))
  })

  it("refuses a missing or zero expected version, and every field the server sets", () => {
    const { expectedVersion: _version, ...noVersion } = setPayload
    for (
      const payload of [
        noVersion,
        { ...setPayload, expectedVersion: 0 },
        { ...setPayload, id: groupId },
        { ...setPayload, createdByUserId: 1 },
      ]
    ) {
      expect(codeOf(() => parseBudgetRequest(budgetSetPayloadSchema, payload)))
        .toBe("INVALID_REQUEST")
    }
  })

  it("takes a month read with or without a month, and refuses a day or a range", () => {
    expect(parseBudgetRequest(budgetMonthPayloadSchema, { groupId })).toEqual({ groupId })
    expect(parseBudgetRequest(budgetMonthPayloadSchema, { groupId, month: "2026-10" }))
      .toEqual({ groupId, month: "2026-10" })
    expect(
      codeOf(() => parseBudgetRequest(budgetMonthPayloadSchema, { groupId, month: "2026-10-01" })),
    )
      .toBe("INVALID_REQUEST")
    expect(codeOf(() =>
      parseBudgetRequest(budgetMonthPayloadSchema, {
        groupId,
        from: "2026-01-01",
        to: "2026-12-31",
      })
    )).toBe("INVALID_REQUEST")
  })
})

describe("who may set a budget, and on which category", () => {
  it("lets every member read, an editor and above write, and tells a stranger nothing (R16)", () => {
    expect(codeOf(() => assertCanReadBudgets(GroupRole.VIEWER))).toBeUndefined()
    expect(codeOf(() => assertCanWriteBudgets(GroupRole.EDITOR))).toBeUndefined()
    expect(codeOf(() => assertCanWriteBudgets(GroupRole.VIEWER))).toBe("ROLE_INSUFFICIENT")
    expect(codeOf(() => assertCanReadBudgets(null))).toBe("GROUP_NOT_FOUND")
    expect(codeOf(() => assertCanWriteBudgets(null))).toBe("GROUP_NOT_FOUND")
  })

  it("refuses an unknown category, an income category (R12), and a new amount on an archived one", () => {
    const expense = { kind: CategoryKind.EXPENSE, archived: false }
    expect(codeOf(() => assertBudgetCategory(null, 500))).toBe("CATEGORY_NOT_FOUND")
    expect(codeOf(() => assertBudgetCategory({ ...expense, kind: CategoryKind.INCOME }, 500)))
      .toBe("BUDGET_INCOME_CATEGORY")
    expect(codeOf(() => assertBudgetCategory({ ...expense, kind: CategoryKind.INCOME }, null)))
      .toBe("BUDGET_INCOME_CATEGORY")
    expect(codeOf(() => assertBudgetCategory({ ...expense, archived: true }, 500)))
      .toBe("CATEGORY_ARCHIVED")
    expect(codeOf(() => assertBudgetCategory({ ...expense, archived: true }, null)))
      .toBeUndefined()
    expect(codeOf(() => assertBudgetCategory(expense, 500))).toBeUndefined()
  })
})

describe("a month of bars", () => {
  it("fills both Food at 500 and its child Groceries at 300 with a 50 entry in Groceries (R13)", async () => {
    const month = await budgetMonth(
      november({ [food]: eur(50000), [groceries]: eur(30000) }),
      readers([spent(groceries, 5000)]),
    )

    expect(month.rows.slice(0, 2)).toEqual([
      {
        categoryId: food,
        parentId: null,
        limit: eur(50000),
        source: BudgetLimitSource.OWN,
        spending: 5000,
        currency: "EUR",
        band: BudgetBand.GREEN,
        percent: 10,
        leftOut: [],
        rateDate: null,
      },
      {
        categoryId: groceries,
        parentId: food,
        limit: eur(30000),
        source: BudgetLimitSource.OWN,
        spending: 5000,
        currency: "EUR",
        band: BudgetBand.GREEN,
        percent: 16,
        leftOut: [],
        rateDate: null,
        allowance: { amount: 50000, currency: "EUR", leftOut: [] },
      },
    ])
  })

  it("compares a parent without its own limit with its children's, 300 for Food (R13)", async () => {
    const month = await budgetMonth(
      november({ [groceries]: eur(30000) }),
      readers([spent(groceries, 5000), spent(food, 25000)]),
    )

    expect(month.rows[0]).toMatchObject({
      categoryId: food,
      limit: eur(30000),
      source: BudgetLimitSource.CHILDREN,
      spending: 30000,
      band: BudgetBand.ORANGE,
      percent: 100,
    })
  })

  it("lists every parent followed by its children, and a child of an unlisted parent on its own", async () => {
    const orphan = "019a5b0e-1af5-7f04-8ae4-b1ee5d114099"
    const month = await budgetMonth(
      {
        ...november({}),
        categories: [
          { id: rent, parentId: null, archived: false },
          { id: groceries, parentId: food, archived: false },
          { id: food, parentId: null, archived: false },
          { id: orphan, parentId: "019a5b0e-1af5-7f04-8ae4-b1ee5d114098", archived: false },
          { id: cafes, parentId: food, archived: false },
        ],
      },
      readers([]),
    )

    expect(month.rows.map((row) => row.categoryId)).toEqual([rent, food, groceries, cafes, orphan])
  })

  it("leaves unbudgeted children out of the parent bar and daily budget message", async () => {
    const input = november({ [groceries]: eur(40000) })
    const r = readers([spent(groceries, 30000), spent(cafes, 20000)])
    const month = await budgetMonth(input, r)

    expect(await budgetLeft(month, r.rate, input.today)).toEqual({ amount: 10000 })
    expect(month.rows[0]).toMatchObject({ categoryId: food, spending: 30000, percent: 75 })
  })

  it("still gives the daily budget when only income lacks a rate", async () => {
    const input = november({ [rent]: eur(40000) })
    const r = readers([
      spent(rent, 30000),
      { categoryId: salary, amount: 9000, currency: "JPY", date: "2026-11-10" },
    ])
    const month = await budgetMonth(input, r)

    expect(await budgetLeft(month, r.rate, input.today)).toEqual({ amount: 10000 })
  })

  it("leaves an archived child out of a parent whose limit comes from its children, limit and spending alike", async () => {
    const month = await budgetMonth(
      {
        ...november({ [groceries]: eur(30000), [cafes]: eur(20000) }),
        categories: archiving(cafes),
      },
      readers([spent(groceries, 5000), spent(cafes, 4000), spent(food, 1000)]),
    )

    expect(month.rows.map((row) => row.categoryId)).toEqual([food, groceries, rent])
    expect(month.rows[0]).toMatchObject({
      categoryId: food,
      limit: eur(30000),
      source: BudgetLimitSource.CHILDREN,
      spending: 6000,
      percent: 20,
    })
  })

  it("keeps an archived child's spending in a parent with its own limit", async () => {
    const month = await budgetMonth(
      {
        ...november({ [food]: eur(50000), [groceries]: eur(30000) }),
        categories: archiving(cafes),
      },
      readers([spent(groceries, 5000), spent(cafes, 4000), spent(food, 1000)]),
    )

    expect(month.rows[0]).toMatchObject({
      categoryId: food,
      limit: eur(50000),
      source: BudgetLimitSource.OWN,
      spending: 10000,
    })
  })

  it("keeps an archived child's spending in a parent with no limit, and never takes its limit", async () => {
    const month = await budgetMonth(
      { ...november({ [cafes]: eur(20000) }), categories: archiving(cafes) },
      readers([spent(groceries, 5000), spent(cafes, 4000), spent(food, 1000)]),
    )

    expect(month.rows[0]).toMatchObject({
      categoryId: food,
      limit: null,
      source: null,
      spending: 10000,
    })
  })

  it("draws a live child of an archived parent on its own, with its own spending", async () => {
    const month = await budgetMonth(
      { ...november({ [groceries]: eur(30000) }), categories: archiving(food) },
      readers([spent(groceries, 5000), spent(cafes, 4000), spent(food, 1000)]),
    )

    expect(month.rows.map((row) => row.categoryId)).toEqual([groceries, cafes, rent])
    expect(month.rows[0]).toMatchObject({ parentId: food, spending: 5000, percent: 16 })
  })

  it("counts the month's expenses less its refunds, and shows a bar with no limit in the base currency (R15)", async () => {
    const month = await budgetMonth(
      november({ [groceries]: eur(10000) }),
      readers([
        spent(groceries, 9000),
        { categoryId: groceries, currency: "EUR", date: "2026-11-12", amount: 1500 },
        spent(rent, 80000),
      ]),
    )

    expect(month.rows.find((row) => row.categoryId === groceries)).toMatchObject({
      spending: 7500,
      band: BudgetBand.GREEN,
      percent: 75,
    })
    expect(month.rows.find((row) => row.categoryId === rent)).toEqual({
      categoryId: rent,
      parentId: null,
      limit: null,
      source: null,
      spending: 80000,
      currency: "EUR",
      band: null,
      percent: null,
      leftOut: [],
      rateDate: null,
    })
  })

  it("shows spending in the limit's currency, each entry at its date's rate, and reads each currency's ledger once", async () => {
    const r = readers(
      [spent(rent, 50000, "EUR", "2026-11-03"), spent(cafes, 10000, "EUR", "2026-11-20")],
      { "EUR:USD:2026-11-03": "1.1", "EUR:USD:2026-11-20": "1.2" },
    )
    const month = await budgetMonth(
      november({ [rent]: { amount: 100000, currency: "USD" }, [cafes]: eur(20000) }),
      r,
    )

    expect(month.rows.find((row) => row.categoryId === rent)).toMatchObject({
      currency: "USD",
      spending: 55000,
      percent: 55,
    })
    expect(month.rows.find((row) => row.categoryId === cafes)).toMatchObject({
      currency: "EUR",
      spending: 10000,
    })
    expect(r.ledgerCalls.sort()).toEqual(["EUR", "USD"])
  })

  it("sums children's limits in mixed currencies in the base currency at the month's last day, and names a rateless one (R13, R8)", async () => {
    const r = readers([spent(groceries, 6000)], { "USD:EUR:2026-11-30": "0.9" })
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "EUR" },
        [rent]: eur(1),
      }),
      r,
    )
    const withJpy = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "JPY" },
      }),
      readers([spent(groceries, 6000)], { "USD:EUR:2026-11-30": "0.9" }),
    )

    expect(month.rows[0]).toMatchObject({
      categoryId: food,
      limit: eur(14000),
      source: BudgetLimitSource.CHILDREN,
      spending: 6000,
      leftOut: [],
    })
    expect(r.rateCalls).toContain("USD:EUR:2026-11-30")
    expect(withJpy.rows[0]).toMatchObject({ limit: eur(9000), leftOut: ["JPY"] })
  })

  it("converts children's limits at today's rate while the month runs", async () => {
    const r = readers([], { "USD:EUR:2026-11-14": "0.9" })
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "EUR" },
      }, "2026-11-14"),
      r,
    )

    expect(r.rateCalls).toEqual(["USD:EUR:2026-11-14"])
    expect(month.rows[0].limit).toEqual(eur(14000))
  })

  it("keeps children's limits in their one shared currency, without a rate", async () => {
    const r = readers([])
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "USD" },
      }),
      r,
    )

    expect(month.rows[0].limit).toEqual({ amount: 15000, currency: "USD" })
    expect(r.rateCalls).toEqual([])
  })

  it("draws no bar for a parent whose every child limit lacks a rate, and names it", async () => {
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "JPY" },
      }),
      readers([]),
    )

    expect(month.rows[0]).toMatchObject({
      limit: null,
      source: BudgetLimitSource.CHILDREN,
      band: null,
      leftOut: ["JPY", "USD"],
    })
  })

  it("names a spending currency with no rate, never counting it as zero (R8)", async () => {
    const input = november({ [rent]: eur(100000) })
    const r = readers([spent(rent, 50000), spent(rent, 9000, "JPY")])
    const month = await budgetMonth(input, r)

    expect(await budgetLeft(month, r.rate, input.today)).toEqual({ skip: "leftOut" })

    expect(month.rows.find((row) => row.categoryId === rent)).toMatchObject({
      spending: 50000,
      leftOut: ["JPY"],
    })
  })

  it("shows no spending and no band when the month's sum is past the safe range", async () => {
    const month = await budgetMonth(
      november({ [rent]: eur(100000) }),
      readers([
        spent(rent, BUDGET_AMOUNT_MAX),
        spent(rent, BUDGET_AMOUNT_MAX, "EUR", "2026-11-11"),
      ]),
    )

    expect(month.rows.find((row) => row.categoryId === rent)).toMatchObject({
      spending: null,
      band: null,
      percent: null,
    })
  })
})

describe("the rate date of a month of bars", () => {
  /** `r` with every limit rate it answers dated `date`, as a lookup of the latest earlier day. */
  const ratesDated = (r: ReturnType<typeof readers>, date: string) => ({
    ...r,
    rate: async (base: string, quote: string, day: string) => {
      const found = await r.rate(base, quote, day)
      return found && { ...found, date }
    },
  })
  const row = (month: BudgetMonth, id: string) => month.rows.find((row) => row.categoryId === id)

  it("is null on a row and a month when spending and limits are in one currency", async () => {
    const month = await budgetMonth(
      november({ [rent]: eur(100000), [groceries]: eur(30000) }),
      readers([spent(rent, 50000), spent(groceries, 5000)]),
    )

    expect(month.rows.map((row) => row.rateDate)).toEqual([null, null, null, null])
    expect(month.rateDate).toBeNull()
  })

  it("is the ledger's spending rate date on a row whose spending was converted", async () => {
    const month = await budgetMonth(
      november({ [rent]: { amount: 100000, currency: "USD" }, [cafes]: eur(20000) }),
      readers(
        [spent(rent, 50000, "EUR", "2026-11-03"), spent(rent, 10000, "EUR", "2026-11-20")],
        { "EUR:USD:2026-11-03": "1.1", "EUR:USD:2026-11-20": "1.2" },
      ),
    )

    expect(row(month, rent)).toMatchObject({ spending: 67000, rateDate: "2026-11-20" })
    expect(row(month, cafes)?.rateDate).toBeNull()
  })

  it("is null from a parent's limit summed from children in one shared currency", async () => {
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "USD" },
      }),
      readers([spent(groceries, 6000, "USD")]),
    )

    expect(row(month, food)).toMatchObject({ limit: { amount: 15000, currency: "USD" } })
    expect(row(month, food)?.rateDate).toBeNull()
  })

  it("is the date of the newest rate a parent's limit from mixed-currency children used", async () => {
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "EUR" },
      }),
      ratesDated(readers([spent(groceries, 6000)], { "USD:EUR:2026-11-30": "0.9" }), "2026-11-28"),
    )

    expect(row(month, food)).toMatchObject({ limit: eur(14000), rateDate: "2026-11-28" })
  })

  it("takes no date from a child limit with no rate, and still names its currency", async () => {
    const month = await budgetMonth(
      november({
        [groceries]: { amount: 10000, currency: "JPY" },
        [cafes]: { amount: 5000, currency: "EUR" },
      }),
      readers([spent(cafes, 1000)]),
    )

    expect(row(month, food)).toMatchObject({ limit: eur(5000), leftOut: ["JPY"], rateDate: null })
  })

  it("is the newer of the converted spending's date and the derived limit's", async () => {
    const limits = november({
      [groceries]: { amount: 10000, currency: "USD" },
      [cafes]: { amount: 5000, currency: "EUR" },
    })
    const rates = { "USD:EUR:2026-11-30": "0.9", "USD:EUR:2026-11-10": "0.9" }
    const rows = [spent(groceries, 6000, "USD", "2026-11-10")]

    const olderLimitRate = await budgetMonth(limits, ratesDated(readers(rows, rates), "2026-11-05"))
    const newerLimitRate = await budgetMonth(limits, readers(rows, rates))

    expect(row(olderLimitRate, food)).toMatchObject({ spending: 5400, rateDate: "2026-11-10" })
    expect(row(newerLimitRate, food)?.rateDate).toBe("2026-11-30")
  })

  it("is null on a row and the month when the converted spending is too large", async () => {
    const r = readers([spent(rent, 50000, "EUR", "2026-11-20")], { "EUR:USD:2026-11-20": "1.1" })
    // The real ledger, marked too large, keeps its converted entry and its spending rate date.
    const tooLarge = {
      ...r,
      ledger: async (c: string) => ({ ...await r.ledger(c), tooLarge: true }),
    }

    const month = await budgetMonth(
      november({ [rent]: { amount: 100000, currency: "USD" } }),
      tooLarge,
    )

    expect((await r.ledger("USD")).categories).toContainEqual(
      expect.objectContaining({ categoryId: rent, converted: true }),
    )
    expect(row(month, rent)).toMatchObject({ spending: null, rateDate: null })
    expect(month.rateDate).toBeNull()
  })

  it("is the newest of its rows' dates on the month", async () => {
    const month = await budgetMonth(
      november({
        [rent]: { amount: 100000, currency: "USD" },
        [groceries]: { amount: 10000, currency: "USD" },
        [cafes]: { amount: 5000, currency: "EUR" },
      }),
      ratesDated(
        readers([spent(rent, 50000, "EUR", "2026-11-20")], {
          "EUR:USD:2026-11-20": "1.1",
          "USD:EUR:2026-11-30": "0.9",
        }),
        "2026-11-28",
      ),
    )

    expect(row(month, rent)?.rateDate).toBe("2026-11-20")
    expect(row(month, food)?.rateDate).toBe("2026-11-28")
    expect(month.rateDate).toBe("2026-11-28")
  })
})

describe("the budget.method.set and budget.move payloads", () => {
  const move = {
    id: "019a5b0e-1af5-7f04-8ae4-b1ee5d119001",
    groupId,
    month: "2026-11",
    fromCategoryId: rent,
    toCategoryId: food,
    amount: 1000,
  }

  it("takes either method with or without a version, and refuses another method or a month", () => {
    for (const method of [BudgetMethod.LIMITS, BudgetMethod.ENVELOPES]) {
      expect(
        parseBudgetRequest(budgetMethodSetPayloadSchema, { groupId, method, expectedVersion: 2 }),
      ).toEqual({ groupId, method, expectedVersion: 2 })
    }
    for (
      const payload of [
        { groupId, method: 3, expectedVersion: null },
        { groupId, method: BudgetMethod.ENVELOPES, expectedVersion: null, month: "2026-11" },
        { groupId, method: BudgetMethod.ENVELOPES },
      ]
    ) {
      expect(codeOf(() => parseBudgetRequest(budgetMethodSetPayloadSchema, payload))).toBe(
        "INVALID_REQUEST",
      )
    }
  })

  it("takes a move, and refuses one into the envelope it comes from", () => {
    expect(parseBudgetRequest(budgetMovePayloadSchema, move)).toEqual(move)
    let refusal: unknown
    try {
      parseBudgetRequest(budgetMovePayloadSchema, { ...move, toCategoryId: rent })
    } catch (error) {
      refusal = error
    }
    expect(refusal).toMatchObject({
      code: "INVALID_REQUEST",
      fields: { toCategoryId: { code: "same" } },
    })
  })

  it("refuses a move of zero, a fraction, past the safe range, or with an id that is no UUID", () => {
    for (
      const payload of [
        { ...move, amount: 0 },
        { ...move, amount: 0.5 },
        { ...move, amount: BUDGET_AMOUNT_MAX + 1 },
        { ...move, id: "move-1" },
        { ...move, currency: "EUR" },
      ]
    ) {
      expect(codeOf(() => parseBudgetRequest(budgetMovePayloadSchema, payload))).toBe(
        "INVALID_REQUEST",
      )
    }
  })
})

describe("the budget.assign.same payload", () => {
  it("takes a household and a month", () => {
    const payload = { groupId, month: "2026-12" }
    expect(parseBudgetRequest(budgetAssignSamePayloadSchema, payload)).toEqual(payload)
  })

  it("refuses an extra field, no month or a month that is not one", () => {
    for (
      const payload of [
        { groupId, month: "2026-12", categoryId: food },
        { groupId },
        { groupId, month: "2026-13" },
        { groupId, month: "2026-12-01" },
      ]
    ) {
      expect(codeOf(() => parseBudgetRequest(budgetAssignSamePayloadSchema, payload))).toBe(
        "INVALID_REQUEST",
      )
    }
  })
})

describe("who may switch the budgeting method", () => {
  it("lets an admin or the owner switch it, refuses an editor and a viewer, and tells a stranger nothing", () => {
    expect(codeOf(() => assertCanSetBudgetMethod(GroupRole.OWNER))).toBeUndefined()
    expect(codeOf(() => assertCanSetBudgetMethod(GroupRole.ADMIN))).toBeUndefined()
    expect(codeOf(() => assertCanSetBudgetMethod(GroupRole.EDITOR))).toBe("ROLE_INSUFFICIENT")
    expect(codeOf(() => assertCanSetBudgetMethod(GroupRole.VIEWER))).toBe("ROLE_INSUFFICIENT")
    expect(codeOf(() => assertCanSetBudgetMethod(null))).toBe("GROUP_NOT_FOUND")
  })
})

describe("a month's budgeting method", () => {
  const rows = [
    { month: "2026-11", method: BudgetMethod.ENVELOPES },
    { month: "2027-02", method: BudgetMethod.LIMITS },
    { month: "2027-05", method: BudgetMethod.ENVELOPES },
    { month: "2027-07", method: BudgetMethod.ENVELOPES },
  ]

  it("is monthly limits before the first switch, and the latest switch at or before a month after it", () => {
    expect(budgetMethodAt([], "2026-11")).toBe(BudgetMethod.LIMITS)
    expect(budgetMethodAt(rows, "2026-10")).toBe(BudgetMethod.LIMITS)
    expect(budgetMethodAt(rows, "2026-11")).toBe(BudgetMethod.ENVELOPES)
    expect(budgetMethodAt(rows, "2027-01")).toBe(BudgetMethod.ENVELOPES)
    expect(budgetMethodAt(rows, "2027-03")).toBe(BudgetMethod.LIMITS)
    expect(budgetMethodAt(rows, "2027-06")).toBe(BudgetMethod.ENVELOPES)
  })

  it("starts an envelope run at the switch after a month of limits, and keeps a second envelope row in it", () => {
    expect(envelopeRunStart(rows, "2026-10")).toBeNull()
    expect(envelopeRunStart(rows, "2027-01")).toBe("2026-11")
    expect(envelopeRunStart(rows, "2027-03")).toBeNull()
    expect(envelopeRunStart(rows, "2027-06")).toBe("2027-05")
    expect(envelopeRunStart([...rows].reverse(), "2027-09")).toBe("2027-05")
  })

  it("never walks back more than the cap", () => {
    const start = [{ month: "2020-01", method: BudgetMethod.ENVELOPES }]
    expect(ENVELOPE_RUN_MAX_MONTHS).toBe(60)
    expect(envelopeRunStart(start, "2024-12")).toBe("2020-01")
    expect(envelopeRunStart(start, "2025-01")).toBe("2020-02")
  })
})

describe("a month of envelopes", () => {
  const earned = (amount: number, date = "2026-11-01") => ({
    categoryId: salary,
    currency: "EUR",
    date,
    amount,
  })
  const assigned = (
    categoryId: string,
    amount: number,
    month = "2026-11",
    currency = "EUR",
  ): BudgetAssignment => ({ month, categoryId, amount, currency })
  const moved = (
    categoryId: string,
    movedIn: number,
    movedOut: number,
    month = "2026-11",
    currency = "EUR",
  ): BudgetMoveTotal => ({ month, categoryId, currency, movedIn, movedOut })

  /**
   * The last month of a run from `from` to `to` over `rows`, through the real ledger summary in
   * EUR. Each month converts at its last day's rate; rates are keyed `BASE:QUOTE:DATE`, and a
   * whole rate stands for one published on an earlier day than the one asked.
   */
  async function run(input: {
    from?: string
    to?: string
    rows?: LedgerRow[]
    assignments?: BudgetAssignment[]
    moves?: BudgetMoveTotal[]
    rates?: Record<string, string | ExchangeRate>
    categories?: BudgetCategory[]
  }) {
    const lookup: EntryRateLookup = (base, quote, date) => {
      const value = input.rates?.[`${base}:${quote}:${date}`]
      if (value === undefined) return Promise.resolve(null)
      return Promise.resolve(typeof value === "string" ? rate(base, quote, value, date) : value)
    }
    const from = input.from ?? "2026-11"
    const ledgers = await summarizeLedgerMonths(input.rows ?? [], LEDGER_CATEGORIES, {
      currency: "EUR",
      from: `${from}-01`,
      to: endOfMonth(`${input.to ?? from}-01`),
    }, lookup)
    return await envelopeMonth({
      baseCurrency: "EUR",
      categories: input.categories ?? CATEGORIES,
      months: ledgers.map((ledger) => ({
        month: ledger.from.slice(0, 7),
        ledger,
        rateDate: ledger.to,
      })),
      assignments: input.assignments ?? [],
      moves: input.moves ?? [],
    }, lookup)
  }

  it("rolls what an envelope left into the next month, and assigns each month only its own row", async () => {
    const december = await run({
      to: "2026-12",
      rows: [spent(rent, 20000), spent(rent, 10000, "EUR", "2026-12-03")],
      assignments: [assigned(rent, 50000)],
    })

    expect(december.envelopes.get(rent)).toEqual({
      assigned: 0,
      movedIn: 0,
      movedOut: 0,
      spent: 10000,
      available: 20000,
    })
  })

  it("shows an overspent envelope below zero, starts it at zero next month and takes the excess from ready to assign", async () => {
    const input = {
      rows: [earned(100000), spent(rent, 35000)],
      assignments: [assigned(rent, 30000), assigned(rent, 10000, "2026-12")],
    }

    const november = await run(input)
    const december = await run({ ...input, to: "2026-12" })

    expect(november.envelopes.get(rent)).toMatchObject({ available: -5000 })
    expect(november.readyToAssign).toBe(70000)
    expect(december.envelopes.get(rent)).toMatchObject({ assigned: 10000, available: 10000 })
    // 70000 carried, no income, 10000 assigned, 5000 overspent in November.
    expect(december.readyToAssign).toBe(55000)
  })

  it("moves money between envelopes without changing ready to assign", async () => {
    const month = await run({
      rows: [earned(100000)],
      assignments: [assigned(rent, 30000)],
      moves: [moved(rent, 0, 10000), moved(cafes, 10000, 0)],
    })

    expect(month.envelopes.get(rent)).toMatchObject({ movedOut: 10000, available: 20000 })
    expect(month.envelopes.get(cafes)).toMatchObject({ movedIn: 10000, available: 10000 })
    expect(month.readyToAssign).toBe(70000)
  })

  it("converts assignments and moves at the month's rate, entries at their day's, and names a currency with no rate (R8)", async () => {
    const month = await run({
      rows: [earned(10000), spent(rent, 4000, "USD", "2026-11-10")],
      assignments: [
        assigned(rent, 10000, "2026-11", "USD"),
        assigned(cafes, 1000, "2026-11", "JPY"),
      ],
      moves: [moved(rent, 2000, 0, "2026-11", "USD")],
      rates: { "USD:EUR:2026-11-30": "0.5", "USD:EUR:2026-11-10": "0.75" },
    })

    // Assigned 100 USD at 0.5 and moved in 20 USD at 0.5; spent 40 USD at 0.75.
    expect(month.envelopes.get(rent)).toEqual({
      assigned: 5000,
      movedIn: 1000,
      movedOut: 0,
      spent: 3000,
      available: 3000,
    })
    expect(month.envelopes.get(cafes)).toMatchObject({ assigned: 0, available: 0 })
    expect(month.readyToAssign).toBe(5000)
    expect(month.leftOut).toEqual(["JPY"])
  })

  it("keeps an income with no rate out of the currencies the envelopes' money lacks", async () => {
    const jpy = { currency: "JPY", date: "2026-11-10" }
    const incomeOnly = await run({
      rows: [{ ...earned(9000), ...jpy }, spent(rent, 30000)],
      assignments: [assigned(rent, 40000)],
    })

    expect(incomeOnly.envelopes.get(rent)).toMatchObject({ available: 10000 })
    expect(incomeOnly).toMatchObject({ leftOut: ["JPY"], availableLeftOut: [] })

    const lacking = [
      await run({ rows: [spent(rent, 9000, "JPY")] }),
      await run({ assignments: [assigned(rent, 9000, "2026-11", "JPY")] }),
      await run({ moves: [moved(rent, 9000, 0, "2026-11", "JPY")] }),
    ]
    expect(lacking.map((month) => month.availableLeftOut)).toEqual([["JPY"], ["JPY"], ["JPY"]])
  })

  it("rolls a parent's own envelope up with its children's, each with its own balance (R13)", async () => {
    const month = await run({
      rows: [spent(groceries, 6000), spent(food, 1000)],
      assignments: [assigned(food, 10000), assigned(groceries, 5000), assigned(cafes, 2000)],
    })

    expect(month.envelopes.get(groceries)).toMatchObject({ spent: 6000, available: -1000 })
    expect(month.envelopes.get(food)).toEqual({
      assigned: 17000,
      movedIn: 0,
      movedOut: 0,
      spent: 7000,
      available: 10000,
    })
  })

  it("carries each child's balance on its own, so a parent's overspent child starts the next month at zero", async () => {
    const december = await run({
      to: "2026-12",
      rows: [spent(groceries, 6000)],
      assignments: [assigned(food, 10000), assigned(groceries, 5000)],
    })

    expect(december.envelopes.get(groceries)).toMatchObject({ available: 0 })
    expect(december.envelopes.get(food)).toMatchObject({ available: 10000 })
    expect(december.readyToAssign).toBe(-16000)
  })

  /** A month as the page gets it: a row per live category, archived ones apart. */
  const shown = (month: Awaited<ReturnType<typeof run>>, archived: string[] = []): BudgetMonth => ({
    month: "2026-12",
    from: "2026-12-01",
    to: "2026-12-31",
    baseCurrency: "EUR",
    method: BudgetMethod.ENVELOPES,
    methodVersion: 1,
    rateDate: null,
    rows: CATEGORIES.filter(({ id }) => !archived.includes(id)).map(({ id, parentId }) => ({
      categoryId: id,
      parentId,
      envelope: month.envelopes.get(id),
    } as BudgetRow)),
    archivedEnvelopes: month.archived,
  })

  it("gives a parent's own figures back from its family's, over archived, carried and converted ones", async () => {
    const december = await run({
      to: "2026-12",
      categories: archiving(cafes),
      rows: [
        spent(food, 1000),
        spent(groceries, 6000),
        spent(food, 9500, "EUR", "2026-12-03"),
        spent(groceries, 333, "USD", "2026-12-03"),
      ],
      assignments: [assigned(food, 10000), assigned(groceries, 5000), assigned(cafes, 2000)],
      moves: [moved(groceries, 3001, 0, "2026-12", "USD")],
      rates: { "USD:EUR:2026-12-03": "0.5", "USD:EUR:2026-12-31": "0.7" },
    })
    const leaf = (id: string) => december.envelopes.get(id)!.available!

    // Food keeps 9000 from November and spends 9500: 500 over, whatever its family holds.
    expect(leaf(food)).toBe(-500 + leaf(groceries) + 2000)
    expect(leaf(food)).toBeGreaterThan(0)
    const own = ownFigures(shown(december, [cafes]), "available")
    expect(Object.fromEntries(own)).toEqual({
      [food]: -500,
      [groceries]: leaf(groceries),
      [cafes]: 2000,
      [rent]: 0,
    })
  })

  it("has no own figure where one is past the safe range, and 0 for a row with no envelope", () => {
    const figures = (available: number | null) => ({
      assigned: 0,
      movedIn: 0,
      movedOut: 0,
      spent: 0,
      available,
    })
    const ownFood = (family: number, child: number | null) =>
      ownFigures({
        ...shown({ envelopes: new Map(), archived: [] } as never),
        rows: [
          { categoryId: food, parentId: null, envelope: figures(family) } as BudgetRow,
          { categoryId: groceries, parentId: food, envelope: figures(child) } as BudgetRow,
          { categoryId: cafes, parentId: food } as BudgetRow,
        ],
      }, "available")

    expect(ownFood(5000, -1000).get(food)).toBe(6000)
    expect(ownFood(5000, -1000).get(cafes)).toBe(0)
    expect(ownFood(5000, null).get(food)).toBe(null)
    expect(ownFood(Number.MAX_SAFE_INTEGER, -2).get(food)).toBe(null)
  })

  it("reads every month as before when a category with a positive balance is archived (#212)", async () => {
    const input = {
      rows: [earned(100000), spent(rent, 10000), spent(groceries, 2000, "EUR", "2026-12-05")],
      assignments: [assigned(rent, 30000), assigned(groceries, 5000), assigned(food, 1000)],
    }
    const months = ["2026-11", "2026-12"]
    const before = await Promise.all(months.map((to) => run({ ...input, to })))
    const after = await Promise.all(
      months.map((to) => run({ ...input, to, categories: archiving(rent, groceries) })),
    )

    for (const [index, month] of after.entries()) {
      expect(month.readyToAssign).toBe(before[index].readyToAssign)
      expect(month.envelopes).toEqual(before[index].envelopes)
    }
    expect(after[1].readyToAssign).toBe(64000)
    // Rent still holds 200 and Groceries 30, and Food's envelope still counts Groceries'.
    expect(after[1].archived).toEqual([
      { categoryId: groceries, parentId: food, envelope: before[1].envelopes.get(groceries) },
      { categoryId: rent, parentId: null, envelope: before[1].envelopes.get(rent) },
    ])
    expect(after[1].envelopes.get(food)).toMatchObject({ spent: 2000, available: 4000 })
    expect(before[1].archived).toEqual([])
  })

  it("leaves out an archived envelope whose every figure is zero", async () => {
    const input = {
      rows: [spent(rent, 10000)],
      assignments: [assigned(rent, 10000)],
      categories: archiving(rent, cafes),
    }

    const november = await run(input)
    const december = await run({ ...input, to: "2026-12" })

    expect(november.archived.map((held) => held.categoryId)).toEqual([rent])
    expect(december.archived).toEqual([])
  })

  it("names an archived envelope's parent only when that parent is listed", async () => {
    const spending = { rows: [spent(groceries, 1000), spent(rent, 1000)] }
    const listed = await run({ ...spending, categories: archiving(groceries, rent) })
    const orphan = await run({
      ...spending,
      categories: archiving(groceries).filter((category) => category.id !== food),
    })

    expect(listed.archived.map(({ categoryId, parentId }) => [categoryId, parentId])).toEqual([
      [groceries, food],
      [rent, null],
    ])
    expect(orphan.archived.map(({ categoryId, parentId }) => [categoryId, parentId])).toEqual([
      [groceries, null],
    ])
  })

  it("makes every figure null when a sum in the run is past the safe range", async () => {
    const month = await run({
      rows: [spent(rent, BUDGET_AMOUNT_MAX), spent(rent, BUDGET_AMOUNT_MAX, "EUR", "2026-11-11")],
      assignments: [assigned(rent, 1000)],
    })

    expect(month.envelopes.get(rent)).toEqual({
      assigned: null,
      movedIn: null,
      movedOut: null,
      spent: null,
      available: null,
    })
    expect(month.readyToAssign).toBeNull()
  })

  describe("its rate date (#525)", () => {
    /** A USD rate asked for `date`, published on `published`. */
    const usd = (date: string, published = date) => ({
      [`USD:EUR:${date}`]: rate("USD", "EUR", "0.5", published),
    })

    it("is null when every figure of the run is in the main currency", async () => {
      const month = await run({
        rows: [earned(10000)],
        assignments: [assigned(rent, 5000)],
        moves: [moved(rent, 100, 0)],
      })

      expect(month.rateDate).toBeNull()
    })

    it("is the date of the rate that converted income", async () => {
      const month = await run({
        rows: [{ ...earned(10000, "2026-11-12"), currency: "USD" }],
        rates: usd("2026-11-12"),
      })

      expect(month.rateDate).toBe("2026-11-12")
    })

    it("is the date of the rate that converted spending, with nothing else converted", async () => {
      const month = await run({
        rows: [spent(rent, 4000, "USD", "2026-11-10")],
        rates: usd("2026-11-10"),
      })

      expect(month.rateDate).toBe("2026-11-10")
    })

    it("is the date of the rate an assignment used, which may be older than the day asked", async () => {
      const month = await run({
        assignments: [assigned(rent, 10000, "2026-11", "USD")],
        rates: usd("2026-11-30", "2026-11-27"),
      })

      expect(month.rateDate).toBe("2026-11-27")
    })

    it("is the date of the rate a move used", async () => {
      const month = await run({
        moves: [moved(rent, 2000, 0, "2026-11", "USD")],
        rates: usd("2026-11-30", "2026-11-28"),
      })

      expect(month.rateDate).toBe("2026-11-28")
    })

    it("is null when the one foreign assignment had no rate and was left out", async () => {
      const month = await run({
        assignments: [assigned(rent, 10000, "2026-11", "JPY")],
        rates: usd("2026-11-30"),
      })

      expect(month.rateDate).toBeNull()
      expect(month.leftOut).toEqual(["JPY"])
    })

    it("counts every month of the run and is the newest date among them", async () => {
      const november = {
        to: "2026-12",
        assignments: [assigned(rent, 10000, "2026-11", "USD")],
        rates: { ...usd("2026-11-30"), ...usd("2026-12-03") },
      }

      const onlyNovember = await run(november)
      const both = await run({ ...november, rows: [spent(rent, 4000, "USD", "2026-12-03")] })

      expect(onlyNovember.rateDate).toBe("2026-11-30")
      expect(both.rateDate).toBe("2026-12-03")
    })
  })
})

describe("budgets in a household's export file", () => {
  const stamps = { createdAt: "2026-11-05T10:00:00.000Z", updatedAt: "2026-11-05T10:00:00.000Z" }
  const budget = {
    id: "019a5b0e-1af5-7f04-8ae4-b1ee5d115001",
    categoryId: food,
    month: "2026-11",
    amount: 40000,
    currency: "EUR",
    ...stamps,
  }
  const move = {
    id: "019a5b0e-1af5-7f04-8ae4-b1ee5d115002",
    month: "2026-11",
    fromCategoryId: food,
    toCategoryId: groceries,
    amount: 2500,
    currency: "EUR",
    createdAt: stamps.createdAt,
  }
  const kinds: Record<string, CategoryKind> = {
    [food]: CategoryKind.EXPENSE,
    [groceries]: CategoryKind.EXPENSE,
    [rent]: CategoryKind.INCOME,
  }
  const inFile = (fileId: string) => kinds[fileId] ? { kind: kinds[fileId] } : null

  it("reads a limit and a removed limit with their dates", () => {
    expect(parseBudgetExportEntry(budget)).toEqual({
      ...budget,
      createdAt: new Date(stamps.createdAt),
      updatedAt: new Date(stamps.updatedAt),
    })
    expect(parseBudgetExportEntry({ ...budget, amount: null, currency: null })).toMatchObject({
      amount: null,
      currency: null,
    })
  })

  it("refuses an amount without a currency, a currency without an amount, a zero amount, an unknown field and a month that does not exist", () => {
    expect(() => parseBudgetExportEntry({ ...budget, currency: null })).toThrow(
      "the currency must be there exactly when the amount is",
    )
    expect(() => parseBudgetExportEntry({ ...budget, amount: null })).toThrow(
      "the currency must be there exactly when the amount is",
    )
    expect(() => parseBudgetExportEntry({ ...budget, amount: 0 })).toThrow("the amount")
    expect(() => parseBudgetExportEntry({ ...budget, version: 2 })).toThrow("does not have")
    expect(() => parseBudgetExportEntry({ ...budget, month: "2026-13" })).toThrow("the month")
  })

  it("reads a method row and refuses a method it does not know", () => {
    const method = { id: budget.id, month: "2026-11", method: BudgetMethod.ENVELOPES, ...stamps }
    expect(parseBudgetMethodExportEntry(method)).toMatchObject({ method: BudgetMethod.ENVELOPES })
    expect(() => parseBudgetMethodExportEntry({ ...method, method: 3 })).toThrow("the method")
  })

  it("reads an envelope move and refuses one into the envelope it comes from", () => {
    expect(parseBudgetMoveExportEntry(move)).toMatchObject({
      amount: 2500,
      toCategoryId: groceries,
    })
    expect(() => parseBudgetMoveExportEntry({ ...move, toCategoryId: food })).toThrow(
      "into the envelope it comes from",
    )
  })

  it("names a second budget row for one category and month, and a second method row for one month", () => {
    const later = { ...budget, month: "2026-12" }
    expect(budgetExportProblems([budget, later, budget, { ...budget, categoryId: groceries }]))
      .toEqual([{
        index: 2,
        problem: "another budget in the file has the same category and month",
        issue: { code: "duplicate", field: "month" },
      }])
    expect(budgetMethodExportProblems([{ month: "2026-11" }, { month: "2026-11" }]))
      .toMatchObject([{ index: 1, issue: { code: "duplicate", field: "month" } }])
  })

  it("names a budget whose category the file lacks, and not one whose category is an income category", () => {
    const missing = "019a5b0e-1af5-7f04-8ae4-b1ee5d119999"
    expect(
      budgetReferenceProblems(
        [budget, { categoryId: missing }, { categoryId: rent }],
        inFile,
      ).map(({ index, issue }) => ({ index, issue })),
    ).toEqual([{ index: 1, issue: { code: "notFound", field: "categoryId" } }])
  })

  it("keeps only the rows whose every category is an expense category", () => {
    const toIncome = { ...move, toCategoryId: rent }
    const fromIncome = { ...move, fromCategoryId: rent }
    expect(
      rowsInExpenseCategories(
        [move, toIncome, fromIncome],
        (row) => [row.fromCategoryId, row.toCategoryId],
        inFile,
      ),
    ).toEqual([move])
    expect(
      rowsInExpenseCategories(
        [budget, { ...budget, categoryId: rent }],
        (row) => [row.categoryId],
        inFile,
      ),
    ).toEqual([budget])
  })

  it("names an envelope move whose from or to category the file lacks", () => {
    const missing = "019a5b0e-1af5-7f04-8ae4-b1ee5d119999"
    expect(
      budgetMoveReferenceProblems(
        [move, { ...move, fromCategoryId: missing }, { ...move, toCategoryId: missing }],
        inFile,
      ).map(({ index, issue }) => ({ index, issue })),
    ).toEqual([
      { index: 1, issue: { code: "notFound", field: "fromCategoryId" } },
      { index: 2, issue: { code: "notFound", field: "toCategoryId" } },
    ])
  })
})

describe("the budgets widget on the overview", () => {
  it("is one full-width members-only widget under a stable id, seen by every member", () => {
    expect(BUDGET_WIDGETS.map((widget) => widget.id)).toEqual(["budgets.month"])
    expect(BUDGET_WIDGET_IDS.month).toBe("budgets.month")
    const [widget] = BUDGET_WIDGETS
    expect(widget.size).toBe("full")
    expect(widget.operatorView).toBe("never")
    expect(widget.operation).toBe("budget.widget.month")
    expect(
      [GroupRole.VIEWER, GroupRole.EDITOR, GroupRole.ADMIN, GroupRole.OWNER].map(widget.canView),
    )
      .toEqual([true, true, true, true])
  })
})

describe("the month the budgets widget shows", () => {
  const NOV_16 = new Date("2026-11-16T05:00:00.000Z")
  it("is the month of a range's last day when that day has passed", () => {
    expect(budgetWidgetMonth("2026-10-31", NOV_16, "UTC")).toBe("2026-10")
    expect(budgetWidgetMonth("2025-02-28", NOV_16, "UTC")).toBe("2025-02")
  })

  it("is this month for this year, or any range that ends later, never a future month", () => {
    expect(budgetWidgetMonth("2026-12-31", NOV_16, "UTC")).toBe("2026-11")
    expect(budgetWidgetMonth("2027-03-01", NOV_16, "UTC")).toBe("2026-11")
    expect(budgetWidgetMonth("2026-11-16", NOV_16, "UTC")).toBe("2026-11")
  })

  it("counts the month in the household's zone: past midnight on the 1st there, it is the new month", () => {
    // 17:30 UTC on 30 November is 00:30 on 1 December in Ho Chi Minh City.
    const now = new Date("2026-11-30T17:30:00.000Z")
    expect(budgetWidgetMonth("2026-12-31", now, "Asia/Ho_Chi_Minh")).toBe("2026-12")
    expect(budgetWidgetMonth("2026-12-31", now, "UTC")).toBe("2026-11")
  })
})

describe("the budgets widget payload", () => {
  const payload = { groupId, from: "2026-01-01", to: "2026-12-31", timeZone: "Asia/Singapore" }
  it("takes the overview's range of up to a year", () => {
    expect(parseBudgetWidgetRequest(payload)).toEqual(payload)
  })

  it("refuses a range that runs backwards, is past a year, is no date, an unknown zone or an extra field", () => {
    const refused = [
      { ...payload, from: "2026-12-31", to: "2026-01-01" },
      { ...payload, from: "2025-01-01", to: "2026-12-31" },
      { ...payload, to: "2026-02-30" },
      { ...payload, timeZone: "Mars/Olympus" },
      { ...payload, month: "2026-11" },
      { ...payload, groupId: "x" },
    ]
    expect(refused.map((value) => codeOf(() => parseBudgetWidgetRequest(value))))
      .toEqual(Array(refused.length).fill("INVALID_REQUEST"))
  })
})

describe("how a month's budgets stand", () => {
  const limitRow = (
    categoryId: string,
    spending: number | null,
    limit: number,
    extra: Partial<BudgetRow> = {},
  ): BudgetRow => {
    const banded = spending === null ? null : budgetBand(spending, limit)
    return {
      categoryId,
      parentId: null,
      limit: { amount: limit, currency: "USD" },
      source: BudgetLimitSource.OWN,
      spending,
      currency: "USD",
      band: banded?.band ?? null,
      percent: banded?.percent ?? null,
      leftOut: [],
      rateDate: null,
      ...extra,
    }
  }
  const month = (rows: BudgetRow[], extra: Partial<BudgetMonth> = {}): BudgetMonth => ({
    month: "2026-11",
    from: "2026-11-01",
    to: "2026-11-30",
    baseCurrency: "USD",
    rows,
    method: BudgetMethod.LIMITS,
    methodVersion: null,
    rateDate: null,
    ...extra,
  })

  it("counts every own limit as on track while none is past it, at exactly 100% too", () => {
    const standing = budgetStanding(month([limitRow(food, 100, 500), limitRow(rent, 500, 500)]))
    expect(standing).toEqual({ total: 2, onTrack: 2, over: [], leftOut: [], tooLarge: false })
  })

  it("names one over budget by how far past its limit it is", () => {
    const standing = budgetStanding(month([limitRow(food, 580, 500), limitRow(rent, 100, 500)]))
    expect(standing.onTrack).toBe(1)
    expect(standing.over).toEqual([{ categoryId: food, amount: 80, currency: "USD" }])
  })

  it("puts the most over first, by amount when every over one shares a currency", () => {
    const standing = budgetStanding(
      month([limitRow(food, 520, 500), limitRow(rent, 1300, 1000), limitRow(cafes, 90, 50)]),
    )
    expect(standing.total).toBe(3)
    expect(standing.onTrack).toBe(0)
    expect(standing.over.map((item) => [item.categoryId, item.amount])).toEqual([
      [rent, 300],
      [cafes, 40],
      [food, 20],
    ])
  })

  it("puts the most over first by share of its limit when the over ones are in different currencies", () => {
    const vnd = { limit: { amount: 1_000_000, currency: "VND" }, currency: "VND" }
    const standing = budgetStanding(
      month([limitRow(rent, 1_100_000, 1_000_000, vnd), limitRow(food, 600, 500)]),
    )
    // 120% of its limit before 110%, though 100,000 VND is the larger number.
    expect(standing.over.map((item) => item.categoryId)).toEqual([food, rent])
  })

  it("leaves out rows with no limit, and a parent whose limit is its children's sum", () => {
    const standing = budgetStanding(month([
      limitRow(food, 900, 800, { source: BudgetLimitSource.CHILDREN }),
      limitRow(groceries, 900, 800, { parentId: food }),
      { ...limitRow(rent, 50, 1), limit: null, source: null, band: null, percent: null },
    ]))
    expect(standing.total).toBe(1)
    expect(standing.over.map((item) => item.categoryId)).toEqual([groceries])
  })

  it("counts a parent past its children's sum as over when none of its children is over", () => {
    // Groceries has 300, 200 was spent on it and 200 on Food itself: Food holds 400 of 300.
    const standing = budgetStanding(month([
      limitRow(food, 400, 300, { source: BudgetLimitSource.CHILDREN }),
      limitRow(groceries, 200, 300, { parentId: food }),
    ]))
    expect(standing).toMatchObject({ total: 2, onTrack: 1 })
    expect(standing.over).toEqual([{ categoryId: food, amount: 100, currency: "USD" }])
  })

  it("names the currency a parent's summed limit left out once that parent is counted", () => {
    const standing = budgetStanding(month([
      limitRow(food, 400, 300, { source: BudgetLimitSource.CHILDREN, leftOut: ["THB"] }),
    ]))
    expect(standing.leftOut).toEqual(["THB"])
  })

  it("names the currencies a counted budget left out, and says when a figure was too large", () => {
    expect(budgetStanding(month([limitRow(food, 100, 500, { leftOut: ["THB", "EUR"] })])).leftOut)
      .toEqual(["EUR", "THB"])
    expect(budgetStanding(month([limitRow(food, null, 500)])).tooLarge).toBe(true)
  })

  it("counts nothing in a month with no budgets", () => {
    expect(budgetStanding(month([]))).toEqual({
      total: 0,
      onTrack: 0,
      over: [],
      leftOut: [],
      tooLarge: false,
    })
  })

  const envelope = (available: number | null, assigned = 0, movedIn = 0, movedOut = 0) => ({
    assigned,
    movedIn,
    movedOut,
    spent: 0,
    available,
  })
  const row = (
    categoryId: string,
    env: BudgetRow["envelope"],
    parentId: string | null = null,
  ) => ({
    ...limitRow(categoryId, 0, 1),
    limit: null,
    source: null,
    band: null,
    percent: null,
    parentId,
    envelope: env,
  })
  const gifts = "019a5b0e-1af5-7f04-8ae4-b1ee5d114006"
  /** An envelope month of `rows` with `archived` as its archived envelopes. */
  const envelopes = (rows: BudgetRow[], archived: ArchivedEnvelope[]): BudgetMonth =>
    month(rows, { method: BudgetMethod.ENVELOPES, archivedEnvelopes: archived })

  it("counts top-level envelopes that hold or moved money, over when below zero, the most over first", () => {
    const standing = budgetStanding(month([
      row(food, envelope(-30, 100)),
      row(groceries, envelope(-130, 0), food),
      row(rent, envelope(-200)),
      row(cafes, envelope(0)),
      row("019a5b0e-1af5-7f04-8ae4-b1ee5d114005", envelope(0, 0, 50, 50)),
    ], { method: BudgetMethod.ENVELOPES, envelopeLeftOut: ["THB"] }))
    // Groceries is in Food's envelope; Cafes holds nothing; the fifth moved money in and out.
    expect(standing.total).toBe(3)
    expect(standing.onTrack).toBe(1)
    expect(standing.over).toEqual([
      { categoryId: rent, amount: 200, currency: "USD" },
      { categoryId: food, amount: 30, currency: "USD" },
    ])
    expect(standing.leftOut).toEqual(["THB"])
    expect(
      budgetStanding(month([row(food, envelope(null, 5))], {
        method: BudgetMethod.ENVELOPES,
      })).tooLarge,
    ).toBe(true)
  })

  it("lists the counted envelopes: top-level ones that are not idle, live first, then archived", () => {
    const counted = countedEnvelopes(envelopes([
      row(food, envelope(-30, 100)),
      row(groceries, envelope(-130, 0), food),
      row(rent, envelope(0)),
      row(cafes, { ...envelope(0), spent: 40 }),
    ], [
      { categoryId: gifts, parentId: null, envelope: envelope(30, 30) },
      { categoryId: "019a5b0e-1af5-7f04-8ae4-b1ee5d114007", parentId: food, envelope: envelope(5) },
    ]))
    // Groceries and the archived child are in Food's envelope; Rent holds nothing.
    expect(counted.map((held) => held.categoryId)).toEqual([food, cafes, gifts])
  })

  it("counts an envelope whose carryover was spent down to zero as on track (#619)", () => {
    // Carried 40 in: nothing assigned or moved, 40 spent, 0 left.
    const standing = budgetStanding(month([row(food, { ...envelope(0), spent: 40 })], {
      method: BudgetMethod.ENVELOPES,
    }))
    expect(standing).toMatchObject({ total: 1, onTrack: 1, over: [] })
  })

  it("counts an archived top-level envelope that is overspent, so archiving hides nothing (#478)", () => {
    const standing = budgetStanding(envelopes([row(food, envelope(50, 100))], [
      { categoryId: gifts, parentId: null, envelope: envelope(-10, 20) },
    ]))
    expect(standing.total).toBe(2)
    expect(standing.onTrack).toBe(1)
    expect(standing.over).toEqual([{ categoryId: gifts, amount: 10, currency: "USD" }])
  })

  it("counts an archived top-level envelope with money left as on track", () => {
    const standing = budgetStanding(envelopes([], [
      { categoryId: gifts, parentId: null, envelope: envelope(30, 30) },
    ]))
    expect(standing).toMatchObject({ total: 1, onTrack: 1, over: [] })
  })

  it("leaves out an archived top-level envelope whose every figure is zero", () => {
    const standing = budgetStanding(envelopes([], [
      { categoryId: gifts, parentId: null, envelope: envelope(0) },
    ]))
    expect(standing.total).toBe(0)
  })

  it("says a figure is too large when an archived top-level envelope's balance is past the safe range", () => {
    const standing = budgetStanding(envelopes([], [
      { categoryId: gifts, parentId: null, envelope: envelope(null, 5) },
    ]))
    expect(standing.tooLarge).toBe(true)
  })

  it("does not count an archived child of a live parent again, as the parent's envelope holds it", () => {
    const standing = budgetStanding(envelopes([row(food, envelope(-10, 100))], [
      { categoryId: groceries, parentId: food, envelope: envelope(-10, 0) },
    ]))
    expect(standing.total).toBe(1)
    expect(standing.over).toEqual([{ categoryId: food, amount: 10, currency: "USD" }])
  })

  it("counts only the archived parent when its child is archived too", () => {
    const standing = budgetStanding(envelopes([], [
      { categoryId: food, parentId: null, envelope: envelope(-40, 10) },
      { categoryId: groceries, parentId: food, envelope: envelope(-40, 0) },
    ]))
    expect(standing.total).toBe(1)
    expect(standing.over).toEqual([{ categoryId: food, amount: 40, currency: "USD" }])
  })

  it("does not count a live child of a counted archived parent on its own, as the parent's envelope holds it", () => {
    const standing = budgetStanding(envelopes([row(groceries, envelope(-25, 5), food)], [
      { categoryId: food, parentId: null, envelope: envelope(-25, 5) },
    ]))
    expect(standing.total).toBe(1)
    expect(standing.over).toEqual([{ categoryId: food, amount: 25, currency: "USD" }])
  })

  it("does not count an archived envelope saved before it had a parent, and does not throw", () => {
    const cached = { categoryId: gifts, envelope: envelope(-10, 5) } as ArchivedEnvelope
    const standing = budgetStanding(envelopes([row(food, envelope(50, 100))], [cached]))
    expect(standing).toMatchObject({ total: 1, onTrack: 1, over: [] })
    expect(
      budgetStanding(month([row(food, envelope(50, 100))], {
        method: BudgetMethod.ENVELOPES,
      })).total,
    ).toBe(1)
  })

  it("ignores archived envelopes under monthly limits", () => {
    const standing = budgetStanding(month([limitRow(food, 100, 500)], {
      archivedEnvelopes: [{ categoryId: gifts, parentId: null, envelope: envelope(-10, 5) }],
    }))
    expect(standing).toEqual({ total: 1, onTrack: 1, over: [], leftOut: [], tooLarge: false })
  })
})

describe("a subcategory's limit inside its parent's (R20)", () => {
  /** November's limits as `limitsAt` returns them, read on 5 December: rates of 30 November. */
  const family = (
    limits: Record<string, BudgetLimit>,
    categories: BudgetCategory[] = CATEGORIES,
  ) => ({ categories, limits: new Map(Object.entries(limits)), rateDate: "2026-11-30" })
  const usd = (amount: number): BudgetLimit => ({ amount, currency: "USD" })
  const RATES = { "USD:EUR:2026-11-30": "0.9" }
  /** The refusal `assertBudgetFits` throws, or `null` when it takes the limit. */
  async function refusal(
    categoryId: string,
    limit: BudgetLimit | null,
    limits: Record<string, BudgetLimit>,
    categories: BudgetCategory[] = CATEGORIES,
  ) {
    try {
      await assertBudgetFits(
        { categoryId, limit, ...family(limits, categories) },
        readers([], RATES).rate,
      )
      return null
    } catch (error) {
      if (!(error instanceof BudgetBoundError)) throw error
      return { code: error.code, bound: error.bound }
    }
  }

  it("leaves a child what its parent's own limit has after the other children's limits", async () => {
    const allowance = await budgetAllowance(
      cafes,
      family({ [food]: eur(30000), [groceries]: eur(20000), [cafes]: eur(5000) }),
      readers([]).rate,
    )

    expect(allowance).toEqual({ amount: 10000, currency: "EUR", leftOut: [] })
  })

  it("takes exactly the allowance and refuses one cent more, naming the allowance", async () => {
    const limits = { [food]: eur(30000), [groceries]: eur(20000) }

    expect(await refusal(cafes, eur(10000), limits)).toBeNull()
    expect(await refusal(cafes, eur(10001), limits)).toEqual({
      code: "BUDGET_OVER_PARENT",
      bound: { amount: 10000, currency: "EUR", leftOut: [] },
    })
  })

  it("puts no cap on a child whose parent has no limit of its own", async () => {
    const limits = { [groceries]: eur(20000) }

    expect(await budgetAllowance(cafes, family(limits), readers([]).rate)).toBeNull()
    expect(await refusal(cafes, eur(BUDGET_AMOUNT_MAX), limits)).toBeNull()
  })

  it("puts no cap on a child whose parent is archived, as the month shows it on its own", async () => {
    const limits = { [food]: eur(100), [groceries]: eur(20000) }

    expect(await refusal(cafes, eur(50000), limits, archiving(food))).toBeNull()
  })

  it("converts siblings and the asked amount to the parent's currency at the month's rate", async () => {
    const limits = { [food]: eur(30000), [groceries]: usd(20000) }

    expect(await budgetAllowance(cafes, family(limits), readers([], RATES).rate)).toEqual({
      amount: 12000,
      currency: "EUR",
      leftOut: [],
    })
    expect(await refusal(cafes, usd(13000), limits)).toBeNull()
    expect(await refusal(cafes, usd(14000), limits)).toMatchObject({
      code: "BUDGET_OVER_PARENT",
      bound: { amount: 12000, currency: "EUR" },
    })
  })

  it("leaves a sibling with no rate out of the sum and names its currency, never counting it as zero (R8)", async () => {
    const limits = { [food]: eur(30000), [groceries]: { amount: 5000, currency: "JPY" } }

    expect(await budgetAllowance(cafes, family(limits), readers([]).rate)).toEqual({
      amount: 30000,
      currency: "EUR",
      leftOut: ["JPY"],
    })
  })

  it("ignores an archived sibling's limit", async () => {
    const limits = { [food]: eur(30000), [groceries]: eur(20000) }

    expect(
      await budgetAllowance(cafes, family(limits, archiving(groceries)), readers([]).rate),
    ).toEqual({ amount: 30000, currency: "EUR", leftOut: [] })
  })

  it("leaves nothing, never less than nothing, when the siblings already use the parent's limit", async () => {
    const limits = { [food]: eur(10000), [groceries]: eur(20000) }

    expect(await budgetAllowance(cafes, family(limits), readers([]).rate)).toMatchObject({
      amount: 0,
    })
    expect(await refusal(cafes, eur(1), limits)).toMatchObject({ code: "BUDGET_OVER_PARENT" })
  })

  it("refuses a parent's own limit below its live children's limits, naming their sum", async () => {
    const limits = { [groceries]: eur(20000), [cafes]: usd(10000) }

    expect(await refusal(food, eur(29000), limits)).toBeNull()
    expect(await refusal(food, eur(28999), limits)).toEqual({
      code: "BUDGET_UNDER_CHILDREN",
      bound: { amount: 29000, currency: "EUR", leftOut: [] },
    })
    expect(await refusal(food, eur(1), limits, archiving(groceries))).toMatchObject({
      bound: { amount: 9000 },
    })
  })

  it("names a child's currency with no rate in the parent's floor, leaving it out", async () => {
    const limits = { [groceries]: eur(20000), [cafes]: { amount: 5000, currency: "JPY" } }

    expect(await refusal(food, eur(1), limits)).toEqual({
      code: "BUDGET_UNDER_CHILDREN",
      bound: { amount: 20000, currency: "EUR", leftOut: ["JPY"] },
    })
  })

  it("never refuses removing a limit, from a child or a parent", async () => {
    const limits = { [food]: eur(100), [groceries]: eur(20000), [cafes]: eur(9000) }

    expect(await refusal(cafes, null, limits)).toBeNull()
    expect(await refusal(food, null, limits)).toBeNull()
  })

  it("gives each child row of a month its allowance, and a parent or a free child none", async () => {
    const month = await budgetMonth(
      november({ [food]: eur(30000), [groceries]: eur(20000), [rent]: eur(1) }),
      readers([]),
    )
    const free = await budgetMonth(november({ [groceries]: eur(20000) }), readers([]))
    const allowanceOf = (read: BudgetMonth, id: string) =>
      read.rows.find((row) => row.categoryId === id)?.allowance

    expect(allowanceOf(month, cafes)).toEqual({ amount: 10000, currency: "EUR", leftOut: [] })
    expect(allowanceOf(month, groceries)).toEqual({ amount: 30000, currency: "EUR", leftOut: [] })
    expect(allowanceOf(month, food)).toBeUndefined()
    expect(allowanceOf(month, rent)).toBeUndefined()
    expect(allowanceOf(free, cafes)).toBeUndefined()
  })
})

describe("what is left to spend this month", () => {
  const row = (categoryId: string, limit: number | null, spending: number | null, extra = {}) =>
    ({
      categoryId,
      parentId: null,
      limit: limit === null ? null : { amount: limit, currency: "USD" },
      source: limit === null ? null : BudgetLimitSource.OWN,
      spending,
      currency: "USD",
      band: null,
      percent: null,
      leftOut: [],
      rateDate: null,
      ...extra,
    }) as BudgetRow
  const envelopeRow = (categoryId: string, available: number | null) =>
    row(categoryId, null, 0, {
      envelope: { assigned: 1, movedIn: 0, movedOut: 0, spent: 0, available },
    })
  const month = (rows: BudgetRow[], extra: Partial<BudgetMonth> = {}): BudgetMonth => ({
    month: "2026-12",
    from: "2026-12-01",
    to: "2026-12-31",
    baseCurrency: "USD",
    rows,
    method: BudgetMethod.LIMITS,
    methodVersion: null,
    rateDate: null,
    ...extra,
  })
  const envelopes = (rows: BudgetRow[], extra: Partial<BudgetMonth> = {}) =>
    month(rows, { method: BudgetMethod.ENVELOPES, ...extra })
  const today = "2026-12-05"
  const noRate: EntryRateLookup = () => Promise.resolve(null)
  const eurRate: EntryRateLookup = (base, quote, date) =>
    Promise.resolve(base === "EUR" && date === today ? rate(base, quote, "2", date) : null)

  it("says there is no budget under envelopes when none holds or moved money", async () => {
    const idle = { assigned: 0, movedIn: 0, movedOut: 0, spent: 0, available: 0 }
    expect(
      await budgetLeft(
        envelopes([row(food, null, 0, { envelope: idle }), row(rent, null, 0)]),
        noRate,
        today,
      ),
    ).toEqual({ skip: "none" })
  })

  it("sums what the counted envelopes have available, an overspent one taking from the rest", async () => {
    const left = await budgetLeft(
      envelopes([envelopeRow(food, 50), envelopeRow(rent, -20)]),
      noRate,
      today,
    )
    expect(left).toEqual({ amount: 30 })
  })

  it("skips an envelope month when an available figure is past the safe range", async () => {
    expect(await budgetLeft(envelopes([envelopeRow(food, null)]), noRate, today))
      .toEqual({ skip: "tooLarge" })
  })

  it("skips an envelope month that left a currency out for lack of a rate", async () => {
    const left = await budgetLeft(
      envelopes([envelopeRow(food, 50)], { envelopeLeftOut: ["THB"] }),
      noRate,
      today,
    )
    expect(left).toEqual({ skip: "leftOut" })
  })

  it("counts an envelope month whose only missing rate is an income's, as the overview does", async () => {
    const read = envelopes([envelopeRow(food, 50)], {
      envelopeLeftOut: ["THB"],
      availableLeftOut: [],
    })
    expect(await budgetLeft(read, noRate, today)).toEqual({ amount: 50 })
    expect(budgetStanding(read).leftOut).toEqual([])
  })

  it("says there is no budget under limits when no row has a limit", async () => {
    expect(await budgetLeft(month([row(food, null, 40)]), noRate, today))
      .toEqual({ skip: "none" })
  })

  it("sums limit less spending of the rows with a limit, an overspent one taking from the rest", async () => {
    const left = await budgetLeft(
      month([row(food, 100, 30), row(rent, 500, 520), row(cafes, null, 9)]),
      noRate,
      today,
    )
    expect(left).toEqual({ amount: 50 })
  })

  it("counts a parent that has a limit, not its children again", async () => {
    const left = await budgetLeft(
      month([row(food, 100, 30), row(groceries, 60, 20, { parentId: food })]),
      noRate,
      today,
    )
    expect(left).toEqual({ amount: 70 })
  })

  it("counts the children of a parent that has no limit, each on its own", async () => {
    const left = await budgetLeft(
      month([
        row(food, null, 50),
        row(groceries, 60, 20, { parentId: food }),
        row(cafes, 40, 30, { parentId: food }),
      ]),
      noRate,
      today,
    )
    expect(left).toEqual({ amount: 50 })
  })

  it("converts a limit in another currency at today's rate", async () => {
    const eur = { limit: { amount: 100, currency: "EUR" }, currency: "EUR" }
    const left = await budgetLeft(
      month([row(food, 100, 30, eur), row(rent, 10, 0)]),
      eurRate,
      today,
    )
    // 70 EUR left is 140 USD, and 10 USD more.
    expect(left).toEqual({ amount: 150 })
  })

  it("skips a limit in another currency that has no rate", async () => {
    const eur = { limit: { amount: 100, currency: "EUR" }, currency: "EUR" }
    expect(await budgetLeft(month([row(food, 100, 30, eur)]), noRate, today))
      .toEqual({ skip: "leftOut" })
  })

  it("skips a month where a counted spending is past the safe range", async () => {
    expect(await budgetLeft(month([row(food, 100, null)]), noRate, today))
      .toEqual({ skip: "tooLarge" })
  })

  it("skips a month where a counted row left a currency out", async () => {
    expect(await budgetLeft(month([row(food, 100, 30, { leftOut: ["THB"] })]), noRate, today))
      .toEqual({ skip: "leftOut" })
  })

  it("skips a sum past the safe range, in either direction", async () => {
    const big = Number.MAX_SAFE_INTEGER
    expect(await budgetLeft(month([row(food, big, 0), row(rent, 5, 0)]), noRate, today))
      .toEqual({ skip: "tooLarge" })
    expect(await budgetLeft(month([row(food, 0, big), row(rent, 0, 5)]), noRate, today))
      .toEqual({ skip: "tooLarge" })
  })

  it("answers an amount of 0 when exactly everything is spent", async () => {
    expect(await budgetLeft(month([row(food, 100, 100)]), noRate, today)).toEqual({ amount: 0 })
  })
})

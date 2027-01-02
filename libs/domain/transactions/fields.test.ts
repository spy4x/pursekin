import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { assertEntryReferences, deriveAmounts, entryChange, entryDefaults } from "./fields.ts"
import { TransactionError } from "./errors.ts"
import { TransactionKind } from "./transaction.ts"
import { accountId, asyncCodeOf, codeOf, fields, lookupFrom } from "./test-helpers.ts"

describe("what an entry points at (R12, R17)", () => {
  const account = { currency: "USD" }
  const expenseCategory = { kind: CategoryKind.EXPENSE }
  const incomeCategory = { kind: CategoryKind.INCOME }

  it("answers an account or a category outside the household as not found", () => {
    expect(
      codeOf(() =>
        assertEntryReferences(TransactionKind.EXPENSE, { account: null, category: expenseCategory })
      ),
    ).toBe("ACCOUNT_NOT_FOUND")
    expect(
      codeOf(() => assertEntryReferences(TransactionKind.EXPENSE, { account, category: null })),
    )
      .toBe("CATEGORY_NOT_FOUND")
  })

  it("refuses an expense in an income category", () => {
    expect(
      codeOf(() =>
        assertEntryReferences(TransactionKind.EXPENSE, { account, category: incomeCategory })
      ),
    ).toBe("CATEGORY_KIND_MISMATCH")
  })

  it("takes an income in an income category, and in an expense category as a refund", () => {
    for (const category of [incomeCategory, expenseCategory]) {
      expect(() => assertEntryReferences(TransactionKind.INCOME, { account, category })).not
        .toThrow()
    }
    expect(() =>
      assertEntryReferences(TransactionKind.EXPENSE, { account, category: expenseCategory })
    ).not.toThrow()
  })
})

describe("the amounts the server stores (R4, R5, R6)", () => {
  const noRates = lookupFrom({})

  it("makes an expense negative and an income positive, whatever the request held (R5)", async () => {
    expect(await deriveAmounts(fields(), "USD", null, noRates)).toEqual({
      accountAmount: -1000,
      amount: -1000,
      converted: false,
    })
    expect(
      await deriveAmounts(fields({ kind: TransactionKind.INCOME }), "USD", null, noRates),
    ).toEqual({ accountAmount: 1000, amount: 1000, converted: false })
  })

  it("refuses a different account amount in the account's own currency", async () => {
    expect(await asyncCodeOf(deriveAmounts(fields({ accountAmount: 999 }), "USD", null, noRates)))
      .toBe("INVALID_REQUEST")
    expect(await deriveAmounts(fields({ accountAmount: 1000 }), "USD", null, noRates))
      .toEqual({ accountAmount: -1000, amount: -1000, converted: false })
  })

  it("keeps both amounts as stated for a manual rate and asks no rate (R4)", async () => {
    const lookup = lookupFrom({})

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, accountAmount: 3321 }),
        "USD",
        null,
        lookup,
      ),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: false })
    expect(lookup.calls).toEqual([])
  })

  it("converts a missing account amount at the rate of the entry's date and marks it (R6)", async () => {
    // 5000 JPY at 0.0066423 USD each is 33.2115 USD, 3321 cents rounded.
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(fields({ currency: "JPY", amount: 5000 }), "USD", null, lookup),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: true })
    expect(lookup.calls).toEqual(["JPY:USD:2026-11-05"])
  })

  it("answers NO_RATE when no rate reaches the entry's date, never a rate of 1 (R8)", async () => {
    expect(await asyncCodeOf(deriveAmounts(fields({ currency: "JPY" }), "USD", null, noRates)))
      .toBe("NO_RATE")
  })

  it("scales a coin by its own 8 decimals when it converts, both ways", async () => {
    // 0.5 BTC (50000000 units) at 60000 USD is 30000.00 USD; 12.34 USD at 0.00002 BTC is
    // 0.0002468 BTC, 24680 units. With 2 decimals for BTC both would be a million times off.
    const lookup = lookupFrom({ "BTC:USD:2026-11-05": "60000", "USD:BTC:2026-11-05": "0.00002" })

    expect(
      await deriveAmounts(fields({ currency: "BTC", amount: 50_000_000 }), "USD", null, lookup),
    ).toEqual({ accountAmount: -3_000_000, amount: -50_000_000, converted: true })
    expect(await deriveAmounts(fields({ amount: 1234 }), "BTC", null, lookup)).toEqual({
      accountAmount: -24_680,
      amount: -1234,
      converted: true,
    })
  })

  it("answers NO_RATE for a coin with no price, and takes it at a manual rate", async () => {
    expect(await asyncCodeOf(deriveAmounts(fields({ currency: "BTC" }), "USD", null, noRates)))
      .toBe("NO_RATE")
    expect(
      await deriveAmounts(
        fields({ currency: "BTC", amount: 50_000_000, accountAmount: 3_000_000 }),
        "USD",
        null,
        noRates,
      ),
    ).toEqual({ accountAmount: -3_000_000, amount: -50_000_000, converted: false })
  })

  it("refuses a conversion that rounds to nothing or that no longer fits", async () => {
    await expect(
      deriveAmounts(
        fields({ currency: "JPY", amount: 1 }),
        "BHD",
        null,
        lookupFrom({ "JPY:BHD:2026-11-05": "0.0001" }),
      ),
    ).rejects.toThrow("rounds to zero")
    await expect(
      deriveAmounts(
        fields({ currency: "EUR", amount: Number.MAX_SAFE_INTEGER }),
        "USD",
        null,
        lookupFrom({ "EUR:USD:2026-11-05": "2" }),
      ),
    ).rejects.toThrow("too large")
  })

  it("keeps the stored account amount on an edit that leaves the money as it was (R4)", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, memo: "new memo" }),
        "USD",
        previous,
        lookup,
      ),
    ).toEqual({ accountAmount: -3300, amount: -5000, converted: false })
    expect(lookup.calls).toEqual([])
  })

  it("converts again when the edit changes the date or the amount", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({
      "JPY:USD:2026-11-04": "0.0066",
      "JPY:USD:2026-11-05": "0.0066423",
    })

    expect(
      (await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, date: "2026-11-04" }),
        "USD",
        previous,
        lookup,
      )).accountAmount,
    ).toBe(-3300)
    expect(
      await deriveAmounts(fields({ currency: "JPY", amount: 6000 }), "USD", previous, lookup),
    ).toEqual({ accountAmount: -3985, amount: -6000, converted: true })
    expect(lookup.calls).toEqual(["JPY:USD:2026-11-04", "JPY:USD:2026-11-05"])
  })

  it("converts at the entry's date when accountAmount is null on an unchanged manual-rate edit", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, accountAmount: null }),
        "USD",
        previous,
        lookup,
      ),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: true })
    expect(lookup.calls).toEqual(["JPY:USD:2026-11-05"])
  })

  it("keeps the stored converted amount when accountAmount is omitted on an unchanged edit", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3321,
      converted: true,
    }
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.009" })

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, memo: "edited" }),
        "USD",
        previous,
        lookup,
      ),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: true })
    expect(lookup.calls).toEqual([])
  })

  it("answers NO_RATE when accountAmount is null and no rate exists for the date", async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }

    const error = await deriveAmounts(
      fields({ currency: "JPY", amount: 5000, accountAmount: null }),
      "USD",
      previous,
      noRates,
    ).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(TransactionError)
    expect((error as TransactionError).code).toBe("NO_RATE")
    expect((error as TransactionError).fields).toEqual({ accountAmount: { code: "required" } })
  })

  it("uses the own amount when accountAmount is null in the account's currency", async () => {
    expect(
      await deriveAmounts(
        fields({ currency: "USD", amount: 1000, accountAmount: null }),
        "USD",
        null,
        noRates,
      ),
    ).toEqual({ accountAmount: -1000, amount: -1000, converted: false })
  })
})

describe(`the amounts of an entry the server may not convert (a token's)`, () => {
  it(`still converts a missing account amount when converting is not turned off`, async () => {
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(fields({ currency: `JPY`, amount: 5000 }), `USD`, null, lookup, true),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: true })
    expect(lookup.calls).toEqual([`JPY:USD:2026-11-05`])
  })

  it(`refuses a missing account amount in another currency without asking a rate`, async () => {
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    const error = await deriveAmounts(
      fields({ currency: `JPY`, amount: 5000 }),
      `USD`,
      null,
      lookup,
      false,
    ).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(TransactionError)
    expect((error as TransactionError).code).toBe(`INVALID_REQUEST`)
    expect((error as TransactionError).fields).toEqual({ accountAmount: { code: `required` } })
    expect(lookup.calls).toEqual([])
  })

  it(`keeps a stated account amount, or the amount in the account's currency`, async () => {
    const lookup = lookupFrom({})

    expect(
      await deriveAmounts(
        fields({ currency: `JPY`, amount: 5000, accountAmount: 3321 }),
        `USD`,
        null,
        lookup,
        false,
      ),
    ).toEqual({ accountAmount: -3321, amount: -5000, converted: false })
    expect(await deriveAmounts(fields(), `USD`, null, lookup, false))
      .toEqual({ accountAmount: -1000, amount: -1000, converted: false })
    expect(lookup.calls).toEqual([])
  })

  it(`keeps the stored manual amount on a token's memo edit with accountAmount omitted`, async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    expect(
      await deriveAmounts(
        fields({ currency: "JPY", amount: 5000, memo: "edited" }),
        "USD",
        previous,
        lookup,
        false,
      ),
    ).toEqual({ accountAmount: -3300, amount: -5000, converted: false })
    expect(lookup.calls).toEqual([])
  })

  it(`refuses null accountAmount when converting is off without asking a rate`, async () => {
    const previous = {
      accountId,
      amount: -5000,
      currency: "JPY",
      date: "2026-11-05",
      accountAmount: -3300,
      converted: false,
    }
    const lookup = lookupFrom({ "JPY:USD:2026-11-05": "0.0066423" })

    const error = await deriveAmounts(
      fields({ currency: "JPY", amount: 5000, accountAmount: null }),
      "USD",
      previous,
      lookup,
      false,
    ).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(TransactionError)
    expect((error as TransactionError).code).toBe("INVALID_REQUEST")
    expect((error as TransactionError).fields).toEqual({ accountAmount: { code: "required" } })
    expect(lookup.calls).toEqual([])
  })
})

describe("where a new entry starts", () => {
  const open = (id: string, isDefault = false) => ({ id, isDefault, archivedAt: null })
  const first = open("a")
  const main = open("b", true)
  const closed = { id: "c", isDefault: false, archivedAt: new Date("2026-11-01") }

  it("follows the person's last entry while its account is open", () => {
    const last = { accountId: "a", categoryId: "x" }

    expect(entryDefaults(last, [main, first])).toEqual({ last, account: first })
  })

  it("starts in the default account when the last entry's account is archived or gone", () => {
    for (const accountId of ["c", "z"]) {
      expect(entryDefaults({ accountId }, [first, main, closed])).toEqual({
        last: null,
        account: main,
      })
    }
  })

  it("starts in the default account, else the first open one, else none, with no last entry", () => {
    expect(entryDefaults(null, [first, main])).toEqual({ last: null, account: main })
    expect(entryDefaults(null, [closed, first])).toEqual({ last: null, account: first })
    expect(entryDefaults(null, [{ ...main, archivedAt: new Date() }, closed])).toEqual({
      last: null,
      account: null,
    })
  })
})

describe(`an entry form's change`, () => {
  const currencies: Record<string, string> = {
    euros: `EUR`,
    dollars: `USD`,
    pounds: `GBP`,
    yen: `JPY`,
  }
  const kinds: Record<string, CategoryKind> = {
    food: CategoryKind.EXPENSE,
    salary: CategoryKind.INCOME,
  }
  const references = {
    accountCurrency: (id: string) => currencies[id],
    categoryKind: (id: string) => kinds[id],
  }
  const income = {
    kind: TransactionKind.INCOME,
    accountId: `euros` as string | null,
    currency: `EUR` as string | null,
    accountAmount: null as number | null,
    categoryId: `salary` as string | null,
    amount: 10000 as number | null,
    memo: `Pay`,
  }
  const converted: typeof income = { ...income, currency: `USD`, accountAmount: 900 }

  const dollars = { ...income, accountId: `dollars`, currency: `USD` }
  const parts = [{ amount: 4000 }, { amount: 6000 }]

  for (const change of [{ currency: `JPY` }, { accountId: `yen` }]) {
    it(`keeps 100.00 USD as 100 JPY when changing the ${change.currency ? "currency" : "account"}`, () => {
      const changed = entryChange({ ...dollars, parts }, change, references)
      expect(changed.amount).toBe(100)
      expect(changed.parts).toEqual([{ amount: 40 }, { amount: 60 }])
      expect(changed.parts.reduce((sum, part) => sum + part.amount, 0)).toBe(changed.amount)
    })
  }

  it(`keeps yen in cents and cents in thousandths`, () => {
    const yen = { ...income, currency: `JPY`, amount: 5000 }
    expect(entryChange(yen, { currency: `USD` }, references).amount).toBe(500000)
    expect(entryChange({ ...dollars, amount: 1234 }, { currency: `BHD` }, references).amount).toBe(
      12340,
    )
  })

  it(`clears only amounts that would lose precision or overflow`, () => {
    const current = { ...dollars, amount: 10001, parts: [{ amount: 4001 }, { amount: 6000 }] }
    const changed = entryChange(current, { currency: `JPY` }, references)
    expect(changed.amount).toBeNull()
    expect(changed.parts.map((part) => part.amount)).toEqual([null, 60])
    expect(
      entryChange({ ...dollars, amount: Number.MAX_SAFE_INTEGER }, { currency: `BHD` }, references)
        .amount,
    ).toBeNull()
  })

  it(`clears hidden amounts when currency is removed and leaves empty fields alone`, () => {
    const cleared = entryChange({ ...income, parts }, { currency: null }, references)
    expect(cleared.amount).toBeNull()
    expect(cleared.parts).toEqual([{ amount: null }, { amount: null }])
    expect(entryChange(cleared, { currency: `JPY` }, references)).toEqual({
      ...cleared,
      currency: `JPY`,
    })
  })

  it(`keeps an override and takes supplied amounts in the new units`, () => {
    expect(entryChange(converted, { accountId: `yen` }, references).amount).toBe(10000)
    const next = { currency: `JPY`, amount: 100, parts: [{ amount: 40 }, { amount: 60 }] }
    expect(entryChange({ ...dollars, parts }, next, references)).toEqual({ ...dollars, ...next })
  })

  it(`keeps a category that fits the new kind`, () => {
    const current = { ...income, categoryId: `food` }
    expect(entryChange(current, { kind: TransactionKind.EXPENSE }, references).categoryId)
      .toBe(`food`)
  })

  it(`clears a category that does not fit the new kind`, () => {
    expect(entryChange(income, { kind: TransactionKind.EXPENSE }, references).categoryId).toBe(null)
  })

  it(`leaves no category, or one it does not know, as it was on a kind change`, () => {
    for (const categoryId of [null, `gone`]) {
      const current = { ...income, categoryId }
      expect(entryChange(current, { kind: TransactionKind.EXPENSE }, references).categoryId)
        .toBe(categoryId)
    }
  })

  it(`brings the new account's currency when the currency was the old account's`, () => {
    expect(entryChange(income, { accountId: `dollars` }, references).currency).toBe(`USD`)
    const none = { ...income, currency: null }
    expect(entryChange(none, { accountId: `dollars` }, references).currency).toBe(`USD`)
  })

  it(`keeps a currency the person picked over the old account's on an account change`, () => {
    const current = { ...income, currency: `GBP` }
    expect(entryChange(current, { accountId: `dollars` }, references).currency).toBe(`GBP`)
  })

  it(`takes the currency changed together with the account`, () => {
    expect(entryChange(income, { accountId: `dollars`, currency: `GBP` }, references).currency)
      .toBe(`GBP`)
  })

  it(`drops the account amount when the account changes`, () => {
    const changed = entryChange(converted, { accountId: `pounds` }, references)
    expect(changed).toMatchObject({ currency: `USD`, accountAmount: null })
  })

  it(`drops the account amount when the currency becomes the account's`, () => {
    expect(entryChange(converted, { currency: `EUR` }, references).accountAmount).toBe(null)
  })

  for (const change of [{ amount: 5000 }, { currency: `GBP` }]) {
    const field = change.amount ? `amount` : `currency`
    it(`drops the saved account amount when the ${field} changes, and restores it on the way back`, () => {
      const changed = entryChange(converted, change, references, converted)
      expect(changed).toMatchObject({ ...change, accountAmount: null })
      const back = { [field]: converted[field] }
      expect(entryChange(changed, back, references, converted)).toEqual(converted)
    })

    it(`keeps an account amount typed since opening when the ${field} changes`, () => {
      const typed = { ...converted, accountAmount: 450 }
      expect(entryChange(typed, change, references, converted).accountAmount).toBe(450)
      const together = { ...change, accountAmount: 900 }
      expect(entryChange(converted, together, references, converted).accountAmount).toBe(900)
    })

    it(`keeps the account amount typed on a new entry when the ${field} changes`, () => {
      expect(entryChange(converted, change, references).accountAmount).toBe(900)
    })
  }

  it(`restores the saved account amount only on the saved account and currency`, () => {
    const moved = { ...converted, amount: 5000, accountAmount: null }
    for (const other of [{ accountId: `pounds` }, { currency: `GBP` }]) {
      expect(
        entryChange({ ...moved, ...other }, { amount: 10000 }, references, converted)
          .accountAmount,
      ).toBe(null)
    }
  })

  it(`keeps the saved account amount, or its absence, when another field changes`, () => {
    expect(entryChange(converted, { memo: `Bonus` }, references, converted).accountAmount).toBe(900)
    const emptied = { ...converted, accountAmount: null }
    expect(entryChange(emptied, { memo: `Bonus` }, references, converted).accountAmount).toBe(null)
  })

  it(`drops the account amount when the currency is cleared`, () => {
    expect(entryChange(converted, { currency: null }, references).accountAmount).toBe(null)
  })

  it(`keeps the fields it does not normalize`, () => {
    expect(entryChange(income, { memo: `Bonus` }, references)).toEqual({ ...income, memo: `Bonus` })
  })
})

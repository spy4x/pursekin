import { fieldReason } from "@domain/imports"
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { GroupRole } from "@domain/groups"
import { POSITION_IMPORT_KIND, type PositionFields } from "@domain/positions"
import type { Result } from "@spy4x/platform/universal/result"
import { checkRows, type ImportReadContext, readRows } from "@server/imports/import-kind.ts"
import { POSITION_IMPORT_MAX_COLUMNS, positionImportKind } from "./position-import.ts"

const utf8 = (text: string) => new TextEncoder().encode(text)

/** What the flow hands a read; the positions kind reads only the bytes. */
const CONTEXT: ImportReadContext = {
  tx: null as unknown as ImportReadContext[`tx`],
  importId: `0199a000-0000-7000-8000-000000000001`,
  groupId: `0199a000-0000-7000-8000-000000000002`,
  actorId: 1,
  options: null,
}

const OPTIONS = { accountId: `0199a000-0000-7000-8000-000000000003`, currency: `USD` }

async function read(text: string) {
  const result = await readRows(positionImportKind, utf8(text), CONTEXT)
  if (!result.ok) throw new Error(`not read: ${result.error}`)
  return result.value
}

/** Checks one row of `symbol,qty,cost,ccy,exchange` cells under the kind's own guessed mapping. */
function check(
  cells: {
    ticker?: string
    exchange?: string
    quantity?: string
    cost?: string
    currency?: string
  },
) {
  const row = [
    cells.ticker ?? `VWRL`,
    cells.quantity ?? `1`,
    cells.exchange ?? ``,
    cells.cost ?? ``,
    cells.currency ?? ``,
  ]
  const mapping = { ticker: 0, quantity: 1, exchange: 2, averageCost: 3, currency: 4 }
  return positionImportKind.check(row, mapping, OPTIONS) as Result<PositionFields, string[]>
}

describe("the positions kind's limits", () => {
  it("takes the files the SPA's picker offers: the same id, types, size and rows", () => {
    expect(positionImportKind.id).toBe(POSITION_IMPORT_KIND.id)
    expect(positionImportKind.accept).toEqual(POSITION_IMPORT_KIND.accept)
    expect(positionImportKind.maxBytes).toBe(POSITION_IMPORT_KIND.maxBytes)
    expect(POSITION_IMPORT_KIND.maxRows).toBe(500)
  })

  it("lets an editor and above import, not a viewer", () => {
    expect(positionImportKind.canCreate(GroupRole.VIEWER)).toBe(false)
    expect(positionImportKind.canCreate(GroupRole.EDITOR)).toBe(true)
  })
})

describe("reading a positions file", () => {
  it("guesses each field's column from its header name", async () => {
    const file = await read(
      `Qty,Avg. price,Market,CCY,Symbol\n12.5,98.40,LSE,USD,VWRL\n`,
    )
    expect(file.columns).toEqual([`Qty`, `Avg. price`, `Market`, `CCY`, `Symbol`])
    expect(file.mapping).toEqual({
      quantity: 0,
      averageCost: 1,
      exchange: 2,
      currency: 3,
      ticker: 4,
    })
  })

  it("guesses every header alias, lower-cased and trimmed", async () => {
    for (
      const [header, field] of [
        [`Code`, `ticker`],
        [` TICKER `, `ticker`],
        [`Exchange`, `exchange`],
        [`Listing Exchange`, `exchange`],
        [`Venue`, `exchange`],
        [`Quantity`, `quantity`],
        [`Shares`, `quantity`],
        [`Units`, `quantity`],
        [`Position`, `quantity`],
        [`Average Cost`, `averageCost`],
        [`Avg Cost`, `averageCost`],
        [`Average Price`, `averageCost`],
        [`Avg Price`, `averageCost`],
        [`Cost Price`, `averageCost`],
        [`Cost basis per share`, `averageCost`],
        [`Currency`, `currency`],
      ] as const
    ) {
      const file = await read(`${field === `ticker` ? `x` : `Symbol`},${header}\nVWRL,1\n`)
      expect(file.mapping[field]).toBe(1)
    }
  })

  it("reads a file with no header naming the ticker as ticker then quantity", async () => {
    const file = await read(`VWRL,12.5\nAAPL,3\n`)
    expect(file.columns).toBeNull()
    expect(file.mapping).toEqual({ ticker: 0, quantity: 1 })
    expect(file.rows).toHaveLength(2)
  })

  it("reads a one-column file without a header as tickers only", async () => {
    const file = await read(`VWRL\nAAPL\n`)
    expect(file.mapping).toEqual({ ticker: 0 })
  })

  it("keeps a cell that looks like a formula or HTML as text, which then fails the ticker", async () => {
    const file = await read(`symbol,qty\n"=HYPERLINK(""x"")",1\n<img src=x>,2\n`)
    const { values, result } = checkRows(positionImportKind, file.rows, file.mapping, OPTIONS)
    expect(values).toEqual([])
    expect(result.rows.map((row) => row.row)).toEqual([1, 2])
  })

  it("refuses an empty file and a file with only a header", async () => {
    for (const text of [``, `symbol,qty\n`]) {
      expect(await positionImportKind.read(utf8(text), CONTEXT))
        .toEqual({ ok: false, error: `The file has no rows to import.` })
    }
  })

  it("refuses a binary file named as a CSV", async () => {
    expect(await positionImportKind.read(utf8(`symbol,qty\nA\0B,1\n`), CONTEXT))
      .toEqual({ ok: false, error: `The file is not a text file.` })
  })

  it("refuses 501 rows and a file past the column limit, saying which", async () => {
    const rows = await positionImportKind.read(
      utf8(`symbol,qty\n${`A,1\n`.repeat(POSITION_IMPORT_KIND.maxRows + 1)}`),
      CONTEXT,
    )
    expect(rows).toEqual({ ok: false, error: expect.stringContaining(`500 rows`) })
    const wide = await positionImportKind.read(
      utf8(`${`a,`.repeat(POSITION_IMPORT_MAX_COLUMNS)}a\n`),
      CONTEXT,
    )
    expect(wide).toEqual({ ok: false, error: expect.stringContaining(`columns`) })
  })

  it("accepts exactly 500 rows", async () => {
    const file = await read(`symbol,qty\n${`A,1\n`.repeat(500)}`)
    expect(file.rows).toHaveLength(500)
  })
})

describe("checking a positions row", () => {
  const refused = (result: ReturnType<typeof check>) => {
    if (result.ok) throw new Error(`accepted ${JSON.stringify(result.value)}`)
    return result.error
  }
  const value = (result: ReturnType<typeof check>) => {
    if (!result.ok) throw new Error(`refused: ${JSON.stringify(result.error)}`)
    return result.value
  }

  it("refuses an empty or blank ticker", () => {
    expect(refused(check({ ticker: `` }))).toEqual([fieldReason(`fieldEmpty`, `ticker`)])
    expect(refused(check({ ticker: `   ` }))).toEqual([fieldReason(`fieldEmpty`, `ticker`)])
  })

  it("trims and upper-cases the ticker", () => {
    expect(value(check({ ticker: ` vwrl ` })).ticker).toBe(`VWRL`)
  })

  it("refuses a ticker with a space or past 16 characters, naming it", () => {
    expect(refused(check({ ticker: `VW RL` }))[0]).toEqual(fieldReason(`fieldInvalid`, `ticker`))
    expect(refused(check({ ticker: `A`.repeat(17) }))[0]).toEqual(
      fieldReason(`fieldInvalid`, `ticker`),
    )
    expect(value(check({ ticker: `A`.repeat(16) })).ticker).toBe(`A`.repeat(16))
  })

  it("saves an empty exchange as null", () => {
    expect(value(check({ exchange: `` })).exchange).toBeNull()
  })

  it("trims and upper-cases the exchange, and refuses one that breaks the domain's pattern", () => {
    expect(value(check({ exchange: ` lse ` })).exchange).toBe(`LSE`)
    expect(refused(check({ exchange: `@LSE` }))[0]).toEqual(fieldReason(`fieldInvalid`, `exchange`))
  })

  it("refuses an empty quantity", () => {
    expect(refused(check({ quantity: `` }))).toEqual([fieldReason(`fieldEmpty`, `quantity`)])
  })

  it("refuses a quantity that is not a plain number above zero with 8 decimals at most", () => {
    for (const quantity of [`abc`, `1e5`, `-3`, `0`, `0.000000001`]) {
      expect(refused(check({ quantity }))[0]).toEqual(fieldReason(`fieldInvalid`, `quantity`))
    }
  })

  it("normalizes the quantity whatever its grouping and decimal marks", () => {
    for (
      const [text, quantity] of [
        [`12.5`, `12.5`],
        [`1,234.5`, `1234.5`],
        [`1 234,5`, `1234.5`],
        [`1.234,5`, `1234.5`],
        [`12,5`, `12.5`],
        [`3.00`, `3`],
        [`1,234`, `1234`],
        [`1,234,567`, `1234567`],
        [`1'234.5`, `1234.5`],
        [`1\u00a0234,5`, `1234.5`],
        [`0,500`, `0.5`],
      ]
    ) {
      expect(value(check({ quantity: text })).quantity).toBe(quantity)
    }
  })

  it("saves an empty average cost as null", () => {
    expect(value(check({ cost: `` })).averageCost).toBeNull()
  })

  it("reads the average cost in the currency's smallest unit", () => {
    expect(value(check({ cost: `98.40`, currency: `USD` })).averageCost).toBe(9840)
    expect(value(check({ cost: `1,098.4` })).averageCost).toBe(109840)
    expect(value(check({ cost: `98,4` })).averageCost).toBe(9840)
    expect(value(check({ cost: `500`, currency: `JPY` })).averageCost).toBe(500)
  })

  it("refuses an average cost with too many decimals, a symbol or a minus", () => {
    for (const cost of [`1.005`, `$98`, `-5`, `abc`]) {
      expect(refused(check({ cost }))).toEqual([
        { code: `amountInvalid`, values: { field: `averageCost`, currency: `USD` } },
      ])
    }
  })

  it("takes the account's currency when the currency cell is empty", () => {
    expect(value(check({ currency: `` })).currency).toBe(`USD`)
  })

  it("upper-cases the currency and refuses a code that is not ISO", () => {
    expect(value(check({ currency: `eur` })).currency).toBe(`EUR`)
    expect(refused(check({ currency: `euro` }))[0]).toEqual(fieldReason(`fieldInvalid`, `currency`))
  })

  it("reports every problem of a row", () => {
    expect(refused(check({ ticker: ``, quantity: `` })).length).toBe(2)
  })
})

/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { GroupRole } from "@domain/groups"
import { type ImportReadContext } from "@server/imports/import-kind.ts"
import { statementImportKind, type StatementOptions } from "./statement-import.ts"

const encode = (text: string) => new TextEncoder().encode(text)

const EUR: StatementOptions = {
  accountId: `00000000-0000-7000-8000-000000000001`,
  currency: `EUR`,
  expenseCategoryId: `00000000-0000-7000-8000-000000000002`,
  incomeCategoryId: `00000000-0000-7000-8000-000000000003`,
}

const CONTEXT: ImportReadContext = {
  tx: null as unknown as ImportReadContext[`tx`],
  importId: `0199a000-0000-7000-8000-000000000001`,
  groupId: `0199a000-0000-7000-8000-000000000002`,
  actorId: 1,
  options: null,
}

function answer(text: string, options: StatementOptions) {
  return statementImportKind.read(encode(text), { ...CONTEXT, options })
}

Deno.test("statement read: an ambiguous QIF asks for the date order in day-first order", async () => {
  const qif = `!Type:Bank\nD03/04/2026\nT-10.00\nPCafe\n^\n`
  const result = await answer(qif, EUR)
  expect(`needsInput` in result).toBe(true)
  if (!(`needsInput` in result)) return
  expect(result.needsInput.reason).toBe(`pick-date-order`)
  expect(result.needsInput.payload).toEqual({
    sample: `03/04/2026`,
    candidates: [
      { pattern: `DD/MM/YYYY`, date: `2026-04-03` },
      { pattern: `MM/DD/YYYY`, date: `2026-03-04` },
    ],
  })
})

Deno.test("statement read: a symmetric first QIF date is skipped in favor of an ambiguous one", async () => {
  const qif = `!Type:Bank\nD04/04/2026\nT-5.00\nPCafe\n^\nD03/04/2026\nT-10.00\nPShop\n^\n`
  const result = await answer(qif, EUR)
  expect(`needsInput` in result).toBe(true)
  if (!(`needsInput` in result)) return
  expect(result.needsInput.payload).toEqual({
    sample: `03/04/2026`,
    candidates: [
      { pattern: `DD/MM/YYYY`, date: `2026-04-03` },
      { pattern: `MM/DD/YYYY`, date: `2026-03-04` },
    ],
  })
})

Deno.test("statement read: QIF question skips !Account blocks, handles apostrophe years and spaces", async () => {
  const qif = `!Account\nNChecking\nD01/02/2026\n^\n!Type:Bank\nD 3/ 4'26\nT-10.00\nPCafe\n^\n`
  const result = await answer(qif, EUR)
  expect(`needsInput` in result).toBe(true)
  if (!(`needsInput` in result)) return
  expect(result.needsInput.payload).toEqual({
    sample: `3/ 4'26`,
    candidates: [
      { pattern: `DD/MM/YY`, date: `2026-04-03` },
      { pattern: `MM/DD/YY`, date: `2026-03-04` },
    ],
  })
})

Deno.test("statement read: a QIF read with an explicit datePattern parses directly without asking", async () => {
  const qif = `!Type:Bank\nD03/04/2026\nT-10.00\nPCafe\n^\n`
  const dayFirst = await answer(qif, { ...EUR, datePattern: `DD/MM/YYYY` })
  expect(`needsInput` in dayFirst).toBe(false)
  if (`needsInput` in dayFirst || !dayFirst.ok) throw new Error(`expected ok`)
  expect(dayFirst.value.rows[0][0]).toBe(`2026-04-03`)

  const monthFirst = await answer(qif, { ...EUR, datePattern: `MM/DD/YYYY` })
  expect(`needsInput` in monthFirst).toBe(false)
  if (`needsInput` in monthFirst || !monthFirst.ok) throw new Error(`expected ok`)
  expect(monthFirst.value.rows[0][0]).toBe(`2026-03-04`)
})

Deno.test("statement read: unambiguous QIF files with day > 12 or ISO dates read directly", async () => {
  const dayOver12 = await answer(`!Type:Bank\nD15/04/2026\nT-10.00\nPCafe\n^\n`, EUR)
  expect(`needsInput` in dayOver12).toBe(false)
  if (`needsInput` in dayOver12 || !dayOver12.ok) throw new Error(`expected ok`)
  expect(dayOver12.value.rows[0][0]).toBe(`2026-04-15`)

  const monthFirstOver12 = await answer(`!Type:Bank\nD04/15/2026\nT-10.00\nPCafe\n^\n`, EUR)
  expect(`needsInput` in monthFirstOver12).toBe(false)
  if (`needsInput` in monthFirstOver12 || !monthFirstOver12.ok) throw new Error(`expected ok`)
  expect(monthFirstOver12.value.rows[0][0]).toBe(`2026-04-15`)

  const iso = await answer(`!Type:Bank\nD2026-03-01\nT-10.00\nPCafe\n^\n`, EUR)
  expect(`needsInput` in iso).toBe(false)
  if (`needsInput` in iso || !iso.ok) throw new Error(`expected ok`)
  expect(iso.value.rows[0][0]).toBe(`2026-03-01`)
})

Deno.test("statement options: datePattern is accepted only when offered for a waiting QIF import", async () => {
  const base = {
    accountId: EUR.accountId,
    expenseCategoryId: EUR.expenseCategoryId,
    incomeCategoryId: EUR.incomeCategoryId,
  }
  const mockTx = (waiting: { offered: boolean } | null) =>
    ((strings: TemplateStringsArray) => {
      const sql = strings.join(` `)
      if (sql.includes(`FROM accounts`)) return Promise.resolve([{ currency: `EUR` }])
      if (sql.includes(`FROM categories`)) {
        return Promise.resolve([
          { id: EUR.expenseCategoryId, kind: 1, archived: false },
          { id: EUR.incomeCategoryId, kind: 2, archived: false },
        ])
      }
      if (sql.includes(`FROM imports`)) return Promise.resolve(waiting ? [waiting] : [])
      return Promise.resolve([])
    }) as unknown as Parameters<NonNullable<typeof statementImportKind.readOptions>>[0]

  const context = { groupId: CONTEXT.groupId, actorId: 1, role: GroupRole.EDITOR }
  const accepted = await statementImportKind.readOptions!(
    mockTx({ offered: true }),
    { ...base, datePattern: `DD/MM/YYYY` },
    context,
  )
  expect(accepted).toEqual({ ...EUR, datePattern: `DD/MM/YYYY` })

  await expect(
    statementImportKind.readOptions!(mockTx(null), { ...base, datePattern: `DD/MM/YYYY` }, context),
  ).rejects.toThrow(`No statement of the household asks for a date order`)

  await expect(
    statementImportKind.readOptions!(
      mockTx({ offered: false }),
      { ...base, datePattern: `DD/MM/YYYY` },
      context,
    ),
  ).rejects.toThrow(`Choose one of the date orders offered for this file`)

  await expect(
    statementImportKind.readOptions!(
      mockTx({ offered: true }),
      { ...base, datePattern: `DD/MM/YYYY`, dateColumn: `0` },
      context,
    ),
  ).rejects.toThrow(`Choose the date column`)

  await expect(
    statementImportKind.readOptions!(
      mockTx({ offered: true }),
      { ...base, datePattern: `BAD` },
      context,
    ),
  ).rejects.toThrow(`Choose the account, the categories, and a valid date order`)
})

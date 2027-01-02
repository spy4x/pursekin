/**
 * The QIF date-order prompt drawn in a browser DOM (happy-dom): unselected initial state, keeping
 * upload options, candidate ordering, LTR isolation of the sample and pattern token, selection
 * enabling "Read again", disabled state, and malformed payloads.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import { AccountKind } from "@domain/accounts"
import { PICK_QIF_DATE_ORDER } from "@domain/transactions"
import type { ImportOptions } from "./import-kinds.ts"
import { qifDateOrderInitial, qifDateOrderReady } from "./statement-date-order.tsx"
import { type StatementImportData, statementImportView } from "./statement-import.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document }

beforeAll(() => {
  Object.assign(globalThis, { document: window.document })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

const ACCOUNT = `0190a000-0000-7000-8000-000000000001`
const EXPENSE = `0190a000-0000-7000-8000-000000000002`
const INCOME = `0190a000-0000-7000-8000-000000000003`

const SAVED = {
  accountId: ACCOUNT,
  currency: `EUR`,
  expenseCategoryId: EXPENSE,
  incomeCategoryId: INCOME,
}

const TWO_WAY = {
  sample: `03/04/2026`,
  candidates: [
    { pattern: `MM/DD/YYYY`, date: `2026-03-04` },
    { pattern: `DD/MM/YYYY`, date: `2026-04-03` },
  ],
}

const THREE_WAY = {
  sample: `03/04/05`,
  candidates: [
    { pattern: `MM/DD/YY`, date: `2005-03-04` },
    { pattern: `DD/MM/YY`, date: `2005-04-03` },
    { pattern: `DD.MM.YY`, date: `2005-04-03` },
  ],
}

function data(): StatementImportData {
  return {
    accounts: [{
      id: ACCOUNT,
      name: `Main`,
      currency: `EUR`,
      kind: AccountKind.BANK,
      archived: false,
      isDefault: true,
    }],
    categories: [],
    saved: SAVED,
  }
}

async function mountPrompt(payload: unknown, disabled = false) {
  const input = statementImportView(data()).input!
  const values: ImportOptions[] = []
  function Host() {
    const [value, setValue] = useState(() => input.initial(PICK_QIF_DATE_ORDER, payload))
    values.push(value)
    return (
      <FormatContext.Provider
        value={createFormatters({ locale: `en-GB`, timeZone: `UTC`, hourCycle: null })}
      >
        {input.render({
          reason: PICK_QIF_DATE_ORDER,
          payload,
          value,
          onChange: setValue,
          disabled,
        })}
      </FormatContext.Provider>
    )
  }
  root = document.createElement(`div`)
  document.body.append(root)
  await act(() => render(<Host />, root!))
  return {
    value: () => values.at(-1)!,
    ready: () => input.ready(values.at(-1)!),
  }
}

function radios(): HTMLInputElement[] {
  return [
    ...document.querySelectorAll(`[data-e2e=statement-date-order] input[type=radio]`),
  ] as unknown as HTMLInputElement[]
}

async function select(radio: HTMLInputElement): Promise<void> {
  await act(() => {
    radio.checked = true
    radio.dispatchEvent(new window.Event(`change`, { bubbles: true }) as unknown as Event)
  })
}

describe(`QIF date-order prompt`, () => {
  it(`keeps upload options and starts unselected with ready false`, () => {
    const initial = qifDateOrderInitial(SAVED)
    expect(initial).toEqual({
      accountId: ACCOUNT,
      expenseCategoryId: EXPENSE,
      incomeCategoryId: INCOME,
    })
    expect(initial.datePattern).toBeUndefined()
    expect(initial.headerKey).toBeUndefined()
    expect(qifDateOrderReady(initial)).toBe(false)
  })

  it(`describes the QIF date-order prompt with its dedicated key`, () => {
    const input = statementImportView(data()).input!
    const t = { t: (key: string) => key } as never
    expect(input.describe(t, PICK_QIF_DATE_ORDER, TWO_WAY))
      .toBe(`ImportStatement.describeQifDateOrder`)
  })

  it(`sorts 2 options in DATE_PATTERNS order, isolates sample LTR, and enables submit on pick`, async () => {
    const { value, ready } = await mountPrompt(TWO_WAY)
    const inputs = radios()
    expect(inputs.map((input) => input.value)).toEqual([`DD/MM/YYYY`, `MM/DD/YYYY`])
    expect(inputs.every((input) => !input.checked)).toBe(true)
    expect(ready()).toBe(false)

    const legend = document.querySelector(`[data-e2e=statement-date-order] legend`)!.textContent!
    expect(legend).toContain(`\u206603/04/2026\u2069`)

    const labels = [...document.querySelectorAll(`[data-e2e=statement-date-order] label`)]
    expect(labels[0].textContent).toContain(`3 Apr 2026`)
    expect(labels[0].textContent).toContain(`Day first`)
    expect(labels[0].querySelector(`bdi[dir="ltr"]`)!.textContent).toBe(`DD/MM/YYYY`)
    expect(labels[1].textContent).toContain(`4 Mar 2026`)
    expect(labels[1].textContent).toContain(`Month first`)
    expect(labels[1].querySelector(`bdi[dir="ltr"]`)!.textContent).toBe(`MM/DD/YYYY`)

    await select(inputs[0])
    expect(value()).toEqual({
      accountId: ACCOUNT,
      expenseCategoryId: EXPENSE,
      incomeCategoryId: INCOME,
      datePattern: `DD/MM/YYYY`,
    })
    expect(ready()).toBe(true)

    await select(inputs[1])
    expect(value().datePattern).toBe(`MM/DD/YYYY`)
  })

  it(`renders 3 candidates in DATE_PATTERNS order`, async () => {
    await mountPrompt(THREE_WAY)
    expect(radios().map((input) => input.value)).toEqual([`DD.MM.YY`, `DD/MM/YY`, `MM/DD/YY`])
  })

  it(`disables the fieldset when disabled is true`, async () => {
    await mountPrompt(TWO_WAY, true)
    const fieldset = document.querySelector(
      `[data-e2e=statement-date-order]`,
    ) as unknown as HTMLFieldSetElement
    expect(fieldset.disabled).toBe(true)
  })

  it(`returns null for a malformed payload with fewer than 2 candidates`, () => {
    const input = statementImportView(data()).input!
    expect(
      input.render({
        reason: PICK_QIF_DATE_ORDER,
        payload: {
          sample: `03/04/2026`,
          candidates: [{ pattern: `DD/MM/YYYY`, date: `2026-04-03` }],
        },
        value: {},
        onChange: () => {},
        disabled: false,
      }),
    ).toBeNull()
    expect(input.ready({})).toBe(false)
  })
})

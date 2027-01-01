/**
 * The AI read's step above the column choice, drawn in a browser DOM (happy-dom): when it is
 * offered, what the consent panel shows before anything is sent, and what each answer of
 * `statement.aiSend` does to the page (`docs/imports.md`, "Reading an unknown format with AI").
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
import {
  MAP_COLUMNS,
  StatementAiError,
  type StatementAiErrorCode,
  type StatementAiResult,
  type StatementAiSample,
} from "@domain/transactions"
import type { ImportOptions } from "./import-kinds.ts"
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

const HEADER_KEY = `a`.repeat(64)
const ACCOUNT = `0190a000-0000-7000-8000-000000000001`
const PROMPT = `Booked;Payee;Amount\n99.99.9999;Xxxxxx xxxx;-99,99`

/** A file Pursekin does not know, with no guess, on a server whose AI provider is `deepseek`. */
const QUESTION = {
  headerKey: HEADER_KEY,
  headerLine: 1,
  header: [`Booked`, `Payee`, `Amount`],
  rows: [[`03.11.2026`, `Corner shop`, `-12,40`]],
  guess: null,
  aiProvider: `deepseek`,
}

/** The guess a refused reply carries, in the option keys of an answer. */
const GUESS = {
  headerKey: HEADER_KEY,
  dateColumn: `0`,
  datePattern: `DD.MM.YYYY`,
  amountColumn: `2`,
  payeeColumn: `1`,
  decimalMark: `,`,
}

/** A promise the test settles by hand, to see the page while a call is out. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

/** A port that counts its calls and answers `sample` and `send` as each test sets. */
function port(answers: {
  sample?: () => Promise<StatementAiSample>
  send?: (provider?: string) => Promise<StatementAiResult>
} = {}) {
  const calls = { sample: 0, send: 0, sentProviders: [] as (string | undefined)[] }
  return {
    calls,
    ai: {
      sample() {
        calls.sample++
        return answers.sample?.() ?? Promise.resolve({ provider: `deepseek`, prompt: PROMPT })
      },
      send(provider?: string) {
        calls.send++
        calls.sentProviders.push(provider)
        return answers.send?.(provider) ??
          Promise.resolve({ status: `refused`, failure: `invalid-reply`, guess: null })
      },
    },
  }
}

/** The import page's question with the column choice, holding every change as the page does. */
async function page(
  payload: unknown,
  ai: StatementImportData[`ai`],
  { disabled = false }: { disabled?: boolean } = {},
) {
  const statement: StatementImportData = {
    accounts: [{
      id: ACCOUNT,
      name: `Main`,
      currency: `EUR`,
      kind: AccountKind.BANK,
      archived: false,
      isDefault: true,
    }],
    categories: [],
    saved: { accountId: ACCOUNT, currency: `EUR` },
    ai,
  }
  const input = statementImportView(statement).input!
  const values: ImportOptions[] = []
  function Host() {
    const [value, setValue] = useState(() => input.initial(MAP_COLUMNS, payload))
    values.push(value)
    return (
      <FormatContext.Provider
        value={createFormatters({ locale: `en-GB`, timeZone: `UTC`, hourCycle: null })}
      >
        {input.render({ reason: MAP_COLUMNS, payload, value, onChange: setValue, disabled })}
      </FormatContext.Provider>
    )
  }
  root = document.createElement(`div`)
  document.body.append(root)
  await act(() => render(<Host />, root!))
  return { value: () => values.at(-1)! }
}

function query(selector: string): HTMLElement | null {
  return document.querySelector(selector) as HTMLElement | null
}

/** Whether anything matches; a boolean, so a failing check never prints a DOM node. */
function shows(selector: string): boolean {
  return query(selector) !== null
}

function find<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = query(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as T
}

/** Presses the button that reads `label`, then lets every answer settle. */
async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll(`button`)].find((candidate) =>
    candidate.textContent?.trim() === label
  )
  if (!button) throw new Error(`no button reads ${label}`)
  await act(() => (button as HTMLButtonElement).click())
  await act(() => new Promise((done) => setTimeout(done, 0)))
}

function buttonNamed(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll(`button`)].find((candidate) =>
    candidate.textContent?.trim() === label
  ) as HTMLButtonElement | undefined
}

/** The text of the step's notice, or `null` when it shows none. */
function notice(): string | null {
  return query(`[data-e2e=statement-ai-notice]`)?.textContent?.trim() ?? null
}

describe(`when the AI read is offered`, () => {
  it(`shows only the column choice when the server has no AI provider`, async () => {
    const { aiProvider: _, ...noProvider } = QUESTION
    await page(noProvider, port().ai)
    expect(shows(`[data-e2e=statement-ai]`)).toBe(false)
    expect(buttonNamed(`Let AI read the format`) === undefined).toBe(true)
    expect(shows(`[data-e2e=statement-columns]`)).toBe(true)
  })

  it(`offers the AI read, naming the provider, when the question names one`, async () => {
    await page(QUESTION, port().ai)
    expect(find(`[data-e2e=statement-ai]`).textContent).toContain(
      `Pursekin can ask \u2068DeepSeek\u2069 which column holds what. You see exactly what is sent before anything leaves.`,
    )
    expect(buttonNamed(`Let AI read the format`)?.disabled).toBe(false)
    expect(shows(`[data-e2e=statement-columns]`)).toBe(true)
  })

  it(`shows a custom host verbatim in the offer and consent panel without naming the preset`, async () => {
    const customQuestion = { ...QUESTION, aiProvider: `llm.example.com` }
    const { ai, calls } = port({
      sample: () => Promise.resolve({ provider: `llm.example.com`, prompt: PROMPT }),
    })
    await page(customQuestion, ai)
    expect(find(`[data-e2e=statement-ai]`).textContent).toContain(
      `Pursekin can ask \u2068llm.example.com\u2069 which column holds what.`,
    )
    await press(`Let AI read the format`)
    expect(find(`[data-e2e=statement-ai-consent] h3`).textContent).toBe(
      `What will be sent to \u2068llm.example.com\u2069`,
    )
    expect(find(`[data-e2e=statement-ai-sample]`).getAttribute(`aria-label`)).toBe(
      `The sample for \u2068llm.example.com\u2069`,
    )
    await press(`Send this sample`)
    expect(calls.sentProviders).toEqual([`llm.example.com`])
  })

  it(`disables the offer while the page is offline`, async () => {
    await page(QUESTION, port().ai, { disabled: true })
    expect(buttonNamed(`Let AI read the format`)?.disabled).toBe(true)
  })
})

describe(`the consent panel`, () => {
  it(`shows the masked sample verbatim and sends nothing until "Send this sample"`, async () => {
    const { ai, calls } = port()
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    expect({ sample: calls.sample, send: calls.send }).toEqual({ sample: 1, send: 0 })
    const heading = find(`[data-e2e=statement-ai-consent] h3`)
    expect(heading.textContent).toBe(`What will be sent to \u2068DeepSeek\u2069`)
    expect(document.activeElement).toBe(heading)
    expect(find(`[data-e2e=statement-ai-consent]`).textContent).toContain(
      `Every letter in the rows becomes x and every digit 9; only the column names stay.`,
    )
    const sample = find(`[data-e2e=statement-ai-sample]`)
    expect(sample.textContent).toBe(PROMPT)
    expect(sample.getAttribute(`tabindex`)).toBe(`0`)
    expect(sample.getAttribute(`aria-label`)).toBe(`The sample for \u2068DeepSeek\u2069`)
    // In a right-to-left language the browser would reorder the sample's punctuation.
    expect(sample.getAttribute(`dir`)).toBe(`ltr`)
    expect(buttonNamed(`Send this sample`)).toBeDefined()
  })

  it(`says Pursekin reads the file itself when the sample has no prompt, and reads it on press`, async () => {
    const { ai, calls } = port({
      sample: () => Promise.resolve({ provider: `deepseek`, prompt: null }),
    })
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    expect(shows(`[data-e2e=statement-ai-sample]`)).toBe(false)
    expect(find(`[data-e2e=statement-ai-consent]`).textContent).toContain(
      `Pursekin can read this file on its own, so nothing is sent to \u2068DeepSeek\u2069.`,
    )
    expect(calls.send).toBe(0)
    await press(`Read the file`)
    expect(calls.send).toBe(1)
  })

  it(`closes on Cancel, sends nothing and puts focus back on the offer`, async () => {
    const { ai, calls } = port()
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    await press(`Cancel`)
    expect(shows(`[data-e2e=statement-ai-consent]`)).toBe(false)
    expect(calls.send).toBe(0)
    expect(document.activeElement).toBe(buttonNamed(`Let AI read the format`))
  })
})

describe(`sending the sample`, () => {
  it(`shows "Sending…" and disables both buttons while the send is out, sending once`, async () => {
    const answer = deferred<StatementAiResult>()
    const { ai, calls } = port({ send: () => answer.promise })
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    await press(`Send this sample`)
    const sending = buttonNamed(`Sending…`)!
    expect(sending.getAttribute(`aria-busy`)).toBe(`true`)
    expect(buttonNamed(`Cancel`)?.disabled).toBe(true)
    await act(() => sending.click())
    expect(calls.send).toBe(1)
    await act(async () => {
      answer.resolve({ status: `refused`, failure: `invalid-reply`, guess: null })
      await answer.promise
    })
  })

  it(`closes the panel with no notice when the AI's columns read the file`, async () => {
    const { ai, calls } = port({
      send: () => Promise.resolve({ status: `read`, import: {} } as unknown as StatementAiResult),
    })
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    await press(`Send this sample`)
    expect(calls.send).toBe(1)
    expect(shows(`[data-e2e=statement-ai-consent]`)).toBe(false)
    expect(notice()).toBeNull()
  })

  it(`fills the column choice with the AI's guess when its answer is refused`, async () => {
    const { ai } = port({
      send: () => Promise.resolve({ status: `refused`, failure: `balance-mismatch`, guess: GUESS }),
    })
    const { value } = await page(QUESTION, ai)
    expect(value().dateColumn).toBeUndefined()
    await press(`Let AI read the format`)
    await press(`Send this sample`)
    expect(shows(`[data-e2e=statement-ai-consent]`)).toBe(false)
    expect({
      dateColumn: value().dateColumn,
      amountColumn: value().amountColumn,
      payeeColumn: value().payeeColumn,
      decimalMark: value().decimalMark,
      accountId: value().accountId,
    }).toEqual({
      dateColumn: `0`,
      amountColumn: `2`,
      payeeColumn: `1`,
      decimalMark: `,`,
      accountId: ACCOUNT,
    })
    expect(find<HTMLSelectElement>(`#statement-columns-dateColumn`).value).toBe(`0`)
    expect(notice()).toBe(
      `The AI's answer did not read every row. Check the columns below, then press "Read again".`,
    )
  })

  it(`asks for the columns by hand when the refused answer carries no guess`, async () => {
    const { ai } = port({
      send: () => Promise.resolve({ status: `refused`, failure: `invalid-reply`, guess: null }),
    })
    const { value } = await page(QUESTION, ai)
    await press(`Let AI read the format`)
    await press(`Send this sample`)
    expect(value().dateColumn).toBeUndefined()
    expect(notice()).toBe(`The AI's answer could not be used. Choose the columns below.`)
  })
})

describe(`when the AI read is refused`, () => {
  const CASES: [StatementAiErrorCode, string][] = [
    [
      `HOUSEHOLD_LIMIT`,
      `Your household has used this month's AI reads. Choose the columns below.`,
    ],
    [`SERVER_LIMIT`, `This server has used this month's AI reads. Choose the columns below.`],
    [
      `PROVIDER_CHANGED`,
      `The server's AI service changed. Review the sample again before sending.`,
    ],
    [
      `PROVIDER_FAILED`,
      `\u2068DeepSeek\u2069 did not answer, and the try counts toward this month's AI reads. Choose the columns below, or try again later.`,
    ],
    [`AI_UNAVAILABLE`, `AI reading is turned off on this server. Choose the columns below.`],
  ]
  for (const [code, sentence] of CASES) {
    it(`says ${code} in plain words and leaves the column choice usable`, async () => {
      const { ai } = port({
        send: () => Promise.reject(new StatementAiError(code, `${code} from the server`)),
      })
      await page(QUESTION, ai)
      await press(`Let AI read the format`)
      await press(`Send this sample`)
      expect(notice()).toBe(sentence)
      expect(shows(`[data-e2e=statement-ai-consent]`)).toBe(false)
      expect(find<HTMLFieldSetElement>(`[data-e2e=statement-columns]`).disabled).toBe(false)
    })
  }

  it(`hides the offer once the server says AI reading is turned off`, async () => {
    const { ai } = port({
      sample: () => Promise.reject(new StatementAiError(`AI_UNAVAILABLE`, `off`)),
    })
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    expect(buttonNamed(`Let AI read the format`) === undefined).toBe(true)
    expect(notice()).toBe(`AI reading is turned off on this server. Choose the columns below.`)
  })

  it(`keeps the offer after a limit, so the person can try later`, async () => {
    const { ai } = port({
      send: () => Promise.reject(new StatementAiError(`HOUSEHOLD_LIMIT`, `limit`)),
    })
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    await press(`Send this sample`)
    expect(buttonNamed(`Let AI read the format`)).toBeDefined()
  })

  it(`says the read did not go through when the call fails for another reason`, async () => {
    const { ai } = port({ send: () => Promise.reject(new Error(`socket closed`)) })
    await page(QUESTION, ai)
    await press(`Let AI read the format`)
    await press(`Send this sample`)
    expect(notice()).toBe(`The AI read did not go through. Try again, or choose the columns below.`)
  })
})

import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import type { RetryOptions } from "@spy4x/realtime/calls"
import { StatementAiError } from "@domain/transactions"
import { createStatementAiPort, type StatementAiCalls } from "./statement-ai.ts"

const GROUP = `0190a000-0000-7000-8000-000000000001`
const IMPORT = `0190a000-0000-7000-8000-000000000002`

/** Calls that record what was sent and answer `answer`, or throw it when it is an error. */
function calls(answer: unknown) {
  const sent: { kind: string; name: string; payload: unknown; options?: RetryOptions }[] = []
  const reply = <T>() =>
    answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer as T)
  const port: StatementAiCalls = {
    query<T>(name: string, payload: unknown) {
      sent.push({ kind: `query`, name, payload })
      return reply<T>()
    },
    command<T>(name: string, payload: unknown, options: RetryOptions) {
      sent.push({ kind: `command`, name, payload, options })
      return reply<T>()
    },
  }
  return { sent, port }
}

describe(`the AI read's calls`, () => {
  it(`asks for the sample of the open import as a query`, async () => {
    const { sent, port } = calls({ provider: `deepseek`, prompt: `x` })
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {})
    expect(await ai.sample()).toEqual({ provider: `deepseek`, prompt: `x` })
    expect(sent).toEqual([{
      kind: `query`,
      name: `statement.aiSample`,
      payload: { groupId: GROUP, importId: IMPORT },
    }])
  })

  it(`sends each press with a fresh idempotency key, kept across that press's retries`, async () => {
    const { sent, port } = calls({ status: `refused`, failure: `invalid-reply`, guess: null })
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {})
    await ai.send()
    await ai.send(`llm.example.com`, `ollama@https://llm.example.com`)
    expect(sent.map(({ name, payload }) => ({ name, payload }))).toEqual([
      { name: `statement.aiSend`, payload: { groupId: GROUP, importId: IMPORT } },
      {
        name: `statement.aiSend`,
        payload: {
          groupId: GROUP,
          importId: IMPORT,
          provider: `llm.example.com`,
          target: `ollama@https://llm.example.com`,
        },
      },
    ])
    const [first, second] = sent.map((call) => call.options?.newKey?.())
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    expect(second).not.toBe(first)
  })

  it(`re-reads the open import when the AI's columns read the file`, async () => {
    const { port } = calls({ status: `read`, import: {} })
    let refreshed = 0
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
    })
    await ai.send()
    expect(refreshed).toBe(1)
  })

  it(`leaves the import alone when the reply is refused`, async () => {
    const { port } = calls({ status: `refused`, failure: `invalid-reply`, guess: null })
    let refreshed = 0
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
    })
    await ai.send()
    expect(refreshed).toBe(0)
  })

  it(`turns the server's refusal code into the AI read's own error`, async () => {
    const refusal = new RealtimeRequestError(`forbidden`, `limit`, undefined, {
      reason: `HOUSEHOLD_LIMIT`,
    })
    const { port } = calls(refusal)
    const error = await createStatementAiPort(GROUP, IMPORT, port, () => {}).send().catch((e) => e)
    expect(error).toBeInstanceOf(StatementAiError)
    expect((error as StatementAiError).code).toBe(`HOUSEHOLD_LIMIT`)
  })

  it(`passes any other failure through unchanged`, async () => {
    const lost = new Error(`socket closed`)
    const { port } = calls(lost)
    const error = await createStatementAiPort(GROUP, IMPORT, port, () => {}).sample().catch((e) =>
      e
    )
    expect(error).toBe(lost)
  })
})

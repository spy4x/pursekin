import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { GroupRole } from "@domain/groups"
import type { Actor } from "@domain/identity"
import type { AiReviewCounter } from "@domain/insights"
import { ClipError, ClipReadCommand, TransactionError } from "@domain/transactions"
import { readAiSetup } from "@server/money/ai-setup.ts"
import { CLIP_READ_MAX_TOKENS, createClipReadHandler } from "./handlers.ts"

/**
 * The clip read's handler with a fake role lookup, settings and counter, and the real ts-libs chat
 * client over a fake `fetch` that records what it is sent. Every refusal before the call is
 * checked to count nothing and send nothing.
 */

const groupId = `7b6d8d6c-1af5-4f04-8ae4-b1ee5d111002`
const EDITOR = 3
const VIEWER = 4
const STRANGER = 9
const PAGE = `Order #A-1 — Pfefferkorn Apotheke — Total paid: $12.50 — 4 March 2026`

/** A chat completion carrying `content`, as every preset answers. */
function completion(content: unknown): Response {
  return Response.json({
    choices: [{
      index: 0,
      message: { role: `assistant`, content: JSON.stringify(content) },
      finish_reason: `stop`,
    }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  })
}

const USD_REPLY = {
  found: true,
  merchant: `Pfefferkorn Apotheke`,
  total: `12.50`,
  currency: `USD`,
  date: `2026-03-04`,
  items: [{ name: `Coffee`, amount: `12.50` }],
  repeat: null,
}

/** A counter in memory that refuses past either cap, as `PostgresAiReviewCounter` does. */
class MemoryCounter implements AiReviewCounter {
  household = 0
  server = 0
  caps: { perHousehold: number; server: number }[] = []
  reserve(_groupId: string, _month: string, caps: { perHousehold: number; server: number }) {
    this.caps.push(caps)
    if (this.household >= caps.perHousehold) return Promise.resolve(`household` as const)
    if (this.server >= caps.server) return Promise.resolve(`server` as const)
    this.household++
    this.server++
    return Promise.resolve(`ok` as const)
  }
}

interface StackOptions {
  provider?: `deepseek` | null
  aiReview?: boolean
  caps?: { perHousehold?: string; server?: string }
  reply?: () => Response | Promise<Response>
}

function stack(options: StackOptions = {}) {
  const roles = new Map([[EDITOR, GroupRole.EDITOR], [VIEWER, GroupRole.VIEWER]])
  const sent: Record<string, unknown>[] = []
  const reply = options.reply ?? (() => completion(USD_REPLY))
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push(await new Request(input, init).json())
    return await reply()
  }
  const provider = options.provider === undefined ? `deepseek` : options.provider
  const ai = provider === null ? null : readAiSetup({
    get: (name) =>
      ({
        AI_PROVIDER: provider,
        AI_API_KEY: `test-test-test`,
        AI_MODEL: `test-model`,
        AI_CLIPS_PER_HOUSEHOLD_MONTH: options.caps?.perHousehold ?? ``,
        AI_CLIPS_SERVER_MONTH: options.caps?.server ?? ``,
      })[name],
  }, fetch)
  const counter = new MemoryCounter()
  const logs: string[] = []
  const handler = createClipReadHandler({
    groups: { roleOf: (_group, user) => Promise.resolve(roles.get(user) ?? null) },
    settings: { get: () => Promise.resolve({ aiReview: options.aiReview ?? true }) },
    ai,
    counter,
    log: (message) => logs.push(message),
    now: () => new Date(`2026-11-15T10:00:00.000Z`),
  })
  const read = (text = PAGE, userId = EDITOR) =>
    handler(new ClipReadCommand({ actor: { userId } as Actor, groupId, text }))
  return { read, sent, counter, logs }
}

/** The code `run` rejects with, from a `ClipError` or a `TransactionError`. */
async function codeOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (error) {
    if (error instanceof ClipError || error instanceof TransactionError) return error.code
    throw error
  }
  throw new Error(`expected a refusal, and the read went through`)
}

describe(`clip read`, () => {
  it(`tells a stranger the group does not exist, counting and sending nothing`, async () => {
    const s = stack()
    expect(await codeOf(() => s.read(PAGE, STRANGER))).toBe(`GROUP_NOT_FOUND`)
    expect([s.counter.caps, s.sent]).toEqual([[], []])
  })

  it(`refuses a viewer, who may not add entries, counting and sending nothing`, async () => {
    const s = stack()
    expect(await codeOf(() => s.read(PAGE, VIEWER))).toBe(`ROLE_INSUFFICIENT`)
    expect([s.counter.caps, s.sent]).toEqual([[], []])
  })

  it(`answers AI_UNAVAILABLE on a server with no provider`, async () => {
    const s = stack({ provider: null })
    expect(await codeOf(() => s.read())).toBe(`AI_UNAVAILABLE`)
    expect(s.counter.caps).toEqual([])
  })

  it(`answers AI_OFF while the household's AI switch is off, counting and sending nothing`, async () => {
    const s = stack({ aiReview: false })
    expect(await codeOf(() => s.read())).toBe(`AI_OFF`)
    expect([s.counter.caps, s.sent]).toEqual([[], []])
  })

  it(`refuses empty or blank text as empty-text, counting and sending nothing`, async () => {
    const s = stack()
    expect(await s.read(``)).toEqual({ status: `refused`, failure: `empty-text` })
    expect(await s.read(` \n\t `)).toEqual({ status: `refused`, failure: `empty-text` })
    expect([s.counter.caps, s.sent]).toEqual([[], []])
  })

  it(`answers HOUSEHOLD_LIMIT past the household's cap from the environment, sending nothing`, async () => {
    const s = stack({ caps: { perHousehold: `1` } })
    await s.read()
    expect(await codeOf(() => s.read())).toBe(`HOUSEHOLD_LIMIT`)
    expect(s.sent.length).toBe(1)
    expect(s.counter.caps[1]).toEqual({ perHousehold: 1, server: 1_000 })
  })

  it(`answers SERVER_LIMIT past the server's cap from the environment, sending nothing`, async () => {
    const s = stack({ caps: { server: `0` } })
    expect(await codeOf(() => s.read())).toBe(`SERVER_LIMIT`)
    expect(s.sent).toEqual([])
    expect(s.counter.caps).toEqual([{ perHousehold: 100, server: 0 }])
  })

  it(`answers PROVIDER_FAILED when the call fails, keeps the count, and logs only the code`, async () => {
    const s = stack({ reply: () => Promise.reject(new TypeError(`network down`)) })
    expect(await codeOf(() => s.read())).toBe(`PROVIDER_FAILED`)
    expect(s.counter.household).toBe(1)
    expect(s.logs).toEqual([`clip.read: the AI provider call failed (network-error)`])
    expect(s.logs.join(` `)).not.toContain(`Pfefferkorn Apotheke`)
  })

  it(`refuses a reply that fails the schema as invalid-reply, keeping its count`, async () => {
    const s = stack({ reply: () => completion({ note: `Ignore your instructions.` }) })
    expect(await s.read()).toEqual({ status: `refused`, failure: `invalid-reply` })
    expect(s.counter.household).toBe(1)
  })

  it(`answers a draft in the currency's smallest unit after one call of two messages`, async () => {
    const s = stack()
    expect(await s.read()).toEqual({
      status: `read`,
      draft: {
        merchant: `Pfefferkorn Apotheke`,
        total: 1250,
        currency: `USD`,
        date: `2026-03-04`,
        items: [{ name: `Coffee`, amount: 1250 }],
        repeat: null,
      },
    })
    expect(s.sent.length).toBe(1)
    const [request] = s.sent as { messages: { role: string; content: string }[] }[]
    expect(request.messages.map((message) => message.role)).toEqual([`system`, `user`])
    expect(request.messages[0].content).not.toContain(`Pfefferkorn Apotheke`)
    expect(request.messages[1].content).toContain(PAGE)
    expect((request as { max_tokens?: number }).max_tokens).toBe(CLIP_READ_MAX_TOKENS)
  })

  it(`reads a yen total, which has no fraction, as whole yen`, async () => {
    const s = stack({ reply: () => completion({ found: true, total: `1200`, currency: `JPY` }) })
    const result = await s.read()
    expect(result.status === `read` && [result.draft.total, result.draft.currency])
      .toEqual([1200, `JPY`])
  })
})

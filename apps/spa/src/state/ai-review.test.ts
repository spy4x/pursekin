import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import type { RetryOptions } from "@spy4x/realtime/calls"
import { InsightFactKind } from "@domain/insights"
import { type AiReviewPayload, createAiReviewStore } from "./ai-review.ts"

const HOME = `019a5b0e-1af5-7f04-8ae4-b1ee5d111001`
const WORK = `019a5b0e-1af5-7f04-8ae4-b1ee5d111002`
const NOW = new Date(`2026-12-15T09:30:00.000Z`)

function finding(index: number) {
  return {
    factId: `f${index}`,
    title: `Finding ${index}`,
    text: `Text ${index}`,
    fact: {
      id: `f${index}`,
      kind: InsightFactKind.RECURRING_CHARGE,
      filter: { categoryId: null, from: `2026-11`, to: `2026-11` },
      category: { id: HOME, name: `Rent` },
      currency: `EUR`,
      monthly: 1,
      yearly: 12,
    },
  }
}

/** A server that answers each call with the next of `answers`, remembering what it was sent. */
function server(answers: (() => Promise<unknown>)[], online = true) {
  const calls: { name: string; payload: AiReviewPayload; options: RetryOptions }[] = []
  const store = createAiReviewStore({
    query: (name, payload, options) => {
      calls.push({ name, payload, options })
      return answers.shift()!()
    },
    online: () => online,
    now: () => NOW,
  })
  return { store, calls }
}

/** A promise the test settles by hand. */
function later() {
  let settle!: (value: unknown) => void
  const promise = new Promise((resolve) => settle = resolve)
  return { promise, settle }
}

const refused = (kind: `forbidden` | `conflict`, code: string) => () =>
  Promise.reject(new RealtimeRequestError(kind, code, { code }))

describe(`the AI review store`, () => {
  it(`asks once, with up to two and a half minutes, in the device's language`, async () => {
    const { store, calls } = server([() => Promise.resolve({ findings: [] })])
    await store.request(HOME, `de`)
    expect(calls).toEqual([{
      name: `insights.review`,
      payload: { groupId: HOME, language: `de` },
      options: { attempts: 1, timeoutMs: 150_000 },
    }])
  })

  it(`holds the request while it runs and keeps the findings with the time they came`, async () => {
    const answer = later()
    const { store } = server([() => answer.promise])
    const done = store.request(HOME)
    expect(store.results.value[HOME]).toEqual({ status: `loading` })
    answer.settle({ findings: [finding(1)] })
    await done
    expect(store.results.value[HOME]).toEqual({ status: `ready`, findings: [finding(1)], at: NOW })
  })

  it(`sends nothing for a press while a review of the group is in flight`, async () => {
    const answer = later()
    const { store, calls } = server([() => answer.promise])
    const first = store.request(HOME)
    await store.request(HOME)
    expect(calls.length).toBe(1)
    answer.settle({ findings: [] })
    await first
  })

  it(`keeps each group's review apart`, async () => {
    const { store } = server([
      () => Promise.resolve({ findings: [finding(1)] }),
      refused(`forbidden`, `AI_OFF`),
    ])
    await store.request(HOME)
    await store.request(WORK)
    expect(store.results.value[HOME]?.status).toBe(`ready`)
    expect(store.results.value[WORK]).toEqual({ status: `failed`, failure: `AI_OFF` })
  })

  it(`keeps at most seven findings`, async () => {
    const findings = Array.from({ length: 9 }, (_, index) => finding(index + 1))
    const { store } = server([() => Promise.resolve({ findings })])
    await store.request(HOME)
    const result = store.results.value[HOME]
    expect(result?.status === `ready` && result.findings.length).toBe(7)
  })

  for (
    const [kind, code] of [
      [`forbidden`, `HOUSEHOLD_LIMIT`],
      [`forbidden`, `SERVER_LIMIT`],
      [`forbidden`, `AI_OFF`],
      [`forbidden`, `AI_UNAVAILABLE`],
      [`conflict`, `PROVIDER_FAILED`],
    ] as const
  ) {
    it(`names the ${code} refusal`, async () => {
      const { store } = server([refused(kind, code)])
      await store.request(HOME)
      expect(store.results.value[HOME]).toEqual({ status: `failed`, failure: code })
    })
  }

  it(`calls a connection lost while the browser is online a plain failure`, async () => {
    const { store } = server([() => Promise.reject(new ConnectionLostError(`gone`))])
    await store.request(HOME)
    expect(store.results.value[HOME]).toEqual({ status: `failed`, failure: `OTHER` })
  })

  it(`calls a timeout with the network off offline, and with it on a plain failure`, async () => {
    const timeout = () => Promise.reject(new Error(`timed out`))
    const off = server([timeout], false)
    await off.store.request(HOME)
    expect(off.store.results.value[HOME]).toEqual({ status: `failed`, failure: `OFFLINE` })
    const on = server([timeout, refused(`forbidden`, `GROUP_NOT_FOUND`)])
    await on.store.request(HOME)
    expect(on.store.results.value[HOME]).toEqual({ status: `failed`, failure: `OTHER` })
    await on.store.request(WORK)
    expect(on.store.results.value[WORK]).toEqual({ status: `failed`, failure: `OTHER` })
  })

  it(`refuses an answer that is not a review`, async () => {
    const { store } = server([() => Promise.resolve({ findings: [{ title: `x` }] })])
    await store.request(HOME)
    expect(store.results.value[HOME]).toEqual({ status: `failed`, failure: `OTHER` })
  })

  it(`forgets a group's failure, and never its findings or a review in flight`, async () => {
    const answer = later()
    const { store } = server([refused(`forbidden`, `AI_OFF`), () => answer.promise])
    await store.request(HOME)
    store.forgetFailure(HOME)
    expect(HOME in store.results.value).toBe(false)
    const done = store.request(HOME)
    store.forgetFailure(HOME)
    expect(store.results.value[HOME]).toEqual({ status: `loading` })
    answer.settle({ findings: [] })
    await done
    store.forgetFailure(HOME)
    expect(store.results.value[HOME]?.status).toBe(`ready`)
  })

  it(`forgets every review on reset and drops an answer that comes after it`, async () => {
    const answer = later()
    const { store } = server([() => answer.promise])
    const done = store.request(HOME)
    store.reset()
    answer.settle({ findings: [] })
    await done
    expect(store.results.value).toEqual({})
  })
})

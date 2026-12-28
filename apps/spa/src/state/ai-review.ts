import { signal } from "@preact/signals"
import { type } from "arktype"
import type { RetryOptions } from "@spy4x/realtime/calls"
import { type InsightFinding, REVIEW_MAX_FINDINGS } from "@domain/insights"
import type { AiReviewFailure, AiReviewResult } from "@ui/transactions/ai-review.tsx"
import { callQueryOverHttp } from "../modules.ts"
import { refusalCode } from "./recurring-refusal.ts"

/**
 * One try, and up to two and a half minutes for it: a provider can take a minute or two to answer.
 * A review is paid for per call, so it is never sent again by itself; one try stops the retries,
 * and going over HTTP alone ({@link callQueryOverHttp}) stops the resend after a dropped socket.
 */
export const AI_REVIEW_CALL: RetryOptions = { attempts: 1, timeoutMs: 150_000 }

/** `insights.review`'s payload as the page sends it: the server adds who asks. */
export interface AiReviewPayload {
  groupId: string
  /** The device's language, for a person whose preferences follow each device. */
  language?: string
}

/** What the AI review store needs from the outside. Injected so tests need no socket. */
export interface AiReviewDependencies {
  query(name: string, payload: AiReviewPayload, options: RetryOptions): Promise<unknown>
  /** Whether the browser believes it is online. */
  online(): boolean
  now(): Date
}

/** The shape of a finding the screen draws; the server builds the rest of each fact. */
const findingsSchema = type({
  findings: type({
    factId: `string`,
    title: `string`,
    text: `string`,
    fact: {
      id: `string`,
      kind: `1 | 2 | 3 | 4`,
      filter: { categoryId: `string | null`, from: `string`, to: `string` },
    },
  }).array(),
})

/** The refusals the screen names; anything else reads "Couldn't get the review". */
const NAMED: readonly string[] = [
  `HOUSEHOLD_LIMIT`,
  `SERVER_LIMIT`,
  `AI_OFF`,
  `AI_UNAVAILABLE`,
  `PROVIDER_FAILED`,
] satisfies AiReviewFailure[]

function failureOf(cause: unknown, online: boolean): AiReviewFailure {
  const code = refusalCode(cause)
  if (code !== null && NAMED.includes(code)) return code as AiReviewFailure
  return online ? `OTHER` : `OFFLINE`
}

/**
 * Each group's AI review for this session: the request in flight and its answer, kept in memory
 * so the answer waits when the person leaves the overview, and gone on a reload or sign-out.
 * A press while one is in flight sends nothing: every review counts toward a monthly allowance.
 */
export function createAiReviewStore(dependencies: AiReviewDependencies) {
  const results = signal<Readonly<Record<string, AiReviewResult>>>({})
  /** Moves on reset, so an answer for a signed-out person is dropped. */
  let generation = 0

  function set(groupId: string, result: AiReviewResult): void {
    results.value = { ...results.value, [groupId]: result }
  }

  /** Asks for a review of `groupId`, written in `language`. */
  async function request(groupId: string, language?: string): Promise<void> {
    if (results.value[groupId]?.status === `loading`) return
    const started = generation
    set(groupId, { status: `loading` })
    let result: AiReviewResult
    try {
      const payload: AiReviewPayload = language ? { groupId, language } : { groupId }
      const sent = await dependencies.query(`insights.review`, payload, AI_REVIEW_CALL)
      const answer = findingsSchema(sent)
      if (answer instanceof type.errors) throw new Error(`insights.review answered something else`)
      const findings = answer.findings.slice(0, REVIEW_MAX_FINDINGS) as InsightFinding[]
      result = { status: `ready`, findings, at: dependencies.now() }
    } catch (cause) {
      result = { status: `failed`, failure: failureOf(cause, dependencies.online()) }
    }
    if (started === generation) set(groupId, result)
  }

  /** Forgets why `groupId`'s last review failed, so the person can ask again. */
  function forgetFailure(groupId: string): void {
    if (results.value[groupId]?.status !== `failed`) return
    const { [groupId]: _failed, ...others } = results.value
    results.value = others
  }

  function reset(): void {
    generation++
    results.value = {}
  }

  return { results, request, forgetFailure, reset }
}

export type AiReviewStore = ReturnType<typeof createAiReviewStore>

export const aiReviewStore = createAiReviewStore({
  query: (name, payload, options) => callQueryOverHttp(name, payload, options),
  online: () => navigator.onLine,
  now: () => new Date(),
})

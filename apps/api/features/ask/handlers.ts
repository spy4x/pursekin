import type { QueryHandler } from "@spy4x/platform/cqrs"
import { answerFromRecords } from "@spy4x/integrations/cited-answer"
import { type ChatClient, chatJson, type LlmErrorCode } from "@spy4x/integrations/llm"
import { isoDateInTz } from "@spy4x/time/tz"
import {
  ASK_MAX_RECORDS,
  type AskAnswerQuery,
  type AskAnswerResult,
  type AskCounter,
  AskError,
  askPlanSchema,
  type AskSearchSource,
  buildAskFacts,
  formatAskRecord,
  planMessages,
  resolveSearchPlan,
} from "@domain/ask"
import { groupTimeZone } from "@domain/groups"
import { AccessError } from "@domain/identity"
import type { HouseholdSettings } from "@domain/money"
import type { GroupRoleLookup } from "@domain/notes"
import { assertCanReadTransactions } from "@domain/transactions"
import type { AiCaps } from "@server/money/ai-setup.ts"

/** Cap on the search-plan reply tokens. */
export const ASK_PLAN_MAX_TOKENS = 1_000

/** Cap on the cited-answer reply tokens. */
export const ASK_ANSWER_MAX_TOKENS = 2_000

/** Replies the provider returned that are no answer: `answerFromRecords` reports `invalid-reply`. */
const NO_REPLY: ReadonlySet<LlmErrorCode> = new Set([`invalid-reply`, `empty-reply`, `truncated`])

/** What `ask.answer` needs from the app. */
export interface AskHandlerDependencies {
  groups: GroupRoleLookup
  settings: { get(groupId: string): Promise<Pick<HouseholdSettings, `aiAsk`>> }
  ai: { client: ChatClient; ask: AiCaps } | null
  counter: AskCounter
  source: AskSearchSource
  timeZoneOf(groupId: string): Promise<string | null>
  language(userId: number): Promise<string | null>
  /** Told only a fixed error code, never the question, ledger text, or provider reply. */
  log?(message: string): void
  now: () => Date
}

/**
 * `ask.answer`: answers a question from the household's live ledger entries.
 *
 * Refuses in this order before reading, counting or calling the provider: non-member
 * (`GROUP_NOT_FOUND`), operator view-as session (`VIEW_ONLY`), no server AI provider
 * (`AI_UNAVAILABLE`), household Ask switch off (`AI_OFF`), exhausted monthly cap
 * (`HOUSEHOLD_LIMIT` or `SERVER_LIMIT`). One question is counted once before the first model call
 * and never refunded.
 */
export function createAskAnswerHandler(
  dependencies: AskHandlerDependencies,
): QueryHandler<AskAnswerQuery> {
  const { groups, settings, ai, counter, source, now } = dependencies
  return async ({ data }): Promise<AskAnswerResult> => {
    assertCanReadTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    if (data.actor.viewAs) {
      throw new AccessError(`VIEW_ONLY`, `A view-as session may not ask Pursekin`)
    }
    if (ai === null) {
      throw new AskError(`AI_UNAVAILABLE`, `This server has no AI provider`)
    }
    const household = await settings.get(data.groupId)
    if (!household.aiAsk) {
      throw new AskError(`AI_OFF`, `The household has not turned on Ask Pursekin`)
    }

    const instant = now()
    const timeZone = groupTimeZone({ timeZone: await dependencies.timeZoneOf(data.groupId) })
    const today = isoDateInTz(instant, timeZone)
    const utcDay = instant.toISOString().slice(0, 10)
    const utcMonth = `${utcDay.slice(0, 7)}-01`
    const language = (await dependencies.language(data.actor.userId)) ?? data.language ?? `en`
    const categories = await source.categories(data.groupId)

    const reserved = await counter.reserve(data.groupId, utcMonth, utcDay, ai.ask)
    if (reserved === `household`) {
      throw new AskError(`HOUSEHOLD_LIMIT`, `The household used its Ask questions this month`)
    }
    if (reserved === `server`) {
      throw new AskError(`SERVER_LIMIT`, `This server used its Ask questions this month`)
    }

    const planned = await chatJson(ai.client, {
      messages: planMessages(data.question, today, categories, language),
      schema: askPlanSchema,
      maxTokens: ASK_PLAN_MAX_TOKENS,
    })
    if (!planned.success) {
      dependencies.log?.(`ask.answer: the AI provider call failed (${planned.error.code})`)
      throw new AskError(`PROVIDER_FAILED`, `The AI provider did not answer`)
    }

    const resolved = resolveSearchPlan(planned.output.value, categories)
    let searchResult = await source.search(data.groupId, resolved, ASK_MAX_RECORDS)
    if (
      searchResult.matchedCount === 0 &&
      resolved.terms.length > 0 &&
      (resolved.categoryIds.length > 0 || resolved.from !== null || resolved.to !== null)
    ) {
      searchResult = await source.search(
        data.groupId,
        { ...resolved, terms: [] },
        ASK_MAX_RECORDS,
      )
    }
    if (searchResult.matchedCount === 0) {
      return { status: `not-found`, matchedCount: 0, sentCount: 0, totals: [] }
    }

    const cited = await answerFromRecords(data.question, {
      records: searchResult.entries.map(formatAskRecord),
      facts: buildAskFacts(searchResult.matchedCount, searchResult.totals, today, language),
      propose: async ({ instructions, data: content, schema }) => {
        const reply = await chatJson(ai.client, {
          messages: [{ role: `system`, content: instructions }, { role: `user`, content }],
          schema,
          maxTokens: ASK_ANSWER_MAX_TOKENS,
        })
        if (reply.success) return reply.output.value
        if (NO_REPLY.has(reply.error.code)) return null
        dependencies.log?.(`ask.answer: the AI provider call failed (${reply.error.code})`)
        throw new AskError(`PROVIDER_FAILED`, `The AI provider did not answer`)
      },
    })
    if (!cited.ok) {
      if (cited.error.code === `not-found` || cited.error.code === `no-records`) {
        return {
          status: `not-found`,
          matchedCount: searchResult.matchedCount,
          sentCount: cited.error.code === `no-records` ? 0 : searchResult.entries.length,
          totals: searchResult.totals,
        }
      }
      dependencies.log?.(`ask.answer: the AI provider call failed (${cited.error.code})`)
      throw new AskError(`PROVIDER_FAILED`, `The AI provider did not answer`)
    }
    return {
      status: `answered`,
      answer: cited.value.answer,
      sourceIds: cited.value.sourceIds,
      matchedCount: searchResult.matchedCount,
      sentCount: cited.value.sentRecords,
      totals: searchResult.totals,
    }
  }
}

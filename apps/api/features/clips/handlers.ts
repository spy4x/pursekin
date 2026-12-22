import type { CommandHandler } from "@spy4x/platform/cqrs"
import { type ChatClient, chatJson, type LlmErrorCode } from "@spy4x/integrations/llm"
import { type ProposePurchase, readPurchase } from "@spy4x/bank-statements/purchase"
import type { AiReviewCounter } from "@domain/insights"
import type { HouseholdSettings } from "@domain/money"
import type { GroupRoleLookup } from "@domain/notes"
import {
  assertCanWriteTransactions,
  ClipError,
  type ClipReadCommand,
  type ClipReadResult,
} from "@domain/transactions"
import type { AiCaps } from "@server/money/ai-setup.ts"

/** The cap on the reply's tokens: one purchase of up to 50 items, as short JSON. */
export const CLIP_READ_MAX_TOKENS = 2_000

/**
 * What the clip read needs: the actor's role, the household's AI switch, the server's AI provider
 * (`null` when none is set), the monthly counter of clip reads, and the clock for the month.
 */
export interface ClipHandlerDependencies {
  groups: GroupRoleLookup
  settings: { get(groupId: string): Promise<Pick<HouseholdSettings, `aiReview`>> }
  ai: { client: ChatClient; clips: AiCaps } | null
  counter: AiReviewCounter
  /** Told the client's error code when a provider call fails: a fixed word, never the reply. */
  log?(message: string): void
  now: () => Date
}

/** Replies the provider gave that are no purchase: `readPurchase` refuses them as `invalid-reply`. */
const NO_REPLY: ReadonlySet<LlmErrorCode> = new Set([`invalid-reply`, `empty-reply`, `truncated`])

/**
 * `clip.read`: a draft expense from the visible text of an order or billing page; nothing is
 * saved. Refuses, in this order, before anything is counted or sent: a stranger
 * (`GROUP_NOT_FOUND`), a member who may not add entries (`ROLE_INSUFFICIENT`), a server with no AI
 * provider (`AI_UNAVAILABLE`) and a household whose AI switch is off (`AI_OFF`). Blank text is
 * refused as `empty-text` without a count. Otherwise one read is counted against the household's
 * and the server's monthly caps (`HOUSEHOLD_LIMIT`, `SERVER_LIMIT`) before the one call, which is
 * never retried. A failed call keeps its count (`PROVIDER_FAILED`).
 */
export function createClipReadHandler(
  dependencies: ClipHandlerDependencies,
): CommandHandler<ClipReadCommand> {
  const { groups, settings, ai, counter, now } = dependencies
  return async ({ data }): Promise<ClipReadResult> => {
    assertCanWriteTransactions(await groups.roleOf(data.groupId, data.actor.userId))
    if (ai === null) throw new ClipError(`AI_UNAVAILABLE`, `This server has no AI provider`)
    if (!(await settings.get(data.groupId)).aiReview) {
      throw new ClipError(`AI_OFF`, `The household has not turned on AI`)
    }
    const month = `${now().toISOString().slice(0, 7)}-01`
    const propose: ProposePurchase = async ({ instructions, page, schema }) => {
      const reserved = await counter.reserve(data.groupId, month, ai.clips)
      if (reserved === `household`) {
        throw new ClipError(`HOUSEHOLD_LIMIT`, `The household used its AI reads this month`)
      }
      if (reserved === `server`) {
        throw new ClipError(`SERVER_LIMIT`, `This server used its AI reads this month`)
      }
      const result = await chatJson(ai.client, {
        messages: [{ role: `system`, content: instructions }, { role: `user`, content: page }],
        schema,
        maxTokens: CLIP_READ_MAX_TOKENS,
      })
      if (result.success) return result.output.value
      if (NO_REPLY.has(result.error.code)) return null
      dependencies.log?.(`clip.read: the AI provider call failed (${result.error.code})`)
      throw new ClipError(`PROVIDER_FAILED`, `The AI provider did not answer`)
    }
    const read = await readPurchase(data.text, { propose })
    return read.ok
      ? { status: `read`, draft: read.value }
      : { status: `refused`, failure: read.error.code }
  }
}

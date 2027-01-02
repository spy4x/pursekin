import type { CommandHandler } from "@spy4x/platform/cqrs"
import { type ChatClient, chatJson, type LlmErrorCode } from "@spy4x/integrations/llm"
import { readEntry } from "@spy4x/bank-statements/entry"
import type { Type } from "arktype"
import { isCurrencyCode } from "@spy4x/platform/universal/money-core"
import type { ListedAccount } from "@domain/accounts"
import type { Category } from "@domain/categories"
import { type ProposePurchase, readPurchase } from "@spy4x/bank-statements/purchase"
import type { AiReviewCounter } from "@domain/insights"
import type { HouseholdSettings } from "@domain/money"
import type { GroupRoleLookup } from "@domain/notes"
import {
  assertCanWriteTransactions,
  categoryFitsKind,
  ClipError,
  type ClipReadCommand,
  type ClipReadResult,
  type EntryReadCommand,
  type EntryReadResult,
  TransactionKind,
} from "@domain/transactions"
import type { AiCaps } from "@server/money/ai-setup.ts"

/** The cap on the reply's tokens: one purchase of up to 50 items, as short JSON. */
export const CLIP_READ_MAX_TOKENS = 2_000

/** The cap on the reply's tokens: one typed entry, as short JSON. */
const ENTRY_READ_MAX_TOKENS = 1_000

/**
 * What the clip read needs: the actor's role, the household's AI switch, the server's AI provider
 * (`null` when none is set), the monthly counter of purchase and entry reads, and the clock for the
 * month.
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

/**
 * What the entry read needs: the clip read's, the household's base currency, and its accounts and
 * categories.
 */
export interface EntryHandlerDependencies extends ClipHandlerDependencies {
  settings: {
    get(groupId: string): Promise<Pick<HouseholdSettings, `aiReview` | `baseCurrency`>>
  }
  accounts: {
    list(groupId: string): Promise<Pick<ListedAccount, `id` | `name` | `currency` | `archivedAt`>[]>
  }
  categories: {
    list(groupId: string): Promise<Pick<Category, `id` | `name` | `kind` | `archivedAt`>[]>
  }
}

/** Replies the provider gave that are no answer: the readers refuse them as `invalid-reply`. */
const NO_REPLY: ReadonlySet<LlmErrorCode> = new Set([`invalid-reply`, `empty-reply`, `truncated`])

/**
 * What every read of typed or page text does around its one provider call. Refuses, in this order,
 * before anything is counted or sent: a stranger (`GROUP_NOT_FOUND`), a member who may not add
 * entries (`ROLE_INSUFFICIENT`), a server with no AI provider (`AI_UNAVAILABLE`) and a household
 * whose AI switch is off (`AI_OFF`). The returned call counts one read against the household's and
 * the server's monthly caps (`HOUSEHOLD_LIMIT`, `SERVER_LIMIT`), which purchase and entry reads
 * share, then sends once and never retries. A failed call keeps its count (`PROVIDER_FAILED`); a
 * reply that is no answer comes back as `null`.
 */
async function countedRead<Settings extends Pick<HouseholdSettings, `aiReview`>>(
  dependencies: Omit<ClipHandlerDependencies, `settings`> & {
    settings: { get(groupId: string): Promise<Settings> }
  },
  { groupId, actor }: { groupId: string; actor: { userId: number } },
  operation: `clip.read` | `entry.read`,
  maxTokens: number,
) {
  const { groups, settings, ai, counter, now } = dependencies
  assertCanWriteTransactions(await groups.roleOf(groupId, actor.userId))
  if (ai === null) throw new ClipError(`AI_UNAVAILABLE`, `This server has no AI provider`)
  const household = await settings.get(groupId)
  if (!household.aiReview) throw new ClipError(`AI_OFF`, `The household has not turned on AI`)
  const month = `${now().toISOString().slice(0, 7)}-01`
  const call = async <T>(instructions: string, content: string, schema: Type<T>) => {
    const reserved = await counter.reserve(groupId, month, ai.clips)
    if (reserved === `household`) {
      throw new ClipError(`HOUSEHOLD_LIMIT`, `The household used its AI reads this month`)
    }
    if (reserved === `server`) {
      throw new ClipError(`SERVER_LIMIT`, `This server used its AI reads this month`)
    }
    const result = await chatJson(ai.client, {
      messages: [{ role: `system`, content: instructions }, { role: `user`, content }],
      schema,
      maxTokens,
    })
    if (result.success) return result.output.value
    if (NO_REPLY.has(result.error.code)) return null
    dependencies.log?.(`${operation}: the AI provider call failed (${result.error.code})`)
    throw new ClipError(`PROVIDER_FAILED`, `The AI provider did not answer`)
  }
  return { household, call }
}

/**
 * `clip.read`: a draft expense from the visible text of an order or billing page; nothing is
 * saved. Refused as {@link countedRead} says. Blank text is refused as `empty-text` without a
 * count.
 */
export function createClipReadHandler(
  dependencies: ClipHandlerDependencies,
): CommandHandler<ClipReadCommand> {
  return async ({ data }): Promise<ClipReadResult> => {
    const { call } = await countedRead(dependencies, data, `clip.read`, CLIP_READ_MAX_TOKENS)
    const propose: ProposePurchase = ({ instructions, page, schema }) =>
      call(instructions, page, schema)
    const read = await readPurchase(data.text, { propose })
    return read.ok
      ? { status: `read`, draft: read.value }
      : { status: `refused`, failure: read.error.code }
  }
}

/**
 * A reply naming no currency and exactly one account in an ISO currency takes that currency, as
 * choosing the account in the form does. Done before `readEntry` counts the amount's decimals.
 */
function withAccountCurrency(
  reply: unknown,
  accounts: readonly { name: string; currency: string }[],
): unknown {
  if (typeof reply !== `object` || reply === null) return reply
  const { account, currency } = reply as { account?: unknown; currency?: unknown }
  const named = accounts.filter((one) => one.name === account)
  if (currency != null || named.length !== 1 || !isCurrencyCode(named[0].currency)) return reply
  return { ...reply, currency: named[0].currency }
}

/**
 * `entry.read`: a draft income or expense from one typed line; nothing is saved. Refused as
 * {@link countedRead} says, before the household's accounts and categories are read. The provider
 * is sent the line, the day, the currency and the names of the live accounts and categories.
 */
export function createEntryReadHandler(
  dependencies: EntryHandlerDependencies,
): CommandHandler<EntryReadCommand> {
  return async ({ data }): Promise<EntryReadResult> => {
    const { household, call } = await countedRead(
      dependencies,
      data,
      `entry.read`,
      ENTRY_READ_MAX_TOKENS,
    )
    const accounts = (await dependencies.accounts.list(data.groupId))
      .filter((account) => account.archivedAt === null)
    const categories = (await dependencies.categories.list(data.groupId))
      .filter((category) => category.archivedAt === null)
    const read = await readEntry(data.text, {
      propose: async ({ instructions, data: content, schema }) =>
        withAccountCurrency(await call(instructions, content, schema), accounts),
      today: data.today,
      defaultCurrency: data.currency ?? household.baseCurrency,
      accounts: accounts.map((account) => account.name),
      categories: categories.map((category) => category.name),
    })
    if (!read.ok) return { status: `refused`, failure: read.error.code }
    const { account, category, kind: spent, ...draft } = read.value
    const kind = spent === `income` ? TransactionKind.INCOME : TransactionKind.EXPENSE
    const chosen = categories.find((one) => one.name === category)
    return {
      status: `read`,
      draft: {
        ...draft,
        kind,
        accountId: accounts.find((one) => one.name === account)?.id ?? null,
        categoryId: chosen && categoryFitsKind(kind, chosen.kind) ? chosen.id : null,
      },
    }
  }
}

import type { CommandHandler, QueryHandler } from "@spy4x/platform/cqrs"
import { chatJson, type LlmErrorCode } from "@spy4x/integrations/llm"
import { StatementError } from "@spy4x/bank-statements"
import type { ProposeProfile } from "@spy4x/bank-statements/infer"
import type { GroupRole } from "@domain/groups"
import { assertCanSeeImport, ImportError, ImportStatus, type ImportSummary } from "@domain/imports"
import type { AiReviewCounter } from "@domain/insights"
import {
  BANK_STATEMENT_IMPORT_KIND,
  type ColumnQuestion,
  MAP_COLUMNS,
  StatementAiError,
  type StatementAiPayload,
  type StatementAiResult,
  type StatementAiSample,
  type StatementAiSampleQuery,
  type StatementAiSendCommand,
} from "@domain/transactions"
import {
  assertMayAct,
  type PostgresImportRepository,
} from "@server/imports/postgres-import-repository.ts"
import { type AiSetup, aiTargetKey } from "@server/money/ai-setup.ts"
import {
  AI_READ_MAX_TOKENS,
  aiReadPrompt,
  inferStatementProfile,
} from "@server/transactions/statement-ai-read.ts"
import { answerOf } from "@server/transactions/statement-file.ts"
import {
  statementImportKind,
  type StatementOptions,
} from "@server/transactions/statement-import.ts"

/**
 * What the AI read needs: the actor's role, the imports, the stored file, the server's AI provider
 * (`null` when none is set), the monthly counter of AI reads, and the clock for the month.
 */
export interface StatementAiHandlerDependencies {
  /** The actor's role in the group, from Postgres; `null` for a stranger. */
  roleOf(groupId: string, userId: number): Promise<GroupRole | null>
  imports: Pick<PostgresImportRepository, `get` | `requestRead`>
  /** The import's stored file, `null` when it is gone. */
  file(groupId: string, importId: string): Promise<Uint8Array | null>
  ai:
    | (Pick<AiSetup, `provider` | `client` | `imports`> & {
      host?: string | null
      displayProvider?: string
    })
    | null
  counter: AiReviewCounter
  /** Told the client's error code when a provider call fails: a fixed word, never the reply. */
  log?(message: string): void
  now: () => Date
}

/** Replies the provider gave that are no profile: `inferProfile` refuses them as `invalid-reply`. */
const NO_PROFILE: ReadonlySet<LlmErrorCode> = new Set([`invalid-reply`, `empty-reply`, `truncated`])

/** The import that asks its columns, with what the AI read needs of it. */
interface Asking {
  found: ImportSummary
  options: StatementOptions
  question: ColumnQuestion
  bytes: Uint8Array
  ai: NonNullable<StatementAiHandlerDependencies[`ai`]>
}

/**
 * Refuses, in this order, before anything is counted or sent: a stranger or a member who may not
 * see the import (`ImportError`, as the import's own requests do), an import of another kind, a
 * member whose role may not add entries (`ROLE_INSUFFICIENT`), a server with no AI provider
 * (`AI_UNAVAILABLE`), and an import that is not asking for its CSV columns (`VERSION_CONFLICT`).
 */
async function asking(
  dependencies: StatementAiHandlerDependencies,
  data: StatementAiPayload,
): Promise<Asking> {
  const { groupId, importId, actor } = data
  const role = await dependencies.roleOf(groupId, actor.userId)
  assertCanSeeImport(role, actor.userId, actor.userId)
  const found = await dependencies.imports.get(groupId, importId)
  if (!found || found.kind !== BANK_STATEMENT_IMPORT_KIND.id) {
    throw new ImportError(`ITEM_NOT_FOUND`, `Import not found`)
  }
  assertMayAct(role, statementImportKind, found.userId, actor.userId)
  const { ai } = dependencies
  if (ai === null) throw new StatementAiError(`AI_UNAVAILABLE`, `This server has no AI provider`)
  const bytes = found.status === ImportStatus.NEEDS_INPUT && found.input?.reason === MAP_COLUMNS
    ? await dependencies.file(groupId, importId)
    : null
  if (!bytes) {
    throw new ImportError(`VERSION_CONFLICT`, `The statement is not asking for its columns`)
  }
  const options = found.options as StatementOptions
  return { found, options, question: found.input!.payload as ColumnQuestion, bytes, ai }
}

/** A file refused whole, in words that quote nothing from it. */
function refusedWhole(error: unknown): never {
  if (error instanceof StatementError) {
    throw new ImportError(`IMPORT_REFUSED`, `The file cannot be read as a bank statement`)
  }
  throw error
}

/**
 * `statement.aiSample`: the provider's name, its target key and the exact prompt `statement.aiSend`
 * would send, or `null` for no prompt. Made by the same function as the send, with a model that
 * answers nothing, so it sends nothing and counts nothing.
 */
export function createStatementAiSampleHandler(
  dependencies: StatementAiHandlerDependencies,
): QueryHandler<StatementAiSampleQuery> {
  return async ({ data }): Promise<StatementAiSample> => {
    const { bytes, options, ai } = await asking(dependencies, data)
    const prompt = await aiReadPrompt(bytes, options.currency).catch(refusedWhole)
    return {
      provider: ai.displayProvider ?? ai.provider,
      target: aiTargetKey({ provider: ai.provider, host: ai.host ?? null }),
      prompt,
    }
  }
}

/**
 * `statement.aiSend`: the person's go-ahead after seeing the sample. After the refusals of
 * {@link asking}, `inferProfile` runs; only when no built-in profile and no guess reads the file
 * is one read counted against the household's and the server's monthly caps (`HOUSEHOLD_LIMIT`,
 * `SERVER_LIMIT`), in its own transaction, before the one call, which is never retried. A failed
 * call keeps its count (`PROVIDER_FAILED`). A proposal that reads the file and makes its balances
 * add up is the import's answer, marked as learned by AI, and the file is read again as the
 * options request reads it. Any other reply saves nothing: the import keeps asking, and the
 * answer names the failure with the proposal as a guess.
 */
export function createStatementAiSendHandler(
  dependencies: StatementAiHandlerDependencies,
): CommandHandler<StatementAiSendCommand> {
  return async ({ data }): Promise<StatementAiResult> => {
    const { found, options, question, bytes, ai } = await asking(dependencies, data)
    const currentTarget = aiTargetKey({ provider: ai.provider, host: ai.host ?? null })
    if (data.target !== undefined) {
      if (data.target !== currentTarget) {
        throw new StatementAiError(`PROVIDER_CHANGED`, `The server's AI provider changed`)
      }
    } else if (
      data.provider !== undefined && data.provider !== (ai.displayProvider ?? ai.provider)
    ) {
      throw new StatementAiError(`PROVIDER_CHANGED`, `The server's AI provider changed`)
    }
    const month = `${dependencies.now().toISOString().slice(0, 7)}-01`
    const propose: ProposeProfile = async ({ prompt, schema }) => {
      const reserved = await dependencies.counter.reserve(data.groupId, month, ai.imports)
      if (reserved === `household`) {
        throw new StatementAiError(`HOUSEHOLD_LIMIT`, `The household used its AI reads this month`)
      }
      if (reserved === `server`) {
        throw new StatementAiError(`SERVER_LIMIT`, `This server used its AI reads this month`)
      }
      const result = await chatJson(ai.client, {
        messages: [{ role: `user`, content: prompt }],
        schema,
        maxTokens: AI_READ_MAX_TOKENS,
      })
      if (result.success) return result.output.value
      if (NO_PROFILE.has(result.error.code)) return null
      dependencies.log?.(`statement.aiSend: the AI provider call failed (${result.error.code})`)
      throw new StatementAiError(`PROVIDER_FAILED`, `The AI provider did not answer`)
    }
    const inferred = await inferStatementProfile(bytes, options.currency, propose)
      .catch(refusedWhole)
    if (!inferred.ok) {
      const { error } = inferred
      const guess = `profile` in error ? answerOf(error.profile, question.headerKey) : null
      return { status: `refused`, failure: error.code, guess }
    }
    if (inferred.value.source === `standard`) {
      throw new ImportError(`VERSION_CONFLICT`, `The statement is not asking for its columns`)
    }
    const answer = answerOf(inferred.value.profile, question.headerKey)
    try {
      const reading = await dependencies.imports.requestRead(
        data.groupId,
        found.id,
        data.actor.userId,
        {
          accountId: options.accountId,
          expenseCategoryId: options.expenseCategoryId,
          incomeCategoryId: options.incomeCategoryId,
          ...answer,
          ...(inferred.value.source === `model` ? { learnedBy: `ai` } : {}),
        },
      )
      return { status: `read`, import: reading }
    } catch (error) {
      // A proposal the question cannot take, such as a column past the asked header on its line.
      if (error instanceof ImportError && error.code === `INVALID_REQUEST`) {
        return { status: `refused`, failure: `not-asked`, guess: answer }
      }
      throw error
    }
  }
}

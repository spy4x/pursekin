/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { Actor } from "@domain/identity"
import { ClipError, ClipReadCommand, EntryReadCommand } from "@domain/transactions"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { readAiSetup } from "@server/money/ai-setup.ts"
import { PostgresHouseholdSettingsRepository } from "@server/money/postgres-household-settings-repository.ts"
import {
  AI_CLIP_COUNTS,
  PostgresAiReviewCounter,
} from "@server/money/postgres-insights-repository.ts"
import {
  createClipReadHandler,
  createEntryReadHandler,
} from "../../apps/api/features/clips/handlers.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The typed line's read against a real Postgres built from schema.sql: the real role lookup,
 * household settings, account and category lists and the monthly counts in `ai_clip_counts`, which
 * the purchase read counts in too. The provider is a fake `fetch`. Needs "DB_HOST", "DB_USER",
 * "DB_PASS" and "DB_NAME" (recipe in docs/handoff.md); it fails when they are missing.
 */

/** One reply both readers take: each ignores the other's fields. */
const REPLY = {
  found: true,
  kind: `expense`,
  amount: `4.50`,
  total: `4.50`,
  currency: `EUR`,
  account: `Card`,
  category: `Food`,
}

Deno.test(`a purchase read and an entry read use up a household cap of 2, saving nothing`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await sql`INSERT INTO household_settings (group_id, ai_review) VALUES (${groupId}, true)`
    const accountId = uuidV7()
    const categoryId = uuidV7()
    await sql`
      INSERT INTO accounts (id, group_id, name, kind, currency, starting_balance, change_sequence)
      VALUES (${accountId}, ${groupId}, 'Card', 1, 'EUR', 0, 1)
    `
    await sql`
      INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
      VALUES (${categoryId}, ${groupId}, 'Food', 1, 'shopping-cart', '#7c3aed', 1)
    `
    const rows = async () =>
      (await sql<{ rows: number }[]>`SELECT count(*)::int AS rows FROM transactions`)[0].rows
    const before = await rows()

    let sent = 0
    const fetch = () => {
      sent++
      return Promise.resolve(Response.json({
        choices: [{
          index: 0,
          finish_reason: `stop`,
          message: { role: `assistant`, content: JSON.stringify(REPLY) },
        }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }))
    }
    const values: Record<string, string> = {
      AI_PROVIDER: `deepseek`,
      AI_API_KEY: `sk-test`,
      AI_MODEL: `test-model`,
      AI_CLIPS_PER_HOUSEHOLD_MONTH: `2`,
    }
    const dependencies = {
      groups: {
        roleOf: async (group: string, userId: number) =>
          (await sql<{ role: number }[]>`
            SELECT role FROM group_members WHERE group_id = ${group} AND user_id = ${userId}
          `)[0]?.role ?? null,
      },
      settings: new PostgresHouseholdSettingsRepository(sql),
      accounts: new PostgresAccountRepository(sql),
      categories: new PostgresCategoryRepository(sql),
      ai: readAiSetup({ get: (name) => values[name] }, fetch),
      counter: new PostgresAiReviewCounter(sql, AI_CLIP_COUNTS),
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    }
    const actor = { userId: editor } as Actor
    const readClip = () =>
      createClipReadHandler(dependencies)(
        new ClipReadCommand({ actor, groupId, text: `Total paid: 4.50` }),
      )
    const readEntry = () =>
      createEntryReadHandler(dependencies)(
        new EntryReadCommand({ actor, groupId, text: `coffee 4.50 card`, today: `2026-11-15` }),
      )

    expect((await readClip()).status).toBe(`read`)
    const entry = await readEntry()
    expect(entry.status === `read` && [entry.draft.accountId, entry.draft.categoryId])
      .toEqual([accountId, categoryId])
    for (const read of [readEntry, readClip]) {
      const refusal = await Promise.resolve(read()).catch((error: unknown) => error)
      expect((refusal as ClipError).code).toBe(`HOUSEHOLD_LIMIT`)
    }
    expect(sent).toBe(2)
    expect(await sql`SELECT reads FROM ai_clip_counts WHERE group_id = ${groupId}`)
      .toEqual([{ reads: 2 }])
    expect(await rows()).toBe(before)
  })
})

Deno.test(`an entry read is refused with AI_OFF when the AI provider changed`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await sql`
      INSERT INTO household_settings (group_id, ai_review, ai_review_provider, ai_review_host)
      VALUES (${groupId}, true, 'ollama', 'ollama:11434')
    `
    let sent = 0
    const values: Record<string, string> = {
      AI_PROVIDER: `deepseek`,
      AI_API_KEY: `sk-test`,
      AI_MODEL: `test-model`,
    }
    const ai = readAiSetup({ get: (name) => values[name] }, () => {
      sent++
      return Promise.reject(new Error(`should not be called`))
    })!
    const handler = createEntryReadHandler({
      groups: {
        roleOf: async (group: string, userId: number) =>
          (await sql<{ role: number }[]>`
            SELECT role FROM group_members WHERE group_id = ${group} AND user_id = ${userId}
          `)[0]?.role ?? null,
      },
      settings: new PostgresHouseholdSettingsRepository(sql, {
        provider: ai.provider,
        host: ai.host,
      }),
      accounts: new PostgresAccountRepository(sql),
      categories: new PostgresCategoryRepository(sql),
      ai,
      counter: new PostgresAiReviewCounter(sql, AI_CLIP_COUNTS),
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    })
    const refusal = await handler(
      new EntryReadCommand({
        actor: { userId: editor } as Actor,
        groupId,
        text: `coffee 4.50 card`,
        today: `2026-11-15`,
      }),
    ).catch((error: unknown) => error) as ClipError
    expect(refusal.code).toBe(`AI_OFF`)
    expect(refusal.message).not.toMatch(/deepseek|ollama/i)
    expect(sent).toBe(0)
    expect(await sql`SELECT reads FROM ai_clip_counts WHERE group_id = ${groupId}`).toEqual([])
  })
})

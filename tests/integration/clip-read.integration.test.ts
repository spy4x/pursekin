/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import type postgres from "postgres"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { ApiTokenAccess } from "@domain/api-tokens"
import type { Actor } from "@domain/identity"
import { ClipReadCommand } from "@domain/transactions"
import { mintApiToken } from "@server/api-tokens/api-tokens.ts"
import { readAiSetup } from "@server/money/ai-setup.ts"
import { PostgresHouseholdSettingsRepository } from "@server/money/postgres-household-settings-repository.ts"
import {
  AI_CLIP_COUNTS,
  PostgresAiReviewCounter,
} from "@server/money/postgres-insights-repository.ts"
import { createSessionGate } from "../../apps/api/cqrs/session-gate.ts"
import { tokenMessagesOf } from "../../apps/api/cqrs/token-scope.ts"
import { createClipReadHandler } from "../../apps/api/features/clips/handlers.ts"
import { createClipsTokenResource } from "../../apps/api/features/clips/token-resource.ts"
import { OpenReads } from "../../apps/api/middlewares/open-reads.ts"
import { createTokenApiRoute } from "../../apps/api/routes/token-api.ts"
import { createApiTokens } from "../../apps/api/services/api-tokens.ts"
import { AppDbBase } from "../../apps/api/services/db-base.ts"
import type { APIContext } from "../../apps/api/_types.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The purchase read over the token API against a real Postgres built from schema.sql: real tokens
 * looked up by their hash, the real role lookup and household settings, and the monthly counts in
 * `ai_clip_counts`. The provider is a fake `fetch` that records each request. Needs "DB_HOST",
 * "DB_USER", "DB_PASS" and "DB_NAME" (recipe in docs/handoff.md); it fails when they are missing.
 */

const API = `http://app.example.com/api/v1`
const TOKEN_KEY = `integration-test-only-api-token-key-0123456789`
const PAGE = `Order #A-1 — Pfefferkorn Apotheke — Total paid: €12.50 — 4 March 2026`
const REPLY = {
  found: true,
  merchant: `Pfefferkorn Apotheke`,
  total: `12.50`,
  currency: `EUR`,
  date: `2026-03-04`,
  items: [],
  repeat: null,
}

/** The token route with only the clip resource, the fake provider and `env` over the defaults. */
function buildApp(sql: postgres.Sql, env: Record<string, string> = {}) {
  const sent: string[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push(await new Request(input, init).text())
    return Response.json({
      choices: [{
        index: 0,
        finish_reason: `stop`,
        message: { role: `assistant`, content: JSON.stringify(REPLY) },
      }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    })
  }
  const values: Record<string, string> = {
    AI_PROVIDER: `deepseek`,
    AI_API_KEY: `sk-test`,
    AI_MODEL: `test-model`,
    ...env,
  }
  const tokens = createApiTokens({
    db: new AppDbBase({ sql }),
    key: TOKEN_KEY,
    checkPassword: () => Promise.reject(new Error(`this test creates no token through the API`)),
    countPasswordCheck: (_userId, check) => check(),
    mayAuditRefusal: () => Promise.resolve(true),
    logError: (message, error) => {
      throw new Error(`${message}: ${error}`)
    },
  })
  const resources = [createClipsTokenResource()]
  const commands = new CommandBus()
  commands.use(createSessionGate([], tokenMessagesOf(resources)))
  commands.register(
    ClipReadCommand,
    createClipReadHandler({
      groups: {
        roleOf: async (groupId, userId) =>
          (await sql<{ role: number }[]>`
            SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
          `)[0]?.role ?? null,
      },
      settings: new PostgresHouseholdSettingsRepository(sql),
      ai: readAiSetup({ get: (name) => values[name] }, fetch),
      counter: new PostgresAiReviewCounter(sql, AI_CLIP_COUNTS),
      log: (message) => {
        throw new Error(`unexpected log: ${message}`)
      },
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    }),
  )
  const passThrough = (_c: unknown, next: () => Promise<void>) => next()
  const app = new Hono<APIContext>().basePath(`/api`)
  app.use(`*`, async (c, next) => (c.set(`requestId`, `req-test-1`), await next()))
  app.route(
    `/v1`,
    createTokenApiRoute({
      authenticate: (c, presented) => tokens.authenticate(c, presented),
      authenticateGrant: () => Promise.resolve(null),
      resourceMetadataUrl:
        `https://app.example.com/.well-known/oauth-protected-resource/api/v1/mcp`,
      commandBus: commands,
      queryBus: new QueryBus(),
      limitByIp: passThrough,
      limitByToken: passThrough,
      auditRefusal: (c, tokenId, reason) => tokens.auditRefusal(c, tokenId, reason),
      countCall: () => Promise.resolve(),
      openReads: new OpenReads(),
      reportError: (_c, error) => {
        throw error
      },
    }, resources),
  )
  const read = (secret: string, groupId: string) =>
    app.request(`${API}/groups/${groupId}/clips/read`, {
      method: `POST`,
      headers: {
        "content-type": `application/json`,
        authorization: `Bearer ${secret}`,
        "x-real-ip": `198.51.100.7`,
      },
      body: JSON.stringify({ text: PAGE }),
    })
  return { read, sent }
}

/** A live token of `userId` for `groupId`, stored as the API stores one: only its hash. */
async function token(
  sql: postgres.Sql,
  userId: number,
  groupId: string,
  access: ApiTokenAccess,
): Promise<string> {
  const { secret, hash } = await mintApiToken(TOKEN_KEY)
  await new AppDbBase({ sql }).apiTokens.create({
    id: uuidV7(),
    userId,
    groupId,
    name: `Clipper`,
    hash,
    access,
    expiresAt: null,
  })
  return secret
}

/** A team whose household turned its AI on. */
async function household(sql: postgres.Sql) {
  const members = await team(sql)
  await sql`INSERT INTO household_settings (group_id, ai_review) VALUES (${members.groupId}, true)`
  return members
}

async function reasonOf(response: Response): Promise<[number, string | undefined]> {
  const body = await response.json() as { error: { reason?: string } }
  return [response.status, body.error.reason]
}

async function counts(sql: postgres.Sql) {
  return await sql<{ groupId: string; month: string; reads: number }[]>`
    SELECT group_id, month::text, reads FROM ai_clip_counts
  `
}

Deno.test(`a read-write token gets a draft, counted once and nothing else saved`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await household(sql)
    const app = buildApp(sql)
    const response = await app.read(
      await token(sql, editor, groupId, ApiTokenAccess.WRITE),
      groupId,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: `read`,
      draft: {
        merchant: `Pfefferkorn Apotheke`,
        total: 1250,
        currency: `EUR`,
        date: `2026-03-04`,
        items: [],
        repeat: null,
      },
    })
    expect(app.sent.length).toBe(1)
    expect(await counts(sql)).toEqual([{ groupId, month: `2026-11-01`, reads: 1 }])
    const [{ entries }] = await sql<{ entries: number }[]>`
      SELECT count(*)::int AS entries FROM transactions WHERE group_id = ${groupId}
    `
    expect(entries).toBe(0)
  })
})

Deno.test(`a read-only token is refused without a provider call or a count`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await household(sql)
    const app = buildApp(sql)
    const response = await app.read(await token(sql, editor, groupId, ApiTokenAccess.READ), groupId)
    expect(await reasonOf(response)).toEqual([403, `TOKEN_SCOPE`])
    expect([app.sent, await counts(sql)]).toEqual([[], []])
  })
})

Deno.test(`a viewer's read-write token is refused without a provider call or a count`, async () => {
  await withSchema(async (sql) => {
    const { groupId, viewer } = await household(sql)
    const app = buildApp(sql)
    const response = await app.read(
      await token(sql, viewer, groupId, ApiTokenAccess.WRITE),
      groupId,
    )
    expect(await reasonOf(response)).toEqual([403, `ROLE_INSUFFICIENT`])
    expect([app.sent, await counts(sql)]).toEqual([[], []])
  })
})

Deno.test(`a household with its AI off is refused without a provider call`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    const app = buildApp(sql)
    const response = await app.read(
      await token(sql, editor, groupId, ApiTokenAccess.WRITE),
      groupId,
    )
    expect(await reasonOf(response)).toEqual([403, `AI_OFF`])
    expect([app.sent, await counts(sql)]).toEqual([[], []])
  })
})

Deno.test(`the household cap from the env refuses the read past it`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await household(sql)
    const app = buildApp(sql, { AI_CLIPS_PER_HOUSEHOLD_MONTH: `1` })
    const secret = await token(sql, editor, groupId, ApiTokenAccess.WRITE)
    expect((await app.read(secret, groupId)).status).toBe(200)
    expect(await reasonOf(await app.read(secret, groupId))).toEqual([403, `HOUSEHOLD_LIMIT`])
    expect(app.sent.length).toBe(1)
    expect(await counts(sql)).toEqual([{ groupId, month: `2026-11-01`, reads: 1 }])
  })
})

Deno.test(`a clip read is refused with AI_OFF when the AI provider changed`, async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await sql`
      INSERT INTO household_settings (group_id, ai_review, ai_review_provider, ai_review_host)
      VALUES (${groupId}, true, 'ollama', 'ollama:11434')
    `
    const db = new AppDbBase({ sql, aiTarget: { provider: `deepseek`, host: null } })
    let sent = 0
    const ai = readAiSetup(
      {
        get: (name) =>
          ({ AI_PROVIDER: `deepseek`, AI_API_KEY: `sk-test`, AI_MODEL: `test-model` })[name],
      },
      () => {
        sent++
        return Promise.reject(new Error(`should not be called`))
      },
    )!
    const handler = createClipReadHandler({
      groups: { roleOf: (g, u) => db.group.getForMember(g, u).then((m) => m?.role ?? null) },
      settings: db.householdSettings,
      ai,
      counter: new PostgresAiReviewCounter(sql, AI_CLIP_COUNTS),
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    })
    const refusal = await handler(
      new ClipReadCommand({ actor: { userId: editor } as Actor, groupId, text: PAGE }),
    ).catch((error: unknown) => error) as { code: string; message: string }
    expect(refusal.code).toBe(`AI_OFF`)
    expect(refusal.message).not.toMatch(/deepseek|ollama/i)
    expect(sent).toBe(0)
    expect(await counts(sql)).toEqual([])
  })
})

Deno.test(`the server cap from the env refuses another household's read past it`, async () => {
  await withSchema(async (sql) => {
    const first = await household(sql)
    const second = await household(sql)
    const app = buildApp(sql, { AI_CLIPS_SERVER_MONTH: `1` })
    const one = await token(sql, first.editor, first.groupId, ApiTokenAccess.WRITE)
    const two = await token(sql, second.editor, second.groupId, ApiTokenAccess.WRITE)
    expect((await app.read(one, first.groupId)).status).toBe(200)
    expect(await reasonOf(await app.read(two, second.groupId))).toEqual([403, `SERVER_LIMIT`])
    expect(app.sent.length).toBe(1)
  })
})

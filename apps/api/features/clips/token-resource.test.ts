import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { Hono } from "hono"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { FREE_PLAN_ID, PLANS, PRO_PLAN_ID } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import type { AiReviewCounter } from "@domain/insights"
import { CLIP_TEXT_MAX_CHARS, ClipReadCommand } from "@domain/transactions"
import { readAiSetup } from "@server/money/ai-setup.ts"
import { testUsage } from "../../../../libs/domain/billing/test-plans.ts"
import { createEntitlementGate } from "../../cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../../cqrs/entitlement-needs.ts"
import { createSessionGate } from "../../cqrs/session-gate.ts"
import { tokenMessagesOf } from "../../cqrs/token-scope.ts"
import { OpenReads } from "../../middlewares/open-reads.ts"
import { createTokenApiRoute } from "../../routes/token-api.ts"
import type { APIContext } from "../../_types.ts"
import { apiError } from "../../_testing/api-error.ts"
import {
  API,
  errorCode,
  groupId,
  headers,
  OWNER,
  READER,
  TOKENS,
  VIEWER_WRITER,
  viewerGroupId,
  WRITER,
} from "../../_testing/token-api-app.ts"
import { createClipReadHandler } from "./handlers.ts"
import { createClipsTokenResource } from "./token-resource.ts"

/**
 * The clip read's token route over the real session gate, token scope and handler: only the role
 * lookup, the household settings, the counter and the provider's `fetch` are stand-ins.
 * `tests/integration/clip-read.integration.test.ts` runs it over Postgres and real tokens.
 */

const PAGE = `Order #A-1 — Pfefferkorn Apotheke — Total paid: $12.50 — 4 March 2026`

const REPLY = {
  found: true,
  merchant: `Pfefferkorn Apotheke`,
  total: `12.50`,
  currency: `USD`,
  date: `2026-03-04`,
  items: [],
  repeat: null,
}

interface AppOptions {
  aiReview?: boolean
  perHousehold?: string
  plan?: string
  reply?: () => Response | Promise<Response>
}

function buildApp(options: AppOptions = {}) {
  const sent: unknown[] = []
  const lookups: string[] = []
  const reply = options.reply ?? (() =>
    Response.json({
      choices: [{
        index: 0,
        message: { role: `assistant`, content: JSON.stringify(REPLY) },
        finish_reason: `stop`,
      }],
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    }))
  const ai = readAiSetup({
    get: (name) =>
      ({
        AI_PROVIDER: `deepseek`,
        AI_API_KEY: `test-test-test`,
        AI_MODEL: `test-model`,
        AI_CLIPS_PER_HOUSEHOLD_MONTH: options.perHousehold ?? ``,
      })[name],
  }, (input) => (sent.push(input), Promise.resolve(reply())))
  let reads = 0
  let reserved = 0
  const counter: AiReviewCounter = {
    reserve: (_group, _month, caps) => {
      reserved++
      return Promise.resolve(reads >= caps.perHousehold ? `household` : (reads++, `ok`))
    },
  }
  const roles: Record<string, GroupRole> = {
    [`${groupId}:${OWNER}`]: GroupRole.OWNER,
    [`${viewerGroupId}:${OWNER}`]: GroupRole.VIEWER,
  }
  const resources = [createClipsTokenResource()]
  const commands = new CommandBus()
  commands.use(createSessionGate([], tokenMessagesOf(resources)))
  commands.use(createEntitlementGate({
    billingEnabled: options.plan !== undefined,
    plans: PLANS,
    planOf: () => Promise.resolve(options.plan ?? PRO_PLAN_ID),
    roleOf: (group, user) => Promise.resolve(roles[`${group}:${user}`] ?? null),
    usage: testUsage({}),
  }, ENTITLEMENT_NEEDS))
  commands.register(
    ClipReadCommand,
    createClipReadHandler({
      groups: {
        roleOf: (group, user) => (
          lookups.push(group), Promise.resolve(roles[`${group}:${user}`] ?? null)
        ),
      },
      settings: { get: () => Promise.resolve({ aiReview: options.aiReview ?? true }) },
      ai,
      counter,
      log: () => {},
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    }),
  )
  const route = createTokenApiRoute({
    authenticate: (_c, presented) => Promise.resolve(TOKENS.get(presented ?? ``) ?? null),
    authenticateGrant: () => Promise.resolve(null),
    resourceMetadataUrl: `https://app.example.com/.well-known/oauth-protected-resource/api/v1/mcp`,
    commandBus: commands,
    queryBus: new QueryBus(),
    limitByIp: (_c, next) => next(),
    limitByToken: (_c, next) => next(),
    auditRefusal: () => Promise.resolve(),
    countCall: () => Promise.resolve(),
    openReads: new OpenReads(),
    reportError: () => {},
  }, resources)
  const app = new Hono<APIContext>().basePath(`/api`)
  app.use(`*`, async (c, next) => (c.set(`requestId`, `req-test-1`), await next()))
  app.route(`/v1`, route)
  const read = (token: string, body: unknown, group = groupId) =>
    app.request(`${API}/groups/${group}/clips/read`, {
      method: `POST`,
      headers: headers(token),
      body: typeof body === `string` ? body : JSON.stringify(body),
    })
  return { read, sent, lookups, reserved: () => reserved }
}

describe(`clip read token route`, () => {
  it(`answers a read-write token's page with a draft in the smallest unit`, async () => {
    const app = buildApp()
    const response = await app.read(WRITER, { text: PAGE })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: `read`,
      draft: {
        merchant: `Pfefferkorn Apotheke`,
        total: 1250,
        currency: `USD`,
        date: `2026-03-04`,
        items: [],
        repeat: null,
      },
    })
    expect(app.sent.length).toBe(1)
  })

  it(`refuses a read-only token with TOKEN_SCOPE before any lookup or provider call`, async () => {
    const app = buildApp()
    const response = await app.read(READER, { text: PAGE })
    expect([response.status, await errorCode(response)]).toEqual([403, `TOKEN_SCOPE`])
    expect([app.lookups, app.sent]).toEqual([[], []])
  })

  it(`refuses a viewer's read-write token with ROLE_INSUFFICIENT and no provider call`, async () => {
    const app = buildApp()
    const response = await app.read(VIEWER_WRITER, { text: PAGE }, viewerGroupId)
    expect([response.status, await errorCode(response)]).toEqual([403, `ROLE_INSUFFICIENT`])
    expect(app.sent).toEqual([])
  })

  it(`refuses a malformed body or a text over the bound as INVALID_REQUEST before any lookup`, async () => {
    const app = buildApp()
    for (
      const body of [
        `{`,
        {},
        { text: 5 },
        { text: PAGE, extra: true },
        { text: `x`.repeat(CLIP_TEXT_MAX_CHARS + 1) },
      ]
    ) {
      const response = await app.read(WRITER, body)
      expect([response.status, await errorCode(response)]).toEqual([400, `INVALID_REQUEST`])
    }
    expect([app.lookups, app.sent]).toEqual([[], []])
  })

  it(`reads a text exactly at the bound`, async () => {
    const app = buildApp()
    const response = await app.read(WRITER, { text: `x`.repeat(CLIP_TEXT_MAX_CHARS) })
    expect(response.status).toBe(200)
  })

  it(`answers each refusal of the read with its status`, async () => {
    const off = await buildApp({ aiReview: false }).read(WRITER, { text: PAGE })
    expect([off.status, await errorCode(off)]).toEqual([403, `AI_OFF`])
    const capped = await buildApp({ perHousehold: `0` }).read(WRITER, { text: PAGE })
    expect([capped.status, await errorCode(capped)]).toEqual([403, `HOUSEHOLD_LIMIT`])
    const failed = await buildApp({ reply: () => new Response(`down`, { status: 500 }) })
      .read(WRITER, { text: PAGE })
    expect([failed.status, await errorCode(failed)]).toEqual([409, `PROVIDER_FAILED`])
  })

  it(`answers 402 PLAN_FEATURE_MISSING for aiReads on the free plan, counting and sending nothing`, async () => {
    const app = buildApp({ plan: FREE_PLAN_ID })
    const response = await app.read(WRITER, { text: PAGE })
    expect(response.status).toBe(402)
    expect(await apiError(response)).toMatchObject({
      reason: `PLAN_FEATURE_MISSING`,
      details: {
        code: `PLAN_FEATURE_MISSING`,
        entitlement: `aiReads`,
        limit: null,
        canUpgrade: true,
      },
    })
    expect([app.reserved(), app.sent]).toEqual([0, []])
  })
})

import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CommandBus } from "@spy4x/platform/cqrs"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { FREE_PLAN_ID, PlanError, PLANS, PRO_PLAN_ID, toPlanRefusal } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import type { Actor } from "@domain/identity"
import { ImportError, ImportStatus, type ImportSummary } from "@domain/imports"
import type { AiReviewCounter } from "@domain/insights"
import {
  BANK_STATEMENT_IMPORT_KIND,
  ClipReadCommand,
  EntryReadCommand,
  MAP_COLUMNS,
  StatementAiSendCommand,
  TransactionError,
} from "@domain/transactions"
import { readAiSetup } from "@server/money/ai-setup.ts"
import { createEntitlementGate } from "../../cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../../cqrs/entitlement-needs.ts"
import { testUsage } from "../../../../libs/domain/billing/test-plans.ts"
import { createStatementAiSendHandler } from "../statement-ai/handlers.ts"
import { createClipReadHandler, createEntryReadHandler } from "./handlers.ts"

/**
 * Pursekin's own plan catalog over the three AI read commands: clip read, entry read and bank
 * statement AI send all require `aiReads`. A household without the paid plan is refused with
 * `PLAN_FEATURE_MISSING` before anything is counted, listed or sent; a paid household and a
 * server with billing off keep their reads; a viewer and a stranger keep their own refusals.
 */

const groupId = uuidV7()
const importId = uuidV7()
const OWNER = 1
const EDITOR = 3
const VIEWER = 4
const STRANGER = 9
const PAGE = `Order #A-1 — Pfefferkorn Apotheke — Total paid: $12.50 — 4 March 2026`
const LINE = `coffee 4.50`
const STATEMENT_CSV = new TextEncoder().encode(
  `Kontoinhaber;Jolanda Quirrenbach;;;\n` +
    `IBAN;DE89370400440532013000;;;\n` +
    `Booked on;Value date;Counterparty;Sum;Running total\n` +
    `02.01.2026;02.01.2026;Kaufhaus Ostwind;-84,37;2415,63\n` +
    `03.01.2026;;Zebulon Gasworks;-12,00;2403,63\n` +
    `05.01.2026;06.01.2026;Pfefferkorn Apotheke;-7,50;2396,13\n`,
)

const ROLES = new Map<number, GroupRole>([
  [OWNER, GroupRole.OWNER],
  [EDITOR, GroupRole.EDITOR],
  [VIEWER, GroupRole.VIEWER],
])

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

const CLIP_REPLY = {
  found: true,
  merchant: `Pfefferkorn Apotheke`,
  total: `12.50`,
  currency: `USD`,
  date: `2026-03-04`,
  items: [],
  repeat: null,
}

const ENTRY_REPLY = {
  found: true,
  kind: `expense`,
  amount: `4.50`,
  currency: `USD`,
}

const STATEMENT_REPLY = {
  delimiter: `;`,
  headerLine: 3,
  date: { column: 0 },
  payee: 2,
  amount: { column: 3 },
  balance: 4,
}

const ASKING_IMPORT = (userId: number): ImportSummary => ({
  id: importId,
  groupId,
  userId,
  kind: BANK_STATEMENT_IMPORT_KIND.id,
  status: ImportStatus.NEEDS_INPUT,
  options: {
    accountId: uuidV7(),
    expenseCategoryId: uuidV7(),
    incomeCategoryId: uuidV7(),
    currency: `EUR`,
  },
  input: {
    reason: MAP_COLUMNS,
    payload: {
      headerKey: `booked-on-value-date`,
      headerLine: 3,
      header: [`Booked on`, `Value date`, `Counterparty`, `Sum`, `Running total`],
      rows: [],
      guess: null,
    },
  },
} as unknown as ImportSummary)

function stack(plan: string, billingEnabled = true, importOwner = EDITOR) {
  let reserved = 0
  let sent = 0
  let listed = 0
  let requestedReads = 0
  let currentReply: unknown = CLIP_REPLY
  const counter: AiReviewCounter = {
    reserve: () => {
      reserved++
      return Promise.resolve(`ok`)
    },
  }
  const roleOf = (_group: string, userId: number) => Promise.resolve(ROLES.get(userId) ?? null)
  const ai = readAiSetup(
    {
      get: (name) =>
        ({
          AI_PROVIDER: `deepseek`,
          AI_API_KEY: `test-test-test`,
          AI_MODEL: `test-model`,
        })[name],
    },
    () => {
      sent++
      return Promise.resolve(completion(currentReply))
    },
  )!
  const commands = new CommandBus()
  commands.use(createEntitlementGate({
    billingEnabled,
    plans: PLANS,
    planOf: () => Promise.resolve(plan),
    roleOf,
    usage: testUsage({}),
  }, ENTITLEMENT_NEEDS))
  commands.register(
    ClipReadCommand,
    createClipReadHandler({
      groups: { roleOf },
      settings: { get: () => Promise.resolve({ aiReview: true }) },
      ai,
      counter,
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    }),
  )
  commands.register(
    EntryReadCommand,
    createEntryReadHandler({
      groups: { roleOf },
      settings: { get: () => Promise.resolve({ aiReview: true, baseCurrency: `USD` }) },
      accounts: { list: () => (listed++, Promise.resolve([])) },
      categories: { list: () => (listed++, Promise.resolve([])) },
      ai,
      counter,
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    }),
  )
  commands.register(
    StatementAiSendCommand,
    createStatementAiSendHandler({
      roleOf,
      imports: {
        get: () => Promise.resolve(ASKING_IMPORT(importOwner)),
        requestRead: (_group, _id, _user, _options) => {
          requestedReads++
          return Promise.resolve({ ...ASKING_IMPORT(importOwner), status: ImportStatus.READING })
        },
      },
      file: () => Promise.resolve(STATEMENT_CSV),
      ai,
      counter,
      now: () => new Date(`2026-11-15T10:00:00.000Z`),
    }),
  )
  const run = (
    command: ClipReadCommand | EntryReadCommand | StatementAiSendCommand,
    reply: unknown,
  ) => {
    currentReply = reply
    return commands.execute(command)
  }
  return {
    run,
    counts: () => ({ reserved, sent, listed, requestedReads }),
  }
}

const actor = (userId: number) => ({ userId }) as Actor
const clip = (userId: number) => new ClipReadCommand({ actor: actor(userId), groupId, text: PAGE })
const entry = (userId: number) =>
  new EntryReadCommand({ actor: actor(userId), groupId, text: LINE, today: `2026-11-15` })
const statement = (userId: number) =>
  new StatementAiSendCommand({ actor: actor(userId), groupId, importId })

describe(`AI reads under Pursekin's plans`, () => {
  for (
    const [name, make, reply, ErrorType] of [
      [`ClipReadCommand`, clip, CLIP_REPLY, TransactionError],
      [`EntryReadCommand`, entry, ENTRY_REPLY, TransactionError],
      [`StatementAiSendCommand`, statement, STATEMENT_REPLY, ImportError],
    ] as const
  ) {
    describe(name, () => {
      it(`refuses owner and editor on the Free plan without counting or sending`, async () => {
        for (const [userId, canUpgrade] of [[OWNER, true], [EDITOR, false]] as const) {
          const s = stack(FREE_PLAN_ID)
          const refusal = await s.run(make(userId), reply).catch((error) => error)
          expect(refusal).toBeInstanceOf(PlanError)
          expect(toPlanRefusal(refusal)).toEqual({
            code: `PLAN_FEATURE_MISSING`,
            entitlement: `aiReads`,
            limit: null,
            canUpgrade,
          })
          expect(s.counts()).toEqual({ reserved: 0, sent: 0, listed: 0, requestedReads: 0 })
        }
      })

      it(`runs and counts 1 read on the Household plan`, async () => {
        const s = stack(PRO_PLAN_ID)
        const result = await s.run(make(EDITOR), reply)
        expect(result.status).toBe(`read`)
        expect(s.counts().reserved).toBe(1)
        expect(s.counts().sent).toBe(1)
      })

      it(`runs and counts 1 read on the Free plan when billing is off`, async () => {
        const s = stack(FREE_PLAN_ID, false)
        const result = await s.run(make(EDITOR), reply)
        expect(result.status).toBe(`read`)
        expect(s.counts().reserved).toBe(1)
        expect(s.counts().sent).toBe(1)
      })

      it(`keeps role and stranger refusals ahead of the plan on the Free plan`, async () => {
        for (
          const [userId, code] of [[VIEWER, `ROLE_INSUFFICIENT`], [
            STRANGER,
            `GROUP_NOT_FOUND`,
          ]] as const
        ) {
          const s = stack(FREE_PLAN_ID, true, userId)
          const refusal = await s.run(make(userId), reply).catch((error) => error)
          expect(refusal).toBeInstanceOf(ErrorType)
          expect(refusal).not.toBeInstanceOf(PlanError)
          expect((refusal as { code: string }).code).toBe(code)
          expect(s.counts()).toEqual({ reserved: 0, sent: 0, listed: 0, requestedReads: 0 })
        }
      })
    })
  }
})

import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { drainMicrotasks, FakeClock, FakeSocket } from "@spy4x/realtime/testing"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { ApiTokenError } from "@domain/api-tokens"
import { GroupRole } from "@domain/groups"
import { UserMFAStatus } from "@domain/identity"
import { HouseholdBudgetMessageQuery, HouseholdSetBudgetMessageCommand } from "@domain/budgets"
import {
  HouseholdBillReminderQuery,
  HouseholdSetBillReminderCommand,
  HouseholdSettingsQuery,
  HouseholdUpdateSettingsCommand,
} from "@domain/money"
import type { GroupRoleLookup } from "@domain/notes"
import { createSessionGate } from "../../cqrs/session-gate.ts"
import { buildAuthData } from "../../_testing/fake-auth.ts"
import {
  MemoryBillReminders,
  MemoryBudgetMessages,
  MemoryHouseholdSettings,
  memoryRates,
} from "../../_testing/memory-household.ts"
import {
  API_URL,
  mountRoute,
  sameOriginHeaders,
  WEB_APP_URL,
} from "../../_testing/mutation-requests.ts"
import { checkedError } from "../../_testing/api-error.ts"
import { createCallRoute } from "../../routes/call.ts"
import { Realtime, toRequestError } from "../../services/realtime.ts"
import {
  createHouseholdBillReminderHandler,
  createHouseholdBudgetMessageHandler,
  createHouseholdSetBillReminderHandler,
  createHouseholdSetBudgetMessageHandler,
  createHouseholdSettingsHandler,
  createHouseholdUpdateSettingsHandler,
} from "./handlers.ts"
import { createHouseholdOperations } from "./operations.ts"

/**
 * The household settings over the socket and `POST /api/call/<name>`, as the API wires them: one
 * pair of buses, the session gate and the real handlers over in-memory repositories. Every
 * scenario runs through both transports and expects the same answer.
 */

const groupId = "7b6d8d6c-1af5-4f04-8ae4-b1ee5d111002"
const OWNER = 1
const ADMIN = 2
const EDITOR = 3
const VIEWER = 4
const STRANGER = 9

const ECB_USD = {
  base: "EUR",
  quote: "USD",
  rate: "1.1172",
  date: "2026-10-30",
  source: "frankfurter:ECB",
}

const BTC_PRICE = { coin: "BTC", price: "69608.44966893936", date: "2026-10-30" }

function stack(
  ai: { provider: string; displayProvider?: string } | null = { provider: "deepseek" },
) {
  const members = new Map<string, GroupRole>([
    [`${groupId}:${OWNER}`, GroupRole.OWNER],
    [`${groupId}:${ADMIN}`, GroupRole.ADMIN],
    [`${groupId}:${EDITOR}`, GroupRole.EDITOR],
    [`${groupId}:${VIEWER}`, GroupRole.VIEWER],
  ])
  const groups: GroupRoleLookup = {
    roleOf: (group, user) => Promise.resolve(members.get(`${group}:${user}`) ?? null),
  }
  /** The handler's role check; a test removes a member after it to stand in for a race. */
  let afterHandlerCheck = () => {}
  const handlerGroups: GroupRoleLookup = {
    roleOf: async (group, user) => {
      const role = await groups.roleOf(group, user)
      afterHandlerCheck()
      return role
    },
  }
  const settings = new MemoryHouseholdSettings(groups)
  const billReminders = new MemoryBillReminders(groups)
  // VND is rated by the fallback only: its code is listed, its rate never sent.
  const budgetMessages = new MemoryBudgetMessages(groups)
  const rates = memoryRates([ECB_USD], ["EUR", "USD", "VND"], [BTC_PRICE])
  const dependencies = { settings, billReminders, budgetMessages, rates, groups: handlerGroups, ai }
  const commands = new CommandBus()
  commands.use(createSessionGate([]))
  commands.register(
    HouseholdUpdateSettingsCommand,
    createHouseholdUpdateSettingsHandler(dependencies),
  )
  commands.register(
    HouseholdSetBillReminderCommand,
    createHouseholdSetBillReminderHandler(dependencies),
  )
  commands.register(
    HouseholdSetBudgetMessageCommand,
    createHouseholdSetBudgetMessageHandler(dependencies),
  )
  const queries = new QueryBus()
  queries.use(createSessionGate([]))
  queries.register(HouseholdBudgetMessageQuery, createHouseholdBudgetMessageHandler(dependencies))
  queries.register(HouseholdSettingsQuery, createHouseholdSettingsHandler(dependencies))
  queries.register(HouseholdBillReminderQuery, createHouseholdBillReminderHandler(dependencies))
  const operations = createHouseholdOperations({
    updateSettings: (command) => commands.execute(command),
    settings: (query) => queries.execute(query),
    setBillReminder: (command) => commands.execute(command),
    billReminder: (query) => queries.execute(query),
    setBudgetMessage: (command) => commands.execute(command),
    budgetMessage: (query) => queries.execute(query),
  })
  return {
    settings,
    billReminders,
    budgetMessages,
    commands,
    queries,
    operations,
    members,
    raceRemoval: (user: number) => {
      afterHandlerCheck = () => members.delete(`${groupId}:${user}`)
    },
  }
}

type Stack = ReturnType<typeof stack>

type Answer =
  | { kind: "server.result"; payload: unknown }
  | { kind: "server.error"; code: string; message: string; details?: unknown }
  | undefined

interface Transport {
  command(name: string, payload: unknown): Promise<Answer>
  query(name: string, payload: unknown): Promise<Answer>
  shutdown(): void
}

function socket(stack: Stack, userId: number): Transport {
  const auth = buildAuthData({ user: { id: userId }, session: { id: userId * 10, userId } })
  const realtime = new Realtime({
    clock: new FakeClock(),
    entitledSession: () => Promise.resolve(auth),
    memberUserIds: () => Promise.resolve([]),
    operations: stack.operations,
    log: () => {},
  })
  const ws = new FakeSocket("wss://app.example.com/api/ws")
  ws.openFromPeer()
  realtime.attach(ws, auth)
  let sent = 0
  const send = async (frame: Record<string, unknown>) => {
    const id = `request-${++sent}`
    ws.receive(JSON.stringify({ ...frame, id }))
    let answer: Record<string, unknown> | undefined
    for (let drains = 0; !answer && drains < 10; drains++) {
      await drainMicrotasks()
      answer = ws.frames().find((candidate) =>
        (candidate as { requestId?: string }).requestId === id
      ) as Record<string, unknown> | undefined
    }
    if (!answer) return undefined
    const { requestId: _requestId, ...rest } = answer
    return rest as Answer
  }
  return {
    command: (name, payload) =>
      send({ kind: "client.command", name, payload, idempotencyKey: `key-${sent}` }),
    query: (name, payload) => send({ kind: "client.query", name, payload }),
    shutdown: () => realtime.shutdown(),
  }
}

function callRoute(stack: Stack, userId: number): Transport {
  const app = mountRoute(
    "/call",
    createCallRoute({
      operations: stack.operations,
      mapError: toRequestError,
      log: () => {},
      expectedOrigin: WEB_APP_URL,
    }),
    buildAuthData({ user: { id: userId }, session: { id: userId * 10, userId } }),
  )
  let sent = 0
  const send = async (name: string, payload: unknown, headers: Record<string, string>) => {
    const response = await app.request(`${API_URL}/call/${name}`, {
      method: "POST",
      headers: { ...sameOriginHeaders, "x-realtime-user": String(userId), ...headers },
      body: JSON.stringify(payload),
    })
    const body = await response.json()
    if (response.ok) return { kind: "server.result", payload: body.result } as Answer
    return { kind: "server.error", ...checkedError(body) } as Answer
  }
  return {
    command: (name, payload) => send(name, payload, { "idempotency-key": `key-${++sent}` }),
    query: (name, payload) => send(name, payload, {}),
    shutdown: () => {},
  }
}

const TRANSPORTS = [["the socket", socket], ["the call route", callRoute]] as const
const save = { groupId, baseCurrency: "JPY", version: 0 }

for (const [via, open] of TRANSPORTS) {
  describe(`household settings over ${via}`, () => {
    it("refuses a viewer's and an editor's save and changes nothing", async () => {
      const s = stack()
      for (const user of [VIEWER, EDITOR]) {
        const as = open(s, user)
        expect(await as.command("household.updateSettings", save)).toMatchObject({
          kind: "server.error",
          code: "forbidden",
          details: { code: "ROLE_INSUFFICIENT" },
        })
        as.shutdown()
      }
      expect(s.settings.writes).toBe(0)
    })

    it("tells a stranger, or a member removed before the save, that the group does not exist", async () => {
      const s = stack()
      s.members.delete(`${groupId}:${ADMIN}`)
      for (const user of [STRANGER, ADMIN]) {
        const as = open(s, user)
        expect(await as.command("household.updateSettings", save)).toMatchObject({
          kind: "server.error",
          code: "not_found",
          details: { code: "GROUP_NOT_FOUND" },
        })
        as.shutdown()
      }
      expect(s.settings.writes).toBe(0)
    })

    it("refuses an admin removed after the handler's check, by the write's own check", async () => {
      const s = stack()
      s.raceRemoval(ADMIN)
      const as = open(s, ADMIN)
      expect(await as.command("household.updateSettings", save)).toMatchObject({
        kind: "server.error",
        code: "not_found",
        details: { code: "GROUP_NOT_FOUND" },
      })
      expect(s.settings.writes).toBe(0)
      as.shutdown()
    })

    it("lets an admin save, and answers a stale save with the settings as they are", async () => {
      const s = stack()
      const admin = open(s, ADMIN)
      expect(await admin.command("household.updateSettings", save)).toMatchObject({
        kind: "server.result",
        payload: { settings: { baseCurrency: "JPY", version: 1, chosen: true } },
      })
      const owner = open(s, OWNER)
      expect(
        await owner.command("household.updateSettings", { ...save, baseCurrency: "USD" }),
      ).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: { code: "VERSION_CONFLICT", current: { baseCurrency: "JPY", version: 1 } },
      })
      admin.shutdown()
      owner.shutdown()
    })

    it("refuses a code outside ISO 4217", async () => {
      const s = stack()
      const as = open(s, OWNER)
      expect(await as.command("household.updateSettings", { ...save, baseCurrency: "XYZ" }))
        .toMatchObject({ kind: "server.error", code: "bad_request" })
      as.shutdown()
    })

    it("lets a viewer read the settings with ECB rates only, fallback currencies by code, and coin prices", async () => {
      const s = stack()
      const as = open(s, VIEWER)
      expect(await as.query("household.settings", { groupId })).toEqual({
        kind: "server.result",
        payload: {
          settings: {
            groupId,
            baseCurrency: "EUR",
            version: 0,
            chosen: false,
            aiReview: false,
            aiAsk: false,
            updatedAt: null,
          },
          rates: [ECB_USD],
          ratedCurrencies: ["EUR", "USD", "VND"],
          coinPrices: [BTC_PRICE],
          aiAvailable: true,
          aiProvider: "deepseek",
          aiProviderChanged: false,
          aiAskProviderChanged: false,
        },
      })
      as.shutdown()
    })

    it("reports aiProviderChanged and the custom host when the server's AI provider changed", async () => {
      const s = stack({ provider: "deepseek", displayProvider: "llm.example.com" })
      s.settings.providerChanged.add(groupId)
      const as = open(s, VIEWER)
      expect(await as.query("household.settings", { groupId })).toMatchObject({
        kind: "server.result",
        payload: {
          settings: { aiReview: false },
          aiAvailable: true,
          aiProvider: "llm.example.com",
          aiProviderChanged: true,
        },
      })
      as.shutdown()
    })

    it("says the AI review is unavailable while the server has no provider", async () => {
      const s = stack(null)
      const as = open(s, VIEWER)
      expect(await as.query("household.settings", { groupId })).toMatchObject({
        kind: "server.result",
        payload: { aiAvailable: false, aiProvider: null, aiProviderChanged: false },
      })
      as.shutdown()
    })

    it("lets an admin turn the AI review on, and keeps it on when a later save leaves it out", async () => {
      const s = stack()
      const as = open(s, ADMIN)
      expect(await as.command("household.updateSettings", { ...save, aiReview: true }))
        .toMatchObject({
          kind: "server.result",
          payload: { settings: { baseCurrency: "JPY", aiReview: true, version: 1 } },
        })
      expect(await as.command("household.updateSettings", { ...save, version: 1 }))
        .toMatchObject({ kind: "server.result", payload: { settings: { aiReview: true } } })
      expect(await as.command("household.updateSettings", { ...save, version: 2, aiReview: false }))
        .toMatchObject({ kind: "server.result", payload: { settings: { aiReview: false } } })
      as.shutdown()
    })

    it("refuses an editor's attempt to turn the AI review on", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      expect(await as.command("household.updateSettings", { ...save, aiReview: true }))
        .toMatchObject({ kind: "server.error", code: "forbidden" })
      expect(s.settings.writes).toBe(0)
      as.shutdown()
    })

    it("refuses an AI review switch that is not a boolean", async () => {
      const s = stack()
      const as = open(s, OWNER)
      expect(await as.command("household.updateSettings", { ...save, aiReview: "yes" }))
        .toMatchObject({ kind: "server.error", code: "bad_request" })
      as.shutdown()
    })

    it("toggles aiAsk independently of aiReview and reports aiAskProviderChanged", async () => {
      const s = stack()
      s.settings.askProviderChanged.add(groupId)
      const as = open(s, ADMIN)
      expect(await as.query("household.settings", { groupId })).toMatchObject({
        kind: "server.result",
        payload: {
          settings: { aiReview: false, aiAsk: false },
          aiProviderChanged: false,
          aiAskProviderChanged: true,
        },
      })
      expect(await as.command("household.updateSettings", { ...save, aiAsk: true }))
        .toMatchObject({
          kind: "server.result",
          payload: { settings: { baseCurrency: "JPY", aiReview: false, aiAsk: true, version: 1 } },
        })
      expect(await as.command("household.updateSettings", { ...save, version: 1 }))
        .toMatchObject({
          kind: "server.result",
          payload: { settings: { aiReview: false, aiAsk: true } },
        })
      as.shutdown()
    })
  })
}

for (const [via, open] of TRANSPORTS) {
  describe(`a member's bill reminder over ${via}`, () => {
    it("is off until the member chooses, and each role, a viewer too, sets and reads their own", async () => {
      const s = stack()
      for (const user of [VIEWER, EDITOR, ADMIN, OWNER]) {
        const as = open(s, user)
        expect(await as.query("household.billReminder", { groupId })).toMatchObject({
          kind: "server.result",
          payload: { daysBefore: null },
        })
        expect(await as.command("household.setBillReminder", { groupId, daysBefore: 3 }))
          .toMatchObject({ kind: "server.result", payload: { daysBefore: 3 } })
        expect(await as.query("household.billReminder", { groupId })).toMatchObject({
          payload: { daysBefore: 3 },
        })
        as.shutdown()
      }
    })

    it("keeps each member's choice apart, and null turns only their own off", async () => {
      const s = stack()
      const viewer = open(s, VIEWER)
      const editor = open(s, EDITOR)
      await viewer.command("household.setBillReminder", { groupId, daysBefore: 0 })
      await editor.command("household.setBillReminder", { groupId, daysBefore: 7 })
      expect(await viewer.command("household.setBillReminder", { groupId, daysBefore: null }))
        .toMatchObject({ payload: { daysBefore: null } })
      expect(await viewer.query("household.billReminder", { groupId })).toMatchObject({
        payload: { daysBefore: null },
      })
      expect(await editor.query("household.billReminder", { groupId })).toMatchObject({
        payload: { daysBefore: 7 },
      })
      viewer.shutdown()
      editor.shutdown()
    })

    it("reads e-mail as off until the member turns it on, then reads it back", async () => {
      const s = stack()
      const as = open(s, VIEWER)
      expect(await as.query("household.billReminder", { groupId })).toMatchObject({
        payload: { daysBefore: null, email: false },
      })
      expect(
        await as.command("household.setBillReminder", { groupId, daysBefore: 3, email: true }),
      ).toMatchObject({ kind: "server.result", payload: { daysBefore: 3, email: true } })
      expect(await as.query("household.billReminder", { groupId })).toMatchObject({
        payload: { daysBefore: 3, email: true },
      })
      as.shutdown()
    })

    it("keeps the saved e-mail choice when a save leaves it out, and starts a new choice without e-mail", async () => {
      const s = stack()
      const viewer = open(s, VIEWER)
      const editor = open(s, EDITOR)
      await viewer.command("household.setBillReminder", { groupId, daysBefore: 3, email: true })
      expect(await viewer.command("household.setBillReminder", { groupId, daysBefore: 7 }))
        .toMatchObject({ payload: { daysBefore: 7, email: true } })
      expect(await editor.command("household.setBillReminder", { groupId, daysBefore: 1 }))
        .toMatchObject({ payload: { daysBefore: 1, email: false } })
      viewer.shutdown()
      editor.shutdown()
    })

    it("turns e-mail off with the reminder when the lead time is cleared", async () => {
      const s = stack()
      const as = open(s, VIEWER)
      await as.command("household.setBillReminder", { groupId, daysBefore: 3, email: true })
      expect(await as.command("household.setBillReminder", { groupId, daysBefore: null }))
        .toMatchObject({ payload: { daysBefore: null, email: false } })
      expect(await as.query("household.billReminder", { groupId })).toMatchObject({
        payload: { daysBefore: null, email: false },
      })
      as.shutdown()
    })

    it("refuses an e-mail choice that is not a boolean", async () => {
      const s = stack()
      const as = open(s, VIEWER)
      for (const email of ["yes", 1, null]) {
        expect(await as.command("household.setBillReminder", { groupId, daysBefore: 3, email }))
          .toMatchObject({ kind: "server.error", code: "bad_request" })
      }
      expect(s.billReminders.saved.size).toBe(0)
      as.shutdown()
    })

    it("saves only the actor's own choice, even when the command somehow names another member", async () => {
      const groups: GroupRoleLookup = { roleOf: () => Promise.resolve(GroupRole.VIEWER) }
      const billReminders = new MemoryBillReminders(groups)
      const handler = createHouseholdSetBillReminderHandler({
        settings: new MemoryHouseholdSettings(groups),
        billReminders,
        budgetMessages: new MemoryBudgetMessages(groups),
        rates: memoryRates([], [], []),
        groups,
        ai: null,
      })
      await handler(
        {
          data: { groupId, daysBefore: 1, userId: OWNER, actor: { userId: VIEWER } },
        } as unknown as Parameters<typeof handler>[0],
      )
      expect([...billReminders.saved.keys()]).toEqual([`${groupId}:${VIEWER}`])
    })

    it("refuses to name another member: the request holds no member to name", async () => {
      const s = stack()
      const as = open(s, VIEWER)
      expect(
        await as.command("household.setBillReminder", { groupId, daysBefore: 1, userId: OWNER }),
      ).toMatchObject({ kind: "server.error", code: "bad_request" })
      expect(s.billReminders.saved.size).toBe(0)
      as.shutdown()
    })

    it("tells a stranger, or a member removed before the save, that the group does not exist", async () => {
      const s = stack()
      s.raceRemoval(VIEWER)
      for (const user of [STRANGER, VIEWER]) {
        const as = open(s, user)
        expect(await as.command("household.setBillReminder", { groupId, daysBefore: 1 }))
          .toMatchObject({ kind: "server.error", code: "not_found" })
        as.shutdown()
      }
      const stranger = open(s, STRANGER)
      expect(await stranger.query("household.billReminder", { groupId })).toMatchObject({
        kind: "server.error",
        code: "not_found",
      })
      stranger.shutdown()
      expect(s.billReminders.saved.size).toBe(0)
    })

    it("refuses a lead time that is not 0, 1, 3, 7 or null", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      for (const daysBefore of [2, -1, 8, "3", 1.5, undefined]) {
        expect(await as.command("household.setBillReminder", { groupId, daysBefore }))
          .toMatchObject({ kind: "server.error", code: "bad_request" })
      }
      expect(s.billReminders.saved.size).toBe(0)
      as.shutdown()
    })
  })
}

for (const [via, open] of TRANSPORTS) {
  describe(`a member's daily budget message over ${via}`, () => {
    it("is off until the member chooses, and each role, a viewer too, sets and reads their own", async () => {
      const s = stack()
      for (const user of [VIEWER, EDITOR, ADMIN, OWNER]) {
        const as = open(s, user)
        expect(await as.query("household.budgetMessage", { groupId })).toMatchObject({
          kind: "server.result",
          payload: { hour: null },
        })
        expect(await as.command("household.setBudgetMessage", { groupId, hour: 8 }))
          .toMatchObject({ kind: "server.result", payload: { hour: 8 } })
        expect(await as.query("household.budgetMessage", { groupId })).toMatchObject({
          payload: { hour: 8 },
        })
        as.shutdown()
      }
    })

    it("keeps each member's hour apart, and null turns only their own off", async () => {
      const s = stack()
      const viewer = open(s, VIEWER)
      const editor = open(s, EDITOR)
      await viewer.command("household.setBudgetMessage", { groupId, hour: 0 })
      await editor.command("household.setBudgetMessage", { groupId, hour: 21 })
      expect(await viewer.command("household.setBudgetMessage", { groupId, hour: null }))
        .toMatchObject({ payload: { hour: null } })
      expect(await viewer.query("household.budgetMessage", { groupId })).toMatchObject({
        payload: { hour: null },
      })
      expect(await editor.query("household.budgetMessage", { groupId })).toMatchObject({
        payload: { hour: 21 },
      })
      viewer.shutdown()
      editor.shutdown()
    })

    it("accepts the hours 0 and 23 and turning off twice", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      for (const hour of [0, 23, null, null]) {
        expect(await as.command("household.setBudgetMessage", { groupId, hour }))
          .toMatchObject({ kind: "server.result", payload: { hour } })
      }
      as.shutdown()
    })

    it("refuses to name another member: the request holds no member to name", async () => {
      const s = stack()
      const as = open(s, VIEWER)
      expect(
        await as.command("household.setBudgetMessage", { groupId, hour: 8, userId: OWNER }),
      ).toMatchObject({ kind: "server.error", code: "bad_request" })
      expect(s.budgetMessages.saved.size).toBe(0)
      as.shutdown()
    })

    it("tells a stranger, or a member removed before the save, that the group does not exist", async () => {
      const s = stack()
      s.raceRemoval(VIEWER)
      for (const user of [STRANGER, VIEWER]) {
        const as = open(s, user)
        expect(await as.command("household.setBudgetMessage", { groupId, hour: 8 }))
          .toMatchObject({ kind: "server.error", code: "not_found" })
        as.shutdown()
      }
      const stranger = open(s, STRANGER)
      expect(await stranger.query("household.budgetMessage", { groupId })).toMatchObject({
        kind: "server.error",
        code: "not_found",
      })
      stranger.shutdown()
      expect(s.budgetMessages.saved.size).toBe(0)
    })

    it("refuses an hour that is not a whole number from 0 to 23, or null", async () => {
      const s = stack()
      const as = open(s, EDITOR)
      for (const hour of [24, -1, 7.5, "8", undefined]) {
        expect(await as.command("household.setBudgetMessage", { groupId, hour }))
          .toMatchObject({ kind: "server.error", code: "bad_request" })
      }
      expect(s.budgetMessages.saved.size).toBe(0)
      as.shutdown()
    })
  })
}

describe("household settings and an API token", () => {
  it("refuses the daily budget message to a token of the group, even a read-write one", async () => {
    const s = stack()
    const token = {
      userId: OWNER,
      userMfa: UserMFAStatus.NOT_CONFIGURED,
      sessionSecondFactor: SecondFactorStatus.Completed,
      token: { tokenId: "token-1", groupId, canWrite: true },
    }
    const refusal = async (run: () => Promise<unknown>) => {
      try {
        await run()
      } catch (error) {
        return error
      }
    }
    expect(
      await refusal(() =>
        s.queries.execute(new HouseholdBudgetMessageQuery({ actor: token, groupId }))
      ),
    ).toBeInstanceOf(ApiTokenError)
    expect(
      await refusal(() =>
        s.commands.execute(
          new HouseholdSetBudgetMessageCommand({ actor: token, groupId, hour: 8 }),
        )
      ),
    ).toBeInstanceOf(ApiTokenError)
  })

  it("refuses the bill reminder to a token of the group, even a read-write one", async () => {
    const s = stack()
    const token = {
      userId: OWNER,
      userMfa: UserMFAStatus.NOT_CONFIGURED,
      sessionSecondFactor: SecondFactorStatus.Completed,
      token: { tokenId: "token-1", groupId, canWrite: true },
    }
    const refusal = async (run: () => Promise<unknown>) => {
      try {
        await run()
      } catch (error) {
        return error
      }
    }
    expect(
      await refusal(() =>
        s.queries.execute(new HouseholdBillReminderQuery({ actor: token, groupId }))
      ),
    ).toBeInstanceOf(ApiTokenError)
    expect(
      await refusal(() =>
        s.commands.execute(
          new HouseholdSetBillReminderCommand({ actor: token, groupId, daysBefore: 1 }),
        )
      ),
    ).toBeInstanceOf(ApiTokenError)
  })

  it("refuses the settings, with their coin prices, to a token of the group, even a read-write one", async () => {
    const s = stack()
    const token = {
      userId: OWNER,
      userMfa: UserMFAStatus.NOT_CONFIGURED,
      sessionSecondFactor: SecondFactorStatus.Completed,
      token: { tokenId: "token-1", groupId, canWrite: true },
    }
    let refusal: unknown = null
    try {
      await s.queries.execute(new HouseholdSettingsQuery({ actor: token, groupId }))
    } catch (error) {
      refusal = error
    }
    expect(refusal).toBeInstanceOf(ApiTokenError)
    expect((refusal as ApiTokenError).code).toBe("TOKEN_SCOPE")
  })
})

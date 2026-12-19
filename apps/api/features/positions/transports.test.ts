import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { drainMicrotasks, FakeClock, FakeSocket } from "@spy4x/realtime/testing"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { FREE_PLAN_ID } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import {
  PositionCreateCommand,
  PositionDeleteCommand,
  PositionListQuery,
  PositionUpdateCommand,
} from "@domain/positions"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createSessionGate } from "../../cqrs/session-gate.ts"
import { createEntitlementGate } from "../../cqrs/entitlement-gate.ts"
import { ENTITLEMENT_NEEDS } from "../../cqrs/entitlement-needs.ts"
import { buildAuthData } from "../../_testing/fake-auth.ts"
import { roles } from "../../_testing/memory-notes.ts"
import { MemoryPositionRepository } from "../../_testing/memory-positions.ts"
import {
  API_URL,
  mountRoute,
  sameOriginHeaders,
  WEB_APP_URL,
} from "../../_testing/mutation-requests.ts"
import { checkedError } from "../../_testing/api-error.ts"
import { createCallRoute } from "../../routes/call.ts"
import { Realtime, toRequestError } from "../../services/realtime.ts"
import { TEST_PLANS, testUsage } from "../../../../libs/domain/billing/test-plans.ts"
import {
  createPositionCreateHandler,
  createPositionDeleteHandler,
  createPositionListHandler,
  createPositionUpdateHandler,
} from "./handlers.ts"
import { createPositionOperations } from "./operations.ts"

/**
 * Positions over every transport, as the API wires them: one pair of buses, the gates and the real
 * handlers over in-memory positions. The socket and the call route are two adapters of one
 * operations table, so every scenario runs through both and expects the same answer. The account's
 * state, the race with a member's removal and the SQL need Postgres and are in `tests/integration/`.
 */

const groupId = uuidV7()
const otherGroupId = uuidV7()
const positionId = uuidV7()
const EDITOR = 1
const VIEWER = 2
const STRANGER = 9

const accountId = uuidV7()

function stack() {
  const groups = roles({
    [`${groupId}:${EDITOR}`]: GroupRole.EDITOR,
    [`${groupId}:${VIEWER}`]: GroupRole.VIEWER,
    [`${otherGroupId}:${EDITOR}`]: GroupRole.OWNER,
  })
  const positions = new MemoryPositionRepository()
  positions.openAccounts.add(accountId)
  const dependencies = {
    positions,
    pricesOfAccount: (group: string, account: string) => positions.pricesOfAccount(group, account),
    groups,
  }
  const commands = new CommandBus()
  commands.use(createSessionGate([]))
  // The free plan, with billing on: positions are on every plan, so nothing here may be refused.
  commands.use(createEntitlementGate({
    billingEnabled: true,
    plans: TEST_PLANS,
    planOf: () => Promise.resolve(FREE_PLAN_ID),
    roleOf: (group, user) => groups.roleOf(group, user),
    usage: testUsage(),
  }, ENTITLEMENT_NEEDS))
  commands.register(PositionCreateCommand, createPositionCreateHandler(dependencies))
  commands.register(PositionUpdateCommand, createPositionUpdateHandler(dependencies))
  commands.register(PositionDeleteCommand, createPositionDeleteHandler(dependencies))
  const queries = new QueryBus()
  queries.use(createSessionGate([]))
  queries.register(PositionListQuery, createPositionListHandler(dependencies))
  const operations = createPositionOperations({
    create: (command) => commands.execute(command),
    update: (command) => commands.execute(command),
    delete: (command) => commands.execute(command),
    list: (query) => queries.execute(query),
  })
  return { positions, operations }
}

type Stack = ReturnType<typeof stack>

/** An answer in the socket's frame shape, whichever adapter carried the call. */
type Answer =
  | { kind: "server.result"; payload: unknown }
  | { kind: "server.error"; code: string; message: string; details?: unknown }
  | undefined

/** One adapter of the operations table, signed in as one user. */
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
      send({ kind: "client.command", name, payload, idempotencyKey: `key-${name}` }),
    query: (name, payload) => send({ kind: "client.query", name, payload }),
    shutdown: () => realtime.shutdown(),
  }
}

/** `POST /api/call/<name>`, as the page's HTTP calls module sends it. */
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
    command: (name, payload) => send(name, payload, { "idempotency-key": `key-${name}` }),
    query: (name, payload) => send(name, payload, {}),
    shutdown: () => {},
  }
}

const TRANSPORTS = [["the socket", socket], ["the call route", callRoute]] as const

const create = {
  groupId,
  accountId,
  id: positionId,
  ticker: "VWRL",
  exchange: "LSE",
  quantity: "12.50000000",
  currency: "USD",
  averageCost: 9840,
}
const update = {
  groupId,
  id: positionId,
  ticker: "VWRL",
  exchange: "LSE",
  quantity: "20",
  currency: "USD",
  averageCost: null,
  version: 1,
}
const deletion = { groupId, id: positionId, version: 1 }

/** Seeds the position of {@link create} as the editor, straight into the repository. */
async function seeded(s: Stack) {
  const { groupId: g, id, ...fields } = create
  await s.positions.create({ groupId: g, id, ...fields, quantity: "12.5" }, EDITOR)
  s.positions.writes = 0
}

for (const [via, open] of TRANSPORTS) {
  describe(`positions over ${via}`, () => {
    it("lets an editor create, update and delete a position, on the free plan", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const created = await as.command("position.create", create)
      const updated = await as.command("position.update", update)
      const listed = await as.query("position.list", { groupId, accountId })
      const deleted = await as.command("position.delete", { ...deletion, version: 2 })
      const after = await as.query("position.list", { groupId, accountId })

      expect(created).toMatchObject({
        kind: "server.result",
        payload: {
          created: true,
          position: { ...create, quantity: "12.5", version: 1 },
        },
      })
      expect(updated).toMatchObject({
        kind: "server.result",
        payload: { position: { quantity: "20", averageCost: null, version: 2 } },
      })
      expect(listed).toMatchObject({
        payload: { positions: [{ id: positionId, quantity: "20" }] },
      })
      expect(deleted).toMatchObject({ payload: { position: { version: 3 } } })
      expect(after).toEqual({ kind: "server.result", payload: { positions: [], prices: [] } })
      as.shutdown()
    })

    it("lists the stored price of the account's holdings only", async () => {
      const s = stack()
      await seeded(s)
      const price = { price: "90", currency: "USD", date: "2026-12-18" }
      s.positions.prices.push(
        { ticker: "VWRL", exchange: "LSE", ...price },
        { ticker: "SECRET", exchange: "", ...price },
      )
      const as = open(s, VIEWER)

      const answer = await as.query("position.list", { groupId, accountId })

      expect(answer).toMatchObject({
        payload: {
          positions: [{ id: positionId }],
          prices: [{ ticker: "VWRL", exchange: "LSE", ...price }],
        },
      })
      as.shutdown()
    })

    it("answers a retried create with the first position and makes one", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const first = await as.command("position.create", create)
      const again = await as.command("position.create", { ...create, quantity: "12.5" })

      expect(first).toMatchObject({ payload: { created: true, position: { id: positionId } } })
      expect(again).toMatchObject({ payload: { position: { id: positionId, version: 1 } } })
      expect(s.positions.positions.size).toBe(1)
      expect(s.positions.writes).toBe(1)
      as.shutdown()
    })

    it("refuses a create with a used id and other content, and changes nothing", async () => {
      const s = stack()
      await seeded(s)
      const as = open(s, EDITOR)

      const answer = await as.command("position.create", { ...create, quantity: "13" })

      expect(answer).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: { code: "ID_ALREADY_EXISTS" },
      })
      expect(s.positions.writes).toBe(0)
      as.shutdown()
    })

    it("refuses a second live position of one ticker and exchange, and takes another exchange", async () => {
      const s = stack()
      await seeded(s)
      const as = open(s, EDITOR)

      const same = await as.command("position.create", { ...create, id: uuidV7() })
      const otherExchange = await as.command("position.create", {
        ...create,
        id: uuidV7(),
        exchange: "XETRA",
      })
      const noExchange = await as.command("position.create", {
        ...create,
        id: uuidV7(),
        exchange: null,
      })

      expect(same).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: { code: "POSITION_DUPLICATE" },
      })
      expect(otherExchange).toMatchObject({ kind: "server.result" })
      expect(noExchange).toMatchObject({ kind: "server.result" })
      as.shutdown()
    })

    it("refuses a create on an account that is not an open investment account", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const answer = await as.command("position.create", { ...create, accountId: uuidV7() })

      expect(answer).toMatchObject({
        kind: "server.error",
        code: "conflict",
        details: { code: "POSITION_ACCOUNT_INVALID" },
      })
      expect(s.positions.writes).toBe(0)
      as.shutdown()
    })

    it("refuses every write of a viewer and changes nothing", async () => {
      const s = stack()
      await seeded(s)
      const as = open(s, VIEWER)

      const answers = [
        await as.command("position.create", { ...create, id: uuidV7(), ticker: "VUSA" }),
        await as.command("position.update", update),
        await as.command("position.delete", deletion),
      ]

      for (const answer of answers) {
        expect(answer).toMatchObject({
          kind: "server.error",
          code: "forbidden",
          details: { code: "ROLE_INSUFFICIENT" },
        })
      }
      expect(s.positions.writes).toBe(0)
      as.shutdown()
    })

    it("lets a viewer list the account's positions", async () => {
      const s = stack()
      await seeded(s)
      const as = open(s, VIEWER)

      const answer = await as.query("position.list", { groupId, accountId })

      expect(answer).toMatchObject({
        kind: "server.result",
        payload: { positions: [{ id: positionId, ticker: "VWRL" }] },
      })
      as.shutdown()
    })

    it("tells a stranger the household does not exist, on every operation", async () => {
      const s = stack()
      await seeded(s)
      const as = open(s, STRANGER)

      const answers = [
        await as.query("position.list", { groupId, accountId }),
        await as.command("position.create", { ...create, id: uuidV7(), ticker: "VUSA" }),
        await as.command("position.update", update),
        await as.command("position.delete", deletion),
      ]

      for (const answer of answers) {
        expect(answer).toMatchObject({
          kind: "server.error",
          code: "not_found",
          details: { code: "GROUP_NOT_FOUND" },
        })
      }
      expect(s.positions.writes).toBe(0)
      as.shutdown()
    })

    it("refuses an update or a delete at a stale version with the current version", async () => {
      const s = stack()
      await seeded(s)
      const as = open(s, EDITOR)
      await as.command("position.update", update)

      const answers = [
        await as.command("position.update", { ...update, quantity: "30" }),
        await as.command("position.delete", deletion),
      ]

      for (const answer of answers) {
        expect(answer).toMatchObject({
          kind: "server.error",
          code: "conflict",
          details: { code: "VERSION_CONFLICT", currentVersion: 2 },
        })
      }
      as.shutdown()
    })

    it("answers a deleted position, and another household's id, as not found", async () => {
      const s = stack()
      await seeded(s)
      // The editor owns the other household too, so the role check passes and the id must not.
      const as = open(s, EDITOR)
      const there = { groupId: otherGroupId }
      await as.command("position.delete", deletion)
      s.positions.writes = 0

      const answers = [
        await as.command("position.delete", { ...deletion, version: 2 }),
        await as.command("position.update", { ...update, ...there }),
        await as.command("position.delete", { ...deletion, ...there }),
      ]

      for (const answer of answers) {
        expect(answer).toMatchObject({
          kind: "server.error",
          code: "not_found",
          details: { code: "POSITION_NOT_FOUND" },
        })
      }
      expect(s.positions.writes).toBe(0)
      as.shutdown()
    })

    it("refuses a quantity that is no exact positive decimal string, naming the field", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      for (const quantity of ["0", "-1", "1e3", "1.123456789", "1234567890123", 1.5]) {
        const answer = await as.command("position.create", { ...create, quantity })
        expect(answer).toMatchObject({
          kind: "server.error",
          code: "bad_request",
          details: { code: "INVALID_REQUEST" },
        })
      }
      expect(s.positions.writes).toBe(0)
      as.shutdown()
    })

    it("reads the smallest and the largest quantity back exactly", async () => {
      const s = stack()
      const as = open(s, EDITOR)

      const small = await as.command("position.create", { ...create, quantity: "0.00000001" })
      const large = await as.command("position.create", {
        ...create,
        id: uuidV7(),
        exchange: "NYSE",
        quantity: "999999999999.99999999",
      })

      expect(small).toMatchObject({ payload: { position: { quantity: "0.00000001" } } })
      expect(large).toMatchObject({ payload: { position: { quantity: "999999999999.99999999" } } })
      as.shutdown()
    })
  })
}

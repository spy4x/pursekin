import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import type { RetryOptions } from "@spy4x/realtime/calls"
import { installLocalStorage } from "@spy4x/platform/browser/testing"
import { StatementAiError } from "@domain/transactions"
import {
  callCommandOverHttp,
  callQuery,
  configureModules,
  startModules,
  stopChanges,
} from "../modules.ts"
import { sessionState } from "./session.ts"
import { createStatementAiPort, type StatementAiCalls } from "./statement-ai.ts"

const GROUP = `0190a000-0000-7000-8000-000000000001`
const IMPORT = `0190a000-0000-7000-8000-000000000002`
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const realFetch = globalThis.fetch
const globals = globalThis as { document?: unknown; location?: unknown; WebSocket?: unknown }
const realWebSocket = globals.WebSocket
const signedOut = sessionState.value

/** Calls that record what was sent and answer `answer`, or throw it when it is an error. */
function calls(answer: unknown) {
  const sent: { kind: string; name: string; payload: unknown; options?: RetryOptions }[] = []
  const reply = <T>() =>
    answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer as T)
  const port: StatementAiCalls = {
    query<T>(name: string, payload: unknown) {
      sent.push({ kind: `query`, name, payload })
      return reply<T>()
    },
    command<T>(name: string, payload: unknown, options: RetryOptions) {
      sent.push({ kind: `command`, name, payload, options })
      return reply<T>()
    },
  }
  return { sent, port }
}

class FakeWebSocket {
  static opened: FakeWebSocket[] = []
  readyState = 0
  #listeners = new Map<string, Set<(event: unknown) => void>>()
  sent: Record<string, unknown>[] = []
  constructor(readonly url: string, readonly protocols?: string | string[]) {
    FakeWebSocket.opened.push(this)
  }
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.#listeners.set(type, (this.#listeners.get(type) ?? new Set()).add(listener))
  }
  removeEventListener(type: string, listener: (event: unknown) => void) {
    this.#listeners.get(type)?.delete(listener)
  }
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }
  close() {
    this.readyState = 3
    this.#emit(`close`, {})
  }
  #emit(type: string, event: unknown) {
    for (const listener of [...this.#listeners.get(type) ?? []]) listener(event)
  }
  accept() {
    this.readyState = 1
    this.#emit(`open`, {})
  }
  receive(frame: unknown) {
    this.#emit(`message`, { data: JSON.stringify(frame) })
  }
}

function pageWithSockets() {
  FakeWebSocket.opened = []
  globals.location = { protocol: `https:`, host: `app.example.com` }
  globals.WebSocket = FakeWebSocket
  globals.document = {
    visibilityState: `visible`,
    addEventListener: () => {},
    removeEventListener: () => {},
  }
}

async function until(done: () => boolean): Promise<void> {
  for (let turns = 0; !done(); turns++) {
    if (turns > 200) throw new Error(`the condition never held`)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

async function openSocket(): Promise<FakeWebSocket> {
  pageWithSockets()
  configureModules({ realtime: true, offline: false })
  startModules(7, { pull: () => {}, check: () => Promise.resolve() })
  const socket = FakeWebSocket.opened[0]
  socket.accept()
  await until(() => socket.sent.some((frame) => frame.kind === `client.sync`))
  const frame = socket.sent.find((sent) => sent.kind === `client.sync`)
  socket.receive({ kind: `server.ack`, ackId: frame?.id })
  return socket
}

let restoreLocalStorage = () => {}
beforeEach(() => {
  restoreLocalStorage = installLocalStorage().restore
})

afterEach(() => {
  restoreLocalStorage()
  stopChanges()
  configureModules({})
  sessionState.value = signedOut
  globalThis.fetch = realFetch
  delete globals.document
  delete globals.location
  globals.WebSocket = realWebSocket
})

describe(`the AI read's calls`, () => {
  it(`asks for the sample of the open import as a query`, async () => {
    const { sent, port } = calls({ provider: `deepseek`, prompt: `x` })
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {})
    expect(await ai.sample()).toEqual({ provider: `deepseek`, prompt: `x` })
    expect(sent).toEqual([{
      kind: `query`,
      name: `statement.aiSample`,
      payload: { groupId: GROUP, importId: IMPORT },
    }])
  })

  it(`sends each press once with a 150s timeout and a distinct UUIDv7 idempotency key`, async () => {
    const { sent, port } = calls({ status: `refused`, failure: `invalid-reply`, guess: null })
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {})
    await ai.send()
    await ai.send(`llm.example.com`, `ollama@https://llm.example.com`)
    expect(sent.map(({ name, payload }) => ({ name, payload }))).toEqual([
      { name: `statement.aiSend`, payload: { groupId: GROUP, importId: IMPORT } },
      {
        name: `statement.aiSend`,
        payload: {
          groupId: GROUP,
          importId: IMPORT,
          provider: `llm.example.com`,
          target: `ollama@https://llm.example.com`,
        },
      },
    ])
    for (const call of sent) {
      expect(call.options?.attempts).toBe(1)
      expect(call.options?.timeoutMs).toBe(150_000)
    }
    const [first, second] = sent.map((call) => call.options?.newKey?.())
    expect(first).toMatch(UUID_V7)
    expect(second).toMatch(UUID_V7)
    expect(second).not.toBe(first)
  })

  it(`re-reads the open import when the AI's columns read the file`, async () => {
    const { port } = calls({ status: `read`, import: {} })
    let refreshed = 0
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
    })
    await ai.send()
    expect(refreshed).toBe(1)
  })

  it(`leaves the import alone when the reply is refused`, async () => {
    const { port } = calls({ status: `refused`, failure: `invalid-reply`, guess: null })
    let refreshed = 0
    const ai = createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
    })
    await ai.send()
    expect(refreshed).toBe(0)
  })

  it(`turns mapped server refusal codes into StatementAiError without refreshing`, async () => {
    for (const code of [`HOUSEHOLD_LIMIT`, `PROVIDER_FAILED`] as const) {
      const refusal = new RealtimeRequestError(`forbidden`, `refused`, undefined, {
        reason: code,
      })
      const { port } = calls(refusal)
      let refreshed = 0
      const error = await createStatementAiPort(GROUP, IMPORT, port, () => {
        refreshed++
      }).send().catch((e) => e)
      expect(error).toBeInstanceOf(StatementAiError)
      expect((error as StatementAiError).code).toBe(code)
      expect(refreshed).toBe(0)
    }
  })

  it(`rethrows unmapped server refusal codes unchanged without refreshing`, async () => {
    for (const reason of [`ROLE_INSUFFICIENT`, `VERSION_CONFLICT`]) {
      const refusal = new RealtimeRequestError(`conflict`, reason, undefined, { reason })
      const { port } = calls(refusal)
      let refreshed = 0
      const error = await createStatementAiPort(GROUP, IMPORT, port, () => {
        refreshed++
      }).send().catch((e) => e)
      expect(error).toBe(refusal)
      expect(refreshed).toBe(0)
    }
  })

  it(`reloads the import once and rethrows when send loses the connection`, async () => {
    const lost = new ConnectionLostError(`network down`)
    const { port } = calls(lost)
    let refreshed = 0
    const error = await createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
    }).send().catch((e) => e)
    expect(error).toBe(lost)
    expect(refreshed).toBe(1)
  })

  it(`still rethrows the original lost-connection error when refresh fails`, async () => {
    const lost = new ConnectionLostError(`network down`)
    const { port } = calls(lost)
    let refreshed = 0
    const error = await createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
      return Promise.reject(new Error(`refresh failed`))
    }).send().catch((e) => e)
    expect(error).toBe(lost)
    expect(refreshed).toBe(1)
  })

  it(`does not refresh when sample loses the connection`, async () => {
    const lost = new ConnectionLostError(`socket closed`)
    const { port } = calls(lost)
    let refreshed = 0
    const error = await createStatementAiPort(GROUP, IMPORT, port, () => {
      refreshed++
    }).sample().catch((e) => e)
    expect(error).toBe(lost)
    expect(refreshed).toBe(0)
  })

  it(`passes any other failure through unchanged`, async () => {
    const lost = new Error(`socket closed`)
    const { port } = calls(lost)
    const error = await createStatementAiPort(GROUP, IMPORT, port, () => {}).sample().catch((e) =>
      e
    )
    expect(error).toBe(lost)
  })
})

describe(`the AI read over HTTP alone`, () => {
  it(`resolves a 60-second response with one fetch, zero socket frames, and one refresh`, async () => {
    const socket = await openSocket()
    const beforeCall = socket.sent.length
    const fetches: string[] = []
    let refreshed = 0

    const time = new FakeTime()
    try {
      globalThis.fetch = ((url: string, init?: RequestInit) => {
        fetches.push(url)
        return new Promise<Response>((resolve, reject) => {
          const timer = setTimeout(
            () => resolve(Response.json({ result: { status: `read`, import: { id: IMPORT } } })),
            60_000,
          )
          init?.signal?.addEventListener(`abort`, () => {
            clearTimeout(timer)
            reject(init.signal?.reason ?? new DOMException(`aborted`, `AbortError`))
          })
        })
      }) as unknown as typeof fetch

      const ai = createStatementAiPort(
        GROUP,
        IMPORT,
        { query: callQuery, command: callCommandOverHttp },
        () => {
          refreshed++
        },
      )
      const pending = ai.send()
      await time.tickAsync(60_000)
      const result = await pending

      expect(result).toEqual({ status: `read`, import: { id: IMPORT } })
      expect(fetches).toEqual([`/api/call/statement.aiSend`])
      expect(socket.sent.slice(beforeCall)).toEqual([])
      expect(refreshed).toBe(1)
    } finally {
      time.restore()
    }
  })

  it(`makes one fetch and zero socket frames when an open socket drops mid-call`, async () => {
    const socket = await openSocket()
    const beforeCall = socket.sent.length
    const fetches: string[] = []
    let resolveFetch!: (response: Response) => void
    globalThis.fetch = ((url: string) => {
      fetches.push(url)
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve
      })
    }) as unknown as typeof fetch

    const ai = createStatementAiPort(
      GROUP,
      IMPORT,
      { query: callQuery, command: callCommandOverHttp },
      () => {},
    )
    const pending = ai.send()
    await until(() => fetches.length === 1)
    socket.close()
    resolveFetch(Response.json({ result: { status: `read`, import: { id: IMPORT } } }))
    const result = await pending

    expect(result).toEqual({ status: `read`, import: { id: IMPORT } })
    expect(fetches).toEqual([`/api/call/statement.aiSend`])
    expect(socket.sent.slice(beforeCall)).toEqual([])
  })

  it(`makes one fetch, refreshes once, and rethrows ConnectionLostError on network failure`, async () => {
    await openSocket()
    const fetches: string[] = []
    let refreshed = 0
    globalThis.fetch = ((url: string) => {
      fetches.push(url)
      return Promise.reject(new TypeError(`network down`))
    }) as unknown as typeof fetch

    const ai = createStatementAiPort(
      GROUP,
      IMPORT,
      { query: callQuery, command: callCommandOverHttp },
      () => {
        refreshed++
      },
    )
    const error = await ai.send().catch((e) => e)

    expect(error).toBeInstanceOf(ConnectionLostError)
    expect(fetches).toEqual([`/api/call/statement.aiSend`])
    expect(refreshed).toBe(1)
  })
})

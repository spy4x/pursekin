import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import type { StatementImportData } from "@ui/imports/statement-import.tsx"
import { installLocalStorage } from "@spy4x/platform/browser/testing"
import { configureModules, startModules, stopChanges } from "../modules.ts"
import { sessionState } from "../state/session.ts"
import { useStatementImportData } from "./statement-import-data.ts"

const GROUP = `0190a000-0000-7000-8000-000000000001`
const IMPORT = `0190a000-0000-7000-8000-000000000002`

const realFetch = globalThis.fetch
const globals = globalThis as { document?: unknown; location?: unknown; WebSocket?: unknown }
const realWebSocket = globals.WebSocket
const signedOut = sessionState.value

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
    const frame = JSON.parse(data) as Record<string, unknown>
    this.sent.push(frame)
    if (frame.kind === `client.command` || frame.kind === `client.call`) {
      queueMicrotask(() =>
        this.receive({
          kind: `server.result`,
          requestId: frame.id,
          payload: { status: `refused`, failure: `invalid-reply`, guess: null },
        })
      )
    }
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

async function until(done: () => boolean): Promise<void> {
  for (let turns = 0; !done(); turns++) {
    if (turns > 200) throw new Error(`the condition never held`)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

async function openSocket(): Promise<FakeWebSocket> {
  FakeWebSocket.opened = []
  globals.location = { protocol: `https:`, host: `app.example.com` }
  globals.WebSocket = FakeWebSocket
  globals.document = {
    visibilityState: `visible`,
    addEventListener: () => {},
    removeEventListener: () => {},
  }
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

describe(`useStatementImportData`, () => {
  it(`sends statement.aiSend over HTTP alone even while the socket is open`, async () => {
    const socket = await openSocket()
    const beforeCall = socket.sent.length
    const fetches: string[] = []
    globalThis.fetch = ((url: string) => {
      fetches.push(url)
      return Promise.resolve(
        Response.json({
          result: { status: `refused`, failure: `invalid-reply`, guess: null },
        }),
      )
    }) as unknown as typeof fetch

    let data: StatementImportData | undefined
    function Probe() {
      data = useStatementImportData(GROUP, { importId: IMPORT })
      return null
    }
    renderToString(<Probe />)

    expect(data?.ai).toBeDefined()
    await data!.ai!.send()

    expect(fetches).toEqual([`/api/call/statement.aiSend`])
    expect(socket.sent.slice(beforeCall)).toEqual([])
  })
})

/** The fake page and socket of `modules.test.ts`. */

/** What a test puts in place of the browser's own; the test restores it. */
export const globals = globalThis as {
  document?: unknown
  location?: unknown
  WebSocket?: unknown
}

/** The page as the sync runner reads it: visible, and able to hide and show itself. */
export function visiblePage() {
  const listeners = new Set<() => void>()
  const page = {
    visibilityState: "visible",
    addEventListener: (_type: string, listener: () => void) => void listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => void listeners.delete(listener),
    /** Hides or shows the tab, as the browser does, and tells whoever listens. */
    show(visible: boolean) {
      page.visibilityState = visible ? "visible" : "hidden"
      for (const listener of [...listeners]) listener()
    },
  }
  globals.document = page
  return page
}

/** A browser socket that opens and drops only when the test says so. */
export class FakeWebSocket {
  static opened: FakeWebSocket[] = []
  readyState = 0
  #listeners = new Map<string, Set<(event: unknown) => void>>()
  constructor(readonly url: string, readonly protocols?: string | string[]) {
    FakeWebSocket.opened.push(this)
  }
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.#listeners.set(type, (this.#listeners.get(type) ?? new Set()).add(listener))
  }
  removeEventListener(type: string, listener: (event: unknown) => void) {
    this.#listeners.get(type)?.delete(listener)
  }
  /** The frames the page sent, parsed. */
  sent: Record<string, unknown>[] = []
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }
  close() {
    this.readyState = 3
  }
  #emit(type: string, event: unknown) {
    for (const listener of [...this.#listeners.get(type) ?? []]) listener(event)
  }
  /** The server accepted the socket. */
  accept() {
    this.readyState = 1
    this.#emit("open", {})
  }
  /** The server sent `frame`. */
  receive(frame: unknown) {
    this.#emit("message", { data: JSON.stringify(frame) })
  }
  /** The network dropped the socket. */
  drop() {
    this.readyState = 3
    this.#emit("close", { code: 1006, reason: "", wasClean: false })
  }
}

/** A page that can open sockets, all of them {@link FakeWebSocket}s. */
export function pageWithSockets() {
  FakeWebSocket.opened = []
  globals.location = { protocol: "https:", host: "app.example.com" }
  globals.WebSocket = FakeWebSocket
  return visiblePage()
}

/** Waits for `done`, one macrotask at a time; fails rather than wait for ever. */
export async function until(done: () => boolean): Promise<void> {
  for (let turns = 0; !done(); turns++) {
    if (turns > 200) throw new Error("the condition never held")
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/** Waits for the sync handshake on `socket`, then answers it as a server that adopted it. */
export async function acknowledge(socket: FakeWebSocket) {
  await until(() => socket.sent.some((frame) => frame.kind === `client.sync`))
  const frame = socket.sent.find((sent) => sent.kind === `client.sync`)
  socket.receive({ kind: `server.ack`, ackId: frame?.id })
}

/** The page the popup's tests render in: its DOM, its queue storage and its controls. */
import { afterAll, afterEach, beforeAll, beforeEach } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { fakes, GROUP, network } from "./clipper-view.fakes.ts"
import { ENGLISH } from "@ui/shell/i18n-testing.ts"
import { createMemoryOutboxStore, createPromiseLock } from "@spy4x/realtime/outbox"
import type { Kept } from "../browser.ts"
import type { DraftPayload, QueuePorts } from "../entry-queue.ts"
import { ClipperView } from "./clipper-view.tsx"

export const window = new Window({ url: "http://clipper.localhost/popup.html" })
const own = {
  chrome: (globalThis as { chrome?: unknown }).chrome,
  document: globalThis.document,
  fetch: globalThis.fetch,
  FormData: globalThis.FormData,
  getComputedStyle: globalThis.getComputedStyle,
  location: globalThis.location,
}

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    FormData: window.FormData,
    getComputedStyle: window.getComputedStyle.bind(window),
    location: window.location,
  })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

export let root: HTMLElement | null = null

/** This device's queue storage, new for each test. */
export let ports: QueuePorts
export let store: ReturnType<typeof createMemoryOutboxStore<DraftPayload, { version: number }>>
beforeEach(() => {
  network.online = true
  store = createMemoryOutboxStore()
  ports = {
    store,
    lock: createPromiseLock(),
    canSend: () => network.online,
    deleteStore: async () => {
      for (const draft of await store.readOutbox()) await store.removeEntry(draft.seq!)
    },
  }
})

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

export const SERVER = "https://app.pursekin.com"
export const TOKEN = "tpl_secret-token-0000"
export const CONNECTION = { server: SERVER, token: TOKEN, groupId: GROUP }

/** The part of `chrome.storage.local` a test replaces. */
export type Area = { set: (items: Kept) => Promise<void> }

/** Renders the popup and lets every call it starts settle. */
export async function popup(): Promise<void> {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = document.createElement("div")
  document.body.append(root)
  await act(() =>
    render(
      <I18nContext.Provider value={ENGLISH}>
        <ClipperView queuePorts={ports} />
      </I18nContext.Provider>,
      root!,
    )
  )
  await settle()
}

export async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  }
}

export function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

export async function type(selector: string, value: string): Promise<void> {
  const field = find<HTMLInputElement>(selector)
  field.value = value
  await act(() => {
    field.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
  })
}

export async function submit(selector: string): Promise<void> {
  await act(() => {
    find(selector).closest("form")!.dispatchEvent(
      new window.SubmitEvent("submit", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
  await settle()
}

/** The text of an element, `null` when absent: a failed assertion never prints a DOM node. */
export const shown = (name: string) =>
  document.querySelector(`[data-e2e="${name}"]`)?.textContent ?? null
export const press = async (name: string) => {
  await act(() => find(`[data-e2e="${name}"]`).click())
  await settle()
}

/** Opens once with a connection, so the lists are kept, then again without one. */
export async function openOffline(kept: Kept = { connection: CONNECTION, categoryId: `food` }) {
  const server = fakes(kept, { ai: `AI_OFF` })
  await popup()
  network.online = false
  await popup()
  return server
}

/** Saves the form with `amount`, offline. */
export async function saveOffline(amount: string): Promise<void> {
  await type(`#transaction-amount`, amount)
  await press(`transaction-save`)
}

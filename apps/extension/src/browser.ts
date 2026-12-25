/**
 * Every `chrome.*` call of the Clipper, so the rest stays web standards and a test fakes one
 * object. What is kept lives in `chrome.storage.local`, on this device only: never `sync`, never
 * the page.
 *
 * @module
 */
import type { Connection } from "./api.ts"
import { DEFAULT_SERVER } from "./connection.ts"
import type { EntryLists } from "./entry-form.ts"
import { readVisibleText } from "./page-text.ts"

/**
 * What the Clipper keeps: the connection, the account and category it saved with last, and the
 * household's lists as of the last open with whose they are, for a form without a connection.
 */
export interface Kept {
  connection?: Connection
  accountId?: string
  categoryId?: string
  lists?: EntryLists & Pick<Connection, `server` | `groupId`>
}

/** The parts of the extension API the Clipper calls, typed here instead of a types package. */
interface ChromeApi {
  storage: {
    local: {
      get(keys: string[]): Promise<Kept>
      set(items: Kept): Promise<void>
      clear(): Promise<void>
    }
  }
  tabs: {
    query(query: { active: boolean; currentWindow: boolean }): Promise<{ id?: number }[]>
    create(properties: { url: string }): Promise<unknown>
  }
  scripting: {
    executeScript(injection: {
      target: { tabId: number }
      func: () => string
    }): Promise<{ result?: unknown }[]>
  }
  permissions: {
    request(permissions: { origins: string[] }): Promise<boolean>
    remove?(permissions: { origins: string[] }): Promise<boolean>
  }
}

declare const chrome: ChromeApi

/** What the Clipper kept on this device. */
export function kept(): Promise<Kept> {
  return chrome.storage.local.get([`connection`, `accountId`, `categoryId`, `lists`])
}

/** Keeps `items` next to what is kept already. */
export function keep(items: Kept): Promise<void> {
  return chrome.storage.local.set(items)
}

/** Forgets everything kept here: the token, the household, its lists and the last choices. */
export function forget(): Promise<void> {
  return chrome.storage.local.clear()
}

/**
 * The visible text of the tab the person clicked the Clipper on, from {@link readVisibleText};
 * `null` when the browser lets no extension read it, such as its own pages and the Web Store.
 */
export async function pageText(): Promise<string | null> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab?.id === undefined) return null
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readVisibleText,
    })
    return typeof frame?.result === `string` ? frame.result : null
  } catch {
    return null
  }
}

/**
 * Whether the Clipper may call `origin`. The default server is granted at install; another one is
 * asked for now, which the browser allows only during the click that connects, so call this
 * before anything else is awaited.
 */
export function allowServer(origin: string): Promise<boolean> {
  if (origin === DEFAULT_SERVER) return Promise.resolve(true)
  const { protocol, hostname } = new URL(origin)
  return chrome.permissions.request({ origins: [`${protocol}//${hostname}/*`] })
}

/** Opens `url` in a new tab. */
export function openTab(url: string): void {
  void chrome.tabs.create({ url })
}

/** Closes the popup window. */
export function closePopup(): void {
  globalThis.close()
}

/**
 * Drops a self-hosted server's host permission when disconnecting. The default server is granted at
 * install and cannot be removed; errors are ignored so disconnect still completes.
 */
export async function forgetServer(origin: string): Promise<void> {
  if (origin === DEFAULT_SERVER) return
  try {
    const { protocol, hostname } = new URL(origin)
    await chrome.permissions.remove?.({ origins: [`${protocol}//${hostname}/*`] })
  } catch {
    // Already removed or unsupported in this browser.
  }
}

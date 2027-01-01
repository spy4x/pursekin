import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { installLocalStorage } from "@spy4x/platform/browser/testing"
import { TransactionKind } from "@domain/transactions"
import {
  configureModules,
  currentLayer,
  rememberUser,
  startModules,
  stopChanges,
  watchUnsentChanges,
} from "../modules.ts"
import { sessionState, type SessionUser } from "../state/session.ts"
import { createDeviceMemory } from "./device-memory.ts"
import { stopOffline } from "./index.ts"
import { createMemoryStorage } from "./memory-storage.ts"
import { pause } from "./modules-queue-fixture.ts"
import { transactionsQueueDatabase } from "./transactions-cache.ts"
import { transfersQueueDatabase } from "./transfers-cache.ts"

const realFetch = globalThis.fetch
const globals = globalThis as { document?: unknown }
const signedOut = sessionState.value
const user = (id: number) => ({ id }) as SessionUser

let restoreLocalStorage = () => {}
beforeEach(() => {
  restoreLocalStorage = installLocalStorage().restore
  globals.document = {
    visibilityState: "visible",
    addEventListener: () => {},
    removeEventListener: () => {},
  }
})

afterEach(() => {
  restoreLocalStorage()
  stopChanges()
  configureModules({})
  sessionState.value = signedOut
  globalThis.fetch = realFetch
  delete globals.document
})

/** A device holding one queued entry and one queued transfer of `userId`'s. */
async function deviceWithMoneyQueues(userId: number) {
  const storage = createMemoryStorage()
  const queued = {
    kind: "create" as const,
    baseVersion: 0,
    attempted: false,
    status: "pending" as const,
    queuedAt: "2026-10-01T08:00:00.000Z",
  }
  await storage.of(userId).transactionsQueue.putEntry({
    ...queued,
    key: "key-t-1",
    entityId: "t-1",
    payload: {
      groupId: "g-1",
      accountId: "a-1",
      categoryId: "c-1",
      kind: TransactionKind.EXPENSE,
      amount: 450,
      currency: "EUR",
      accountAmount: null,
      memo: "Coffee",
      date: "2026-10-01",
      accountCurrency: "EUR",
    },
  })
  await storage.of(userId).transfersQueue.putEntry({
    ...queued,
    key: "key-x-1",
    entityId: "x-1",
    payload: {
      groupId: "g-1",
      fromAccountId: "a-1",
      toAccountId: "a-2",
      sentAmount: 5000,
      receivedAmount: null,
      memo: "Savings",
      date: "2026-10-01",
      fromCurrency: "EUR",
      toCurrency: "EUR",
    },
  })
  return storage
}

describe("discarded entries and transfers", () => {
  const reads = { pull: () => {}, check: () => Promise.resolve() }

  for (const [offline, id] of [[true, 31], [false, 32]] as const) {
    it(`are never sent after only their queue deletion failed (offline=${offline})`, async () => {
      const storage = await deviceWithMoneyQueues(id)
      const money = [transactionsQueueDatabase(id), transfersQueueDatabase(id)]
      const first = createDeviceMemory(() => true)
      first.rememberUser(user(id))
      const databases = {
        list: storage.databases.list,
        delete: (name: string) =>
          money.includes(name)
            ? Promise.reject(new Error("blocked"))
            : storage.databases.delete(name),
      }
      const sent: string[] = []
      globalThis.fetch = ((url: string) => {
        sent.push(url)
        return Promise.resolve(Response.error())
      }) as unknown as typeof fetch
      try {
        await first.wipeDevice(storage, databases)
        expect(await storage.of(id).transactionsQueue.readOutbox()).toHaveLength(1)
        expect(await storage.of(id).transfersQueue.readOutbox()).toHaveLength(1)
        configureModules({ realtime: false, offline })
        sessionState.value = { ...signedOut, user: user(id) }
        rememberUser(user(id), storage, databases)
        startModules(id, reads, { storage, databases })
        await pause(0)
        dispatchEvent(new Event("online"))
        await pause(0)
        expect(sent).toEqual([])
        expect(currentLayer()).toBeNull()
        expect(await watchUnsentChanges()).toBeNull()
      } finally {
        await stopOffline()
      }
    })
  }
})

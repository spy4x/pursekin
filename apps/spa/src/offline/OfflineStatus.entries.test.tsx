/**
 * What the sync strip shows a person for a household's entries and transfers the server refused:
 * the conflicts they choose on, never the ones the transactions list handles itself (a deleted
 * account or category). Drawn in a browser DOM (happy-dom) over a layer that holds the queue in
 * memory. Seed's own cases (notes and tags) are in `OfflineStatus.test.tsx`.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import type { CallPort } from "@spy4x/realtime/calls"
import { TransactionKind } from "@domain/transactions"
import { conflictsToReview, OfflineStatus } from "./OfflineStatus.tsx"
import { startOffline, stopOffline } from "./index.ts"
import { createMemoryStorage } from "./memory-storage.ts"
import { REFERENCE_GONE } from "./transactions-collection.ts"
import { TRANSFER_ACCOUNT_GONE } from "./transfers-collection.ts"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document, getComputedStyle: globalThis.getComputedStyle }

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    getComputedStyle: window.getComputedStyle.bind(window),
  })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

/** What each pressed "Review changes" asked for: the household, and where its choice is made. */
let reviewed: [string, string][] = []

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  root = null
  reviewed = []
  conflictsToReview.value = null
  await stopOffline()
})

/** Lets the layer read its queues. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** A layer that may not send, on a device that holds `storage`, drawn as the strip of group g-1. */
async function mountStrip(storage: ReturnType<typeof createMemoryStorage>) {
  startOffline(7, { calls: {} as unknown as CallPort, canSend: () => false }, storage)
  await settle()
  root = window.document.createElement("div") as unknown as HTMLElement
  window.document.body.append(root as never)
  await act(() =>
    render(
      <OfflineStatus
        groupId="g-1"
        groups={[{ id: "g-1", name: "Here" }, { id: "g-2", name: "Beta" }]}
        onResolved={() => {}}
        onReview={(groupId, reviewAt) => reviewed.push([groupId, reviewAt])}
      />,
      root!,
    )
  )
}

const text = () => root!.textContent ?? ""

/**
 * What `check` returns once it stops throwing, retried for up to five seconds. The layer reads and
 * writes its queues in a number of timer turns that grows on a loaded machine, so a fixed count of
 * turns misses the result in CI.
 */
async function eventually<T>(check: () => T | Promise<T>): Promise<T> {
  const deadline = Date.now() + 5_000
  for (;;) {
    try {
      return await check()
    } catch (error) {
      if (Date.now() > deadline) throw error
    }
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))
  }
}

/** The element `selector` names, once the strip draws it. */
function shown(selector: string): Promise<HTMLElement> {
  return eventually(() => {
    const element = root!.querySelector(selector) as HTMLElement | null
    if (!element) throw new Error(`${selector} never showed`)
    return element
  })
}

/** A queued entry the server refused, with `message` as the conflict's reason. */
function refusedEntry(id: string, memo: string, message: string) {
  return {
    key: `key-${id}`,
    entityId: id,
    kind: "create" as const,
    payload: {
      groupId: "g-1",
      accountId: "a-1",
      categoryId: "c-1",
      kind: TransactionKind.EXPENSE,
      amount: 450,
      currency: "EUR",
      accountAmount: null,
      memo,
      date: "2026-11-12",
      accountCurrency: "EUR",
    },
    baseVersion: 0,
    attempted: true,
    status: "conflict" as const,
    conflict: { reason: "rejected" as const, message, server: null },
    queuedAt: "2026-11-12T08:00:00.000Z",
  }
}

/** A queued transfer the server refused, with `message` as the conflict's reason. */
function refusedTransfer(id: string, memo: string, message: string) {
  return {
    key: `key-${id}`,
    entityId: id,
    kind: "create" as const,
    payload: {
      groupId: "g-1",
      fromAccountId: "a-1",
      toAccountId: "a-2",
      sentAmount: 5000,
      receivedAmount: null,
      memo,
      date: "2026-11-12",
      fromCurrency: "EUR",
      toCurrency: "EUR",
    },
    baseVersion: 0,
    attempted: true,
    status: "conflict" as const,
    conflict: { reason: "rejected" as const, message, server: null },
    queuedAt: "2026-11-12T08:00:00.000Z",
  }
}

/** `entry`, queued in household g-2 while the strip shows g-1. */
function inBeta<T extends { payload: { groupId: string } }>(entry: T): T {
  return { ...entry, payload: { ...entry.payload, groupId: "g-2" } }
}

describe("OfflineStatus, another household's entries and transfers", () => {
  const version = `TransactionSync.version`
  const cases = [
    {
      name: "a refused expense",
      transactions: [refusedEntry("t-1", "Coffee", version)],
      line: "1 change in ⁨Beta⁩ needs your choice.",
      reviewAt: "strip",
    },
    {
      name: "a refused transfer",
      transfers: [refusedTransfer("x-1", "Savings", `TransferSync.version`)],
      line: "1 change in ⁨Beta⁩ needs your choice.",
      reviewAt: "strip",
    },
    {
      name: "an expense whose account was deleted",
      transactions: [refusedEntry("t-1", "Coffee", REFERENCE_GONE.account)],
      line: "1 change in ⁨Beta⁩ needs your choice.",
      reviewAt: "transactions",
    },
    {
      name: "an expense whose category was deleted",
      transactions: [refusedEntry("t-1", "Coffee", REFERENCE_GONE.category)],
      line: "1 change in ⁨Beta⁩ needs your choice.",
      reviewAt: "transactions",
    },
    {
      name: "a transfer whose account was deleted",
      transfers: [refusedTransfer("x-1", "Savings", TRANSFER_ACCOUNT_GONE)],
      line: "1 change in ⁨Beta⁩ needs your choice.",
      reviewAt: "transactions",
    },
    {
      // Only the transactions list shows both: the strip, and the row of the deleted account.
      name: "a refused expense next to one whose account was deleted",
      transactions: [
        refusedEntry("t-1", "Coffee", REFERENCE_GONE.account),
        refusedEntry("t-2", "Flowers", version),
      ],
      line: "2 changes in ⁨Beta⁩ need your choice.",
      reviewAt: "transactions",
    },
  ]
  for (const { name, transactions = [], transfers = [], line, reviewAt } of cases) {
    it(`names ${name}, and its Review changes leads to the ${reviewAt}`, async () => {
      const storage = createMemoryStorage()
      const device = storage.of(7)
      for (const entry of transactions) await device.transactionsQueue.putEntry(inBeta(entry))
      for (const entry of transfers) await device.transfersQueue.putEntry(inBeta(entry))

      await mountStrip(storage)
      const review = await shown("[data-e2e=sync-other-group] button")
      await act(() => review.click())

      expect(root!.querySelector("[data-e2e=sync-other-group] p")?.textContent).toBe(line)
      expect(reviewed).toEqual([["g-2", reviewAt]])
    })
  }
})

describe("OfflineStatus, a household's entries and transfers", () => {
  it("shows a transfer changed by someone else with the transfers' own words, leaving out one whose account was deleted", async () => {
    const storage = createMemoryStorage()
    const queue = storage.of(7).transfersQueue
    await queue.putEntry(refusedTransfer("x-1", "Savings", TRANSFER_ACCOUNT_GONE))
    await queue.putEntry({
      ...refusedTransfer("x-2", "Rent pot", `TransferSync.version`),
      kind: "update",
      baseVersion: 1,
      conflict: { reason: "version", message: `TransferSync.version`, server: null },
    })

    await mountStrip(storage)

    await eventually(() => {
      const messages = [...root!.querySelectorAll("[data-e2e=conflict-message]")]
        .map((message) => message.textContent)
      expect(messages).toEqual(["Someone changed this transfer while you were offline."])
      expect(text()).toContain("1 change needs your choice")
      expect(text()).toContain("Rent pot")
      expect(text()).not.toContain("Savings")
    })
  })

  it("hides itself when the only conflict is a transfer whose account was deleted", async () => {
    const storage = createMemoryStorage()
    await storage.of(7).transfersQueue.putEntry(
      refusedTransfer("x-1", "Savings", TRANSFER_ACCOUNT_GONE),
    )

    await mountStrip(storage)

    expect(root!.innerHTML).toBe("")
  })

  /** A device whose queued edit of transfer x-2 met the server's newer version 3. */
  async function transferConflict() {
    const storage = createMemoryStorage()
    const server = {
      id: "x-2",
      groupId: "g-1",
      fromAccountId: "a-1",
      toAccountId: "a-2",
      sentAmount: 7000,
      receivedAmount: 7000,
      converted: false,
      memo: "Theirs",
      date: "2026-11-12",
      version: 3,
      changeSequence: "3",
      createdByUserId: 7,
      updatedByUserId: 8,
      createdAt: "2026-11-12T08:00:00.000Z",
      updatedAt: "2026-11-12T09:00:00.000Z",
    }
    await storage.of(7).transfersQueue.putEntry({
      ...refusedTransfer("x-2", "Mine", `TransferSync.version`),
      kind: "update",
      baseVersion: 1,
      conflict: { reason: "version", message: `TransferSync.version`, server },
    })
    await mountStrip(storage)
    const click = async (choice: string) => {
      const button = await shown(`[data-conflict-choice=${choice}]`)
      await act(() => button.click())
    }
    return { storage, click }
  }

  it("queues a transfer edit again over the server's version when the person keeps their own", async () => {
    const { storage, click } = await transferConflict()

    await click("mine")

    await eventually(async () =>
      expect(await storage.of(7).transfersQueue.readOutbox()).toMatchObject([
        { entityId: "x-2", status: "pending", baseVersion: 3 },
      ])
    )
  })

  it("drops a queued transfer edit when the person uses the server's", async () => {
    const { storage, click } = await transferConflict()

    await click("theirs")

    await eventually(async () =>
      expect(await storage.of(7).transfersQueue.readOutbox()).toEqual([])
    )
  })

  it("leaves out entries refused for a deleted account or category, which the list handles", async () => {
    const storage = createMemoryStorage()
    const queue = storage.of(7).transactionsQueue
    await queue.putEntry(refusedEntry("t-1", "Market stall", REFERENCE_GONE.account))
    await queue.putEntry(refusedEntry("t-2", "Flowers", REFERENCE_GONE.category))
    await queue.putEntry({
      ...refusedEntry("t-3", "Coffee", `TransactionSync.version`),
      kind: "update",
      baseVersion: 1,
      conflict: { reason: "version", message: `TransactionSync.version`, server: null },
    })

    await mountStrip(storage)

    await eventually(() => {
      const messages = [...root!.querySelectorAll("[data-e2e=conflict-message]")]
        .map((message) => message.textContent)
      expect(messages).toEqual(["Someone changed this transaction while you were offline."])
      expect(text()).toContain("1 change needs your choice")
      expect(text()).toContain("Coffee")
      expect(text()).not.toContain("Market stall")
      expect(text()).not.toContain("Flowers")
    })
  })

  it("hides itself when the only conflicts are entries refused for a deleted account or category", async () => {
    const storage = createMemoryStorage()
    const queue = storage.of(7).transactionsQueue
    await queue.putEntry(refusedEntry("t-1", "Market stall", REFERENCE_GONE.account))
    await queue.putEntry(refusedEntry("t-2", "Flowers", REFERENCE_GONE.category))

    await mountStrip(storage)

    expect(root!.innerHTML).toBe("")
  })
})

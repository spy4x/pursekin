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
import { createTranslator, type Translator } from "@spy4x/platform/universal/i18n"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import app from "@i18n/app/en.ts"
import appAr from "@i18n/app/ar.ts"
import { TransactionKind } from "@domain/transactions"
import { READ_KEYS } from "../state/read-keys.ts"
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
async function mountStrip(
  storage: ReturnType<typeof createMemoryStorage>,
  translator?: Translator<string>,
) {
  startOffline(7, { calls: {} as unknown as CallPort, canSend: () => false }, storage)
  await settle()
  root = window.document.createElement("div") as unknown as HTMLElement
  window.document.body.append(root as never)
  const strip = (
    <OfflineStatus
      groupId="g-1"
      groups={[{ id: "g-1", name: "Here" }, { id: "g-2", name: "Beta" }]}
      onResolved={() => {}}
      onReview={(groupId, reviewAt) => reviewed.push([groupId, reviewAt])}
    />
  )
  await act(() =>
    render(
      translator ? <I18nContext.Provider value={translator}>{strip}</I18nContext.Provider> : strip,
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

describe("OfflineStatus conflict diffs and transfer currencies", () => {
  const cachedAccounts = [
    { id: "a-eur", name: "Checking EUR", currency: "EUR" },
    { id: "a-usd", name: "Travel USD", currency: "USD" },
    { id: "a-gbp", name: "Savings GBP", currency: "GBP" },
  ]
  const cachedCategories = [
    { id: "c-food", name: "Groceries" },
    { id: "c-home", name: "Household" },
  ]

  function serverTx(overrides: Record<string, unknown> = {}) {
    return {
      id: "t-9",
      groupId: "g-1",
      accountId: "a-eur",
      categoryId: "c-food",
      kind: TransactionKind.EXPENSE,
      amount: -10000,
      currency: "EUR",
      accountAmount: -10000,
      converted: false,
      memo: "Weekly shop",
      date: "2026-11-12",
      tagIds: [],
      parts: [],
      version: 2,
      changeSequence: "2",
      createdByUserId: 7,
      updatedByUserId: 8,
      createdAt: "2026-11-12T08:00:00.000Z",
      updatedAt: "2026-11-12T09:00:00.000Z",
      ...overrides,
    }
  }

  function queuedTx(payloadOverrides: Record<string, unknown> = {}, serverOverrides = {}) {
    return {
      ...refusedEntry("t-9", "Weekly shop", `TransactionSync.version`),
      kind: "update" as const,
      baseVersion: 1,
      payload: {
        ...refusedEntry("t-9", "Weekly shop", `TransactionSync.version`).payload,
        accountId: "a-eur",
        categoryId: "c-food",
        kind: TransactionKind.EXPENSE,
        amount: 10000,
        currency: "EUR",
        accountCurrency: "EUR",
        tagIds: [],
        parts: [],
        ...payloadOverrides,
      },
      conflict: {
        reason: "version" as const,
        message: `TransactionSync.version`,
        server: serverTx(serverOverrides),
      },
    }
  }

  it("shows differing transaction account, category, split, tags, and kind with cached names", async () => {
    const storage = createMemoryStorage()
    const device = storage.of(7)
    await device.reads.set(READ_KEYS.accounts("g-1"), { value: cachedAccounts, savedAt: 1 })
    await device.reads.set(READ_KEYS.categories("g-1"), { value: cachedCategories, savedAt: 1 })
    await device.tagsQueue.putEntry({
      key: "tag-k1",
      entityId: "tag-offline",
      kind: "create",
      payload: { groupId: "g-1", name: "OfflineTag", color: "#1d4ed8" },
      baseVersion: 0,
      attempted: false,
      status: "pending",
      queuedAt: "2026-11-12T08:00:00.000Z",
    })
    await device.transactionsQueue.putEntry(
      queuedTx(
        {
          accountId: "a-eur",
          categoryId: "c-food",
          kind: TransactionKind.EXPENSE,
          parts: [
            { categoryId: "c-food", amount: 6000 },
            { categoryId: "c-home", amount: 4000 },
          ],
          tagIds: ["tag-offline", "tag-unknown"],
        },
        {
          accountId: "a-usd",
          categoryId: "c-home",
          kind: TransactionKind.INCOME,
          parts: [{ categoryId: "c-food", amount: -10000, accountAmount: -10000 }],
          tagIds: [],
        },
      ),
    )

    await mountStrip(storage)

    await shown("[data-e2e=conflict-diffs]")
    await eventually(() => {
      const row = (field: string) => {
        const el = root!.querySelector(`[data-e2e=conflict-diff-${field}]`)
        return {
          mine: el?.querySelector("[data-e2e=conflict-diff-mine]")?.textContent ?? "",
          theirs: el?.querySelector("[data-e2e=conflict-diff-theirs]")?.textContent ?? "",
        }
      }
      expect(row("account").mine).toContain("Checking EUR")
      expect(row("account").theirs).toContain("Travel USD")
      expect(row("category").mine).toContain("Groceries")
      expect(row("category").theirs).toContain("Household")
      expect(row("split").mine).toContain("Groceries")
      expect(row("split").mine).toContain("60.00")
      expect(row("split").mine).toContain("Household")
      expect(row("split").mine).toContain("40.00")
      expect(row("split").theirs).toContain("100.00")
      expect(row("split").theirs).not.toContain("-")
      expect(row("tags").mine).toContain("OfflineTag")
      expect(row("tags").mine).toContain("1 unknown tag")
      expect(row("tags").theirs).toContain("No tags")
      expect(row("kind").mine).toContain("Expense")
      expect(row("kind").theirs).toContain("Income")
    })
  })

  it("hides conflict-diffs when only date, amount, or memo differs on a transaction", async () => {
    const storage = createMemoryStorage()
    await storage.of(7).transactionsQueue.putEntry(
      queuedTx({ memo: "Mine memo", amount: 5000 }, { memo: "Theirs memo", amount: -7000 }),
    )

    await mountStrip(storage)

    await shown("[data-e2e=conflict-mine]")
    expect(root!.querySelector("[data-e2e=conflict-diffs]")).toBeNull()
  })

  it("formats the server's transfer amount in the server's own from-account currency", async () => {
    const storage = createMemoryStorage()
    const device = storage.of(7)
    await device.reads.set(READ_KEYS.accounts("g-1"), { value: cachedAccounts, savedAt: 1 })
    await device.transfersQueue.putEntry({
      ...refusedTransfer("x-9", "Move", `TransferSync.version`),
      kind: "update",
      baseVersion: 1,
      payload: {
        groupId: "g-1",
        fromAccountId: "a-eur",
        toAccountId: "a-gbp",
        sentAmount: 5000,
        receivedAmount: null,
        memo: "Move",
        date: "2026-11-12",
        fromCurrency: "EUR",
        toCurrency: "GBP",
      },
      conflict: {
        reason: "version",
        message: `TransferSync.version`,
        server: {
          id: "x-9",
          groupId: "g-1",
          fromAccountId: "a-usd",
          toAccountId: "a-gbp",
          sentAmount: 7000,
          receivedAmount: 5500,
          converted: true,
          memo: "Move",
          date: "2026-11-12",
          version: 2,
          changeSequence: "2",
          createdByUserId: 7,
          updatedByUserId: 8,
          createdAt: "2026-11-12T08:00:00.000Z",
          updatedAt: "2026-11-12T09:00:00.000Z",
        },
      },
    })

    await mountStrip(storage)

    await shown("[data-e2e=conflict-diff-from]")
    await eventually(() => {
      expect(root!.querySelector("[data-e2e=conflict-theirs]")?.textContent).toContain("$70.00")
      expect(root!.querySelector("[data-e2e=conflict-theirs]")?.textContent).not.toContain("€")
      const from = root!.querySelector("[data-e2e=conflict-diff-from]")
      expect(from?.querySelector("[data-e2e=conflict-diff-mine]")?.textContent).toContain(
        "Checking EUR",
      )
      expect(from?.querySelector("[data-e2e=conflict-diff-theirs]")?.textContent).toContain(
        "Travel USD",
      )
      const received = root!.querySelector("[data-e2e=conflict-diff-received]")
      expect(received?.querySelector("[data-e2e=conflict-diff-mine]")?.textContent).toContain(
        "Converted at the day's rate",
      )
      expect(received?.querySelector("[data-e2e=conflict-diff-theirs]")?.textContent).toContain(
        "£55.00",
      )
    })
  })

  it("omits the server's transfer amount when the server's from account is not cached", async () => {
    const storage = createMemoryStorage()
    await storage.of(7).transfersQueue.putEntry({
      ...refusedTransfer("x-10", "Move", `TransferSync.version`),
      kind: "update",
      baseVersion: 1,
      payload: {
        groupId: "g-1",
        fromAccountId: "a-eur",
        toAccountId: "a-gbp",
        sentAmount: 5000,
        receivedAmount: 4200,
        memo: "Move",
        date: "2026-11-12",
        fromCurrency: "EUR",
        toCurrency: "GBP",
      },
      conflict: {
        reason: "version",
        message: `TransferSync.version`,
        server: {
          id: "x-10",
          groupId: "g-1",
          fromAccountId: "a-mystery",
          toAccountId: "a-mystery-2",
          sentAmount: 7000,
          receivedAmount: 5500,
          converted: false,
          memo: "Move",
          date: "2026-11-12",
          version: 2,
          changeSequence: "2",
          createdByUserId: 7,
          updatedByUserId: 8,
          createdAt: "2026-11-12T08:00:00.000Z",
          updatedAt: "2026-11-12T09:00:00.000Z",
        },
      },
    })

    await mountStrip(storage)

    await shown("[data-e2e=conflict-diff-from]")
    expect(root!.querySelector("[data-e2e=conflict-theirs]")?.textContent).not.toContain("70")
    expect(root!.querySelector("[data-e2e=conflict-theirs]")?.textContent).not.toContain("€")
    expect(
      root!.querySelector("[data-e2e=conflict-diff-from] [data-e2e=conflict-diff-theirs]")
        ?.textContent,
    ).toContain("Unknown account")
    expect(
      root!.querySelector("[data-e2e=conflict-diff-to] [data-e2e=conflict-diff-theirs]")
        ?.textContent,
    ).toContain("Unknown account")
    expect(
      root!.querySelector("[data-e2e=conflict-diff-received] [data-e2e=conflict-diff-theirs]")
        ?.textContent,
    ).toContain("Unknown currency")
  })

  it("copies unmarked plain text including differing fields on Copy my text", async () => {
    let copiedText = ""
    const origClipboard = Object.getOwnPropertyDescriptor(window.navigator, "clipboard")
    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (value: string) => {
          copiedText = value
          return Promise.resolve()
        },
      },
    })
    try {
      const storage = createMemoryStorage()
      const device = storage.of(7)
      await device.reads.set(READ_KEYS.accounts("g-1"), { value: cachedAccounts, savedAt: 1 })
      await device.reads.set(READ_KEYS.categories("g-1"), { value: cachedCategories, savedAt: 1 })
      await device.transactionsQueue.putEntry(
        queuedTx(
          { accountId: "a-eur", categoryId: "c-food" },
          { accountId: "a-usd", categoryId: "c-home" },
        ),
      )

      await mountStrip(storage)
      await shown("[data-e2e=conflict-diff-account]")
      const copy = await shown("[data-e2e=conflict-copy]")
      await act(() => copy.click())

      await eventually(() => expect(copiedText).not.toBe(""))
      expect(copiedText).toContain("Account: Checking EUR")
      expect(copiedText).toContain("Category: Groceries")
      expect(copiedText).not.toMatch(/[\u2068\u2069\u200e\u200f]/)
    } finally {
      if (origClipboard) {
        Object.defineProperty(globalThis.navigator, "clipboard", origClipboard)
      }
    }
  })

  it("renders user-supplied names in bdi with translate=no in Arabic RTL", async () => {
    const ar = createTranslator({ language: `ar`, catalogs: [{ source: app, translation: appAr }] })
    const storage = createMemoryStorage()
    const device = storage.of(7)
    await device.reads.set(READ_KEYS.accounts("g-1"), {
      value: [
        { id: "a-eur", name: "حساب EUR", currency: "EUR" },
        { id: "a-usd", name: "سفر USD", currency: "USD" },
      ],
      savedAt: 1,
    })
    await device.transactionsQueue.putEntry(
      queuedTx({ accountId: "a-eur" }, { accountId: "a-usd" }),
    )

    await mountStrip(storage, ar)
    await shown("[data-e2e=conflict-diff-account]")
    await eventually(() => {
      const bdi = root!.querySelector(
        "[data-e2e=conflict-diff-account] [data-e2e=conflict-diff-mine] bdi",
      )
      expect(bdi?.textContent).toBe("حساب EUR")
      expect(bdi?.getAttribute("translate")).toBe("no")
    })
  })

  it("keeps the server's transfer amount on a delete conflict using the server's from-account currency", async () => {
    const storage = createMemoryStorage()
    const device = storage.of(7)
    await device.reads.set(READ_KEYS.accounts("g-1"), { value: cachedAccounts, savedAt: 1 })
    const deletedTransfer = (id: string, serverFromAccountId: string, memo: string) => ({
      ...refusedTransfer(id, "Move", `TransferSync.version`),
      kind: "delete" as const,
      baseVersion: 1,
      payload: {
        groupId: "g-1",
        fromAccountId: "a-eur",
        toAccountId: "a-usd",
        sentAmount: 5000,
        receivedAmount: null,
        memo: "Move",
        date: "2026-11-12",
        fromCurrency: "EUR",
        toCurrency: "USD",
      },
      conflict: {
        reason: "version" as const,
        message: `TransferSync.version`,
        server: {
          id,
          groupId: "g-1",
          fromAccountId: serverFromAccountId,
          toAccountId: "a-eur",
          sentAmount: 7000,
          receivedAmount: 6400,
          converted: false,
          memo,
          date: "2026-11-12",
          version: 2,
          changeSequence: "2",
          createdByUserId: 7,
          updatedByUserId: 8,
          createdAt: "2026-11-12T08:00:00.000Z",
          updatedAt: "2026-11-12T09:00:00.000Z",
        },
      },
    })
    await device.transfersQueue.putEntry(deletedTransfer("x-del-same", "a-usd", "Edited on server"))
    await device.transfersQueue.putEntry(
      deletedTransfer("x-del-unknown", "a-missing", "Unknown account edit"),
    )

    await mountStrip(storage)
    await eventually(() => {
      const theirs = [...root!.querySelectorAll("[data-e2e=conflict-theirs]")]
        .map((el) => el.textContent ?? "")
      expect(theirs.some((line) => line.includes("$70.00") && line.includes("Edited on server")))
        .toBe(true)
      const unknownLine = theirs.find((line) => line.includes("Unknown account edit")) ?? ""
      expect(unknownLine).toContain("2026-11-12")
      expect(unknownLine).not.toContain("70")
      expect(unknownLine).not.toContain("€")
      expect(root!.querySelector("[data-e2e=conflict-diffs]")).toBeNull()
    })
  })

  it("separates the side prefix from the value with a space and uses font-normal on muted fallbacks", async () => {
    const storage = createMemoryStorage()
    const device = storage.of(7)
    await device.transactionsQueue.putEntry(
      queuedTx(
        { accountId: "a-missing-1", parts: [], tagIds: [] },
        {
          accountId: "a-missing-2",
          parts: [{ categoryId: "c-missing", amount: -10000, accountAmount: -10000 }],
          tagIds: ["tag-missing"],
        },
      ),
    )

    await mountStrip(storage)
    await shown("[data-e2e=conflict-diff-account]")
    await eventually(() => {
      const mineAccount = root!.querySelector(
        "[data-e2e=conflict-diff-account] [data-e2e=conflict-diff-mine]",
      )
      expect(mineAccount?.textContent).toBe("Your version: Unknown account")
      const mutedFallback = mineAccount?.querySelector("span.text-muted:not(.sm\\:sr-only)")
      expect(mutedFallback?.className).toContain("font-normal")

      const splitPartCat = root!.querySelector(
        "[data-e2e=conflict-diff-split] [data-e2e=conflict-diff-theirs] li span",
      )
      expect(splitPartCat?.className).toContain("font-normal")
      expect(splitPartCat?.className).toContain("text-muted")

      const unknownTag = root!.querySelector(
        "[data-e2e=conflict-diff-tags] [data-e2e=conflict-diff-theirs] span.text-muted:not(.sm\\:sr-only)",
      )
      expect(unknownTag?.className).toContain("font-normal")
    })
  })
})

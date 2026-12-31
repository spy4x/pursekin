import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import {
  createTransactionsStore,
  TRANSACTION_MESSAGES,
  type TransactionItem,
} from "../state/transactions.ts"
import { createTransfersStore, TRANSFER_MESSAGES } from "../state/transfers.ts"
import {
  device,
  entryEditedOffline,
  groupId,
  references,
  savedEntry,
  savedTransfer,
  transferEditedOffline,
} from "./money-device-fixture.ts"

type Device = ReturnType<typeof device>

/**
 * One kind as a person uses it. `held` is a device with a saved row on screen, `queued` one whose
 * row also has an offline edit waiting.
 */
const kinds = [
  {
    kind: "entry",
    messages: TRANSACTION_MESSAGES,
    async held() {
      const dev = device({ transactions: [savedEntry] })
      const store = createTransactionsStore(dev.transactions, references)
      await store.open(groupId)
      return entryPerson(dev, store)
    },
    async queued() {
      const { dev, store } = await entryEditedOffline()
      return entryPerson(dev, store)
    },
  },
  {
    kind: "transfer",
    messages: TRANSFER_MESSAGES,
    async held() {
      const dev = device({ transfers: [savedTransfer] })
      const store = createTransfersStore(dev.transfers, references)
      await store.open(groupId)
      return transferPerson(dev, store)
    },
    async queued() {
      const { dev, store } = await transferEditedOffline()
      return transferPerson(dev, store)
    },
  },
]

function entryPerson(dev: Device, store: ReturnType<typeof createTransactionsStore>) {
  const money = (row: TransactionItem) => [row.amount, row.currency, row.accountAmount]
  return {
    dev,
    outbox: dev.layer.transactions.outbox,
    remove: () => store.remove(savedEntry.id),
    refresh: () => store.refresh(),
    /** Opens the row from the list again, so the editor holds the version on screen. */
    reopen() {
      store.closeForm()
      store.startEdit(savedEntry.id)
    },
    /** Types into the editor as it is and saves. */
    async save(memo: string) {
      if (!store.form.value) store.startEdit(savedEntry.id)
      store.change({ memo })
      return (await store.save()) !== null
    },
    typed: () => store.form.value?.memo,
    error: () => store.formErrors.value.form,
    shown: () => store.transactions.value.map((row) => row.memo),
    held: () => dev.server.transactions.map((row) => row.memo),
    money: () => dev.server.transactions.map(money),
    unchangedMoney: [money(savedEntry)],
    lose: () => dev.server.transactions = [],
  }
}

function transferPerson(dev: Device, store: ReturnType<typeof createTransfersStore>) {
  const money = (row: typeof savedTransfer) => [
    row.fromAccountId,
    row.sentAmount,
    row.toAccountId,
    row.receivedAmount,
  ]
  return {
    dev,
    outbox: dev.layer.transfers.outbox,
    remove: () => store.remove(savedTransfer.id),
    refresh: () => store.refresh(),
    reopen() {
      store.closeForm()
      store.startEdit(savedTransfer.id)
    },
    async save(memo: string) {
      if (!store.form.value) store.startEdit(savedTransfer.id)
      store.change({ memo })
      return (await store.save()) !== null
    },
    typed: () => store.form.value?.memo,
    error: () => store.formErrors.value.form,
    shown: () => store.transfers.value.map((row) => row.memo),
    held: () => dev.server.transfers.map((row) => row.memo),
    money: () => dev.server.transfers.map(money),
    unchangedMoney: [money(savedTransfer)],
    lose: () => dev.server.transfers = [],
  }
}

/** A delete the server refuses as soon as it is pressed: an edit of the row was waiting. */
async function refusedAtOnce(of: typeof kinds[number]) {
  const person = await of.queued()
  person.dev.others()
  person.dev.net.up = true
  expect(await person.remove()).toBe(false)
  expect(person.outbox.entries()).toMatchObject([{ kind: "delete", status: "conflict" }])
  return person
}

/** A delete made offline, which the server refuses on reconnect. */
async function refusedOnReconnect(of: typeof kinds[number]) {
  const person = await of.held()
  person.dev.net.up = false
  expect(await person.remove()).toBe(true)
  person.dev.others()
  await person.dev.reconnect()
  await person.refresh()
  expect(person.outbox.entries()).toMatchObject([{ kind: "delete", status: "conflict" }])
  return person
}

const refusals = [["at once", refusedAtOnce], ["on reconnect", refusedOnReconnect]] as const

describe("writing a money row again after its delete was refused", () => {
  for (const of of kinds) {
    for (const [when, refused] of refusals) {
      it(`saves an edit of the ${of.kind} whose delete was refused ${when}`, async () => {
        const person = await refused(of)
        person.reopen()

        expect(await person.save("Typed after")).toBe(true)
        expect(person.held()).toEqual(["Typed after"])
        expect(person.shown()).toEqual(["Typed after"])
        expect(person.money()).toEqual(person.unchangedMoney)
        expect(person.outbox.entries()).toEqual([])
      })

      it(`deletes the ${of.kind} on the server when its delete was refused ${when}`, async () => {
        const person = await refused(of)

        expect(await person.remove()).toBe(true)
        expect(person.held()).toEqual([])
        expect(person.shown()).toEqual([])
        expect(person.outbox.entries()).toEqual([])
      })
    }

    it(`refuses a stale edit of the ${of.kind} after a refused delete`, async () => {
      const person = await refusedAtOnce(of)

      expect(await person.save("Typed after")).toBe(false)
      expect(person.error()).toBe(of.messages.conflict)
      expect(person.held()).toEqual(["Theirs"])
      // Any conflict on a money row shows the latest version in the editor.
      expect(person.typed()).toBe("Theirs")
    })

    it(`keeps a stale offline edit of the ${of.kind} as a conflict after a refused delete`, async () => {
      const person = await refusedAtOnce(of)
      person.dev.net.up = false
      await person.save("Typed after")
      await person.dev.reconnect()

      expect(person.outbox.entries()).toMatchObject([
        { kind: "update", status: "conflict", payload: { memo: "Typed after" } },
      ])
      expect(person.held()).toEqual(["Theirs"])
    })

    it(`queues an offline edit of the ${of.kind} after a refused delete`, async () => {
      const person = await refusedOnReconnect(of)
      person.dev.net.up = false
      person.reopen()

      expect(await person.save("Typed after")).toBe(true)
      expect(person.outbox.entries()).toMatchObject([{ kind: "update", status: "pending" }])
      await person.dev.reconnect()

      expect(person.held()).toEqual(["Typed after"])
      expect(person.money()).toEqual(person.unchangedMoney)
      expect(person.outbox.entries()).toEqual([])
    })

    it(`reports a failed edit of the ${of.kind} whose delete found it gone`, async () => {
      const person = await of.queued()
      person.dev.others()
      person.dev.net.up = true
      const { query } = person.dev.calls
      person.dev.calls.query = () => Promise.resolve({})
      expect(await person.remove()).toBe(false)
      expect(person.outbox.entries()).toMatchObject([{ conflict: { reason: "gone" } }])
      person.dev.calls.query = query
      person.lose()

      expect(await person.save("Typed after")).toBe(false)
      expect(person.error()).toBe(of.messages.gone)
    })

    it(`reports a failed edit of the ${of.kind} whose delete was forbidden`, async () => {
      const person = await of.queued()
      person.dev.net.up = true
      person.dev.calls.command = () =>
        Promise.reject(new RealtimeRequestError("forbidden", "Denied"))
      expect(await person.remove()).toBe(false)
      expect(person.outbox.entries()).toMatchObject([{ conflict: { reason: "rejected" } }])

      expect(await person.save("Typed after")).toBe(false)
      expect(person.error()).not.toBeNull()
    })
  }
})

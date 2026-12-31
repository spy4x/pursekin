import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import { TRANSACTION_MESSAGES } from "../state/transactions.ts"
import { TRANSFER_MESSAGES } from "../state/transfers.ts"
import {
  entryCreatedOffline,
  entryEditedOffline,
  entryTyped,
  foreignEntry,
  groupId,
  transferCreatedOffline,
  transferEditedOffline,
} from "./money-device-fixture.ts"

describe("saving an entry after its offline write was sent", () => {
  const origins = [
    ["created offline", () => entryCreatedOffline()],
    ["edited offline", () => entryEditedOffline()],
    [
      "created offline in a foreign currency",
      () => entryCreatedOffline({ ...entryTyped, currency: "USD" }),
    ],
    [
      "edited offline in a foreign currency",
      () => entryEditedOffline(foreignEntry, { amount: 500 }),
    ],
  ] as const
  for (const [origin, setUp] of origins) {
    it(`saves what was typed into an entry ${origin}`, async () => {
      const { dev, store } = await setUp()
      store.change({ memo: "Later" })
      await dev.reconnect()

      expect((await store.save())?.memo).toBe("Later")
      expect(dev.server.transactions.map((row) => row.memo)).toEqual(["Later"])
    })

    it(`deletes an entry ${origin}`, async () => {
      const { dev, store, id } = await setUp()
      await dev.reconnect()

      expect(await store.remove(id)).toBe(true)
      expect(dev.server.transactions).toEqual([])
    })
  }

  it("shows the conflict when another person changed the entry", async () => {
    const { dev, store } = await entryCreatedOffline()
    store.change({ memo: "Mine" })
    await dev.reconnect()
    dev.others()
    await store.refresh()

    expect(await store.save()).toBeNull()
    expect(store.formErrors.value.form).toBe(TRANSACTION_MESSAGES.conflict)
    expect(dev.server.transactions.map((row) => row.memo)).toEqual(["Theirs"])
  })

  // The device has pulled the other person's row, but the list still shows this person's.
  it("refuses to delete an entry that another person changed", async () => {
    const { dev, store, id } = await entryCreatedOffline()
    await dev.reconnect()
    dev.others()
    await dev.layer.copy.pull(groupId)

    expect(await store.remove(id)).toBe(false)
    expect(store.listError.value).toBe(TRANSACTION_MESSAGES.conflict)
    expect(dev.server.transactions.map((row) => row.memo)).toEqual(["Theirs"])
  })

  it("answers the sent row only once no write of the entry waits", async () => {
    const { dev, id } = await entryEditedOffline()
    expect(await dev.transactions.readSent?.(groupId, id)).toBeUndefined()
    await dev.reconnect()

    expect((await dev.transactions.readSent?.(groupId, id))?.version).toBe(2)
  })
})

describe("saving a transfer after its offline write was sent", () => {
  const origins = [["created", transferCreatedOffline], ["edited", transferEditedOffline]] as const
  for (const [origin, setUp] of origins) {
    it(`saves what was typed into a transfer ${origin} offline`, async () => {
      const { dev, store } = await setUp()
      store.change({ memo: "Later" })
      await dev.reconnect()

      expect((await store.save())?.memo).toBe("Later")
      expect(dev.server.transfers.map((row) => row.memo)).toEqual(["Later"])
    })

    it(`deletes a transfer ${origin} offline`, async () => {
      const { dev, store, id } = await setUp()
      await dev.reconnect()

      expect(await store.remove(id)).toBe(true)
      expect(dev.server.transfers).toEqual([])
    })
  }

  it("shows the conflict when another person changed the transfer", async () => {
    const { dev, store } = await transferCreatedOffline()
    store.change({ memo: "Mine" })
    await dev.reconnect()
    dev.others()
    await store.refresh()

    expect(await store.save()).toBeNull()
    expect(store.formErrors.value.form).toBe(TRANSFER_MESSAGES.conflict)
    expect(dev.server.transfers.map((row) => row.memo)).toEqual(["Theirs"])
  })

  it("refuses to delete a transfer that another person changed", async () => {
    const { dev, store, id } = await transferCreatedOffline()
    await dev.reconnect()
    dev.others()
    await dev.layer.copy.pull(groupId)

    expect(await store.remove(id)).toBe(false)
    expect(store.listError.value).toBe(TRANSFER_MESSAGES.conflict)
    expect(dev.server.transfers.map((row) => row.memo)).toEqual(["Theirs"])
  })

  it("answers the sent row only once no write of the transfer waits", async () => {
    const { dev, id } = await transferEditedOffline()
    expect(await dev.transfers.readSent?.(groupId, id)).toBeUndefined()
    await dev.reconnect()

    expect((await dev.transfers.readSent?.(groupId, id))?.version).toBe(2)
  })
})

describe("deleting a row the server refuses to delete while its offline edit is queued", () => {
  const kinds = [
    {
      kind: "entry",
      async open() {
        const { dev, store, id } = await entryEditedOffline()
        return {
          dev,
          store,
          id,
          messages: TRANSACTION_MESSAGES,
          outbox: dev.layer.transactions.outbox,
          listed: () => store.transactions.value.map((row) => row.memo),
        }
      },
    },
    {
      kind: "transfer",
      async open() {
        const { dev, store, id } = await transferEditedOffline()
        return {
          dev,
          store,
          id,
          messages: TRANSFER_MESSAGES,
          outbox: dev.layer.transfers.outbox,
          listed: () => store.transfers.value.map((row) => row.memo),
        }
      },
    },
  ]

  for (const { kind, open } of kinds) {
    it(`keeps a changed ${kind} visible for resolution without offering Undo`, async () => {
      const { dev, store, id, messages, outbox, listed } = await open()
      dev.others()
      dev.net.up = true

      expect(await store.remove(id)).toBe(false)
      expect(store.listError.value).toBe(messages.conflict)
      expect(store.undo.value).toBeNull()
      expect(listed()).toEqual(["Theirs"])
      expect(outbox.entries()[0]).toMatchObject({ kind: "delete", status: "conflict" })
      await outbox.useTheirs(outbox.entries()[0])
      await store.refresh()
      expect(listed()).toEqual(["Theirs"])
    })

    it(`says the ${kind} is gone when it disappeared while checking a refused delete`, async () => {
      const { dev, store, id, messages, outbox } = await open()
      dev.others()
      dev.net.up = true
      dev.calls.query = () => Promise.resolve({})

      expect(await store.remove(id)).toBe(false)
      expect(store.listError.value).toBe(messages.gone)
      expect(store.undo.value).toBeNull()
      expect(outbox.entries()[0].conflict?.reason).toBe("gone")
    })

    it(`reports a rejected ${kind} delete without claiming it changed`, async () => {
      const { dev, store, id, messages, outbox, listed } = await open()
      dev.net.up = true
      dev.calls.command = () => Promise.reject(new RealtimeRequestError("forbidden", "Denied"))

      expect(await store.remove(id)).toBe(false)
      expect(store.listError.value).toBe(messages.delete)
      expect(store.undo.value).toBeNull()
      expect(listed()).toEqual(["First"])
      expect(outbox.entries()[0].conflict?.message).toBe("Denied")
    })
  }
})

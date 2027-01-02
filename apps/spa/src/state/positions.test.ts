import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import { memoryReads } from "./memory-reads.ts"
import {
  createPositionsStore,
  POSITION_MESSAGES,
  type PositionItem,
  positionRefusal,
} from "./positions.ts"

const groupId = `g-1`
const accountId = `a-1`

function position(id: string, version = 1, forAccount = accountId): PositionItem {
  return {
    id,
    groupId,
    accountId: forAccount,
    ticker: `VWRL`,
    exchange: null,
    quantity: `12.5`,
    currency: `USD`,
    averageCost: 9840,
    version,
    createdAt: `2026-11-0${id.slice(-1)}T00:00:00Z`,
  } as PositionItem
}

const price = {
  ticker: `VWRL`,
  exchange: ``,
  price: `90`,
  currency: `USD`,
  date: `2026-12-18`,
}

/** A store over a fake server holding two positions; every write it is sent is kept in `sent`. */
function harness() {
  const sent: { name: string; input: unknown }[] = []
  const store = createPositionsStore({
    fetchList: () =>
      Promise.resolve({ positions: [position(`p-1`), position(`p-2`)], prices: [price] }),
    create(input) {
      sent.push({ name: `create`, input })
      return Promise.resolve({ position: { ...position(`p-3`), ...input, id: input.id } as never })
    },
    update(input) {
      sent.push({ name: `update`, input })
      return Promise.resolve({
        position: { ...position(input.id), ...input, version: input.version + 1 },
      })
    },
    delete(input) {
      sent.push({ name: `delete`, input })
      return Promise.resolve({ position: position(input.id) })
    },
    newId: () => `p-3`,
  })
  return { store, sent }
}

const fields = {
  ticker: `AAPL`,
  exchange: `NASDAQ`,
  quantity: `3`,
  currency: `USD`,
  averageCost: null,
}

describe(`the positions store`, () => {
  it(`shows an account's positions once read`, async () => {
    const { store } = harness()
    await store.open(groupId, accountId)
    expect(store.positions.value.map((item) => item.id)).toEqual([`p-1`, `p-2`])
  })

  it(`creates a position with a new id and shows it last`, async () => {
    const { store, sent } = harness()
    await store.open(groupId, accountId)
    await store.create({ ...fields, groupId, accountId })
    expect(sent).toEqual([{ name: `create`, input: { ...fields, groupId, accountId, id: `p-3` } }])
    expect(store.positions.value.map((item) => item.id)).toEqual([`p-1`, `p-2`, `p-3`])
  })

  it(`forwards a provided id on create so retries reuse the same id`, async () => {
    const { store, sent } = harness()
    await store.open(groupId, accountId)
    await store.create({ ...fields, groupId, accountId, id: `draft-1` })
    expect(sent).toEqual([
      { name: `create`, input: { ...fields, groupId, accountId, id: `draft-1` } },
    ])
  })

  it(`sends the version it read with an update, and shows the saved position`, async () => {
    const { store, sent } = harness()
    await store.open(groupId, accountId)
    await store.update(position(`p-1`, 4), fields)
    expect(sent).toEqual([{ name: `update`, input: { ...fields, groupId, id: `p-1`, version: 4 } }])
    expect(store.positions.value[0]).toMatchObject({ id: `p-1`, ticker: `AAPL`, version: 5 })
  })

  it(`sends the version it read with a delete, and drops the position`, async () => {
    const { store, sent } = harness()
    await store.open(groupId, accountId)
    await store.delete(position(`p-2`, 3))
    expect(sent).toEqual([{ name: `delete`, input: { groupId, id: `p-2`, version: 3 } }])
    expect(store.positions.value.map((item) => item.id)).toEqual([`p-1`])
  })

  it(`drops a list answered after the person moved to another account`, async () => {
    let answer: (list: PositionItem[]) => void = () => {}
    const store = createPositionsStore({
      fetchList: async (_group, account) =>
        account === `a-1`
          ? {
            positions: await new Promise<PositionItem[]>((resolve) => answer = resolve),
            prices: [],
          }
          : { positions: [position(`p-9`, 1, account)], prices: [] },
      create: () => Promise.reject(new Error(`unused`)),
      update: () => Promise.reject(new Error(`unused`)),
      delete: () => Promise.reject(new Error(`unused`)),
      newId: () => `p-3`,
    })
    const slow = store.open(groupId, `a-1`)
    await store.open(groupId, `a-2`)
    answer([position(`p-1`)])
    await slow
    expect(store.positions.value.map((item) => item.id)).toEqual([`p-9`])
  })

  it(`does not show a saved position of another account or household`, async () => {
    const { store } = harness()
    await store.open(groupId, accountId)
    await store.create({ ...fields, groupId, accountId: `a-2` })
    await store.create({ ...fields, groupId: `g-2`, accountId })
    expect(store.positions.value.map((item) => item.id)).toEqual([`p-1`, `p-2`])
  })

  it(`forgets the account and its positions on sign-out`, async () => {
    const { store } = harness()
    await store.open(groupId, accountId)
    store.reset()
    expect(store.groupId.value).toBe(null)
    expect(store.positions.value).toEqual([])
    expect(store.prices.value).toEqual([])
  })

  it(`shows the stored prices of the account's holdings with its positions`, async () => {
    const { store } = harness()
    await store.open(groupId, accountId)
    expect(store.prices.value).toEqual([price])
  })

  it(`still shows a position's last stored price and its date from the device's copy offline`, async () => {
    const reads = memoryReads()
    const list = { positions: [position(`p-1`)], prices: [price] }
    const dependencies = {
      create: () => Promise.reject(new Error(`unused`)),
      update: () => Promise.reject(new Error(`unused`)),
      delete: () => Promise.reject(new Error(`unused`)),
      newId: () => `p-3`,
    }
    await createPositionsStore({ ...dependencies, fetchList: () => Promise.resolve(list) }, reads)
      .open(groupId, accountId)

    const offline = createPositionsStore(
      { ...dependencies, fetchList: () => Promise.reject(new ConnectionLostError(`offline`)) },
      reads,
    )
    await offline.open(groupId, accountId)

    expect(offline.positions.value.map((item) => item.id)).toEqual([`p-1`])
    expect(offline.prices.value).toEqual([price])
  })

  it(`shows the positions of a device copy saved before prices came with the list, offline`, async () => {
    const entries = new Map([[`positions:${groupId}:${accountId}`, {
      value: [position(`p-1`)],
      savedAt: 0,
    }]])
    const offline = createPositionsStore({
      create: () => Promise.reject(new Error(`unused`)),
      update: () => Promise.reject(new Error(`unused`)),
      delete: () => Promise.reject(new Error(`unused`)),
      newId: () => `p-3`,
      fetchList: () => Promise.reject(new ConnectionLostError(`offline`)),
    }, memoryReads(() => 0, entries))
    await offline.open(groupId, accountId)

    expect(offline.positions.value.map((item) => item.id)).toEqual([`p-1`])
    expect(offline.prices.value).toEqual([])
  })
})

function refused(code: string) {
  return new RealtimeRequestError(`conflict`, `Refused`, { code })
}

describe(`positionRefusal`, () => {
  it(`says the person is offline when the connection is lost`, () => {
    expect(positionRefusal(new ConnectionLostError(`dropped`), POSITION_MESSAGES.save).form)
      .toBe(POSITION_MESSAGES.offline)
  })

  it(`names a version conflict above the buttons`, () => {
    expect(positionRefusal(refused(`VERSION_CONFLICT`), POSITION_MESSAGES.save).form)
      .toBe(POSITION_MESSAGES.conflict)
  })

  it(`puts a refused field under that field and nothing in the form`, () => {
    const cause = Object.assign(new RealtimeRequestError(`bad_request`, `Refused`, {}), {
      fields: { quantity: { code: `narrow` } },
    })
    const errors = positionRefusal(cause, POSITION_MESSAGES.save)
    expect(errors.quantity).toBeTruthy()
    expect(errors.form).toBe(null)
  })

  it(`shows a duplicate holding or the position limit above the buttons`, () => {
    for (const reason of [`POSITION_DUPLICATE`, `POSITION_LIMIT_REACHED`]) {
      const cause = new RealtimeRequestError(`conflict`, `Refused`, { code: reason }, { reason })
      expect(positionRefusal(cause, POSITION_MESSAGES.save).form).toEqual({ error: cause })
    }
  })

  it(`shows anything else above the buttons`, () => {
    expect(positionRefusal(new Error(`boom`), POSITION_MESSAGES.save).form).toBeTruthy()
  })
})

import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ACCOUNT_MAX_PER_GROUP } from "@domain/accounts"
import {
  groupId,
  harness,
  item,
  NO_PLAN,
  planRefused,
  refused,
  settle,
  type Store,
} from "./account-fixtures.ts"
import { ACCOUNT_MESSAGES, type AccountItem } from "./accounts.ts"

describe("accounts store, the reason a change was refused", () => {
  for (
    const [change, run] of [
      ["an archive", (store: Store) => store.archive("a", true)],
      ["a new default", (store: Store) => store.setDefault("a", true)],
      ["a delete", (store: Store) => store.remove("a")],
    ] as const
  ) {
    it(`keeps why ${change} was refused after a conflict on screen while the list is read again`, async () => {
      const conflict = () => Promise.reject(refused("VERSION_CONFLICT"))
      const { store, others } = harness({
        archive: conflict,
        setDefault: conflict,
        delete: conflict,
      })
      await store.open(groupId)
      others.rename("a", "Old bank")

      expect(await run(store)).toBeNull()
      expect(store.byId.value.get("a")?.name).toBe("Old bank")
      expect(store.listError.value).toBe(ACCOUNT_MESSAGES.conflict)

      // The server's hint about the other member's change arrives after the refusal.
      await store.refresh()
      expect(store.listError.value).toBe(ACCOUNT_MESSAGES.conflict)
    })
  }

  it("says that the account is gone when it was deleted meanwhile", async () => {
    const { store, others } = harness({
      delete: () => Promise.reject(refused("ACCOUNT_NOT_FOUND")),
    })
    await store.open(groupId)
    others.remove("a")

    expect(await store.remove("a")).toBeNull()
    expect(store.byId.value.has("a")).toBe(false)
    expect(store.listError.value).toBe(ACCOUNT_MESSAGES.gone)
  })

  it("drops the plan's refusal of a restore once the next change is refused for another reason", async () => {
    const { store } = harness({
      archive: () => Promise.reject(refused("VERSION_CONFLICT")),
      restore: () => Promise.reject(planRefused()),
    })
    await store.open(groupId)
    await store.restore("b")
    expect(store.listPlan.value).toEqual(NO_PLAN)

    await store.archive("a", true)
    expect(store.listPlan.value).toBeNull()
    expect(store.listError.value).toBe(ACCOUNT_MESSAGES.conflict)
  })

  it("keeps the limit on screen when a full household restores an account", async () => {
    const { store } = harness({
      restore: () => Promise.reject(refused("ACCOUNT_LIMIT_REACHED")),
    })
    await store.open(groupId)

    expect(await store.restore("a")).toBeNull()
    await settle()

    expect(store.listError.value).toEqual({
      key: "AccountMessages.limit",
      values: { max: ACCOUNT_MAX_PER_GROUP },
    })
  })

  it("says why a change was refused, not that the list was not read, when the next read fails", async () => {
    let fail = false
    const { store } = harness({
      archive: () => Promise.reject(refused("VERSION_CONFLICT")),
      restore: () => Promise.reject(refused("ACCOUNT_LIMIT_REACHED")),
      fetchList: () => fail ? Promise.reject(new Error("offline")) : Promise.resolve([item("a")]),
    })
    await store.open(groupId)
    fail = true

    await store.archive("a", true)
    expect(store.listError.value).toBe(ACCOUNT_MESSAGES.conflict)
    await store.restore("b")
    await settle()
    expect(store.listError.value).toMatchObject({ key: "AccountMessages.limit" })
  })

  it("drops a refusal when the page is opened again and when the editor is saved", async () => {
    const { store } = harness({ archive: () => Promise.reject(refused("VERSION_CONFLICT")) })
    await store.open(groupId)
    await store.archive("a", true)
    await store.open(groupId)
    expect(store.listError.value).toBeNull()

    await store.archive("a", true)
    store.startEdit("a")
    await store.save()
    expect(store.listError.value).toBeNull()
  })

  it("drops the message of a failed read once a later read answers", async () => {
    let fail = true
    const { store } = harness({
      fetchList: () => fail ? Promise.reject(new Error("offline")) : Promise.resolve([item("a")]),
    })
    await store.open(groupId)
    expect(store.listError.value).not.toBeNull()

    fail = false
    await store.refresh()
    expect(store.listError.value).toBeNull()
  })

  it("drops the message of a failed read of the deleted accounts once the list is read again", async () => {
    let fail = true
    const { store } = harness({
      fetchList: (_, deleted) =>
        deleted && fail ? Promise.reject(new Error("offline")) : Promise.resolve([item("a")]),
    })
    await store.open(groupId)
    await store.showDeleted(true)
    expect(store.listError.value).not.toBeNull()

    fail = false
    await store.refresh()
    expect(store.listError.value).toBeNull()
  })

  it("does not carry a failed read of the deleted accounts into the next household", async () => {
    let fail: (cause: Error) => void = () => {}
    const { store } = harness({
      fetchList: (_, deleted) =>
        deleted ? new Promise((_, reject) => fail = reject) : Promise.resolve([item("a")]),
    })
    await store.open(groupId)
    const reading = store.showDeleted(true)
    await store.open("g-new")
    fail(new Error("offline"))
    await reading

    expect(store.listError.value).toBeNull()
  })

  it("drops a refusal when a value is updated", async () => {
    const { store } = harness({ archive: () => Promise.reject(refused("VERSION_CONFLICT")) })
    await store.open(groupId)
    await store.archive("a", true)

    await store.setValue("a", 900)
    expect(store.listError.value).toBeNull()
  })

  for (
    const [change, run] of [
      ["an archive", (store: Store) => store.archive("a", true)],
      ["a restore", (store: Store) => store.restore("a")],
    ] as const
  ) {
    it(`does not carry the refusal of ${change} into a household opened while the list was read again`, async () => {
      let answer: (all: AccountItem[]) => void = () => {}
      let reads = 0
      const conflict = () => Promise.reject(refused("VERSION_CONFLICT"))
      const { store } = harness({
        archive: conflict,
        restore: conflict,
        fetchList: () =>
          ++reads === 2 ? new Promise((resolve) => answer = resolve) : Promise.resolve([item("a")]),
      })
      await store.open(groupId)
      const changing = run(store)
      await settle()
      await store.open("g-new")
      answer([item("a")])
      await changing

      expect(store.listError.value).toBeNull()
    })
  }
})

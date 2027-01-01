import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import type { CallPort } from "@spy4x/realtime/calls"
import errors from "@i18n/errors/en.ts"
import { ACCOUNT_MAX_PER_GROUP, AccountKind } from "@domain/accounts"
import {
  ACCOUNT_MESSAGES,
  type AccountItem,
  type AccountsDependencies,
  createAccountsStore,
} from "./accounts.ts"
import { memoryReads } from "./memory-reads.ts"
import { withTranslatedErrors } from "./realtime-call.ts"
import type { LocalReads } from "../modules.ts"

const groupId = "g-1"

function item(id: string, over: Partial<AccountItem> = {}): AccountItem {
  return {
    id,
    groupId,
    name: id,
    kind: AccountKind.BANK,
    currency: "USD",
    startingBalance: 0,
    balance: 0,
    archivedAt: null,
    isDefault: false,
    version: 1,
    changeSequence: "1",
    createdAt: "2026-11-06T00:00:00.000Z",
    updatedAt: "2026-11-06T00:00:00.000Z",
    deletedAt: null,
    ...over,
  }
}

function refused(code: string) {
  return new RealtimeRequestError("conflict", "Refused", { code })
}

/** A call answered with `error`, as the app's calls port hands it to the store: worded already. */
function throughCallPort(error: RealtimeRequestError): Promise<never> {
  const refuse = () => Promise.reject(error)
  const port = withTranslatedErrors({ command: refuse, query: refuse } as unknown as CallPort)
  return port.command("account.update", {}) as Promise<never>
}

/** The refusal a household without a paid plan gets for a new account. */
const NO_PLAN = {
  code: "PLAN_LIMIT_REACHED",
  entitlement: "maxAccounts",
  limit: 0,
  canUpgrade: true,
}

function planRefused() {
  return new RealtimeRequestError("forbidden", "No plan", NO_PLAN)
}

/** A store over fake calls that records each one; `live` and `trash` are what the server holds. */
function harness(overrides: Partial<AccountsDependencies> = {}, device?: LocalReads) {
  const calls: { name: string; input: unknown }[] = []
  let live = [item("a", { name: "Cash", balance: 700, startingBalance: 500 }), item("b")]
  let trash: AccountItem[] = []
  /** The write's answer: the account as saved, with no balance, as the server sends it. */
  const saved = (account: AccountItem) => ({ account: { ...account, balance: undefined } })
  /** Writes `over` at the version the caller saw; a stale one is refused, as the server does. */
  function write(input: { id: string; version: number }, over: Partial<AccountItem>) {
    const account = live.find((one) => one.id === input.id)!
    if (account.version !== input.version) return Promise.reject(refused("VERSION_CONFLICT"))
    const next = { ...account, ...over, version: account.version + 1 }
    live = live.map((one) => one.id === input.id ? next : one)
    return Promise.resolve(saved(next))
  }
  const dependencies: AccountsDependencies = {
    fetchList: (_, deleted) => Promise.resolve(deleted ? trash : live),
    create(input) {
      calls.push({ name: "create", input })
      return Promise.resolve(saved(item(input.id, input)))
    },
    update(input) {
      calls.push({ name: "update", input })
      const { groupId: _, id, version, ...fields } = input
      return write({ id, version }, fields)
    },
    archive(input) {
      calls.push({ name: "archive", input })
      return write(input, { archivedAt: "2026-11-06T01:00:00.000Z" })
    },
    setDefault(input) {
      calls.push({ name: "setDefault", input })
      live = live.map((account) => ({ ...account, isDefault: false }))
      return write(input, { isDefault: input.isDefault })
    },
    delete(input) {
      calls.push({ name: "delete", input })
      const gone = live.find((account) => account.id === input.id)!
      live = live.filter((account) => account.id !== input.id)
      trash = [{ ...gone, deletedAt: "2026-11-06T01:00:00.000Z" }]
      return Promise.resolve(saved(trash[0]))
    },
    restore(input) {
      calls.push({ name: "restore", input })
      const back = { ...trash[0], deletedAt: null }
      trash = []
      live = [...live, back]
      return Promise.resolve(saved(back))
    },
    async setValue(input) {
      calls.push({ name: "setValue", input })
      const account = live.find((one) => one.id === input.id)!
      const moved = account.startingBalance + input.value - (account.balance ?? 0)
      await write(input, { startingBalance: moved, balance: input.value, valueSetOn: "2026-11-06" })
      return { account: live.find((one) => one.id === input.id)! }
    },
    newId: () => "new-1",
    ...overrides,
  }
  const store = createAccountsStore(dependencies, device)
  /** What another member does to an account on the server; this store hears nothing of it. */
  const others = {
    rename(id: string, name: string) {
      live = live.map((one) => one.id === id ? { ...one, name, version: one.version + 1 } : one)
    },
    /** An entry moves the balance only, neither the version nor the starting balance. */
    addEntry(id: string, amount: number) {
      live = live.map((one) => one.id === id ? { ...one, balance: one.balance! + amount } : one)
    },
    setValue(id: string, value: number) {
      live = live.map((one) =>
        one.id === id
          ? {
            ...one,
            startingBalance: one.startingBalance + value - one.balance!,
            balance: value,
            version: one.version + 1,
          }
          : one
      )
    },
    overflow(id: string) {
      live = live.map((one) => one.id === id ? { ...one, balance: null } : one)
    },
    remove(id: string) {
      live = live.filter((one) => one.id !== id)
    },
  }
  return { store, calls, others, dependencies }
}

type Store = ReturnType<typeof createAccountsStore>

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("accounts store", () => {
  it("lists the household's accounts with the balances the server derived", async () => {
    const { store } = harness()
    await store.open(groupId)
    expect(store.accounts.value.map((account) => [account.id, account.balance])).toEqual([
      ["a", 700],
      ["b", 0],
    ])
  })

  it("creates an account with the id newId gives, the trimmed name and the amount in minor units", async () => {
    const { store, calls } = harness()
    await store.open(groupId)
    store.startCreate()
    store.change({
      name: "  Yen wallet ",
      kind: AccountKind.CASH,
      currency: "JPY",
      startingBalance: 500,
      aliases: [],
    })

    const created = await store.save()

    expect(calls).toEqual([{
      name: "create",
      input: {
        groupId,
        id: "new-1",
        name: "Yen wallet",
        kind: AccountKind.CASH,
        currency: "JPY",
        startingBalance: 500,
        aliases: [],
      },
    }])
    expect(created?.balance).toBe(500)
    expect(store.byId.value.get("new-1")?.currency).toBe("JPY")
  })

  it("starts a new account with no aliases and sends the ones the person added", async () => {
    const { store, calls } = harness()
    await store.open(groupId)
    store.startCreate()
    expect(store.form.value?.aliases).toEqual([])
    store.change({ ...store.form.value!, name: "Wallet", currency: "EUR", aliases: ["Card"] })
    await store.save()
    expect(calls[0].input).toMatchObject({ name: "Wallet", aliases: ["Card"] })
  })

  it("counts a change of aliases as unsaved, and sends the stored ones with an edit of another field", async () => {
    const { store, calls } = harness()
    await store.open(groupId)
    store.accounts.value = [item("a", { name: "Cash", aliases: ["Наличка"] })]
    store.startEdit("a")
    expect(store.unsaved.value).toBe(false)
    store.change({ ...store.form.value!, aliases: ["Наличка", "Wallet"] })
    expect(store.unsaved.value).toBe(true)
    store.revert()
    expect(store.form.value?.aliases).toEqual(["Наличка"])
    store.change({ ...store.form.value!, name: "Pocket" })
    await store.save()
    expect(calls[0].input).toMatchObject({ name: "Pocket", aliases: ["Наличка"] })
  })

  it("reads an account from an older device copy, which has no aliases, as having none", async () => {
    const { store } = harness()
    await store.open(groupId)
    store.startEdit("a")
    expect(store.form.value?.aliases).toEqual([])
    expect(store.unsaved.value).toBe(false)
  })

  it("puts the server's alias refusal under the aliases field, not the form", async () => {
    const { store } = harness({
      create: () =>
        Promise.reject(
          Object.assign(new RealtimeRequestError("bad_request", "Refused", {}), {
            fields: { aliases: { code: "maxItems", values: { rule: 20 } } },
          }),
        ),
    })
    await store.open(groupId)
    store.startCreate()
    store.change({ ...store.form.value!, name: "Wallet", currency: "EUR", aliases: ["Card"] })
    expect(await store.save()).toBe(null)
    expect(store.formErrors.value.aliases).toBeTruthy()
    expect(store.formErrors.value.form).toBe(null)
  })

  it("makes one account when Save is pressed again after the first answer was lost", async () => {
    // The server keys a create by its id: a second create with the same id makes no second row.
    const rows = new Map<string, AccountItem>()
    let ids = 0
    let answers = 0
    const { store } = harness({
      newId: () => `new-${++ids}`,
      create(input) {
        if (!rows.has(input.id)) rows.set(input.id, item(input.id, input))
        if (++answers === 1) return Promise.reject(new Error("connection lost"))
        return Promise.resolve({ account: rows.get(input.id)! })
      },
    })
    await store.open(groupId)
    store.startCreate()
    store.change({
      name: "Wallet",
      kind: AccountKind.CASH,
      currency: "USD",
      startingBalance: 0,
      aliases: [],
    })

    expect(await store.save()).toBeNull()
    await store.save()

    expect([...rows.keys()]).toEqual(["new-1"])
  })

  it("names both missing fields and calls nothing when the name and the currency are empty", async () => {
    const { store, calls } = harness()
    await store.open(groupId)
    store.startCreate()

    expect(await store.save()).toBe(null)

    expect(calls).toEqual([])
    expect(store.formErrors.value.name).toBe(ACCOUNT_MESSAGES.nameRequired)
    expect(store.formErrors.value.currency).toBe(ACCOUNT_MESSAGES.currencyRequired)
  })

  it("moves the balance with a changed starting balance, since the balance is derived from it", async () => {
    const { store } = harness()
    await store.open(groupId)
    store.startEdit("a")
    store.change({ ...store.form.value!, startingBalance: 600 })

    const saved = await store.save()

    expect(saved?.balance).toBe(800)
  })

  it("shows the account as it is now, with a message, when someone else changed it first", async () => {
    const { store } = harness({ update: () => Promise.reject(refused("VERSION_CONFLICT")) })
    await store.open(groupId)
    store.startEdit("a")
    store.change({ ...store.form.value!, name: "Mine" })

    expect(await store.save()).toBe(null)

    expect(store.form.value?.name).toBe("Cash")
    expect(store.formErrors.value.form).toBe(ACCOUNT_MESSAGES.conflict)
  })

  it("says why a used account cannot change its currency, not that the currency is invalid", async () => {
    const locked = new RealtimeRequestError("conflict", "An account's currency is fixed", {
      code: "CURRENCY_LOCKED",
    }, { reason: "CURRENCY_LOCKED" })
    const { store } = harness({ update: () => throughCallPort(locked) })
    await store.open(groupId)
    store.startEdit("a")
    store.change({ ...store.form.value!, currency: "EUR" })

    expect(await store.save()).toBe(null)

    expect(store.formErrors.value).toMatchObject({
      currency: null,
      form: errors["Reason.CURRENCY_LOCKED"],
    })
  })

  it("says how many accounts a household may have when the server refuses one more", async () => {
    const { store } = harness({ create: () => Promise.reject(refused("ACCOUNT_LIMIT_REACHED")) })
    await store.open(groupId)
    store.startCreate()
    store.change({
      name: "One more",
      kind: AccountKind.BANK,
      currency: "EUR",
      startingBalance: 0,
      aliases: [],
    })

    await store.save()

    expect(store.formErrors.value.form).toEqual({
      key: `AccountMessages.limit`,
      values: { max: ACCOUNT_MAX_PER_GROUP },
    })
  })

  it("makes an account the default and reads the list again, so the old default loses its mark", async () => {
    const { store } = harness()
    await store.open(groupId)
    // "a" holds the mark first, as the server would have it before the change.
    store.accounts.value = store.accounts.value.map((account) => ({
      ...account,
      isDefault: account.id === "a",
    }))

    await store.setDefault("b", true)
    await settle()

    expect(store.accounts.value.filter((account) => account.isDefault).map((a) => a.id))
      .toEqual(["b"])
  })

  it("keeps a balance too large to show as none after an archive and an edit, never the starting balance (#617)", async () => {
    const huge = item("a", { name: "Vault", balance: null, startingBalance: 500 })
    const { store } = harness({ fetchList: () => Promise.resolve([huge]) })
    await store.open(groupId)

    const archived = await store.archive("a", true)
    store.startEdit("a")
    store.change({ ...store.form.value!, startingBalance: 600 })
    const saved = await store.save()

    expect([archived?.balance, saved?.balance, store.byId.value.get("a")?.balance])
      .toEqual([null, null, null])
  })

  it("archives an account and keeps the balance it had", async () => {
    const { store, calls } = harness()
    await store.open(groupId)

    const archived = await store.archive("a", true)

    expect(calls).toEqual([{
      name: "archive",
      input: { groupId, id: "a", version: 1, archived: true },
    }])
    expect(archived?.archivedAt).not.toBe(null)
    expect(archived?.balance).toBe(700)
  })

  it("shows the plan's refusal, not an error, when a household without a plan adds an account", async () => {
    const { store } = harness({ create: () => Promise.reject(planRefused()) })
    await store.open(groupId)
    store.startCreate()
    store.change({
      name: "One more",
      kind: AccountKind.BANK,
      currency: "EUR",
      startingBalance: 0,
      aliases: [],
    })

    await store.save()

    expect(store.formErrors.value.plan).toEqual(NO_PLAN)
    expect(store.formErrors.value.form).toBeNull()
  })

  it("shows the plan's refusal, not an error, when a household without a plan restores an account", async () => {
    const { store } = harness({ restore: () => Promise.reject(planRefused()) })
    await store.open(groupId)
    await store.remove("a")

    await store.restore("a")

    expect(store.listPlan.value).toEqual(NO_PLAN)
    expect(store.listError.value).toBeNull()
  })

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

  it("takes a deleted account out of the list, lists it in the trash, and Undo brings it back", async () => {
    const { store } = harness()
    await store.open(groupId)

    await store.remove("a")
    expect(store.byId.value.has("a")).toBe(false)
    await store.showDeleted(true)
    expect(store.deleted.value?.map((account) => account.id)).toEqual(["a"])

    await store.restore("a")
    await settle()
    expect(store.byId.value.has("a")).toBe(true)
    expect(store.deleted.value).toEqual([])
  })

  it("drops a read answered for a household that is no longer open", async () => {
    let answer: (all: AccountItem[]) => void = () => {}
    const { store } = harness({
      fetchList: (id) =>
        id === "g-old"
          ? new Promise((resolve) => answer = resolve)
          : Promise.resolve([item("new")]),
    })
    const first = store.open("g-old")
    await store.open(groupId)
    answer([item("old")])
    await first

    expect(store.accounts.value.map((account) => account.id)).toEqual(["new"])
  })

  it("updates a value at the version seen, shows the new balance and moves the open form's starting balance", async () => {
    const { store, calls } = harness()
    await store.open(groupId)
    store.startEdit("a")
    store.change({ ...store.form.value!, name: "Wallet" })

    const changed = await store.setValue("a", 1200)

    expect(calls.at(-1)).toEqual({
      name: "setValue",
      input: { groupId, id: "a", version: 1, value: 1200 },
    })
    expect(changed?.balance).toBe(1200)
    expect(store.byId.value.get("a")?.balance).toBe(1200)
    // 500 + (1200 − 700): a later Save of the edited name sends the server's starting balance.
    expect(store.form.value?.startingBalance).toBe(1000)
    expect(store.form.value?.version).toBe(2)
    expect(store.form.value?.name).toBe("Wallet")
  })

  it("shows the conflict and reads the list again when the account changed meanwhile", async () => {
    let reads = 0
    const { store } = harness({
      fetchList: () => (reads++, Promise.resolve([item("a", { balance: 900, version: 3 })])),
      setValue: () => Promise.reject(refused("VERSION_CONFLICT")),
    })
    await store.open(groupId)

    expect(await store.setValue("a", 1200)).toBeNull()
    expect(store.valueError.value).toBe(`AccountValue.conflict`)
    expect(reads).toBe(2)
    expect(store.pendingId.value).toBeNull()
  })

  it("keeps the household's accounts under the key older devices saved them at", async () => {
    const entries = new Map<string, { value: unknown; savedAt: number }>()
    await harness({}, memoryReads(() => 1_000, entries)).store.open(groupId)
    // The literal key: a renamed key would leave every device's saved list unread.
    expect([...entries.keys()]).toEqual([`accounts:${groupId}`])
    const saved = entries.get(`accounts:${groupId}`)?.value as AccountItem[]
    expect(saved.map((account) => account.name)).toEqual([`Cash`, `b`])
  })
})

const CHANGES = {
  "a value update": (store: Store) => store.setValue("a", 1200),
  "an archive": (store: Store) => store.archive("a", true),
  "setting the default": (store: Store) => store.setDefault("a", true),
}

/** The editor of "a" with an unsaved name; with `renamed`, another member renamed it since. */
async function editing(renamed: boolean) {
  const held = harness()
  await held.store.open(groupId)
  held.store.startEdit("a")
  held.store.change({ ...held.store.form.value!, name: "Wallet" })
  if (renamed) {
    held.others.rename("a", "Joint")
    await held.store.refresh()
  }
  return held
}

describe("accounts store, a change from the editor with unsaved edits", () => {
  for (const [change, run] of Object.entries(CHANGES)) {
    it(`saves the edits after ${change} when nobody else changed the account`, async () => {
      const { store } = await editing(false)
      await run(store)
      await settle()

      expect(store.form.value?.version).toBe(2)
      expect((await store.save())?.name).toBe("Wallet")
    })

    it(`refuses the Save after ${change} when another member renamed the account first`, async () => {
      const { store } = await editing(true)
      expect(await run(store)).not.toBe(null)
      await settle()

      expect(await store.save()).toBe(null)

      expect(store.byId.value.get("a")?.name).toBe("Joint")
      expect(store.formErrors.value.form).toBe(ACCOUNT_MESSAGES.conflict)
    })
  }

  it("shows another member's rename in a form with no edits after a value update", async () => {
    const { store, others } = harness()
    await store.open(groupId)
    store.startEdit("a")
    others.rename("a", "Joint")
    await store.refresh()

    await store.setValue("a", 1200)

    expect(store.form.value?.name).toBe("Joint")
    expect(store.unsaved.value).toBe(false)
  })
})

/** "a" (balance 700, starting at 500) set to 1200: what the toast's Undo holds. */
async function updated() {
  const held = harness()
  await held.store.open(groupId)
  const before = held.store.byId.value.get("a")!
  const after = (await held.store.setValue("a", 1200))!
  held.calls.length = 0
  return { ...held, before, after, undo: () => held.store.undoValue(before, after) }
}

/** A read of the list that answers only when the test says so, for `groupId` only. */
function heldRead(dependencies: AccountsDependencies) {
  const real = dependencies.fetchList
  let answer: () => void = () => {}
  let fail: (cause: unknown) => void = () => {}
  dependencies.fetchList = (id, deleted) =>
    id === groupId
      ? new Promise((resolve, reject) => {
        answer = () => resolve(real(id, deleted))
        fail = reject
      })
      : Promise.resolve([item("z", { groupId: id })])
  return { answer: () => answer(), fail: (cause: unknown) => fail(cause) }
}

describe("accounts store, undoing a value update", () => {
  const sent = (version: number, value: number) => [{
    name: "setValue",
    input: { groupId, id: "a", version, value },
  }]

  it("sets the balance back when nothing happened since", async () => {
    const { store, calls, undo } = await updated()

    expect((await undo())?.balance).toBe(700)

    expect(calls).toEqual(sent(2, 700))
    expect(store.byId.value.get("a")?.balance).toBe(700)
  })

  it("keeps an entry added since", async () => {
    const { calls, others, undo } = await updated()
    others.addEntry("a", 50)

    expect((await undo())?.balance).toBe(750)

    expect(calls).toEqual(sent(2, 750))
  })

  it("keeps another member's rename made since", async () => {
    const { store, calls, others, undo } = await updated()
    others.rename("a", "Joint")

    expect((await undo())?.balance).toBe(700)

    expect(calls).toEqual(sent(3, 700))
    expect(store.byId.value.get("a")?.name).toBe("Joint")
  })

  it("sends nothing when the value was set again since", async () => {
    const { store, calls, others, undo } = await updated()
    others.setValue("a", 2000)

    expect(await undo()).toBe(null)

    expect(calls).toEqual([])
    expect(store.valueError.value).toBe(`AccountValue.conflict`)
    expect(store.byId.value.get("a")?.balance).toBe(2000)
    expect(store.pendingId.value).toBe(null)
  })

  it("sends nothing and says the account is gone when it was deleted since", async () => {
    const { store, calls, others, undo } = await updated()
    others.remove("a")
    await store.refresh()

    expect(await undo()).toBe(null)

    expect(calls).toEqual([])
    expect(store.valueError.value).toBe(ACCOUNT_MESSAGES.gone)
  })

  it("sends nothing when the balance is now too large to show", async () => {
    const { store, calls, others, undo } = await updated()
    others.overflow("a")

    expect(await undo()).toBe(null)

    expect(calls).toEqual([])
    expect(store.valueError.value).toBe(`AccountValue.tooLarge`)
  })

  it("says the update failed, sending nothing, when the account cannot be read", async () => {
    const { store, calls, dependencies, undo } = await updated()
    dependencies.fetchList = () => Promise.reject(new Error("offline"))

    expect(await undo()).toBe(null)

    expect(calls).toEqual([])
    expect(store.valueError.value).toBeTruthy()
    expect(store.pendingId.value).toBe(null)
  })

  it("words a refused Undo as a refused update", async () => {
    const { store, dependencies, undo } = await updated()
    dependencies.setValue = () => Promise.reject(refused("ACCOUNT_ARCHIVED"))

    expect(await undo()).toBe(null)

    expect(store.valueError.value).toBe(`AccountValue.archived`)
  })

  for (const outcome of ["answers", "fails"]) {
    it(`leaves the next household alone when the read ${outcome} after a switch`, async () => {
      const { store, calls, dependencies, undo } = await updated()
      const read = heldRead(dependencies)
      const undone = undo()
      await store.open("g-2")
      // A change of the new household, still on its way.
      dependencies.archive = () => new Promise(() => {})
      void store.archive("z", true)

      if (outcome === "answers") read.answer()
      else read.fail(new Error("offline"))

      expect(await undone).toBe(null)
      expect(calls).toEqual([])
      expect(store.accounts.value.map((account) => account.id)).toEqual(["z"])
      expect(store.valueError.value).toBe(null)
      expect(store.pendingId.value).toBe("z")
    })
  }

  it("sends nothing when the store was reset while the read ran", async () => {
    const { store, calls, dependencies, undo } = await updated()
    const read = heldRead(dependencies)
    const undone = undo()

    store.reset()
    read.answer()

    expect(await undone).toBe(null)
    expect(calls).toEqual([])
    expect(store.accounts.value).toEqual([])
  })
})

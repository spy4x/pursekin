/** What the tests of the accounts store share: accounts, refusals and a store over fake calls. */
import { RealtimeRequestError } from "@spy4x/realtime"
import { AccountKind } from "@domain/accounts"
import { type AccountItem, type AccountsDependencies, createAccountsStore } from "./accounts.ts"
import type { LocalReads } from "../modules.ts"

export const groupId = "g-1"

export function item(id: string, over: Partial<AccountItem> = {}): AccountItem {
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

export function refused(code: string) {
  return new RealtimeRequestError("conflict", "Refused", { code })
}

/** The refusal a household without a paid plan gets for a new account. */
export const NO_PLAN = {
  code: "PLAN_LIMIT_REACHED",
  entitlement: "maxAccounts",
  limit: 0,
  canUpgrade: true,
}

export function planRefused() {
  return new RealtimeRequestError("forbidden", "No plan", NO_PLAN)
}

/** A store over fake calls that records each one; `live` and `trash` are what the server holds. */
export function harness(overrides: Partial<AccountsDependencies> = {}, device?: LocalReads) {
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

export type Store = ReturnType<typeof createAccountsStore>

export const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

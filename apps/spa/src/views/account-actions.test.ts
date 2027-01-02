/**
 * The toasts that follow an account change: none for a change the screen already shows, one shared
 * toast for archives, and Undo on a delete. The store is a stand-in that answers each change with
 * the account, so no network is read.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { createToastStore } from "@spy4x/preact-signals/toast"
import { AccountKind } from "@domain/accounts"
import {
  type AccountItem,
  type AccountsDependencies,
  type accountsStore,
  createAccountsStore,
} from "../state/accounts.ts"
import { ACCOUNT_ARCHIVED_TOAST_ID, accountActions, updateAccountValue } from "./account-actions.ts"

const wallet: AccountItem = {
  id: "019a0000-0000-7000-8000-0000000000c1",
  groupId: "019a0000-0000-7000-8000-0000000000c0",
  name: "Wallet",
  kind: AccountKind.CASH,
  currency: "EUR",
  startingBalance: 0,
  archivedAt: null,
  isDefault: false,
  version: 1,
  changeSequence: "1",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  deletedAt: null,
}
const cash: AccountItem = { ...wallet, id: "019a0000-0000-7000-8000-0000000000c2", name: "Cash" }

/** A store whose every change succeeds and answers with the account it changed. */
function fakeStore(): typeof accountsStore {
  const answer = (id: string) => Promise.resolve([wallet, cash].find((a) => a.id === id) ?? null)
  return {
    archive: answer,
    setDefault: answer,
    remove: answer,
    restore: answer,
  } as unknown as typeof accountsStore
}

const t = { t: (key: string) => key } as unknown as Translator<string>

function setup() {
  const toasts = createToastStore()
  return { toasts, actions: accountActions(t, fakeStore(), toasts) }
}

describe("accountActions", () => {
  it("shows no toast after setting or clearing the default, since the badge shows it", async () => {
    const { toasts, actions } = setup()
    await actions.onSetDefault(wallet.id, true)
    await actions.onSetDefault(wallet.id, false)
    expect(toasts.list.value).toEqual([])
  })

  it("shows no toast after a restore, since the account is back in the list", async () => {
    const { toasts, actions } = setup()
    await actions.onRestore(wallet.id)
    expect(toasts.list.value).toEqual([])
  })

  it("shows one archive toast for several archives in a row instead of stacking them over the list", async () => {
    const { toasts, actions } = setup()
    await actions.onArchive(wallet.id, true)
    await actions.onArchive(cash.id, true)

    expect(toasts.list.value.map((toast) => toast.id)).toEqual([ACCOUNT_ARCHIVED_TOAST_ID])
    expect(toasts.list.value[0].dataE2E).toBe("account-archived")
  })

  it("still offers Undo after a delete", async () => {
    const { toasts, actions } = setup()
    await actions.onDelete(wallet.id)
    expect(toasts.list.value.map((toast) => toast.dataE2E)).toEqual(["account-undo-toast"])
  })

  it("restores into the deleted account's original household and shows an error toast on failure", async () => {
    const calls: { id: string; groupId?: string }[] = []
    let fail = false
    const store = {
      archive: () => Promise.resolve(wallet),
      setDefault: () => Promise.resolve(wallet),
      remove: () => Promise.resolve(wallet),
      restore: (id: string, targetGroupId?: string) => {
        calls.push({ id, groupId: targetGroupId })
        return Promise.resolve(fail ? null : wallet)
      },
      groupId: { value: wallet.groupId },
      listError: { value: null },
    } as unknown as typeof accountsStore
    const toasts = createToastStore()
    const actions = accountActions(t, store, toasts)
    await actions.onDelete(wallet.id)
    const undo = toasts.list.value[0].action!.onAction

    await undo()
    expect(calls).toEqual([{ id: wallet.id, groupId: wallet.groupId }])

    store.groupId.value = "other-group"
    store.listError.value = "AccountMessages.gone"
    fail = true
    await undo()
    expect(toasts.list.value.some((toast) => toast.body === "AccountMessages.change")).toBe(true)
  })
})

describe("updateAccountValue", () => {
  /** A store holding `before`, whose value update answers the account with the new balance. */
  function valueStore(before: AccountItem) {
    const values: number[] = []
    const store = {
      byId: { value: new Map([[before.id, before]]) },
      setValue: (id: string, value: number) => {
        values.push(value)
        return Promise.resolve({ ...before, id, balance: value })
      },
    } as unknown as typeof accountsStore
    return { store, values }
  }

  /** The app's store over fake calls, with the wallet at 700, and the values it sent. */
  async function liveStore() {
    let live: AccountItem = { ...wallet, startingBalance: 500, balance: 700 }
    const values: number[] = []
    const dependencies = {
      fetchList: () => Promise.resolve([live]),
      setValue: ({ value }: { value: number }) => {
        values.push(value)
        const startingBalance = live.startingBalance + value - live.balance!
        live = { ...live, startingBalance, balance: value, version: live.version + 1 }
        return Promise.resolve({ account: live })
      },
      // Another change that is still on its way.
      archive: () => new Promise(() => {}),
    } as unknown as AccountsDependencies
    const store = createAccountsStore(dependencies)
    await store.open(wallet.groupId)
    const toasts = createToastStore()
    let changes = 0
    await updateAccountValue(t, store, toasts, wallet.id, 1200, () => changes++)
    const undo = () => toasts.list.value[0].action!.onAction()
    const failures = () =>
      toasts.list.value.filter((toast) => toast.title === `AccountValue.failed`)
        .map((toast) => toast.body)
    return { store, values, undo, failures, changes: () => changes }
  }

  it("offers Undo that sets the balance back to what it was", async () => {
    const { values, undo, failures, changes } = await liveStore()

    await undo()

    expect(values).toEqual([1200, 700])
    expect(changes()).toBe(2)
    expect(failures()).toEqual([])
  })

  it("says why an Undo sent nothing while another change is saving, not an earlier refusal", async () => {
    const { store, values, undo, failures } = await liveStore()
    // A refusal the store still holds from before.
    store.valueError.value = `AccountValue.conflict`
    void store.archive(wallet.id, true)

    await undo()

    expect(values).toEqual([1200])
    expect(failures()).toEqual([`AccountMessages.change`])
  })

  it("offers no Undo after repairing a balance too large to show, which no value can set back (#617)", async () => {
    const { store, values } = valueStore({ ...wallet, startingBalance: 500, balance: null })
    const toasts = createToastStore()

    expect(await updateAccountValue(t, store, toasts, wallet.id, 1200, () => {})).toBe(true)

    expect(toasts.list.value.map((toast) => [toast.dataE2E, toast.action])).toEqual([
      ["account-value-toast", undefined],
    ])
    expect(values).toEqual([1200])
  })
})

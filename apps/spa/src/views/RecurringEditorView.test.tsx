/**
 * "Repeat this" on an entry (`/recurring/new?from=`): a split entry's new rule says the split was
 * not copied, and an entry without a split says nothing. A saved rule (`/recurring/:ruleId`) drops
 * its account amount when its amount changes.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { TransactionKind } from "@domain/transactions"
import { RealtimeRequestError } from "@spy4x/realtime"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { accountsStore } from "../state/accounts.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { householdSettingsStore } from "../state/household-settings.ts"
import { type RecurringRuleItem, recurringStore } from "../state/recurring.ts"
import { selectionStore } from "../state/selection.ts"
import { type TransactionItem, transactionsStore } from "../state/transactions.ts"
import { RecurringEditorView } from "./RecurringEditorView.tsx"

const window = new Window({ url: "http://app.localhost/recurring/new?from=shop" })
const { document, location, history } = window
const globals = {
  window,
  document,
  location,
  history,
  FormData: window.FormData,
  getComputedStyle: window.getComputedStyle.bind(window),
}
const original = Object.fromEntries(
  Object.keys(globals).map((key) => [key, Reflect.get(globalThis, key)]),
)
const root = document.createElement("div") as unknown as HTMLElement
const groupId = "home"
const updatedAt = "2026-11-01T00:00:00.000Z"
const common = {
  groupId,
  version: 1,
  changeSequence: "1",
  updatedAt,
  createdAt: updatedAt,
  archivedAt: null,
}
const food = {
  ...common,
  id: "food",
  name: "Food",
  kind: CategoryKind.EXPENSE,
  parentId: null,
  icon: "tag" as const,
  color: "#123456",
}
const shop: TransactionItem = {
  ...common,
  id: "shop",
  kind: TransactionKind.EXPENSE,
  amount: -10000,
  currency: "EUR",
  accountAmount: -10000,
  accountId: "wallet",
  categoryId: "food",
  date: "2026-11-09",
  memo: "Shop",
  tagIds: [],
  converted: false,
  createdByUserId: 1,
  updatedByUserId: 1,
}
const stores = [
  accountsStore,
  categoriesStore,
  transactionsStore,
  recurringStore,
  householdSettingsStore,
]
const opens = stores.map((store) => {
  const open = store.open
  return () => {
    store.open = open
  }
})
const realRecurring = {
  refresh: recurringStore.refresh,
  create: recurringStore.create,
  update: recurringStore.update,
  delete: recurringStore.delete,
}

beforeEach(() => {
  Object.assign(globalThis, globals)
  for (const store of stores) {
    store.open = () => Promise.resolve()
    store.groupId.value = groupId
  }
  selectionStore.groupId.value = groupId
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt,
  }]
  accountsStore.accounts.value = [{
    ...common,
    id: "wallet",
    name: "Wallet",
    kind: AccountKind.CASH,
    currency: "EUR",
    startingBalance: 0,
    balance: 0,
    isDefault: true,
    deletedAt: null,
  }]
  categoriesStore.categories.value = [food, { ...food, id: "household", name: "Household" }]
})

afterEach(async () => {
  await act(() => render(null, root))
  for (const reset of opens) reset()
  Object.assign(recurringStore, realRecurring)
  for (const store of stores) store.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  Object.assign(globalThis, original)
})
afterAll(() => window.happyDOM.close())

/** Opens the new rule made from `entry`. */
async function repeat(entry: TransactionItem) {
  transactionsStore.transactions.value = [entry]
  await act(() => render(<RecurringEditorView />, root))
  const field = (name: string) =>
    root.querySelector<HTMLInputElement>(`[data-e2e=recurring-${name}]`)?.value
  expect([field("memo"), field("category")]).toEqual(["Shop", "food"])
  return root.querySelector("[data-e2e=recurring-split-dropped]")
}

describe("Repeat this", () => {
  it("says that a split entry's split was not copied", async () => {
    const notice = await repeat({
      ...shop,
      parts: [
        { categoryId: "food", amount: -6000, accountAmount: -6000 },
        { categoryId: "household", amount: -4000, accountAmount: -4000 },
      ],
    })
    expect(notice?.getAttribute("role")).toBe("alert")
    expect(notice?.textContent).toContain("split wasn't copied")
  })

  it("says nothing about a split for an entry without one", async () => {
    expect(await repeat(shop)).toBe(null)
    await act(() => render(null, root))
    expect(await repeat({ ...shop, parts: [] })).toBe(null)
  })
})

describe("a saved rule in another currency than its account's", () => {
  const rule: RecurringRuleItem = {
    ...common,
    id: "rent",
    accountId: "wallet",
    categoryId: "food",
    kind: TransactionKind.EXPENSE,
    amount: 10000,
    currency: "USD",
    accountAmount: 9200,
    memo: "Rent",
    rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
    startDate: "2026-11-01",
    endDate: null,
    count: null,
    madeThrough: null,
    skippedDates: [],
    pausedReason: null,
    createdByUserId: null,
    updatedByUserId: null,
    deletedAt: null,
  }
  const input = (name: string) => root.querySelector<HTMLInputElement>(`#recurring-${name}`)!

  async function type(name: string, text: string) {
    await act(() => {
      input(name).value = text
      input(name).dispatchEvent(
        new window.Event("input", { bubbles: true }) as unknown as Event,
      )
    })
  }

  beforeEach(async () => {
    recurringStore.rules.value = [rule]
    await act(() => render(<RecurringEditorView ruleId="rent" />, root))
  })

  it("empties the account amount when the amount changes, and brings it back with the amount", async () => {
    expect(input("account-amount").value).toContain("92")

    await type("amount", "50")
    expect(input("account-amount").value).toBe("")

    await type("amount", "100")
    expect(input("account-amount").value).toContain("92")
  })

  it("keeps an account amount typed before the amount changes", async () => {
    await type("account-amount", "46")
    await type("amount", "50")

    expect(input("account-amount").value).toContain("46")
  })
})

describe("concurrent edits, retries and household switch on RecurringEditorView", () => {
  const rule: RecurringRuleItem = {
    ...common,
    id: "rent",
    accountId: "wallet",
    categoryId: "food",
    kind: TransactionKind.EXPENSE,
    amount: 10000,
    currency: "EUR",
    accountAmount: null,
    memo: "Rent",
    rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
    startDate: "2026-11-01",
    endDate: null,
    count: null,
    madeThrough: null,
    skippedDates: [],
    pausedReason: null,
    createdByUserId: null,
    updatedByUserId: null,
    deletedAt: null,
  }
  const theirs: RecurringRuleItem = {
    ...rule,
    memo: "Updated rent",
    version: 2,
    changeSequence: "2",
  }

  const field = (name: string) =>
    root.querySelector<HTMLInputElement>(`[data-e2e=recurring-${name}]`)!
  const amountInput = () => root.querySelector<HTMLInputElement>(`#recurring-amount`)!

  async function typeField(name: string, text: string) {
    const el = name === "amount" ? amountInput() : field(name)
    await act(() => {
      el.value = text
      el.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
  }

  async function submit() {
    const form = root.querySelector("form")!
    await act(async () => {
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as never)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }

  it("sends the loaded version on save and delete after the store bumps it in the background", async () => {
    const updated: number[] = []
    const deleted: number[] = []
    recurringStore.update = (input) => {
      updated.push(input.version)
      return Promise.resolve({ ...rule, ...input } as never)
    }
    recurringStore.delete = (input) => {
      deleted.push(input.version)
      return Promise.resolve()
    }
    recurringStore.rules.value = [rule]
    await act(() => render(<RecurringEditorView ruleId="rent" />, root))

    await act(() => {
      recurringStore.rules.value = [theirs]
    })
    await typeField("memo", "My rent")
    await submit()
    expect(updated).toEqual([1])

    const click = (selector: string) =>
      act(() => {
        root.querySelector<HTMLElement>(selector)!.dispatchEvent(
          new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }) as never,
        )
      })
    await click("[data-e2e=recurring-editor-menu]")
    await click("[data-e2e=recurring-delete]")
    expect(deleted).toEqual([1])
  })

  it("refills the other member's values on conflict, hides Save, and sends v2 on the next edit", async () => {
    const versions: number[] = []
    recurringStore.update = (input) => {
      versions.push(input.version)
      if (versions.length === 1) {
        return Promise.reject(
          new RealtimeRequestError("conflict", "Refused", { code: "VERSION_CONFLICT" }),
        )
      }
      return Promise.resolve({ ...theirs, ...input, version: 3 } as never)
    }
    recurringStore.refresh = () => {
      recurringStore.rules.value = [theirs]
      return Promise.resolve()
    }
    recurringStore.rules.value = [rule]
    await act(() => render(<RecurringEditorView ruleId="rent" />, root))

    await typeField("memo", "My rent")
    await submit()

    expect(field("memo").value).toBe("Updated rent")
    expect(root.querySelector("[data-e2e=recurring-save]")).toBe(null)
    expect(versions).toEqual([1])

    await typeField("memo", "Updated rent (fixed)")
    await submit()
    expect(versions).toEqual([1, 2])
  })

  it("reuses the same UUID v7 id when retrying a failed new rule save", async () => {
    const ids: string[] = []
    recurringStore.create = (input) => {
      ids.push(input.id ?? "")
      if (ids.length === 1) return Promise.reject(new Error("lost answer"))
      return Promise.resolve({ ...rule, ...input, id: input.id ?? "x" } as never)
    }
    window.history.replaceState(null, "", "/recurring/new?from=shop")
    transactionsStore.transactions.value = [shop]
    await act(() => render(<RecurringEditorView />, root))
    await typeField("amount", "50")
    await typeField("memo", "Gym")
    await submit()
    await submit()

    expect(ids).toHaveLength(2)
    expect(isUuid(ids[0], 7)).toBe(true)
    expect(ids[1]).toBe(ids[0])
  })

  it("resets the form, split notice and draftId when the household switches EUR -> USD", async () => {
    const sent: { groupId: string; currency: string; accountId: string; id?: string }[] = []
    recurringStore.create = (input) => {
      sent.push({
        groupId: input.groupId,
        currency: input.currency,
        accountId: input.accountId,
        id: input.id,
      })
      if (sent.length === 1) return Promise.reject(new Error("lost answer"))
      return Promise.resolve({ ...rule, ...input, id: input.id ?? "x" } as never)
    }
    transactionsStore.transactions.value = [{
      ...shop,
      parts: [
        { categoryId: "food", amount: -6000, accountAmount: -6000 },
        { categoryId: "household", amount: -4000, accountAmount: -4000 },
      ],
    }]
    window.history.replaceState(null, "", "/recurring/new?from=shop")
    await act(() => render(<RecurringEditorView />, root))
    expect(root.querySelector("[data-e2e=recurring-split-dropped]")).not.toBe(null)
    await submit()

    await act(() => {
      groupsStore.groups.value = [
        ...groupsStore.groups.value,
        {
          id: "usd-home",
          name: "US Home",
          role: GroupRole.OWNER,
          authorizationRevision: "1",
          changeSequence: "1",
          updatedAt,
        },
      ]
      accountsStore.groupId.value = "usd-home"
      accountsStore.accounts.value = [{
        ...common,
        groupId: "usd-home",
        id: "us-wallet",
        name: "US Wallet",
        kind: AccountKind.CASH,
        currency: "USD",
        startingBalance: 0,
        balance: 0,
        isDefault: true,
        deletedAt: null,
      }]
      categoriesStore.groupId.value = "usd-home"
      categoriesStore.categories.value = [{ ...food, groupId: "usd-home", id: "us-food" }]
      transactionsStore.groupId.value = "usd-home"
      transactionsStore.transactions.value = []
      recurringStore.groupId.value = "usd-home"
      selectionStore.groupId.value = "usd-home"
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(root.querySelector("[data-e2e=recurring-split-dropped]") === null).toBe(true)
    expect(field("memo").value).toBe("")
    await act(() => {
      const cat = field("category")
      cat.value = "us-food"
      cat.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    })
    await typeField("amount", "20")
    await typeField("memo", "US Gym")
    await submit()

    expect(sent).toHaveLength(2)
    expect(sent[0].currency).toBe("EUR")
    expect(sent[1]).toMatchObject({
      groupId: "usd-home",
      currency: "USD",
      accountId: "us-wallet",
    })
    expect(isUuid(sent[1].id, 7)).toBe(true)
    expect(sent[1].id).not.toBe(sent[0].id)
  })
})

describe("missing exchange rate checks on RecurringEditorView", () => {
  const input = (name: string) => root.querySelector<HTMLInputElement>(`#recurring-${name}`)!
  const rule: RecurringRuleItem = {
    ...common,
    id: "fx",
    accountId: "wallet",
    categoryId: "food",
    kind: TransactionKind.EXPENSE,
    amount: 10000,
    currency: "JPY",
    accountAmount: null,
    memo: "Tokyo",
    rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
    startDate: "2026-11-01",
    endDate: null,
    count: null,
    madeThrough: null,
    skippedDates: [],
    pausedReason: null,
    createdByUserId: null,
    updatedByUserId: null,
    deletedAt: null,
  }

  async function submit() {
    const form = root.querySelector("form")!
    await act(async () => {
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as never)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }

  async function typeMemo(text: string) {
    const el = root.querySelector<HTMLInputElement>(`[data-e2e=recurring-memo]`)!
    await act(() => {
      el.value = text
      el.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
  }

  function setRated(ratedCurrencies: string[] | null) {
    householdSettingsStore.view.value = ratedCurrencies === null ? null : {
      settings: {
        groupId,
        baseCurrency: "EUR",
        version: 1,
        chosen: true,
        aiReview: false,
        updatedAt: null,
      },
      rates: [],
      coinPrices: [],
      aiAvailable: false,
      aiProvider: null,
      aiProviderChanged: false,
      ratedCurrencies,
    }
  }

  it("blocks saving an unrated fiat or coin pair without accountAmount and clears the error on account switch", async () => {
    const saves: unknown[] = []
    recurringStore.update = (body) => {
      saves.push(body)
      return Promise.resolve({ ...rule, ...body } as never)
    }
    setRated(["EUR", "USD"])
    accountsStore.accounts.value = [
      ...accountsStore.accounts.value,
      {
        ...common,
        id: "jpy-wallet",
        name: "JPY Wallet",
        kind: AccountKind.CASH,
        currency: "JPY",
        startingBalance: 0,
        balance: 0,
        isDefault: false,
        deletedAt: null,
      },
    ]
    recurringStore.rules.value = [rule]
    await act(() => render(<RecurringEditorView ruleId="fx" />, root))
    await typeMemo("Tokyo trip")
    await submit()

    expect(saves).toHaveLength(0)
    expect(input("account-amount").getAttribute("aria-invalid")).toBe("true")
    expect(root.textContent).toContain("There's no exchange rate for")

    await act(() => {
      const account = root.querySelector<HTMLSelectElement>(`[data-e2e=recurring-account]`)!
      account.value = "jpy-wallet"
      account.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    })
    // Now on JPY account (same currency as JPY rule), accountAmount is hidden and error cleared.
    expect(input("account-amount")).toBeNull()
    expect(root.textContent).not.toContain("There's no exchange rate for")
  })

  it("allows saving a rated pair and allows saving when settings are still loading", async () => {
    const saves: unknown[] = []
    recurringStore.update = (body) => {
      saves.push(body)
      return Promise.resolve({ ...rule, ...body } as never)
    }
    setRated(["EUR", "JPY"])
    recurringStore.rules.value = [rule]
    await act(() => render(<RecurringEditorView ruleId="fx" />, root))
    await typeMemo("Rated")
    await submit()
    expect(saves).toHaveLength(1)

    await act(() => render(null, root))
    setRated(null)
    recurringStore.rules.value = [{ ...rule, currency: "BTC" }]
    await act(() => render(<RecurringEditorView ruleId="fx" />, root))
    await typeMemo("Loading settings")
    await submit()
    expect(saves).toHaveLength(2)
  })
})

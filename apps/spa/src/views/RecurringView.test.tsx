/**
 * `/recurring`: watches network changes so the plan-stopped notice hides its Billing button while
 * offline and restores it when the browser comes back online.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { GroupRole } from "@domain/groups"
import { toGroupBilling } from "@domain/billing"
import {
  TEST_FREE_PLAN,
  TEST_PRO_PLAN,
  testLimits,
} from "../../../../libs/domain/billing/test-plans.ts"
import type { ApiResult } from "@spy4x/platform/api"
import { accountsStore } from "../state/accounts.ts"
import { createBillingStore } from "../state/billing.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { recurringStore } from "../state/recurring.ts"
import { selectionStore } from "../state/selection.ts"
import { RecurringView } from "./RecurringView.tsx"

const window = new Window({ url: `http://app.localhost/recurring` })
const { document, location, history, Event: DomEvent } = window
const globals = {
  window,
  document,
  location,
  history,
  navigator: window.navigator,
  getComputedStyle: window.getComputedStyle.bind(window),
}
const original = Object.fromEntries(
  Object.keys(globals).map((key) => [key, Reflect.get(globalThis, key)]),
)
const root = document.createElement(`div`) as unknown as HTMLElement
const groupId = `01960000-0000-7000-8000-000000000001`
const FREE_NO_TXN = [
  {
    ...TEST_FREE_PLAN,
    entitlements: {
      ...TEST_FREE_PLAN.entitlements,
      limits: testLimits(null, { maxTransactions: 0 }),
    },
  },
  TEST_PRO_PLAN,
]
const FREE_BILLING = toGroupBilling(
  null,
  GroupRole.OWNER,
  true,
  false,
  new Date(`2027-01-02T00:00:00Z`),
  0,
  1,
  false,
  FREE_NO_TXN,
)

const opens = [recurringStore, accountsStore, categoriesStore].map((store) => ({
  store,
  open: store.open,
}))

describe(`RecurringView`, () => {
  beforeEach(() => {
    for (const [key, value] of Object.entries(globals)) Reflect.set(globalThis, key, value)
    groupsStore.groups.value = [{
      id: groupId,
      name: `Family`,
      role: GroupRole.OWNER,
      authorizationRevision: `1`,
      updatedAt: `2027-01-01T00:00:00.000Z`,
      timeZone: `UTC`,
      changeSequence: `1`,
    }]
    groupsStore.loading.value = false
    selectionStore.groupId.value = groupId
    recurringStore.groupId.value = groupId
    recurringStore.rules.value = []
    recurringStore.loading.value = false
    accountsStore.groupId.value = groupId
    accountsStore.accounts.value = []
    categoriesStore.groupId.value = groupId
    categoriesStore.categories.value = []
    for (const entry of opens) entry.store.open = () => Promise.resolve()
  })

  afterEach(async () => {
    await act(() => render(null, root))
    for (const entry of opens) entry.store.open = entry.open
    groupsStore.reset()
    selectionStore.reset()
    recurringStore.reset()
    accountsStore.reset()
    categoriesStore.reset()
  })

  afterAll(() => {
    for (const [key, value] of Object.entries(original)) Reflect.set(globalThis, key, value)
  })

  it(`hides the Billing button when going offline and restores it when back online`, async () => {
    const billing = createBillingStore(<T,>() =>
      Promise.resolve({
        ok: true,
        status: 200,
        data: { billing: FREE_BILLING },
      } as ApiResult<T>), () => {})
    await act(() => render(<RecurringView planSources={{ plans: FREE_NO_TXN, billing }} />, root))
    await act(() => new Promise((done) => setTimeout(done, 10)))

    const hasBillingLink = () => root.querySelector(`[data-e2e=recurring-plan-stopped] a`) !== null
    expect(hasBillingLink()).toBe(true)

    await act(() => {
      window.dispatchEvent(new DomEvent(`offline`))
    })
    expect(hasBillingLink()).toBe(false)

    await act(() => {
      window.dispatchEvent(new DomEvent(`online`))
    })
    expect(hasBillingLink()).toBe(true)
  })
})

import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import type { AdminRecurringOverview } from "@domain/recurring"
import type { AdminApiResult, AdminFetch } from "../../state.ts"
import { createRecurringState } from "./state.ts"

const overview: AdminRecurringOverview = {
  households: 1,
  rules: 3,
  paused: 1,
  made: 12,
  topHouseholds: [{
    groupId: `019a0000-0000-7000-8000-000000000001`,
    groupName: `Home`,
    rules: 3,
    paused: 1,
    made: 12,
    lastChangeDate: `2026-11-05`,
  }],
  billReminders: {
    counts: [0, 1, 3, 7].map((daysBefore) => ({
      daysBefore: daysBefore as 0 | 1 | 3 | 7,
      members: daysBefore === 3 ? 1 : 0,
    })),
    members: [{
      groupId: `019a0000-0000-7000-8000-000000000001`,
      groupName: `Home`,
      member: { id: 7, name: `Ada Lovelace`, email: `ada@example.com` },
      daysBefore: 3,
      email: true,
      updatedDate: `2026-11-06`,
    }],
  },
  budgetMessages: {
    total: 1,
    members: [{
      groupId: `019a0000-0000-7000-8000-000000000001`,
      groupName: `Home`,
      member: { id: 7, name: `Ada Lovelace`, email: `ada@example.com` },
      hour: 21,
      updatedDate: `2026-11-06`,
    }],
  },
}

it("reads the overview from the admin API", async () => {
  const paths: string[] = []
  const request = ((path: string) => {
    paths.push(path)
    return Promise.resolve({ ok: true, status: 200, data: overview })
  }) as AdminFetch
  const state = createRecurringState(request)

  await state.load()

  expect(paths).toEqual([`/api/admin/recurring`])
  expect(state.recurring.value).toEqual({ overview, error: null })
})

it("keeps the last counts and shows the error when a later read fails", async () => {
  const answers: AdminApiResult<unknown>[] = [
    { ok: true, status: 200, data: overview },
    { ok: false, status: 500, error: { message: `Server error` } } as AdminApiResult<unknown>,
  ]
  const state = createRecurringState((() => Promise.resolve(answers.shift()!)) as AdminFetch)

  await state.load()
  await state.load()

  expect(state.recurring.value).toEqual({ overview, error: `Server error` })
})

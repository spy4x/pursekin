import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import { GOAL_MAX_PER_GROUP } from "@domain/goals"
import { createGoalsStore, GOAL_MESSAGES, type GoalItem, goalRefusal } from "./goals.ts"

const groupId = `g-1`

function goal(id: string, version = 1): GoalItem {
  return {
    id,
    groupId,
    name: `Trip ${id}`,
    targetAmount: 100_000,
    savedAmount: 25_000,
    currency: `EUR`,
    targetDate: null,
    version,
    createdAt: `2026-11-0${id.slice(-1)}T00:00:00Z`,
  } as GoalItem
}

/** A store over a fake server holding two goals; every write it is sent is kept in `sent`. */
function harness() {
  const sent: { name: string; input: unknown }[] = []
  const store = createGoalsStore({
    fetchList: () => Promise.resolve([goal(`g-1`), goal(`g-2`)]),
    create(input) {
      sent.push({ name: `create`, input })
      return Promise.resolve({ goal: { ...goal(`g-3`), ...input, id: input.id } as GoalItem })
    },
    update(input) {
      sent.push({ name: `update`, input })
      return Promise.resolve({ goal: { ...goal(input.id), ...input, version: input.version + 1 } })
    },
    delete(input) {
      sent.push({ name: `delete`, input })
      return Promise.resolve({ goal: goal(input.id) })
    },
    newId: () => `g-3`,
  })
  return { store, sent }
}

const fields = {
  name: `Laptop`,
  targetAmount: 200_000,
  savedAmount: 0,
  currency: `EUR`,
  targetDate: `2027-06-01`,
}

describe(`the goals store`, () => {
  it(`shows a household's goals once read`, async () => {
    const { store } = harness()
    await store.open(groupId)
    expect(store.goals.value.map((item) => item.id)).toEqual([`g-1`, `g-2`])
  })

  it(`creates a goal with a new id and shows it last`, async () => {
    const { store, sent } = harness()
    await store.open(groupId)
    await store.create({ ...fields, groupId })
    expect(sent).toEqual([{ name: `create`, input: { ...fields, groupId, id: `g-3` } }])
    expect(store.goals.value.map((item) => item.id)).toEqual([`g-1`, `g-2`, `g-3`])
  })

  it(`forwards a provided id on create so retries reuse the same id`, async () => {
    const { store, sent } = harness()
    await store.open(groupId)
    await store.create({ ...fields, groupId, id: `draft-1` })
    expect(sent).toEqual([{ name: `create`, input: { ...fields, groupId, id: `draft-1` } }])
  })

  it(`sends the version it read with an update, and shows the saved goal`, async () => {
    const { store, sent } = harness()
    await store.open(groupId)
    await store.update(goal(`g-1`, 4), fields)
    expect(sent).toEqual([{ name: `update`, input: { ...fields, groupId, id: `g-1`, version: 4 } }])
    expect(store.goals.value[0]).toMatchObject({ id: `g-1`, name: `Laptop`, version: 5 })
  })

  it(`sends the version it read with a delete, and drops the goal`, async () => {
    const { store, sent } = harness()
    await store.open(groupId)
    await store.delete(goal(`g-2`, 3))
    expect(sent).toEqual([{ name: `delete`, input: { groupId, id: `g-2`, version: 3 } }])
    expect(store.goals.value.map((item) => item.id)).toEqual([`g-1`])
  })

  it(`forgets the household and its goals on sign-out`, async () => {
    const { store } = harness()
    await store.open(groupId)
    store.reset()
    expect(store.groupId.value).toBe(null)
    expect(store.goals.value).toEqual([])
  })
})

function refused(code: string) {
  return new RealtimeRequestError(`conflict`, `Refused`, { code })
}

describe(`goalRefusal`, () => {
  it(`says the person is offline when the connection is lost`, () => {
    expect(goalRefusal(new ConnectionLostError(`dropped`), GOAL_MESSAGES.save).form)
      .toBe(GOAL_MESSAGES.offline)
  })

  it(`names a conflict and a deleted goal above the buttons`, () => {
    expect(goalRefusal(refused(`VERSION_CONFLICT`), GOAL_MESSAGES.save).form)
      .toBe(GOAL_MESSAGES.conflict)
    expect(goalRefusal(refused(`GOAL_NOT_FOUND`), GOAL_MESSAGES.save).form)
      .toBe(GOAL_MESSAGES.gone)
  })

  it(`names the household's limit of goals above the buttons`, () => {
    expect(goalRefusal(refused(`GOAL_LIMIT_REACHED`), GOAL_MESSAGES.save).form)
      .toEqual({ key: `GoalMessages.limit`, values: { count: GOAL_MAX_PER_GROUP } })
  })

  it(`puts a refused field under that field and nothing in the form`, () => {
    const cause = Object.assign(new RealtimeRequestError(`bad_request`, `Refused`, {}), {
      fields: { targetAmount: { code: `min` } },
    })
    const errors = goalRefusal(cause, GOAL_MESSAGES.save)
    expect(errors.targetAmount).toBeTruthy()
    expect(errors.form).toBe(null)
  })

  it(`shows anything else above the buttons`, () => {
    expect(goalRefusal(new Error(`boom`), GOAL_MESSAGES.save).form).toBeTruthy()
  })
})

import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { NOTES_OFF } from "@server/notes/setup.ts"
import { testUsage } from "../../../libs/domain/billing/test-plans.ts"
import { apiError } from "../_testing/api-error.ts"
import {
  buildFinanceApp,
  dollarId,
  expense,
  groupId,
  keysMatching,
  otherAccountId,
  otherCategoryId,
  otherGroupId,
  READER,
  reason,
  RULES,
  VIEWER_WRITER,
  viewerAccountId,
  viewerGroupId,
  yenId,
} from "../_testing/token-api-finance-app.ts"

describe(`token API repeating rule create`, () => {
  const monthly = (extra = {}) =>
    expense(dollarId, 1599, `USD`, {
      memo: `Music`,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=5`,
      startDate: `2026-11-05`,
      ...extra,
    })

  it(`adds one rule for a create sent twice, with 201 and then 200, and makes no entry`, async () => {
    const { post, storedRules, storedEntries } = await buildFinanceApp(testUsage())
    const body = monthly()
    const first = await post(RULES, body)
    expect(first.status).toBe(201)
    expect((await first.json() as { rule: unknown }).rule).toMatchObject({
      id: body.id,
      groupId,
      amount: 1599,
      memo: `Music`,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=5`,
      startDate: `2026-11-05`,
      endDate: null,
    })
    const again = await post(RULES, body)
    expect(again.status).toBe(200)
    expect((await again.json() as { rule: { id: string } }).rule.id).toBe(body.id)
    expect([storedRules(), storedEntries()]).toEqual([1, 0])
  })

  it(`replays a create under the same Idempotency-Key and adds one rule`, async () => {
    const { post, storedRules } = await buildFinanceApp(testUsage())
    const body = monthly()
    const key = uuidV7()
    const first = await post(RULES, body, { key })
    const again = await post(RULES, body, { key })
    expect([first.status, again.status]).toEqual([201, 201])
    expect(await again.json()).toEqual(await first.json())

    const reused = await post(RULES, { ...body, amount: 1 }, { key })
    expect([reused.status, await reason(reused)]).toEqual([422, `IDEMPOTENCY_KEY_REUSED`])
    expect(storedRules()).toBe(1)
  })

  it(`refuses a read-only token with 403 TOKEN_SCOPE and stores nothing`, async () => {
    const { post, storedRules } = await buildFinanceApp(testUsage())
    const refused = await post(RULES, monthly(), { token: READER })
    expect([refused.status, await reason(refused)]).toEqual([403, `TOKEN_SCOPE`])
    expect(storedRules()).toBe(0)
  })

  it(`refuses another household, a viewer and another household's account (R16, R17)`, async () => {
    const { post, storedRules } = await buildFinanceApp(testUsage())
    const other = await post(
      `/groups/${otherGroupId}/recurring-rules`,
      monthly({ accountId: otherAccountId, categoryId: otherCategoryId, currency: `EUR` }),
    )
    expect([other.status, await reason(other)]).toEqual([403, `TOKEN_SCOPE`])
    const viewer = await post(
      `/groups/${viewerGroupId}/recurring-rules`,
      monthly({ accountId: viewerAccountId, currency: `EUR` }),
      { token: VIEWER_WRITER },
    )
    expect([viewer.status, await reason(viewer)]).toEqual([403, `ROLE_INSUFFICIENT`])
    const account = await post(RULES, monthly({ accountId: otherAccountId, currency: `EUR` }))
    expect([account.status, await reason(account)]).toEqual([404, `ACCOUNT_NOT_FOUND`])
    expect(storedRules()).toBe(0)
  })

  it(`refuses a repeat the app would refuse, naming the field`, async () => {
    const { post, storedRules } = await buildFinanceApp(testUsage())
    const leapDay = { rrule: `FREQ=YEARLY;INTERVAL=1`, startDate: `2028-02-29` }
    for (
      const [extra, field] of [
        [{ rrule: `FREQ=DAILY;BYHOUR=9` }, `rrule`],
        [{ rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=31` }, `rrule`],
        [leapDay, `startDate`],
        [{ endDate: `2026-12-05`, count: 2 }, `count`],
        [{ groupId }, `groupId`],
        [{ note: `x` }, `note`],
      ] as const
    ) {
      const refused = await post(RULES, monthly(extra))
      const error = await apiError(refused)
      expect([refused.status, error.reason, Object.keys(error.fields ?? {})])
        .toEqual([400, `INVALID_REQUEST`, [field]])
    }
    const path = await post(`/groups/nope/recurring-rules`, monthly())
    expect([path.status, await reason(path)]).toEqual([400, `INVALID_REQUEST`])
    expect(storedRules()).toBe(0)
  })

  it(`refuses a rule in another currency without its account amount, and never looks a rate up`, async () => {
    const { post, storedRules, rateLookups } = await buildFinanceApp(testUsage())
    const refused = await post(RULES, monthly({ accountId: yenId }))
    expect(refused.status).toBe(400)
    const error = await apiError(refused)
    expect([error.reason, error.fields?.accountAmount?.code]).toEqual([
      `INVALID_REQUEST`,
      `required`,
    ])
    expect(storedRules()).toBe(0)

    const stated = await post(RULES, monthly({ accountId: yenId, accountAmount: 2400 }))
    expect(stated.status).toBe(201)
    const body = await stated.json() as { rule: { accountAmount: number } }
    expect(body.rule.accountAmount).toBe(2400)
    expect(keysMatching(body, /rate|total|base|convert/i)).toEqual([])
    expect(rateLookups).toEqual([])
  })

  it(`answers 402 PLAN_LIMIT_REACHED in a household without the paid plan`, async () => {
    const usage = testUsage({ maxRecurringRules: () => Promise.resolve(0) })
    const { post, storedRules } = await buildFinanceApp(usage, NOTES_OFF, true)
    const refused = await post(RULES, monthly())
    expect([refused.status, await reason(refused)]).toEqual([402, `PLAN_LIMIT_REACHED`])
    expect(storedRules()).toBe(0)
  })
})

import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import {
  countUsedUp,
  dueOccurrences,
  isOccurrence,
  progressAfterEdit,
  RecurringRuleError,
  upcomingDates,
} from "./+lib.ts"

const monthly = {
  startDate: `2026-01-01`,
  rrule: `FREQ=MONTHLY;BYMONTHDAY=1`,
  count: 12,
  endDate: null,
  madeThrough: `2026-06-01`,
  skippedDates: [],
}
const weekly = { ...monthly, rrule: `FREQ=WEEKLY;BYDAY=TH`, madeThrough: `2026-03-05` }
const end = `2026-12-31`

for (
  const [name, before, change, expected] of [
    [`six monthly payments leave six Thursdays`, monthly, { rrule: weekly.rrule }, [
      `2026-06-04`,
      `2026-06-11`,
      `2026-06-18`,
      `2026-06-25`,
      `2026-07-02`,
      `2026-07-09`,
    ]],
    [`ten Thursdays leave two months`, weekly, { rrule: monthly.rrule }, [
      `2026-04-01`,
      `2026-05-01`,
    ]],
    [`moving forward keeps the two remaining slots`, weekly, { startDate: `2026-04-01` }, [
      `2026-04-02`,
      `2026-04-09`,
    ]],
    [`moving back keeps the two remaining slots`, weekly, { startDate: `2025-01-01` }, [
      `2026-03-12`,
      `2026-03-19`,
    ]],
    [`an interval keeps its original phase`, weekly, { rrule: `FREQ=WEEKLY;INTERVAL=2;BYDAY=TH` }, [
      `2026-03-12`,
      `2026-03-26`,
    ]],
    [`a moved start keeps both weekdays in their selected weeks`, weekly, {
      startDate: `2026-04-01`,
      rrule: `FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH`,
    }, [`2026-04-02`, `2026-04-13`]],
    [
      `raising an exhausted total ignores elapsed days beyond the old count`,
      { ...weekly, count: 10, madeThrough: `2026-04-01` },
      { count: 12 },
      [`2026-04-02`, `2026-04-09`],
    ],
    [
      `reducing the total below usage leaves nothing`,
      weekly,
      { rrule: monthly.rrule, count: 9 },
      [],
    ],
    [`an exhausted repeat stays exhausted`, { ...weekly, count: 10 }, { rrule: monthly.rrule }, []],
  ] as const
) {
  it(name, () => {
    const next = { ...before, ...change }
    const rule = { ...next, progress: progressAfterEdit(before, next) }
    expect({
      job: dueOccurrences(rule, end)?.dates,
      preview: upcomingDates(rule, monthly.startDate, 12),
      exhausted: countUsedUp(rule, before.madeThrough),
    }).toEqual({ job: expected, preview: expected, exhausted: !expected.length })
  })
}

it(`a second edit counts intervening runs and skips once across batches`, () => {
  const daily = { ...monthly, rrule: `FREQ=DAILY` }
  const rule = {
    ...daily,
    skippedDates: [`2026-06-03`],
    progress: progressAfterEdit(monthly, daily),
  }
  const batch = dueOccurrences(rule, end, 2)!
  const resumed = { ...rule, madeThrough: batch.through }
  const edited = { ...resumed, rrule: monthly.rrule, progress: progressAfterEdit(resumed, monthly) }
  expect({
    batch,
    resumed: dueOccurrences(resumed, end)?.dates,
    remaining: dueOccurrences(edited, end)?.dates,
    preview: upcomingDates(edited, `2026-08-01`, 12),
    final: isOccurrence(edited, `2026-10-01`),
    extra: isOccurrence(edited, `2026-11-01`),
    ended: countUsedUp(edited, `2026-10-01`),
  }).toEqual({
    batch: { dates: [`2026-06-02`], through: `2026-06-03` },
    resumed: [`2026-06-04`, `2026-06-05`, `2026-06-06`, `2026-06-07`],
    remaining: [`2026-07-01`, `2026-08-01`, `2026-09-01`, `2026-10-01`],
    preview: [`2026-08-01`, `2026-09-01`, `2026-10-01`],
    final: true,
    extra: false,
    ended: true,
  })
})

it(`an unchanged schedule keeps progress and skipped slots`, () => {
  const rule = {
    ...weekly,
    rrule: monthly.rrule,
    skippedDates: [`2026-04-01`],
    progress: progressAfterEdit(weekly, monthly),
  }
  expect(dueOccurrences({ ...rule, progress: progressAfterEdit(rule, rule) }, end)?.dates)
    .toEqual([`2026-05-01`])
})

it(`before the first run the new schedule starts with its full count`, () => {
  const before = { ...weekly, madeThrough: null }
  expect(progressAfterEdit(before, monthly)).toBeNull()
})

it(`removing the count leaves only the optional end date`, () => {
  const next = { ...weekly, count: null, rrule: monthly.rrule }
  const rule = { ...next, progress: progressAfterEdit(weekly, next) }
  expect([
    rule.progress?.used,
    upcomingDates(rule, weekly.madeThrough, 3),
    dueOccurrences({ ...rule, endDate: `2026-04-01` }, end)?.dates,
  ])
    .toEqual([10, [`2026-04-01`, `2026-05-01`, `2026-06-01`], [`2026-04-01`]])
})

it(`a malformed repeat cannot silently reset progress`, () => {
  expect(() => progressAfterEdit({ ...monthly, rrule: `FREQ=NOPE` }, weekly)).toThrow(
    RecurringRuleError,
  )
})

/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { deviceName } from "@spy4x/net/user-agent"
import { CategoryKind } from "@domain/categories"
import { BillingStatus } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import { type EntryRateLookup, summarizeLedger, TransactionKind } from "@domain/transactions"
import {
  BudgetBand,
  budgetBand,
  type BudgetEnvelope,
  BudgetMethod,
  envelopeMonth,
} from "@domain/budgets"
import { convertAmount } from "@domain/money"
import { isoDateInTz, zonedDateTime } from "@spy4x/time/tz"
import {
  DAY,
  DEMO_ACCOUNTS,
  DEMO_CATEGORIES,
  DEMO_MOVE,
  DEMO_NEAR,
  DEMO_OVER,
  DEMO_TIME_ZONES,
  ENTRY_MONTH,
  ENTRY_MONTHS,
  ENTRY_PLANS,
  FAKE_COUNTS,
  FAKE_PASSKEYS,
  FAKE_RATE_DAYS,
  fakeDemoData,
  type FakeGroup,
  type FakeMember,
  fakePeople,
  fakeRates,
  fakeWorkspace,
  FOOD_LIMIT,
  randomTools,
  STATEMENT_ACCOUNT,
  STATEMENT_ENTRIES,
  VIDEO_PERSON_INDEX,
  withStandIns,
} from "./fake-data.ts"
import { SMALL_THEMES } from "./fake-content.ts"

/** A Tuesday noon: the weekdays below count back from it. */
const NOW = new Date("2026-10-20T12:00:00Z")

/** The UTC weekday `ago` minutes before {@link NOW}: 0 is Sunday. */
const weekdayOf = (ago: number) => new Date(NOW.getTime() - ago * 60_000).getUTCDay()

/** How many calendar months before {@link NOW}'s, in `timeZone`, the moment `ago` minutes back is. */
function monthsBack(timeZone: string, ago: number): number {
  const count = (now: Date) => {
    const [year, month] = isoDateInTz(now, timeZone).split(`-`).map(Number)
    return year * 12 + month
  }
  return count(NOW) - count(new Date(NOW.getTime() - ago * 60_000))
}

Deno.test("fake demo data is the same for the same seed and moment, and differs for another seed", () => {
  expect(fakeDemoData(42, NOW)).toEqual(fakeDemoData(42, NOW))
  expect(fakeDemoData(42, NOW)).not.toEqual(fakeDemoData(43, NOW))
})

Deno.test("between clamps only negative minutes ago to zero", () => {
  const { between } = randomTools(7)
  for (const early of [false, true]) {
    expect(between(-1, 20, early)).toBe(0)
    expect(between(0, 20, early)).toBe(0)
    expect(between(5, 20, early)).toBe(5)
  }
})

Deno.test("no fake time lies after now, on any day of the week", () => {
  function check(value: unknown, path: string) {
    if (Array.isArray(value)) {
      value.forEach((item, i) => check(item, `${path}[${i}]`))
    } else if (value && typeof value === `object`) {
      for (const [key, item] of Object.entries(value)) check(item, `${path}.${key}`)
    } else if (
      typeof value === `number` && value < 0 && /(?:ago|operator\.signIns)(?:\[\d+\])?$/i.test(path)
    ) {
      throw new Error(`${path} is ${value} minutes ago`)
    }
  }
  for (let day = 0; day < 7; day++) {
    for (const minute of [0, DAY / 2, DAY - 1]) {
      const now = new Date(NOW.getTime() + (day * DAY + minute - DAY / 2) * 60_000)
      for (const seed of [7, 42, 20261020 + day, 1000 + day * DAY + minute]) {
        check(fakeDemoData(seed, now), `seed ${seed} at ${now.toISOString()}`)
      }
    }
  }
})

Deno.test("the fake data has one writer's imported notes on every day", () => {
  // 2026-11-16 drew the first group's owner no notes, which left the demo without an import.
  for (let day = 0; day < 60; day++) {
    const now = new Date(NOW.getTime() + day * DAY * 60_000)
    for (const seed of [7, 42]) {
      const imported = fakeDemoData(seed, now).groups.flatMap((group) =>
        group.notes.filter((note) => note.fromFile)
      )
      expect(imported.length).toBeGreaterThan(0)
      expect(new Set(imported.map((note) => note.author)).size).toBe(1)
    }
  }
})

Deno.test("a visitor's own sample household has the travel card's oldest entries as one statement import, on every day", () => {
  for (let day = 0; day < 60; day++) {
    const now = new Date(NOW.getTime() + day * DAY * 60_000)
    for (const seed of [7, 42]) {
      for (const group of fakeWorkspace(seed, now)) {
        const imported = group.entries.filter((entry) => entry.fromStatement)
        if (group.owner !== `you`) {
          expect(imported).toEqual([])
          continue
        }
        const card = group.entries.filter((entry) => entry.account === STATEMENT_ACCOUNT)
        expect(imported).toEqual(card.slice(0, STATEMENT_ENTRIES))
        expect(imported.length).toBeGreaterThan(0)
        expect(imported.length).toBeLessThanOrEqual(STATEMENT_ENTRIES)
        for (const entry of imported) expect(Number.isInteger(entry.amount)).toBe(true)
      }
    }
  }
})

Deno.test("the fake people's names and addresses depend on the seed alone", () => {
  const later = new Date(NOW.getTime() + 9 * 60 * 60_000)
  for (const now of [NOW, later]) {
    const people = fakeDemoData(7, now).users.map(({ firstName, lastName, email }) => ({
      firstName,
      lastName,
      email,
    }))
    expect(people).toEqual(fakePeople(7))
  }
})

Deno.test("fake demo data has unique names and addresses, all on example.com", () => {
  const data = fakeDemoData(1, NOW)
  expect(data.users).toHaveLength(FAKE_COUNTS.users)
  expect(data.subscribers).toHaveLength(FAKE_COUNTS.subscribers)
  const invitees = data.groups.flatMap((group) => group.invitations.map((i) => i.email))
  const users = data.users.map((user) => user.email)
  expect(new Set(users).size).toBe(users.length)
  const names = data.users.map((user) => `${user.firstName} ${user.lastName}`)
  expect(new Set(names).size).toBe(names.length)
  const listed = data.subscribers.map((s) => s.email)
  const left = data.unsubscribed.map((s) => s.email)
  expect(new Set([...listed, ...left]).size).toBe(listed.length + left.length)
  for (const address of [...users, ...invitees.filter(Boolean), ...listed, ...left]) {
    expect(address).toMatch(/^[a-z0-9.]+@example\.com$/)
  }
})

Deno.test("every fake IP address is in a range reserved for documentation", () => {
  const ips = fakeDemoData(1, NOW).users.flatMap((user) => user.devices.map((d) => d.ip))
  for (const ip of ips) {
    expect(ip).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$|^2001:db8:/)
  }
})

Deno.test("sign-ups spread over the last 30 days and grow towards now", () => {
  const { users } = fakeDemoData(1, NOW)
  const perDay = Array.from({ length: 30 }, () => 0)
  for (const user of users) {
    const day = Math.floor(user.joinedAgo / DAY)
    if (day < 30) perDay[day]++
  }
  expect(perDay.filter((count) => count > 0).length).toBeGreaterThanOrEqual(18)
  const sum = (from: number, to: number) => perDay.slice(from, to).reduce((a, b) => a + b, 0)
  expect(sum(0, 15)).toBeGreaterThan(sum(15, 30))
  // A third or so joined before the window, so the dashboard's total is more than its chart.
  expect(users.filter((user) => user.joinedAgo >= 60 * DAY).length).toBeGreaterThan(20)
})

Deno.test("someone signs in every day of the last 30, fewer at weekends", () => {
  const { users } = fakeDemoData(1, NOW)
  const active = Array.from({ length: 30 }, () => new Set<number>())
  const weekend = new Set<number>()
  for (const [i, user] of users.entries()) {
    for (const signIn of user.signIns) {
      const day = Math.floor(signIn.ago / DAY)
      if (day >= 30) continue
      active[day].add(i)
      if ([0, 6].includes(weekdayOf(day * DAY))) weekend.add(day)
    }
  }
  expect(active.every((people) => people.size > 0)).toBe(true)
  const average = (days: number[]) =>
    days.reduce((sum, day) => sum + active[day].size, 0) / days.length
  const days = active.map((_, day) => day)
  expect(average(days.filter((day) => weekend.has(day)))).toBeLessThan(
    average(days.filter((day) => !weekend.has(day))),
  )
})

Deno.test("the video's search for the person's surname finds exactly three people", () => {
  for (const seed of [1, 7, 42, 20261020]) {
    const search = fakeDemoData(seed, NOW).users[VIDEO_PERSON_INDEX].lastName.toLowerCase()
    const found = fakePeople(seed).filter((person) =>
      [person.firstName, person.lastName, person.email].some((text) =>
        text.toLowerCase().includes(search)
      )
    )
    expect(found).toHaveLength(3)
  }
})

Deno.test("the video's person signs in on Firefox on Windows and Safari on iPhone", () => {
  for (const seed of [1, 20261020]) {
    const claire = fakeDemoData(seed, NOW).users[VIDEO_PERSON_INDEX]
    expect(`${claire.firstName} ${claire.lastName} ${claire.email}`)
      .toBe(`Claire Hartley claire.hartley@example.com`)
    const devices = claire.sessions.map((session) =>
      deviceName(claire.devices[session.device].userAgent)
    )
    expect(devices).toEqual([`Firefox on Windows`, `Safari on iPhone`])
    expect(claire.verified && claire.blockedAgo === null).toBe(true)
  }
})

Deno.test("a few people are unverified, blocked, on Google or GitHub, or use a second factor", () => {
  const { users } = fakeDemoData(1, NOW)
  expect(users.filter((user) => !user.verified)).toHaveLength(4)
  const blocked = users.filter((user) => user.blockedAgo !== null)
  expect(blocked).toHaveLength(2)
  // A blocked person signs in no more and has no session left.
  for (const user of blocked) {
    expect(user.sessions).toHaveLength(0)
    expect(user.signIns.every((signIn) => signIn.ago > user.blockedAgo!)).toBe(true)
  }
  expect(users.filter((user) => user.provider === `oauth:google`)).toHaveLength(10)
  expect(users.filter((user) => user.provider === `oauth:github`)).toHaveLength(5)
  expect(users.filter((user) => user.secondFactor)).toHaveLength(8)
})

Deno.test("a dozen confirmed, unblocked people added a passkey after they joined", () => {
  const { users } = fakeDemoData(1, NOW)
  const holders = users.filter((user) => user.passkey !== null)
  expect(holders).toHaveLength(FAKE_PASSKEYS)
  for (const user of holders) {
    const { device, addedAgo, lastUsedAgo } = user.passkey!
    expect(user.verified).toBe(true)
    expect(user.blockedAgo).toBeNull()
    expect(device).toBeLessThan(user.devices.length)
    expect(addedAgo).toBeLessThan(user.joinedAgo)
    if (lastUsedAgo !== null) expect(lastUsedAgo).toBeLessThan(addedAgo)
  }
})

Deno.test("some people renamed their first group, and nobody who never confirmed", () => {
  const { users } = fakeDemoData(1, NOW)
  const renamed = users.filter((user) => user.firstGroupName !== null)
  expect(renamed.length).toBeGreaterThan(users.length / 5)
  expect(renamed.length).toBeLessThan(users.length * 3 / 5)
  expect(new Set(renamed.map((user) => user.firstGroupName)).size).toBeGreaterThan(5)
  expect(renamed.every((user) => user.verified)).toBe(true)
})

Deno.test("about half the people keep notes of their own, written after they joined", () => {
  const { users } = fakeDemoData(1, NOW)
  const writers = users.filter((user) => user.ownNotes.length > 0)
  expect(writers.length).toBeGreaterThan(users.length * 0.4)
  expect(writers.length).toBeLessThan(users.length * 0.7)
  for (const user of writers) {
    expect(user.verified).toBe(true)
    for (const note of user.ownNotes) expect(note.ago).toBeLessThanOrEqual(user.joinedAgo)
  }
})

Deno.test("recent sign-ups share small groups, and the video's person edits in one", () => {
  const { users, groups } = fakeDemoData(1, NOW)
  const names = new Set(SMALL_THEMES.map((theme) => theme.name))
  const small = groups.filter((group) => names.has(group.name))
  expect(small.length).toBeGreaterThanOrEqual(16)
  for (const group of small) {
    expect(group.members.length).toBeGreaterThan(0)
    expect(users[group.owner as number].joinedAgo).toBeLessThan(12 * DAY)
  }
  const claire = groups.filter((group) =>
    group.members.some((m) => m.member === VIDEO_PERSON_INDEX && m.role === GroupRole.EDITOR)
  )
  expect(claire).toHaveLength(1)
})

Deno.test("the Hanoi house share, which the admin video opens from the top of Groups, is the largest group", () => {
  for (const seed of [1, 7, 42, 20261020, 20261023]) {
    const sizes = fakeDemoData(seed, NOW).groups.map((group) => [group.name, group.members.length])
    const largest = Math.max(...sizes.map(([, size]) => size as number))
    expect(sizes.filter(([, size]) => size === largest).map(([name]) => name)).toEqual([
      `Hanoi house share`,
    ])
  }
})

Deno.test("every fake group has a time zone of its own, the same for the same name, on any seed", () => {
  const zones = (seed: number) =>
    Object.fromEntries(fakeDemoData(seed, NOW).groups.map((group) => [group.name, group.timeZone]))
  const first = zones(1)
  const values = Object.values(first)

  expect(values.every((zone) => (DEMO_TIME_ZONES as readonly string[]).includes(zone))).toBe(true)
  expect(new Set(values).size).toBeGreaterThan(1)
  for (const [name, zone] of Object.entries(zones(42))) {
    if (name in first) expect(zone).toBe(first[name])
  }
})

Deno.test("a household that names its place lives in that place's zone, in the population and a new account's sample groups", () => {
  const zoneOf = (groups: FakeGroup[], name: string) =>
    groups.find((g) => g.name === name)?.timeZone
  for (const groups of [fakeDemoData(1, NOW).groups, fakeWorkspace(1)]) {
    expect(zoneOf(groups, `Home in Hanoi`)).toBe(`Asia/Ho_Chi_Minh`)
    expect(zoneOf(groups, `Family in Lisbon`)).toBe(`Europe/Lisbon`)
  }
})

Deno.test("subscriptions include paying, past-due, cancelled, ending and trial groups", () => {
  const { subscriptions } = fakeDemoData(1, NOW)
  const statuses = subscriptions.map((s) => s.status)
  expect(statuses.filter((s) => s === BillingStatus.Active)).toHaveLength(6)
  expect(statuses.filter((s) => s === BillingStatus.PastDue)).toHaveLength(1)
  expect(statuses.filter((s) => s === BillingStatus.Canceled)).toHaveLength(1)
  expect(statuses.filter((s) => s === BillingStatus.Trialing)).toHaveLength(2)
  expect(subscriptions.filter((s) => s.cancelAtPeriodEnd)).toHaveLength(1)
  for (const subscription of subscriptions) {
    // Payments are a month apart and all after the customer started.
    const payments = subscription.paymentsAgo
    for (let i = 1; i < payments.length; i++) expect(payments[i - 1] - payments[i]).toBe(30 * DAY)
    if (payments.length > 0) expect(payments[0]).toBe(subscription.customerSinceAgo)
  }
  const active = subscriptions.find((s) => s.status === BillingStatus.Active)!
  expect(active.paymentsAgo.length).toBeGreaterThan(1)
})

Deno.test("one group started paying this week and the cancelled one ended this week", () => {
  for (const seed of [1, 42, 7_001]) {
    const { subscriptions } = fakeDemoData(seed, NOW)
    const thisWeek = (ago: number) => ago > 0 && ago < 7 * DAY
    const started = subscriptions.filter((s) => s.everActive && thisWeek(s.customerSinceAgo))
    expect(started.map((s) => s.status)).toEqual([BillingStatus.Active])
    const canceled = subscriptions.find((s) => s.status === BillingStatus.Canceled)!
    expect(thisWeek(-canceled.periodEndIn)).toBe(true)
  }
})

Deno.test("the operator refunds a paid subscription and gives a trial more time", () => {
  const { operator, subscriptions } = fakeDemoData(1, NOW)
  const refund = operator.actions.find((action) => action.kind === `refund`)
  const time = operator.actions.find((action) => action.kind === `time-given`)
  expect(refund && `subscription` in refund).toBe(true)
  expect(time && `subscription` in time).toBe(true)
  if (refund?.kind !== `refund` || time?.kind !== `time-given`) return
  expect(subscriptions[refund.subscription].paymentsAgo.length).toBeGreaterThan(0)
  expect(subscriptions[time.subscription].status).toBe(BillingStatus.Trialing)
})

Deno.test("the operator gives Pro free to a group after its subscription ended, until a later date", () => {
  const { operator, subscriptions } = fakeDemoData(1, NOW)
  const gift = operator.actions.find((action) => action.kind === `plan-given`)
  if (gift?.kind !== `plan-given`) throw new Error(`the demo data has no gift`)
  const ended = subscriptions[gift.subscription]
  expect(ended.status).toBe(BillingStatus.Canceled)
  expect(gift.ago).toBeGreaterThan(0)
  expect(gift.ago).toBeLessThan(-ended.periodEndIn)
  expect(gift.endsIn).toBeGreaterThan(0)
})

Deno.test("the newsletter grows over months and has three sent issues", () => {
  const { subscribers, issues } = fakeDemoData(1, NOW)
  expect(issues.map((issue) => issue.subject)).toHaveLength(3)
  const joined = (from: number, to: number) =>
    subscribers.filter((s) => s.ago >= from * DAY && s.ago < to * DAY).length
  // More people joined in the last month than in the month two months before.
  expect(joined(0, 30)).toBeGreaterThan(joined(60, 90) * 1.5)
})

/** Nobody is in a group twice, the owner is not also a member, and note tags are the group's. */
function expectWellFormed(groups: FakeGroup[]): void {
  for (const group of groups) {
    const ids = [group.owner, ...group.members.map((m) => m.member)]
    expect(new Set(ids).size).toBe(ids.length)
    const names = new Set(group.tags.map((tag) => tag.name))
    for (const note of group.notes) for (const tag of note.tags) expect(names.has(tag)).toBe(true)
    // Nothing happens before the group exists, and nobody writes before they joined.
    const joined = new Map(group.members.map((m) => [m.member, m.joinedAgo]))
    joined.set(group.owner, group.createdAgo)
    for (const note of group.notes) {
      expect(note.createdAgo).toBeLessThanOrEqual(joined.get(note.author)!)
      if (note.edit) expect(note.edit.ago).toBeLessThan(note.createdAgo)
    }
    for (const member of group.members) {
      expect(member.joinedAgo).toBeLessThanOrEqual(group.createdAgo)
    }
  }
}

Deno.test("the demo's population groups hold fake people only", () => {
  for (const seed of [1, 20261019, 99]) {
    const { groups } = fakeDemoData(seed, NOW)
    const people = groups.flatMap((group) => [group.owner, ...group.members.map((m) => m.member)])
    expect(people.every((person) => typeof person === "number")).toBe(true)
    expectWellFormed(groups)
  }
})

Deno.test("a new account owns one sample group and is an editor and a viewer in two more", () => {
  for (const seed of [1, 20261019, 99]) {
    const groups = fakeWorkspace(seed, NOW)
    const roles = groups.flatMap((group) =>
      group.members.filter((m) => m.member === "you").map((m) => m.role)
    )
    expect(groups.filter((group) => group.owner === "you")).toHaveLength(1)
    expect(roles.sort()).toEqual([GroupRole.VIEWER, GroupRole.EDITOR])
    // A busy first screen: every sample group has notes, tags and made-up members.
    for (const group of groups) {
      expect(group.notes.length).toBeGreaterThan(0)
      expect(group.tags.length).toBeGreaterThan(0)
      expect(group.members.filter((m) => m.member !== "you").length).toBeGreaterThan(0)
    }
    expectWellFormed(groups)
  }
})

Deno.test("a new account's sample notes are written over days, by several people in the households it joined", () => {
  for (const seed of [1, 20261019, 99]) {
    const groups = fakeWorkspace(seed, NOW)
    for (const group of groups) {
      const authors = new Set(group.notes.map((note) => note.author))
      // Its own household is a couple, and the account writes nothing: the partner writes them.
      expect(authors.size).toBeGreaterThanOrEqual(group.owner === `you` ? 1 : 2)
      expect(authors.has(`you`)).toBe(false)
      const times = group.notes.map((note) => note.createdAgo)
      expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(DAY)
    }
    // Every note body reads as its own: no body, and no line of one, repeats.
    const lines = groups.flatMap((group) =>
      group.notes.flatMap((note) => note.body.split(`\n`).filter(Boolean))
    )
    expect(new Set(lines).size).toBe(lines.length)
  }
})

Deno.test("a new account's sample groups it joined have notes by two people or more on every seed", () => {
  for (let seed = 1; seed <= 300; seed++) {
    for (const group of fakeWorkspace(seed).filter((group) => group.owner !== `you`)) {
      expect({ seed, group: group.name, many: new Set(group.notes.map((n) => n.author)).size > 1 })
        .toEqual({ seed, group: group.name, many: true })
    }
  }
})

Deno.test("a new account's own household is the account and one partner, an admin who writes its notes", () => {
  for (let seed = 1; seed <= 300; seed++) {
    const own = fakeWorkspace(seed).find((group) => group.owner === `you`)!
    const [partner] = own.members
    expect({ seed, members: own.members.length, role: partner.role }).toEqual({
      seed,
      members: 1,
      role: GroupRole.ADMIN,
    })
    expect(new Set(own.notes.map((note) => note.author))).toEqual(new Set([partner.member]))
  }
})

Deno.test("a visitor's sample groups on another day's population are written only by members with an account who may write", () => {
  for (let today = 1; today <= 300; today++) {
    // The population holds today's fake people; the visitor's job draws tomorrow's sample groups.
    const accounts = new Set(fakePeople(today).map((person) => person.email))
    const people = fakePeople(today + 1)
    const hasAccount = (member: FakeMember) =>
      member === `you` || accounts.has(people[member].email)
    for (const group of fakeWorkspace(today + 1, NOW)) {
      const content = withStandIns(group, hasAccount)
      if (content === null) continue
      const roleOf = (member: FakeMember) =>
        member === group.owner
          ? GroupRole.OWNER
          : group.members.find((m) => m.member === member)!.role
      const writers = [
        ...content.entries.map((entry) => entry.author),
        ...content.transfers.map((transfer) => transfer.author),
        ...content.budgets.map((budget) => budget.author),
        ...content.goals.map((goal) => goal.author),
        ...content.recurring.map((rule) => rule.author),
        ...content.tags.map((tag) => tag.author),
        ...content.notes.flatMap((note) => [note.author, ...(note.edit ? [note.edit.by] : [])]),
      ]
      for (const writer of writers) {
        expect(writer).not.toBe(`you`)
        expect(hasAccount(writer)).toBe(true)
        expect(roleOf(writer)).toBeGreaterThanOrEqual(GroupRole.EDITOR)
      }
      for (const { author } of content.invitations) {
        expect(author).not.toBe(`you`)
        expect(hasAccount(author)).toBe(true)
        expect(roleOf(author)).toBeGreaterThanOrEqual(GroupRole.ADMIN)
      }
      expect(content.tags.length).toBe(group.tags.length)
      expect(content.notes.length).toBe(group.notes.length)
      expect(content.entries.length).toBe(group.entries.length)
      expect(content.transfers.length).toBe(group.transfers.length)
    }
  }
})

Deno.test("sample groups whose members all have accounts keep every author as drawn", () => {
  for (let seed = 1; seed <= 300; seed++) {
    for (const group of fakeWorkspace(seed, NOW)) {
      expect(withStandIns(group, () => true)).toEqual(group)
    }
  }
})

/** Every group of the population and of a visitor's sample groups, on each of `seeds`, at `now`. */
function everyGroup(seeds: readonly number[] = [1, 7, 42, 20261020], now = NOW): FakeGroup[] {
  return seeds.flatMap((seed) => [
    ...fakeDemoData(seed, now).groups,
    ...fakeWorkspace(seed, now),
  ])
}

Deno.test("a household older than three months has 10 to 25 entries in each earlier month and entries in each of its three currencies", () => {
  const old = everyGroup().filter((group) =>
    Math.min(...group.accounts.map((account) => account.createdAgo)) > ENTRY_MONTHS * ENTRY_MONTH
  )
  expect(old.length).toBeGreaterThan(10)
  for (const group of old) {
    const perMonth = Array.from({ length: ENTRY_MONTHS }, () => 0)
    for (const entry of group.entries) perMonth[monthsBack(group.timeZone, entry.ago)]++
    // The current month is still filling up.
    for (const count of perMonth.slice(1)) {
      expect(count).toBeGreaterThanOrEqual(10)
      expect(count).toBeLessThanOrEqual(25)
    }
    const perCurrency = new Map<string, number>()
    for (const entry of group.entries) {
      const currency = group.accounts[entry.account].currency
      perCurrency.set(currency, (perCurrency.get(currency) ?? 0) + 1)
    }
    expect([...perCurrency.keys()].sort()).toEqual([`EUR`, `USD`, `VND`])
  }
})

Deno.test("every demo entry is a whole positive amount, after its account was made and its author joined, in a live category of its kind", () => {
  const categories = new Map(
    DEMO_CATEGORIES.flatMap((category) => [category, ...(category.children ?? [])])
      .map((category) => [category.name, category]),
  )
  const parents = new Set(
    DEMO_CATEGORIES.filter((category) => category.children).map((c) => c.name),
  )
  for (const group of everyGroup()) {
    const joined = new Map(group.members.map((m) => [m.member, m.joinedAgo]))
    joined.set(group.owner, group.createdAgo)
    for (const entry of group.entries) {
      const account = group.accounts[entry.account]
      expect(entry.ago).toBeGreaterThan(0)
      expect(entry.ago).toBeLessThan(account.createdAgo)
      expect(monthsBack(group.timeZone, entry.ago)).toBeLessThan(ENTRY_MONTHS)
      expect(Number.isInteger(entry.amount)).toBe(true)
      expect(entry.amount).toBeGreaterThan(0)
      const category = categories.get(entry.category)!
      expect(Number(category.kind)).toBe(Number(entry.kind))
      expect(category.archived ?? false).toBe(false)
      expect(parents.has(entry.category)).toBe(false)
      expect(entry.author).not.toBe(`you`)
      expect(joined.get(entry.author)!).toBeGreaterThan(entry.ago)
    }
    const times = group.entries.map((entry) => entry.ago)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  }
})

Deno.test("a household younger than three months has entries only from its accounts' creation on", () => {
  const young = everyGroup().filter((group) => group.accounts[0].createdAgo < ENTRY_MONTH)
  expect(young.length).toBeGreaterThan(10)
  expect(young.some((group) => group.entries.length > 0)).toBe(true)
  for (const group of young) {
    for (const entry of group.entries) {
      expect(entry.ago).toBeLessThan(group.accounts[entry.account].createdAgo)
    }
  }
})

Deno.test("no demo account's balance ever drops below zero, on a hundred nights' seeds", () => {
  expect(DEMO_ACCOUNTS.map((account) => account.currency)).toEqual([`EUR`, `USD`, `VND`])
  const groups = [
    ...everyGroup(Array.from({ length: 100 }, (_, i) => i + 1)),
    // The entries the budgets add at the turn of a month count too.
    ...BUDGET_NOWS.flatMap((now) => everyGroup([1, 7, 42], now)),
  ]
  for (const group of groups) {
    const balances = group.accounts.map((account) => account.startingBalance)
    // Entries and transfers in time order; a transfer's sent side leaves first.
    const moves = [
      ...group.entries.map((entry) => ({
        ago: entry.ago,
        sides: [{
          account: entry.account,
          amount: entry.kind === TransactionKind.INCOME ? entry.amount : -entry.amount,
        }],
      })),
      ...group.transfers.map((transfer) => ({
        ago: transfer.ago,
        sides: [
          { account: transfer.from, amount: -transfer.sentAmount },
          { account: transfer.to, amount: transfer.receivedAmount },
        ],
      })),
    ].sort((a, b) => b.ago - a.ago)
    for (const { sides } of moves) {
      for (const { account, amount } of sides) {
        balances[account] += amount
        expect(balances[account]).toBeGreaterThanOrEqual(0)
      }
    }
  }
})

Deno.test("every demo transfer moves a whole positive amount between two of the household's accounts in different currencies, after both were made and its author joined", () => {
  for (const group of everyGroup()) {
    const joined = new Map(group.members.map((m) => [m.member, m.joinedAgo]))
    joined.set(group.owner, group.createdAgo)
    for (const transfer of group.transfers) {
      const [from, to] = [group.accounts[transfer.from], group.accounts[transfer.to]]
      expect(from.currency).not.toBe(to.currency)
      expect(transfer.ago).toBeGreaterThan(0)
      expect(transfer.ago).toBeLessThan(from.createdAgo)
      expect(transfer.ago).toBeLessThan(to.createdAgo)
      expect(monthsBack(group.timeZone, transfer.ago)).toBeLessThan(ENTRY_MONTHS)
      for (const amount of [transfer.sentAmount, transfer.receivedAmount]) {
        expect(Number.isInteger(amount)).toBe(true)
        expect(amount).toBeGreaterThan(0)
      }
      expect(transfer.author).not.toBe(`you`)
      expect(joined.get(transfer.author)!).toBeGreaterThan(transfer.ago)
    }
    const times = group.transfers.map((transfer) => transfer.ago)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  }
})

Deno.test("a household older than three months tops up its dollar card after its income and then draws dong cash from it, in each month", () => {
  const old = everyGroup().filter((group) =>
    Math.min(...group.accounts.map((account) => account.createdAgo)) > ENTRY_MONTHS * ENTRY_MONTH
  )
  expect(old.length).toBeGreaterThan(10)
  for (const group of old) {
    const back = (ago: number) => monthsBack(group.timeZone, ago)
    // The current month's withdrawals may still be to come.
    for (let month = 1; month < ENTRY_MONTHS; month++) {
      const routes = group.transfers
        .filter((transfer) => back(transfer.ago) === month)
        .map((transfer) => `${transfer.from}>${transfer.to}`)
      // Oldest first, so the top-up comes before the withdrawals it pays for.
      expect(routes[0]).toBe(`0>1`)
      expect(routes.filter((route) => route === `0>1`)).toHaveLength(1)
      expect(routes.filter((route) => route === `1>2`).length).toBeGreaterThanOrEqual(1)
      expect(routes.filter((route) => route === `1>2`).length).toBeLessThanOrEqual(2)
      expect(routes).toHaveLength(routes.filter((r) => r === `0>1` || r === `1>2`).length)
    }
    // Each top-up lands after its month's income, which is dated the 1st.
    for (const topUp of group.transfers.filter((transfer) => transfer.from === 0)) {
      const salary = group.entries.find((entry) =>
        entry.memo === `Monthly salary` && back(entry.ago) === back(topUp.ago)
      )!
      expect(topUp.ago).toBeLessThan(salary.ago)
    }
  }
})

Deno.test("a household younger than a month has transfers only from both accounts' creation on", () => {
  const young = everyGroup().filter((group) => group.accounts[0].createdAgo < ENTRY_MONTH)
  expect(young.length).toBeGreaterThan(10)
  expect(young.some((group) => group.transfers.length > 0)).toBe(true)
  for (const group of young) {
    for (const transfer of group.transfers) {
      expect(transfer.ago).toBeLessThan(group.accounts[transfer.from].createdAgo)
      expect(transfer.ago).toBeLessThan(group.accounts[transfer.to].createdAgo)
    }
  }
})

Deno.test("the demo's exchange rates fill the working days before now and skip the weekend", () => {
  // From a Tuesday, the 70 working days before it run back to the Tuesday fourteen weeks earlier.
  const rates = fakeRates(NOW)
  const days = [...new Set(rates.map((rate) => rate.date))]
  expect(days.slice(0, 5)).toEqual([
    `2026-10-19`,
    `2026-10-16`,
    `2026-10-15`,
    `2026-10-14`,
    `2026-10-13`,
  ])
  expect(days.at(-1)).toBe(`2026-07-14`)
  expect(days).toHaveLength(FAKE_RATE_DAYS)
  expect(rates.filter((rate) => rate.date === `2026-10-19`)).toEqual([
    { base: `EUR`, quote: `GBP`, rate: `0.8338`, date: `2026-10-19`, source: `demo` },
    { base: `EUR`, quote: `JPY`, rate: `175.68`, date: `2026-10-19`, source: `demo` },
    { base: `EUR`, quote: `USD`, rate: `1.1172`, date: `2026-10-19`, source: `demo` },
    // The blend's, only for what the ECB lacks: its own USD row is left out.
    { base: `EUR`, quote: `AED`, rate: `4.1021`, date: `2026-10-19`, source: `demo` },
    { base: `EUR`, quote: `UAH`, rate: `50.769`, date: `2026-10-19`, source: `demo` },
    { base: `EUR`, quote: `VND`, rate: `28831`, date: `2026-10-19`, source: `demo` },
  ])
})

/**
 * Moments the budget tests run at: mid-month, twenty minutes into the 1st in each demo zone (the
 * nightly reseed can run then), and the last day of a month.
 */
const BUDGET_NOWS: readonly Date[] = [
  NOW,
  ...DEMO_TIME_ZONES.map((zone) => zonedDateTime(`2026-11-01`, `00:20`, zone)),
  new Date(`2026-11-30T18:00:00Z`),
]

/** Whether `ago` minutes before `now` is in `now`'s calendar month, in `timeZone`. */
function inMonthOf(now: Date, timeZone: string, ago: number): boolean {
  const date = isoDateInTz(new Date(now.getTime() - ago * 60_000), timeZone)
  return date.slice(0, 7) === isoDateInTz(now, timeZone).slice(0, 7)
}

/** What an entry adds to its categories: each part by its own category, else the whole amount. */
function countedParts(entry: FakeGroup["entries"][number]) {
  return entry.parts ?? [{ category: entry.category, amount: entry.amount }]
}

/**
 * A rate lookup over the demo's own rates ({@link fakeRates}), as the rate repository answers it:
 * the euro leg of the day or the latest earlier one, else none.
 */
function demoRates(now: Date): EntryRateLookup {
  const rates = fakeRates(now)
  return (base, quote, date) => {
    const code = base === `EUR` ? quote : base
    const found = rates
      .filter((rate) => rate.quote === code && rate.date <= date)
      .sort((a, b) => b.date.localeCompare(a.date))[0]
    return Promise.resolve(found ?? null)
  }
}

/**
 * What `group` spends on each limit's category this month at `now`, in the limit's currency, as the
 * budgets screen computes it: through the ledger at the demo's rates, each part by its category.
 */
async function spendingOf(group: FakeGroup, now: Date): Promise<Map<string, number>> {
  const thisMonth = group.entries.filter((entry) => inMonthOf(now, group.timeZone, entry.ago))
  const ledgerCategories = DEMO_CATEGORIES.flatMap((category) => [
    { id: category.name, kind: category.kind, parentId: null },
    ...(category.children ?? []).map((child) => ({
      id: child.name,
      kind: child.kind,
      parentId: category.name,
    })),
  ])
  const spending = new Map<string, number>()
  for (const budget of group.budgets) {
    const ledger = await summarizeLedger(
      thisMonth.flatMap((entry) =>
        countedParts(entry).map((part) => ({
          categoryId: part.category,
          currency: group.accounts[entry.account].currency,
          date: isoDateInTz(new Date(now.getTime() - entry.ago * 60_000), group.timeZone),
          amount: entry.kind === TransactionKind.INCOME ? part.amount : -part.amount,
        }))
      ),
      ledgerCategories,
      { currency: budget.currency, from: ``, to: `` },
      demoRates(now),
    )
    const spent = ledger.categories.find((row) => row.categoryId === budget.category)
    spending.set(budget.category, spent?.spending ?? 0)
  }
  return spending
}

/** Each limit's band in `group` at `now`, as the budgets screen computes it ({@link spendingOf}). */
async function bandsOf(group: FakeGroup, now: Date): Promise<Map<string, BudgetBand>> {
  const spending = await spendingOf(group, now)
  return new Map(group.budgets.map((budget) => [
    budget.category,
    budgetBand(spending.get(budget.category)!, budget.amount).band,
  ]))
}

Deno.test("only the Lisbon family budgets by envelopes, with one move from Food to Housing in euros, in the population and a visitor's sample groups", () => {
  for (const seed of [1, 7, 42]) {
    for (const groups of [fakeDemoData(seed, NOW).groups, fakeWorkspace(seed, NOW)]) {
      const lisbon = groups.filter((group) => group.name === `Family in Lisbon`)
      expect(lisbon).toHaveLength(1)
      for (const group of groups) {
        if (group.name === `Family in Lisbon`) {
          expect(group.method).toBe(BudgetMethod.ENVELOPES)
          expect(group.moves.map(({ author: _, ...move }) => move)).toEqual([
            { from: `Food`, to: `Housing`, amount: DEMO_MOVE.amount, currency: `EUR` },
          ])
        } else {
          expect(group.method).toBe(BudgetMethod.LIMITS)
          expect(group.moves).toEqual([])
        }
      }
    }
  }
  // The visitor edits the Lisbon family's budgets: they can move money but not switch the method.
  const visitor = fakeWorkspace(1, NOW).find((group) => group.name === `Family in Lisbon`)!
  expect(visitor.members.find((m) => m.member === `you`)?.role).toBe(GroupRole.EDITOR)
})

/**
 * Each envelope of `group` this month at `now`, by category name, as the budgets screen computes
 * it: the month's ledger and assignments in euros at the demo's rates, the run starting this month.
 */
async function envelopesOf(group: FakeGroup, now: Date): Promise<Map<string, BudgetEnvelope>> {
  const thisMonth = group.entries.filter((entry) => inMonthOf(now, group.timeZone, entry.ago))
  const today = isoDateInTz(now, group.timeZone)
  const month = today.slice(0, 7)
  const categories = DEMO_CATEGORIES.flatMap((category) => [
    { id: category.name, kind: category.kind, parentId: null, archived: !!category.archived },
    ...(category.children ?? []).map((child) => ({
      id: child.name,
      kind: child.kind,
      parentId: category.name,
      archived: !!child.archived,
    })),
  ])
  const rates = demoRates(now)
  const ledger = await summarizeLedger(
    thisMonth.flatMap((entry) =>
      countedParts(entry).map((part) => ({
        categoryId: part.category,
        currency: group.accounts[entry.account].currency,
        date: isoDateInTz(new Date(now.getTime() - entry.ago * 60_000), group.timeZone),
        amount: entry.kind === TransactionKind.INCOME ? part.amount : -part.amount,
      }))
    ),
    categories,
    { currency: `EUR`, from: ``, to: `` },
    rates,
  )
  const { envelopes } = await envelopeMonth({
    baseCurrency: `EUR`,
    categories: categories.filter((category) => category.kind === CategoryKind.EXPENSE),
    months: [{ month, ledger, rateDate: today }],
    assignments: group.budgets.map(({ category, amount, currency }) => ({
      month,
      categoryId: category,
      amount,
      currency,
    })),
    moves: group.moves.flatMap(({ from, to, amount, currency }) => [
      { month, categoryId: from, currency, movedIn: 0, movedOut: amount },
      { month, categoryId: to, currency, movedIn: amount, movedOut: 0 },
    ]),
  }, rates)
  return envelopes
}

Deno.test("the Lisbon family's move leaves exactly one envelope overspent, Eating out, at any moment of the month", async () => {
  for (const now of BUDGET_NOWS) {
    const lisbon = everyGroup([1, 7, 42], now).filter((group) => group.name === `Family in Lisbon`)
    expect(lisbon).toHaveLength(6)
    for (const group of lisbon) {
      const envelopes = await envelopesOf(group, now)
      const overspent = [...envelopes].filter(([, envelope]) => envelope.available! < 0)
      expect(overspent.map(([name]) => name)).toEqual([DEMO_OVER.category])
      expect(envelopes.get(DEMO_MOVE.to)?.movedIn).toBe(DEMO_MOVE.amount)
      expect(envelopes.get(DEMO_MOVE.from)?.movedOut).toBe(DEMO_MOVE.amount)
      // Each assignment is a whole euro or dollar.
      for (const budget of group.budgets) {
        expect(budget.amount % 100).toBe(0)
        expect(budget.amount).toBeGreaterThan(0)
      }
    }
  }
})

Deno.test("every demo household on limits has one limit near, one over and the rest green this month, at any moment of the month", async () => {
  expect(DEMO_ACCOUNTS[DEMO_NEAR.account].currency).toBe(`EUR`)
  expect(DEMO_ACCOUNTS[DEMO_OVER.account].currency).toBe(`USD`)
  for (const now of BUDGET_NOWS) {
    const onLimits = everyGroup([1, 7, 42], now)
      .filter((group) => group.method === BudgetMethod.LIMITS)
    expect(onLimits.length).toBeGreaterThan(10)
    for (const group of onLimits) {
      const bands = await bandsOf(group, now)
      expect(bands.get(DEMO_NEAR.category)).toBeGreaterThanOrEqual(BudgetBand.YELLOW)
      expect(bands.get(DEMO_NEAR.category)).toBeLessThanOrEqual(BudgetBand.ORANGE)
      expect(bands.get(DEMO_OVER.category)).toBe(BudgetBand.RED)
      const limit = group.budgets.find((budget) => budget.category === DEMO_OVER.category)!.amount
      const share = (await spendingOf(group, now)).get(DEMO_OVER.category)! / limit * 100
      // About 125 %, up to 185.5 % when a small limit is rounded down to whole dollars, never the
      // split bill's part on top (it once reached 1,761 %).
      expect(share).toBeGreaterThanOrEqual(120)
      expect(share).toBeLessThanOrEqual(190)
      const all = [...bands.values()]
      expect(all.filter((band) => band === BudgetBand.RED)).toHaveLength(1)
      expect(all.filter((band) => band === BudgetBand.YELLOW || band === BudgetBand.ORANGE))
        .toHaveLength(1)
      expect(all.filter((band) => band === BudgetBand.GREEN)).toHaveLength(all.length - 2)
      expect(bands.get(`Food`)).toBe(BudgetBand.GREEN)
      // Each limit is a whole euro or dollar, in an expense category the household has.
      for (const budget of group.budgets) {
        expect(budget.amount % 100).toBe(0)
        expect(budget.amount).toBeGreaterThan(0)
      }
    }
  }
})

Deno.test("Food's limit stays green in the most a month can spend on food, at the demo's rates and at a dollar a euro", async () => {
  // A calendar month touches the spending days of at most two entry months.
  const worst = new Map<string, number>()
  for (const plan of ENTRY_PLANS.filter((p) => [`Groceries`, `Eating out`].includes(p.category))) {
    const currency = DEMO_ACCOUNTS[plan.account].currency
    worst.set(currency, (worst.get(currency) ?? 0) + 2 * plan.per[1] * plan.amount[1])
  }
  // The added coffee comes only when Eating out had nothing this month.
  expect(DEMO_OVER.amount[1]).toBeLessThan(worst.get(`USD`)!)
  expect(Object.fromEntries(worst)).toEqual({ EUR: 1_140_00, USD: 192_00, VND: 1_800_000 })
  const rate = await demoRates(NOW)(`USD`, `EUR`, `2026-10-19`)
  const dollars = convertAmount(worst.get(`USD`)!, `USD`, `EUR`, rate)
  if (!dollars.ok) throw new Error(`the demo has no dollar rate`)
  // The ECB quotes no dong, but the demo counts it, at the blend's recorded rate.
  const dong = convertAmount(
    worst.get(`VND`)!,
    `VND`,
    `EUR`,
    await demoRates(NOW)(`VND`, `EUR`, `2026-10-19`),
  )
  if (!dong.ok) throw new Error(`the demo has no dong rate`)
  const atDemoRates = worst.get(`EUR`)! + dollars.value + dong.value
  expect(budgetBand(atDemoRates, FOOD_LIMIT).band).toBe(BudgetBand.GREEN)
  // The comment's margin: a dollar a euro, and the dong at 25,000 a euro.
  const atWorstRates = worst.get(`EUR`)! + worst.get(`USD`)! + worst.get(`VND`)! / 250
  expect(budgetBand(atWorstRates, FOOD_LIMIT).band).toBe(BudgetBand.GREEN)
})

Deno.test("a household with no rent this month gets an electricity bill dated this month, one with rent gets none, and eating out always has spending this month", () => {
  let added = 0
  let kept = 0
  for (const now of BUDGET_NOWS) {
    for (const group of everyGroup([1, 7, 42], now)) {
      const thisMonth = group.entries.filter((entry) => inMonthOf(now, group.timeZone, entry.ago))
      const of = (category: string) =>
        thisMonth.filter((entry) => countedParts(entry).some((part) => part.category === category))
      const bills = group.entries.filter((entry) => entry.memo === DEMO_NEAR.memo)
      const rent = of(DEMO_NEAR.category).filter((entry) => entry.memo !== DEMO_NEAR.memo)
      // At most one bill, this month, only when no rent was paid this month.
      expect(bills.length).toBeLessThanOrEqual(1)
      expect(bills.length).toBe(rent.length === 0 ? 1 : 0)
      if (bills.length) added++
      else kept++
      expect(of(DEMO_OVER.category).length).toBeGreaterThan(0)
      for (const entry of [...bills, ...of(DEMO_OVER.category)]) {
        expect(inMonthOf(now, group.timeZone, entry.ago)).toBe(true)
        expect(entry.ago).toBeGreaterThanOrEqual(0)
        expect(entry.ago).toBeLessThan(group.accounts[entry.account].createdAgo)
      }
    }
  }
  expect(added).toBeGreaterThan(10)
  expect(kept).toBeGreaterThan(10)
})

Deno.test("every demo household repeats its euro rent and a dollar subscription monthly, in live expense categories, by a writer", () => {
  const categories = new Map(
    DEMO_CATEGORIES.flatMap((category) => [category, ...(category.children ?? [])])
      .map((category) => [category.name, category]),
  )
  const groups = everyGroup()
  expect(groups.length).toBeGreaterThan(20)
  for (const group of groups) {
    const [rent, subscription] = group.recurring
    expect(group.recurring).toHaveLength(2)
    expect(group.accounts[rent.account].currency).toBe(`EUR`)
    expect([rent.account, rent.category, rent.memo]).toEqual([0, `Housing`, `Rent`])
    expect(rent.amount % 100).toBe(0)
    expect(rent.amount).toBeGreaterThanOrEqual(1_150_00)
    expect(rent.amount).toBeLessThanOrEqual(1_350_00)
    expect(group.accounts[subscription.account].currency).toBe(`USD`)
    expect(subscription.account).toBe(1)
    expect(subscription.amount % 100).toBe(99)
    expect(subscription.amount).toBeGreaterThanOrEqual(10_99)
    expect(subscription.amount).toBeLessThanOrEqual(15_99)
    for (const rule of group.recurring) {
      expect(rule.kind).toBe(TransactionKind.EXPENSE)
      const category = categories.get(rule.category)!
      expect(category.kind).toBe(CategoryKind.EXPENSE)
      expect(category.archived ?? false).toBe(false)
      expect(rule.day).toBeGreaterThanOrEqual(1)
      expect(rule.day).toBeLessThanOrEqual(28)
      expect(rule.author).not.toBe(`you`)
      expect(rule.author).toBe(group.accounts[rule.account].author)
    }
  }
})

Deno.test("a repeating entry starts three months back, or on its account's creation day when the account is younger", () => {
  let young = 0
  let old = 0
  for (const group of everyGroup()) {
    for (const rule of group.recurring) {
      const created = group.accounts[rule.account].createdAgo
      expect(rule.startAgo).toBeGreaterThanOrEqual(0)
      expect(rule.startAgo).toBeLessThanOrEqual(created)
      if (created < ENTRY_MONTHS * ENTRY_MONTH) {
        young++
        expect(rule.startAgo).toBe(created)
      } else {
        old++
        expect(rule.startAgo).toBe(ENTRY_MONTHS * ENTRY_MONTH)
      }
    }
  }
  expect(young).toBeGreaterThan(10)
  expect(old).toBeGreaterThan(10)
})

Deno.test("a household's repeating rent is its latest rent entry, or a drawn one when it paid none", () => {
  let paid = 0
  let unpaid = 0
  for (const group of everyGroup()) {
    const rents = group.entries.filter((entry) => entry.memo === `Rent`)
    if (rents.length > 0) {
      paid++
      expect(group.recurring[0].amount).toBe(rents[rents.length - 1].amount)
    } else unpaid++
  }
  expect(paid).toBeGreaterThan(10)
  expect(unpaid).toBeGreaterThan(0)
})

Deno.test("the same seed gives the same repeating entries, and another seed others", () => {
  const rulesOf = (seed: number) => everyGroup([seed]).map((group) => group.recurring)
  expect(rulesOf(7)).toEqual(rulesOf(7))
  expect(rulesOf(7)).not.toEqual(rulesOf(8))
})

Deno.test("the demo's exchange rates are labelled as the demo's, never as the ECB's", () => {
  expect(new Set(fakeRates(NOW).map((rate) => rate.source))).toEqual(new Set([`demo`]))
})

Deno.test("every demo household has two or three savings goals: one nearly reached, one with a future target date, one in a second currency, by a writer", () => {
  const groups = everyGroup()
  expect(groups.length).toBeGreaterThan(20)
  for (const group of groups) {
    expect(group.goals.length).toBeGreaterThanOrEqual(2)
    expect(group.goals.length).toBeLessThanOrEqual(3)
    for (const goal of group.goals) {
      expect(Number.isSafeInteger(goal.targetAmount)).toBe(true)
      expect(Number.isSafeInteger(goal.savedAmount)).toBe(true)
      expect(goal.targetAmount).toBeGreaterThan(0)
      expect(goal.savedAmount).toBeGreaterThanOrEqual(0)
      expect(goal.name.length).toBeGreaterThan(0)
      expect(goal.name.length).toBeLessThanOrEqual(80)
    }
    expect(
      group.goals.some((goal) =>
        goal.savedAmount < goal.targetAmount && goal.savedAmount >= goal.targetAmount * 0.8
      ),
    ).toBe(true)
    const today = isoDateInTz(NOW, group.timeZone)
    expect(group.goals.some((goal) => goal.targetDate !== null && goal.targetDate > today))
      .toBe(true)
    expect(group.goals.some((goal) => goal.currency !== `EUR`)).toBe(true)
    const writers = [group.owner, ...group.members.map((m) => m.member)]
    for (const { author } of group.goals) expect(writers).toContain(author)
  }
})

Deno.test("a goal's target date follows the seed day, so the demo never shows a past one", () => {
  const later = new Date(NOW.getTime() + 40 * 86_400_000)
  for (const [now, groups] of [[NOW, everyGroup()], [later, everyGroup([1], later)]] as const) {
    for (const group of groups) {
      const today = isoDateInTz(now, group.timeZone)
      for (const goal of group.goals) {
        if (goal.targetDate !== null) expect(goal.targetDate > today).toBe(true)
      }
    }
  }
  expect(everyGroup([1], later)[0].goals).not.toEqual(everyGroup([1])[0].goals)
})

/** The entries of `group` that are split in parts. */
function splitsOf(group: FakeGroup) {
  return group.entries.filter((entry) => entry.parts !== undefined)
}

Deno.test("a household with a euro Groceries entry holds one split of its newest, a Supermarket bill in Groceries and Eating out, and one without holds none, in the population and a visitor's sample groups", () => {
  let withBill = 0
  for (const now of BUDGET_NOWS) {
    const samples = [1, 2, 3, 7, 42, 100].flatMap((seed) => fakeWorkspace(seed, now))
    for (const group of [...everyGroup([1, 7, 42], now), ...samples]) {
      const splits = splitsOf(group)
      const bills = group.entries.filter((entry) =>
        entry.account === 0 && entry.category === `Groceries`
      )
      expect(splits.length).toBe(bills.length > 0 ? 1 : 0)
      if (splits.length === 0) continue
      withBill++
      const [split] = splits
      expect(split.ago).toBe(Math.min(...bills.map((entry) => entry.ago)))
      expect(split.account).toBe(0)
      expect(split.category).toBe(`Groceries`)
      expect(split.memo).toBe(`Supermarket`)
      expect(split.parts!.map((part) => part.category)).toEqual([`Groceries`, `Eating out`])
      for (const part of split.parts!) expect(part.amount).toBeGreaterThan(0)
      expect(split.parts!.reduce((sum, part) => sum + part.amount, 0)).toBe(split.amount)
    }
  }
  expect(withBill).toBeGreaterThan(10)
})

Deno.test("a visitor's own household holds a split on every seed and moment", () => {
  for (const now of BUDGET_NOWS) {
    for (const seed of [1, 2, 3, 7, 42, 100]) {
      const own = fakeWorkspace(seed, now).filter((group) => group.owner === `you`)
      expect(own.map((group) => group.name)).toEqual([`Home in Hanoi`])
      expect(splitsOf(own[0]).length).toBe(1)
    }
  }
})

Deno.test("each household older than three months holds a split bill", () => {
  const old = everyGroup().filter((group) =>
    Math.min(...group.accounts.map((account) => account.createdAgo)) > ENTRY_MONTHS * ENTRY_MONTH
  )
  expect(old.length).toBeGreaterThan(10)
  for (const group of old) expect(splitsOf(group).length).toBe(1)
})

/** The calendar days a guest may open the demo on that a month's edges can get wrong. */
const GUEST_DAYS = [
  `2026-12-01`,
  `2026-12-02`,
  `2026-12-15`,
  `2026-12-28`,
  `2026-12-31`,
  `2027-02-28`,
]

/**
 * A visitor's sample households at the start, just after it and near the end of each of
 * {@link GUEST_DAYS}, in each household's own zone: Hanoi and Lisbon from UTC on, New York
 * behind it.
 */
function guestMoments(days: readonly string[] = GUEST_DAYS) {
  const zones = fakeWorkspace(1, NOW).map((group) => group.timeZone)
  return zones.flatMap((zone, index) =>
    days.flatMap((day) =>
      [`00:00`, `00:20`, `23:50`].flatMap((time) => {
        const now = zonedDateTime(day, time, zone)
        const dateOf = (ago: number) => isoDateInTz(new Date(now.getTime() - ago * 60_000), zone)
        return [1, 2, 3, 7, 42].map((seed) => {
          const group = fakeWorkspace(seed, now)[index]
          return { at: `${group.name}, ${day} ${time}, seed ${seed}`, now, group, dateOf }
        })
      })
    )
  )
}

/** The income and spending in euros of the entries `counted` picks by date, at the latest rates. */
function totalsOf(
  { now, group, dateOf }: ReturnType<typeof guestMoments>[number],
  counted: (date: string) => boolean,
) {
  // Newest first, so the first row of a currency is its latest rate.
  const rates = fakeRates(now)
  const total = { [TransactionKind.INCOME]: 0, [TransactionKind.EXPENSE]: 0 }
  const incomes = new Set<string>()
  for (const entry of group.entries) {
    if (!counted(dateOf(entry.ago))) continue
    const { currency } = group.accounts[entry.account]
    const euros = currency === `EUR`
      ? entry.amount / 100
      : entry.amount / 10 ** (currency === `VND` ? 0 : 2) /
        Number(rates.find((rate) => rate.quote === currency)!.rate)
    total[entry.kind as keyof typeof total] += euros
    if (entry.kind === TransactionKind.INCOME) incomes.add(currency)
  }
  const ahead = total[TransactionKind.INCOME] > total[TransactionKind.EXPENSE]
  return { incomes: [...incomes].sort(), ahead }
}

Deno.test("a visitor's households have this month's income, above its spending, on any day", () => {
  for (const moment of guestMoments()) {
    const { at, dateOf } = moment
    const month = dateOf(0).slice(0, 7)
    expect({ at, ...totalsOf(moment, (date) => date.startsWith(month)) })
      .toEqual({ at, incomes: [`EUR`, `VND`], ahead: true })
  }
})

/** Days whose last 30 days can miss a month's 1st, and the days around the second payday. */
const RANGE_DAYS = [
  `2026-12-31`,
  `2027-01-31`,
  `2027-02-28`,
  `2027-03-01`,
  `2027-03-31`,
  `2027-04-14`,
  `2027-04-15`,
  `2027-04-16`,
  `2028-02-29`,
]

Deno.test("a visitor's households have income, above their spending, in the last 30 days", () => {
  for (const moment of guestMoments(RANGE_DAYS)) {
    const { at, dateOf } = moment
    // The Overview's default range: today and the 29 days before it.
    const from = new Date(Date.parse(dateOf(0)) - 29 * 86_400_000).toISOString().slice(0, 10)
    const { incomes, ahead } = totalsOf(moment, (date) => date >= from)
    expect({ at, income: incomes.length > 0, ahead }).toEqual({ at, income: true, ahead: true })
  }
})

Deno.test("each month a visitor's households show has its salary, dong income and rent on the 1st", () => {
  for (const { at, group, dateOf } of guestMoments()) {
    const months = new Set(group.entries.map((entry) => dateOf(entry.ago).slice(0, 7)))
    expect({ at, months: months.size }).toEqual({ at, months: ENTRY_MONTHS })
    for (const month of months) {
      const onFirst = group.entries
        .filter((entry) => dateOf(entry.ago) === `${month}-01`)
        .filter((entry) => entry.kind === TransactionKind.INCOME || entry.memo === `Rent`)
        .map((entry) => entry.memo)
      expect({ at, month, onFirst: onFirst.sort() }).toEqual({
        at,
        month,
        onFirst: [`English lessons, paid in cash`, `Monthly salary`, `Rent`],
      })
    }
    expect(group.recurring[0]).toMatchObject({ memo: `Rent`, day: 1 })
  }
})

Deno.test("a visitor's households date nothing after now and hold only currencies with a demo rate", () => {
  for (const { at, now, group } of guestMoments()) {
    const rows = [...group.entries, ...group.transfers].map((row) => row.ago)
    const starts = group.recurring.map((rule) => rule.startAgo)
    expect({ at, future: [...rows, ...starts].filter((ago) => ago < 0) })
      .toEqual({ at, future: [] })
    const rated = new Set([`EUR`, ...fakeRates(now).map((rate) => rate.quote)])
    expect({ at, unrated: group.accounts.map((a) => a.currency).filter((c) => !rated.has(c)) })
      .toEqual({ at, unrated: [] })
  }
})

Deno.test("every entry a visitor's households show has a rate on or before its day", () => {
  for (const { at, now, group } of guestMoments()) {
    // The oldest day the demo's rates reach: an entry before it is left out of the totals.
    const firstRate = fakeRates(now).map((rate) => rate.date).sort()[0]
    const early = group.entries
      .filter((entry) => group.accounts[entry.account].currency !== `EUR`)
      .map((entry) => isoDateInTz(new Date(now.getTime() - entry.ago * 60_000), group.timeZone))
      .filter((date) => date < firstRate)
    expect({ at, early }).toEqual({ at, early: [] })
  }
})

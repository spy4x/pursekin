/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Counter, entryLabel, skipMatchesEntry, transferMatcher } from "./statement-matching.ts"

Deno.test("entryLabel collapses whitespace, falls back to category name, and truncates to 40 code points", () => {
  expect(entryLabel(`  Morning\n\t  coffee  `, `Food`)).toBe(`Morning coffee`)
  expect(entryLabel(`   `, `  Fresh\n  Groceries  `)).toBe(`Fresh Groceries`)
  expect(entryLabel(``, `Groceries`)).toBe(`Groceries`)

  const exact40 = `a`.repeat(40)
  expect(entryLabel(exact40, `Food`)).toBe(exact40)

  const long = `b`.repeat(45)
  const truncated = entryLabel(long, `Food`)
  expect(truncated).toBe(`${`b`.repeat(39)}…`)
  expect(Array.from(truncated)).toHaveLength(40)

  // Trim trailing space before appending the ellipsis.
  expect(entryLabel(`${`c`.repeat(38)} word`, `Food`)).toBe(`${`c`.repeat(38)}…`)

  // Surrogate pair (UTF-16 length 2) counts as one code point, never split in half.
  const emoji = `😀`.repeat(41)
  const emojiTruncated = entryLabel(emoji, `Food`)
  expect(emojiTruncated).toBe(`${`😀`.repeat(39)}…`)
  expect(Array.from(emojiTruncated)).toHaveLength(40)
})

Deno.test("skipMatchesEntry returns a matchesEntry reason with entry and date values", () => {
  expect(skipMatchesEntry(`Morning coffee`, `2026-01-10`)).toEqual({
    code: `matchesEntry`,
    values: { entry: `Morning coffee`, date: `2026-01-10` },
  })
})

Deno.test("transferMatcher matches nearest item within 3 days, 1-to-1, breaking ties by input order", () => {
  const items = [
    { id: `a`, amount: `-100`, day: 10 },
    { id: `b`, amount: `-100`, day: 12 },
    { id: `c`, amount: `-100`, day: 8 },
  ]
  const take = transferMatcher(items)
  expect(take(`-100`, 10)?.id).toBe(`a`)
  // Distance 2 tie between day 8 (index 2) and day 12 (index 1): index 1 wins first
  expect(take(`-100`, 10)?.id).toBe(`b`)
  expect(take(`-100`, 10)?.id).toBe(`c`)
  expect(take(`-100`, 10)).toBeUndefined()
})

Deno.test("transferMatcher exactDistance matches only items at that day distance", () => {
  const items = [
    { id: `same`, amount: `-100`, day: 10 },
    { id: `near`, amount: `-100`, day: 11 },
    { id: `far`, amount: `-100`, day: 12 },
  ]
  const take = transferMatcher(items)
  expect(take(`-100`, 10, 2)?.id).toBe(`far`)
  expect(take(`-100`, 10, 2)).toBeUndefined()
  expect(take(`-100`, 10, 0)?.id).toBe(`same`)
  expect(take(`-100`, 10, 0)).toBeUndefined()
  expect(take(`-100`, 10, 1)?.id).toBe(`near`)
})

Deno.test("Counter tracks counts per key until exhausted", () => {
  const counter = new Counter()
  counter.add(`k`)
  counter.add(`k`)
  expect(counter.take(`k`)).toBe(true)
  expect(counter.take(`k`)).toBe(true)
  expect(counter.take(`k`)).toBe(false)
  expect(counter.take(`missing`)).toBe(false)
})

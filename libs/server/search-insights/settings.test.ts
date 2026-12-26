import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import { isSearchInsightsOn } from "./settings.ts"

const reader = (values: Record<string, string>) => ({ get: (name: string) => values[name] })

it("isSearchInsightsOn is on only for SEARCH_INSIGHTS=true, and off when unset, empty or anything else", () => {
  expect(isSearchInsightsOn(reader({ SEARCH_INSIGHTS: `true` }))).toBe(true)
  expect(isSearchInsightsOn(reader({ SEARCH_INSIGHTS: ` true ` }))).toBe(true)
  for (const value of [undefined, ``, `false`, `True`, `1`]) {
    const values: Record<string, string> = value === undefined ? {} : { SEARCH_INSIGHTS: value }
    expect({ value, on: isSearchInsightsOn(reader(values)) }).toEqual({ value, on: false })
  }
})

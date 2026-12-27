import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import { fakeDemoData } from "./fake-data.ts"
import { fakePurchases } from "./purchases.ts"

it(`the demo shows no one-time purchase, as only the lifetime plan is sold`, () => {
  expect(fakePurchases(fakeDemoData(7, new Date(`2026-12-07T12:00:00.000Z`)))).toEqual([])
})

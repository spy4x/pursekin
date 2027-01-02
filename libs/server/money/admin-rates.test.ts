/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { readAdminFallbackCap, readAdminRateKeys } from "./admin-rates.ts"

const env = (cap?: string) => ({
  get: (name: string) => name === `RATES_FALLBACK_MONTHLY_CAP` ? cap : undefined,
})

Deno.test("the admin page reads the fallback as off while its cap is empty", () => {
  expect(readAdminFallbackCap(env())).toBeNull()
  expect(readAdminFallbackCap(env(`  `))).toBeNull()
})

Deno.test("the admin page reads the fallback's cap as a whole number, and refuses anything else", () => {
  expect(readAdminFallbackCap(env(`500`))).toBe(500)
  expect(readAdminFallbackCap(env(`0`))).toBe(0)
  expect(() => readAdminFallbackCap(env(`ten`))).toThrow(`RATES_FALLBACK_MONTHLY_CAP`)
  expect(() => readAdminFallbackCap(env(`-1`))).toThrow(`RATES_FALLBACK_MONTHLY_CAP`)
})

Deno.test("the admin page reads which rate source keys compose says are set", () => {
  const keys = (text?: string) =>
    readAdminRateKeys({ get: (name) => name === `RATES_KEYS_SET` ? text : undefined })
  const none = { fallback: false, coins: false, securities: false }
  expect(keys(`known`)).toEqual(none)
  expect(keys(`known,exchangerate`)).toEqual({ ...none, fallback: true })
  expect(keys(`known,coingecko`)).toEqual({ ...none, coins: true })
  expect(keys(`known,twelvedata`)).toEqual({ ...none, securities: true })
  expect(keys(`known,exchangerate,coingecko,twelvedata`)).toEqual({
    fallback: true,
    coins: true,
    securities: true,
  })
  expect(keys(`known,other`)).toEqual(none)
})

Deno.test("the admin page reads the rate keys as unknown unless compose told it", () => {
  for (const text of [undefined, `coingecko`, `knownx,coingecko`, `on`]) {
    expect(readAdminRateKeys({ get: () => text }), text).toBeNull()
  }
})

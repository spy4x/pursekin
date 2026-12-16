import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import { createWeeklyDigestTokens } from "./weekly-digest.ts"
import { billReminderUnsubscribeLink, createBillReminderTokens } from "./bill-reminder-mail.ts"

/** Throwaway secrets for these tests only. */
const SECRET = `reminder-token-test-secret-0123456789abcd` // gitleaks:allow
const OLD_SECRET = `reminder-token-test-old-secret-012345678` // gitleaks:allow

describe(`createBillReminderTokens`, () => {
  it(`verifies its own token back to the user id, the largest one under the length cap`, async () => {
    const tokens = createBillReminderTokens({ secret: SECRET, previousSecrets: [] })
    expect(await tokens.verify(await tokens.sign(42))).toBe(42)
    const largest = await tokens.sign(2_147_483_647)
    expect(largest.length).toBeLessThanOrEqual(BILL_REMINDER_TOKEN_MAX_LENGTH)
    expect(await tokens.verify(largest)).toBe(2_147_483_647)
  })

  it(`still verifies a token signed before a secret rotation`, async () => {
    const before = createBillReminderTokens({ secret: OLD_SECRET, previousSecrets: [] })
    const after = createBillReminderTokens({ secret: SECRET, previousSecrets: [OLD_SECRET] })
    expect(await after.verify(await before.sign(42))).toBe(42)
  })

  it(`refuses a token signed by a secret it does not know`, async () => {
    const other = createBillReminderTokens({ secret: OLD_SECRET, previousSecrets: [] })
    const tokens = createBillReminderTokens({ secret: SECRET, previousSecrets: [] })
    expect(await tokens.verify(await other.sign(42))).toBeNull()
  })

  it(`refuses a weekly digest token signed from the same secret, and the other way round`, async () => {
    const tokens = createBillReminderTokens({ secret: SECRET, previousSecrets: [] })
    const digest = createWeeklyDigestTokens({ secret: SECRET, previousSecrets: [] })
    expect(await tokens.verify(await digest.sign(42))).toBeNull()
    expect(await digest.verify(await tokens.sign(42))).toBeNull()
  })

  it(`refuses a token over the length cap before any crypto work`, async () => {
    const tokens = createBillReminderTokens({ secret: SECRET, previousSecrets: [] })
    const [payload, signature] = (await tokens.sign(42)).split(`.`)
    // A real payload with a long tail on its signature: checked, it would cost an HMAC.
    const oversize = `${payload}.${signature}${`A`.repeat(BILL_REMINDER_TOKEN_MAX_LENGTH)}`
    const subtle = crypto.subtle
    let calls = 0
    const counting = new Proxy(subtle, {
      get(target, key) {
        const value = Reflect.get(target, key)
        return typeof value === `function`
          ? (...args: unknown[]) => {
            calls++
            return value.apply(target, args)
          }
          : value
      },
    })
    Object.defineProperty(crypto, `subtle`, { value: counting, configurable: true })
    try {
      expect(await tokens.verify(oversize)).toBeNull()
      expect(calls).toBe(0)
      // The count is real: a token under the cap does reach the crypto.
      expect(await tokens.verify(`${payload}.${signature}`)).toBe(42)
      expect(calls).toBeGreaterThan(0)
    } finally {
      Object.defineProperty(crypto, `subtle`, { value: subtle, configurable: true })
    }
  })

  it(`refuses a forged, truncated or malformed token`, async () => {
    const tokens = createBillReminderTokens({ secret: SECRET, previousSecrets: [] })
    const token = await tokens.sign(42)
    const otherPayload = (await tokens.sign(43)).split(`.`)[0]
    const signature = token.split(`.`)[1]
    for (const bad of [`${otherPayload}.${signature}`, token.slice(0, -1), ` ${token}`, ``]) {
      expect(await tokens.verify(bad)).toBeNull()
    }
  })
})

describe(`billReminderUnsubscribeLink`, () => {
  it(`points at the API at the app's address, with the token in the query`, () => {
    expect(billReminderUnsubscribeLink(`https://app.example.com`, `7.ab-_`)).toBe(
      `https://app.example.com/api/bill-reminders/unsubscribe?token=7.ab-_`,
    )
  })
})

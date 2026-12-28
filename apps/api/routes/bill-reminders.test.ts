import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { createKvStore, type RateLimitStore } from "@spy4x/platform/rate-limit"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import { createRecipientLimitKey, type SubscribersSetup } from "@server/subscribers/subscribers.ts"
import {
  type BillReminderTokens,
  createBillReminderTokens,
} from "@server/notifications/bill-reminder-mail.ts"
import { createWeeklyDigestTokens } from "@server/notifications/weekly-digest.ts"
import { API_URL, mountRoute, WEB_APP_URL } from "../_testing/mutation-requests.ts"
import { apiError } from "../_testing/api-error.ts"
import { createSubscriberRateLimits } from "../middlewares/subscriber-rate-limits.ts"
import { BILL_REMINDER_LINKS_OFF, createBillReminderRoute } from "./bill-reminders.ts"

/** A throwaway secret for these tests only. */
const SETUP: SubscribersSetup = {
  secret: `reminder-route-test-secret-0123456789abcd`, // gitleaks:allow
  previousSecrets: [],
}

/** A new in-process store each call, standing in for one limiter's share of Valkey. */
function memoryStore(): RateLimitStore {
  const entries = new Map<string, unknown>()
  return createKvStore({
    backend: {
      get: (key) => Promise.resolve(entries.get(key)),
      set: (key, value) => Promise.resolve(void entries.set(key, value)),
      delete: (key) => Promise.resolve(void entries.delete(key)),
    },
  })
}

/** The route over an in-memory set of user ids whose reminder e-mails are on. */
function build(
  { tokens, strictLimit = 1_000 }: { tokens?: BillReminderTokens | null; strictLimit?: number } =
    {},
) {
  const on = new Set([7])
  const route = createBillReminderRoute({
    tokens: tokens === undefined ? createBillReminderTokens(SETUP) : tokens,
    webAppUrl: WEB_APP_URL,
    tokenByIp: createSubscriberRateLimits({
      windowMs: 60_000,
      strictLimit,
      store: memoryStore,
      recipientKey: async (email) => await (await createRecipientLimitKey(SETUP))(email),
    }).tokenByIp,
    turnOff: (userId) => Promise.resolve(void on.delete(userId)),
  })
  return { app: mountRoute(`/bill-reminders`, route, null), on }
}

const sign = (userId: number) => createBillReminderTokens(SETUP).sign(userId)
const url = (token: string) =>
  `${API_URL}/bill-reminders/unsubscribe?${new URLSearchParams({ token })}`
/** A mail client's one-click POST (RFC 8058): no session, no browser header. */
const oneClick = {
  method: `POST`,
  body: `List-Unsubscribe=One-Click`,
  headers: { "content-type": `application/x-www-form-urlencoded` },
}

describe(`bill reminder unsubscribe route`, () => {
  it(`turns reminder e-mails off on a signed-out one-click POST, uncached`, async () => {
    const { app, on } = build()
    const response = await app.request(url(await sign(7)), oneClick)
    expect(response.status).toBe(200)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(await response.json()).toEqual({ state: `done` })
    expect(on.has(7)).toBe(false)
  })

  it(`accepts a one-click link signed before the shared token factory`, async () => {
    const { app, on } = build()
    // Signed for user 7 with SETUP by the original bill reminder signer.
    const token =
      `eyJwdXJwb3NlIjoiYmlsbC1yZW1pbmRlci51bnN1YnNjcmliZSIsInZlcnNpb24iOjEsInBheWxvYWQiOnsidXNlcklkIjo3fX0.jzwlozp3GNA9gs9ldVnvVNRsglL2AzVJrJlmMocoAc4`
    const response = await app.request(url(token), oneClick)
    expect(response.status).toBe(200)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(await response.json()).toEqual({ state: `done` })
    expect(on.has(7)).toBe(false)
  })

  it(`takes the app page's form post, whose token is in the body`, async () => {
    const { app, on } = build()
    const response = await app.request(`${API_URL}/bill-reminders/unsubscribe`, {
      method: `POST`,
      headers: {
        "content-type": `application/x-www-form-urlencoded`,
        origin: WEB_APP_URL,
        "sec-fetch-site": `same-origin`,
      },
      body: new URLSearchParams({ token: await sign(7) }).toString(),
    })
    expect(response.status).toBe(200)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(await response.json()).toEqual({ state: `done` })
    expect(on.has(7)).toBe(false)
  })

  it(`refuses a tampered, a weekly digest or a missing token, uncached, and changes nothing`, async () => {
    const { app, on } = build()
    const token = await sign(7)
    const tampered = `${(await sign(8)).split(`.`)[0]}.${token.split(`.`)[1]}`
    const digest = await createWeeklyDigestTokens(SETUP).sign(7)
    const responses = [
      await app.request(url(tampered), oneClick),
      await app.request(url(digest), oneClick),
      await app.request(`${API_URL}/bill-reminders/unsubscribe`, oneClick),
    ]
    for (const response of responses) {
      expect(response.status).toBe(404)
      expect(response.headers.get(`cache-control`)).toBe(`no-store`)
      expect(await apiError(response)).toMatchObject({
        code: `not_found`,
        reason: `not-recognised`,
      })
    }
    expect(on.has(7)).toBe(true)
  })

  it(`refuses a cross-site browser POST and keeps reminder e-mails on`, async () => {
    const { app, on } = build()
    const response = await app.request(url(await sign(7)), {
      ...oneClick,
      headers: {
        ...oneClick.headers,
        origin: `https://attacker.example`,
        "sec-fetch-site": `cross-site`,
      },
    })
    expect(response.status).toBe(403)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(on.has(7)).toBe(true)
  })

  it(`limits how many token posts one address makes`, async () => {
    const { app } = build({ strictLimit: 2 })
    const token = await sign(7)
    for (const status of [200, 200, 429]) {
      const response = await app.request(url(token), oneClick)
      expect(response.status).toBe(status)
      expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    }
  })

  it(`sends a person who opens the link to the app's confirm page, uncached`, async () => {
    const { app, on } = build()
    const token = await sign(7)
    const response = await app.request(url(token))
    expect(response.status).toBe(303)
    expect(response.headers.get(`cache-control`)).toBe(`no-store`)
    expect(response.headers.get(`location`)).toBe(
      `${WEB_APP_URL}/reminders/unsubscribe?${new URLSearchParams({ token })}`,
    )
    expect(on.has(7)).toBe(true)
  })

  it(`redirects without a query when the token is missing or too long`, async () => {
    const { app } = build()
    const oversize = url(`A`.repeat(BILL_REMINDER_TOKEN_MAX_LENGTH + 1))
    for (const link of [`${API_URL}/bill-reminders/unsubscribe`, oversize]) {
      const response = await app.request(link)
      expect(response.status).toBe(303)
      expect(response.headers.get(`cache-control`)).toBe(`no-store`)
      expect(response.headers.get(`location`)).toBe(`${WEB_APP_URL}/reminders/unsubscribe`)
    }
  })

  it(`answers 503 on both routes, uncached, when no secret signs the links`, async () => {
    const { app, on } = build({ tokens: null })
    const get = await app.request(url(`7.x`))
    const post = await app.request(url(`7.x`), oneClick)
    expect([get.status, post.status]).toEqual([503, 503])
    expect([get, post].map((r) => r.headers.get(`cache-control`))).toEqual([`no-store`, `no-store`])
    expect(await apiError(post)).toMatchObject({ message: BILL_REMINDER_LINKS_OFF })
    expect(on.has(7)).toBe(true)
  })
})

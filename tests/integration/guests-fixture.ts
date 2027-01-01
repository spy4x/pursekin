/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import postgres from "postgres"
import { createPostgresAuthStore } from "@spy4x/server/auth/postgres"
import { PASSWORD_METHOD } from "@spy4x/server/auth/password"
import { createPasswordHasher } from "@spy4x/server/sign-in"
import type { EmailSender } from "@spy4x/email/sender"
import type { EmailMessage } from "@spy4x/email/message"
import { buildPostgresOptions } from "@spy4x/server/db/postgres"
import { requireDbConnection } from "@spy4x/server/db/testing"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import { BOT_CHECK_OFF } from "../../apps/api/_testing/bot-check.ts"
import { openLimits, openLockout } from "../../apps/api/_testing/open-limits.ts"
import { AppDbBase } from "../../apps/api/services/db-base.ts"
import { unhandledErrorResponse } from "../../apps/api/services/error-response.ts"
import { createSignIn, type SignIn } from "../../apps/api/services/sign-in.ts"
import { createGuestRoute } from "../../apps/api/routes/auth-guest.ts"
import { createAuthRoute } from "../../apps/api/routes/auth.ts"
import {
  createPasswordFingerprint,
  createSignInDevice,
} from "../../apps/api/services/sign-in-device.ts"
import { createMutationGuards } from "../../apps/api/middlewares/mutation-guards.ts"
import type { AuthRateLimits } from "../../apps/api/middlewares/auth-rate-limits.ts"
import { GUEST_LIMITED_PATHS, refuseGuests } from "../../apps/api/middlewares/guest-limits.ts"
import type { APIContext } from "../../apps/api/_types.ts"
import { createOutboxProcessor } from "../../libs/server/jobs/wiring.ts"
import { createTestDatabase, dropTestDatabase } from "./test-database.ts"

// Test-only secrets, long enough for the package's 32-character minimum.
const PEPPER = "integration-test-only-pepper-0123456789"
const COOKIE_SECRET = "integration-test-only-cookie-secret-0123456789"
export const PASSWORD = "Passw0rd!"
export const OTHER_PASSWORD = "the-other-account's-password"
export const WEB_APP_URL = "https://app.example.com"
const API = "http://app.example.com/api"
export const DAY_MS = 24 * 60 * 60_000
export const SESSION_MINUTES = 60

async function withSchema(body: (sql: postgres.Sql) => Promise<void>): Promise<void> {
  const settings = buildPostgresOptions(requireDbConnection())
  const admin = postgres({ ...settings, max: 1, onnotice: () => {} })
  const schema = `guest_test_${uuidV7().replaceAll("-", "")}`
  const sql = postgres({
    ...settings,
    max: 10,
    transform: postgres.camel,
    database: schema,
    onnotice: () => {},
  })
  try {
    await createTestDatabase(admin, schema)
    await body(sql)
  } finally {
    await sql.end({ timeout: 5 })
    await dropTestDatabase(admin, schema)
    await admin.end({ timeout: 5 })
  }
}

/** A sender that keeps what it is given. */
function recordingSender(): EmailSender & { sent: EmailMessage[] } {
  const sender = {
    sent: [] as EmailMessage[],
    send(message: EmailMessage) {
      sender.sent.push(message)
      return Promise.resolve({ ok: true as const, id: String(sender.sent.length) })
    },
  }
  return sender as unknown as EmailSender & { sent: EmailMessage[] }
}

export interface Fixture {
  sql: postgres.Sql
  signIn: SignIn
  /**
   * A browser with its own cookie jar, behind its own address unless `ip` names one, sending
   * `extra` headers on every request.
   */
  browser(ip?: string, extra?: Record<string, string>): Browser
  /** Runs the worker once and answers the code of the newest code mail to `email`. */
  codeFor(email: string): Promise<string>
  /** Creates a full account that signs in with `email` and {@link OTHER_PASSWORD}. */
  account(email: string): Promise<number>
}

export interface Browser {
  cookies: Map<string, string>
  call(method: string, path: string, body?: unknown): Promise<Answer>
}

export interface Answer {
  status: number
  body: Record<string, unknown>
  setCookies: string[]
  retryAfter: string | null
}

/** The guest and auth routes as `index.ts` mounts them, with the guest limits in front. */
export async function withFixture(
  body: (fixture: Fixture) => Promise<void>,
  options: {
    guests?: boolean
    demo?: boolean
    guestStarterDataWaitMs?: number
    rateLimits?: Partial<AuthRateLimits>
  } = {},
): Promise<void> {
  await withSchema(async (sql) => {
    const signIn = createSignIn({
      db: new AppDbBase({ sql, demo: options.demo }),
      pepper: PEPPER,
      cookieSecret: COOKIE_SECRET,
      secureCookie: false,
      sessionMinutes: SESSION_MINUTES,
      totpIssuer: "example.test",
      guests: options.guests,
      guestStarterDataWaitMs: options.guestStarterDataWaitMs,
    })
    const rateLimits = { ...openLimits, ...options.rateLimits }
    const mutationGuards = createMutationGuards(WEB_APP_URL)
    const app = new Hono<APIContext>().basePath("/api")
    app.onError((error, c) => unhandledErrorResponse(c, error))
    app.use("*", async (c, next) => {
      c.set("requestId", uuidV7())
      await next()
    })
    app.use("*", signIn.auth.parseAuth)
    for (const [action, paths] of Object.entries(GUEST_LIMITED_PATHS)) {
      app.on("POST", [...paths], refuseGuests(action as never))
    }
    app.post("/tokens", (c) => c.json({ created: true }, 201))
    app.route("/auth", createGuestRoute({ signIn, mutationGuards, rateLimits }))
    app.route(
      "/auth",
      createAuthRoute({
        signIn,
        emit: () => {},
        botCheck: BOT_CHECK_OFF,
        mutationGuards,
        rateLimits,
        totpFailures: openLockout,
        passwordFailures: openLockout,
        signInDevice: createSignInDevice({
          cookieSecret: COOKIE_SECRET,
          secureCookie: false,
          passwordFingerprint: createPasswordFingerprint(sql),
        }),
        emailCodeFailures: openLockout,
        requestEmailCode: () => Promise.resolve(),
      }),
    )
    const sender = recordingSender()
    const store = createPostgresAuthStore(sql)
    const processor = createOutboxProcessor({
      sql,
      mail: {
        store,
        sender,
        brand: { webAppUrl: WEB_APP_URL },
        log: () => {},
      },
    })
    let ip = 0
    const browser = (address?: string, extra: Record<string, string> = {}): Browser => {
      const cookies = new Map<string, string>()
      const own = address ?? `198.51.100.${++ip}`
      return {
        cookies,
        async call(method, path, payload) {
          const headers = new Headers({
            ...extra,
            "content-type": "application/json",
            origin: WEB_APP_URL,
            "sec-fetch-site": "same-origin",
            "x-real-ip": own,
          })
          if (cookies.size) {
            headers.set(
              "cookie",
              [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
            )
          }
          const response = await app.request(`${API}${path}`, {
            method,
            headers,
            body: payload === undefined ? undefined : JSON.stringify(payload),
          })
          const setCookies = response.headers.getSetCookie()
          for (const line of setCookies) {
            const [pair] = line.split(";")
            const name = pair.slice(0, pair.indexOf("="))
            const value = pair.slice(pair.indexOf("=") + 1)
            if (value === "" || /max-age=0/i.test(line)) cookies.delete(name)
            else cookies.set(name, value)
          }
          const text = await response.text()
          return {
            status: response.status,
            body: text ? JSON.parse(text) : {},
            setCookies,
            retryAfter: response.headers.get("retry-after"),
          }
        },
      }
    }
    await body({
      sql,
      signIn,
      browser,
      async codeFor(email) {
        await processor.drainOnce()
        const mail = sender.sent.findLast((sent) => sent.to === email)
        if (!mail) throw new Error(`no code mail to ${email}`)
        return mail.text!.split("\n\n")[1].trim()
      },
      async account(email) {
        const { user } = await store.createUserWithKey({
          method: PASSWORD_METHOD,
          subject: email,
          email,
          secret: await createPasswordHasher({ pepper: PEPPER }).hash(OTHER_PASSWORD),
          provenAt: new Date(),
        })
        await sql`
          INSERT INTO users (id, first_name, last_name, mfa, role) VALUES (${user.id}, '', '', 1, 1)
        `
        return user.id
      },
    })
  })
}

/** Starts a guest in a new browser and answers the browser and the guest's user id. */
export async function startGuest(fixture: Fixture): Promise<{ browser: Browser; userId: number }> {
  const browser = fixture.browser()
  const started = await browser.call("POST", "/auth/guest")
  expect(started).toMatchObject({ status: 201, body: { guest: "started" } })
  const me = await browser.call("GET", "/auth/me")
  expect(me.status).toBe(200)
  return { browser, userId: me.body.id as number }
}

/** Keeps the guest of `browser` with `email` by the sign-up code path. */
export async function keepByEmail(
  fixture: Fixture,
  browser: Browser,
  email: string,
): Promise<Answer> {
  const requested = await browser.call("POST", "/auth/password/sign-up", {
    email,
    password: PASSWORD,
    [HONEYPOT_FIELD_NAME]: "",
  })
  expect(requested.status).toBe(200)
  return await browser.call("POST", "/auth/password/sign-up/verify", {
    code: await fixture.codeFor(email),
  })
}

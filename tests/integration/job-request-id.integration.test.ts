/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import postgres from "postgres"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { buildPostgresOptions } from "@spy4x/server/db/postgres"
import { requireDbConnection } from "@spy4x/server/db/testing"
import { AppDbBase } from "../../apps/api/services/db-base.ts"
import { createApiApp } from "../../apps/api/app.ts"
import { createSignIn } from "../../apps/api/services/sign-in.ts"
import { createAuthRoute } from "../../apps/api/routes/auth.ts"
import { createDataExportRoute } from "../../apps/api/routes/data-export.ts"
import { requestTrace } from "../../apps/api/services/request-trace.ts"
import { createMutationGuards } from "../../apps/api/middlewares/mutation-guards.ts"
import { createAuthRateLimits } from "../../apps/api/middlewares/auth-rate-limits.ts"
import { BOT_CHECK_OFF } from "../../apps/api/_testing/bot-check.ts"
import {
  fakeTotpFailures,
  generousLimits,
  testSignInDevice,
} from "../../apps/api/_testing/auth-routes.ts"
import { DATA_EXPORT_BUILD_JOB, requestDataExport } from "@server/auth/data-export.ts"
import { traceJobsFrom } from "@server/jobs/jobs.ts"
import { createTestDatabase, dropTestDatabase } from "./test-database.ts"

/**
 * A real API request that queues a job other than a mail: the job's row names the request, the
 * one the response's `X-Request-Id` header carries. Needs "DB_HOST", "DB_USER", "DB_PASS" and
 * "DB_NAME" (`test:integration:throwaway`).
 */

const WEB_APP = "http://app.example.com"
const SAME_ORIGIN = { origin: WEB_APP, "sec-fetch-site": "same-origin" }
const PEPPER = "integration-test-only-pepper-0123456789"
const COOKIE_SECRET = "integration-test-only-cookie-secret-0123456789"
const PASSWORD = "Passw0rd!"

/** Runs `body` against a copy of the migrated database, and drops the copy after. */
async function withSchema(body: (sql: postgres.Sql) => Promise<void>): Promise<void> {
  const settings = buildPostgresOptions(requireDbConnection())
  const admin = postgres({ ...settings, max: 1, onnotice: () => {} })
  const database = `job_request_id_test_${uuidV7().replaceAll("-", "")}`
  const sql = postgres({
    ...settings,
    max: 10,
    transform: postgres.camel,
    database,
    onnotice: () => {},
  })
  try {
    await createTestDatabase(admin, database)
    await body(sql)
  } finally {
    await sql.end({ timeout: 5 })
    await dropTestDatabase(admin, database)
    await admin.end({ timeout: 5 })
  }
}

Deno.test("a data export asked for in a request queues a job that records the request's id", async () => {
  await withSchema(async (sql) => {
    const signIn = createSignIn({
      db: new AppDbBase({ sql }),
      pepper: PEPPER,
      cookieSecret: COOKIE_SECRET,
      secureCookie: false,
      sessionMinutes: 60,
      totpIssuer: "example.test",
    })
    await new Hono().post("/", async (c) => {
      await signIn.signUp(c, "visitor@example.net", PASSWORD)
      return c.body(null, 204)
    }).request("/", { method: "POST" })
    const mutationGuards = createMutationGuards(WEB_APP)
    const app = await createApiApp({
      write: () => {},
      parseAuth: signIn.auth.parseAuth,
      isProxyPeer: () => Promise.resolve(false),
    })
    app.route(
      "/auth",
      createAuthRoute({
        signIn,
        emit: () => {},
        mutationGuards,
        rateLimits: createAuthRateLimits(generousLimits),
        totpFailures: fakeTotpFailures([]),
        passwordFailures: fakeTotpFailures([]),
        signInDevice: testSignInDevice,
        emailCodeFailures: fakeTotpFailures([]),
        requestEmailCode: () => Promise.resolve(),
        botCheck: BOT_CHECK_OFF,
      }),
    )
    app.route(
      "/account/data-export",
      createDataExportRoute({
        auth: signIn.auth,
        mutationGuards,
        limit: (_c, next) => next(),
        latest: () => Promise.resolve(null),
        request: (userId) => requestDataExport(sql, userId),
        readyFile: () => Promise.resolve(null),
        signDownload: () => Promise.resolve(``),
        filesOn: true,
      }),
    )
    const signedIn = await app.request(`${WEB_APP}/api/auth/password/check`, {
      method: "POST",
      headers: { ...SAME_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ login: "visitor@example.net", password: PASSWORD }),
    })
    expect(signedIn.status).toBe(200)
    const cookie = signedIn.headers.getSetCookie().map((set) => set.split(";")[0]).join("; ")

    // What `apps/api/index.ts` installs once at start-up.
    traceJobsFrom(() => requestTrace()?.requestId)
    try {
      const response = await app.request(`${WEB_APP}/api/account/data-export`, {
        method: "POST",
        headers: { ...SAME_ORIGIN, cookie },
      })
      expect(response.status).toBe(201)
      const requestId = response.headers.get(`x-request-id`)
      expect(requestId).not.toBeNull()
      expect(
        await sql`
          SELECT request_id, client_ip FROM outbox_events WHERE event_kind = ${DATA_EXPORT_BUILD_JOB}
        `,
      ).toEqual([{ requestId, clientIp: null }])
    } finally {
      traceJobsFrom(() => undefined)
    }
  })
})

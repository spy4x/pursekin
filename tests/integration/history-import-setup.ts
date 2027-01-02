/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import type postgres from "postgres"
import type { OutboxEvent } from "@spy4x/server/outbox"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { GroupRole } from "@domain/groups"
import type { Actor } from "@domain/identity"
import {
  ImportCheckQuery,
  ImportCommitCommand,
  ImportCreateCommand,
  ImportGetQuery,
  ImportUndoCommand,
  importUpload,
} from "@domain/imports"
import { importCommitJob, type ImportJobSetup, importReadJob } from "@server/imports/import-jobs.ts"
import { PostgresImportRepository } from "@server/imports/postgres-import-repository.ts"
import { starterDataJob } from "@server/jobs/starter-data.ts"
import { historyImportKind } from "@server/transactions/history-import.ts"
import {
  createImportCheckHandler,
  createImportCommitHandler,
  createImportCreateHandler,
  createImportGetHandler,
  createImportUndoHandler,
  importReadLimit,
} from "../../apps/api/features/imports/handlers.ts"
import type { APIContext } from "../../apps/api/_types.ts"
import { AppDbBase } from "../../apps/api/services/db-base.ts"
import { createSignIn } from "../../apps/api/services/sign-in.ts"

/**
 * What the app history import tests share: a household made by the real sign-up, and the import's
 * steps as a person and the worker take them (upload, preview, save, undo).
 */

const KINDS = [historyImportKind]
const NO_BILLING: ImportJobSetup = { kinds: KINDS, billingEnabled: false, graceDays: 0 }
const MAPPING = Object.fromEntries(
  historyImportKind.fields.map((field, index) => [field.key, index]),
)
// Test-only secrets, long enough for the package's 32-character minimum.
const PEPPER = `integration-test-only-pepper-0123456789`
const COOKIE_SECRET = `integration-test-only-cookie-secret-0123456789`

const job = (id: string) => ({ id: uuidV7(), aggregateId: id }) as OutboxEvent

/** A person signed up through the API's sign-up, with the starter data job run: their household. */
export async function household(sql: postgres.Sql) {
  const signIn = createSignIn({
    db: new AppDbBase({ sql }),
    pepper: PEPPER,
    cookieSecret: COOKIE_SECRET,
    secureCookie: false,
    sessionMinutes: 60,
    totpIssuer: `example.test`,
  })
  const app = new Hono<APIContext>()
  app.use(signIn.auth.parseAuth)
  app.post(`/sign-up`, async (c) => {
    const result = await signIn.signUp(c, `history-${uuidV7()}@example.com`, `Passw0rd!`)
    return result ? c.json(result.user) : c.json({ error: `refused` }, 401)
  })
  const response = await app.request(`http://local/sign-up`, { method: `POST` })
  expect(response.status).toBe(200)
  const userId = ((await response.json()) as { id: number }).id
  const [request] = await sql<{ id: string }[]>`
    SELECT id FROM starter_data_requests WHERE user_id = ${userId}
  `
  await starterDataJob(sql)(job(request.id))
  const [group] = await sql<{ id: string }[]>`
    SELECT group_id AS id FROM group_members WHERE user_id = ${userId}
  `
  return { userId, groupId: group.id, actor: { userId } as Actor }
}

export type Household = Awaited<ReturnType<typeof household>>

function handlers(sql: postgres.Sql) {
  const dependencies = {
    roleOf: async (groupId: string, userId: number) =>
      (await sql<{ role: GroupRole }[]>`
        SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
      `)[0]?.role ?? null,
    imports: new PostgresImportRepository(sql, KINDS, NO_BILLING),
    kinds: KINDS,
    readLimit: importReadLimit(),
  }
  return {
    create: createImportCreateHandler(dependencies),
    get: createImportGetHandler(dependencies),
    check: createImportCheckHandler(dependencies),
    commit: createImportCommitHandler(dependencies),
    undo: createImportUndoHandler(dependencies),
  }
}

/** Uploads `file` under a name that says nothing of its format, and runs the read job. */
export async function uploaded(
  sql: postgres.Sql,
  h: Household,
  file: Uint8Array,
  currency = `USD`,
) {
  const api = handlers(sql)
  const created = await api.create(
    new ImportCreateCommand({
      actor: h.actor,
      groupId: h.groupId,
      kind: `app-history`,
      fileName: `export.csv`,
      file: await importUpload(file),
      options: { currency },
    }),
  )
  await importReadJob(sql, KINDS)(job(created.id))
  return await api.get(
    new ImportGetQuery({ actor: h.actor, groupId: h.groupId, importId: created.id }),
  )
}

export async function preview(sql: postgres.Sql, h: Household, importId: string) {
  return await handlers(sql).check(
    new ImportCheckQuery({ actor: h.actor, groupId: h.groupId, importId, mapping: MAPPING }),
  )
}

/** Confirms the import and runs the save job: the import, after it. */
export async function confirm(
  sql: postgres.Sql,
  h: Household,
  importId: string,
  keep?: number[],
) {
  const api = handlers(sql)
  await api.commit(
    new ImportCommitCommand({
      actor: h.actor,
      groupId: h.groupId,
      importId,
      mapping: MAPPING,
      ...(keep === undefined ? {} : { keep }),
    }),
  )
  await importCommitJob(sql, NO_BILLING)(job(importId))
  return await api.get(new ImportGetQuery({ actor: h.actor, groupId: h.groupId, importId }))
}

export async function undo(sql: postgres.Sql, h: Household, importId: string) {
  return await handlers(sql).undo(
    new ImportUndoCommand({ actor: h.actor, groupId: h.groupId, importId }),
  )
}

/** What a person sees in the household: live accounts, live categories, entries and transfers. */
export async function snapshot(sql: postgres.Sql, groupId: string) {
  const accounts = await sql<{ name: string; currency: string; aliases: string[] }[]>`
    SELECT name, currency, aliases FROM accounts
    WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY name
  `
  const categories = await sql<{ name: string }[]>`
    SELECT name FROM categories WHERE group_id = ${groupId} AND archived_at IS NULL ORDER BY name
  `
  const entries = await sql<{ date: string; amount: number; currency: string; memo: string }[]>`
    SELECT to_char(date, 'YYYY-MM-DD') AS date, amount::int AS amount, currency, memo
    FROM transactions WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY date, amount
  `
  const transfers = await sql<{ date: string; sent: number; received: number }[]>`
    SELECT to_char(date, 'YYYY-MM-DD') AS date, sent_amount::int AS sent,
      received_amount::int AS received
    FROM transfers WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY date
  `
  return {
    accounts,
    categories: categories.map((row) => row.name),
    entries,
    transfers,
  }
}

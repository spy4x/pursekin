/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { replaceRates, ShotsDbRefusedError } from "../../apps/mpa/screenshots/rates-db.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The picture script's rate replacement against a real Postgres built from schema.sql: it may
 * delete the rates only of the database that holds the household this run made through the app.
 */

function urlOf(sql: postgres.Sql): string {
  const env = (name: string) => encodeURIComponent(Deno.env.get(name) ?? ``)
  const auth = `${env(`DB_USER`)}:${env(`DB_PASS`)}`
  return `postgres://${auth}@${env(`DB_HOST`)}:${env(`DB_PORT`)}/${sql.options.database}`
}

function rate(quote: string) {
  return {
    id: uuidV7(),
    base: `EUR`,
    quote,
    rate: `1.5`,
    rate_date: `2026-01-02`,
    source: `frankfurter:ECB`,
  }
}

async function quotes(sql: postgres.Sql): Promise<string[]> {
  const rows = await sql<{ quote: string }[]>`SELECT quote FROM exchange_rates ORDER BY quote`
  return rows.map(({ quote }) => quote)
}

/** A database with one rate and, as a real installation has, somebody else's household. */
async function withRates(body: (sql: postgres.Sql, householdId: string) => Promise<void>) {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await sql`INSERT INTO exchange_rates ${sql(rate(`USD`))}`
    await body(sql, groupId)
  })
}

Deno.test("replaces the rates of the database that holds this run's household", async () => {
  await withRates(async (sql, householdId) => {
    await replaceRates(urlOf(sql), householdId, [rate(`GBP`)])
    expect(await quotes(sql)).toEqual([`GBP`])
  })
})

Deno.test("connects to the checked host when the query string names another", async () => {
  await withRates(async (sql, householdId) => {
    await replaceRates(`${urlOf(sql)}?host=db.invalid`, householdId, [rate(`GBP`)])
    expect(await quotes(sql)).toEqual([`GBP`])
  })
})

Deno.test("keeps the rates of a database that lacks this run's household", async () => {
  await withRates(async (sql) => {
    await expect(replaceRates(urlOf(sql), uuidV7(), [rate(`GBP`)])).rejects.toThrow(
      ShotsDbRefusedError,
    )
    expect(await quotes(sql)).toEqual([`USD`])
  })
})

Deno.test("keeps the rates of a database with no household at all, as a wiped demo", async () => {
  await withSchema(async (sql) => {
    await sql`INSERT INTO exchange_rates ${sql(rate(`USD`))}`
    await expect(replaceRates(urlOf(sql), uuidV7(), [rate(`GBP`)])).rejects.toThrow(
      ShotsDbRefusedError,
    )
    expect(await quotes(sql)).toEqual([`USD`])
  })
})

Deno.test("keeps the rates of another application's database", async () => {
  await withRates(async (sql, householdId) => {
    await sql`DROP TABLE groups CASCADE`
    await expect(replaceRates(urlOf(sql), householdId, [rate(`GBP`)])).rejects.toThrow(
      ShotsDbRefusedError,
    )
    expect(await quotes(sql)).toEqual([`USD`])
  })
})

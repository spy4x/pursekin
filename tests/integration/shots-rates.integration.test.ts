/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { replaceRates } from "../../apps/mpa/screenshots/rates-db.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The picture script's rate replacement against a real Postgres built from schema.sql: it may
 * delete the rates only of the database that holds the household this run made through the app.
 */

/**
 * Calls `body` with the address of `sql`'s database on a loopback port of this machine. In CI
 * Postgres runs on another host, which the script refuses before it looks into the database.
 */
async function withLocalUrl(sql: postgres.Sql, body: (url: string) => Promise<void>) {
  const env = (name: string) => Deno.env.get(name) ?? ``
  const listener = Deno.listen({ hostname: `127.0.0.1`, port: 0 })
  const pipes: Promise<unknown>[] = []
  const serving = (async () => {
    for await (const client of listener) {
      const db = await Deno.connect({ hostname: env(`DB_HOST`), port: Number(env(`DB_PORT`)) })
      // Settled, because either side's hang-up ends the other pipe with an error.
      pipes.push(Promise.allSettled([
        client.readable.pipeTo(db.writable),
        db.readable.pipeTo(client.writable),
      ]))
    }
  })()
  const auth = `${encodeURIComponent(env(`DB_USER`))}:${encodeURIComponent(env(`DB_PASS`))}`
  try {
    await body(`postgres://${auth}@127.0.0.1:${listener.addr.port}/${sql.options.database}`)
  } finally {
    listener.close()
    await serving
    await Promise.all(pipes)
  }
}

/** Fails unless the script refuses because the household is missing, and keeps the one rate. */
async function expectKept(sql: postgres.Sql, householdId: string) {
  await withLocalUrl(sql, async (url) => {
    const replaced = replaceRates(url, householdId, [rate(`GBP`)])
    await expect(replaced).rejects.toThrow(`does not hold the household`)
  })
  expect(await quotes(sql)).toEqual([`USD`])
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
    await withLocalUrl(sql, (url) => replaceRates(url, householdId, [rate(`GBP`)]))
    expect(await quotes(sql)).toEqual([`GBP`])
  })
})

Deno.test("connects to the checked host when the query string names another", async () => {
  await withRates(async (sql, householdId) => {
    await withLocalUrl(
      sql,
      (url) => replaceRates(`${url}?host=db.invalid`, householdId, [rate(`GBP`)]),
    )
    expect(await quotes(sql)).toEqual([`GBP`])
  })
})

Deno.test("keeps the rates of a database that lacks this run's household", async () => {
  await withRates(async (sql) => {
    await expectKept(sql, uuidV7())
  })
})

Deno.test("keeps the rates of a database with no household at all, as a wiped demo", async () => {
  await withSchema(async (sql) => {
    await sql`INSERT INTO exchange_rates ${sql(rate(`USD`))}`
    await expectKept(sql, uuidV7())
  })
})

Deno.test("keeps the rates of another application's database", async () => {
  await withRates(async (sql, householdId) => {
    await sql`DROP TABLE groups CASCADE`
    await expectKept(sql, householdId)
  })
})

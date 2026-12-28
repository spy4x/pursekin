/**
 * The one write the picture scripts make straight to a database: it replaces every exchange rate,
 * so it first needs proof that the database is the development stack's own.
 *
 * A local host is no proof, because a server publishes its production database on loopback too.
 * The proof is the household the run just made through the app, with a new random id: only the
 * database behind that app holds it. Making it used `/api/test/add-member`, a route the API serves
 * only with `ENV=dev`, so that app is no production and no public demo.
 *
 * @module
 */
import postgres from "postgres"

/** Hosts the database may be on. They are checked before anything connects. */
const LOCAL_HOSTS = [`localhost`, `127.0.0.1`]

/** Raised instead of a write. The message never carries a URL, a host, a password or a name. */
export class ShotsDbRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ShotsDbRefusedError"
  }
}

/**
 * The connection `url` names, read once: the client gets these fields and never the URL, which it
 * would parse its own way and where a query string can name another host.
 *
 * @throws {ShotsDbRefusedError} When `url` is no Postgres URL of a database on this machine.
 */
export function shotsDbOptions(url: string) {
  try {
    const { protocol, hostname, port, username, password, pathname } = new URL(url)
    if (/^postgres(ql)?:$/.test(protocol) && LOCAL_HOSTS.includes(hostname)) {
      return {
        host: hostname,
        port: Number(port || 5432),
        user: decodeURIComponent(username),
        password: decodeURIComponent(password),
        database: decodeURIComponent(pathname.slice(1)),
      }
    }
  } catch {
    // The parser's own error repeats the URL, password included.
  }
  throw new ShotsDbRefusedError(
    `SHOTS_DB_URL is refused: it is not a postgres:// URL on localhost or 127.0.0.1. ` +
      `Point it at the development stack's database.`,
  )
}

/**
 * Makes `rows` the only exchange rates of the database at `url`, in one transaction that first
 * looks there for `householdId`, the household this run made through the app.
 *
 * @throws {ShotsDbRefusedError} When the URL is refused or the household is not there; no rate has
 * changed then.
 */
export async function replaceRates(
  url: string,
  householdId: string,
  rows: readonly Record<string, string>[],
): Promise<void> {
  const sql = postgres({ ...shotsDbOptions(url), onnotice: () => {} })
  try {
    await sql.begin(async (tx) => {
      // A database without the table is not this app's, and refused like one without the row.
      const found = await tx`SELECT 1 FROM groups WHERE id = ${householdId}`.catch(() => [])
      if (found.length === 0) {
        throw new ShotsDbRefusedError(
          `The exchange rates are kept: the database in SHOTS_DB_URL does not hold the ` +
            `household this run just made. Point it at the database of the development stack ` +
            `the script talks to.`,
        )
      }
      await tx`DELETE FROM exchange_rates`
      await tx`INSERT INTO exchange_rates ${tx(rows)}`
    })
  } finally {
    await sql.end()
  }
}

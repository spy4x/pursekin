/// <reference lib="deno.ns" />
/**
 * The AI provider `deno task e2e:local` gives the API, so a browser test can run the AI read of an
 * unknown CSV (`docs/imports.md`, "Reading an unknown format with AI") without a real provider.
 * It speaks the chat completions call of the `deepseek` preset and answers the profile of the
 * synthetic statement `aiStatement` writes in `e2e/imports.e2e.ts`.
 *
 * A spec tells its requests apart by a run tag: 24 letters in a cell of a line above the header.
 * The masking turns every letter into x or X and keeps its case, so the tag reaches the provider as
 * a pattern of x and X that is the spec's own. A tag that starts with a capital letter gets a
 * profile whose date column is empty in one row, so the read is refused with a guess.
 * `GET /count?run=<pattern>` answers how many requests carried that pattern. Reads `LLM_PORT` and
 * listens on 127.0.0.1.
 */

/** The file's columns: booked on, value date, counterparty, sum, running total. */
const READS = {
  delimiter: `;`,
  headerLine: 3,
  date: { column: 0 },
  payee: 2,
  amount: { column: 3 },
  balance: 4,
}

/** The value date, empty in the fixture's second row: the file's balances add up, its dates not. */
const DOES_NOT_READ = { ...READS, date: { column: 1 } }

/** The masked run tag in a request's prompt, or `null` when it carries none. */
function runOf(body: unknown): string | null {
  return JSON.stringify(body).match(/;([xX]{24});/)?.[1] ?? null
}

/** A provider that counts each run's requests and answers its profile, as a request handler. */
export function createFakeLlm(): (request: Request) => Promise<Response> {
  const counts = new Map<string, number>()
  return async (request) => {
    const url = new URL(request.url)
    if (request.method === `GET` && url.pathname === `/count`) {
      return Response.json({ count: counts.get(url.searchParams.get(`run`) ?? ``) ?? 0 })
    }
    if (request.method !== `POST`) return new Response(null, { status: 405 })
    const run = runOf(await request.json().catch(() => null))
    if (run === null) return Response.json({ error: `no run tag in the prompt` }, { status: 400 })
    counts.set(run, (counts.get(run) ?? 0) + 1)
    const profile = run.startsWith(`X`) ? DOES_NOT_READ : READS
    return Response.json({
      choices: [{
        index: 0,
        finish_reason: `stop`,
        message: { role: `assistant`, content: JSON.stringify(profile) },
      }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    })
  }
}

if (import.meta.main) {
  const port = Number(Deno.env.get(`LLM_PORT`))
  if (!Number.isInteger(port) || port <= 0) throw new Error(`LLM_PORT must be a port number`)
  Deno.serve({ hostname: `127.0.0.1`, port, onListen: () => {} }, createFakeLlm())
}

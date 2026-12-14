/**
 * The AI read of a bank statement CSV the import cannot read (`docs/imports.md`, "Reading an
 * unknown format with AI"): `inferProfile` of @spy4x/bank-statements, which sends the AI provider
 * only a masked sample of the file, every letter an x and every digit a 9 but the header's column
 * names. The sample the person is shown, the request that is sent and the sample a learned format
 * keeps all come from {@link inferStatementProfile}, so they cannot differ.
 *
 * @module
 */
import type postgres from "postgres"
import {
  type InferFailure,
  inferProfile,
  type InferredProfile,
  type ProposeProfile,
} from "@spy4x/bank-statements/infer"
import type { Result } from "@spy4x/platform/universal/result"
import { BANK_STATEMENT_IMPORT_KIND } from "@domain/transactions"

/** The cap on the reply's tokens: a profile is a few short fields. */
export const AI_READ_MAX_TOKENS = 1_000

/**
 * Finds how to read `bytes` in `currency`: a built-in profile, the library's guess, and only when
 * neither reads the file and makes its balances add up, one `propose` of the masked sample, within
 * the bank statement kind's limits. Throws `StatementError` for a file refused whole.
 */
export async function inferStatementProfile(
  bytes: Uint8Array,
  currency: string,
  propose: ProposeProfile,
): Promise<Result<InferredProfile, InferFailure>> {
  return await inferProfile(bytes, {
    currency,
    propose,
    maxBytes: BANK_STATEMENT_IMPORT_KIND.maxBytes,
    maxRows: BANK_STATEMENT_IMPORT_KIND.maxRows,
  })
}

/**
 * The exact prompt {@link inferStatementProfile} would send for `bytes`, or `null` when it reads
 * the file without the provider. Nothing is sent.
 */
export async function aiReadPrompt(bytes: Uint8Array, currency: string): Promise<string | null> {
  let prompt: string | null = null
  await inferStatementProfile(bytes, currency, (request) => {
    prompt = request.prompt
    return Promise.resolve(null)
  })
  return prompt
}

/** The masked sample inside a prompt of {@link aiReadPrompt}: the lines between its tags. */
export function maskedSampleOf(prompt: string): string | null {
  return /<sample>\n([\s\S]*?)\n<\/sample>/.exec(prompt)?.[1] ?? null
}

/** The stored file of the household's import, or `null` when it is gone. */
export async function importFile(
  sql: postgres.Sql,
  groupId: string,
  importId: string,
): Promise<Uint8Array | null> {
  const [row] = await sql<{ file: Uint8Array | null }[]>`
    SELECT file FROM imports WHERE id = ${importId} AND group_id = ${groupId}
  `
  return row?.file ?? null
}

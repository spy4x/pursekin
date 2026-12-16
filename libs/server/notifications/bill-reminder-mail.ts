/**
 * Bill reminder e-mails: their signed unsubscribe link and what it turns off
 * (docs/jobs.md, spy4x/pursekin#421). The mail itself is a job:
 * `libs/server/jobs/bill-reminder-mail.ts`.
 *
 * @module
 */

import type postgres from "postgres"
import { type } from "arktype"
import { createSignedPayloadCodec } from "@spy4x/platform/signed-payload"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import type { SubscribersSetup } from "../subscribers/subscribers.ts"

/** The signed-payload purpose of the unsubscribe token: no other token the app signs uses it. */
const TOKEN_PURPOSE = `bill-reminder.unsubscribe`

/** What the token carries: the `users.id` (an `int4`) whose reminder e-mails it turns off. */
const tokenPayload = type({ userId: `0 < number.integer <= 2147483647`, "+": `reject` })

/** The signer and checker of bill reminder unsubscribe tokens. */
export interface BillReminderTokens {
  /** The token that turns off `userId`'s reminder e-mails. It never expires. */
  sign(userId: number): Promise<string>
  /** The user id `token` turns off, or `null` for a token not signed by any configured secret. */
  verify(token: string): Promise<number | null>
}

/**
 * The reminder e-mail's unsubscribe tokens: the user id in a signed payload of their own purpose,
 * so neither a weekly digest token nor a newsletter one passes for one. Signed with
 * `SUBSCRIBERS_SECRET`; the previous secrets still verify after a rotation. A token names only
 * whose reminder e-mails to turn off, and turning them off is all it can do.
 */
export function createBillReminderTokens(setup: SubscribersSetup): BillReminderTokens {
  const codecs = [setup.secret, ...setup.previousSecrets].map((secret) =>
    createSignedPayloadCodec({ secret, purpose: TOKEN_PURPOSE, version: 1, schema: tokenPayload })
  )
  return {
    sign: (userId) => codecs[0].sign({ userId }),
    async verify(token) {
      // Capped before any crypto work, so a stranger's long token costs no HMAC per secret.
      if (token.length > BILL_REMINDER_TOKEN_MAX_LENGTH) return null
      for (const codec of codecs) {
        const result = await codec.verify(token)
        if (result.ok) return result.value.userId
      }
      return null
    },
  }
}

/**
 * The unsubscribe link a reminder e-mail carries, in its body and in `List-Unsubscribe`: the API,
 * at the app's address. A mail client's one-click POST (RFC 8058) lands there; a person's GET is
 * sent on to the app's page {@link BILL_REMINDER_UNSUBSCRIBE_PAGE}.
 */
export function billReminderUnsubscribeLink(webAppUrl: string, token: string): string {
  return `${webAppUrl}/api/bill-reminders/unsubscribe?${new URLSearchParams({ token })}`
}

/** The app's page that confirms the unsubscribe, with the token in its query (spy4x/pursekin#686). */
export const BILL_REMINDER_UNSUBSCRIBE_PAGE = `/reminders/unsubscribe`

/**
 * Turns reminder e-mails off in every group of `userId`. Each lead stays, so the inbox and push
 * reminders go on as before, and a mail job queued earlier finds e-mail off and sends nothing.
 */
export async function turnOffBillReminderMail(sql: postgres.Sql, userId: number): Promise<void> {
  await sql`
    UPDATE bill_reminder_settings SET email = false, updated_at = CURRENT_TIMESTAMP
    WHERE user_id = ${userId} AND email
  `
}

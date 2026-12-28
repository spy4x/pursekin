/**
 * Bill reminder e-mails: their signed unsubscribe link and what it turns off
 * (docs/jobs.md, spy4x/pursekin#421). The mail itself is a job:
 * `libs/server/jobs/bill-reminder-mail.ts`.
 *
 * @module
 */

import type postgres from "postgres"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import type { SubscribersSetup } from "../subscribers/subscribers.ts"
import {
  createUnsubscribeTokens,
  unsubscribeLink,
  type UnsubscribeTokens,
} from "./unsubscribe-tokens.ts"

/** The signed-payload purpose of the unsubscribe token: no other token the app signs uses it. */
const TOKEN_PURPOSE = `bill-reminder.unsubscribe`

/** The signer and checker of bill reminder unsubscribe tokens. */
export type BillReminderTokens = UnsubscribeTokens

/** The reminder's unsubscribe tokens use their original purpose so links already sent still work. */
export function createBillReminderTokens(setup: SubscribersSetup): BillReminderTokens {
  return createUnsubscribeTokens({
    setup,
    purpose: TOKEN_PURPOSE,
    maxLength: BILL_REMINDER_TOKEN_MAX_LENGTH,
  })
}

/**
 * The unsubscribe link a reminder e-mail carries, in its body and in `List-Unsubscribe`: the API,
 * at the app's address. A mail client's one-click POST (RFC 8058) lands there; a person's GET is
 * sent on to the app's page {@link BILL_REMINDER_UNSUBSCRIBE_PAGE}.
 */
export function billReminderUnsubscribeLink(webAppUrl: string, token: string): string {
  return unsubscribeLink(webAppUrl, `/api/bill-reminders/unsubscribe`, token)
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

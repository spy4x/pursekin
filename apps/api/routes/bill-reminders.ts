import type { Hono } from "hono"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import { BILL_REMINDER_UNSUBSCRIBE_PAGE } from "@server/notifications/bill-reminder-mail.ts"
import type { APIContext } from "../_types.ts"
import { createUnsubscribeRoute, type UnsubscribeRouteDependencies } from "./unsubscribe.ts"

export const BILL_REMINDER_LINKS_OFF = `Bill reminder e-mail links are off`

/** The reminder fixes its page, cap and links-off message. */
export type BillReminderRouteDependencies = Omit<
  UnsubscribeRouteDependencies,
  `page` | `maxLength` | `linksOff`
>

/**
 * The signed link at `/api/bill-reminders` turns off reminder e-mails in all the person's groups
 * and leaves inbox and push reminders on.
 */
export function createBillReminderRoute(deps: BillReminderRouteDependencies): Hono<APIContext> {
  return createUnsubscribeRoute({
    ...deps,
    page: BILL_REMINDER_UNSUBSCRIBE_PAGE,
    maxLength: BILL_REMINDER_TOKEN_MAX_LENGTH,
    linksOff: BILL_REMINDER_LINKS_OFF,
  })
}

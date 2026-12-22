import { Hono } from "hono"
import type { MiddlewareHandler } from "hono"
import { createSameOriginMutationGuard } from "@spy4x/server/http/same-origin"
import {
  TOKEN_PAGE_HEADERS,
  UNSUBSCRIBE_FORM_MAX_BYTES,
  unsubscribeTokenFrom,
} from "@spy4x/server/subscribers"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import {
  BILL_REMINDER_UNSUBSCRIBE_PAGE,
  type BillReminderTokens,
} from "@server/notifications/bill-reminder-mail.ts"
import type { APIContext } from "../_types.ts"
import { errorResponse } from "../services/error-response.ts"

export const BILL_REMINDER_LINKS_OFF = `Bill reminder e-mail links are off`

export interface BillReminderRouteDependencies {
  /**
   * Checks unsubscribe tokens; `null` when `SUBSCRIBERS_SECRET` is not set in production, and no
   * reminder e-mail is sent then: every route answers 503.
   */
  tokens: BillReminderTokens | null
  /** The app's own address, as `config.webAppUrl`. */
  webAppUrl: string
  /** The per-IP budget of every link that carries a token, shared with the newsletter's links. */
  tokenByIp: MiddlewareHandler<APIContext>
  /** Turns `userId`'s reminder e-mails off; doing so again, or for an account that is gone, is fine. */
  turnOff(userId: number): Promise<void>
}

/**
 * The bill reminder e-mail's signed unsubscribe link, at `/api/bill-reminders`, without a session
 * (spy4x/pursekin#421), shaped as the weekly digest's:
 *
 * - `GET /unsubscribe?token=…` is the link in the mail: it redirects a person to the app's page
 *   {@link BILL_REMINDER_UNSUBSCRIBE_PAGE}, which asks before it posts.
 * - `POST /unsubscribe` turns reminder e-mails off in all the person's groups and leaves the inbox
 *   and push reminders on: the target of a mail client's one-click POST (RFC 8058) and of that
 *   page. A valid token answers `{ state: "done" }` whatever was on, so the answer tells nothing
 *   about an account. Any other token is refused as not recognised and changes nothing.
 *
 * Every response carries `Cache-Control: no-store`.
 */
export function createBillReminderRoute(deps: BillReminderRouteDependencies): Hono<APIContext> {
  const oneClick = createSameOriginMutationGuard<APIContext>({
    expectedOrigin: new URL(deps.webAppUrl).origin,
    requireSessionCookie: false,
    allowHeaderless: true,
  })
  return new Hono<APIContext>()
    .use(`*`, async (c, next) => {
      c.header(`Cache-Control`, TOKEN_PAGE_HEADERS[`Cache-Control`])
      if (!deps.tokens) {
        return errorResponse(c, `internal`, { message: BILL_REMINDER_LINKS_OFF, status: 503 })
      }
      await next()
    })
    .get(`/unsubscribe`, (c) => {
      const token = c.req.query(`token`)
      const query = token && token.length <= BILL_REMINDER_TOKEN_MAX_LENGTH
        ? `?${new URLSearchParams({ token })}`
        : ``
      return c.redirect(`${deps.webAppUrl}${BILL_REMINDER_UNSUBSCRIBE_PAGE}${query}`, 303)
    })
    .post(`/unsubscribe`, oneClick, deps.tokenByIp, async (c) => {
      const token = await unsubscribeTokenFrom(c.req.raw, { maxBytes: UNSUBSCRIBE_FORM_MAX_BYTES })
      const userId = token === null ? null : await deps.tokens!.verify(token)
      if (userId === null) {
        return errorResponse(c, `not_found`, {
          message: `This link is not recognised.`,
          status: 404,
          reason: `not-recognised`,
        })
      }
      await deps.turnOff(userId)
      return c.json({ state: `done` })
    })
}

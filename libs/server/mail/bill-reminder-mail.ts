import type { EmailMessage } from "@spy4x/email/message"
import { formatMoney } from "@spy4x/platform/universal/money"
import { amountDecimals } from "@domain/money"
import { compose, isolate, type MailBrand, type MailReader, writerFor } from "./mail.ts"

/** What a bill reminder mail names. */
export interface BillReminderMailInput {
  to: string
  /** The repeating expense's memo, else its category's name. */
  title: string
  /** The household the link to the repeating entries opens. */
  groupId: string
  /** The household's name. */
  groupName: string
  /** In the currency's smallest unit. */
  amount: number
  currency: string
  /** Days until it falls due, 0 being today. */
  days: number
  /** The signed one-click link that turns reminder e-mails off, also sent as `List-Unsubscribe`. */
  unsubscribeLink: string
  reader: MailReader
}

/**
 * A bill reminder by e-mail: which repeating expense falls due, for how much, in which household,
 * today or in how many days, as the inbox says it, with a link to that household's repeating
 * entries. It ends with why it came and the one-click unsubscribe, in the body and as
 * `List-Unsubscribe`; a plain-HTTP development address keeps it in the body only, since the header
 * takes `https:`.
 */
export function billReminderMail(
  brand: MailBrand,
  { to, title, groupId, groupName, amount, currency, days, unsubscribeLink, reader }:
    BillReminderMailInput,
): EmailMessage {
  const w = writerFor(reader)
  const values = {
    title: isolate(title),
    group: isolate(groupName),
    amount: formatMoney(amount, currency, reader.locale, { decimals: amountDecimals(currency) }),
    count: days,
  }
  const today = days === 0
  const subject = w.t.t(
    today ? `BillReminderMail.subjectToday` : `BillReminderMail.subjectDue`,
    values,
  )
  const mail = compose(brand, w.t, to, subject, [
    { key: today ? `BillReminderMail.today` : `BillReminderMail.due`, values },
    {
      link: new URL(`/recurring?group=${groupId}`, brand.webAppUrl).href,
      label: w.t.t(`BillReminderMail.open`),
    },
    { key: `BillReminderMail.why` },
    { link: unsubscribeLink, label: w.t.t(`BillReminderMail.unsubscribe`) },
  ])
  return unsubscribeLink.startsWith(`https:`)
    ? { ...mail, listUnsubscribe: { url: unsubscribeLink, oneClick: true } }
    : mail
}

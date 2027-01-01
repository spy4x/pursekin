import { describe, it } from "@std/testing/bdd"
import { expect } from "@std/expect"
import { billReminderMail } from "./bill-reminder-mail.ts"
import type { MailReader } from "./mail.ts"

const EN: MailReader = { language: "en", locale: "en-US", timeZone: "UTC", hourCycle: "h23" }

/** A value as a mail's text part writes it: isolated between FSI and PDI. */
const iso = (value: string) => `\u2068${value}\u2069`

describe("billReminderMail", () => {
  const household = "019a0000-0000-7000-8000-00000000000a"
  const brand = { webAppUrl: "https://app.example.com" }
  const link = "https://app.example.com/api/bill-reminders/unsubscribe?token=7.sig"
  const reminder = (overrides: Partial<Parameters<typeof billReminderMail>[1]> = {}) =>
    billReminderMail(brand, {
      to: "ann@example.com",
      title: "Rent",
      groupName: "Family",
      groupId: household,
      amount: 120000,
      currency: "EUR",
      days: 3,
      unsubscribeLink: link,
      reader: EN,
      ...overrides,
    })

  it("names the bill, its amount in its currency, the household and the days left, and links the repeating entries", () => {
    const mail = reminder()
    expect(mail.subject).toBe("Rent is due in 3 days")
    expect(mail.text).toContain(
      `${iso("Rent")}, €1,200.00, is due in 3 days in “${iso("Family")}”.`,
    )
    expect(mail.html).toContain(`href="https://app.example.com/recurring?group=${household}"`)
  })

  it("says today for a bill due on the day", () => {
    const mail = reminder({ days: 0 })
    expect(mail.subject).toBe("Rent is due today")
    expect(mail.text).toContain(`${iso("Rent")}, €1,200.00, is due today in “${iso("Family")}”.`)
  })

  it("writes the amount with its currency's own decimals: a yen has none", () => {
    const mail = reminder({ amount: 1200, currency: "JPY" })
    expect(mail.text).toContain("¥1,200,")
  })

  it("picks the plural of the days left with the reader's language rules", () => {
    const mail = reminder({ reader: { ...EN, language: "ru", locale: "ru-RU" } })
    expect(mail.subject).toBe("Rent: оплата через 3 дня")
  })

  it("keeps a title with a line break on one line in the subject", () => {
    const mail = reminder({ title: "Rent\r\nBcc: victim@example.com" })
    expect(mail.subject).toBe("Rent Bcc: victim@example.com is due in 3 days")
  })

  it("escapes the title and the household in the HTML part", () => {
    const mail = reminder({ title: "<img src=x>", groupName: "<b>Home</b>" })
    expect(mail.html).not.toContain("<img src=x>")
    expect(mail.html).toContain("&lt;img src=x&gt;")
    expect(mail.html).toContain("&lt;b&gt;Home&lt;/b&gt;")
  })

  it("says why it came and carries the one-click unsubscribe in the body and as List-Unsubscribe", () => {
    const mail = reminder()
    expect(mail.text).toContain("You're getting this email because you turned on bill reminders")
    expect(mail.html).toContain(`href="${link}"`)
    expect(mail.text).toContain(link)
    expect(mail.listUnsubscribe).toEqual({ url: link, oneClick: true })
  })

  it("keeps a plain-HTTP development link in the body only, since the header takes https", () => {
    const http = "http://app.localhost/api/bill-reminders/unsubscribe?token=7.sig"
    const mail = reminder({ unsubscribeLink: http })
    expect(mail.text).toContain(http)
    expect(mail.listUnsubscribe).toBeUndefined()
  })
})

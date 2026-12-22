import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { BILL_REMINDER_TOKEN_MAX_LENGTH } from "@domain/money"
import { billReminderUnsubscribe } from "./bill-reminder.ts"

/** Runs `run` with `fetch` replaced by a fake that answers done and records each request. */
async function withFetch(run: () => Promise<void>): Promise<{ url: string; body: string }[]> {
  const original = globalThis.fetch
  const calls: { url: string; body: string }[] = []
  globalThis.fetch = async (input, init) => {
    const request = new Request(new URL(String(input), `http://app.localhost`), init)
    calls.push({ url: new URL(request.url).pathname, body: await request.text() })
    return Response.json({ state: `done` })
  }
  try {
    await run()
  } finally {
    globalThis.fetch = original
  }
  return calls
}

describe("bill reminder unsubscribe api", () => {
  it("posts the token to the bill reminders unsubscribe route", async () => {
    const calls = await withFetch(async () => {
      expect(await billReminderUnsubscribe.unsubscribe(`abc`)).toBe(`done`)
    })

    expect(calls).toEqual([{ url: `/api/bill-reminders/unsubscribe`, body: `token=abc` }])
  })

  it("answers not recognised for a token over the cap without posting", async () => {
    const calls = await withFetch(async () => {
      const token = `a`.repeat(BILL_REMINDER_TOKEN_MAX_LENGTH + 1)
      expect(await billReminderUnsubscribe.unsubscribe(token)).toBe(`not-recognised`)
    })

    expect(calls).toEqual([])
  })
})

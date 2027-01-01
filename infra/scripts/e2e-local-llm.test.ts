import { expect } from "@std/expect"
import { type } from "arktype"
import { InsightFactKind, reviewMessages, reviewReplySchema } from "@domain/insights"
import { createFakeLlm } from "./e2e-local-llm.ts"

const BASE = `http://127.0.0.1:1`

/** A chat completions request whose prompt holds `prompt`. */
function ask(prompt: string): Request {
  return new Request(`${BASE}/chat/completions`, {
    method: `POST`,
    headers: { "content-type": `application/json` },
    body: JSON.stringify({ model: `m`, messages: [{ role: `user`, content: prompt }] }),
  })
}

async function profileOf(response: Response): Promise<Record<string, unknown>> {
  const body = await response.json()
  return JSON.parse(body.choices[0].message.content)
}

async function count(llm: ReturnType<typeof createFakeLlm>, run: string): Promise<number> {
  return (await (await llm(new Request(`${BASE}/count?run=${run}`))).json()).count
}

const READ_RUN = `xXxxXXxxxXxXxxXXXxxXxXxx`
const REFUSE_RUN = `XxXXxxXxXXxxXxxXxXXxxXXx`

Deno.test("the e2e AI provider answers the file's profile and counts each masked run tag", async () => {
  const llm = createFakeLlm()
  expect(await count(llm, READ_RUN)).toBe(0)
  const profile = await profileOf(
    await llm(ask(`Xxxxxxxxxxxx;${READ_RUN};;;;\nXxxxxx xx;Sum\n99.99.9999;-99,99;`)),
  )
  expect(profile.date).toEqual({ column: 0 })
  expect(await count(llm, READ_RUN)).toBe(1)
  expect(await count(llm, REFUSE_RUN)).toBe(0)
})

Deno.test("the e2e AI provider answers a profile that does not read the file when the tag starts with a capital", async () => {
  const llm = createFakeLlm()
  const profile = await profileOf(await llm(ask(`Xxxxxxxxxxxx;${REFUSE_RUN};;;;\n`)))
  expect(profile.date).toEqual({ column: 1 })
  expect(await count(llm, REFUSE_RUN)).toBe(1)
})

Deno.test("the e2e AI provider refuses a prompt that carries no run tag", async () => {
  const llm = createFakeLlm()
  expect((await llm(ask(`Xxxxxx xx;Sum\n`))).status).toBe(400)
})

/** A household's facts as the app prompts them: a category's growth and the savings rate. */
function reviewRequest(category: string): Request {
  const messages = reviewMessages([
    {
      id: `f1`,
      kind: InsightFactKind.CATEGORY_GROWTH,
      category: { id: `c`, name: category },
      currency: `EUR`,
      month: `2026-11`,
      spending: 12_000,
      average: 4_000,
      changeBasisPoints: 20_000,
      filter: { categoryId: `c`, from: `2026-11`, to: `2026-11` },
    },
    {
      id: `f2`,
      kind: InsightFactKind.SAVINGS_RATE,
      currency: `EUR`,
      income: 300_000,
      spending: 70_000,
      rateBasisPoints: 7_666,
      previous: null,
      filter: { categoryId: null, from: `2025-12`, to: `2026-11` },
    },
  ], `en`)
  return new Request(`${BASE}/chat/completions`, {
    method: `POST`,
    body: JSON.stringify({ model: `m`, messages }),
  })
}

Deno.test("the e2e AI provider answers a review with one finding per fact that the app accepts", async () => {
  // A name with markup and a link: the reply must not carry them, or the app refuses it whole.
  const response = await createFakeLlm()(
    reviewRequest(`<b>https://example.com</b> ${`long `.repeat(40)}`),
  )
  const reply = reviewReplySchema(await profileOf(response))
  if (reply instanceof type.errors) throw new Error(reply.summary)
  expect(reply.findings.map((finding) => finding.factId)).toEqual([`f1`, `f2`])
})

Deno.test("the e2e AI provider fails a review of a category that starts with Refuse", async () => {
  const llm = createFakeLlm()
  expect((await llm(reviewRequest(`Refuse me`))).status).toBe(500)
  expect((await llm(reviewRequest(`Groceries`))).status).toBe(200)
})

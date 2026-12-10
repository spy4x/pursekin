import { expect } from "@std/expect"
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

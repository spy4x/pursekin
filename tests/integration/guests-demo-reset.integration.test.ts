/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { withFixture } from "./guests-fixture.ts"

Deno.test(`demo guests cannot sign up until the reset finishes`, async () => {
  await withFixture(async ({ sql, browser: makeBrowser }) => {
    const browser = makeBrowser()
    for (let attempt = 0; attempt < 2; attempt++) {
      const answer = await browser.call(`POST`, `/auth/guest`)
      expect(answer.status).toBe(503)
      expect(answer.setCookies).toEqual([])
    }
    expect(await sql`SELECT 1 FROM auth_users`).toHaveLength(0)
    expect(await sql`SELECT 1 FROM auth_sessions`).toHaveLength(0)
    expect(await sql`SELECT 1 FROM groups`).toHaveLength(0)
    expect(await sql`SELECT 1 FROM starter_data_requests`).toHaveLength(0)
    await sql`INSERT INTO demo_seeds (data_seed) VALUES (1)`
    expect((await browser.call(`POST`, `/auth/guest`)).status).toBe(201)
    expect(await sql`SELECT name FROM groups`).toEqual([{ name: `Personal` }])
    expect(await sql`SELECT 1 FROM starter_data_requests`).toHaveLength(1)
  }, { demo: true })
})

/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import { NOTES_OFF, NOTES_ON, type NotesSetup } from "@server/notes/setup.ts"
import type { APIContext } from "../_types.ts"
import { OpenReads } from "../middlewares/open-reads.ts"
import { createMcpOAuth, type McpOAuthOptions } from "./mcp-oauth.ts"
import { createTokenApiRoute, type TokenApiDependencies } from "./token-api.ts"

/** The authorization server and the token API behind it. No request here reaches a dependency. */
function mounted(notes: NotesSetup): Hono<APIContext> {
  const pass = async (_c: unknown, next: () => Promise<void>) => await next()
  const oauth = createMcpOAuth(
    {
      // The OAuth store wants a pool, and nothing here queries it.
      sql: Object.assign(() => {}, { reserve: () => {} }),
      webAppUrl: `https://app.example.com`,
      rateLimits: { normal: pass, strictByUser: pass },
      notes,
    } as unknown as McpOAuthOptions,
  )
  const tokenApi = createTokenApiRoute(
    {
      authenticate: () => Promise.resolve(null),
      authenticateGrant: () => Promise.resolve(null),
      limitByIp: pass,
      limitByToken: pass,
      openReads: new OpenReads(),
      resourceMetadataUrl: oauth.resourceMetadataUrl,
    } as unknown as TokenApiDependencies,
    [],
  )
  return new Hono<APIContext>().route(`/`, oauth.app).route(`/v1`, tokenApi)
}

const DISCOVERY = [
  `/.well-known/oauth-authorization-server`,
  `/.well-known/oauth-protected-resource/api/v1/mcp`,
]

/** What an app finds when it looks for a way in: the discovery files, and the MCP endpoint's 401. */
async function wayIn(notes: NotesSetup) {
  const app = mounted(notes)
  const files = await Promise.all(
    DISCOVERY.map(async (path) => (await app.request(`https://app.example.com${path}`)).status),
  )
  const approval = (await app.request(`https://app.example.com/authorize`)).status
  const refused = await app.request(`https://app.example.com/v1/mcp`, { method: `POST` })
  return {
    files,
    approval,
    mcp: refused.status,
    challenge: refused.headers.get(`www-authenticate`),
  }
}

Deno.test("an app finds where to ask for approval while the MCP server has tools", async () => {
  const { files, approval, mcp, challenge } = await wayIn(NOTES_ON)
  expect(files).toEqual([200, 200])
  expect(approval).not.toBe(404)
  expect(mcp).toBe(401)
  expect(challenge).toContain(`resource_metadata=`)
})

Deno.test("with the notes off an app can still find where to ask for approval", async () => {
  const { files, approval, mcp, challenge } = await wayIn(NOTES_OFF)
  expect(files).toEqual([200, 200])
  expect(approval).not.toBe(404)
  expect(mcp).toBe(401)
  expect(challenge).toContain(`resource_metadata=`)
})

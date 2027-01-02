import type { APIRequestContext, Page } from "@playwright/test"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import {
  type OAuthClientProvider,
  UnauthorizedError,
} from "@modelcontextprotocol/sdk/client/auth.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js"
import { expect, test } from "./fixtures/stack.ts"
import { apiNotesOff, gotoApp, spaNotesOff } from "./fixtures/app.ts"
import {
  newAccount,
  newGroup,
  password as approvalPassword,
  removeAccount,
} from "./fixtures/approval.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"
import { signUpInPage } from "./fixtures/sign-up.ts"

/**
 * The product with the notes example off (`NOTES=false`, `SPA_NOTES=false`, docs/start-a-product.md):
 * no Notes in the rail, the page or the palette, and `/notes` is an unknown address, signed in or
 * out. The tags stay, in the account menu: `/tags` opens and a tag can be made. It runs only on a
 * stack started that way; on any other it skips with the command that runs it, since the
 * notes are on there. CI runs it with `deno task e2e:switched`: nightly (`e2e-switched.yml`), and
 * in `e2e-smoke` of a pull request that changes this file.
 */

const appBase = "http://app.localhost"
const mcpEndpoint = `${appBase}/api/v1/mcp`
const password = "Passw0rd!"

/** What an OAuth client keeps between its steps, and the address it would open in the browser. */
function oauthClient(redirectUrl: string, state: string, client: OAuthClientInformationMixed) {
  const kept: { tokens?: OAuthTokens; verifier?: string; opens?: URL } = {}
  const oauth: OAuthClientProvider = {
    redirectUrl,
    clientMetadata: { redirect_uris: [redirectUrl] },
    state: () => state,
    clientInformation: () => client,
    tokens: () => kept.tokens,
    saveTokens: (tokens: OAuthTokens) => void (kept.tokens = tokens),
    redirectToAuthorization: (url: URL) => void (kept.opens = url),
    saveCodeVerifier: (verifier: string) => void (kept.verifier = verifier),
    codeVerifier: () => kept.verifier ?? "",
    invalidateCredentials: () => void (kept.tokens = undefined),
  }
  return { kept, oauth }
}

function connectMcp(oauth: OAuthClientProvider) {
  const transport = new StreamableHTTPClientTransport(new URL(mcpEndpoint), { authProvider: oauth })
  const client = new Client({ name: "e2e", version: "1.0.0" })
  return { client, transport, connected: client.connect(transport) }
}

/** A link to the notes, anywhere on the page. */
const NOTES_LINK = `a[href^="/notes"], a[href*="/notes/"]`
/** The palette's rows of the notes example: found notes, the Go to entry and the Create command. */
const NOTES_ROW = /^(Notes|New note)\b/

async function cleanup(request: APIRequestContext, email: string): Promise<void> {
  const response = await request.post(`${appBase}/api/test/cleanup-user`, {
    data: { login: email },
  })
  expect.soft(response.status(), await response.text()).toBe(200)
}

/** The palette's options and the headings of its groups (`role="presentation"`), as listed. */
async function paletteRows(page: Page): Promise<string[]> {
  const list = page.locator(`[data-e2e=search] [role=listbox]`)
  const rows = list.locator(`[role=option], [role=group] [role=presentation]`)
  return (await rows.allInnerTexts()).map((text) => text.trim())
}

test.describe("the notes switched off", () => {
  test.skip(
    !apiNotesOff() || !spaNotesOff(),
    `runs on a notes-off stack only: NOTES=false SPA_NOTES=false deno task e2e:local e2e/notes-off.e2e.ts`,
  )

  test("a signed-out visit to /notes shows the not-found page, not sign-in", async ({ page }) => {
    const card = page.locator(`[data-e2e=not-found]`)
    await gotoApp(page, `${appBase}/notes`, card)
    await expect(card.getByRole(`heading`, { level: 1 })).toHaveText(`Page not found`)
    await expect(page).toHaveURL(`${appBase}/notes`)
    await expect(page.locator(`[data-e2e=auth-form-login]`)).toHaveCount(0)
  })

  test("a new person lands on the overview, and neither the rail, /, /notes nor the palette offers notes", async ({ page, request }) => {
    test.setTimeout(120_000)
    const email = `e2e-notes-off-${uuidV7().slice(-8)}@example.com`
    try {
      const shell = page.locator(`[data-e2e=shell-ws-status]`)
      await signUpInPage(page, email, password, shell)
      await expect(page).toHaveURL(/\/overview(\/[0-9a-f-]{36})?$/)

      const rail = page.locator(`[data-e2e=rail-shell-rail]`)
      await expect(rail.locator(`a[href^="/overview"]`)).toBeVisible()
      await expect(rail.locator(`a[href="/categories"]`)).toBeVisible()
      await expect(rail.locator(NOTES_LINK)).toHaveCount(0)

      // The API mounts no note route, so the stack really runs with NOTES=false.
      const selected = await page.request.get(`${appBase}/api/groups/selected`)
      const { groupId } = await selected.json()
      const notes = await page.request.get(`${appBase}/api/groups/${groupId}/notes`)
      expect(notes.status()).toBe(404)

      await gotoApp(page, `${appBase}/`, shell)
      await expect(page).toHaveURL(/\/overview(\/[0-9a-f-]{36})?$/)
      await expect(page.getByRole(`heading`, { level: 1, name: `Overview` })).toBeVisible()
      await expect(page.locator(NOTES_LINK)).toHaveCount(0)
      await expect(page.locator(`[data-e2e=new-note-dialog]`)).toHaveCount(0)
      await expect(page.locator(`[data-e2e=overview-new-note]`)).toHaveCount(0)
      await expect(page.locator(`[data-e2e^="overview-widget-notes."]`)).toHaveCount(0)

      const card = page.locator(`[data-e2e=not-found]`)
      await gotoApp(page, `${appBase}/notes`, card)
      await expect(card.getByRole(`heading`, { level: 1 })).toHaveText(`Page not found`)
      await expect(page).toHaveURL(`${appBase}/notes`)

      await gotoApp(page, `${appBase}/groups`, shell)
      const field = page.locator(`[data-e2e=search]`).getByRole(`combobox`)
      await page.keyboard.press(`Control+k`)
      await expect(field).toBeFocused()
      // ">" lists every command, Go to included. Theme is listed there and for none of the queries
      // below, so its row going away shows the list followed the query.
      // A row is named by all it shows, its title first. `Theme → Dark` is another row.
      const theme = page.locator(`[data-e2e=search]`).getByRole(`option`, {
        name: /^Theme(?! →)/,
      })
      const listed: string[] = []
      for (const query of [``, `note`, `tag`]) {
        await field.fill(`>`)
        await expect(theme).toBeVisible()
        listed.push(...await paletteRows(page))
        await field.fill(query)
        await expect(theme).toHaveCount(0)
        listed.push(...await paletteRows(page))
      }
      expect(listed.filter((row) => NOTES_ROW.test(row))).toEqual([])
      expect(listed.some((row) => /^Tags\b/.test(row))).toBe(true)
      expect(listed.some((row) => row.startsWith(`New tag`))).toBe(true)
      expect(listed.some((row) => row.startsWith(`Connect an app`))).toBe(true)
    } finally {
      await cleanup(request, email)
    }
  })

  test.describe("with a website named", () => {
    // The service worker would answer `/config.json` from its copy instead of the test's.
    test.use({ serviceWorkers: "block" })

    test("the API token screens link the API reference, which the website has with the notes off", async ({ page, request }) => {
      test.setTimeout(120_000)
      const email = `e2e-notes-off-tokens-${uuidV7().slice(-8)}@example.com`
      const docsLink = `a[href*="/docs/api"]`
      // The stack names no website, and a product without one links no docs either: name one, so
      // the link shows for the website and not for a missing one.
      await page.route(`**/config.json`, async (route) => {
        const config = await (await route.fetch()).json()
        await route.fulfill({ json: { ...config, site: `www.example.com` } })
      })
      try {
        await signUpInPage(page, email, password, page.locator(`[data-e2e=shell-ws-status]`))

        const tokens = page.locator(`[data-e2e=api-tokens]`)
        await gotoApp(page, `${appBase}/profile/api-tokens`, tokens)
        await expect(page.locator(`[data-e2e=api-token-create-open]`)).toBeVisible()
        await expect(page.locator(`[data-e2e=app-connect-open]`)).toBeVisible()
        expect((await request.get(`${appBase}/authorize`)).status()).not.toBe(404)
        await expect(page.locator(docsLink).first()).toBeVisible()

        await gotoApp(page, `${appBase}/tokens/new`, page.locator(`[data-e2e=api-token-name]`))
        await expect(page.locator(docsLink).first()).toBeVisible()
      } finally {
        await cleanup(request, email)
      }
    })
  })

  test("/tags opens with no note count, and a tag can be made", async ({ page, request }) => {
    test.setTimeout(120_000)
    const email = `e2e-notes-off-tags-${uuidV7().slice(-8)}@example.com`
    try {
      const shell = page.locator(`[data-e2e=shell-ws-status]`)
      await signUpInPage(page, email, password, shell)

      await gotoApp(page, `${appBase}/tags/new`, page.locator(`[data-e2e=tag-name]`))
      await page.locator(`[data-e2e=tag-name]`).fill(`Groceries`)
      await page.locator(`[data-e2e=tag-save]`).click()
      await expect(page).toHaveURL(/\/tags\/[0-9a-f-]{36}$/)

      const list = page.locator(`[data-e2e=tag-list]`)
      await gotoApp(page, `${appBase}/tags`, list)
      await expect(page.getByRole(`heading`, { level: 1, name: `Tags` })).toBeVisible()
      await expect(list).toContainText(`Groceries`)
      await expect(page.locator(`[data-e2e=tag-note-count]`)).toHaveCount(0)
      await expect(page.locator(NOTES_LINK)).toHaveCount(0)

      // With no notes page to lead there, the account menu is the way to the tags.
      await page.locator(`[data-e2e=account-menu-button]`).click()
      await expect(page.getByRole(`menu`).locator(`a[href="/tags"]`)).toBeVisible()
    } finally {
      await cleanup(request, email)
    }
  })

  test("a signed-out approval link signs in, approves for one household with finance hints, and calls list_accounts", async ({ page, browser, playwright, context }) => {
    test.setTimeout(120_000)
    const email = `e2e-notes-off-mcp-${uuidV7().slice(-8)}@example.com`
    const redirectUrl = "https://assistant.invalid/oauth/callback"
    const state = uuidV7()
    const api = await playwright.request.newContext()
    const visitor = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: appBase })
    const copied = async (button: string) => {
      await page.getByRole("button", { name: button }).click()
      return page.evaluate(() => navigator.clipboard.readText())
    }
    await removeAccount(api, appBase, email)
    try {
      await newAccount(api, appBase, email)
      await newGroup(api, appBase, "Second household")

      await gotoApp(page, `${appBase}/sign-in`, page.locator(`[data-e2e=auth-form-login]`))
      await page.locator(`[data-e2e=auth-form-login]`).fill(email)
      await page.locator(`[data-e2e=auth-form-password]`).fill(approvalPassword)
      await page.locator(`[data-e2e=auth-form-submit]`).click()
      await expect(page).not.toHaveURL((url) => url.pathname === `/sign-in`)

      await gotoApp(page, `${appBase}/profile/api-tokens`, page.locator(`[data-e2e=api-tokens]`))
      await page.getByRole("link", { name: "Connect an app" }).click()
      await expect(page.locator(`[data-e2e=app-new-title]`)).toBeFocused()
      expect(await copied("Copy address")).toBe(mcpEndpoint)
      await page.locator(`[data-e2e=app-name]`).fill("Assistant")
      await page.locator(`[data-e2e=app-redirect]`).fill(redirectUrl)
      await page.locator(`[data-e2e=app-password]`).fill(approvalPassword)
      await page.locator(`[data-e2e=app-create]`).click()
      const client = {
        client_id: await copied("Copy client ID"),
        client_secret: await copied("Copy client secret"),
        token_endpoint_auth_method: "client_secret_post",
      }
      await page.locator(`[data-e2e=app-done]`).click()
      await expect(page.getByRole("button", { name: "Delete Assistant" })).toBeVisible()

      const { kept, oauth } = oauthClient(redirectUrl, state, client)
      const first = connectMcp(oauth)
      await expect(first.connected).rejects.toThrow(UnauthorizedError)
      const approval = String(kept.opens)
      expect(approval.startsWith(`${appBase}/authorize?`), approval).toBe(true)

      const approvalPage = await visitor.newPage()
      await approvalPage.goto(approval)
      await expect(approvalPage).toHaveURL((url) => url.pathname === `/sign-in`)
      await expect(approvalPage.getByText("Sign in to continue connecting the app.")).toBeVisible()
      await approvalPage.locator(`[data-e2e=auth-form-login]`).fill(email)
      await approvalPage.locator(`[data-e2e=auth-form-password]`).fill(approvalPassword)
      await approvalPage.locator(`[data-e2e=auth-form-submit]`).click()
      await expect(approvalPage).toHaveURL(approval)
      await expect(approvalPage.getByRole("heading", { level: 1 })).toContainText("Assistant")
      await expect(approvalPage.getByText(
        "It can read accounts, categories, entries and transfers. It can't change anything.",
      )).toBeVisible()
      await expect(approvalPage.getByText(
        "It can also add entries and transfers. It can't change or delete them.",
      )).toBeVisible()
      const overflow = await approvalPage.evaluate(() =>
        document.documentElement.scrollWidth > innerWidth
      )
      expect(overflow).toBe(false)

      await approvalPage.getByText("Second household", { exact: true }).click()
      await approvalPage.getByText("Read and write", { exact: true }).click()
      await approvalPage.locator(`[data-e2e=approval-password]`).fill(approvalPassword)
      const sentBack = approvalPage.waitForRequest((request) =>
        request.url().startsWith(redirectUrl)
      )
      await approvalPage.locator(`[data-e2e=approval-approve]`).click()
      const answer = new URL((await sentBack).url())
      expect(answer.searchParams.get("state")).toBe(state)
      await first.transport.finishAuth(answer.searchParams.get("code") ?? "")

      const second = connectMcp(oauth)
      await second.connected
      const listed = await second.client.callTool({ name: "list_accounts", arguments: {} })
      expect(listed.isError, JSON.stringify(listed)).toBeFalsy()
      expect(JSON.stringify(listed)).toContain("accounts")
      expect(JSON.stringify(listed)).toContain("notice")
    } finally {
      await visitor.close()
      await removeAccount(api, appBase, email, true)
      await api.dispose()
    }
  })
})

import type { APIRequestContext, Page } from "@playwright/test"
import { expect, test } from "./fixtures/stack.ts"
import { apiNotesOff, gotoApp, spaNotesOff } from "./fixtures/app.ts"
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
const password = "Passw0rd!"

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
        // The MCP server's only tools are the notes', so no app is offered or can be approved.
        await expect(page.locator(`[data-e2e=app-connect-open]`)).toHaveCount(0)
        expect((await request.get(`${appBase}/authorize`)).status()).toBe(404)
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
})

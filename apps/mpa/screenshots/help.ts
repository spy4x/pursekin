/**
 * Takes the pictures of the help pages (docs/pursekin/*.md, "Using Pursekin" in docs-list.ts) from
 * the running app, with the sample household capture.ts builds. Each screen is reached by the
 * buttons and field names its page tells a reader to use, so a renamed step fails the run.
 *
 * Needs what capture.ts needs, except ImageMagick and tar: screenshots/README.md, "Help pictures".
 */
import { Buffer } from "node:buffer"
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from "playwright"
import {
  answerTelegram,
  APP,
  cleanupPeople,
  encodeWebp,
  expectRates,
  expectTexts,
  MASTERS,
  openPage,
  seed,
  type Seeded,
  selectGroup,
  settle,
} from "./capture.ts"

const SHOTS = new URL(`../static/shots`, import.meta.url).pathname
const VIEWPORT = { width: 1100, height: 1000 }
const SCALE = 2

interface HelpShot {
  name: string
  /** The window, when the computer's table would be too small to read on a help page. */
  viewport?: typeof VIEWPORT
  /** The space the crop keeps around what it shows, in CSS pixels: 16 unless the shot says. */
  margin?: number
  /** Follows the page's steps, and returns what the picture shows, top and bottom included. */
  open(page: Page, seeded: Seeded): Promise<Locator[]>
}

const button = (scope: Page | Locator, name: string) =>
  scope.getByRole(`button`, { name, exact: true })
const link = (scope: Page | Locator, name: string) => scope.getByRole(`link`, { name, exact: true })

async function openGroup(page: Page) {
  await page.goto(`/overview`)
  await page.getByRole(`button`, { name: /^Group: / }).click()
  await page.getByRole(`menuitem`, { name: `All groups` }).click()
  await page.getByRole(`main`).getByRole(`link`, { name: /Sample household/ }).first().click()
}

/** Chooses `option` in the select called `label`, once the household's data has filled it. */
async function choose(page: Page, label: string, option: string) {
  const select = page.getByLabel(label)
  await select.locator(`option`, { hasText: option }).first().waitFor({ state: `attached` })
  await select.selectOption({ label: option })
}

/** A bank's CSV of the days before `now`, with an income and four expenses. */
function statement(now: Date): string {
  const rows = [
    [1, `City Supermarket`, `-64.18`],
    [2, `Metro ticket`, `-24.50`],
    [3, `Bakery on the Corner`, `-7.80`],
    [5, `Refund from the bookshop`, `18.90`],
    [6, `Weekend train`, `-46.00`],
  ] as const
  const day = (ago: number) =>
    new Date(now.valueOf() - ago * 24 * 3600_000).toISOString().slice(0, 10)
  return [`Date,Payee,Amount`, ...rows.map(([ago, who, sum]) => `${day(ago)},${who},${sum}`)]
    .join(`\n`)
}

const HELP_SHOTS: HelpShot[] = [
  {
    name: `help-first-steps`,
    async open(page) {
      await page.goto(`/accounts`)
      await link(page.getByRole(`main`), `Add account`).click()
      await page.getByLabel(/^Name/).fill(`Everyday account`)
      await page.getByLabel(`Kind`, { exact: true }).selectOption({ label: `Bank` })
      await page.getByLabel(/^Currency/).fill(`EUR`)
      await page.getByRole(`option`, { name: /EUR/ }).first().click()
      await page.getByLabel(`Starting balance`).fill(`1850.00`)
      return [
        page.getByLabel(/^Name/).locator(`xpath=../..`),
        button(page, `Create account`),
      ]
    },
  },
  {
    name: `help-accounts`,
    async open(page) {
      await page.goto(`/accounts`)
      const total = page.locator(`[data-e2e=accounts-total-amount]`)
      await total.waitFor()
      await expectTexts(page.getByRole(`main`), [
        `Bangkok account`,
        `London account`,
        `Salary account`,
        `Dollar savings`,
      ])
      return [
        page.getByRole(`heading`, { name: `Net worth` }),
        total,
        page.locator(`main li`).filter({ hasText: `Dollar savings` }),
      ]
    },
  },
  {
    name: `help-import-statement`,
    viewport: { width: 420, height: 1000 },
    // Less than the gap to the next row's card.
    margin: 11,
    async open(page, seeded) {
      await page.goto(`/accounts`)
      await link(page.getByRole(`main`), `Salary account`).click()
      await button(page, `More actions`).click()
      await page.getByRole(`menuitem`, { name: `Import a statement…` }).click()
      await choose(page, `Category for money out`, `Groceries`)
      await choose(page, `Category for money in`, `Salary`)
      await page.getByText(`Choose a file`).waitFor()
      await page.locator(`input[type=file]`).first()
        .setInputFiles({
          name: `statement.csv`,
          mimeType: `text/csv`,
          buffer: Buffer.from(statement(seeded.now)),
        })
      // A bank whose columns the group has not used yet: the page's step 5.
      await button(page, `Read again`).click()
      const review = page.locator(`[data-e2e=import-review]`)
      await review.waitFor()
      await review.evaluate((section) => {
        section.style.scrollMarginTop = `16px`
        section.scrollIntoView({ block: `start` })
      })
      const row = review.locator(`[data-e2e=import-review-row]`).first()
      await expectTexts(row, [`City Supermarket`, `Category`])
      return [review.getByRole(`heading`, { name: `Check the rows` }), row]
    },
  },
  {
    name: `help-transfers`,
    async open(page, seeded) {
      await page.goto(`/transfers/${seeded.transferId}`)
      const rate = page.locator(`[data-e2e=transfer-rate]`)
      await expectTexts(rate, [`Your own rate`, `1 EUR = 36.5 THB`])
      return [page.locator(`label[for=transfer-from]`), page.locator(`#transfer-from`), rate]
    },
  },
  {
    name: `help-budgets`,
    async open(page) {
      await page.goto(`/overview`)
      await link(page, `Change limits or see other months`).click()
      const list = page.locator(`[data-e2e=budgets-list]`)
      await list.getByText(`Travel`).waitFor()
      await expectTexts(list, [`Groceries`, `Rent`, `Travel`])
      return [list]
    },
  },
  {
    name: `help-share-household`,
    async open(page) {
      await openGroup(page)
      await page.getByRole(`tab`, { name: `Members` }).click()
      await link(page, `Invite`).click()
      await page.getByLabel(`Role`, { exact: true }).selectOption({ label: `Editor` })
      return [
        page.locator(`[data-e2e=invitation-form]`),
        button(page, `Create invitation`),
      ]
    },
  },
  {
    name: `help-telegram`,
    // The page behind the dialog stays out.
    margin: 0,
    async open(page, seeded) {
      await answerTelegram(page, seeded.now)
      await page.goto(`/profile`)
      await link(page.getByRole(`main`), `Notifications`).click()
      await button(page, `Link Telegram`).click()
      const dialog = page.locator(`[data-e2e=telegram-code-dialog]`)
      await page.locator(`[data-e2e=telegram-code]`).waitFor()
      await expectTexts(dialog, [`Open Telegram`, `Telegram on another device?`])
      return [dialog]
    },
  },
  {
    name: `help-export`,
    async open(page) {
      await openGroup(page)
      const more = button(page.getByRole(`main`), `More actions`)
      await more.click()
      const items = [`Export as JSON`, `Export as spreadsheets`]
      const menu = page.getByRole(`menu`)
      // Off the first item, to the one the page starts with.
      await page.keyboard.press(`ArrowDown`)
      await expectTexts(menu, items)
      return [more, menu]
    },
  },
]

/** The smallest box around `parts` with a margin, inside the window. */
async function boxAround(parts: Locator[], viewport: typeof VIEWPORT, margin = 16) {
  const boxes = await Promise.all(parts.map(async (part) => {
    const box = await part.boundingBox()
    if (!box) throw new Error(`a part of the picture is not on the screen: ${part}`)
    return box
  }))
  const x = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.x)) - margin))
  const y = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.y)) - margin))
  const right = Math.ceil(Math.max(...boxes.map((box) => box.x + box.width)) + margin)
  const bottom = Math.ceil(Math.max(...boxes.map((box) => box.y + box.height)) + margin)
  if (bottom > viewport.height) {
    throw new Error(`the picture ends below the window, at ${bottom} px`)
  }
  return { x, y, width: Math.min(right, viewport.width) - x, height: bottom - y }
}

async function capture(browser: Browser, contexts: BrowserContext[], seeded: Seeded) {
  for (const shot of HELP_SHOTS) {
    const viewport = shot.viewport ?? VIEWPORT
    const page = await openPage(browser, contexts, seeded, {
      theme: `light`,
      state: seeded.appState,
      baseURL: APP,
      device: { viewport, deviceScaleFactor: SCALE, isMobile: false, hasTouch: false },
    })
    await selectGroup(page, seeded.householdId)
    const parts = await shot.open(page, seeded)
    await settle(page)
    await expectRates(page)
    const clip = await boxAround(parts, viewport, shot.margin)
    const master = `${MASTERS}/${shot.name}.png`
    await page.screenshot({ path: master, animations: `disabled`, caret: `hide`, clip })
    const target = `${SHOTS}/${shot.name}.webp`
    if (!await encodeWebp(master, target, clip.width * SCALE, 70 * 1024)) {
      throw new Error(`${target} is over 70 KB at quality 50`)
    }
    console.log(`captured ${shot.name}: ${clip.width}×${clip.height}`)
    await page.context().close()
  }
}

if (import.meta.main) {
  await Deno.mkdir(MASTERS, { recursive: true })
  const browser = await chromium.launch()
  const contexts: BrowserContext[] = []
  try {
    const adaContext = await browser.newContext({ baseURL: APP })
    contexts.push(adaContext)
    const ada = await adaContext.newPage()
    await cleanupPeople(ada)
    try {
      await capture(browser, contexts, await seed(browser, contexts, ada))
    } finally {
      await cleanupPeople(ada)
    }
  } finally {
    await browser.close()
  }
}

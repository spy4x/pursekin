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
/** The computer's window the page's steps are followed in. */
const WINDOW = { width: 1100, height: 1000 }
/** The window a picture is taken in: so narrow that a phone does not shrink the app's text. */
const NARROW = { width: 300, height: 3600 }
/** The backdrop around the app, in CSS pixels. */
const BACKDROP = 13
/** Every picture's width in its own pixels. The website never draws one wider than that. */
const PICTURE_WIDTH = 496
const BUDGET = 60 * 1024

interface HelpShot {
  name: string
  /** The width of the picture's window, when the app cuts names off in the usual one. */
  width?: number
  /** The space the crop keeps around what it shows, in CSS pixels: 8 unless the shot says. */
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

/** The YNAB register of the import guide's example (docs/pursekin/import-from-another-app.md). */
const YNAB_REGISTER = [
  `Account,Date,Payee,Category Group/Category,Category Group,Category,Memo,Outflow,Inflow`,
  `Checking,03/15/2024,Cafe,Food: Eating out,Food,Eating out,,$12.34,$0.00`,
  `Checking,03/16/2024,Transfer : Savings,,,,,$100.00,$0.00`,
  `Savings,03/16/2024,Transfer : Checking,,,,,$0.00,$100.00`,
  `Checking,03/17/2024,Employer,Inflow: Ready to Assign,Inflow,Ready to Assign,,$0.00,"$1,500.00"`,
].join(`\n`)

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
        page.locator(`label`).filter({ hasText: /^Currency/ }),
        button(page, `Create account`),
      ]
    },
  },
  {
    name: `help-accounts`,
    width: 320,
    // Two whole rows, without the edge of the one above.
    margin: 0,
    async open(page) {
      await page.goto(`/accounts`)
      return [
        page.locator(`main li`).filter({ hasText: `London account` }),
        page.locator(`main li`).filter({ hasText: `Salary account` }),
      ]
    },
  },
  {
    name: `help-import-statement`,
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
      // The rows are cards there, and a table in the computer's window.
      await page.setViewportSize(NARROW)
      const row = review.locator(`[data-e2e=import-review-row]`).first()
      await expectTexts(row, [`City Supermarket`, `Category`])
      return [row.getByText(`Amount`, { exact: true }), row.getByRole(`combobox`)]
    },
  },
  {
    name: `help-import-from-another-app`,
    async open(page) {
      await page.goto(`/accounts`)
      await button(page.getByRole(`main`), `More actions`).click()
      await page.getByRole(`menuitem`, { name: `Import from another app…` }).click()
      await page.getByLabel(`Currency of the export`).fill(`USD`)
      await page.getByRole(`option`, { name: /USD/ }).first().click()
      await page.getByText(`Choose a file`).waitFor()
      await page.locator(`input[type=file]`).first().setInputFiles({
        name: `register.csv`,
        mimeType: `text/csv`,
        buffer: Buffer.from(YNAB_REGISTER),
      })
      const review = page.locator(`[data-e2e=import-review]`)
      await review.waitFor()
      // The rows are cards there, and a table in the computer's window.
      await page.setViewportSize(NARROW)
      const row = review.locator(`[data-e2e=import-review-row]`).first()
      await expectTexts(review, [`3 to import`, `New: Savings`])
      await expectTexts(row, [`-12.34`, `New: Checking`])
      return [row.getByText(`Kind`, { exact: true }), row.getByText(`New: Checking`)]
    },
  },
  {
    name: `help-transfers`,
    async open(page, seeded) {
      await page.goto(`/transfers/${seeded.transferId}`)
      const rate = page.locator(`[data-e2e=transfer-rate]`)
      await expectTexts(rate, [`Your own rate`, `1 EUR = 36.5 THB`])
      return [page.locator(`label[for=transfer-sent]`), page.locator(`#transfer-sent`), rate]
    },
  },
  {
    name: `help-budgets`,
    // Two whole rows, without the edge of the third.
    margin: 0,
    async open(page) {
      await page.goto(`/overview`)
      await link(page, `Change limits or see other months`).click()
      const list = page.locator(`[data-e2e=budgets-list]`)
      await list.getByText(`Travel`).waitFor()
      await expectTexts(list, [`Groceries`, `Rent`, `Travel`])
      const row = list.locator(`li`)
      return [row.filter({ hasText: `Groceries` }), row.filter({ hasText: `Rent` })]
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
        page.locator(`label`).filter({ hasText: /^Role/ }),
        page.getByText(/^Only the account that verified/),
      ]
    },
  },
  {
    name: `help-telegram`,
    margin: 12,
    async open(page, seeded) {
      await answerTelegram(page, seeded.now)
      await page.goto(`/profile`)
      await link(page.getByRole(`main`), `Notifications`).click()
      await button(page, `Link Telegram`).click()
      const dialog = page.locator(`[data-e2e=telegram-code-dialog]`)
      await page.locator(`[data-e2e=telegram-code]`).waitFor()
      await expectTexts(dialog, [`Open Telegram`, `Telegram on another device?`])
      return [
        dialog.getByRole(`heading`, { name: `Link Telegram` }),
        link(dialog, `Open Telegram`),
      ]
    },
  },
  {
    name: `help-export`,
    // The page behind the menu stays out.
    margin: 0,
    async open(page) {
      await openGroup(page)
      await button(page.getByRole(`main`), `More actions`).click()
      const menu = page.getByRole(`menu`)
      // Off the first item, to the one the page starts with.
      await page.keyboard.press(`ArrowDown`)
      return [`Export as JSON`, `Export as spreadsheets`, `Move all data…`]
        .map((name) => menu.getByRole(`menuitem`, { name }))
    },
  },
]

/** The smallest box around `parts` with a margin, inside the window. */
async function boxAround(parts: Locator[], window: typeof NARROW, margin = 8) {
  const boxes = await Promise.all(parts.map(async (part) => {
    const box = await part.boundingBox()
    if (!box) throw new Error(`a part of the picture is not on the screen: ${part}`)
    return box
  }))
  const x = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.x)) - margin))
  const y = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.y)) - margin))
  const right = Math.ceil(Math.max(...boxes.map((box) => box.x + box.width)) + margin)
  const bottom = Math.ceil(Math.max(...boxes.map((box) => box.y + box.height)) + margin)
  if (bottom > window.height) {
    throw new Error(`the picture ends below the window, at ${bottom} px`)
  }
  return { x, y, width: Math.min(right, window.width) - x, height: bottom - y }
}

/**
 * Puts the picture of the app on a card with a border, on a backdrop in the brand's tint, so nobody
 * takes a form in it for one they can fill in. The app's own page draws it, for its brand colour.
 */
async function frame(
  page: Page,
  app: Buffer,
  size: { width: number; height: number },
  frameWidth: number,
  path: string,
) {
  await page.evaluate(
    (html) => document.body.innerHTML = html,
    `
      <div id="frame" style="width: ${frameWidth}px; box-sizing: border-box; padding: ${BACKDROP}px;
        background: color-mix(in oklab, var(--color-primary) 22%, white)">
        <img src="data:image/png;base64,${app.toString(`base64`)}" alt="" style="display: block;
          width: ${size.width}px; height: ${size.height}px; margin: 0 auto; border-radius: 10px;
          outline: 1px solid color-mix(in oklab, var(--color-primary) 45%, white)">
      </div>`,
  )
  const box = page.locator(`#frame`)
  await box.screenshot({ path })
  return (await box.boundingBox())!
}

async function capture(browser: Browser, contexts: BrowserContext[], seeded: Seeded) {
  for (const shot of HELP_SHOTS) {
    const narrow = { ...NARROW, width: shot.width ?? NARROW.width }
    // The app's own margin at both sides is 16 px, of which a crop keeps 8.
    const frameWidth = narrow.width - 16 + 2 * BACKDROP
    const scale = PICTURE_WIDTH / frameWidth
    const page = await openPage(browser, contexts, seeded, {
      theme: `light`,
      state: seeded.appState,
      baseURL: APP,
      device: { viewport: WINDOW, deviceScaleFactor: scale, isMobile: false, hasTouch: false },
    })
    await selectGroup(page, seeded.householdId)
    const parts = await shot.open(page, seeded)
    await page.setViewportSize(narrow)
    await settle(page)
    await expectRates(page)
    const clip = await boxAround(parts, narrow, shot.margin)
    const app = await page.screenshot({ animations: `disabled`, caret: `hide`, clip })
    const master = `${MASTERS}/${shot.name}.png`
    const { height } = await frame(page, app, clip, frameWidth, master)
    const target = `${SHOTS}/${shot.name}.webp`
    if (!await encodeWebp(master, target, PICTURE_WIDTH, BUDGET)) {
      throw new Error(`${target} is over ${BUDGET} bytes at quality 50`)
    }
    console.log(`captured ${shot.name}: ${PICTURE_WIDTH}×${Math.round(height * scale)}`)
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

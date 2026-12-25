/**
 * Checks readVisibleText in real Chromium where CSS transitions and page-level editability behave
 * differently from happy-dom.
 */
import { expect, test } from "@playwright/test"
import { readVisibleText } from "../apps/extension/src/page-text.ts"

test(`hides fields immediately even with allow-discrete transitions`, async ({ page }) => {
  await page.setContent(`
    <style>
      select, textarea, .ed { transition: all 1s allow-discrete; }
      .ed-display { transition: display 1s allow-discrete; }
    </style>
    <p>Total: EUR 12.50</p>
    <select><option>Visa ending 4242</option></select>
    <textarea style="transition: opacity 200ms; color: red">1 Home Street</textarea>
    <div class="ed" contenteditable="true">typed-secret-1</div>
    <div class="ed-display" contenteditable="true">typed-secret-2</div>
  `)

  const result = await page.evaluate(readVisibleText)
  const styles = await page.evaluate(() => ({
    select: document.querySelector(`select`)?.getAttribute(`style`),
    textarea: document.querySelector(`textarea`)?.getAttribute(`style`),
    ed: document.querySelector(`.ed`)?.getAttribute(`style`),
    edDisplay: document.querySelector(`.ed-display`)?.getAttribute(`style`),
  }))

  expect(result).toContain(`Total: EUR 12.50`)
  expect(result).not.toContain(`Visa ending 4242`)
  expect(result).not.toContain(`1 Home Street`)
  expect(result).not.toContain(`typed-secret`)
  expect(styles).toEqual({
    select: null,
    textarea: `transition: opacity 200ms; color: red`,
    ed: null,
    edDisplay: null,
  })
})

test(`returns nothing for editable pages and reads non-editable bodies`, async ({ page }) => {
  for (
    const html of [
      `<body contenteditable="true"><p>Private note $12.50</p></body>`,
      `<body contenteditable="plaintext-only"><p>Private note $12.50</p></body>`,
      `<html contenteditable="true"><body><p>Private note $12.50</p></body></html>`,
    ]
  ) {
    await page.setContent(html)
    expect(await page.evaluate(readVisibleText)).toBe(``)
  }

  await page.setContent(`<body><p>Private note $12.50</p></body>`)
  await page.evaluate(() => {
    document.designMode = `on`
  })
  try {
    expect(await page.evaluate(readVisibleText)).toBe(``)
  } finally {
    await page.evaluate(() => {
      document.designMode = `off`
    })
  }

  await page.setContent(`<body contenteditable="false"><p>Total: EUR 12.50</p></body>`)
  expect(await page.evaluate(readVisibleText)).toContain(`Total: EUR 12.50`)
})

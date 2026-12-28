/**
 * The most page text the popup reads and sends: the server's AI provider sees no more
 * (docs/token-api.md, "Read a purchase from a page").
 */
export const PAGE_TEXT_MAX_CHARS = 20_000

/**
 * The page's visible text, cut to {@link PAGE_TEXT_MAX_CHARS}: what the person sees, never a
 * cookie, the address or what a form field holds. `innerText` has no `<input>`'s value, but it has
 * every option of a `<select>`, picked or not, and the text of an editable area. An editable page
 * returns nothing, because hiding `body` would make Chromium fall back to `textContent`. Dropdowns,
 * text areas and editable areas have transitions turned off and are hidden while it is read, and
 * their `style` attributes are put back before the page can paint. Runs in the shop's page through
 * `executeScript`, which sends the function's source alone: it may use nothing from outside its
 * body, not even the constant.
 */
export function readVisibleText(): string {
  if (
    !document.body || document.body.isContentEditable ||
    document.body.matches(`[contenteditable]:not([contenteditable="false"])`)
  ) return ``
  const styles = new Map<HTMLElement, string | null>()
  try {
    for (
      const field of document.body.querySelectorAll<HTMLElement>(
        `select, textarea, [contenteditable]:not([contenteditable="false"])`,
      )
    ) {
      styles.set(field, field.getAttribute(`style`))
      field.style.setProperty(`transition`, `none`, `important`)
      field.style.setProperty(`display`, `none`, `important`)
    }
    return document.body.innerText.slice(0, 20_000)
  } finally {
    for (const [field, style] of styles) {
      // Set first, also when absent: Chromium's removeAttribute alone leaves an empty `style`.
      field.setAttribute(`style`, style ?? ``)
      if (style === null) field.removeAttribute(`style`)
    }
  }
}

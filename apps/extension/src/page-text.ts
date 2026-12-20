/**
 * The most page text the popup reads and sends: the server's AI provider sees no more
 * (docs/token-api.md, "Read a purchase from a page").
 */
export const PAGE_TEXT_MAX_CHARS = 20_000

/**
 * The page's visible text, cut to {@link PAGE_TEXT_MAX_CHARS}: what the person sees, never a
 * cookie, the address or a form field's value. `innerText` holds no `<input>`'s value. A
 * `<textarea>`'s first text is its child text: Chromium leaves it out of `innerText`, other engines
 * (happy-dom) put it in, so it is cut out wherever it shows. Runs in the shop's page through
 * `executeScript`, which sends the function's source alone: it may use nothing from outside its
 * body, not even the constant.
 */
export function readVisibleText(): string {
  let text = document.body.innerText
  for (const field of document.body.querySelectorAll(`textarea`)) {
    if (field.textContent) text = text.split(field.textContent).join(``)
  }
  return text.slice(0, 20_000)
}

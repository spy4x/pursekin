import type { ComponentChildren } from "preact"

/**
 * What needs an element of its own in a text: a Mac shortcut, which is the Command sign and the key
 * after it, such as `⌘K`, and the licence's name.
 */
const INLINE = /(⌘\w+|AGPL-3\.0)/

/**
 * `text` with each Mac shortcut in a left-to-right `<kbd>`, and the licence's name kept on one line.
 * The Command sign has no direction of its own, so a right-to-left sentence puts it after its key
 * ("K⌘"); the `<kbd>` keeps "⌘K" in order and in the text's own font. A browser may break a line
 * after the hyphen in "AGPL-3.0".
 */
export function inlineText(text: string): ComponentChildren {
  const parts = text.split(INLINE)
  if (parts.length === 1) return text
  return parts.map((part, index) => {
    if (index % 2 === 0) return part
    return part.startsWith(`⌘`)
      ? <kbd key={index} dir="ltr" class="font-[inherit]">{part}</kbd>
      : <span key={index} class="whitespace-nowrap">{part}</span>
  })
}

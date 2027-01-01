import type { JSX } from "preact"
import { IconArrowRight } from "@spy4x/preact-icons"
import { LINK } from "./page-section.tsx"

/**
 * A link alone on its line that leads to another page. Other attributes go to the `<a>`. When the
 * text wraps, the arrow follows its last word: U+FEFF, a space of no width that never breaks, ties
 * the two together.
 */
export function ArrowLink(
  { children, ...attributes }: Omit<JSX.IntrinsicElements["a"], "class">,
): JSX.Element {
  return (
    <a {...attributes} class={`${LINK} w-fit`}>
      <span>
        {children}
        <span class="whitespace-nowrap">
          {`\uFEFF`}
          <IconArrowRight class="ms-1 inline size-4 align-[-0.1875em]" aria-hidden="true" />
        </span>
      </span>
    </a>
  )
}

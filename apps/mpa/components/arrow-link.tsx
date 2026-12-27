import type { JSX } from "preact"
import { IconArrowRight } from "@spy4x/preact-icons"
import { LINK } from "./page-section.tsx"

/** A link alone on its line that leads to another page. Other attributes go to the `<a>`. */
export function ArrowLink(
  { children, ...attributes }: Omit<JSX.IntrinsicElements["a"], "class">,
): JSX.Element {
  return (
    <a {...attributes} class={`${LINK} self-start`}>
      {children} <IconArrowRight class="size-4 shrink-0" aria-hidden="true" />
    </a>
  )
}

import { Button, type ButtonVariant } from "@spy4x/preact-ui/button"
import { useSite } from "../use-site.tsx"

/**
 * The public demo button, counted with the page or section it was pressed on (`from`, such as
 * `for-expats` or `hero`). Defaults to the primary filled variant.
 */
export function DemoButton(
  { demo, from, e2e, variant, describedBy }: {
    demo: string
    from: string
    e2e: string
    variant?: ButtonVariant
    describedBy?: string
  },
) {
  const { t } = useSite()
  // Declared apart: `ButtonLinkProps` passes `data-*` through, but an object literal written in
  // place would fail TypeScript's excess-property check on the hyphenated names.
  const link = {
    href: demo,
    rel: `nofollow`,
    size: `lg` as const,
    ...(variant !== undefined ? { variant } : {}),
    class: `w-full sm:w-auto`,
    children: t.t(`AudiencePage.demo`),
    ...(describedBy !== undefined ? { "aria-describedby": describedBy } : {}),
    "data-e2e": e2e,
    "data-umami-event": `try-demo`,
    "data-umami-event-from": from,
  }
  return <Button {...link} />
}

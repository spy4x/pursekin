import { Button } from "@spy4x/preact-ui/button"
import { useSite } from "../use-site.tsx"

/**
 * A page's one filled button: the public demo, counted with the page it was pressed on (`from`,
 * such as `for-expats`).
 */
export function DemoButton({ demo, from, e2e }: { demo: string; from: string; e2e: string }) {
  const { t } = useSite()
  // Declared apart: `ButtonLinkProps` passes `data-*` through, but an object literal written in
  // place would fail TypeScript's excess-property check on the hyphenated names.
  const link = {
    href: demo,
    rel: `nofollow`,
    size: `lg` as const,
    // `lg` alone is 40 px tall; a touch target needs 44.
    class: `min-h-11 w-full sm:w-auto`,
    children: t.t(`AudiencePage.demo`),
    "data-e2e": e2e,
    "data-umami-event": `try-demo`,
    "data-umami-event-from": from,
  }
  return <Button {...link} />
}

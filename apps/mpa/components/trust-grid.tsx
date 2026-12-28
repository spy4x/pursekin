import type { JSX } from "preact"
import { useSite } from "../use-site.tsx"

/** One answer of a {@link TrustGrid}, by its catalog keys. */
export interface TrustItem {
  title: string
  text: string
}

/** What a careful person asks, two answers a row from a tablet up, each under its own `h3`. */
export function TrustGrid({ items }: { items: readonly TrustItem[] }): JSX.Element {
  const { t } = useSite()
  return (
    <div class="grid gap-8 md:grid-cols-2 md:gap-x-12">
      {items.map(({ title, text }) => (
        <div key={title} class="flex max-w-lg flex-col gap-2">
          <h3 class="text-lg font-semibold">{t.t(title)}</h3>
          <p class="text-muted text-pretty">{t.t(text)}</p>
        </div>
      ))}
    </div>
  )
}

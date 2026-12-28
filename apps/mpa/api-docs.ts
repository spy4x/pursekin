import { type RenderedMarkdown, renderMarkdown } from "@spy4x/platform/universal/markdown"
import source from "../../docs/token-api.md" with { type: "text" }
import { API_DOCS_PATH } from "@ui/shell/progressive.tsx"
import { SITE_NAME } from "./brand.ts"

export { API_DOCS_PATH }

/** The file the reference is written in, from the repository's root. */
export const API_DOCS_SOURCE = `docs/token-api.md`

/** The origin the reference's examples use; the page puts the product's own in its place. */
export const EXAMPLE_ORIGIN = `https://app.example.com`

/** The reference's title, summary and the date its text last changed. */
export const API_DOCS_HEAD = {
  title: `${SITE_NAME} API reference: personal API tokens`,
  description:
    `Read accounts, categories, entries and transfers, and create entries, transfers and ` +
    `repeating entries, from a script. Endpoints, limits and every error.`,
  updated: `2026-12-23`,
} as const

/**
 * What the reference says about plans, which a copy with billing off leaves out. It is cut here, not
 * between `<!-- cloud -->` markers in the file, whose lines have no room for them.
 */
const PLAN_PASSAGES =
  /\s+and what its plan allows|, whatever the group's plan,|^- \*\*402\*\* `PLAN_LIMIT_REACHED`:.*\n(?: {2}.*\n)*/gm

/**
 * The reference as HTML, with the examples' origin replaced by `apiOrigin`, the host the API
 * answers on. The file's `#` heading is left out: the page draws its own. With `billing` off the
 * passages about plans are left out.
 */
export function renderApiDocs(apiOrigin: string, billing = true): RenderedMarkdown {
  const text = billing ? source : source.replace(PLAN_PASSAGES, ``)
  const body = text.replace(/^# .*\n/, ``).replaceAll(
    EXAMPLE_ORIGIN,
    apiOrigin,
  )
  return renderMarkdown(body)
}

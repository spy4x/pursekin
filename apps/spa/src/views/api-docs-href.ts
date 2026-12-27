import { API_DOCS_PATH, apiDocsOn } from "@ui/shell/progressive.tsx"

/**
 * The API reference on the website at `site`, or `null` when the product has no website or
 * the reference is off (`apiDocsOn`), which Pursekin never is.
 */
export function apiDocsHref(site: string | null, notes: boolean): string | null {
  return site === null || !apiDocsOn(notes) ? null : `${site}${API_DOCS_PATH}`
}

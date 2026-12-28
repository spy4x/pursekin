/** The help pages the app links to, by their slug under `/docs` (`apps/mpa/docs-list.ts`). */
export const HELP_SLUGS = {
  accounts: `accounts`,
  budgets: `household-budgets`,
  importStatement: `import-statement`,
} as const

/** A help page on the website at `site`, or `null` when the server runs no website. */
export function helpHref(
  site: string | null,
  slug: typeof HELP_SLUGS[keyof typeof HELP_SLUGS],
): string | null {
  return site === null ? null : `${site}/docs/${slug}`
}

/**
 * Reads the search insights' switch (docs/search-insights.md): only `SEARCH_INSIGHTS=true`
 * mounts `POST /api/search-events`. Anything else, unset included, leaves it out: Pursekin holds
 * private financial data, so it stores no query until the operator asks for it. Seed's default is
 * the opposite.
 */
export function isSearchInsightsOn(env: { get(name: string): string | undefined }): boolean {
  return env.get(`SEARCH_INSIGHTS`)?.trim() === `true`
}

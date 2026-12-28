/**
 * Facts about the repository that /features states, counted from the files when Vite builds the
 * site (`vite.config.ts`), so a number never falls behind the code. Without a Vite build, as under `deno test`, nothing was counted and the page leaves the fact out.
 *
 * Only the folders the image's build context holds are counted (`.dockerignore`): the image builds
 * the site, and a number counted elsewhere would differ from the one a visitor is shown.
 */

import type { Translator } from "@spy4x/platform/universal/i18n"

/** Replaced with numbers by Vite's `define` (`vite.config.ts`). */
declare const __SEED_BROWSER_SUITES__: number | undefined

/** The folder of the browser test suites, `e2e/<name>.e2e.ts` (`isBrowserSuite`). */
export const BROWSER_SUITE_FOLDER = `e2e`

/**
 * The `walk` patterns that skip a `node_modules` or `dist` folder below `root` (an absolute path
 * ending in a separator). `walk` tests the absolute path, so the root's own folders stay counted.
 */
export function skipPatterns(root: string): RegExp[] {
  const escaped = root.replace(/[\\^$.*+?()[\]{}|]/g, `\\$&`)
  return [new RegExp(`^${escaped}(?:.*[/\\\\])?(?:node_modules|dist)(?:[/\\\\]|$)`)]
}

/** Whether `path`, relative to the repository root, is a browser test suite. */
export function isBrowserSuite(path: string): boolean {
  return /^e2e\/[^/]+\.e2e\.ts$/.test(path)
}

/** How many of `paths` are browser test suites. */
export function countBrowserSuites(paths: Iterable<string>): number {
  return [...paths].filter(isBrowserSuite).length
}

/** The browser test suites when the site was built; `undefined` without a build. */
export const BROWSER_SUITE_COUNT: number | undefined = typeof __SEED_BROWSER_SUITES__ === `number`
  ? __SEED_BROWSER_SUITES__
  : undefined

/** The Quality section's lead, with the browser suites counted at build, or none. */
export function qualityLead(t: Translator<string>): string {
  return BROWSER_SUITE_COUNT === undefined
    ? t.t(`FeatureQuality.leadUncounted`)
    : t.t(`FeatureQuality.lead`, { count: BROWSER_SUITE_COUNT })
}

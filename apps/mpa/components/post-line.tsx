import type { JSX } from "preact"
import { postAddress } from "../blog.ts"
import { useSite } from "../use-site.tsx"

/** One sentence that sends a reader of a page to a blog post: `link` is the linked part. */
interface PostLine {
  slug: string
  before: string
  link: string
}

/**
 * The page paths that name a blog post, and how. The words are English and not in the `site`
 * catalog, because the posts exist in English only.
 */
export const POST_LINES = {
  "/alternatives": {
    slug: `best-self-hosted-budget-apps`,
    before: `Want to host it yourself? Read about the`,
    link: `best self-hosted budget apps`,
  },
  "/alternatives/ynab-multiple-currencies": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `Staying on YNAB? Read`,
    link: `how to use multiple currencies in YNAB`,
  },
  "/alternatives/actual-budget": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `Staying on Actual Budget with more than one currency? See`,
    link: `how the Actual Budget workaround plays out over a month`,
  },
  "/alternatives/firefly-iii-vs-actual-budget-vs-sure": {
    slug: `best-self-hosted-budget-apps`,
    before: `For a wider list that includes ezBookkeeping, see`,
    link: `the best self-hosted budget apps`,
  },
  "/features/multi-currency": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `From the blog:`,
    link: `does YNAB support multiple currencies?`,
  },
  "/features/budgets": {
    slug: `envelope-vs-zero-based-budgeting`,
    before: `Not sure which method suits you? Compare`,
    link: `envelope budgeting vs zero-based budgeting`,
  },
  "/features/self-hosting": {
    slug: `best-self-hosted-budget-apps`,
    before: `Still choosing what to host? Here you can`,
    link: `compare the best self-hosted budget apps`,
  },
  "/for/couples": {
    slug: `envelope-vs-zero-based-budgeting`,
    before: `Sharing one grocery budget? See`,
    link: `how envelopes and zero-based budgeting handle the same month`,
  },
  "/for/expats": {
    slug: `does-ynab-support-multiple-currencies`,
    before: `From the blog:`,
    link: `budgeting in two currencies with YNAB`,
  },
} as const satisfies Readonly<Record<string, PostLine>>

/**
 * The line of the page at `path` ({@link POST_LINES}), or nothing: for a page without one, and
 * unless `live` (`State.livePosts`) holds the post in the page's own language. So a German page,
 * and a website whose blog lacks the post, never link to it.
 */
export function PostLine(
  { path, live }: { path: string; live: ReadonlySet<string> | undefined },
): JSX.Element | null {
  const { language } = useSite()
  const line = (POST_LINES as Readonly<Record<string, PostLine>>)[path]
  if (!line) return null
  const address = postAddress({ language, slug: line.slug })
  if (!live?.has(address)) return null
  return (
    <p class="text-pretty" data-e2e="post-line">
      {line.before}{" "}
      <a href={address} class="font-medium text-primary underline underline-offset-4">
        {line.link}
      </a>
      {line.link.endsWith(`?`) ? `` : `.`}
    </p>
  )
}

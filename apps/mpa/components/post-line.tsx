import type { JSX } from "preact"
import { postAddress } from "../blog.ts"
import { localePath } from "../languages.ts"
import { useSite } from "../use-site.tsx"

/** One sentence that sends a reader of a page to a blog post: `link` is the linked part. */
interface PostLine {
  slug: string
  before: string
  link: string
}

/**
 * The page addresses that name a blog post, and how. A German or Russian page has its own line
 * under its `/de` or `/ru` address. The words are not in the `site` catalog, because each post exists
 * in one language only.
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
  "/de/alternatives": {
    slug: `finanzguru-alternative-open-source`,
    before: `Du kommst von einer deutschen App? Lies den Vergleich:`,
    link: `Finanzguru-Alternativen mit Open Source`,
  },
  "/de/for/couples": {
    slug: `finanzguru-alternative-open-source`,
    before: `Ihr nutzt heute Finanzguru? Hier stehen die`,
    link: `Finanzguru-Alternativen im Vergleich`,
  },
  "/ru/features/budgets": {
    slug: `kak-vesti-semeynyy-byudzhet`,
    before: `Не знаете, какие лимиты поставить? Прочитайте,`,
    link: `как вести семейный бюджет, с таблицей и примером на месяц`,
  },
  "/ru/for/couples": {
    slug: `kak-vesti-semeynyy-byudzhet`,
    before: `Доходы разные? Вот`,
    link: `три способа складываться на общие расходы, с расчётом`,
  },
  "/ru/for/families": {
    slug: `kak-vesti-semeynyy-byudzhet`,
    before: `Начинаете с нуля? Посмотрите,`,
    link: `как вести семейный бюджет в таблице`,
  },
  "/de/alternatives/firefly-iii-vs-actual-budget-vs-sure": {
    slug: `haushaltsbuch-selbst-hosten`,
    before: `Was Strom und Server im Monat kosten, steht hier:`,
    link: `Haushaltsbuch selbst hosten`,
  },
  "/de/features/self-hosting": {
    slug: `haushaltsbuch-selbst-hosten`,
    before: `Du überlegst noch? Hier steht,`,
    link: `was es kostet, ein Haushaltsbuch selbst zu hosten`,
  },
} as const satisfies Readonly<Record<string, PostLine>>

/**
 * The line of the page at `path` ({@link POST_LINES}), or nothing: for a page without one, and
 * unless `live` (`State.livePosts`) holds the post in the page's own language. So a page never links
 * to a post in another language, nor to one the website's blog lacks.
 */
export function PostLine(
  { path, live }: { path: string; live: ReadonlySet<string> | undefined },
): JSX.Element | null {
  const { language } = useSite()
  const line = (POST_LINES as Readonly<Record<string, PostLine>>)[localePath(language, path)]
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

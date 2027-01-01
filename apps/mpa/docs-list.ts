/**
 * The guides Pursekin's website publishes at `/docs/<slug>`, and the address their pointer lines
 * name: Pursekin's own guides, for a person who uses it and one who runs it, none of Seed's.
 * Pursekin owns this file (`.seed/skip`, `docs/start-a-product.md`, "The product's own guides");
 * `docs-site.ts` renders them.
 *
 * @module
 */
import type { PublishedDocGroup } from "./docs-site.ts"
import accounts from "../../docs/pursekin/accounts.md" with { type: "text" }
import backups from "../../docs/pursekin/backups.md" with { type: "text" }
import exchangeRates from "../../docs/pursekin/exchange-rates.md" with { type: "text" }
import exportAndLeave from "../../docs/pursekin/export-and-leave.md" with { type: "text" }
import firstSteps from "../../docs/pursekin/first-steps.md" with { type: "text" }
import householdBudgets from "../../docs/pursekin/household-budgets.md" with { type: "text" }
import importFromAnotherApp from "../../docs/pursekin/import-from-another-app.md" with {
  type: "text",
}
import importStatement from "../../docs/pursekin/import-statement.md" with { type: "text" }
import selfHost from "../../docs/pursekin/self-host.md" with { type: "text" }
import shareHousehold from "../../docs/pursekin/share-household.md" with { type: "text" }
import telegramExpenses from "../../docs/pursekin/telegram-expenses.md" with { type: "text" }
import transfers from "../../docs/pursekin/transfers.md" with { type: "text" }
import upgrade from "../../docs/pursekin/upgrade.md" with { type: "text" }

/** The address of the website the guides' own pointer lines name (`docs/pursekin/*.md`). */
export const DOCS_SITE_ORIGIN = `https://pursekin.com`

/**
 * The docs index's words: its title and description, which its head, the sitemap and `llms.txt`
 * show, and the intro under its heading, where a part in backticks is drawn as code. The index puts
 * the first guide of `PUBLISHED_DOCS` above the groups, as the way in for a new reader.
 */
export const DOCS_INDEX = {
  title: `Pursekin docs: use it, or run it on your own server`,
  description:
    `How to add accounts, import a bank statement, set a budget and share it in Pursekin, and how to run it on your own server.`,
  intro:
    `How to add accounts, import a bank statement, set a budget and share it, and how to run Pursekin on your own server. The same guides as the repository's \`docs\` folder.`,
}

/** First steps on a copy that sells nothing names the copy's own server first. */
function firstStepsSelfHosted(text: string): string {
  return text.replace(
    /(\[app\.pursekin\.com\]\([^)]*\)), or on (the server of\s+[^.]+)\./,
    `$2, or on $1.`,
  )
}

/**
 * The guides the website publishes, in reading order. Every other file under `docs/` stays in the
 * repository only. A file listed here needs its import above, its line in `.dockerignore` and
 * `infra/deploy/include.txt`, and the pointer line at its top (`docs-site.test.ts` and
 * `tests/dockerignore.test.ts` check all four).
 */
export const PUBLISHED_DOCS: readonly PublishedDocGroup[] = [
  {
    title: `Using Pursekin`,
    docs: [
      {
        file: `docs/pursekin/first-steps.md`,
        slug: `first-steps`,
        text: firstSteps,
        selfHosted: firstStepsSelfHosted,
        summary: `Choose your currency, add an account and write down an expense.`,
      },
      {
        file: `docs/pursekin/accounts.md`,
        slug: `accounts`,
        text: accounts,
        summary: `One account for each place your money sits, in any currency.`,
      },
      {
        file: `docs/pursekin/import-statement.md`,
        slug: `import-statement`,
        text: importStatement,
        summary: `Bring in the file from your bank, check the rows, undo it if needed.`,
      },
      {
        file: `docs/pursekin/import-from-another-app.md`,
        slug: `import-from-another-app`,
        text: importFromAnotherApp,
        summary: `Bring your history over from YNAB, Firefly III, Actual Budget and others.`,
      },
      {
        file: `docs/pursekin/transfers.md`,
        slug: `transfers`,
        text: transfers,
        summary: `Move money between accounts and keep the rate your bank gave.`,
      },
      {
        file: `docs/pursekin/household-budgets.md`,
        slug: `household-budgets`,
        text: householdBudgets,
        summary: `Set a limit on a category, or give every euro an envelope.`,
      },
      {
        file: `docs/pursekin/share-household.md`,
        slug: `share-household`,
        text: shareHousehold,
        summary: `Invite your partner with a link and choose what they can change.`,
      },
      {
        file: `docs/pursekin/telegram-expenses.md`,
        slug: `telegram-expenses`,
        text: telegramExpenses,
        summary: `Link Telegram once, then send the bot what you spent.`,
      },
      {
        file: `docs/pursekin/export-and-leave.md`,
        slug: `export-and-leave`,
        text: exportAndLeave,
        summary:
          `Download everything<!-- cloud -->, cancel the plan<!-- /cloud -->, then delete the account.`,
      },
    ],
  },
  {
    title: `Self-hosting`,
    docs: [
      {
        file: `docs/pursekin/self-host.md`,
        slug: `self-host`,
        text: selfHost,
        summary: `Run Pursekin for your household on your own server.`,
      },
      {
        file: `docs/pursekin/upgrade.md`,
        slug: `upgrade`,
        text: upgrade,
        summary: `Move to a newer release and keep your records.`,
      },
      {
        file: `docs/pursekin/backups.md`,
        slug: `backups`,
        text: backups,
        summary: `Turn on the daily backup, check it ran, and rehearse a restore.`,
      },
    ],
  },
  {
    title: `Reference`,
    docs: [
      {
        file: `docs/pursekin/exchange-rates.md`,
        slug: `exchange-rates`,
        text: exchangeRates,
        summary: `Where rates and coin prices come from, and how a rate is chosen.`,
      },
    ],
  },
]

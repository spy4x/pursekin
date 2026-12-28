// Seed's own site: see docs/start-a-product.md
/**
 * The tiers of `/features`: what works in Pursekin today, each feature with its facts, "Not built
 * yet" items and "where in the code" link, every word a key of the `site` catalog.
 *
 * @module
 */
import type { FeatureSectionProps, FeatureTierProps } from "./components/features-section.tsx"
import { DeployVisual } from "./components/features-visuals.tsx"
import { FeatureLoop } from "./components/feature-loop.tsx"
import { source } from "./features-data.tsx"
import { inlineText } from "./components/inline-text.tsx"
import { languageList } from "./languages.ts"
import { REPOSITORY_URL } from "./site.tsx"
import type { Site } from "./use-site.tsx"

/** The repository's issue `number` on GitHub, for a "Not built yet" item. */
function issue(number: number): string {
  return `${REPOSITORY_URL}/issues/${number}`
}

/** A feature as the page lists it, without the side its picture goes on: the tier decides that. */
export type Feature =
  & Omit<FeatureSectionProps, "flip">
  & Required<
    Pick<FeatureSectionProps, "facts" | "code">
  >
  & {
    nav: string
  }

/** One group of features with its heading, status line and features, in page order. */
export interface Tier extends Omit<FeatureTierProps, "children"> {
  features: readonly Feature[]
}

/**
 * What works in Pursekin today, one tier, each claim checked against the code on 2026-11-16, the
 * currencies, households, live sync and self-hosting sections on 2026-11-18, and the transfers,
 * budgets and Telegram bot sections on 2026-11-19, and the statement import section on
 * 2026-12-01, and the Telegram bot section again on 2026-12-05, and the goals section on
 * 2026-12-16, and the AI review section on 2026-12-22, and the no bank login section on
 * 2026-12-28; the "where in the code" link of each section points at it. Without `billing`
 * (`State.billing`) the facts about the paid plan are left out.
 */
export function tiers({ t, language }: Site, billing = true): readonly Tier[] {
  return [
    {
      id: `settled`,
      eyebrow: t.t(`FeatureTierSettled.eyebrow`),
      title: t.t(`FeatureTierSettled.title`),
      lead: t.t(`FeatureTierSettled.lead`),
      status: t.t(`FeatureTierSettled.status`),
      features: [
        {
          id: `accounts`,
          nav: t.t(`FeatureAccounts.nav`),
          title: t.t(`FeatureAccounts.title`),
          lead: t.t(`FeatureAccounts.lead`),
          facts: [
            t.t(`FeatureAccounts.fact1`),
            t.t(`FeatureAccounts.fact2`),
            t.t(`FeatureAccounts.fact3`),
          ],
          code: { label: t.t(`FeatureAccounts.code`), href: source(`libs/domain/accounts/`) },
        },
        {
          id: `categories`,
          nav: t.t(`FeatureCategories.nav`),
          title: t.t(`FeatureCategories.title`),
          lead: t.t(`FeatureCategories.lead`),
          facts: [
            t.t(`FeatureCategories.fact1`),
            t.t(`FeatureCategories.fact2`),
            t.t(`FeatureCategories.fact3`),
          ],
          code: {
            label: t.t(`FeatureCategories.code`),
            href: source(`libs/domain/categories/`),
          },
        },
        {
          id: `transactions`,
          nav: t.t(`FeatureTransactions.nav`),
          title: t.t(`FeatureTransactions.title`),
          lead: t.t(`FeatureTransactions.lead`),
          facts: [
            t.t(`FeatureTransactions.fact1`),
            t.t(`FeatureTransactions.fact2`),
            t.t(`FeatureTransactions.fact3`),
            t.t(`FeatureTransactions.fact4`),
          ],
          code: {
            label: t.t(`FeatureTransactions.code`),
            href: source(`libs/domain/transactions/`),
          },
          visual: <FeatureLoop loop="shortcuts" />,
        },
        {
          id: `transfers`,
          nav: t.t(`FeatureTransfers.nav`),
          title: t.t(`FeatureTransfers.title`),
          lead: t.t(`FeatureTransfers.lead`),
          facts: [
            t.t(`FeatureTransfers.fact1`),
            t.t(`FeatureTransfers.fact2`),
            t.t(`FeatureTransfers.fact3`),
            t.t(`FeatureTransfers.fact4`),
          ],
          notYet: [{ label: t.t(`FeatureTransfers.notYetRepeating`) }],
          code: { label: t.t(`FeatureTransfers.code`), href: source(`libs/domain/transfers/`) },
        },
        {
          id: `budgets`,
          nav: t.t(`FeatureBudgets.nav`),
          title: t.t(`FeatureBudgets.title`),
          lead: t.t(`FeatureBudgets.lead`),
          facts: [
            t.t(`FeatureBudgets.fact1`),
            t.t(`FeatureBudgets.fact2`),
            ...(billing ? [t.t(`FeatureBudgets.fact3`)] : []),
            t.t(`FeatureBudgets.fact4`),
          ],
          code: { label: t.t(`FeatureBudgets.code`), href: source(`libs/domain/budgets/`) },
        },
        {
          id: `goals`,
          nav: t.t(`FeatureGoals.nav`),
          title: t.t(`FeatureGoals.title`),
          lead: t.t(`FeatureGoals.lead`),
          facts: [
            t.t(`FeatureGoals.fact1`),
            t.t(`FeatureGoals.fact2`),
            t.t(billing ? `FeatureGoals.fact3` : `FeatureGoals.fact3SelfHosted`),
          ],
          notYet: [{ label: t.t(`FeatureGoals.notYetBalance`) }],
          code: { label: t.t(`FeatureGoals.code`), href: source(`libs/domain/goals/`) },
        },
        {
          id: `recurring`,
          nav: t.t(`FeatureRecurring.nav`),
          title: t.t(`FeatureRecurring.title`),
          lead: t.t(`FeatureRecurring.lead`),
          facts: [
            t.t(`FeatureRecurring.fact1`),
            t.t(`FeatureRecurring.fact2`),
            ...(billing ? [t.t(`FeatureRecurring.fact3`)] : []),
          ],
          code: { label: t.t(`FeatureRecurring.code`), href: source(`libs/domain/recurring/`) },
        },
        {
          id: `ai-review`,
          nav: t.t(`FeatureAiReview.nav`),
          title: t.t(`FeatureAiReview.title`),
          lead: t.t(`FeatureAiReview.lead`),
          facts: [
            t.t(`FeatureAiReview.fact1`),
            t.t(`FeatureAiReview.fact2`),
            t.t(`FeatureAiReview.fact3`),
            t.t(`FeatureAiReview.fact4`),
          ],
          notYet: billing ? [{ label: t.t(`FeatureAiReview.notYetCloud`) }] : [],
          code: { label: t.t(`FeatureAiReview.code`), href: source(`libs/domain/insights/`) },
        },
        {
          id: `multi-currency`,
          nav: t.t(`FeatureMultiCurrency.nav`),
          title: t.t(`FeatureMultiCurrency.title`),
          lead: t.t(`FeatureMultiCurrency.lead`),
          facts: [
            t.t(`FeatureMultiCurrency.fact1`),
            t.t(`FeatureMultiCurrency.fact2`),
            t.t(`FeatureMultiCurrency.fact3`),
          ],
          code: { label: t.t(`FeatureMultiCurrency.code`), href: source(`libs/domain/money/`) },
        },
        {
          id: `sign-in`,
          nav: t.t(`FeatureSignIn.nav`),
          title: t.t(`FeatureSignIn.title`),
          lead: t.t(`FeatureSignIn.lead`),
          facts: [
            t.t(`FeatureSignIn.fact1`),
            t.t(`FeatureSignIn.fact2`),
            t.t(`FeatureSignIn.fact3`),
          ],
          code: { label: t.t(`FeatureSignIn.code`), href: source(`apps/api/services/sign-in.ts`) },
        },
        {
          id: `teams`,
          nav: t.t(`FeatureTeams.nav`),
          title: t.t(`FeatureTeams.title`),
          lead: t.t(`FeatureTeams.lead`),
          facts: [
            t.t(`FeatureTeams.fact1`),
            t.t(`FeatureTeams.fact2`),
            t.t(`FeatureTeams.fact3`),
          ],
          code: { label: t.t(`FeatureTeams.code`), href: source(`libs/domain/groups/`) },
        },
        {
          id: `live-sync`,
          nav: t.t(`FeatureLiveSync.nav`),
          title: t.t(`FeatureLiveSync.title`),
          lead: t.t(`FeatureLiveSync.lead`),
          facts: [
            t.t(`FeatureLiveSync.fact1`),
            t.t(`FeatureLiveSync.fact2`),
            t.t(`FeatureLiveSync.fact3`),
          ],
          notYet: [
            { label: t.t(`FeatureLiveSync.notYetSetup`) },
            { label: t.t(`FeatureLiveSync.notYetStores`), issue: issue(498) },
          ],
          code: {
            label: t.t(`FeatureLiveSync.code`),
            href: source(`docs/decisions/002-realtime-transport-and-sync.md`),
          },
          visual: (
            <div class="grid gap-6">
              <FeatureLoop loop="realtime" />
              <FeatureLoop loop="offline" />
            </div>
          ),
        },
        {
          id: `telegram-bot`,
          nav: t.t(`FeatureTelegramBot.nav`),
          title: t.t(`FeatureTelegramBot.title`),
          lead: t.t(`FeatureTelegramBot.lead`),
          facts: [
            t.t(`FeatureTelegramBot.fact1`),
            t.t(`FeatureTelegramBot.fact2`),
            t.t(`FeatureTelegramBot.fact3`),
            t.t(`FeatureTelegramBot.fact4`),
          ],
          notYet: [
            { label: t.t(`FeatureTelegramBot.notYetVoice`), issue: issue(295) },
            { label: t.t(`FeatureTelegramBot.notYetSentences`) },
          ],
          code: { label: t.t(`FeatureTelegramBot.code`), href: source(`apps/api/telegram/`) },
        },
        {
          id: `import`,
          nav: t.t(`FeatureImport.nav`),
          title: t.t(`FeatureImport.title`),
          lead: t.t(`FeatureImport.lead`),
          facts: [
            t.t(`FeatureImport.fact1`),
            t.t(`FeatureImport.fact2`),
            t.t(`FeatureImport.fact3`),
            t.t(`FeatureImport.fact4`),
          ],
          notYet: [
            { label: t.t(`FeatureImport.notYetPdf`) },
          ],
          code: {
            label: t.t(`FeatureImport.code`),
            href: source(`libs/server/transactions/statement-import.ts`),
          },
        },
        {
          id: `no-bank-login`,
          nav: t.t(`FeatureNoBankLogin.nav`),
          title: t.t(`FeatureNoBankLogin.title`),
          lead: t.t(`FeatureNoBankLogin.lead`),
          facts: [
            t.t(`FeatureNoBankLogin.fact1`),
            t.t(`FeatureNoBankLogin.fact2`),
            t.t(`FeatureNoBankLogin.fact3`),
          ],
          code: {
            label: t.t(`FeatureNoBankLogin.code`),
            href: source(`libs/server/transactions/statement-file.ts`),
          },
        },
        {
          id: `export`,
          nav: t.t(`FeatureExport.nav`),
          title: t.t(`FeatureExport.title`),
          lead: t.t(`FeatureExport.lead`),
          facts: [
            t.t(`FeatureExport.fact1`),
            t.t(`FeatureExport.fact2`),
            t.t(`FeatureExport.fileAccounts`),
            t.t(`FeatureExport.fileCategories`),
            t.t(`FeatureExport.fileBudgets`),
            t.t(`FeatureExport.fileTransactions`),
            t.t(`FeatureExport.fileTransfers`),
            t.t(`FeatureExport.fileGoals`),
          ],
          code: {
            label: t.t(`FeatureExport.code`),
            href: source(`libs/server/groups/portable.ts`),
          },
        },
        {
          id: `languages`,
          nav: t.t(`FeatureLanguages.nav`),
          title: t.t(`FeatureLanguages.title`),
          lead: t.t(`FeatureLanguages.lead`, { languages: languageList(language) }),
          facts: [
            t.t(`FeatureLanguages.fact1`),
            t.t(`FeatureLanguages.fact2`),
            t.t(`FeatureLanguages.fact3`),
          ],
          code: { label: t.t(`FeatureLanguages.code`), href: source(`i18n/TRANSLATING.md`) },
        },
        {
          id: `deploy`,
          nav: t.t(`FeatureDeploy.nav`),
          title: t.t(`FeatureDeploy.title`),
          lead: inlineText(t.t(`FeatureDeploy.lead`)),
          facts: [
            t.t(`FeatureDeploy.fact1`),
            t.t(`FeatureDeploy.fact2`),
            t.t(`FeatureDeploy.fact3`),
            t.t(`FeatureDeploy.fact4`),
          ],
          code: { label: t.t(`FeatureDeploy.code`), href: source(`infra/compose/`) },
          visual: <DeployVisual />,
        },
      ],
    },
  ]
}

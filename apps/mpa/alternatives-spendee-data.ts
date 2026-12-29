/**
 * The comparison with Spendee, the wallet app with bank connections. `ALTERNATIVES` in
 * `alternatives-data.ts` lists it after the CoinKeeper page; it lives here so that file does not
 * pass the size limit. Each fact was read on Spendee's own site, help center or terms on
 * 2026-12-29 (pursekin#1276).
 *
 * @module
 */
import type { Alternative } from "./alternatives.ts"

/** Spendee's own website, help center and terms: each row's and answer's source. */
const SPENDEE = {
  site: `https://www.spendee.com/`,
  pricing: `https://www.spendee.com/pricing/`,
  features: `https://www.spendee.com/features/`,
  receipts: `https://www.spendee.com/help/magic-ai-scan/`,
  sharing: `https://www.spendee.com/help/shared-wallets/`,
  budgets: `https://www.spendee.com/help/share-budgets/`,
  currencies: `https://www.spendee.com/help/currency-exchange-rate/`,
  exporting: `https://www.spendee.com/help/export-data/`,
  removal: `https://www.spendee.com/help/disconnect-bank-account/`,
  terms: `https://www.spendee.com/terms-of-use/`,
} as const

/** The Spendee page. What only Spendee does comes first in its table. */
export const SPENDEE_ALTERNATIVE: Alternative = {
  slug: `spendee`,
  competitor: `Spendee`,
  title: `AlternativeSpendee.title`,
  description: `AlternativeSpendee.description`,
  h1: `AlternativeSpendee.h1`,
  answer: `AlternativeSpendee.answer`,
  rows: [
    {
      capability: `AlternativeFireflyActualSure.rowBankSync`,
      values: [`no`, `yes`],
      note: `AlternativeSpendee.rowBankSyncNote`,
      source: { label: `AlternativeSpendee.sourcePricing`, href: SPENDEE.pricing },
    },
    {
      capability: `AlternativeZenmoney.rowApps`,
      values: [`no`, `yes`],
      note: `AlternativeZenmoney.rowAppsNote`,
      source: { label: `AlternativeSpendee.sourceFeatures`, href: SPENDEE.features },
    },
    {
      capability: `AlternativeSpendee.rowReceipts`,
      values: [`no`, `yes`],
      note: `AlternativeSpendee.rowReceiptsNote`,
      source: { label: `AlternativeSpendee.sourceReceipts`, href: SPENDEE.receipts },
    },
    {
      capability: `AlternativeSpendee.rowSharing`,
      values: [`no`, `yes`],
      note: `AlternativeSpendee.rowSharingNote`,
      source: { label: `AlternativeSpendee.sourceSharing`, href: SPENDEE.sharing },
    },
    {
      capability: `AlternativeSpendee.rowBudget`,
      values: [`yes`, `no`],
      note: `AlternativeSpendee.rowBudgetNote`,
      source: { label: `AlternativeSpendee.sourceBudgets`, href: SPENDEE.budgets },
    },
    {
      capability: `AlternativeFireflyActualSure.rowCurrencies`,
      values: [`yes`, `yes`],
      note: `AlternativeSpendee.rowCurrenciesNote`,
      source: { label: `AlternativeSpendee.sourcePricing`, href: SPENDEE.pricing },
    },
    {
      capability: `AlternativeFireflyActualSure.rowTotal`,
      values: [`yes`, `yes`],
      source: { label: `AlternativeSpendee.sourceCurrencies`, href: SPENDEE.currencies },
    },
    {
      capability: `AlternativeMonarch.rowPrice`,
      values: [`yes`, `yes`],
      note: `AlternativeSpendee.rowPriceNote`,
      selfHostedNote: `AlternativeSpendee.rowPriceNoteSelfHosted`,
      source: { label: `AlternativeSpendee.sourcePricing`, href: SPENDEE.pricing },
    },
    {
      capability: `AlternativeMaybe.rowOpenSource`,
      values: [`yes`, `no`],
      note: `AlternativeSpendee.rowOpenSourceNote`,
      source: { label: `AlternativeSpendee.sourceTerms`, href: SPENDEE.terms },
    },
  ],
  method: `AlternativeSpendee.method`,
  fit: `AlternativeSpendee.fit`,
  better: `AlternativeSpendee.better`,
  betterLinks: { spendee: SPENDEE.site },
  moving: `AlternativeSpendee.moving`,
  movingLinks: { export: SPENDEE.exporting, removal: SPENDEE.removal },
  steps: [
    {
      title: `AlternativeSpendee.stepExport`,
      text: `AlternativeSpendee.stepExportText`,
    },
    {
      title: `AlternativeSpendee.stepImport`,
      text: `AlternativeSpendee.stepImportText`,
    },
    {
      title: `AlternativeSpendee.stepBalances`,
      text: `AlternativeSpendee.stepBalancesText`,
    },
    {
      title: `AlternativeSpendee.stepClose`,
      text: `AlternativeSpendee.stepCloseText`,
    },
  ],
  importable: true,
  questions: [
    {
      id: `faq-free`,
      question: `AlternativeSpendee.freeQuestion`,
      answer: `AlternativeSpendee.freeAnswer`,
    },
    {
      id: `faq-partner-pays`,
      question: `AlternativeSpendee.payQuestion`,
      answer: `AlternativeSpendee.payAnswer`,
      selfHostedAnswer: `AlternativeSpendee.payAnswerSelfHosted`,
    },
    {
      id: `faq-transfers`,
      question: `AlternativeSpendee.transfersQuestion`,
      answer: `AlternativeSpendee.transfersAnswer`,
    },
    {
      id: `faq-cost`,
      question: `AlternativeMaybe.costQuestion`,
      answer: `AlternativeSpendee.costAnswer`,
      selfHostedAnswer: `AlternativeSpendee.costAnswerSelfHosted`,
    },
  ],
  payOnce: true,
  features: [`households`, `multi-currency`],
  checked: `2026-12-29`,
}

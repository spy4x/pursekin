/**
 * The comparisons with Zenmoney and CoinKeeper, the two money apps Russian speakers search for an
 * alternative to. `ALTERNATIVES` in `alternatives-data.ts` lists them after the Maybe Finance page;
 * they live here so neither file passes the size limit. Each fact was read on the app's own site,
 * help center or legal page on 2026-12-11 (pursekin#439 has each quote).
 *
 * @module
 */
import type { Alternative } from "./alternatives.ts"

/** Zenmoney's own website, web version and user agreement: each row's and answer's source. */
const ZENMONEY = {
  site: `https://zenmoney.ru/`,
  web: `https://zenmoney.ru/a/`,
  ai: `https://zenmoney.ru/ai/`,
  agreement: `https://zenmoney.ru/legal/agreement/`,
} as const

/** CoinKeeper's own website, help center and licence agreement: each row's and answer's source. */
const COINKEEPER = {
  site: `https://coinkeeper.me/`,
  pricing: `https://coinkeeper.me/#pricing`,
  faq: `https://coinkeeper.me/#faq`,
  currencies: `https://ruhelp.coinkeeper.me/f5fdc592747f4f159c10c2ab7446890e`,
  terms: `https://about.coinkeeper.me/terms`,
} as const

/** The question both pages answer, for people choosing between the two apps. */
const VERSUS = {
  id: `faq-zenmoney-or-coinkeeper`,
  question: `AlternativeZenmoney.versusQuestion`,
  answer: `AlternativeZenmoney.versusAnswer`,
} as const

/** The Zenmoney page, then the CoinKeeper page. */
export const RUSSIAN_ALTERNATIVES: readonly Alternative[] = [
  {
    slug: `zenmoney-alternative`,
    competitor: `Zenmoney`,
    title: `AlternativeZenmoney.title`,
    description: `AlternativeZenmoney.description`,
    h1: `AlternativeZenmoney.h1`,
    answer: `AlternativeZenmoney.answer`,
    rows: [
      {
        capability: `AlternativeFireflyActualSure.rowBankSync`,
        values: [`no`, `yes`],
        note: `AlternativeZenmoney.rowBankSyncNote`,
        source: { label: `AlternativeZenmoney.sourceAi`, href: ZENMONEY.ai },
      },
      {
        capability: `AlternativeZenmoney.rowApps`,
        values: [`no`, `yes`],
        note: `AlternativeZenmoney.rowAppsNote`,
        source: { label: `AlternativeZenmoney.sourceSite`, href: ZENMONEY.site },
      },
      {
        capability: `AlternativeZenmoney.rowComputer`,
        values: [`yes`, `yes`],
        note: `AlternativeZenmoney.rowComputerNote`,
        source: { label: `AlternativeZenmoney.sourceWeb`, href: ZENMONEY.web },
      },
      {
        capability: `AlternativeFireflyActualSure.rowCurrencies`,
        values: [`yes`, `yes`],
        source: { label: `AlternativeZenmoney.sourceAi`, href: ZENMONEY.ai },
      },
      {
        capability: `AlternativeMaybe.rowAssistant`,
        values: [`no`, `yes`],
        note: `AlternativeZenmoney.rowAssistantNote`,
        source: { label: `AlternativeZenmoney.sourceAi`, href: ZENMONEY.ai },
      },
      {
        capability: `AlternativeMaybe.rowOpenSource`,
        values: [`yes`, `no`],
        note: `AlternativeZenmoney.rowOpenSourceNote`,
        source: { label: `AlternativeZenmoney.sourceAgreement`, href: ZENMONEY.agreement },
      },
    ],
    method: `AlternativeZenmoney.method`,
    fit: `AlternativeZenmoney.fit`,
    better: `AlternativeZenmoney.better`,
    betterLinks: { zenmoney: ZENMONEY.site, coinkeeper: COINKEEPER.site },
    moving: `AlternativeZenmoney.moving`,
    importable: true,
    questions: [
      {
        id: `faq-computer`,
        question: `AlternativeZenmoney.computerQuestion`,
        answer: `AlternativeZenmoney.computerAnswer`,
      },
      {
        id: `faq-banks-abroad`,
        question: `AlternativeZenmoney.abroadQuestion`,
        answer: `AlternativeZenmoney.abroadAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeZenmoney.dataQuestion`,
        answer: `AlternativeZenmoney.dataAnswer`,
      },
      VERSUS,
      {
        id: `faq-cost`,
        question: `AlternativeMaybe.costQuestion`,
        answer: `AlternativeZenmoney.costAnswer`,
        selfHostedAnswer: `AlternativeZenmoney.costAnswerSelfHosted`,
      },
    ],
    features: [`multi-currency`, `self-hosting`],
    checked: `2026-12-11`,
  },
  {
    slug: `coinkeeper-alternative`,
    competitor: `CoinKeeper`,
    title: `AlternativeCoinkeeper.title`,
    description: `AlternativeCoinkeeper.description`,
    h1: `AlternativeCoinkeeper.h1`,
    answer: `AlternativeCoinkeeper.answer`,
    rows: [
      {
        capability: `AlternativeFireflyActualSure.rowBankSync`,
        values: [`no`, `yes`],
        note: `AlternativeCoinkeeper.rowBankSyncNote`,
        source: { label: `AlternativeCoinkeeper.sourcePricing`, href: COINKEEPER.pricing },
      },
      {
        capability: `AlternativeZenmoney.rowApps`,
        values: [`no`, `yes`],
        note: `AlternativeZenmoney.rowAppsNote`,
        source: { label: `AlternativeCoinkeeper.sourceSite`, href: COINKEEPER.site },
      },
      {
        capability: `AlternativeZenmoney.rowComputer`,
        values: [`yes`, `partial`],
        note: `AlternativeCoinkeeper.rowComputerNote`,
        source: { label: `AlternativeCoinkeeper.sourcePricing`, href: COINKEEPER.pricing },
      },
      {
        capability: `AlternativeFireflyActualSure.rowCurrencies`,
        values: [`yes`, `yes`],
        note: `AlternativeCoinkeeper.rowCurrenciesNote`,
        source: { label: `AlternativeCoinkeeper.sourcePricing`, href: COINKEEPER.pricing },
      },
      {
        capability: `AlternativeFireflyActualSure.rowTotal`,
        values: [`yes`, `yes`],
        note: `AlternativeCoinkeeper.rowTotalNote`,
        source: { label: `AlternativeCoinkeeper.sourceCurrencies`, href: COINKEEPER.currencies },
      },
      {
        capability: `AlternativeFireflyActualSure.rowLogins`,
        values: [`yes`, `yes`],
        note: `AlternativeCoinkeeper.rowLoginsNote`,
        source: { label: `AlternativeCoinkeeper.sourceFaq`, href: COINKEEPER.faq },
      },
      {
        capability: `AlternativeMaybe.rowAssistant`,
        values: [`no`, `yes`],
        note: `AlternativeCoinkeeper.rowAssistantNote`,
        source: { label: `AlternativeCoinkeeper.sourcePricing`, href: COINKEEPER.pricing },
      },
      {
        capability: `AlternativeMaybe.rowOpenSource`,
        values: [`yes`, `no`],
        note: `AlternativeCoinkeeper.rowOpenSourceNote`,
        source: { label: `AlternativeCoinkeeper.sourceTerms`, href: COINKEEPER.terms },
      },
    ],
    method: `AlternativeCoinkeeper.method`,
    fit: `AlternativeZenmoney.fit`,
    better: `AlternativeCoinkeeper.better`,
    betterLinks: { coinkeeper: COINKEEPER.site, zenmoney: ZENMONEY.site },
    moving: `AlternativeCoinkeeper.moving`,
    questions: [
      {
        id: `faq-computer`,
        question: `AlternativeCoinkeeper.computerQuestion`,
        answer: `AlternativeCoinkeeper.computerAnswer`,
      },
      {
        id: `faq-banks-abroad`,
        question: `AlternativeCoinkeeper.abroadQuestion`,
        answer: `AlternativeCoinkeeper.abroadAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeCoinkeeper.dataQuestion`,
        answer: `AlternativeCoinkeeper.dataAnswer`,
      },
      VERSUS,
      {
        id: `faq-cost`,
        question: `AlternativeMaybe.costQuestion`,
        answer: `AlternativeCoinkeeper.costAnswer`,
        selfHostedAnswer: `AlternativeCoinkeeper.costAnswerSelfHosted`,
      },
    ],
    payOnce: true,
    features: [`multi-currency`, `households`],
    checked: `2026-12-11`,
  },
]

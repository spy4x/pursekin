/**
 * Every comparison the website draws (`/alternatives/<slug>`), and the hub that lists them
 * (`/alternatives`). Each comparison names first when the other tool suits a reader better, and
 * every fact about the other tool links the page of its own documentation it was read on. Every
 * word is a key of the `site` catalog (`i18n/site/`), so each page exists in every language the
 * site serves; product names are not keys, since they stay in Latin letters in every language.
 * The shape of a page and its helpers are in `alternatives.ts`.
 *
 * @module
 */
import type { Alternative } from "./alternatives.ts"
import { RUSSIAN_ALTERNATIVES } from "./alternatives-ru-data.ts"
import { SPENDEE_ALTERNATIVE } from "./alternatives-spendee-data.ts"

/** Firefly III's own documentation, the pages each row and answer was read on. */
const FIREFLY = {
  faq: `https://docs.firefly-iii.org/references/faq/firefly-iii/general/`,
  currencies: `https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/`,
  rates: `https://docs.firefly-iii.org/explanation/financial-concepts/exchange-rates/`,
  importer: `https://docs.firefly-iii.org/tutorials/firefly-iii/importing-data/`,
  readme: `https://github.com/firefly-iii/firefly-iii`,
} as const

/** YNAB's own website, the pages each row and answer was read on. */
const YNAB = {
  site: `https://www.ynab.com/`,
  pricing: `https://www.ynab.com/pricing`,
  currencies: `https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno`,
  together: `https://www.ynab.com/features/subscription-sharing`,
} as const

/** Actual Budget's own website, documentation and repository, each row's and answer's source. */
const ACTUAL = {
  site: `https://actualbudget.org/`,
  currencies: `https://actualbudget.org/docs/budgeting/multi-currency/`,
  multiUser: `https://actualbudget.org/docs/config/multi-user/`,
  bankSync: `https://actualbudget.org/docs/advanced/bank-sync/`,
  importing: `https://actualbudget.org/docs/transactions/importing/`,
  install: `https://actualbudget.org/docs/install/`,
  readme: `https://github.com/actualbudget/actual`,
} as const

/** Monarch Money's own website, help center and terms, the pages each row and answer was read on. */
const MONARCH = {
  site: `https://www.monarch.com/`,
  pricing: `https://www.monarch.com/pricing`,
  terms: `https://www.monarch.com/terms`,
  currencies:
    `https://help.monarch.com/hc/en-us/articles/360048393552-International-Accounts-and-Currency`,
  faq: `https://help.monarch.com/hc/en-us/articles/19985735202068-Monarch-FAQs`,
  providers:
    `https://help.monarch.com/hc/en-us/articles/33707613533972-Understanding-Data-Providers-and-Connections`,
  households:
    `https://help.monarch.com/hc/en-us/articles/20926382202004-Monarch-for-Couples-and-Households`,
  investments: `https://help.monarch.com/hc/en-us/articles/41855507661076-Investments-in-Monarch`,
} as const

/** Copilot Money's own website, help center and terms: each row's and answer's source. */
const COPILOT = {
  site: `https://copilot.money/`,
  pricing: `https://copilot.money/pricing`,
  terms: `https://copilot.money/terms-of-service`,
  web: `https://help.copilot.money/en/articles/13157382-web-faq`,
  currencies: `https://help.copilot.money/en/articles/10715424-international-currency`,
  data: `https://help.copilot.money/en/articles/10768078-how-do-you-get-my-financial-data`,
  households: `https://help.copilot.money/en/articles/16543806-households-overview`,
} as const

/** Sure's repository: the open-source tracker closest to Pursekin, named on every comparison. */
const SURE = `https://github.com/we-promise/sure`

/** Sure's own documentation in its repository, the pages each row and answer was read on. */
const SURE_DOCS = {
  architecture: `${SURE}/blob/main/docs/llm-guides/architecture.md`,
  guide: `${SURE}/blob/main/docs/onboarding/guide.md`,
  imports: `${SURE}/blob/main/docs/api/imports.md`,
  docker: `${SURE}/blob/main/docs/hosting/docker.md`,
  ai: `${SURE}/blob/main/docs/hosting/ai.md`,
  releases: `${SURE}/releases`,
} as const

/**
 * The comparisons, in the order the hub lists them: the largest search first, then the guide that
 * compares several tools last, so each feature page's "Coming from …" keeps naming one tool. Each
 * YNAB and Actual Budget fact was read on that tool's own pages on 2026-11-19 (pursekin#381 has
 * each quote), each Firefly III fact in Firefly III's docs and README on 2026-11-18 (pursekin#107
 * has each quote), each Monarch Money fact on Monarch's help center, pricing page and terms on
 * 2026-11-29 (pursekin#435 has each quote), each Copilot Money fact on Copilot's website, help
 * center, pricing page and terms on 2026-12-10 (pursekin#437 has each quote), each Sure and Maybe
 * Finance fact of the Maybe Finance page in their own repositories on 2026-12-10 (pursekin#438 has
 * each quote), each Zenmoney and CoinKeeper fact on that app's own website, help center and legal
 * pages on 2026-12-11 (pursekin#439 has each quote), each Spendee fact on Spendee's own website,
 * help center and terms on 2026-12-29 (pursekin#1276), each fact of the three-tool guide on its
 * tools' own pages on 2026-12-10 (pursekin#598 has each quote), and each Pursekin row in the app
 * on the day its page was checked.
 */
export const ALTERNATIVES: readonly Alternative[] = [
  {
    slug: `ynab-multiple-currencies`,
    competitor: `YNAB`,
    title: `AlternativeYnab.title`,
    description: `AlternativeYnab.description`,
    h1: `AlternativeYnab.h1`,
    answer: `AlternativeYnab.answer`,
    rows: [
      {
        capability: `AlternativeYnab.rowCurrencies`,
        values: [`yes`, `no`],
        note: `AlternativeYnab.rowCurrenciesNote`,
        source: { label: `AlternativeYnab.sourceFaq`, href: YNAB.pricing },
      },
      {
        capability: `AlternativeYnab.rowTotal`,
        values: [`yes`, `no`],
        note: `AlternativeYnab.rowTotalNote`,
        source: { label: `AlternativeYnab.sourceCurrencies`, href: YNAB.currencies },
      },
      {
        capability: `AlternativeYnab.rowSharing`,
        values: [`yes`, `yes`],
        source: { label: `AlternativeYnab.sourceTogether`, href: YNAB.together },
      },
      {
        capability: `AlternativeYnab.rowBankImport`,
        values: [`no`, `partial`],
        note: `AlternativeYnab.rowBankImportNote`,
        source: { label: `AlternativeYnab.sourceFaq`, href: YNAB.pricing },
      },
      {
        capability: `AlternativeYnab.rowPrice`,
        values: [`yes`, `no`],
        note: `AlternativeYnab.rowPriceNote`,
        selfHostedNote: `AlternativeYnab.rowPriceNoteSelfHosted`,
        source: { label: `AlternativeYnab.sourcePricing`, href: YNAB.pricing },
      },
    ],
    method: `AlternativeYnab.method`,
    fit: `AlternativeYnab.fit`,
    better: `AlternativeYnab.better`,
    betterLinks: { ynab: YNAB.site, actual: ACTUAL.site, sure: SURE },
    moving: `AlternativeYnab.moving`,
    importable: true,
    questions: [
      {
        id: `faq-multiple-currencies`,
        question: `AlternativeYnab.currenciesQuestion`,
        answer: `AlternativeYnab.currenciesAnswer`,
      },
      {
        id: `faq-household`,
        question: `AlternativeYnab.householdQuestion`,
        answer: `AlternativeYnab.householdAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeYnab.dataQuestion`,
        answer: `AlternativeYnab.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeYnab.costQuestion`,
        answer: `AlternativeYnab.costAnswer`,
        selfHostedAnswer: `AlternativeYnab.costAnswerSelfHosted`,
      },
    ],
    payOnce: true,
    features: [`multi-currency`, `live-sync`],
    checked: `2026-11-19`,
  },
  {
    slug: `actual-budget`,
    competitor: `Actual Budget`,
    title: `AlternativeActual.title`,
    description: `AlternativeActual.description`,
    h1: `AlternativeActual.h1`,
    answer: `AlternativeActual.answer`,
    rows: [
      {
        capability: `AlternativeActual.rowCurrencies`,
        values: [`yes`, `no`],
        note: `AlternativeActual.rowCurrenciesNote`,
        source: { label: `AlternativeActual.sourceCurrencies`, href: ACTUAL.currencies },
      },
      {
        capability: `AlternativeActual.rowTotal`,
        values: [`yes`, `partial`],
        note: `AlternativeActual.rowTotalNote`,
        source: { label: `AlternativeActual.sourceCurrencies`, href: ACTUAL.currencies },
      },
      {
        capability: `AlternativeActual.rowLogins`,
        values: [`yes`, `partial`],
        note: `AlternativeActual.rowLoginsNote`,
        source: { label: `AlternativeActual.sourceMultiUser`, href: ACTUAL.multiUser },
      },
      {
        capability: `AlternativeActual.rowEnvelopes`,
        values: [`yes`, `yes`],
        source: { label: `AlternativeActual.sourceSite`, href: ACTUAL.site },
      },
      {
        capability: `AlternativeActual.rowBankSync`,
        values: [`no`, `yes`],
        note: `AlternativeActual.rowBankSyncNote`,
        source: { label: `AlternativeActual.sourceBankSync`, href: ACTUAL.bankSync },
      },
      {
        capability: `AlternativeActual.rowImport`,
        values: [`yes`, `yes`],
        note: `AlternativeActual.rowImportNote`,
        source: { label: `AlternativeActual.sourceImporting`, href: ACTUAL.importing },
      },
      {
        capability: `AlternativeActual.rowNoServer`,
        values: [`no`, `yes`],
        source: { label: `AlternativeActual.sourceInstall`, href: ACTUAL.install },
      },
      {
        capability: `AlternativeActual.rowOpenSource`,
        values: [`yes`, `yes`],
        note: `AlternativeActual.rowOpenSourceNote`,
        source: { label: `AlternativeActual.sourceReadme`, href: ACTUAL.readme },
      },
    ],
    method: `AlternativeActual.method`,
    fit: `AlternativeActual.fit`,
    better: `AlternativeActual.better`,
    betterLinks: { actual: ACTUAL.site, sure: SURE },
    moving: `AlternativeActual.moving`,
    importable: true,
    questions: [
      {
        id: `faq-multiple-currencies`,
        question: `AlternativeActual.currenciesQuestion`,
        answer: `AlternativeActual.currenciesAnswer`,
      },
      {
        id: `faq-envelopes`,
        question: `AlternativeActual.envelopesQuestion`,
        answer: `AlternativeActual.envelopesAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeActual.dataQuestion`,
        answer: `AlternativeActual.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeActual.costQuestion`,
        answer: `AlternativeActual.costAnswer`,
        selfHostedAnswer: `AlternativeActual.costAnswerSelfHosted`,
      },
    ],
    features: [`self-hosting`, `multi-currency`],
    checked: `2026-11-19`,
  },
  {
    slug: `firefly-iii`,
    competitor: `Firefly III`,
    title: `AlternativeFirefly.title`,
    description: `AlternativeFirefly.description`,
    h1: `AlternativeFirefly.h1`,
    answer: `AlternativeFirefly.answer`,
    rows: [
      {
        capability: `AlternativeFirefly.rowLogins`,
        values: [`yes`, `no`],
        note: `AlternativeFirefly.rowLoginsNote`,
        source: { label: `AlternativeFirefly.sourceFaq`, href: FIREFLY.faq },
      },
      {
        capability: `AlternativeFirefly.rowCurrencies`,
        values: [`yes`, `yes`],
        source: { label: `AlternativeFirefly.sourceCurrencies`, href: FIREFLY.currencies },
      },
      {
        capability: `AlternativeFirefly.rowTotal`,
        values: [`yes`, `yes`],
        note: `AlternativeFirefly.rowTotalNote`,
        source: { label: `AlternativeFirefly.sourceRates`, href: FIREFLY.rates },
      },
      {
        capability: `AlternativeFirefly.rowNoRate`,
        values: [`yes`, `no`],
        note: `AlternativeFirefly.rowNoRateNote`,
        source: { label: `AlternativeFirefly.sourceRates`, href: FIREFLY.rates },
      },
      {
        capability: `AlternativeFirefly.rowDoubleEntry`,
        values: [`no`, `yes`],
        source: { label: `AlternativeFirefly.sourceReadme`, href: FIREFLY.readme },
      },
      {
        capability: `AlternativeFirefly.rowImport`,
        values: [`yes`, `partial`],
        note: `AlternativeFirefly.rowImportNote`,
        source: { label: `AlternativeFirefly.sourceImporter`, href: FIREFLY.importer },
      },
      {
        capability: `AlternativeFirefly.rowSelfHost`,
        values: [`yes`, `yes`],
        source: { label: `AlternativeFirefly.sourceReadme`, href: FIREFLY.readme },
      },
    ],
    method: `AlternativeFirefly.method`,
    fit: `AlternativeFirefly.fit`,
    better: `AlternativeFirefly.better`,
    betterLinks: {
      firefly: FIREFLY.readme,
      gnucash: `https://www.gnucash.org/`,
      beancount: `https://beancount.github.io/`,
      hledger: `https://hledger.org/`,
      sure: SURE,
    },
    moving: `AlternativeFirefly.moving`,
    importable: true,
    questions: [
      {
        id: `faq-own-login`,
        question: `AlternativeFirefly.loginQuestion`,
        answer: `AlternativeFirefly.loginAnswer`,
      },
      {
        id: `faq-double-entry`,
        question: `AlternativeFirefly.doubleEntryQuestion`,
        answer: `AlternativeFirefly.doubleEntryAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeFirefly.dataQuestion`,
        answer: `AlternativeFirefly.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeFirefly.costQuestion`,
        answer: `AlternativeFirefly.costAnswer`,
        selfHostedAnswer: `AlternativeFirefly.costAnswerSelfHosted`,
      },
    ],
    features: [`households`, `multi-currency`],
    checked: `2026-11-18`,
  },
  {
    slug: `monarch-money-europe`,
    competitor: `Monarch Money`,
    title: `AlternativeMonarch.title`,
    description: `AlternativeMonarch.description`,
    h1: `AlternativeMonarch.h1`,
    answer: `AlternativeMonarch.answer`,
    rows: [
      {
        capability: `AlternativeMonarch.rowCurrencies`,
        values: [`yes`, `no`],
        note: `AlternativeMonarch.rowCurrenciesNote`,
        source: { label: `AlternativeMonarch.sourceCurrencies`, href: MONARCH.currencies },
      },
      {
        capability: `AlternativeMonarch.rowTotal`,
        values: [`yes`, `no`],
        note: `AlternativeMonarch.rowTotalNote`,
        source: { label: `AlternativeMonarch.sourceCurrencies`, href: MONARCH.currencies },
      },
      {
        capability: `AlternativeMonarch.rowEurope`,
        values: [`yes`, `no`],
        note: `AlternativeMonarch.rowEuropeNote`,
        selfHostedNote: `AlternativeMonarch.rowEuropeNoteSelfHosted`,
        source: { label: `AlternativeMonarch.sourceFaq`, href: MONARCH.faq },
      },
      {
        capability: `AlternativeMonarch.rowLogins`,
        values: [`yes`, `yes`],
        source: { label: `AlternativeMonarch.sourceHouseholds`, href: MONARCH.households },
      },
      {
        capability: `AlternativeMonarch.rowBankSync`,
        values: [`no`, `yes`],
        note: `AlternativeMonarch.rowBankSyncNote`,
        source: { label: `AlternativeMonarch.sourceProviders`, href: MONARCH.providers },
      },
      {
        capability: `AlternativeMonarch.rowInvestments`,
        values: [`partial`, `yes`],
        note: `AlternativeMonarch.rowInvestmentsNote`,
        source: { label: `AlternativeMonarch.sourceInvestments`, href: MONARCH.investments },
      },
      {
        capability: `AlternativeMonarch.rowOpenSource`,
        values: [`yes`, `no`],
        note: `AlternativeMonarch.rowOpenSourceNote`,
        source: { label: `AlternativeMonarch.sourceTerms`, href: MONARCH.terms },
      },
      {
        capability: `AlternativeMonarch.rowPrice`,
        values: [`yes`, `no`],
        note: `AlternativeMonarch.rowPriceNote`,
        selfHostedNote: `AlternativeMonarch.rowPriceNoteSelfHosted`,
        source: { label: `AlternativeMonarch.sourcePricing`, href: MONARCH.pricing },
      },
    ],
    method: `AlternativeMonarch.method`,
    fit: `AlternativeMonarch.fit`,
    better: `AlternativeMonarch.better`,
    betterLinks: { monarch: MONARCH.site, sure: SURE },
    moving: `AlternativeMonarch.moving`,
    questions: [
      {
        id: `faq-multiple-currencies`,
        question: `AlternativeMonarch.currenciesQuestion`,
        answer: `AlternativeMonarch.currenciesAnswer`,
      },
      {
        id: `faq-europe`,
        question: `AlternativeMonarch.europeQuestion`,
        answer: `AlternativeMonarch.europeAnswer`,
        selfHostedAnswer: `AlternativeMonarch.europeAnswerSelfHosted`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeMonarch.dataQuestion`,
        answer: `AlternativeMonarch.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeMonarch.costQuestion`,
        answer: `AlternativeMonarch.costAnswer`,
        selfHostedAnswer: `AlternativeMonarch.costAnswerSelfHosted`,
      },
    ],
    payOnce: true,
    features: [`multi-currency`, `self-hosting`],
    checked: `2026-12-20`,
  },
  {
    slug: `copilot-money-android-europe`,
    competitor: `Copilot Money`,
    title: `AlternativeCopilot.title`,
    description: `AlternativeCopilot.description`,
    h1: `AlternativeCopilot.h1`,
    answer: `AlternativeCopilot.answer`,
    rows: [
      {
        capability: `AlternativeCopilot.rowAndroid`,
        values: [`yes`, `partial`],
        note: `AlternativeCopilot.rowAndroidNote`,
        source: { label: `AlternativeCopilot.sourceWeb`, href: COPILOT.web },
      },
      {
        capability: `AlternativeCopilot.rowEurope`,
        values: [`yes`, `no`],
        note: `AlternativeCopilot.rowEuropeNote`,
        selfHostedNote: `AlternativeCopilot.rowEuropeNoteSelfHosted`,
        source: { label: `AlternativeCopilot.sourceCurrencies`, href: COPILOT.currencies },
      },
      {
        capability: `AlternativeCopilot.rowCurrencies`,
        values: [`yes`, `no`],
        note: `AlternativeCopilot.rowCurrenciesNote`,
        source: { label: `AlternativeCopilot.sourceCurrencies`, href: COPILOT.currencies },
      },
      {
        capability: `AlternativeCopilot.rowTotal`,
        values: [`yes`, `no`],
        note: `AlternativeCopilot.rowTotalNote`,
        source: { label: `AlternativeCopilot.sourceCurrencies`, href: COPILOT.currencies },
      },
      {
        capability: `AlternativeCopilot.rowLogins`,
        values: [`yes`, `yes`],
        note: `AlternativeCopilot.rowLoginsNote`,
        source: { label: `AlternativeCopilot.sourceHouseholds`, href: COPILOT.households },
      },
      {
        capability: `AlternativeCopilot.rowBankSync`,
        values: [`no`, `yes`],
        note: `AlternativeCopilot.rowBankSyncNote`,
        source: { label: `AlternativeCopilot.sourceData`, href: COPILOT.data },
      },
      {
        capability: `AlternativeCopilot.rowInvestments`,
        values: [`partial`, `yes`],
        note: `AlternativeCopilot.rowInvestmentsNote`,
        source: { label: `AlternativeCopilot.sourceSite`, href: COPILOT.site },
      },
      {
        capability: `AlternativeCopilot.rowOpenSource`,
        values: [`yes`, `no`],
        note: `AlternativeCopilot.rowOpenSourceNote`,
        source: { label: `AlternativeCopilot.sourceTerms`, href: COPILOT.terms },
      },
      {
        capability: `AlternativeCopilot.rowPrice`,
        values: [`yes`, `no`],
        note: `AlternativeCopilot.rowPriceNote`,
        selfHostedNote: `AlternativeCopilot.rowPriceNoteSelfHosted`,
        source: { label: `AlternativeCopilot.sourcePricing`, href: COPILOT.pricing },
      },
    ],
    method: `AlternativeCopilot.method`,
    fit: `AlternativeCopilot.fit`,
    better: `AlternativeCopilot.better`,
    betterLinks: { copilot: COPILOT.site, sure: SURE },
    moving: `AlternativeCopilot.moving`,
    questions: [
      {
        id: `faq-android`,
        question: `AlternativeCopilot.androidQuestion`,
        answer: `AlternativeCopilot.androidAnswer`,
      },
      {
        id: `faq-europe`,
        question: `AlternativeCopilot.europeQuestion`,
        answer: `AlternativeCopilot.europeAnswer`,
        selfHostedAnswer: `AlternativeCopilot.europeAnswerSelfHosted`,
      },
      {
        id: `faq-multiple-currencies`,
        question: `AlternativeCopilot.currenciesQuestion`,
        answer: `AlternativeCopilot.currenciesAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeCopilot.dataQuestion`,
        answer: `AlternativeCopilot.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeCopilot.costQuestion`,
        answer: `AlternativeCopilot.costAnswer`,
        selfHostedAnswer: `AlternativeCopilot.costAnswerSelfHosted`,
      },
    ],
    payOnce: true,
    features: [`multi-currency`, `self-hosting`],
    checked: `2026-12-20`,
  },
  {
    slug: `maybe-finance-alternative`,
    competitor: `Sure`,
    movingTitle: `AlternativeMaybe.movingTitle`,
    title: `AlternativeMaybe.title`,
    description: `AlternativeMaybe.description`,
    h1: `AlternativeMaybe.h1`,
    answer: `AlternativeMaybe.answer`,
    rows: [
      {
        capability: `AlternativeMaybe.rowFork`,
        values: [`no`, `yes`],
        note: `AlternativeMaybe.rowForkNote`,
        source: { label: `AlternativeFireflyActualSure.sourceReadme`, href: SURE },
      },
      {
        capability: `AlternativeMaybe.rowMaintained`,
        values: [`yes`, `yes`],
        note: `AlternativeMaybe.rowMaintainedNote`,
        source: { label: `AlternativeMaybe.sourceReleases`, href: SURE_DOCS.releases },
      },
      {
        capability: `AlternativeMaybe.rowOpenSource`,
        values: [`yes`, `yes`],
        note: `AlternativeMaybe.rowOpenSourceNote`,
        source: { label: `AlternativeFireflyActualSure.sourceReadme`, href: SURE },
      },
      {
        capability: `AlternativeFireflyActualSure.rowCurrencies`,
        values: [`yes`, `yes`],
        source: {
          label: `AlternativeFireflyActualSure.sourceArchitecture`,
          href: SURE_DOCS.architecture,
        },
      },
      {
        capability: `AlternativeFireflyActualSure.rowTotal`,
        values: [`yes`, `yes`],
        note: `AlternativeMaybe.rowTotalNote`,
        source: {
          label: `AlternativeFireflyActualSure.sourceArchitecture`,
          href: SURE_DOCS.architecture,
        },
      },
      {
        capability: `AlternativeFireflyActualSure.rowLogins`,
        values: [`yes`, `yes`],
        source: {
          label: `AlternativeFireflyActualSure.sourceArchitecture`,
          href: SURE_DOCS.architecture,
        },
      },
      {
        capability: `AlternativeFireflyActualSure.rowBankSync`,
        values: [`no`, `yes`],
        note: `AlternativeMaybe.rowBankSyncNote`,
        source: { label: `AlternativeFireflyActualSure.sourceGuide`, href: SURE_DOCS.guide },
      },
      {
        capability: `AlternativeMaybe.rowInvestments`,
        values: [`partial`, `yes`],
        note: `AlternativeMaybe.rowInvestmentsNote`,
        source: { label: `AlternativeFireflyActualSure.sourceGuide`, href: SURE_DOCS.guide },
      },
      {
        capability: `AlternativeMaybe.rowAssistant`,
        values: [`no`, `yes`],
        note: `AlternativeMaybe.rowAssistantNote`,
        source: { label: `AlternativeMaybe.sourceAi`, href: SURE_DOCS.ai },
      },
    ],
    method: `AlternativeMaybe.method`,
    fit: `AlternativeMaybe.fit`,
    better: `AlternativeMaybe.better`,
    betterLinks: { sure: SURE },
    moving: `AlternativeMaybe.moving`,
    questions: [
      {
        id: `faq-maintained`,
        question: `AlternativeMaybe.maintainedQuestion`,
        answer: `AlternativeMaybe.maintainedAnswer`,
      },
      {
        id: `faq-sure`,
        question: `AlternativeMaybe.sureQuestion`,
        answer: `AlternativeMaybe.sureAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeMaybe.dataQuestion`,
        answer: `AlternativeMaybe.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeMaybe.costQuestion`,
        answer: `AlternativeMaybe.costAnswer`,
        selfHostedAnswer: `AlternativeMaybe.costAnswerSelfHosted`,
      },
    ],
    features: [`self-hosting`, `households`],
    checked: `2026-12-20`,
  },
  ...RUSSIAN_ALTERNATIVES,
  SPENDEE_ALTERNATIVE,
  {
    slug: `firefly-iii-vs-actual-budget-vs-sure`,
    competitor: `Firefly III, Actual Budget, Sure`,
    competitors: [
      { name: `Firefly III` },
      { name: `Actual Budget` },
      { name: `Sure`, column: `AlternativeFireflyActualSure.sureColumn` },
    ],
    caption: `AlternativeFireflyActualSure.caption`,
    movingTitle: `AlternativeFireflyActualSure.movingTitle`,
    title: `AlternativeFireflyActualSure.title`,
    description: `AlternativeFireflyActualSure.description`,
    h1: `AlternativeFireflyActualSure.h1`,
    answer: `AlternativeFireflyActualSure.answer`,
    rows: [
      {
        capability: `AlternativeFireflyActualSure.rowCurrencies`,
        values: [`yes`, `yes`, `no`, `yes`],
        note: `AlternativeFireflyActualSure.rowCurrenciesNote`,
        sources: [
          { label: `AlternativeFirefly.sourceCurrencies`, href: FIREFLY.currencies },
          { label: `AlternativeActual.sourceCurrencies`, href: ACTUAL.currencies },
          {
            label: `AlternativeFireflyActualSure.sourceArchitecture`,
            href: SURE_DOCS.architecture,
          },
        ],
      },
      {
        capability: `AlternativeFireflyActualSure.rowTotal`,
        values: [`yes`, `yes`, `partial`, `yes`],
        note: `AlternativeFireflyActualSure.rowTotalNote`,
        sources: [
          { label: `AlternativeFirefly.sourceRates`, href: FIREFLY.rates },
          { label: `AlternativeActual.sourceCurrencies`, href: ACTUAL.currencies },
          {
            label: `AlternativeFireflyActualSure.sourceArchitecture`,
            href: SURE_DOCS.architecture,
          },
        ],
      },
      {
        capability: `AlternativeFireflyActualSure.rowLogins`,
        values: [`yes`, `no`, `partial`, `yes`],
        note: `AlternativeFireflyActualSure.rowLoginsNote`,
        sources: [
          { label: `AlternativeFirefly.sourceFaq`, href: FIREFLY.faq },
          { label: `AlternativeActual.sourceMultiUser`, href: ACTUAL.multiUser },
          {
            label: `AlternativeFireflyActualSure.sourceArchitecture`,
            href: SURE_DOCS.architecture,
          },
        ],
      },
      {
        capability: `AlternativeFireflyActualSure.rowBankSync`,
        values: [`no`, `partial`, `yes`, `yes`],
        note: `AlternativeFireflyActualSure.rowBankSyncNote`,
        sources: [
          { label: `AlternativeFirefly.sourceImporter`, href: FIREFLY.importer },
          { label: `AlternativeActual.sourceBankSync`, href: ACTUAL.bankSync },
          { label: `AlternativeFireflyActualSure.sourceGuide`, href: SURE_DOCS.guide },
        ],
      },
      {
        capability: `AlternativeFireflyActualSure.rowImport`,
        values: [`yes`, `partial`, `yes`, `yes`],
        note: `AlternativeFireflyActualSure.rowImportNote`,
        sources: [
          { label: `AlternativeFirefly.sourceImporter`, href: FIREFLY.importer },
          { label: `AlternativeActual.sourceImporting`, href: ACTUAL.importing },
          { label: `AlternativeFireflyActualSure.sourceImports`, href: SURE_DOCS.imports },
        ],
      },
      {
        capability: `AlternativeFireflyActualSure.rowNoServer`,
        values: [`no`, `no`, `yes`, `no`],
        note: `AlternativeFireflyActualSure.rowNoServerNote`,
        sources: [
          { label: `AlternativeFirefly.sourceFaq`, href: FIREFLY.faq },
          { label: `AlternativeActual.sourceInstall`, href: ACTUAL.install },
          { label: `AlternativeFireflyActualSure.sourceDocker`, href: SURE_DOCS.docker },
        ],
      },
      {
        capability: `AlternativeFireflyActualSure.rowOpenSource`,
        values: [`yes`, `yes`, `yes`, `yes`],
        note: `AlternativeFireflyActualSure.rowOpenSourceNote`,
        sources: [
          { label: `AlternativeFirefly.sourceReadme`, href: FIREFLY.readme },
          { label: `AlternativeActual.sourceReadme`, href: ACTUAL.readme },
          { label: `AlternativeFireflyActualSure.sourceReadme`, href: SURE },
        ],
      },
    ],
    method: `AlternativeFireflyActualSure.method`,
    fit: `AlternativeFireflyActualSure.fit`,
    better: `AlternativeFireflyActualSure.better`,
    betterLinks: {
      firefly: FIREFLY.readme,
      actual: ACTUAL.site,
      sure: SURE,
    },
    moving: `AlternativeFireflyActualSure.moving`,
    importable: true,
    questions: [
      {
        id: `faq-household`,
        question: `AlternativeFireflyActualSure.householdQuestion`,
        answer: `AlternativeFireflyActualSure.householdAnswer`,
      },
      {
        id: `faq-multiple-currencies`,
        question: `AlternativeFireflyActualSure.currenciesQuestion`,
        answer: `AlternativeFireflyActualSure.currenciesAnswer`,
      },
      {
        id: `faq-bring-data`,
        question: `AlternativeFireflyActualSure.dataQuestion`,
        answer: `AlternativeFireflyActualSure.dataAnswer`,
      },
      {
        id: `faq-cost`,
        question: `AlternativeFireflyActualSure.costQuestion`,
        answer: `AlternativeFireflyActualSure.costAnswer`,
        selfHostedAnswer: `AlternativeFireflyActualSure.costAnswerSelfHosted`,
      },
    ],
    features: [`households`, `self-hosting`],
    checked: `2026-12-20`,
  },
]

/**
 * Every comparison the website draws (`/alternatives/<slug>`), and the hub that lists them
 * (`/alternatives`). Each comparison names first when the other tool suits a reader better, and
 * every fact about the other tool links the page of its own documentation it was read on. Every
 * word is a key of the `site` catalog (`i18n/site/`), so each page exists in every language the
 * site serves; product names are not keys, since they stay in Latin letters in every language.
 *
 * @module
 */
import type { ComparisonValue } from "@spy4x/preact-ui/comparison-table"
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { FeatureQuestion } from "./features-data.tsx"
import { DEFAULT_LANGUAGE, localePath } from "./languages.ts"

/** The page a row's facts about the other tool were read on. */
export interface AlternativeSource {
  /** A short name of the page, such as "Firefly III FAQ": the page dates the whole table. */
  label: string
  href: string
}

/**
 * One capability of a comparison: a value per product, Pursekin first. A page with one other tool
 * gives the row one `source`, linked in the table; a page with several gives `sources`, one per
 * other tool in column order, listed under the table.
 */
export interface AlternativeRow {
  capability: string
  values: readonly ComparisonValue[]
  /** On a page with several other tools, it names which tool is the better pick. */
  note?: string
  source?: AlternativeSource
  sources?: readonly AlternativeSource[]
}

/** One other tool of a page that compares several. */
export interface AlternativeRival {
  /** The tool's name, as its makers write it. */
  name: string
  /**
   * The column's title, a message with `{name}`, when the name alone could mean something else,
   * such as "{name} (the Maybe Finance fork)". Absent, the column is the name.
   */
  column?: string
}

/**
 * One comparison page. In {@link ALTERNATIVES} every text field is a key of the `site` catalog;
 * {@link alternativeIn} turns them into the words of one language. `competitor` and the `href`s
 * are never translated.
 */
export interface Alternative {
  /** The page's address: `/alternatives/<slug>`. Never renamed. */
  slug: string
  /**
   * The other tool's name, as its makers write it: the table's column and the last crumb. A page
   * with several other tools names them all here, for the crumb, and lists them in `competitors`.
   */
  competitor: string
  /** The other tools, one column each, when the page compares several. */
  competitors?: readonly AlternativeRival[]
  /** The table's title, when "Pursekin and {name}, side by side" reads badly with `competitor`. */
  caption?: string
  /** The "Moving from …" heading, when "Moving from {name}" reads badly with `competitor`. */
  movingTitle?: string
  /** The `<title>`, under 60 characters with " · Pursekin" after it, in the words people search. */
  title: string
  /** The meta description, under 155 characters. */
  description: string
  h1: string
  /** Two sentences: when to stay on the other tool, then when to choose Pursekin. */
  answer: string
  rows: readonly AlternativeRow[]
  /** How the table was made: a message with a `<mail>` tag around `{email}`. */
  method: string
  /** What Pursekin is not, for a reader it does not fit. */
  fit: string
  /** "When another tool fits better": a message whose tags are the keys of `betterLinks`. */
  better: string
  /** The address of each tool `better` names, each the tool's own site or repository. */
  betterLinks: Readonly<Record<string, string>>
  /**
   * "Moving from …": one honest paragraph. When the app imports the other tool's export, an
   * `<import>` tag links the import page's question about bringing your history.
   */
  moving: string
  /** 3 to 5 questions people type, with answers that stand alone. */
  questions: readonly FeatureQuestion[]
  /**
   * The feature pages the page's closing band shows as cards, by slug. Each of them links back
   * with "Coming from …? Read the comparison", to the first comparison that names it.
   */
  features: readonly string[]
  /**
   * The day every row was last read against the other tool's own pages: the page's "Checked on"
   * line, the table's footer and the sitemap's `lastmod`. Changed only when every row is re-read.
   */
  checked: string
}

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
 * each quote), each fact of the three-tool guide on its tools' own pages on 2026-12-10
 * (pursekin#598 has each quote), and each Pursekin row in the app on the day its page was checked.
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
        source: { label: `AlternativeYnab.sourcePricing`, href: YNAB.pricing },
      },
    ],
    method: `AlternativeYnab.method`,
    fit: `AlternativeYnab.fit`,
    better: `AlternativeYnab.better`,
    betterLinks: { ynab: YNAB.site, actual: ACTUAL.site, sure: SURE },
    moving: `AlternativeYnab.moving`,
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
      },
    ],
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
        values: [`no`, `yes`],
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
        values: [`no`, `yes`],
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
      },
    ],
    features: [`multi-currency`, `self-hosting`],
    checked: `2026-11-29`,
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
        values: [`no`, `yes`],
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
      },
    ],
    features: [`multi-currency`, `self-hosting`],
    checked: `2026-12-10`,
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
        values: [`no`, `yes`],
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
      },
    ],
    features: [`self-hosting`, `households`],
    checked: `2026-12-10`,
  },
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
      },
    ],
    features: [`households`, `self-hosting`],
    checked: `2026-12-10`,
  },
]

/** The hub's address in `language`: `/alternatives`, `/de/alternatives`. */
export function alternativesPath(language: Language = DEFAULT_LANGUAGE): string {
  return localePath(language, `/alternatives`)
}

/** The address of the comparison `slug` in `language`: `/alternatives/<slug>`. */
export function alternativePath(slug: string, language: Language = DEFAULT_LANGUAGE): string {
  return localePath(language, `/alternatives/${slug}`)
}

/** The comparison at `/alternatives/<slug>`, or `undefined` for an address that has none. */
export function alternative(slug: string): Alternative | undefined {
  return ALTERNATIVES.find((page) => page.slug === slug)
}

/**
 * The day the hub last changed: the newest comparison's check, since the hub shows each one's
 * date.
 */
export const ALTERNATIVES_UPDATED: string = ALTERNATIVES.map(({ checked }) => checked).sort()
  .at(-1)!

/**
 * One of {@link ALTERNATIVES} in the language of `t`: every key replaced by its words, except
 * `method`, `better` and `moving`, which carry links and stay keys for the page's `rich`.
 */
export function alternativeIn(t: Translator<string>, page: Alternative): Alternative {
  const source = ({ label, href }: AlternativeSource) => ({ label: t.t(label), href })
  return {
    ...page,
    competitors: page.competitors?.map(({ name, column }) => ({
      name,
      column: column && t.t(column, { name }),
    })),
    caption: page.caption && t.t(page.caption),
    movingTitle: page.movingTitle && t.t(page.movingTitle),
    title: t.t(page.title),
    description: t.t(page.description),
    h1: t.t(page.h1),
    answer: t.t(page.answer),
    rows: page.rows.map((row) => ({
      ...row,
      capability: t.t(row.capability),
      note: row.note && t.t(row.note),
      source: row.source && source(row.source),
      sources: row.sources?.map(source),
    })),
    fit: t.t(page.fit),
    questions: page.questions.map(({ id, question, answer }) => ({
      id,
      question: t.t(question),
      answer: t.t(answer),
    })),
  }
}

/** The other tools of a page, one column each: `competitors`, or else `competitor` alone. */
export function rivals(page: Alternative): readonly AlternativeRival[] {
  return page.competitors ?? [{ name: page.competitor }]
}

/** The hub's title and description in the language of `t`. */
export function alternativesHead(t: Translator<string>): { title: string; description: string } {
  return { title: t.t(`Alternatives.title`), description: t.t(`Alternatives.description`) }
}

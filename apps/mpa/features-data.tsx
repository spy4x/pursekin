// Seed's own site: see docs/start-a-product.md
/**
 * Every feature the website describes, in one place: `/features` draws all of them, and each
 * feature page (`/features/<slug>`) draws one, with the facts and "Not built yet" items from the
 * same object. Every word of both is a key of the `site` catalog (`i18n/site/`), so each page
 * exists in every language the site serves: `/de/features/<slug>` is the German one. A product
 * built on Seed rewrites this file and those keys to describe its own features.
 *
 * @module
 */
import type { PhoneShot } from "./components/shot.tsx"
import type { Feature } from "./feature-tiers.tsx"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { Language } from "@domain/identity"
import { DOCS_PATH } from "./docs-site.ts"
import { DEFAULT_LANGUAGE, localePath } from "./languages.ts"
import { REPOSITORY_URL, SELF_HOST_GUIDE } from "./site.tsx"

/** A file or folder of the repository on GitHub, for the "where in the code" links. */
export function source(path: string): string {
  const kind = path.endsWith(`/`) ? `tree` : `blob`
  return `${REPOSITORY_URL}/${kind}/main/${path.replace(/\/$/, ``)}`
}

/** A question on a feature page, its answer starting with "Yes.", "No." or "Not yet.". */
export interface FeatureQuestion {
  /** The answer's anchor in the FAQ list. */
  id: string
  question: string
  answer: string
  /** The answer while billing is off, when `answer` names the cloud's price. */
  selfHostedAnswer?: string
  /** The question while billing is off, when `question` speaks of the cloud's limit. */
  selfHostedQuestion?: string
  /** A question about paying for the cloud, left out while billing is off. */
  billing?: true
}

/** The questions in the language of `t`, as they read with `billing` (`State.billing`). */
export function questionsIn(
  t: Translator<string>,
  questions: readonly FeatureQuestion[],
  billing: boolean,
): FeatureQuestion[] {
  return questions.filter((entry) => billing || !entry.billing)
    .map(({ id, question, answer, selfHostedQuestion, selfHostedAnswer }) => ({
      id,
      question: t.t(!billing && selfHostedQuestion || question),
      answer: t.t(!billing && selfHostedAnswer || answer),
    }))
}

/**
 * One feature page. Its facts, "Not built yet" items, picture and code link come from the feature
 * of the same id in {@link tiers}, so `/features` and the page never disagree. In
 * {@link FEATURE_PAGES} every text field (`name` to `how`, and each question and answer) is a key
 * of the `site` catalog; {@link featurePageIn} turns them into the words of one language.
 */
export interface FeaturePage {
  /** The page's address: `/features/<slug>`. Never renamed. */
  slug: string
  /** The feature's id in {@link tiers}, when it is not the slug. */
  feature?: string
  /** The slug "Other features" offers first, when it is not one of the next three pages. */
  related?: string
  /** The page's last crumb and its card's title under "Other features". */
  name: string
  /**
   * The `<title>`, under 60 characters with " · Pursekin" after it: what the feature does for a
   * household, in the words people search with.
   */
  title: string
  /**
   * The meta description, under 155 characters: what a household gets, in plain words. It never
   * puts "free" next to the cloud's price, since only self-hosting costs nothing.
   */
  description: string
  /** The description while billing is off, when `description` speaks of plans. */
  selfHostedDescription?: string
  /** The searcher's question, as a statement. */
  h1: string
  /** Two or three sentences: "Yes." and how, quotable on their own. */
  answer: string
  /** The answer while billing is off, when `answer` speaks of plans. */
  selfHostedAnswer?: string
  /** One sentence for this page's card on the other feature pages. */
  summary: string
  /** "How it works", one or two short paragraphs. Empty, the section is not drawn. */
  how: readonly string[]
  /** The written guide: a page of the site's docs, or a file on GitHub. */
  guide?: string
  /** The code "Read the code" opens, when the feature's own code link is a guide. */
  code?: string
  /** 3 to 5 questions people type. Empty, the section is not drawn. */
  questions: readonly FeatureQuestion[]
  /** The real screen the page describes; its `alt` and `caption` are catalog keys too. */
  shot: PhoneShot
  /** A demo guest cannot do what the page describes, so its link offers a look around instead. */
  demoLookOnly?: true
  /** The day this page's words last changed: its "Last updated" line and the sitemap's `lastmod`. */
  updated: string
}

/**
 * The feature pages, in the order "Other features" lists them, with their words as catalog keys.
 * Every claim was checked against the code and docs on `main` on 2026-11-18, and those of the
 * transfers, budgets and Telegram bot pages on 2026-11-19, and those of the statement import page
 * on 2026-12-01, and the Telegram bot page again on 2026-12-05, and the goals page on 2026-12-16;
 * the pull request that added each page
 * lists its claims with the file behind them.
 */
export const FEATURE_PAGES: readonly FeaturePage[] = [
  {
    slug: `multi-currency`,
    name: `FeaturePageMultiCurrency.name`,
    title: `FeaturePageMultiCurrency.title`,
    description: `FeaturePageMultiCurrency.description`,
    h1: `FeaturePageMultiCurrency.h1`,
    answer: `FeaturePageMultiCurrency.answer`,
    summary: `FeaturePageMultiCurrency.summary`,
    how: [`FeaturePageMultiCurrency.how1`, `FeaturePageMultiCurrency.how2`],
    guide: `${DOCS_PATH}/exchange-rates`,
    questions: [
      {
        id: `faq-history`,
        question: `FeaturePageMultiCurrency.historyQuestion`,
        answer: `FeaturePageMultiCurrency.historyAnswer`,
      },
      {
        id: `faq-main-currency`,
        question: `FeaturePageMultiCurrency.mainCurrencyQuestion`,
        answer: `FeaturePageMultiCurrency.mainCurrencyAnswer`,
      },
      {
        id: `faq-own-rate`,
        question: `FeaturePageMultiCurrency.ownRateQuestion`,
        answer: `FeaturePageMultiCurrency.ownRateAnswer`,
      },
      {
        id: `faq-every-currency`,
        question: `FeaturePageMultiCurrency.everyCurrencyQuestion`,
        answer: `FeaturePageMultiCurrency.everyCurrencyAnswer`,
      },
    ],
    shot: {
      name: `for-expats`,
      height: 1268,
      alt: `FeaturePageMultiCurrency.alt`,
      caption: `FeaturePageMultiCurrency.caption`,
    },
    updated: `2026-11-18`,
  },
  {
    slug: `households`,
    feature: `teams`,
    name: `FeaturePageHouseholds.name`,
    title: `FeaturePageHouseholds.title`,
    description: `FeaturePageHouseholds.description`,
    h1: `FeaturePageHouseholds.h1`,
    answer: `FeaturePageHouseholds.answer`,
    summary: `FeaturePageHouseholds.summary`,
    how: [`FeaturePageHouseholds.how1`, `FeaturePageHouseholds.how2`],
    questions: [
      {
        id: `faq-private-accounts`,
        question: `FeaturePageHouseholds.privateQuestion`,
        answer: `FeaturePageHouseholds.privateAnswer`,
      },
      {
        id: `faq-viewer`,
        question: `FeaturePageHouseholds.viewerQuestion`,
        answer: `FeaturePageHouseholds.viewerAnswer`,
      },
      {
        id: `faq-hand-over`,
        question: `FeaturePageHouseholds.handOverQuestion`,
        answer: `FeaturePageHouseholds.handOverAnswer`,
      },
      {
        id: `faq-restore`,
        question: `FeaturePageHouseholds.restoreQuestion`,
        answer: `FeaturePageHouseholds.restoreAnswer`,
      },
    ],
    shot: {
      name: `for-families`,
      height: 1000,
      alt: `FeaturePageHouseholds.alt`,
      caption: `FeaturePageHouseholds.caption`,
    },
    demoLookOnly: true,
    updated: `2026-11-18`,
  },
  {
    slug: `live-sync`,
    name: `FeaturePageLiveSync.name`,
    title: `FeaturePageLiveSync.title`,
    description: `FeaturePageLiveSync.description`,
    h1: `FeaturePageLiveSync.h1`,
    answer: `FeaturePageLiveSync.answer`,
    summary: `FeaturePageLiveSync.summary`,
    how: [`FeaturePageLiveSync.how1`, `FeaturePageLiveSync.how2`],
    questions: [
      {
        id: `faq-offline-entries`,
        question: `FeaturePageLiveSync.offlineEntriesQuestion`,
        answer: `FeaturePageLiveSync.offlineEntriesAnswer`,
      },
      {
        id: `faq-offline-setup`,
        question: `FeaturePageLiveSync.offlineSetupQuestion`,
        answer: `FeaturePageLiveSync.offlineSetupAnswer`,
      },
      {
        id: `faq-overwrite`,
        question: `FeaturePageLiveSync.overwriteQuestion`,
        answer: `FeaturePageLiveSync.overwriteAnswer`,
      },
      {
        id: `faq-stores`,
        question: `FeaturePageLiveSync.storesQuestion`,
        answer: `FeaturePageLiveSync.storesAnswer`,
      },
    ],
    shot: {
      name: `feature-live-sync`,
      height: 1096,
      alt: `FeaturePageLiveSync.alt`,
      caption: `FeaturePageLiveSync.caption`,
    },
    updated: `2026-11-18`,
  },
  {
    slug: `self-hosting`,
    feature: `deploy`,
    name: `FeaturePageSelfHosting.name`,
    title: `FeaturePageSelfHosting.title`,
    description: `FeaturePageSelfHosting.description`,
    h1: `FeaturePageSelfHosting.h1`,
    answer: `FeaturePageSelfHosting.answer`,
    summary: `FeaturePageSelfHosting.summary`,
    how: [`FeaturePageSelfHosting.how1`, `FeaturePageSelfHosting.how2`],
    guide: SELF_HOST_GUIDE,
    demoLookOnly: true,
    questions: [
      {
        id: `faq-same-features`,
        question: `FeaturePageSelfHosting.sameFeaturesQuestion`,
        answer: `FeaturePageSelfHosting.sameFeaturesAnswer`,
      },
      {
        id: `faq-mail`,
        question: `FeaturePageSelfHosting.mailQuestion`,
        answer: `FeaturePageSelfHosting.mailAnswer`,
      },
      {
        id: `faq-move`,
        question: `FeaturePageSelfHosting.moveQuestion`,
        answer: `FeaturePageSelfHosting.moveAnswer`,
        billing: true,
      },
      {
        id: `faq-backup`,
        question: `FeaturePageSelfHosting.backupQuestion`,
        answer: `FeaturePageSelfHosting.backupAnswer`,
      },
      {
        id: `faq-installer`,
        question: `FeaturePageSelfHosting.installerQuestion`,
        answer: `FeaturePageSelfHosting.installerAnswer`,
      },
    ],
    shot: {
      name: `feature-self-hosting`,
      height: 1408,
      alt: `FeaturePageSelfHosting.alt`,
      caption: `FeaturePageSelfHosting.caption`,
    },
    updated: `2026-12-29`,
  },
  {
    slug: `transfers`,
    name: `FeaturePageTransfers.name`,
    title: `FeaturePageTransfers.title`,
    description: `FeaturePageTransfers.description`,
    h1: `FeaturePageTransfers.h1`,
    answer: `FeaturePageTransfers.answer`,
    summary: `FeaturePageTransfers.summary`,
    how: [`FeaturePageTransfers.how1`, `FeaturePageTransfers.how2`],
    questions: [
      {
        id: `faq-spending`,
        question: `FeaturePageTransfers.spendingQuestion`,
        answer: `FeaturePageTransfers.spendingAnswer`,
      },
      {
        id: `faq-own-amount`,
        question: `FeaturePageTransfers.ownAmountQuestion`,
        answer: `FeaturePageTransfers.ownAmountAnswer`,
      },
      {
        id: `faq-fee`,
        question: `FeaturePageTransfers.feeQuestion`,
        answer: `FeaturePageTransfers.feeAnswer`,
      },
      {
        id: `faq-repeat`,
        question: `FeaturePageTransfers.repeatQuestion`,
        answer: `FeaturePageTransfers.repeatAnswer`,
      },
      {
        id: `faq-statement`,
        question: `FeaturePageTransfers.statementQuestion`,
        answer: `FeaturePageTransfers.statementAnswer`,
      },
    ],
    shot: {
      name: `feature-transfers`,
      height: 576,
      alt: `FeaturePageTransfers.alt`,
      caption: `FeaturePageTransfers.caption`,
    },
    updated: `2026-11-19`,
  },
  {
    slug: `budgets`,
    name: `FeaturePageBudgets.name`,
    title: `FeaturePageBudgets.title`,
    description: `FeaturePageBudgets.description`,
    h1: `FeaturePageBudgets.h1`,
    answer: `FeaturePageBudgets.answer`,
    summary: `FeaturePageBudgets.summary`,
    how: [`FeaturePageBudgets.how1`, `FeaturePageBudgets.how2`, `FeaturePageBudgets.how3`],
    questions: [
      {
        id: `faq-roll-over`,
        question: `FeaturePageBudgets.rollOverQuestion`,
        answer: `FeaturePageBudgets.rollOverAnswer`,
      },
      {
        id: `faq-currencies`,
        question: `FeaturePageBudgets.currenciesQuestion`,
        answer: `FeaturePageBudgets.currenciesAnswer`,
      },
      {
        id: `faq-warning`,
        question: `FeaturePageBudgets.warningQuestion`,
        answer: `FeaturePageBudgets.warningAnswer`,
      },
      {
        id: `faq-envelopes`,
        question: `FeaturePageBudgets.envelopesQuestion`,
        answer: `FeaturePageBudgets.envelopesAnswer`,
      },
      {
        id: `faq-plan`,
        question: `FeaturePageBudgets.planQuestion`,
        answer: `FeaturePageBudgets.planAnswer`,
        billing: true,
      },
    ],
    shot: {
      name: `feature-budgets`,
      height: 880,
      alt: `FeaturePageBudgets.alt`,
      caption: `FeaturePageBudgets.caption`,
    },
    updated: `2026-12-16`,
  },
  {
    slug: `goals`,
    name: `FeaturePageGoals.name`,
    title: `FeaturePageGoals.title`,
    description: `FeaturePageGoals.description`,
    selfHostedDescription: `FeaturePageGoals.descriptionSelfHosted`,
    h1: `FeaturePageGoals.h1`,
    answer: `FeaturePageGoals.answer`,
    selfHostedAnswer: `FeaturePageGoals.answerSelfHosted`,
    summary: `FeaturePageGoals.summary`,
    how: [`FeaturePageGoals.how1`, `FeaturePageGoals.how2`],
    questions: [
      {
        id: `faq-offline`,
        question: `FeaturePageGoals.offlineQuestion`,
        answer: `FeaturePageGoals.offlineAnswer`,
      },
      {
        id: `faq-balance`,
        question: `FeaturePageGoals.balanceQuestion`,
        answer: `FeaturePageGoals.balanceAnswer`,
      },
      {
        id: `faq-currency`,
        question: `FeaturePageGoals.currencyQuestion`,
        answer: `FeaturePageGoals.currencyAnswer`,
      },
      {
        id: `faq-members`,
        question: `FeaturePageGoals.membersQuestion`,
        answer: `FeaturePageGoals.membersAnswer`,
      },
      {
        id: `faq-plan`,
        question: `FeaturePageGoals.planQuestion`,
        answer: `FeaturePageGoals.planAnswer`,
        billing: true,
      },
    ],
    shot: {
      name: `feature-goals`,
      height: 912,
      alt: `FeaturePageGoals.alt`,
      caption: `FeaturePageGoals.caption`,
    },
    updated: `2026-12-16`,
  },
  {
    slug: `telegram-bot`,
    name: `FeaturePageTelegramBot.name`,
    title: `FeaturePageTelegramBot.title`,
    description: `FeaturePageTelegramBot.description`,
    h1: `FeaturePageTelegramBot.h1`,
    answer: `FeaturePageTelegramBot.answer`,
    summary: `FeaturePageTelegramBot.summary`,
    how: [`FeaturePageTelegramBot.how1`, `FeaturePageTelegramBot.how2`],
    questions: [
      {
        id: `faq-self-host`,
        question: `FeaturePageTelegramBot.selfHostQuestion`,
        answer: `FeaturePageTelegramBot.selfHostAnswer`,
      },
      {
        id: `faq-group-chat`,
        question: `FeaturePageTelegramBot.groupQuestion`,
        answer: `FeaturePageTelegramBot.groupAnswer`,
      },
      {
        id: `faq-transfer`,
        question: `FeaturePageTelegramBot.transferQuestion`,
        answer: `FeaturePageTelegramBot.transferAnswer`,
      },
      {
        id: `faq-voice`,
        question: `FeaturePageTelegramBot.voiceQuestion`,
        answer: `FeaturePageTelegramBot.voiceAnswer`,
      },
      {
        id: `faq-cost`,
        question: `FeaturePageTelegramBot.costQuestion`,
        answer: `FeaturePageTelegramBot.costAnswer`,
        selfHostedAnswer: `FeaturePageTelegramBot.costAnswerSelfHosted`,
      },
    ],
    shot: {
      name: `feature-telegram-bot`,
      height: 883,
      alt: `FeaturePageTelegramBot.alt`,
      caption: `FeaturePageTelegramBot.caption`,
    },
    demoLookOnly: true,
    updated: `2026-12-05`,
  },
  {
    slug: `import`,
    name: `FeaturePageImport.name`,
    title: `FeaturePageImport.title`,
    description: `FeaturePageImport.description`,
    h1: `FeaturePageImport.h1`,
    answer: `FeaturePageImport.answer`,
    summary: `FeaturePageImport.summary`,
    how: [`FeaturePageImport.how1`, `FeaturePageImport.how2`],
    guide: source(`docs/imports.md`),
    questions: [
      {
        id: `faq-duplicates`,
        question: `FeaturePageImport.duplicatesQuestion`,
        answer: `FeaturePageImport.duplicatesAnswer`,
      },
      {
        id: `faq-undo`,
        question: `FeaturePageImport.undoQuestion`,
        answer: `FeaturePageImport.undoAnswer`,
      },
      {
        id: `faq-categories`,
        question: `FeaturePageImport.categoriesQuestion`,
        answer: `FeaturePageImport.categoriesAnswer`,
      },
      {
        id: `faq-history`,
        question: `FeaturePageImport.historyQuestion`,
        answer: `FeaturePageImport.historyAnswer`,
        selfHostedAnswer: `FeaturePageImport.historyAnswerSelfHosted`,
      },
      {
        id: `faq-pdf`,
        question: `FeaturePageImport.pdfQuestion`,
        answer: `FeaturePageImport.pdfAnswer`,
      },
    ],
    // The transactions list the imported rows land in: the statement import screen has no
    // capture recipe yet, so this page reuses the small-business page's picture.
    shot: {
      name: `for-small-business`,
      height: 1096,
      alt: `FeaturePageImport.alt`,
      caption: `FeaturePageImport.caption`,
    },
    demoLookOnly: true,
    updated: `2026-12-29`,
  },
  {
    slug: `no-bank-login`,
    related: `import`,
    name: `FeaturePageNoBankLogin.name`,
    title: `FeaturePageNoBankLogin.title`,
    description: `FeaturePageNoBankLogin.description`,
    h1: `FeaturePageNoBankLogin.h1`,
    answer: `FeaturePageNoBankLogin.answer`,
    summary: `FeaturePageNoBankLogin.summary`,
    how: [`FeaturePageNoBankLogin.how1`, `FeaturePageNoBankLogin.how2`],
    guide: `${DOCS_PATH}/import-statement`,
    questions: [
      {
        id: `faq-access`,
        question: `FeaturePageNoBankLogin.accessQuestion`,
        answer: `FeaturePageNoBankLogin.accessAnswer`,
      },
      {
        id: `faq-banks`,
        question: `FeaturePageNoBankLogin.banksQuestion`,
        answer: `FeaturePageNoBankLogin.banksAnswer`,
      },
      {
        id: `faq-typing`,
        question: `FeaturePageNoBankLogin.typingQuestion`,
        answer: `FeaturePageNoBankLogin.typingAnswer`,
      },
      {
        id: `faq-connected`,
        question: `FeaturePageNoBankLogin.connectedQuestion`,
        answer: `FeaturePageNoBankLogin.connectedAnswer`,
      },
      {
        id: `faq-safer`,
        question: `FeaturePageNoBankLogin.saferQuestion`,
        answer: `FeaturePageNoBankLogin.saferAnswer`,
      },
    ],
    shot: {
      name: `home-accounts`,
      height: 1072,
      alt: `FeaturePageNoBankLogin.alt`,
      caption: `FeaturePageNoBankLogin.caption`,
    },
    demoLookOnly: true,
    updated: `2026-12-28`,
  },
]

/**
 * One of {@link FEATURE_PAGES} in the language of `t`: every key replaced by its words, as the page
 * reads with `billing` (`State.billing`).
 */
export function featurePageIn(
  t: Translator<string>,
  page: FeaturePage,
  billing = true,
): FeaturePage {
  return {
    ...page,
    name: t.t(page.name),
    title: t.t(page.title),
    description: t.t(!billing && page.selfHostedDescription || page.description),
    h1: t.t(page.h1),
    answer: t.t(!billing && page.selfHostedAnswer || page.answer),
    summary: t.t(page.summary),
    how: page.how.map((key) => t.t(key)),
    questions: questionsIn(t, page.questions, billing),
    shot: { ...page.shot, alt: t.t(page.shot.alt), caption: t.t(page.shot.caption) },
  }
}

/** The address of the feature page `slug` in `language`: `/features/<slug>`, `/de/features/<slug>`. */
export function featurePath(slug: string, language: Language = DEFAULT_LANGUAGE): string {
  return localePath(language, `/features/${slug}`)
}

/** The feature page at `/features/<slug>`, or `undefined` for an address that has none. */
export function featurePage(slug: string): FeaturePage | undefined {
  return FEATURE_PAGES.find((page) => page.slug === slug)
}

/** A section of a feature page, in its fixed order. */
export interface FeaturePageSection {
  id: `what` | `how` | `limits` | `questions`
  label: string
}

/**
 * The sections a feature page draws, in order, labelled in the language of `t`: a section with
 * nothing to say is left out, and so is its "On this page" entry, because both read this list.
 */
export function featurePageSections(
  t: Translator<string>,
  page: FeaturePage,
  feature: Feature,
): FeaturePageSection[] {
  const sections: (FeaturePageSection | false)[] = [
    feature.facts.length > 0 && { id: `what`, label: t.t(`FeaturePage.what`) },
    (page.how.length > 0 || Boolean(feature.visual)) &&
    { id: `how`, label: t.t(`FeaturePage.how`) },
    (feature.notYet?.length ?? 0) > 0 && { id: `limits`, label: t.t(`FeaturePage.limits`) },
    page.questions.length > 0 && { id: `questions`, label: t.t(`FeaturePage.questions`) },
  ]
  return sections.filter((section): section is FeaturePageSection => section !== false)
}

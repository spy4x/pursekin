/**
 * The pages for people in one money situation (`/for/<slug>`): each opens with the visitor's
 * situation, shows one real screen, offers the demo and says plainly what Pursekin does not do.
 * Every word is a key of the `site` catalog (`i18n/site/`), so each page exists in every language
 * the site serves. They stay apart from `FEATURE_PAGES`, so `/features/expats` stays a 404.
 *
 * @module
 */
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { PhoneShot } from "./components/shot.tsx"
import type { FeatureQuestion } from "./features-data.tsx"
import { householdValues, lifetimeValues } from "./household.ts"
import { DEFAULT_LANGUAGE, localePath } from "./languages.ts"
import { type LifetimeOffer, priceUpdated } from "./lifetime.ts"

/**
 * The currencies the European Central Bank publishes a daily rate for, and the euro they are
 * quoted in. Read from https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml on 2026-11-18
 * (the rates of 2026-11-17).
 */
export const ECB_CURRENCIES = [
  `AUD`,
  `BRL`,
  `CAD`,
  `CHF`,
  `CNY`,
  `CZK`,
  `DKK`,
  `EUR`,
  `GBP`,
  `HKD`,
  `HUF`,
  `IDR`,
  `ILS`,
  `INR`,
  `ISK`,
  `JPY`,
  `KRW`,
  `MXN`,
  `MYR`,
  `NOK`,
  `NZD`,
  `PHP`,
  `PLN`,
  `RON`,
  `SEK`,
  `SGD`,
  `THB`,
  `TRY`,
  `USD`,
  `ZAR`,
] as const

/** A word and what it means, in a page's own block. */
export interface AudienceTerm {
  term: string
  detail: string
}

/** One side of "Where Pursekin fits": a heading and what belongs under it. */
export interface AudienceColumn {
  title: string
  items: readonly string[]
}

/**
 * The block only this page has: a paragraph, a list of terms with an optional closing paragraph,
 * or two columns. `id` is the section's anchor. While billing is off, `selfHostedBody` replaces a
 * body that names the paid cloud, and `note`, which is about its price, is left out.
 */
export type AudienceBlock =
  & { id: string; title: string }
  & (
    | { kind: `text`; body: string; selfHostedBody?: string }
    | { kind: `terms`; terms: readonly AudienceTerm[]; note?: string }
    | { kind: `columns`; columns: readonly AudienceColumn[] }
  )

/**
 * One audience page. In {@link AUDIENCE_PAGES} every text field is a key of the `site` catalog;
 * {@link audiencePageIn} turns them into the words of one language.
 */
export interface AudiencePage {
  /** The page's address: `/for/<slug>`. Never renamed. */
  slug: string
  /** The last crumb, and the page's name in links. */
  name: string
  /** The `<title>`, in the words people search with. */
  title: string
  /** The meta description, under 155 characters. */
  description: string
  h1: string
  /** The answer: its first sentence names the visitor's situation. */
  answer: string
  /** What the page must say before anything else: a paragraph right after the answer. */
  disclaimer?: string
  how: readonly string[]
  block: AudienceBlock
  /** "What Pursekin does not do": limits of the product, not planned work. */
  limits: readonly string[]
  questions: readonly FeatureQuestion[]
  /** The page's one screenshot. */
  shot: PhoneShot
  /** The two feature pages the page closes with, by slug. */
  features: readonly [string, string]
  /** The day this page's words last changed: its "Last updated" line and the sitemap's `lastmod`. */
  updated: string
  /**
   * The words that name the lifetime plan's price, for a page that names the plan's: they replace
   * the block's note and an answer, by its question's id, while that plan is sold. The page then
   * also links `/pricing` as "Or pay once" and is dated by that price.
   */
  once?: { note: string; answers: Readonly<Record<string, string>> }
  /**
   * The cloud's member limit, for a page about running Pursekin yourself: the page then closes with
   * the self-hosting guide first, and account creation last with this line under it.
   */
  cloudLimit?: string
}

/** The day the pages' words last changed. */
export const AUDIENCE_UPDATED = `2026-11-18`

/**
 * The audience pages, in the order the links list them, with their words as catalog keys. The pull
 * request that added them lists each claim with the file behind it.
 */
export const AUDIENCE_PAGES: readonly AudiencePage[] = [
  {
    slug: `individuals`,
    name: `AudienceIndividuals.name`,
    title: `AudienceIndividuals.title`,
    description: `AudienceIndividuals.description`,
    h1: `AudienceIndividuals.h1`,
    answer: `AudienceIndividuals.answer`,
    how: [`AudienceIndividuals.how1`, `AudienceIndividuals.how2`, `AudienceIndividuals.how3`],
    block: {
      id: `own-server`,
      title: `AudienceIndividuals.blockTitle`,
      kind: `text`,
      body: `AudienceIndividuals.blockBody`,
      selfHostedBody: `AudienceIndividuals.blockBodySelfHosted`,
    },
    limits: [`AudienceIndividuals.limit1`, `AudienceIndividuals.limit2`],
    questions: [
      { id: `alone`, question: `AudienceIndividuals.q1`, answer: `AudienceIndividuals.a1` },
      {
        id: `free`,
        question: `AudienceIndividuals.q2`,
        answer: `AudienceIndividuals.a2`,
        billing: true,
      },
      { id: `statements`, question: `AudienceIndividuals.q3`, answer: `AudienceIndividuals.a3` },
      { id: `add-partner`, question: `AudienceIndividuals.q4`, answer: `AudienceIndividuals.a4` },
    ],
    shot: {
      name: `feature-budgets`,
      height: 880,
      alt: `AudienceIndividuals.alt`,
      caption: `AudienceIndividuals.caption`,
    },
    features: [`import`, `budgets`],
    updated: `2026-12-27`,
  },
  {
    slug: `expats`,
    name: `AudienceExpats.name`,
    title: `AudienceExpats.title`,
    description: `AudienceExpats.description`,
    h1: `AudienceExpats.h1`,
    answer: `AudienceExpats.answer`,
    how: [`AudienceExpats.how1`, `AudienceExpats.how2`, `AudienceExpats.how3`],
    block: {
      id: `currencies`,
      title: `AudienceExpats.blockTitle`,
      kind: `text`,
      body: `AudienceExpats.blockBody`,
    },
    limits: [`AudienceExpats.limit1`, `AudienceExpats.limit3`],
    questions: [
      { id: `bank-rate`, question: `AudienceExpats.q1`, answer: `AudienceExpats.a1` },
      { id: `past-transactions`, question: `AudienceExpats.q2`, answer: `AudienceExpats.a2` },
      { id: `every-currency`, question: `AudienceExpats.q3`, answer: `AudienceExpats.a3` },
      { id: `statements`, question: `AudienceExpats.q4`, answer: `AudienceExpats.a4` },
    ],
    shot: {
      name: `for-expats`,
      height: 1268,
      alt: `AudienceExpats.alt`,
      caption: `AudienceExpats.caption`,
    },
    features: [`multi-currency`, `live-sync`],
    updated: AUDIENCE_UPDATED,
  },
  {
    slug: `couples`,
    name: `AudienceCouples.name`,
    title: `AudienceCouples.title`,
    description: `AudienceCouples.description`,
    h1: `AudienceCouples.h1`,
    answer: `AudienceCouples.answer`,
    how: [`AudienceCouples.how1`, `AudienceCouples.how2`],
    block: {
      id: `ours-mine-yours`,
      title: `AudienceCouples.blockTitle`,
      kind: `terms`,
      terms: [
        { term: `AudienceCouples.oursTerm`, detail: `AudienceCouples.oursDetail` },
        { term: `AudienceCouples.mineTerm`, detail: `AudienceCouples.mineDetail` },
        { term: `AudienceCouples.yoursTerm`, detail: `AudienceCouples.yoursDetail` },
      ],
      note: `AudienceCouples.blockNote`,
    },
    limits: [`AudienceCouples.limit1`, `AudienceCouples.limit2`, `AudienceCouples.limit3`],
    questions: [
      { id: `hide-account`, question: `AudienceCouples.q1`, answer: `AudienceCouples.a1` },
      { id: `second-household`, question: `AudienceCouples.q2`, answer: `AudienceCouples.a2` },
      {
        id: `second-plan`,
        question: `AudienceCouples.q3`,
        answer: `AudienceCouples.a3`,
        billing: true,
      },
      { id: `split-bills`, question: `AudienceCouples.q4`, answer: `AudienceCouples.a4` },
    ],
    shot: {
      name: `for-couples`,
      height: 1224,
      alt: `AudienceCouples.alt`,
      caption: `AudienceCouples.caption`,
    },
    features: [`households`, `live-sync`],
    updated: `2026-12-28`,
    once: {
      note: `AudienceCouples.blockNoteOnce`,
      answers: { "second-plan": `AudienceCouples.a3Once` },
    },
  },
  {
    slug: `families`,
    name: `AudienceFamilies.name`,
    title: `AudienceFamilies.title`,
    description: `AudienceFamilies.description`,
    h1: `AudienceFamilies.h1`,
    answer: `AudienceFamilies.answer`,
    how: [`AudienceFamilies.how1`, `AudienceFamilies.how2`],
    block: {
      id: `roles`,
      title: `AudienceFamilies.blockTitle`,
      kind: `terms`,
      terms: [
        { term: `AudienceFamilies.editorTerm`, detail: `AudienceFamilies.editorDetail` },
        { term: `AudienceFamilies.adminTerm`, detail: `AudienceFamilies.adminDetail` },
        { term: `AudienceFamilies.ownerTerm`, detail: `AudienceFamilies.ownerDetail` },
      ],
    },
    limits: [`AudienceFamilies.limit1`, `AudienceFamilies.limit2`, `AudienceFamilies.limit3`],
    questions: [
      {
        id: `self-hosted-features`,
        question: `AudienceFamilies.q1`,
        answer: `AudienceFamilies.a1`,
      },
      { id: `children`, question: `AudienceFamilies.q2`, answer: `AudienceFamilies.a2` },
      {
        id: `member-limit`,
        question: `AudienceFamilies.q3`,
        answer: `AudienceFamilies.a3`,
        selfHostedQuestion: `AudienceFamilies.q3SelfHosted`,
        selfHostedAnswer: `AudienceFamilies.a3SelfHosted`,
      },
      {
        id: `move-from-cloud`,
        question: `AudienceFamilies.q4`,
        answer: `AudienceFamilies.a4`,
        billing: true,
      },
    ],
    shot: {
      name: `for-families`,
      height: 1000,
      alt: `AudienceFamilies.alt`,
      caption: `AudienceFamilies.caption`,
    },
    features: [`self-hosting`, `households`],
    updated: `2026-12-29`,
    cloudLimit: `AudienceFamilies.cloudLimit`,
  },
  {
    slug: `small-business`,
    name: `AudienceSmallBusiness.name`,
    title: `AudienceSmallBusiness.title`,
    description: `AudienceSmallBusiness.description`,
    h1: `AudienceSmallBusiness.h1`,
    answer: `AudienceSmallBusiness.answer`,
    disclaimer: `AudienceSmallBusiness.notAccounting`,
    how: [
      `AudienceSmallBusiness.how1`,
      `AudienceSmallBusiness.how2`,
      `AudienceSmallBusiness.how3`,
    ],
    block: {
      id: `where-it-fits`,
      title: `AudienceSmallBusiness.blockTitle`,
      kind: `columns`,
      columns: [
        {
          title: `AudienceSmallBusiness.useTitle`,
          items: [`AudienceSmallBusiness.use1`, `AudienceSmallBusiness.use2`],
        },
        {
          title: `AudienceSmallBusiness.keepTitle`,
          items: [
            `AudienceSmallBusiness.keep1`,
            `AudienceSmallBusiness.keep2`,
            `AudienceSmallBusiness.keep3`,
          ],
        },
      ],
    },
    limits: [
      `AudienceSmallBusiness.limit1`,
      `AudienceSmallBusiness.limit2`,
      `AudienceSmallBusiness.limit3`,
      `AudienceSmallBusiness.limit4`,
    ],
    questions: [
      {
        id: `replace-accounting`,
        question: `AudienceSmallBusiness.q1`,
        answer: `AudienceSmallBusiness.a1`,
      },
      { id: `read-only`, question: `AudienceSmallBusiness.q2`, answer: `AudienceSmallBusiness.a2` },
      {
        id: `business-personal`,
        question: `AudienceSmallBusiness.q3`,
        answer: `AudienceSmallBusiness.a3`,
      },
      { id: `bank-sync`, question: `AudienceSmallBusiness.q4`, answer: `AudienceSmallBusiness.a4` },
    ],
    shot: {
      name: `for-small-business`,
      height: 1096,
      alt: `AudienceSmallBusiness.alt`,
      caption: `AudienceSmallBusiness.caption`,
    },
    features: [`multi-currency`, `households`],
    updated: `2026-12-28`,
  },
]

/** The audience page at `/for/<slug>`, or `undefined` for an address that has none. */
export function audiencePage(slug: string): AudiencePage | undefined {
  return AUDIENCE_PAGES.find((page) => page.slug === slug)
}

/** The address of the audience page `slug` in `language`. */
export function audiencePath(slug: string, language: Language = DEFAULT_LANGUAGE): string {
  return localePath(language, `/for/${slug}`)
}

/** The numbers a page's messages name, with the lifetime plan's while it is sold. */
function valuesIn(t: Translator<string>, lifetime: LifetimeOffer | undefined) {
  return lifetime ? lifetimeValues(lifetime, t.language) : householdValues(t.language)
}

/** The block of a page in the language of `t`, with the values its messages name. */
function blockIn(
  t: Translator<string>,
  block: AudienceBlock,
  lifetime: LifetimeOffer | undefined,
  billing: boolean,
): AudienceBlock {
  const values = {
    ...valuesIn(t, lifetime),
    codes: new Intl.ListFormat(t.language, { style: `long` }).format(ECB_CURRENCIES),
  }
  const title = t.t(block.title)
  if (block.kind === `text`) {
    const body = !billing && block.selfHostedBody || block.body
    return { ...block, title, body: t.t(body, values) }
  }
  if (block.kind === `columns`) {
    const columns = block.columns.map((column) => ({
      title: t.t(column.title),
      items: column.items.map((item) => t.t(item)),
    }))
    return { ...block, title, columns }
  }
  return {
    ...block,
    title,
    terms: block.terms.map(({ term, detail }) => ({ term: t.t(term), detail: t.t(detail) })),
    note: billing && block.note ? t.t(block.note, values) : undefined,
  }
}

/**
 * The page `keys` in the language of `t`, as it reads with `lifetime` (`State.lifetime`) and
 * `billing` (`State.billing`): without it the page sells nothing.
 */
export function audiencePageIn(
  t: Translator<string>,
  keys: AudiencePage,
  lifetime?: LifetimeOffer,
  billing = true,
): AudiencePage {
  const values = valuesIn(t, lifetime)
  const once = lifetime && keys.once
  const block = once && keys.block.kind === `terms`
    ? { ...keys.block, note: once.note }
    : keys.block
  return {
    ...keys,
    once,
    updated: once ? priceUpdated(keys.updated, lifetime) : keys.updated,
    name: t.t(keys.name),
    title: t.t(keys.title),
    description: t.t(keys.description),
    h1: t.t(keys.h1),
    answer: t.t(keys.answer),
    disclaimer: keys.disclaimer && t.t(keys.disclaimer),
    cloudLimit: keys.cloudLimit && t.t(keys.cloudLimit, values),
    how: keys.how.map((key) => t.t(key)),
    block: blockIn(t, block, lifetime, billing),
    limits: keys.limits.map((key) => t.t(key)),
    questions: keys.questions.filter((entry) => billing || !entry.billing).map((
      { id, question, answer, selfHostedQuestion, selfHostedAnswer },
    ) => ({
      id,
      question: t.t(!billing && selfHostedQuestion || question),
      answer: t.t(!billing && selfHostedAnswer || (once?.answers[id] ?? answer), values),
    })),
    shot: { ...keys.shot, alt: t.t(keys.shot.alt), caption: t.t(keys.shot.caption) },
  }
}

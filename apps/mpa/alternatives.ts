/**
 * The shape of a comparison page (`/alternatives/<slug>`) and the helpers that address, look up
 * and translate one. The pages themselves are data, in `alternatives-data.ts`.
 *
 * @module
 */
import type { ComparisonValue } from "@spy4x/preact-ui/comparison-table"
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { type FeatureQuestion, questionsIn } from "./features-data.tsx"
import { DEFAULT_LANGUAGE, localePath } from "./languages.ts"
import { ALTERNATIVES } from "./alternatives-data.ts"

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
  /** The note while billing is off, when `note` names the cloud's price. */
  selfHostedNote?: string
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
  /**
   * The address of each other tag in `moving` and `steps`: the tool's own page on what the
   * sentence says.
   */
  movingLinks?: Readonly<Record<string, string>>
  /** The move in order, under `moving`. A step's text may carry the same tags. */
  steps?: readonly { title: string; text: string }[]
  /** The app imports this tool's export, so the page says when that import needs a paid plan. */
  importable?: true
  /** 3 to 5 questions people type, with answers that stand alone. */
  questions: readonly FeatureQuestion[]
  /**
   * The other tool is paid, so the page links `/pricing` as "Or pay once" while the lifetime plan
   * is sold.
   */
  payOnce?: boolean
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
 * `method`, `better`, `moving` and `steps`, which carry links and stay keys for the page's `rich`.
 * It reads as with `billing` (`State.billing`): without it no sentence names the cloud's price.
 */
export function alternativeIn(
  t: Translator<string>,
  page: Alternative,
  billing = true,
): Alternative {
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
      note: row.note && t.t(!billing && row.selfHostedNote || row.note),
      source: row.source && source(row.source),
      sources: row.sources?.map(source),
    })),
    fit: t.t(page.fit),
    questions: questionsIn(t, page.questions, billing),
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

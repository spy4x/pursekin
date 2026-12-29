import { API_DOCS_HEAD, API_DOCS_PATH } from "./api-docs.ts"
import { ABOUT_UPDATED, aboutHead } from "./routes/[[lang]]/about.tsx"
import { CONTACT_UPDATED, contactHead } from "./routes/[[lang]]/contact.tsx"
import { FEATURES_HEAD, FEATURES_UPDATED } from "./routes/[[lang]]/features.tsx"
import { PRICING_UPDATED, pricingHead } from "./routes/[[lang]]/pricing.tsx"
import { HOME_UPDATED, homeHead } from "./routes/index.tsx"
import { PRIVACY_HEAD } from "./routes/[[lang]]/privacy.tsx"
import { COPY_PRIVACY_HEAD } from "./components/copy-privacy.tsx"
import { SECURITY_UPDATED, securityHead } from "./routes/[[lang]]/security.tsx"
import { TERMS_HEAD, termsUpdated } from "./routes/[[lang]]/terms.tsx"
import { SUBSCRIBE_UPDATED, subscribeHead } from "./subscribers.tsx"
import { CHANGELOG, CHANGELOG_PATH } from "./changelog.ts"
import { DOC_SLUGS, DOCS_PATH, readDoc } from "./docs-site.ts"
import { CHANGELOG_HEAD } from "./routes/[[lang]]/changelog.tsx"
import { DOCS_HEAD } from "./routes/[[lang]]/docs/index.tsx"
import { docTitle } from "./routes/[[lang]]/docs/[slug].tsx"
import { AUDIENCE_PAGES, audiencePageIn, audiencePath } from "./audience-data.ts"
import { type LifetimeOffer, priceUpdated } from "./lifetime.ts"
import { FEATURE_PAGES, featurePageIn, featurePath } from "./features-data.tsx"
import { alternativeIn, alternativePath, ALTERNATIVES_UPDATED } from "./alternatives.ts"
import { ALTERNATIVES } from "./alternatives-data.ts"
import { ALTERNATIVES_HEAD } from "./routes/[[lang]]/alternatives/index.tsx"
import { siteEnglishText } from "@ui/newsletter/site-text.ts"
import { apiDocsOn, FORM_ACTIONS } from "@ui/shell/progressive.tsx"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { State } from "./utils.ts"

/** A page's title and description. */
interface PageHead {
  title: string
  description: string
}

/** One public page, as `sitemap.xml` and `llms.txt` describe it. */
export interface SitePage {
  path: string
  /** The page's English `<title>`, taken from its head. */
  title: string
  /** The page's English meta description, taken from its head. */
  description: string
  /** The page's head in the language of `t`; only a page that is translated has one. */
  headIn?: (t: Translator<string>) => PageHead
  /**
   * The day the page's content last changed, `YYYY-MM-DD`: the sitemap's `lastmod`. Set by hand
   * when the content changes, never the build date: a date that changes on every deploy tells a
   * crawler nothing.
   */
  updated: string
  /**
   * The page is English at every language's address, such as a legal page, so only its English
   * address is listed. Every other page is listed once per language.
   */
  oneLanguage?: boolean
}

/**
 * A page entry from its head, so the title and description are written once, on the page. A
 * translated page passes its head function, a page that is English everywhere its English head.
 */
function sitePage(
  path: string,
  head: PageHead | ((t: Translator<string>) => PageHead),
  updated: string,
  oneLanguage?: boolean,
): SitePage {
  const headIn = typeof head === `function` ? head : undefined
  const { title, description } = headIn?.(siteEnglishText()) ?? head as PageHead
  return { path, title, description, headIn, updated, oneLanguage }
}

/**
 * The day the changelog and the docs were first published: their date when the build had no
 * history to read (`deno task changelog` did not run), so the sitemap still dates them.
 */
export const DOCS_PUBLISHED = `2026-11-01`

/** The day `iso` falls on, `YYYY-MM-DD`, or {@link DOCS_PUBLISHED} without one. */
function day(iso: string | undefined): string {
  return iso?.slice(0, 10) ?? DOCS_PUBLISHED
}

/** Every published guide, each English at every language's address. */
function docSitePages(billing: boolean): SitePage[] {
  return DOC_SLUGS.map((slug) => {
    const doc = readDoc(slug, (path) => path, true, billing)!
    return sitePage(
      `${DOCS_PATH}/${slug}`,
      { title: docTitle(doc.title), description: doc.description },
      day(doc.updated),
      true,
    )
  })
}

/** Every feature page (`/features/<slug>`), with its English head and the day its words changed. */
function featureSitePages(billing: boolean): SitePage[] {
  return FEATURE_PAGES.map((keys) => {
    const page = featurePageIn(siteEnglishText(), keys, billing)
    return sitePage(featurePath(page.slug), page, page.updated)
  })
}

/** Every audience page (`/for/<slug>`), with its English head and the day its words changed. */
function audienceSitePages(lifetime: LifetimeOffer | undefined): SitePage[] {
  return AUDIENCE_PAGES.map((keys) => {
    const page = audiencePageIn(siteEnglishText(), keys, lifetime)
    return sitePage(audiencePath(page.slug), page, page.updated)
  })
}

/**
 * The comparisons' hub, dated by its newest comparison, then every comparison
 * (`/alternatives/<slug>`), each dated by the day its rows were checked.
 */
const ALTERNATIVE_SITE_PAGES: readonly SitePage[] = [
  sitePage(
    `/alternatives`,
    ALTERNATIVES_HEAD,
    ALTERNATIVES_UPDATED,
  ),
  ...ALTERNATIVES.map((keys) => {
    const page = alternativeIn(siteEnglishText(), keys)
    return sitePage(alternativePath(page.slug), page, page.checked)
  }),
]

/**
 * The website's public pages, in the order a visitor meets them. A page that names the lifetime
 * plan is described as it reads with `lifetime`, the plan at the moment of the request. It lives
 * apart from `site.tsx` because it reads every page's head, and every page imports `site.tsx`.
 */
export const sitePages = (lifetime?: LifetimeOffer, billing = true): readonly SitePage[] => [
  sitePage(`/`, homeHead(siteEnglishText(), billing), priceUpdated(HOME_UPDATED, lifetime)),
  sitePage(`/features`, FEATURES_HEAD, FEATURES_UPDATED),
  ...featureSitePages(billing),
  sitePage(
    `/pricing`,
    (t) => pricingHead(t, lifetime),
    priceUpdated(PRICING_UPDATED, lifetime),
  ),
  ...audienceSitePages(lifetime),
  ...ALTERNATIVE_SITE_PAGES,
  sitePage(API_DOCS_PATH, API_DOCS_HEAD, API_DOCS_HEAD.updated, true),
  sitePage(
    DOCS_PATH,
    DOCS_HEAD,
    day(docSitePages(billing).map(({ updated }) => updated).sort().at(-1)),
    true,
  ),
  ...docSitePages(billing),
  sitePage(CHANGELOG_PATH, CHANGELOG_HEAD, day(CHANGELOG.entries[0]?.date), true),
  sitePage(`/subscribe`, subscribeHead, SUBSCRIBE_UPDATED),
  sitePage(`/about`, aboutHead, ABOUT_UPDATED),
  sitePage(`/contact`, contactHead, CONTACT_UPDATED),
  sitePage(`/security`, securityHead, SECURITY_UPDATED),
  sitePage(`/privacy`, billing ? PRIVACY_HEAD : COPY_PRIVACY_HEAD, PRIVACY_HEAD.updated, true),
  sitePage(`/terms`, TERMS_HEAD, termsUpdated(), true),
]

/** The public pages as they read with no lifetime plan on sale. */
export const SITE_PAGES: readonly SitePage[] = sitePages()

/** The pages about the paid cloud, which answer 404 while billing is off. */
const CLOUD_PAGES: ReadonlySet<string> = new Set([
  `/pricing`,
  `/about`,
  `/contact`,
  `/security`,
  `/terms`,
])

/**
 * The pages a visitor can open now: {@link sitePages} without the newsletter page while
 * subscriptions are off, without {@link CLOUD_PAGES} while billing is off, and without the API
 * reference when `apiDocsOn` is false, which Pursekin never is.
 */
export function livePages(
  flags: Pick<State, "newsletter" | "notes" | "billing" | "lifetime">,
): readonly SitePage[] {
  return sitePages(flags.lifetime, flags.billing)
    .filter(({ path }) => flags.billing || !CLOUD_PAGES.has(path))
    .filter(({ path }) => flags.newsletter || path !== FORM_ACTIONS.subscribe)
    .filter(({ path }) => apiDocsOn(flags.notes) || path !== API_DOCS_PATH)
}

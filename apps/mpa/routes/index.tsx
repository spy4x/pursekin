import type { JSX } from "preact"
import type { PublicBlogPostSummary } from "@domain/blog"
import type { PublicContactLink } from "@domain/contact-links"
import { IconArrowDownTray, IconArrowRight, IconPlus, IconTelegram } from "@spy4x/preact-icons"
import { Button } from "@spy4x/preact-ui/button"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { FeatureCard } from "@spy4x/preact-ui/feature-card"
import { PageHero } from "@spy4x/preact-ui/page-hero"
import { PostList } from "@spy4x/preact-ui/post-list"
import { faqPageJsonLd } from "@spy4x/platform/universal/seo"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { BLOG_PATH, postAddress } from "../blog.ts"
import { listCoverImage } from "../blog-covers.ts"
import { ArrowLink } from "../components/arrow-link.tsx"
import { Band, type BandTone } from "../components/band.tsx"
import { CtaBand } from "../components/cta-band.tsx"
import { DemoButton } from "../components/demo-button.tsx"
import { FeatureLoop } from "../components/feature-loop.tsx"
import { FeatureSection } from "../components/features-section.tsx"
import { PlanCards } from "../components/plan-cards.tsx"
import { SectionIntro } from "../components/section-intro.tsx"
import { ShotFigure } from "../components/shot.tsx"
import { TrustGrid, type TrustItem } from "../components/trust-grid.tsx"
import { WhoBuilds } from "../components/who-builds.tsx"
import { AUTHOR_URL, CONTACT_EMAIL, REPOSITORY_URL } from "../brand.ts"
import { organizationId, organizationJsonLd } from "../contact-links.ts"
import { householdValues, lifetimeValues } from "../household.ts"
import { SITE_LANGUAGES } from "../languages.ts"
import {
  demoHref,
  PERSON_JSON_LD,
  SELF_HOST_GUIDE,
  SITE_NAME,
  SiteFrame,
  type SitePageHead,
  softwareId,
  softwareJsonLd,
} from "../site.tsx"
import { useSite } from "../use-site.tsx"
import { define, type State } from "../utils.ts"

/** The home page's title and description in the language of `t`: the price only with `billing`. */
export function homeHead(
  t: Translator<string>,
  billing: boolean,
): { title: string; description: string } {
  return {
    title: t.t(`Home.title`),
    description: billing
      ? t.t(`Home.description`, householdValues(t.language))
      : t.t(`HomeHero.definition`),
  }
}

/**
 * The day the home page's words last changed: the sitemap's `lastmod`, until the lifetime plan's
 * price changes after it (`priceUpdated`). Change it with them.
 */
export const HOME_UPDATED = `2026-12-29`

/** How many of the newest posts the page shows. */
const POSTS_SHOWN = 3

/** The three ways a transaction gets in, by catalog key, each with the page that explains it. */
const ENTRIES = [
  {
    id: `entry-file`,
    Icon: IconArrowDownTray,
    title: `HomeEntries.fileTitle`,
    text: `HomeEntries.fileText`,
    link: `HomeEntries.fileLink`,
    path: `/features/import`,
  },
  {
    id: `entry-hand`,
    Icon: IconPlus,
    title: `HomeEntries.handTitle`,
    text: `HomeEntries.handText`,
    link: `HomeEntries.handLink`,
    path: `/features/live-sync`,
  },
  {
    id: `entry-telegram`,
    Icon: IconTelegram,
    title: `HomeEntries.telegramTitle`,
    text: `HomeEntries.telegramText`,
    link: `HomeEntries.telegramLink`,
    path: `/features/telegram-bot`,
  },
] as const

/** What a careful person asks before trusting the product with money, by catalog key. */
const TRUST: readonly TrustItem[] = [
  { title: `HomeTrust.bankTitle`, text: `HomeTrust.bankText` },
  { title: `HomeTrust.seeTitle`, text: `HomeTrust.seeText` },
  { title: `HomeTrust.leaveTitle`, text: `HomeTrust.leaveText` },
  { title: `HomeTrust.stopTitle`, text: `HomeTrust.stopText` },
]

/**
 * The questions by their catalog keys, each written out so the catalog test finds it. One with
 * `billing` shows only while billing is so: a copy that sells nothing never mentions paying.
 */
const FAQ: readonly { id: string; question: string; answer: string; billing?: boolean }[] = [
  { id: `faq-bank`, question: `HomeFaq.bankQuestion`, answer: `HomeFaq.bankAnswer` },
  { id: `faq-other`, question: `HomeFaq.otherQuestion`, answer: `HomeFaq.otherAnswer` },
  { id: `faq-rates`, question: `HomeFaq.ratesQuestion`, answer: `HomeFaq.ratesAnswer` },
  {
    id: `faq-hide`,
    question: `HomeFaq.hideQuestion`,
    answer: `HomeFaq.hideAnswer`,
    billing: false,
  },
  {
    id: `faq-hide`,
    question: `HomeFaq.hideQuestion`,
    answer: `HomeFaq.hideAnswerPlan`,
    billing: true,
  },
  {
    id: `faq-trial`,
    question: `HomeFaq.trialQuestion`,
    answer: `HomeFaq.trialAnswer`,
    billing: true,
  },
  { id: `faq-phone`, question: `HomeFaq.phoneQuestion`, answer: `HomeFaq.phoneAnswer` },
  {
    id: `faq-stop`,
    question: `HomeFaq.stopQuestion`,
    answer: `HomeFaq.stopAnswer`,
    billing: true,
  },
]

/** The questions in the language of `t`, each answer as plain text for the structured data. */
function faqItems(t: Translator<string>, billing: boolean) {
  const values = householdValues(t.language)
  return FAQ.filter((item) => item.billing === undefined || item.billing === billing)
    .map(({ id, question, answer }) => ({
      id,
      question: t.t(question),
      answerText: t.t(answer, values),
    }))
}

/**
 * The page's structured data: the site, the software and its author, the questions, and the
 * organization with its contact links once there are any.
 */
function homeJsonLd(
  t: Translator<string>,
  origin: string,
  { billing, lifetime }: Pick<State, "billing" | "lifetime">,
  contactLinks: readonly PublicContactLink[],
): unknown[] {
  const organization = organizationJsonLd(origin, contactLinks)
  return [
    {
      "@type": `WebSite`,
      "@id": `${origin}/#website`,
      name: SITE_NAME,
      url: `${origin}/`,
      inLanguage: SITE_LANGUAGES,
      // Whoever runs the site: the organization with the contact links once there is one.
      publisher: { "@id": organization ? organizationId(origin) : PERSON_JSON_LD["@id"] },
      about: { "@id": softwareId(origin) },
    },
    softwareJsonLd(
      origin,
      { description: t.t(`HomeHero.definition`) },
      { withPaidPlans: billing, lifetime },
    ),
    PERSON_JSON_LD,
    faqPageJsonLd(faqItems(t, billing)),
    ...(organization ? [organization] : []),
  ]
}

/** What the product looks like, what it costs, and the demo as the one filled button. */
function Hero(
  { state }: {
    state: Pick<State, "spaOrigin" | "demoOrigin" | "billing" | "lifetime" | "founding">
  },
): JSX.Element {
  const { t, language, href } = useSite()
  const founding = state.founding !== undefined
  return (
    <PageHero
      size="home"
      title={t.t(`HomeHero.title`)}
      lead={t.t(`HomeHero.lead`, { definition: t.t(`HomeHero.definition`) })}
      mediaPlacement="side"
      media={
        <ShotFigure
          shot={{
            name: `home-accounts`,
            height: 1072,
            alt: t.t(`HomeHero.alt`),
            caption: t.t(`HomeHero.caption`),
          }}
        />
      }
    >
      <div class="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap">
        <DemoButton
          demo={demoHref(state)}
          from="hero"
          e2e="home-demo"
          describedBy="hero-demo-note"
        />
        {state.billing && (
          <Button
            href={`${state.spaOrigin}/sign-up`}
            size="lg"
            variant="outline"
            class="w-full sm:w-auto"
            data-e2e="home-sign-up"
            data-umami-event="sign-up"
            data-umami-event-from="hero"
          >
            {t.t(`PricingHousehold.action`)}
          </Button>
        )}
      </div>
      <p id="hero-demo-note" class="text-sm text-muted">{t.t(`AudiencePage.demoNote`)}</p>
      {state.billing && (
        <p class="max-w-lg text-pretty">
          {state.lifetime
            ? t.t(`HomeHero.priceOnce`, lifetimeValues(state.lifetime, language, founding))
            : t.t(`HomeHero.price`, householdValues(language, founding))}
          {/* Japanese and Chinese put no space after a full stop. */}
          {state.founding && language !== `ja` && language !== `zh-CN` && ` `}
          {state.founding && t.t(`HomeHero.priceFounding`, { places: state.founding.places })}
        </p>
      )}
      <a
        href={href(SELF_HOST_GUIDE)}
        class="inline-flex min-h-11 items-center gap-1 self-start font-medium text-primary hover:underline"
        data-e2e="home-self-host"
        data-umami-event="self-host"
        data-umami-event-from="hero"
      >
        {t.t(`HomeHero.selfHost`)} <IconArrowRight class="size-4" />
      </a>
    </PageHero>
  )
}

/**
 * What the product does, a picture of the real app beside each part. Beside two lines of text, the
 * tall stills are narrower than on a phone, so the desktop rows stay dense.
 */
function Rows({ tone }: { tone: BandTone }): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone={tone} id="what" labelledBy="what-title">
      <div class="flex flex-col gap-12">
        <SectionIntro id="what-title" title={t.t(`HomeRows.title`)} />
        <FeatureSection
          id="currencies"
          title={t.t(`HomeRows.currencyTitle`)}
          lead={t.t(`HomeRows.currencyText`)}
          more={{ href: href(`/features/multi-currency`) }}
          visual={
            <div class="xl:mx-auto xl:max-w-xs">
              <ShotFigure
                lazy
                shot={{
                  name: `for-expats`,
                  height: 1268,
                  alt: t.t(`FeaturePageMultiCurrency.alt`),
                  caption: t.t(`FeaturePageMultiCurrency.caption`),
                }}
              />
            </div>
          }
        />
        <FeatureSection
          id="household"
          title={t.t(`HomeRows.householdTitle`)}
          lead={t.t(`HomeRows.householdText`)}
          more={{ href: href(`/features/households`) }}
          visual={<FeatureLoop loop="realtime" />}
          flip
        />
        <FeatureSection
          id="budgets"
          title={t.t(`HomeRows.budgetTitle`)}
          lead={t.t(`HomeRows.budgetText`)}
          more={{ href: href(`/features/budgets`) }}
          visual={
            <div class="xl:mx-auto xl:max-w-xs">
              <ShotFigure
                lazy
                shot={{
                  name: `feature-budgets`,
                  height: 880,
                  alt: t.t(`FeaturePageBudgets.alt`),
                  caption: t.t(`FeaturePageBudgets.caption`),
                }}
              />
            </div>
          }
        />
        <a
          href={href(`/features`)}
          class="inline-flex min-h-11 items-center gap-1 self-start font-medium text-primary hover:underline"
        >
          {t.t(`HomeRows.all`)} <IconArrowRight class="size-4" />
        </a>
      </div>
    </Band>
  )
}

function Entries({ tone }: { tone: BandTone }): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone={tone} id="entries" labelledBy="entries-title">
      <div class="flex flex-col gap-8">
        <SectionIntro
          id="entries-title"
          title={t.t(`HomeEntries.title`)}
          lead={t.t(`HomeEntries.lead`)}
        />
        <div class="grid gap-6 md:grid-cols-3">
          {ENTRIES.map(({ id, Icon, title, text, link, path }) => (
            <FeatureCard
              key={id}
              id={id}
              Icon={Icon}
              title={t.t(title)}
              href={href(path)}
              linkLabel={t.t(link)}
              class="[&_a]:min-h-11"
            >
              {t.t(text)}
            </FeatureCard>
          ))}
        </div>
      </div>
    </Band>
  )
}

/** The plans of `/pricing`, with the self-hosting guide and the comparisons under the free one. */
function Cost(
  { tone, state: { spaOrigin, lifetime, founding } }: {
    tone: BandTone
    state: Pick<State, "spaOrigin" | "lifetime" | "founding">
  },
): JSX.Element {
  const { t, language, href } = useSite()
  const noteLink = `inline-flex min-h-11 items-center underline underline-offset-2 ` +
    `hover:text-foreground sm:min-h-8`
  return (
    <Band tone={tone} id="cost" labelledBy="cost-title">
      <div class="flex flex-col gap-8">
        <SectionIntro
          id="cost-title"
          title={t.t(`HomeCost.title`)}
          lead={lifetime
            ? t.t(
              `PricingHero.leadOnce`,
              lifetimeValues(lifetime, language, founding !== undefined),
            )
            : t.t(`HomeCost.lead`)}
        />
        <PlanCards
          spaOrigin={spaOrigin}
          from={{ signUp: `cloud`, github: `ways` }}
          payment={t.t(`HomeCost.payment`, householdValues(language))}
          lifetime={lifetime}
          founding={founding}
          headingLevel={3}
          selfHostNotes={
            <ul role="list" class="flex flex-col">
              <li>
                <a
                  class={noteLink}
                  href={href(SELF_HOST_GUIDE)}
                  data-umami-event="self-host"
                  data-umami-event-from="ways"
                >
                  {t.t(`HomeCost.guide`)}
                </a>
              </li>
              <li>
                <a class={noteLink} href={href(`/alternatives/actual-budget`)}>
                  {t.t(`HomeCost.compare`, { name: `Actual Budget` })}
                </a>
              </li>
              <li>
                <a class={noteLink} href={href(`/alternatives/firefly-iii`)}>
                  {t.t(`HomeCost.compare`, { name: `Firefly III` })}
                </a>
              </li>
            </ul>
          }
        />
      </div>
    </Band>
  )
}

function Trust({ tone, billing }: { tone: BandTone; billing: boolean }): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone={tone} id="trust" labelledBy="trust-title">
      <div class="flex flex-col gap-8">
        <SectionIntro id="trust-title" title={t.t(`HomeTrust.title`)} />
        <TrustGrid items={TRUST} />
        {billing && <ArrowLink href={href(`/security`)}>{t.t(`SecurityHero.title`)}</ArrowLink>}
      </div>
    </Band>
  )
}

function Maker({ tone, billing }: { tone: BandTone; billing: boolean }): JSX.Element {
  const { t, rich, href } = useSite()
  return (
    <WhoBuilds
      tone={tone}
      photo={{ src: `/anton/photo-64.webp`, name: PERSON_JSON_LD.name }}
      eyebrow={t.t(`HomeMaker.eyebrow`)}
      title={t.t(`HomeMaker.title`)}
      text={rich(billing ? `HomeMaker.text` : `HomeMaker.textSelfHosted`, {
        mail: (text) => (
          <a href={`mailto:${CONTACT_EMAIL}`} class="text-primary underline">{text}</a>
        ),
      }, { email: CONTACT_EMAIL })}
      links={[
        { label: t.t(`HomeMaker.about`), href: billing ? href(`/about`) : AUTHOR_URL },
        {
          label: t.t(`HomeMaker.code`),
          href: REPOSITORY_URL,
          "data-umami-event": `github`,
          "data-umami-event-from": `maker`,
        },
      ]}
    />
  )
}

function Posts(
  { tone, posts }: { tone: BandTone; posts: readonly PublicBlogPostSummary[] },
): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone={tone} id="blog" labelledBy="blog-title">
      <div class="flex flex-col gap-6">
        <SectionIntro id="blog-title" title={t.t(`HomeBlog.title`)} />
        <PostList
          class="blog-covers lg:grid lg:grid-cols-3 lg:gap-x-8 lg:[container-type:normal]"
          headingLevel={3}
          posts={posts.map((post) => ({
            href: postAddress(post),
            title: post.title,
            description: post.description,
            publishedAt: post.publishedAt,
            readMinutes: post.readingMinutes,
            lang: post.language,
            image: listCoverImage(post),
          }))}
        />
        <a
          href={href(BLOG_PATH)}
          class="inline-flex min-h-11 items-center gap-1 self-start font-medium text-primary hover:underline"
        >
          {t.t(`Blog.allPosts`)} <IconArrowRight class="size-4" />
        </a>
      </div>
    </Band>
  )
}

function Questions({ tone, billing }: { tone: BandTone; billing: boolean }): JSX.Element {
  const { t } = useSite()
  return (
    <Band tone={tone} id="faq" labelledBy="faq-title" width="3xl">
      <div class="flex flex-col gap-8">
        <SectionIntro id="faq-title" title={t.t(`HomeFaq.title`)} />
        <FaqList
          items={faqItems(t, billing).map((item) => ({
            id: item.id,
            question: item.question,
            answer: <p>{item.answerText}</p>,
          }))}
        />
      </div>
    </Band>
  )
}

/**
 * The home page: what Pursekin looks like and costs, with the demo as its main action; then what it
 * does, how transactions get in, the plans, what makes it safe to trust, who makes it, the newest
 * posts, the questions and the demo again.
 * `/` in the default language and `/<language>` in every other (`routes/[lang]/index.tsx`).
 */
export default define.page(function Home({ state }) {
  const { t } = useSite()
  const head: SitePageHead = {
    ...homeHead(t, state.billing),
    og: `home`,
    jsonLd: homeJsonLd(t, state.webAppOrigin, state, state.contactLinks ?? []),
  }
  const posts = (state.blogPosts ?? []).slice(0, POSTS_SHOWN)
  const bands: ((tone: BandTone) => JSX.Element)[] = [
    (tone) => <Rows tone={tone} />,
    (tone) => <Entries tone={tone} />,
    ...(state.billing ? [(tone: BandTone) => <Cost tone={tone} state={state} />] : []),
    (tone) => <Trust tone={tone} billing={state.billing} />,
    (tone) => <Maker tone={tone} billing={state.billing} />,
    ...(posts.length > 0 ? [(tone: BandTone) => <Posts tone={tone} posts={posts} />] : []),
    (tone) => <Questions tone={tone} billing={state.billing} />,
  ]
  return (
    <SiteFrame state={state} path="/" head={head}>
      <Hero state={state} />
      {/* The hero is plain, so the tones alternate from `alt`, whichever bands are there. */}
      {bands.map((band, index) => band(index % 2 === 0 ? `alt` : `plain`))}
      <CtaBand
        demoHref={demoHref(state)}
        {...(state.billing
          ? { ask: `account`, signUpHref: `${state.spaOrigin}/sign-up` }
          : { ask: `demo` })}
        title={t.t(`HomeClosing.title`)}
        lead={t.t(`HomeClosing.lead`)}
        from="closing"
      />
    </SiteFrame>
  )
})

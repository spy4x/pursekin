// A comparison exists in every language the site serves: its words are keys of the `site` catalog,
// named in `alternatives-data.ts`.
import type { JSX } from "preact"
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { Breadcrumbs } from "@spy4x/preact-ui/breadcrumbs"
import { ComparisonTable } from "@spy4x/preact-ui/comparison-table"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { FeatureCard } from "@spy4x/preact-ui/feature-card"
import { useFormat } from "@spy4x/preact-ui/format"
import { OnThisPage } from "@spy4x/preact-ui/on-this-page"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { Steps } from "@spy4x/preact-ui/steps"
import { breadcrumbListJsonLd, faqPageJsonLd } from "@spy4x/platform/universal/seo"
import { ArrowLink } from "../../../components/arrow-link.tsx"
import { Band } from "../../../components/band.tsx"
import { DemoButton } from "../../../components/demo-button.tsx"
import { HEADING, Section } from "../../../components/page-section.tsx"
import { PostLine } from "../../../components/post-line.tsx"
import {
  type Alternative,
  alternative,
  alternativeIn,
  alternativePath,
  alternativesPath,
  rivals,
} from "../../../alternatives.ts"
import { CONTACT_EMAIL } from "../../../brand.ts"
import { featurePage, featurePageIn, featurePath } from "../../../features-data.tsx"
import { localePath, siteTranslator } from "../../../languages.ts"
import {
  demoHref,
  PERSON_JSON_LD,
  sectionLinks,
  SELF_HOST_GUIDE,
  SITE_NAME,
  SiteFrame,
  softwareId,
  softwareJsonLd,
} from "../../../site.tsx"
import { FEATURES_UPDATED } from "../features.tsx"
import { useSite } from "../../../use-site.tsx"
import { define, type State } from "../../../utils.ts"
import { renderNotFound } from "../features/[slug].tsx"
import { inlineText } from "../../../components/inline-text.tsx"

/**
 * One comparison, built from {@link alternative}, in the address's language; an unknown slug,
 * `constructor` too, answers the feature pages' 404.
 */
export const handler = define.handlers({
  GET(ctx) {
    const keys = alternative(ctx.params.slug ?? ``)
    if (!keys) return renderNotFound(ctx)
    const { language } = ctx.state
    const t = siteTranslator(language)
    const page = alternativeIn(t, keys, ctx.state.billing)
    return ctx.render(
      <SiteFrame
        state={ctx.state}
        path={alternativePath(page.slug)}
        head={{
          title: page.title,
          description: page.description,
          og: `features`,
          jsonLd: pageJsonLd(t, ctx.state.webAppOrigin, page, language),
        }}
      >
        <AlternativeBody
          page={page}
          demo={demoHref(ctx.state)}
          signUp={ctx.state.billing ? `${ctx.state.spaOrigin}/sign-up` : undefined}
          billing={ctx.state.billing}
          payOnce={page.payOnce === true && ctx.state.lifetime !== undefined}
          posts={ctx.state.blogPosts}
        />
      </SiteFrame>,
    )
  },
})

/** The page's structured data: the page about the software, its trail and its visible questions. */
function pageJsonLd(
  t: Translator<string>,
  origin: string,
  page: Alternative,
  language: Language,
): unknown[] {
  const url = `${origin}${alternativePath(page.slug, language)}`
  return [
    {
      "@type": `WebPage`,
      "@id": url,
      url,
      name: page.h1,
      description: page.description,
      inLanguage: language,
      dateModified: page.checked,
      about: { "@id": softwareId(origin) },
    },
    softwareJsonLd(origin),
    PERSON_JSON_LD,
    breadcrumbListJsonLd(url, [
      { name: SITE_NAME, href: `${origin}${localePath(language, `/`)}` },
      { name: t.t(`Alternatives.crumb`), href: `${origin}${alternativesPath(language)}` },
      { name: page.competitor },
    ]),
    faqPageJsonLd(
      page.questions.map(({ question, answer }) => ({ question, answerText: answer })),
    ),
  ]
}

/** The page's sections, in order, as `[id, catalog key of its heading]`. */
const SECTIONS = [
  [`glance`, `Alternative.glance`],
  [`better`, `Alternative.better`],
  [`moving`, `Alternative.moving`],
  [`questions`, `FeaturePage.questions`],
] as const

/**
 * The page in its fixed order: trail, heading, checked date, the answer that says first when to
 * stay on the other tool, the table, the other tools, the way over, the questions, then the next
 * steps. From 1280 px "On this page" stands beside the body, as on a feature page.
 */
function AlternativeBody(
  { page, demo, signUp, billing, payOnce, posts }: {
    page: Alternative
    demo: string
    signUp?: string
    billing: boolean
    payOnce: boolean
    posts: State[`blogPosts`]
  },
): JSX.Element {
  const { t, language, href, rich } = useSite()
  const format = useFormat().utc()
  const label = (id: (typeof SECTIONS)[number][0]) =>
    (id === `moving` && page.movingTitle) ||
    t.t(SECTIONS.find(([section]) => section === id)![1], { name: page.competitor })
  const external = (link: string) => (text: string) => (
    <a href={link} class="font-medium text-primary underline underline-offset-4">{text}</a>
  )
  const externals = (links: Readonly<Record<string, string>>) =>
    Object.fromEntries(Object.entries(links).map(([tag, link]) => [tag, external(link)]))
  const movingLinks = {
    ...externals(page.movingLinks ?? {}),
    import: external(
      language === `en`
        ? href(`/docs/import-from-another-app#which-file-to-export`)
        : `${href(featurePath(`import`))}#faq-history`,
    ),
  }
  return (
    <>
      <article
        class="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16 xl:grid xl:max-w-7xl xl:grid-cols-[minmax(0,1fr)_42rem_minmax(0,1fr)] xl:gap-x-12"
        data-e2e="alternative-page"
      >
        <header class="flex min-w-0 flex-col gap-4 xl:col-start-2">
          <Breadcrumbs
            items={[
              { label: SITE_NAME, href: href(`/`) },
              { label: t.t(`Alternatives.crumb`), href: href(`/alternatives`) },
              { label: page.competitor },
            ]}
          />
          <h1 class="text-3xl font-semibold tracking-tight text-balance break-words hyphens-auto lg:text-4xl">
            {page.h1}
          </h1>
          <p class="text-sm text-muted" data-e2e="alternative-checked">
            {rich(`Alternative.checked`, {
              time: (text) => <time datetime={page.checked}>{text}</time>,
            }, { date: format.date(page.checked) })}
          </p>
          <p class="text-lg text-pretty text-foreground" data-e2e="alternative-answer">
            {inlineText(page.answer)}
          </p>
          <p class="flex items-start gap-2 text-sm text-muted">
            <StatusMark status="wip" label="" class="mt-1" />
            <span>
              {rich(billing ? `HomeHero.status` : `HomeHero.statusSelfHosted`, {
                status: (text) => (
                  <a href={href(`/features`)} class="text-primary underline">{text}</a>
                ),
              }, { date: format.date(FEATURES_UPDATED) })}
            </span>
          </p>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <DemoButton demo={demo} from={`alternative-${page.slug}`} e2e="alternative-demo" />
            <p class="text-sm text-muted">{t.t(`AudiencePage.demoNote`)}</p>
          </div>
        </header>
        <div class="mt-8 xl:col-start-3 xl:row-span-2 xl:row-start-1 xl:mt-0">
          <OnThisPage
            links={sectionLinks(SECTIONS.map(([id]) => ({ label: label(id), href: `#${id}` })))}
            openFrom="xl"
          />
        </div>
        <div class="mt-12 flex min-w-0 flex-col gap-12 xl:col-start-2">
          <Section id="glance" label={label(`glance`)}>
            <ComparisonTable
              caption={page.caption ?? t.t(`Alternative.caption`, { name: page.competitor })}
              products={[SITE_NAME, ...rivals(page).map(({ name, column }) => column ?? name)]}
              rows={page.rows}
              checkedOn={new Date(page.checked)}
              method={rich(page.method, {
                mail: (text) => (
                  <a href={`mailto:${CONTACT_EMAIL}`} class="text-primary underline">{text}</a>
                ),
              }, { email: CONTACT_EMAIL })}
              fit={page.fit}
            />
            {page.competitors && <Sources page={page} />}
          </Section>
          <Section id="better" label={label(`better`)}>
            <p class="text-pretty" data-e2e="alternative-better">
              {rich(page.better, externals(page.betterLinks))}
            </p>
            <PostLine path={alternativePath(page.slug)} posts={posts} />
          </Section>
          <Section id="moving" label={label(`moving`)}>
            <p class="text-pretty">{rich(page.moving, movingLinks)}</p>
            {billing && page.importable && (
              <p class="text-pretty" data-e2e="alternative-import-plan">
                {t.t(`Alternative.importPlan`)}
              </p>
            )}
            {page.steps && (
              <Steps
                items={page.steps.map(({ title, text }) => ({
                  title: t.t(title),
                  text: rich(text, movingLinks),
                }))}
                headingLevel={3}
              />
            )}
            <PostLine path={`${alternativePath(page.slug)}#moving`} posts={posts} />
          </Section>
          <Section id="questions" label={label(`questions`)}>
            <FaqList
              items={page.questions.map(({ id, question, answer }) => ({
                id,
                question,
                answer: <p>{inlineText(answer)}</p>,
              }))}
            />
          </Section>
        </div>
      </article>
      <NextSteps page={page} demo={demo} signUp={signUp} payOnce={payOnce} />
    </>
  )
}

/**
 * A page that compares several other tools gives each row one source per tool, too many for the
 * table's capability cell: they are listed under the table instead, one row each, a link per tool.
 * Each link is small and muted like the table's own source links, 44 px tall on a phone.
 */
function Sources({ page }: { page: Alternative }): JSX.Element {
  const { t } = useSite()
  return (
    <div class="flex flex-col gap-3 text-sm" data-e2e="alternative-sources">
      <h3 class="font-semibold text-foreground">{t.t(`Alternative.sources`)}</h3>
      <dl class="flex flex-col gap-2">
        {page.rows.map((row) => (
          <div key={row.capability}>
            <dt class="font-medium text-foreground">{row.capability}</dt>
            <dd class="flex flex-wrap gap-x-4">
              {row.sources?.map((source) => (
                <a
                  key={source.href}
                  href={source.href}
                  class="inline-flex min-h-11 items-center rounded-sm text-muted underline underline-offset-2 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-focus sm:min-h-9"
                >
                  {source.label}
                </a>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/**
 * The demo and the self-hosting guide, sign-up on the cloud with `signUp`, paying once with
 * `payOnce`, the feature pages the comparison is about, every comparison.
 */
function NextSteps(
  { page, demo, signUp, payOnce }: {
    page: Alternative
    demo: string
    signUp?: string
    payOnce: boolean
  },
): JSX.Element {
  const { t, language, href } = useSite()
  const features = page.features.map((slug) => featurePageIn(t, featurePage(slug)!))
  return (
    <Band id="next-steps" labelledBy="next-steps-title">
      <div class="flex flex-col gap-8">
        <h2 id="next-steps-title" class={HEADING}>{t.t(`Alternative.next`)}</h2>
        <p class="flex flex-wrap gap-x-6">
          {signUp && (
            <ArrowLink
              href={signUp}
              data-e2e="alternative-signup"
              data-umami-event="sign-up"
              data-umami-event-from={`alternative-${page.slug}`}
            >
              {t.t(`PricingHousehold.action`)}
            </ArrowLink>
          )}
          {payOnce && (
            <ArrowLink href={href(`/pricing`)} data-e2e="pay-once">
              {t.t(`PricingHousehold.payOnce`)}
            </ArrowLink>
          )}
          <ArrowLink href={demo} rel="nofollow" data-e2e="alternative-band-demo">
            {t.t(`Alternative.demo`)}
          </ArrowLink>
          <ArrowLink href={href(SELF_HOST_GUIDE)}>{t.t(`Alternative.selfHost`)}</ArrowLink>
        </p>
        <div class="grid gap-6 lg:grid-cols-2">
          {features.map((feature) => (
            <FeatureCard
              key={feature.slug}
              id={`feature-${feature.slug}`}
              title={feature.name}
              href={featurePath(feature.slug, language)}
              linkLabel={t.t(`FeaturePage.readMore`, { name: feature.name })}
              headingLevel={3}
            >
              {feature.summary}
            </FeatureCard>
          ))}
        </div>
        <p>
          <ArrowLink href={href(`/alternatives`)} data-e2e="alternative-all">
            {t.t(`Alternative.all`)}
          </ArrowLink>
        </p>
      </div>
    </Band>
  )
}

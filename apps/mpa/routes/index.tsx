import type { JSX } from "preact"
import type { PublicContactLink } from "@domain/contact-links"
import { DEFAULT_SUBSCRIBER_LIST } from "@domain/subscribers"
import { IconArrowRight, IconCheck, IconCloudArrowUp, IconServer } from "@spy4x/preact-icons"
import { Button } from "@spy4x/preact-ui/button"
import { Card } from "@spy4x/preact-ui/card"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { useFormat } from "@spy4x/preact-ui/format"
import { honeypotField } from "@spy4x/preact-ui/honeypot"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import { Input } from "@spy4x/preact-ui/input"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { faqPageJsonLd } from "@spy4x/platform/universal/seo"
import { FORM_ACTIONS } from "@ui/shell/progressive.tsx"
import { Band } from "../components/band.tsx"
import { DemoButton } from "../components/demo-button.tsx"
import { ProofStrip } from "../components/proof-strip.tsx"
import { TEST_FILE_COUNT } from "../repo-facts.ts"
import { SectionIntro } from "../components/section-intro.tsx"
import { organizationId, organizationJsonLd } from "../contact-links.ts"
import {
  demoHref,
  PERSON_JSON_LD,
  REPOSITORY_URL,
  SELF_HOST_GUIDE,
  SITE_NAME,
  SiteFrame,
  type SitePageHead,
  softwareId,
  softwareJsonLd,
} from "../site.tsx"
import { SITE_LANGUAGES } from "../languages.ts"
import { useSite } from "../use-site.tsx"
import { householdValues } from "./[[lang]]/pricing.tsx"
import { define } from "../utils.ts"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { siteEnglishText } from "@ui/newsletter/site-text.ts"

/** The home page's title and description in the language of `t`. */
export function homeHead(t: Translator<string>): { title: string; description: string } {
  return { title: t.t(`Home.title`), description: t.t(`Home.description`) }
}

/** The day the home page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const HOME_UPDATED = `2026-12-27`

/**
 * The day the rebuild's status (the hero's line and the "Where the rebuild stands" card) was last
 * checked against the issues. Change it whenever an item moves.
 */
export const STATUS_UPDATED = `2026-12-27`

/** The home page's head in English, for the page list and `llms.txt`. */
export const HOME_HEAD = homeHead(siteEnglishText())

/**
 * Facts a visitor can check in the repository. A number is counted when the site is built
 * (`repo-facts.ts`), never typed here, and is left out when nothing counted it.
 */
const PROOF = [
  ...(TEST_FILE_COUNT === undefined
    ? []
    : [{ value: `${TEST_FILE_COUNT}`, label: `HomeProof.tests` }]),
  { value: `AGPL‑3.0`, label: `HomeProof.licence` },
  { value: `${SITE_LANGUAGES.length}`, label: `HomeProof.languages` },
] as const

/** What works today, by catalog key. */
const WORKS_TODAY = [
  `HomeStatus.accounts`,
  `HomeStatus.categories`,
  `HomeStatus.transactions`,
  `HomeStatus.transfers`,
  `HomeStatus.budgets`,
  `HomeStatus.goals`,
  `HomeStatus.import`,
  `HomeStatus.splits`,
  `HomeStatus.tags`,
  `HomeStatus.positions`,
  `HomeStatus.telegram`,
  `HomeStatus.apiTokens`,
  `HomeStatus.recurring`,
  `HomeStatus.month`,
  `HomeStatus.signIn`,
  `HomeStatus.groups`,
  `HomeStatus.realtime`,
  `HomeStatus.export`,
  `HomeStatus.languages`,
  `HomeStatus.selfHost`,
] as const

/** Who Pursekin is for, by catalog key. */
const WHO = [
  { id: `who-keeper`, title: `HomeWho.keeperTitle`, text: `HomeWho.keeperText` },
  { id: `who-partner`, title: `HomeWho.partnerTitle`, text: `HomeWho.partnerText` },
  { id: `who-self-host`, title: `HomeWho.selfHostTitle`, text: `HomeWho.selfHostText` },
] as const

/** The questions by their catalog keys, each written out so the catalog test finds it. */
const FAQ = [
  { id: `faq-use`, question: `HomeFaq.useQuestion`, answer: `HomeFaq.useAnswer` },
  { id: `faq-free`, question: `HomeFaq.freeQuestion`, answer: `HomeFaq.freeAnswer` },
  { id: `faq-currencies`, question: `HomeFaq.currencyQuestion`, answer: `HomeFaq.currencyAnswer` },
  { id: `faq-rates`, question: `HomeFaq.ratesQuestion`, answer: `HomeFaq.ratesAnswer` },
  { id: `faq-bank`, question: `HomeFaq.bankQuestion`, answer: `HomeFaq.bankAnswer` },
  { id: `faq-stops`, question: `HomeFaq.stopsQuestion`, answer: `HomeFaq.stopsAnswer` },
] as const

/** The questions in the language of `t`, each answer as plain text for the structured data. */
function faqItems(t: Translator<string>) {
  return FAQ.map(({ id, question, answer }) => ({
    id,
    question: t.t(question),
    answerText: t.t(answer),
  }))
}

/**
 * The page's structured data: the site, the software and its author, the questions, and the
 * organization with its contact links once there are any.
 */
function homeJsonLd(
  t: Translator<string>,
  origin: string,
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
    softwareJsonLd(origin, { description: t.t(`HomeHero.title`) }),
    PERSON_JSON_LD,
    faqPageJsonLd(faqItems(t)),
    ...(organization ? [organization] : []),
  ]
}

/** A link styled as text in the brand colour, for links inside running text. */
const TEXT_LINK = `font-medium text-primary underline`

/**
 * The page's actions: "Create an account" in the app first, then "Self-host Pursekin" to its guide
 * and "Try the demo" to the public demo, with the demo's note below.
 */
function HeroActions({ demo, signUp }: { demo: string; signUp: string }): JSX.Element {
  const { t, href } = useSite()
  return (
    <div class="flex w-full flex-col gap-2">
      <div class="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
        <Button
          href={signUp}
          size="lg"
          class="w-full sm:w-auto"
          data-e2e="home-sign-up"
          data-umami-event="signup"
          data-umami-event-from="hero"
        >
          {t.t(`PricingHousehold.action`)}
        </Button>
        <Button
          href={href(SELF_HOST_GUIDE)}
          size="lg"
          variant="outline"
          class="w-full sm:w-auto"
          data-e2e="home-self-host"
          data-umami-event="self-host"
          data-umami-event-from="hero"
        >
          <IconServer class="size-5" /> {t.t(`HomeHero.selfHost`)}
        </Button>
        <DemoButton
          demo={demo}
          from="hero"
          e2e="home-demo"
          variant="outline"
          describedBy="hero-demo-note"
        />
      </div>
      <p id="hero-demo-note" class="max-w-lg text-sm text-muted text-pretty">
        {t.t(`AudiencePage.demoNote`)}
      </p>
    </div>
  )
}

/** "Where the rebuild stands": what works today, and the plan for what comes later. */
function StatusCard(): JSX.Element {
  const { t, rich } = useSite()
  return (
    <Card
      id="status"
      role="region"
      aria-labelledby="status-title"
      class="scroll-mt-16 rounded-card bg-canvas p-6"
      data-e2e="home-status"
    >
      <h2 id="status-title" class="text-lg font-semibold">{t.t(`HomeStatus.title`)}</h2>
      <h3 class="mt-4 text-sm font-semibold">
        <StatusMark status="ready" label={t.t(`HomeStatus.works`)} />
      </h3>
      <ul class="mt-3 flex flex-col gap-2 text-sm">
        {WORKS_TODAY.map((item) => (
          <li key={item} class="flex items-start gap-2">
            <IconCheck class="mt-1 size-4 shrink-0 text-primary" />
            <span class="text-pretty">{t.t(item)}</span>
          </li>
        ))}
      </ul>
      <p class="mt-4 text-sm text-muted">
        {rich(`HomeStatus.later`, {
          plan: (text) => <a href={`${REPOSITORY_URL}/milestones`} class={TEXT_LINK}>{text}</a>,
        })}
      </p>
    </Card>
  )
}

function Hero({ demo, signUp }: { demo: string; signUp: string }): JSX.Element {
  const { t, rich } = useSite()
  const format = useFormat().utc()
  return (
    <section id="hero" aria-labelledby="hero-title" class="relative overflow-hidden">
      <div aria-hidden="true" class="site-grid pointer-events-none absolute inset-0" />
      <div class="site-glow relative">
        <div class="mx-auto grid w-full max-w-6xl gap-8 px-4 pb-12 pt-12 sm:px-6 lg:grid-cols-12 lg:items-start lg:px-8 lg:pb-16 lg:pt-16">
          <div class="flex flex-col items-start gap-6 lg:col-span-7">
            <h1
              id="hero-title"
              class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl"
            >
              {t.t(`HomeHero.title`)}
            </h1>
            <HeroActions demo={demo} signUp={signUp} />
            <p
              class="flex items-start gap-2 text-sm text-muted text-pretty"
              data-e2e="home-status-line"
            >
              <StatusMark status="ready" label="" class="mt-1" />
              <span>
                {rich(`HomeHero.status`, {
                  status: (text) => <a href="#status" class={TEXT_LINK}>{text}</a>,
                }, { date: format.date(STATUS_UPDATED) })}
              </span>
            </p>
          </div>
          <div class="lg:col-span-5">
            <StatusCard />
          </div>
        </div>
      </div>
    </section>
  )
}

function Who(): JSX.Element {
  const { t } = useSite()
  return (
    <Band id="who" labelledBy="who-title">
      <div class="flex flex-col gap-8">
        <SectionIntro
          id="who-title"
          eyebrow={t.t(`HomeWho.eyebrow`)}
          title={t.t(`HomeWho.title`)}
        />
        <div class="grid gap-8 md:grid-cols-3">
          {WHO.map(({ id, title, text }) => (
            <div key={id} class="flex flex-col gap-2">
              <h3 id={id} class="text-lg font-semibold">{t.t(title)}</h3>
              <p class="text-muted text-pretty">{t.t(text)}</p>
            </div>
          ))}
        </div>
      </div>
    </Band>
  )
}

/** Self-host it, or use the paid cloud: two cards with a text link each. */
function Ways({ spaOrigin }: { spaOrigin: string }): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone="alt" id="ways" labelledBy="ways-title">
      <div class="flex flex-col gap-8">
        <SectionIntro id="ways-title" title={t.t(`HomeWays.title`)} />
        <div class="grid gap-6 md:grid-cols-2">
          <Card class="flex flex-col gap-3 rounded-card bg-canvas p-6">
            <h3 class="flex items-center gap-2 text-lg font-semibold">
              <IconServer class="size-5 text-primary" /> {t.t(`HomeWays.selfHostTitle`)}
            </h3>
            <p class="text-muted text-pretty">{t.t(`HomeWays.selfHostText`)}</p>
            <a
              href={href(SELF_HOST_GUIDE)}
              class="mt-auto inline-flex min-h-11 items-center gap-1 self-start font-medium text-primary hover:underline sm:min-h-9"
              data-umami-event="self-host"
              data-umami-event-from="ways"
            >
              {t.t(`HomeWays.selfHostLink`)} <IconArrowRight class="size-4" />
            </a>
          </Card>
          <Card class="flex flex-col gap-3 rounded-card bg-canvas p-6">
            <h3 class="flex items-center gap-2 text-lg font-semibold">
              <IconCloudArrowUp class="size-5 text-primary" /> {t.t(`HomeWays.cloudTitle`)}
            </h3>
            <p class="text-muted text-pretty">{t.t(`HomeWays.cloudText`)}</p>
            <p class="text-pretty">
              {t.t(`HomeWays.price`, householdValues(t.language))}{" "}
              <a href={href(`/pricing`)} class="font-medium text-primary underline">
                {t.t(`Pricing.crumb`)}
              </a>
            </p>
            <a
              href={`${spaOrigin}/sign-up`}
              class="mt-auto inline-flex items-center gap-1 self-start font-medium text-primary hover:underline"
              data-umami-event="signup"
              data-umami-event-from="cloud"
            >
              {t.t(`PricingHousehold.action`)} <IconArrowRight class="size-4" />
            </a>
          </Card>
        </div>
      </div>
    </Band>
  )
}

/** `ticket` is the page view's `State.formTicket`: the API mails only for a form that carries one. */
function Newsletter({ ticket }: { ticket: string }): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone="alt" id="newsletter" labelledBy="newsletter-title" width="3xl">
      <div class="flex flex-col gap-6">
        <SectionIntro
          id="newsletter-title"
          title={t.t(`HomeNewsletter.title`, { site: SITE_NAME })}
          lead={t.t(`HomeNewsletter.lead`)}
        />
        <form
          method="post"
          action={href(FORM_ACTIONS.subscribe)}
          class="flex flex-col gap-2"
          data-e2e="home-subscribe"
          data-analytics-submit="newsletter-subscribe"
        >
          {honeypotField(HONEYPOT_FIELD_NAME, t.t(`NewsletterForm.honeypot`))}
          <input type="hidden" name="list" value={DEFAULT_SUBSCRIBER_LIST} />
          <input type="hidden" name="ticket" value={ticket} />
          <label for="home-email" class="text-sm font-medium">{t.t(`NewsletterForm.email`)}</label>
          <div class="flex flex-col gap-2 sm:flex-row">
            <Input
              id="home-email"
              name="email"
              type="email"
              autocomplete="email"
              placeholder={t.t(`NewsletterForm.placeholder`)}
              required
              aria-describedby="home-email-hint"
              data-e2e="home-subscribe-email"
            />
            <Button
              type="submit"
              class="shrink-0 whitespace-nowrap"
              data-e2e="home-subscribe-submit"
            >
              {t.t(`HomeHero.notify`)}
            </Button>
          </div>
          <p id="home-email-hint" class="text-sm text-muted">{t.t(`HomeNewsletter.hint`)}</p>
        </form>
      </div>
    </Band>
  )
}

function Questions(): JSX.Element {
  const { t } = useSite()
  return (
    <Band id="faq" labelledBy="faq-title" width="3xl">
      <div class="flex flex-col gap-8">
        <SectionIntro
          id="faq-title"
          eyebrow={t.t(`HomeFaq.eyebrow`)}
          title={t.t(`HomeFaq.title`)}
        />
        <FaqList
          items={faqItems(t).map((item) => ({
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
 * The home page: what Pursekin is, its main actions (self-host it by the guide, then try the
 * public demo), and an honest, dated account of where the rebuild stands; then who it is for, how
 * to run it, the questions and the newsletter. `/` in the default language and `/<language>` in
 * every other (`routes/[lang]/index.tsx`).
 */
export default define.page(function Home({ state }) {
  const { t } = useSite()
  const head: SitePageHead = {
    ...homeHead(t),
    og: `home`,
    jsonLd: homeJsonLd(t, state.webAppOrigin, state.contactLinks ?? []),
  }
  return (
    <SiteFrame state={state} path="/" head={head} footerNewsletter={false}>
      <Hero demo={demoHref(state)} signUp={`${state.spaOrigin}/sign-up`} />
      <ProofStrip facts={PROOF.map((fact) => ({ value: fact.value, label: t.t(fact.label) }))} />
      <Who />
      <Ways spaOrigin={state.spaOrigin} />
      <Questions />
      {state.formTicket && <Newsletter ticket={state.formTicket} />}
    </SiteFrame>
  )
})

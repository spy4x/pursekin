import type { ComponentType, JSX } from "preact"
import type { Language } from "@domain/identity"
import {
  IconArrowRight,
  IconDownload,
  IconServer,
  IconShieldCheck,
  IconUsers,
} from "@spy4x/preact-icons"
import { FaqList } from "@spy4x/preact-ui/faq-list"
import { PageHero } from "@spy4x/preact-ui/page-hero"
import { faqPageJsonLd } from "@spy4x/platform/universal/seo"
import { HttpError } from "@spy4x/preact-server"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { ArrowLink } from "../../components/arrow-link.tsx"
import { Band } from "../../components/band.tsx"
import { DemoButton } from "../../components/demo-button.tsx"
import { foundingFaq } from "../../components/founding-words.ts"
import { PlanCards } from "../../components/plan-cards.tsx"
import { SectionIntro } from "../../components/section-intro.tsx"
import type { SaleOffer } from "../../founding.ts"
import { householdValues, lifetimeValues } from "../../household.ts"
import { type LifetimeOffer, priceUpdated } from "../../lifetime.ts"
import {
  demoHref,
  PERSON_JSON_LD,
  SELF_HOST_GUIDE,
  SITE_AUTHOR,
  siteBreadcrumbsJsonLd,
  SiteFrame,
  type SitePageHead,
  softwareJsonLd,
} from "../../site.tsx"
import { useSite } from "../../use-site.tsx"
import { define, type State } from "../../utils.ts"
import { inlineText } from "../../components/inline-text.tsx"

/**
 * The day this page's wording last changed: the hero's "Updated" line and the sitemap's `lastmod`,
 * until the lifetime plan's price changes after it (`priceUpdated`). Change it with the wording.
 */
export const PRICING_UPDATED = `2026-12-28`

/**
 * The page's title and description in the language of `t`. With `lifetime` they say the plan can be
 * paid once and never for how much: a search result can show an old price for days.
 */
export function pricingHead(
  t: Translator<string>,
  lifetime: LifetimeOffer | undefined,
): { title: string; description: string } {
  const values = householdValues(t.language)
  return {
    title: t.t(lifetime ? `Pricing.titleOnce` : `Pricing.title`, values),
    description: t.t(lifetime ? `Pricing.descriptionOnce` : `Pricing.description`, values),
  }
}

/** A question of the page by its catalog keys; `answerOnce` answers it while a lifetime plan is sold. */
interface PricingQuestion {
  id: string
  question: string
  answer: string
  answerOnce?: string
}

/** The questions that open the list while the lifetime plan is sold. */
const LIFETIME_FAQ: readonly PricingQuestion[] = [
  { id: `faq-once`, question: `PricingFaq.onceQuestion`, answer: `PricingFaq.onceAnswer` },
  {
    id: `faq-lifetime`,
    question: `PricingFaq.lifetimeQuestion`,
    answer: `PricingFaq.lifetimeAnswer`,
  },
  { id: `faq-switch`, question: `PricingFaq.switchQuestion`, answer: `PricingFaq.switchAnswer` },
]

/** The questions by their catalog keys, each written out so the catalog test finds it. */
const FAQ: readonly PricingQuestion[] = [
  { id: `faq-trial`, question: `PricingFaq.trialQuestion`, answer: `PricingFaq.trialAnswer` },
  { id: `faq-partner`, question: `PricingFaq.partnerQuestion`, answer: `PricingFaq.partnerAnswer` },
  {
    id: `faq-stop`,
    question: `PricingFaq.stopQuestion`,
    answer: `PricingFaq.stopAnswer`,
    answerOnce: `PricingFaq.stopAnswerOnce`,
  },
  { id: `faq-move`, question: `PricingFaq.moveQuestion`, answer: `PricingFaq.moveAnswer` },
  { id: `faq-self`, question: `PricingFaq.selfQuestion`, answer: `PricingFaq.selfAnswer` },
  {
    id: `faq-cancel`,
    question: `PricingFaq.cancelQuestion`,
    answer: `PricingFaq.cancelAnswer`,
    answerOnce: `PricingFaq.cancelAnswerOnce`,
  },
  { id: `faq-tax`, question: `PricingFaq.taxQuestion`, answer: `PricingFaq.taxAnswer` },
]

/**
 * The questions in the language of `t`, each answer as plain text for the structured data, which
 * leaves `founding` out: a search result can outlive the last place.
 */
function faqItems(
  t: Translator<string>,
  lifetime: LifetimeOffer | undefined,
  founding?: SaleOffer,
) {
  const reduced = founding !== undefined
  const values = lifetime
    ? lifetimeValues(lifetime, t.language, reduced)
    : householdValues(t.language, reduced)
  const items = [...(lifetime ? LIFETIME_FAQ : []), ...FAQ].map((item) => ({
    id: item.id,
    question: t.t(item.question, values),
    answerText: t.t((lifetime && item.answerOnce) ?? item.answer, values),
  }))
  return founding ? [foundingFaq(t, founding), ...items] : items
}

/** The page's structured data: the software with its offers, its author, the questions and the trail. */
function pricingJsonLd(
  t: Translator<string>,
  origin: string,
  language: Language,
  lifetime: LifetimeOffer | undefined,
): unknown[] {
  return [
    softwareJsonLd(origin, {}, { withPaidPlans: true, lifetime }),
    PERSON_JSON_LD,
    faqPageJsonLd(faqItems(t, lifetime)),
    siteBreadcrumbsJsonLd(origin, `/pricing`, t.t(`Pricing.crumb`), language),
  ]
}

/**
 * The four promises under the cards, each an icon, a short title and one line; `textOnce` is the
 * line while the lifetime plan is sold.
 */
const PROMISES: readonly {
  Icon: ComponentType<{ class?: string }>
  title: string
  text: string
  textOnce?: string
}[] = [
  { Icon: IconUsers, title: `PricingPromise.membersTitle`, text: `PricingPromise.membersText` },
  {
    Icon: IconShieldCheck,
    title: `PricingPromise.refundTitle`,
    text: `PricingPromise.refundText`,
    textOnce: `PricingPromise.refundTextOnce`,
  },
  { Icon: IconDownload, title: `PricingPromise.keepTitle`, text: `PricingPromise.keepText` },
  { Icon: IconServer, title: `PricingPromise.moveTitle`, text: `PricingPromise.moveText` },
]

/** The two ways to have Pursekin, the demo, then what a buyer is promised. */
function PricingPlans(
  { state }: { state: Pick<State, "spaOrigin" | "demoOrigin" | "lifetime" | "founding"> },
): JSX.Element {
  const { t, href, language } = useSite()
  const { spaOrigin, lifetime, founding } = state
  const values = householdValues(language)
  const promises = PROMISES.map((promise) => ({
    ...promise,
    text: lifetime && promise.textOnce ? promise.textOnce : promise.text,
  }))
  return (
    <Band id="plans">
      <div class="flex flex-col gap-12">
        <PlanCards
          spaOrigin={spaOrigin}
          from={{ signUp: `pricing`, github: `pricing` }}
          payment={t.t(
            lifetime ? `PricingHousehold.paymentOnce` : `PricingHousehold.payment`,
            values,
          )}
          lifetime={lifetime}
          founding={founding}
          selfHostNotes={
            <p>
              <a
                class="inline-flex items-center gap-1 underline underline-offset-2 hover:text-foreground"
                href={href(SELF_HOST_GUIDE)}
              >
                {t.t(`HomeCost.guide`)}
                <IconArrowRight class="size-4" aria-hidden="true" />
              </a>
            </p>
          }
        />
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <DemoButton
            demo={demoHref(state)}
            from="pricing"
            e2e="pricing-demo"
            variant="outline"
            describedBy="pricing-demo-note"
          />
          <p id="pricing-demo-note" class="text-sm text-muted">{t.t(`AudiencePage.demoNote`)}</p>
        </div>
        <ul
          role="list"
          class="grid gap-6 border-t border-subtle pt-8 sm:grid-cols-2 lg:grid-cols-4"
        >
          {promises.map(({ Icon, title, text }) => (
            <li key={title} class="flex items-start gap-3">
              <span class="flex h-6 shrink-0 items-center">
                <Icon class="size-5 text-primary" aria-hidden="true" />
              </span>
              <p class="flex flex-col gap-1">
                <strong class="font-semibold">{t.t(title, values)}</strong>
                <span class="text-sm text-muted text-pretty">{t.t(text, values)}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </Band>
  )
}

/** With billing off nothing is sold, so there is no price to show and no page. */
export const handler = define.handlers({
  GET({ state }) {
    if (!state.billing) throw new HttpError(404)
    return { data: undefined }
  },
})

/**
 * The pricing page: the Household cloud plan and free self-hosting, then what a buyer is promised
 * and the questions about the price.
 */
export default define.page(function Pricing({ state }) {
  const { t, language, href } = useSite()
  const { lifetime, founding } = state
  const reduced = founding !== undefined
  const head: SitePageHead = {
    ...pricingHead(t, lifetime),
    og: `pricing`,
    jsonLd: pricingJsonLd(t, state.webAppOrigin, language, lifetime),
  }
  return (
    <SiteFrame state={state} path="/pricing" head={head}>
      <PageHero
        class="site-glow"
        eyebrow={t.t(`PricingHero.eyebrow`)}
        title={lifetime
          ? t.t(`PricingHero.titleOnce`)
          : t.t(`PricingHero.title`, householdValues(language, reduced))}
        lead={lifetime
          ? t.t(`PricingHero.leadOnce`, lifetimeValues(lifetime, language, reduced))
          : inlineText(t.t(`PricingHero.lead`, householdValues(language, reduced)))}
        author={SITE_AUTHOR}
        updated={priceUpdated(PRICING_UPDATED, lifetime)}
      />
      <PricingPlans state={state} />
      <Band id="faq" labelledBy="faq-title" width="3xl">
        <div class="flex flex-col gap-8">
          <SectionIntro
            id="faq-title"
            eyebrow={t.t(`HomeFaq.eyebrow`)}
            title={t.t(`PricingFaq.title`)}
          />
          <FaqList
            items={faqItems(t, lifetime, founding).map((item) => ({
              id: item.id,
              question: item.question,
              answer: item.id === `faq-stop`
                ? (
                  <>
                    <p>{item.answerText}</p>
                    <ArrowLink href={`${href(`/about`)}#if-it-closes`}>
                      {t.t(`AboutCloses.title`)}
                    </ArrowLink>
                  </>
                )
                : <p>{item.answerText}</p>,
            }))}
          />
        </div>
      </Band>
    </SiteFrame>
  )
})

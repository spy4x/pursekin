import type { ComponentChildren, JSX } from "preact"
import { IconGitHub } from "@spy4x/preact-icons"
import { PlanCard } from "@spy4x/preact-ui/billing"
import { HOUSEHOLD, householdValues, lifetimeEnds, lifetimeValues } from "../household.ts"
import type { LifetimeOffer } from "../lifetime.ts"
import { REPOSITORY_URL } from "../brand.ts"
import { useSite } from "../use-site.tsx"

// 44 px to tap in a line of 20 px: the negative margin keeps the card's height.
const NOTE_LINK =
  `-mb-3 inline-flex min-h-11 items-center underline underline-offset-2 hover:text-foreground`

export interface PlanCardsProps {
  /** The app's origin, where "Create an account" leads. */
  spaOrigin: string
  /** What the analytics events of the two buttons name as their place. */
  from: { signUp: string; github: string }
  /** How paying works, in this page's words. */
  payment: string
  /** The links under the self-host card's button. */
  selfHostNotes: ComponentChildren
  /** The lifetime plan (`State.lifetime`), the Household card's second price while it is sold. */
  lifetime: LifetimeOffer | undefined
  /** The level of the two plan names: 3 below a section heading. Default 2. */
  headingLevel?: 2 | 3
}

/** The two ways to have Pursekin, side by side: the Household cloud plan and self-hosting. */
export function PlanCards(
  { spaOrigin, from, payment, selfHostNotes, lifetime, headingLevel = 2 }: PlanCardsProps,
): JSX.Element {
  const { t, href, language } = useSite()
  const values = householdValues(language)
  const ends = lifetime && lifetimeEnds(lifetime, language)
  // Declared apart: `ButtonLinkProps` passes `data-*` through, but an object literal written in
  // place would fail TypeScript's excess-property check on the hyphenated names.
  const signUp = {
    href: `${spaOrigin}/sign-up`,
    children: t.t(`PricingHousehold.action`),
    "data-e2e": `pricing-signup`,
    "data-umami-event": `sign-up`,
    "data-umami-event-from": from.signUp,
  }
  const github = {
    href: REPOSITORY_URL,
    children: (
      <>
        <IconGitHub class="size-5" aria-hidden="true" /> {t.t(`PricingSelfHost.github`)}
      </>
    ),
    "data-e2e": `pricing-github`,
    "data-umami-event": `github`,
    "data-umami-event-from": from.github,
  }
  return (
    <div class="grid gap-6 md:grid-cols-[3fr_2fr]">
      <PlanCard
        planName={HOUSEHOLD.name}
        headingLevel={headingLevel}
        description={t.t(`PricingHousehold.description`)}
        price={t.t(`PricingHousehold.price`, values)}
        priceNote={t.t(`PricingHousehold.yearly`, values)}
        secondPrice={lifetime && {
          price: t.t(`PricingHousehold.once`, lifetimeValues(lifetime, language)),
          notes: [
            t.t(`PricingHousehold.onceNote`),
            ...(ends ? [t.t(`PricingHousehold.onceEnds`, ends)] : []),
          ],
        }}
        features={[
          t.t(`PricingHousehold.members`, values),
          t.t(`PricingHousehold.partner`),
          t.t(`PricingHousehold.devices`),
          t.t(`PricingHousehold.export`),
          t.t(`PricingHousehold.noServer`),
        ]}
        highlighted
        subgrid
        locale={language}
        action={signUp}
        notes={
          <>
            <p>{payment}</p>
            <p>{t.t(`PricingHousehold.currency`)}</p>
            <p class="flex flex-wrap gap-x-4 gap-y-6">
              <a class={NOTE_LINK} href={href(`/terms`)}>{t.t(`SiteFooter.terms`)}</a>
              <a class={NOTE_LINK} href={href(`/privacy`)}>{t.t(`SiteFooter.privacy`)}</a>
              <a class={NOTE_LINK} href={href(`/security`)}>{t.t(`SiteFooter.security`)}</a>
            </p>
          </>
        }
      />
      <PlanCard
        planName={t.t(`PricingSelfHost.name`)}
        headingLevel={headingLevel}
        description={t.t(`PricingSelfHost.description`)}
        price={t.t(`PricingSelfHost.price`)}
        features={[
          t.t(`PricingSelfHost.sameCode`),
          t.t(`PricingSelfHost.noLimit`, values),
          t.t(`PricingSelfHost.server`),
          t.t(`PricingSelfHost.data`),
        ]}
        subgrid
        locale={language}
        action={github}
        notes={selfHostNotes}
      />
    </div>
  )
}

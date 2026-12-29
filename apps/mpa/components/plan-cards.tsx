import type { ComponentChildren, JSX } from "preact"
import { IconGitHub } from "@spy4x/preact-icons"
import { PlanCard } from "@spy4x/preact-ui/billing"
import { householdValues, lifetimeEnds, lifetimeValues } from "../household.ts"
import type { SaleOffer } from "../founding.ts"
import type { LifetimeOffer } from "../lifetime.ts"
import { REPOSITORY_URL } from "../brand.ts"
import { useSite } from "../use-site.tsx"

// 44 px to tap in a line of 20 px: the negative margin keeps the card's height.
const NOTE_LINK =
  `-mb-3 inline-flex min-h-11 items-center underline underline-offset-2 hover:text-foreground`

export interface PlanCardsProps {
  /** The app's origin, where "Create an account" leads. */
  spaOrigin: string
  /** Where the sign-up and GitHub events originate. */
  from: { signUp: string; github: string }
  /** How paying works, in this page's words. */
  payment: string
  /** The links under the self-host card's button. */
  selfHostNotes: ComponentChildren
  /** Present only while the checkout sells the lifetime plan. */
  lifetime: LifetimeOffer | undefined
  /** Present only while a founding price can be bought. */
  founding: SaleOffer | undefined
  /** The level of the plan names: 3 below a section heading. Default 2. */
  headingLevel?: 2 | 3
}

/** Household cloud offers share benefits and payment terms. Self-hosting is free. */
export function PlanCards(
  { spaOrigin, from, payment, selfHostNotes, lifetime, founding, headingLevel = 2 }: PlanCardsProps,
): JSX.Element {
  const { t, href, language } = useSite()
  const values = householdValues(language)
  const shown = householdValues(language, founding !== undefined)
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
  const lifetimeSignUp = {
    ...signUp,
    "data-e2e": `pricing-lifetime-signup`,
    "data-umami-event-plan": `lifetime`,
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
    <div class={`grid gap-6 ${lifetime ? "lg:grid-cols-3" : "md:grid-cols-2"}`}>
      <PlanCard
        planName={t.t(`PricingHousehold.subscription`)}
        headingLevel={headingLevel}
        description={t.t(`PricingHousehold.description`)}
        price={t.t(`PricingHousehold.price`, shown)}
        priceNote={founding
          ? t.t(`Founding.orYear`, { price: t.t(`Founding.year`, { price: shown.yearly }) })
          : t.t(`PricingHousehold.yearly`, values)}
        compare={founding && {
          price: values.monthly,
          priceNote: values.yearly,
          label: t.t(`Founding.regular`),
          note: t.t(`Founding.offer`, { count: founding.remaining, places: founding.places }),
        }}
        features={[
          ...(founding ? [t.t(`Founding.kept`)] : []),
          t.t(`PricingHousehold.renewal`),
        ]}
        highlighted={!lifetime?.until}
        subgrid
        locale={language}
        action={signUp}
      />
      {lifetime && (
        <PlanCard
          planName={t.t(`PricingHousehold.lifetime`)}
          headingLevel={headingLevel}
          description={t.t(`PricingHousehold.description`)}
          price={ends?.once ?? t.t(`PricingHousehold.once`, lifetimeValues(lifetime, language))}
          compare={ends &&
            {
              price: ends.later,
              label: t.t(`PricingHousehold.laterPrice`),
              note: t.t(`PricingHousehold.onceEnds`, {
                ...ends,
                once: t.t(`PricingHousehold.once`, ends),
              }),
            }}
          features={[t.t(`PricingHousehold.onceNote`)]}
          highlighted={lifetime.until !== undefined}
          subgrid
          locale={language}
          action={lifetimeSignUp}
        />
      )}
      <PlanCard
        planName={t.t(`PricingSelfHost.name`)}
        headingLevel={headingLevel}
        description={t.t(`PricingSelfHost.description`)}
        price={t.t(`PricingSelfHost.price`)}
        priceNote={t.t(`PricingSelfHost.sameCode`)}
        features={[
          t.t(`PricingSelfHost.noLimit`, values),
          t.t(`PricingSelfHost.data`),
        ]}
        subgrid
        locale={language}
        action={github}
      />
      <div class={`flex flex-col gap-3 text-sm text-muted ${lifetime ? "lg:col-span-2" : ""}`}>
        <strong class="text-foreground">{t.t(`PricingHousehold.included`)}</strong>
        <ul role="list" class="grid gap-2 sm:grid-cols-2">
          <li>{t.t(`PricingHousehold.members`, values)}</li>
          <li>{t.t(`PricingHousehold.partner`)}</li>
          <li>{t.t(`PricingHousehold.devices`)}</li>
          <li>{t.t(`PricingHousehold.export`)}</li>
          <li>{t.t(`PricingHousehold.noServer`)}</li>
        </ul>
        <p>{payment}</p>
        <p>{t.t(`PricingHousehold.currency`)}</p>
        <p class="flex flex-wrap gap-x-4 gap-y-6">
          <a class={NOTE_LINK} href={href(`/terms`)}>{t.t(`SiteFooter.terms`)}</a>
          <a class={NOTE_LINK} href={href(`/privacy`)}>{t.t(`SiteFooter.privacy`)}</a>
          <a class={NOTE_LINK} href={href(`/security`)}>{t.t(`SiteFooter.security`)}</a>
        </p>
      </div>
      <div class="flex flex-col gap-3 text-sm text-muted">
        <strong class="text-foreground">{t.t(`PricingSelfHost.server`)}</strong>
        {selfHostNotes}
      </div>
    </div>
  )
}

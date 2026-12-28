import type { JSX } from "preact"
import type { PublicContactLink } from "@domain/contact-links"
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { Button } from "@spy4x/preact-ui/button"
import { FeatureCard } from "@spy4x/preact-ui/feature-card"
import { PageHero } from "@spy4x/preact-ui/page-hero"
import { HttpError } from "@spy4x/preact-server"
import { CONTACT_EMAIL, PRIVACY_EMAIL } from "../../brand.ts"
import { ArrowLink } from "../../components/arrow-link.tsx"
import { Band } from "../../components/band.tsx"
import { contactAddress, contactEvent, CopyAddress } from "../../components/contact.tsx"
import { LINK } from "../../components/page-section.tsx"
import { SectionIntro } from "../../components/section-intro.tsx"
import { contactFooterLinks } from "../../contact-links.ts"
import {
  PERSON_JSON_LD,
  siteBreadcrumbsJsonLd,
  SiteFrame,
  type SitePageHead,
  webPageJsonLd,
} from "../../site.tsx"
import { useSite } from "../../use-site.tsx"
import { define } from "../../utils.ts"

/** The day this page's words last changed: the sitemap's `lastmod`. Change it with them. */
export const CONTACT_UPDATED = `2026-12-28`

/** The page's title and description in the language of `t`. */
export function contactHead(t: Translator<string>): { title: string; description: string } {
  return { title: t.t(`ContactPage.title`), description: t.t(`ContactPage.description`) }
}

/** The page's structured data: the page, the person who answers and the trail. */
function contactPageJsonLd(t: Translator<string>, origin: string, language: Language): unknown[] {
  return [
    webPageJsonLd(origin, language, `/contact`, contactHead(t), CONTACT_UPDATED),
    PERSON_JSON_LD,
    siteBreadcrumbsJsonLd(origin, `/contact`, t.t(`SiteFooter.contact`), language),
  ]
}

/** What each address is for, then the operator's own contact `links` once there are any. */
function Places({ links }: { links: readonly PublicContactLink[] }): JSX.Element {
  const { t, href } = useSite()
  const email = { email: CONTACT_EMAIL }
  // The card's link is a line of small text: this gives it 44 px to tap.
  const card = `[&_a]:min-h-11`
  return (
    <Band tone="alt" id="where" labelledBy="where-title">
      <div class="flex flex-col gap-8">
        <SectionIntro id="where-title" title={t.t(`ContactPlaces.title`)} />
        <div class="grid gap-6 md:grid-cols-2">
          <FeatureCard
            id="contact-any"
            class={card}
            title={t.t(`ContactPlaces.anyTitle`)}
            href={contactAddress(`email`)}
            linkLabel={CONTACT_EMAIL}
            linkAttributes={contactEvent(`email`)}
          >
            {t.t(`ContactPlaces.anyText`)}
          </FeatureCard>
          <FeatureCard
            id="contact-data"
            class={card}
            title={t.t(`ContactPlaces.dataTitle`)}
            href={contactAddress(`privacy`)}
            linkLabel={PRIVACY_EMAIL}
            linkAttributes={contactEvent(`privacy`)}
          >
            {t.t(`ContactPlaces.dataText`)}
          </FeatureCard>
          <FeatureCard
            id="contact-bug"
            class={card}
            title={t.t(`ContactPlaces.bugTitle`)}
            href={contactAddress(`bug`)}
            linkLabel={t.t(`ContactPlaces.bugLink`)}
            linkAttributes={contactEvent(`bug`)}
          >
            {t.t(`ContactPlaces.bugText`, email)}
          </FeatureCard>
          <FeatureCard
            id="contact-security"
            class={card}
            title={t.t(`ContactPlaces.securityTitle`)}
            href={`${href(`/security`)}#report`}
            linkLabel={t.t(`ContactPlaces.securityLink`)}
          >
            {t.t(`ContactPlaces.securityText`)}
          </FeatureCard>
        </div>
        {links.length > 0 && (
          <ul
            role="list"
            aria-label={t.t(`SiteFooter.contact`)}
            class="flex flex-wrap gap-x-6"
            data-e2e="contact-links"
          >
            {contactFooterLinks(links).map(({ label, href }) => (
              <li key={href}>
                <a href={href} class={`${LINK} wrap-anywhere`}>{label}</a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Band>
  )
}

function Help(): JSX.Element {
  const { t } = useSite()
  return (
    <Band id="help" labelledBy="help-title">
      <div class="flex flex-col gap-6">
        <SectionIntro id="help-title" title={t.t(`ContactHelp.title`)} />
        <div class="flex max-w-3xl flex-col gap-4 text-lg text-muted text-pretty">
          <p>{t.t(`SecurityReport.tell`)}</p>
          <ul class="list-disc space-y-2 ps-6">
            <li>{t.t(`ContactHelp.did`)}</li>
            <li>{t.t(`ContactHelp.expected`)}</li>
            <li>{t.t(`ContactHelp.happened`)}</li>
            <li>{t.t(`ContactHelp.device`)}</li>
          </ul>
          <p>{t.t(`ContactHelp.privacy`)}</p>
        </div>
      </div>
    </Band>
  )
}

function Company(): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band tone="alt" id="company" labelledBy="company-title">
      <div class="flex flex-col gap-4">
        <SectionIntro id="company-title" title={t.t(`ContactCompany.title`)} />
        <p class="max-w-3xl text-lg text-muted text-pretty">{t.t(`ContactCompany.text`)}</p>
        <ArrowLink href={href(`/about`)}>{t.t(`SiteFooter.about`)}</ArrowLink>
      </div>
    </Band>
  )
}

/** The page is about the cloud, so a copy that sells nothing has none of it. */
export const handler = define.handlers({
  GET({ state }) {
    if (!state.billing) throw new HttpError(404)
    return { data: undefined }
  },
})

/** Where to write to the person who makes Pursekin, and what to send. */
export default define.page(function Contact({ state }) {
  const { t, language } = useSite()
  const email = { email: CONTACT_EMAIL }
  const head: SitePageHead = {
    ...contactHead(t),
    jsonLd: contactPageJsonLd(t, state.webAppOrigin, language),
  }
  return (
    <SiteFrame state={state} path="/contact" head={head}>
      <PageHero
        class="site-glow"
        eyebrow={t.t(`SiteFooter.contact`)}
        title={t.t(`ContactHero.title`)}
        lead={t.t(`ContactHero.lead`, email)}
      >
        <div class="mt-4 flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-center">
          <Button href={contactAddress(`email`)} size="lg" {...contactEvent(`email`)}>
            {t.t(`ContactHero.button`, email)}
          </Button>
          <CopyAddress />
        </div>
      </PageHero>
      <Places links={state.contactLinks ?? []} />
      <Help />
      <Company />
    </SiteFrame>
  )
})

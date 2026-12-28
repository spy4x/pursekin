import type { JSX } from "preact"
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { Button } from "@spy4x/preact-ui/button"
import { OnThisPage } from "@spy4x/preact-ui/on-this-page"
import { PageHero } from "@spy4x/preact-ui/page-hero"
import { TldrBox } from "@spy4x/preact-ui/tldr-box"
import { HttpError } from "@spy4x/preact-server"
import { CONTACT_EMAIL } from "../../brand.ts"
import { ArrowLink } from "../../components/arrow-link.tsx"
import { contactAddress, contactEvent, CopyAddress, MailLink } from "../../components/contact.tsx"
import { CtaBand } from "../../components/cta-band.tsx"
import { Section } from "../../components/page-section.tsx"
import { TrustGrid, type TrustItem } from "../../components/trust-grid.tsx"
import {
  demoHref,
  PERSON_JSON_LD,
  REPOSITORY_URL,
  sectionLinks,
  SELF_HOST_GUIDE,
  SITE_AUTHOR,
  siteBreadcrumbsJsonLd,
  SiteFrame,
  type SitePageHead,
  webPageJsonLd,
} from "../../site.tsx"
import { useSite } from "../../use-site.tsx"
import { define } from "../../utils.ts"

/**
 * The day this page's words were last checked against the product: the hero's "Updated" line and
 * the sitemap's `lastmod`. Change it with them.
 */
export const SECURITY_UPDATED = `2026-12-28`

/** The page's title and description in the language of `t`. */
export function securityHead(t: Translator<string>): { title: string; description: string } {
  return { title: t.t(`SecurityPage.title`), description: t.t(`SecurityPage.description`) }
}

/** The page's structured data: the page, its author and the trail. */
function securityJsonLd(t: Translator<string>, origin: string, language: Language): unknown[] {
  return [
    webPageJsonLd(origin, language, `/security`, securityHead(t), SECURITY_UPDATED),
    PERSON_JSON_LD,
    siteBreadcrumbsJsonLd(origin, `/security`, t.t(`SiteFooter.security`), language),
  ]
}

/**
 * The sections in the order a visitor asks, by catalog key. Other pages and SECURITY.md link to
 * `#limits` and `#report`: never rename them.
 */
const SECTIONS = [
  { id: `bank`, label: `SecurityBank.title` },
  { id: `where`, label: `SecurityWhere.title` },
  { id: `protection`, label: `SecurityProtection.title` },
  { id: `who-sees`, label: `SecurityWho.title` },
  { id: `limits`, label: `SecurityLimits.title` },
  { id: `report`, label: `SecurityReport.title` },
] as const

const PROTECTIONS: readonly TrustItem[] = [
  { title: `SecurityProtection.wayTitle`, text: `SecurityProtection.wayText` },
  { title: `SecurityProtection.passwordTitle`, text: `SecurityProtection.passwordText` },
  { title: `SecurityProtection.signInTitle`, text: `SecurityProtection.signInText` },
  { title: `SecurityProtection.filesTitle`, text: `SecurityProtection.filesText` },
  { title: `SecurityProtection.codeTitle`, text: `SecurityProtection.codeText` },
]

const LIMITS: readonly TrustItem[] = [
  { title: `SecurityLimits.endToEndTitle`, text: `SecurityLimits.endToEndText` },
  { title: `SecurityLimits.diskTitle`, text: `SecurityLimits.diskText` },
  { title: `SecurityLimits.placeTitle`, text: `SecurityLimits.placeText` },
  { title: `SecurityLimits.deletedTitle`, text: `SecurityLimits.deletedText` },
  { title: `SecurityLimits.virusTitle`, text: `SecurityLimits.virusText` },
  { title: `SecurityLimits.auditTitle`, text: `SecurityLimits.auditText` },
  { title: `SecurityLimits.uptimeTitle`, text: `SecurityLimits.uptimeText` },
  { title: `SecurityLimits.rewardTitle`, text: `SecurityLimits.rewardText` },
]

/** The page's text, one section per entry of {@link SECTIONS}. */
function SecurityText(): JSX.Element {
  const { t, rich, href } = useSite()
  const subheading = `mt-2 text-lg font-semibold`
  return (
    <div class="flex min-w-0 max-w-3xl flex-col gap-12 text-pretty lg:col-span-3">
      <Section id="bank" label={t.t(`SecurityBank.title`)}>
        <p>{t.t(`SecurityBank.files`)}</p>
        <ArrowLink href={href(`/features/no-bank-login`)}>{t.t(`SecurityBank.how`)}</ArrowLink>
        <p>{t.t(`SecurityBank.card`)}</p>
      </Section>
      <Section id="where" label={t.t(`SecurityWhere.title`)}>
        <p>{t.t(`SecurityWhere.server`)}</p>
        <p>{t.t(`SecurityWhere.entry`)}</p>
        <p>{t.t(`SecurityWhere.backup`)}</p>
        <ArrowLink href={href(`/privacy`)}>{t.t(`SecurityWhere.privacy`)}</ArrowLink>
      </Section>
      <Section id="protection" label={t.t(`SecurityProtection.title`)}>
        <TrustGrid items={PROTECTIONS} />
        <ArrowLink
          href={REPOSITORY_URL}
          data-umami-event="github"
          data-umami-event-from="security"
        >
          {t.t(`HomeMaker.code`)}
        </ArrowLink>
      </Section>
      <Section id="who-sees" label={t.t(`SecurityWho.title`)}>
        <h3 class={subheading}>{t.t(`SecurityWho.householdTitle`)}</h3>
        <p>{t.t(`SecurityWho.householdText`)}</p>
        <h3 class={subheading}>{t.t(`SecurityWho.operatorTitle`)}</h3>
        <p>{t.t(`SecurityWho.operatorText`)}</p>
        <p>{t.t(`SecurityWho.operatorFiles`)}</p>
        <h3 class={subheading}>{t.t(`SecurityWho.aiTitle`)}</h3>
        <p>{t.t(`SecurityWho.aiText`)}</p>
        <ArrowLink href={`${href(`/privacy`)}#processors`}>
          {t.t(`SecurityWho.companies`)}
        </ArrowLink>
      </Section>
      <Section id="limits" label={t.t(`SecurityLimits.title`)}>
        <p>{t.t(`SecurityLimits.intro`)}</p>
        <TrustGrid items={LIMITS} />
        <p class="mt-2">{t.t(`SecurityLimits.self`)}</p>
        <ArrowLink
          href={href(SELF_HOST_GUIDE)}
          data-umami-event="self-host"
          data-umami-event-from="security"
        >
          {t.t(`HomeCost.guide`)}
        </ArrowLink>
      </Section>
      <Section id="report" label={t.t(`SecurityReport.title`)}>
        <p>
          {rich(`SecurityReport.mail`, {
            mail: (text) => <MailLink kind="security">{text}</MailLink>,
          }, { email: CONTACT_EMAIL })}
        </p>
        <p>{t.t(`SecurityReport.tell`)}</p>
        <ul class="list-disc space-y-2 ps-6">
          <li>{t.t(`SecurityReport.what`)}</li>
          <li>{t.t(`SecurityReport.steps`)}</li>
          <li>{t.t(`SecurityReport.harm`)}</li>
        </ul>
        <p>{t.t(`SecurityReport.own`)}</p>
        <div class="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Button
            href={contactAddress(`security`)}
            variant="outline"
            size="lg"
            {...contactEvent(`security`)}
          >
            {t.t(`SecurityReport.button`)}
          </Button>
          <CopyAddress />
        </div>
      </Section>
    </div>
  )
}

/** The page is about the cloud, so a copy that sells nothing has none of it. */
export const handler = define.handlers({
  GET({ state }) {
    if (!state.billing) throw new HttpError(404)
    return { data: undefined }
  },
})

/** Where the cloud keeps data, what protects it, who can see it, and what is still missing. */
export default define.page(function Security({ state }) {
  const { t, rich, language } = useSite()
  const head: SitePageHead = {
    ...securityHead(t),
    jsonLd: securityJsonLd(t, state.webAppOrigin, language),
  }
  return (
    <SiteFrame state={state} path="/security" head={head}>
      <PageHero
        class="site-glow"
        eyebrow={t.t(`SiteFooter.security`)}
        title={t.t(`SecurityHero.title`)}
        lead={t.t(`SecurityHero.lead`)}
        author={SITE_AUTHOR}
        updated={SECURITY_UPDATED}
      />
      <div class="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-4 lg:gap-y-12 lg:px-8 lg:py-16">
        <TldrBox
          class="max-w-3xl lg:col-span-3"
          title={t.t(`TldrBox.title`)}
          items={[
            t.t(`SecuritySummary.bank`),
            t.t(`SecuritySummary.where`),
            rich(`SecuritySummary.limits`, {
              limits: (text) => <a href="#limits" class="text-primary underline">{text}</a>,
            }),
          ]}
        />
        <div class="lg:sticky lg:top-24 lg:col-start-4 lg:row-span-2 lg:row-start-1 lg:self-start">
          <OnThisPage
            links={sectionLinks(
              SECTIONS.map(({ id, label }) => ({ label: t.t(label), href: `#${id}` })),
            )}
            label={t.t(`OnThisPage.title`)}
          />
        </div>
        <SecurityText />
      </div>
      <CtaBand
        ask="account"
        lead={t.t(`CtaBand.seedLead`)}
        demoHref={demoHref(state)}
        signUpHref={`${state.spaOrigin}/sign-up`}
        from="security"
      />
    </SiteFrame>
  )
})

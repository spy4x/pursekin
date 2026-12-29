import type { JSX } from "preact"
import type { Language } from "@domain/identity"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { languageName } from "@spy4x/preact-ui/language-picker"
import { PageHero } from "@spy4x/preact-ui/page-hero"
import { TldrBox } from "@spy4x/preact-ui/tldr-box"
import { HttpError } from "@spy4x/preact-server"
import { postAddress } from "../../blog.ts"
import { AUTHOR_URL } from "../../brand.ts"
import { ArrowLink } from "../../components/arrow-link.tsx"
import { Band } from "../../components/band.tsx"
import { MailLink } from "../../components/contact.tsx"
import { CtaBand } from "../../components/cta-band.tsx"
import { SectionIntro } from "../../components/section-intro.tsx"
import { WhoBuilds } from "../../components/who-builds.tsx"
import { DOCS_PATH } from "../../docs-site.ts"
import { CLOSING_NOTICE_DAYS, householdValues } from "../../household.ts"
import {
  demoHref,
  PERSON_JSON_LD,
  REPOSITORY_URL,
  SELF_HOST_GUIDE,
  siteBreadcrumbsJsonLd,
  SiteFrame,
  type SitePageHead,
  webPageJsonLd,
} from "../../site.tsx"
import { useSite } from "../../use-site.tsx"
import { define, type State } from "../../utils.ts"
import { inlineText } from "../../components/inline-text.tsx"

/** The day this page's words last changed: the sitemap's `lastmod`. Change it with them. */
export const ABOUT_UPDATED = `2026-12-29`

/** The page's title and description in the language of `t`. */
export function aboutHead(t: Translator<string>): { title: string; description: string } {
  return { title: t.t(`AboutPage.title`), description: t.t(`AboutPage.description`) }
}

/** The page's structured data: the page, its author, the company behind the cloud and the trail. */
function aboutJsonLd(t: Translator<string>, origin: string, language: Language): unknown[] {
  return [
    webPageJsonLd(origin, language, `/about`, aboutHead(t), ABOUT_UPDATED),
    PERSON_JSON_LD,
    { ...PERSON_JSON_LD.worksFor.worksFor, founder: { "@id": PERSON_JSON_LD["@id"] } },
    siteBreadcrumbsJsonLd(origin, `/about`, t.t(`AboutHero.eyebrow`), language),
  ]
}

function Maker(): JSX.Element {
  const { t } = useSite()
  return (
    <WhoBuilds
      width="6xl"
      photo={{ src: `/anton/photo-64.webp`, name: PERSON_JSON_LD.name }}
      eyebrow={t.t(`HomeMaker.eyebrow`)}
      title={t.t(`AboutMaker.title`)}
      text={
        <span class="flex max-w-3xl flex-col gap-4">
          <span>{t.t(`AboutMaker.since`)}</span>
          <span>{t.t(`AboutMaker.company`)}</span>
          <span>{t.t(`AboutMaker.code`)}</span>
        </span>
      }
      links={[
        { label: t.t(`AboutMaker.more`), href: `${AUTHOR_URL}/about` },
        {
          label: t.t(`HomeMaker.code`),
          href: REPOSITORY_URL,
          "data-umami-event": `github`,
          "data-umami-event-from": `about`,
        },
      ]}
    />
  )
}

/** Prefer the published translation of the five bugs, then the English original. */
function FirstVersion({ live }: { live: State[`livePosts`] }): JSX.Element {
  const { t, language } = useSite()
  const slug = `what-the-first-version-of-my-finance-app-got-wrong`
  const original = postAddress({ language: `en`, slug })
  const local = language === `en`
    ? original
    : postAddress({ language, slug: `${slug}-${language.toLowerCase()}` })
  const address = live?.has(local) ? local : original
  return (
    <Band tone="alt" id="first-version" labelledBy="first-version-title">
      <div class="flex flex-col gap-6">
        <SectionIntro id="first-version-title" title={t.t(`AboutFirst.title`)} />
        <div class="flex max-w-3xl flex-col gap-4 text-lg text-muted text-pretty">
          <p>{t.t(`AboutFirst.yen`)}</p>
          <p>{t.t(`AboutFirst.rules`)}</p>
        </div>
        {live?.has(address) && (
          <ArrowLink href={address} hrefLang={address === original ? `en` : language}>
            {t.t(`AboutFirst.link`)}
            {address !== local && (
              <>
                {` `}
                <span lang="en">({languageName(`en`)})</span>
              </>
            )}
          </ArrowLink>
        )}
      </div>
    </Band>
  )
}

/** How the cloud earns; `payOnce` while the lifetime plan is sold. */
function Earns({ payOnce }: { payOnce: boolean }): JSX.Element {
  const { t, rich, href, language } = useSite()
  const values = householdValues(language)
  return (
    <Band id="earns" labelledBy="earns-title">
      <div class="flex flex-col gap-6">
        <SectionIntro id="earns-title" title={t.t(`AboutEarns.title`)} />
        <div class="flex max-w-3xl flex-col gap-4 text-lg text-muted text-pretty">
          <p>{t.t(`AboutEarns.plan`, values)}</p>
          {payOnce && <p>{t.t(`AboutEarns.once`)}</p>}
          <p>{t.t(`AboutEarns.noAds`)}</p>
          <p>
            {rich(`AboutEarns.refund`, {
              mail: (text) => <MailLink kind="email">{text}</MailLink>,
            }, values)}
          </p>
          <p>{t.t(`AboutEarns.self`)}</p>
        </div>
        <div class="flex flex-wrap gap-x-8">
          <ArrowLink href={href(`/pricing`)}>{t.t(`AboutEarns.pricing`)}</ArrowLink>
          <ArrowLink
            href={href(SELF_HOST_GUIDE)}
            data-umami-event="self-host"
            data-umami-event-from="about"
          >
            {t.t(`HomeCost.guide`)}
          </ArrowLink>
        </div>
      </div>
    </Band>
  )
}

/** Other pages link to `#if-it-closes`: never rename it. */
function IfItCloses(): JSX.Element {
  const { t, rich, href } = useSite()
  return (
    <Band tone="alt" id="if-it-closes" labelledBy="if-it-closes-title">
      <div class="flex flex-col gap-6">
        <SectionIntro id="if-it-closes-title" title={t.t(`AboutCloses.title`)} />
        <div class="flex max-w-3xl flex-col gap-4 text-lg text-muted text-pretty">
          <p>{t.t(`AboutCloses.intro`)}</p>
          <ul class="list-disc space-y-2 ps-6">
            <li>{t.t(`AboutCloses.export`)}</li>
            <li>
              {rich(`AboutCloses.import`, {
                guide: (text) => (
                  <a
                    href={href(`${DOCS_PATH}/export-and-leave#export-the-household`)}
                    class="text-primary underline"
                  >
                    {text}
                  </a>
                ),
              })}
            </li>
            <li>{inlineText(t.t(`AboutCloses.code`))}</li>
          </ul>
          <p>{t.t(`AboutCloses.notice`, { days: CLOSING_NOTICE_DAYS })}</p>
        </div>
      </div>
    </Band>
  )
}

function StillDeciding(): JSX.Element {
  const { t, href } = useSite()
  return (
    <Band id="next" labelledBy="next-title">
      <div class="flex flex-col gap-4">
        <SectionIntro id="next-title" title={t.t(`AboutNext.title`)} lead={t.t(`AboutNext.text`)} />
        <div class="flex flex-wrap gap-x-8">
          <ArrowLink href={href(`/security`)}>{t.t(`SecurityHero.title`)}</ArrowLink>
          <ArrowLink href={href(`/contact`)}>{t.t(`AboutNext.contact`)}</ArrowLink>
        </div>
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

/** Who makes Pursekin, how it earns, and what happens to a household's data if the cloud closes. */
export default define.page(function About({ state }) {
  const { t, language } = useSite()
  const head: SitePageHead = {
    ...aboutHead(t),
    jsonLd: aboutJsonLd(t, state.webAppOrigin, language),
  }
  return (
    <SiteFrame state={state} path="/about" head={head}>
      <PageHero
        class="site-glow"
        eyebrow={t.t(`AboutHero.eyebrow`)}
        title={t.t(`AboutHero.title`)}
        lead={t.t(`AboutHero.lead`)}
      >
        <TldrBox
          class="mt-4 max-w-3xl"
          title={t.t(`TldrBox.title`)}
          items={[
            t.t(`AboutSummary.company`),
            t.t(`AboutSummary.income`),
            t.t(`AboutSummary.leave`),
          ]}
        />
      </PageHero>
      <Maker />
      <FirstVersion live={state.livePosts} />
      <Earns payOnce={state.lifetime !== undefined} />
      <IfItCloses />
      <StillDeciding />
      <CtaBand
        ask="account"
        lead={t.t(`CtaBand.seedLead`)}
        demoHref={demoHref(state)}
        signUpHref={`${state.spaOrigin}/sign-up`}
        from="about"
      />
    </SiteFrame>
  )
})

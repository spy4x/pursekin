import { type AdminIntegrationSettings, WEBSITE_STATS_SETTINGS } from "@domain/identity"
import { BillingMode } from "@server/billing/setup.ts"
import type { CatalogSetup } from "@server/catalog/setup.ts"
import { type MailSetup, MailTransport, SMTP_KEYS } from "@server/mail/mail.ts"
import type { AdminRateKeys } from "@server/money/admin-rates.ts"
import type { AiCaps, AiSetup } from "@server/money/ai-setup.ts"
import type { OAuthCredentials } from "../../services/oauth-providers.ts"
import type { WebsiteStatsContext } from "./stats.ts"

/** Use the same startup readings as the services. Never pass credentials to the routes. */
export function integrationSettings(
  { billing, mail, botCheck, catalog, websiteStats, telegram, oauth, ai, rates }: {
    billing: BillingMode
    mail: MailSetup
    botCheck: boolean
    catalog: Pick<CatalogSetup, `on` | `ai`>
    websiteStats: Omit<WebsiteStatsContext, `itemPath`>
    telegram: boolean
    oauth: Record<`google` | `github`, OAuthCredentials>
    ai: Pick<AiSetup, `review` | `imports` | `clips`> | null
    /** `keys` is `null` while the API was not told which keys the worker has. */
    rates: { fallbackCap: number | null; keys: AdminRateKeys | null }
  },
): AdminIntegrationSettings {
  const stats = ({ setup, missing }: WebsiteStatsContext[`app`]) =>
    setup ? `umami` : missing.length === WEBSITE_STATS_SETTINGS.length ? `noStats` : `partialStats`
  const signIn = ({ clientId, clientSecret }: OAuthCredentials) => {
    const id = clientId?.trim()
    const secret = clientSecret?.trim()
    return id && secret ? `oauth` : id || secret ? `partialOauth` : `noOauth`
  }
  const aiFeature = <On extends string>(caps: AiCaps | undefined, on: On) =>
    !caps ? `noAiProvider` : caps.perHousehold > 0 && caps.server > 0 ? on : `zeroAiLimit`
  const { fallbackCap, keys } = rates
  return {
    billing: billing === BillingMode.Stripe
      ? `stripe`
      : billing === BillingMode.Fake
      ? `fakeBilling`
      : `noBilling`,
    mail: mail.transport === MailTransport.Smtp
      ? `smtp`
      : mail.transport === MailTransport.Console
      ? `consoleMail`
      : mail.missing.length === SMTP_KEYS.length
      ? `noMail`
      : `partialMail`,
    turnstile: botCheck ? `turnstile` : `noTurnstile`,
    webStats: stats(websiteStats),
    appStats: stats(websiteStats.app),
    catalogAi: !catalog.on ? `catalogOff` : catalog.ai ? `ai` : `noAiKey`,
    aiReview: aiFeature(ai?.review, `aiHousehold`),
    aiImports: aiFeature(ai?.imports, `aiSample`),
    aiClips: aiFeature(ai?.clips, `aiHousehold`),
    frankfurter: `frankfurter`,
    // Left out while unknown, so the screen says so instead of Off.
    ...(keys && {
      exchangeRateApi: !keys.fallback
        ? `noFallbackKey`
        : fallbackCap === null
        ? `noFallbackCap`
        : fallbackCap === 0
        ? `zeroFallbackCap`
        : `fallbackKey`,
      coinGecko: keys.coins ? `coinKey` : `noCoinKey`,
      twelveData: keys.securities ? `securityKey` : `noSecurityKey`,
    }),
    telegram: telegram ? `telegram` : `noTelegram`,
    google: signIn(oauth.google),
    github: signIn(oauth.github),
  }
}

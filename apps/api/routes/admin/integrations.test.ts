/** The state table of the System page's AI and rate source rows (spy4x/pursekin#1189). */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { BillingMode } from "@server/billing/setup.ts"
import { readMailSetup } from "@server/mail/mail.ts"
import { readWebsiteStatsSetup } from "../../services/website-stats.ts"
import { integrationSettings } from "./integrations.ts"

type Config = Parameters<typeof integrationSettings>[0]

const noEnv = { get: () => undefined }
const stats = readWebsiteStatsSetup(noEnv)
const caps = { perHousehold: 1, server: 1 }
const ai = { review: caps, imports: caps, clips: caps }
const noKeys = { fallback: false, coins: false, securities: false }

function settings(overrides: Partial<Config> = {}) {
  return integrationSettings({
    billing: BillingMode.Off,
    mail: readMailSetup(noEnv),
    botCheck: false,
    catalog: { on: false, ai: null },
    websiteStats: { ...stats, app: stats },
    telegram: false,
    oauth: { google: {}, github: {} },
    ai: null,
    rates: { fallbackCap: null, keys: noKeys },
    ...overrides,
  })
}

const FEATURES = [
  [`review`, `aiReview`, `aiHousehold`],
  [`imports`, `aiImports`, `aiSample`],
  [`clips`, `aiClips`, `aiHousehold`],
] as const

describe("AI rows", () => {
  for (const [feature, row, onReason] of FEATURES) {
    it(`shows ${row} off without a provider`, () => {
      expect(settings()[row]).toBe(`noAiProvider`)
    })

    it(`shows ${row} on with a provider and both limits above zero`, () => {
      expect(settings({ ai })[row]).toBe(onReason)
    })

    for (const limit of [`perHousehold`, `server`] as const) {
      it(`shows ${row} off while its ${limit} limit is zero`, () => {
        const zero = { ...ai, [feature]: { ...caps, [limit]: 0 } }
        expect(settings({ ai: zero })[row]).toBe(`zeroAiLimit`)
      })
    }
  }

  it(`turns only the review off when only its limit is zero`, () => {
    const off = { ...ai, review: { perHousehold: 0, server: 0 } }
    expect(settings({ ai: off })).toMatchObject({
      aiReview: `zeroAiLimit`,
      aiImports: `aiSample`,
      aiClips: `aiHousehold`,
    })
  })
})

describe("fallback rates row", () => {
  const cases = [
    [`off with neither a key nor a limit`, false, null, `noFallbackKey`],
    [`off with a limit and no key`, false, 100, `noFallbackKey`],
    [`off with a key and a zero limit`, true, 0, `zeroFallbackCap`],
    [`incomplete with a key and no limit`, true, null, `noFallbackCap`],
    [`on with a key and a limit`, true, 1, `fallbackKey`],
  ] as const
  for (const [name, fallback, fallbackCap, reason] of cases) {
    it(`is ${name}`, () => {
      const rates = { fallbackCap, keys: { ...noKeys, fallback } }
      expect(settings({ rates }).exchangeRateApi).toBe(reason)
    })
  }
})

describe("price and daily rate rows", () => {
  it(`shows each price row from its own key`, () => {
    const keys = (coins: boolean, securities: boolean) =>
      settings({ rates: { fallbackCap: null, keys: { ...noKeys, coins, securities } } })
    expect(keys(true, false)).toMatchObject({ coinGecko: `coinKey`, twelveData: `noSecurityKey` })
    expect(keys(false, true)).toMatchObject({ coinGecko: `noCoinKey`, twelveData: `securityKey` })
  })

  it(`leaves the three keyed rows out while the server was not told which keys exist`, () => {
    const unknown = settings({ rates: { fallbackCap: 100, keys: null } })
    expect(unknown.frankfurter).toBe(`frankfurter`)
    expect(unknown).not.toHaveProperty(`exchangeRateApi`)
    expect(unknown).not.toHaveProperty(`coinGecko`)
    expect(unknown).not.toHaveProperty(`twelveData`)
  })

  it(`shows the daily rates on without any setting`, () => {
    expect(settings().frankfurter).toBe(`frankfurter`)
  })
})

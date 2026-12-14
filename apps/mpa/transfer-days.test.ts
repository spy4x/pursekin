import { expect } from "@std/expect"
import { TRANSFER_MATCH_DAYS } from "@domain/transactions"
import { SITE_LANGUAGES, siteTranslator } from "./languages.ts"

/** The site's sentences that say how many days apart a statement row may match a transfer. */
const KEYS = [`FeaturePageTransfers.statementAnswer`, `FeaturePageImport.how2`]

Deno.test("the site's transfers answer says the import's transfer match window in days", () => {
  expect(siteTranslator(`en`).t(KEYS[0])).toContain(`within ${TRANSFER_MATCH_DAYS} days`)
  expect(siteTranslator(`en`).t(KEYS[1])).toContain(`within ${TRANSFER_MATCH_DAYS} days`)
  for (const language of SITE_LANGUAGES) {
    const t = siteTranslator(language)
    for (const key of KEYS) {
      expect(t.t(key), `${language} ${key}`).toContain(` ${TRANSFER_MATCH_DAYS} `)
    }
  }
})

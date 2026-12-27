import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { PRO_PLAN_ID } from "@domain/billing"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import appEn from "@i18n/app/en.ts"
import ru from "@i18n/app/ru.ts"
import ar from "@i18n/app/ar.ts"
import de from "@i18n/app/de.ts"
import es from "@i18n/app/es.ts"
import fr from "@i18n/app/fr.ts"
import ptBr from "@i18n/app/pt-BR.ts"
import zhCn from "@i18n/app/zh-CN.ts"
import ja from "@i18n/app/ja.ts"
import { planName } from "./billing-screen.tsx"

/**
 * Pursekin's own catalog names its paid plan. Seed's tests run on a test catalog that calls it Pro,
 * so this file holds the name that Pursekin's billing tab and checkout toast show.
 */

const CATALOGS = { en: appEn, ru, ar, de, es, fr, "pt-BR": ptBr, "zh-CN": zhCn, ja }

describe(`Pursekin's plan names`, () => {
  it(`names the paid plan Household in every language, as its catalog does`, () => {
    for (const [language, translation] of Object.entries(CATALOGS)) {
      const t = createTranslator({ language, catalogs: [{ source: appEn, translation }] })
      expect(planName(t, PRO_PLAN_ID)).toBe(`Household`)
    }
  })
})

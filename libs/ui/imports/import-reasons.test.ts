import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { type Catalog, createTranslator } from "@spy4x/platform/universal/i18n"
import app from "@i18n/app/en.ts"
import ar from "@i18n/app/ar.ts"
import de from "@i18n/app/de.ts"
import ru from "@i18n/app/ru.ts"
import { IMPORT_REASON_CODES, type ImportReason } from "@domain/imports"
import { historyImportView } from "./history-import.tsx"
import { NO_STATEMENT_DATA } from "./statement-import.tsx"
import { reasonText } from "./import-reasons.ts"

const translator = (language: string, translation?: Catalog) =>
  createTranslator({ language, catalogs: [{ source: app as Catalog, translation }] })
const ENGLISH = translator(`en`)
const words = historyImportView(NO_STATEMENT_DATA).words

/** Every value any code's words name. */
const VALUES = { field: `amount`, currency: `JPY`, held: `USD`, stated: `EUR`, max: 200 }

describe("why a row is refused or left out", () => {
  for (const [language, catalog] of Object.entries({ de, ru, ar })) {
    it(`has words of its own in ${language} for every code, none of them English`, () => {
      const t = translator(language, catalog as Catalog)
      for (const code of IMPORT_REASON_CODES) {
        const text = reasonText(t, words(t), { code, values: VALUES })
        const english = reasonText(ENGLISH, words(ENGLISH), { code, values: VALUES })
        expect({ code, same: text === english }).toEqual({ code, same: false })
        expect(text).not.toMatch(/[{}]|ImportReason/)
      }
    })

    it(`reads Skipped in ${language} for a code it does not know`, () => {
      const t = translator(language, catalog as Catalog)
      const text = reasonText(t, words(t), { code: `later` } as unknown as ImportReason)
      expect(text).toBe(catalog[`ImportReason.skipped`])
    })
  }

  it("names the field in the person's language, never by its key", () => {
    const t = translator(`de`, de as Catalog)
    expect(reasonText(t, words(t), { code: `fieldEmpty`, values: { field: `amount` } }))
      .toBe(`Betrag: leer`)
  })
})

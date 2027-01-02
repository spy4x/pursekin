import { expect } from "@std/expect"
import { TRANSACTION_DELETED_LIST_MAX } from "@domain/transactions"
import { TRANSFER_DELETED_LIST_MAX } from "@domain/transfers"
import { SITE_LANGUAGES, siteTranslator } from "./languages.ts"

Deno.test("the site's answer on undoing an import names how much the deleted list shows", () => {
  for (const language of SITE_LANGUAGES) {
    const numbers = siteTranslator(language).t(`FeaturePageImport.undoAnswer`).match(/\d+/g)
    expect(numbers, language).toContain(String(TRANSACTION_DELETED_LIST_MAX))
    expect(numbers, language).toContain(String(TRANSFER_DELETED_LIST_MAX))
  }
})

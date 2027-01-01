import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { HELP_SLUGS, helpHref } from "./help-href.ts"

describe(`helpHref`, () => {
  it(`links a help page on the product's website`, () => {
    expect(helpHref(`https://www.example.com`, HELP_SLUGS.accounts))
      .toBe(`https://www.example.com/docs/accounts`)
  })

  it(`links nothing when the server runs no website`, () => {
    expect(helpHref(null, HELP_SLUGS.accounts)).toBeNull()
  })
})

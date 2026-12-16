import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { apiDocsHref } from "./api-docs-href.ts"

const SITE = `https://www.example.com`

describe(`apiDocsHref`, () => {
  it(`links the website's API reference with the notes on`, () => {
    expect(apiDocsHref(SITE, true)).toBe(`${SITE}/docs/api`)
  })

  it(`links the website's API reference with the notes off`, () => {
    expect(apiDocsHref(SITE, false)).toBe(`${SITE}/docs/api`)
  })

  it(`links nothing when the product has no website`, () => {
    expect(apiDocsHref(null, true)).toBeNull()
  })
})

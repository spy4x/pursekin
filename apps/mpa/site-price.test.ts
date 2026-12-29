import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { sitePrice } from "./site-price.ts"

/** The marks and the no-break space of `text` by name, so a failure shows which one is missing. */
const named = (text: string) =>
  text.replaceAll(`\u200e`, `<LRM>`).replaceAll(`\u200f`, `<RLM>`).replaceAll(`\u00a0`, `<NBSP>`)

describe(`sitePrice`, () => {
  it(`closes an Arabic price with a left-to-right mark, so $ stays beside US`, () => {
    expect(named(sitePrice(400, `USD`, `ar`))).toBe(`<RLM>4.00<NBSP>US$<LRM>`)
  })

  it(`keeps the currency to the left of a signed Arabic amount, as beside an unsigned one`, () => {
    // Without the mark after the number, its sign's own mark draws the whole amount left to right.
    expect(named(sitePrice(10_000, `USD`, `ar`, { signDisplay: `exceptZero` })))
      .toBe(`<RLM><LRM>+100.00<RLM><NBSP>US$<LRM>`)
    expect(named(sitePrice(-123_456, `USD`, `ar`)))
      .toBe(`<RLM><LRM>-1,234.56<RLM><NBSP>US$<LRM>`)
  })

  it(`adds nothing to a left-to-right price`, () => {
    expect(named(sitePrice(-400, `USD`, `en`))).toBe(`-$4.00`)
    expect(named(sitePrice(400, `USD`, `fr`))).toBe(`4,00<NBSP>$US`)
  })
})

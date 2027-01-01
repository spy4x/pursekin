import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import CurrencySwing, {
  edit,
  fallback,
  readField,
  sentence,
  START,
  startState,
  swing,
} from "@ui/blog/islands/CurrencySwing.tsx"
import { figureCatalog, siteTranslator } from "./languages.ts"

const FIGURE = { id: `currency-swing`, language: `en`, messages: figureCatalog(`en`) }

describe(`swing`, () => {
  it(`moves $4,000.00 and €2,000.00 from $6,200.00 to $6,300.00 when a euro goes from 1.10 to 1.15`, () => {
    expect(swing(START)).toEqual({
      before: 620000,
      after: 630000,
      change: 10000,
      verdict: `up`,
    })
  })

  it(`goes down when the euro gets cheaper`, () => {
    expect(swing({ ...START, rateBefore: 11500, rateAfter: 11000 })).toEqual({
      before: 630000,
      after: 620000,
      change: -10000,
      verdict: `down`,
    })
  })

  it(`stays the same at the same rate, and names the rate as the reason`, () => {
    expect(swing({ ...START, rateAfter: START.rateBefore })).toMatchObject({
      change: 0,
      verdict: `sameRate`,
    })
  })

  it(`stays the same without euros, and names them as the reason`, () => {
    expect(swing({ ...START, euros: 0 })).toMatchObject({
      before: 400000,
      after: 400000,
      change: 0,
      verdict: `noEuros`,
    })
  })

  it(`blames neither the rate nor the euros when the change rounds to nothing`, () => {
    expect(swing({ ...START, euros: 1 })).toMatchObject({ change: 0, verdict: `underCent` })
  })

  it(`rounds the converted balance to the cent, half a cent up`, () => {
    expect(swing({ dollars: 0, euros: 50, rateBefore: 11100, rateAfter: 11099 })).toMatchObject({
      before: 56,
      after: 55,
    })
  })

  it(`gives no result for a total too large to count exactly`, () => {
    expect(swing({ ...START, euros: Number.MAX_SAFE_INTEGER })).toBeNull()
    expect(swing({ ...START, dollars: Number.MAX_SAFE_INTEGER })).toBeNull()
  })
})

describe(`readField`, () => {
  it(`takes a balance of 0 or more, with at most two decimals`, () => {
    expect(readField(`dollars`, `4,000.05`, `en`)).toBe(400005)
    expect(readField(`euros`, `0`, `en`)).toBe(0)
    for (const text of [``, `-1`, `1.005`, `ten`]) {
      expect(readField(`euros`, text, `en`)).toBeNull()
    }
  })

  it(`takes a rate above 0, with at most four decimals`, () => {
    expect(readField(`rateBefore`, `1.1234`, `en`)).toBe(11234)
    for (const text of [``, `0`, `-1.1`, `1.12345`]) {
      expect(readField(`rateAfter`, text, `en`)).toBeNull()
    }
  })

  it(`reads the decimal mark of the post's language`, () => {
    expect(readField(`rateBefore`, `1,15`, `de`)).toBe(11500)
  })

  it(`takes the other decimal mark too, since some phone keypads offer only a comma`, () => {
    expect(readField(`rateBefore`, `1,1`, `en`)).toBe(11000)
    expect(readField(`rateBefore`, `1,105`, `en`)).toBe(11050)
    expect(readField(`rateBefore`, `1.15`, `de`)).toBe(11500)
    expect(readField(`euros`, `2000,50`, `en`)).toBe(200050)
    expect(readField(`euros`, `4,000`, `en`)).toBe(400000)
    expect(readField(`euros`, `4.000`, `de`)).toBe(400000)
  })
})

describe(`edit`, () => {
  const t = siteTranslator(`en`)
  const start = startState(`en`)

  it(`starts at the post's numbers and says why the total went up`, () => {
    expect(start.texts).toEqual({
      dollars: `4000.00`,
      euros: `2000.00`,
      rateBefore: `1.10`,
      rateAfter: `1.15`,
    })
    expect(sentence(start, t)).toBe(
      `Your total went up by $100.00. You earned nothing and spent nothing: only the rate changed.`,
    )
  })

  it(`says after each edit why the total went down or stayed`, () => {
    const say = (name: `euros` | `rateAfter`, text: string) =>
      sentence(edit(start, name, text, `en`), t)

    expect(say(`rateAfter`, `1.05`)).toBe(
      `Your total went down by $100.00. You spent nothing: only the rate changed.`,
    )
    expect(say(`rateAfter`, `1.1`)).toBe(`Your total stayed the same, because the rate did.`)
    expect(say(`euros`, `0`)).toBe(`Your total stayed the same, because you hold no euros.`)
    expect(say(`euros`, `0.01`)).toBe(
      `Your total stayed the same, because the change is less than a cent.`,
    )
  })

  it(`keeps the last valid result while a field is empty or invalid, and asks for a number`, () => {
    const richer = edit(start, `dollars`, `5000`, `en`)
    expect(richer.shown).toMatchObject({ before: 720000, after: 730000 })

    for (const text of [``, `ten`, `-1`]) {
      const broken = edit(richer, `euros`, text, `en`)
      expect(broken).toMatchObject({ valid: false, shown: richer.shown })
      expect(sentence(broken, t)).toBe(`Enter a balance of 0 or more and a rate above 0.`)

      const mended = edit(broken, `euros`, `1000`, `en`)
      expect(mended).toMatchObject({ valid: true, shown: { before: 610000, after: 615000 } })
    }
  })
})

describe(`CurrencySwing`, () => {
  const html = renderToString(<CurrencySwing figure={FIGURE} />)
  /** The text of every `tag` element in `part`, without the markup inside it. */
  const texts = (part: string, tag: string) =>
    [...part.matchAll(new RegExp(`<(${tag})\\b[^>]*>([\\s\\S]*?)</\\1>`, `g`))]
      .map(([, , inner]) => inner.replace(/<[^>]*>/g, ``))

  it(`is drawn by the server with both totals, the signed difference and the sentence`, () => {
    expect(texts(html, `dd`)).toEqual([`$6,200.00`, `$6,300.00`, `+$100.00`])
    expect(html).toMatch(/role="status"[^>]*>Your total went up by \$100\.00\./)
  })

  it(`gives a reader without JavaScript a table of five rates`, () => {
    const table = html.match(/<noscript>\s*<table[\s\S]*?<\/table>/)![0]

    expect([...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) => texts(row, `th|td`))).toEqual([
      [`Dollars for one euro`, `Euros in dollars`, `Total`, `Change from 1.10`],
      [`1.00`, `$2,000.00`, `$6,000.00`, `-$200.00`],
      [`1.05`, `$2,100.00`, `$6,100.00`, `-$100.00`],
      [`1.10`, `$2,200.00`, `$6,200.00`, `$0.00`],
      [`1.15`, `$2,300.00`, `$6,300.00`, `+$100.00`],
      [`1.20`, `$2,400.00`, `$6,400.00`, `+$200.00`],
    ])
  })

  it(`writes every Arabic amount with the currency on one side, the signed ones too`, () => {
    const figure = { ...FIGURE, language: `ar`, messages: figureCatalog(`ar`) }
    const arabic = renderToString(<CurrencySwing figure={figure} />)

    expect(texts(arabic, `dd`)).toEqual([
      `\u200f6,200.00\u00a0US$\u200e`,
      `\u200f6,300.00\u00a0US$\u200e`,
      `\u200f\u200e+100.00\u200f\u00a0US$\u200e`,
    ])
    expect(arabic).not.toMatch(/US\$(?!\u200e)/)
    expect(fallback({}, siteTranslator(`ar`))).not.toMatch(/US\$(?!\u200e)/)
  })

  it(`colours a rise and a fall, and leaves the totals plain`, () => {
    expect(html).toMatch(/text-success[^>]*>\+\$100\.00/)
    expect(html.match(/<dd[\s\S]*?<\/dd>/g)!.join(``).match(/text-(success|danger)/g))
      .toHaveLength(1)
  })

  it(`tells the feed both totals and both rates`, () => {
    expect(fallback({}, siteTranslator(`en`))).toBe(
      `With $4,000.00 and €2,000.00, a euro going from $1.10 to $1.15 moves your total from ` +
        `$6,200.00 to $6,300.00.`,
    )
  })
})

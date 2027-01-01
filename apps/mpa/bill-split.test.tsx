import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import BillSplit, {
  edit,
  fallback,
  rateEquation,
  readAmount,
  readRate,
  sentence,
  split,
  startState,
} from "@ui/blog/islands/BillSplit.tsx"
import { figureCatalog, SITE_LANGUAGES, siteTranslator } from "./languages.ts"

const START = { currency: `USD`, you: 420000, partner: 280000, costs: 300000 }
const FIGURE = { id: `bill-split`, language: `en`, messages: figureCatalog(`en`) }

/** A month in one currency, `USD` unless a test names another. */
const month = (you: number, partner: number, costs: number, currency = `USD`) =>
  split({ you, partner, costs, currency, partnerCurrency: currency, rate: null })

describe(`split`, () => {
  it(`shares $3,000 of costs 60 to 40 between $4,200 and $2,800, next to half each`, () => {
    expect(month(420000, 280000, 300000)).toEqual({
      byIncome: { share: [600, 400], pays: [180000, 120000], keeps: [240000, 160000] },
      halfEach: { share: [500, 500], pays: [150000, 150000], keeps: [270000, 130000] },
      partnerPays: 120000,
      verdict: `youMore`,
    })
  })

  it(`gives an odd cent to the part closest to the next one, and a tie to you`, () => {
    expect(month(200000, 100000, 100)).toMatchObject({
      byIncome: { pays: [67, 33] },
      halfEach: { pays: [50, 50] },
    })
    expect(month(100000, 200000, 100)).toMatchObject({ byIncome: { pays: [33, 67] } })
    expect(month(100000, 100000, 101)).toMatchObject({
      byIncome: { pays: [51, 50] },
      halfEach: { pays: [51, 50] },
    })
  })

  it(`adds both parts up to the costs, and both shares to 100.0%, at any amounts`, () => {
    for (const [you, partner, costs] of [[1, 2, 1], [333333, 777777, 100001], [7, 11, 99999999]]) {
      const result = month(you, partner, costs)
      if (typeof result === `string`) throw new Error(result)
      for (const { share, pays } of [result.byIncome, result.halfEach]) {
        expect(pays[0] + pays[1]).toBe(costs)
        expect(share[0] + share[1]).toBe(1000)
      }
    }
  })

  it(`splits yen in whole yen`, () => {
    expect(month(280000, 220000, 230001, `JPY`)).toMatchObject({
      byIncome: { pays: [128801, 101200] },
      halfEach: { pays: [115001, 115000] },
    })
  })

  it(`splits a dinar to its third decimal`, () => {
    expect(month(1000000, 500000, 700001, `KWD`)).toMatchObject({
      byIncome: { pays: [466667, 233334] },
    })
  })

  it(`counts a second currency at the typed rate, and tells the partner's part in it`, () => {
    const mixed = { you: 420000, partner: 250000, costs: 300000, currency: `USD` }

    // €2,500 at 1.12 is $2,800, so the parts are those of the month in dollars.
    expect(split({ ...mixed, partnerCurrency: `EUR`, rate: `1.12` })).toMatchObject({
      byIncome: { pays: [180000, 120000], keeps: [240000, 160000] },
      partnerPays: 107143,
    })
    // ¥400,000 at 0.007 is $2,800: a yen has no decimals and a dollar has two.
    expect(split({ ...mixed, partner: 400000, partnerCurrency: `JPY`, rate: `0.007` }))
      .toMatchObject({ byIncome: { pays: [180000, 120000] }, partnerPays: 171429 })
  })

  it(`gives the parts the Brazilian post names, when the dollar goes from R$ 5.00 to R$ 5.20`, () => {
    const post = { you: 400000, partner: 120000, costs: 500000 }
    const pair = { currency: `BRL`, partnerCurrency: `USD` }
    expect(split({ ...post, ...pair, rate: `5` })).toMatchObject({
      byIncome: { pays: [200000, 300000] },
      partnerPays: 60000,
    })
    // The exact part is R$ 3,046.875, and the tie gives the odd centavo to "you".
    expect(split({ ...post, ...pair, rate: `5.20` })).toMatchObject({
      byIncome: { pays: [195313, 304687] },
    })
  })

  it(`leaves all costs to the one who earns, when the other has no income`, () => {
    expect(month(420000, 0, 300000)).toMatchObject({
      byIncome: { share: [1000, 0], pays: [300000, 0], keeps: [120000, 0] },
      halfEach: { keeps: [270000, -150000] },
      verdict: `partnerShort`,
    })
    expect(month(0, 420000, 300000)).toMatchObject({
      byIncome: { pays: [0, 300000] },
      verdict: `youShort`,
    })
  })

  it(`has no parts without any income`, () => {
    expect(month(0, 0, 300000)).toBe(`noIncome`)
  })

  it(`waits for a rate when the currencies differ`, () => {
    expect(split({ ...START, partnerCurrency: `EUR`, rate: null })).toBe(`needsRate`)
  })

  it(`refuses sums past what a number holds exactly`, () => {
    const most = Number.MAX_SAFE_INTEGER
    expect(month(most, 1, 100)).toBe(`tooLarge`)
    expect(split({ ...START, partner: most, partnerCurrency: `EUR`, rate: `1.12` }))
      .toBe(`tooLarge`)
    // The partner's part is a safe amount in dollars, but not in a currency worth almost nothing.
    const tiny = { currency: `USD`, partnerCurrency: `EUR`, rate: `0.00000001` }
    expect(split({ ...tiny, you: 1, partner: 3e12, costs: 3e12 })).toBe(`tooLarge`)
  })

  it(`says when the costs are more than both incomes, and when both ways come out the same`, () => {
    expect(month(100000, 100000, 300000)).toMatchObject({ verdict: `short` })
    expect(month(300000, 300000, 300000)).toMatchObject({ verdict: `same` })
    expect(month(280000, 420000, 300000)).toMatchObject({ verdict: `partnerMore` })
  })
})

describe(`readAmount`, () => {
  it(`takes 0 or more in the currency's own decimals`, () => {
    expect(readAmount(`4,200.50`, `USD`, `en`)).toBe(420050)
    expect(readAmount(`280000`, `JPY`, `ja`)).toBe(280000)
    expect(readAmount(`1000.125`, `KWD`, `en`)).toBe(1000125)
    expect(readAmount(`0`, `USD`, `en`)).toBe(0)
    for (const text of [`-1`, `1.0050`, `ten`]) {
      expect(readAmount(text, `USD`, `en`)).toBe(`invalid`)
    }
    expect(readAmount(`1.5`, `JPY`, `ja`)).toBe(`invalid`)
  })

  it(`tells an empty field from one with something else in it`, () => {
    for (const text of [``, `  `]) expect(readAmount(text, `USD`, `en`)).toBe(`empty`)
  })

  it(`takes either decimal mark, since some phone keypads offer only one`, () => {
    expect(readAmount(`4200,5`, `USD`, `en`)).toBe(420050)
    expect(readAmount(`2100.50`, `EUR`, `es`)).toBe(210050)
    expect(readAmount(`2.100`, `EUR`, `es`)).toBe(210000)
  })

  it(`takes an amount pasted with its currency, on either side`, () => {
    expect(readAmount(`€1,200`, `EUR`, `en`)).toBe(120000)
    expect(readAmount(`US$ 1,200.50`, `USD`, `en`)).toBe(120050)
    expect(readAmount(`1.140 €`, `EUR`, `es`)).toBe(114000)
    expect(readAmount(`1.163 EUR`, `EUR`, `de`)).toBe(116300)
    expect(readAmount(`1\u202f140,50\u00a0€`, `EUR`, `fr`)).toBe(114050)
    expect(readAmount(`\u200f1,140.00 ر.س.\u200f`, `SAR`, `ar`)).toBe(114000)
    expect(readAmount(`280,000円`, `JPY`, `ja`)).toBe(280000)
  })

  it(`takes the full-width digits a Japanese keyboard types`, () => {
    expect(readAmount(`１２００`, `JPY`, `ja`)).toBe(1200)
    expect(readAmount(`￥２８０，０００`, `JPY`, `ja`)).toBe(280000)
  })

  it(`refuses a minus or a word next to the number, which would change the amount`, () => {
    for (const text of [`-€5`, `€-5`, `4k`, `2 mil`, `2万`]) {
      expect(readAmount(text, `USD`, `en`)).toBe(`invalid`)
    }
  })

  it(`refuses a footnote mark after the number, never reading it as a digit`, () => {
    expect(readAmount(`1200¹`, `USD`, `en`)).toBe(`invalid`)
  })

  it(`takes the no-break spaces that group thousands in French and Russian`, () => {
    for (const language of [`fr`, `ru`]) {
      for (const space of [`\u00a0`, `\u202f`]) {
        expect(readAmount(`1${space}200`, `EUR`, language)).toBe(120000)
      }
    }
  })

  it(`takes a sign with letters only for the picked currency`, () => {
    for (const language of SITE_LANGUAGES) {
      expect(readAmount(`US$100`, `USD`, language)).toBe(10000)
      expect(readAmount(`R$100`, `BRL`, language)).toBe(10000)
      expect(readAmount(`CN¥100`, `CNY`, language)).toBe(10000)
      expect(readAmount(`US$100`, `EUR`, language)).toBe(`invalid`)
      expect(readAmount(`K€5`, `EUR`, language)).toBe(`invalid`)
      expect(readAmount(`M$5`, `USD`, language)).toBe(`invalid`)
      expect(readAmount(`M$5`, `MXN`, language)).toBe(`invalid`)
      expect(readAmount(`100円`, `USD`, language)).toBe(`invalid`)
      expect(readAmount(`$100 MXN`, `MXN`, language)).toBe(10000)
      expect(readAmount(`100 CN¥`, `CNY`, language)).toBe(10000)
      expect(readAmount(`R$100`, `ZAR`, language)).toBe(`invalid`)
      expect(readAmount(`€$5`, `EUR`, language)).toBe(`invalid`)
      expect(readAmount(`$100`, `USD`, language)).toBe(10000)
      expect(readAmount(`$100`, `MXN`, language)).toBe(10000)
      expect(readAmount(`€100`, `EUR`, language)).toBe(10000)
      expect(readAmount(`¥100`, `CNY`, language)).toBe(10000)
      expect(readAmount(`¥100`, `JPY`, language)).toBe(100)
      expect(readAmount(`€100`, `USD`, language)).toBe(`invalid`)
      expect(readAmount(`¥100`, `USD`, language)).toBe(`invalid`)
      expect(readAmount(`$100`, `EUR`, language)).toBe(`invalid`)
    }
    expect(readAmount(`1200 kr`, `SEK`, `en`)).toBe(120000)
    expect(readAmount(`1200 kr`, `USD`, `en`)).toBe(`invalid`)
    expect(readAmount(`1200 руб.`, `RUB`, `ru`)).toBe(120000)
  })

  it(`tells a number too large to count from one that is not a number`, () => {
    expect(readAmount(`99999999999999`, `USD`, `en`)).toBe(`tooLarge`)
  })
})

describe(`readRate`, () => {
  it(`takes a rate above 0 with either decimal mark`, () => {
    expect(readRate(`1.12`, `en`)).toBe(`1.12000000`)
    expect(readRate(`1,12`, `en`)).toBe(`1.12000000`)
    expect(readRate(`0.007`, `es`)).toBe(`0.00700000`)
    expect(readRate(`25,400`, `en`)).toBe(`25400.00000000`)
    for (const text of [``, `0`, `-1.1`, `x`]) expect(readRate(text, `en`)).toBeNull()
  })

  it(`reads a point as the decimal mark in every language, where an amount groups by it`, () => {
    for (const language of SITE_LANGUAGES) {
      expect(`${language} ${readRate(`1.163`, language)}`).toBe(`${language} 1.16300000`)
    }
    for (const language of [`es`, `de`, `pt-BR`]) {
      expect(`${language} ${readRate(`25.400`, language)}`).toBe(`${language} 25400.00000000`)
    }
    expect(readAmount(`1.163`, `EUR`, `es`)).toBe(116300)
    expect(readAmount(`1.163`, `EUR`, `de`)).toBe(116300)
  })

  it(`takes full-width digits`, () => {
    expect(readRate(`１．１６`, `ja`)).toBe(`1.16000000`)
  })
})

describe(`rateEquation`, () => {
  const equation = (language: string, rate: string, partnerCurrency = `USD`) =>
    [{ partnerCurrency }, { rate }].reduce(
      (state, change) => edit(state, change, language),
      startState({ ...START, currency: `COP` }, language),
    )

  it(`shows the rate as the sum used it, so a misread point is seen`, () => {
    expect(rateEquation(equation(`es`, `4.100`), `es`)).toBe(`1 USD = 4,1 COP`)
    expect(rateEquation(equation(`es`, `25.400`), `es`)).toBe(`1 USD = 25.400 COP`)
    expect(rateEquation(equation(`en`, `0.00012345`), `en`)).toBe(`1 USD = 0.00012345 COP`)
  })

  it(`shows nothing without a valid rate, or with one currency`, () => {
    for (const rate of [``, `0`, `x`]) {
      expect(rateEquation(equation(`en`, rate), `en`)).toBe(``)
    }
    expect(rateEquation(equation(`en`, `2`, `COP`), `en`)).toBe(``)
  })
})

describe(`edit`, () => {
  const t = siteTranslator(`en`)
  const start = startState(START, `en`)
  const say = (...edits: Parameters<typeof edit>[1][]) =>
    sentence(edits.reduce((state, change) => edit(state, change, `en`), start), t)

  it(`starts at the post's numbers, and says who pays what before the difference`, () => {
    expect(start.fields).toEqual({
      currency: `USD`,
      partnerCurrency: `USD`,
      you: `4200`,
      partner: `2800`,
      costs: `3000`,
      rate: ``,
    })
    expect(sentence(start, t)).toBe(
      `You pay $1,800, your partner $1,200. ` +
        `You earn more, so by income you pay $300 more than half. ` +
        `You keep $2,400 and your partner keeps $1,600.`,
    )
  })

  it(`starts with both parts in every language, in the partner's currency too when it differs`, () => {
    for (const language of SITE_LANGUAGES) {
      const translator = siteTranslator(language)
      const words = (...edits: Parameters<typeof edit>[1][]) =>
        sentence(
          edits.reduce(
            (state, change) => edit(state, change, language),
            startState(START, language),
          ),
          translator,
        ).replace(/[^\d]+/g, ` `).trim()
      expect(`${language}: ${words()}`).toMatch(/: 1 ?800 1 ?200 300 /)
      expect(
        `${language}: ${
          words({ partnerCurrency: `JPY` }, { partner: `400000` }, { rate: `0,007` })
        }`,
      )
        .toMatch(/: 1 ?800 1 ?200 171 ?429 300 /)
    }
  })

  it(`answers every month in a calm sentence`, () => {
    expect(say({ you: `2800` }, { partner: `4200` })).toBe(
      `You pay $1,200, your partner $1,800. ` +
        `Your partner earns more, so by income you pay $300 less than half. ` +
        `You keep $1,600 and your partner keeps $2,400.`,
    )
    expect(say({ you: `2800` })).toBe(
      `You pay $1,500, your partner $1,500. Both ways come out the same here.`,
    )
    expect(say({ partner: `1000` })).toBe(
      `You pay $2,423.08, your partner $576.92. ` +
        `Half each asks your partner for more than they bring home. By income they keep $423.08.`,
    )
    expect(say({ you: `1000` })).toBe(
      `You pay $789.47, your partner $2,210.53. ` +
        `Half each asks you for more than you bring home. By income you keep $210.53.`,
    )
    expect(say({ costs: `8000` })).toMatch(
      /^You pay \$4,800, your partner \$3,200\. The shared costs are more than you both bring home\./,
    )
    expect(say({ you: `0` }, { partner: `0` })).toMatch(/^With no pay on either side,/)
    expect(say({ you: `99999999999999` })).toMatch(/^These numbers are too large/)
    expect(say({ costs: `ten` })).toMatch(/^Type each amount/)
  })

  it(`asks for the amount of an emptied field, unless another one holds no number`, () => {
    expect(say({ you: `` })).toBe(`Type your monthly pay.`)
    expect(say({ partner: `` })).toBe(`Type your partner's monthly pay.`)
    expect(say({ costs: `` })).toBe(`Type the costs you share in a month.`)
    expect(say({ you: `` }, { costs: `` })).toBe(`Type your monthly pay.`)
    expect(say({ you: `` }, { costs: `ten` })).toMatch(/^Type each amount/)
  })

  it(`asks for a rate once the currencies differ, and then names the partner's part in theirs`, () => {
    expect(say({ partnerCurrency: `EUR` })).toBe(
      `Type how many USD one EUR buys, and the parts will appear.`,
    )
    expect(say({ partnerCurrency: `EUR` }, { partner: `2500` }, { rate: `1.12` })).toBe(
      `You pay $1,800, your partner $1,200 (€1,071.43 at your rate). ` +
        `You earn more, so by income you pay $300 more than half. ` +
        `You keep $2,400 and your partner keeps $1,600.`,
    )
  })

  it(`drops a typed rate when either currency changes, so it never prices another pair`, () => {
    const priced = [{ partnerCurrency: `EUR` }, { rate: `1.12` }]
    for (const change of [{ partnerCurrency: `GBP` }, { currency: `CHF` }]) {
      const state = [...priced, change].reduce((last, next) => edit(last, next, `en`), start)
      expect(state).toMatchObject({ fields: { rate: `` }, problem: `needsRate` })
    }
  })

  it(`keeps the last result, with its own currency, until there is a new one`, () => {
    const broken = edit(start, { currency: `JPY` }, `en`)
    expect(broken.shown).toBe(start.shown)
    expect(broken.problem).toBe(`needsRate`)
    expect(edit(broken, { partnerCurrency: `JPY` }, `en`)).toMatchObject({
      problem: null,
      shown: { currency: `JPY`, result: { byIncome: { pays: [1800, 1200] } } },
    })
  })
})

describe(`BillSplit`, () => {
  const html = renderToString(<BillSplit {...START} figure={FIGURE} />)
  /** Every row of every table, each as the text of its cells. */
  const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map(([table]) =>
    [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) =>
      [...row.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/g)]
        .map(([, , cell]) => cell.replace(/<[^>]*>/g, ``))
    )
  )

  it(`is drawn by the server as two tables, so it reads the same without JavaScript`, () => {
    expect(tables).toEqual([
      [
        [``, `Share`, `To pay`, `Left over`],
        [`You`, `60%`, `$1,800`, `$2,400`],
        [`Your partner`, `40%`, `$1,200`, `$1,600`],
      ],
      [
        [``, `Share`, `To pay`, `Left over`],
        [`You`, `50%`, `$1,500`, `$2,700`],
        [`Your partner`, `50%`, `$1,500`, `$1,300`],
      ],
    ])
    expect(html).toMatch(/role="status"[^>]*>You pay \$1,800, your partner \$1,200\. /)
  })

  it(`writes the percent sign as the Russian and Arabic posts do`, () => {
    const shares = (language: `ru` | `ar`) =>
      renderToString(
        <BillSplit {...START} figure={{ id: `x`, language, messages: figureCatalog(language) }} />,
      )
    expect(shares(`ru`)).toContain(`>60%<`)
    // The mark puts the sign to the left of the number, where it falls after an Arabic word.
    expect(shares(`ar`)).toContain(`>\u061c60%<`)
  })

  it(`writes every Arabic amount with its currency sign beside US`, () => {
    const figure = { id: `x`, language: `ar`, messages: figureCatalog(`ar`) }
    const arabic = renderToString(<BillSplit {...START} figure={figure} />)

    expect(arabic).toContain(`\u200f1,800 US$\u200e`)
    expect(arabic).not.toMatch(/US\$(?!\u200e)/)
    expect(fallback(START, siteTranslator(`ar`))).not.toMatch(/US\$(?!\u200e)/)
  })

  it(`tells the feed both ways of splitting`, () => {
    expect(fallback(START, siteTranslator(`en`))).toBe(
      `With take-home pay of $4,200 and $2,800 and $3,000 of shared costs, splitting by income ` +
        `makes it $1,800 and $1,200. Half each makes it $1,500 and $1,500.`,
    )
  })
})

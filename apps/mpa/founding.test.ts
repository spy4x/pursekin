/** The founding price's shared parts: which offers the website may show, and their words. */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { type Plan, PLANS, PRO_PLAN_ID } from "@domain/billing"
import { createApi } from "./api.ts"
import { foundingFaq } from "./components/founding-words.ts"
import { readFoundingOffers } from "./founding.ts"
import { siteTranslator } from "./languages.ts"

// The catalog sells no founding rate yet, so these tests give a copy of the household plan one.
const HOUSEHOLD = PLANS.find((plan) => plan.id === PRO_PLAN_ID)!
const founding = { places: 100, amount: 300, yearlyAmount: 3000 }
const FOUNDING: readonly Plan[] = [{ ...HOUSEHOLD, founding }]
const offer = (remaining: number) => ({ planId: PRO_PLAN_ID, places: 100, remaining })

/** What the website shows of `plans` when the offers endpoint answers `answer`, and what it asked. */
async function read(
  answer: (signal: AbortSignal) => Promise<Response>,
  plans?: readonly Plan[],
) {
  const asked: string[] = []
  const api = createApi({
    apiUrl: `http://api:8000`,
    request: new Request(`https://www.example.com/pricing`),
    remoteAddress: `192.0.2.7`,
    fetch: (input, init) => {
      asked.push(new URL(String(input)).pathname)
      return answer(init!.signal!)
    },
    log: () => {},
  })
  return { offers: await readFoundingOffers(api, plans), asked }
}

const offering = (...offers: unknown[]) => () => Promise.resolve(Response.json({ offers }))

describe(`the website's founding price`, () => {
  it(`asks nothing while the catalog has no founding rate`, async () => {
    expect(await read(offering(offer(63)))).toEqual({ offers: [], asked: [] })
  })

  it(`reads the offers of a plan with a founding rate`, async () => {
    expect(await read(offering(offer(63)), FOUNDING)).toEqual({
      offers: [offer(63)],
      asked: [`/api/billing/offers`],
    })
  })

  const without: [string, (signal: AbortSignal) => Promise<Response>][] = [
    [`no place is left`, offering(offer(0))],
    [`billing is off`, offering()],
    [`the offer is for a plan with no founding rate`, offering({ ...offer(63), planId: `other` })],
    [`the API fails`, () => Promise.resolve(new Response(null, { status: 500 }))],
    [`the answer is unreadable`, () => Promise.resolve(Response.json({ offers: `?` }))],
    [
      `the API takes longer than 300 ms`,
      (signal) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(async () => resolve(await offering(offer(63))()), 1_000)
          signal.addEventListener(`abort`, () => {
            clearTimeout(timer)
            reject(signal.reason)
          })
        }),
    ],
  ]
  for (const [name, answer] of without) {
    it(`has no offer when ${name}`, async () => {
      expect((await read(answer, FOUNDING)).offers).toEqual([])
    })
  }

  it(`explains the offer in households, with both prices`, async () => {
    // The question reads the catalog itself; each test file has its own copy of it.
    Object.assign(HOUSEHOLD, { founding })
    const { answerText } = foundingFaq(siteTranslator(`en`), offer(63))
    Object.assign(HOUSEHOLD, { founding: undefined })

    expect(answerText).toContain(
      `The first 100 paying households pay $3 a month or $30 a year, instead of $4 a month or $40 a year.`,
    )
    expect(answerText).toContain(`holds a place for 40 minutes`)
  })
})

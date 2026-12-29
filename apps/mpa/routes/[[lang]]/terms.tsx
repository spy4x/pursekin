// deno-lint-ignore-file ui-text/no-literal
// This page is English at every language's address: a translated contract could say something the
// English does not, so it is not translated. The frame around it is.
import { Fragment } from "preact"
import { HttpError } from "@spy4x/preact-server"
import { TldrBox } from "@spy4x/preact-ui/tldr-box"
import { CLOSING_NOTICE_DAYS, HOUSEHOLD, planPrice } from "../../household.ts"
import { LegalPage, REPOSITORY_URL } from "../../site.tsx"
import { define } from "../../utils.ts"

// Keep the ids stable, so the checkout and the pricing page can link to one section once they
// do. Reword a label, never rename an id.
const TERMS_SECTIONS = [
  { label: `What Pursekin is`, href: `#what` },
  { label: `Price and payment`, href: `#price` },
  { label: `Renewal and cancelling`, href: `#renewal` },
  { label: `The lifetime plan`, href: `#lifetime` },
  { label: `Money-back guarantee and refunds`, href: `#refunds` },
  { label: `When you stop paying`, href: `#stop-paying` },
  { label: `Converted totals are estimates`, href: `#estimates` },
  { label: `Your household`, href: `#household` },
  { label: `Your data`, href: `#data` },
  { label: `What is not allowed`, href: `#not-allowed` },
  { label: `Availability and liability`, href: `#availability` },
  { label: `Self-hosting and the AGPL-3.0 licence`, href: `#code` },
  { label: `Law and courts`, href: `#law` },
  { label: `Changes and questions`, href: `#changes` },
] as const

/** The terms page's title, summary and the date its text last changed. */
export const TERMS_HEAD = {
  title: `Terms: price, renewal and refunds`,
  description: `What Pursekin's cloud costs, how renewal, cancelling and the 30-day money-back ` +
    `guarantee work, and what Pursekin is not: financial advice.`,
  updated: `2026-12-29`,
} as const

/**
 * The day the founding price entered these terms, which happens when the Household plan gets its
 * founding rate: set it to that day (docs/pursekin/product.md, "Turn the founding price on").
 */
const FOUNDING_SINCE = `2027-01-11`

/** The day these terms last changed: the later of the two while the plan has a founding rate. */
export const termsUpdated = (): string =>
  HOUSEHOLD.founding && FOUNDING_SINCE > TERMS_HEAD.updated ? FOUNDING_SINCE : TERMS_HEAD.updated

/**
 * The founding prices as the terms name them, or `undefined` while the plan has no founding rate.
 * They never depend on the places left: a household that has the price keeps its promise.
 */
function foundingTerms() {
  const rate = HOUSEHOLD.founding
  const price = (amount: number) => planPrice(amount, HOUSEHOLD.currency, `en`)
  return rate &&
    { places: rate.places, monthly: price(rate.amount), yearly: price(rate.yearlyAmount!) }
}

/** The "In short" point about the price. */
const priceSummary = (founding: ReturnType<typeof foundingTerms>) =>
  founding
    ? `Pursekin's cloud costs $4 a month or $40 a year per household, or ${founding.monthly} a ` +
      `month or ${founding.yearly} a year at the founding price, for up to 6 members, or one ` +
      `payment for the lifetime plan.`
    : `Pursekin's cloud costs $4 a month or $40 a year per household, for up to 6 members, or one ` +
      `payment for the lifetime plan.`

/** The other "In short" points, each with the section that proves it. */
const SUMMARY = [
  [
    `A subscription renews until you cancel, and Link, Stripe's company, emails you before each ` +
    `yearly renewal. The lifetime plan never renews.`,
    `#renewal`,
  ],
  [
    `You get your money back if you ask within 30 days of your first subscription payment, or of ` +
    `paying once.`,
    `#refunds`,
  ],
  [
    `If you stop paying, everyone keeps the access they had, and the owner can export your data at ` +
    `any time.`,
    `#stop-paying`,
  ],
  [
    `Pursekin keeps records; it gives no financial advice, and converted totals are estimates.`,
    `#what`,
  ],
] as const

/** A link in the summary, which sits outside the article that styles links. */
const LINK = `text-primary underline`

/** The page is the contract of the paid cloud, so a copy that sells nothing has none of it. */
export const handler = define.handlers({
  GET({ state }) {
    if (!state.billing) throw new HttpError(404)
    return { data: undefined }
  },
})

/** The terms of Pursekin's paid cloud: price, renewal, refunds and the rules. */
export default define.page(function Terms({ state }) {
  const founding = foundingTerms()
  return (
    <LegalPage
      state={state}
      path="/terms"
      title="Terms"
      headTitle={TERMS_HEAD.title}
      description={TERMS_HEAD.description}
      updated={termsUpdated()}
      sections={TERMS_SECTIONS}
      lead={
        <TldrBox
          title="In short"
          items={[[priceSummary(founding), `#price`], ...SUMMARY].map(([text, href]) => (
            <Fragment key={href}>
              {text}{" "}
              <a href={href} class={LINK}>
                {TERMS_SECTIONS.find((section) =>
                  section.href === href
                )!.label}
              </a>
            </Fragment>
          ))}
        />
      }
    >
      <h2 id="what">What Pursekin is</h2>
      <p>
        Pursekin is a tool for keeping records of a household's money: accounts, transactions,
        budgets and balances. It does not give financial, tax or investment advice, and nothing it
        shows is a recommendation to buy, sell or spend. Decisions about your money are yours.
      </p>
      <p>
        These terms are an agreement between you and NeatSoft PTE LTD, my company in Singapore,
        which runs Pursekin's cloud. I'm Anton Shubin, and "I" on this page means NeatSoft.
      </p>

      <h2 id="price">Price and payment</h2>
      <p>
        Pursekin's cloud costs $4 a month or $40 a year, in US dollars, per household of up to 6
        members. Inviting a member never costs more. The price includes any VAT or sales tax.
        Checkout may offer to charge it in your own currency; Link then converts it at its own
        exchange rate, which includes a markup, so the amount can differ from one renewal to the
        next.
      </p>
      {founding && (
        <p>
          The founding price is {founding.monthly} a month or {founding.yearly} a year for the first
          {" "}
          {founding.places}{" "}
          households that subscribe at it. I do not raise that price while the subscription
          continues on the same billing period; it ends for good if the subscription ends or you
          switch between monthly and yearly.
        </p>
      )}
      <p>
        You create an account, then choose a monthly or yearly plan, or pay once, and pay. There is
        no free trial: the public demo shows Pursekin with sample data and no account, and the
        money-back guarantee below covers the rest. Pursekin never sees your card.
      </p>
      <p>
        Every plan is sold through Link, Stripe's merchant of record service: Link takes the
        payment, sends the receipt and, in the countries it covers, collects and files the tax. Your
        card statement shows a line starting with LINK.COM*. The purchase is also subject to{" "}
        <a href="https://link.com/terms">Link's terms</a>, and your agreement for using Pursekin
        itself is with NeatSoft, on this page.
      </p>
      <p>
        {founding ? `Except for the founding price, if` : `If`}{" "}
        the price changes, I email you at least 30 days before, and the new price applies from your
        next renewal after that. You can cancel before it does.
      </p>

      <h2 id="renewal">Renewal and cancelling</h2>
      <p>
        $40 today, then $40 every year until you cancel{founding &&
          `, or ${founding.yearly} today, then ${founding.yearly} every year at the founding price`}.
        A yearly plan renews automatically on the day you first paid, every year, and Link, Stripe's
        company, emails you before each renewal.
      </p>
      <p>
        $4 today, then $4 every month until you cancel{founding &&
          `, or ${founding.monthly} today, then ${founding.monthly} every month at the founding price`}.
        A monthly plan renews the same way each month.
      </p>
      <p>
        These amounts are in US dollars. If checkout charges you in your own currency, the amount is
        converted again at each renewal and can differ.
      </p>
      <p>
        You can cancel at any time on the billing page of the app. The plan then runs to the end of
        the period you paid for and does not renew.
      </p>
      <p>
        If you are a consumer in Germany, once the first year is over you can cancel a yearly plan
        at any time with one month's notice, and I refund the part of the year after the
        cancellation takes effect.
      </p>

      <h2 id="lifetime">The lifetime plan</h2>
      <p>
        You can pay once instead of subscribing. The lifetime plan costs $149, or $99 if you open
        the checkout by the end of 10 January 2027 (UTC). Both prices are in US dollars and include
        any VAT or sales tax.
      </p>
      <p>
        "Lifetime" means the lifetime of Pursekin's cloud, not yours. One household of up to 6
        members has the Household plan for as long as I run the cloud, with no renewal and nothing
        more to pay for it. The plan belongs to that household and stays with it if its owner
        changes.
      </p>
      <p>
        If I decide to close the cloud, I email you at least {CLOSING_NOTICE_DAYS}{" "}
        days before. The lifetime plan ends with it. You can export your data and import it into the
        self-hosted version, which is free. Members and the activity log do not move.
      </p>
      <p>
        If you already subscribe when you pay once, your subscription ends at the end of the current
        period and does not renew. If a subscription payment had already failed, Stripe may still
        try to collect it until then. What you paid for the subscription is not taken off the price.
      </p>
      <p>
        If you ask within 30 days of paying once, I refund that payment in full and the lifetime
        plan ends. A subscription that was set to end still ends, and you can subscribe again.
      </p>

      <h2 id="refunds">Money-back guarantee and refunds</h2>
      <p>
        If you ask within 30 days of your first subscription payment, monthly or yearly, or of
        paying once for the lifetime plan, I refund that payment in full, no questions asked.
      </p>
      <p>
        Forgot to cancel before a renewal? If you have not used Pursekin since the renewal, ask
        within 14 days of the charge and I refund it in full and cancel the plan. If you have used
        it since the renewal, which means you opened the app or wrote to the Pursekin bot on
        Telegram, ask within 5 days of the charge and I still refund it in full.
      </p>
      <p>
        Link, through which every plan is sold, may also refund a payment within 60 days of it, in
        some cases and by its own rules.
      </p>
      <p>
        Your rights under the consumer law of the country you live in come on top of these, and
        these terms never take them away.
      </p>

      <h2 id="stop-paying">When you stop paying</h2>
      <p>
        If you cancel a subscription or its payment fails, your household keeps its data. Everyone
        in it keeps the access they had, and the owner can export the data at any time. Nobody can
        add accounts, transactions, transfers, categories or repeating entries, invite members, set
        budget limits or raise a member's role until you pay again.
      </p>

      <h2 id="estimates">Converted totals are estimates</h2>
      <p>
        A total in your base currency is an estimate, made at a published reference rate for the
        date shown next to it. It can differ from what your bank charged. Each transaction keeps its
        original amount and currency, and a later rate never changes them.
      </p>

      <h2 id="household">Your household</h2>
      <p>
        The person who creates a household owns it and pays for it. The owner chooses who joins and
        what each member may change, and is responsible for inviting only people who agree to share
        the household's finances.
      </p>

      <h2 id="data">Your data</h2>
      <p>
        What you put in Pursekin stays yours: you can export it or delete it at any time. The{" "}
        <a href="/privacy">privacy page</a> says what is stored, who can see it and for how long.
      </p>

      <h2 id="not-allowed">What is not allowed</h2>
      <ul>
        <li>Breaking the law, or storing content that does.</li>
        <li>Sending spam, for example through invitations.</li>
        <li>Attacking the service or other people's accounts.</li>
        <li>Putting other people's financial data in Pursekin without their permission.</li>
      </ul>
      <p>
        I may suspend accounts that break these rules. Unless the law or an ongoing attack stops me,
        I tell you first and give you a chance to export your data.
      </p>

      <h2 id="availability">Availability and liability</h2>
      <p>
        I work to keep Pursekin running and your data backed up, but there is no promise that it is
        always up. Keep your own export of anything you cannot afford to lose.
      </p>
      <p>
        As far as the law allows, my liability to you is limited. The limit is what you paid in the
        last 12 months or, if you have the lifetime plan, the price you paid for it, whichever is
        higher. Nothing here limits liability that the law does not let me limit.
      </p>

      <h2 id="code">
        Self-hosting and the <span class="whitespace-nowrap">AGPL-3.0</span> licence
      </h2>
      <p>
        Pursekin's source is on <a href={REPOSITORY_URL}>GitHub</a> under the{" "}
        <span class="whitespace-nowrap">AGPL-3.0</span>{" "}
        licence. You may run it on your own server for free; that licence, not this page, governs
        what you may do with the code, and these terms apply only to the cloud.
      </p>

      <h2 id="law">Law and courts</h2>
      <p>
        These terms follow the law of Singapore, and disputes about them go to the courts of
        Singapore. If you are a consumer, you also keep the protection of the law of the country you
        live in, and you may take a dispute to its courts.
      </p>

      <h2 id="changes">Changes and questions</h2>
      <ul>
        {founding && (
          <li>
            11 January 2027: the founding price for the first {founding.places}{" "}
            households that subscribe at it.
          </li>
        )}
        <li>
          28 December 2026: the lifetime plan, paid once, and what "lifetime" means.
        </li>
        <li>
          27 December 2026: the price includes any VAT or sales tax and checkout may offer your
          currency, the subscription is sold through Stripe's Link, which may also refund a payment,
          and "When you stop paying" now lists what a household can and cannot do.
        </li>
        <li>6 November 2026: the first version, for Pursekin's cloud.</li>
      </ul>
      <p>
        When these terms change, the new text appears here with its date, and a paying household
        gets an email before a change that affects it takes effect. The full history is{" "}
        <a href={`${REPOSITORY_URL}/commits/main/apps/mpa/routes/%5B%5Blang%5D%5D/terms.tsx`}>
          on GitHub
        </a>. Questions and refund requests go to me at{" "}
        <a href="mailto:hi@pursekin.com">hi@pursekin.com</a>.
      </p>
    </LegalPage>
  )
})

# Pursekin: what we are building

Who Pursekin is for, what its first version does and the decisions behind it. A feature not listed
here needs the owner's yes first. The issues in the "MVP" milestone build this.

## Who it is for

Pursekin is the money tracker for families whose life runs in more than one currency: every
account keeps its own currency, you see one honest total, and everyone in the household sees the
same numbers live, on the cloud or on your own server.

- **The money keeper**: an expat, a remote worker or an immigrant with income, rent and savings
  in different currencies. Today they keep a spreadsheet.
- **The partner**: adds a coffee in five seconds and checks what is left this month. If the
  partner stops logging, the household stops paying, so every screen is judged by them.
- **The self-hoster**: runs it at home for free, and brings the paying people.
- **Individuals and small businesses** are welcome too: one person pays the same plan, and a
  freelancer or a small team tracks shared spending in several currencies. Pages for businesses
  say plainly that Pursekin is not double-entry accounting.

The first version does not do automatic bank feeds, splitting bills with friends or double-entry
bookkeeping. Each group picks its budgeting method, envelopes or monthly limits
(https://github.com/spy4x/pursekin/issues/117), and a basic investments view, investment accounts
with positions, is in (https://github.com/spy4x/pursekin/issues/118).

## The first version

- Households with roles, from Seed: everyone sees every change live, also offline.
- Accounts in any currency, crypto included, with a derived balance.
- Income, expenses and transfers, cross-currency transfers included, with the original amount
  kept next to the converted one.
- Categories with one level of parents, and monthly budgets that roll up to the parent.
- One entry split across several categories, so a bill matches the bank statement.
- Tags on entries, and a filter of the entries by tag.
- Savings goals: a target, what is saved so far and an optional date, per household.
- The month view: income, expenses and what is left, in the household's base currency.
- Bank statement import: CSV in any bank's layout, OFX, QIF, CAMT.053 and MT940, with AI
  help for a layout Pursekin has not seen.
- Investment accounts with positions: what you hold, its value and the date of its price.
- Recurring transactions, and the Telegram bot for quick entry and balances.
- A personal API token that reads accounts, categories, entries and transfers and creates entries,
  transfers and repeating entries ([token API](../token-api.md)).
- MCP tools for an AI assistant with a personal API token: list accounts, categories, entries and
  transfers, and add an expense, an income or a transfer ([Connect an AI assistant](../mcp.md)).
- Android and iOS apps, built and with their store listings prepared.
- CSV export of everything, billing, the admin panel and the public website in nine languages.

Later, not in the first version: bank sync, debts, receipts, net worth over time,
natural-language entry, month sums through MCP and connecting an assistant by approval
(https://github.com/spy4x/pursekin/issues/503).

## Money rules

- Accounts and categories, not double-entry: an account holds money, a category says why it
  moved, and a transfer is one record with two sides.
- A refund is income in an expense category, and it lowers that category's spending.
- Amounts are integers in each currency's smallest unit, with at most 8 decimals.
- Rates: free ECB rates and, for the currencies the ECB lacks, Frankfurter's free blend of official
  sources for everyone, a manual rate on any transaction, and in the cloud one paid provider for
  what neither has.

## Price

- **Self-hosted**: free, AGPL-3.0.
- **Cloud**: $4 a month or $40 a year (US dollars) per group (a household, a person or a small
  team), up to 6 members. Inviting a partner never costs more. Or one payment for the lifetime
  plan: $149, $99 until the end of 10 January 2027 (UTC). It gives one group the same plan for as
  long as the cloud runs; the terms say what "lifetime" means.
- **No trial.** A person tries Pursekin in the public demo, with sample data and no account, then
  pays from sign-up, with a 30-day money-back guarantee. With no users yet, the first thing to
  learn is whether people pay; a trial delays that answer and costs code (a trial clock, expiry
  emails, abuse rules) that the demo and the guarantee make unnecessary. A household that stops
  paying keeps read access and its export.
- **Launch offers.** Family get the paid plan free, as a gift: an admin grant with a reason
  and an optional end date, logged (https://github.com/spy4x/seed/issues/721). Friends get a
  year free as founding testers, in exchange for feedback, then the founding price. The first
  100 paying groups get the founding price, $3 a month or $30 a year, kept while they stay
  subscribed and shown with a real count and no timer. The lifetime plan's New Year price ends on
  its stated day and is not extended. Show the standard price struck through beside each offer.
  State when it applies. No countdowns, fake deadlines or fake scarcity.
- **How the founding price shows.** It is built and off: the Household plan has no `founding` rate
  yet, so no page names it. It goes on sale on 11 January 2027 (UTC), right after the lifetime
  plan's launch price ends. Once it is on and a place is left, the website's home page and
  `/pricing` show $3 a month and $30 a year with the regular prices struck through, the places left,
  and that the price is kept only on the same billing period; `/pricing` also answers "What is the
  founding price?". Titles, descriptions and structured data keep the regular prices, because search
  engines store them. With no place left, or when the count cannot be read, those pages show the
  regular prices and nothing about the offer. The terms name the founding price for as long as the
  plan has the rate, sold out or not. The other pages always name the regular price. The
  subscription is the highlighted card whenever the lifetime price has no end date.
- **Referral.** A free month for both groups. The friend's month comes after their first
  payment; the referrer's once that payment has cleared the 30-day refund window. Credit, never
  cash, with no yearly cap. Built once in Seed (https://github.com/spy4x/seed/issues/741).
- **VAT.** The price includes it. Stripe Managed Payments makes Link, a Stripe company, the
  merchant of record, which collects and files VAT and sales tax in the countries it covers
  (https://github.com/spy4x/pursekin/issues/116), so NeatSoft registers for none itself. Each
  Stripe price, the lifetime plan's two included, must have its tax behaviour set to inclusive, or
  Link adds the tax on top.

### Turn the founding price on

1. In Stripe, in live mode, add two recurring prices in US dollars to the existing Household
   product: $3.00 a month and $30.00 a year, both with tax behaviour **inclusive**. Leave them out
   of the customer portal.
2. In `infra/envs/.env.prod.age`, set `STRIPE_PRICE_PRO_FOUNDING` to the monthly price's id and
   `STRIPE_PRICE_PRO_FOUNDING_YEARLY` to the yearly one's.
3. In `libs/domain/billing/plans.ts`, add this line to the Household plan:
   `founding: { places: 100, amount: 300, yearlyAmount: 3000 },`
4. If it does not go on sale on 11 January 2027, put the real day in `FOUNDING_SINCE` and in the
   "Changes and questions" list, both in `apps/mpa/routes/[[lang]]/terms.tsx`.
5. Put steps 2 to 4 in one pull request: the API refuses to start when the plan has the rate without
   its two settings, or the settings without the rate.
6. Merge, then deploy production. Check the prices and the places left on `/pricing`, and the
   founding price in the terms.

**To stop early**, lower `places` to the number of places taken plus the number held by open
checkouts, then merge and deploy. Never go below it: the terms promise the price to that many
households. Keep the `founding` line and both settings while anyone pays the founding price, or
their subscription maps to no plan and the terms lose their promise.

## Where it runs

pursekin.com, with the app and the admin panel on subdomains, with NeatSoft PTE LTD as the data
controller. It runs on the owner's own server, which also runs Seed's live demo, and reuses that
server's Traefik and shared monitoring. Production has run in Vietnam since 2026-11-30, and all its
backups have been there since 2026-12-02; before that, production was in Singapore and its backups
in Singapore and Vietnam. Once 10 households pay, Pursekin moves to a Hetzner
dedicated server in the EU with encrypted disks, and its backups to Hetzner's object storage
(https://github.com/spy4x/pursekin/issues/140). The public demo is a separate deployment with its
own database. The new Pursekin starts with an empty database: nothing moves from the old one.

## The owner's decisions

On 2026-11-03 and 2026-11-04, in chat. The quotes are the options the owner chose, with the
description the option carried, or the owner's words.

| Decision | Owner's words |
| --- | --- |
| Price per household, up to 6 members (in euros at first; the next row set it in dollars), read access and export after a household stops paying | "€4 per household": "€4 a month or €40 a year for up to 6 members, a 30-day trial with no card, then read-only with export." (the trial was replaced by the next row) |
| No trial: demo, money-back guarantee, pay from sign-up (the owner asked the lead to choose) | "I want you to evaluate this advice and pick what makes more sense for this new business" |
| Domain pursekin.com (financy.dev until 2026-12-01, which now redirects) | "Buy pursekin.com" (2026-12-01) |
| All nine languages | "All nine, like Seed" |
| No data from the old Financy | "No, start clean" |
| Telegram bot, recurring transactions and crypto in the first version | "Core only (Recommended),Telegram bot,Recurring transactions,Crypto holdings" |
| Bank statement import, with AI help, in the first version | "They require Bank export import (csv? Pdf? Each bank export  is different format (even csv), so we might utilize AI to analyze how to parse it better for our parsing library). Please add that module too." |
| At most 8 decimals | "Up to 8 decimals" |
| ECB rates through Frankfurter, plus a paid fallback | "ECB free + paid fallback": "Free ECB rates (via Frankfurter) for everyone, a manual rate on any transaction, and one paid provider in the cloud for the currencies ECB lacks" |
| Accounts and categories, not double-entry | "Accounts + categories" |
| One level of parent categories | "One level of parents" |
| A refund lowers its category | "Lowers the category" |
| $4 a month or $40 a year, in US dollars | "$4/mo and $40/y for a household - sounds good." |
| Live Stripe from the first deploy | "`live Stripe from the start.` yes!" |
| Demo, self-hosting and the guarantee replace the trial | "I like this." |
| AI providers: any OpenAI-compatible one, at least the three most used; DeepSeek allowed | "Can. We need to support OpenAI API-compatible providers, at least top 3 most popular. I'm ok with deepSeek [...]" |
| hi@pursekin.com on the owner's existing mail server, which the lead found possible and light | "If it's technically possible to have hi@financy.dev there and it makes sense - I would love to reuse existing server [...]" |
| The first deploy ran on the home server that also runs Seed's live demo, and reused its Traefik and shared monitoring; the decision of 2026-11-06 below sets the move to Pursekin's own server | "yes, we can use my [...] home server for now (same as for Seed) and something from cloud's server." |
| Family free as a gift, friends a free year as founding testers, a founding price of $3 or $30 for the first 100 kept while subscribed, no fake scarcity (2026-11-04; its "no lifetime deals" was replaced on 2026-12-27) | "I like and agree with what you wrote in Family, friends and launch offers - let's keep those decisions as strategy." |
| A lifetime plan paid once, with a New Year price, sold through Stripe Managed Payments (2026-12-27) | "make a decision about lifetime subscription price and add it to the app. [...] And I want to do some Christmas/New Year sales, so count that in. If managed payments from Stripe are good and cheap, then yeah, sure, let's go." |
| Referral not held back until 30 households; the lead sets its priority and milestone (2026-11-04) | "`It should be built after launch, once about 30 households are past the 30-day guarantee.` Just set correct priority and milestone. No need to limit." |
| Stripe Tax for EU and UK VAT (2026-11-04) | "`Stripe Tax at about $0.02 per $4 charge.` sounds fair, i pick this." |
| Individuals, households and small businesses, with a plain note that it is not double-entry (2026-11-04) | "We don't have to only focus marketing on households. Individuals are welcomed too! And small businesses (just note that it's not double entry)." |
| Each group picks its budgeting method (2026-11-04) | "I want to support multiple different systems, so user could pick per group. Makes sense?" |
| Home server in Singapore first; a Hetzner dedicated server at 10 paying customers; backups only in Singapore and Vietnam until then (2026-11-06; since 2026-12-02 the server and all backups are in Vietnam, see "Where it runs") | "We run at home server in SG for now, we move to Hetzner's Dedicated server as soon as we get first 10 paying customers." and "Can limit to Singapore, and Vietnam atm, and only Hetzner's S3-solution after deploy to there." |
| No EU representative until EU customers cover its cost (2026-11-06; 10 households, https://github.com/spy4x/pursekin/issues/141) | "we'll have a EU representative once we have 50 clients from EU (or how many clients would cover the costs?)" |
| Statement AI: DeepSeek in the cloud, or the household's own key and provider address, or a local model (2026-11-06) | "DeepSeek or BYOK (and provider base url with it) or local AI - your choice." |
| A renewal refund: 14 days if the app was not used since, 5 days if it was (2026-11-06) | "If less than 14 days passed from the renewal and you did not use the app - full refund, no worries. If you used the app - 5 days." |
| The terms follow Singapore law and courts (2026-11-06) | "singapore" |
| Splitting one entry across several categories (2026-12-17, run dashboard, https://github.com/spy4x/pursekin/issues/113) | "yes, now" |

## The lead's picks

Not the owner's decisions: defaults the lead took on 2026-11-03 and 2026-11-04, which the owner
can change.

- NeatSoft PTE LTD as the data controller, since it contracts and invoices for the owner. Where
  Pursekin runs is the owner's decision of 2026-11-06: the owner's own server first (now in
  Vietnam), then a Hetzner dedicated server in the EU once 10 households pay
  (https://github.com/spy4x/pursekin/issues/140).
- Every sum and conversion throws instead of rounding when it passes JavaScript's safe-integer
  range; a balance past it is shown as too large, never rounded. Each coin gets only the decimals
  its price needs, so a real holding fits in 8 decimals without bigint (the owner asked whether 8
  decimals is enough: "Whatever makes more sense.").
- The statement formats of the first version: CSV and the four standard formats banks export
  (OFX, QIF, CAMT.053 and MT940).
- No trial, as the decisions table says: the owner asked the lead to choose.
- Referral without limits (2026-11-04): no yearly cap, any group may share a link, and founding
  testers and family earn credit like everyone else. The owner asked why each limit was there
  ("Why limit?"); none protects anything, because every reward needs a real friend's payment
  that cleared the 30-day refund window. Paying with the same card as the referrer earns no
  reward, which stops a person referring their own second account.

# Exchange rates

> Also on the website: [pursekin.com/docs/exchange-rates](https://pursekin.com/docs/exchange-rates).

A household keeps one main currency. Its totals convert every other currency into it with the
rate of the day the money moved. This guide is for the person who runs a Pursekin server: where
rates come from, what it costs, and what to check when a rate is missing.

## Where rates come from

More than 150 currencies have a daily rate, with no key.

- **The ECB, first.** The worker's `rates.fetch` job runs at 16:00 UTC, after the European Central
  Bank publishes, and stores its reference rates for about 30 currencies through
  [Frankfurter](https://frankfurter.dev). A currency the ECB publishes takes the ECB's rate.
- **Frankfurter's blend for the rest.** The same job then asks Frankfurter once more, for every
  currency the ECB's answer lacks (the Vietnamese dong, the UAE dirham, the Ukrainian hryvnia):
  its rates blended from all the official sources it reads, stored under the source `frankfurter`.
  A few codes, such as fund units, have no rate from either. A server that already held only ECB
  rates gets the blend for its past days too: the job opens a backfill request for them.
  `RATES_FRANKFURTER_URL` points both calls at a self-hosted Frankfurter instead of the public one;
  one that reads only the ECB answers the second with nothing.
- **An optional fallback, only if you turn it on.** With `RATES_FALLBACK_KEY` set, the same job
  asks [exchangerate-api.com](https://www.exchangerate-api.com) once a day for the main currencies
  households use that neither free source has. A free account is enough: the job asks only for the
  current rates, never for history. A rate keeps the provider's own date, which may be before
  today, and one dated after today is refused. `RATES_FALLBACK_MONTHLY_CAP` is required with the
  key: the most calls in one calendar month. One call a day means 31 covers a month. Each call is
  counted before it is made, and at the cap no call is made until the next month. A failed fallback
  call is not retried. Its rates stay on the server:
  the provider's terms forbid serving them, so the app's household settings carry ECB and
  blended rates and coin prices, never a fallback rate. The blend may be served: Frankfurter allows
  commercial use and says a provider's terms do not carry over to its blends.

Every rate is stored once per pair, day and source, and never changed. A rate that is not a plain
decimal above zero is refused and logged by its pair, day and source.

## Coin prices

A crypto account holds a listed coin (`COINS` in `libs/domain/money/+lib.ts`). With
`RATES_COINGECKO_KEY` set, the same `rates.fetch` job first asks
[CoinGecko](https://www.coingecko.com) for today's price in euros of each listed coin an account
holds (a deleted account or group does not count, an archived account does). `RATES_COINGECKO_PLAN`
is `demo` (the default) or `pro`. Without a key, the admin's Exchange rates page says coin prices
are off; the API gets only `RATES_KEYS_SET`, set by compose, which names the keys that are set,
never a key.

- **Only today's price is kept.** `coin_prices` holds one row per coin, replaced each day, never a
  history. A coin no account holds loses its row. CoinGecko's terms ask for stored prices to be
  refreshed within 24 hours and deleted when access ends: **removing the key deletes every stored
  price at the next run.** The coin step runs before the ECB step, so an ECB outage never skips
  that deletion.
- **One call per coin, counted.** Each call is counted before it is made, under a cap of 10,000 a
  calendar month, the Demo plan's limit. A coin priced today already is not asked again, so a rerun
  makes no call.
- **Failures never stop the rates.** A failed call, a missing or refused price is logged by source
  and error code, never a URL or the key, and not retried; the ECB step runs after it either way.
- **Where prices go.** `household.settings` sends each price with its date to the app. No API
  token may send that query, so prices never leave through the token API. Wherever a price is
  shown, CoinGecko is credited: "Data provided by CoinGecko".
- **The household total values coins at today's price.** `account.total` converts a crypto
  account's balance at its coin's stored euro price; for a main currency other than the euro, it
  crosses that price with the euro's latest rate to the main currency (the ECB's, else the
  blend's, else the fallback's). The total then reads
  "about" and names the oldest price date (`coinPriceDate`) with CoinGecko's credit line. A coin
  with no stored price, or no euro rate to the main currency, is left out and named in `leftOut`,
  never counted as 0.
- **Prices never enter history.** Only the total reads coin prices. The rate lookup that
  entries and transfers store amounts from stays fiat-only, so an entry or transfer between a coin
  and another currency needs both amounts stated: today's price is never written into a stored
  amount.

## Security prices

An investment account holds positions: a ticker, on an exchange or none. With
`RATES_TWELVEDATA_KEY` set, the same `rates.fetch` job, after the coin step and before the ECB
step, asks [Twelve Data](https://twelvedata.com) for the last close of each ticker and exchange a
live position holds (a deleted position, account or group does not count, an archived account
does). `security_prices` keeps one row per holding, the latest close only, with its currency and
trading day; a late answer never moves a price back to an earlier day. A position's value is its
quantity at that price, in the price's currency, with the price's date; no stored price says so,
never 0. `position.list` sends the stored price of each holding the account's live positions name,
and no other, so the account's page shows the value and "Price of <date>"; a date before the last
trading day (the latest Monday to Friday before today, UTC, with no holiday calendar) adds "Older
price". The device keeps the prices with the list, so a value still shows offline with its date.
The admin accounts page counts positions with a stored price and without.

- **At most one call per holding a day, eight a run.** A holding asked today (UTC), answered or
  not, is not asked again, so a rerun makes no call. The rest are asked the oldest attempt first,
  eight a run at most: the free key allows eight calls a minute, and the job cannot wait out the
  minute. A server with more holdings prices them over several days, and holdings that always fail
  take their turn like the others instead of every call. Each call is counted before it is made,
  under a cap of 24,000 a calendar month, the free key's 800 a day for 30 days.
- **A failure keeps the last price.** A failed call is logged by source and error code, never a URL
  or the key, and not retried that day; the stored price and its date stay. A rate limit, a used-up
  quota or a refused key stops the run; any other failure, such as an exchange the plan does not
  cover, skips only its holding.
- **Removing the key** stops the calls and keeps the stored prices.
- **The admin sees the job's state.** The Exchange rates page has a security prices card: when the
  job last asked Twelve Data, the newest close stored, the calls this month against the cap, and
  the holdings whose last call failed, the 20 newest with the count of the rest. `failed_at` of
  `security_prices` is a holding's last failed call; its last call failed while `failed_at` is not
  before `attempted_at`. Only holdings a live position names count. Without a key the card says
  security prices are off; the API gets only `RATES_KEYS_SET`, as for coin prices, never the key.

## How a rate is chosen

- **The day's rate, else the latest earlier one.** A Saturday uses Friday's ECB rate, and the
  lookup returns Friday's date with it.
- **Any pair goes through the euro.** Rates are stored against the euro, so US dollars to yen is
  the yen's rate divided by the dollar's.
- **Each currency has its own leg.** A currency's leg is its latest rate on or before the date,
  from whichever source that is. When both legs are from one source, they are taken from the
  latest day that source has both, so dollars to yen is one ECB day. When the sources differ
  (dong to dollars: the blend and the ECB), each keeps its own latest rate, the answer is dated the
  older of the two and names both sources. So a pair converts through the euro at the same rates
  as each currency's own total.
- **The ECB first.** On a day more than one source has a rate, the ECB's is used, then the
  blend's, then the fallback's.
- **No rate is said, never guessed.** Before the oldest stored rate, or for a currency with no
  rate at all, the lookup answers "no rate" with the date asked; no total uses 0 or 1.

## How entries and the ledger use rates

- **An entry stores its account amount once.** An entry in another currency than its account's
  gets its account amount from the rate of its own date and is marked converted. A person who
  types both amounts sets a manual rate, and the entry is not marked. An edit that keeps the
  account, amount, currency and date keeps the stored account amount, so a later rate never
  rewrites history. Clearing a manual account amount (`null` on an update) drops it and converts
  again at the entry's date. No rate for the date refuses the entry with `NO_RATE`.
- **A transfer stores its received amount once, the same way.** Between two accounts in one
  currency the received amount is the sent amount. Across currencies the person states both, or
  the server fills the received amount at the rate of the transfer's date and marks it converted.
  An edit recomputes it when the sent amount, the date or an account changes and the edit does not
  state it, or when the edit clears a manual received amount (`null` on an update). No rate
  refuses the transfer with `NO_RATE`.
- **A balance needs no rate.** It is the starting balance plus the account amounts of the live
  entries, minus the live transfers' sent amounts out of the account and plus their received
  amounts into it, dated on or before the day asked, all in the account's currency.
- **The ledger converts each entry at its own date's rate.** An entry in the household's main
  currency counts its own amount; any other counts its account amount, converted into the main
  currency at the entry's date. A currency with no rate is left out of the totals and named in
  `leftOut`. Transfers are not in the ledger: moving money between the household's accounts is
  neither income nor spending.

## Rates before the first day

A server stores rates from the day it first ran. Statement imports, app history imports, household
imports, changing a household's main currency when it has live entries, and `NO_RATE` refusals on
creating or updating an entry or transfer ask for the missing days (`tryRequestBackfillBefore` /
`requestBackfillBefore`). Failure to queue a request never undoes an import or currency change, and
never masks a `NO_RATE` error. Requests that overlap become one, and nothing before 1999-01-04, the
ECB's first day, is asked for. The requests wait in `rate_backfill_requests`.

The worker's `rates.backfill` job (**Past exchange rates** in Jobs) runs every hour at minute 41.
It takes the open requests oldest first and asks Frankfurter for each one's ECB rates over the
range, then for the blend of the currencies the ECB lacks (a long range takes several calls). It
stores them, skipping any rate stored already, and deletes the request in the same transaction. A
failed request is logged and stays open while the remaining requests are still tried; the job
throws the first error afterwards so the worker retries it. The fallback is never asked for past
days, so a backfill costs nothing.

The daily `rates.fetch` job also fills missed days after worker downtime by asking for the range
from the day after the latest stored ECB date through today when that gap is more than one day.
It also opens a request for the stored days of ECB rates that have no blended rate on them or in
the week before: what a server that held only the ECB's rates needs.

## Checking it

`GET /api/admin/rates` returns the latest fetch of each source, the rates per day, the
fallback's calls this month against its cap, and the coin prices: each stored price with its day
and fetch time, the coins accounts hold with no price, and CoinGecko's calls this month. The admin
panel's **Exchange rates** screen shows them: a price under 1 euro with 4 significant digits, a
price from an earlier day marked "Not updated today", and CoinGecko's credit as a link to
coingecko.com. The **Jobs** page shows each run of `rates.fetch`
and `rates.backfill`; a failed ECB or blend call is retried there, a failed coin call is not.

The **System** page shows which rate and price sources and which AI features are set up. It calls
no provider.

Settings: [settings.md](../settings.md), "Exchange rates".

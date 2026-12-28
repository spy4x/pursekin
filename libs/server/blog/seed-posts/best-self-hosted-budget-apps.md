---
slug: best-self-hosted-budget-apps
language: en
title: "Best self-hosted budget apps, compared by someone who built one"
seoTitle: "Best self-hosted budget apps compared, Dec 2026"
description: "Five self-hosted finance trackers and budget apps compared: what each does best, what it lacks and who should pick it. Checked on 27 December 2026."
tldr:
  - "Budgeting alone in one currency: Actual Budget. It is the easiest to start, because it runs on your computer without a server."
  - "Rules and long-term records: Firefly III. Bank connections and investments: Sure. A light expense log on a Raspberry Pi: ezBookkeeping, which has no budgets."
  - "Sharing with a partner narrows the list fast. Sure and Pursekin give each of you a login to the same money without extra software."
  - "Pursekin, which I make, suits a household with several currencies. It has no bank sync, and it is the most work to install."
topic: Questions
intro: "Five budget apps you can run at home, checked on the same day: what each does best, what it lacks and who should pick it. One of them is mine, and for many people it is the wrong pick."
cover: covers/best-self-hosted-budget-apps.svg
coverAlt: "A contest of money boxes on a long table. One of the contestants, a purse, sits in the judge's chair with a gavel, and its own podium stands empty."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:07:11Z
newsletter: false
devto: false
---

The best self-hosted budget app for most people is Actual Budget: it is mature, free, and runs on
your own computer before you own any server. Pick Firefly III if you want rules and a strict record
of every transaction, Sure if you want your banks and investments connected, and ezBookkeeping if
you want a light expense log on small hardware. Pick Pursekin if two or more of you share money in
several currencies.

I make Pursekin and sell a hosted version of it, so I am not neutral. I also did not install the
other four for this post. What I say about them comes from their own docs and code, read on 27
December 2026, and every fact links to its source. If you run one of them and I got it wrong,
[open an issue](https://github.com/spy4x/pursekin/issues) and I will fix it.

## The five, side by side

| Compared                   | [Actual Budget][actual]            | [Firefly III][ff]                           | [Sure][sure]                       | [ezBookkeeping][ez]                   | [Pursekin][pk]                                      |
| -------------------------- | ---------------------------------- | ------------------------------------------- | ---------------------------------- | ------------------------------------- | --------------------------------------------------- |
| **Best at**                | Envelope budgeting                 | Rules and detailed records                  | Bank connections, investments      | Fast expense logging                  | A household in several currencies                   |
| **Budgets**                | Envelopes                          | [Yes][ff]                                   | [Yes][s-guide]                     | [None][ez-comp]                       | Envelopes or monthly limits                         |
| **Easiest install**        | Desktop app, no server             | Docker Compose                              | Docker Compose                     | One Docker command                    | [Your own server, domain and mail](/docs/self-host) |
| **Automatic bank sync**    | [Yes, with your own keys][a-bank]  | [Through a second app][ff-prov]             | [Yes, many providers][s-guide]     | [None listed][ez-feat]                | No                                                  |
| **Bank files it reads**    | [CSV, QIF, OFX, QFX, CAMT][a-imp]  | [CSV, CAMT.053][ff-file]                    | [CSV, QIF, PDF with AI][s-imp]     | [CSV, OFX, QIF, MT940, more][ez-feat] | CSV, OFX, QFX, QIF, CAMT.053, MT940                 |
| **More than one currency** | [Not yet][a-cur]                   | [Yes, conversion is off at first][ff-rates] | [Yes][s-arch]                      | [Yes][ez-rates]                       | [Yes](/features/multi-currency)                     |
| **Partner's own login**    | [With an OpenID provider][a-multi] | [Not to the same books][ff-faq]             | [Yes][s-arch]                      | [Not to the same books][ez-share]     | [Yes](/features/households)                         |
| **On a phone**             | [Web app, works offline][a-inst]   | [Web, plus others' apps][ff-apps]           | [Web, plus a basic app][s-clients] | [Web app made for phones][ez-readme]  | Web app, works offline                              |
| **Licence**                | MIT                                | AGPL-3.0                                    | AGPL-3.0                           | MIT                                   | AGPL-3.0                                            |
| **Latest stable release**  | [v26.12.0, 1 Dec 2026][a-rel]      | [v6.7.24, 25 Dec 2026][ff-rel]              | [v2026.12.9, 10 Dec 2026][s-rel]   | [v2.2.0, 21 Nov 2026][ez-rel]         | [v0.3.0, 20 Dec 2026][pk-tags]                      |

Only choosing between three of them? See
[Firefly III vs Actual Budget vs Sure](/alternatives/firefly-iii-vs-actual-budget-vs-sure).

All five had a stable release in the last six weeks. If an older list sends you to Maybe Finance, skip it: [that repository is archived][maybe], and Sure is the community fork
that carries it on. The longer story is on the page about
[Maybe Finance alternatives](/alternatives/maybe-finance-alternative).

## Is Actual Budget the best place to start?

Yes, if you budget in one currency. Actual does envelope budgeting: you give every bit of income a
job before you spend it. Its [desktop apps][actual] for Windows, Mac and Linux need no server at
all, so you can find out whether you like budgeting before you find out whether you like Docker.

When you want it on two devices, you add the [sync server][a-docker], one container with one folder
to back up. The data still lives on each device, so it works offline, and you can turn on
[end-to-end encryption][a-sync], which means your own server cannot read your budget.

What it lacks is currencies. The docs say [plainly that several are not supported][a-cur] and offer
an experimental workaround. I worked through
[what that workaround does to a month in two currencies](/blog/does-ynab-support-multiple-currencies).
A second person with their own login needs
[an OpenID provider][a-multi], which is one more service to run. Bank sync exists for Europe, North
America, Brazil and New Zealand, but [you bring your own provider account][a-bank], and it runs only
while Actual is open.

The project ships a release every month. If you have one currency and no wish to look after a
server, you can stop reading here and install it. I will only sulk a little.

## Who is Firefly III for?

People who enjoy a well-kept record. Firefly III has [rules that sort your transactions][ff],
recurring entries, budgets, piggy banks, reports and an API for everything else. It
borrows from double-entry bookkeeping, and [its FAQ][ff-faq] cheerfully admits that an accountant
would find things missing.

The gap that decides it for couples is sharing. You can add users, but
[each set of books belongs to one of them][ff-faq], and the FAQ's advice for a partner is to share
your username and password. The author says he is working on it.

Three smaller things to know before you start:

- **Import is a second app.** The [Data Importer][ff-imp] is installed and updated separately. It
  reads CSV and CAMT.053 files, and connects to banks through
  [Enable Banking, SimpleFIN and others][ff-prov].
- **Currency conversion starts switched off**, and so does downloading rates. With both on and its
  daily cron job running, it
  [downloads new rates about once a week and no past ones][ff-rates]. A pair with no rate is
  converted at 1, so check a total that looks too good.
- **There is no official phone app.** The docs list [apps by other people][ff-apps], such as
  Waterfly III for Android.

You install it with [a Compose file, two settings files and two random keys][ff-docker]. It is one
developer's [side project][ff], and the latest version came out on Christmas Day, so I will not hear a
word about his commitment.

## What does Sure do that the others don't?

It shows everything you own in one place. Sure has [account types][s-guide] for investments, crypto,
property and vehicles next to the everyday ones, and its guide lists more bank connections than any
other app here: Plaid for the US and EU, SimpleFIN, Enable Banking, and single providers for the UK,
Ukraine, the Czech Republic, Australia and New Zealand. Some are marked beta or alpha.

It also handles a family properly. [Each person has a login and a role][s-arch], accounts can be
shared or kept private, and reports convert to the family's currency at the rate of the day. An
[AI assistant][s-ai] is there if you connect a provider to it, and you can leave it out.

The price of all this is weight and speed of change. Setup is
[Docker Compose with an environment file][s-docker], and the project's own server guide
[recommends 4 GB of memory][s-hetzner]. Five builds came out in December, two of them stable, and
[the onboarding guide][s-guide] says the app is evolving quickly. Keep the `stable` image tag: here,
`latest` [means the newest alpha][s-docker]. The [phone app][s-clients] shows balances and little
else for now, so on a phone you will mostly use the website.

## Why would you pick ezBookkeeping, a budget app without budgets?

Because you may only want to write down what you spend, and ezBookkeeping makes that quick. It has
[a separate interface for phones][ez-readme], reads receipts from a photo if you connect an AI
model, and draws [nearly every kind of chart there is][ez-feat], the Nightingale rose included. It
converts currencies with [rates from central banks][ez-rates] or your own, and it imports almost any
file, including a Firefly III export.

It is tiny, too. The FAQ says a single user typically needs [about 40 MiB of memory][ez-faq]. In the
author's own test in January, on a Raspberry Pi 4, it was ready
[1.4 seconds after its first start, against 44 for Firefly III][ez-comp]. That is his benchmark on
older versions, but the gap is hard to miss.

![A server the size of a coffee mug, built like a tiny house: an open notebook lies on the table inside, and the picture frame on its wall, where the budget should hang, is empty.](/shots/blog-self-hosted-tiny-house.svg)

Now the gaps. There are [no budgets at all][ez-comp], and I found none in
[today's feature list][ez-feat] either. The same goes for splitting one receipt across two
categories. Sharing is missing too. If it ever comes, the author says,
[each account will still belong to one user][ez-share], with no totals across two people.

One `docker run` command starts it. For real use, give it a volume, or your records vanish with the
container. The docs also [recommend MySQL or PostgreSQL][ez-docker] and call the default SQLite
database a choice for testing.

## Where does Pursekin fit?

It is for a household whose money sits in more than one currency. Each of you signs in with your own
login and role, and sees the other's entries appear live. Accounts can be in any currency, crypto
included. You get one total in your main currency, and if a rate is missing, Pursekin names that
currency next to the total. You can budget with envelopes or with monthly limits.

It installs on a phone from the browser, and you can add transactions with no network. It also
imports your history from Firefly III and Actual Budget.

Now the part a brochure would skip:

- No automatic bank sync. You download a file from your bank and import it, and a PDF will not do.
- No apps in the App Store or Google Play yet.
- Investments show what you hold and its value today, without gains.
- The smallest project here, and a new one: version 0.3.0, rebuilt from scratch since November 2026,
  with one maintainer and 7 stars on GitHub, against 31,073 for Actual.

It is also the most work to install. You need an Ubuntu server, a domain, a mail account that can
send sign-in codes, and your own computer to deploy from. A fresh install took 15 minutes on a
rented server with 4 GB of memory, and that is with everything ready.
[The self-hosting guide](/docs/self-host) has every step, so read the list of what you need before
you rent anything.

## Which one should you run?

![Five small doors in a row, two of them with two keyholes. In front lie one big key on a pile of coins and two pairs of slippers waiting for it.](/shots/blog-self-hosted-two-keyholes.svg)

Start from the thing you cannot live without:

- **You have no server and want none:** Actual Budget, on your computer.
- **You want your bank connected:** Sure, or Actual Budget if one of its providers covers your bank.
- **You want rules, reports and an API to script against:** Firefly III.
- **You track shares, property or a car next to your cash:** Sure.
- **You have a Raspberry Pi and only want to know where the money went:** ezBookkeeping.
- **You share money with a partner:** Sure or Pursekin. Take Sure for bank sync. Take Pursekin if
  you import files anyway and want to add entries with no signal.
- **You need invoices, tax reports or proper accounts for a company:** none of these. Use accounting
  software.

If all five look like too much, [ExpenseOwl][owl] is a simpler tracker that is also in active
development. It keeps each currency's total separate and never converts.

## What does it cost to run one?

The apps are free. On a computer that is already on all day, so is running them, apart from the
electricity and your Sunday.

If you would rather rent, [PikaPods][pika] runs the app for you. On 27 December 2026 its prices
started at $2.00 a month for Actual Budget, $2.65 for Firefly III and $2.95 for Sure. Your data then
sits on somebody else's server, which may be exactly what you were trying to avoid. The same goes
for [the Pursekin cloud I sell](/pricing), at $4 a month per household.

The real cost is being the family's IT department. Whichever app you choose, you now own its
updates, its backups and the question "is the money thing down again?" So test a restore before you
type in a year of groceries.

## Can you change your mind later?

Mostly, and that takes the pressure off. ezBookkeeping [reads Firefly III exports][ez-feat], Sure
[has an importer for Actual Budget][s-imp], and Pursekin reads both. Check the way out before the
way in. Pursekin's is a JSON file of the whole household, or a ZIP of CSV files. Whichever app you
pick, open its export once and see whether you can read it.

So export one month from your bank and load the same file into two of these. By the end of the
evening you will know which one you want, and what you really spend on coffee.

[actual]: https://github.com/actualbudget/actual
[a-inst]: https://actualbudget.org/docs/install/
[a-docker]: https://actualbudget.org/docs/install/docker
[a-sync]: https://actualbudget.org/docs/getting-started/sync
[a-cur]: https://actualbudget.org/docs/budgeting/multi-currency/
[a-multi]: https://actualbudget.org/docs/config/multi-user/
[a-bank]: https://actualbudget.org/docs/advanced/bank-sync/
[a-imp]: https://actualbudget.org/docs/transactions/importing/
[a-rel]: https://github.com/actualbudget/actual/releases/tag/v26.12.0
[ff]: https://github.com/firefly-iii/firefly-iii
[ff-faq]: https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md
[ff-rates]: https://github.com/firefly-iii/docs/blob/main/docs/docs/explanation/financial-concepts/exchange-rates.md
[ff-imp]: https://github.com/firefly-iii/docs/blob/main/docs/docs/explanation/data-importer/introduction.md
[ff-prov]: https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md
[ff-file]: https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/file.md
[ff-apps]: https://github.com/firefly-iii/docs/blob/main/docs/docs/references/firefly-iii/third-parties/apps.md
[ff-docker]: https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md
[ff-rel]: https://github.com/firefly-iii/firefly-iii/releases/tag/v6.7.24
[sure]: https://github.com/we-promise/sure
[s-guide]: https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md
[s-arch]: https://github.com/we-promise/sure/blob/main/docs/llm-guides/architecture.md
[s-imp]: https://github.com/we-promise/sure/blob/main/app/models/import.rb
[s-ai]: https://github.com/we-promise/sure/blob/main/docs/hosting/ai.md
[s-docker]: https://github.com/we-promise/sure/blob/main/docs/hosting/docker.md
[s-hetzner]: https://github.com/we-promise/sure/blob/main/docs/hosting/hetzner.md
[s-clients]: https://github.com/we-promise/sure/blob/main/docs/clients.md
[s-rel]: https://github.com/we-promise/sure/releases/tag/v2026.12.9
[maybe]: https://github.com/maybe-finance/maybe
[ez]: https://github.com/mayswind/ezbookkeeping
[ez-readme]: https://github.com/mayswind/ezbookkeeping#readme
[ez-feat]: https://ezbookkeeping.mayswind.net/features/
[ez-rates]: https://ezbookkeeping.mayswind.net/exchange_rates/
[ez-share]: https://github.com/mayswind/ezbookkeeping/issues/53
[ez-comp]: https://ezbookkeeping.mayswind.net/comparison/
[ez-faq]: https://ezbookkeeping.mayswind.net/faq/
[ez-docker]: https://ezbookkeeping.mayswind.net/installation/installation-docker
[ez-rel]: https://github.com/mayswind/ezbookkeeping/releases/tag/v2.2.0
[pk]: https://github.com/spy4x/pursekin
[pk-tags]: https://github.com/spy4x/pursekin/tags
[owl]: https://github.com/Tanq16/ExpenseOwl
[pika]: https://www.pikapods.com/apps

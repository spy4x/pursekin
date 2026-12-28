---
slug: track-expenses-in-a-telegram-bot
language: en
title: "Can I track my expenses in a Telegram bot?"
seoTitle: "Telegram bot expense tracker: which kind should you use?"
description: "Yes: a bot is great at noting a purchase and poor at reviewing it. Three kinds compared, what never to send, and a way to do it with no bot at all."
tldr:
  - "A Telegram bot is good for one thing: writing a purchase down before you forget it. Looking back, fixing and planning need a table or an app."
  - "Which one? For a plain list, a private chat with no bot is enough. If you like to tinker, run your own bot and spreadsheet. For balances and reports, use the bot of a budget app that lets you export."
  - "Whoever runs the bot can read every message you send it. Never send card numbers, passwords or bank codes."
  - "You can start today with no bot: one line per purchase in a private chat, and ten minutes on Sunday to add it up."
topic: Questions
intro: "A bot can write down a coffee before the coffee gets cold. Here are the three kinds, what each one can read, and a week in a plain chat that needs no bot at all."
cover: covers/track-expenses-in-a-telegram-bot.svg
coverAlt: "A small blue robot sits on a high stool at a café table and writes in a notepad, next to a steaming cup of coffee, three coins and a paper plane."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T12:00:00Z
newsletter: false
devto: false
---

Yes, you can track expenses in a Telegram bot, and for writing a purchase down it is hard to beat: the
chat is already open, and `4.50 coffee` takes less time than finding your loyalty card. A bot is poor at
everything after that. It is a bad place to look back at a month, to correct last Tuesday or to plan the
next one.

So choose a bot by what sits behind it, because that is where your money diary will live. The bot itself
is only a letter slot with good manners.

## Which kind of bot should you use?

There are three, and from the outside they look the same:

| Bot        | Your work             | Data lives     | Way out          |
| ---------- | --------------------- | -------------- | ---------------- |
| Ready-made | A tap                 | With its maker | If it has export |
| Your own   | An evening, + repairs | In your sheet  | It is your sheet |
| An app's   | Sign up, link it      | In the app     | The app's export |

![A wall with three identical blue letter slots. Behind the first is somebody else's padlocked cupboard, behind the second an open desk with an empty ledger and an oil can, behind the third a blue chest of drawers with coins sorted inside.](/shots/blog-telegram-three-slots.svg)

**A ready-made public bot** is the quickest start: you search, press Start and type. Before you
type, find out who is on the other side.
[@ExpenseBot](https://t.me/ExpenseBot), for one, is refreshingly open about it. Its page links to
[its code](https://github.com/muety/telegram-expense-bot), so you can see what it stores. GitHub marks
that code as archived, read-only since 17 December 2024. The bot may well go on
answering for years. It just means nobody has promised to pick up the phone.

**Your own bot, writing to a spreadsheet**, is the tinkerer's choice, and the data is yours from the first
line. You don't have to begin from nothing.
[This n8n template](https://n8n.io/workflows/20277-track-telegram-expenses-with-data-tables-and-monthly-reports/)
logs expenses into n8n's own table, sends the month's report when you type `/report`, and even has an `/undo`.
[This one for Google Sheets](https://github.com/R3D4NG3L/PersonalExpenseReport) runs on Apps Script and asks
you not to rename its sheets and columns, which is exactly the sort of thing you will do in March.

One detail to look for: some templates send your message to an AI model so that you can write freely.
[This one](https://n8n.io/workflows/6970-track-expenses-from-telegram-to-google-sheets-with-gpt-41-mini/)
uses OpenAI's. That is convenient, and it also means one more company reads about your coffee.

**The bot of a budget app** is a side door into something that already has accounts, categories and
charts. You sign up once and link the chat, and the entry shows up next to everything else. It fits if you
want the reports anyway. It is far too much furniture if you only want a list.

I opened all of these pages on 28 December 2026. I read them, I didn't run the bots.

## Who can read what you send to a bot?

Whoever runs it. That isn't a flaw in one bot, it is how all of them work.
[Telegram's own guide for developers](https://core.telegram.org/bots/faq) lists what a bot receives, and
"all messages from private chats with users" is on the list.
[Its privacy policy](https://telegram.org/privacy) adds that bots by other people are independent of
Telegram.

![A large blue parrot in reading glasses leans from its perch towards a paper receipt on a table. Beside the receipt, a bank card has been hastily shut in a small strongbox.](/shots/blog-telegram-parrot.svg)

The chat isn't end-to-end encrypted either. Telegram keeps ordinary chats encrypted on its own servers.
Only [secret chats](https://telegram.org/privacy) use a key that nobody but the two people talking has. So a chat with
a bot is a chat with an attentive parrot: friendly, quick, and it remembers.

[Telegram's advice](https://telegram.org/faq) is to treat any bot as a stranger. For a money diary I would put it like this:

- **Fine to send:** an amount, a word or two, a category. "36.40 supermarket" says little about you, although a
  year of it says more.
- **Never send:** card or account numbers, passwords, a screenshot of your banking app, or a forwarded
  message from your bank. Those love to carry a login code or your balance.

And before the first purchase, ask four questions:

1. **Who runs it?** Look for a name, a site or a privacy policy. No answer is also an answer.
2. **Can I get everything out?** Look for an export and try it in the first week, while there are nine rows
   to lose.
3. **Can I delete it?** Telegram says every bot needs a privacy policy, and that the developer must delete
   your data if you ask, except what the law lets them keep, such as records for tax. A bot without its own policy falls under
   [the standard one](https://telegram.org/privacy-tpa), which also lets you ask for a copy.
4. **What if it stops?** Hobby bots end when the hobby does. If the only copy is in there, your 2026 ends with it.

## Can you do it with no bot at all?

You can, and I would try this first. Telegram has
[Saved Messages](https://telegram.org/faq), a chat with yourself. If you share the budget, use your chat
with your partner. No bot reads along, although it is still an ordinary cloud chat, so the "never send" list
stays.

Write one message per purchase, always in the same order:

```
amount what, category
```

Telegram stamps the date for you. A refund gets a minus. If you remember Tuesday's bus on Wednesday, put
the day in front: `tue 2.80 bus, transport`. Here is a whole week:

| Day | Message                 |
| --- | ----------------------- |
| Mon | 36.40 shop, food        |
| Mon | 4.50 coffee, eating out |
| Tue | 2.80 bus, transport     |
| Wed | 14.00 lunch, eating out |
| Thu | 21.30 pharmacy, health  |
| Fri | 48.00 pizza, eating out |
| Sat | 52.10 shop, food        |
| Sat | 19.90 lamp, home        |
| Sun | -19.90 lamp, home       |

The lamp looked better in the shop.

On Sunday, set a timer for ten minutes and copy the lines into a table with four columns: date, amount,
what, category. Put the headings in row 1. Then `=SUMIF(D:D,"food",B:B)` adds up one category:

| Category   |         Sum |
| ---------- | ----------: |
| Food       |      $88.50 |
| Eating out |      $66.50 |
| Transport  |       $2.80 |
| Health     |      $21.30 |
| Home       |       $0.00 |
| **Week**   | **$179.10** |

![A kitchen table on a Sunday: a large blue egg timer, a croissant, a mug and an open notebook. Seven small paper planes queue at its edge, waiting to be written down.](/shots/blog-telegram-sunday-egg-timer.svg)

Those ten minutes are the useful part. Nobody learns anything while typing "4.50 coffee". You learn it on
Sunday, when eating out turns out to be $66.50 and one pizza is most of it.

Any table will do. If you pay in more than one currency, [this spreadsheet](/blog/multi-currency-budget-spreadsheet)
has the formulas. If you ever want the raw chat on your disk,
[Telegram Desktop can export it](https://telegram.org/blog/export-and-more).

After a month you will know which reader you are. If the chat is full and the table is empty, a bot that fills
the table is worth an evening. If both are empty, no bot will save you, and that is worth knowing for free.

## What does a budget app's bot do, and what doesn't it?

I make one, so I can be exact about it, the boring half included. Send
[Pursekin's bot](/features/telegram-bot) `/expense 12.50` and it saves the expense at once, with the account and category
you used last. `/income` does the same for money coming in, and `/transfer` moves money between your
accounts. `/balance` shows what you have, `/month` shows the month so far and its five biggest categories, and
the app's notifications arrive in the same chat.

![A small blue robot at a counter takes a single coin. A long paper receipt, an old microphone and an instant camera wait politely behind a rope.](/shots/blog-telegram-robot-coins-only.svg)

Now the other half. It doesn't read free text, so "coffee with Tom, 4.50" gets you nowhere. It ignores receipt
photos and voice messages. It takes no note and no other date: whatever you send happened today, and the rest is
edited in the app. In a group chat it refuses to talk about money at all, because your
cousins don't need your balance.

If you read that list and miss the photos, choose a bot that has them. Just look twice at where the photos go.

## When is a bot the wrong tool?

When you want to do anything except write a line down. Three signs:

- **You pay for lots of small things a day.** If most of it goes through a card, your bank has already typed the
  list. Import the statement into an app or a spreadsheet, and use the chat only for
  [cash](/blog/how-to-track-atm-withdrawals-in-a-budget), which no bank writes down for you.
- **You want reports.** A chat shows you the last ten messages beautifully. It has no opinion on whether
  this October was worse than the last one.
- **Two of you fix each other's entries.** On Telegram, you can edit your own messages. Your partner's
  typo stays until your partner gets round to it. You want a shared table or an app there, where either
  of you can correct a row.

![A bathtub filled to the rim with coins and receipts. Beside it, a teaspoon with a single coin rests on a tiny teacup, and the big blue drain valve stands unused.](/shots/blog-telegram-teaspoon-bath.svg)

Typing a whole bank statement into a chat, line by line, is emptying a bath with a teaspoon. It works, and
people will admire your patience. There is also a plug.

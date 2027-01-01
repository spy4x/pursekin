# Add expenses to Pursekin from Telegram

> Also on the website: [pursekin.com/docs/telegram-expenses](https://pursekin.com/docs/telegram-expenses).

Link your Telegram once, then send `/expense 12.50` to Pursekin's bot and it is saved. Your
notifications arrive in the same chat.

**You need** Telegram and a full Pursekin account. On your own server, whoever runs it must have
[set up a bot](../telegram.md) first.

## Link your Telegram

1. In Pursekin, open your profile: press your initials in the menu, or **Account** on a phone, then
   your name. Choose **Notifications**.
2. Next to **Telegram**, press **Link Telegram**.
3. Press **Open Telegram**. The chat with the bot opens. Press **Start** there.
4. The bot asks whether to link this Telegram to your account. Check that it is yours, and press
   **Link**.

![The Link Telegram window: it names the bot to chat with and has the button Open
Telegram](/shots/help-telegram.webp)

Is Telegram on another device? Send the bot the message shown under **Telegram on another device?**.
It works once, for 10 minutes.

## Add an expense

1. Send `/expense 12.50`. The bot saves it at once, with the account and the category of your last
   expense, whether you added that one in the app or here. With no category to repeat, it asks you
   to pick one first.
2. To choose them yourself, send `/expense` alone and type the amount when the bot asks. The bot
   shows **Account** and **Category** buttons before you press **Save**.

The bot reads the amount in the account's currency, and dates the expense today. For another date or
a note, change it in the app.

## The other commands

| Command     | What it does                                                          |
| ----------- | --------------------------------------------------------------------- |
| `/income`   | Adds an income, the same way as an expense.                           |
| `/transfer` | Moves money between two accounts, with a rate or your own amount.     |
| `/balance`  | Shows the household's total and each account.                         |
| `/month`    | Shows this month's income, spending and the five biggest categories.  |
| `/help`     | Lists the commands.                                                   |
| `/unlink`   | Ends the link. **Unlink** in your profile does the same.              |

## When something goes wrong

- **"That code doesn't work".** It is older than 10 minutes, was used already or has a typo. Press
  **Link Telegram** again for a new one.
- **There is no Telegram in your notification settings.** The server you use has no bot.
- **The bot says you can only view this household.** You are a viewer. `/balance` and `/month` still
  work. Ask an admin or the owner to make you an editor.
- **The bot answers "Send me that in a private chat".** It says nothing about your money where
  others can read it. Write to it directly.
- **You can't link at all.** Guest accounts and the public demo can't. Keep your account first.
- **The link stopped after you changed your password.** That is on purpose. Link it again.

## Next

- [Get started with Pursekin](first-steps.md)
- [Set a monthly budget](household-budgets.md)
- [What the Telegram bot does](https://pursekin.com/features/telegram-bot)

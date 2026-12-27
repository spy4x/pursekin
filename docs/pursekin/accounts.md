# Add accounts in different currencies to Pursekin

> Also on the website: [pursekin.com/docs/accounts](https://pursekin.com/docs/accounts).

Add one account for each place your money sits, each in its own currency. Pursekin adds them up in
your main currency.

**You need** the editor, admin or owner role in the group. A viewer sees accounts but can't add one.

## Add an account

1. Open **Accounts** and press **Add account**.
2. Type a **Name** you will recognise, such as the bank's name.
3. Choose a **Kind**: Cash, Bank, Card, Savings, Asset, Liability, Crypto or Investment. An asset is
   something you own, like a car. A liability is something you owe, like a loan.
4. Choose the **Currency** the bank keeps the account in. A crypto account asks for its coin
   instead.
5. Type the **Starting balance**: what the account held when you start tracking it. If you import a
   statement later, use the balance from before the statement's first line.
6. Press **Create account**.

![Two accounts in the list, one in pounds and one in euros, each with its balance in its own currency](/shots/help-accounts.webp)

What you owe is a negative amount. A loan of 1,200 goes in as −1,200.

## Read the total

**Net worth** at the top of the page adds up every account in your main currency. Under it is the
day of the exchange rates it used. The accounts themselves keep their own currency.

To change the main currency, open [your group](first-steps.md#find-your-way-around) and its
**General** tab. Under **Money**, press
**Change** next to **Main currency**. Only an admin or the owner can do this.

## Pay in another currency

Say you pay 40 dollars with a card that is in euros. Add the transaction with the euro account, and
choose the dollar as its **Currency**. Leave **Amount in EUR** empty and Pursekin converts at that
day's rate. Type what the bank charged and Pursekin keeps your own rate. Both amounts stay on the
transaction, and a later rate never changes them.

## When something goes wrong

- **A currency is missing from the total.** Pursekin has no exchange rate for it yet. The total
  leaves that account out and names it. The account's own balance is right.
- **The balance doesn't match the bank.** A bank account's balance follows from its starting balance
  and its transactions, so you can't type over it. Look for a missing or doubled transaction, or
  correct the starting balance: open the account and change it there.
- **A car or a loan changed its value.** Open the menu next to the account and choose
  **Update value…** or **Update balance…**. It counts as no income and no expense.
- **You closed the account at the bank.** Choose **Archive** in the same menu. Its history stays.
- **You deleted an account by mistake.** On the Accounts page, open **More actions**, choose **Show
  deleted accounts** and press **Restore**. You have 30 days.

## Next

- [Move money between currencies](transfers.md)
- [Import a bank statement](import-statement.md)
- [How Pursekin handles several currencies](https://pursekin.com/features/multi-currency)

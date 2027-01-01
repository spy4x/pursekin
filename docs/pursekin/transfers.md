# Track a transfer between currencies in Pursekin

> Also on the website: [pursekin.com/docs/transfers](https://pursekin.com/docs/transfers).

Add a transfer with the amount that left one account and the amount that reached the other. Pursekin
keeps both, and counts neither as income or spending.

**You need** two accounts in Pursekin ([how to add one](accounts.md)), and the editor, admin or
owner role in the group.

## Add a transfer

1. Open **Transactions**, then **More actions** at the top, and choose **New transfer**.
2. Choose the **From account**, where the money left.
3. Choose the **To account**, where it arrived.
4. Type the **Amount sent**. The label names the currency of the first account.
5. Between two currencies there is a second field, **Amount received**. Look up in your bank what
   really arrived and type it. Pursekin then shows **Your own rate**.
6. If you don't know it yet, leave **Amount received** empty. Pursekin converts at the rate of the
   transfer's date.
7. Check the **Date** and press **Add transfer**.

![A transfer of 500 euros that arrived as 18,250 baht, with the rate the bank gave](/shots/help-transfers.webp)

Two accounts in the same currency have only one amount to type.

## Bank fees

A transfer has no field for a fee. If the bank took the fee out of the money on its way, type what
arrived, and the fee is part of your own rate. If it was charged separately, add it as an expense of
its own.

## Moving cash

Taking 100 out of a cash machine is a transfer too: from your bank account to a **Cash** account. It
becomes spending only when you spend the cash.

If you import bank statements, add the transfer first: the import then skips the withdrawal's line,
as long as the amount is the same and the dates are at most 3 days apart. If the withdrawal is
already there as an expense, delete the expense and add the transfer.

## When something goes wrong

- **There is no "New transfer".** You are a viewer in this group. Ask an admin or the owner to make
  you an editor.
- **"A transfer needs two accounts".** Add the second one first. Cash in your wallet counts.
- **Pursekin asks for the amount received.** It has no exchange rate for that currency and day, so
  it can't convert. Type what arrived.
- **The same money is there twice.** You probably added an expense in one account and an income in
  the other. Delete both and add one transfer.
- **You are offline.** Add the transfer anyway. It is kept on the device and sent when you are back
  online. If you left **Amount received** empty, it is converted then.

A transfer can't repeat by itself yet. Add each one when it happens.

## Next

- [Add accounts in different currencies](accounts.md)
- [Import a bank statement](import-statement.md), which finds transfers in the same currency for you
- [What transfers do in Pursekin](https://pursekin.com/features/transfers)

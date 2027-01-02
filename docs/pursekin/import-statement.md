# Import a bank statement into Pursekin

> Also on the website: [pursekin.com/docs/import-statement](https://pursekin.com/docs/import-statement).

Download a statement file from your bank, choose it in Pursekin and check the rows before they are
saved. You can undo the whole import afterwards.

**You need:**

- a file from your bank in CSV, OFX, QFX, QIF, CAMT.053 (`.xml`) or MT940. A PDF doesn't work;
- the account it belongs to, already in Pursekin and in the statement's currency. Its
  starting balance has to be from before the statement's first line, or the total will be wrong;
- at least one expense category and one income category;
- the editor, admin or owner role in the group, and a connection.

## Import the file

1. Open **Accounts**, then the account the statement is from.
2. Open **More actions** at the top and choose **Import a statement…**.
3. Check the **Account**. Choose a **Category for money out** and a **Category for money in**. They
   are used for rows whose payee has no category yet.
4. Press **Choose a file**. Pursekin reads it at once. Nothing is saved yet.
5. If Pursekin doesn't know your bank's columns, it asks you to choose which column holds the date,
   the amount and the payee. Check **Date order** too, because 03/04 is two different days. Press
   **Read again**. Your group keeps the answer for the next file with the same columns. For a QIF
   file, dates are read automatically when any date has a day above 12 (or uses `YYYY-MM-DD`); if
   every date could fit more than one order, Pursekin shows a sample date and asks which order your
   bank uses before the preview.
6. Under **Check the rows**, look at each row's category and change the wrong ones.
7. Press **Import** with the number of transactions.

![A row to check: a supermarket payment with its line, date, amount and payee, and
a list to choose its category](/shots/help-import-statement.webp)

Next month, import the new file the same way. Pursekin remembers which category you gave each payee.
Rows it already has are skipped as **Saved before**, so two files may overlap.

## Transfers in the statement

Say you moved money to your savings, and the savings account has that entry already. If the amount
is the same and the dates are at most 3 days apart, the row shows **Transfer with** and the other
account's name. Keep it, and the two become one transfer. It then counts as no spending. This works
between two accounts in the same currency.

## When something goes wrong

- **"The statement is in … but the account is in …".** You chose an account in another currency.
  Cancel the import and start from the right account.
- **The file can't be read.** Ask the bank for CSV or OFX. A file can be up to 5 MB and 5,000 rows.
  If yours is larger, export shorter periods from the bank, such as one quarter at a time, and
  import the files one after another.
- **A row was skipped as "Matches a transfer", but it is a separate payment.** Press **Import
  anyway** on that row.
- **You imported the wrong file.** Open the import again under **Your recent imports** and press
  **Undo import**. Its transactions move to the deleted ones, where you can restore them for 30
  days. That list shows only the latest 200, so after undoing a larger import, import the file again
  instead.
- **You can't import at all.** The public demo and guest accounts can't import files, and neither
  can a viewer.<!-- cloud --> On the cloud, the household needs a plan.<!-- /cloud -->

Moving from another app? On the Accounts page, open **More actions** and choose **Import from
another app…** instead. [Import from another app](import-from-another-app.md) lists the apps and the
file to export from each.

## Next

- [Add accounts in different currencies](accounts.md)
- [Set a monthly budget](household-budgets.md)
- [What the statement import can do](https://pursekin.com/features/import)

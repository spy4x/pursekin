# Import from another app

> Also on the website: [pursekin.com/docs/import-from-another-app](https://pursekin.com/docs/import-from-another-app).

Bring your accounts, categories, transactions and transfers over from another finance app. You see
the rows before anything is saved, and you can undo the whole import afterwards.

## Before you start

- You need the editor, admin or owner role in the household, and a connection. A viewer, a guest
  account and the public demo can't import.
<!-- cloud -->
- On the cloud, the household needs a paid plan. Without one, Pursekin tells you so before you
  choose a file. On your own server there is no plan and no plan limit.
<!-- /cloud -->
- A file can be up to 5 MB and 20,000 rows. If yours is larger and your app lets you choose the
  dates, [export shorter periods](import-statement.md#when-something-goes-wrong).
- A household holds at most 100 accounts and 100 categories. If the file needs more, nothing is
  saved.

## Which file to export

Pursekin recognizes the app from what is in the file, so the file's name doesn't matter.

| App | Export to use | What to choose |
| --- | --- | --- |
| Firefly III | [All transactions][firefly], a `.csv` | Nothing |
| YNAB | [Export Plan][ynab], the `.csv`, `.tsv` or `.zip` with the register | The currency, in Pursekin |
| Actual Budget | [Export data][actual], a `.zip` you leave packed | The currency, in Pursekin |
| Wallet by BudgetBakers | [Export to CSV][wallet], a paid feature | Android: include transfers |
| Toshl | [Data export][toshl], a `.csv` | The whole time span |
| Spendee | Its transactions as a `.csv`, not Excel | All accounts; the last 365 days, or all history if you pay Spendee; CSV |
| Cashew | [Export CSV File][cashew], a `.csv` | All accounts, all dates |
| Zenmoney | [Export transactions to CSV](https://support.zenmoney.ru/knowledge-bases/2/articles/51-oshibki-sinhronizatsii-prilozheniya-s-serverom), a `.csv` | Nothing |

YNAB exports two files. The register is the one with the transactions. For a currency written with a
decimal comma, such as the euro, YNAB makes `.tsv` files instead of `.csv`. Pursekin reads both.

The names of the other apps' buttons come from their own help pages, read on 29 December 2026. They
may have changed since.

[firefly]: https://docs.firefly-iii.org/tutorials/firefly-iii/exporting-data/
[ynab]: https://support.ynab.com/en_us/how-to-export-plan-data-Sy_CouWA9
[actual]: https://actualbudget.org/docs/backup-restore/backup
[wallet]: https://support.budgetbakers.com/hc/en-us/articles/7151606064018
[toshl]: https://toshl.com/blog/financial-data-exports-web-app/
[cashew]: https://cashewapp.web.app/faq.html

## The currency of a YNAB or Actual Budget file

These two exports don't say which currency they are in. Pursekin uses your household's main
currency unless you choose another one in **Currency of the export**. Choose it before the file,
because Pursekin reads the file at once. If you forgot, press **Cancel import** and start again.

The other six apps name a currency on every row, and Pursekin uses that one.

## What is skipped or left out

**Check the rows** lists each row once, with its date, amount, category, payee and account.
**New:** marks an account or category Pursekin will create. A skipped row shows its reason:

- **Saved before**: the household already has the same entry, so you can import a file twice, or
  two files that overlap, without doubles.
- **The account is in EUR, the row in USD**: an account of that name exists in another currency.
  Rename one of the two and import again.
- **Both sides are the same account**: the file uses two names for one account.

A row Pursekin can't read, or one with an amount of zero, is not imported either. These are listed
below the others, under **Rows with a problem**, with their line in your file and the reason.

Some things don't come over at all:

- tags, flags, and budgets or targets;
- starting balances. A new account starts at 0. YNAB, Actual Budget and Firefly III write an opening
  balance as a transaction, so it arrives as one;
- the link between the parts of a split transaction. Each part becomes an entry of its own;
- transfers with only one half in the file, in Wallet, Toshl, Spendee and Cashew. They become an
  expense or an income.

Two accounts with the same name in the file become one, so rename one in the other app first. An
entry without a category goes to **Uncategorized**. From any app but Firefly III, every new
account starts as a bank account, even a loan or a house. Edit the account to change its **Kind**.

## An example, from file to undo

This small YNAB file has four rows, in US dollars:

- Checking, 15 March 2024: 12.34 spent at Cafe, category Food: Eating out;
- Checking, 16 March: 100.00 out, a transfer to Savings;
- Savings, 16 March: 100.00 in, the same transfer;
- Checking, 17 March: 1,500.00 in from Employer.

1. Open **Accounts**, then **More actions**, and choose **Import from another app…**.
2. Set **Currency of the export** to US Dollar.
3. Press **Choose a file** and pick the file. Nothing is saved yet.
4. Go to **Check the rows**. It says **3 to import · 0 skipped**, because the transfer's two rows
   became one. **New: Checking** and **New: Savings** are accounts the import will create. A name
   without **New** is an account you have. The file names no currency, so Pursekin uses the one you
   chose in step 2.

   ![The first row of the example: minus 12.34 US dollars at Cafe on 15 March 2024, with
   a new category and a new account called Checking](/shots/help-import-from-another-app.webp)

5. Press **Import 3 entries**.
6. Open **Accounts** and compare each balance with the other app. Here Checking has $1,387.66, which
   is 1,500.00 − 100.00 − 12.34, and Savings has $100.00. If an account of yours held money before
   the file's first row and the file doesn't say so, enter it as the account's starting balance.
7. If something is wrong, open the import under **Your recent imports**, on the same page as in
   step 1. Press **Undo import**, then **Delete 3 entries**.

**Undo removes** the import's entries and transfers. They move to the deleted transactions, where
you can restore them for 30 days. That list shows only the latest 200, so after undoing a larger
import, import the file again instead. The accounts it created are deleted, and its categories are
archived. Restoring an entry or transfer brings its accounts back too. Importing the file again
makes the categories it uses active again, except one you archived yourself.

**Undo keeps** everything you had before, and each new account or category you have used since: in
an entry of your own, a budget or a recurring payment, for example. In this example, after adding an
income of $7.00 to Checking by hand, undo removes Savings and leaves Checking with $7.00.

## When something goes wrong

- **"The file is not a … export Pursekin can read".** Check that you took the export named in the
  table. A file you opened and saved in a spreadsheet may have changed.
- **A Zenmoney transfer arrives with an extra expense.** One that lost a fee on the way is saved as
  a transfer of what arrived and an expense for the fee, in Uncategorized. Both balances are right.
  An import made before this was added credited the full amount sent. Undo it before you import the
  file again, or that transfer is saved twice.
- **A Spendee or Cashew transfer looks different.** One that lost a fee arrives as an expense and an
  income, and transfers made at the same moment can be matched to the wrong partner. The balances
  stay right.
- **Every date in the file is on day 12 or earlier.** Then 03/04 could be two different days, and
  Pursekin refuses a file with such short dates. Export a longer period.

## Next

- [Import a bank statement](import-statement.md)
- [Add accounts in different currencies](accounts.md)
- [Set a monthly budget](household-budgets.md)

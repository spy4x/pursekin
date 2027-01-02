// deno-lint-ignore-file ui-text/no-literal

/** A group's heading inside a section: `LegalPage` styles `h2` only. */
export const GROUP = `mt-2 font-semibold`

/** A link in the summary, which sits outside the article that styles links. */
export const LINK = `text-primary underline`

/** What the admin panel shows of a household's finances, on the cloud and on any copy. */
export function OperatorCounts() {
  return (
    <>
      <p>
        For each household, the admin panel also shows the operators the following. These lists hold
        no amounts and no names of accounts, categories or goals. The only memo they show is that of
        a transaction with a receipt.
      </p>
      <ul>
        <li>Accounts: how many, and in which currencies.</li>
        <li>
          Transactions: how many in total and each month, how many have a tag or are split, and the
          day of the latest one. Transfers: how many in total and each month, and the latest day.
        </li>
        <li>
          Budgets: how many categories have one, the budgeting method and the day of the last
          change.
        </li>
        <li>
          Savings goals: how many, how many are reached or have a target date, and the day of the
          last change.
        </li>
        <li>
          Recurring transactions: how many, how many are paused, how many transactions they made and
          the day of the last change.
        </li>
        <li>
          Who turned on bill reminders or the budget message: the name, the email address, how many
          days ahead or at which hour, and whether bill reminders also come by email.
        </li>
        <li>Invitations, with the email address if one was sent by email.</li>
        <li>
          Uploaded files: each file's name, size, date and uploader, and the title of the record it
          is attached to. For a receipt, that is the transaction's memo.
        </li>
      </ul>
    </>
  )
}

/** What Download my data holds and leaves out, on the cloud and on any copy. */
export function PersonalExport() {
  return (
    <>
      <p>The ZIP holds what is about you or was added by you:</p>
      <ul>
        <li>
          Your account: your name, your preferences, your weekly digest setting, your sign-in
          methods with their email addresses, the devices you signed in on, the record of your
          sign-ins and account changes, the devices that get your notifications, your linked
          Telegram account, your API tokens and the apps you approved, and the credentials you
          created for apps. It never holds a password, a token or a key.
        </li>
        <li>
          What you created in the households you still belong to: the accounts, investment
          positions, categories, transactions with the parts of split ones, transfers, budgets,
          savings goals, recurring transactions and tags. It also holds the budgeting method you
          chose, money you moved between budgets, and the entries in the payee memory and the saved
          statement layouts that you saved last. For each file you attached, such as a receipt, it
          lists the name, type and size, without the file itself.
        </li>
        <li>
          Your part in households: each household's name and your role in it, what you did in a
          household, the invitations you sent, without the address, or accepted, your bill reminder
          and budget message settings, and each import you started in the households you still
          belong to, without the file or its rows.
        </li>
        <li>
          The rest: your notifications in the app, the feedback you sent and the replies to it, your
          newsletter subscriptions, the titles of blog posts you wrote, your earlier downloads, the
          plans of the households you own, your own plan and plans you got as a gift.
        </li>
      </ul>
      <p>
        What other members added, your profile picture, your blog comments and your one-time
        purchases are not in the ZIP.
      </p>
    </>
  )
}

/** What each form of the household export holds, on the cloud and on any copy. */
export function HouseholdExport() {
  return (
    <p>
      The household export comes as CSV files or as one JSON file. The CSV files hold the accounts,
      investment positions, categories, budgets, savings goals, transactions and transfers. Only the
      JSON file also holds the household's name and other details, the list of tags, the payee
      memory, the saved statement layouts, the budgeting method, money moved between budgets, the
      recurring transactions' schedules, the base currency and the AI review switch.
    </p>
  )
}

/** What the software keeps, on the cloud and on any copy. `approval` is who publishes feedback. */
export function StoredData({ approval = `I approve` }: { approval?: string }) {
  return (
    <>
      <h2 id="stores">What Pursekin stores</h2>
      <h3 class={GROUP}>Your account</h3>
      <ul>
        <li>
          How you sign in: your email address, the password as a salted hash only (never the
          password itself), your passkeys, the second-factor secret if you turn it on, and the
          Google or GitHub account you linked, if you sign in with one.
        </li>
        <li>
          API tokens, if you create any: the name, the household, what the token may do, when it
          expires and when it was last used. The token itself is kept only as a keyed hash.
        </li>
        <li>
          Apps you approve, such as an AI assistant: the app's name and address, the household, what
          it may do, when access ends and when it was last used.
        </li>
        <li>
          Credentials you create for an app: the name you give them, the app's redirect address, the
          Client ID and when you created them. The Client secret is kept only as a hash. They are
          kept until you delete them or your account.
        </li>
        <li>Your name and profile picture, if you add them.</li>
        <li>
          A record of each sign-in, with the time, your IP address and your browser's user agent,
          and a record of changes with the time, so problems and break-ins can be traced.
        </li>
        <li>
          Each device you are signed in on: a name taken from your browser's user agent, your IP
          address with its last part hidden, and when it was last used.
        </li>
        <li>
          Your preferences: the theme, the region format, the time zone, the clock and the first day
          of the week, and your notifications inside the app. A read notification is deleted 90 days
          later. The time zone and language of the first device you signed in on are kept too.
        </li>
        <li>Your browser's push address, only if you allow notifications.</li>
        <li>
          Your weekly digest setting, only if you turn it on: the weekday, the hour and your time
          zone. It is kept until you turn it off or delete your account.
        </li>
        <li>
          Your bill reminder and budget message settings, for each household where you turn them on:
          how many days before a bill you are reminded and whether by email too, and the hour of the
          budget message. They are kept until you turn them off, leave the household or delete your
          account. A record of what was sent is kept for about 30 days.
        </li>
        <li>
          Feedback you send from the app: the message, the rating if you give one, and the page you
          sent it from, stored with your account. Ticking "You may quote me on the website" is
          optional. If you do, Pursekin also keeps the name you want shown, if any, and whether your
          profile picture may appear. Even then, nothing you send is shown publicly unless{" "}
          {approval} it first.
        </li>
        <li>
          Comments you write under a blog post. An operator reads each one before it appears; once
          approved, it is public with your name.
        </li>
      </ul>
      <h3 class={GROUP}>Your household</h3>
      <ul>
        <li>Its name and base currency, who is in it, each member's role, and its invitations.</li>
        <li>
          An activity log: who changed what in the household and when, kept for a year. For a file
          added or removed, it holds the file's name and the memo or title of what it was attached
          to.
        </li>
        <li>
          Whether the AI review is turned on, and how many AI reviews and shop-page reads were asked
          for each month.
        </li>
      </ul>
      <h3 class={GROUP}>Your finances</h3>
      <ul>
        <li>
          Accounts and their balances, crypto holdings among them, and every transaction: the
          amount, the currency, the date, the category, the memo, who added it, and the converted
          amount next to the original. A deleted transaction is kept for 30 days so it can be
          restored, then removed for good.
        </li>
        <li>
          Every transfer between your accounts: the two accounts, the amount sent and the amount
          received, the date, the memo and who added it.
        </li>
        <li>Categories, monthly budgets and recurring transactions.</li>
        <li>
          Savings goals: the name, the target, the amount saved so far, the currency, the target
          date and who added it. A deleted goal is kept for 30 days so it can be restored, then
          removed for good.
        </li>
        <li>
          Receipts you attach to a transaction: the file, its name, type and size, who added it and
          when. Everyone in the household can open them, and members who can edit transactions can
          add and remove them. A removed receipt's file is deleted at once, or by the nightly
          cleanup if the file store does not answer. A deleted transaction keeps its receipts for 30
          days, so they come back with it, and they are then deleted for good with it.
        </li>
        <li>
          Investment positions: the ticker, the exchange, the quantity, the currency, the average
          cost and who added it. A deleted position is kept until its account is removed for good or
          its household is deleted.
        </li>
      </ul>
      <h3 class={GROUP}>Imports</h3>
      <ul>
        <li>
          A bank statement you upload, until its import is saved or fails. Then the file is deleted.
          Before you save, Cancel import deletes the file and everything read from it at once. If
          you neither save nor cancel, the nightly cleanup deletes them once a day has passed since
          the upload, or since you last tried to save the import. A backup made while the file was
          waiting keeps it until that backup expires.
        </li>
        <li>
          Each import's own record, which stays after the file is gone so that Undo import keeps
          working: the file's name and size, its column names, the account and the default
          categories you chose, your choice for each row, how many rows were saved or skipped, and
          when each step happened. It is deleted with its household, or with the member who uploaded
          it. The first 20 rows, as Pursekin read them, are kept only as long as the file. The
          record of an import that failed is deleted by the nightly cleanup after a day.
        </li>
        <li>
          Saved statement layouts: when you tell Pursekin which column is which and save the import,
          it keeps that choice for your household, so the next file with the same columns needs no
          question. It holds the column names, which of them is the date, the amount and so on, how
          dates and numbers are written, the currency and who saved it last. If an AI model read the
          layout, the masked sample it received is kept too. Saving a file with the same columns
          again replaces the layout, and it is deleted with its household. There is no button that
          deletes it sooner.
        </li>
        <li>
          Every entry an import saves, like any other, with the bank's own reference for that
          payment and which import it came from, so a second import of the same statement skips it
          and Undo import removes exactly that import. A transfer an import makes from a row records
          the import too.
        </li>
        <li>
          The payee memory: for each payee, with card and reference numbers removed from its name,
          the category last chosen for it and who chose it, so the next statement suggests it. It is
          deleted with its household.
        </li>
        <li>
          In the admin panel, the operators see each import's household, who uploaded it, its
          status, its row counts, its times and why it failed, never the file, its name or its rows.
        </li>
      </ul>
      <h3 class={GROUP}>Connections</h3>
      <ul>
        <li>
          If you link the Telegram bot: your Telegram account's id and the messages the bot sends
          you, so it can add transactions and answer with balances. For each entry the bot saves,
          Pursekin also notes that it came from the bot: its kind (expense, income or transfer) and
          when, with no amount, name or household. That note stays when the entry is deleted.
        </li>
        <li>
          What you type to the bot and what it answers pass through Telegram's servers: the amounts
          you send, your household's name, the account and category names on its buttons and in its
          replies, and your balances and the month's totals in its answers. Telegram, not Pursekin,
          keeps that chat history, under Telegram's own privacy policy. Deleting an entry in
          Pursekin does not remove it from the chat.
        </li>
        <li>
          Telegram also carries every notification the app sends you: invitations, changes to your
          place in a household, a data download that is ready, bill reminders with the bill, its
          amount and your household, and the daily budget message with your household and how much
          is left or overspent this month.
        </li>
        <li>
          Bill reminders and the budget message come only if you turn them on, and you can turn them
          off again. To stop every notification in Telegram, unlink the bot: send it /unlink, or
          press Unlink in your profile.
        </li>
      </ul>
    </>
  )
}

/** The cookies and browser storage the software uses, on the cloud and on any copy. */
export function CookiesSection() {
  return (
    <>
      <h2 id="cookies">Cookies and your browser</h2>
      <p>
        While you are signed in, the app keeps two cookies. Signing out removes them; otherwise they
        last two months, counted again from each day you use the app.
      </p>
      <ul>
        <li>A signed session cookie that scripts cannot read. It keeps you signed in.</li>
        <li>
          <code>user_id</code>, which holds your account number and which the app's scripts can
          read, so the app knows who is signed in before it asks the server.
        </li>
      </ul>
      <p>
        While you sign in or sign up, short-lived cookies hold the step you are on: a signed
        reference to the code we sent you (never the code itself), or the Google or GitHub sign-in
        in progress with the name, address and picture that account shared. Each expires when its
        step's time runs out.
      </p>
      <p>
        There are no advertising or tracking cookies. So that the app opens without a network, it
        keeps a copy of your household's data in your browser's own storage, with who is signed in
        and the household you last chose. The app's search looks through that copy on your device:
        what you type into it is never sent to Pursekin or anyone else.
      </p>
    </>
  )
}

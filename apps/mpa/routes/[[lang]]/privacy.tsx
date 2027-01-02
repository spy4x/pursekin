// deno-lint-ignore-file ui-text/no-literal
// This page is English at every language's address: a translated policy could say something the
// English does not, so it is not translated. The frame around it is.
import { Fragment } from "preact"
import { TldrBox } from "@spy4x/preact-ui/tldr-box"
import { CopyPrivacy } from "../../components/copy-privacy.tsx"
import { LegalPage, REPOSITORY_URL } from "../../site.tsx"
import { define } from "../../utils.ts"

// Keep the ids stable, so the app, the checkout and support can link to one section once they
// do. Reword a label, never rename an id.
const PRIVACY_SECTIONS = [
  { label: `Who runs Pursekin and where`, href: `#who` },
  { label: `What Pursekin stores`, href: `#stores` },
  { label: `Who can see your data`, href: `#who-sees` },
  { label: `Companies that handle it`, href: `#processors` },
  { label: `What AI providers receive`, href: `#ai` },
  { label: `How it is protected`, href: `#protection` },
  { label: `How long it is kept`, href: `#retention` },
  { label: `Your copy, corrections and deletion`, href: `#rights` },
  { label: `Cookies and your browser`, href: `#cookies` },
  { label: `Self-hosting and the demo`, href: `#self-hosted` },
  { label: `Website and app statistics`, href: `#website` },
  { label: `Changes and questions`, href: `#changes` },
] as const

/** The privacy page's title, summary and the date its text last changed. */
export const PRIVACY_HEAD = {
  title: `Privacy: what is kept about your household`,
  description: `What Pursekin's cloud stores about your household's money, who sees it, which ` +
    `companies handle it, how long it stays and how to delete it.`,
  updated: `2027-01-02`,
} as const

/** A group's heading inside a section: `LegalPage` styles `h2` only. */
export const GROUP = `mt-2 font-semibold`

/** The "In short" points, each with the section that proves it. */
const SUMMARY = [
  [
    `NeatSoft PTE LTD, my company in Singapore, runs Pursekin's cloud, and your data is stored on its own server in Vietnam.`,
    `#who`,
  ],
  [`Only the members of your household see its accounts, transactions and budgets.`, `#who-sees`],
  [
    `Nothing is sold, there are no ads, and nothing goes to an AI provider unless your household asks for it.`,
    `#processors`,
  ],
  [
    `Your data is encrypted on its way to Pursekin and in backups. It is not end-to-end encrypted.`,
    `#protection`,
  ],
  [
    `You can download or delete your data at any time; a deleted household can be restored for 30 days, and older backups keep it for some time after that.`,
    `#retention`,
  ],
] as const

/** A link in the summary, which sits outside the article that styles links. */
export const LINK = `text-primary underline`

/**
 * What Pursekin's cloud, its website and its demo keep about a household, and why. With billing off
 * the site is someone else's copy, which has a page of its own ({@link CopyPrivacy}).
 */
export default define.page(function Privacy({ state }) {
  if (!state.billing) return <CopyPrivacy state={state} />
  const app = new URL(state.spaOrigin).host
  return (
    <LegalPage
      state={state}
      path="/privacy"
      title="Privacy"
      headTitle={PRIVACY_HEAD.title}
      description={PRIVACY_HEAD.description}
      updated={PRIVACY_HEAD.updated}
      sections={PRIVACY_SECTIONS}
      lead={
        <TldrBox
          title="In short"
          items={SUMMARY.map(([text, href]) => (
            <Fragment key={href}>
              {text}{" "}
              <a href={href} class={LINK}>
                {PRIVACY_SECTIONS.find((section) => section.href === href)!.label}
              </a>
            </Fragment>
          ))}
        />
      }
    >
      <h2 id="who">Who runs Pursekin and where</h2>
      <p>
        I'm Anton Shubin. My company, NeatSoft PTE LTD in Singapore, runs Pursekin's cloud at{" "}
        <a href={state.spaOrigin}>{app}</a>{" "}
        and decides what happens to the data in it: in the words of data protection law, it is the
        controller. This page says what the cloud keeps about you and your household, and why.
      </p>
      <p>
        Your household's data is stored in Vietnam, on a server NeatSoft runs itself, so no hosting
        company holds it. Its encrypted backups are kept on NeatSoft's own machines, in Vietnam too.
        Your requests reach that server through one that NeatSoft rents from Hetzner in Germany,
        which passes them on. Once Pursekin has more paying households, it moves to a dedicated
        server at Hetzner in the European Union, and this page changes before it does.
      </p>
      <p>
        If you live in the European Union, this means your data leaves it: the EU has not recognised
        the data protection law of Vietnam or Singapore as equal to its own.
      </p>
      <p>
        Pursekin follows the EU's data protection law (GDPR): you can download, correct and delete
        your data at any time, and this page says what is kept, who handles it and for how long. One
        thing is missing: a company outside the EU must name a representative inside it, a contact
        that EU residents and regulators can write to, and Pursekin has none yet. It will name one
        once 10 households in the EU pay for the cloud. If you need this, say so in{" "}
        <a href={`${REPOSITORY_URL}/issues/141`}>the GitHub issue about it</a> or write to{" "}
        <a href="mailto:privacy@pursekin.com">privacy@pursekin.com</a>. Until then, you can run
        Pursekin on your own server, which shares nothing with NeatSoft.
      </p>

      <StoredData />
      <h3 class={GROUP}>Payments</h3>
      <ul>
        <li>
          Stripe takes the payment through Link, its merchant of record service. Pursekin keeps
          Stripe's customer, subscription and payment numbers, never your card, and your plan with
          its dates. For a plan you pay for once, it also keeps the amount, the date and any refund.
        </li>
      </ul>

      <h2 id="who-sees">Who can see your data</h2>
      <p>
        Everyone in your household sees its accounts, transactions, transfers, categories, budgets
        and savings goals. What each member may change depends on their role, which the household's
        owner sets. Members see each other's name, profile picture and role; the owner and admins
        also see each member's email address and when they were last active.
      </p>
      <p>
        To run the service and answer support, the operators can see in the admin panel each
        account's details, its sign-in records with IP addresses, its devices, notifications and API
        tokens, and each household's members, plan and overview, and how many accounts and
        categories a household has, never their names. They also see how many entries were made
        through the Telegram bot each day, across all households, as counts only. For the AI review,
        they see whether a household has the AI review turned on, how many reviews it asked for each
        month, and the server's monthly total, as counts only and never the text of a review.
      </p>
      <OperatorCounts />
      <p>
        In the admin panel, they can also open and download a household's uploaded files, and each
        time they open one, it is recorded. The small image previews in the file list are not
        recorded.
      </p>
      <p>
        To help with a problem, an operator can open the app as you see it, read-only and for at
        most 30 minutes, with every amount and name in it. Its start and end are recorded, but not
        what the operator looks at in between, files included. Nobody at NeatSoft looks at a
        household's accounts or transactions, except when the household asks for help with a
        problem, or when the law requires it.
      </p>
      <p>
        An app you approve can read what its access allows in the household you chose, and what it
        reads goes to the company behind it, which handles it under its own terms. Nothing is sent
        before you approve. Revoking access stops new reading; it does not delete what that company
        already has.
      </p>

      <h2 id="processors">Companies that handle it</h2>
      <p>
        Pursekin does not sell your data and shows no ads. Outside Pursekin, your data goes only to
        these companies, each for one job.
      </p>
      <h3 class={GROUP}>Always</h3>
      <ul>
        <li>
          <strong>Hetzner</strong>{" "}
          (Germany): requests to Pursekin pass through a server NeatSoft rents from Hetzner in
          Germany on their way to NeatSoft's own server in Vietnam, so HTTPS ends there for a moment
          before going on encrypted. No household data is stored there.
        </li>
        <li>
          <strong>Stripe</strong>{" "}
          (United States): takes payments, and its service Link acts as the merchant of record.
          Stripe and Link receive your email address, card and billing address, never your finances.
          Link sends the receipts and answers questions about payments.
        </li>
        <li>
          <strong>The mail provider</strong>: delivers sign-in codes, invitations, reminders and the
          newsletter. It receives your email address and the message. A bill reminder, which you can
          turn on, names the bill, its amount and your household; no other message holds your
          finances.
        </li>
        <li>
          <strong>Cloudflare</strong>{" "}
          (United States): its Turnstile check tells people from bots on the forms for signing in,
          signing up, resetting a password and subscribing to the newsletter. It receives your IP
          address and details of your browser, never your finances.
        </li>
        <li>
          <strong>Exchange-rate sources</strong>: Frankfurter, which publishes the rates of the
          European Central Bank and other official sources, and exchangerate-api.com for the
          currencies those lack. They receive currency codes and dates, never amounts.
        </li>
        {state.analytics && (
          <li>
            I use <strong>Umami</strong>, which I host myself on that Hetzner server, for{" "}
            <a href="#website">website and app statistics</a>.
          </li>
        )}
      </ul>
      <h3 class={GROUP}>Only when you turn it on</h3>
      <ul>
        <li>
          <strong>Google or GitHub</strong>: confirms who you are, if you sign in with them. They
          learn that you signed in to Pursekin, never your finances.
        </li>
        <li>
          <strong>Your browser's push service</strong>{" "}
          (Google, Mozilla or Apple, by browser): delivers notifications, if you allow them. It
          receives your push address and the message, encrypted.
        </li>
        <li>
          <strong>Telegram</strong>: carries your messages with the Pursekin bot and every
          notification the app sends you, if you link the bot.
        </li>
      </ul>
      <h3 class={GROUP}>Not used today</h3>
      <ul>
        <li>
          <strong>DeepSeek</strong>{" "}
          (China): receives nothing, because Pursekin's cloud uses no AI today. When it does,
          DeepSeek will read a masked sample of a bank statement Pursekin does not recognise, write
          the AI review from category names and totals, and read the text of shop pages sent for a
          draft expense. See <a href="#ai">What AI providers receive</a>.
        </li>
      </ul>

      <h2 id="ai">What AI providers receive</h2>
      <h3 class={GROUP}>Reading statements</h3>
      <p>
        Pursekin reads most bank statements on its own. For a layout it has not seen, it can ask an
        AI model which column holds the date, the amount and the description. It asks only when you
        press the button for that file, after showing you the exact text it would send. Each file
        needs its own yes.
      </p>
      <p>
        Pursekin's cloud does not offer this yet. When it does, it will use DeepSeek, a company in
        China. On your own server, the provider you set receives the sample: OpenAI, DeepSeek or
        Gemini.
      </p>
      <p>
        The provider receives a masked sample of the statement, never the file. Every letter and
        digit outside the header row is replaced, so it sees the shape of the rows (where columns
        start, which hold numbers) but no names, amounts, dates or account numbers.
      </p>
      <p>
        With a local model through Ollama, the sample never leaves your machine.
      </p>
      <h3 class={GROUP}>The AI review</h3>
      <p>
        The AI review points out where your household's money is slipping. It is off until an admin
        or the owner turns it on for the household, and even then a review is sent only when a
        member presses the button.
      </p>
      <p>The provider receives these figures, each amount with its currency:</p>
      <ul>
        <li>
          For a category that grew: its name, the last full month's spending, its average of the
          three months before and the change in percent.
        </li>
        <li>For a budget that went over: the category, the month, the spending and the limit.</li>
        <li>For repeating expenses: the category and what they cost per month and per year.</li>
        <li>
          Your household's income, spending and savings rate for the last 12 months and the 12
          before.
        </li>
        <li>With them, the language code you use Pursekin in, so the review is written in it.</li>
      </ul>
      <p>
        It never receives a memo, a bank's reference, the payee memory, an account's name, or a
        member's name or address. Category names are your own words, so whatever you write in one is
        sent with it.
      </p>
      <p>
        Pursekin's cloud does not offer the review yet. When it does, it will use DeepSeek, a
        company in China. On your own server, the provider you set receives the figures: OpenAI,
        DeepSeek or Gemini. With a local model through Ollama, nothing leaves your machine.
      </p>
      <p>
        The same switch lets an app connected with your API token send the text of a shop page to
        the provider, to draft an expense from it.
      </p>
      <p>
        Pursekin stores no review on its server. It keeps how many reviews and shop-page reads your
        household asked for each month. Those counts stay after the household is deleted, with its
        internal id and no name.
      </p>

      <h2 id="protection">How it is protected</h2>
      <p>
        Your data is encrypted on its way between your device and Pursekin (HTTPS), and in the
        backups. Passwords are kept only as salted hashes. The server's own disk is not encrypted
        yet; it will be on the dedicated server Pursekin moves to.
      </p>
      <p>
        It is not end-to-end encrypted: the server can read your data, because it adds up balances,
        converts currencies and reads statements for you. That is why the previous section lists
        exactly who else can.
      </p>
      <p>
        <a href="/security">How your data is protected</a>, with everything that is still missing.
      </p>

      <h2 id="retention">How long it is kept</h2>
      <ul>
        <li>
          A household you delete, and anything else the app lets you restore, stays restorable for
          30 days and is then removed for good.
        </li>
        <li>
          A deleted account is hidden at once and deleted for good 7 days later; signing in during
          those 7 days brings it back.
        </li>
        <li>
          Data you deleted stays in older backups for some time after that. I cannot give you an
          exact number of days yet.
        </li>
        <li>
          A household's activity log is kept for a year, and outlives a deleted household.
        </li>
        <li>
          The monthly counts of AI reviews and shop-page reads also outlive a deleted household.
        </li>
        <li>
          A household that stops paying keeps its data until its owner deletes it: everyone keeps
          the access they had, and the owner can export the data at any time.
        </li>
        <li>A data download is deleted 7 days after it was made.</li>
      </ul>

      <h2 id="rights">Your copy, corrections and deletion</h2>
      <p>
        To get a copy of your data, choose Download my data in your profile. The app prepares a ZIP
        of JSON and CSV files, and tells you by email and in the app when it is ready. You can ask
        for one a day.
      </p>
      <PersonalExport />
      <p>The household's owner can also export the household.</p>
      <HouseholdExport />
      <p>
        You can correct anything you entered in the app itself. You can delete your account from
        your profile; it asks for your password, and for your authenticator code if you turned that
        on. Three things stop the deletion. If other people still use a household you own, hand it
        over first. If a household only you use has a subscription that renews, cancel it first. If
        you have cancelled the subscription, wait until the period you paid for ends. A plan you
        paid for once does not stop the deletion, and it is deleted with the household.
      </p>
      <p>
        Without the app, write to <a href="mailto:privacy@pursekin.com">privacy@pursekin.com</a>
        {" "}
        from the email address of your account and ask for it to be deleted. I delete it within 30
        days, by the same rules as the deletion in the app, and reply when it is done.
      </p>
      <p>
        Deleting the account removes the households you own with everything in them, your sessions,
        your profile and settings, and your feedback with its replies. What you entered in a
        household someone else owns stays there, shown as entered by "Deleted user".
      </p>
      <p>
        A household you had already deleted is the exception if its 30 days have not ended when your
        account is deleted for good. If another member is an admin there with an active account, it
        passes to them, or to the longest-standing one if there are several, and they can restore it
        until the 30 days end. Otherwise it is deleted with your account.
      </p>

      <CookiesSection />

      <h2 id="self-hosted">Self-hosting and the demo</h2>
      <p>
        If you run Pursekin on your own server, your data stays there and nothing reaches NeatSoft:
        you are its controller, and this page does not apply to it.
      </p>
      <p>
        The public demo holds sample data only, needs no account, and is reset every night. Do not
        enter real finances there.
      </p>

      <h2 id="website">Website and app statistics</h2>
      <p>
        {new URL(state.webAppOrigin).host}{" "}
        sets no cookies. The server keeps request logs, with your IP address, to run and fix the
        site. If you subscribe to the newsletter, it keeps your email address and when you confirmed
        it; the unsubscribe link in any of its emails removes it. A blog post's pictures may load
        from another site, which then sees your IP address, as any site you visit does.
      </p>
      {state.analytics
        ? (
          <>
            <p>
              This website counts visits with Umami, which I host myself on the Hetzner server, so
              no analytics company receives them. It sets no cookies and stores nothing that names
              you: no IP address, no email address, and nothing that follows you to other sites.
            </p>
            <p>
              For each page it records the address of the page, the site you came from, your
              browser, operating system, device type, screen size and language, your country, region
              and city, worked out from your IP address, and how fast the page loaded. It also
              counts clicks on links and buttons, newsletter requests and confirmations. A sign-up
              click can show that you chose the lifetime plan, but not whether you signed up.
            </p>
            <p>
              When app statistics are enabled, the cloud app reports four actions separately to
              Umami. It tells me when you create an account, write your first note, invite a member
              or upgrade. The public demo sends none of these events.
            </p>
            <p>
              The app sends the action, the app's domain and site identifier, your browser's
              language and a fixed path of{" "}
              <code>/</code>, never the actual page address. It sends no financial data, note text,
              email address or household identifier to Umami.
            </p>
            <p>
              If your browser sends Do Not Track, nothing is counted. Known bots are not counted.
            </p>
          </>
        )
        : <p>This website keeps no visitor statistics.</p>}

      <h2 id="changes">Changes and questions</h2>
      <ul>
        <li>6 November 2026: the first version, for Pursekin's cloud.</li>
        <li>
          1 December 2026: what a bank statement import keeps, and when its file is deleted.
        </li>
        <li>5 December 2026: what passes through Telegram when you use the bot.</li>
        <li>
          6 December 2026: the note kept for each entry the Telegram bot saves, and the daily counts
          of those entries the operators see.
        </li>
        <li>9 December 2026: how to ask for your account's deletion without the app.</li>
        <li>22 December 2026: what the AI review sends, to whom, and what is kept.</li>
        <li>
          24 December 2026: the AI review switch and monthly counts the operators see in the admin
          panel.
        </li>
        <li>27 December 2026: payments are sold through Link, Stripe's merchant of record.</li>
        <li>27 December 2026: feedback, blog comments and the apps you approve.</li>
        <li>28 December 2026: how long backups keep deleted data has no exact number yet.</li>
        <li>
          28 December 2026: the server and its backups are in Vietnam, not in Singapore as this page
          said before; Cloudflare's bot check; what a bill reminder by email holds; and the
          read-only view an operator can open to help you.
        </li>
        <li>28 December 2026: what is kept about a payment, a one-time purchase included.</li>
        <li>
          28 December 2026: a correction. This page said that reading a statement with AI has a
          household setting and can use your own key. It has neither: it asks you for each file, and
          Pursekin's cloud does not offer it yet.
        </li>
        <li>28 December 2026: which actions the cloud app can report and what it sends.</li>
        <li>
          28 December 2026: a linked Telegram chat also receives every notification the app sends
          you, bill reminders and the daily budget message with their amounts included.
        </li>
        <li>
          29 December 2026: what happens to a household you had already deleted when you delete your
          account.
        </li>
        <li>
          29 December 2026: corrections. A deleted goal is removed after 30 days, not kept until its
          household is deleted. You can cancel an import, which deletes its file at once. The first
          20 rows of a statement are not kept after its import is saved.
        </li>
        <li>
          29 December 2026: added what this page left out: saved statement layouts, your settings
          for bill reminders and the budget message, more of what the operators see about a
          household, what your own download holds, what only the JSON export of a household holds,
          and the name of the second exchange-rate source.
        </li>
        <li>
          31 December 2026: the receipts you attach to a transaction, and that the operators see
          that transaction's memo next to the file.
        </li>
        <li>
          2 January 2027: added Hetzner in Germany for passing requests on to NeatSoft's server and
          for hosting website and app statistics, and corrected where that server sits from
          Singapore to Germany.
        </li>
      </ul>
      <p>
        When this page changes, the new text appears here with its date, and the full history is
        {" "}
        <a href={`${REPOSITORY_URL}/commits/main/apps/mpa/routes/%5B%5Blang%5D%5D/privacy.tsx`}>
          on GitHub
        </a>. Questions, and requests for a copy or deletion, go to me at{" "}
        <a href="mailto:privacy@pursekin.com">privacy@pursekin.com</a>.
      </p>
    </LegalPage>
  )
})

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

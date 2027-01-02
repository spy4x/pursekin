// deno-lint-ignore-file ui-text/no-literal
// This page is English at every language's address: a translated policy could say something the
// English does not, so it is not translated. The frame around it is.
import { Fragment } from "preact"
import { TldrBox } from "@spy4x/preact-ui/tldr-box"
import { CopyPrivacy } from "../../components/copy-privacy.tsx"
import {
  CookiesSection,
  GROUP,
  HouseholdExport,
  LINK,
  OperatorCounts,
  PersonalExport,
  StoredData,
} from "../../components/privacy-sections.tsx"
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

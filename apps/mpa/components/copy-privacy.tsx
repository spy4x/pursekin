// deno-lint-ignore-file ui-text/no-literal
// English at every language's address, as the cloud's privacy page is.
import { Fragment } from "preact"
import { TldrBox } from "@spy4x/preact-ui/tldr-box"
import { PRIVACY_HEAD } from "../routes/[[lang]]/privacy.tsx"
import {
  CookiesSection,
  GROUP,
  HouseholdExport,
  LINK,
  OperatorCounts,
  PersonalExport,
  StoredData,
} from "./privacy-sections.tsx"
import { LegalPage, REPOSITORY_URL } from "../site.tsx"
import type { State } from "../utils.ts"

/** The title and summary of a self-hosted copy's privacy page. */
export const COPY_PRIVACY_HEAD = {
  title: `Privacy on this copy of Pursekin`,
  description: `What this self-hosted copy of Pursekin stores about your household's money, who ` +
    `decides about it, and which outside services it can use.`,
} as const

const SECTIONS = [
  { label: `Who decides about your data`, href: `#who` },
  { label: `What Pursekin stores`, href: `#stores` },
  { label: `Outside services this copy can use`, href: `#services` },
  { label: `Your copy, corrections and deletion`, href: `#rights` },
  { label: `Cookies and your browser`, href: `#cookies` },
  { label: `Source code`, href: `#source` },
] as const

/** The "In short" points, each with the section that proves it. */
const SUMMARY: readonly (readonly [string, string?])[] = [
  [
    `Whoever runs this copy decides what happens to the data in it. If you don't know who that is, ask the person who gave you this address.`,
    `#who`,
  ],
  [
    `In the app, your household's accounts, transactions and budgets are shown to its members, and to an operator of this copy who opens the app as you see it. The person who runs the server can reach the database behind it.`,
  ],
  [`Pursekin's makers receive nothing from this copy.`, `#services`],
  [
    `You can delete your account in the app, and download your data there if this copy has file storage. Otherwise ask whoever runs it.`,
    `#rights`,
  ],
]

/**
 * `/privacy` with billing off: what the software itself does with data. Everything else is up to the
 * person who runs the copy, so the page promises nothing about backups, places or other keeping.
 */
export function CopyPrivacy({ state }: { state: State }) {
  return (
    <LegalPage
      state={state}
      path="/privacy"
      title={COPY_PRIVACY_HEAD.title}
      headTitle={COPY_PRIVACY_HEAD.title}
      description={COPY_PRIVACY_HEAD.description}
      updated={PRIVACY_HEAD.updated}
      sections={SECTIONS}
      lead={
        <TldrBox
          title="In short"
          items={SUMMARY.map(([text, href]) => (
            <Fragment key={text}>
              {text} {href && (
                <a href={href} class={LINK}>
                  {SECTIONS.find((section) => section.href === href)!.label}
                </a>
              )}
            </Fragment>
          ))}
        />
      }
    >
      <h2 id="who">Who decides about your data</h2>
      <p>
        This copy of Pursekin runs at{" "}
        <a href={state.spaOrigin}>{new URL(state.spaOrigin).host}</a>. Whoever runs it decides what
        happens to the data in it: in the words of data protection law, they are the controller. The
        makers of Pursekin do not run it. If you don't know who does, ask the person who gave you
        this address.
      </p>
      <p>
        Everyone in your household sees its accounts, transactions, transfers, categories, budgets
        and savings goals. What each member may change depends on their role. An app you approve, or
        an API token you create, can read what its access allows.
      </p>
      <p>
        The operators of this copy see in the admin panel each account's details, sign-in records,
        devices and API tokens, and each household's members. They can open and download uploaded
        files, and can open the app as you see it, read-only and for at most 30 minutes.
      </p>
      <OperatorCounts />
      <p>
        The person who runs the server can reach the database and the files. The data is not
        end-to-end encrypted.
      </p>

      <StoredData approval="an operator approves" />
      <h3 class={GROUP}>This website</h3>
      <p>
        The server keeps request logs, which can include your IP address. If you subscribe to its
        newsletter, it keeps your email address and when you confirmed it; the unsubscribe link in
        any of its emails removes it. A blog post's pictures may load from another site, which then
        sees your IP address, as any site you visit does.
      </p>

      <h2 id="services">Outside services this copy can use</h2>
      <p>
        Exchange rates are fetched from the start. Every other service below is used only if the
        person who runs this copy switched it on.
      </p>
      <h3 class={GROUP}>Exchange rates and prices</h3>
      <ul>
        <li>
          Frankfurter and, if switched on, exchangerate-api.com, CoinGecko and Twelve Data receive
          currency codes, coin and security symbols and dates. The request carries no household
          data: no amounts, names or accounts.
        </li>
      </ul>
      <h3 class={GROUP}>Optional services</h3>
      <ul>
        <li>
          <strong>Sign-in with Google or GitHub</strong>: they learn that you signed in to this
          copy.
        </li>
        <li>
          <strong>An email provider</strong>: your email address and each message, such as a sign-in
          code, an invitation or a bill reminder with the bill, its amount and your household.
        </li>
        <li>
          <strong>Telegram</strong>, if you link the bot: what you type to it and what it answers,
          with amounts, account and category names and balances. A linked chat also receives every
          notification the app sends you, such as a bill reminder with its amount.
        </li>
        <li>
          <strong>An AI provider</strong>{" "}
          (OpenAI, DeepSeek or Gemini; a local model through Ollama sends nothing out): a masked
          sample of a bank statement when you ask for it, the figures and category names of an AI
          review your household asked for, and the text of a shop page sent to draft an expense.
        </li>
        <li>
          <strong>A file store and backup storage</strong>: the files you upload, and encrypted
          backups of the data.
        </li>
        <li>
          <strong>Cloudflare Turnstile</strong>: your IP address and details of your browser, on the
          forms for signing in, signing up, resetting a password and subscribing.
        </li>
        <li>
          <strong>Umami</strong>: visits to this website. It can also be set to count a few events
          in the app, such as a sign-up or an invitation: the event's name, this copy's address and
          your browser's language, not your data or the page you are on. Umami's server sees your IP
          address and browser.
        </li>
        <li>
          <strong>An error tracker</strong>{" "}
          (Sentry or one like it): when something breaks, the error's type, message and stack trace,
          and the address of the page or request without its query. A message can quote something
          you entered. Your browser sends the app's errors itself, so the tracker sees your IP
          address. Cookies, headers and form values are not sent.
        </li>
      </ul>
      <p>
        If you allow notifications, your browser's push service (Google, Mozilla or Apple) receives
        your push address and each message, encrypted.
      </p>

      <h2 id="rights">Your copy, corrections and deletion</h2>
      <p>
        To get a copy of your data, choose Download my data in your profile. The app prepares a ZIP
        of JSON and CSV files. It needs file storage: if your profile does not offer it, ask whoever
        runs this copy.
      </p>
      <PersonalExport />
      <p>
        The household's owner can also export the household. You can correct anything you entered in
        the app itself.
      </p>
      <HouseholdExport />
      <p>
        You can delete your account from your profile. A household you own that other people still
        use stops the deletion until you hand it over. A deleted account is hidden at once and
        deleted 7 days later; signing in during those 7 days brings it back. It takes with it the
        households you own, your sessions, your profile and your feedback. What you entered in a
        household someone else owns stays there, shown as entered by "Deleted user". For anything
        else, ask whoever runs this copy.
      </p>

      <CookiesSection />

      <h2 id="source">Source code</h2>
      <p>
        Pursekin is free software under{" "}
        <span class="whitespace-nowrap">AGPL-3.0</span>. Its source code is{" "}
        <a href={REPOSITORY_URL}>on GitHub</a>.
      </p>
    </LegalPage>
  )
}

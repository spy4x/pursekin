// The addresses people write to: one table for their links and their usage event.
import type { ComponentChildren, JSX } from "preact"
import { CONTACT_EMAIL, PRIVACY_EMAIL, REPOSITORY_URL } from "../brand.ts"
import CopyButton from "../islands/copy-button.tsx"
import { useSite } from "../use-site.tsx"

/** What a message is about: the `kind` of the `contact` usage event. */
export type ContactKind = "email" | "privacy" | "bug" | "security"

const ADDRESSES: Record<ContactKind, string> = {
  email: `mailto:${CONTACT_EMAIL}`,
  privacy: `mailto:${PRIVACY_EMAIL}`,
  bug: `${REPOSITORY_URL}/issues`,
  // The subject sets a report apart in the inbox: it has no address of its own.
  security: `mailto:${CONTACT_EMAIL}?subject=Security`,
}

/** Where a message of `kind` goes. */
export function contactAddress(kind: ContactKind): string {
  return ADDRESSES[kind]
}

/** The attributes that count a press on a contact link by its kind, never by what is written. */
export function contactEvent(kind: ContactKind) {
  return { "data-umami-event": `contact`, "data-umami-event-kind": kind }
}

/** An email address inside a sentence: left to right in every language, and it wraps on a phone. */
export function MailLink(
  { kind, children }: { kind: ContactKind; children: ComponentChildren },
): JSX.Element {
  return (
    <a
      href={contactAddress(kind)}
      dir="ltr"
      class="text-primary underline wrap-anywhere"
      {...contactEvent(kind)}
    >
      {children}
    </a>
  )
}

/** The contact address as text, with a button that copies it once JavaScript runs. */
export function CopyAddress(): JSX.Element {
  const { t } = useSite()
  return (
    <p class="flex flex-wrap items-center gap-x-3">
      <span dir="ltr" class="font-medium wrap-anywhere">{CONTACT_EMAIL}</span>
      <CopyButton
        textToCopy={CONTACT_EMAIL}
        text={t.t(`CopyButton.copyLabel`)}
        copyLabel={t.t(`CopyButton.copyLabel`)}
        copiedLabel={t.t(`CopyButton.copiedLabel`)}
        failedLabel={t.t(`CopyButton.failedLabel`)}
        class="min-h-11! noscript:hidden"
      />
    </p>
  )
}

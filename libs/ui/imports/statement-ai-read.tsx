/**
 * The AI read's step above the column choice of a CSV Pursekin does not know (`docs/imports.md`,
 * "Reading an unknown format with AI"): an offer, then a consent panel that shows the masked
 * sample exactly as it would be sent, and only then the send. The column choice below stays usable
 * the whole time: the step is a shortcut, never a gate.
 *
 * @module
 */
import type { JSX } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { Notice } from "@spy4x/preact-ui/notice"
import {
  StatementAiError,
  type StatementAiErrorCode,
  type StatementAiResult,
  type StatementAiSample,
} from "@domain/transactions"
import { aiProviderName } from "../transactions/ai-review.tsx"
import { useAppText } from "../shell/i18n.ts"

/**
 * How the page asks the server for the AI read of the open import. Both throw a
 * `StatementAiError` with the server's code when the server refuses; anything else they throw
 * reads as "did not go through". `send` makes one request per call, with its own idempotency key.
 */
export interface StatementAiPort {
  /** The provider's name, its target key and the masked prompt `send` would send; sends nothing. */
  sample(): Promise<StatementAiSample>
  /** Sends the sample. On `read` the app shows the import being read again. */
  send(provider?: string, target?: string): Promise<StatementAiResult>
}

interface StatementAiReadProps {
  ai: StatementAiPort
  /** The provider the question names, for the offer before the sample says it. */
  provider: string
  /** The page is offline or busy answering. */
  disabled: boolean
  /** Puts a refused reply's guess, in the option keys of an answer, into the column choice. */
  onGuess(guess: Record<string, string>): void
}

type Tone = `info` | `warning`

type Step =
  | { at: `offer` }
  | { at: `loading` }
  | { at: `consent` | `sending`; sample: StatementAiSample }

/** Full width on a phone, as the import page's other buttons. */
const WIDE = `min-h-11 w-full sm:min-h-9 sm:w-auto`

const ERROR_KEYS: Partial<Record<StatementAiErrorCode, string>> = {
  HOUSEHOLD_LIMIT: `ImportStatement.aiHouseholdLimit`,
  SERVER_LIMIT: `ImportStatement.aiServerLimit`,
  PROVIDER_CHANGED: `ImportStatement.aiProviderChanged`,
  PROVIDER_FAILED: `ImportStatement.aiProviderFailed`,
  AI_UNAVAILABLE: `ImportStatement.aiUnavailable`,
}

/** The offer, the consent panel and the outcome's notice; nothing is sent before "Send this sample". */
export function StatementAiRead(
  { ai, provider, disabled, onGuess }: StatementAiReadProps,
): JSX.Element {
  const t = useAppText()
  const offer = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const backToOffer = useRef(false)
  const [step, setStep] = useState<Step>({ at: `offer` })
  const [note, setNote] = useState<{ tone: Tone; text: string } | null>(null)
  const [off, setOff] = useState(false)

  useEffect(() => {
    if (step.at === `consent`) heading.current?.focus()
    if (step.at === `offer` && backToOffer.current) {
      backToOffer.current = false
      offer.current?.focus()
    }
  }, [step.at])

  const close = () => {
    backToOffer.current = true
    setStep({ at: `offer` })
  }

  const failed = (error: unknown, name: string) => {
    const code = error instanceof StatementAiError ? error.code : null
    if (code === `AI_UNAVAILABLE`) setOff(true)
    const key = code ? ERROR_KEYS[code] : undefined
    setNote({
      tone: `warning`,
      text: t.t(key ?? `ImportStatement.aiFailed`, {
        provider: aiProviderName(t, name || null, code === `PROVIDER_FAILED`),
      }),
    })
    close()
  }

  const open = async () => {
    if (step.at !== `offer` || disabled) return
    setNote(null)
    setStep({ at: `loading` })
    try {
      setStep({ at: `consent`, sample: await ai.sample() })
    } catch (error) {
      failed(error, provider)
    }
  }

  const send = async () => {
    if (step.at !== `consent` || disabled) return
    const { sample } = step
    setStep({ at: `sending`, sample })
    try {
      const result = await ai.send(sample.provider, sample.target)
      if (result.status === `refused`) {
        if (result.guess) onGuess(result.guess)
        setNote({
          tone: result.guess ? `info` : `warning`,
          text: t.t(result.guess ? `ImportStatement.aiRefused` : `ImportStatement.aiUnusable`),
        })
      }
      close()
    } catch (error) {
      failed(error, sample.provider)
    }
  }

  if (off) return <AiNotice note={note} />
  const shown = step.at === `consent` || step.at === `sending` ? step.sample : null
  const sending = step.at === `sending`
  return (
    <section class="flex flex-col gap-3" data-e2e="statement-ai">
      {!shown && (
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p class="min-w-0 flex-1 text-sm text-muted wrap-anywhere">
            {t.t(`ImportStatement.aiOffer`, { provider: aiProviderName(t, provider || null) })}
          </p>
          <Button
            ref={offer}
            variant="secondary"
            class={`${WIDE} shrink-0`}
            busy={step.at === `loading`}
            disabled={disabled}
            onClick={open}
            data-e2e="statement-ai-offer"
          >
            {t.t(`ImportStatement.aiOfferButton`)}
          </Button>
        </div>
      )}
      {shown && (
        <div
          class="flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-4"
          data-e2e="statement-ai-consent"
        >
          <h3 ref={heading} tabIndex={-1} class="font-semibold outline-none wrap-anywhere">
            {t.t(`ImportStatement.aiConsentTitle`, {
              provider: aiProviderName(t, shown.provider || null),
            })}
          </h3>
          {shown.prompt === null
            ? (
              <p class="text-sm wrap-anywhere">
                {t.t(`ImportStatement.aiNoCall`, {
                  provider: aiProviderName(t, shown.provider || null),
                })}
              </p>
            )
            : (
              <>
                <p class="text-sm text-muted">{t.t(`ImportStatement.aiMasking`)}</p>
                <pre
                  tabIndex={0}
                  role="region"
                  aria-label={t.t(`ImportStatement.aiSampleLabel`, {
                    provider: aiProviderName(t, shown.provider || null),
                  })}
                  translate={false}
                  dir="ltr"
                  class="max-h-64 overflow-auto whitespace-pre rounded-lg border border-subtle p-3 font-mono text-xs"
                  data-e2e="statement-ai-sample"
                >{shown.prompt}</pre>
              </>
            )}
          <div class="flex flex-col gap-2 sm:flex-row">
            <Button
              class={WIDE}
              busy={sending}
              busyLabel={t.t(`ImportStatement.aiSending`)}
              disabled={disabled}
              onClick={send}
              data-e2e="statement-ai-send"
            >
              {t.t(
                shown.prompt === null ? `ImportStatement.aiReadFile` : `ImportStatement.aiSend`,
              )}
            </Button>
            <Button
              variant="secondary"
              class={WIDE}
              disabled={sending || disabled}
              onClick={close}
            >
              {t.t(`ImportStatement.aiCancel`)}
            </Button>
          </div>
        </div>
      )}
      <AiNotice note={note} />
    </section>
  )
}

function AiNotice({ note }: { note: { tone: Tone; text: string } | null }): JSX.Element | null {
  if (!note) return null
  return (
    <Notice tone={note.tone} class="wrap-anywhere" data-e2e="statement-ai-notice">
      {note.text}
    </Notice>
  )
}

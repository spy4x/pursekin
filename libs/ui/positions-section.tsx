import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { useFormat } from "@spy4x/preact-ui/format"
import { Link } from "@spy4x/preact-ui/link"
import { ListCard, ListEmpty } from "./notes-screen.tsx"
import { goalAmount } from "./goal-parts.ts"
import type { PositionRow } from "./position-parts.ts"
import { IMPORT_PATHS, type Navigate, POSITION_PATHS } from "./progressive.tsx"
import { POSITION_IMPORT_KIND } from "@domain/positions"
import { useAppText } from "./i18n.ts"
import { type Message, messageText } from "./message.ts"

export interface PositionsSectionProps {
  accountId: string
  positions: readonly PositionRow[]
  loading: boolean
  /** A failed read. */
  listError: Message | null
  /** An editor or above: adds a position. A viewer reads the list and opens a position as text. */
  canWrite: boolean
  navigate?: Navigate
}

/**
 * What an investment account holds, below its editor on the account's page: one row per position,
 * each a link to the position's page, and "Add position" for an editor.
 */
export function PositionsSection(props: PositionsSectionProps): JSX.Element {
  const { accountId, canWrite, navigate } = props
  const t = useAppText()
  const add = POSITION_PATHS.new(accountId)
  return (
    <section aria-labelledby="positions-title" class="flex flex-col gap-2" data-e2e="positions">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="positions-title"
          class="px-1 text-xs font-semibold uppercase tracking-wide text-muted"
        >
          {t.t(`Positions.title`)}
        </h2>
        {canWrite && (
          <div class="flex flex-wrap gap-2">
            <Button
              href={IMPORT_PATHS.new(POSITION_IMPORT_KIND.id, { accountId })}
              navigate={navigate}
              variant="outline"
              class="min-h-11 sm:min-h-9"
              data-e2e="position-import"
            >
              {t.t(`Positions.importCsv`)}
            </Button>
            {props.positions.length > 0 && (
              <Button
                href={add}
                navigate={navigate}
                variant="outline"
                class="min-h-11 sm:min-h-9"
                data-e2e="position-add"
              >
                {t.t(`Positions.add`)}
              </Button>
            )}
          </div>
        )}
      </div>
      <ErrorState message={messageText(t, props.listError)} />
      {props.positions.length === 0
        ? (
          <div data-e2e="positions-empty">
            <ListEmpty
              title={props.loading ? t.t(`Positions.loading`) : t.t(`Positions.empty`)}
              description={props.loading || !canWrite ? undefined : t.t(`Positions.emptyHint`)}
              action={!props.loading && canWrite && (
                <Button
                  href={add}
                  navigate={navigate}
                  class="min-h-11 sm:min-h-9"
                  data-e2e="position-add-empty"
                >
                  {t.t(`Positions.add`)}
                </Button>
              )}
            />
          </div>
        )
        : (
          <ListCard dataE2E="positions-list">
            {props.positions.map((position) => (
              <PositionItem
                key={position.id}
                accountId={accountId}
                position={position}
                navigate={navigate}
              />
            ))}
          </ListCard>
        )}
    </section>
  )
}

/** One position: its ticker, then its quantity, exchange, currency and average cost. */
function PositionItem(
  { accountId, position, navigate }: {
    accountId: string
    position: PositionRow
    navigate?: Navigate
  },
): JSX.Element {
  const t = useAppText()
  const { locale } = useFormat()
  const meta = [
    position.quantity,
    position.exchange,
    position.currency,
    position.averageCost !== null && t.t(`Positions.averageCost`, {
      price: goalAmount(position.averageCost, position.currency, locale),
    }),
  ].filter(Boolean).join(` · `)
  return (
    <li data-e2e={`position-${position.id}`}>
      <Link
        href={POSITION_PATHS.position(accountId, position.id)}
        navigate={navigate}
        class="flex min-h-14 w-full flex-col gap-1 px-4 py-3 hover:bg-hover focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:px-6"
        data-e2e="position-link"
      >
        <span class="min-w-0 break-words font-medium" data-e2e="position-ticker">
          <bdi>{position.ticker}</bdi>
        </span>
        <span class="min-w-0 break-words text-sm text-muted" data-e2e="position-meta">{meta}</span>
      </Link>
    </li>
  )
}

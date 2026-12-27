import type { JSX } from "preact"
import { type HoldingPrice, lastTradingDay, positionValue } from "@domain/positions"
import { Button } from "@spy4x/preact-ui/button"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { useFormat } from "@spy4x/preact-ui/format"
import { Link } from "@spy4x/preact-ui/link"
import { ListCard, ListEmpty } from "../notes/notes-screen.tsx"
import { goalAmount } from "../goals/goal-parts.ts"
import type { PositionRow } from "./position-parts.ts"
import { IMPORT_PATHS, type Navigate, POSITION_PATHS } from "../shell/progressive.tsx"
import { POSITION_IMPORT_KIND } from "@domain/positions"
import { useAppText } from "../shell/i18n.ts"
import { type Message, messageText } from "../shell/message.ts"

export interface PositionsSectionProps {
  accountId: string
  positions: readonly PositionRow[]
  /** The stored price of each holding the positions name that has one. */
  prices: readonly HoldingPrice[]
  /** The moment on screen: a price older than the last trading day before it is called older. */
  now: Date
  loading: boolean
  /** A failed read. */
  listError: Message | null
  /** An editor or above: adds a position. A viewer reads the list and opens a position as text. */
  canWrite: boolean
  navigate?: Navigate
}

/**
 * What an investment account holds, below its editor on the account's page: one row per position,
 * each a link to the position's page with its value at the stored price and that price's date,
 * and "Add position" for an editor.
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
                price={props.prices.find((price) =>
                  price.ticker === position.ticker && price.exchange === (position.exchange ?? ``)
                )}
                staleBefore={lastTradingDay(props.now)}
                navigate={navigate}
              />
            ))}
          </ListCard>
        )}
    </section>
  )
}

/**
 * One position: its ticker, then its quantity, exchange, currency and average cost, then its value
 * in its price's currency with the price's date, or why there is no value.
 */
function PositionItem(
  { accountId, position, price, staleBefore, navigate }: {
    accountId: string
    position: PositionRow
    price: HoldingPrice | undefined
    staleBefore: string
    navigate?: Navigate
  },
): JSX.Element {
  const t = useAppText()
  const format = useFormat()
  const { locale } = format
  const value = positionValue(position.quantity, price ?? null)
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
        {value.priced
          ? (
            <>
              <span class="min-w-0 break-words font-medium" data-e2e="position-value">
                {goalAmount(value.value, value.currency, locale)}
              </span>
              <span class="min-w-0 break-words text-sm text-muted" data-e2e="position-price-date">
                {t.t(`Positions.priceOf`, { date: format.utc().date(value.date) })}
              </span>
              {value.date < staleBefore && (
                <span
                  class="min-w-0 break-words text-sm text-warning"
                  data-e2e="position-price-old"
                >
                  {t.t(`Positions.priceOld`)}
                </span>
              )}
            </>
          )
          : (
            <span class="min-w-0 break-words text-sm text-muted" data-e2e="position-no-value">
              {value.reason === `too-large` ? t.t(`Positions.tooLarge`) : t.t(`Positions.noPrice`)}
            </span>
          )}
      </Link>
    </li>
  )
}

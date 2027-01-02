import type { JSX, RefObject } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { IconTrashBin } from "@spy4x/preact-icons"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import { amountDecimals } from "@domain/money"
import { TRANSACTION_AMOUNT_MAX, TRANSACTION_PARTS_MAX } from "@domain/transactions"
import { useAppText } from "../shell/i18n.ts"
import { type Message, messageText } from "../shell/message.ts"
import type { categoryGroups, TransactionEditorValue } from "./transaction-editor-screen.tsx"
import { clearedAmountHint, type TransactionCategory } from "./transaction-parts.tsx"

type Groups = ReturnType<typeof categoryGroups>

/** A part with nothing chosen yet. */
export const NEW_PART = { categoryId: null, amount: null }

/** The ring of a message that takes the focus after a refused save, pressed with a mouse or not. */
const FOCUS_RING =
  `rounded-lg focus:outline-hidden focus:ring-2 focus:ring-focus focus:ring-offset-2 focus:ring-offset-focus`

/** The ids of a part's two fields; the first part's category is the entry's own field. */
const categoryField = (at: number) =>
  at === 0 ? `transaction-category` : `transaction-part-category-${at}`
const amountField = (at: number) => `transaction-part-amount-${at}`

/** The select's value: a deleted category, or one of the other kind, is no option, so none. */
export function categoryValue(id: string | null, groups: Groups): string {
  return [...groups.own, ...groups.refund].some((category) => category.id === id) ? id! : ""
}

/** The options of a category select: the placeholder, the kind's categories, then refunds. */
export function CategoryOptions({ groups }: { groups: Groups }): JSX.Element {
  const t = useAppText()
  return (
    <>
      <option value="">{t.t(`TransactionEditor.chooseCategory`)}</option>
      {groups.own.map((category) => (
        <option key={category.id} value={category.id}>{category.label}</option>
      ))}
      {groups.refund.length > 0 && (
        <optgroup label={t.t(`TransactionEditor.refundGroup`)}>
          {groups.refund.map((category) => (
            <option key={category.id} value={category.id}>{category.label}</option>
          ))}
        </optgroup>
      )}
    </>
  )
}

/**
 * What the editor knows about the split: whether the entry is split, how much is left to assign,
 * each part's options and what is wrong with it, whether a save may go on, and the changes that open,
 * edit and close the parts. `groups` lists every part's chosen category; `known` is the
 * household's categories, empty until they are read. `fields` is the editor's field container,
 * where the focus that follows a change is looked up.
 */
export function useSplit(
  value: TransactionEditorValue,
  groups: Groups,
  known: readonly TransactionCategory[],
  change: (next: Partial<TransactionEditorValue>) => void,
  fields: RefObject<HTMLElement>,
) {
  const { locale } = useFormat()
  const split = value.parts.length > 0
  // The first part is the entry's own category, as the server reads it: its row shows that one.
  const categories = value.parts.map((part, at) => at === 0 ? value.categoryId : part.categoryId)
  const duplicate = (at: number) =>
    categories[at] !== null && categories.indexOf(categories[at]) < at
  const left = value.amount === null
    ? null
    : value.amount - value.parts.reduce((sum, part) => sum + (part.amount ?? 0), 0)
  const archived = new Set(known.filter((item) => item.archived).map((item) => item.id))
  // A row is offered the live categories and its own archived one, never another row's.
  const rowGroups = categories.map((own): Groups => {
    const fits = (item: { id: string }) => item.id === own || !archived.has(item.id)
    return { own: groups.own.filter(fits), refund: groups.refund.filter(fits) }
  })
  // A category that is no option in its row (deleted, or of the other kind) counts as none.
  const offered = (at: number) => categoryValue(categories[at], rowGroups[at]) !== ""
  // How often Save was refused since the rows last changed: what is missing is no error before.
  const [refusals, setRefusals] = useState(0)
  const refused = refusals > 0
  const problem = (at: number) => {
    if (duplicate(at)) return `TransactionEditor.partDuplicate` as const
    if (offered(at)) return null
    if (categories[at] !== null && known.length > 0) {
      return `TransactionMessages.categoryGone` as const
    }
    return refused ? `TransactionMessages.categoryRequired` as const : null
  }
  const amountMissing = (at: number) => refused && !value.parts[at].amount
  const invalid = split && (left !== 0 ||
    value.parts.some((part) => !part.amount) ||
    categories.some((_, at) => !offered(at) || duplicate(at)))
  const money = (amount: number) =>
    formatMoney(amount, value.currency!, locale, { decimals: amountDecimals(value.currency!) })
  const setPart = (at: number, next: Partial<TransactionEditorValue["parts"][number]>) =>
    change({
      parts: value.parts.map((part, index) => {
        if (index !== at) return part
        const changed = { ...part, ...next }
        if (next.amount !== undefined) delete changed.clearedAmount
        return changed
      }),
    })
  // The pressed button leaves the page, so the focus goes to what takes its place.
  const focusAfter = useRef<string | null>(null)
  /** Whether a save may go on; an unfinished split says what it lacks and takes the focus there. */
  const ready = () => {
    if (!invalid) return true
    setRefusals((count) => count + 1)
    // Without a total there is nothing to add up to: the save itself refuses and names that field.
    const total = value.currency === null
      ? `transaction-currency`
      : value.amount
      ? null
      : `transaction-amount`
    const lacking = value.parts.flatMap((part, at) => [
      ...(!offered(at) || duplicate(at) ? [categoryField(at)] : []),
      ...(part.amount ? [] : [amountField(at)]),
    ])
    focusAfter.current = `#${total ?? lacking[0] ?? `transaction-parts-left`}`
    return total !== null
  }
  const open = () => {
    setRefusals(0)
    focusAfter.current = `#transaction-category`
    change({ parts: [{ categoryId: value.categoryId, amount: null }, NEW_PART] })
  }
  const close = () => {
    focusAfter.current = `#transaction-category`
    change({ parts: [] })
  }
  const add = () => {
    setRefusals(0)
    focusAfter.current = `#${categoryField(value.parts.length)}`
    change({ parts: [...value.parts, NEW_PART] })
  }
  const remove = (at: number) => {
    setRefusals(0)
    const rest = value.parts.filter((_, index) => index !== at)
    // One part left is no split. Removing the first hands the entry's category to the next.
    focusAfter.current = rest.length < 2
      ? `#transaction-category`
      : `[data-e2e=transaction-part-remove-${Math.min(at, rest.length - 1)}]`
    change({
      parts: rest.length < 2 ? [] : rest,
      ...(at === 0 ? { categoryId: rest[0].categoryId } : {}),
    })
  }
  useEffect(() => {
    if (focusAfter.current) fields.current?.querySelector<HTMLElement>(focusAfter.current)?.focus()
    focusAfter.current = null
  }, [value.parts.length, refusals])
  return {
    split,
    categories,
    rowGroups,
    problem,
    amountMissing,
    refused,
    left,
    ready,
    money,
    setPart,
    open,
    close,
    add,
    remove,
  }
}

/** The parts of a split entry: a category and an amount per row, what is left, and the controls. */
export function SplitParts(props: {
  value: TransactionEditorValue
  split: ReturnType<typeof useSplit>
  change: (next: Partial<TransactionEditorValue>) => void
  error: Message | null
}): JSX.Element {
  const { value, split } = props
  const { left, setPart } = split
  // The rows say themselves which category or amount is missing.
  const error = [`TransactionMessages.categoryRequired`, `TransactionMessages.amountRequired`]
      .some((named) => named === props.error)
    ? null
    : props.error
  const { locale } = useFormat()
  const t = useAppText()
  return (
    <fieldset class="flex min-w-0 flex-col gap-4" data-e2e="transaction-parts">
      <legend class="mb-2 text-sm font-medium">{t.t(`TransactionEditor.splitTitle`)}</legend>
      {value.parts.map((part, at) => {
        const problem = split.problem(at)
        const groups = split.rowGroups[at]
        return (
          <div
            key={at}
            class="flex flex-col gap-3 border-t border-subtle pt-4 [&:nth-child(2)]:border-t-0 [&:nth-child(2)]:pt-0"
            data-e2e="transaction-part"
          >
            <Field
              id={categoryField(at)}
              label={t.t(`TransactionEditor.partCategory`, { number: at + 1 })}
              error={problem === null ? null : t.t(problem)}
              required
            >
              {(wiring) => (
                <select
                  id={wiring.id}
                  aria-describedby={wiring["aria-describedby"]}
                  aria-invalid={problem !== null}
                  aria-required="true"
                  class="pc-select"
                  data-e2e={categoryField(at)}
                  value={categoryValue(split.categories[at], groups)}
                  onChange={(e) => {
                    const categoryId = e.currentTarget.value || null
                    return at === 0 ? props.change({ categoryId }) : setPart(at, { categoryId })
                  }}
                >
                  <CategoryOptions groups={groups} />
                </select>
              )}
            </Field>
            <div class="flex items-start gap-2">
              <div class="min-w-0 flex-1">
                <Field
                  id={amountField(at)}
                  label={t.t(`TransactionEditor.partAmount`, { number: at + 1 })}
                  error={split.amountMissing(at) ? t.t(`TransactionMessages.amountRequired`) : null}
                  {...clearedAmountHint(t, locale, part, value.currency)}
                  required
                >
                  {(wiring) => (
                    <MoneyInput
                      id={wiring.id}
                      aria-describedby={wiring["aria-describedby"]}
                      aria-invalid={split.amountMissing(at)}
                      value={value.currency === null ? null : part.amount}
                      onChange={(amount) => setPart(at, { amount })}
                      currency={value.currency ?? ""}
                      decimals={value.currency === null
                        ? undefined
                        : amountDecimals(value.currency)}
                      disabled={value.currency === null}
                      min={0}
                      max={TRANSACTION_AMOUNT_MAX}
                      placeholder="0"
                      invalidMessage={t.t(`AccountEditor.amountInvalid`)}
                      tooLargeMessage={t.t(`AccountEditor.amountTooLarge`)}
                      rangeMessage={() => t.t(`AccountEditor.amountTooLarge`)}
                      decimalsMessage={(decimals) =>
                        decimals === 0
                          ? t.t(`AccountEditor.amountNoDecimals`, {
                            currency: value.currency ?? "",
                          })
                          : t.t(`AccountEditor.amountDecimals`, {
                            count: decimals,
                            currency: value.currency ?? "",
                          })}
                    />
                  )}
                </Field>
              </div>
              <Button
                variant="icon"
                // Level with the field under its label, also when a message grows below the field.
                class="mt-8"
                aria-label={t.t(`TransactionEditor.partRemove`, { number: at + 1 })}
                data-e2e={`transaction-part-remove-${at}`}
                onClick={() => split.remove(at)}
              >
                <IconTrashBin />
              </Button>
            </div>
          </div>
        )
      })}
      <p
        // Focused by a refused save when only the total is wrong.
        id="transaction-parts-left"
        tabIndex={-1}
        class={`-mx-1 px-1 text-sm ${FOCUS_RING} ${
          left !== null && (left < 0 || (left > 0 && split.refused)) ? `text-danger` : `text-muted`
        }`}
        aria-live="polite"
        data-e2e="transaction-parts-left"
      >
        {left === null || value.currency === null
          ? ``
          : left < 0
          ? t.t(`TransactionEditor.partsOver`, { amount: split.money(-left) })
          : t.t(`TransactionEditor.partsLeft`, { amount: split.money(left) })}
      </p>
      {error && (
        // Focused after a refused save, so the reason and the split's buttons are in view.
        <div
          id="transaction-parts-error"
          tabIndex={-1}
          class={FOCUS_RING}
        >
          <ErrorState message={messageText(t, error)} />
        </div>
      )}
      <div class="flex flex-wrap gap-2">
        {value.parts.length < TRANSACTION_PARTS_MAX && (
          <Button variant="outline" data-e2e="transaction-part-add" onClick={split.add}>
            {t.t(`TransactionEditor.partAdd`)}
          </Button>
        )}
        <Button variant="ghost" data-e2e="transaction-unsplit" onClick={split.close}>
          {t.t(`TransactionEditor.unsplit`)}
        </Button>
      </div>
    </fieldset>
  )
}

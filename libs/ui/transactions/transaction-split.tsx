import type { JSX, RefObject } from "preact"
import { useEffect, useRef } from "preact/hooks"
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
 * each part's options and what is wrong with its category, whether Save must wait, and the changes
 * that open, edit and close the parts. `groups` lists every part's chosen category; `known` is the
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
  const problem = (at: number) => {
    if (duplicate(at)) return `TransactionEditor.partDuplicate` as const
    if (categories[at] !== null) {
      return offered(at) || known.length === 0 ? null : `TransactionMessages.categoryGone` as const
    }
    // A part nobody has filled in yet is not an error.
    return value.parts[at].amount === null ? null : `TransactionMessages.categoryRequired` as const
  }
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
  const open = () => {
    focusAfter.current = `#transaction-category`
    change({ parts: [{ categoryId: value.categoryId, amount: null }, NEW_PART] })
  }
  const close = () => {
    focusAfter.current = `#transaction-category`
    change({ parts: [] })
  }
  const add = () => {
    focusAfter.current = `#transaction-part-category-${value.parts.length}`
    change({ parts: [...value.parts, NEW_PART] })
  }
  const remove = (at: number) => {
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
  }, [value.parts.length])
  return {
    split,
    categories,
    rowGroups,
    problem,
    left,
    invalid,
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
              id={at === 0 ? "transaction-category" : `transaction-part-category-${at}`}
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
                  data-e2e={at === 0 ? "transaction-category" : `transaction-part-category-${at}`}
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
            <div class="flex items-end gap-2">
              <div class="min-w-0 flex-1">
                <Field
                  id={`transaction-part-amount-${at}`}
                  label={t.t(`TransactionEditor.partAmount`, { number: at + 1 })}
                  {...clearedAmountHint(t, locale, part, value.currency)}
                  required
                >
                  {(wiring) => (
                    <MoneyInput
                      id={wiring.id}
                      aria-describedby={wiring["aria-describedby"]}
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
        class={`text-sm ${left !== null && left < 0 ? `text-danger` : `text-muted`}`}
        aria-live="polite"
        data-e2e="transaction-parts-left"
      >
        {left === null || value.currency === null
          ? ``
          : left < 0
          ? t.t(`TransactionEditor.partsOver`, { amount: split.money(-left) })
          : t.t(`TransactionEditor.partsLeft`, { amount: split.money(left) })}
      </p>
      {props.error && (
        // Focused after a refused save, so the reason and the split's buttons are in view.
        <div
          id="transaction-parts-error"
          tabIndex={-1}
          class="rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-focus"
        >
          <ErrorState message={messageText(t, props.error)} />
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

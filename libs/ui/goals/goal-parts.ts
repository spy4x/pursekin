import { isolate } from "@spy4x/preact-ui/bdi"
import { formatMoney } from "@spy4x/platform/universal/money"
import { type CurrencyOption, currencyOptions } from "@spy4x/platform/universal/money-core"
import type { GoalFields } from "@domain/goals"
import { amountDecimals } from "@domain/money"
import type { Message } from "../shell/message.ts"

/** A savings goal as the screens draw it; amounts in the currency's smallest unit. */
export interface GoalRow {
  id: string
  name: string
  targetAmount: number
  savedAmount: number
  currency: string
  /** `YYYY-MM-DD`, or `null` for none. */
  targetDate: string | null
  version: number
}

/** How far a goal is: the whole percent saved, capped at 100, and what is still missing. */
export interface GoalProgress {
  percent: number
  reached: boolean
  left: number
}

/** Saved over target, rounded down so a goal shows 100% only once it is reached. */
export function goalProgress(saved: number, target: number): GoalProgress {
  const reached = saved >= target
  return {
    percent: reached ? 100 : Math.floor((saved * 100) / target),
    reached,
    left: reached ? 0 : target - saved,
  }
}

/** An amount in its own currency's decimals (8 for a coin), kept in its own direction. */
export function goalAmount(amount: number, currency: string, locale: string): string {
  return isolate(formatMoney(amount, currency, locale, { decimals: amountDecimals(currency) }))
}

/** The editor's fields as typed: an amount not typed yet is `null`, no target date is `""`. */
export interface GoalEditorValue {
  name: string
  targetAmount: number | null
  savedAmount: number | null
  currency: string
  targetDate: string
}

/** What the editor says is wrong, under each field and above the buttons. */
export interface GoalEditorErrors {
  name: Message | null
  targetAmount: Message | null
  savedAmount: Message | null
  currency: Message | null
  targetDate: Message | null
  form: Message | null
}

export const NO_GOAL_ERRORS: GoalEditorErrors = {
  name: null,
  targetAmount: null,
  savedAmount: null,
  currency: null,
  targetDate: null,
  form: null,
}

/**
 * The currencies a goal can be in, named in `language`: ISO 4217 codes only, since `goal.create`
 * and `goal.update` check the code as one and would refuse a coin.
 */
export function goalCurrencyOptions(language: string): CurrencyOption[] {
  return currencyOptions(language, [])
}

/** What a new goal starts from: nothing saved yet, in the household's main currency. */
export function newGoalValue(currency: string): GoalEditorValue {
  return { name: ``, targetAmount: null, savedAmount: 0, currency, targetDate: `` }
}

export function goalValueOf(goal: GoalRow): GoalEditorValue {
  return {
    name: goal.name,
    targetAmount: goal.targetAmount,
    savedAmount: goal.savedAmount,
    currency: goal.currency,
    targetDate: goal.targetDate ?? ``,
  }
}

/** The fields the server would refuse before it is asked: no name, or no target above zero. */
export function goalErrors(value: GoalEditorValue): GoalEditorErrors {
  return {
    ...NO_GOAL_ERRORS,
    name: value.name.trim() ? null : `GoalMessages.name`,
    targetAmount: (value.targetAmount ?? 0) >= 1 ? null : `GoalMessages.target`,
  }
}

export function hasGoalErrors(errors: GoalEditorErrors): boolean {
  return Object.values(errors).some((error) => error !== null)
}

/** The fields a create or an update sends: an empty saved amount is zero, no date is `null`. */
export function goalRequest(value: GoalEditorValue): GoalFields {
  return {
    name: value.name.trim(),
    targetAmount: value.targetAmount ?? 0,
    savedAmount: value.savedAmount ?? 0,
    currency: value.currency,
    targetDate: value.targetDate || null,
  }
}

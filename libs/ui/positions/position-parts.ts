import type { PositionFields } from "@domain/positions"
import { type CurrencyOption, currencyOptions } from "@spy4x/platform/universal/money-core"
import type { Message } from "../shell/message.ts"

/** A position as the screens draw it; the average cost is in the currency's smallest unit. */
export interface PositionRow {
  id: string
  ticker: string
  exchange: string | null
  /** The server's text: `"12.50"` comes back as `"12.5"`. */
  quantity: string
  currency: string
  averageCost: number | null
  version: number
}

/** The editor's fields as typed: no exchange is `""`, no average cost `null`. */
export interface PositionEditorValue {
  ticker: string
  exchange: string
  quantity: string
  currency: string
  averageCost: number | null
}

/** What the editor says is wrong, under each field and above the buttons. */
export interface PositionEditorErrors {
  ticker: Message | null
  exchange: Message | null
  quantity: Message | null
  currency: Message | null
  averageCost: Message | null
  form: Message | null
}

export const NO_POSITION_ERRORS: PositionEditorErrors = {
  ticker: null,
  exchange: null,
  quantity: null,
  currency: null,
  averageCost: null,
  form: null,
}

/** The currencies a position can be in: ISO 4217 codes, as `position.create` checks. */
export function positionCurrencyOptions(language: string): CurrencyOption[] {
  return currencyOptions(language, [])
}

/** What a new position starts from: nothing typed, in the account's currency. */
export function newPositionValue(currency: string): PositionEditorValue {
  return { ticker: ``, exchange: ``, quantity: ``, currency, averageCost: null }
}

export function positionValueOf(position: PositionRow): PositionEditorValue {
  return {
    ticker: position.ticker,
    exchange: position.exchange ?? ``,
    quantity: position.quantity,
    currency: position.currency,
    averageCost: position.averageCost,
  }
}

/**
 * The fields a create or an update sends: ticker and exchange upper-cased, no exchange is `null`,
 * the quantity the text as typed (the server checks and normalises it).
 */
export function positionRequest(value: PositionEditorValue): PositionFields {
  return {
    ticker: value.ticker.trim().toUpperCase(),
    exchange: value.exchange.trim().toUpperCase() || null,
    quantity: value.quantity.trim(),
    currency: value.currency,
    averageCost: value.averageCost,
  }
}

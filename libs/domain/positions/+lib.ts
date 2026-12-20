import { type Type, type } from "arktype"
import type { Command, Query } from "@spy4x/platform/cqrs"
import type { Actor } from "@domain/identity"
import {
  canMutateNotes,
  canRead,
  type GroupImportIssue,
  type GroupRole,
  plainEntryProblem,
} from "@domain/groups"
import type { ImportKindLimits } from "@domain/imports"
import { amountDecimals } from "@domain/money"
import { convertMoney, currencyCode } from "@spy4x/platform/universal/money"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { type FieldErrors, fieldErrors } from "@spy4x/validation"

/**
 * Positions: what an investment account holds ("12.5 units of VWRL on LSE, bought at 98.40 USD on
 * average"). A position belongs to one account of a household, copied from the goals shape
 * (`docs/aggregates.md`). Every member reads a household's positions and an editor or above writes
 * them. A position has no price or value here: it only records what was bought.
 */

/**
 * The most live positions one account holds. Its positions are read as one list with no cursor,
 * so without a cap one editor could make that read as large as they like for every member.
 */
export const POSITION_MAX_PER_ACCOUNT = 500

/**
 * The positions import kind's limits (`docs/imports.md`, "The positions kind"): a `.csv` or `.txt`
 * file of at most 1 MiB and as many rows as an account holds. The server's kind
 * (`libs/server/positions/position-import.ts`) and the import page both read them.
 */
export const POSITION_IMPORT_KIND: ImportKindLimits = {
  id: `positions`,
  accept: [`.csv`, `.txt`],
  maxBytes: 1024 * 1024,
  maxRows: POSITION_MAX_PER_ACCOUNT,
}

/** The largest average cost, in the currency's smallest unit: the column's `CHECK` has the same. */
export const POSITION_COST_MAX = Number.MAX_SAFE_INTEGER

/** The outbox event kinds a position change is recorded under, on the group's change log. */
export const POSITION_EVENTS = {
  created: "position.created",
  updated: "position.updated",
  deleted: "position.deleted",
} as const

export type PositionErrorCode =
  | "GROUP_NOT_FOUND"
  | "ID_ALREADY_EXISTS"
  | "INVALID_REQUEST"
  | "POSITION_ACCOUNT_INVALID"
  | "POSITION_DUPLICATE"
  | "POSITION_LIMIT_REACHED"
  | "POSITION_NOT_FOUND"
  | "ROLE_INSUFFICIENT"
  | "VERSION_CONFLICT"

export class PositionError extends Error {
  constructor(
    public readonly code: PositionErrorCode,
    message: string,
    /** Each failed field's code and rule, when a schema refused the request. */
    public readonly fields?: FieldErrors,
  ) {
    super(message)
    this.name = "PositionError"
  }
}

/**
 * An update or delete named a version the position has moved past. It carries the version the
 * position is at now, so the client can reread it instead of overwriting a change it never saw.
 */
export class PositionVersionConflictError extends PositionError {
  constructor(public readonly currentVersion: number) {
    super("VERSION_CONFLICT", "The position was changed by someone else")
    this.name = "PositionVersionConflictError"
  }
}

/**
 * Throws `POSITION_LIMIT_REACHED` when an account that just gained a position holds more than
 * {@link POSITION_MAX_PER_ACCOUNT} live ones. `count` is counted after the write, in the write's
 * own transaction, which then takes the write back.
 */
export function assertPositionRoom(count: number): void {
  if (count > POSITION_MAX_PER_ACCOUNT) {
    throw new PositionError(
      "POSITION_LIMIT_REACHED",
      `An account can hold at most ${POSITION_MAX_PER_ACCOUNT} positions`,
    )
  }
}

/** One position as the API returns it. */
export interface Position {
  id: string
  groupId: string
  accountId: string
  /** Upper case: `VWRL`, `BRK.B`. */
  ticker: string
  /** The price source's exchange name, upper case (`NASDAQ`), or `null` for none. */
  exchange: string | null
  /**
   * How many units, as an exact decimal string without trailing zeros (`"12.5"`, `"3"`): never a
   * float, so eight fraction digits survive the round trip.
   */
  quantity: string
  /** An ISO 4217 code: the currency the position trades in. */
  currency: string
  /** The average price paid per unit in `currency`'s smallest unit, or `null` when unknown. */
  averageCost: number | null
  /** Starts at 1 and grows by one with every change; an update or delete must name it. */
  version: number
  /** The group's change sequence this position was last written at, as a decimal string. */
  changeSequence: string
  createdByUserId: number | null
  updatedByUserId: number | null
  createdAt: Date
  updatedAt: Date
  /** `null` while live; set once the position is deleted. */
  deletedAt: Date | null
}

// #region Request schemas
/** At most 12 integer and 8 fraction digits: what `NUMERIC(20,8)` holds. No sign or exponent. */
const QUANTITY_PATTERN = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/
const TICKER_PATTERN = /^[A-Z0-9][A-Z0-9.-]{0,15}$/
const EXCHANGE_PATTERN = /^[A-Z0-9][A-Z0-9 ._-]{0,31}$/

const quantity: Type<string> = type(`string`).narrow((value, ctx) =>
  (QUANTITY_PATTERN.test(value) && /[1-9]/.test(value)) ||
  ctx.mustBe(`a decimal above zero with at most 12 integer and 8 fraction digits`)
)
const ticker: Type<string> = type(`string`).narrow((value, ctx) =>
  TICKER_PATTERN.test(value) || ctx.mustBe(`1 to 16 upper-case letters, digits, dots or dashes`)
)
const exchange: Type<string | null> = type(`string`).narrow((value, ctx) =>
  EXCHANGE_PATTERN.test(value) || ctx.mustBe(`1 to 32 upper-case letters, digits or . _ - spaces`)
).or(`null`)
const costField = type(`0 <= number.integer <= ${POSITION_COST_MAX}`).or(`null`)

const versionField = { version: "number.integer >= 1" } as const
const groupIdField = { groupId: UUID_PATTERN } as const
const positionIdField = { id: UUID_PATTERN } as const
const positionFields = {
  ticker,
  exchange,
  quantity,
  currency: currencyCode,
  averageCost: costField,
} as const

/** The fields of one position, as an import row checks them (see {@link parsePositionRequest}). */
export const positionFieldsSchema = type({ ...positionFields, "+": "reject" })

/**
 * The `position.create` payload: a client-made id, so a retry cannot create a second position. No
 * exchange and no average cost, or `null`, is none.
 */
export const positionCreatePayloadSchema = type({
  ...groupIdField,
  ...positionIdField,
  accountId: UUID_PATTERN,
  ticker,
  "exchange?": exchange,
  quantity,
  currency: currencyCode,
  "averageCost?": costField,
  "+": "reject",
})
/** The `position.update` payload: every field as it should read, and the version edited. */
export const positionUpdatePayloadSchema = type({
  ...groupIdField,
  ...positionIdField,
  ...positionFields,
  ...versionField,
  "+": "reject",
})
/** The `position.delete` payload: the version the person saw when deleting. */
export const positionDeletePayloadSchema = type({
  ...groupIdField,
  ...positionIdField,
  ...versionField,
  "+": "reject",
})
/** The `position.list` payload: an account's positions are one list, so there is no cursor. */
export const positionListPayloadSchema = type({
  ...groupIdField,
  accountId: UUID_PATTERN,
  "+": "reject",
})

/**
 * Drops the trailing zeros of a decimal string: `"12.50"` is `"12.5"` and `"3.00"` is `"3"`. It
 * is the text a request is stored and answered with, whatever zeros the client typed.
 */
export function normalizeQuantity(text: string): string {
  return text.includes(`.`) ? text.replace(/\.?0+$/, ``) : text
}

/**
 * Validates `value` against `schema` and normalises its quantity with {@link normalizeQuantity}.
 * Throws `PositionError("INVALID_REQUEST")`.
 */
export function parsePositionRequest<S extends Type<object>>(
  schema: S,
  value: unknown,
): S["infer"] {
  const result = schema(value)
  if (result instanceof type.errors) {
    throw new PositionError("INVALID_REQUEST", result.summary, fieldErrors(result))
  }
  const parsed = result as S["infer"] & { quantity?: string }
  if (parsed.quantity === undefined) return parsed
  return { ...parsed, quantity: normalizeQuantity(parsed.quantity) }
}
// #endregion Request schemas

// #region Export file
/**
 * One live position in a household's export file: its account by its id in the same file, what the
 * household wrote and when. Every field is required, a missing exchange or average cost as `null`.
 * Never a person, a version or a deleted position.
 */
export const positionExportEntrySchema = type({
  ...positionIdField,
  accountId: UUID_PATTERN,
  ...positionFields,
  createdAt: `string.date.iso.parse`,
  updatedAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type PositionExportEntry = typeof positionExportEntrySchema.infer

/** What a refusal calls each field of a position in a file. */
const POSITION_EXPORT_LABELS = {
  id: `id`,
  accountId: `account`,
  ticker: `ticker`,
  exchange: `exchange`,
  quantity: `quantity`,
  currency: `currency`,
  averageCost: `average cost`,
  createdAt: `creation date`,
  updatedAt: `last change date`,
}

/**
 * Checks one position of a file with the rules of a create: the ticker, exchange, quantity,
 * currency and average cost of {@link positionFieldsSchema}. The quantity comes back without
 * trailing zeros. Throws `PositionError("INVALID_REQUEST")` in plain words.
 */
export function parsePositionExportEntry(entry: unknown): PositionExportEntry {
  const position = positionExportEntrySchema(entry)
  if (position instanceof type.errors) {
    throw new PositionError(
      `INVALID_REQUEST`,
      plainEntryProblem(position, `position`, POSITION_EXPORT_LABELS),
      fieldErrors(position),
    )
  }
  return { ...position, quantity: normalizeQuantity(position.quantity) }
}

/**
 * What is wrong across a file's positions, by index: a holding (same account, ticker and exchange,
 * no exchange being one of its own) that an earlier position already is, which the live holding
 * index would refuse mid-write, and the position that takes an account past
 * {@link POSITION_MAX_PER_ACCOUNT}.
 */
export function positionExportProblems(
  positions: readonly Pick<PositionExportEntry, `accountId` | `ticker` | `exchange`>[],
): { index: number; problem: string; issue: GroupImportIssue }[] {
  const problems: { index: number; problem: string; issue: GroupImportIssue }[] = []
  const holdings = new Set<string>()
  const perAccount = new Map<string, number>()
  positions.forEach(({ accountId, ticker, exchange }, index) => {
    const holding = JSON.stringify([accountId, ticker, exchange ?? ``])
    if (holdings.has(holding)) {
      problems.push({
        index,
        problem: `the account already holds this ticker on this exchange`,
        issue: { code: `duplicatePosition` },
      })
    }
    holdings.add(holding)
    const count = (perAccount.get(accountId) ?? 0) + 1
    perAccount.set(accountId, count)
    if (count === POSITION_MAX_PER_ACCOUNT + 1) {
      problems.push({
        index,
        problem: `an account holds at most ${POSITION_MAX_PER_ACCOUNT} positions`,
        issue: { code: `tooManyPositions`, values: { max: POSITION_MAX_PER_ACCOUNT } },
      })
    }
  })
  return problems
}

/** The positions of a file whose account the file lacks, by index. */
export function positionReferenceProblems(
  positions: readonly Pick<PositionExportEntry, `accountId`>[],
  inFile: { account(fileId: string): boolean },
): { index: number; problem: string; issue: GroupImportIssue }[] {
  return positions.flatMap(({ accountId }, index) =>
    inFile.account(accountId) ? [] : [{
      index,
      problem: `its account is not among the file's accounts`,
      issue: { code: `notFound`, field: `accountId` },
    }]
  )
}
// #endregion Export file

// #region Value
/** The latest stored price of one unit of a holding: a plain decimal in `currency`, for `date`. */
export interface UnitPrice {
  price: string
  currency: string
  date: string
}

/** A holding's stored price: a ticker on an exchange (`""` for none) and its {@link UnitPrice}. */
export interface HoldingPrice extends UnitPrice {
  ticker: string
  exchange: string
}

/**
 * The most recent Monday to Friday strictly before `today`, in UTC, as `YYYY-MM-DD`. There is no
 * holiday calendar: a price older than this day is one a market should have replaced.
 */
export function lastTradingDay(today: Date): string {
  const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  do day.setUTCDate(day.getUTCDate() - 1)
  while ([0, 6].includes(day.getUTCDay()))
  return day.toISOString().slice(0, 10)
}

/**
 * A position's value in its price's currency's smallest unit, with the price's date, or why it has
 * none: no stored price yet, or a quantity or value past `Number.MAX_SAFE_INTEGER`. Never 0 in
 * place of a value.
 */
export type PositionValue =
  | { priced: true; value: number; currency: string; date: string }
  | { priced: false; reason: "no-price" | "too-large" }

/** The pseudo-currency a quantity is counted in: no ISO 4217 or coin code holds a `#`. */
const UNITS = `#UNITS`
/** A quantity's fraction digits: what `NUMERIC(20,8)` holds. */
const QUANTITY_DECIMALS = 8

/**
 * `quantity` units at `price`, through `convertMoney`: exact, rounded once, half away from zero.
 * The quantity is scaled to 8 decimals as an integer, so above about 90 million units it is
 * `too-large`.
 */
export function positionValue(quantity: string, price: UnitPrice | null): PositionValue {
  if (!price) return { priced: false, reason: `no-price` }
  const [whole, fraction = ``] = quantity.split(`.`)
  const units = BigInt(whole + fraction.padEnd(QUANTITY_DECIMALS, `0`))
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) return { priced: false, reason: `too-large` }
  const value = convertMoney(
    Number(units),
    UNITS,
    price.currency,
    { base: UNITS, quote: price.currency, rate: price.price, date: price.date, source: `stored` },
    { fromDecimals: QUANTITY_DECIMALS, toDecimals: amountDecimals(price.currency) },
  )
  if (!value.ok) return { priced: false, reason: `too-large` }
  return { priced: true, value: value.value, currency: price.currency, date: price.date }
}
// #endregion Value

// #region Authorization
/**
 * Throws unless `role` may read the household's positions. `null` means the actor is not a
 * member, which answers "group not found" so a stranger cannot tell a household exists.
 */
export function assertCanReadPositions(role: GroupRole | null): void {
  if (role === null || !canRead(role)) {
    throw new PositionError("GROUP_NOT_FOUND", "Group not found")
  }
}

/** Throws unless `role` may create, change or delete the household's positions: editor or above. */
export function assertCanWritePositions(role: GroupRole | null): void {
  assertCanReadPositions(role)
  if (!canMutateNotes(role!)) {
    throw new PositionError("ROLE_INSUFFICIENT", "Only an editor can change positions")
  }
}
// #endregion Authorization

// #region Commands and queries
/** What every command carries besides its own fields. */
interface PositionCommandBase {
  actor: Actor
  groupId: string
  id: string
  /** The request this came from. */
  requestId?: string
  /** Makes a retry of this command safe; see the idempotency middleware on the command bus. */
  idempotencyKey?: string
}

/** The fields a person types into the editor. */
export interface PositionFields {
  ticker: string
  exchange: string | null
  quantity: string
  currency: string
  averageCost: number | null
}

/** A create: no exchange and no average cost is `null`. */
export interface PositionCreatePayload
  extends PositionCommandBase, Omit<PositionFields, "exchange" | "averageCost"> {
  accountId: string
  exchange?: string | null
  averageCost?: number | null
}

export interface PositionWriteResult {
  position: Position
  /** `false` when the same position was already created by an earlier try of the same request. */
  created: boolean
}

export class PositionCreateCommand implements Command<PositionCreatePayload, PositionWriteResult> {
  __resultType?: PositionWriteResult
  constructor(public data: PositionCreatePayload) {}
}

export interface PositionUpdatePayload extends PositionCommandBase, PositionFields {
  /** The version the person edited; a position at any other version is not changed. */
  version: number
}

export class PositionUpdateCommand
  implements Command<PositionUpdatePayload, { position: Position }> {
  __resultType?: { position: Position }
  constructor(public data: PositionUpdatePayload) {}
}

export interface PositionDeletePayload extends PositionCommandBase {
  version: number
}

/** Marks a position deleted: it leaves the list, its version and the group's sequence move. */
export class PositionDeleteCommand
  implements Command<PositionDeletePayload, { position: Position }> {
  __resultType?: { position: Position }
  constructor(public data: PositionDeletePayload) {}
}

export interface PositionListPayload {
  actor: Actor
  groupId: string
  accountId: string
}

/** An account's live positions and the stored price of each holding they name that has one. */
export interface PositionListResult {
  positions: Position[]
  prices: HoldingPrice[]
}

export class PositionListQuery implements Query<PositionListPayload, PositionListResult> {
  __resultType?: PositionListResult
  constructor(public data: PositionListPayload) {}
}
// #endregion Commands and queries

// #region Ports
export interface PositionCreateInput extends PositionFields {
  groupId: string
  accountId: string
  id: string
}

export interface PositionUpdateInput extends PositionFields {
  groupId: string
  id: string
  expectedVersion: number
}

export interface PositionDeleteInput {
  groupId: string
  id: string
  expectedVersion: number
}

/**
 * Where positions are kept. Every write records a change on the group in its own transaction (the
 * group's sequence and an outbox row). The handlers check who may write before they call it; a
 * write checks again inside its transaction, as a role can change in between. Every statement
 * names the group, so another household's position id answers `POSITION_NOT_FOUND`.
 */
export interface PositionRepository {
  /** The account's live positions, oldest first. */
  list(groupId: string, accountId: string): Promise<Position[]>
  /**
   * Throws `POSITION_ACCOUNT_INVALID` unless the account is a live, unarchived investment account
   * of the group, `POSITION_DUPLICATE` for a second live position of the same ticker and exchange,
   * `ID_ALREADY_EXISTS` when the id holds a different position, and `POSITION_LIMIT_REACHED` past
   * {@link POSITION_MAX_PER_ACCOUNT}. A retry of a create that landed is answered with its position.
   */
  create(input: PositionCreateInput, actorId: number): Promise<PositionWriteResult>
  /**
   * Throws `POSITION_NOT_FOUND`, {@link PositionVersionConflictError} for a stale version,
   * `POSITION_DUPLICATE`, or `POSITION_ACCOUNT_INVALID` when the account is no longer open.
   */
  update(input: PositionUpdateInput, actorId: number): Promise<Position>
  /** Throws `POSITION_NOT_FOUND`, or {@link PositionVersionConflictError} for a stale version. */
  delete(input: PositionDeleteInput, actorId: number): Promise<Position>
}
// #endregion Ports

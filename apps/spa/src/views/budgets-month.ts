/**
 * The month the Budgets screen moves to once the household's time zone is known: the household's
 * current month, when the first read guessed the month before the zone loaded (`guessed`), the
 * screen still shows that month (`shown`) and the household's month differs. `null` when the first
 * read guessed nothing (a link named the month, or the zone was known), when the person stepped to
 * another month meanwhile, or when the guess was right.
 */
export function zonedMonth(guessed: string | null, shown: string | null, current: string) {
  return guessed !== null && shown === guessed && current !== guessed ? current : null
}

/** What decides whether the Budgets screen offers Move money. */
export interface MoveGate {
  /** The person may write in this household: an editor or above. */
  canWrite: boolean
  /** The month on screen runs on envelopes, not monthly limits. */
  envelopes: boolean
  /** The month on screen, `YYYY-MM`. */
  month: string
  /** The household's current month, `YYYY-MM`. */
  thisMonth: string
  /** The screen shows the device's saved copy, not a fresh read. */
  saved: boolean
  online: boolean
}

/**
 * Whether the Budgets screen offers Move money: its button, its `m` key, its palette command and
 * its shortcuts row, and each overspent row's Move. Only in the current month: a move in a past
 * month would rewrite what the person already lived through, and a future one has nothing to move.
 */
export function offersMove(gate: MoveGate): boolean {
  return gate.canWrite && gate.envelopes && gate.month === gate.thisMonth && !gate.saved &&
    gate.online
}

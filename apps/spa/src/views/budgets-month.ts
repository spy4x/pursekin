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

import { TRANSACTION_PATHS } from "@ui/progressive.tsx"
import { reviewChanges, type ReviewPorts } from "./review-changes.ts"

/**
 * "Review changes" on a line of the transactions list's sync strip: selects `groupId`, whose
 * conflict chooser then takes focus, and opens the transactions list, where Pursekin shows a
 * household's queued writes with their choices, whether the notes are on or off. `ports` defaults
 * to the app's, as in {@link reviewChanges}.
 */
export function reviewEntries(
  groupId: string,
  navigate: (href: string) => void,
  ports?: ReviewPorts,
): void {
  reviewChanges(groupId, () => navigate(TRANSACTION_PATHS.list), ports)
}

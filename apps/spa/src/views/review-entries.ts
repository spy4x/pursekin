import { NOTE_PATHS, TRANSACTION_PATHS } from "@ui/shell/progressive.tsx"
import type { UnsentView } from "../modules.ts"
import { appPorts, reviewChanges, type ReviewPorts } from "./review-changes.ts"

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

/**
 * "Review changes" on a line of any other page's sync strip: opens the transactions list when one
 * of the group's choices is made there, and otherwise the page {@link reviewChanges} opens.
 */
export function reviewGroup(
  groupId: string,
  reviewAt: UnsentView["reviewAt"],
  navigate: (href: string) => void,
  ports?: ReviewPorts,
): void {
  const review = reviewAt === "transactions" ? reviewEntries : reviewChanges
  review(groupId, navigate, ports)
}

/**
 * "Review unsent", in the sign-out dialog: selects `groupId`, when the dialog names one, and opens
 * `path`, the page of that group which shows the writes with their choices. On the notes page focus
 * lands on the strip's chooser; the transactions list marks its own rows. With the notes off the
 * transactions list opens in place of the notes: it shows the same strip, tags and entries included.
 */
export function reviewUnsent(
  groupId: string | null,
  path: string,
  navigate: (href: string) => void,
  ports: ReviewPorts = appPorts,
): void {
  if (groupId) {
    if (path === NOTE_PATHS.list) ports.review(groupId)
    void ports.select(groupId)
  }
  navigate(path === NOTE_PATHS.list && !ports.notesOn() ? TRANSACTION_PATHS.list : path)
}

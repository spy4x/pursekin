/**
 * "Review changes" on a line of the transactions list's sync strip, for another household with
 * conflicts: Pursekin shows a household's queued writes on its transactions list, so that list
 * opens, whether the notes are on or off.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { TRANSACTION_PATHS } from "@ui/progressive.tsx"
import type { ReviewPorts } from "./review-changes.ts"
import { reviewEntries } from "./review-entries.ts"

/** Ports that record what "Review changes" did, with the notes on or off. */
function recording(notes: boolean) {
  const done = { reviewed: [] as string[], selected: [] as string[], visited: [] as string[] }
  const ports: ReviewPorts = {
    review: (groupId) => done.reviewed.push(groupId),
    select: (groupId) => {
      done.selected.push(groupId)
      return Promise.resolve()
    },
    notesOn: () => notes,
  }
  return { done, ports, navigate: (href: string) => done.visited.push(href) }
}

describe("reviewEntries", () => {
  for (const notes of [true, false]) {
    const switched = notes ? `on` : `off`
    it(`selects the household, focuses its chooser, opens the transactions list, notes ${switched}`, () => {
      const { done, ports, navigate } = recording(notes)

      reviewEntries("g-2", navigate, ports)

      expect(done).toEqual({
        reviewed: ["g-2"],
        selected: ["g-2"],
        visited: [TRANSACTION_PATHS.list],
      })
    })
  }
})

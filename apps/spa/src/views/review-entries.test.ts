/**
 * "Review changes" on a line of the transactions list's sync strip, for another household with
 * conflicts: Pursekin shows a household's queued writes on its transactions list, so that list
 * opens, whether the notes are on or off. "Review unsent", in the sign-out dialog, opens the page
 * it names, but never the notes while they are off. On every other page's strip the line opens the
 * transactions list only when a choice is made there.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { NOTE_PATHS, TAG_PATHS, TRANSACTION_PATHS } from "@ui/shell/progressive.tsx"
import type { ReviewPorts } from "./review-changes.ts"
import { reviewEntries, reviewGroup, reviewUnsent } from "./review-entries.ts"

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

describe("reviewGroup", () => {
  const cases = [
    { notes: true, reviewAt: "strip", visited: NOTE_PATHS.list },
    { notes: false, reviewAt: "strip", visited: TAG_PATHS.list },
    { notes: true, reviewAt: "transactions", visited: TRANSACTION_PATHS.list },
    { notes: false, reviewAt: "transactions", visited: TRANSACTION_PATHS.list },
  ] as const
  for (const { notes, reviewAt, visited } of cases) {
    it(`opens ${visited} for a choice made on the ${reviewAt}, notes ${notes ? `on` : `off`}`, () => {
      const { done, ports, navigate } = recording(notes)

      reviewGroup("g-2", reviewAt, navigate, ports)

      expect(done).toEqual({ reviewed: ["g-2"], selected: ["g-2"], visited: [visited] })
    })
  }
})

describe("reviewUnsent", () => {
  const cases = [
    { notes: true, path: NOTE_PATHS.list, reviewed: ["g-2"], visited: NOTE_PATHS.list },
    { notes: true, path: TRANSACTION_PATHS.list, reviewed: [], visited: TRANSACTION_PATHS.list },
    { notes: false, path: NOTE_PATHS.list, reviewed: ["g-2"], visited: TRANSACTION_PATHS.list },
    { notes: false, path: TRANSACTION_PATHS.list, reviewed: [], visited: TRANSACTION_PATHS.list },
  ]
  for (const { notes, path, reviewed, visited } of cases) {
    const on = `notes ${notes ? `on` : `off`}, ${path}`

    it(`selects the household and opens ${visited}, ${on}`, () => {
      const { done, ports, navigate } = recording(notes)

      reviewUnsent("g-2", path, navigate, ports)

      expect(done).toEqual({ reviewed, selected: ["g-2"], visited: [visited] })
    })

    it(`only opens ${visited} when the dialog names no household, ${on}`, () => {
      const { done, ports, navigate } = recording(notes)

      reviewUnsent(null, path, navigate, ports)

      expect(done).toEqual({ reviewed: [], selected: [], visited: [visited] })
    })
  }
})

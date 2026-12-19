/**
 * Every import kind the product takes, in one list (`docs/imports.md`). A product adds a kind by
 * writing it with `importKind` and listing it here; the flow's files stay as they are.
 *
 * @module
 */

import { noteImportKind } from "../notes/note-import.ts"
import type { NotesSetup } from "../notes/setup.ts"
import { positionImportKind } from "../positions/position-import.ts"
import { historyImportKind } from "../transactions/history-import.ts"
import { createStatementImportKind, statementImportKind } from "../transactions/statement-import.ts"
import type { ImportKind } from "./import-kind.ts"

/**
 * The kinds the API offers and the jobs run. Pursekin's bank statement, app history and positions
 * kinds are always on. With the notes off (`NOTES=false`) the notes kind is left out, so no import creates a
 * note and one made before the switch fails when its job runs. `aiProvider`, the server's AI
 * provider, lets the statement kind's question for a CSV's columns offer the AI read.
 */
export function importKinds(
  notes: NotesSetup,
  aiProvider: string | null = null,
): readonly ImportKind[] {
  const statement = aiProvider ? createStatementImportKind(aiProvider) : statementImportKind
  const finance = [statement, historyImportKind, positionImportKind]
  return notes.on ? [noteImportKind, ...finance] : finance
}

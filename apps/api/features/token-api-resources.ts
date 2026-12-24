/**
 * The resources of the personal-token API (`/api/v1`, docs/token-api.md): the one list the route
 * mount (`index.ts`) and the session gate both read: `services/token-api.ts` builds it and fills
 * the gate with it (`fillTokenMessages`). A product
 * adds its own resource here (docs/token-api.md, "Adding routes for a product").
 *
 * @module
 */

import type { NotesSetup } from "@server/notes/setup.ts"
import type { TransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import type { TransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import type { TokenApiResource } from "../routes/token-api.ts"
import { createAccountsTokenResource } from "./accounts/token-resource.ts"
import { createCategoriesTokenResource } from "./categories/token-resource.ts"
import { createClipsTokenResource } from "./clips/token-resource.ts"
import type { NoteListDependencies } from "./notes/list.ts"
import { createNotesTokenResource } from "./notes/token-resource.ts"
import { createRecurringTokenResource } from "./recurring/token-resource.ts"
import { createTransactionsTokenResource } from "./transactions/token-resource.ts"
import { createTransfersTokenResource } from "./transfers/token-resource.ts"

/** What the resources need from the app. */
export interface TokenApiResourcesSetup {
  /** The notes switch: off, the notes' routes answer 404 and their messages leave the scope. */
  notes: NotesSetup
  noteListCursor: NoteListDependencies[`cursor`]
  transactionListCursor: TransactionListCursor
  transferListCursor: TransferListCursor
}

/**
 * Every resource the token API serves with `setup`: accounts, categories, entries, repeating
 * rules, transfers and the clip read always.
 */
export function createTokenApiResources(
  { notes, noteListCursor, transactionListCursor, transferListCursor }: TokenApiResourcesSetup,
): readonly TokenApiResource[] {
  return [
    createAccountsTokenResource(),
    createCategoriesTokenResource(),
    createTransactionsTokenResource(transactionListCursor),
    createRecurringTokenResource(),
    createTransfersTokenResource(transferListCursor),
    createClipsTokenResource(),
    ...(notes.on ? [createNotesTokenResource(noteListCursor)] : []),
  ]
}

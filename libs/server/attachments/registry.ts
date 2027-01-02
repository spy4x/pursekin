/**
 * Every attachment kind the product serves, in one list (docs/attachments-and-pictures.md). A
 * product adds a kind by writing it with `attachmentKind`, giving it a migration, and listing it
 * here; the handlers, the plan's caps, the clean-up, the admin's files list and the data export
 * take it from this list.
 *
 * @module
 */

import { noteAttachmentKind } from "../notes/attachment-kind.ts"
import type { NotesSetup } from "../notes/setup.ts"
import { transactionAttachmentKind } from "../transactions/attachment-kind.ts"
import { type AttachmentKind, attachmentKindList } from "./kind.ts"

/**
 * The kinds the API serves and the worker reads: the receipts always, and the notes' kind while
 * the notes are on. With them off (`NOTES=false`) `attachment.*` is refused as unknown.
 */
export function attachmentKinds(notes: NotesSetup): readonly AttachmentKind[] {
  return attachmentKindList([
    ...(notes.on ? [noteAttachmentKind] : []),
    transactionAttachmentKind,
  ])
}

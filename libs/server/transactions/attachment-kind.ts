import {
  assertCanReadTransactions,
  assertCanWriteTransactions,
  TransactionError,
} from "@domain/transactions"
import { attachmentKind } from "../attachments/kind.ts"

/**
 * Receipts on an entry: the operations `receipt.*` with the field `transactionId`. Who may act is
 * decided as for the entry itself. An entry's memo is what activity and the admin list call it.
 */
export const transactionAttachmentKind = attachmentKind({
  name: `transaction`,
  prefix: `receipt`,
  recordField: `transactionId`,
  table: `transaction_attachments`,
  records: { table: `transactions`, key: `transaction_id`, title: `memo` },
  assertCanRead: assertCanReadTransactions,
  assertCanWrite: assertCanWriteTransactions,
  recordNotFound: () => new TransactionError(`TRANSACTION_NOT_FOUND`, `Transaction not found`),
})

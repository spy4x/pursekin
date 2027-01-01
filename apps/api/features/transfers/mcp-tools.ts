/**
 * The transfers' MCP tools (docs/mcp.md), served by the token API's `POST /api/v1/mcp`. Each one
 * dispatches the message its REST route does (`token-resource.ts`), with the token's actor and in
 * the token's group, so the session gate and the handlers refuse what they refuse over REST.
 *
 * @module
 */

import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  parseTransferRequest,
  TransferCreateCommand,
  transferCreatePayloadSchema,
  TransferError,
} from "@domain/transfers"
import type { TransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import type { TokenApiBuses, TokenMcpTool } from "../../routes/token-api.ts"
import {
  ADD_NOTES,
  AMOUNT_UNIT,
  amountProperty,
  DATA_WARNING,
  dateProperty,
  FINANCE_TEXT_NOTICE,
  pageProperties,
  uuidProperty,
} from "../finance-mcp.ts"
import { DEFAULT_TRANSFER_LIST_LIMIT, listTransfersPage } from "./list.ts"

/** The app's create payload without the group, which the token or the path names. */
export const transferCreateBodySchema = transferCreatePayloadSchema.omit(`groupId`)

/** The two transfer tools: list and add. No update and no delete. */
export function createTransferMcpTools(
  { commandBus, queryBus }: TokenApiBuses,
  cursor: TransferListCursor,
): TokenMcpTool[] {
  return [
    {
      definition: {
        name: `list_transfers`,
        title: `List transfers`,
        description: `Lists the money moved between the household's own accounts, newest date ` +
          `first, a page at a time. Pass nextCursor back as cursor for the next ` +
          `page.${AMOUNT_UNIT}${DATA_WARNING}`,
        inputSchema: {
          type: `object`,
          properties: {
            from: dateProperty(`The first date, YYYY-MM-DD.`),
            to: dateProperty(`The last date, YYYY-MM-DD.`),
            accountId: uuidProperty(`Only transfers this account sent or received.`),
            ...pageProperties(DEFAULT_TRANSFER_LIST_LIMIT),
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
      },
      run: async ({ limit, ...rest }, { actor, groupId }) => {
        // The list reads a query string, so the limit is checked as a tool's number first.
        if (limit !== undefined && typeof limit !== `number`) {
          throw new TransferError(`INVALID_REQUEST`, `Transfer list limit is invalid`)
        }
        const page = await listTransfersPage(
          { list: (query) => queryBus.execute(query), cursor },
          actor,
          groupId,
          { ...rest, ...(limit !== undefined && { limit: String(limit) }) },
        )
        return { notice: FINANCE_TEXT_NOTICE, ...page }
      },
    },
    {
      definition: {
        name: `add_transfer`,
        title: `Add a transfer`,
        description: `Moves money between two accounts of the token's household. Pass amounts ` +
          `as positive numbers.${AMOUNT_UNIT} receivedAmount is required when the two accounts ` +
          `have different currencies, because the server never supplies a rate.${ADD_NOTES}` +
          DATA_WARNING,
        inputSchema: {
          type: `object`,
          properties: {
            fromAccountId: uuidProperty(`The account the money left, from list_accounts.`),
            toAccountId: uuidProperty(`The account the money reached.`),
            sentAmount: amountProperty(`What left, in the from account's smallest unit.`),
            receivedAmount: amountProperty(`What arrived, in the to account's smallest unit.`),
            id: uuidProperty(`A UUID v7 for the new transfer.`),
            memo: { type: `string`, description: `A note about the transfer.` },
            date: dateProperty(`YYYY-MM-DD.`),
          },
          required: [`fromAccountId`, `toAccountId`, `sentAmount`],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      run: async (args, { actor, groupId, requestId }) => {
        const input = parseTransferRequest(transferCreateBodySchema, {
          ...args,
          id: args.id === undefined ? uuidV7() : args.id,
        })
        const result = await commandBus.execute(
          new TransferCreateCommand({ actor, groupId, ...input, requestId }),
        )
        return { notice: FINANCE_TEXT_NOTICE, transfer: result.transfer, created: result.created }
      },
    },
  ]
}

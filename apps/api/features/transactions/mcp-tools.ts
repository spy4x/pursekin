/**
 * The entries' MCP tools (docs/mcp.md), served by the token API's `POST /api/v1/mcp`. Each one
 * dispatches the message its REST route does (`token-resource.ts`), with the token's actor and in
 * the token's group, so the session gate and the handlers refuse what they refuse over REST.
 *
 * @module
 */

import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  parseTransactionRequest,
  TransactionCreateCommand,
  transactionCreatePayloadSchema,
  TransactionError,
  TransactionKind,
} from "@domain/transactions"
import type { TransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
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
import { DEFAULT_ENTRY_LIST_LIMIT, listEntriesPage } from "./list.ts"

/** The app's create payload without the group, which the token or the path names. */
export const entryCreateBodySchema = transactionCreatePayloadSchema.omit(`groupId`)

/** What a tool calls each kind, as the list's query string writes it. */
const KINDS: ReadonlyMap<unknown, string> = new Map([
  [`expense`, String(TransactionKind.EXPENSE)],
  [`income`, String(TransactionKind.INCOME)],
])

const ADD_PROPERTIES = {
  accountId: uuidProperty(`The account's id, from list_accounts.`),
  categoryId: uuidProperty(
    `From list_categories: an expense category for an expense; an income category for an ` +
      `income, or an expense category for a refund.`,
  ),
  amount: amountProperty(`Above zero, in the smallest unit of currency.`),
  currency: { type: `string`, description: `The currency's code, such as USD.` },
  accountAmount: amountProperty(
    `What the account gained or lost, in its currency's smallest unit. Required when currency ` +
      `is not the account's.`,
  ),
  id: uuidProperty(`A UUID v7 for the new entry.`),
  memo: { type: `string`, description: `A note about the entry.` },
  date: dateProperty(`YYYY-MM-DD.`),
  tagIds: {
    type: `array`,
    items: { type: `string`, format: `uuid` },
    description: `The ids of the household's tags; ids it has no tag for are ignored.`,
  },
  parts: {
    type: `array`,
    maxItems: 20,
    items: {
      type: `object`,
      properties: {
        categoryId: uuidProperty(`As categoryId.`),
        amount: amountProperty(`In the smallest unit of currency.`),
      },
      required: [`categoryId`, `amount`],
      additionalProperties: false,
    },
    description: `A split over 2 to 20 categories; the amounts add up to amount and the first ` +
      `part names categoryId.`,
  },
}

/** The three entry tools: list, add an expense and add an income. No update and no delete. */
export function createTransactionMcpTools(
  { commandBus, queryBus }: TokenApiBuses,
  cursor: TransactionListCursor,
): TokenMcpTool[] {
  const addTool = (kind: TransactionKind, word: `expense` | `income`): TokenMcpTool => ({
    definition: {
      name: `add_${word}`,
      title: `Add an ${word}`,
      description: `Adds an ${word} to the token's household. Pass amounts as positive numbers` +
        (kind === TransactionKind.EXPENSE ? `; a stored expense reads back negative.` : `.`) +
        `${AMOUNT_UNIT} accountAmount is required when currency is not the account's, because ` +
        `the server never supplies a rate.${ADD_NOTES}${DATA_WARNING}`,
      inputSchema: {
        type: `object`,
        properties: ADD_PROPERTIES,
        required: [`accountId`, `categoryId`, `amount`, `currency`],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    run: async (args, { actor, groupId, requestId }) => {
      const input = parseTransactionRequest(entryCreateBodySchema, {
        ...args,
        id: args.id === undefined ? uuidV7() : args.id,
        kind,
      })
      const result = await commandBus.execute(
        new TransactionCreateCommand({ actor, groupId, ...input, requestId }),
      )
      return {
        notice: FINANCE_TEXT_NOTICE,
        transaction: result.transaction,
        created: result.created,
      }
    },
  })
  return [
    {
      definition: {
        name: `list_entries`,
        title: `List expenses and income`,
        description: `Lists the expenses and income of the token's household, newest date first, ` +
          `a page at a time. Transfers are not among them: see list_transfers. Pass nextCursor ` +
          `back as cursor for the next page.${AMOUNT_UNIT} An expense reads back negative.` +
          DATA_WARNING,
        inputSchema: {
          type: `object`,
          properties: {
            from: dateProperty(`The first date, YYYY-MM-DD.`),
            to: dateProperty(`The last date, YYYY-MM-DD.`),
            accountId: uuidProperty(`Only this account's entries.`),
            categoryId: uuidProperty(`Only this category's entries.`),
            kind: { type: `string`, enum: [...KINDS.keys()] },
            ...pageProperties(DEFAULT_ENTRY_LIST_LIMIT),
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
      },
      run: async ({ limit, kind, ...rest }, { actor, groupId }) => {
        // The list reads a query string, so these two are checked as a tool's types first.
        if (limit !== undefined && typeof limit !== `number`) {
          throw new TransactionError(`INVALID_REQUEST`, `Entry list limit is invalid`)
        }
        if (kind !== undefined && !KINDS.has(kind)) {
          throw new TransactionError(`INVALID_REQUEST`, `Entry kind is invalid`)
        }
        const page = await listEntriesPage(
          { list: (query) => queryBus.execute(query), cursor },
          actor,
          groupId,
          {
            ...rest,
            ...(limit !== undefined && { limit: String(limit) }),
            ...(kind !== undefined && { kind: KINDS.get(kind) }),
          },
        )
        return { notice: FINANCE_TEXT_NOTICE, ...page }
      },
    },
    addTool(TransactionKind.EXPENSE, `expense`),
    addTool(TransactionKind.INCOME, `income`),
  ]
}

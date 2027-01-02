/**
 * The accounts' MCP tool (docs/mcp.md): it dispatches the query the REST list does
 * (`token-resource.ts`), with the token's actor and in the token's group.
 *
 * @module
 */

import { AccountListQuery } from "@domain/accounts"
import type { TokenApiBuses, TokenMcpTool } from "../../routes/token-api.ts"
import { DATA_WARNING, FINANCE_TEXT_NOTICE } from "../finance-mcp.ts"

export function createAccountMcpTools({ queryBus }: TokenApiBuses): TokenMcpTool[] {
  return [
    {
      definition: {
        name: `list_accounts`,
        title: `List accounts`,
        description: `Lists the accounts of the token's household, archived ones included, each ` +
          `balance in its own currency, as a whole number of that currency's smallest unit ` +
          `(1250 is 12.50 USD, 500 is 500 JPY).${DATA_WARNING}`,
        inputSchema: { type: `object`, properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
      },
      run: async (_args, { actor, groupId }) => ({
        notice: FINANCE_TEXT_NOTICE,
        ...await queryBus.execute(new AccountListQuery({ actor, groupId })),
      }),
    },
  ]
}

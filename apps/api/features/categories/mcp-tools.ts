/**
 * The categories' MCP tool (docs/mcp.md): it dispatches the query the REST list does
 * (`token-resource.ts`), with the token's actor and in the token's group.
 *
 * @module
 */

import { CategoryListQuery } from "@domain/categories"
import type { TokenApiBuses, TokenMcpTool } from "../../routes/token-api.ts"
import { DATA_WARNING, FINANCE_TEXT_NOTICE } from "../finance-mcp.ts"

export function createCategoryMcpTools({ queryBus }: TokenApiBuses): TokenMcpTool[] {
  return [
    {
      definition: {
        name: `list_categories`,
        title: `List categories`,
        description: `Lists the categories of the token's household, archived ones included. An ` +
          `expense needs the id of an expense category; an income takes an income category, or ` +
          `an expense category for a refund.${DATA_WARNING}`,
        inputSchema: { type: `object`, properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
      },
      run: async (_args, { actor, groupId }) => ({
        notice: FINANCE_TEXT_NOTICE,
        ...await queryBus.execute(new CategoryListQuery({ actor, groupId })),
      }),
    },
  ]
}

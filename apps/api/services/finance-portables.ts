import type { PortableAggregate } from "@server/groups/portable.ts"
import { accountPortable } from "@server/accounts/account-portable.ts"
import { positionPortable } from "@server/positions/position-portable.ts"
import { categoryPortable } from "@server/categories/category-portable.ts"
import { payeeMemoryPortable } from "@server/transactions/payee-memory-portable.ts"
import { statementFormatPortable } from "@server/transactions/statement-format-portable.ts"
import { budgetPortables } from "@server/budgets/budget-portable.ts"
import { goalPortable } from "@server/goals/goal-portable.ts"
import { recurringRulePortable } from "@server/recurring/recurring-rule-portable.ts"
import { transactionPortable } from "@server/transactions/transaction-portable.ts"
import { transferPortable } from "@server/transfers/transfer-portable.ts"
import { householdPortable } from "@server/money/household-portable.ts"

/**
 * Pursekin's own part of `PORTABLE_AGGREGATES` (`db-base.ts`), in the order an import writes it: an
 * aggregate that others point at comes before the ones that point at it.
 */
export const FINANCE_PORTABLES: readonly PortableAggregate[] = [
  accountPortable,
  positionPortable,
  categoryPortable,
  payeeMemoryPortable,
  statementFormatPortable,
  ...budgetPortables,
  goalPortable,
  recurringRulePortable,
  transactionPortable,
  transferPortable,
  householdPortable,
]

import type { CategoryHandlerDependencies } from "../features/categories/handlers.ts"
import { memberRole } from "@server/groups/member-role.ts"
import { db } from "../services/db.ts"

/**
 * What the category handlers run on: the categories table, and the actor's role read from the
 * group's membership in Postgres (never from a cache, since it decides who may write).
 */
export const categoryDependencies: CategoryHandlerDependencies = {
  categories: db.category,
  groups: {
    roleOf: memberRole(db.group),
  },
}

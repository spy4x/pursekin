import { createCategoriesRoute } from "../../routes/categories.ts"
import type { FeatureRoute } from "../feature-routes.ts"

/** The categories aggregate's REST route, registered in `apps/api/features/feature-routes.ts`. */
export const categoriesFeatureRoute: FeatureRoute = {
  path: `/groups/:groupId/categories`,
  routes: ({ queryBus }) =>
    createCategoriesRoute({
      list: (query) => queryBus.execute(query),
    }),
}

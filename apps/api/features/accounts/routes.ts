import { createAccountsRoute } from "../../routes/accounts.ts"
import type { FeatureRoute } from "../feature-routes.ts"

/** The accounts aggregate's REST route, registered in `apps/api/features/feature-routes.ts`. */
export const accountsFeatureRoute: FeatureRoute = {
  path: `/groups/:groupId/accounts`,
  routes: ({ queryBus }) =>
    createAccountsRoute({
      list: (query) => queryBus.execute(query),
    }),
}

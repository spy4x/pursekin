import { createImportsRoute } from "../../routes/imports.ts"
import type { FeatureRoute } from "../feature-routes.ts"

/** The imports aggregate's REST route, registered in `apps/api/features/feature-routes.ts`. */
export const importsFeatureRoute: FeatureRoute = {
  path: `/groups/:groupId/imports`,
  routes: ({ commandBus, queryBus, expectedOrigin, uploads, isGuest }) =>
    createImportsRoute({
      uploads,
      isGuest,
      mayCreate: (query) => queryBus.execute(query),
      create: (command) => commandBus.execute(command),
      list: (query) => queryBus.execute(query),
      get: (query) => queryBus.execute(query),
      check: (query) => queryBus.execute(query),
      commit: (command) => commandBus.execute(command),
      options: (command) => commandBus.execute(command),
      undo: (command) => commandBus.execute(command),
      cancel: (command) => commandBus.execute(command),
      expectedOrigin,
    }),
}

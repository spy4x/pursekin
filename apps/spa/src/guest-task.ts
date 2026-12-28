/**
 * The one thing the demo's banner asks a guest to try: find the monthly rent. Every sample
 * household has a rent among its repeating entries (`apps/worker/demo/fake-data.ts`), so their page
 * is the task's own.
 *
 * @module
 */

import { RECURRING_PATHS } from "@ui/shell/progressive.tsx"
import type { GuestTask } from "./state/guest.ts"
import { overviewStore } from "./state/overview.ts"
import { selectionStore } from "./state/selection.ts"

export const guestTask: GuestTask = {
  isPage: (path) => path === RECURRING_PATHS.list,
  read() {
    const groupId = selectionStore.groupId.value
    // Only what the overview already loaded: the banner starts no read of its own.
    const loaded = overviewStore.groupId.value === groupId &&
      Object.values(overviewStore.loads.value).some((load) => load.status === `ready`)
    if (!groupId || !loaded) return null
    return { href: RECURRING_PATHS.list, message: `GuestScreens.demoTask` }
  },
}

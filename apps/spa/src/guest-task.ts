/**
 * The one thing the demo's banner asks a guest to try: find the monthly rent. The sample households
 * have a rent among their repeating entries (`apps/worker/demo/fake-data.ts`), so their page is the
 * task's own. A guest's own household may have none, and there the banner asks for nothing.
 * @module
 */
import { computed, effect, untracked } from "@preact/signals"
import { RECURRING_PATHS } from "@ui/shell/progressive.tsx"
import type { GuestTask } from "./state/guest.ts"
import { overviewStore } from "./state/overview.ts"
import { recurringStore } from "./state/recurring.ts"
import { selectionStore } from "./state/selection.ts"

/** What the sample data calls the rent, in every language. */
const RENT = `Rent`

/** The selected household once some of its overview has loaded, else `null`. */
const loadedGroup = computed(() => {
  const groupId = selectionStore.groupId.value
  const loaded = overviewStore.groupId.value === groupId &&
    Object.values(overviewStore.loads.value).some((load) => load.status === `ready`)
  return loaded ? groupId : null
})

/** Whether the repeating entries read last are the selected household's and hold a rent. */
function selectedHasRent(): boolean {
  const groupId = recurringStore.groupId.value
  return groupId !== null && groupId === selectionStore.groupId.value &&
    recurringStore.rules.value.some((rule) => rule.memo === RENT)
}

/** The task as the banner reads it (`guestBannerTask`). */
export const guestTask: GuestTask = {
  isPage: (path) => path === RECURRING_PATHS.list && selectedHasRent(),
  read: () =>
    loadedGroup.value !== null && selectedHasRent()
      ? { href: RECURRING_PATHS.list, message: `GuestScreens.demoTask` }
      : null,
}

/**
 * Reads a household's repeating entries once its overview has loaded, so the banner knows whether
 * there is a rent to find. Only the demo starts it. Returns the function that stops it.
 */
export function readRentInDemo(
  open: (groupId: string) => void = (groupId) => void recurringStore.open(groupId),
): () => void {
  return effect(() => {
    const groupId = loadedGroup.value
    if (groupId === null) return
    untracked(() => {
      if (recurringStore.groupId.value !== groupId) open(groupId)
    })
  })
}

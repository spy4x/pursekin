import { accountsStore } from "./accounts.ts"
import { aiReviewStore } from "./ai-review.ts"
import { billingStore, refusalsBillingStore } from "./billing.ts"
import { billReminderStore } from "./bill-reminder.ts"
import { budgetMessageStore } from "./budget-message.ts"
import { budgetMethodStore } from "./budget-method.ts"
import { budgetsStore } from "./budgets.ts"
import { categoriesStore } from "./categories.ts"
import { categoryMonthStore } from "./category-month.ts"
import { emailStore } from "./email.ts"
import { feedbackStore } from "./feedback.ts"
import { groupsStore } from "./groups.ts"
import { householdSettingsStore } from "./household-settings.ts"
import { householdTotalStore } from "./household-total.ts"
import { importsStore } from "./imports.ts"
import { invitationsStore } from "./invitations.ts"
import { membersStore } from "./members.ts"
import { newNoteStore } from "./new-note.ts"
import { notesStore } from "./notes.ts"
import { notificationsStore } from "./notifications.ts"
import { onboardingStore } from "./onboarding.ts"
import { overviewStore } from "./overview.ts"
import { preferencesState } from "./preferences.ts"
import { profileStore } from "./profile.ts"
import { recurringStore } from "./recurring.ts"
import { goalsStore } from "./goals.ts"
import { positionsStore } from "./positions.ts"
import { selectionStore } from "./selection.ts"
import { tagsStore } from "./tags.ts"
import { transactionsStore } from "./transactions.ts"
import { transfersStore } from "./transfers.ts"

/**
 * Empties every store that holds a signed-in person's data, so the next person on this device
 * sees none of it. The app runs it on sign-out, and while a second factor is still owed.
 */
export function resetSignedInStores(options?: { keepCache?: boolean }): void {
  groupsStore.reset()
  membersStore.reset()
  notesStore.reset()
  tagsStore.reset()
  accountsStore.reset()
  categoriesStore.reset()
  categoryMonthStore.reset()
  transactionsStore.reset()
  transfersStore.reset()
  recurringStore.reset()
  goalsStore.reset()
  positionsStore.reset()
  budgetsStore.reset()
  budgetMethodStore.reset()
  overviewStore.reset()
  householdTotalStore.reset()
  householdSettingsStore.reset()
  aiReviewStore.reset()
  billReminderStore.reset()
  budgetMessageStore.reset()
  profileStore.reset()
  selectionStore.reset(options)
  emailStore.reset()
  billingStore.reset()
  refusalsBillingStore.reset()
  invitationsStore.reset()
  notificationsStore.reset()
  onboardingStore.reset()
  preferencesState.reset(options)
  newNoteStore.reset()
  feedbackStore.reset()
  importsStore.reset()
}

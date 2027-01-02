import type { JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { Notice } from "@spy4x/preact-ui/notice"
import { isolate } from "@spy4x/preact-ui/bdi"
import type { FeatureKey, LimitKey, PlanRefusal } from "@domain/billing"
import { GROUP_PATHS, type Navigate } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { useSelling } from "./selling.ts"

/** What a refusal says when the plan allows none of the thing, whatever it is. */
const NO_PLAN_KEYS = {
  named: `PlanRefusalNotice.noPlanTitle`,
  unnamed: `PlanRefusalNotice.noPlanTitleUnnamed`,
  message: `PlanRefusalNotice.noPlanText`,
}

/**
 * A refusal's wording, by key in the `app` catalog: the title when the group's name is known
 * (`named`) and when it is not (`unnamed`), and the text under it.
 */
interface RefusalKeys {
  named: string
  unnamed: string
  message: string
}

/**
 * What a refusal says, per entitlement: what the plan allows. A message with a limit is a plural on
 * it.
 */
const REFUSAL_KEYS: Record<FeatureKey | LimitKey, RefusalKeys> = {
  maxNotes: {
    named: `PlanRefusalNotice.notesTitle`,
    unnamed: `PlanRefusalNotice.notesTitleUnnamed`,
    message: `PlanRefusalNotice.notesText`,
  },
  maxMembers: {
    named: `PlanRefusalNotice.membersTitle`,
    unnamed: `PlanRefusalNotice.membersTitleUnnamed`,
    message: `PlanRefusalNotice.membersText`,
  },
  maxAttachments: {
    named: `PlanRefusalNotice.filesTitle`,
    unnamed: `PlanRefusalNotice.filesTitleUnnamed`,
    message: `PlanRefusalNotice.filesText`,
  },
  storageBytes: {
    named: `PlanRefusalNotice.storageTitle`,
    unnamed: `PlanRefusalNotice.storageTitleUnnamed`,
    message: `PlanRefusalNotice.storageText`,
  },
  maxAccounts: {
    named: `PlanRefusalNotice.accountsTitle`,
    unnamed: `PlanRefusalNotice.accountsTitleUnnamed`,
    message: `PlanRefusalNotice.accountsText`,
  },
  maxCategories: {
    named: `PlanRefusalNotice.categoriesTitle`,
    unnamed: `PlanRefusalNotice.categoriesTitleUnnamed`,
    message: `PlanRefusalNotice.categoriesText`,
  },
  maxTransactions: {
    named: `PlanRefusalNotice.transactionsTitle`,
    unnamed: `PlanRefusalNotice.transactionsTitleUnnamed`,
    message: `PlanRefusalNotice.transactionsText`,
  },
  memberRoles: {
    named: `PlanRefusalNotice.rolesTitle`,
    unnamed: `PlanRefusalNotice.rolesTitle`,
    message: `PlanRefusalNotice.rolesText`,
  },
  // Only the paid plan sets a budget, so the refusal asks for a plan, as a cap of 0 does.
  budgets: NO_PLAN_KEYS,
  maxRecurringRules: {
    named: `PlanRefusalNotice.recurringTitle`,
    unnamed: `PlanRefusalNotice.recurringTitleUnnamed`,
    message: `PlanRefusalNotice.recurringText`,
  },
}

/**
 * What a refusal says when a limit is 0: the plan does not include the thing. A paid plan may set
 * such a cap too, so this wording says nothing about whether the group pays.
 */
const NONE_KEYS: Partial<Record<FeatureKey | LimitKey, RefusalKeys>> = {
  maxNotes: {
    named: `PlanRefusalNotice.noNotesTitle`,
    unnamed: `PlanRefusalNotice.noNotesTitleUnnamed`,
    message: `PlanRefusalNotice.noNotesText`,
  },
  maxMembers: {
    named: `PlanRefusalNotice.noMembersTitle`,
    unnamed: `PlanRefusalNotice.noMembersTitleUnnamed`,
    message: `PlanRefusalNotice.noMembersText`,
  },
  maxAttachments: {
    named: `PlanRefusalNotice.noFilesTitle`,
    unnamed: `PlanRefusalNotice.noFilesTitleUnnamed`,
    message: `PlanRefusalNotice.noFilesText`,
  },
  storageBytes: {
    named: `PlanRefusalNotice.noFilesTitle`,
    unnamed: `PlanRefusalNotice.noFilesTitleUnnamed`,
    message: `PlanRefusalNotice.noFilesText`,
  },
  maxAccounts: NO_PLAN_KEYS,
  maxCategories: NO_PLAN_KEYS,
  maxTransactions: NO_PLAN_KEYS,
  maxRecurringRules: NO_PLAN_KEYS,
} satisfies Record<LimitKey, RefusalKeys>

/**
 * What a refusal says when the group still has room, only not for everything an uploaded file
 * brings. A limit without an entry says what it says when it is used up.
 */
const TOO_MANY_KEYS: Partial<Record<LimitKey, RefusalKeys>> = {
  maxNotes: {
    named: `PlanRefusalNotice.tooManyNotesTitle`,
    unnamed: `PlanRefusalNotice.tooManyNotesTitleUnnamed`,
    message: `PlanRefusalNotice.tooManyNotesText`,
  },
  maxTransactions: {
    named: `PlanRefusalNotice.tooManyTransactionsTitle`,
    unnamed: `PlanRefusalNotice.tooManyTransactionsTitleUnnamed`,
    message: `PlanRefusalNotice.tooManyTransactionsText`,
  },
  maxAccounts: {
    named: `PlanRefusalNotice.tooManyAccountsTitle`,
    unnamed: `PlanRefusalNotice.tooManyAccountsTitleUnnamed`,
    message: `PlanRefusalNotice.tooManyAccountsText`,
  },
  maxCategories: {
    named: `PlanRefusalNotice.tooManyCategoriesTitle`,
    unnamed: `PlanRefusalNotice.tooManyCategoriesTitleUnnamed`,
    message: `PlanRefusalNotice.tooManyCategoriesText`,
  },
}

export interface PlanRefusalNoticeProps {
  groupId: string
  /** The refusal the API sent with its 402, or the socket with its `forbidden`. */
  refusal: PlanRefusal
  /**
   * The group's name, for the title ("Family has reached its note limit"). Left out, the title says
   * "This group".
   */
  groupName?: string
  /**
   * The notice comes before the person submits anything, so it leaves focus where they type. The
   * caller draws it in a `role="status"` region that is on the page before it, which announces it.
   */
  advance?: boolean
  /**
   * The refusal is about an uploaded file. `tooMany` when the group has room for some of its rows;
   * `kept` says until when the file waits, after the text. Where the screens may not sell, only the
   * title and `kept` are said.
   */
  file?: { tooMany?: boolean; kept?: string }
  /** The device has no network, so the Billing tab cannot be opened: its button is left out. */
  offline?: boolean
  navigate?: Navigate
}

/**
 * Why the group's plan refused an action, shown where the action was. The owner gets an "Open the
 * Billing tab" link; anyone else is told to ask the owner, as only the owner can change the plan.
 * Where the screens may not sell (`useSelling`), and at the household's cap on repeating entries, it
 * gives neither and says only what is allowed.
 * Focus moves to the notice, so a keyboard or screen reader user hears it, unless it is an `advance`
 * one.
 */
export function PlanRefusalNotice(
  { groupId, refusal, groupName, advance = false, file, offline, navigate }: PlanRefusalNoticeProps,
): JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!advance) box.current?.focus()
  }, [refusal, advance])
  const t = useAppText()
  // A cap of 0 means the plan allows none of it. Only the owner can choose another plan.
  const none = refusal.limit === 0 ? NONE_KEYS[refusal.entitlement] : undefined
  const tooMany = file?.tooMany ? TOO_MANY_KEYS[refusal.entitlement as LimitKey] : undefined
  const keys = none ?? tooMany ?? REFUSAL_KEYS[refusal.entitlement]
  const title = groupName === undefined
    ? t.t(keys.unnamed)
    : t.t(keys.named, { group: isolate(groupName) })
  // The household cap applies even without billing. A different plan cannot raise it.
  const householdCap = refusal.entitlement === `maxRecurringRules` && (refusal.limit ?? 0) > 0
  const selling = useSelling() && !householdCap
  // Where the screens may not sell, "Choose a plan" is left out, as are the button and the ask.
  const message = !selling && (none || file)
    ? null
    : t.t(keys.message, { count: refusal.limit ?? 0 })
  return (
    <div
      ref={box}
      tabIndex={-1}
      class="rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-focus"
      data-e2e="plan-refusal"
      data-entitlement={refusal.entitlement}
    >
      <Notice
        tone="warning"
        title={title}
        action={selling && refusal.canUpgrade && !offline && (
          <Button
            href={GROUP_PATHS.billing(groupId)}
            navigate={navigate}
            size="sm"
            class="max-sm:min-h-11"
          >
            {t.t(`PlanRefusalNotice.openBilling`)}
          </Button>
        )}
      >
        {refusal.canUpgrade || !selling ? message : (
          <span data-e2e="plan-refusal-ask-owner">
            {!none && `${message} `}
            {t.t(`PlanRefusalNotice.askOwner`)}
          </span>
        )}
        {file?.kept && (
          <span class="mt-1 block text-pretty" data-e2e="plan-refusal-kept">{file.kept}</span>
        )}
      </Notice>
    </div>
  )
}

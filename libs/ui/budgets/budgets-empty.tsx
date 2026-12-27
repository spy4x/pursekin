import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { ListEmpty } from "../notes/notes-screen.tsx"
import { CATEGORY_PATHS, type Navigate } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { ApiDocsLink } from "../tokens/api-tokens.tsx"

/**
 * The link to the budgets' help page, a space after the text before it. Nothing when the server runs
 * no website.
 */
export function BudgetsHelp({ href }: { href?: string | null }): JSX.Element | null {
  const t = useAppText()
  if (!href) return null
  return (
    <>
      {` `}
      <ApiDocsLink href={href} dataE2E="budgets-help">{t.t(`HelpLink.budgets`)}</ApiDocsLink>
    </>
  )
}

/** The page of a household with no expense category: a writer adds one, a viewer reads why. */
export function BudgetsEmpty(
  { canWrite, helpHref, navigate }: {
    canWrite: boolean
    helpHref?: string | null
    navigate?: Navigate
  },
): JSX.Element {
  const t = useAppText()
  return (
    <ListEmpty
      title={canWrite ? t.t(`Budgets.emptyTitle`) : t.t(`Budgets.emptyViewer`)}
      description={canWrite ? t.t(`Budgets.emptyText`) : undefined}
      action={canWrite && (
        <div class="flex flex-col items-center gap-2 text-sm">
          <Button
            href={CATEGORY_PATHS.new}
            navigate={navigate}
            variant="secondary"
            data-e2e="budgets-add-category"
          >
            {t.t(`Budgets.emptyAction`)}
          </Button>
          <BudgetsHelp href={helpHref} />
        </div>
      )}
    />
  )
}

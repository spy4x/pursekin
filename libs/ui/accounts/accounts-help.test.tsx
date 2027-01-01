/** The empty accounts list's link to its help page on the product's website. */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import { AccountKind } from "@domain/accounts"
import { type AccountRow, AccountsScreen } from "./accounts-screen.tsx"

const noop = () => Promise.resolve()
const wallet: AccountRow = {
  id: `019a0000-0000-7000-8000-0000000000a1`,
  name: `Wallet`,
  kind: AccountKind.CASH,
  currency: `EUR`,
  startingBalance: 0,
  balance: 0,
  isDefault: false,
  archived: false,
}

const listHtml = (helpHref: string | null, accounts: AccountRow[] = []) =>
  renderToString(
    <AccountsScreen
      group={{ id: `019a0000-0000-7000-8000-000000000001`, name: `Home`, canWrite: true }}
      accounts={accounts}
      deleted={null}
      showArchived={false}
      loading={false}
      listError={null}
      actions={{ onArchive: noop, onSetDefault: noop, onDelete: noop, onRestore: noop }}
      helpHref={helpHref}
    />,
  )

describe(`the accounts help link`, () => {
  const helpHref = `https://www.example.com/docs/accounts`

  it(`opens the help page in a new tab from an empty list`, () => {
    const link = /<a [^>]*data-e2e="accounts-help"[^>]*>[\s\S]*?<\/a>/.exec(listHtml(helpHref))?.[0]
    expect(link).toContain(`href="${helpHref}"`)
    expect(link).toContain(`target="_blank"`)
    expect(link).toContain(`How accounts work`)
  })

  it(`is left out without a website, and once there is an account`, () => {
    expect(listHtml(null)).not.toContain(`accounts-help`)
    expect(listHtml(helpHref, [wallet])).not.toContain(`accounts-help`)
  })
})

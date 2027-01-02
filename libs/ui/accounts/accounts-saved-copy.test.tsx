/**
 * What the accounts page says about figures that are not final: a copy saved on the device, and
 * changes that still wait to be sent.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import { AccountsScreen, type AccountsScreenProps } from "./accounts-screen.tsx"

const props: AccountsScreenProps = {
  group: { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true },
  accounts: [],
  deleted: null,
  showArchived: false,
  loading: false,
  listError: null,
}
const html = (over: Partial<AccountsScreenProps>) =>
  renderToString(<AccountsScreen {...props} {...over} />)

describe("the accounts page with figures that are not final", () => {
  it("says the balances are a saved copy, and from when", () => {
    const shown = html({ savedAt: Date.UTC(2026, 10, 12, 9, 30) })
    expect(shown).toContain("Saved copy of your accounts")
    expect(shown).toMatch(/saved on this device: .*2026/)
    expect(html({ savedAt: null })).not.toContain("Saved copy")
  })

  it("says how many changes are waiting and not in the balances", () => {
    expect(html({ waiting: 1 })).toContain("1 change ")
    expect(html({ waiting: 3 })).toContain("3 changes ")
    expect(html({ waiting: 0 })).not.toContain("in these balances")
  })

  it("says neither in the trash, whose list is always the server's", () => {
    const shown = html({ deleted: [], savedAt: 1_000, waiting: 2 })
    expect(shown).not.toContain("Saved copy")
    expect(shown).not.toContain("in these balances")
  })
})

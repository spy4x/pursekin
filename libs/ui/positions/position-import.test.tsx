/**
 * The positions kind on the import pages: the account it asks for before the upload, and where
 * "Go to" and "Show removed" lead once saved.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { GroupRole } from "@domain/groups"
import { importKindView, withLinkedOptions } from "../imports/import-kinds.ts"
import { ImportNewScreen } from "../imports/import-screen.tsx"
import { ACCOUNT_PATHS } from "../shell/progressive.tsx"
import type { StatementAccount } from "../imports/statement-import.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document, location: globalThis.location }

beforeAll(() => {
  Object.assign(globalThis, { document: window.document, location: window.location })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

function account(id: string, kind: AccountKind, over: Partial<StatementAccount> = {}) {
  return { id, name: id, currency: "USD", kind, archived: false, isDefault: false, ...over }
}

const ACCOUNTS = [
  account("brokerage", AccountKind.INVESTMENT),
  account("bank", AccountKind.BANK),
  account("old-broker", AccountKind.INVESTMENT, { archived: true }),
]

function view(data: { saved?: unknown; accounts?: StatementAccount[] } = {}) {
  return importKindView("positions", {
    notes: false,
    statement: { accounts: data.accounts ?? ACCOUNTS, categories: [], saved: data.saved },
  })!
}

async function mount(kind: ReturnType<typeof view>): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(<ImportNewScreen kind={kind} groupName="Family" recent={[]} />, root!))
}

function optionValues(): string[] {
  return [...document.querySelectorAll(`[data-e2e=position-import-account] option`)]
    .map((option) => (option as unknown as HTMLOptionElement).value)
}

describe("the positions kind view", () => {
  it("offers only live investment accounts to put the positions into", async () => {
    await mount(view())
    expect(optionValues()).toEqual(["", "brokerage"])
    expect(document.querySelector("[data-e2e=position-import-no-accounts]")).toBeNull()
  })

  it("sends the person to add an investment account when the household has none", async () => {
    await mount(view({ accounts: [account("bank", AccountKind.BANK)] }))
    expect(document.querySelector("[data-e2e=position-import-no-accounts] a")!.getAttribute("href"))
      .toBe(ACCOUNT_PATHS.new)
  })

  it("preselects the account a link names", async () => {
    const linked = withLinkedOptions(view(), new URLSearchParams({ accountId: "brokerage" }))
    await mount(linked)
    const select = document.querySelector("[data-e2e=position-import-account]")!
    expect((select as unknown as HTMLSelectElement).value).toBe("brokerage")
  })

  it("is ready only once an account is chosen", () => {
    const { options } = view()
    expect(options!.ready({ accountId: "" })).toBe(false)
    expect(options!.ready({ accountId: "brokerage" })).toBe(true)
  })

  it("leads to the saved account's page, and to the account list without one", () => {
    const saved = view({ saved: { accountId: "brokerage" } })
    expect(saved.href).toBe(ACCOUNT_PATHS.account("brokerage"))
    expect(saved.removed.href).toBe(ACCOUNT_PATHS.account("brokerage"))
    expect(view().href).toBe(ACCOUNT_PATHS.list)
  })

  it("lets an editor import and a viewer not", () => {
    expect(view().canCreate(GroupRole.EDITOR)).toBe(true)
    expect(view().canCreate(GroupRole.VIEWER)).toBe(false)
  })
})

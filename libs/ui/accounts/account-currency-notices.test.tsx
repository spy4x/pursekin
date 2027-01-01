/**
 * What the account editor and list say about a currency: the notice a kind switch leaves when it
 * empties the currency and the starting balance, and a list row that names its code once.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import {
  AccountEditorScreen,
  type AccountEditorScreenProps,
  type AccountFormValue,
} from "./account-editor-screen.tsx"
import { type AccountRow, AccountsScreen, type AccountsScreenProps } from "./accounts-screen.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  HTMLElement: globalThis.HTMLElement,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
  // Preact draws into `document`; a form is read with the DOM's own FormData, a link is routed
  // only on the page's own origin, and a dropdown reads styles.
  Object.assign(globalThis, {
    document: window.document,
    HTMLElement: window.HTMLElement,
    FormData: window.FormData,
    location: window.location,
    getComputedStyle: window.getComputedStyle.bind(window),
  })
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

async function mount(node: VNode): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(node, root!))
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

/** Types `value` into a field the way a person does: the value changes, then `input` fires. */
async function type(selector: string, value: string): Promise<void> {
  const field = find<HTMLInputElement>(selector)
  field.value = value
  await act(() => {
    field.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
  })
}

const home = { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true }

function account(over: Partial<AccountRow> & Pick<AccountRow, "id" | "name">): AccountRow {
  return {
    kind: AccountKind.BANK,
    currency: "USD",
    startingBalance: 0,
    balance: 0,
    isDefault: false,
    archived: false,
    ...over,
  }
}

const noop = () => Promise.resolve()
const actions = { onArchive: noop, onSetDefault: noop, onDelete: noop, onRestore: noop }

const listDefaults: AccountsScreenProps = {
  group: home,
  accounts: [],
  deleted: null,
  showArchived: false,
  loading: false,
  listError: null,
  actions,
}

const NEW_FORM: AccountFormValue = {
  name: "",
  kind: AccountKind.CASH,
  currency: null,
  startingBalance: null,
  aliases: [],
}

const NO_ERRORS = { name: null, currency: null, form: null }

/** The editor with its form value held in state, as the app's store holds it. */
function Editor(
  props: Partial<AccountEditorScreenProps> & { start: AccountFormValue; seen: AccountFormValue[] },
) {
  const [value, setValue] = useState(props.start)
  return (
    <AccountEditorScreen
      group={home}
      loading={false}
      notFound={false}
      account={null}
      errors={NO_ERRORS}
      saving={false}
      dirty={false}
      {...props}
      value={value}
      onChange={(next) => {
        props.seen.push(next)
        setValue(next)
      }}
    />
  )
}

const CURRENCY = "[data-e2e=account-currency-field] input"

describe("AccountEditorScreen after a kind switch", () => {
  /** Picks `code` in the currency field the way a person does: types it, then presses Enter. */
  async function pickCurrency(code: string): Promise<void> {
    await type(CURRENCY, code)
    await act(() => {
      find(CURRENCY).dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as unknown as Event,
      )
    })
  }

  const CRYPTO_FORM: AccountFormValue = { ...NEW_FORM, kind: AccountKind.CRYPTO, currency: "BTC" }

  /** Picks `kind` in the kind select the way a person does. */
  async function pickKind(kind: AccountKind): Promise<void> {
    const select = find<HTMLSelectElement>("[data-e2e=account-kind]")
    select.value = String(kind)
    await act(() => {
      select.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    })
  }

  /** The currency field's message, its Arabic-safe isolation marks dropped; `null` for none. */
  function currencyNotice(): string | null {
    const text = document.getElementById("account-currency-error")?.textContent ?? null
    return text === null ? null : text.replace(/[⁨⁩]/g, "")
  }

  const asset = account({
    id: `a`,
    name: `House`,
    kind: AccountKind.ASSET,
    currency: `EUR`,
    startingBalance: 1234,
    balance: 1234,
  })
  const start = { ...asset, aliases: [] }

  it(`restores a saved asset's currency and value after switching to Crypto and back`, async () => {
    const seen: AccountFormValue[] = []
    await mount(<Editor account={asset} start={start} seen={seen} />)

    await pickKind(AccountKind.CRYPTO)
    await pickKind(AccountKind.ASSET)

    expect(seen.at(-1)).toMatchObject({ currency: `EUR`, startingBalance: 1234 })
    expect(currencyNotice()).toBeNull()
  })

  it(`shows why yen cleared a saved asset's amount and lets the person replace it`, async () => {
    const seen: AccountFormValue[] = []
    await mount(<Editor account={asset} start={start} seen={seen} />)

    await pickCurrency(`JPY`)

    expect(document.body.textContent).toContain(`does not fit JPY`)
    await type(`[data-e2e=account-starting-balance] input[type=text]`, `12`)
    expect(seen.at(-1)).toMatchObject({ currency: `JPY`, startingBalance: 12 })
  })

  it(`restores a saved asset's value when its saved currency is chosen again`, async () => {
    const seen: AccountFormValue[] = []
    await mount(<Editor account={asset} start={start} seen={seen} />)

    await pickCurrency(`JPY`)
    await pickCurrency(`EUR`)

    expect(seen.at(-1)).toMatchObject({ currency: `EUR`, startingBalance: 1234 })
    expect(document.querySelectorAll(`[data-e2e=account-starting-balance]`).length).toBe(0)
  })

  for (
    const [kind, label] of [
      [AccountKind.ASSET, `Value now`],
      [AccountKind.LIABILITY, `Balance now`],
    ] as const
  ) {
    it(`labels the amount of a saved ${AccountKind[kind]} in a new currency "${label}"`, async () => {
      const saved = { ...asset, kind }
      await mount(<Editor account={saved} start={{ ...start, kind }} seen={[]} />)

      await pickCurrency(`JPY`)

      const field = find(`[data-e2e=account-starting-balance]`)
      expect(field.querySelector(`label`)?.textContent).toContain(label)
      expect(field.textContent).not.toContain(`statement`)
    })
  }

  it(`ties "Type an amount." to the amount field and moves the focus there`, async () => {
    await mount(
      <Editor
        account={asset}
        start={{ ...start, currency: `JPY`, startingBalance: null }}
        seen={[]}
        errors={{ ...NO_ERRORS, startingBalance: `TransactionMessages.amountRequired` }}
      />,
    )

    const input = find<HTMLInputElement>(`#account-starting-balance`)
    const described = (input.getAttribute(`aria-describedby`) ?? ``).split(` `)
      .map((id) => document.getElementById(id)?.textContent).join(` `)
    expect(described).toContain(`Type an amount.`)
    expect(input.getAttribute(`aria-invalid`)).toBe(`true`)
    expect(document.activeElement?.id).toBe(`account-starting-balance`)
  })

  it(`still says "Type an amount." when another device saved the draft's currency, which hides the field`, async () => {
    await mount(
      <Editor
        account={asset}
        start={{ ...start, startingBalance: null }}
        seen={[]}
        errors={{ ...NO_ERRORS, startingBalance: `TransactionMessages.amountRequired` }}
      />,
    )

    expect(document.querySelectorAll(`[data-e2e=account-starting-balance]`).length).toBe(0)
    expect(document.body.textContent).toContain(`Type an amount.`)
  })

  it("says on the currency field that Crypto cleared the dollars and the 12.34 starting balance", async () => {
    const seen: AccountFormValue[] = []
    await mount(
      <Editor
        start={{ ...NEW_FORM, kind: AccountKind.BANK, currency: "USD", startingBalance: 1234 }}
        seen={seen}
      />,
    )

    await pickKind(AccountKind.CRYPTO)

    expect(seen.at(-1)).toMatchObject({ currency: null, startingBalance: null })
    expect(currencyNotice()).toBe(
      "Crypto does not take USD, so the currency and the starting balance $12.34 were cleared. Choose them again.",
    )
  })

  it("says only the currency was cleared when no starting balance was typed", async () => {
    await mount(
      <Editor start={{ ...NEW_FORM, kind: AccountKind.BANK, currency: "USD" }} seen={[]} />,
    )

    await pickKind(AccountKind.CRYPTO)

    expect(currencyNotice()).toBe(
      "Crypto does not take USD, so the currency was cleared. Choose one again.",
    )
  })

  it("treats the new account's zero starting balance as nothing typed", async () => {
    await mount(<Editor start={{ ...CRYPTO_FORM, startingBalance: 0 }} seen={[]} />)

    await pickKind(AccountKind.BANK)

    expect(currencyNotice()).toBe(
      "Bank does not take BTC, so the currency was cleared. Choose one again.",
    )
  })

  it("ties the notice to the currency input, which a screen reader then reads as invalid", async () => {
    await mount(
      <Editor start={{ ...NEW_FORM, kind: AccountKind.BANK, currency: "USD" }} seen={[]} />,
    )
    const input = find<HTMLInputElement>(CURRENCY)
    expect(input.getAttribute("aria-invalid")).not.toBe("true")

    await pickKind(AccountKind.CRYPTO)

    expect(input.id).toBe("account-currency")
    expect(input.getAttribute("aria-describedby")).toContain("account-currency-error")
    expect(input.getAttribute("aria-invalid")).toBe("true")
  })

  it("says Bank cleared the coin and its 0.5 BTC starting balance", async () => {
    const seen: AccountFormValue[] = []
    await mount(<Editor start={{ ...CRYPTO_FORM, startingBalance: 50_000_000 }} seen={seen} />)

    await pickKind(AccountKind.BANK)

    expect(seen.at(-1)).toMatchObject({ currency: null, startingBalance: null })
    expect(currencyNotice()).toBe(
      "Bank does not take BTC, so the currency and the starting balance BTC 0.50000000 were cleared. Choose them again.",
    )
  })

  for (
    const [name, start] of [
      ["dollars kept by Cash", { ...NEW_FORM, kind: AccountKind.BANK, currency: "USD" }],
      ["no currency yet", { ...NEW_FORM, kind: AccountKind.BANK }],
    ] as const
  ) {
    it(`says nothing on a kind switch that clears nothing: ${name}`, async () => {
      const seen: AccountFormValue[] = []
      await mount(<Editor start={{ ...start, startingBalance: 1234 }} seen={seen} />)

      await pickKind(start.currency === null ? AccountKind.CRYPTO : AccountKind.CASH)

      expect(seen.at(-1)?.startingBalance).toBe(1234)
      expect(currencyNotice()).toBeNull()
    })
  }

  it("drops the kind notice once a currency is chosen", async () => {
    await mount(
      <Editor start={{ ...NEW_FORM, kind: AccountKind.BANK, currency: "USD" }} seen={[]} />,
    )
    await pickKind(AccountKind.CRYPTO)
    expect(currencyNotice()).not.toBeNull()

    await pickCurrency("BTC")

    expect(currencyNotice()).toBeNull()
  })

  it("drops the kind notice on a switch back to a kind the empty currency fits", async () => {
    await mount(
      <Editor start={{ ...NEW_FORM, kind: AccountKind.BANK, currency: "USD" }} seen={[]} />,
    )
    await pickKind(AccountKind.CRYPTO)
    expect(currencyNotice()).not.toBeNull()

    await pickKind(AccountKind.BANK)

    expect(currencyNotice()).toBeNull()
  })

  it("shows the server's currency error instead of the kind notice", async () => {
    await mount(
      <Editor
        start={{ ...NEW_FORM, kind: AccountKind.BANK, currency: "USD" }}
        errors={{ name: null, currency: `AccountEditor.chooseCurrencyFirst`, form: null }}
        seen={[]}
      />,
    )

    await pickKind(AccountKind.CRYPTO)

    expect(currencyNotice()).toBe("Choose a currency first.")
  })
})

describe("AccountsScreen currency code", () => {
  /** The row of `listed`, alone on the list, drawn in `locale`'s region format. */
  async function mountRow(listed: AccountRow, locale = "en"): Promise<HTMLElement> {
    await mount(
      <FormatContext.Provider
        value={createFormatters({ locale, timeZone: "UTC", hourCycle: null })}
      >
        <AccountsScreen {...listDefaults} accounts={[listed]} />
      </FormatContext.Provider>,
    )
    return find(`[data-e2e=account-${listed.id}]`)
  }

  const coldWallet = account({
    id: "019a0000-0000-7000-8000-0000000000b7",
    name: "Cold wallet",
    kind: AccountKind.CRYPTO,
    currency: "BTC",
    balance: 50_000_000,
  })

  it("names a coin once in its row: the balance BTC 0.50000000 already says BTC", async () => {
    const row = await mountRow(coldWallet)

    // A count, not the element: a failing match on a DOM node prints the whole document.
    expect(row.querySelectorAll("[data-e2e=account-currency]").length).toBe(0)
    expect(row.textContent!.split("BTC").length - 1).toBe(1)
  })

  it("names a coin once in an Arabic row too, where the code follows the amount", async () => {
    const row = await mountRow(coldWallet, "ar")

    // A count, not the element: a failing match on a DOM node prints the whole document.
    expect(row.querySelectorAll("[data-e2e=account-currency]").length).toBe(0)
    expect(row.textContent!.split("BTC").length - 1).toBe(1)
  })

  it("keeps a coin's code beside a balance too large to show, which draws no code", async () => {
    const row = await mountRow({ ...coldWallet, balance: null })

    expect(row.querySelector("[data-e2e=account-currency]")?.textContent).toBe("BTC")
  })

  it("keeps the code beside a dollar balance, which English draws as $12.34", async () => {
    const row = await mountRow(
      account({ id: "019a0000-0000-7000-8000-0000000000b8", name: "Main", balance: 1234 }),
    )

    expect(row.querySelector("[data-e2e=account-balance]")?.textContent).toBe("$12.34")
    expect(row.querySelector("[data-e2e=account-currency]")?.textContent).toBe("USD")
  })

  it("names francs once: English draws the balance as CHF 12.34, with no symbol", async () => {
    const row = await mountRow(
      account({
        id: "019a0000-0000-7000-8000-0000000000b9",
        name: "Zurich",
        currency: "CHF",
        balance: 1234,
      }),
    )

    expect(row.querySelector("[data-e2e=account-balance]")?.textContent).toBe("CHF 12.34")
    // A count, not the element: a failing match on a DOM node prints the whole document.
    expect(row.querySelectorAll("[data-e2e=account-currency]").length).toBe(0)
  })
})

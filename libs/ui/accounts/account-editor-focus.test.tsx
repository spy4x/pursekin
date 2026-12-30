/**
 * Where the account editor puts the focus after a refused save: the first field with an error, in
 * the order the page shows them.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import {
  AccountEditorScreen,
  type AccountEditorScreenProps,
  type AccountFormValue,
} from "./account-editor-screen.tsx"

type Errors = AccountEditorScreenProps["errors"]

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  HTMLElement: globalThis.HTMLElement,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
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

const none: Errors = { name: null, currency: null, form: null, plan: null }
const blank: AccountFormValue = {
  name: "",
  kind: AccountKind.BANK,
  currency: null,
  startingBalance: null,
  aliases: [],
}
const message = { key: "Accounts.readOnly" } as const

/** Sets the errors from outside, as an answer from the server does. */
let answer: (errors: Errors) => void

/**
 * The screen with a parent that owns its value and errors. A save refuses with `refusal`, and each
 * render hands the screen a new errors object, as the app's view does.
 */
function Editor({ value, refusal }: { value: Partial<AccountFormValue>; refusal: Errors }) {
  const [form, setForm] = useState<AccountFormValue>({ ...blank, ...value })
  const [errors, setErrors] = useState(none)
  answer = setErrors
  return (
    <AccountEditorScreen
      group={{ id: "home", name: "Home", canWrite: true }}
      loading={false}
      notFound={false}
      account={null}
      value={form}
      onChange={setForm}
      errors={{ ...errors }}
      saving={false}
      dirty
      onSave={() => setErrors({ ...refusal })}
    />
  )
}

async function mount(value: Partial<AccountFormValue>, refusal: Errors): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(<Editor value={value} refusal={refusal} />, root!))
}

function input(id: string): HTMLInputElement {
  const element = document.getElementById(id)
  if (!element) throw new Error(`the page has no #${id}`)
  return element as HTMLInputElement
}

/** The id of the focused element, so a failure prints a name and not the whole document. */
const focused = () => document.activeElement?.id ?? null

/** Submits the form; it calls `onSave` one tick later, so the act waits for that. */
async function submit(): Promise<void> {
  await act(async () => {
    document.querySelector("form")!.dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event,
    )
    await Promise.resolve()
  })
}

const noCurrency: Errors = { ...none, currency: message }
const neither: Errors = { ...none, name: message, currency: message }

describe("AccountEditorScreen after a refused save", () => {
  it("focuses the currency, marked invalid with its error, when only it is missing", async () => {
    await mount({ name: "Wallet" }, noCurrency)
    await submit()

    expect(focused()).toBe("account-currency")
    expect(input("account-currency").getAttribute("aria-invalid")).toBe("true")
    expect(document.getElementById("account-currency-error")?.textContent).toBeTruthy()
  })

  for (const name of ["", "   "]) {
    it(`focuses the name first when the currency is missing too and the name is "${name}"`, async () => {
      await mount({ name }, neither)
      await submit()

      expect(focused()).toBe("account-name")
    })
  }

  it("focuses the field again when the same save is refused again", async () => {
    await mount({ name: "Wallet" }, noCurrency)
    await submit()
    input("account-name").focus()
    await submit()

    expect(focused()).toBe("account-currency")
  })

  for (const field of ["aliases", "currency"] as const) {
    it(`focuses the ${field} when a refusal of it arrives after the save`, async () => {
      await mount({ name: "Wallet", currency: "EUR" }, none)
      await submit()
      input("account-name").focus()
      await act(() => answer({ ...none, [field]: message }))

      expect(focused()).toBe(`account-${field}`)
    })
  }

  it("leaves the focus where the person types while the error stays", async () => {
    await mount({ name: "Wallet" }, noCurrency)
    await submit()
    const name = input("account-name")
    name.focus()
    name.value = "Purse"
    await act(() => {
      name.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })

    expect(input("account-name").value).toBe("Purse")
    expect(focused()).toBe("account-name")
  })
})

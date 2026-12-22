/**
 * The Clipper's own screens (connect, problem, saved and the connection's footer), driven in a
 * browser DOM (happy-dom): what reaches the extension, where focus goes, the names a screen reader
 * reads, and no English left in another language.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { ENGLISH, englishLeft, PSEUDO } from "./i18n-testing.ts"
import {
  ClipperConnectScreen,
  type ClipperConnectScreenProps,
  ClipperDrafts,
  type ClipperDraftsProps,
  ClipperFooter,
  ClipperProblemScreen,
  ClipperSavedScreen,
  ClipperSummary,
} from "./clipper-screens.tsx"

const window = new Window({ url: "chrome-extension://clipper/popup.html" })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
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

async function mount(node: VNode, t = ENGLISH): Promise<void> {
  if (!root) {
    root = document.createElement("div")
    document.body.append(root)
  }
  await act(() => render(<I18nContext.Provider value={t}>{node}</I18nContext.Provider>, root!))
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

/** The text of the `<label>` that names the field `selector` finds. */
function labelOf(selector: string): string | null | undefined {
  return document.querySelector(`label[for="${find(selector).id}"]`)?.textContent
}

const NO_ERRORS = { server: null, token: null, group: null, form: null }

function connectProps(
  calls: unknown[][],
  props: Partial<ClipperConnectScreenProps> = {},
): ClipperConnectScreenProps {
  return {
    value: { server: "https://app.pursekin.com", token: "", group: "" },
    onChange: (next) => void calls.push(["change", next]),
    errors: NO_ERRORS,
    pending: false,
    onConnect: () => void calls.push(["connect"]),
    ...props,
  }
}

describe("ClipperConnectScreen", () => {
  it("names every field and hands what is typed and the submit to the extension", async () => {
    const calls: unknown[][] = []
    await mount(<ClipperConnectScreen {...connectProps(calls)} />)

    expect(labelOf(`[data-e2e="clipper-server"]`)).toContain("Server")
    expect(labelOf(`[data-e2e="clipper-token"]`)).toContain("API token")
    expect(labelOf(`[data-e2e="clipper-group"]`)).toContain("Household")
    expect(find<HTMLInputElement>(`[data-e2e="clipper-token"]`).type).toBe("password")

    const group = find<HTMLInputElement>(`[data-e2e="clipper-group"]`)
    group.value = "https://app.pursekin.com/groups/x"
    await act(() => {
      group.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
    await act(async () => {
      group.closest("form")!.dispatchEvent(
        new window.SubmitEvent("submit", { bubbles: true, cancelable: true }) as unknown as Event,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(calls).toEqual([["change", { group: "https://app.pursekin.com/groups/x" }], [
      "connect",
    ]])
  })

  it("moves focus to the form's error when one appears", async () => {
    const calls: unknown[][] = []
    await mount(<ClipperConnectScreen {...connectProps(calls)} />)
    await mount(
      <ClipperConnectScreen
        {...connectProps(calls, { errors: { ...NO_ERRORS, form: "Clipper.unreachable" } })}
      />,
    )

    expect(document.activeElement?.textContent).toContain("Can't reach the server")
  })

  it("moves focus to the first field whose error appears", async () => {
    await mount(<ClipperConnectScreen {...connectProps([])} />)
    await mount(
      <ClipperConnectScreen
        {...connectProps([], {
          errors: { ...NO_ERRORS, token: "Clipper.tokenRequired", group: "Clipper.groupInvalid" },
        })}
      />,
    )

    expect(document.activeElement?.getAttribute("data-e2e")).toBe("clipper-token")
  })

  it("shows each field's error under its field", async () => {
    await mount(
      <ClipperConnectScreen
        {...connectProps([], { errors: { ...NO_ERRORS, group: "Clipper.groupInvalid" } })}
      />,
    )

    const describedBy = find(`[data-e2e="clipper-group"]`).getAttribute("aria-describedby") ?? ""
    const described = describedBy.split(" ").map((id) => document.getElementById(id)?.textContent)
    expect(described.join(" ")).toContain("Paste your household's address")
  })

  it("leaves no English in another language", async () => {
    await mount(<ClipperConnectScreen {...connectProps([])} />, PSEUDO)

    expect(englishLeft(document.body, ["https://app.pursekin.com"])).toEqual([])
  })
})

describe("ClipperProblemScreen", () => {
  it("offers Try again only when trying again may help", async () => {
    const calls: unknown[][] = []
    await mount(<ClipperProblemScreen message="Reason.TOKEN_INVALID" footer={null} />)
    expect(find(`[data-e2e="clipper-problem"]`).textContent).toContain("revoked")
    expect(document.querySelector(`[data-e2e="clipper-retry"]`)).toBeNull()

    await mount(
      <ClipperProblemScreen
        message="Clipper.unreachable"
        onRetry={() => void calls.push(["retry"])}
        footer={null}
      />,
    )
    await act(() => find(`[data-e2e="clipper-retry"]`).click())
    expect(calls).toEqual([["retry"]])
  })
})

describe("ClipperSavedScreen", () => {
  it("opens the household's entries in a tab of their own, not in the popup", async () => {
    const href = "https://app.pursekin.com/transactions?group=g"
    await mount(<ClipperSavedScreen href={href} footer={null} />)

    const open = find<HTMLAnchorElement>(`[data-e2e="clipper-open"]`)
    expect(open.getAttribute("href")).toBe(href)
    expect(open.getAttribute("target")).toBe("_blank")
    expect(find(`[data-e2e="clipper-saved"]`).textContent).toContain("added to your household")
  })
})

describe("ClipperDrafts", () => {
  const refused = [{
    id: "a",
    memo: "",
    amount: 500,
    currency: "USD",
    reason: "Code.internal",
  }]
  const drafts = (
    props: Partial<ClipperDraftsProps> = {},
  ) => <ClipperDrafts refused={[]} onDelete={() => {}} {...props} />

  it("draws nothing with no drafts", async () => {
    await mount(drafts())

    expect(document.body.textContent).toBe("")
    expect(document.querySelector("section")).toBeNull()
  })

  it("names a draft with no note and offers no Edit without a form", async () => {
    await mount(drafts({ refused }))

    expect(find(`[data-e2e="clipper-refused"]`).textContent).toContain("Entry without a note")
    expect(document.querySelector(`[data-e2e="clipper-draft-edit"]`)).toBeNull()
    expect(document.querySelector(`[data-e2e="clipper-draft-delete"]`)).not.toBeNull()
  })
})

describe("ClipperSummary", () => {
  it("announces both counts in one region that was there before", async () => {
    await mount(<ClipperSummary pending={0} refused={0} onSeeWhy={() => {}} />)
    const region = find(`[aria-live="polite"]`)
    expect(document.body.textContent).toBe("")

    await mount(<ClipperSummary pending={2} refused={2} onSeeWhy={() => {}} />)

    expect(region.isConnected).toBe(true)
    expect(region.textContent).toContain("2 entries waiting to be sent")
    expect(region.textContent).toContain("2 entries weren't added")
    expect(region.querySelectorAll("button").length).toBe(0)
    expect(region.querySelectorAll(`[aria-live], [role="status"], [role="alert"]`).length).toBe(0)
    expect(document.querySelectorAll(`[aria-live]`).length).toBe(1)
  })
})

describe("ClipperFooter", () => {
  it("names the server and disconnects on request", async () => {
    const calls: unknown[][] = []
    await mount(
      <ClipperFooter host="money.example.com" onDisconnect={() => void calls.push(["off"])} />,
    )

    expect(document.body.textContent).toContain("Connected to money.example.com")
    await act(() => find(`[data-e2e="clipper-disconnect"]`).click())
    expect(calls).toEqual([["off"]])
  })
})

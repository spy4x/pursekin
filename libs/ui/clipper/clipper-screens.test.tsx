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
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import rruleEn from "@spy4x/time/rrule-words/en"
import appEn from "@i18n/app/en.ts"
import appAr from "@i18n/app/ar.ts"
import appJa from "@i18n/app/ja.ts"
import appZhCn from "@i18n/app/zh-CN.ts"
import { ENGLISH, englishLeft, PSEUDO } from "../shell/i18n-testing.ts"
import {
  ClipperConnectScreen,
  type ClipperConnectScreenProps,
  ClipperDeleteDialog,
  ClipperDisconnectDialog,
  ClipperDrafts,
  type ClipperDraftsProps,
  ClipperFooter,
  ClipperKeptScreen,
  ClipperProblemScreen,
  ClipperRepeat,
  type ClipperRepeatProps,
  ClipperSavedScreen,
  ClipperSummary,
} from "./clipper-screens.tsx"
import { newRecurringValue } from "../recurring/recurring-parts.tsx"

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

  it("omits native required and type=url so empty submits use the app's own messages", async () => {
    await mount(<ClipperConnectScreen {...connectProps([])} />)

    const server = find<HTMLInputElement>(`[data-e2e="clipper-server"]`)
    const token = find<HTMLInputElement>(`[data-e2e="clipper-token"]`)
    const group = find<HTMLInputElement>(`[data-e2e="clipper-group"]`)

    expect(server.type).toBe("text")
    expect(server.getAttribute("inputmode")).toBe("url")
    expect(server.hasAttribute("required")).toBe(false)
    expect(token.hasAttribute("required")).toBe(false)
    expect(group.hasAttribute("required")).toBe(false)
    expect(server.getAttribute("aria-required")).toBe("true")
    expect(token.getAttribute("aria-required")).toBe("true")
    expect(group.getAttribute("aria-required")).toBe("true")
    expect(document.activeElement).not.toBe(document.body)
  })

  it("leaves no English in another language", async () => {
    await mount(<ClipperConnectScreen {...connectProps([])} />, PSEUDO)

    expect(englishLeft(document.body, ["https://app.pursekin.com"])).toEqual([])
  })
})

describe("ClipperProblemScreen", () => {
  it("offers Try again only when trying again may help, and next-step guidance otherwise", async () => {
    const calls: unknown[][] = []
    await mount(<ClipperProblemScreen message="Reason.TOKEN_INVALID" footer={null} />)
    expect(find(`[data-e2e="clipper-problem"]`).textContent).toContain("revoked")
    expect(document.querySelector(`[data-e2e="clipper-retry"]`)).toBeNull()
    expect(find(`[data-e2e="clipper-problem-next"]`).textContent).toContain("API tokens")
    expect(document.activeElement).not.toBe(document.body)

    await mount(
      <ClipperProblemScreen
        message="Clipper.unreachable"
        onRetry={() => void calls.push(["retry"])}
        footer={null}
      />,
    )
    expect(document.querySelector(`[data-e2e="clipper-problem-next"]`)).toBeNull()
    await act(() => find(`[data-e2e="clipper-retry"]`).click())
    expect(calls).toEqual([["retry"]])
  })

  const refused = (reason: string) => ({ error: { message: "m", reason } })
  for (
    const [name, message, title, next] of [
      ["a viewer", refused("ROLE_INSUFFICIENT"), undefined, "editor role"],
      ["a plain key", "Reason.TOKEN_INVALID", undefined, "API tokens"],
      ["another refusal", refused("TOKEN_SCOPE"), undefined, "API tokens"],
      ["a titled problem", "Clipper.storageFailed", "Clipper.storageTitle", "API tokens"],
    ] as const
  ) {
    it(`names the next step for ${name}`, async () => {
      await mount(<ClipperProblemScreen message={message} title={title} footer={null} />)

      expect(find(`[data-e2e="clipper-problem-next"]`).textContent).toContain(next)
    })
  }
})

describe("ClipperSavedScreen", () => {
  it("opens the household's entries in a tab of their own, not in the popup", async () => {
    const href = "https://app.pursekin.com/transactions?group=g"
    await mount(<ClipperSavedScreen href={href} repeats={false} footer={null} />)

    const open = find<HTMLAnchorElement>(`[data-e2e="clipper-open"]`)
    expect(open.getAttribute("href")).toBe(href)
    expect(open.getAttribute("target")).toBe("_blank")
    expect(find(`[data-e2e="clipper-saved"]`).textContent).toContain("added to your household")
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe("ClipperKeptScreen", () => {
  it("moves focus off document.body on mount", async () => {
    await mount(<ClipperKeptScreen footer={null} />)
    expect(find(`[data-e2e="clipper-kept"]`).textContent).toContain("next time")
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe("ClipperRepeat", () => {
  const entry = { kind: 1, amount: 999, currency: "USD", accountId: "a", categoryId: "c", memo: "" }
  const repeat = (from: string, props: Partial<ClipperRepeatProps> = {}) => (
    <ClipperRepeat
      value={newRecurringValue(entry, from)}
      on
      onChange={() => {}}
      today="2026-12-21"
      {...props}
    />
  )
  const text = () => find(`[data-e2e="clipper-repeat"]`).textContent

  it("says past dates are added too, and only when there are any", async () => {
    await mount(repeat("2026-12-20"))
    expect(text()).toContain("starting December 20, 2026. Transactions since then are added too.")

    await mount(repeat("2026-12-21"))
    expect(text()).toContain("starting December 21, 2026.")
    expect(text()).not.toContain("since then")
  })

  it("starts a last-day repeat on the month's last day, not on the page's 29th", async () => {
    await mount(repeat("2026-12-29"))

    expect(text()).toContain("starting December 31, 2026.")
  })

  it("names the switch and its hint, and hands the press to the extension", async () => {
    const calls: boolean[] = []
    await mount(repeat("2026-12-21", { onChange: (on) => void calls.push(on) }))
    const button = find("#clipper-repeat")

    expect(document.getElementById(button.getAttribute("aria-labelledby")!)?.textContent)
      .toBe("Repeat monthly")
    expect(document.getElementById(button.getAttribute("aria-describedby")!)?.textContent)
      .toContain("starting December 21, 2026.")
    await act(() => button.click())
    expect(calls).toEqual([false])
  })

  it("joins past-date hint sentences without a space in Japanese and Chinese, with one in English and Arabic", async () => {
    const translator = (language: string, translation: Record<string, unknown>) =>
      createTranslator({
        language,
        catalogs: [
          { source: rruleEn },
          { source: appEn, translation: translation as typeof appEn },
        ],
      })

    await mount(repeat("2026-12-20"), translator("ja", appJa))
    expect(text()).toContain("。その日以降の取引も追加されます。")
    expect(text()).not.toContain("。 その日")

    await mount(repeat("2026-12-20"), translator("zh-CN", appZhCn))
    expect(text()).toContain("。此后至今的交易也会一并添加。")
    expect(text()).not.toContain("。 此后")

    await mount(repeat("2026-12-20"), translator("ar", appAr))
    expect(text()?.replaceAll(/[\u2066-\u2069]/g, "")).toContain(
      ". تُضاف أيضًا المعاملات منذ ذلك التاريخ.",
    )

    await mount(repeat("2026-12-20"), ENGLISH)
    expect(text()).toContain(". Transactions since then are added too.")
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

  it("gives the Not added heading a visible focus style", async () => {
    await mount(drafts({ refused }))

    const heading = find(`#clipper-refused`)
    expect(heading.className).toContain("focus:ring-2")
    expect(heading.className).toContain("focus:ring-focus")
  })

  it("badges repeating drafts and names the badge in Edit and Delete descriptions", async () => {
    await mount(drafts({
      refused: [
        { ...refused[0], id: "single", memo: "Coffee", repeats: false },
        { ...refused[0], id: "repeat", memo: "", repeats: true },
      ],
      onEdit: () => {},
    }))

    const rows = document.querySelectorAll(`[data-e2e="clipper-refused"] li`)
    expect(rows[0].textContent).not.toContain("Repeating")
    expect(rows[1].textContent).toContain("Entry without a note")
    expect(rows[1].textContent).toContain("Repeating")

    const editDesc = document.getElementById(
      rows[1].querySelector(`[data-e2e="clipper-draft-edit"]`)!.getAttribute("aria-describedby")!,
    )?.textContent
    const deleteDesc = document.getElementById(
      rows[1].querySelector(`[data-e2e="clipper-draft-delete"]`)!.getAttribute("aria-describedby")!,
    )?.textContent
    expect(editDesc).toContain("Repeating")
    expect(deleteDesc).toContain("Repeating")
  })
})

describe("ClipperKeptScreen", () => {
  it("does not mention the connection when the server errored", async () => {
    await mount(<ClipperKeptScreen reason="server" footer={null} />)

    const text = find(`[data-e2e="clipper-kept"]`).textContent ?? ""
    expect(text).toContain("server")
    expect(text).not.toContain("connection")
  })
})

describe("ClipperDeleteDialog", () => {
  const base = {
    id: "a",
    memo: "Music",
    amount: 999,
    currency: "USD",
    reason: "Code.internal" as const,
  }

  it("names a repeating draft as a repeating transaction and a single draft as an entry", async () => {
    await mount(
      <ClipperDeleteDialog
        draft={{ ...base, repeats: true }}
        error={null}
        onDelete={() => {}}
        onCancel={() => {}}
      />,
    )
    const repeatDialog = find(`[data-e2e="clipper-delete"]`).textContent
    expect(repeatDialog).toContain("Delete this repeating transaction?")
    expect(repeatDialog).toContain("Delete repeating transaction")

    await mount(
      <ClipperDeleteDialog
        draft={{ ...base, repeats: false }}
        error={null}
        onDelete={() => {}}
        onCancel={() => {}}
      />,
    )
    const singleDialog = find(`[data-e2e="clipper-delete"]`).textContent
    expect(singleDialog).toContain("Delete this entry?")
    expect(singleDialog).toContain("Delete entry")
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

  it("places See why inside the red notice and outside the live region", async () => {
    await mount(<ClipperSummary pending={0} refused={1} onSeeWhy={() => {}} />)

    const seeWhy = find(`[data-e2e="clipper-see-why"]`)
    expect(find(`[data-e2e="clipper-not-added"]`).contains(seeWhy)).toBe(true)
    expect(find(`[aria-live="polite"]`).contains(seeWhy)).toBe(false)
  })

  it("calls drafts repeating transactions only when all drafts in that group repeat", async () => {
    await mount(
      <ClipperSummary
        pending={1}
        refused={2}
        pendingRepeating
        refusedRepeating
        onSeeWhy={() => {}}
      />,
    )
    expect(find(`[data-e2e="clipper-waiting"]`).textContent)
      .toContain("1 repeating transaction waiting to be sent")
    expect(find(`[data-e2e="clipper-not-added"]`).textContent)
      .toContain("2 repeating transactions weren't added")

    await mount(
      <ClipperSummary
        pending={2}
        refused={2}
        pendingRepeating={false}
        refusedRepeating={false}
        onSeeWhy={() => {}}
      />,
    )
    expect(find(`[data-e2e="clipper-waiting"]`).textContent)
      .toContain("2 entries waiting to be sent")
    expect(find(`[data-e2e="clipper-not-added"]`).textContent)
      .toContain("2 entries weren't added")
  })
})

describe("ClipperFooter", () => {
  it("stacks the label and an isolated LTR host, and disconnects on request", async () => {
    const calls: unknown[][] = []
    await mount(
      <ClipperFooter host="money.example.com" onDisconnect={() => void calls.push(["off"])} />,
    )

    const host = find(`bdi[dir="ltr"]`)
    expect(host.textContent).toBe("money.example.com")
    expect(host.getAttribute("title")).toBe("money.example.com")
    expect(document.body.textContent).toContain("Connected to")
    await act(() => find(`[data-e2e="clipper-disconnect"]`).click())
    expect(calls).toEqual([["off"]])
  })

  it("uses primary emphasis on Disconnect when requested", async () => {
    await mount(
      <ClipperFooter host="money.example.com" onDisconnect={() => {}} primary />,
    )

    expect(find(`[data-e2e="clipper-disconnect"]`).className).toContain("primary")
  })
})

describe("ClipperDisconnectDialog", () => {
  it("asks before disconnecting with danger tone and calls onConfirm/onCancel", async () => {
    const calls: string[] = []
    await mount(
      <ClipperDisconnectDialog
        host="money.example.com"
        onConfirm={() => void calls.push("confirm")}
        onCancel={() => void calls.push("cancel")}
      />,
    )

    expect(find(`[data-e2e="clipper-disconnect-dialog"]`).textContent).toContain(
      "money.example.com",
    )
    await act(() => find(`[data-e2e="clipper-disconnect-confirm"]`).click())
    await act(() => find(`[data-e2e="clipper-disconnect-cancel"]`).click())
    expect(calls).toEqual(["confirm", "cancel"])
  })
})

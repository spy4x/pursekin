/**
 * Group import wording for a record kind added by a product (`ImportKind.*` and `ImportPlace.*`
 * in the `errors` catalog). Split from `group-files.test.tsx` to stay under the file-size limit.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { GROUP_IMPORT_MAX_BYTES } from "@domain/groups"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import appEn from "@i18n/app/en.ts"
import appRu from "@i18n/app/ru.ts"
import errorsEn from "@i18n/errors/en.ts"
import errorsRu from "@i18n/errors/ru.ts"
import { fileContents, GroupImportScreen, problemText } from "./group-import-screen.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  HTMLElement: globalThis.HTMLElement,
}
let root: HTMLDivElement | null = null

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    HTMLElement: window.HTMLElement,
  })
})

afterAll(() => {
  Object.assign(globalThis, own)
  void window.close()
})

afterEach(() => {
  if (root) {
    render(null, root)
    root.remove()
    root = null
  }
})

async function mount(node: VNode) {
  root = document.createElement("div")
  document.body.append(root)
  await act(() => void render(node, root!))
}

const find = (selector: string) => root!.querySelector(selector)!

describe("a kind a product adds", () => {
  // What a product puts in its `errors` catalogs to name its `budgets`.
  const english = {
    "ImportKind.budgets": { one: "{count} budget", other: "{count} budgets" },
    "ImportPlace.budgets": "Budgets",
    "ImportPlace.budgetsEntry": "Budget {index}",
  }
  const russian = {
    "ImportKind.budgets": {
      one: "{count} бюджет",
      few: "{count} бюджета",
      many: "{count} бюджетов",
      other: "{count} бюджета",
    },
    "ImportPlace.budgets": "Бюджеты",
    "ImportPlace.budgetsEntry": "Бюджет {index}",
  }
  // The object `known()` reads.
  const source: Record<string, unknown> = errorsEn
  beforeAll(() => void Object.assign(source, english))
  afterAll(() => Object.keys(english).forEach((key) => delete source[key]))

  const russianText = () =>
    createTranslator({
      language: `ru`,
      catalogs: [{ source: appEn, translation: appRu }, {
        source: errorsEn,
        translation: { ...errorsRu, ...russian },
      }],
    })
  const budgets = { kind: "budgets", count: 5, one: "budget", other: "budgets" }

  it("counts it in the person's language in what a file holds and what is skipped", async () => {
    await mount(
      <I18nContext.Provider value={russianText()}>
        <GroupImportScreen
          maxBytes={GROUP_IMPORT_MAX_BYTES}
          state={{
            step: "checked",
            summary: { name: "Family", parts: [budgets], skipped: [{ ...budgets, count: 2 }] },
          }}
          name="Family"
        />
      </I18nContext.Provider>,
    )
    expect(find("[data-e2e=group-import-heading]").textContent).toBe(
      "Внутри: 5 бюджетов, настройки.",
    )
    expect(find("[data-e2e=group-import-skipped]").textContent).toContain("2 бюджета")
  })

  it("keeps the file's words for a kind the catalog lacks", () => {
    const invoices = { kind: "invoices", count: 2, one: "invoice", other: "invoices" }
    expect(fileContents(russianText(), [invoices], "list")).toBe("2 invoices")
  })

  it("names its place in a refusal in the person's language", () => {
    const wrong = (index?: number) => ({
      kind: "invalid" as const,
      where: "Budget 3",
      problem: "not a list",
      place: { part: "budgets", index },
      issue: { code: "notList" },
    })
    expect(problemText(russianText(), wrong())).toBe("Бюджеты: Здесь должен быть список.")
    expect(problemText(russianText(), wrong(3))).toBe("Бюджет 3: Здесь должен быть список.")
  })
})

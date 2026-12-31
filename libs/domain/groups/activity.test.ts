/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { assertCanViewActivity, type GroupError, GroupRole } from "./+lib.ts"
import { PRODUCT_ACTIVITY_KINDS } from "./product-activity.ts"

function codeOf(role: GroupRole | null): string | undefined {
  try {
    assertCanViewActivity(role)
  } catch (error) {
    return (error as GroupError).code
  }
}

Deno.test("activity: only an admin or the owner may read the log", () => {
  expect(codeOf(GroupRole.OWNER)).toBeUndefined()
  expect(codeOf(GroupRole.ADMIN)).toBeUndefined()
  expect(codeOf(GroupRole.EDITOR)).toBe("ROLE_INSUFFICIENT")
  expect(codeOf(GroupRole.VIEWER)).toBe("ROLE_INSUFFICIENT")
  expect(codeOf(null)).toBe("GROUP_NOT_FOUND")
})

Deno.test("activity: a receipt's sentence names what the event kept, an empty memo left out", () => {
  const said = (kind: string, details: Record<string, string>) =>
    PRODUCT_ACTIVITY_KINDS.find((entry) => entry.kind === kind)?.message(details)
  for (const [verb, key] of [["added", "fileAdded"], ["removed", "fileRemoved"]]) {
    const kind = `transaction.attachment.${verb}`
    const name = "bill.pdf"
    const title = "Supermarket"
    expect(said(kind, { name, title })).toEqual({
      key: `GroupActivity.${key}`,
      values: { name, title },
    })
    expect(said(kind, { name, title: "" })).toEqual({
      key: `GroupActivity.${key}NoNote`,
      values: { name },
    })
    expect(said(kind, { name: "", title })).toEqual({
      key: `GroupActivity.${key}Unnamed`,
      values: { title },
    })
    expect(said(kind, { name: "", title: "" })).toEqual({
      key: `GroupActivity.${key}UnnamedNoNote`,
      values: {},
    })
  }
})

/** The deleted list says it is cut off when the entries or the transfers fill it. */
import { expect } from "@std/expect"
import { afterEach, describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import { Router } from "wouter-preact"
import { memoryLocation } from "wouter-preact/memory-location"
import { GroupRole } from "@domain/groups"
import { groupsStore } from "../state/groups.ts"
import { selectionStore } from "../state/selection.ts"
import { transactionsStore } from "../state/transactions.ts"
import { transfersStore } from "../state/transfers.ts"
import { TransactionsView } from "./TransactionsView.tsx"

const HOME = "019a0000-0000-7000-8000-00000000000a"

function deletedPage(): string {
  groupsStore.groups.value = [
    { id: HOME, name: "Home", role: GroupRole.EDITOR },
  ] as unknown as typeof groupsStore.groups.value
  selectionStore.groupId.value = HOME
  return renderToString(
    <Router hook={memoryLocation({ path: "/transactions?deleted=1" }).hook}>
      <TransactionsView />
    </Router>,
  )
}

afterEach(() => {
  groupsStore.reset()
  selectionStore.groupId.value = null
  transactionsStore.reset()
  transfersStore.reset()
})

describe("the deleted transactions page", () => {
  const NOTE = "transactions-deleted-full"

  it("shows no limit note while neither list is full", () => {
    const page = deletedPage()
    expect(page).toContain("transactions-deleted-hint")
    expect(page).not.toContain(NOTE)
  })

  it("shows the limit note when the deleted entries fill their list", () => {
    transactionsStore.deletedFull.value = true
    expect(deletedPage()).toContain(NOTE)
  })

  it("shows the limit note when only the deleted transfers fill theirs", () => {
    transfersStore.deletedFull.value = true
    expect(deletedPage()).toContain(NOTE)
  })
})

import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { TransactionError } from "@domain/transactions"
import { createTransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import { createTransactionListCursor } from "./transaction-list-cursor.ts"

const secret = `transaction-list-cursor-test-secret-0123456789`
const groupId = `019bca00-0000-7000-8000-000000000001`
const otherGroupId = `019bca00-0000-7000-8000-000000000002`
const pageKey = { date: `2026-08-18`, id: `019bca00-0000-7000-8000-000000000003` }

async function expectInvalid(decoded: Promise<unknown>) {
  const error = await decoded.then(() => null, (caught) => caught)
  expect(error).toBeInstanceOf(TransactionError)
  expect(error.code).toBe(`INVALID_CURSOR`)
}

describe(`transaction list cursor`, () => {
  it(`round-trips the date and id for the same user and group`, async () => {
    const codec = await createTransactionListCursor(secret)
    const cursor = await codec.encode(7, groupId, pageKey)

    expect(await codec.decode(cursor, 7, groupId)).toEqual(pageKey)
  })

  it(`refuses a cursor from another group or user`, async () => {
    const codec = await createTransactionListCursor(secret)
    const cursor = await codec.encode(7, groupId, pageKey)

    await expectInvalid(codec.decode(cursor, 7, otherGroupId))
    await expectInvalid(codec.decode(cursor, 8, groupId))
  })

  it(`refuses a changed signature`, async () => {
    const codec = await createTransactionListCursor(secret)
    const cursor = await codec.encode(7, groupId, pageKey)
    const tampered = cursor.slice(0, -2) + (cursor.endsWith(`AA`) ? `BB` : `AA`)

    await expectInvalid(codec.decode(tampered, 7, groupId))
  })

  it(`refuses a transfer cursor with the same secret, scope and page key`, async () => {
    const codec = await createTransactionListCursor(secret)
    const other = await createTransferListCursor(secret)

    await expectInvalid(codec.decode(await other.encode(7, groupId, pageKey), 7, groupId))
  })
})

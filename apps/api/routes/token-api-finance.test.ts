import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CommandBus, QueryBus } from "@spy4x/platform/cqrs"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { NOTES_OFF, NOTES_ON, type NotesSetup } from "@server/notes/setup.ts"
import { testUsage } from "../../../libs/domain/billing/test-plans.ts"
import { apiError } from "../_testing/api-error.ts"
import {
  account,
  API,
  buildFinanceApp,
  deletedAccountId,
  deletedEntryId,
  deletedTransferId,
  dollarId,
  e1,
  e2,
  e3,
  e4,
  ENTRIES,
  type EntryPage,
  entryPage,
  expense,
  groceriesId,
  groupId,
  homeId,
  keysMatching,
  otherAccountId,
  otherCategoryId,
  otherEntryId,
  otherGroupId,
  otherTransferId,
  OWNER,
  postedAccountId,
  READER,
  reason,
  RULES,
  salaryId,
  savingsId,
  t1,
  t2,
  t3,
  t4,
  tagId,
  transfer,
  transferPage,
  TRANSFERS,
  VIEWER,
  VIEWER_WRITER,
  viewerAccountId,
  viewerEntryId,
  viewerGroupId,
  WRITER,
  yenId,
} from "../_testing/token-api-finance-app.ts"

/** The app these tests run against (`_testing/token-api-finance-app.ts`), with `notes`. */
function buildApp(notes?: NotesSetup) {
  return buildFinanceApp(testUsage(), notes)
}

/**
 * Every GET route of the finance resources, by its pattern, with a path this file can call. A
 * route that reads entries or transfers adds itself here: the rates test fails on a route missing.
 */
const ROUTES: Record<string, string> = {
  "/groups/:groupId/accounts": `/groups/${groupId}/accounts`,
  "/groups/:groupId/accounts/:accountId": `/groups/${groupId}/accounts/${dollarId}`,
  "/groups/:groupId/categories": `/groups/${groupId}/categories`,
  "/groups/:groupId/categories/:categoryId": `/groups/${groupId}/categories/${groceriesId}`,
  "/groups/:groupId/entries": `/groups/${groupId}/entries`,
  "/groups/:groupId/entries/:entryId": `/groups/${groupId}/entries/${e3}`,
  "/groups/:groupId/transfers": `/groups/${groupId}/transfers`,
  "/groups/:groupId/transfers/:transferId": `/groups/${groupId}/transfers/${t1}`,
}

describe(`token API accounts and categories`, () => {
  it(`lists the group's accounts with a read-only token, each balance in its own currency`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/accounts`)
    expect(response.status).toBe(200)
    const { accounts } = await response.json() as {
      accounts: { id: string; currency: string; balance: number }[]
    }
    // Each starting balance plus its live entries: 1250 - 1500 + 50000 cents, 500 - 300 - 200 yen.
    expect(accounts.map(({ id, currency, balance }) => ({ id, currency, balance }))).toEqual([
      { id: dollarId, currency: `USD`, balance: 49750 },
      { id: savingsId, currency: `USD`, balance: 0 },
      { id: yenId, currency: `JPY`, balance: 0 },
    ])
  })

  it(`reads one account by id with a read-only token`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/accounts/${dollarId}`)
    expect(response.status).toBe(200)
    const { account } = await response.json() as {
      account: { name: string; currency: string; balance: number }
    }
    // 1250 cents to start, less e2's 1500, plus e3's 50000.
    expect([account.name, account.currency, account.balance]).toEqual([`Bank`, `USD`, 49750])
  })

  it(`answers 404 for a deleted account and leaves it out of the list`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/accounts/${deletedAccountId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`ACCOUNT_NOT_FOUND`)
    const list = await (await get(`/groups/${groupId}/accounts`)).json() as {
      accounts: { id: string }[]
    }
    expect(list.accounts.map((a) => a.id)).not.toContain(deletedAccountId)
  })

  it(`lists the group's categories and reads one with a read-only token`, async () => {
    const { get } = await buildApp()
    const list = await get(`/groups/${groupId}/categories`)
    expect(list.status).toBe(200)
    expect((await list.json() as { categories: { id: string }[] }).categories.map((c) => c.id))
      .toEqual([groceriesId, homeId, salaryId])
    const one = await get(`/groups/${groupId}/categories/${groceriesId}`)
    expect(one.status).toBe(200)
    expect((await one.json() as { category: { name: string } }).category.name).toBe(`Groceries`)
  })

  it(`refuses a path naming another group, even one its owner belongs to, with 403 TOKEN_SCOPE`, async () => {
    const { get } = await buildApp()
    for (
      const path of [
        `accounts`,
        `accounts/${otherAccountId}`,
        `categories`,
        `categories/${otherCategoryId}`,
      ]
    ) {
      const response = await get(`/groups/${otherGroupId}/${path}`)
      expect([path, response.status]).toEqual([path, 403])
      expect(await reason(response)).toBe(`TOKEN_SCOPE`)
    }
  })

  it(`answers 404 for an account or a category of another group`, async () => {
    const { get } = await buildApp()
    const account = await get(`/groups/${groupId}/accounts/${otherAccountId}`)
    expect(account.status).toBe(404)
    expect(await reason(account)).toBe(`ACCOUNT_NOT_FOUND`)
    const category = await get(`/groups/${groupId}/categories/${otherCategoryId}`)
    expect(category.status).toBe(404)
    expect(await reason(category)).toBe(`CATEGORY_NOT_FOUND`)
  })

  it(`refuses a malformed group id or record id with 400 INVALID_REQUEST`, async () => {
    const { get } = await buildApp()
    for (
      const path of [
        `/groups/not-a-uuid/accounts`,
        `/groups/not-a-uuid/accounts/${yenId}`,
        `/groups/${groupId}/accounts/not-a-uuid`,
        `/groups/not-a-uuid/categories`,
        `/groups/not-a-uuid/categories/${groceriesId}`,
        `/groups/${groupId}/categories/not-a-uuid`,
      ]
    ) {
      const response = await get(path)
      expect([path, response.status]).toEqual([path, 400])
      expect(await reason(response)).toBe(`INVALID_REQUEST`)
    }
  })

  it(`lets a viewer's token read its group's accounts and categories`, async () => {
    const { get } = await buildApp()
    const list = await get(`/groups/${viewerGroupId}/accounts`, VIEWER)
    expect(list.status).toBe(200)
    expect((await list.json() as { accounts: { id: string }[] }).accounts.map((a) => a.id))
      .toEqual([viewerAccountId])
    expect((await get(`/groups/${viewerGroupId}/categories`, VIEWER)).status).toBe(200)
  })

  it(`creates no account for a POST with a read-write token: there is no such route`, async () => {
    const { app, accounts } = await buildApp()
    const before = accounts.accounts.size
    const response = await app.request(`${API}/groups/${groupId}/accounts`, {
      method: `POST`,
      headers: {
        "x-real-ip": `198.51.100.7`,
        authorization: `Bearer ${WRITER}`,
        "content-type": `application/json`,
      },
      body: JSON.stringify(account(groupId, postedAccountId, `New`, `USD`, 1)),
    })
    expect(response.status).toBe(404)
    expect(accounts.accounts.size).toBe(before)
  })

  it(`serves accounts and categories with the notes off, and answers 404 on the notes`, async () => {
    const { get } = await buildApp(NOTES_OFF)
    expect((await get(`/groups/${groupId}/accounts`)).status).toBe(200)
    expect((await get(`/groups/${groupId}/categories`)).status).toBe(200)
    expect((await get(`/groups/${groupId}/notes`)).status).toBe(404)
  })

  it(`serves accounts and categories with the notes on too`, async () => {
    const { get } = await buildApp(NOTES_ON)
    expect((await get(`/groups/${groupId}/accounts`)).status).toBe(200)
    expect((await get(`/groups/${groupId}/categories`)).status).toBe(200)
  })

  // Amounts stay in each record's own currency: no answer carries an exchange rate, a converted
  // total or a base currency. An entry's boolean `converted` flag is allowed; it matches none of
  // these words. Pursekin runs with the notes off, so the notes' routes are not walked.
  it(`answers no rate, total or base currency on any route`, async () => {
    const { get, resources } = await buildApp()
    const served = resources.flatMap((resource) =>
      resource.routes({ commandBus: new CommandBus(), queryBus: new QueryBus() }).routes
        .filter((route) => route.method === `GET`).map((route) => route.path)
    )
    expect(served.toSorted()).toEqual(Object.keys(ROUTES).toSorted())
    for (const path of Object.values(ROUTES)) {
      const response = await get(path)
      expect([path, response.status]).toEqual([path, 200])
      expect([path, keysMatching(await response.json(), /rate|total|base/i)]).toEqual([path, []])
    }
  })
})

interface EntryAnswer {
  transaction: { id: string; amount: number; accountAmount: number; converted: boolean }
}
interface TransferAnswer {
  transfer: { id: string; sentAmount: number; receivedAmount: number; converted: boolean }
}

describe(`token API entry and transfer creates`, () => {
  it(`refuses both creates with a read-only token with 403 TOKEN_SCOPE and stores nothing`, async () => {
    const { post, storedEntries, storedTransfers } = await buildApp()
    const entry = await post(ENTRIES, expense(yenId, 500, `JPY`), { token: READER })
    expect(entry.status).toBe(403)
    expect(await reason(entry)).toBe(`TOKEN_SCOPE`)
    const moved = await post(TRANSFERS, transfer(yenId, dollarId, 500, { receivedAmount: 334 }), {
      token: READER,
    })
    expect(moved.status).toBe(403)
    expect(await reason(moved)).toBe(`TOKEN_SCOPE`)
    expect([storedEntries(), storedTransfers()]).toEqual([0, 0])
  })

  it(`stores 500 yen and 1250 cents exactly as sent, and the balances read them back (R1, R2)`, async () => {
    const { get, post } = await buildApp()
    const balanceOf = async (accountId: string) => {
      const read = await get(`/groups/${groupId}/accounts/${accountId}`)
      return (await read.json() as { account: { balance: number } }).account.balance
    }
    for (
      const [accountId, amount, currency] of [[yenId, 500, `JPY`], [dollarId, 1250, `USD`]] as const
    ) {
      const before = await balanceOf(accountId)
      const response = await post(ENTRIES, expense(accountId, amount, currency))
      expect([currency, response.status]).toEqual([currency, 201])
      const { transaction } = await response.json() as EntryAnswer
      expect([transaction.amount, transaction.accountAmount, transaction.converted])
        .toEqual([-amount, -amount, false])
      // The household's own entries are in the balance already; the create takes exactly its amount.
      expect([currency, await balanceOf(accountId)]).toEqual([currency, before - amount])
    }
  })

  it(`refuses an entry in another currency without its account amount, and never looks a rate up`, async () => {
    const { post, storedEntries, rateLookups } = await buildApp()
    const refused = await post(ENTRIES, expense(yenId, 1250, `USD`))
    expect(refused.status).toBe(400)
    const error = await apiError(refused)
    expect(error.reason).toBe(`INVALID_REQUEST`)
    expect(error.fields?.accountAmount?.code).toBe(`required`)
    expect(storedEntries()).toBe(0)

    const stated = await post(ENTRIES, expense(yenId, 1250, `USD`, { accountAmount: 1875 }))
    expect(stated.status).toBe(201)
    const body = await stated.json() as EntryAnswer
    expect([body.transaction.amount, body.transaction.accountAmount, body.transaction.converted])
      .toEqual([-1250, -1875, false])
    expect(keysMatching(body, /rate|total|base/i)).toEqual([])
    expect(rateLookups).toEqual([])
  })

  it(`refuses a transfer across currencies without its received amount, and never looks a rate up`, async () => {
    const { post, storedTransfers, rateLookups } = await buildApp()
    const refused = await post(TRANSFERS, transfer(dollarId, yenId, 1000))
    expect(refused.status).toBe(400)
    const error = await apiError(refused)
    expect(error.reason).toBe(`INVALID_REQUEST`)
    expect(error.fields?.receivedAmount?.code).toBe(`required`)
    expect(storedTransfers()).toBe(0)

    const stated = await post(TRANSFERS, transfer(dollarId, yenId, 1000, { receivedAmount: 1490 }))
    expect(stated.status).toBe(201)
    const body = await stated.json() as TransferAnswer
    expect([body.transfer.sentAmount, body.transfer.receivedAmount, body.transfer.converted])
      .toEqual([1000, 1490, false])
    expect(keysMatching(body, /rate|total|base/i)).toEqual([])
    expect(rateLookups).toEqual([])
  })

  it(`refuses a viewer's read-write token with 403 ROLE_INSUFFICIENT on both creates (R16)`, async () => {
    const { post, storedEntries, storedTransfers } = await buildApp()
    const entry = await post(
      `/groups/${viewerGroupId}/entries`,
      expense(viewerAccountId, 9, `EUR`),
      { token: VIEWER_WRITER },
    )
    expect(entry.status).toBe(403)
    expect(await reason(entry)).toBe(`ROLE_INSUFFICIENT`)
    const moved = await post(
      `/groups/${viewerGroupId}/transfers`,
      transfer(viewerAccountId, yenId, 9),
      { token: VIEWER_WRITER },
    )
    expect(moved.status).toBe(403)
    expect(await reason(moved)).toBe(`ROLE_INSUFFICIENT`)
    expect([storedEntries(), storedTransfers()]).toEqual([0, 0])
  })

  it(`refuses the next create at once when the token's owner is no longer a member (R16)`, async () => {
    const { post, storedEntries, storedTransfers, memberships } = await buildApp()
    expect((await post(ENTRIES, expense(yenId, 500, `JPY`))).status).toBe(201)
    delete memberships[`${groupId}:${OWNER}`]

    const entry = await post(ENTRIES, expense(yenId, 500, `JPY`))
    expect(entry.status).toBe(404)
    expect(await reason(entry)).toBe(`GROUP_NOT_FOUND`)
    const moved = await post(TRANSFERS, transfer(yenId, dollarId, 500, { receivedAmount: 334 }))
    expect(moved.status).toBe(404)
    expect(await reason(moved)).toBe(`GROUP_NOT_FOUND`)
    expect([storedEntries(), storedTransfers()]).toEqual([1, 0])
  })

  it(`answers 404 for an account or a category of another household, and stores nothing (R17)`, async () => {
    const { post, storedEntries, storedTransfers } = await buildApp()
    const account = await post(ENTRIES, expense(otherAccountId, 7, `EUR`))
    expect(account.status).toBe(404)
    expect(await reason(account)).toBe(`ACCOUNT_NOT_FOUND`)
    const category = await post(
      ENTRIES,
      expense(yenId, 500, `JPY`, { categoryId: otherCategoryId }),
    )
    expect(category.status).toBe(404)
    expect(await reason(category)).toBe(`CATEGORY_NOT_FOUND`)
    const moved = await post(
      TRANSFERS,
      transfer(dollarId, otherAccountId, 1000, { receivedAmount: 9 }),
    )
    expect(moved.status).toBe(404)
    expect(await reason(moved)).toBe(`ACCOUNT_NOT_FOUND`)
    expect([storedEntries(), storedTransfers()]).toEqual([0, 0])
  })

  it(`refuses an expense in an income category with 400 CATEGORY_KIND_MISMATCH`, async () => {
    const { post, storedEntries } = await buildApp()
    const response = await post(ENTRIES, expense(yenId, 500, `JPY`, { categoryId: salaryId }))
    expect(response.status).toBe(400)
    expect(await reason(response)).toBe(`CATEGORY_KIND_MISMATCH`)
    expect(storedEntries()).toBe(0)
  })

  it(`stores a split entry's parts signed like the entry and lists them, and finds it by a part's category`, async () => {
    const { get, post } = await buildApp()
    const parts = [{ categoryId: groceriesId, amount: 700 }, { categoryId: homeId, amount: 300 }]
    const response = await post(ENTRIES, expense(dollarId, 1000, `USD`, { parts }))
    expect(response.status).toBe(201)
    const { transaction } = await response.json() as {
      transaction: { id: string; parts: unknown[] }
    }
    expect(transaction.parts).toEqual([
      { categoryId: groceriesId, amount: -700, accountAmount: -700 },
      { categoryId: homeId, amount: -300, accountAmount: -300 },
    ])
    const listed = await entryPage(get, `?categoryId=${homeId}`)
    expect(listed.ids).toEqual([transaction.id])
  })

  it(`refuses bad parts with 400 INVALID_REQUEST and the part's field code, or a 404 or 400 on a part's category, and stores nothing`, async () => {
    const { post, storedEntries } = await buildApp()
    const part = (categoryId: string, amount: number) => ({ categoryId, amount })
    const cases: [string, unknown[], number, string, string, number?][] = [
      [`sum`, [part(groceriesId, 700), part(homeId, 200)], 400, `INVALID_REQUEST`, `partsSum`],
      [`count`, [part(groceriesId, 1000)], 400, `INVALID_REQUEST`, `partsCount`, 20],
      [
        `too many`,
        Array.from({ length: 21 }, (_, at) => part(at === 0 ? groceriesId : uuidV7(), 1)),
        400,
        `INVALID_REQUEST`,
        `partsCount`,
        20,
      ],
      [
        `duplicate`,
        [part(groceriesId, 500), part(groceriesId, 500)],
        400,
        `INVALID_REQUEST`,
        `partsDuplicate`,
      ],
      [
        `first category`,
        [part(homeId, 300), part(groceriesId, 700)],
        400,
        `INVALID_REQUEST`,
        `partsCategory`,
      ],
      [
        `other household`,
        [part(groceriesId, 700), part(otherCategoryId, 300)],
        404,
        `CATEGORY_NOT_FOUND`,
        `notFound`,
      ],
      [
        `income category`,
        [part(groceriesId, 700), part(salaryId, 300)],
        400,
        `CATEGORY_KIND_MISMATCH`,
        `kindMismatch`,
      ],
    ]
    for (const [name, parts, status, expected, code, rule] of cases) {
      const response = await post(ENTRIES, expense(dollarId, 1000, `USD`, { parts }))
      const error = await apiError(response)
      expect([name, response.status, error.reason, error.fields?.parts?.code]).toEqual([
        name,
        status,
        expected,
        code,
      ])
      expect([name, error.fields?.parts?.values?.rule]).toEqual([name, rule])
    }
    expect(storedEntries()).toBe(0)
  })

  it(`refuses a transfer from an account to itself with 400 TRANSFER_SAME_ACCOUNT`, async () => {
    const { post, storedTransfers } = await buildApp()
    const response = await post(TRANSFERS, transfer(yenId, yenId, 500))
    expect(response.status).toBe(400)
    expect(await reason(response)).toBe(`TRANSFER_SAME_ACCOUNT`)
    expect(storedTransfers()).toBe(0)
  })

  it(`makes one entry for two creates with the same Idempotency-Key, answering the first again`, async () => {
    const { post, storedEntries } = await buildApp()
    const body = expense(yenId, 500, `JPY`)
    const first = await post(ENTRIES, body, { key: `entry-key-1` })
    const second = await post(ENTRIES, body, { key: `entry-key-1` })
    expect([first.status, second.status]).toEqual([201, 201])
    expect(await second.json()).toEqual(await first.json())
    expect(storedEntries()).toBe(1)
  })

  it(`makes one transfer for two creates with the same Idempotency-Key, answering the first again`, async () => {
    const { post, storedTransfers } = await buildApp()
    const body = transfer(yenId, dollarId, 500, { receivedAmount: 334 })
    const first = await post(TRANSFERS, body, { key: `transfer-key-1` })
    const second = await post(TRANSFERS, body, { key: `transfer-key-1` })
    expect([first.status, second.status]).toEqual([201, 201])
    expect(await second.json()).toEqual(await first.json())
    expect(storedTransfers()).toBe(1)
  })

  it(`refuses a create in a group the token was not made for with 403 TOKEN_SCOPE`, async () => {
    const { post, storedEntries, storedTransfers } = await buildApp()
    const entry = await post(`/groups/${otherGroupId}/entries`, expense(otherAccountId, 7, `EUR`))
    expect(entry.status).toBe(403)
    expect(await reason(entry)).toBe(`TOKEN_SCOPE`)
    const moved = await post(
      `/groups/${otherGroupId}/transfers`,
      transfer(otherAccountId, yenId, 7),
    )
    expect(moved.status).toBe(403)
    expect(await reason(moved)).toBe(`TOKEN_SCOPE`)
    expect([storedEntries(), storedTransfers()]).toEqual([0, 0])
  })

  it(`refuses a malformed group id, a body that is not JSON or an unknown field with 400`, async () => {
    const { post, storedEntries, storedTransfers } = await buildApp()
    const cases: [string, unknown][] = [
      [`/groups/not-a-uuid/entries`, expense(yenId, 500, `JPY`)],
      [`/groups/not-a-uuid/transfers`, transfer(yenId, dollarId, 500, { receivedAmount: 334 })],
      [ENTRIES, `{not json`],
      [TRANSFERS, `{not json`],
      // The group comes from the path: a body that names one is refused, not obeyed.
      [ENTRIES, expense(yenId, 500, `JPY`, { groupId: otherGroupId })],
      [TRANSFERS, transfer(yenId, dollarId, 500, { receivedAmount: 334, groupId: otherGroupId })],
      [ENTRIES, expense(yenId, 500, `JPY`, { rate: `1` })],
    ]
    for (const [path, body] of cases) {
      const response = await post(path, body)
      expect([path, response.status]).toEqual([path, 400])
      expect([path, await reason(response)]).toEqual([path, `INVALID_REQUEST`])
    }
    expect([storedEntries(), storedTransfers()]).toEqual([0, 0])
  })
})

describe(`token API entries`, () => {
  it(`lists the group's live entries with a read-only token, newest date first, then larger id`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries`)
    expect(response.status).toBe(200)
    const page = await response.json() as EntryPage
    expect(page.transactions.map((t) => t.id)).toEqual([e4, e3, e2, e1])
    expect(page.nextCursor).toBeNull()
    expect(page.transactions.at(-1)!.tagIds).toEqual([tagId])
  })

  it(`follows nextCursor to the next page, across a day split between pages, and to the end`, async () => {
    const { get } = await buildApp()
    const first = await entryPage(get, `?limit=2`)
    expect(first.ids).toEqual([e4, e3])
    expect(first.nextCursor).not.toBeNull()
    const second = await entryPage(get, `?limit=2&cursor=${first.nextCursor}`)
    expect(second).toEqual({ ids: [e2, e1], nextCursor: null })
  })

  it(`filters by from, to, account, category and kind, and keeps filters while paging`, async () => {
    const { get } = await buildApp()
    const cases: [string, string[]][] = [
      [`?from=2026-11-03`, [e4, e3, e2]],
      [`?to=2026-11-03`, [e3, e2, e1]],
      [`?from=2026-11-03&to=2026-11-03`, [e3, e2]],
      [`?accountId=${yenId}`, [e4, e1]],
      [`?categoryId=${salaryId}`, [e3]],
      [`?kind=2`, [e3]],
      [`?kind=1`, [e4, e2, e1]],
    ]
    for (const [query, ids] of cases) {
      expect([query, (await entryPage(get, query)).ids]).toEqual([query, ids])
    }
    const first = await entryPage(get, `?kind=1&limit=1`)
    const second = await entryPage(get, `?kind=1&limit=1&cursor=${first.nextCursor}`)
    expect([first.ids, second.ids]).toEqual([[e4], [e2]])
  })

  it(`reads one entry by id with its own amounts only`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries/${e2}`)
    expect(response.status).toBe(200)
    const { transaction } = await response.json() as {
      transaction: { amount: number; currency: string; accountAmount: number; converted: boolean }
    }
    const { amount, currency, accountAmount, converted } = transaction
    expect({ amount, currency, accountAmount, converted }).toEqual({
      amount: -1500,
      currency: `USD`,
      accountAmount: -1500,
      converted: false,
    })
  })

  it(`answers 404 for a deleted entry and leaves it out of the list`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries/${deletedEntryId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`TRANSACTION_NOT_FOUND`)
    expect((await entryPage(get, ``)).ids).not.toContain(deletedEntryId)
  })

  it(`refuses a path naming another group, even one its owner belongs to, with 403 TOKEN_SCOPE`, async () => {
    const { get } = await buildApp()
    for (const path of [`entries`, `entries/${otherEntryId}`]) {
      const response = await get(`/groups/${otherGroupId}/${path}`)
      expect([path, response.status]).toEqual([path, 403])
      expect(await reason(response)).toBe(`TOKEN_SCOPE`)
    }
  })

  it(`answers 404 TRANSACTION_NOT_FOUND for an entry id of another group, and never lists it`, async () => {
    const { get } = await buildApp()
    const response = await get(`/groups/${groupId}/entries/${otherEntryId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`TRANSACTION_NOT_FOUND`)
    expect((await entryPage(get, ``)).ids).not.toContain(otherEntryId)
  })

  it(`refuses a malformed id, date, kind, limit, period, cursor or parameter with 400`, async () => {
    const { get } = await buildApp()
    const list = `/groups/${groupId}/entries`
    const cases: [string, string][] = [
      [`/groups/not-a-uuid/entries`, `INVALID_REQUEST`],
      [`/groups/not-a-uuid/entries/${e1}`, `INVALID_REQUEST`],
      [`${list}/not-a-uuid`, `INVALID_REQUEST`],
      [`${list}?from=2026-02-30`, `INVALID_REQUEST`],
      [`${list}?to=yesterday`, `INVALID_REQUEST`],
      [`${list}?from=2026-11-05&to=2026-11-01`, `INVALID_REQUEST`],
      [`${list}?accountId=not-a-uuid`, `INVALID_REQUEST`],
      [`${list}?categoryId=not-a-uuid`, `INVALID_REQUEST`],
      [`${list}?kind=3`, `INVALID_REQUEST`],
      [`${list}?kind=expense`, `INVALID_REQUEST`],
      [`${list}?limit=0`, `INVALID_REQUEST`],
      [`${list}?limit=101`, `INVALID_REQUEST`],
      [`${list}?form=2026-11-01`, `INVALID_REQUEST`],
      [`${list}?cursor=not-a-cursor`, `INVALID_CURSOR`],
    ]
    for (const [path, expected] of cases) {
      const response = await get(path)
      expect([path, response.status, await reason(response)]).toEqual([path, 400, expected])
    }
  })

  it(`refuses a cursor signed for another group or another user with 400 INVALID_CURSOR`, async () => {
    const { get, cursor } = await buildApp()
    const key = { date: `2026-11-03`, id: e3 }
    for (
      const presented of [
        await cursor.encode(OWNER, viewerGroupId, key),
        await cursor.encode(OWNER + 1, groupId, key),
      ]
    ) {
      const response = await get(`/groups/${groupId}/entries?cursor=${presented}`)
      expect(response.status).toBe(400)
      expect(await reason(response)).toBe(`INVALID_CURSOR`)
    }
    // The same key, signed for this user and group, is honoured.
    const own = await cursor.encode(OWNER, groupId, key)
    expect((await entryPage(get, `?cursor=${own}`)).ids).toEqual([e2, e1])
  })

  it(`lets a viewer's token list and read its group's entries`, async () => {
    const { get } = await buildApp()
    expect((await entryPage(get, ``, VIEWER, viewerGroupId)).ids).toEqual([viewerEntryId])
    const one = await get(`/groups/${viewerGroupId}/entries/${viewerEntryId}`, VIEWER)
    expect(one.status).toBe(200)
  })

  it(`changes no entry for a PUT, PATCH or DELETE with a read-write token: there are no such routes`, async () => {
    const { app, get, storedEntries } = await buildApp()
    for (const method of [`PUT`, `PATCH`, `DELETE`]) {
      const response = await app.request(`${API}${ENTRIES}/${e4}`, {
        method,
        headers: {
          "x-real-ip": `198.51.100.7`,
          authorization: `Bearer ${WRITER}`,
          "content-type": `application/json`,
        },
        body: method === `DELETE` ? undefined : JSON.stringify({ amount: 1, memo: `changed` }),
      })
      expect([method, response.status]).toEqual([method, 404])
    }
    expect(storedEntries()).toBe(0)
    expect((await entryPage(get, ``)).ids).toEqual([e4, e3, e2, e1])
    const read = await get(`${ENTRIES}/${e4}`)
    const { transaction } = await read.json() as { transaction: { amount: number; memo: string } }
    expect([transaction.amount, transaction.memo]).toEqual([-200, ``])
  })
})

describe(`token API transfer reads`, () => {
  it(`lists the group's live transfers with a read-only token, newest date first, then larger id`, async () => {
    const { get } = await buildApp()
    expect(await transferPage(get, ``)).toEqual({ ids: [t4, t3, t2, t1], nextCursor: null })
  })

  it(`answers 404 GROUP_NOT_FOUND to both reads once the token's owner is no longer a member`, async () => {
    const { get, memberships } = await buildApp()
    delete memberships[`${groupId}:${OWNER}`]
    for (const path of [`/groups/${groupId}/transfers`, `/groups/${groupId}/transfers/${t1}`]) {
      const response = await get(path)
      expect([path, response.status, await reason(response)]).toEqual([
        path,
        404,
        `GROUP_NOT_FOUND`,
      ])
    }
  })

  it(`follows nextCursor to the next page, across a day split between pages, and to the end`, async () => {
    const { get } = await buildApp()
    const first = await transferPage(get, `?limit=3`)
    expect(first.ids).toEqual([t4, t3, t2])
    expect(first.nextCursor).not.toBeNull()
    const second = await transferPage(get, `?limit=3&cursor=${first.nextCursor}`)
    expect(second).toEqual({ ids: [t1], nextCursor: null })
  })

  it(`filters by from, to and an account on either side, and keeps filters while paging`, async () => {
    const { get } = await buildApp()
    const cases: [string, string[]][] = [
      [`?from=2026-11-03`, [t4, t3, t2]],
      [`?to=2026-11-03`, [t3, t2, t1]],
      [`?from=2026-11-03&to=2026-11-03`, [t3, t2]],
      // Savings sent t3 and received t2.
      [`?accountId=${savingsId}`, [t3, t2]],
      // The yen received t4 and t3 and sent t1.
      [`?accountId=${yenId}`, [t4, t3, t1]],
    ]
    for (const [query, ids] of cases) {
      expect([query, (await transferPage(get, query)).ids]).toEqual([query, ids])
    }
    const first = await transferPage(get, `?accountId=${savingsId}&limit=1`)
    const second = await transferPage(
      get,
      `?accountId=${savingsId}&limit=1&cursor=${first.nextCursor}`,
    )
    expect([first.ids, second]).toEqual([[t3], { ids: [t2], nextCursor: null }])
  })

  it(`reads one transfer by id with both amounts in its accounts' own currencies and no rate`, async () => {
    const { get } = await buildApp()
    const response = await get(`${TRANSFERS}/${t1}`)
    expect(response.status).toBe(200)
    const body = await response.json() as TransferAnswer & {
      transfer: { fromAccountId: string; toAccountId: string }
    }
    const { fromAccountId, toAccountId, sentAmount, receivedAmount, converted } = body.transfer
    expect({ fromAccountId, toAccountId, sentAmount, receivedAmount, converted }).toEqual({
      fromAccountId: yenId,
      toAccountId: dollarId,
      sentAmount: 300,
      receivedAmount: 200,
      converted: false,
    })
    expect(keysMatching(body, /rate|total|base/i)).toEqual([])
  })

  it(`answers 404 for a deleted transfer and leaves it out of the list`, async () => {
    const { get } = await buildApp()
    const response = await get(`${TRANSFERS}/${deletedTransferId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`TRANSFER_NOT_FOUND`)
    expect((await transferPage(get, ``)).ids).not.toContain(deletedTransferId)
  })

  it(`refuses a path naming another group, even one its owner belongs to, with 403 TOKEN_SCOPE`, async () => {
    const { get } = await buildApp()
    for (const path of [`transfers`, `transfers/${otherTransferId}`]) {
      const response = await get(`/groups/${otherGroupId}/${path}`)
      expect([path, response.status]).toEqual([path, 403])
      expect(await reason(response)).toBe(`TOKEN_SCOPE`)
    }
  })

  it(`answers 404 TRANSFER_NOT_FOUND for a transfer id of another group, and never lists it`, async () => {
    const { get } = await buildApp()
    const response = await get(`${TRANSFERS}/${otherTransferId}`)
    expect(response.status).toBe(404)
    expect(await reason(response)).toBe(`TRANSFER_NOT_FOUND`)
    expect((await transferPage(get, ``)).ids).not.toContain(otherTransferId)
  })

  it(`refuses a malformed id, date, limit, period, cursor or parameter with 400`, async () => {
    const { get } = await buildApp()
    const { nextCursor } = await transferPage(get, `?limit=1`)
    const middle = Math.floor(nextCursor!.length / 2)
    const tampered = nextCursor!.slice(0, middle) + (nextCursor![middle] === `A` ? `B` : `A`) +
      nextCursor!.slice(middle + 1)
    const cases: [string, string][] = [
      [`/groups/not-a-uuid/transfers`, `INVALID_REQUEST`],
      [`/groups/not-a-uuid/transfers/${t1}`, `INVALID_REQUEST`],
      [`${TRANSFERS}/not-a-uuid`, `INVALID_REQUEST`],
      [`${TRANSFERS}?from=2026-02-30`, `INVALID_REQUEST`],
      [`${TRANSFERS}?to=yesterday`, `INVALID_REQUEST`],
      [`${TRANSFERS}?from=2026-11-05&to=2026-11-01`, `INVALID_REQUEST`],
      [`${TRANSFERS}?accountId=not-a-uuid`, `INVALID_REQUEST`],
      [`${TRANSFERS}?limit=0`, `INVALID_REQUEST`],
      [`${TRANSFERS}?limit=101`, `INVALID_REQUEST`],
      [`${TRANSFERS}?limit=abc`, `INVALID_REQUEST`],
      [`${TRANSFERS}?form=2026-11-01`, `INVALID_REQUEST`],
      [`${TRANSFERS}?categoryId=${groceriesId}`, `INVALID_REQUEST`],
      [`${TRANSFERS}?cursor=not-a-cursor`, `INVALID_CURSOR`],
      [`${TRANSFERS}?cursor=${tampered}`, `INVALID_CURSOR`],
    ]
    for (const [path, expected] of cases) {
      const response = await get(path)
      expect([path, response.status, await reason(response)]).toEqual([path, 400, expected])
    }
  })

  it(`refuses a cursor signed for another group, another user or the entry list with 400 INVALID_CURSOR`, async () => {
    const { get, cursor, transferCursor } = await buildApp()
    const key = { date: `2026-11-03`, id: t3 }
    for (
      const presented of [
        await transferCursor.encode(OWNER, viewerGroupId, key),
        await transferCursor.encode(OWNER + 1, groupId, key),
        await cursor.encode(OWNER, groupId, key),
      ]
    ) {
      const response = await get(`${TRANSFERS}?cursor=${presented}`)
      expect(response.status).toBe(400)
      expect(await reason(response)).toBe(`INVALID_CURSOR`)
    }
    // The same key, signed for this user and group, is honoured.
    const own = await transferCursor.encode(OWNER, groupId, key)
    expect(await transferPage(get, `?cursor=${own}`)).toEqual({ ids: [t2, t1], nextCursor: null })
  })
})

describe(`token API repeating rule create`, () => {
  const monthly = (extra = {}) =>
    expense(dollarId, 1599, `USD`, {
      memo: `Music`,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=5`,
      startDate: `2026-11-05`,
      ...extra,
    })

  it(`adds one rule for a create sent twice, with 201 and then 200, and makes no entry`, async () => {
    const { post, storedRules, storedEntries } = await buildApp()
    const body = monthly()
    const first = await post(RULES, body)
    expect(first.status).toBe(201)
    expect((await first.json() as { rule: unknown }).rule).toMatchObject({
      id: body.id,
      groupId,
      amount: 1599,
      memo: `Music`,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=5`,
      startDate: `2026-11-05`,
      endDate: null,
    })
    const again = await post(RULES, body)
    expect(again.status).toBe(200)
    expect((await again.json() as { rule: { id: string } }).rule.id).toBe(body.id)
    expect([storedRules(), storedEntries()]).toEqual([1, 0])
  })

  it(`replays a create under the same Idempotency-Key and adds one rule`, async () => {
    const { post, storedRules } = await buildApp()
    const body = monthly()
    const key = uuidV7()
    const first = await post(RULES, body, { key })
    const again = await post(RULES, body, { key })
    expect([first.status, again.status]).toEqual([201, 201])
    expect(await again.json()).toEqual(await first.json())

    const reused = await post(RULES, { ...body, amount: 1 }, { key })
    expect([reused.status, await reason(reused)]).toEqual([422, `IDEMPOTENCY_KEY_REUSED`])
    expect(storedRules()).toBe(1)
  })

  it(`refuses a read-only token with 403 TOKEN_SCOPE and stores nothing`, async () => {
    const { post, storedRules } = await buildApp()
    const refused = await post(RULES, monthly(), { token: READER })
    expect([refused.status, await reason(refused)]).toEqual([403, `TOKEN_SCOPE`])
    expect(storedRules()).toBe(0)
  })

  it(`refuses another household, a viewer and another household's account (R16, R17)`, async () => {
    const { post, storedRules } = await buildApp()
    const other = await post(
      `/groups/${otherGroupId}/recurring-rules`,
      monthly({ accountId: otherAccountId, categoryId: otherCategoryId, currency: `EUR` }),
    )
    expect([other.status, await reason(other)]).toEqual([403, `TOKEN_SCOPE`])
    const viewer = await post(
      `/groups/${viewerGroupId}/recurring-rules`,
      monthly({ accountId: viewerAccountId, currency: `EUR` }),
      { token: VIEWER_WRITER },
    )
    expect([viewer.status, await reason(viewer)]).toEqual([403, `ROLE_INSUFFICIENT`])
    const account = await post(RULES, monthly({ accountId: otherAccountId, currency: `EUR` }))
    expect([account.status, await reason(account)]).toEqual([404, `ACCOUNT_NOT_FOUND`])
    expect(storedRules()).toBe(0)
  })

  it(`refuses a repeat the app would refuse, naming the field`, async () => {
    const { post, storedRules } = await buildApp()
    const leapDay = { rrule: `FREQ=YEARLY;INTERVAL=1`, startDate: `2028-02-29` }
    for (
      const [extra, field] of [
        [{ rrule: `FREQ=DAILY;BYHOUR=9` }, `rrule`],
        [{ rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=31` }, `rrule`],
        [leapDay, `startDate`],
        [{ endDate: `2026-12-05`, count: 2 }, `count`],
        [{ groupId }, `groupId`],
        [{ note: `x` }, `note`],
      ] as const
    ) {
      const refused = await post(RULES, monthly(extra))
      const error = await apiError(refused)
      expect([refused.status, error.reason, Object.keys(error.fields ?? {})])
        .toEqual([400, `INVALID_REQUEST`, [field]])
    }
    const path = await post(`/groups/nope/recurring-rules`, monthly())
    expect([path.status, await reason(path)]).toEqual([400, `INVALID_REQUEST`])
    expect(storedRules()).toBe(0)
  })

  it(`refuses a rule in another currency without its account amount, and never looks a rate up`, async () => {
    const { post, storedRules, rateLookups } = await buildApp()
    const refused = await post(RULES, monthly({ accountId: yenId }))
    expect(refused.status).toBe(400)
    const error = await apiError(refused)
    expect([error.reason, error.fields?.accountAmount?.code]).toEqual([
      `INVALID_REQUEST`,
      `required`,
    ])
    expect(storedRules()).toBe(0)

    const stated = await post(RULES, monthly({ accountId: yenId, accountAmount: 2400 }))
    expect(stated.status).toBe(201)
    const body = await stated.json() as { rule: { accountAmount: number } }
    expect(body.rule.accountAmount).toBe(2400)
    expect(keysMatching(body, /rate|total|base|convert/i)).toEqual([])
    expect(rateLookups).toEqual([])
  })

  it(`answers 402 PLAN_LIMIT_REACHED in a household without the paid plan`, async () => {
    const usage = testUsage({ maxRecurringRules: () => Promise.resolve(0) })
    const { post, storedRules } = await buildFinanceApp(usage, NOTES_OFF, true)
    const refused = await post(RULES, monthly())
    expect([refused.status, await reason(refused)]).toEqual([402, `PLAN_LIMIT_REACHED`])
    expect(storedRules()).toBe(0)
  })
})

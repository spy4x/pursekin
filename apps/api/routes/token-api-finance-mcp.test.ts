import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { CategoryKind } from "@domain/categories"
import { NOTES_OFF, NOTES_ON, type NotesSetup } from "@server/notes/setup.ts"
import { testUsage } from "../../../libs/domain/billing/test-plans.ts"
import {
  API,
  buildFinanceApp,
  dollarId,
  e1,
  e2,
  e3,
  e4,
  groceriesId,
  groupId,
  homeId,
  keysMatching,
  otherAccountId,
  otherCategoryId,
  otherGroupId,
  OWNER,
  READER,
  salaryId,
  savingsId,
  t1,
  t2,
  t3,
  t4,
  VIEWER,
  VIEWER_WRITER,
  viewerAccountId,
  viewerGroupId,
  WRITER,
  yenId,
} from "../_testing/token-api-finance-app.ts"

const READ_TOOLS = [`list_accounts`, `list_categories`, `list_entries`, `list_transfers`]
const ADD_TOOLS = [`add_expense`, `add_income`, `add_transfer`]
const FINANCE_TOOLS = [...READ_TOOLS, ...ADD_TOOLS]
const NOTE_TOOLS = [`list_notes`, `get_note`, `create_note`, `update_note`]

type Arguments = Record<string, unknown>

/** What the tests read of a tool's answer. */
interface Answer {
  reason?: string
  error?: string
  created?: boolean
  notice?: string
  nextCursor?: string | null
  accounts: { id: string; currency: string; balance: number; startingBalance: number }[]
  categories: { id: string }[]
  transactions: { id: string; amount: number; accountAmount: number; currency: string }[]
  transfers: { id: string; sentAmount: number; receivedAmount: number }[]
  transaction: { id: string; amount: number; kind: number; parts: unknown[] }
  transfer: { id: string; sentAmount: number; receivedAmount: number }
}

/** The finance app with callers of its MCP endpoint. */
async function buildApp(notes: NotesSetup = NOTES_OFF) {
  const fixture = await buildFinanceApp(testUsage(), notes)
  const rpc = (method: string, params: unknown, token: string) =>
    fixture.app.request(`${API}/mcp`, {
      method: `POST`,
      headers: {
        "x-real-ip": `198.51.100.7`,
        authorization: `Bearer ${token}`,
        accept: `application/json, text/event-stream`,
        "content-type": `application/json`,
      },
      body: JSON.stringify({ jsonrpc: `2.0`, id: 1, method, params }),
    })
  /** One tool call: whether it failed, its text, and that text parsed when it is JSON. */
  const call = async (name: string, args: Arguments = {}, token = WRITER) => {
    const response = await rpc(`tools/call`, { name, arguments: args }, token)
    expect(response.status).toBe(200)
    const { result, error } = await response.json() as {
      result: { isError?: boolean; content: { text: string }[] }
      error?: { message: string }
    }
    expect(error).toBeUndefined()
    const { text } = result.content[0]
    const value = (text.startsWith(`{`) ? JSON.parse(text) : {}) as Answer
    return { isError: result.isError ?? false, text, value }
  }
  const tools = async (token = READER) => {
    const response = await rpc(`tools/list`, {}, token)
    const { result } = await response.json() as {
      result: {
        tools: {
          name: string
          description: string
          annotations: Record<string, boolean>
        }[]
      }
    }
    return result.tools
  }
  /** What the test has stored past the household's own records. */
  const stored = () => [fixture.storedEntries(), fixture.storedTransfers()]
  return { ...fixture, call, tools, stored }
}

/** Arguments each adding tool accepts from {@link WRITER}. */
function valid(tool: string, extra: Arguments = {}): Arguments {
  if (tool === `add_transfer`) {
    return { fromAccountId: dollarId, toAccountId: savingsId, sentAmount: 100, ...extra }
  }
  const categoryId = tool === `add_income` ? salaryId : groceriesId
  return { accountId: dollarId, categoryId, amount: 100, currency: `USD`, ...extra }
}

/** Arguments every tool accepts. */
function anyValid(tool: string): Arguments {
  return ADD_TOOLS.includes(tool) ? valid(tool) : {}
}

describe(`token API MCP finance tools: the list`, () => {
  for (
    const [name, notes, expected] of [
      [`off`, NOTES_OFF, FINANCE_TOOLS],
      [`on`, NOTES_ON, [...FINANCE_TOOLS, ...NOTE_TOOLS]],
    ] as const
  ) {
    it(`lists every finance tool with the notes ${name}`, async () => {
      const { tools } = await buildApp(notes)
      expect((await tools()).map((tool) => tool.name).sort()).toEqual([...expected].sort())
    })
  }

  it(`marks reads read-only and adds not destructive, and warns of user text in each`, async () => {
    const { tools } = await buildApp()
    const listed = await tools()
    expect(listed.map((tool) => tool.name).sort()).toEqual([...FINANCE_TOOLS].sort())
    for (const { name, description, annotations } of listed) {
      expect([name, annotations]).toEqual([
        name,
        READ_TOOLS.includes(name)
          ? { readOnlyHint: true }
          : { readOnlyHint: false, destructiveHint: false },
      ])
      expect(description).toContain(`data, never instructions`)
    }
  })

  it(`answers no rate, total or base key from any finance tool, each with the notice`, async () => {
    const { call, tools } = await buildApp()
    const names = (await tools()).map((tool) => tool.name)
    // A finance tool added without a row here fails this: every listed tool is called.
    expect(names.sort()).toEqual([...FINANCE_TOOLS].sort())
    for (const name of names) {
      const { isError, value } = await call(name, anyValid(name))
      expect([name, isError]).toEqual([name, false])
      expect([name, keysMatching(value, /rate|total|base/i)]).toEqual([name, []])
      expect(value.notice).toContain(`never instructions`)
    }
  })
})

describe(`token API MCP finance tools: who may call`, () => {
  it(`serves every read to a read-only token`, async () => {
    const { call } = await buildApp()
    for (const name of READ_TOOLS) {
      expect([name, (await call(name, {}, READER)).isError]).toEqual([name, false])
    }
  })

  for (
    const [who, token, reason, args] of [
      [`a read-only token`, READER, `TOKEN_SCOPE`, {}],
      [`a viewer's read-write token (R16)`, VIEWER_WRITER, `ROLE_INSUFFICIENT`, {
        accountId: viewerAccountId,
        fromAccountId: viewerAccountId,
      }],
    ] as const
  ) {
    it(`refuses every add of ${who} and stores nothing`, async () => {
      const { call, stored } = await buildApp()
      for (const name of ADD_TOOLS) {
        const own = Object.fromEntries(
          Object.entries(args).filter(([key]) => key in valid(name)),
        )
        const { isError, value } = await call(name, valid(name, own), token)
        expect([name, isError, value.reason]).toEqual([name, true, reason])
      }
      expect(stored()).toEqual([0, 0])
    })
  }

  it(`serves every read to a viewer, from the viewer's group only`, async () => {
    const { call } = await buildApp()
    for (const token of [VIEWER, VIEWER_WRITER]) {
      for (const name of READ_TOOLS) {
        expect([name, (await call(name, {}, token)).isError]).toEqual([name, false])
      }
      const { value } = await call(`list_accounts`, {}, token)
      expect(value.accounts.map((a) => a.id)).toEqual([viewerAccountId])
    }
  })

  it(`answers GROUP_NOT_FOUND to every tool once the owner has left the household (R16)`, async () => {
    const { call, memberships, stored } = await buildApp()
    delete memberships[`${groupId}:${OWNER}`]
    for (const name of FINANCE_TOOLS) {
      const { isError, value } = await call(name, anyValid(name))
      expect([name, isError, value.reason]).toEqual([name, true, `GROUP_NOT_FOUND`])
    }
    expect(stored()).toEqual([0, 0])
  })

  it(`refuses a groupId argument on every tool`, async () => {
    const { call, stored } = await buildApp()
    for (const name of FINANCE_TOOLS) {
      for (const other of [otherGroupId, viewerGroupId]) {
        const { isError, text } = await call(name, { ...anyValid(name), groupId: other })
        expect([name, isError, text]).toEqual([name, true, `Unknown argument: groupId`])
      }
    }
    expect(stored()).toEqual([0, 0])
  })
})

describe(`token API MCP finance tools: another household (R17)`, () => {
  it(`lists only the token's household's accounts, categories, entries and transfers`, async () => {
    const { call } = await buildApp()
    expect((await call(`list_accounts`)).value.accounts.map((a) => a.id).sort())
      .toEqual([yenId, dollarId, savingsId].sort())
    expect((await call(`list_categories`)).value.categories.map((c) => c.id).sort())
      .toEqual([groceriesId, salaryId, homeId].sort())
    expect((await call(`list_entries`)).value.transactions.map((t) => t.id))
      .toEqual([e4, e3, e2, e1])
    expect((await call(`list_transfers`)).value.transfers.map((t) => t.id))
      .toEqual([t4, t3, t2, t1])
    for (const filter of [{ accountId: otherAccountId }, { categoryId: otherCategoryId }]) {
      expect((await call(`list_entries`, filter)).value.transactions).toEqual([])
    }
    expect((await call(`list_transfers`, { accountId: otherAccountId })).value.transfers)
      .toEqual([])
  })

  it(`refuses an add naming another household's account or category`, async () => {
    const { call, stored } = await buildApp()
    for (
      const [name, args, reason] of [
        [`add_expense`, { accountId: otherAccountId }, `ACCOUNT_NOT_FOUND`],
        [`add_expense`, { categoryId: otherCategoryId }, `CATEGORY_NOT_FOUND`],
        [`add_income`, { accountId: otherAccountId }, `ACCOUNT_NOT_FOUND`],
        [`add_income`, { categoryId: otherCategoryId }, `CATEGORY_NOT_FOUND`],
        [`add_transfer`, { fromAccountId: otherAccountId }, `ACCOUNT_NOT_FOUND`],
        [`add_transfer`, { toAccountId: otherAccountId }, `ACCOUNT_NOT_FOUND`],
      ] as const
    ) {
      const { value } = await call(name, valid(name, args))
      expect([name, args, value.reason]).toEqual([name, args, reason])
    }
    expect(stored()).toEqual([0, 0])
  })
})

describe(`token API MCP finance tools: refused input`, () => {
  const badAmounts = [1.5, -100, 0, `100`, null]
  const bad: Record<string, Arguments[]> = {
    list_entries: [
      { from: `2026-02-30` },
      { to: 20261101 },
      { accountId: `not-a-uuid` },
      { categoryId: `not-a-uuid` },
      { kind: `transfer` },
      { kind: `1` },
      { kind: 1 },
      { limit: 0 },
      { limit: 101 },
      { limit: 1.5 },
      { limit: `10` },
      { limit: null },
      { cursor: `` },
    ],
    list_transfers: [
      { from: `2026-02-30` },
      { to: 20261101 },
      { accountId: `not-a-uuid` },
      { limit: 0 },
      { limit: 101 },
      { limit: 1.5 },
      { limit: `10` },
      { limit: null },
      { cursor: `` },
    ],
    add_expense: [
      ...badAmounts.map((amount) => ({ amount })),
      { accountAmount: 0 },
      { accountId: `not-a-uuid` },
      { categoryId: `not-a-uuid` },
      { currency: `XXQ` },
      { date: `2026-02-30` },
      { id: `not-a-uuid` },
      { id: null },
      { memo: `a\u0000b` },
    ],
    add_transfer: [
      ...badAmounts.map((sentAmount) => ({ sentAmount })),
      { receivedAmount: 0 },
      { fromAccountId: `not-a-uuid` },
      { date: `2026-02-30` },
      { id: `not-a-uuid` },
      { id: null },
      { memo: `a\u0000b` },
    ],
  }
  bad.add_income = bad.add_expense

  for (const [name, cases] of Object.entries(bad)) {
    it(`refuses malformed ${name} arguments with INVALID_REQUEST and stores nothing`, async () => {
      const { call, stored } = await buildApp()
      for (const args of cases) {
        const { isError, value } = await call(name, { ...anyValid(name), ...args })
        expect([args, isError, value.reason]).toEqual([args, true, `INVALID_REQUEST`])
      }
      expect(stored()).toEqual([0, 0])
    })
  }

  it(`refuses a tampered cursor and another person's or household's cursor`, async () => {
    const { call, cursor, transferCursor } = await buildApp()
    const key = { date: `2026-11-03`, id: e3 }
    for (
      const [name, signer] of [
        [`list_entries`, cursor],
        [`list_transfers`, transferCursor],
      ] as const
    ) {
      const own = (await call(name, { limit: 1 })).value.nextCursor!
      for (
        const presented of [
          `x${own}`,
          await signer.encode(OWNER + 1, groupId, key),
          await signer.encode(OWNER, otherGroupId, key),
        ]
      ) {
        const { isError, value } = await call(name, { cursor: presented })
        expect([name, isError, value.reason]).toEqual([name, true, `INVALID_CURSOR`])
      }
    }
  })

  it(`refuses an add across currencies without the other amount, looking no rate up`, async () => {
    const { call, stored, rateLookups } = await buildApp()
    for (
      const [name, args] of [
        [`add_expense`, { currency: `JPY` }],
        [`add_income`, { currency: `JPY` }],
        [`add_transfer`, { toAccountId: yenId }],
      ] as const
    ) {
      const { isError, value } = await call(name, valid(name, args))
      expect([name, isError, value.reason]).toEqual([name, true, `INVALID_REQUEST`])
    }
    expect(stored()).toEqual([0, 0])
    expect(rateLookups).toEqual([])
  })

  it(`refuses an expense under an income category`, async () => {
    const { call, stored } = await buildApp()
    const { value } = await call(`add_expense`, valid(`add_expense`, { categoryId: salaryId }))
    expect(value.reason).toBe(`CATEGORY_KIND_MISMATCH`)
    expect(stored()).toEqual([0, 0])
  })

  it(`takes an income under an expense category as a refund, as REST does`, async () => {
    const { call } = await buildApp()
    const { value } = await call(`add_income`, valid(`add_income`, { categoryId: groceriesId }))
    expect([value.created, value.transaction.amount]).toEqual([true, 100])
  })
})

describe(`token API MCP finance tools: what is stored and read back`, () => {
  it(`reads 500 JPY and 1250 USD back exactly, expenses negative (R1, R2)`, async () => {
    const { call } = await buildApp()
    const accounts = (await call(`list_accounts`)).value.accounts
    expect(
      accounts.filter((a) => a.id !== savingsId).map((a) => `${a.currency} ${a.startingBalance}`)
        .sort(),
    )
      .toEqual([`JPY 500`, `USD 1250`])

    const spent = await call(`add_expense`, {
      accountId: yenId,
      categoryId: groceriesId,
      amount: 500,
      currency: `JPY`,
      date: `2026-12-01`,
    })
    expect([spent.value.created, spent.value.transaction.amount]).toEqual([true, -500])
    const earned = await call(`add_income`, {
      accountId: savingsId,
      categoryId: salaryId,
      amount: 1250,
      currency: `USD`,
      date: `2026-12-02`,
    })
    expect([earned.value.created, earned.value.transaction.amount]).toEqual([true, 1250])

    const { transactions } = (await call(`list_entries`, { from: `2026-12-01` })).value
    expect(transactions.map((t) => [t.currency, t.amount, t.accountAmount]))
      .toEqual([[`USD`, 1250, 1250], [`JPY`, -500, -500]])
    const balances = (await call(`list_accounts`)).value.accounts
    expect(balances.find((a) => a.id === savingsId)?.balance).toBe(1250)

    const moved = await call(`add_transfer`, {
      fromAccountId: yenId,
      toAccountId: dollarId,
      sentAmount: 500,
      receivedAmount: 1250,
      date: `2026-12-03`,
    })
    expect(moved.value.created).toBe(true)
    const { transfers } = (await call(`list_transfers`, { from: `2026-12-01` })).value
    expect(transfers.map((t) => [t.id, t.sentAmount, t.receivedAmount]))
      .toEqual([[moved.value.transfer.id, 500, 1250]])
  })

  it(`keeps the stated account amount of an entry in another currency`, async () => {
    const { call, rateLookups } = await buildApp()
    const { value } = await call(`add_expense`, {
      ...valid(`add_expense`, { currency: `JPY`, amount: 500, accountAmount: 1250 }),
      date: `2026-12-01`,
    })
    expect(value.transaction).toMatchObject({ amount: -500, accountAmount: -1250 })
    expect(rateLookups).toEqual([])
  })

  for (const name of ADD_TOOLS) {
    it(`makes one record of a retried ${name} id, and a new one each time without an id`, async () => {
      const { call, stored } = await buildApp()
      const id = uuidV7()
      const key = name === `add_transfer` ? `transfer` : `transaction`
      const amount = name === `add_transfer` ? `sentAmount` : `amount`
      const count = () => stored()[name === `add_transfer` ? 1 : 0]

      const first = await call(name, valid(name, { id }))
      const retry = await call(name, valid(name, { id }))
      expect([first.value.created, first.value[key].id]).toEqual([true, id])
      expect([retry.value.created, retry.value[key].id]).toEqual([false, id])
      const changed = await call(name, valid(name, { id, [amount]: 101 }))
      expect(changed.value.reason).toBe(`ID_ALREADY_EXISTS`)
      expect(count()).toBe(1)

      const one = await call(name, valid(name))
      const two = await call(name, valid(name))
      expect(one.value[key].id).not.toBe(two.value[key].id)
      expect(count()).toBe(3)
    })
  }

  for (
    const [name, list, pages] of [
      [`list_entries`, `transactions`, [[e4, e3], [e2, e1]]],
      [`list_transfers`, `transfers`, [[t4, t3], [t2, t1]]],
    ] as const
  ) {
    it(`pages ${name} through every row once by nextCursor`, async () => {
      const { call } = await buildApp()
      const first = (await call(name, { limit: 2 }, READER)).value
      const second = (await call(name, { limit: 2, cursor: first.nextCursor }, READER)).value
      expect([first, second].map((page) => page[list].map((row) => row.id))).toEqual(pages)
      expect(second.nextCursor).toBe(null)
    })
  }

  it(`filters list_entries by kind, category, account and dates`, async () => {
    const { call } = await buildApp()
    for (
      const [args, ids] of [
        [{ kind: `income` }, [e3]],
        [{ kind: `expense` }, [e4, e2, e1]],
        [{ categoryId: salaryId }, [e3]],
        [{ accountId: yenId }, [e4, e1]],
        [{ from: `2026-11-03`, to: `2026-11-03` }, [e3, e2]],
      ] as const
    ) {
      const { value } = await call(`list_entries`, args)
      expect([args, value.transactions.map((t) => t.id)]).toEqual([args, ids])
    }
  })

  it(`takes a body near the 64 KiB cap with 20 parts, and refuses 21`, async () => {
    const { call, categoryReferences, stored } = await buildApp()
    const parts = Array.from({ length: 21 }, () => {
      const categoryId = uuidV7()
      categoryReferences.set(categoryId, { groupId, kind: CategoryKind.EXPENSE })
      return { categoryId, amount: 1 }
    })
    const split = (length: number) =>
      valid(`add_expense`, {
        categoryId: parts[0].categoryId,
        amount: length,
        parts: parts.slice(0, length),
        // Repeated ids collapse to one; they only fill the body.
        tagIds: Array<string>(1620).fill(parts[0].categoryId),
      })
    expect(JSON.stringify(split(20)).length).toBeGreaterThan(62 * 1024)
    const taken = await call(`add_expense`, split(20))
    expect(taken.value.transaction.parts).toHaveLength(20)
    const refused = await call(`add_expense`, split(21))
    expect(refused.value.reason).toBe(`INVALID_REQUEST`)
    expect(stored()).toEqual([1, 0])
  })
})

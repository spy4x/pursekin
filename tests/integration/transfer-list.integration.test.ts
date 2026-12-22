/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { AccountKind } from "@domain/accounts"
import type { Transfer, TransferListPageKey } from "@domain/transfers"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresTransferRepository } from "@server/transfers/postgres-transfer-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { team, withSchema } from "./group-team.ts"

/**
 * The transfer list against a real Postgres built from schema.sql: its order, its keyset paging,
 * its filters (an account on either side) and the tenant boundary. The token routes that serve it
 * are tested in `apps/api/routes/token-api-finance.test.ts`. Needs `DB_HOST`, `DB_USER`, `DB_PASS`
 * and `DB_NAME` (recipe in docs/handoff.md); it fails when they are missing rather than skipping.
 */
Deno.test("the transfer list against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const accounts = new PostgresAccountRepository(sql)
    const transfers = new PostgresTransferRepository(sql)

    /** A household with three dollar accounts, so no transfer needs a rate. */
    async function household() {
      const members = await team(sql)
      const account = async (name: string) =>
        (await accounts.create({
          groupId: members.groupId,
          id: uuidV7(),
          name,
          kind: AccountKind.BANK,
          currency: `USD`,
          startingBalance: 0,
          allowance: null,
        }, members.owner)).account.id
      const card = await account(`Card`)
      const cash = await account(`Cash`)
      const savings = await account(`Savings`)
      /** Moves 12.34 between two of the household's accounts as the owner, on `date`. */
      const move = async (fromAccountId: string, toAccountId: string, date: string) =>
        (await transfers.create({
          groupId: members.groupId,
          id: uuidV7(),
          fromAccountId,
          toAccountId,
          sentAmount: 1234,
          memo: ``,
          date,
          allowance: null,
        }, members.owner)).transfer
      return { ...members, card, cash, savings, move }
    }

    await t.step(
      `pages live transfers by date then id, both descending, with each filter, inside its household only`,
      async () => {
        const h = await household()
        const other = await household()
        // Three transfers share 3 November, so a page boundary falls inside one day.
        const a = await h.move(h.card, h.cash, `2026-11-01`)
        const b = await h.move(h.card, h.cash, `2026-11-03`)
        const c = await h.move(h.cash, h.savings, `2026-11-03`)
        const d = await h.move(h.savings, h.card, `2026-11-03`)
        const e = await h.move(h.card, h.cash, `2026-11-05`)
        const gone = await h.move(h.card, h.cash, `2026-11-04`)
        await transfers.delete({ groupId: h.groupId, id: gone.id, expectedVersion: 1 }, h.owner)
        const foreign = await other.move(other.card, other.cash, `2026-11-03`)

        const newestFirst = (...moved: Transfer[]) =>
          moved.toSorted((x, y) => y.date.localeCompare(x.date) || (x.id < y.id ? 1 : -1))
            .map((transfer) => transfer.id)
        const ids = async (filters = {}, limit = 100, after?: TransferListPageKey) => {
          const page = await transfers.list(h.groupId, filters, { limit, after })
          return { ids: page.transfers.map((transfer) => transfer.id), next: page.nextPageKey }
        }

        // The deleted transfer and the other household's are absent.
        const all = newestFirst(a, b, c, d, e)
        expect(await ids()).toEqual({ ids: all, next: null })

        const pages: string[] = []
        let after: TransferListPageKey | undefined
        do {
          const page = await ids({}, 2, after)
          expect(page.ids.length).toBeLessThanOrEqual(2)
          pages.push(...page.ids)
          after = page.next ?? undefined
        } while (after)
        expect(pages).toEqual(all)

        expect((await ids({ from: `2026-11-03` })).ids).toEqual(newestFirst(b, c, d, e))
        expect((await ids({ to: `2026-11-03` })).ids).toEqual(newestFirst(a, b, c, d))
        expect((await ids({ from: `2026-11-03`, to: `2026-11-03` })).ids)
          .toEqual(newestFirst(b, c, d))
        // Savings received c and sent d.
        expect((await ids({ accountId: h.savings })).ids).toEqual(newestFirst(c, d))
        // Another household's account names no transfer here, and its own list holds only its own.
        expect((await ids({ accountId: other.card })).ids).toEqual([])
        expect((await ids({ accountId: other.cash })).ids).toEqual([])
        const foreignList = await transfers.list(other.groupId, {}, { limit: 10 })
        expect(foreignList.transfers.map((transfer) => transfer.id)).toEqual([foreign.id])
        // A limit past the largest page is clamped, not refused.
        expect((await ids({}, 1000)).ids).toEqual(all)
      },
    )
  })
})

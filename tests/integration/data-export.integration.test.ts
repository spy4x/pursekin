/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { unzipSync } from "fflate"
import { sha256Hex } from "@spy4x/platform/tokens"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { ACCOUNT_KINDS, AccountKind } from "@domain/accounts"
import { DataExportStatus, TELEGRAM_METHOD } from "@domain/identity"
import { NotificationKind } from "@domain/notifications"
import {
  DATA_EXPORT_BUILD_JOB,
  dataExportKey,
  latestDataExport,
  readyDataExportFile,
  requestDataExport,
} from "@server/auth/data-export.ts"
import {
  hardDeleteAccount,
  HardDeleteOutcome,
  recordAccountDeletion,
} from "@server/auth/account-deletion.ts"
import { createGuestIdentity, deleteGuest } from "@server/auth/guests.ts"
import type { ServerFiles } from "@server/files/files.ts"
import {
  buildDataExport,
  DATA_EXPORT_EXPIRE_JOB,
  DATA_EXPORT_MAIL_JOB,
  dataExportBuildJob,
  dataExportExpireJob,
  writeDataExport,
} from "@server/jobs/data-export.ts"
import { DATA_EXPORT_SECTIONS } from "@server/jobs/data-export-sections.ts"
import { type JobDeps, JOBS } from "@server/jobs/registry.ts"
import { createOutboxProcessor } from "@server/jobs/wiring.ts"
import { NOTES_OFF, NOTES_ON, type NotesSetup } from "@server/notes/setup.ts"
import { createPostgresAuthStore } from "@spy4x/server/auth/postgres"
import { unzip } from "./data-export-zip.ts"
import { team, withSchema } from "./group-team.ts"
import { approveOAuthClient, OAUTH_CLIENT_ID } from "./oauth-approval.ts"

/**
 * A person's data export against a real Postgres built from schema.sql: what the ZIP holds and
 * leaves out, one request a day, the build job and the file's expiry. Needs "DB_HOST", "DB_USER",
 * "DB_PASS" and "DB_NAME" (`test:integration:throwaway`); it fails when they are missing.
 */

/** Values that must never leave the database in an export. */
const SECRETS = {
  password: `argon2id$secret-password-hash`,
  session: `a1`.repeat(32),
  totp: `JBSWY3DPEHPK3PXPSECRET`,
  apiToken: `b2`.repeat(32),
  appSecret: `d4`.repeat(32),
  invitation: `c3`.repeat(32),
  pushAuth: `push-auth-secret`,
  pushKey: `push-p256dh-secret`,
  pushEndpoint: `https://push.example.com/send/endpoint-secret`,
  subscriberKey: `subscriber-unsubscribe-key`,
}

/** A fake store that keeps what it was given. */
function memoryFiles() {
  const stored = new Map<string, Uint8Array>()
  const files: ServerFiles = {
    put: (key, body) => (stored.set(key, body), Promise.resolve()),
    read: (key) => Promise.resolve(stored.get(key) ?? null),
    delete: (key) => (stored.delete(key), Promise.resolve()),
    readRange: () => Promise.resolve(null),
    deleteOlderThan: () => Promise.resolve(0),
  }
  return { files, stored }
}

async function note(sql: postgres.Sql, groupId: string, userId: number, title: string) {
  const id = uuidV7()
  await sql`
    INSERT INTO notes (id, group_id, title, body, change_sequence, created_by_user_id,
      updated_by_user_id)
    VALUES (${id}, ${groupId}, ${title}, ${`Body of ${title}`}, 1, ${userId}, ${userId})
  `
  return id
}

/** The person's sign-in rows, every one holding a secret from {@link SECRETS}. */
/** A liability of -1.234 BHD named `name` in `groupId`, created by `userId`; answers its id. */
async function account(sql: postgres.Sql, groupId: string, userId: number, name: string) {
  const id = uuidV7()
  await sql`
    INSERT INTO accounts (
      id, group_id, name, kind, currency, starting_balance, change_sequence, created_by_user_id
    ) VALUES (${id}, ${groupId}, ${name}, 6, 'BHD', -1234, 1, ${userId})
  `
  return id
}

/** An archived income category named `name` in `groupId`, created by `userId`; answers its id. */
async function category(sql: postgres.Sql, groupId: string, userId: number, name: string) {
  const id = uuidV7()
  await sql`
    INSERT INTO categories (
      id, group_id, name, kind, icon, color, archived_at, change_sequence, created_by_user_id
    ) VALUES (${id}, ${groupId}, ${name}, 2, 'wallet', '#15803d', now(), 1, ${userId})
  `
  return id
}

/**
 * An expense of 5.000 BHD paid as 13.30 USD, entered by `userId` in `groupId` on `accountId` and
 * `categoryId`, deleted when `deleted`; answers its id.
 */
async function entry(
  sql: postgres.Sql,
  ids: { groupId: string; userId: number; accountId: string; categoryId: string },
  memo: string,
  deleted = false,
) {
  const id = uuidV7()
  await sql`
    INSERT INTO transactions (
      id, group_id, account_id, category_id, kind, account_amount, amount, currency, converted,
      memo, date, change_sequence, created_by_user_id, deleted_at
    ) VALUES (${id}, ${ids.groupId}, ${ids.accountId}, ${ids.categoryId}, 1, -5000, -1330, 'USD',
      true, ${memo}, '2026-11-02', 1, ${ids.userId}, ${deleted ? new Date() : null})
  `
  return id
}

async function signInRows(sql: postgres.Sql, userId: number, groupId: string) {
  const email = `person-${userId}@example.com`
  await sql`INSERT INTO auth_email_owners (email, user_id) VALUES (${email}, ${userId})`
  const [key] = await sql<{ id: number }[]>`
    INSERT INTO auth_keys (user_id, method, subject, email, secret, proven_at)
    VALUES (${userId}, 'password', ${email}, ${email}, ${SECRETS.password}, now())
    RETURNING id
  `
  await sql`
    INSERT INTO auth_sessions (user_id, key_id, token_hash, status, second_factor, expires_at,
      device_name)
    VALUES (${userId}, ${key.id}, ${SECRETS.session}, 1, 1, now() + interval '1 day',
      'Firefox on Linux')
  `
  await sql`INSERT INTO user_totp (user_id, secret, confirmed_at) VALUES (${userId}, ${SECRETS.totp}, now())`
  await sql`
    INSERT INTO api_tokens (id, user_id, group_id, name, token_hash, access)
    VALUES (${uuidV7()}, ${userId}, ${groupId}, 'Zapier', ${SECRETS.apiToken}, 1)
  `
  await sql`
    INSERT INTO app_credentials (id, user_id, name, redirect_uri, secret_hash)
    VALUES (${uuidV7()}, ${userId}, 'My assistant', 'https://assistant.example.org/callback',
      ${SECRETS.appSecret})
  `
  await sql`
    INSERT INTO group_invitations (id, group_id, token_hash, role, email, created_by_user_id,
      expires_at)
    VALUES (${uuidV7()}, ${groupId}, ${SECRETS.invitation}, 1, 'invitee@example.com', ${userId},
      now() + interval '7 days')
  `
  await sql`
    INSERT INTO user_push_tokens (user_id, device_id, endpoint, auth, p256dh)
    VALUES (${userId}, 'device-1', ${SECRETS.pushEndpoint}, ${SECRETS.pushAuth}, ${SECRETS.pushKey})
  `
  await sql`
    INSERT INTO subscribers (list_id, email, key, subscribed_at)
    VALUES ('news', ${email}, ${SECRETS.subscriberKey}, now())
  `
}

Deno.test("data export: holds the person's own rows, as JSON and one CSV per section", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await sql`UPDATE users SET first_name = 'Ada', last_name = 'Lovelace' WHERE id = ${editor}`
    const mine = await note(sql, groupId, editor, `Mine, with "quotes", commas`)
    await signInRows(sql, editor, groupId)

    const files = unzip(await buildDataExport(sql, editor, new Date(`2026-10-23T10:00:00Z`)))

    expect(Object.keys(files).sort()).toEqual(
      [`README.txt`, `data.json`, ...DATA_EXPORT_SECTIONS.map((s) => `${s.name}.csv`)].sort(),
    )
    const data = JSON.parse(files[`data.json`])
    expect(data).toMatchObject({
      format: `seed.data-export`,
      exportedAt: `2026-10-23T10:00:00.000Z`,
    })
    expect(data.sections.profile).toEqual([expect.objectContaining({
      firstName: `Ada`,
      lastName: `Lovelace`,
    })])
    expect(data.sections.notes.map((n: { id: string }) => n.id)).toEqual([mine])
    expect(data.sections.groups.map((g: { role: string }) => g.role).sort()).toEqual([
      `editor`,
      `owner`,
    ])
    expect(data.sections.sessions[0]).toMatchObject({
      device: `Firefox on Linux`,
      status: `active`,
    })
    // Dates are ISO 8601 in UTC.
    expect(data.sections.notes[0].createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
    // A CSV file is UTF-8 with a byte-order mark and a header row, its cells quoted as needed.
    const notes = files[`notes.csv`].split(`\r\n`)
    expect(notes[0]).toBe(`\uFEFFid,groupId,title,body,tagIds,createdAt,updatedAt,deletedAt`)
    expect(notes[1]).toContain(`"Mine, with ""quotes"", commas"`)
  })
})

Deno.test("data export: leaves out other people's notes, tags and groups, even in a shared group", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner, stranger } = await team(sql)
    const [strangers] = await sql<{ groupId: string }[]>`
      SELECT group_id FROM group_members WHERE user_id = ${stranger}
    `
    await note(sql, groupId, editor, `Editor's note`)
    await note(sql, groupId, owner, `Owner's note in the shared group`)
    await note(sql, strangers.groupId, stranger, `Stranger's note`)
    await sql`
      INSERT INTO tags (id, group_id, name, change_sequence, created_by_user_id)
      VALUES (${uuidV7()}, ${groupId}, 'Owner tag', 1, ${owner})
    `
    await account(sql, groupId, owner, `Owner account`)
    await category(sql, groupId, owner, `Owner category`)

    const text = Object.values(unzip(await buildDataExport(sql, editor, new Date()))).join(`\n`)

    expect(text).toContain(`Editor's note`)
    expect(text).not.toContain(`Owner's note`)
    expect(text).not.toContain(`Stranger's note`)
    expect(text).not.toContain(`Owner tag`)
    expect(text).not.toContain(`Owner account`)
    expect(text).not.toContain(`Owner category`)
    expect(text).not.toContain(strangers.groupId)
  })
})

Deno.test("data export: lists the finance accounts the person created, the kind as a word, the amount in the smallest unit and the aliases as a list", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    const id = await account(sql, groupId, editor, `Wallet`)
    await sql`UPDATE accounts SET aliases = ${[`Purse`, `Наличка`]}::text[]
      WHERE id = ${id}`

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    expect(JSON.parse(files[`data.json`]).sections.finance_accounts).toEqual([
      expect.objectContaining({
        id,
        groupId,
        name: `Wallet`,
        kind: `liability`,
        currency: `BHD`,
        startingBalance: `-1234`,
        valueSetOn: null,
        aliases: [`Purse`, `Наличка`],
        isDefault: false,
        archivedAt: null,
        deletedAt: null,
      }),
    ])
    expect(files[`finance_accounts.csv`].split(`\r\n`)[0]).toBe(
      `\uFEFFid,groupId,name,kind,currency,startingBalance,valueSetOn,aliases,isDefault,archivedAt,createdAt,updatedAt,deletedAt`,
    )
    expect(files[`finance_accounts.csv`].split(`\r\n`)[1])
      .toContain(`"[""Purse"",""Наличка""]"`)
  })
})

Deno.test("data export: names every account kind by its own word and gives the day the value was set", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    const words: Record<AccountKind, string> = {
      [AccountKind.CASH]: `cash`,
      [AccountKind.BANK]: `bank`,
      [AccountKind.CARD]: `card`,
      [AccountKind.SAVINGS]: `savings`,
      [AccountKind.ASSET]: `asset`,
      [AccountKind.LIABILITY]: `liability`,
      [AccountKind.CRYPTO]: `crypto`,
      [AccountKind.INVESTMENT]: `investment`,
    }
    for (const kind of ACCOUNT_KINDS) {
      await sql`
        INSERT INTO accounts (
          id, group_id, name, kind, currency, starting_balance, change_sequence,
          created_by_user_id, value_set_on
        ) VALUES (${uuidV7()}, ${groupId}, ${`Kind ${kind}`}, ${kind},
          ${kind === AccountKind.CRYPTO ? `BTC` : `BHD`}, 0, 1, ${editor},
          ${kind === AccountKind.ASSET ? `2026-11-30` : null})
      `
    }

    const files = unzip(await buildDataExport(sql, editor, new Date()))
    const rows: { name: string; kind: string; valueSetOn: string | null }[] =
      JSON.parse(files[`data.json`]).sections.finance_accounts

    expect(rows).toHaveLength(ACCOUNT_KINDS.length)
    for (const kind of ACCOUNT_KINDS) {
      expect(rows.find((row) => row.name === `Kind ${kind}`)).toEqual(
        expect.objectContaining({
          kind: words[kind],
          valueSetOn: kind === AccountKind.ASSET ? `2026-11-30` : null,
        }),
      )
    }
  })
})

Deno.test("data export: lists the finance categories the person created, archived ones included, the kind as a word and the aliases as a list", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    const id = await category(sql, groupId, editor, `Side income`)
    await sql`UPDATE categories SET aliases = ${[`Freelance`, `Side gig`]}::text[]
      WHERE id = ${id}`

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    expect(JSON.parse(files[`data.json`]).sections.finance_categories).toEqual([
      expect.objectContaining({
        id,
        groupId,
        parentId: null,
        name: `Side income`,
        kind: `income`,
        icon: `wallet`,
        color: `#15803d`,
        aliases: [`Freelance`, `Side gig`],
        archivedAt: expect.stringMatching(/^\d{4}-/),
      }),
    ])
    expect(files[`finance_categories.csv`].split(`\r\n`)[0]).toBe(
      `\uFEFFid,groupId,parentId,name,kind,icon,color,aliases,archivedAt,createdAt,updatedAt`,
    )
    expect(files[`finance_categories.csv`].split(`\r\n`)[1])
      .toContain(`"[""Freelance"",""Side gig""]"`)
  })
})

Deno.test("data export: lists the finance entries the person created, deleted ones included, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const accountId = await account(sql, groupId, owner, `Shared wallet`)
    // An expense needs an expense category; the helper's is an income one, which takes a refund.
    const categoryId = uuidV7()
    await sql`
      INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
      VALUES (${categoryId}, ${groupId}, 'Food', 1, 'tag', '#c2410c', 1)
    `
    const refs = { groupId, accountId, categoryId }
    const mine = await entry(sql, { ...refs, userId: editor }, `Editor's lunch`)
    const binned = await entry(sql, { ...refs, userId: editor }, `Editor's binned`, true)
    await entry(sql, { ...refs, userId: owner }, `Owner's dinner`)
    // The editor entered lunch in a household, then left it: the entry stays there, out of reach.
    const left = uuidV7()
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    await sql`
      INSERT INTO group_members (group_id, user_id, role, added_by_user_id)
      VALUES (${left}, ${editor}, 2, ${owner})
    `
    const oldFood = uuidV7()
    await sql`
      INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
      VALUES (${oldFood}, ${left}, 'Food', 1, 'tag', '#c2410c', 1)
    `
    await entry(sql, {
      groupId: left,
      userId: editor,
      accountId: await account(sql, left, owner, `Old wallet`),
      categoryId: oldFood,
    }, `Former household's lunch`)
    await sql`DELETE FROM group_members WHERE group_id = ${left} AND user_id = ${editor}`
    // The entry's tags the person made are listed; another member's tag id stays out, as notes do.
    const [editorsTag, ownersTag] = [uuidV7(), uuidV7()]
    await sql`
      INSERT INTO tags (id, group_id, name, change_sequence, created_by_user_id) VALUES
        (${editorsTag}, ${groupId}, 'Trip', 1, ${editor}),
        (${ownersTag}, ${groupId}, 'Wedding', 1, ${owner})
    `
    await sql`
      INSERT INTO transaction_tags (transaction_id, tag_id)
      VALUES (${mine}, ${editorsTag}), (${mine}, ${ownersTag})
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const rows: { id: string }[] = JSON.parse(files[`data.json`]).sections.finance_entries
    expect(rows.map((row) => row.id).sort()).toEqual([mine, binned].sort())
    expect(rows.find((row) => row.id === mine)).toEqual({
      id: mine,
      groupId,
      accountId,
      categoryId,
      kind: `expense`,
      amount: `-1330`,
      currency: `USD`,
      accountAmount: `-5000`,
      converted: true,
      memo: `Editor's lunch`,
      date: `2026-11-02`,
      tagIds: editorsTag,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
      deletedAt: null,
    })
    expect(rows.find((row) => row.id === binned)).toMatchObject({
      tagIds: ``,
      deletedAt: expect.stringMatching(/^\d{4}-/),
    })
    expect(Object.values(files).join(`\n`)).not.toContain(`Owner's dinner`)
    expect(Object.values(files).join(`\n`)).not.toContain(`Former household's lunch`)
    expect(files[`finance_entries.csv`].split(`\r\n`)[0]).toBe(
      `\uFEFFid,groupId,accountId,categoryId,kind,amount,currency,accountAmount,converted,memo,date,tagIds,createdAt,updatedAt,deletedAt`,
    )
  })
})

Deno.test("data export: lists the parts of the person's split entries in order, trash included, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const accountId = await account(sql, groupId, owner, `Shared wallet`)
    const expenseCategory = async (group: string, name: string) => {
      const id = uuidV7()
      await sql`
        INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
        VALUES (${id}, ${group}, ${name}, 1, 'tag', '#c2410c', 1)
      `
      return id
    }
    const food = await expenseCategory(groupId, `Food`)
    const household = await expenseCategory(groupId, `Household`)
    const split = async (
      ids: { groupId: string; userId: number; accountId: string; categoryId: string },
      other: string,
      memo: string,
      deleted = false,
    ) => {
      const id = await entry(sql, ids, memo, deleted)
      await sql`
        INSERT INTO transaction_parts
          (transaction_id, group_id, position, category_id, amount, account_amount)
        VALUES
          (${id}, ${ids.groupId}, 0, ${ids.categoryId}, -1000, -3500),
          (${id}, ${ids.groupId}, 1, ${other}, -330, -1500)
      `
      return id
    }
    const refs = { groupId, accountId, categoryId: food }
    const mine = await split({ ...refs, userId: editor }, household, `Editor's shopping`)
    const binned = await split({ ...refs, userId: editor }, household, `Editor's binned`, true)
    const owners = await split({ ...refs, userId: owner }, household, `Owner's shopping`)
    const unsplit = await entry(sql, { ...refs, userId: editor }, `Editor's lunch`)
    const left = uuidV7()
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    await sql`
      INSERT INTO group_members (group_id, user_id, role, added_by_user_id)
      VALUES (${left}, ${editor}, 2, ${owner})
    `
    const oldFood = await expenseCategory(left, `Food`)
    const former = await split(
      {
        groupId: left,
        userId: editor,
        accountId: await account(sql, left, owner, `Old wallet`),
        categoryId: oldFood,
      },
      await expenseCategory(left, `Household`),
      `Former household's shopping`,
    )
    await sql`DELETE FROM group_members WHERE group_id = ${left} AND user_id = ${editor}`

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const sections = JSON.parse(files[`data.json`]).sections
    const parts: { entryId: string; position: number; amount: string; accountAmount: string }[] =
      sections.finance_entry_parts
    expect(parts.filter((part) => part.entryId === mine)).toEqual([
      { entryId: mine, position: 0, categoryId: food, amount: `-1000`, accountAmount: `-3500` },
      { entryId: mine, position: 1, categoryId: household, amount: `-330`, accountAmount: `-1500` },
    ])
    expect(parts.filter((part) => part.entryId === binned).map((part) => part.position))
      .toEqual([0, 1])
    const listed = new Set(parts.map((part) => part.entryId))
    expect(listed).toEqual(new Set([mine, binned]))
    for (const id of [owners, former, unsplit]) expect(listed.has(id)).toBe(false)
    const entryRow = (sections.finance_entries as {
      id: string
      amount: string
      accountAmount: string
    }[]).find((row) => row.id === mine)!
    const sum = (key: `amount` | `accountAmount`) =>
      parts.filter((part) => part.entryId === mine)
        .reduce((total, part) => total + BigInt(part[key]), 0n)
    expect(sum(`amount`)).toBe(BigInt(entryRow.amount))
    expect(sum(`accountAmount`)).toBe(BigInt(entryRow.accountAmount))
    expect(files[`finance_entry_parts.csv`].split(`\r\n`)[0]).toBe(
      `\uFEFFentryId,position,categoryId,amount,accountAmount`,
    )
  })
})

Deno.test("data export: lists the transfers the person created, deleted ones included, never another member's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const from = await account(sql, groupId, owner, `Shared wallet`)
    const to = await account(sql, groupId, owner, `Shared savings`)
    const transfer = async (userId: number, memo: string, deleted = false) => {
      const id = uuidV7()
      await sql`
        INSERT INTO transfers (
          id, group_id, from_account_id, to_account_id, sent_amount, received_amount, converted,
          memo, date, change_sequence, created_by_user_id, deleted_at
        ) VALUES (${id}, ${groupId}, ${from}, ${to}, 5000, 5000, false, ${memo}, '2026-11-03', 1,
          ${userId}, ${deleted ? new Date() : null})
      `
      return id
    }
    const mine = await transfer(editor, `Editor's savings`)
    const binned = await transfer(editor, `Editor's binned`, true)
    await transfer(owner, `Owner's savings`)

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const rows: { id: string }[] = JSON.parse(files[`data.json`]).sections.finance_transfers
    expect(rows.map((row) => row.id).sort()).toEqual([mine, binned].sort())
    expect(rows.find((row) => row.id === mine)).toEqual({
      id: mine,
      groupId,
      fromAccountId: from,
      toAccountId: to,
      sentAmount: `5000`,
      receivedAmount: `5000`,
      converted: false,
      memo: `Editor's savings`,
      date: `2026-11-03`,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
      deletedAt: null,
    })
    expect(rows.find((row) => row.id === binned)).toMatchObject({
      deletedAt: expect.stringMatching(/^\d{4}-/),
    })
    expect(Object.values(files).join(`\n`)).not.toContain(`Owner's savings`)
    expect(files[`finance_transfers.csv`].split(`\r\n`)[0]).toBe(
      `\uFEFFid,groupId,fromAccountId,toAccountId,sentAmount,receivedAmount,converted,memo,date,createdAt,updatedAt,deletedAt`,
    )
  })
})

Deno.test("data export: lists the budget limits, methods and envelope moves the person set, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    // A household the editor never joined or has left: only the owner belongs to it.
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const expense = async (inGroup: string, name: string) => {
      const id = uuidV7()
      await sql`
        INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
        VALUES (${id}, ${inGroup}, ${name}, 1, 'tag', '#c2410c', 1)
      `
      return id
    }
    const food = await expense(groupId, `Food`)
    const fun = await expense(groupId, `Fun`)
    const elsewhere = await expense(left, `Food`)
    const elsewhereFun = await expense(left, `Fun`)
    const budget = async (inGroup: string, categoryId: string, month: string, userId: number) => {
      const id = uuidV7()
      await sql`
        INSERT INTO budgets (id, group_id, category_id, month, amount, currency, change_sequence,
          created_by_user_id)
        VALUES (${id}, ${inGroup}, ${categoryId}, ${month}, 40000, 'EUR', 1, ${userId})
      `
      return id
    }
    const mine = await budget(groupId, food, `2026-11-01`, editor)
    await budget(groupId, food, `2026-12-01`, owner)
    await budget(left, elsewhere, `2026-11-01`, editor)
    const method = uuidV7()
    await sql`
      INSERT INTO budget_methods (id, group_id, month, method, change_sequence, created_by_user_id)
      VALUES (${method}, ${groupId}, '2026-11-01', 2, 1, ${editor}),
        (${uuidV7()}, ${groupId}, '2026-12-01', 1, 1, ${owner}),
        (${uuidV7()}, ${left}, '2026-11-01', 2, 1, ${editor})
    `
    const move = uuidV7()
    await sql`
      INSERT INTO budget_moves (id, group_id, month, from_category_id, to_category_id, amount,
        currency, change_sequence, created_by_user_id)
      VALUES (${move}, ${groupId}, '2026-11-01', ${food}, ${fun}, 2500, 'EUR', 1, ${editor}),
        (${uuidV7()}, ${groupId}, '2026-11-01', ${fun}, ${food}, 100, 'EUR', 1, ${owner}),
        (${uuidV7()}, ${left}, '2026-11-01', ${elsewhere}, ${elsewhereFun}, 300, 'EUR', 1, ${editor})
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const sections = JSON.parse(files[`data.json`]).sections
    expect(sections.finance_budgets).toEqual([{
      id: mine,
      groupId,
      categoryId: food,
      month: `2026-11`,
      amount: `40000`,
      currency: `EUR`,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
    }])
    expect(sections.finance_budget_methods).toEqual([{
      id: method,
      groupId,
      month: `2026-11`,
      method: 2,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
    }])
    expect(sections.finance_budget_moves).toEqual([{
      id: move,
      groupId,
      month: `2026-11`,
      fromCategoryId: food,
      toCategoryId: fun,
      amount: `2500`,
      currency: `EUR`,
      createdAt: expect.stringMatching(/^\d{4}-/),
    }])
    expect(files[`finance_budgets.csv`].split(`\r\n`)[0]).toBe(
      `﻿id,groupId,categoryId,month,amount,currency,createdAt,updatedAt`,
    )
  })
})

Deno.test("data export: lists the repeating entries the person created, deleted ones included, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    // A household the editor never joined or has left: only the owner belongs to it.
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const accountId = await account(sql, groupId, owner, `Shared wallet`)
    const categoryId = await category(sql, groupId, owner, `Salary`)
    const elsewhereAccount = await account(sql, left, owner, `Old wallet`)
    const elsewhereCategory = await category(sql, left, owner, `Old salary`)
    const rule = async (
      inGroup: string,
      refs: { accountId: string; categoryId: string },
      userId: number,
      memo: string,
      deleted = false,
    ) => {
      const id = uuidV7()
      await sql`
        INSERT INTO recurring_rules (id, group_id, account_id, category_id, kind, amount,
          account_amount, currency, memo, rrule, start_date, count, skipped_dates, made_through,
          paused_reason, change_sequence, created_by_user_id, deleted_at)
        VALUES (${id}, ${inGroup}, ${refs.accountId}, ${refs.categoryId}, 2, 250000, 9500,
          'USD', ${memo}, 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=-1', '2026-10-31', 12,
          '{2026-12-31,2026-11-30}', '2026-11-30', 2, 1, ${userId},
          ${deleted ? new Date() : null})
      `
      return id
    }
    const mine = await rule(groupId, { accountId, categoryId }, editor, `Editor's salary`)
    const binned = await rule(groupId, { accountId, categoryId }, editor, `Editor's binned`, true)
    await rule(groupId, { accountId, categoryId }, owner, `Owner's salary`)
    await rule(
      left,
      { accountId: elsewhereAccount, categoryId: elsewhereCategory },
      editor,
      `Former household's salary`,
    )

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const rows: { id: string }[] = JSON.parse(files[`data.json`]).sections
      .finance_recurring_rules
    expect(rows.map((row) => row.id).sort()).toEqual([mine, binned].sort())
    expect(rows.find((row) => row.id === mine)).toEqual({
      id: mine,
      groupId,
      accountId,
      categoryId,
      kind: `income`,
      amount: `250000`,
      currency: `USD`,
      accountAmount: `9500`,
      memo: `Editor's salary`,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=-1`,
      startDate: `2026-10-31`,
      endDate: null,
      count: 12,
      skippedDates: [`2026-11-30`, `2026-12-31`],
      madeThrough: `2026-11-30`,
      pausedReason: 2,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
      deletedAt: null,
    })
    expect(rows.find((row) => row.id === binned)).toMatchObject({
      deletedAt: expect.stringMatching(/^\d{4}-/),
    })
    const everything = Object.values(files).join(`\n`)
    expect(everything).not.toContain(`Owner's salary`)
    expect(everything).not.toContain(`Former household's salary`)
    const csv = files[`finance_recurring_rules.csv`].split(`\r\n`)
    expect(csv[0]).toBe(
      `\uFEFFid,groupId,accountId,categoryId,kind,amount,currency,accountAmount,memo,rrule,startDate,endDate,count,skippedDates,madeThrough,pausedReason,createdAt,updatedAt,deletedAt`,
    )
  })
})

Deno.test("data export: lists the goals the person created, deleted ones included, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    // A household the editor never joined or has left: only the owner belongs to it.
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const goal = async (inGroup: string, userId: number, name: string, deleted = false) => {
      const id = uuidV7()
      await sql`
        INSERT INTO goals (id, group_id, name, target_amount, saved_amount, currency, target_date,
          change_sequence, created_by_user_id, deleted_at)
        VALUES (${id}, ${inGroup}, ${name}, 2000000, 150000, 'NZD', '2027-06-30', 1, ${userId},
          ${deleted ? new Date() : null})
      `
      return id
    }
    const mine = await goal(groupId, editor, `Editor's van fund`)
    const binned = await goal(groupId, editor, `Editor's binned goal`, true)
    await goal(groupId, owner, `Owner's goal`)
    await goal(left, editor, `Former household's goal`)

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const rows: { id: string }[] = JSON.parse(files[`data.json`]).sections.finance_goals
    expect(rows.map((row) => row.id).sort()).toEqual([mine, binned].sort())
    expect(rows.find((row) => row.id === mine)).toEqual({
      id: mine,
      groupId,
      name: `Editor's van fund`,
      targetAmount: `2000000`,
      savedAmount: `150000`,
      currency: `NZD`,
      targetDate: `2027-06-30`,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
      deletedAt: null,
    })
    expect(rows.find((row) => row.id === binned)).toMatchObject({
      deletedAt: expect.stringMatching(/^\d{4}-/),
    })
    const everything = Object.values(files).join(`\n`)
    expect(everything).not.toContain(`Owner's goal`)
    expect(everything).not.toContain(`Former household's goal`)
    expect(files[`finance_goals.csv`].split(`\r\n`)[0]).toBe(
      `﻿id,groupId,name,targetAmount,savedAmount,currency,targetDate,createdAt,updatedAt,deletedAt`,
    )
  })
})

Deno.test("data export: lists the positions the person created, deleted ones included, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const broker = async (inGroup: string, userId: number) => {
      const id = uuidV7()
      await sql`
        INSERT INTO accounts (
          id, group_id, name, kind, currency, starting_balance, change_sequence, created_by_user_id
        ) VALUES (${id}, ${inGroup}, 'Broker', 8, 'USD', 0, 1, ${userId})
      `
      return id
    }
    const position = async (
      inGroup: string,
      accountId: string,
      userId: number,
      ticker: string,
      deleted = false,
    ) => {
      const id = uuidV7()
      await sql`
        INSERT INTO account_positions (id, group_id, account_id, ticker, exchange, quantity,
          currency, average_cost, change_sequence, created_by_user_id, deleted_at)
        VALUES (${id}, ${inGroup}, ${accountId}, ${ticker}, 'XNAS', 12.5, 'USD', 18950, 1,
          ${userId}, ${deleted ? new Date() : null})
      `
      return id
    }
    const account = await broker(groupId, owner)
    const mine = await position(groupId, account, editor, `MSFT`)
    const binned = await position(groupId, account, editor, `AAPL`, true)
    await position(groupId, account, owner, `OWNERS`)
    await position(left, await broker(left, owner), editor, `FORMER`)

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const rows: { id: string }[] = JSON.parse(files[`data.json`]).sections.finance_positions
    expect(rows.map((row) => row.id).sort()).toEqual([mine, binned].sort())
    expect(rows.find((row) => row.id === mine)).toEqual({
      id: mine,
      groupId,
      accountId: account,
      ticker: `MSFT`,
      exchange: `XNAS`,
      quantity: `12.50000000`,
      currency: `USD`,
      averageCost: `18950`,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
      deletedAt: null,
    })
    expect(rows.find((row) => row.id === binned)).toMatchObject({
      deletedAt: expect.stringMatching(/^\d{4}-/),
    })
    const everything = Object.values(files).join(`\n`)
    expect(everything).not.toContain(`OWNERS`)
    expect(everything).not.toContain(`FORMER`)
    expect(files[`finance_positions.csv`].split(`\r\n`)[0]).toBe(
      `﻿id,groupId,accountId,ticker,exchange,quantity,currency,averageCost,createdAt,updatedAt,deletedAt`,
    )
  })
})

Deno.test("data export: lists the payees whose category the person chose last, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const food = await category(sql, groupId, owner, `Food`)
    const elsewhere = await category(sql, left, owner, `Food`)
    const mine = uuidV7()
    await sql`
      INSERT INTO payee_memory (id, group_id, payee_key, category_id, updated_by_user_id)
      VALUES (${mine}, ${groupId}, 'coffee bar', ${food}, ${editor}),
        (${uuidV7()}, ${groupId}, 'example grocer', ${food}, ${owner}),
        (${uuidV7()}, ${left}, 'coffee bar', ${elsewhere}, ${editor})
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    expect(JSON.parse(files[`data.json`]).sections.finance_payee_memory).toEqual([{
      id: mine,
      groupId,
      payeeKey: `coffee bar`,
      categoryId: food,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
    }])
    expect(files[`finance_payee_memory.csv`].split(`\r\n`)[0]).toBe(
      `﻿id,groupId,payeeKey,categoryId,createdAt,updatedAt`,
    )
  })
})

Deno.test("data export: holds the person's bill reminder choice in each household, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { repository, groupId, editor, owner } = await team(sql)
    const deleted = (await repository.create({ id: uuidV7(), name: `Deleted household` }, editor))
      .group.id
    await sql`
      INSERT INTO bill_reminder_settings (group_id, user_id, days_before, email)
      VALUES (${groupId}, ${editor}, 3, true), (${groupId}, ${owner}, 7, false),
        (${deleted}, ${editor}, 1, true)
    `
    await sql`UPDATE groups SET deleted_at = now() WHERE id = ${deleted}`

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    expect(JSON.parse(files[`data.json`]).sections.bill_reminders).toEqual([{
      groupId,
      daysBefore: 3,
      email: true,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
    }])
    expect(files[`bill_reminders.csv`].split(`\r\n`)[0]).toBe(
      `﻿groupId,daysBefore,email,createdAt,updatedAt`,
    )
  })
})

Deno.test("data export: holds the person's budget message hour in each household they still belong to, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { repository, groupId, editor, owner } = await team(sql)
    const deleted = (await repository.create({ id: uuidV7(), name: `Deleted household` }, editor))
      .group.id
    await sql`
      INSERT INTO budget_message_settings (group_id, user_id, hour)
      VALUES (${groupId}, ${editor}, 21), (${groupId}, ${owner}, 6), (${deleted}, ${editor}, 9)
    `
    await sql`UPDATE groups SET deleted_at = now() WHERE id = ${deleted}`

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    expect(JSON.parse(files[`data.json`]).sections.budget_messages).toEqual([{
      groupId,
      hour: 21,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
    }])
    expect(files[`budget_messages.csv`].split(`\r\n`)[0]).toBe(
      `﻿groupId,hour,createdAt,updatedAt`,
    )
  })
})

Deno.test("data export: lists the statement formats the person saved last, never another member's or a former household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const profile = { date: 0, amount: 2, description: 1, datePattern: `DD.MM.YYYY` }
    const format = async (groupId: string, key: string, userId: number, sample?: string) => {
      const id = uuidV7()
      await sql`
        INSERT INTO statement_formats
          (id, group_id, header_key, profile, updated_by_user_id, learned_by_ai, masked_sample)
        VALUES (${id}, ${groupId}, ${key.repeat(64)}, ${sql.json(profile)}, ${userId},
          ${sample !== undefined}, ${sample ?? null})
      `
      return id
    }
    const mine = await format(groupId, `a`, editor, `Date;Sum\n00.00.0000;-00,00`)
    await format(groupId, `b`, owner)
    await format(left, `c`, editor)

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    expect(JSON.parse(files[`data.json`]).sections.finance_statement_formats).toEqual([{
      id: mine,
      groupId,
      headerKey: `a`.repeat(64),
      profile,
      learnedByAi: true,
      maskedSample: `Date;Sum\n00.00.0000;-00,00`,
      createdAt: expect.stringMatching(/^\d{4}-/),
      updatedAt: expect.stringMatching(/^\d{4}-/),
    }])
    const csv = files[`finance_statement_formats.csv`].split(`\r\n`)
    expect(csv[0]).toBe(
      `﻿id,groupId,headerKey,profile,learnedByAi,maskedSample,createdAt,updatedAt`,
    )
    expect(csv[1]).toContain(`"{""date"":0,`)
  })
})

Deno.test("data export: lists the files the person attached, never another person's or the stored key", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const shared = await note(sql, groupId, owner, `Owner's note`)
    const [mine, theirs] = [uuidV7(), uuidV7()]
    await sql`
      INSERT INTO note_attachments (
        id, note_id, object_key, name, content_type, size_bytes, created_by_user_id
      ) VALUES
        (${mine}, ${shared}, ${`attachments/${mine}`}, 'scan.pdf', 'application/pdf', 700, ${editor}),
        (${theirs}, ${shared}, ${`attachments/${theirs}`}, 'owner.png', 'image/png', 300, ${owner})
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))
    const rows = JSON.parse(files[`data.json`]).sections.attachments

    expect(rows).toEqual([expect.objectContaining({
      id: mine,
      kind: `note`,
      recordId: shared,
      groupId,
      name: `scan.pdf`,
      contentType: `application/pdf`,
      sizeBytes: 700,
    })])
    const text = Object.values(files).join(`\n`)
    expect(text).not.toContain(`owner.png`)
    expect(text).not.toContain(`attachments/${mine}`)
    expect(text).not.toContain(`Owner's note`)
    expect(files[`attachments.csv`].split(`\r\n`)[0]).toBe(
      `\uFEFFid,kind,recordId,groupId,name,contentType,sizeBytes,createdAt`,
    )
  })
})

Deno.test("data export: lists the imports the person started, never the file or another person's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const [mine, theirs] = [uuidV7(), uuidV7()]
    await sql`
      INSERT INTO imports (id, group_id, user_id, kind, status, file_name, file_size, file)
      VALUES
        (${mine}, ${groupId}, ${editor}, 'notes', 1, 'mine.csv', 15, ${
      new TextEncoder().encode(`file-secret-row`)
    }),
        (${theirs}, ${groupId}, ${owner}, 'notes', 1, 'owners.csv', 3, NULL)
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const { imports } = JSON.parse(files[`data.json`]).sections
    expect(imports[0]).not.toHaveProperty(`file`)
    expect(imports).toEqual([expect.objectContaining({
      id: mine,
      groupId,
      kind: `notes`,
      fileName: `mine.csv`,
      fileSize: 15,
    })])
    const text = Object.values(files).join(`\n`)
    expect(text).not.toContain(`owners.csv`)
    expect(text).not.toContain(`file-secret-row`)
  })
})

Deno.test("data export: holds the feedback the person sent and the replies, never another person's or the operator", async () => {
  await withSchema(async (sql) => {
    const { editor, owner } = await team(sql)
    const [mine, theirs] = [uuidV7(), uuidV7()]
    await sql`
      INSERT INTO feedback (id, user_id, message, rating, may_quote, page, done_at, done_by)
      VALUES
        (${mine}, ${editor}, 'Mine', 4, true, '/notes', now(), ${owner}),
        (${theirs}, ${owner}, 'Owners feedback', NULL, false, '/', NULL, NULL)
    `
    await sql`
      INSERT INTO feedback_replies (id, feedback_id, message, sent_by)
      VALUES (${uuidV7()}, ${mine}, 'Fixed.', ${owner}),
        (${uuidV7()}, ${theirs}, 'Owners reply', ${owner})
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const { feedback, feedback_replies: replies } = JSON.parse(files[`data.json`]).sections
    expect(feedback).toEqual([expect.objectContaining({
      id: mine,
      message: `Mine`,
      rating: 4,
      mayQuote: true,
      page: `/notes`,
    })])
    expect(feedback[0]).not.toHaveProperty(`doneBy`)
    expect(feedback[0].doneAt).not.toBeNull()
    expect(replies).toEqual([expect.objectContaining({ feedbackId: mine, message: `Fixed.` })])
    expect(replies[0]).not.toHaveProperty(`sentBy`)
    expect(Object.values(files).join(`\n`)).not.toMatch(/Owners (feedback|reply)/)
  })
})

Deno.test("data export: holds no secret, token, hash or key, nor another person's address", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await signInRows(sql, editor, groupId)
    const { secret, refreshSecret } = await approveOAuthClient(sql, { userId: editor, groupId })
    const hashes = { access: await sha256Hex(secret), refresh: await sha256Hex(refreshSecret) }

    const files = unzip(await buildDataExport(sql, editor, new Date()))
    const text = Object.values(files).join(`\n`)

    for (const [name, value] of Object.entries({ ...SECRETS, secret, refreshSecret, ...hashes })) {
      expect({ name, found: text.includes(value) }).toEqual({ name, found: false })
    }
    expect(text).not.toContain(`invitee@example.com`)
    const fields = DATA_EXPORT_SECTIONS.flatMap((section) => section.columns)
    expect(fields.filter((field) => /token|hash|secret|password|p256dh|^auth$|^key$/i.test(field)))
      .toEqual([])
    // Each section still held the person's row, so the check above read real data.
    const data = JSON.parse(files[`data.json`]).sections
    for (const name of [`sign_in_methods`, `sessions`, `push_devices`, `newsletters`]) {
      expect({ name, rows: data[name].length }).toEqual({ name, rows: 1 })
    }
    // The personal token, then the approval of an OAuth client.
    expect(data.api_tokens.map((row: { oauthClientId: string | null }) => row.oauthClientId))
      .toEqual([null, OAUTH_CLIENT_ID])
  })
})

Deno.test("data export: names each push device as the profile does", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    await sql`
      INSERT INTO user_push_tokens (user_id, device_id, device_name, endpoint, auth, p256dh)
      VALUES (${editor}, 'device-1', 'Safari on iPhone', 'https://push.example.invalid/1', 'a', 'k')
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))
    const data = JSON.parse(files[`data.json`]).sections

    expect(data.push_devices.map((row: { deviceName: string }) => row.deviceName))
      .toEqual([`Safari on iPhone`])
    expect(files[`push_devices.csv`].split(`\r\n`)[0])
      .toBe(`﻿deviceId,deviceName,createdAt,removedAt`)
  })
})

Deno.test("data export: lists the person's linked Telegram account and when it was linked, not as a sign-in method, and no one else's", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    await signInRows(sql, editor, groupId)
    await sql`
      INSERT INTO auth_keys (user_id, method, subject, created_at)
      VALUES (${editor}, ${TELEGRAM_METHOD}, '900000001', '2026-10-20T08:00:00Z'),
        (${owner}, ${TELEGRAM_METHOD}, '900000002', now())
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))
    const data = JSON.parse(files[`data.json`]).sections

    expect(data.telegram).toEqual([
      { telegramUserId: `900000001`, linkedAt: `2026-10-20T08:00:00.000Z` },
    ])
    expect(data.sign_in_methods.map((row: { method: string }) => row.method)).toEqual([`password`])
    expect(files[`telegram.csv`].split(`\r\n`)[0]).toBe(`﻿telegramUserId,linkedAt`)
    expect(Object.values(files).join(`\n`)).not.toContain(`900000002`)
  })
})

Deno.test("data export: holds the person's weekly digest setting, and no one else's", async () => {
  await withSchema(async (sql) => {
    const { editor, owner } = await team(sql)
    await sql`
      INSERT INTO weekly_digests (user_id, id, weekday, hour, time_zone, next_at, window_from,
        created_at, updated_at)
      VALUES
        (${editor}, ${uuidV7()}, 1, 9, 'Europe/Berlin', '2027-03-22T08:00:00Z',
          '2027-03-17T10:00:00Z', '2027-03-17T10:00:00Z', '2027-03-17T10:00:00Z'),
        (${owner}, ${uuidV7()}, 5, 18, 'Asia/Tokyo', '2027-03-19T09:00:00Z', now(), now(), now())
    `

    const data = JSON.parse(unzip(await buildDataExport(sql, editor, new Date()))[`data.json`])

    expect(data.sections.weekly_digest).toEqual([{
      weekday: 1,
      hour: 9,
      timeZone: `Europe/Berlin`,
      nextAt: `2027-03-22T08:00:00.000Z`,
      lastSentAt: null,
      createdAt: `2027-03-17T10:00:00.000Z`,
      updatedAt: `2027-03-17T10:00:00.000Z`,
    }])
  })
})

Deno.test("data export: keeps an operator's or CLI action on the person but not its address or browser", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    await sql`
      INSERT INTO auth_audits (user_id, event_type, identifier, ip, user_agent) VALUES
        (${editor}, 1, 'operator:1', '198.51.100.77', 'OperatorBrowser/1.0'),
        (${editor}, 2, 'cli:user-role', '203.0.113.88', 'CliTool/1.0'),
        (${editor}, 3, ${`own@example.com`}, '192.0.2.10', 'MyBrowser/2.0')
    `

    const files = unzip(await buildDataExport(sql, editor, new Date()))
    const text = Object.values(files).join(`\n`)

    for (
      const redacted of [`198.51.100.77`, `OperatorBrowser/1.0`, `203.0.113.88`, `CliTool/1.0`]
    ) {
      expect(text).not.toContain(redacted)
    }
    // The person's own sign-in keeps its address and browser, while operator and CLI rows stay
    // with both fields blanked.
    const activity = JSON.parse(files[`data.json`]).sections.account_activity
    expect(activity).toContainEqual(
      expect.objectContaining({ eventType: 1, ip: null, userAgent: null }),
    )
    expect(activity).toContainEqual(
      expect.objectContaining({ eventType: 2, ip: null, userAgent: null }),
    )
    expect(activity).toContainEqual(
      expect.objectContaining({ eventType: 3, ip: `192.0.2.10`, userAgent: `MyBrowser/2.0` }),
    )
  })
})

Deno.test("data export: one request a day; a second, even at the same moment, gets the first", async () => {
  await withSchema(async (sql) => {
    const { editor, viewer } = await team(sql)

    const [first, second] = await Promise.all([
      requestDataExport(sql, editor),
      requestDataExport(sql, editor),
    ])
    const made = [first, second].filter((result) => result.success)
    const refused = [first, second].filter((result) => !result.success)
    expect(made.length).toBe(1)
    expect(refused[0]).toMatchObject({ error: `TOO_SOON`, output: { id: made[0].output.id } })
    expect(made[0].output.status).toBe(DataExportStatus.Preparing)
    const jobs = await sql`
      SELECT 1 FROM outbox_events
      WHERE event_kind = ${DATA_EXPORT_BUILD_JOB} AND aggregate_id = ${made[0].output.id}
    `
    expect(jobs.length).toBe(1)

    // Another person is not held back by it.
    expect((await requestDataExport(sql, viewer)).success).toBe(true)

    // A day later the person may ask again.
    await sql`UPDATE data_exports SET requested_at = now() - interval '25 hours' WHERE user_id = ${editor}`
    expect((await requestDataExport(sql, editor)).success).toBe(true)
  })
})

Deno.test("data export: the build job stores the file once, tells the person, and queues mail and expiry", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    const { output } = await requestDataExport(sql, editor)
    const { files, stored } = memoryFiles()
    const puts: string[] = []
    const counted: ServerFiles = {
      ...files,
      put: (key, body) => (puts.push(key), files.put(key, body)),
    }
    const job = dataExportBuildJob({ sql, files: counted })
    const event = { aggregateId: output.id } as Parameters<typeof job>[0]

    await job(event)
    await job(event)

    expect(puts).toEqual([dataExportKey(output.id)])
    expect(Object.keys(unzipSync(stored.get(dataExportKey(output.id))!))).toContain(`data.json`)
    const latest = await latestDataExport(sql, editor)
    expect(latest).toMatchObject({ status: DataExportStatus.Ready })
    expect(latest!.sizeBytes).toBe(stored.get(dataExportKey(output.id))!.length)
    expect(await readyDataExportFile(sql, editor)).toEqual({
      key: dataExportKey(output.id),
      filename: expect.stringMatching(/^my-data-\d{4}-\d\d-\d\d\.zip$/),
    })
    const inbox = await sql`SELECT kind, link FROM notifications WHERE user_id = ${editor}`
    expect(inbox).toEqual([{ kind: NotificationKind.DataExportReady, link: `/profile/account` }])
    const queued = await sql<{ eventKind: string }[]>`
      SELECT event_kind FROM outbox_events WHERE aggregate_id = ${output.id} ORDER BY event_kind
    `
    expect(queued.map((row) => row.eventKind)).toEqual([
      DATA_EXPORT_BUILD_JOB,
      DATA_EXPORT_EXPIRE_JOB,
      DATA_EXPORT_MAIL_JOB,
    ])
  })
})

Deno.test("data export: the expiry job deletes the file, and no one downloads it after", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    const { output } = await requestDataExport(sql, editor)
    const { files, stored } = memoryFiles()
    const event = { aggregateId: output.id } as Parameters<ReturnType<typeof dataExportBuildJob>>[0]
    await dataExportBuildJob({ sql, files })(event)

    await dataExportExpireJob({ sql, files })(event)

    expect(stored.has(dataExportKey(output.id))).toBe(false)
    expect((await latestDataExport(sql, editor))!.status).toBe(DataExportStatus.Expired)
    expect(await readyDataExportFile(sql, editor)).toBeNull()
  })
})

Deno.test("data export: a person downloads only their own file", async () => {
  await withSchema(async (sql) => {
    const { editor, viewer } = await team(sql)
    const { output } = await requestDataExport(sql, editor)
    const { files } = memoryFiles()
    await dataExportBuildJob({ sql, files })(
      { aggregateId: output.id } as Parameters<ReturnType<typeof dataExportBuildJob>>[0],
    )

    expect(await readyDataExportFile(sql, viewer)).toBeNull()
    expect(await latestDataExport(sql, viewer)).toBeNull()
    expect((await readyDataExportFile(sql, editor))!.key).toBe(dataExportKey(output.id))
  })
})

/** The worker's build job as the registry wires it, run with the notes switch `notes`. */
async function exportThroughRegistry(sql: postgres.Sql, userId: number, notes: NotesSetup) {
  const { output } = await requestDataExport(sql, userId)
  const { files, stored } = memoryFiles()
  const job = JOBS.find((definition) => definition.kind === DATA_EXPORT_BUILD_JOB)!
  await job.handler({ sql, files, notes } as unknown as JobDeps)(
    { aggregateId: output.id } as Parameters<ReturnType<typeof dataExportBuildJob>>[0],
  )
  return unzip(stored.get(dataExportKey(output.id))!)
}

/** A note, a tag on it and a file attached to it, all the person's own. */
async function notesOf(sql: postgres.Sql, groupId: string, userId: number) {
  const noted = await note(sql, groupId, userId, `My own note`)
  const tag = uuidV7()
  await sql`
    INSERT INTO tags (id, group_id, name, change_sequence, created_by_user_id)
    VALUES (${tag}, ${groupId}, 'My own tag', 1, ${userId})
  `
  await sql`INSERT INTO note_tags (note_id, tag_id) VALUES (${noted}, ${tag})`
  const attachment = uuidV7()
  await sql`
    INSERT INTO note_attachments (
      id, note_id, object_key, name, content_type, size_bytes, created_by_user_id
    ) VALUES (${attachment}, ${noted}, ${`attachments/${attachment}`}, 'my-scan.pdf',
      'application/pdf', 700, ${userId})
  `
}

/** An entry with a receipt, both the person's own. */
async function receiptOf(sql: postgres.Sql, groupId: string, userId: number) {
  const ids = {
    groupId,
    userId,
    accountId: await account(sql, groupId, userId, `My account`),
    categoryId: await category(sql, groupId, userId, `My category`),
  }
  const receipt = uuidV7()
  await sql`
    INSERT INTO transaction_attachments (
      id, transaction_id, object_key, name, content_type, size_bytes, created_by_user_id
    ) VALUES (${receipt}, ${await entry(sql, ids, `My own lunch`)}, ${`receipts/${receipt}`},
      'my-receipt.pdf', 'application/pdf', 700, ${userId})
  `
}

Deno.test("data export: with the notes off, the build job writes the person's tags and receipts and no note or note file", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await notesOf(sql, groupId, editor)
    await receiptOf(sql, groupId, editor)

    const files = await exportThroughRegistry(sql, editor, NOTES_OFF)

    const left = [`notes`]
    const kept = DATA_EXPORT_SECTIONS.filter((section) => !left.includes(section.name))
    expect(Object.keys(files).sort()).toEqual(
      [`README.txt`, `data.json`, ...kept.map((section) => `${section.name}.csv`)].sort(),
    )
    expect(Object.keys(JSON.parse(files[`data.json`]).sections)).toEqual(
      kept.map((section) => section.name),
    )
    expect(files[`tags.csv`]).toContain(`My own tag`)
    expect(JSON.parse(files[`data.json`]).sections.attachments).toEqual([
      expect.objectContaining({ kind: `transaction`, name: `my-receipt.pdf` }),
    ])
    expect(files[`README.txt`]).toContain(`Tags are the ones you created`)
    const text = Object.values(files).join(`\n`)
    for (const word of [`My own note`, `my-scan.pdf`, `Notes and tags`]) {
      expect(text, word).not.toContain(word)
    }
  })
})

Deno.test("data export: with the notes on, the build job writes the person's notes, tags and attachments", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await team(sql)
    await notesOf(sql, groupId, editor)

    const files = await exportThroughRegistry(sql, editor, NOTES_ON)

    const text = Object.values(files).join(`\n`)
    for (const word of [`My own note`, `My own tag`, `my-scan.pdf`, `Notes and tags`]) {
      expect(text, word).toContain(word)
    }
  })
})

Deno.test("data export: leaves out an account the person created in a household they have since left", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, owner } = await team(sql)
    const left = uuidV7()
    // A household the editor has left: only the owner belongs to it now.
    await sql`
      INSERT INTO groups (id, name, owner_user_id) VALUES (${left}, 'Former household', ${owner})
    `
    const kept = await account(sql, groupId, editor, `Wallet`)
    await account(sql, left, editor, `Old wallet`)

    const files = unzip(await buildDataExport(sql, editor, new Date()))

    const accounts: { id: string }[] = JSON.parse(files[`data.json`]).sections.finance_accounts
    expect(accounts.map((row) => row.id)).toEqual([kept])
  })
})

Deno.test("data export: a retried build after a re-ask stores only the newer file (#1604)", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    const first = await requestDataExport(sql, editor)
    expect(first.success).toBe(true)
    // Simulate the first build failing for more than 24 hours so the person may ask again.
    await sql`
      UPDATE data_exports SET requested_at = now() - interval '25 hours'
      WHERE id = ${first.output.id}
    `
    const second = await requestDataExport(sql, editor)
    expect(second.success).toBe(true)

    const { files, stored } = memoryFiles()
    const job = dataExportBuildJob({ sql, files })
    // The older job retries before the newer one runs.
    await job({ aggregateId: first.output.id } as Parameters<typeof job>[0])
    await job({ aggregateId: second.output.id } as Parameters<typeof job>[0])
    // And retrying the older one again after the newer one finished still stores nothing.
    await job({ aggregateId: first.output.id } as Parameters<typeof job>[0])

    expect([...stored.keys()]).toEqual([dataExportKey(second.output.id)])
    const [firstRow] = await sql<{ readyAt: Date | null }[]>`
      SELECT ready_at FROM data_exports WHERE id = ${first.output.id}
    `
    expect(firstRow.readyAt).toBeNull()
    const inbox = await sql`SELECT kind FROM notifications WHERE user_id = ${editor}`
    expect(inbox.length).toBe(1)
    const mailJobs = await sql<{ aggregateId: string }[]>`
      SELECT aggregate_id FROM outbox_events WHERE event_kind = ${DATA_EXPORT_MAIL_JOB}
    `
    expect(mailJobs.map((row) => row.aggregateId)).toEqual([second.output.id])
  })
})

Deno.test("data export: a build superseded while uploading drops its file and marks nothing ready (#1604)", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    const first = await requestDataExport(sql, editor)
    await sql`
      UPDATE data_exports SET requested_at = now() - interval '25 hours'
      WHERE id = ${first.output.id}
    `
    const { files, stored } = memoryFiles()
    let secondId = ``
    const racingFiles: ServerFiles = {
      ...files,
      async put(key, body) {
        await files.put(key, body)
        if (!secondId) {
          const second = await requestDataExport(sql, editor)
          expect(second.success).toBe(true)
          secondId = second.output.id
        }
      },
    }
    const job = dataExportBuildJob({ sql, files: racingFiles })
    await job({ aggregateId: first.output.id } as Parameters<typeof job>[0])

    expect([...stored.keys()]).toEqual([])
    const [firstRow] = await sql<{ readyAt: Date | null }[]>`
      SELECT ready_at FROM data_exports WHERE id = ${first.output.id}
    `
    expect(firstRow.readyAt).toBeNull()

    await job({ aggregateId: secondId } as Parameters<typeof job>[0])
    expect([...stored.keys()]).toEqual([dataExportKey(secondId)])
  })
})

Deno.test("data export: deleting an account for good deletes its export ZIP right away (#1604)", async () => {
  await withSchema(async (sql) => {
    const { viewer } = await team(sql)
    const { output } = await requestDataExport(sql, viewer)
    const { files, stored } = memoryFiles()
    await dataExportBuildJob({ sql, files })(
      { aggregateId: output.id } as Parameters<ReturnType<typeof dataExportBuildJob>>[0],
    )
    expect(stored.has(dataExportKey(output.id))).toBe(true)

    const deletion = await sql.begin(async (tx) => {
      await tx`UPDATE users SET deleted_at = now() WHERE id = ${viewer}`
      return await recordAccountDeletion(tx, viewer)
    })
    await sql`
      UPDATE account_deletions SET delete_after = now() - interval '1 second'
      WHERE id = ${deletion.id}
    `
    expect(await hardDeleteAccount(sql, deletion.id)).toBe(HardDeleteOutcome.Deleted)

    const expireJobs = await sql<{ id: string }[]>`
      SELECT id FROM outbox_events
      WHERE event_kind = ${DATA_EXPORT_EXPIRE_JOB} AND aggregate_id = ${output.id}
        AND processed_at IS NULL
    `
    expect(expireJobs.length).toBe(1)

    const processor = createOutboxProcessor(
      sql,
      {
        store: createPostgresAuthStore(sql),
        sender: null,
        brand: { webAppUrl: `https://example.test` },
        log: () => {},
      },
      null,
      null,
      0,
      true,
      null,
      JOBS,
      files,
    )
    while ((await processor.drainOnce()).claimed > 0) continue
    expect(stored.has(dataExportKey(output.id))).toBe(false)
  })
})

Deno.test("data export: deleting a guest account deletes its export ZIP right away (#1604)", async () => {
  await withSchema(async (sql) => {
    const guestId = await sql.begin(async (tx) => {
      const { userId } = await createGuestIdentity(tx)
      await tx`
        INSERT INTO users (id, guest_since) VALUES (${userId}, now())
      `
      return userId
    })
    const { output } = await requestDataExport(sql, guestId)
    const { files, stored } = memoryFiles()
    await dataExportBuildJob({ sql, files })(
      { aggregateId: output.id } as Parameters<ReturnType<typeof dataExportBuildJob>>[0],
    )
    expect(stored.has(dataExportKey(output.id))).toBe(true)

    expect(await sql.begin((tx) => deleteGuest(tx, guestId))).toBe(true)

    const processor = createOutboxProcessor(
      sql,
      {
        store: createPostgresAuthStore(sql),
        sender: null,
        brand: { webAppUrl: `https://example.test` },
        log: () => {},
      },
      null,
      null,
      0,
      true,
      null,
      JOBS,
      files,
    )
    while ((await processor.drainOnce()).claimed > 0) continue
    expect(stored.has(dataExportKey(output.id))).toBe(false)
  })
})

Deno.test("data export: streams ZIP chunks incrementally and uses putStream when the store supports it (#1604)", async () => {
  await withSchema(async (sql) => {
    const { editor } = await team(sql)
    const { output } = await requestDataExport(sql, editor)
    let chunkCount = 0
    const streamedParts: Uint8Array[] = []
    const streamedBytes = await writeDataExport(
      sql,
      editor,
      new Date(`2026-10-23T10:00:00Z`),
      (chunk) => {
        chunkCount++
        streamedParts.push(chunk.slice())
      },
    )
    expect(chunkCount).toBeGreaterThan(1)
    const joined = new Uint8Array(streamedBytes)
    let offset = 0
    for (const part of streamedParts) {
      joined.set(part, offset)
      offset += part.length
    }
    expect(Object.keys(unzip(joined))).toContain(`data.json`)

    let putCalled = false
    let putStreamCalled = false
    const stored = new Map<string, Uint8Array>()
    const streamingFiles: ServerFiles = {
      put: () => {
        putCalled = true
        return Promise.resolve()
      },
      async putStream(key, write) {
        putStreamCalled = true
        const chunks: Uint8Array[] = []
        let total = 0
        await write((chunk) => {
          chunks.push(chunk.slice())
          total += chunk.length
          return Promise.resolve()
        })
        const out = new Uint8Array(total)
        let pos = 0
        for (const chunk of chunks) {
          out.set(chunk, pos)
          pos += chunk.length
        }
        stored.set(key, out)
        return total
      },
      read: (key) => Promise.resolve(stored.get(key) ?? null),
      delete: (key) => (stored.delete(key), Promise.resolve()),
      readRange: () => Promise.resolve(null),
      deleteOlderThan: () => Promise.resolve(0),
    }
    await dataExportBuildJob({ sql, files: streamingFiles })(
      { aggregateId: output.id } as Parameters<ReturnType<typeof dataExportBuildJob>>[0],
    )

    expect(putStreamCalled).toBe(true)
    expect(putCalled).toBe(false)
    const latest = await latestDataExport(sql, editor)
    expect(latest).toMatchObject({ status: DataExportStatus.Ready })
    expect(latest!.sizeBytes).toBe(stored.get(dataExportKey(output.id))!.length)
    expect(Object.keys(unzip(stored.get(dataExportKey(output.id))!))).toContain(`data.json`)
  })
})

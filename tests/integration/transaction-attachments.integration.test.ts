/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { purgeDeletedTransactions } from "@server/transactions/purge-deleted-transactions.ts"
import type postgres from "postgres"
import type { Entitlements } from "@domain/billing"
import { ATTACHMENT_UPLOAD_BUDGET } from "@domain/attachments"
import { attachmentKinds } from "@server/attachments/registry.ts"
import { PostgresAttachmentRepository } from "@server/attachments/postgres-attachment-repository.ts"
import { FileRefusal, type FileStore } from "@server/files/files.ts"
import { PostgresNoteRepository } from "@server/notes/postgres-note-repository.ts"
import { NOTES_OFF, NOTES_ON } from "@server/notes/setup.ts"
import {
  type AttachmentHandlerDependencies,
  createAttachmentCancelHandler,
  createAttachmentConfirmHandler,
  createAttachmentDownloadHandler,
  createAttachmentListHandler,
  createAttachmentOperations,
  createAttachmentRemoveHandler,
  createAttachmentSignHandler,
} from "../../apps/api/features/attachments/attachments.ts"
import { TEST_PLANS } from "../../libs/domain/billing/test-plans.ts"
import { team, withSchema } from "./group-team.ts"

Deno.test("trash and restore keep receipts, removal and purge queue only deleted files", async () => {
  await withSchema(async (sql) => {
    const [table] = await sql`SELECT to_regclass('transaction_attachments') AS name`
    expect(table.name).toBe("transaction_attachments")

    const { groupId, owner } = await team(sql)
    const account = uuidV7()
    const category = uuidV7()
    const id = uuidV7()
    const other = uuidV7()
    await sql`
      INSERT INTO accounts (id, group_id, name, kind, currency, change_sequence)
      VALUES (${account}, ${groupId}, 'Main', 1, 'USD', 1)
    `
    await sql`
      INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
      VALUES (${category}, ${groupId}, 'Food', 1, 'utensils', '#c2410c', 1)
    `
    await sql`
      INSERT INTO transactions (id, group_id, account_id, category_id, kind, account_amount,
        amount, currency, date, change_sequence)
      VALUES
        (${id}, ${groupId}, ${account}, ${category}, 1, -100, -100, 'USD', '2026-11-05', 1),
        (${other}, ${groupId}, ${account}, ${category}, 1, -200, -200, 'USD', '2026-11-06', 2)
    `
    for (const key of ["a", "b", "c", "d"]) {
      await sql`
        INSERT INTO transaction_attachments (id, transaction_id, object_key, name, content_type,
          size_bytes)
        VALUES (uuidv7(), ${key === "d" ? other : id}, ${key}, 'bill.jpg', 'image/jpeg', 100)
      `
    }
    const receipts = async (entry: string) =>
      (await sql`
        SELECT object_key FROM transaction_attachments
        WHERE transaction_id = ${entry} ORDER BY object_key
      `).map((row) => row.objectKey)
    const queued = async () =>
      (await sql`SELECT object_key FROM file_deletions ORDER BY object_key`)
        .map((row) => row.objectKey)

    const transactions = new PostgresTransactionRepository(sql)
    await transactions.delete({ groupId, id, expectedVersion: 1 }, owner)
    expect(await receipts(id)).toEqual(["a", "b", "c"])
    expect(await queued()).toEqual([])
    const restored = await transactions.restore({
      groupId,
      id,
      allowance: null,
      accountAllowance: null,
    }, owner)
    expect(await receipts(id)).toEqual(["a", "b", "c"])
    expect(await queued()).toEqual([])

    await expect(sql.begin(async (tx) => {
      await tx`DELETE FROM transaction_attachments WHERE object_key = 'a'`
      throw new Error("roll back removal")
    })).rejects.toThrow("roll back removal")
    expect(await receipts(id)).toEqual(["a", "b", "c"])
    expect(await queued()).toEqual([])

    await sql`DELETE FROM transaction_attachments WHERE object_key = 'a'`
    expect(await receipts(id)).toEqual(["b", "c"])
    expect(await queued()).toEqual(["a"])
    await transactions.delete({ groupId, id, expectedVersion: restored.version }, owner)
    await sql`INSERT INTO file_deletions (object_key) VALUES ('b')`
    expect(await purgeDeletedTransactions(sql, new Date("2100-01-01"))).toEqual({ removed: 1 })
    expect(await receipts(id)).toEqual([])
    expect(await receipts(other)).toEqual(["d"])
    expect(await queued()).toEqual(["a", "b", "c"])
  })
})

/** A store that keeps what the handlers ask of it; `refusal` is what the bytes' check answers. */
function fakeFiles() {
  const deleted: string[] = []
  const store = { refusal: null as FileRefusal | null }
  const files = {
    bucket: `files`,
    signUpload: (rule: { maxBytes: number }, file: { contentType: string; size: number }) =>
      Promise.resolve(
        file.size > rule.maxBytes ? { success: false, error: FileRefusal.Size } : {
          success: true,
          output: {
            url: `https://files.example.test/put`,
            headers: { "content-type": file.contentType },
            stagingKey: `uploads/tmp/${uuidV7()}`,
          },
        },
      ),
    confirmUpload: (_staging: string, _key: string, signed: unknown) =>
      Promise.resolve(
        store.refusal === null
          ? { success: true, output: signed }
          : { success: false, error: store.refusal },
      ),
    signDownload: (key: string) => Promise.resolve(`https://files.example.test/get/${key}`),
    delete: (key: string) => {
      deleted.push(key)
      return Promise.resolve()
    },
  } as unknown as FileStore
  return { files, deleted, store }
}

/**
 * A household with one entry, and the registered kinds' operations over the real repositories and
 * handlers, with the notes off unless `notes` says otherwise.
 */
async function household(
  sql: postgres.Sql,
  options: {
    notes?: typeof NOTES_ON
    limits?: Partial<Entitlements["limits"]>
    memo?: string
  } = {},
) {
  const members = await team(sql)
  const { groupId, owner, repository } = members
  const account = uuidV7()
  const category = uuidV7()
  const entry = uuidV7()
  await sql`
    INSERT INTO accounts (id, group_id, name, kind, currency, change_sequence)
    VALUES (${account}, ${groupId}, 'Main', 1, 'USD', 1)
  `
  await sql`
    INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
    VALUES (${category}, ${groupId}, 'Food', 1, 'utensils', '#c2410c', 1)
  `
  await sql`
    INSERT INTO transactions (id, group_id, account_id, category_id, kind, account_amount,
      amount, currency, date, memo, change_sequence)
    VALUES (${entry}, ${groupId}, ${account}, ${category}, 1, -100, -100, 'USD', '2026-11-05',
      ${options.memo ?? `Supermarket`}, 1)
  `
  const store = fakeFiles()
  const kinds = attachmentKinds(options.notes ?? NOTES_OFF)
  const free = TEST_PLANS[0]
  const dependencies: AttachmentHandlerDependencies = {
    kinds,
    attachments: (name) =>
      new PostgresAttachmentRepository(sql, kinds.find((kind) => kind.name === name)!, kinds),
    files: store.files,
    groups: {
      roleOf: async (id, userId) => (await repository.getForMember(id, userId))?.role ?? null,
    },
    plans: {
      of: () =>
        Promise.resolve({
          limits: {
            ...free.entitlements.limits,
            maxAttachments: null,
            storageBytes: 100 * 1024 * 1024,
            ...options.limits,
          },
          rules: free.attachments,
        }),
    },
    budget: ATTACHMENT_UPLOAD_BUDGET,
  }
  const operations = createAttachmentOperations(kinds, {
    sign: createAttachmentSignHandler(dependencies) as never,
    confirm: createAttachmentConfirmHandler(dependencies) as never,
    cancel: createAttachmentCancelHandler(dependencies) as never,
    remove: createAttachmentRemoveHandler(dependencies) as never,
    list: createAttachmentListHandler(dependencies) as never,
    download: createAttachmentDownloadHandler(dependencies) as never,
  })
  const call = <T>(name: string, userId: number, payload: Record<string, unknown>) =>
    Promise.resolve().then(() =>
      operations[name].handle({
        actor: { userId },
        payload: { groupId, ...payload },
      } as never) as Promise<T>
    )
  const sign = (
    userId: number,
    file: Record<string, unknown> = {},
  ) =>
    call<{ id: string }>(`receipt.sign`, userId, {
      transactionId: entry,
      name: `receipt.pdf`,
      contentType: `application/pdf`,
      size: 100,
      ...file,
    })
  const confirm = (userId: number, id: string) =>
    call<{ attachment: { id: string } }>(`receipt.confirm`, userId, { id })
  const attach = async (userId: number, file: Record<string, unknown> = {}) =>
    (await confirm(userId, (await sign(userId, file)).id)).attachment
  const list = async (userId: number, payload: Record<string, unknown> = {}) =>
    (await call<{ attachments: { id: string }[] }>(`receipt.list`, userId, {
      transactionId: entry,
      ...payload,
    })).attachments.map((file) => file.id)
  const rows = async () =>
    (await sql`SELECT id FROM transaction_attachments WHERE transaction_id = ${entry}`).length
  return { ...members, ...store, entry, operations, call, sign, confirm, attach, list, rows }
}

Deno.test("receipts through the registered kind, with the notes off", async (t) => {
  await withSchema(async (sql) => {
    await t.step("an editor adds, lists, opens and removes each receipt type", async () => {
      const { editor, attach, list, call, rows, deleted } = await household(sql)
      const added: string[] = []
      for (const contentType of [`image/jpeg`, `image/png`, `image/webp`, `application/pdf`]) {
        added.push((await attach(editor, { contentType })).id)
      }
      expect(await list(editor)).toEqual(added)
      expect(await call(`receipt.download`, editor, { id: added[0] })).toEqual({
        url: `https://files.example.test/get/attachments/${added[0]}`,
      })
      await call(`receipt.remove`, editor, { id: added[0] })
      expect(await rows()).toBe(3)
      expect(deleted).toEqual([`attachments/${added[0]}`])
    })

    await t.step("activity keeps the name and the memo, empty or cut to 100", async () => {
      for (const memo of [``, `m`.repeat(150)]) {
        const { editor, attach, call, entry } = await household(sql, { memo })
        const file = await attach(editor)
        await call(`receipt.remove`, editor, { id: file.id })
        const events = await sql`
          SELECT event_kind, entity_type, details FROM audit_events
          WHERE entity_id = ${entry} ORDER BY id
        `
        const details = { name: `receipt.pdf`, title: memo.slice(0, 100) }
        expect([...events]).toEqual([
          { eventKind: `transaction.attachment.added`, entityType: `transaction`, details },
          { eventKind: `transaction.attachment.removed`, entityType: `transaction`, details },
        ])
      }
    })

    await t.step("a viewer lists and opens, and cannot add or remove", async () => {
      const { editor, viewer, attach, sign, confirm, list, call } = await household(sql)
      const file = await attach(editor)
      const waiting = await sign(editor)
      expect(await list(viewer)).toEqual([file.id])
      expect(await call(`receipt.download`, viewer, { id: file.id })).toHaveProperty(`url`)
      const refusal = { code: `ROLE_INSUFFICIENT` }
      await expect(sign(viewer)).rejects.toMatchObject(refusal)
      await expect(confirm(viewer, waiting.id)).rejects.toMatchObject(refusal)
      await expect(call(`receipt.remove`, viewer, { id: file.id })).rejects.toMatchObject(refusal)
      // A viewer's cancel leaves another person's upload waiting.
      await call(`receipt.cancel`, viewer, { id: waiting.id })
      await confirm(editor, waiting.id)
    })

    await t.step(
      "another household's member reaches neither the household nor the entry",
      async () => {
        const theirs = await household(sql)
        const file = await theirs.attach(theirs.editor)
        const own = await household(sql)
        const named = { groupId: theirs.groupId, transactionId: theirs.entry }
        const noGroup = { code: `GROUP_NOT_FOUND` }
        await expect(own.sign(own.stranger, named)).rejects.toMatchObject(noGroup)
        await expect(own.list(own.stranger, named)).rejects.toMatchObject(noGroup)
        await expect(
          own.call(`receipt.download`, own.stranger, { groupId: theirs.groupId, id: file.id }),
        ).rejects.toMatchObject(noGroup)
        const noEntry = { code: `TRANSACTION_NOT_FOUND` }
        const borrowed = { transactionId: theirs.entry }
        await expect(own.sign(own.editor, borrowed)).rejects.toMatchObject(noEntry)
        await expect(own.list(own.editor, borrowed)).rejects.toMatchObject(noEntry)
        const noFile = { code: `ATTACHMENT_NOT_FOUND` }
        await expect(own.call(`receipt.download`, own.editor, { id: file.id })).rejects
          .toMatchObject(noFile)
        await expect(own.call(`receipt.remove`, own.editor, { id: file.id })).rejects
          .toMatchObject(noFile)
        expect(await theirs.list(theirs.editor)).toEqual([file.id])
      },
    )

    await t.step("a deleted entry takes and shows no receipt, and keeps what it had", async () => {
      const { groupId, owner, editor, entry, attach, sign, confirm, list, call, rows, deleted } =
        await household(sql)
      const file = await attach(editor)
      const late = await sign(editor)
      await new PostgresTransactionRepository(sql).delete(
        { groupId, id: entry, expectedVersion: 1 },
        owner,
      )
      const gone = { code: `TRANSACTION_NOT_FOUND` }
      await expect(sign(editor)).rejects.toMatchObject(gone)
      await expect(confirm(editor, late.id)).rejects.toMatchObject(gone)
      await expect(list(editor)).rejects.toMatchObject(gone)
      const noFile = { code: `ATTACHMENT_NOT_FOUND` }
      await expect(call(`receipt.download`, editor, { id: file.id })).rejects.toMatchObject(noFile)
      await expect(call(`receipt.remove`, editor, { id: file.id })).rejects.toMatchObject(noFile)
      expect(await rows()).toBe(1)
      // The late upload's bytes are dropped; the kept receipt's are not.
      expect(deleted).toEqual([`attachments/${late.id}`])
    })

    await t.step("a second confirm and a refused upload leave no extra receipt", async () => {
      const { editor, sign, confirm, rows, store, deleted } = await household(sql)
      const first = await sign(editor)
      await confirm(editor, first.id)
      await expect(confirm(editor, first.id)).rejects.toMatchObject({ code: `UPLOAD_NOT_FOUND` })
      for (
        const [refusal, code] of [
          [FileRefusal.Content, `FILE_CONTENT`],
          [FileRefusal.Missing, `FILE_MISSING`],
        ] as const
      ) {
        const upload = await sign(editor)
        store.refusal = refusal
        await expect(confirm(editor, upload.id)).rejects.toMatchObject({ code })
      }
      await expect(sign(editor, { size: TEST_PLANS[0].attachments.maxFileBytes + 1 })).rejects
        .toMatchObject({ code: `FILE_TOO_LARGE` })
      expect(await rows()).toBe(1)
      expect(deleted).toEqual([])
    })

    await t.step("the free plan, the record's cap and full storage refuse a receipt", async () => {
      const free = await household(sql, { limits: { maxAttachments: 0, storageBytes: 0 } })
      await expect(free.sign(free.editor)).rejects.toMatchObject({
        code: `PLAN_LIMIT_REACHED`,
        limit: 0,
      })
      const full = await household(sql, { limits: { storageBytes: 150 } })
      const late = await full.sign(full.editor)
      await full.attach(full.editor)
      const refusal = { code: `PLAN_LIMIT_REACHED`, entitlement: `storageBytes` }
      await expect(full.sign(full.editor)).rejects.toMatchObject(refusal)
      await expect(full.confirm(full.editor, late.id)).rejects.toMatchObject(refusal)
      const ten = await household(sql)
      for (let file = 0; file < 10; file++) await ten.attach(ten.editor)
      await expect(ten.sign(ten.editor)).rejects.toMatchObject({ code: `RECORD_FULL`, limit: 10 })
    })

    await t.step(
      "notes and receipts count against one cap, and neither confirms the other",
      async () => {
        const { editor, groupId, sign, confirm, attach, call } = await household(sql, {
          notes: NOTES_ON,
          limits: { maxAttachments: 2 },
        })
        const note = (await new PostgresNoteRepository(sql).create(
          { groupId, id: uuidV7(), title: `Trip`, body: `` },
          editor,
          null,
        )).note
        const file = { name: `scan.pdf`, contentType: `application/pdf`, size: 100 }
        const onNote = await call<{ id: string }>(`attachment.sign`, editor, {
          noteId: note.id,
          ...file,
        })
        const receipt = await sign(editor)
        const wrongKind = { code: `UPLOAD_NOT_FOUND` }
        await expect(call(`attachment.confirm`, editor, { id: receipt.id })).rejects
          .toMatchObject(wrongKind)
        await expect(confirm(editor, onNote.id)).rejects.toMatchObject(wrongKind)
        await call(`attachment.confirm`, editor, { id: onNote.id })
        await confirm(editor, receipt.id)
        await expect(attach(editor)).rejects.toMatchObject({
          code: `PLAN_LIMIT_REACHED`,
          entitlement: `maxAttachments`,
          limit: 2,
        })
      },
    )

    await t.step("a deleted household refuses its receipts", async () => {
      const { groupId, editor, attach, sign, list, call } = await household(sql)
      const file = await attach(editor)
      await sql`UPDATE groups SET deleted_at = now() WHERE id = ${groupId}`
      const noGroup = { code: `GROUP_NOT_FOUND` }
      await expect(sign(editor)).rejects.toMatchObject(noGroup)
      await expect(list(editor)).rejects.toMatchObject(noGroup)
      await expect(call(`receipt.download`, editor, { id: file.id })).rejects
        .toMatchObject(noGroup)
    })

    await t.step("an entry deleted for good queues its receipts' files", async () => {
      await sql`DELETE FROM file_deletions`
      const { groupId, owner, editor, entry, attach, rows } = await household(sql)
      const file = await attach(editor)
      await new PostgresTransactionRepository(sql).delete(
        { groupId, id: entry, expectedVersion: 1 },
        owner,
      )
      await purgeDeletedTransactions(sql, new Date(`2100-01-01`))
      expect(await rows()).toBe(0)
      expect([...await sql`SELECT object_key FROM file_deletions`]).toContainEqual({
        objectKey: `attachments/${file.id}`,
      })
    })
  })
})

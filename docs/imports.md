# Imports

A person brings records into a group from a file: notes from a CSV today, bank transactions in a
product tomorrow. They upload the file, a job reads it, they match its columns to the record's
fields and check every row, then save. The valid rows are saved as one batch, and one undo removes
the whole batch.

The flow is the same for every kind of file. A kind says only which files it takes, the fields a
row maps to, and how a row is read, checked, written and removed. A product adds a kind without
touching the flow's files.

## The screens

The SPA's two pages name no kind, so a product's kind reuses them:

- `/imports/new?kind=notes` picks the file, refusing a wrong type or a file past the kind's size
  before the upload, and lists the person's recent imports of that kind in the selected group.
- `/imports/:importId` follows the import through its steps. While it is ready, the person matches
  columns to fields, unless the kind sets the columns itself (`moneyDetails` below); every change
  checks all the rows again 400 ms later. One check runs at a time: a change while one runs waits
  for its answer, drops it and checks again with the latest mapping. For a `moneyDetails` kind,
  "Rows with a problem" lists every refused row once, under the rows a save can write: the first 100
  by line, then "and N more"; the count above, "N of M rows can be imported.", links there. Any
  other kind lists the refused rows past the preview under "Further down the file". A kind with a
  `line` field gives the line of the person's own file; else rows are counted as a spreadsheet
  counts them (the header is line 1). When a new version of Pursekin no longer reads the stored file
  with the match it has, the check answers 400 though every required field is matched: the page then
  offers "Choose another file" and "Cancel import" in place of the rows. The save button names the
  count of rows a save writes. A ready import, and one that asks the person for something, offers
  "Cancel import" behind a confirmation: it deletes the import with its file and returns to the
  kind's picker. A saved import offers the kind's list and an undo behind a confirmation. After a
  reload the page shows the mapping, choices and kept rows of the last save asked for, from the
  import's `preview`.

What both pages say when the group's plan has no room is under "Plan limits" below.

A kind's `ImportKindView` may add three parts. The notes kind adds none, yet its server review
shows the "Check the rows" section below, with no choice fields:

- **`options`** draws the kind's own form above the picker, such as the account a statement
  belongs to: `initial`, `render({ value, onChange, disabled })` and `ready(value)`. A file chosen
  before `ready` holds is not uploaded: the picker shows "Fill in the fields above first." and
  focus moves to the form's first control. Once it holds, the upload sends the value as `options`.
  A link from `IMPORT_PATHS.new(kind, { accountId })` opens the picker with those values filled
  in: each key of `initial` the link names takes the link's text, and other keys are ignored
  (`withLinkedOptions`). An option cannot be named `kind`. The link only fills the form; the
  upload's `readOptions` still checks every value.
- **`moneyDetails`** is for a kind of money rows whose read already knows the columns: the app
  history and the bank statement. It leaves out the column matcher and its preview, and draws the
  review as one list (`libs/ui/imports/import-money-rows.tsx`): line, date, amount, category,
  payee, account, and a status when a row has one. On a phone or a tablet each row is a card of the
  same cells. The key names the fields shown muted under the payee. A field no row of the file has a
  value in gets no column: the check names the fields with one in `filled`, over the whole file. So
  a person cannot leave out a column of such a file, only a row.
- **`review`** draws the choice fields. When a check answers `reviews`, a "Check the rows" section
  under the mapper says how many rows a save writes and skips, filters them (All, To import,
  Skipped, by the review's skip) and lists them 50 at a time; "Show 50 more" moves focus to the
  first row it adds. Each row shows its line, its mapped values, and "Will be imported" or the
  review's reason (a money list names only the reason). An overridable skip has an "Import
  anyway" checkbox that adds the row to `keep`. Each row the save writes gets `review.choice(field,
  { row, value, suggestion, onChange, disabled, id, label })` per choice field, or the suggestion as
  text without one; a cell with neither, a skipped row's choice cell and an empty value say "Empty".
  A mapped column shows `review.cell(field, { row, text })` in place of the file's text when the
  kind gives one, such as the name of the account a row matched. The column mapper offers no choice
  field, since a choice is set per row here, not read from a column. The store sends only the
  choices that differ from the suggestion, with `keep`, and forgets both when another import opens.
  The save button counts the valid rows less the skipped ones plus the kept ones. Below `sm`
  (below `lg` for a `moneyDetails` kind) each row is a card with its controls at full width. While
  the review shows, the page takes `AppFrame`'s wide column, and the table scrolls sideways when its
  columns still do not fit. From `sm`, a column whose shown values are short and have no space, such
  as a date, stays on one line, and a choice control is at most 12 rem wide.

The notes menu's "Import notes…" and the palette's "Import notes" open the picker, for an editor
or above with the notes on. The app history kind's ways in are in "The app history kind" below.
The screens are `libs/ui/imports/import-screen.tsx`, their words per
kind are `libs/ui/imports/import-kinds.ts`, and the state is `apps/spa/src/state/imports.ts`.

The admin app's Imports module (`/imports`) lists every group's imports by status: the group, the
kind, the uploader's id, the counts, how long the read and the save took, and why one failed or
which plan limit refused its save. It never shows the file, its name, its cells, or the options and
choices a person gave.

## The steps

| Status       | What happened                                                                   |
| ------------ | ------------------------------------------------------------------------------- |
| `READING`    | Uploaded. The read job has not finished.                                        |
| `READY`      | Read: the header, the first 20 rows, the row count and a guessed mapping. Also after a save the plan refused: `refusal` says which limit. |
| `NEEDS_INPUT` | The kind's read asked the person for something. `input` says what; the file stays. |
| `FAILED`     | The file could not be read, or a save was refused for a reason other than the plan. `failure` says why. |
| `COMMITTING` | The person saved it. The commit job is writing the records.                     |
| `COMMITTED`  | The records are written, as one batch. Rows left out are counted.               |
| `UNDONE`     | The batch was removed the way its kind removes records (notes go to the trash). |

The file's bytes are kept in `imports.file` only while they are needed. They are dropped, with the
preview's first 20 rows (`imports.sample`), when the import is saved or fails. Nightly cleanup
deletes unsaved imports and their files more than a day after upload, including those waiting in
`NEEDS_INPUT`. Once a save is accepted, cleanup counts that day from the save request instead, so an
import the plan refused stays a day from its last save. `keptUntil` in the API's answer is that
time, or `null` for an import with no file left. A `READY` or `NEEDS_INPUT` import the person
cancels is deleted at once, with its file; no job waits on either status, so none is left behind.
Saved and undone imports stay until their group or their uploader goes.

## The API

Under `/api/groups/:groupId/imports`, over HTTP only, because a file is an upload:

| Request                                              | Answer                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| `POST /?kind=notes&name=notes.csv&options=…`, file   | 201 with the import. The body is the file, at most 5 MiB.      |
| `GET /`                                              | The person's own imports in the group, newest first, up to 50. |
| `GET /:importId`                                     | One import, with its preview.                                  |
| `POST /:importId/check`, `{ mapping }`               | Every refused row (up to 100, 10 errors each). Saves nothing. 429 `IMPORT_BUSY` while another check of the import runs. |
| `POST /:importId/commit`, `{ mapping, choices?, keep? }` | 202 with the import, without its preview. The commit job saves it. 429 `IMPORT_BUSY` while another save of the import reads it. |
| `POST /:importId/options`, `{ options }`             | 202 with the import, reading again. Only from `NEEDS_INPUT`.   |
| `POST /:importId/undo`                               | The import, undone, in the same request, without its preview.  |
| `DELETE /:importId`                                  | 204. Cancels a `READY` or `NEEDS_INPUT` import: deletes it and its file. |

A mapping is the field's key to the zero-based column: `{ "title": 0, "body": 1 }`. A field the
kind lacks, a column past the file and an unmapped required field are refused with 400 before
anything is queued. `options`, `choices` and `keep` are optional, and a check of a kind with a
review also answers `reviews`: see "Options, review and choices" below.

A check and a save of a read import read the stored file and hold all its rows in memory, so the
API caps those reads (`readLimit` in `apps/api/features/imports/handlers.ts`): one check and one
save read per import at a time, and at most `IMPORT_READS_MAX` (4) file reads per API process. A
request past either cap is refused at once with 429 `IMPORT_BUSY` and `Retry-After: 1`, before the
file is read. A check and a save of the same import may run together.

An upload asks whether the person may add the kind's records to the group, then whether the group's
plan has room for one more, before it reads the file, so a refusal costs no memory. The API then
takes one upload at a time from a person and four per API process, counted together with a group's
file and the admin panel's blog images and catalog photos (`apps/api/middlewares/open-uploads.ts`).
One more is refused at once with 429 `rate_limited` and `Retry-After: 1`. A file has three minutes
to arrive; its place is free again when the request ends, however it ends.

A group may hold at most `IMPORT_PENDING_MAX` (5) imports that still keep their file, and
`IMPORT_PENDING_BYTES_MAX` (20 MiB) of those files. An upload past either is refused with 409
`UPLOADS_PENDING` before its file is stored; saving, failing or cancelling an import frees its room.

Every step records a change on the group's change log (`import.created`, `import.read`,
`import.needs-input`, `import.rereading`, `import.failed`, `import.committing`,
`import.refused`, `import.committed`, `import.undone`, `import.cancelled`). Each member's socket
gets the hint; the import's screen then reads the import again with `GET /:importId`. Imports are
not part of the changes pull, because it would show them to every member.

Errors keep the API's one shape (`docs/api-errors.md`) and reuse reasons the apps already have
words for: `GROUP_NOT_FOUND` and `ITEM_NOT_FOUND` (404), `INVALID_REQUEST` (400, also an unknown
kind), `IMPORT_REFUSED` (422, a file that cannot be read), `FILE_TOO_LARGE` (413),
`VERSION_CONFLICT` (409, a step the import's status does not allow), `UPLOADS_PENDING` (409, the
group's cap on waiting imports), `ROLE_INSUFFICIENT` (403) and `PLAN_LIMIT_REACHED` (402, an upload
to a group whose plan has no room).
The one reason of their own is `IMPORT_BUSY` (429, a check or save past the read cap above). The
message names the exact problem.

## Who may do what

- **Upload, check, save and undo**: a member whose role may create the kind's records. For notes,
  an editor or above. Answering what a read asked for (`/options`) and cancelling follow the same
  rule as a save: the uploader, or an admin whose role may create the kind's records.
- **See an import**: the person who started it, and the group's admins and owner. Anyone else, a
  member of another group included, gets the API's usual not-found answer.
- Every write checks the role again inside its own transaction, on the locked group. The commit
  job checks the uploader's role when it runs, so a person removed after the upload saves nothing.
- A guest account cannot upload (`docs/guests.md`). API tokens cannot import.

## A save is whole or nothing

The commit job reads the stored file again, checks every row under the saved mapping and writes
every valid row in one transaction. It also writes the batch to `import_records` and drops the file.
If the group's plan has no room, nothing is written and the import goes back to `READY` with its
file, mapping, choices and kept rows ("Plan limits" below). If the uploader lost their role or the
kind refuses the rows, nothing is written and the import is marked `FAILED` with the reason in
words. Any other fault rolls the transaction back and the job is tried again. Both jobs run only on
an import in the step they finish, so a rerun writes nothing twice.

Undo runs in the request, in one transaction. It hands the batch's ids to the kind's `undo`, which
removes them through the aggregate's own delete. An id already gone is skipped.

## Plan limits

A kind names the plan limits its records count against in `planLimits`, on its `ImportKindLimits`
(`docs/billing-plans.md`), and when each is checked:

```ts
planLimits: { maxNotes: "upload" } // the notes kind
planLimits: { maxOrders: "upload", maxCustomers: "save" } // a product's kind with two limits
```

- **`upload`**: every saved row adds a record of this limit, so a group with no room for one more is
  refused before the file is read. The upload's own transaction asks again.
- **`save`**: a row may add such a record or reuse one, so only the save can tell.

Pursekin's kinds: a bank statement asks for `maxTransactions` at the upload. An app history asks for
`maxTransactions` at the upload, and for `maxAccounts` and `maxCategories` at the save, since a row
may use an account or a category the household has already. Positions have no plan limit.

A kind without `planLimits` is never refused for the plan at the upload. The kind's `commit` still
checks every limit itself, from `context.allowances`: `planLimits` is what the screens and the
upload ask, never the guard of the save. Each limit named needs a count in `LIMIT_USAGE`
(`libs/server/billing/limit-usage.ts`); without one the API and the worker refuse to start. With
billing off nothing is checked and no notice shows.

**Before the upload.** `/imports/new` shows the plan's notice in place of the options and the
picker. The page asks the group's billing, which counts notes and members; a limit it has no count
for is noticed there only when the plan's cap is 0. The upload's 402 brings the same notice in every
other case. The notice leaves by itself once the plan or the count changes.

**At the save.** When `commit` throws a `PlanError`, the job rolls the rows back, stores the refusal
in `imports.refusal` and returns the import to `READY`. Everything the person did stays on the
server: the file, the mapping, the choices and the kept rows. The import answers
`refusal: { code, entitlement, limit, tooMany, cleared }`:

- `tooMany`: the group had room, but less than the file's rows need.
- `cleared`: the plan has room now, so the notice leaves. After `tooMany` only a larger cap clears
  it, since the server does not count the rows again.

The save button stays enabled under the notice: a press is a new save that sends the latest choices
and drops the stored refusal. Nothing is saved by itself after a payment. The Billing tab shows the
person "Your import is waiting", with a link, for their newest import whose refusal is cleared. The
import still counts towards the group's cap on waiting imports ("The API" above).

## Options, review and choices

Three optional parts of a kind, for files that land in one parent record or repeat what the group
has already, such as a bank statement: it belongs to one account, and a second import of it must
not save its rows twice. The notes kind uses options and review ("The notes kind" below).

- **Options at the upload.** `options` is a JSON object of text, at most 2048 bytes and 20 keys,
  each key a field key such as `accountId`. A kind with `readOptions` reads them inside the
  upload's transaction, after the role check, and its answer is stored in `imports.options` and
  returned as the import's `options`. It refuses with an `ImportError`; a record of another group
  is `ITEM_NOT_FOUND`, so a stranger's ids read as missing. It is called with `{}` when the upload
  has no options, so a kind may require them. A kind without `readOptions` refuses any options
  with `INVALID_REQUEST` before anything is written. Every later step gets the stored value:
  `check` as its third argument, `review`, `commit` and `undo` on their context.
- **A review with the database.** A kind with `review(tx, values, context)` answers, for every
  checked value in order, `{ skip, suggestions, overridable? }`: why a save leaves the row out
  (such as "Saved before") or `null`, values for its choice fields, such as a category guessed from
  the payee, and whether the person may save a skipped row anyway (`false` by default). A reason,
  like each error of a refused row, is a code with its values (`libs/domain/imports/reasons.ts`),
  which the page says in the person's language (`libs/ui/imports/import-reasons.ts`) and shows as
  "Skipped" when it does not know the code. A check runs it in a read-only transaction and answers
  `reviews`: `{ row, cells, skip, suggestions, overridable }` for each of the first 5,000 valid
  rows, in file order. The cells come from the person's own file and are shown only to those who may
  see the import. The commit job runs the review again in its own transaction, under the group's
  lock, and leaves out the skipped rows, counted in `skippedCount` (`null` for a kind without a
  review). So a second save of the same file saves nothing, even when both previews came before
  either save. A review that answers a different number of rows than it was given is a fault in the
  kind and throws.
- **Choices at the save.** A field marked `choice: true` may be set per row: `choices` maps a row
  number (1 is the first row, as a string) to `{ field: value }`, at most 20 fields of at most 200
  characters per row. A choice field need not be mapped to a column; a required field cannot be
  one. A field that is not a choice, a row number below 1 and a row past the file are refused with
  400 before anything is queued. The choices are stored in `imports.choices` for the commit job,
  which hands `commit` one entry per value on `context.choices`: the review's suggestions overlaid
  with the person's choices for that row. The kind checks them itself, as it checks any value from
  outside (a category of another group is refused). A choice for a row that was refused or
  skipped is ignored.
- **Keep at the save.** A review guesses, and a guess can be wrong: an expense that equals an
  unrelated transfer is not that transfer. A skip the review marks `overridable` can be undone by
  the person: `keep` lists the row numbers to save anyway, at most 5,000. A row number below 1 or
  past the file is refused with 400 before anything is queued. `keep` is stored in `imports.keep`,
  and the commit job saves a kept row like any other, with its suggestions and choices, and does
  not count it in `skippedCount`. `keep` of a row that is not skipped, or whose skip is not
  overridable, is ignored. The job reviews again, so a skip that became final since the preview
  (the same row saved by another import meanwhile) wins over `keep`.

## The read's context, and asking the person

A kind's `read(bytes, context)` gets the import it reads: `context.groupId`, `context.importId`,
`context.actorId` (the uploader), `context.options` (what `readOptions` answered, or `null`) and
`context.tx`, for a read that needs the group's data, such as matching a statement's account
number to an account. In the read job and the save job `tx` is the job's transaction; when a
person checks or saves a file, the read runs inside that request in a read-only transaction. So a
read only looks up data and never writes. The jobs build the context from the import's own row,
so a kind only ever sees its own import's group. The notes kind uses only `context.options`.

A read that cannot go on without the person answers `needsInput(reason, payload)` instead of a
`Result`. `reason` is a short code (`^[a-z][a-z0-9_-]{0,63}$`, such as `pick-account`) and
`payload` any JSON of at most 16 KiB, such as the accounts to choose from. The import moves to
`NEEDS_INPUT` with `input: { reason, payload }` and keeps its file; a bad code or a payload past
the cap is a fault in the kind: the import fails at once with `This file could not be read.` Only
the person's own screen and the admin list show it: the screen draws the kind's form for the
reason, the admin list only the code, never the payload.

The person answers with `POST /:importId/options`, `{ options }`: the same object and limits as an
upload's `options`, read again by the kind's `readOptions` in the request's transaction. The import
goes back to `READING`, its `input` is cleared and the read job runs again with the new options. A
second request while it reads answers the import as it is. A kind without `readOptions` refuses it
with `INVALID_REQUEST`, and any other step with `VERSION_CONFLICT`. A check or save of an import
whose read asks for input is refused in words.

On the screen, the kind's `ImportKindView.input` draws the answer: `describe(t, reason, payload)`
is the sentence above the form, `initial(reason, payload)` the form's first value,
`render({ reason, payload, value, onChange, disabled })` the form and `ready(value)` whether "Read
again" may send it. Without `input`, the screen says the file needs an answer and names the code,
with "Choose another file".

## The batch table

`import_records` holds one row per record a save made: the import's id and the record's id. It is a
join table, not a column on each aggregate, so a product adds a kind without changing its
aggregate's table. Its rows go when the import goes; the records stay.

A kind may also stamp its records with the import's id, as the bank statement kind does with
`transactions.import_batch_id`, so its undo can check that each id it is handed is its own. The
undo still takes its ids from `import_records`.

## Add a kind

1. Write the kind with `importKind` from `libs/server/imports/import-kind.ts`. Use
   `libs/server/notes/note-import.ts` as the example. A kind has:
   - `id`: lower case words joined by `-`, never renamed once used;
   - `label`, the file endings it takes (`accept`) and its size cap (`maxBytes`, at most 5 MiB);
   - `fields`: `{ key, label, required?, choice? }`;
   - `canCreate(role)`: whether a role may create these records;
   - `read(bytes, context)`: the header or `null`, every row as text cells and a guessed mapping,
     or why the file cannot be read, in words, or `needsInput(reason, payload)` ("The read's
     context, and asking the person" above). Read CSV with `@spy4x/platform/universal/csv`
     (`decodeTextFile`, `sniffCsv`, `parseCsv` with limits), never by hand, and refuse text that
     `hasUnstorableTextCharacters` (`@spy4x/platform/universal/text`) finds, such as the NUL bytes
     of a binary file, which Postgres cannot store;
   - `check(row, mapping, options)`: the value to write, or each problem in words;
   - optionally `readOptions` and `review` ("Options, review and choices" above);
   - `commit(tx, values, context)`: writes every value in the flow's transaction, stamped with
     `context.changeSequence`, checks the plan's cap from `context.allowances` and the values on
     `context.choices`, and answers the new ids;
   - `undo(tx, ids, context)`: removes them through the aggregate's own delete.
2. List it in `importKinds` (`libs/server/imports/registry.ts`).
3. Put its `id`, `accept`, `maxBytes`, `maxRows` and `planLimits` ("Plan limits" above) in
   `libs/domain` (`ImportKindLimits`, as `NOTE_IMPORT_KIND`), so the server kind and the SPA's
   picker read the same limits. Give each plan limit its "too many rows" words in `TOO_MANY_KEYS`
   (`libs/ui/billing/plan-refusal.tsx`); without them the notice says the limit is used up.
4. Add its case to `importKindView` (`libs/ui/imports/import-kinds.ts`), with its words as catalog
   keys, `href` (where "Go to" leads) and `removed`: the address that lists the records an undo
   removed, and an optional `show` step before going there (the notes turn on their deleted notes).
   Optionally add `options` and `review` ("The screens" above), and `input` for a read that asks the
   person.
5. A kind whose options or choices list the app's data (accounts, categories) reads it from
   `importKindView`'s second argument, `ImportKindApp`: add the kind's optional field to that
   interface, and fill it in `useImportKindApp` (`apps/spa/src/views/import-kind-app.ts`), which
   may read stores and call hooks. The same goes for a step only the app can take, such as
   `showDeletedNotes`. The import views (`apps/spa/src/views/ImportViews.tsx`) name no kind; leave
   them as they are.
6. Link to `IMPORT_PATHS.new(id)` where its records are listed, with the options that place knows,
   such as `IMPORT_PATHS.new(id, { accountId })` on an account's page.
7. Test its `read` with an awkward file (another encoding, a file past its limits, formula and
   HTML cells, which stay text), and its view's `removed` and options in
   `libs/ui/imports/imports.test.tsx`.

## The notes kind

Notes from a `.csv` or `.txt` file of at most 2 MiB, 5,000 rows and 50 columns. The file may be
UTF-8, UTF-16 with its byte-order mark, or a single-byte encoding. The reader guesses the delimiter
and header. It also treats a first row naming `title`, `name`, `subject` or `heading` as a header.

The upload accepts either or both settings, for example
`options={"header":"false","encoding":"windows-1251"}`. Omit a setting to keep its default.

- `header` set to `"false"` keeps the first row as data, even a note titled "Name". Set it to
  `"true"` to use the first row as column names.
- `encoding` chooses the fallback when the file has no byte-order mark and is not valid UTF-8.
  It accepts `windows-1252` (default), `windows-1251`, `windows-1250`, `iso-8859-2`, `koi8-r`
  or `ibm866`.

A file that is not text, such as a picture renamed `.csv`, fails with "The file is not a text file."
A row needs a title. Its body is optional. Undo moves the batch's notes to the trash.

Its review skips a row whose title a live note of the same group already has, as "A note with
this title exists". Two notes may share a title, so the skip is overridable: "Import anyway" saves
it. A note of another group or in the trash skips nothing, and the commit job reviews again under
the group's lock, so importing the same file twice adds nothing the second time. The reason is
English, like the kind's other row messages.

With `NOTES=false` (docs/start-a-product.md) the API and the worker leave this kind out: an upload
of `kind=notes` is refused, and a notes import made before the switch fails when its job runs.

## The bank statement kind

Pursekin's `bank-statement` kind (`libs/server/transactions/statement-import.ts`) turns a bank's
export into entries of one account, and into transfers where a row is the other side of an entry
in another of the household's accounts. `@spy4x/bank-statements` reads the file: CSV in any
layout, OFX or QFX, QIF, CAMT.053 and MT940, at most 5 MiB and 5,000 entries. The format comes
from the bytes, never the file name.

- **Upload options.** `accountId`, `expenseCategoryId` and `incomeCategoryId`, all three required.
  An account or category of another household is "not found"; an expense category that is not an
  expense category, an income category that is not an income category, or a crypto account is
  refused.
- **CSV columns.** A CSV whose header matches a built-in bank layout in full is read through it,
  when that layout reads every line. Any other CSV is read through the person's answer when it names
  the file's header key, else through the household's saved format for that header, when there is
  one. Otherwise the import asks with reason `map-columns` and the payload `{ headerKey, headerLine,
  header, rows, guess, datePatterns? }` (`columnQuestionSchema` in `libs/domain/transactions`): the
  header key is the SHA-256, in hex, of the header cells after `foldHeader` and the delimiter; the
  header is the line the library's guess names, or line 1 when it has none, and `headerLine` is that
  line, counted
  from 1, so a page can name each row's line in the file; `rows` are as many of the first rows as
  keep the payload within 16 KiB; `guess` is the library's guess as an answer, else the built-in
  layout whose header the file has, or `null`. The header, the rows and the guess come from the
  file's first 65,536 characters, cut at the end of a whole row, and the encoding from the whole
  file. An answer for a built-in layout's header keeps that layout's currency unless the answer
  names a currency column, so a row in another currency than the account's is refused.
  `datePatterns` is set when two or more date orders fit the sample's dates with different
  readings; `guess` then omits `datePattern` so the person must pick one. `aiProvider`, the
  server's AI provider's name,
  is there only when `AI_PROVIDER` is set, so the page offers the AI read below; the worker builds
  the question, so it gets that name and nothing else of the AI settings. A header too long to fit
  the payload alone fails the import in words. A saved format whose read has rows it cannot read or
  balances that do not add up asks again, with the saved format as `guess` and a `problem` field
  holding the refusal's words.
- **Answering the columns.** The answer adds these options to the three above, as strings:
  `headerKey`, `dateColumn`, `datePattern` (a `DATE_PATTERNS` value of `@spy4x/time`), either
  `amountColumn` or `debitColumn` and `creditColumn`, and optionally `currencyColumn`,
  `payeeColumn`, `memoColumn`, `balanceColumn`, `decimalMark` (`.` or `,`), `group` (the digit
  grouping: empty for none, `,`,
  `.`, a space or `'`; never the decimal mark, which is refused with 400), `delimiter` (`,`, `;`, a
  tab or `|`), `headerLine` and `learnedBy` (`ai`, which the AI read below sets; sent by hand, it
  only labels the household's own format). The AI read sets `delimiter` and `group` to the
  proposal's, and a `guess` carries them. Without `group` the format's grouping is detected from the
  sample's amounts. Columns count from 0 and differ. `headerLine` names the header's line, counted
  from 1, when it is not the asked one, such as below preamble lines padded to the header's width;
  the header key stays the asked one. A header line past the end of the file, or one with fewer
  cells than a chosen column needs, fails the import in words. `delimiter` reads the header and rows
  with that delimiter instead of the asked one, which the question does not carry, so a column past
  the asked header is not refused with 400 either: the read fails the import in words when the
  column is past the re-read header. A partial answer, a column named twice, or a header key no
  import of the household waits on with `map-columns` is refused with 400, and so is a column past
  that import's header when the answer names no other header line or delimiter; with one, a column
  past the re-read header fails the import in words, as above. The options request names the import,
  but the kind's `readOptions` only sees the household, so the header key finds the question. An
  answer for another header than the file's asks again.
- **The column screen.** The import page draws the question with the shared `ImportMapper`
  (`libs/ui/imports/statement-columns.tsx`): "Amounts are" (one column, or money out and money in),
  the date order and the number format, a select per field, and the first rows read in the browser
  as the server will read them, with a sentence for each row that would not read. It starts on the
  guess, without its `headerLine`, since it answers on the asked line, and always carries the
  upload's account and categories, since the answer replaces the stored options. "Read again" stays
  off until the date and the amount columns are chosen, each column once, and until an ambiguous
  date order is chosen.
- **Saved formats.** Saving an import read through an answer stores its profile in
  `statement_formats`, one row per household and header key; a later save of the same header
  replaces it and makes its saver the format's author. A format saved with `currencyColumn` keeps
  checking each row's currency rather than using the account's currency. A saved format reads the
  header on the line
  where this file has the key's header, unless its answer named another line; then it keeps that
  line. Only the household's own formats are read. They go into a household's export file
  (`statementFormats`, each imported with a new id and the importer as author), move with "move all
  data" (a header the target household already saved keeps the target's format), and the member who
  saved one last finds it in their data export (`finance_statement_formats`). A format saved before
  authors were kept has none and is in no one's export. A format whose answer came from the AI read
  (below) is saved with `learned_by_ai` true and `masked_sample`, the masked sample that was sent,
  made again from the stored file by the function that made the request; no row's text is stored.
  Both are in both exports too (`learnedByAi`, `maskedSample`).
- **Lines that cannot be read.** A CSV read through the person's answer keeps the lines it cannot
  read, such as a total at the end, as refused rows: "Rows with a problem" names each one by its
  line in the file, and the save, which the person presses after seeing them, leaves them out and
  counts them. A built-in layout or a saved format never leaves a line out: it asks for the columns.
  Balances must add up within the rows between two such lines, since an unread line may have moved
  the balance. The file is refused when no line reads, when an unread line has a broken quote, which
  may hide the lines after it, and when its date or amount reads in another format, which says the
  answer is wrong. Any other file format with an unread entry is refused.
- **Refused files.** A PDF, a file in no known format, a statement whose balances do not add up,
  and one without entries are refused in words. A refusal names line numbers only, never a cell,
  because the admin panel shows it.
- **QIF date order.** When a QIF file has no explicit `datePattern` option and
  `@spy4x/bank-statements` returns more than one rival pattern in `datePatterns` (for example, every
  date has a day of 12 or lower), the read asks with reason `pick-date-order` and the payload
  `{ sample, candidates }` (`qifDateOrderQuestionSchema` in `libs/domain/transactions`): `sample` is
  the first raw `D` line (outside `!Account` blocks) that parses to at least two distinct ISO dates
  under all rival patterns (falling back to the first line with at least two distinct valid dates),
  and `candidates` lists `{ pattern, date }` in `DATE_PATTERNS` order (day-first before
  month-first). Answering passes `datePattern` next to `accountId`, `expenseCategoryId` and
  `incomeCategoryId`; `readOptions` refuses a `datePattern` unless a waiting `pick-date-order`
  import of the same household offers it in `candidates`, and refuses mixing `datePattern` with
  partial CSV column keys. Unlike CSV columns, a QIF date order is not saved to
  `statement_formats`.
- **Each row.** A statement in another currency than the account's is refused, and so is an
  amount with more decimals than the account's currency has (QIF names no currency, so its
  amounts are read in the account's). Money in becomes income, money out an expense. The payee
  and the memo are joined into the entry's memo, cut at 500 characters. The bank's own reference
  goes into `transactions.bank_reference`.
- **Review.** A row is skipped as "Saved before" when a live entry of the account has its reference,
  or else the same date, amount and memo. A row with a reference matches that way only an entry
  without one (typed by hand, or brought back from an export), since another reference is another
  payment. Each stored entry matches one row, so two equal rows in one file are both saved the first
  time. A row is skipped as "Matches a transfer" when a live transfer into or out of the account has
  its amount within 3 days. That skip is overridable, since an expense may equal an unrelated
  transfer: a row the person keeps is saved as an entry, with its payee memory's category as a
  suggestion. "Saved before" is final. A row left to save is proposed as a transfer (its `transfer`
  suggestion is that entry's id) when another live account of the household in the same currency has
  a live entry of the opposite amount within 3 days, such as the savings account's entry of money
  from this one, saved from that account's statement or typed by hand. Each entry is proposed for
  one row, and each row takes the nearest one still free. One query reads the candidates for the
  whole file: the household's live entries in the file's dates plus 3 days on each side, with one of
  the file's amounts. Proposals use at most 5,000 entries across the file. Each opposite amount
  gets its earliest entry (by date, then id) before any amount gets its second, and so on.
  Entries beyond that limit stay unmatched. The limit does not apply to saved transfer checks.
- **Choices.** `category` per row; without one, a row takes the upload's expense or income
  category by its sign. An income may take an expense category, as a refund. Payee memory
  (below) suggests a row's category. `transfer` per row: the review's proposal is taken unless the
  person chooses `""`, which saves the row as an entry. The save checks any entry a choice names
  by the same rules as the proposal: an id that is no live entry of the household is "not found",
  and one in the import's own account, in a deleted account or another currency, of another
  amount, more than 3 days away, or named by two rows is refused. A refused choice fails the whole
  save.
- **Save.** The entries carry the import's id in `transactions.import_batch_id`. A row with a
  transfer becomes one transfer instead, carrying the import's id in `transfers.import_batch_id`:
  out of the account for money out, into it for money in, the same amount on both sides, the row's
  memo, dated on the sending side. Its category choice is ignored and it teaches no payee memory.
  The other entry goes to the deleted list as its own delete does, with its tombstone, and
  `transactions.replaced_by_import_id` names the import. The plan counts live entries and
  transfers together, so the pair counts once. A household with no room left on its plan, a lapsed
  plan included, saves none, and the import waits with its refusal ("Plan limits" above).
- **Undo.** Moves exactly this batch's live entries and transfers to the deleted list, with their
  tombstones, and brings back every entry the batch replaced, stamped with the undo's change so
  devices put it back. An entry purged since, or saved by an import undone since, stays gone.

### Reading an unknown format with AI

A CSV that asks `map-columns` can be read by the server's AI provider instead (docs/settings.md,
"AI"), in two requests over the socket and `POST /api/call/<name>`, each with
`{ groupId, importId }`. API tokens cannot send them.

| Request              | Answer                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `statement.aiSample` | `{ provider, target, prompt }`: the exact text the send would send, or `prompt: null` for none. `provider` is the custom `AI_BASE_URL` host when set, else the preset name. `target` names the preset and any custom origin. |
| `statement.aiSend`   | `{ status: "read", import }`, or `{ status: "refused", failure, guess }`, saving nothing. Takes optional `target` and `provider` from the sample and refuses with `PROVIDER_CHANGED` if the server's AI provider or origin changed. |

- **What leaves the server.** Only `inferProfile`'s prompt from `@spy4x/bank-statements/infer`:
  at most 20 lines from a few lines above the header, every letter an x and every digit a 9 except
  the header's column-name words. The sample and the send both come from
  `inferStatementProfile` (`libs/server/transactions/statement-ai-read.ts`), so the person sees
  exactly what is sent. The sample sends and counts nothing. Seeing it and then sending is the
  consent; there is no household switch.
- **Who.** The uploader, or an admin, whose role may add entries, as for `/options`. A stranger, a
  removed member and a member who may not see the import get not-found; a member whose role may
  not add entries gets `ROLE_INSUFFICIENT`. Then a server without a provider is refused with
  `AI_UNAVAILABLE`, and an import that is not waiting on `map-columns` with `VERSION_CONFLICT`.
  All before anything is counted or sent.
- **The send.** When a built-in profile or the library's guess reads the file and its balances
  add up, that is the answer, with no call. Otherwise one read is counted against
  `AI_IMPORTS_PER_HOUSEHOLD_MONTH` and `AI_IMPORTS_SERVER_MONTH` in its own transaction
  (`HOUSEHOLD_LIMIT`, `SERVER_LIMIT`), then the one call is made, capped at 1,000 reply tokens and
  never retried. A failed call keeps its count (`PROVIDER_FAILED`); only its error code is logged.
- **An accepted reply.** A proposal that reads every row and makes the balances add up becomes
  the import's answer, as `/options` takes it, with `learnedBy: "ai"`, and the file is read again.
  Saving the import saves the format as learned by AI. A send can set no other option.
- **A refused reply.** The import keeps asking. `failure` is `inferProfile`'s code:
  `invalid-reply` (no profile at all; `guess` is `null`), `parse-errors` (rows it leaves unread),
  `failed` (balances that do not add up) or `unverifiable` (the file has no balance); or
  `not-asked`, a proposal the question cannot take. `guess` is the proposal as the option keys of
  an answer, for the column screen.
- **The screen.** Above the column screen, when the question names `aiProvider`, the page offers
  "Let AI read the format" (`libs/ui/imports/statement-ai-read.tsx`). Pressing it asks for the
  sample and shows it in a consent panel: the provider's name, the masked text verbatim, and "Send
  this sample" or "Cancel"; with `prompt: null` the panel says Pursekin reads the file on its own.
  Only "Send this sample" sends, with one idempotency key per press. A read moves the page to the
  rows; a refused reply fills the column screen with `guess` and asks the person to check it; each
  refusal code shows as a sentence that quotes nothing from the file, and `AI_UNAVAILABLE` also
  hides the offer. The column screen stays usable throughout.

## The positions kind

Pursekin's `positions` kind (`libs/server/positions/position-import.ts`) brings what an investment
account holds from a broker's CSV or text file of at most 1 MiB, 500 rows (an account holds at
most 500 positions) and 50 columns. The delimiter is guessed and a cell is at most 200 characters.
A first row that names a column (`ticker`, `symbol`, `exchange`, `quantity`, `shares`, `average
cost`, `currency` and similar) is the header; a file without one reads its first column as the
ticker and its second as the quantity. The person chooses which column is which on the column
screen. Fields: ticker and quantity (required), exchange, average cost and currency.

The upload form asks for the account (`options.accountId`): a live investment account of the group,
else `ITEM_NOT_FOUND` ("Account not found") for one that is missing, in another group or deleted,
and `INVALID_REQUEST` ("Choose a live investment account") for a bank, card or crypto account or an
archived one. The investment account's page links to it with the account preselected.

A row is refused, naming the row, when its ticker is empty or its quantity is not a number, and
when its average cost is negative or not an amount in the currency. The quantity and the cost
accept `1,234.5`, `1.234,5` and spaces as grouping; a lone comma between groups of three digits
is grouping, otherwise a decimal mark.

Its review skips a row whose ticker and exchange a live position of the account already holds
("Already in this account"), and a row repeated earlier in the file ("Listed twice in this
file"). Neither skip is overridable: an import never updates a position, so importing the same
file twice leaves the same positions as once, because the commit job reviews again under the
group's lock. The commit refuses with `IMPORT_REFUSED` when the account would hold more than 500
positions, and with `INVALID_REQUEST` when the account was archived or deleted after the upload.
Undo deletes the batch's positions; nothing restores them.

## The app history kind

Pursekin's `app-history` kind (`libs/server/transactions/history-import.ts`) brings a household's
history over from another finance app: Firefly III's transactions CSV, YNAB's register (the CSV, the
tab-separated TSV that YNAB writes for a currency with a decimal comma, or the "Export Plan" zip),
Actual Budget's "Export data" zip, and the CSV exports of the phone apps Wallet by BudgetBakers,
Toshl, Spendee, Cashew and Zenmoney. `@spy4x/bank-statements` reads the file, at most 5 MiB and
20,000 rows. The app comes from the bytes, never the file name: a zip, or two header columns only
that app's export has together.

The screen is "Import from another app" (`libs/ui/imports/history-import.tsx`): it lists the eight
apps above the picker, each with the export to make in it (the browser never translates the app
names, only the hints), asks for the optional currency, and leaves out the picker's "The first row
can name the columns", since the kind knows each app's columns (`fixedColumns`). "Check the rows"
is the money list (`moneyDetails` above). It names the account and category each row goes to, or
"New: <name>" for one the save creates, as read-only text, since the kind takes no choices. An
editor or above opens it from the Accounts page's "More actions", from the link under an empty
account list, or from the palette's "Import from another app".

- **Upload options.** `currency`, optional: the currency of a YNAB or Actual export, which name
  none. Left out, it is the household's base currency. Firefly III and the five phone apps above
  name each row's currency, and that wins.
- **Dates.** A phone app's short dates (`03/04/2024`) are read in the order the file's dates
  tell; a file where no date has a part over 12 is refused, since the kind takes no date order
  yet.
- **Refused files.** A file of no app above, an export over the caps (including an Actual database
  that inflates past 32 MiB) and one with no entries are refused in words, quoting nothing from the
  file. A row the reader cannot read becomes a refused row naming its line; the rest stay.
- **One read at a time.** The API and the worker each read one such file at a time, from format
  detection to the rows, so parallel previews wait in line instead of each holding a parsed export
  in memory. Each preview still keeps its rows until it answers, and the preview route does not
  limit parallel requests yet (spy4x/seed#1091): about 6 to 8 parallel previews of a 20,000-row
  file at the 5 MiB cap can exhaust an API limited to 512 MiB.
- **Each row.** An entry or a transfer, named in the `Kind` column. An amount with more decimals
  than its currency has is refused. YNAB writes amounts in the budget's format, so its register is
  read in the upload's currency: `¥1,000` is a thousand yen and `Rp150,000` is 150,000 rupiah. A
  YNAB amount that does not read in that currency is a row the reader cannot read. In a two-decimal
  currency, three digits after a mark group thousands, so `$1.234` is 1,234.00; a budget shown with
  three decimals is therefore read a thousand times too large in such a currency. A foreign amount
  goes into the entry's amount and currency, and the own amount into its account amount. The payee,
  description and notes are joined into the memo. Firefly III's expense and revenue accounts are
  payees, never accounts: a row on one is refused. Its withdrawal to a liability account, such as a
  loan, and its deposit from one are transfers, not entries. A transfer between two accounts of one
  currency where less arrived than was sent (a fee) is saved as a transfer of what arrived and an
  expense for the rest on the sending account; where more arrived, the extra is an income on the
  receiving account.
- **Accounts and categories.** An account matches a live one by IBAN (kept in its aliases), then
  by name in any case; else one account is created per name, in the currency of its first row,
  with its IBAN as an alias. A category matches by name and a kind that fits the row (an income in
  an expense category is a refund); else one is created per name and kind. An entry without a
  category goes to "Uncategorized". A matched category that an import's undo archived becomes active
  again with the save, and counts towards the caps as a new one does; one that a person archived,
  or edited since the undo, stays archived. The review suggests each row's `accountId`,
  `toAccountId` and `categoryId`, or `new`.
- **Review.** A row is skipped as "Saved before" when a live entry or transfer has its accounts,
  date, amounts and memo, each stored one matching one row. A row in another currency than its
  account is skipped with that reason, and so is a transfer whose sides are one account.
- **Save.** New accounts and categories first, then the entries (with the import's id in
  `transactions.import_batch_id`) and transfers. The household's own caps (100 accounts, 100
  categories) and its plan's are checked, and past one nothing is saved. Past its own cap the
  import fails in words; past the plan's it waits with its refusal ("Plan limits" above). Tags
  are not imported. The import's `savedCount` is its rows saved, entries and transfers, as every
  kind's is: the new accounts and categories go into `import_records` for the undo, but are not
  counted, so "3 entries imported" follows "Import 3 entries". Large imports and their undos span
  consecutive change sequences of up to 500 rows each, with new accounts and categories on the
  first sequence, so devices download them page by page.
- **Undo.** Moves the batch's entries and transfers to the deleted list, with their tombstones, then
  deletes the accounts and archives the categories the import created. An account or category that
  the household used since (an entry, a part of a split one or a transfer outside the batch, a
  budget, a recurring rule, a subcategory) is kept. The line after an undo gives no total, since no
  stored number matches what it removed: it says the entries were removed and the accounts and
  categories used since stay. Restoring a removed entry or transfer also restores the accounts it
  names, within the plan's account cap.

An export leaves both new columns out; a move between households keeps them.

### Payee memory

A household's `payee_memory` table (`libs/server/transactions/payee-memory.ts`) holds, per payee,
the category it chose last. The payee's key is `payeeKey` from `@spy4x/bank-statements` (lower
case, spacing collapsed, card and reference numbers removed), cut to 200 characters. A payee with
an empty key, or a key holding a control or invisible character (the row's own check sees only the
payee's first 500 characters), is never remembered or looked up.

- **Review.** Each row left to save gets the remembered category of its payee as its `category`
  suggestion, when that category is not archived and fits the row's sign. A person's own choice
  overrides it. All rows are looked up in one query, scoped to the household.
- **Save.** Each saved row with a `category` choice, suggested or picked, remembers that category
  for its payee, the last row of a payee winning, as one batched upsert in the save's transaction. A
  row that took the upload's default category remembers nothing, and neither does a choice of an
  archived category: the entry is saved with it, as any entry may be. Cancel, a refused save and a
  preview write nothing.
- **Undo** leaves the memory as it is.
- **Elsewhere.** The memory goes into a household's export file (`payeeMemory`), moves with "move
  all data" (a payee the target household already remembers keeps the target's choice), and the
  member who chose last finds it in their data export (`finance_payee_memory`). A category is
  never deleted on its own; when the household is deleted, its memory goes with it. The admin
  Imports list never carries a payee.

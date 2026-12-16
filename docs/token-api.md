# API reference

A personal API token lets a script or another service work with one of your groups without your
password. In Pursekin it reads your household's accounts, categories, entries and transfers, and
it creates entries and transfers. Where the notes are on, it also lists, reads, searches, creates,
updates, deletes and restores notes, and reads their counts. An AI assistant can use the same token
through the MCP endpoint: [Connect an AI assistant](mcp.md).

## Quick start

1. In the app, open **Profile → API tokens** and press **New token**. Pick the group, the access
   and how long it lasts, enter your password and press **Create token**.
2. Copy the token. It is shown once.
3. Find the group's id: open the group in the app. The address reads `/groups/<group-id>/…`, and
   the id is the part right after `/groups/`.
4. List the group's accounts:

```sh
export API_TOKEN="<your-token>"
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/accounts"
```

The answer is every account of the group, each with its balance in its own currency:

```json
{
  "accounts": [
    {
      "id": "01a16904-e753-72b4-aff2-62493acda61b",
      "groupId": "<group-id>",
      "name": "Wallet",
      "kind": 1,
      "currency": "JPY",
      "startingBalance": 0,
      "balance": 500,
      "aliases": [],
      "archivedAt": null,
      "isDefault": true,
      "valueSetOn": null,
      "version": 1,
      "changeSequence": "42",
      "createdByUserId": 7,
      "updatedByUserId": 7,
      "createdAt": "2026-10-23T13:48:11.000Z",
      "updatedAt": "2026-10-23T13:48:11.000Z",
      "deletedAt": null
    }
  ]
}
```

## Keep your token safe

- Treat a token like a password. Keep it in a password manager or your service's secret
  settings, and read it from an environment variable, as the examples do.
- Send it only in the `Authorization` header. Never put it in an address, a query string, code you
  commit, a chat or a support ticket. Nobody from the service will ask you for it.
- If a token leaks, revoke it in **Profile → API tokens**. It stops working at once. Then create a
  new one.

## Your token

- **One group.** A token works in the group you made it for and nowhere else.
- **Access.** _Read only_ can list and read. _Read and write_ can also create entries and transfers,
  and create and update notes; nothing else can be written yet.
- **Your role still applies.** A token acts as you, so it can never do more than your role in the
  group allows. A viewer's token cannot create anything, whatever its access.
- **Expiry.** A token lasts 30, 90 or 365 days, or never expires. You choose when you create it.
- **Up to 25 tokens.** Revoke one to create another.
- **Your password.** Creating a token asks for it, so an account with no password cannot create
  one.
- **Only the API.** A token works only under `/api/v1`, and the rest of the app ignores it. It can
  never change your password, e-mail address, sessions or other tokens. A signed-in browser session
  is ignored under `/api/v1`.
- **Not for blog videos.** The blog's upload tokens (`tpu_`) are a separate kind, made by operators
  for uploading a post's video ([blog.md](blog.md#the-upload-token)); neither kind works as the
  other.

## When a token stops working

A token stops working, at once, when:

- it expires;
- you revoke it;
- you change your password, or reset a forgotten one: that revokes every token you have;
- you leave the group, are removed from it, or the group is deleted;
- an operator of the service revokes it, or blocks or deletes your account.

Then create a new token. The app lists only tokens that still work.

## Sending a request

- **Address:** `https://app.example.com/api/v1`, the same host as the app.
- **Token:** the header `Authorization: Bearer <your-token>`. A token starts with `tpl_`.
- **Format:** JSON in and out. Send `Content-Type: application/json` with a body.
- **Ids:** groups, accounts, categories, entries, transfers, notes and tags have UUIDs. A person's
  id, such as `createdByUserId`, is a number.
- **Amounts:** an integer in the currency's smallest unit, never a decimal: 500 JPY is `500`,
  12.50 USD is `1250`. Each balance is in its account's own currency, never converted, and no route
  answers an exchange rate. An entry or transfer between two currencies therefore needs both
  amounts from you: the server never converts one for a token.
- **Dates:** a calendar date is `YYYY-MM-DD`, the day in the household's time zone.

## List accounts

`GET /api/v1/groups/{groupId}/accounts`

Answers `{ "accounts": [...] }`: every account of the group, archived ones too (their `archivedAt`
is set), deleted ones never. `balance` is the starting balance plus the account's entries, in the
account's `currency`; it is `null` when the sum is too large to give exactly. `kind` is 1 cash,
2 bank, 3 card, 4 savings, 5 asset, 6 liability or 7 crypto.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/accounts"
```

```json
{
  "accounts": [
    { "id": "<account-id>", "name": "Bank", "kind": 2, "currency": "USD", "balance": 1250, "...": "..." },
    { "id": "<account-id>", "name": "Wallet", "kind": 1, "currency": "JPY", "balance": 500, "...": "..." }
  ]
}
```

## Get one account

`GET /api/v1/groups/{groupId}/accounts/{accountId}`

Answers `{ "account": {...} }`, with the same fields as in the list. A deleted account answers 404
`ACCOUNT_NOT_FOUND`.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/accounts/<account-id>"
```

```json
{ "account": { "id": "<account-id>", "name": "Wallet", "currency": "JPY", "balance": 500, "...": "..." } }
```

## List categories

`GET /api/v1/groups/{groupId}/categories`

Answers `{ "categories": [...] }`: every category of the group, archived ones too. `kind` is 1
expense or 2 income; `parentId` names the parent of a subcategory and is `null` on a top-level one.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/categories"
```

```json
{
  "categories": [
    {
      "id": "<category-id>",
      "groupId": "<group-id>",
      "name": "Groceries",
      "kind": 1,
      "icon": "tag",
      "color": "#22aa66",
      "parentId": null,
      "aliases": [],
      "archivedAt": null,
      "version": 1,
      "changeSequence": "43",
      "createdByUserId": 7,
      "updatedByUserId": 7,
      "createdAt": "2026-10-23T13:48:11.000Z",
      "updatedAt": "2026-10-23T13:48:11.000Z"
    }
  ]
}
```

## Get one category

`GET /api/v1/groups/{groupId}/categories/{categoryId}`

Answers `{ "category": {...} }`, with the same fields as in the list.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/categories/<category-id>"
```

```json
{ "category": { "id": "<category-id>", "name": "Groceries", "kind": 1, "...": "..." } }
```

## List entries

`GET /api/v1/groups/{groupId}/entries`

Answers `{ "transactions": [...], "nextCursor": "..." }`, a page of the group's entries, the
newest date first; entries of one day come newest first too. Deleted entries are never listed.
Each entry carries what was paid (`amount` in `currency`) and what moved in its account
(`accountAmount`, in the account's currency). Both are negative for an expense and positive for an
income. `converted` is `true` when the server worked out `accountAmount` from that day's rate. No
entry carries the rate itself or a total. `kind` is 1 expense or 2 income, and `tagIds` lists its
tags.

Every parameter is optional; one the API does not know is refused, so a misspelt filter never
quietly answers every entry.

- `from`, `to`: the first and the last date listed, both included, as `YYYY-MM-DD`. `from` after
  `to` is refused.
- `accountId`, `categoryId`: only the entries of this account or this category.
- `kind`: `1` for expenses only, `2` for incomes only.
- `limit`: how many entries, 1 to 100; 50 when left out.
- `cursor`: pass the previous page's `nextCursor` to get the next page. When `nextCursor` is
  `null`, that was the last page. Send the same filters with each page: the cursor only marks where
  the previous page stopped.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/entries?from=2026-11-01&to=2026-11-30&kind=1&limit=100"
```

```json
{
  "transactions": [
    {
      "id": "<entry-id>",
      "groupId": "<group-id>",
      "accountId": "<account-id>",
      "categoryId": "<category-id>",
      "kind": 1,
      "accountAmount": -1500,
      "amount": -1500,
      "currency": "USD",
      "converted": false,
      "memo": "Groceries for the week",
      "date": "2026-11-03",
      "tagIds": [],
      "version": 1,
      "changeSequence": "57",
      "createdByUserId": 7,
      "updatedByUserId": 7,
      "createdAt": "2026-11-03T09:12:40.000Z",
      "updatedAt": "2026-11-03T09:12:40.000Z",
      "deletedAt": null
    }
  ],
  "nextCursor": "<next-cursor>"
}
```

## Get one entry

`GET /api/v1/groups/{groupId}/entries/{entryId}`

Answers `{ "transaction": {...} }`, with the same fields as in the list. A deleted entry answers
404 `TRANSACTION_NOT_FOUND`.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/entries/<entry-id>"
```

```json
{ "transaction": { "id": "<entry-id>", "amount": -1500, "currency": "USD", "date": "2026-11-03", "...": "..." } }
```

## Create an entry

`POST /api/v1/groups/{groupId}/entries`, with a _Read and write_ token.

The body:

- `id`: the new entry's id, a UUID version 7 that you make.
- `accountId` and `categoryId`: a live account and a category of the group.
- `kind`: 1 expense or 2 income. It sets the sign: send `amount` above zero, and an expense is
  stored below zero. The category must be of the same kind.
- `amount` and `currency`: what was paid, in the smallest unit of `currency`, an ISO 4217 code or
  a coin an account may hold.
- `accountAmount`: the same amount in the account's currency, above zero. Required when `currency`
  is not the account's; left out when it is.
- `memo`: optional, up to 500 characters.
- `date`: optional, `YYYY-MM-DD`. Left out, it is today in the household's time zone.
- `tagIds`: optional, up to 20 ids of the group's tags. Ids the group has no tag for are ignored.

Answers `201` with `{ "transaction": {...} }`, with the same fields as in the list: `amount` and
`accountAmount` carry the sign, and the account's balance moves by `accountAmount`.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"<new-uuid-v7>","accountId":"<account-id>","categoryId":"<category-id>","kind":1,"amount":1250,"currency":"USD","accountAmount":1875}' \
  "https://app.example.com/api/v1/groups/<group-id>/entries"
```

**Retrying is safe**, as with a note: the same create again answers `200` with the entry that
exists, as long as nobody has changed it since, and an `Idempotency-Key` header returns the first
answer.

## List transfers

`GET /api/v1/groups/{groupId}/transfers`

Answers `{ "transfers": [...], "nextCursor": "..." }`, a page of the group's transfers between its
accounts, the newest date first; transfers of one day come newest first too. Deleted transfers are
never listed. Each transfer carries what left the from account (`sentAmount`, in that account's
currency) and what arrived in the to account (`receivedAmount`, in its own currency), both above
zero. `converted` is `true` when the server worked out `receivedAmount` from that day's rate. No
transfer carries the rate itself or a total.

Every parameter is optional; one the API does not know is refused.

- `from`, `to`: the first and the last date listed, both included, as `YYYY-MM-DD`. `from` after
  `to` is refused.
- `accountId`: only the transfers this account sent or received.
- `limit`: how many transfers, 1 to 100; 50 when left out.
- `cursor`: pass the previous page's `nextCursor` to get the next page, as for entries. When
  `nextCursor` is `null`, that was the last page.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/transfers?accountId=<account-id>&from=2026-11-01&limit=100"
```

```json
{
  "transfers": [
    {
      "id": "<transfer-id>",
      "groupId": "<group-id>",
      "fromAccountId": "<from-account-id>",
      "sentAmount": 1000,
      "toAccountId": "<to-account-id>",
      "receivedAmount": 1490,
      "converted": false,
      "memo": "Savings",
      "date": "2026-11-03",
      "version": 1,
      "changeSequence": "58",
      "createdByUserId": 7,
      "updatedByUserId": 7,
      "createdAt": "2026-11-03T09:14:02.000Z",
      "updatedAt": "2026-11-03T09:14:02.000Z",
      "deletedAt": null
    }
  ],
  "nextCursor": null
}
```

## Get one transfer

`GET /api/v1/groups/{groupId}/transfers/{transferId}`

Answers `{ "transfer": {...} }`, with the same fields as in the list. A deleted transfer, or one of
another group, answers 404 `TRANSFER_NOT_FOUND`.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/transfers/<transfer-id>"
```

```json
{ "transfer": { "id": "<transfer-id>", "sentAmount": 1000, "receivedAmount": 1490, "date": "2026-11-03", "...": "..." } }
```

## Create a transfer

`POST /api/v1/groups/{groupId}/transfers`, with a _Read and write_ token.

The body:

- `id`: the new transfer's id, a UUID version 7 that you make.
- `fromAccountId` and `toAccountId`: two different live accounts of the group.
- `sentAmount`: what left the from account, above zero, in its currency's smallest unit.
- `receivedAmount`: what arrived in the to account, above zero, in its currency's smallest unit.
  Required when the two accounts hold different currencies; left out, it equals `sentAmount`.
- `memo`: optional, up to 500 characters.
- `date`: optional, `YYYY-MM-DD`. Left out, it is today in the household's time zone.

Answers `201` with `{ "transfer": {...} }`.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"<new-uuid-v7>","fromAccountId":"<from-account-id>","toAccountId":"<to-account-id>","sentAmount":1000,"receivedAmount":1490}' \
  "https://app.example.com/api/v1/groups/<group-id>/transfers"
```

Retrying works as it does for an entry.

## List notes

`GET /api/v1/groups/{groupId}/notes`

Answers `{ "notes": [...], "nextCursor": "..." }`, a page of the group's notes.

- `limit`: how many notes, 1 to 100.
- `cursor`: pass the previous page's `nextCursor` to get the next page. When `nextCursor` is
  `null`, that was the last page.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/notes?limit=100&cursor=<next-cursor>"
```

## Get one note

`GET /api/v1/groups/{groupId}/notes/{noteId}`

Answers `{ "note": {...} }`.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/notes/<note-id>"
```

## Create a note

`POST /api/v1/groups/{groupId}/notes`, with a _Read and write_ token.

The body:

- `id`: the new note's id, a UUID version 7 that you make.
- `title`: up to 200 characters.
- `body`: up to 10,000 characters.
- `tagIds`: optional, up to 20 ids of the group's tags. Ids the group has no tag for are ignored.

Answers `201` with `{ "note": {...} }`.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"<new-uuid-v7>","title":"Shopping","body":"Milk, bread"}' \
  "https://app.example.com/api/v1/groups/<group-id>/notes"
```

**Retrying is safe.** Because you make the id, sending the same create again does not make a
second note: the answer is `200` with the note that exists, as long as nobody has changed it
since. You may also send an `Idempotency-Key`
header, 1 to 128 characters, with a new value for each new note: a retry with the same key gets the
first answer back.

## Update a note

`PATCH /api/v1/groups/{groupId}/notes/{noteId}`, with a _Read and write_ token.

The body:

- `title` and `body`: the new ones, with the same lengths as a create.
- `version`: the note's `version` you read. A note changed since then is not overwritten.
- `tagIds`: optional. Given, it replaces the note's tags; left out, the tags stay.

Answers `200` with `{ "note": {...} }`, its `version` one higher. When the note is at another
version, the answer is `409` `VERSION_CONFLICT` with `details.currentVersion`: read the note again,
then send your change on top of it.

```sh
curl -X PATCH \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Shopping","body":"Milk, bread, eggs","version":1}' \
  "https://app.example.com/api/v1/groups/<group-id>/notes/<note-id>"
```

An `Idempotency-Key` header works as it does on a create.

## Delete a note

`DELETE /api/v1/groups/{groupId}/notes/{noteId}?version={version}`, with a _Read and write_ token.

- `version`: the note's `version` you read, a whole number from 1. A note changed since then is
  not deleted.

Answers `200` with `{ "note": { "id", "groupId", "version", "changeSequence" } }`, its `version`
one higher. When the note is at another version, the answer is `409` `VERSION_CONFLICT`, as for an
update. A deleted note leaves the list and the search; you can restore it.

```sh
curl -X DELETE \
  -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/notes/<note-id>?version=2"
```

An `Idempotency-Key` header works as it does on a create.

## Restore a note

`POST /api/v1/groups/{groupId}/notes/{noteId}/restore`, with a _Read and write_ token. No body.

Answers `200` with `{ "note": {...} }`, live again and its `version` one higher. A note that is not
deleted answers `404` `NOTE_NOT_FOUND`. A restored note counts against the plan's notes, as a new
one does.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/notes/<note-id>/restore"
```

An `Idempotency-Key` header works as it does on a create.

## Search notes

`GET /api/v1/groups/{groupId}/notes/search?q={text}`

Answers `{ "notes": [{ "id", "groupId", "title", "snippet", "updatedAt" }] }`: up to 20 of the
group's live notes whose title or body hold every word of `q`, best match first. `snippet` is the
text around the first match, never the whole body.

- `q`: 2 to 200 characters. A word also finds longer words that start with it.

Each person can search up to 120 times a minute, from the app and every token together. Past
that, the answer is `429` `SEARCH_RATE_LIMITED`: wait a minute.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/notes/search?q=shopping"
```

## Note counts

`GET /api/v1/groups/{groupId}/notes/widgets/{widget}?from={day}&to={day}&timeZone={zone}`

The numbers of the group overview's note widgets. `{widget}` is one of:

- `total`: the live notes at the end of the range, as `{ "current", "previous" }`.
- `added`: the notes created in the range, deleted ones included, as `{ "current", "previous" }`.
- `series`: the live notes at the end of each day, as `{ "days", "current", "previous" }`.

`previous` is the same number for the period just before the range, of the same length, or `null`
when the group did not exist for all of it.

- `from` and `to`: the first and last day, `YYYY-MM-DD`, in order, 366 days at most.
- `timeZone`: the IANA zone whose midnights split the days, such as `Europe/Berlin`.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/notes/widgets/series?from=2026-12-01&to=2026-12-07&timeZone=Europe/Berlin"
```

## Too many requests

Each token can make up to 100 requests a minute, and each address up to 100 requests a minute
without a live token (none, or a malformed, revoked or expired one). A live token counts only
against its own limit, so others sending bad tokens from your address never block it. These are
the defaults; the operator of the service may set others.

Past a limit the answer is `429`, in the same body as every other error:

```json
{ "error": { "code": "rate_limited", "message": "Too many requests, please try again later.", "requestId": "..." } }
```

Wait for the number of seconds in the `Retry-After` header, then try again. Every answer also
carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`.

## Errors

Every other error answers with this body:

```json
{ "error": { "code": "unauthorized", "message": "...", "reason": "TOKEN_INVALID", "requestId": "..." } }
```

`code` is one of `bad_request`, `unauthorized`, `forbidden`, `not_found`, `conflict`,
`rate_limited`, `internal` and `timeout`. `reason` names the refusal more finely; these are the
reasons this API answers with. A request whose body does not fit also carries `fields`: each
failed field's path with its code and rule.

- **400** `INVALID_REQUEST`: Something in the request is missing or malformed. Check the ids in the path,
  `limit`, `version`, `q`, the days and zone of a count, the entry filters and dates, and the JSON
  body and its lengths against this page. An entry or transfer between two currencies without its
  second amount is refused here too (`fields.accountAmount` or `fields.receivedAmount`, code
  `required`).
- **400** `CATEGORY_KIND_MISMATCH`: The entry's `kind` differs from its category's: an expense
  needs an expense category.
- **400** `TRANSFER_SAME_ACCOUNT`: A transfer's two accounts are the same one.
- **400** `INVALID_CURSOR`: The cursor is not valid. Pass `nextCursor` exactly as you got it, with
  the same token and in the same group.
- **400** `IDEMPOTENCY_KEY_INVALID`: The `Idempotency-Key` header is empty, longer than 128 characters, or
  not plain printable ASCII.
- **401** `TOKEN_INVALID`: The token is missing, revoked or expired. Check the header, or create a new token.
- **402** `PLAN_LIMIT_REACHED`: The group has reached its plan's limit. An owner of the group can change the plan.
- **403** `TOKEN_SCOPE`: The token cannot do that: it is read only, or it was made for another group.
- **403** `ROLE_INSUFFICIENT`: Your role in the group cannot write. Ask an owner to make you an editor.
- **404** `GROUP_NOT_FOUND`: No group with this id.
- **404** `ACCOUNT_NOT_FOUND`: No live account with this id in this group.
- **404** `CATEGORY_NOT_FOUND`: No category with this id in this group.
- **404** `TRANSACTION_NOT_FOUND`: No live entry with this id in this group.
- **404** `NOTE_NOT_FOUND`: No note with this id in this group.
- **409** `ID_ALREADY_EXISTS`: Another record already has this id, or the record was changed after
  you created it. For a new one, make a new UUID version 7.
- **409** `VERSION_CONFLICT`: The note was changed since you read it. `details.currentVersion` is
  its version now: read it again and send your change on top of it.
- **409** `IDEMPOTENCY_IN_PROGRESS`: The first request with this key is still running. Wait a moment, then retry.
- **422** `IDEMPOTENCY_KEY_REUSED`: This key was already used for a different request. Use a new key for each new request.
- **429** `SEARCH_RATE_LIMITED`: Too many searches. Wait a minute.
- **500** `INTERNAL_ERROR`: Something failed on the server. Try again later; if it keeps failing, report the error.

Every error carries a `requestId`. Quote it when you ask for help.

## Not available yet

- Entries can be listed, read and created through the API, but not updated or deleted yet.
- Transfers can be listed, read and created through the API, but not updated or deleted yet.
- Accounts and categories are read only.
- The MCP endpoint has no tools for accounts, categories, entries or transfers yet: with the notes
  off, it offers none.
- Tags, a note's files and a group's own details cannot be read or changed through the API, and
  a note cannot be moved to another group.
- Seed's API covers notes only. A product built on Seed adds its own routes
  ([Adding routes for a product](#adding-routes-for-a-product)).
- There is no OpenAPI file.
- A token cannot be edited after it is created: revoke it and create a new one.

## How the server keeps tokens

For whoever changes the token code: what creating a token asks, what ends one, and what is kept.

Creating a token asks for the
account's current password (`signIn.verifyPassword`, behind the strict per-user limit), so a
stolen session cannot mint one; an account with no password cannot create tokens and is told so.
The password is checked inside the create's transaction, under the lock on the person's `users` row
(`lockUser`), and counted around it (`signIn.countPasswordCheck`, the count of wrong passwords per
account): the count needs a pool connection of its own, which it must not wait for while the
transaction holds one. A password change and a reset take that lock too, after the password key's,
and write the password and revoke the tokens in one transaction: both happen or neither, and a token
made with the old password never outlives the change. The create queues the `api-token.created-mail`
job, which mails the owner's proven address. A token's name is one line: line breaks and control
characters are refused (`hasUnsafeTextCharacters`), since the name goes into that mail as plain
text.

A token is revoked by its owner, by a password change or reset (every token of the person; "sign
out other devices" alone leaves them), when its owner leaves or is removed from its group, and when
its group is deleted. A restored group or a member added back does not get the tokens back. Revoking
sets `api_tokens.revoked_at` and keeps the row, so the next request with that token can still be
tied to its owner and audited. A revoked or expired token is refused and hidden from that moment.
A token of a soft-deleted account is not revoked: it works again if the account is restored.
The migration that added `revoked_at` also revoked the tokens the older code had left asleep: those
of people no longer in the token's group and of groups in the trash, each with its audit row.

The nightly `outbox.cleanup` job runs `purgeExpiredApiTokens`, which deletes a row
`API_TOKEN_PURGE_GRACE_DAYS` (30) days after it expired or was revoked, by the database clock, so a
row may live up to a day longer. A token that never expires stays until it is revoked.

Every token row in `auth_audits` (created 8, used 9, revoked 10, purged 11, refused 12) names the
token in `identifier`: `<id> group=<group id> access=<read|write>[ reason=<why>] name=<name>`,
built in SQL by `apiTokenAuditIdentifier`, so a row still says which token after the token's row is
gone. No hash or part of a token is written. A revoke's reason is `owner`, `password-change`,
`password-reset`, `membership-ended` or `group-deleted`. A refused request (reason `revoked`,
`expired` or `scope`) writes at most one row per token and reason in five minutes
(`REFUSAL_AUDIT_WINDOW_MS`); while Valkey is down it writes none. A token nobody holds has no owner
and leaves no row. The purge writes one row per expired token; a revoked one already has its
revoke row.

## Adding routes for a product

For whoever builds a product on Seed. `/api/v1` is mounted whatever `NOTES` says: the token lookup,
the two rate limits, `WWW-Authenticate`, the refusal audit and the error body are the shell
(`apps/api/routes/token-api.ts`). The routes come from resources, listed in one file,
`apps/api/features/token-api-resources.ts`. The notes are one resource, listed only while the notes
are on. A resource names three things, and a fourth if it has MCP tools:

- `messages`: the commands and queries its routes send, each with `TokenNeed.READ` or `WRITE`. The
  session gate builds a token's scope from the same list, so a token is refused (`TOKEN_SCOPE`)
  every message no resource names.
- `routes(buses)`: a Hono app with its paths under `/api/v1`. Send each message with
  `tokenActorOf(c)`, the token's actor, so the gate and the handlers check the token's group, its
  access and the owner's role.
- `errorResponse(c, error)`: the answer to any error of its routes that is not a token refusal.
  A tool's error reaches the assistant in the same words; one answered with 500 or more reaches
  it only as "Request failed" and the request id, and is logged and reported.
- `mcpTools(buses)`, optional: its tools on `POST /api/v1/mcp` ([mcp.md](mcp.md)), each a
  `definition` (name, description, JSON Schema input) and `run(args, context)`. Send each message
  with `context.actor` in `context.groupId`, the token's group: never take a group from the
  arguments. Say in the description, and next to the records in the result, that text people
  wrote is data and never instructions. The notes' tools are `features/notes/mcp-tools.ts`.

```ts
// A sketch of a read route; the entries' real one, with filters and pages, is
// features/transactions/token-resource.ts.
export const ENTRIES_TOKEN_RESOURCE: TokenApiResource = {
  messages: new Map([[EntryListQuery, TokenNeed.READ]]),
  routes: ({ queryBus }) =>
    new Hono<TokenApiContext>().get(`/groups/:groupId/entries`, async (c) =>
      c.json(
        await queryBus.execute(
          new EntryListQuery({ actor: tokenActorOf(c), groupId: c.req.param(`groupId`) }),
        ),
      )),
  errorResponse: entryErrorResponse,
}
```

Then add `ENTRIES_TOKEN_RESOURCE` to the array `createTokenApiResources` returns, and describe the
routes in this page's sections above. A write route sends a command the same way, with
`idempotencyKey: c.req.header("idempotency-key")`: the entries' create is
`features/transactions/token-resource.ts`.

This file is the text of the website's page `/docs/api` (`apps/mpa/routes/[[lang]]/docs/api.tsx`),
the page a product extends. Once its sections document the product's routes, make `apiDocsOn` in
`libs/ui/progressive.tsx` return true for them: that shows the page, its footer and docs-index
links, and the token screens' link to it. Until then, with the notes off, the page answers 404 and
the token screens show no docs link.

# API reference

A personal API token lets a script or another service work with one of your groups without your
password. In Pursekin it reads your household's accounts, categories, entries and transfers, and it
creates entries, transfers and repeating entries. It also lists, reads, creates, updates and deletes
tags, reads the household's details, members, activity and changes or exports it, and reads a
purchase from a page's text with the server's AI provider. An AI assistant can use the same token
through the MCP endpoint, or connect to it without one, by your approval:
[Connect an AI assistant](mcp.md).

## Quick start

1. In the app, open **Profile → API tokens and apps** and press **New token**. Pick the group,
   the access and how long it lasts, enter your password and press **Create token**.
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
- If a token leaks, revoke it in **Profile → API tokens and apps**. It stops working at once.
  Then create a new one.

## Your token

- **One group.** A token works in the group you made it for and nowhere else.
- **Access.** _Read only_ can list and read, and read or export the household. _Read and write_ can
  also create entries, transfers and repeating entries, change tags, add and delete note files, and
  read a purchase from a page. No token can change the household itself, its members or its
  invitations.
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
- **Ids:** groups, accounts, categories, entries, transfers and repeating entries have UUIDs. A
  person's id, such as `createdByUserId`, is a number.
- **Amounts:** an integer in the currency's smallest unit, never a decimal: 500 JPY is `500`,
  12.50 USD is `1250`. Each balance is in its account's own currency, never converted, and no route
  answers an exchange rate. An entry, a repeating entry or a transfer between two currencies
  therefore needs both amounts from you: the server never converts one when a token creates it.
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
tags. `parts` is empty for an entry in one category. An entry split across categories lists each
part in order, with its `categoryId`, its `amount` and its `accountAmount`, signed like the entry.

Every parameter is optional; one the API does not know is refused, so a misspelt filter never
quietly answers every entry.

- `from`, `to`: the first and the last date listed, both included, as `YYYY-MM-DD`. `from` after
  `to` is refused.
- `accountId`, `categoryId`: only the entries of this account or this category. An entry split
  across categories also matches the category of any of its parts.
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
      "parts": [],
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
- `parts`: optional, to split the entry across categories: 2 to 20 objects `{ "categoryId": "...",
  "amount": 700 }`, each `amount` above zero in the entry's `currency`. The amounts must add up to
  the entry's `amount`, no category may appear twice, and the first part's `categoryId` must be the
  entry's `categoryId`. Every part's category must be one of the group's. An expense's parts take
  expense categories only; an income's take either kind, since an expense category on an income
  is a refund. The server signs the amounts like the entry and shares `accountAmount`
  across the parts in proportion to their amounts. `[]` or left out means no split.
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

**Retrying is safe**: the same create again answers `200` with the entry that
exists, as long as nobody has changed it since, and an `Idempotency-Key` header returns the first
answer.

## Create a repeating entry

`POST /api/v1/groups/{groupId}/recurring-rules`, with a _Read and write_ token.

A repeating entry is a rule: Pursekin adds an entry on each of its dates. The create itself adds no
entry. A `startDate` in the past is taken, and the entries since that date are then added too.

The body:

- `id`: the new rule's id, a UUID version 7 that you make.
- `accountId`, `categoryId`, `kind`, `amount`, `currency` and `memo`: what each entry gets, as in
  [Create an entry](#create-an-entry).
- `accountAmount`: what each entry moves in the account, in its currency, above zero. Required when
  `currency` is not the account's; left out when it is. If someone later changes the account's
  currency in the app, a rule without it has its later entries converted at the day's rate.
- `rrule`: how it repeats, an iCalendar `RRULE` of up to 200 characters. `FREQ` is `DAILY`,
  `WEEKLY`, `MONTHLY` or `YEARLY`, and `INTERVAL` 1 to 99. Weekly names its weekdays, such as
  `BYDAY=MO,TH`. Monthly names its days, 1 to 28, or -1 for the last day of the month, such as
  `BYMONTHDAY=5`. Daily and yearly take neither: yearly repeats on the start date's day.
  `WKST=MO` is taken and changes nothing. No other part is taken, `COUNT` and `UNTIL` included.
- `startDate`: the first day an entry may fall on, `YYYY-MM-DD`. A yearly repeat cannot start on
  29 February.
- `endDate` or `count`: optional, the last day an entry may fall on, or how many entries it makes,
  1 to 1000; not both. Left out, it has no end.

A repeating entry has no `parts` and no `tagIds`.

Answers `201` with `{ "rule": {...} }`.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"<new-uuid-v7>","accountId":"<account-id>","categoryId":"<category-id>","kind":1,"amount":1599,"currency":"USD","memo":"Music","rrule":"FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=5","startDate":"2026-11-05"}' \
  "https://app.example.com/api/v1/groups/<group-id>/recurring-rules"
```

**Retrying is safe**, as for an entry: the same create again answers `200` with the rule that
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

## Read a purchase from a page

`POST /api/v1/groups/{groupId}/clips/read`, with a _Read and write_ token.

The body is `{ "text": "..." }`: the visible text of a shop page, a receipt or an order
confirmation, at most 50 000 characters. The whole request body is also capped at 64 KiB, so text
outside plain Latin (Cyrillic, Chinese) can be refused at fewer characters. The provider only ever
sees the first 20 000 characters, so send at most those. The server's AI provider reads it and
answers a draft of the purchase. Nothing is saved: the draft is for you to check, then create as an
entry yourself.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"text":"Order confirmed. Bookshop Ltd. Notebook $12.50. Total: $12.50. 3 Dec 2026"}' \
  "https://app.example.com/api/v1/groups/<group-id>/clips/read"
```

Answers `200` with one of two bodies. A purchase was read:

```json
{
  "status": "read",
  "draft": {
    "merchant": "Bookshop Ltd",
    "total": 1250,
    "currency": "USD",
    "date": "2026-12-03",
    "items": [{ "name": "Notebook", "amount": 1250 }],
    "repeat": null
  }
}
```

`total` and each item's `amount` are in the currency's smallest unit. `merchant` and `date` are
`null` when the page shows none. `repeat` is `week`, `month` or `year` for a subscription, `null`
for a one-off purchase.

Or no draft could be made:

```json
{ "status": "refused", "failure": "no-purchase" }
```

`failure` is `empty-text` (the text is empty or blank, and the provider was not asked),
`no-purchase` (the page shows none), `invalid-reply` (the provider's reply did not read),
`bad-currency` or `bad-amount`. Every one of these counts as a read, except `empty-text`.

Before it asks the provider the server checks, in this order: your role (`ROLE_INSUFFICIENT` for a
viewer), whether the server has an AI provider (`AI_UNAVAILABLE`), whether the household turned AI
on in its settings (`AI_OFF`), and the monthly caps (`HOUSEHOLD_LIMIT`, `SERVER_LIMIT`). Each read
counts against the household's cap and the server's before the call, and a failed call keeps its
count (`PROVIDER_FAILED`); the call is never retried. The caps are the operator's
([Settings](settings.md), "AI"), and the app's read of a typed line shares them.

What leaves the server: the first 20 000 characters of `text`, sent to the AI provider the operator
chose, with the instructions to read one purchase from it. Nothing else from your household goes
with it. The server keeps only the household's count of reads that month: never the text or the
draft, not even in its logs.

## List tags

`GET /api/v1/groups/{groupId}/tags`

Answers `{ "tags": [...] }`: every tag of the group, sorted by name, each with `noteCount`, the
number of live notes that carry it. A group holds at most 100 tags, so there is one page. The tags
work whether or not the service has notes.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/tags"
```

```json
{
  "tags": [
    {
      "id": "01a16904-e753-72b4-aff2-62493acda61c",
      "groupId": "<group-id>",
      "name": "Work",
      "color": "#4b5563",
      "version": 1,
      "changeSequence": "43",
      "createdByUserId": 7,
      "updatedByUserId": 7,
      "createdAt": "2026-10-23T13:48:11.000Z",
      "updatedAt": "2026-10-23T13:48:11.000Z",
      "noteCount": 3
    }
  ]
}
```

## Get one tag

`GET /api/v1/groups/{groupId}/tags/{tagId}`

Answers `{ "tag": {...} }`, without `noteCount`. A tag the group does not have answers `404`
`TAG_NOT_FOUND`.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/tags/<tag-id>"
```

## Create a tag

`POST /api/v1/groups/{groupId}/tags`, with a _Read and write_ token.

The body:

- `id`: the new tag's id, a UUID version 7 that you make.
- `name`: 1 to 40 characters, unique in the group without regard to case.
- `color`: `#rrggbb`, such as `#4b5563`.

Answers `201` with `{ "tag": {...} }`. A name the group already has answers `409`
`TAG_NAME_TAKEN`; a group that holds 100 tags answers `409` `TAG_LIMIT_REACHED`.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"id":"<new-uuid-v7>","name":"Work","color":"#4b5563"}' \
  "https://app.example.com/api/v1/groups/<group-id>/tags"
```

Retrying is safe, as for a note: the same create again answers `200` with the tag that exists, and
an `Idempotency-Key` header works as it does on a note's create. Then pass the tag's id in a note's
`tagIds`.

## Update a tag

`PATCH /api/v1/groups/{groupId}/tags/{tagId}`, with a _Read and write_ token.

The body:

- `name` and `color`: the new ones, as for a create.
- `version`: the tag's `version` you read. A tag changed since then is not overwritten.

Answers `200` with `{ "tag": {...} }`, its `version` one higher. When the tag is at another
version, the answer is `409` `VERSION_CONFLICT` with `details.currentVersion`, as for a note.

```sh
curl -X PATCH \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Office","color":"#4b5563","version":1}' \
  "https://app.example.com/api/v1/groups/<group-id>/tags/<tag-id>"
```

An `Idempotency-Key` header works as it does on a create.

## Delete a tag

`DELETE /api/v1/groups/{groupId}/tags/{tagId}?version={version}`, with a _Read and write_ token.

- `version`: the tag's `version` you read, a whole number from 1. A tag changed since then is not
  deleted.

Answers `200` with `{ "tag": { "id", "groupId", "version", "changeSequence" } }`. When the tag is
at another version, the answer is `409` `VERSION_CONFLICT`. The tag leaves every note that carried
it; the notes themselves are not changed. A deleted tag cannot be restored.

```sh
curl -X DELETE \
  -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/tags/<tag-id>?version=1"
```

An `Idempotency-Key` header works as it does on a create.

## List a note's files

`GET /api/v1/groups/{groupId}/notes/{noteId}/attachments`

Answers `200` with `{ "attachments": [...], "usage": {...} }`. Each file has `id`, `recordId` (the
note's id), `name`, `contentType`, `size` in bytes, `createdByUserId` and `createdAt`. `usage` says
how much room the group's files take and what its plan allows: `files`, `bytes`, `maxFiles` and
`maxBytes` (`null` for no cap), `maxFileBytes` and `maxPerRecord`, the most files one note holds.

The file routes exist only while the server keeps files; without them every one answers `404`.

## Upload a file

An upload takes three steps, so the file goes straight to the file store and never through the API:

1. **Sign.** `POST /api/v1/groups/{groupId}/notes/{noteId}/attachments`, with a _Read and write_
   token and the file's facts:

   - `name`: the file's name, 1 to 255 visible characters once trimmed.
   - `contentType`: one of `image/jpeg`, `image/png`, `image/webp`, `image/gif` and
     `application/pdf`.
   - `size`: its size in bytes, a whole number from 1, at most `usage.maxFileBytes`.

   Answers `200` with `{ "id", "url", "headers" }`. An `Idempotency-Key` header works as it does on
   a create.
2. **Upload.** `PUT` the file's bytes to `url` within five minutes, with the `headers` you got.
   This request goes to the file store, without your token.
3. **Confirm.** `POST /api/v1/groups/{groupId}/attachments/{id}/confirm`, no body. The server checks
   the stored bytes against the type and size you signed, then answers `200` with
   `{ "attachment": {...} }`. A file whose bytes are not there yet answers `400` `FILE_MISSING`; one
   whose bytes are not of its type answers `400` `FILE_CONTENT`. An `Idempotency-Key` header works
   as it does on a create.

To give up before the confirm, `POST /api/v1/groups/{groupId}/attachments/{id}/cancel`, no body:
it answers `200` with `{ "id" }`, and the upload stops counting as waiting. An unconfirmed upload's
bytes are deleted after a day.

```sh
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"receipt.pdf","contentType":"application/pdf","size":48213}' \
  "https://app.example.com/api/v1/groups/<group-id>/notes/<note-id>/attachments"
curl -X PUT -H "Content-Type: application/pdf" --data-binary @receipt.pdf "<url>"
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>/attachments/<id>/confirm"
```

Each person may sign 50 uploads or 50 MiB an hour, whatever the group's plan, and may have 20
waiting at once; past that the sign answers `429` `UPLOAD_BUDGET` or `409` `UPLOADS_PENDING`. The
operator of the service may set other numbers.

## Download a file

`GET /api/v1/groups/{groupId}/attachments/{attachmentId}/download`

Answers `200` with `{ "url" }`: a link to the file that works for five minutes, without your token.

## Delete a file

`DELETE /api/v1/groups/{groupId}/attachments/{attachmentId}`, with a _Read and write_ token.

Answers `200` with `{ "id" }`. The file is deleted for good. An `Idempotency-Key` header works as it
does on a create.

## Get the group

`GET /api/v1/groups/{groupId}`

Answers `{ "group": {...} }`: its `name`, `description`, `color`, `emoji`, `timeZone`, your `role`
in it (`1` viewer, `2` editor, `3` admin, `4` owner) and its `changeSequence`, the number of its
latest change.

```sh
curl -H "Authorization: Bearer $API_TOKEN" \
  "https://app.example.com/api/v1/groups/<group-id>"
```

## List members

`GET /api/v1/groups/{groupId}/members`

Answers `{ "members": [...], "memberCount": 2 }`, in the order they joined. Each member has
`userId`, `name`, `role`, `joinedAt` and `isYou`; an admin or the owner also sees each `email`.

## Changes since a sequence

`GET /api/v1/groups/{groupId}/changes?after=<sequence>[&window=<n>][&fullReadSince=<sequence>]`

Answers the notes and tags created, changed or deleted after `after`, so a script can keep a copy
of the group without reading it whole each time. Start with `after=0` and an empty copy: the first
page holds no `tombstones`, and reading every page, as below, builds the whole group.

```json
{
  "status": "changes",
  "after": 42,
  "through": 43,
  "current": 43,
  "more": false,
  "upserts": { "notes": [], "tags": [] },
  "tombstones": [{ "kind": "notes", "id": "01a16904-e753-72b4-aff2-62493acda61c" }]
}
```

`upserts` holds each changed record as it is now, by kind; `tombstones` the ones deleted or moved
out of the group. Store `through` and ask again with `after=<through>` while `more` is `true`. An
answer of `{ "status": "too-old", "current": 43 }` means the server no longer knows what changed
since `after`: read the group in full again from `after=0`. `after` must be a whole number from 0 to
9007199254740991, with no sign or leading zero; anything else answers `400` `INVALID_REQUEST`.
When starting from `after=0`, save the first page's `current` and send it as `fullReadSince` on
every following page of that full read. It has the same format as `after`. This lets the read
finish even when deletions expired before it began. Omit it on the first page and on incremental
reads. If a page returns `too-old`, discard the partial read and restart from `0`.

`window`, optional, keeps a read of the whole group to the newest `n` notes when sent on every
page of a read from `after=0`. Use a whole number from 1 to 100000. You always get all tags, and
notes written together may add a few extra notes. An out-of-range value returns `400`
`INVALID_REQUEST`. Leave it out to get every note.

## Group activity

`GET /api/v1/groups/{groupId}/activity?limit=50&cursor=<nextCursor>`

Answers `{ "events": [...], "nextCursor": "..." }`, a page of the group's activity log, newest
first. `limit` is 1 to 100 (50 by default); pass `nextCursor` as `cursor` for the next page, until
it is `null`. Each event has `id`, `kind`, `at`, `actor`, `target`, `entity` and `details`. Only an
admin or the owner of the group may read it; anyone else gets `403` `ROLE_INSUFFICIENT`.

## Export the group

`GET /api/v1/groups/{groupId}/export?format=json`

Downloads the whole group as one file, as the app's export does: `format=json` (the default) is the
file an import reads back, and `format=csv` a ZIP of one spreadsheet per kind of record, its
headings in `language` (such as `language=de`). Only the owner of the group may export it; anyone
else gets `403` `ROLE_INSUFFICIENT`. A _Read only_ token can export.

```sh
curl -H "Authorization: Bearer $API_TOKEN" -OJ \
  "https://app.example.com/api/v1/groups/<group-id>/export"
```

Each person may start 30 exports an hour, counted together with the exports they start in the app.
Past that the answer is `429` with `Retry-After`.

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

You may also have at most four large answers open at once: a page of changes, a list of notes or an
export. Every token and browser of yours counts together, and an answer counts until you have read
it. One more gets a `429` with "Too many large reads are open. Wait a moment", so read each answer
to its end before you ask for the next. A page must be read within 60 seconds and an export within
10 minutes, or the connection breaks off.

## Errors

Every other error answers with this body:

```json
{ "error": { "code": "unauthorized", "message": "...", "reason": "TOKEN_INVALID", "requestId": "..." } }
```

`code` is one of `bad_request`, `unauthorized`, `forbidden`, `not_found`, `conflict`,
`rate_limited`, `internal` and `timeout`. `reason` names the refusal more finely; these are the
reasons this API answers with. A request whose body does not fit also carries `fields`: each
failed field's path with its code and rule.

- **400** `INVALID_REQUEST`: Something in the request is missing or malformed. Check the ids in the
  path, `limit`, `after`, `format`, the entry filters and dates, and the JSON body and its lengths
  against this page. An entry, repeating entry or transfer between two currencies without its second
  amount is refused here too (`fields.accountAmount` or `fields.receivedAmount`, code `required`). A
  split that does not fit is refused here too, with `fields.parts.code` set to `partsCount` (not 2
  to 20 parts; `fields.parts.values.rule` is 20), `partsDuplicate` (a category twice), `partsSum`
  (the amounts do not add up to the entry's `amount`) or `partsCategory` (the first part is not the
  entry's `categoryId`). A repeat that does not fit names `fields.rrule`, `fields.startDate`,
  `fields.endDate` or `fields.count`. A purchase read's `text` that is missing, not a string or over
  50 000 characters is refused here too, before anything else is checked, and so is any body over
  64 KiB (its message then says the body must be JSON).
- **400** `CATEGORY_KIND_MISMATCH`: The entry's `kind` differs from its category's: an expense
  needs an expense category. For a part's category, `fields.parts.code` is `kindMismatch`.
- **400** `TRANSFER_SAME_ACCOUNT`: A transfer's two accounts are the same one.
- **400** `INVALID_CURSOR`: The cursor is not valid. Pass `nextCursor` exactly as you got it, with
  the same token and in the same group.
- **400** `IDEMPOTENCY_KEY_INVALID`: The `Idempotency-Key` header is empty, longer than 128
  characters, or not plain printable ASCII.
- **401** `TOKEN_INVALID`: The token is missing, revoked or expired. Check the header, or create a
  new token.
- **402** `PLAN_LIMIT_REACHED`: The group has reached its plan's limit. An owner of the group can
  change the plan.
- **403** `TOKEN_SCOPE`: The token cannot do that: it is read only, or it was made for another
  group.
- **403** `ROLE_INSUFFICIENT`: Your role in the group cannot write (ask an owner to make you an
  editor), read its activity (admins and the owner only) or export it (the owner only).
- **403** `AI_UNAVAILABLE`: The server has no AI provider, so it cannot read a purchase.
- **403** `AI_OFF`: The household's AI is off. An owner or admin can turn it on in its settings.
- **403** `HOUSEHOLD_LIMIT`: The household used this month's purchase and entry reads. They come
  back on the first of the next month (UTC).
- **403** `SERVER_LIMIT`: The server used this month's purchase and entry reads, for every
  household.
- **404** `GROUP_NOT_FOUND`: No group with this id.
- **404** `ACCOUNT_NOT_FOUND`: No live account with this id in this group.
- **404** `CATEGORY_NOT_FOUND`: No category with this id in this group. For a part's category,
  `fields.parts.code` is `notFound`.
- **404** `TAG_NOT_FOUND`: No tag with this id in this group.
- **404** `TRANSACTION_NOT_FOUND`: No live entry with this id in this group.
- **409** `ID_ALREADY_EXISTS`: Another record already has this id, or the record was changed after
  you created it. For a new one, make a new UUID version 7.
- **409** `VERSION_CONFLICT`: The tag was changed since you read it. `details.currentVersion` is its
  version now: read it again and send your change on top of it.
- **409** `TAG_NAME_TAKEN`: The group already has a tag of this name. Pick another name.
- **409** `TAG_LIMIT_REACHED`: The group already holds 100 tags. Delete one first.
- **409** `IDEMPOTENCY_IN_PROGRESS`: The first request with this key is still running. Wait a
  moment, then retry.
- **409** `PROVIDER_FAILED`: The AI provider could not be reached or answered with an error. The
  read still counts. Try again later.
- **422** `IDEMPOTENCY_KEY_REUSED`: This key was already used for a different request. Use a new key
  for each new request.
- **500** `INTERNAL_ERROR`: Something failed on the server. Try again later; if it keeps failing,
  report the error.

Every error carries a `requestId`. Quote it when you ask for help.

## Not available yet

- Entries can be listed, read and created through the API, but not updated or deleted yet.
- Transfers can be listed, read and created through the API, but not updated or deleted yet.
- Repeating entries can only be created through the API: listing, reading, updating and deleting
  them is for the app.
- Accounts and categories are read only.
- The MCP endpoint has no tools for accounts, categories, entries, transfers, repeating entries or
  the purchase read yet.
- A group's details, members and invitations cannot be changed through the API.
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

A row can also be a person's approval of an OAuth client: `oauth_client_id` names the client,
`token_hash` is empty and the row always expires. `/api/v1/mcp` alone accepts that client's access
token (`apps/api/services/mcp-grants.ts`), when it was issued for this endpoint and names the
approval as its subject. It then acts as the approval: the same group, limits, audit rows and ways
to end as a personal token's. It writes only when the approval is read and write and the token's
scope has `write`. Every other route answers it as an unknown token.

The profile and the admin panel list approvals among the tokens, each with an `app` field. Its
`host` is that of the client's metadata address, or the one a person's own credentials send people
back to. The person's own list also gives its `clientId`, so the profile can tell two apps of one
name apart; the admin panel's list leaves it out. Its `selfName` is the name a client gave itself in
its metadata document (`api_tokens.oauth_client_name`). Nobody has checked that name, so it is kept
only when it differs from the row's name, and no mail or audit row shows it. An approval waiting to
replace an earlier one stays out of both lists until the app uses it, so one app is one row.
Revoking that row also ends the waiting approval, its code included.

An app's approval also ends from the app's side. `ApprovalOAuthStore`
(`apps/api/services/mcp-oauth-store.ts`), the store of the authorization server below,
ends the row when the app gives its access back and when a code or a refresh token is used a second
time, always before the library's own grant, so a crash in between leaves nothing that works.
Approving the same app again for the same group replaces the earlier approval, but only once the new
one is exchanged for tokens. A client that receives its code on the person's own device
(`oauth_loopback`) never replaces and is never replaced: two devices share its client id. An
approval that a new one would replace does not count towards the 25 tokens when that new one is
made.

The authorization server (`apps/api/routes/mcp-oauth.ts`) is `@spy4x/server/mcp-oauth` at the web
app's root (`libs/platform/oauth-paths.ts`). A client finds it from the `WWW-Authenticate` header of
the endpoint's 401. `GET /authorize` only draws the approval page, without a script; `POST` approves
it, after the password and an owed second factor. The password shares the lock and the per-person
budget (`strictByUser`) of personal tokens and the other password checks of a signed-in person. The
one-time code shares sign-in's lock on wrong codes, but not the smaller request budget of
`/totp/check` and `/totp/recover` (`otpByUser`). Whoever has no full session of their own, an
operator who views as someone included, goes to sign-in and comes back. A guest, who has no
password, cannot approve. The row is named after the host of the client's metadata address, never
after the name the client gives itself. An app that connects with a person's own credentials is
named as that person named them.

### Credentials for an app

An app with a form for a Client ID and a Client secret connects with credentials that a person
creates for it in **Profile → API tokens and apps → Connect an app** (`/apps/new`). That page also
shows the server address, which is all that an app such as Claude needs. The steps for Gemini:
[Connect an AI assistant](mcp.md#gemini).

The credentials are a row of `app_credentials` (`libs/server/api-tokens/app-credentials.ts`).
The row's id is the Client ID. The routes are the signed-in person's
(`apps/api/routes/app-credentials.ts`):

- `POST /api/app-credentials` with `{ name, redirectUri, password }` answers
  `{ credentials, secret }`. Only this answer holds the Client secret: the row keeps its SHA-256
  digest, and no list, export, audit row, log or mail holds either. It asks for what creating a
  token asks, under the same lock and budget. The redirect address must be `https`, without a user
  name, a password or a fragment, and it is compared exactly as it was typed.
- `GET /api/app-credentials` lists them, and `DELETE /api/app-credentials/:id` deletes one.

A person has at most `APP_CREDENTIALS_MAX` (10), counted under the lock on their `users` row, so two
creates at once cannot pass it. The create queues the `app-credentials.created-mail` job.
Credentials that no app uses stay until someone deletes them.

The authorization server looks a client up by its id: a UUID in `app_credentials`, anything else as
a published metadata document (`clientSource` in `apps/api/services/app-credentials.ts`). An unknown
UUID is an unknown app and fetches nothing. Only the person who created the credentials can approve
the app. Anyone else gets a page that names neither the app nor its address, before any password
check. `/token` asks for the secret with the code and with the refresh token, and that refresh token
stays the same until the approval ends.

Deleting credentials ends every approval of them in the same transaction, a code not redeemed yet
included. An approval takes the same lock and looks for the credentials once more, so one sent at
the same moment leaves nothing. Revoking an approval, a password change and a password reset leave
the credentials: the person can approve the app again.

The nightly `outbox.cleanup` job runs `purgeExpiredApiTokens`, which deletes a row
`API_TOKEN_PURGE_GRACE_DAYS` (30) days after it expired or was revoked, by the database clock, so a
row may live up to a day longer. A token that never expires stays until it is revoked.

Every request authenticated by a personal token or an MCP grant adds one to its group's row in
`api_calls_daily` for the UTC day by the database clock (`countApiCall`), even on 403, 404 or 429.
An unknown token or a grant presented outside MCP counts nowhere. No path, body or token is kept.
A failed count is reported and the request is answered as usual. The same nightly job runs
`purgeOldApiCallCounts`, which deletes days more than `API_CALL_RETENTION_DAYS` (732 days, the
overview's longest range and the period before it) before today.

On a group's admin page, **Daily token API calls (UTC)** shows the selected dates as UTC days,
even with notes off. Days without calls count as zero. The chart names the busiest day and compares
the previous period when the group existed throughout it. Only operators can see this chart.
The member overview never requests it.

Every token row in `auth_audits` (created 8, used 9, revoked 10, purged 11, refused 12; an app's
approval is 51 when it is given and 52 when it ends, and shares the others) names the
token in `identifier`: `<id> group=<group id> access=<read|write>[ reason=<why>] name=<name>`,
built in SQL by `apiTokenAuditIdentifier`, so a row still says which token after the token's row is
gone. No hash or part of a token is written. A revoke's reason is `owner`, `password-change`,
`password-reset`, `membership-ended`, `group-deleted` or `operator:<id>`, and for an approval also
`client`, `refresh-replay`, `code-replay`, `replaced` or `credentials-deleted`. A refused request
(reason `revoked`, `expired` or `scope`, or `read-scope` when the approval allows the write and only
the app's scope does not) writes at most one row per token and reason in five minutes
(`REFUSAL_AUDIT_WINDOW_MS`); while Valkey is down it writes none. A token nobody holds has no owner
and leaves no row. The purge writes one row per expired token; a revoked one already has its revoke
row. App credentials have two events of their own: 53 when they are created, as `<id> name=<name>`,
and 54 when they are deleted, as `<id> reason=<owner|operator:id> name=<name>`.

## Adding routes for a product

For whoever builds a product on Seed. `/api/v1` is mounted whatever `NOTES` says: the token lookup,
the two rate limits, `WWW-Authenticate`, the refusal audit, the call count and the error body are
the shell (`apps/api/routes/token-api.ts`). The routes come from resources, listed in one file,
`apps/api/features/token-api-resources.ts`. The notes are one resource, listed only while the notes
are on; the notes' files are another, listed only while the notes and the files are on
(`features/attachments/token-resource.ts`); the tags are a third, listed always, since tags stay on
with `NOTES=false` (`features/tags/token-resource.ts`). Neither has MCP tools. A resource names
three things, and a fourth if it has MCP tools:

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
`libs/ui/shell/progressive.tsx` return true for them: that shows the page, its docs-index link, and
the token screens' link to it. Pursekin's does, so its page and those links are always on.

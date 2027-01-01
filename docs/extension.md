# The Clipper, a Chrome extension

The Clipper saves an online purchase to a household in one click. On an order confirmation or a
receipt, a person opens the extension's popup. The server's AI reads the page's visible text into a
prefilled expense: the amount, the currency, the date and the shop as the memo. On a subscription's
billing page it offers a repeating entry instead of one entry. The person checks it and presses Add
transaction. It talks to the server only through the
[API reference](token-api.md), with a personal API token, so it needs no route of its own.

The code is in `apps/extension`: a Manifest V3 extension whose popup is a Preact page built by Vite,
like the SPA, from the same screens in `libs/ui` and the same translations.

## Build and load it

```sh
deno task --cwd apps/extension build
```

The build writes `apps/extension/dist`. To load it in Chrome, open `chrome://extensions`, turn on
Developer mode, choose Load unpacked and pick that folder. After a new build, press the reload
arrow on the extension's card.

`deno task --cwd apps/extension check` type-checks the popup and its Vite config.

## Connect

The popup's first screen asks for three things:

- **Server**: `https://app.pursekin.com`, or the address of a self-hosted Pursekin. The extension
  may call `app.pursekin.com` from the start. For any other server, Chrome asks the person to allow
  it when they press Connect. Only `https` addresses, and `http://localhost` for development, are
  taken.
- **API token**: a token with _Read and write_ access, made in the app under Profile, API tokens.
- **Household**: the household's address in the app (any address with `/groups/<id>/` in it), or
  its bare id. A token cannot name its own household, so the person pastes it.

Connect checks all three with one call, a purchase read of empty text (`clips/read` with
`{"text":""}`). No AI provider sees it. A refusal names the field to fix: a token that is wrong,
revoked or expired, a token that can only read, a token for another household, or a household that
does not exist. Only a connection that worked is kept, in `chrome.storage.local`, never in `sync`
storage. Disconnect asks first, removes the connection with everything else kept there, and drops
the host permission of a self-hosted server. It is at the bottom of every screen except the
connect and loading screens, and cannot be pressed while an entry is being saved. While drafts are
still on the device, it asks what to do with them (below).

## What leaves the browser

The popup does nothing until it is opened. Each time it opens, it sends the drafts that wait (below)
and, to the same server, only:

1. The same empty-text read, which says whether the household's AI is on.
2. A read of the household's details, for its time zone, and the lists of accounts and categories,
   for the form. A purchase without a date gets the household's day, not the device's.
3. Only when the AI is on: the visible text of the open tab, cut to 20 000 characters, to
   `clips/read`. It is `document.body.innerText`, read while every dropdown, text area and editable
   area is hidden with transitions turned off, so neither a dropdown's options nor text typed into
   the page is in it. An editable page returns nothing. The page is put back as it was at once. No
   cookie, form field value, address, title or page markup is sent.

With the AI off for the household, or no AI on the server, the page is not read at all, and the
popup offers a blank entry. Pages Chrome does not let an extension read (`chrome://` pages, the
Web Store) get a blank entry too.

Add transaction sends the entry to `POST /entries`, with an id and an `Idempotency-Key` made once
per entry. A retry after a lost answer sends the same pair, so it never adds the entry twice.

When the page states a price per week, month or year, the form shows a switch, on from the start,
that says how the entry repeats and from which date. With it on, Add transaction sends one repeating
entry to `POST /recurring-rules` instead of the entry, with an id and a key in the same way.
Pursekin then adds the entries on their dates, from the form's date on. A split entry cannot
repeat. A repeating entry can start at most 365 days back.

The token stays in the extension's own storage and in the `Authorization` header of these calls.
It is never in an address, a message on screen or a log.

## Saving without a connection

Every Save, of an entry or a repeating one, is first written to a queue in the extension's
IndexedDB, one per server and household, and then sent. The token is never written there.

- **No connection.** The popup offers a blank entry from the account and category lists and the time
  zone of its last successful open of the same server and household. It needs one such open: before
  it, there is only the "can't open your household" screen. Add transaction then says the entry is
  kept on this device.
- **When it is sent.** Only while the popup is open: each time it opens, and when the browser
  reports the connection is back. There is no background worker. Drafts go out in the order they
  were saved, and the top of the popup says how many wait. A draft sent twice is added once, by its
  id and key.
- **What keeps it waiting.** No answer, a server error, a rate limit, a success answer that does not
  name the entry sent, or a refusal of the connection (a revoked or read-only token, a lost role, a
  household that is gone). An error the API itself reports on the same draft three times in one
  opening counts as refused; an error page from a proxy in front of it counts as no answer.
- **A refused draft** (an archived account, a plan limit) is counted at the top of the popup, where
  _See why_ in the notice goes to the _Not added_ list at the bottom. The list gives the reason,
  with Edit, which puts the draft back in the form (asking first if you changed the form), and
  Delete, which asks first. Both wait while a Save runs. A refused draft does not hold back the
  drafts after it. With it the device stores which known reason or field rule refused it, never the
  server's own error text.
- **Disconnect with drafts on the device** asks. _Keep them_ leaves them, to be sent after the same
  household is connected again. _Delete them_ removes the queue, for a shared computer. It asks the
  same when the queue cannot be read, and says so. An expired token is replaced this way:
  Disconnect, keep them, connect with the new token.

## Why the popup's calls are not blocked by CORS

The popup is an extension page, not a web page, and Chrome lets it call an origin the extension
holds a host permission for. Chrome's [network requests
guide](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) says: "A
script executing in an extension service worker or foreground tab can talk to remote servers outside
of its origin, as long as the extension requests host permissions." So the API needs no CORS header
for the extension.

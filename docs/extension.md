# The Clipper, a Chrome extension

The Clipper saves an online purchase to a household in one click. On an order confirmation or a
receipt, a person opens the extension's popup. The server's AI reads the page's visible text into a
prefilled expense: the amount, the currency, the date and the shop as the memo. The person checks
it and presses Add transaction. It talks to the server only through the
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
storage. Disconnect deletes it. It is at the bottom of every screen except the connect and loading
screens, and cannot be pressed while an entry is being saved.

## What leaves the browser

The popup does nothing until it is opened. Each time it opens, it sends to the connected server
only:

1. The same empty-text read, which says whether the household's AI is on.
2. The list of accounts and the list of categories, for the form.
3. Only when the AI is on: the visible text of the open tab, cut to 20 000 characters, to
   `clips/read`. It is `document.body.innerText`, read while every dropdown, text area and editable
   area is hidden, so neither a dropdown's options nor text typed into the page is in it. The page
   is put back as it was at once. No cookie, form field value, address, title or page markup is
   sent.

With the AI off for the household, or no AI on the server, the page is not read at all, and the
popup offers a blank entry. Pages Chrome does not let an extension read (`chrome://` pages, the
Web Store) get a blank entry too.

Add transaction sends the entry to `POST /entries`, with an id and an `Idempotency-Key` made once
per entry. A retry after a lost answer sends the same pair, so it never adds the entry twice.

The token stays in the extension's own storage and in the `Authorization` header of these calls.
It is never in an address, a message on screen or a log.

## Why the popup's calls are not blocked by CORS

The popup is an extension page, not a web page, and Chrome lets it call an origin the extension
holds a host permission for. Chrome's
[network requests guide](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests)
says: "A script executing in an extension service worker or foreground tab can talk to remote
servers outside of its origin, as long as the extension requests host permissions." So the API needs
no CORS header for the extension.

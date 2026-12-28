# Website screenshots and social images

`capture.ts` makes the product pictures of the public website and its Open Graph images. Its output
is committed: the website serves the files, nothing builds them at deploy time.

| Output                                       | What it is                                     |
| -------------------------------------------- | ---------------------------------------------- |
| `static/shots/<name>-<light\|dark>-<w>.webp` | Product screenshots, in each theme and width   |
| `static/og/<page>.png`                       | 1200×630 social card per page, from `og.html`  |
| `screenshots/.out/masters/`                  | Full-resolution PNG masters (gitignored)       |
| `screenshots/.out/cache/`                    | The two Geist fonts the cards use (gitignored) |

## Run it

1. Start the development stack with the admin panel (`admin` in `COMPOSE_PROFILES`): run
   `deno task proxy:start` and `deno task dev` from the repository root. The script talks to
   `http://app.localhost` and `http://admin.localhost`; `SHOTS_APP_URL` and `SHOTS_ADMIN_URL` change
   them. `SHOTS_DB_URL` must name that stack's Postgres on this machine
   (`postgres://user:password@localhost:port/db`): the run deletes its exchange rates and stores the
   sample ones, and refuses a database that does not hold the household it just made.
2. Have `cwebp` (libwebp), `magick` (ImageMagick 7) and `tar` on the `PATH`.
3. From `apps/mpa`: `deno task screenshots`.
   `deno task screenshots --og-only` renders only the social cards, from the shots already there.
   `deno task screenshots --play` makes only Google Play's six phone screenshots, in light, on a
   432×768 phone at device scale 2.5, with dates as dd/mm/yyyy and the Android app's user agent, so
   no Billing tab or price shows, as 1080×1920 PNGs in `docs/pursekin/google-play/`
   ([google-play.md](../../../docs/pursekin/google-play.md)).
   `deno task screenshots --app-store` makes the same six screens for the App Store, in light, with
   dates as dd/mm/yyyy and the iOS app's user agent, so no Billing tab or price shows: on a 440×956
   and a 402×874 iPhone at device scale 3 (1320×2868 and 1206×2622) and a 1032×1376 iPad at device
   scale 2 (2064×2752), as PNGs in `docs/pursekin/app-store/`
   ([app-store.md](../../../docs/pursekin/app-store.md)). Both store modes skip the install offer,
   as after its first "Not now".
4. Look at every picture before you commit it.

A screen that fails is listed at the end and the run exits 1; the others are still written.

## What it does

- Signs up Ada Lovelace, Grace Hopper, Linus Torvalds and Margaret Hamilton (all `@example.com`),
  with a password made per run. It deletes the four accounts first and again at the end, even when
  the run fails, through the development route `/api/test/cleanup-user`.
- Builds the group "Sample household" through the API: four adults, accounts in EUR, USD, GBP and
  THB, transactions, one transfer and three budgets. Every id it makes is a UUID version 7.
- Takes the money, the date and the exchange rates from `sample.ts`, so every picture and clip shows
  the same total. `sample.test.ts` checks its arithmetic. A screen that says a rate is missing fails
  the run.
- Records a finished backup through the development route `/api/test/record-backup`, so the admin
  panel's System page can report that everything is working.
- Answers the app's two Telegram requests in the browser, because a development stack has no bot.
- Photographs each screen in light and dark on a 390×844 phone at device scale 3, with reduced
  motion, a hidden caret, no transitions, and a clock fixed at `sample.ts`'s date. The members and
  System screens show times the server set, so their clock is the real one plus 3 minutes.
- Fails the run when a number the website's words quote is not on the screen, or when a screen's
  content reaches past its crop.

Every screen is delivered at 780 and 390 px wide.

| Screen                 | Page that shows it                        | Screen in the product      | Height at 780 |
| ---------------------- | ----------------------------------------- | -------------------------- | ------------- |
| `home-accounts`        | `/`                                       | Accounts, below its title  | 1072          |
| `for-expats`           | `/for/expats`, `/features/multi-currency` | Accounts                   | 1268          |
| `for-couples`          | `/for/couples`                            | Overview                   | 1268          |
| `for-families`         | `/for/families`, `/features/households`   | Members                    | 1000          |
| `for-small-business`   | `/for/small-business`                     | Transactions               | 1096          |
| `feature-live-sync`    | `/features/live-sync`                     | Transactions               | 1096          |
| `feature-self-hosting` | `/features/self-hosting`                  | System, in the admin panel | 1408          |
| `feature-transfers`    | `/features/transfers`                     | Transfer editor            | 576           |
| `feature-budgets`      | `/features/budgets`, `/for/individuals`   | Budgets                    | 880           |
| `feature-goals`        | `/features/goals`                         | Goals                      | 912           |
| `feature-telegram-bot` | `/features/telegram-bot`                  | Link Telegram dialog       | 883           |

A crop's height is written twice: as its `clip` in `capture.ts`, and at twice the size in
`audience-data.ts`, `features-data.tsx` or `routes/index.tsx`. Change both together; `feature-pages.test.ts` fails when
a feature page's height differs from its file. The one exception is `feature-telegram-bot`: its crop
is measured from the dialog, so only its height in `features-data.tsx` is written by hand.

## Feature loops

`loops.ts` (`deno task loops`, or `deno task loops offline` for one) records the three silent
loops `/features` and the live sync page play: realtime sync, offline editing and the keyboard
shortcuts. The realtime loop, which the home page plays, is recorded in both themes; the others only
in the light theme, which the site shows in both. It needs the same running stack and
`SHOTS_DB_URL`, plus `ffmpeg` built with `libsvtav1` and `libx264`, and `cwebp`.

- It signs up the same four people as `capture.ts`, seeds the same household with its accounts,
  categories and budgets, at the same date and fixed rates.
- Live sync: Margaret adds a €64.50 Travel expense on the left and Ada's Travel budget grows on
  the right. Offline entries: Ada adds a 240 baht expense with no connection, and the cut skips the
  wait until it is sent and converted. Keyboard shortcuts: `T` adds an expense, then `Ctrl+K` finds
  "Hotel in Bangkok" from `htoel`, `отель` and `рщеуд`.
- Each take deletes the transactions it added, and the people are deleted again at the end.
- Each clip plays in the real SPA at 720×450 CSS px (realtime: two windows of 360 px side by side)
  at device scale 2, with a drawn pointer moved at a person's pace and key caps for shortcuts.
- Chromium's screencast is played back at 15 frames a second. The clip ends with a half-second
  fade into its own first frame, so it loops without a jump.
- It writes `media/video/<name>-loop-<light|dark>.webm` (AV1) and `.mp4` (H.264), each under 600 KB, and
  the first frame as `static/video/<name>-loop-<light|dark>-<720|1440>.webp`, the poster.

## Help pictures

`help.ts` (`deno task help-shots`) takes the pictures of the "Using Pursekin" help pages in
`docs/pursekin/`: `static/shots/help-<page>.webp`, one per page. It needs the running stack with the
admin panel, and `cwebp`.

- It signs up the same four people as `capture.ts`, seeds the same household and deletes the people
  again at the end.
- It reaches each screen through the buttons and field names the page tells a reader to use. Renaming
  one fails the run: correct the page's steps as well as the script.
- The steps are followed in a computer's window. The picture is then taken in a window 300 px wide, in
  the light theme, so a phone shows the app's text at its real size or larger.
- The script draws a card with a border on a backdrop in the brand's tint around the app, so a
  reader sees at once that a form in it is a picture. Every picture is 496 px wide.
- Crop to the part the step talks about: a picture stays about 500 px high or less, and under 60 KB.
- A screen a page's alt text describes changed → take the pictures again and read the alt text.

## Size budgets

`cwebp` starts at quality 80 and steps down until a file fits 70 KB. The whole `static/shots` folder
stays under 2.5 MB. A social card is a
full-colour PNG when it fits 150 KB and a 256-colour one when it does not.

## Fonts

The cards use Geist Sans and Geist Mono from the `geist` npm package, pinned to 1.7.2 in
`capture.ts`. The script downloads that tarball from the npm registry once, checks it against the
registry's SHA-512 integrity, and unpacks the two variable fonts into `.out/cache`. Geist is under
the SIL Open Font License. `og.html` loads nothing from outside: capture.ts serves it, the fonts
and the screenshots from a made-up origin and blocks every other request.

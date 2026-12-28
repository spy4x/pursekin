# Writing the docs

The reader is a person who keeps their household's money in Pursekin, one who runs their own copy
of it, or a developer or AI agent working on the code. All scan first, then act. Every page under
`docs/` that the website publishes follows this.

## The three sections

`apps/mpa/docs-list.ts` (`PUBLISHED_DOCS`) lists the website's guides in three groups:

| Group          | What goes there                                                             |
| -------------- | --------------------------------------------------------------------------- |
| Using Pursekin | One task each for a person who uses the app, from the first steps to leaving. |
| Self-hosting   | Running your own server: install, upgrade and back up.                      |
| Reference      | Facts to look up, such as exchange rates. The index adds the API reference. |

[docs/README.md](README.md) lists them too, under "Pursekin".

A page split off another goes in the group of what it does, next to its parent.

## A page

- One job per page. The title names it: "Deploy to a server", "Take Seed's updates".
- About 150 lines at most. A longer page is split by task. The original file and slug stay as the
  first part, or as a short overview that links its parts, so every old link still works.
- First, one sentence on what the page gets the reader. Then a **You need** list, when there is
  anything to have first.
- Last, a **Next** section with one to three links.

## Text

- One idea per sentence, about 25 words at most. Paragraphs of four sentences at most.
- Steps are a numbered list, one action per step. A command gets its own code block.
- Settings (environment variables, options, flags) are a table: name, what it does, default or
  example. Never three settings in one sentence.
- The how comes first, the why after it, in one short paragraph. A file or function name appears
  only when the reader needs it to act. Other implementation detail is cut, or moved to a Reference
  page when someone would still look it up.
- Code blocks have a language (`sh`, `ts`, `text`). No `$` prompt. One command per line; a long one
  is broken with `\`.
- At most three code spans in a sentence. Plain words; a term is explained on first use.
- Accuracy over brevity: check every claim against the code. Cutting trivia is fine; dropping a
  fact a reader needs to act is not.

## Before and after

A paragraph that names nine settings, a Dockerfile and two deploy paths becomes steps and a table:

````md
## Deploy the website

1. In `infra/envs/.env`, add `mpa` to `COMPOSE_PROFILES`. Separate profiles with commas.
2. Set `MPA_DOMAIN` to the website's host, and point that host's DNS record at the server.
3. Deploy as usual:

   ```sh
   deno task deploy
   ```

Traefik gets the certificate for `MPA_DOMAIN` the same way as for `DOMAIN`.

| Variable        | What it does                                                         |
| --------------- | -------------------------------------------------------------------- |
| `MPA_DOMAIN`    | The website's host. Also points the newsletter's mailed links at it. |
| `API_URL`       | Where the website's server reaches the API. Compose sets it.         |
| `ENV`, `DOMAIN` | The same values as the API's.                                        |

The website refuses to start without any of them.
````

## Mechanics

- A passage that holds only where the cloud sells plans stands between `<!-- cloud -->` and
  `<!-- /cloud -->`, which GitHub hides. A copy with billing off leaves it out. Inside a line, the
  markers enclose the space or comma that goes with the text, and a marker never starts a line.
  Around whole list items or sections, each marker has a line of its own.
- A Pursekin guide has an `> Also on the website:` line under its heading, with its address on
  pursekin.com. The website's page leaves the line out; the `.md` copy keeps it. No doc points
  such a line at seedsaas.com: the sync copies docs into products. `apps/mpa/docs-site.test.ts`
  fails when one does.
- A new published page needs its import and its `PUBLISHED_DOCS` entry in
  `apps/mpa/docs-list.ts`, and its line in `.dockerignore` and in `infra/deploy/include.txt`. For
  every page in `PUBLISHED_DOCS`, `apps/mpa/docs-site.test.ts` checks that the
  import reads the file the entry names and that the file starts with its heading, and
  `tests/dockerignore.test.ts` checks its `.dockerignore` and `include.txt` lines;
  `tests/deploy-list.test.ts` fails when a file `.dockerignore` lets in is missing from
  `include.txt`. A picture a page draws also needs its import and a place in the `pictures` field
  of the page's entry in `docs-list.ts`, and the same two lines; `apps/mpa/site.test.ts` fails when
  a page draws a picture the website does not serve. A page left out
  of `PUBLISHED_DOCS` fails only `tests/dockerignore.test.ts`, and only when `.dockerignore`
  lists it. List it in `docs/README.md` too: `tests/docs-map.test.ts`
  checks that.
- The entry names the file by its path from the repository's root, so a page may sit in a folder
  such as `docs/<product>/`. Its relative links resolve from that folder, and `include.txt` needs
  the folder's own line too ([start-a-product.md](start-a-product.md#seeds-own-pages-and-copy)).
- Moving a section breaks links to its anchor. Before you finish, run `git grep -n '<file>.md#'`
  for each file you changed and fix every hit: code comments, `AGENTS.md`, `i18n/`, other docs and
  the website's feature pages all link into the guides.
- `deno fmt` the files, then run the docs-site tests and `deno task mpa:check`.

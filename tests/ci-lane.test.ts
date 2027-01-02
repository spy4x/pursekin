/// <reference lib="deno.ns" />
/**
 * Holds the agent lane of the CI workflows: a push to `main`, a release tag and a pull request's
 * `ci` and `ci-browser` runs take the reserved `now/` lane (short here, where the tests run on
 * GitHub), every other event the first four characters of its source branch. Woodpecker fills
 * `${VAR}` in the whole file, the matrix row's variables included, before it parses the YAML; this
 * test does the same.
 */

import { expect } from "@std/expect"
import { parse } from "@std/yaml"

const read = (name: string) =>
  Deno.readTextFile(new URL(`../.woodpecker/${name}.yml`, import.meta.url))

function labels(file: string, event: string, branch: string): Record<string, string> {
  const { matrix } = parse(file) as { matrix?: { include: Record<string, string>[] } }
  const env: Record<string, string> = {
    ...matrix?.include[0],
    CI_PIPELINE_EVENT: event,
    CI_COMMIT_SOURCE_BRANCH: branch,
  }
  const text = file.replace(
    /(?<!\$)\$\{(\w+)(:0:4)?\}/g,
    (_, name: string, cut?: string) => (env[name] ?? ``).slice(0, cut ? 4 : undefined),
  )
  return (parse(text) as { labels: Record<string, string> }).labels
}

for (const name of [`ci`, `ci-browser`]) {
  Deno.test(`${name}.yml sends a push, a tag and every pull request run to the reserved lane`, async () => {
    const file = await read(name)
    const cases = [
      [`push`, ``, `now/`],
      [`tag`, ``, `now/`],
      [`pull_request`, `fix/x`, `now/`],
      [`pull_request`, `now/x`, `now/`],
      [`pull_request_metadata`, `fix/x`, `now/`],
      [`pull_request_metadata`, `now/x`, `now/`],
      [`pull_request_closed`, `fix/x`, `fix/`],
      [`cron`, ``, ``],
      [`release`, ``, ``],
      [`deployment`, ``, ``],
      [`manual`, ``, ``],
    ]
    for (const [event, branch, lane] of cases) {
      expect(
        { event, branch, labels: labels(file, event, branch) },
        `In .woodpecker/${name}.yml, fix the route_${event} anchor or the labels block (tests/ci-lane.test.ts).`,
      ).toEqual({ event, branch, labels: { size: `small`, lane } })
    }
  })
}

Deno.test("release.yml takes the reserved lane, and no agent on a shared machine, because it holds tokens", async () => {
  expect(labels(await read(`release`), `tag`, ``)).toEqual({ lane: `now/` })
})

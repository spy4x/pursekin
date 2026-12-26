/**
 * Says whether `.github/workflows/browser.yml` runs `lighthouse`, `browser`, `e2e-smoke`,
 * `integration` and `runtimes` for a pull request, from the files it changes and the `path` lists
 * of those steps in `.woodpecker/ci-browser.yml` and `.woodpecker/ci.yml`.
 * Runs on the pull request's merge commit, whose first parent is the base.
 *
 * @module
 */
import { parse } from "@std/yaml"
import { list, type PathCondition, pathHolds } from "./woodpecker-path.ts"

/** A change to one of these runs every job: they decide what runs. */
const OWN_FILES = [
  `.github/workflows/browser.yml`,
  `infra/scripts/browser-plan.ts`,
  `infra/scripts/woodpecker-path.ts`,
]

type Steps = Record<string, { when: { event: string; path?: PathCondition }[] }>

/**
 * Throws unless `path` is `{ exclude: [...] }`, the shape `browser`, `e2e-smoke` and `integration`
 * use: another shape must be read as Woodpecker reads it before it may skip a job.
 */
function assertExcludeList(name: string, path: PathCondition | undefined): void {
  const form = typeof path === `object` && !Array.isArray(path) ? path : undefined
  if (form && Object.keys(form).join() === `exclude` && Array.isArray(form.exclude)) return
  throw new Error(`step ${name}: only a path with an exclude list is supported`)
}

/**
 * `lighthouse` names the files the website is built from, so its `path` is a list of patterns.
 * Throws for any other shape, as `assertExcludeList` does.
 */
function assertIncludeList(name: string, path: PathCondition | undefined): void {
  if (Array.isArray(path) && path.length > 0) return
  throw new Error(`step ${name}: only a list of patterns is supported`)
}

/**
 * `runtimes` names the files its three programs read, without the Markdown among them, so its
 * `path` is `{ include: [...], exclude: [...] }`. Throws for any other shape.
 */
function assertIncludeAndExclude(name: string, path: PathCondition | undefined): void {
  const form = typeof path === `object` && !Array.isArray(path) ? path : undefined
  if (
    form && Object.keys(form).sort().join() === `exclude,include` &&
    Array.isArray(form.include) && form.include.length > 0 && Array.isArray(form.exclude)
  ) return
  throw new Error(`step ${name}: only a path with an include and an exclude list is supported`)
}

/** Which jobs must run when the `changed` files changed, given `ci-browser.yml` and `ci.yml`. */
export function plan(browserWorkflow: string, ciWorkflow: string, changed: string[]) {
  const stepsOf = (workflow: string) => (parse(workflow) as { steps: Steps }).steps
  const browser = stepsOf(browserWorkflow)
  const ci = stepsOf(ciWorkflow)
  const own = changed.some((file) => OWN_FILES.includes(file))
  const needed = (steps: Steps, name: string, assertShape = assertExcludeList) => {
    const condition = list(steps[name].when).find(({ event }) => event === `pull_request`)
    if (!condition) throw new Error(`step ${name} has no pull_request condition`)
    assertShape(name, condition.path)
    return own || pathHolds(condition.path, changed)
  }
  return {
    lighthouse: needed(browser, `lighthouse`, assertIncludeList),
    pages: needed(browser, `browser`),
    smoke: needed(browser, `e2e-smoke`),
    integration: needed(ci, `integration`),
    runtimes: needed(ci, `runtimes`, assertIncludeAndExclude),
  }
}

/** The files the merge commit checked out in `cwd` changes. A moved file counts in both places. */
export async function changedFiles(cwd = `.`): Promise<string[]> {
  const { success, stdout, stderr } = await new Deno.Command(`git`, {
    args: [`diff`, `--name-only`, `--no-renames`, `-z`, `HEAD^1`, `HEAD`],
    cwd,
  }).output()
  if (!success) throw new Error(`git diff failed: ${new TextDecoder().decode(stderr)}`)
  return new TextDecoder().decode(stdout).split(`\0`).filter(Boolean)
}

if (import.meta.main) {
  const output = Deno.env.get(`GITHUB_OUTPUT`)
  if (!output) throw new Error(`GITHUB_OUTPUT is not set`)
  const changed = await changedFiles()
  const jobs = plan(
    await Deno.readTextFile(`.woodpecker/ci-browser.yml`),
    await Deno.readTextFile(`.woodpecker/ci.yml`),
    changed,
  )
  const lines = Object.entries(jobs).map(([name, needed]) => `${name}=${needed}`).join(`\n`)
  console.log(`Changed: ${JSON.stringify(changed)}\n${lines}`)
  await Deno.writeTextFile(output, `${lines}\n`, { append: true })
}

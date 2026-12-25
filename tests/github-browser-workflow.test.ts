/// <reference lib="deno.ns" />
/**
 * Holds `.github/workflows/browser.yml`, which runs Pursekin's pull-request `check`, `lighthouse`,
 * `browser`, `e2e-smoke`, `integration` and `runtimes`, to the steps of those names in
 * `.woodpecker/`, those steps to skipping Pursekin's own pull requests only, and the `browser` job,
 * the check branch protection requires, to failing whenever a job that had to run did not pass.
 */
import { expect } from "@std/expect"
import { fromFileUrl } from "@std/path"
import { parse } from "@std/yaml"
import { GITHUB_BROWSER_REPO, runsFor, stages, type Step } from "./woodpecker-when.ts"

const read = (path: string) =>
  Deno.readTextFile(fromFileUrl(new URL(`../${path}`, import.meta.url)))

interface Job {
  needs?: string | string[]
  if?: string
  name?: string
  "runs-on": string
  "timeout-minutes": number
  outputs?: Record<string, string>
  container?: { image: string; options?: string }
  env?: Record<string, string>
  services?: Record<string, { image: string; env?: Record<string, string>; options?: string }>
  steps: {
    uses?: string
    run?: string
    id?: string
    if?: string
    with?: Record<string, unknown>
    env?: Record<string, string>
  }[]
}

interface Workflow {
  steps: Record<string, Step>
  services: Record<string, { image: string; environment?: Record<string, string> }>
}

const source = await read(`.github/workflows/browser.yml`)
const github = parse(source) as {
  on: unknown
  permissions: unknown
  concurrency: unknown
  jobs: Record<string, Job>
}
const browser = parse(await read(`.woodpecker/ci-browser.yml`)) as Workflow
const ci = parse(await read(`.woodpecker/ci.yml`)) as Workflow

const wip = parse(await read(`.woodpecker/wip.yml`)) as Workflow

/** `git` refuses the checkout in a job container, whose user does not own it. */
const SAFE_DIRECTORY = `git config --global --add safe.directory "$PWD"`

/** `test:runtime` and `test:integration` pick a pull request's test files from these two. */
const PULL_REQUEST = { CI_PIPELINE_EVENT: `pull_request`, CI_COMMIT_TARGET_BRANCH: `main` }

interface Mirror {
  job: string
  workflow: Workflow
  step: string
  /** The step's Valkey service. A job without one has no services. */
  valkey?: string
  /** The plan output that says whether the job runs. A job without one always runs. */
  output?: string
  /** The container's `docker create` flags. */
  options?: string
  env: Record<string, string>
  first: string[]
  /** How many of the step's last commands need one shell, so one GitHub step. */
  oneShell?: number
}

/**
 * Each GitHub job, the Woodpecker workflow and step it runs, that step's Valkey and the plan output
 * for it. `env` is what Woodpecker sets itself that a command reads; `first` is what the step gets
 * from elsewhere in its pipeline: the `install` step's node_modules and a checkout it may read.
 */
const JOBS: Mirror[] = [
  {
    job: `check`,
    // wip.yml's `check` is ci.yml's without the reuse lookup, which asks Woodpecker.
    workflow: wip,
    step: `check`,
    // A job container's first process reaps nothing, so a killed process would stay visible to the
    // tests of the capture runner (infra/scripts/test-capture.test.ts).
    options: `--init`,
    env: PULL_REQUEST,
    // The step's first command installs git, which the checkout needs for a repository.
    first: [wip.steps.check.commands![0], SAFE_DIRECTORY, ...ci.steps.install.commands!],
  },
  {
    job: `lighthouse`,
    workflow: browser,
    step: `lighthouse`,
    output: `lighthouse`,
    env: { CI_PIPELINE_EVENT: `pull_request` },
    first: [],
    // The first exports the variable the second reads.
    oneShell: 2,
  },
  {
    job: `browser-pages`,
    workflow: browser,
    step: `browser`,
    valkey: `valkey`,
    output: `pages`,
    env: {},
    first: [],
  },
  {
    job: `e2e-smoke`,
    workflow: browser,
    step: `e2e-smoke`,
    valkey: `valkey-smoke`,
    output: `smoke`,
    env: {},
    first: [],
  },
  {
    job: `integration`,
    workflow: ci,
    step: `integration`,
    valkey: `valkey`,
    output: `integration`,
    env: PULL_REQUEST,
    // The step's first command installs git, which the checkout needs for the history.
    first: [ci.steps.integration.commands![0], SAFE_DIRECTORY, ...ci.steps.install.commands!],
  },
  {
    job: `runtimes`,
    workflow: ci,
    step: `runtimes`,
    valkey: `valkey`,
    output: `runtimes`,
    env: {},
    first: [],
  },
]

const PLANNED = JOBS.flatMap(({ job, output }) => output ? [{ job, output }] : [])

/** `image` followed by a digest. */
const pinned = (image: string) =>
  new RegExp(`^${image.replaceAll(`.`, `\\.`)}@sha256:[0-9a-f]{64}$`)

Deno.test(`only a push to a pull request starts the workflow, which can only read and holds no secret`, () => {
  // No `types`: an `edited` run would replace the finished one in the merge tools.
  expect(github.on).toEqual({ pull_request: { branches: [`main`] } })
  expect(github.permissions).toEqual({ contents: `read` })
  expect(github.concurrency).toEqual({
    group: "browser-${{ github.event.pull_request.number }}",
    "cancel-in-progress": true,
  })
  expect(source).not.toMatch(/secrets\b|github\.token|continue-on-error/)
  for (const [name, job] of Object.entries(github.jobs)) {
    for (const step of job.steps) {
      expect({ name, if: step.if }).toEqual({ name, if: undefined })
      if (!step.uses) continue
      expect(step.uses).toMatch(/@[0-9a-f]{40}$/)
      if (step.uses.startsWith(`actions/checkout@`)) {
        expect(step.with?.[`persist-credentials`]).toBe(false)
      }
    }
  }
})

Deno.test(`browser needs every other job, runs always, and only the planned jobs can be skipped`, () => {
  const names = Object.keys(github.jobs)
  expect(names).toEqual([`changes`, ...JOBS.map(({ job }) => job), `browser`])
  expect(github.jobs.browser.needs).toEqual(names.slice(0, -1))
  expect(names.map((name) => [name, github.jobs[name].if, github.jobs[name].name])).toEqual([
    [`changes`, undefined, undefined],
    ...JOBS.map((
      { job, output },
    ) => [job, output ? `needs.changes.outputs.${output} == 'true'` : undefined, undefined]),
    [`browser`, `always()`, undefined],
  ])
  for (const { job, output } of JOBS) {
    expect({ job, needs: github.jobs[job].needs })
      .toEqual({ job, needs: output ? `changes` : undefined })
  }
})

Deno.test(`the changes job plans from the merge commit and passes every answer on`, () => {
  const { outputs, steps } = github.jobs.changes
  expect(outputs).toEqual(Object.fromEntries(
    PLANNED.map(({ output }) => [output, `\${{ steps.plan.outputs.${output} }}`]),
  ))
  expect(steps[0].with?.[`fetch-depth`]).toBe(2)
  expect(steps.find(({ id }) => id === `plan`)?.run).toMatch(/ infra\/scripts\/browser-plan\.ts$/)
})

Deno.test(`the changes job sets up the Deno version of the repository`, async () => {
  const version = (await read(`infra/envs/.env.example`)).match(/^DENO_VERSION=(.+)$/m)![1]
  const setup = github.jobs.changes.steps.find(({ uses }) =>
    uses?.startsWith(`denoland/setup-deno@`)
  )
  expect(setup?.with?.[`deno-version`]).toBe(`v${version}`)
})

Deno.test(`each GitHub job runs its Woodpecker step's commands in the same image, with the same env and services`, () => {
  for (const mirror of JOBS) {
    const { job, workflow, step, valkey, options, env, first, oneShell } = mirror
    const ours = github.jobs[job]
    const theirs = workflow.steps[step]
    expect(ours[`runs-on`]).toBe(`ubuntu-latest`)
    expect(ours[`timeout-minutes`]).toBe(30)
    // Woodpecker may name the tag alone; GitHub pins the same tag by digest.
    const image = theirs.image!.includes(`@`)
      ? theirs.image
      : expect.stringMatching(pinned(theirs.image!))
    expect({ job, container: ours.container })
      .toEqual({ job, container: options ? { image, options } : { image } })
    expect({ job, env: ours.env }).toEqual({ job, env: { ...theirs.environment, ...env } })
    // GitHub waits for the services' health checks, so the port wait is left out.
    const commands = [
      ...first,
      ...theirs.commands!.filter((line) => !line.includes(`Deno.connect`) && !first.includes(line)),
    ].map((line) => line.replaceAll(`$$`, `$`).trim())
    if (oneShell) commands.push(commands.splice(-oneShell).join(`\n`))
    expect({ job, run: ours.steps.flatMap(({ run }) => run ? [run.trim()] : []) })
      .toEqual({ job, run: commands })
    expect(ours.steps.some(({ env }) => env)).toBe(false)
    if (!valkey) {
      expect({ job, services: ours.services }).toEqual({ job, services: undefined })
      continue
    }
    expect(Object.keys(ours.services!)).toEqual([`postgres`, valkey])
    // Woodpecker names the tag alone; GitHub pins the same tag by digest.
    expect(ours.services!.postgres.image).toMatch(pinned(workflow.services.postgres.image))
    expect(ours.services!.postgres.env).toEqual(workflow.services.postgres.environment)
    // Without a health check the commands start before the service is ready.
    expect(ours.services!.postgres.options).toContain(`--health-cmd "pg_isready -h 127.0.0.1 `)
    expect(ours.services![valkey].options).toContain(`--health-cmd "valkey-cli `)
    expect(ours.services![valkey].image).toMatch(pinned(workflow.services[valkey].image))
    expect(ours.services![valkey].env).toEqual({
      VALKEY_EXTRA_FLAGS: `--requirepass ${theirs.environment!.KV_PASSWORD}`,
    })
  }
})

Deno.test(`check and integration install git before the checkout, so their test selection has a repository`, () => {
  for (const job of [`check`, `integration`]) {
    const { steps } = github.jobs[job]
    const checkout = steps.findIndex(({ uses }) => uses?.startsWith(`actions/checkout@`))
    const install = steps.findIndex(({ run }) => / install .* git /.test(run ?? ``))
    // Without git already installed, checkout downloads the files and leaves no repository.
    expect({ job, install: install > -1 && install < checkout }).toEqual({ job, install: true })
  }
})

Deno.test(`Woodpecker leaves the GitHub jobs' steps of Pursekin's own pull requests to GitHub, and nothing else`, () => {
  const changed = [`apps/mpa/x.ts`]
  const moved = [
    { workflow: ci, names: [`check`, `integration`, `runtimes`] },
    { workflow: browser, names: [`browser`, `lighthouse`, `e2e-smoke`] },
  ]
  for (const { workflow, names } of moved) {
    for (const event of [`pull_request`, `pull_request_metadata`]) {
      // A dependency on a step that no longer runs would reject the whole file: `stages` throws.
      const here = stages(workflow, event, `main`, changed, GITHUB_BROWSER_REPO).flat()
      const skipped = stages(workflow, event, `main`, changed).flat()
        .filter((step) => !here.includes(step))
      expect({ event, skipped: skipped.sort() }).toEqual({ event, skipped: [...names].sort() })
    }
    for (const name of names) {
      // `e2e-smoke` has no nightly run: e2e-full.yml has the whole suite then.
      for (const event of name === `e2e-smoke` ? [`tag`] : [`tag`, `cron`]) {
        const ran = runsFor(workflow.steps[name], event, `main`, changed, GITHUB_BROWSER_REPO)
        expect({ name, event, ran }).toEqual({ name, event, ran: true })
      }
    }
  }
  expect(runsFor(ci.steps.check, `push`, `main`, changed, GITHUB_BROWSER_REPO)).toBe(true)
})

Deno.test(`a [WIP] pull request of Pursekin keeps only the secret scan on Woodpecker`, () => {
  const ran = (repo?: string) => stages(wip, `pull_request`, `main`, [`apps/api/x.ts`], repo).flat()
  expect(ran(GITHUB_BROWSER_REPO)).toEqual([`secrets`])
  expect(ran()).toEqual([`install`, `secrets`, `check`])
})

Deno.test(`browser fails unless the plan succeeded and each job passed or was not needed`, async () => {
  const [step] = github.jobs.browser.steps
  const results = [`success`, `failure`, `cancelled`, `skipped`]
  const needed = [`true`, `false`, ``]
  const all = <T>(value: T) => Object.fromEntries(JOBS.map(({ job }) => [job, value]))
  /** `check` has no plan output, so no answer lets it be skipped. */
  const planned = (job: string) => PLANNED.some((entry) => entry.job === job)
  // One job at a time takes every result and plan answer while the others pass.
  const cases = [
    ...results.map((changes) => ({ changes, result: all(`success`), need: all(`true`) })),
    { changes: `success`, result: all(`skipped`), need: all(`false`) },
    ...JOBS.flatMap(({ job }) =>
      results.flatMap((result) =>
        needed.map((need) => ({
          changes: `success`,
          result: { ...all(`success`), [job]: result },
          need: { ...all(`true`), [job]: need },
        }))
      )
    ),
  ]
  await Promise.all(cases.map(async (given) => {
    const values: Record<string, string> = { "needs.changes.result": given.changes }
    for (const { job, output } of JOBS) {
      values[`needs.${job}.result`] = given.result[job]
      if (output) values[`needs.changes.outputs.${output}`] = given.need[job]
    }
    const env = Object.fromEntries(
      Object.entries(step.env!).map(([name, expression]) => {
        const value = values[expression.slice(4, -3)]
        if (value === undefined) throw new Error(`unknown expression: ${expression}`)
        return [name, value]
      }),
    )
    const { success } = await new Deno.Command(`bash`, {
      args: [`-e`, `-c`, step.run!],
      env,
      stdout: `null`,
    }).output()
    const expected = given.changes === `success` &&
      JOBS.every(({ job }) =>
        given.result[job] === `success` ||
        (planned(job) && given.result[job] === `skipped` && given.need[job] === `false`)
      )
    expect({ ...given, success }).toEqual({ ...given, success: expected })
  }))
})

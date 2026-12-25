/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { fromFileUrl } from "@std/path"
import { changedFiles, plan } from "./browser-plan.ts"

const read = (name: string) =>
  Deno.readTextFile(fromFileUrl(new URL(`../../.woodpecker/${name}`, import.meta.url)))
const WORKFLOWS = [await read(`ci-browser.yml`), await read(`ci.yml`)] as const

const ALL = { lighthouse: true, pages: true, smoke: true, integration: true, runtimes: true }

/**
 * A workflow whose steps have `path` as the path condition of a pull request, `lighthouse`
 * having `website` and `runtimes` having `programs` instead, in JSON.
 */
const workflowWith = (
  path: unknown,
  website: unknown = [`apps/mpa/**`],
  programs: unknown = { include: [`apps/**`], exclude: [`**`] },
) => {
  const stepWith = (path: unknown) => ({ when: [{ event: `pull_request`, path }] })
  const step = stepWith(path)
  return JSON.stringify({
    steps: {
      lighthouse: stepWith(website),
      browser: step,
      "e2e-smoke": step,
      integration: step,
      runtimes: stepWith(programs),
    },
  })
}

Deno.test(`the plan skips a job only when its Woodpecker step's path condition does not hold`, () => {
  const cases: [string[], boolean, boolean, boolean, boolean, boolean][] = [
    [[`libs/ui/a.tsx`], true, true, true, true, true],
    [[`tests/x.test.ts`], false, true, true, true, false],
    [[`tests/runtimes/smoke.sh`], false, true, true, true, true],
    [[`docs/capacity.md`], true, true, false, false, false],
    [[`docs/decisions/a.md`], false, false, false, false, false],
    [[`README.md`], false, false, false, false, false],
    [[`libs/domain/README.md`, `.claude/skills/a/SKILL.md`], true, false, false, false, false],
    [[`README.md`, `apps/api/x.ts`], false, true, true, true, true],
    [[], true, true, true, true, true],
  ]
  for (const [files, lighthouse, pages, smoke, integration, runtimes] of cases) {
    expect({ files, ...plan(...WORKFLOWS, files) })
      .toEqual({ files, lighthouse, pages, smoke, integration, runtimes })
  }
})

Deno.test(`a change to the GitHub workflow or to what plans it runs every job`, () => {
  const excludesAll = workflowWith({ exclude: [`**`] })
  for (
    const file of [
      `.github/workflows/browser.yml`,
      `infra/scripts/browser-plan.ts`,
      `infra/scripts/woodpecker-path.ts`,
    ]
  ) {
    expect({ file, ...plan(excludesAll, excludesAll, [file]) }).toEqual({ file, ...ALL })
    expect({ file, ...plan(...WORKFLOWS, [file]) }).toEqual({ file, ...ALL })
  }
})

Deno.test(`a lighthouse path condition of any shape but a list of patterns fails the plan`, () => {
  const exclude = { exclude: [`*.md`] }
  for (const website of [null, [], `apps/**`, { include: [`apps/**`] }, exclude]) {
    const workflow = workflowWith(exclude, website)
    expect(() => plan(workflow, WORKFLOWS[1], [`apps/a.ts`]), JSON.stringify(website)).toThrow(
      `step lighthouse: only a list of patterns is supported`,
    )
  }
})

Deno.test(`a path condition of any shape but an exclude list fails the plan`, () => {
  const shapes = [
    undefined,
    [`apps/**`],
    { include: [`apps/**`] },
    { exclude: [`*.md`], include: [`apps/**`] },
    { exclude: [`*.md`], on_empty: false },
    { exclude: [`*.md`], ignore_message: `[skip]` },
    { exclude: `*.md` },
  ]
  for (const path of shapes) {
    for (
      const workflows of [[workflowWith(path), WORKFLOWS[1]], [
        WORKFLOWS[0],
        workflowWith(path),
      ]] as const
    ) {
      expect(() => plan(...workflows, [`apps/a.ts`]), JSON.stringify(path)).toThrow(
        `only a path with an exclude list is supported`,
      )
    }
  }
})

Deno.test(`a runtimes path condition of any shape but an include and an exclude list fails the plan`, () => {
  const exclude = { exclude: [`*.md`] }
  const both = { include: [`apps/**`], ...exclude }
  const shapes = [
    null,
    [`apps/**`],
    { include: [`apps/**`] },
    exclude,
    { ...both, include: `apps/**` },
    { ...both, exclude: `*.md` },
    { ...both, on_empty: false },
  ]
  for (const programs of shapes) {
    const workflow = workflowWith(exclude, undefined, programs)
    expect(() => plan(WORKFLOWS[0], workflow, [`apps/a.ts`]), JSON.stringify(programs)).toThrow(
      `step runtimes: only a path with an include and an exclude list is supported`,
    )
  }
})

Deno.test(`the changed files hold a moved file's old path too, and a non-ASCII name as it is`, async () => {
  const dir = await Deno.makeTempDir()
  const git = async (...args: string[]) => {
    const { success, stderr } = await new Deno.Command(`git`, {
      args: [`-c`, `user.name=t`, `-c`, `user.email=t@example.com`, ...args],
      cwd: dir,
    }).output()
    if (!success) throw new Error(new TextDecoder().decode(stderr))
  }
  try {
    await git(`init`, `-q`)
    await git(`config`, `diff.renames`, `true`)
    await Deno.mkdir(`${dir}/libs`)
    await Deno.writeTextFile(`${dir}/libs/a.ts`, `export const a = 1\n`)
    await git(`add`, `.`)
    await git(`commit`, `-qm`, `one`)
    await Deno.mkdir(`${dir}/infra`)
    await git(`mv`, `libs/a.ts`, `infra/a.ts`)
    await Deno.writeTextFile(`${dir}/café.md`, `a\n`)
    await git(`add`, `.`)
    await git(`commit`, `-qm`, `two`)
    expect((await changedFiles(dir)).sort()).toEqual([`café.md`, `infra/a.ts`, `libs/a.ts`])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test(`a diff git cannot make fails the plan instead of skipping the jobs`, async () => {
  const dir = await Deno.makeTempDir()
  try {
    await expect(changedFiles(dir)).rejects.toThrow(`git diff failed`)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

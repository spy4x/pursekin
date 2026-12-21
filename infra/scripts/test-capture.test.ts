/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { join } from "@std/path"
import { capture } from "./test.ts"

Deno.test(`capture names every test a hung parallel deno run was still running`, async () => {
  const dir = await Deno.makeTempDir()
  try {
    const hang = `async () => { await new Promise((resolve) => setTimeout(resolve, 600_000)) }`
    await Deno.writeTextFile(
      join(dir, `a.test.ts`),
      `Deno.test(\`outer\`, async (t) => { await t.step(\`inner\`, ${hang}) })\n`,
    )
    await Deno.writeTextFile(join(dir, `c.test.ts`), `Deno.test(\`plain hang\`, ${hang})\n`)
    const started = performance.now()
    const { success, output } = await capture(
      [`test`, `--no-prompt`, `--no-check`, `--parallel`, `a.test.ts`, `c.test.ts`],
      { deadlineMs: 10_000, cwd: dir },
    )
    expect(success).toBe(false)
    expect(performance.now() - started).toBeLessThan(25_000)
    expect(output).toContain(`Killed after 10s without finishing. Running: \n`)
    const running = output.split(`Running: `)[1]
    expect(running).toContain(`outer ... inner => ./a.test.ts:1:43`)
    expect(running).toContain(`plain hang => ./c.test.ts:1:6\n`)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test(`capture kills a group that ignores SIGINT and SIGTERM`, async () => {
  // `exec` keeps the ignored signals ignored, so only SIGKILL ends it, with no child left behind.
  const hang = `trap '' INT TERM; echo started; exec sleep 600`
  const started = performance.now()
  const { success, output } = await capture([`-c`, hang], { command: `sh`, deadlineMs: 1_000 })
  expect(success).toBe(false)
  expect(performance.now() - started).toBeLessThan(20_000)
  expect(output).toContain(`started\n`)
  expect(output).toContain(`Running: unknown`)
})

Deno.test(`capture returns a group that finishes in time with its output unchanged`, async () => {
  const result = await capture([`-c`, `echo out; echo err >&2`], {
    command: `sh`,
    deadlineMs: 10_000,
  })
  expect(result).toEqual({ success: true, output: `out\nerr\n` })
  expect(await capture([`-c`, `exit 3`], { command: `sh` })).toEqual({
    success: false,
    output: ``,
  })
})

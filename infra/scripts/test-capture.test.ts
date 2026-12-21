/// <reference lib="deno.ns" />
import { delay } from "@std/async/delay"
import { expect } from "@std/expect"
import { exists } from "@std/fs/exists"
import { join } from "@std/path"
import { capture } from "./test.ts"

Deno.test(`capture names every test a hung parallel deno run was still running`, async () => {
  const dir = await Deno.makeTempDir()
  try {
    // Each hang writes a marker once it runs, so the kill waits for both, however loaded the host.
    const hang = (marker: string) =>
      `async () => { await Deno.writeTextFile(\`${join(dir, marker)}\`, \`\`); ` +
      `await new Promise((resolve) => setTimeout(resolve, 600_000)) }`
    await Deno.writeTextFile(
      join(dir, `a.test.ts`),
      `Deno.test(\`outer\`, async (t) => { await t.step(\`inner\`, ${hang(`a`)}) })\n`,
    )
    await Deno.writeTextFile(join(dir, `c.test.ts`), `Deno.test(\`plain hang\`, ${hang(`c`)})\n`)
    const abort = new AbortController()
    // Without DENO_JOBS a 2-CPU host runs the two files one after the other, and `c` never starts.
    const hung = capture(
      [
        `-c`,
        `DENO_JOBS=4 exec deno test --no-prompt --no-check --allow-write --parallel a.test.ts c.test.ts`,
      ],
      { command: `sh`, cwd: dir, signal: abort.signal },
    )
    const giveUp = performance.now() + 120_000
    while (!(await exists(join(dir, `a`)) && await exists(join(dir, `c`)))) {
      if (performance.now() > giveUp) {
        abort.abort()
        await hung
        throw new Error(`The hanging tests did not start within 120 s`)
      }
      await delay(100)
    }
    abort.abort()
    const { success, output } = await hung
    expect(success).toBe(false)
    expect(output).toContain(`s without finishing. Running: \n`)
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
    deadlineMs: 120_000,
  })
  expect(result).toEqual({ success: true, output: `out\nerr\n` })
  expect(await capture([`-c`, `exit 3`], { command: `sh` })).toEqual({
    success: false,
    output: ``,
  })
})

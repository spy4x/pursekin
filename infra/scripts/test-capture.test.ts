/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { capture } from "./test.ts"

Deno.test(`capture kills a hung group at its deadline and names its running test`, async () => {
  // Prints what `deno test` prints for a test stuck in a step, then hangs without a child process.
  const hang = `printf 'hangs ...\\n  quick ... ok (0ms)\\n  stuck ...';` +
    ` echo err >&2; exec sleep 600`
  const started = performance.now()
  const { success, output } = await capture([`-c`, hang], { command: `sh`, deadlineMs: 1_000 })
  expect(success).toBe(false)
  expect(performance.now() - started).toBeLessThan(10_000)
  expect(output).toContain(`  stuck ...err\n`)
  expect(output).toContain(`Running: hangs > stuck`)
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

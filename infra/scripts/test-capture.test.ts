/// <reference lib="deno.ns" />
import { delay } from "@std/async/delay"
import { expect } from "@std/expect"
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
    const seen = new Set<string>()
    // A marker is write-only to the group's permissions: removing it succeeds once, when it exists.
    const started = async (marker: string) => {
      try {
        await Deno.remove(join(dir, marker))
        seen.add(marker)
      } catch (error) {
        if (!(error instanceof Deno.errors.NotFound)) throw error
      }
      return seen.has(marker)
    }
    while (!(await Promise.all([started(`a`), started(`c`)])).every(Boolean)) {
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
    expect(output).toContain(`s without a new test result. Running: \n`)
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
  const { success, output } = await capture([`-c`, hang], {
    command: `sh`,
    deadlineMs: 1_000,
    interruptGraceMs: 1_000,
  })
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

Deno.test(`capture leaves no child of a group it killed at the deadline`, async () => {
  let pid = 0
  try {
    const { success, output } = await capture([`-c`, `sleep 600 & echo $!; wait`], {
      command: `sh`,
      deadlineMs: 2_000,
    })
    pid = Number(output.split(`\n`)[0])
    expect(success).toBe(false)
    expect(pid).toBeGreaterThan(1)
    // A killed process stays visible until its parent reaps it, so give that a few seconds.
    const probe = () => {
      try {
        Deno.kill(pid, `SIGCONT`)
      } catch (error) {
        return error
      }
    }
    const giveUp = performance.now() + 5_000
    while (probe() === undefined && performance.now() < giveUp) await delay(100)
    expect(probe()).toBeInstanceOf(Deno.errors.NotFound)
  } finally {
    try {
      if (pid > 1) Deno.kill(pid, `SIGKILL`)
    } catch { /* Already gone. */ }
  }
})

Deno.test(`capture lets a script that ran one fast command exit at once`, async () => {
  const dir = await Deno.makeTempDir()
  let runner: Deno.ChildProcess | undefined
  try {
    const script = join(dir, `once.ts`)
    const testTs = new URL(`./test.ts`, import.meta.url).href
    await Deno.writeTextFile(
      script,
      `import { capture } from ${JSON.stringify(testTs)}\n` +
        `await capture([\`-c\`, \`true\`], { command: \`sh\` })\n`,
    )
    runner = new Deno.Command(`deno`, {
      args: [`run`, `--no-prompt`, `--no-check`, `--allow-run`, script],
      stdout: `null`,
      stderr: `null`,
    }).spawn()
    // A timer left running would keep the script alive for minutes, so stop waiting at 30 s.
    const status = await Promise.race([runner.status, delay(30_000).then(() => undefined)])
    expect(status?.success).toBe(true)
  } finally {
    try {
      runner?.kill(`SIGKILL`)
    } catch { /* Already gone. */ }
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test(`capture returns output a group wrote after its shell exited`, async () => {
  const { output } = await capture([`-c`, `echo a; (sleep 1; echo late) &`], { command: `sh` })
  expect(output).toContain(`late`)
})

Deno.test(`capture ends a run whose signal was already aborted at once`, async () => {
  const started = performance.now()
  // No shell: a SIGINT that reaches `sh -c` as it starts its command is sometimes lost.
  const { success } = await capture([`600`], {
    command: `sleep`,
    deadlineMs: 60_000,
    signal: AbortSignal.abort(),
  })
  expect(success).toBe(false)
  expect(performance.now() - started).toBeLessThan(20_000)
})

Deno.test(`capture restarts the deadline at every test or step result`, async () => {
  // One run per kind of result, each longer than the deadline, with the line split inside a colour
  // code and inside the result word, as a pipe may split it.
  const results = [`32mo k`, `31mFAIL ED`, `33migno red`, `31mFAIL ED (due to 1 failed step)`]
  await Promise.all(results.map(async (result) => {
    const [head, ...rest] = result.split(` `)
    const tail = rest.join(` `)
    const script = `for i in $(seq 16); do printf './a.test.ts => t%s ... \\033[0m\\033[3' $i; ` +
      `sleep 0.2; printf '${head.slice(1)}'; sleep 0.1; ` +
      `printf '${tail}\\033[0m \\033[38;5;245m(1ms)\\033[0m\\n'; sleep 0.2; done`
    const { success, output } = await capture([`-c`, script], { command: `sh`, deadlineMs: 5_000 })
    expect(output).not.toContain(`without a new test result`)
    expect(success).toBe(true)
  }))
})

Deno.test(`capture kills a group whose output holds no new result`, async () => {
  // It ends by itself after 30 s or more, so a deadline that this output restarts fails the test.
  const chatter = `for i in $(seq 150); do echo 'running 1 test from ./a.test.ts'; ` +
    `echo 'Check a.test.ts'; echo 'still waiting ... ok'; echo 'retry (1ms)'; sleep 0.2; done`
  const { success, output } = await capture([`-c`, chatter], {
    command: `sh`,
    deadlineMs: 2_000,
    interruptGraceMs: 5_000,
  })
  expect(success).toBe(false)
  expect(output).toContain(`s without a new test result. Running: unknown\n`)
})

Deno.test(`capture kills a group that goes silent after its results, naming the last`, async () => {
  // The results span longer than the deadline, and the silence ends by itself after 60 s.
  const script = `for i in 1 2 3 4 5 6; do echo "t$i ... ok (1ms)"; sleep 1; done; exec sleep 60`
  const { success, output } = await capture([`-c`, script], { command: `sh`, deadlineMs: 4_000 })
  expect(success).toBe(false)
  expect(output).toContain(`Running: unknown\nLast result: t6 ... ok (1ms)\n`)
})

Deno.test(`capture names the tests of a group that answers SIGINT slowly`, async () => {
  // Like `deno test` on a starved host: it prints the pending tests seconds after the SIGINT.
  const slow = `trap 'sleep 8; echo "The following tests were pending:"; echo; ` +
    `echo "slow one => ./a.test.ts:1:6"; exit 130' INT; while :; do sleep 1; done`
  const { success, output } = await capture([`-c`, slow], { command: `sh`, deadlineMs: 5_000 })
  expect(success).toBe(false)
  expect(output).toContain(`s without a new test result. Running: \nslow one => ./a.test.ts:1:6\n`)
})

Deno.test(`capture of a missing command leaves no timer or signal listener behind`, async () => {
  const dir = await Deno.makeTempDir()
  let runner: Deno.ChildProcess | undefined
  try {
    const script = join(dir, `missing.ts`)
    const testTs = new URL(`./test.ts`, import.meta.url).href
    await Deno.writeTextFile(
      script,
      `import { capture } from ${JSON.stringify(testTs)}\n` +
        `await capture([], { command: \`./missing\` }).then(() => Deno.exit(1), () => {})\n` +
        `if (Deno.args[0]) {\n` +
        `  Deno.kill(Deno.pid, \`SIGTERM\`)\n` +
        `  await new Promise((resolve) => setTimeout(resolve, 30_000))\n` +
        `}\n`,
    )
    const run = async (...args: string[]) => {
      runner = new Deno.Command(`deno`, {
        args: [`run`, `--no-prompt`, `--no-check`, `--allow-run`, script, ...args],
        stdout: `null`,
        stderr: `null`,
      }).spawn()
      // A timer left running would keep the script alive for minutes, so stop waiting at 30 s.
      return await Promise.race([runner.status, delay(30_000).then(() => undefined)])
    }
    expect((await run())?.success).toBe(true)
    // With no listener left the signal itself ends the script; a leftover one would call `exit`.
    expect((await run(`signal-self`))?.signal).toBe(`SIGTERM`)
  } finally {
    try {
      runner?.kill(`SIGKILL`)
    } catch { /* Already gone. */ }
    await Deno.remove(dir, { recursive: true })
  }
})

/** Sends `name` to a script running `capture` and checks the group's child dies with it. */
const forwards = (name: `SIGHUP` | `SIGTERM`, code: number) => async () => {
  const dir = await Deno.makeTempDir()
  // The group writes its child's pid to a file; `cat` reads it, as this group has no read access.
  const childPid = async () =>
    Number(
      new TextDecoder().decode(
        (await new Deno.Command(`sh`, { args: [`-c`, `cat pid 2>/dev/null`], cwd: dir }).output())
          .stdout,
      ),
    )
  const alive = (pid: number) => {
    try {
      Deno.kill(pid, `SIGCONT`)
      return true
    } catch {
      return false
    }
  }
  let runner: Deno.ChildProcess | undefined
  let pid = 0
  try {
    const script = join(dir, `forward.ts`)
    const testTs = new URL(`./test.ts`, import.meta.url).href
    // A loaded host can stall the runner between any two steps of `capture`. Stalling it before each
    // signal listener is added shows a group that runs before the runner can forward to it.
    await Deno.writeTextFile(
      script,
      `import { capture } from ${JSON.stringify(testTs)}\n` +
        `const add = Deno.addSignalListener\n` +
        `Deno.addSignalListener = (signal, listener) => {\n` +
        `  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2_000)\n` +
        `  add(signal, listener)\n` +
        `}\n` +
        `await capture([\`-c\`, \`sleep 600 & echo $! > pid; wait\`], { command: \`sh\` })\n`,
    )
    runner = new Deno.Command(`deno`, {
      args: [`run`, `--no-prompt`, `--no-check`, `--allow-run`, script],
      cwd: dir,
      stdout: `null`,
      stderr: `null`,
    }).spawn()
    const giveUp = performance.now() + 60_000
    while (!pid && performance.now() < giveUp) {
      await delay(100)
      pid = await childPid()
    }
    expect(alive(pid)).toBe(true)
    runner.kill(name)
    expect((await runner.status).code).toBe(code)
    const waitUntil = performance.now() + 5_000
    while (alive(pid) && performance.now() < waitUntil) await delay(100)
    expect(alive(pid)).toBe(false)
  } finally {
    try {
      runner?.kill(`SIGKILL`)
    } catch { /* Already gone. */ }
    try {
      if (pid > 1) Deno.kill(pid, `SIGKILL`)
    } catch { /* Already gone. */ }
    await Deno.remove(dir, { recursive: true })
  }
}

Deno.test(`capture forwards a SIGHUP to its group and exits 129`, forwards(`SIGHUP`, 129))
Deno.test(`capture forwards a SIGTERM to its group and exits 143`, forwards(`SIGTERM`, 143))

Deno.test(`capture stops both the shell and its child when aborted`, async () => {
  const dir = await Deno.makeTempDir()
  const readPid = async (file: string) =>
    Number(
      new TextDecoder().decode(
        (await new Deno.Command(`sh`, { args: [`-c`, `cat ${file} 2>/dev/null`], cwd: dir })
          .output()).stdout,
      ),
    )
  const alive = (pid: number) => {
    try {
      Deno.kill(pid, `SIGCONT`)
      return true
    } catch {
      return false
    }
  }
  const abort = new AbortController()
  const run = capture(
    [
      `-c`,
      `echo $$ > parent.tmp && mv parent.tmp parent; ` +
        `sh -c 'echo $$ > child.tmp && mv child.tmp child; exec sleep 600'; :`,
    ],
    {
      command: `sh`,
      cwd: dir,
      signal: abort.signal,
      deadlineMs: 60_000,
      interruptGraceMs: 25_000,
    },
  )
  let parentPid = 0
  let childPid = 0
  try {
    const giveUp = performance.now() + 60_000
    while ((parentPid <= 1 || childPid <= 1) && performance.now() < giveUp) {
      await delay(100)
      if (parentPid <= 1) parentPid = await readPid(`parent`)
      if (childPid <= 1) childPid = await readPid(`child`)
    }
    if (parentPid <= 1 || childPid <= 1) {
      abort.abort()
      await run
      throw new Error(`The shell and child did not write their PIDs within 60 s`)
    }
    expect(childPid).not.toBe(parentPid)
    expect(alive(parentPid)).toBe(true)
    expect(alive(childPid)).toBe(true)
    const stoppedAt = performance.now()
    abort.abort()
    const { success } = await run
    expect(success).toBe(false)
    expect(performance.now() - stoppedAt).toBeLessThan(20_000)
    // A killed process stays visible until its parent reaps it, so give that a few seconds.
    const waitUntil = performance.now() + 5_000
    while ((alive(parentPid) || alive(childPid)) && performance.now() < waitUntil) await delay(100)
    expect(alive(parentPid)).toBe(false)
    expect(alive(childPid)).toBe(false)
  } finally {
    try {
      if (childPid > 1) Deno.kill(childPid, `SIGKILL`)
    } catch { /* Already gone. */ }
    try {
      if (parentPid > 1) Deno.kill(parentPid, `SIGKILL`)
    } catch { /* Already gone. */ }
    await Deno.remove(dir, { recursive: true })
  }
})

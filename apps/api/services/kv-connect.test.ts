import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { connectKvWithRetry, KV_CONNECT_ATTEMPTS } from "./kv-connect.ts"

const timeout = () => new DOMException(`The operation was aborted due to timeout`, `TimeoutError`)

/** A connect that fails `failures` times, then returns `kv`. */
function flaky(failures: number) {
  let calls = 0
  return {
    connect: () => (++calls <= failures ? Promise.reject(timeout()) : Promise.resolve(`kv`)),
    calls: () => calls,
  }
}

describe("connectKvWithRetry", () => {
  it("returns the store when a later attempt succeeds, logging each failure", async () => {
    const source = flaky(2)
    const logged: unknown[][] = []
    const sleeps: number[] = []

    const kv = await connectKvWithRetry(
      source.connect,
      (...data) => logged.push(data),
      (ms) => Promise.resolve(void sleeps.push(ms)),
    )

    expect(kv).toBe(`kv`)
    expect(source.calls()).toBe(3)
    expect(logged).toHaveLength(2)
    expect(String(logged[0][0])).toContain(`KV connect failed`)
    expect(sleeps).toHaveLength(2)
  })

  it("throws an error naming the step, with the failure as its cause, after the last attempt", async () => {
    const source = flaky(KV_CONNECT_ATTEMPTS)

    const error = await connectKvWithRetry(source.connect, () => {}, () => Promise.resolve())
      .then(() => null, (thrown: Error) => thrown)

    expect(source.calls()).toBe(KV_CONNECT_ATTEMPTS)
    expect(error?.message).toContain(`connecting to KV`)
    expect((error?.cause as DOMException).name).toBe(`TimeoutError`)
  })
})

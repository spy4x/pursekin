/** Tries to open the Valkey connection this many times before the API gives up. */
export const KV_CONNECT_ATTEMPTS = 4
const KV_CONNECT_RETRY_DELAY_MS = 2000

/**
 * Opens the API's Valkey connection, trying again when an attempt fails. The store bounds each
 * attempt to 5 seconds and fails it with a bare `TimeoutError`, so a loaded host (a cold CI
 * runner) that answers late would stop the API at start-up with no hint of which step it was.
 * Each failed attempt is logged by name; the last one throws an error that names the step and
 * keeps the failure as its `cause`.
 */
export async function connectKvWithRetry<T>(
  connect: () => Promise<T>,
  log: (...data: unknown[]) => void,
  sleep: (milliseconds: number) => Promise<void> = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 1;; attempt++) {
    try {
      return await connect()
    } catch (error) {
      if (attempt >= KV_CONNECT_ATTEMPTS) {
        throw new Error(`Start-up failed: connecting to KV (Valkey) failed ${attempt} times`, {
          cause: error,
        })
      }
      log(`KV connect failed (attempt ${attempt} of ${KV_CONNECT_ATTEMPTS}), retrying`, error)
      await sleep(KV_CONNECT_RETRY_DELAY_MS)
    }
  }
}

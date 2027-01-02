import { computed, type ReadonlySignal, signal } from "@preact/signals"
import type { SyncRunner, SyncRunnerState } from "@spy4x/realtime/sync-runner"
import type { OfflineLayer } from "./index.ts"
import type { TransactionEntry } from "./transactions-cache.ts"
import { goneReference, TRANSACTIONS_COLLECTION } from "./transactions-collection.ts"
import type { TransferEntry } from "./transfers-cache.ts"
import { goneAccount, TRANSFERS_COLLECTION } from "./transfers-collection.ts"
import type { Collections, CollectionsOptions } from "@spy4x/realtime/collections"

/**
 * What a sign-out must know about the writes that have not reached the server: how many there are,
 * how many wait on the person's choice, and where that choice is made.
 */
export interface UnsentCounts {
  /** Every queued write (notes, tags, entries and transfers), those that wait on a choice included. */
  unsent: number
  /**
   * The writes that never send by themselves: the server refused them (a conflict), or they are
   * held back by a parent in conflict.
   */
  conflicts: number
  /** The group whose page shows the choice: see {@link UnsentCounts.reviewAt}. */
  reviewGroupId: string | null
  /**
   * Where that choice is made: the sync strip, for the first write that waits on a choice and that
   * the strip shows; else the transactions list, when every such write is an entry whose account
   * or category was deleted, or a transfer whose account was (the strip leaves those to the list).
   */
  reviewAt: "strip" | "transactions"
}

/** Read only the fields common to the registered outboxes, in parent-first order. */
export function queuedWrites(
  collections: Collections,
  definitions: CollectionsOptions[`collections`],
) {
  const held = new Set(
    collections.waiting().filter((entry) => entry.onPerson)
      .map((entry) => `${entry.collection}\0${entry.entityId}`),
  )
  return definitions.flatMap((definition) =>
    collections.get(definition).outbox.entries().map((entry) => ({
      collection: definition.name,
      entry,
      payload: entry.payload as {
        groupId: string
        name?: string
        title?: string
        date?: string
        memo?: string
      },
      conflict: entry.status === `conflict` || held.has(`${definition.name}\0${entry.entityId}`),
    }))
  )
}

/**
 * Whether the choice about a refused write is made on the transactions list, not on the sync strip:
 * an entry whose account or category was deleted, or a transfer whose account was.
 */
export function isListChoice(
  { collection, entry }: { collection: string; entry: unknown },
): boolean {
  return (collection === TRANSACTIONS_COLLECTION &&
    goneReference(entry as TransactionEntry) !== null) ||
    (collection === TRANSFERS_COLLECTION && goneAccount(entry as TransferEntry))
}

/** Counts the layer's queued writes as {@link UnsentCounts}. */
export function countUnsent(layer: OfflineLayer): UnsentCounts {
  const writes = layer.queued.value
  const stuck = writes.filter((write) => write.conflict)
  const onStrip = stuck.find((write) => !isListChoice(write))
  return {
    unsent: writes.length,
    conflicts: stuck.length,
    reviewGroupId: (onStrip ?? stuck[0])?.payload.groupId ?? null,
    reviewAt: onStrip || stuck.length === 0 ? "strip" : "transactions",
  }
}

/** Where the wait for the queue stands, in the words `UnsentChangesDialog` takes. */
export type UnsentState = "ask" | "sending" | "offline" | "retrying"

/** What the sign-out dialog shows. */
export interface UnsentView extends UnsentCounts {
  /** Writes that reached the server since the person chose to send. */
  sent: number
  state: UnsentState
}

/** The queue watched while a sign-out waits for it. */
export interface UnsentWait {
  view: ReadonlySignal<UnsentView>
  /** "Send, then sign out": sends the queue now. The runner keeps retrying with its backoff. */
  send(): void
  /** Stops watching the runner. */
  dispose(): void
}

/** Options of {@link watchUnsent}. */
export interface WatchUnsentOptions {
  layer: OfflineLayer
  /** Whether the browser has a network; a signal, so the view follows it. */
  online: ReadonlySignal<boolean>
  /** Whether the queue may be sent now: the page is signed in as its user, with a network. */
  canSend(): boolean
}

/** Watches the layer's queue for a sign-out, as {@link watchQueue} does. */
export function watchUnsent({ layer, ...rest }: WatchUnsentOptions): UnsentWait {
  return watchQueue({ counts: () => countUnsent(layer), runner: layer.runner, ...rest })
}

/** Options of {@link watchQueue}. */
export interface WatchQueueOptions extends Omit<WatchUnsentOptions, "layer"> {
  /** The queue's counts as they are now; it reads signals, so the view follows them. */
  counts(): UnsentCounts
  /** What sends the queue. */
  runner: Pick<SyncRunner, "getState" | "subscribe" | "kick">
}

/**
 * Watches a queue for a sign-out. Before {@link UnsentWait.send} the state is `ask`; after it,
 * `offline` while nothing can be sent, `retrying` while the runner waits after a failed run, and
 * `sending` otherwise. The runner already sends on reconnect and retries with backoff, so nothing
 * here sends twice: `send` only asks it to run now.
 */
export function watchQueue(
  { counts: read, runner: sender, online, canSend }: WatchQueueOptions,
): UnsentWait {
  const runner = signal<SyncRunnerState>(sender.getState())
  const stop = sender.subscribe((state) => runner.value = state)
  const sendingFrom = signal<number | null>(null)
  const view = computed((): UnsentView => {
    const counts = read()
    const sendable = counts.unsent - counts.conflicts
    const from = sendingFrom.value
    if (from === null) return { ...counts, sent: 0, state: "ask" }
    const sent = Math.max(0, from - sendable)
    // Read both signals on every run, so the view follows the network and the runner.
    const offline = !online.value || !canSend()
    const failing = runner.value.failures > 0 && !runner.value.running
    return {
      ...counts,
      sent,
      state: offline ? "offline" : failing ? "retrying" : "sending",
    }
  })
  return {
    view,
    send() {
      if (sendingFrom.value !== null) return
      const counts = read()
      sendingFrom.value = counts.unsent - counts.conflicts
      void sender.kick()
    },
    dispose: stop,
  }
}

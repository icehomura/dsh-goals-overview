/**
 * Live overview source over the DSH client session model. Every session-list
 * snapshot carries its summary projections, so one subscription yields the
 * current goal of every session and every unsent queue entry without opening a
 * conversation.
 */

import { buildBoard, emptyBoard, type BoardState } from '../core/board.ts'
import { collectObservations, readInjectedProfile } from '../core/dsh-projection.ts'
import type { OverviewSource } from '../core/source.ts'
import { GoalRunTracker } from '../core/timer.ts'

/** Observable session-list face of `ctx.sessions`. */
export interface SessionsListBridge {
  /** Current `SessionListState` snapshot. */
  getSnapshot(): unknown
  /** Subscribe to list and projection changes. */
  subscribe(listener: () => void): () => void
}

/** Minimum `ctx.sessions` face this plugin consumes. */
export interface SessionsBridge {
  readonly list: SessionsListBridge
}

/** Live source plus its lifecycle and manual refresh. */
export interface OverviewController extends OverviewSource {
  /** Recompute the board from the current snapshot. */
  refresh(): void
  /** Release the subscription and every listener. */
  dispose(): void
}

/** Tracked timing older than this is dropped; goals keep their state while projected. */
export const TRACKER_RETENTION_MS = 60 * 60 * 1_000

/** Stable queue identity used for waiting time and row keys. */
function queueKeyOf(sessionId: string, id: string): string {
  return `${sessionId}\u0000${id}`
}

/**
 * Build a live overview source over the client session model.
 * @param bridge - `ctx.sessions` face to observe.
 * @param options - clock override, for tests.
 * @returns the source plus its lifecycle.
 */
export function createOverviewSource(
  bridge: SessionsBridge,
  options: { readonly now?: () => number } = {},
): OverviewController {
  const clock = options.now ?? (() => Date.now())
  const tracker = new GoalRunTracker()
  const listeners = new Set<() => void>()
  const queueFirstSeen = new Map<string, number>()
  let board: BoardState = emptyBoard()
  let disposed = false

  const notify = (): void => {
    for (const listener of listeners) listener()
  }

  const recompute = (): void => {
    if (disposed) return
    const at = clock()
    const observations = collectObservations(bridge.list.getSnapshot())
    tracker.observe(observations.goals, at)
    tracker.prune(TRACKER_RETENTION_MS, at)
    const queuedKeys = new Set<string>()
    for (const item of observations.queued) {
      const key = queueKeyOf(item.sessionId, item.id)
      queuedKeys.add(key)
      if (!queueFirstSeen.has(key)) queueFirstSeen.set(key, at)
    }
    for (const key of queueFirstSeen.keys()) {
      if (!queuedKeys.has(key)) queueFirstSeen.delete(key)
    }
    board = buildBoard({
      profile: readInjectedProfile(),
      goals: observations.goals,
      queued: observations.queued,
      tracker,
      at,
      queueFirstSeen,
    })
    notify()
  }

  const unsubscribe = bridge.list.subscribe(recompute)
  recompute()

  return {
    getSnapshot: () => board,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    refresh: recompute,
    dispose: () => {
      if (disposed) return
      disposed = true
      unsubscribe()
      listeners.clear()
    },
  }
}

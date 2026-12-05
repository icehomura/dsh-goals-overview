/**
 * Live overview source over the DSH client session model. Every session-list
 * snapshot carries its summary projections, so one subscription yields the
 * current goal of every session without opening a conversation. Observed goals
 * are mirrored into the host-owned archive, which keeps the exact objective
 * after the projection is replaced or cleared.
 */

import { applyArchiveOperations, archivedGoalOf, completedArchived, sameArchivedState } from '../core/archive.ts'
import { buildBoard, emptyBoard, type BoardState } from '../core/board.ts'
import { projectNameOf, readGoals, readInjectedProfile } from '../core/dsh-projection.ts'
import type { ArchivedGoal, ArchiveOperation, GoalRecord } from '../core/model.ts'
import type { OverviewSource } from '../core/source.ts'
import { GoalRunTracker } from '../core/timer.ts'
import { createArchiveTransport, type ArchiveTransport } from './archive-transport.ts'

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

/** Observable Workspace state face of `ctx.workspaces`. */
export interface WorkspaceListBridge {
  /** Current `WorkspaceSnapshot`, including the archived Session set. */
  getSnapshot(): unknown
  /** Subscribe to archive, pin, and row changes. */
  subscribe(listener: () => void): () => void
}

/** Live source plus its lifecycle and list management. */
export interface OverviewController extends OverviewSource {
  /** Recompute the board from the current snapshot. */
  refresh(): void
  /** Release the subscription and every listener. */
  dispose(): void
  /** Delete one persisted record from the completed list. */
  deleteArchived(key: string): void
  /** Delete every visible completed record. */
  clearCompleted(): void
}

/** Options of the live source. */
export interface OverviewSourceOptions {
  /** Clock override, for tests. */
  readonly now?: () => number
  /** Persistence transport override, for tests. */
  readonly transport?: ArchiveTransport
  /** Flush delay for archive writes in milliseconds. */
  readonly flushDelayMs?: number
  /**
   * Workspace state, used to hide goals whose Session was archived. DSH's
   * "delete session" only archives the Session, so its goal must disappear from
   * the overview without being re-labeled or completed by the plugin.
   */
  readonly workspaces?: WorkspaceListBridge
}

/** Read the archived Session ids out of a Workspace snapshot. */
function archivedSessionIdsOf(snapshot: unknown): Set<string> {
  if (!isRecord(snapshot) || !Array.isArray(snapshot.archivedSessionIds)) return new Set()
  const ids = new Set<string>()
  for (const id of snapshot.archivedSessionIds) {
    if (typeof id === 'string' && id !== '') ids.add(id)
  }
  return ids
}

/**
 * Map every accounted Session to its Workspace title, so a goal row can name
 * the project instead of the session.
 */
function workspaceProjectsOf(snapshot: unknown): Map<string, string> {
  const projects = new Map<string, string>()
  if (!isRecord(snapshot) || !Array.isArray(snapshot.items)) return projects
  for (const item of snapshot.items) {
    if (!isRecord(item)) continue
    const path = typeof item.path === 'string' ? item.path : undefined
    const title = typeof item.title === 'string' && item.title !== ''
      ? item.title
      : projectNameOf(path)
    if (title === undefined) continue
    const sessionIds = Array.isArray(item.sessionIds) ? item.sessionIds : []
    for (const id of sessionIds) {
      if (typeof id === 'string' && id !== '') projects.set(id, title)
    }
  }
  return projects
}

/** Stable identity of one projected goal. */
function goalKeyOf(goal: GoalRecord): string {
  return `${goal.sessionId}\u0000${goal.id}`
}

/** Narrow an unknown value to a plain record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Tracked timing older than this is dropped; goals keep their state while projected. */
export const TRACKER_RETENTION_MS = 60 * 60 * 1_000

/**
 * Build a live overview source over the client session model.
 * @param bridge - `ctx.sessions` face to observe.
 * @param options - clock, persistence, and flush overrides.
 * @returns the source plus its lifecycle.
 */
export function createOverviewSource(
  bridge: SessionsBridge,
  options: OverviewSourceOptions = {},
): OverviewController {
  const clock = options.now ?? (() => Date.now())
  const transport = options.transport ?? createArchiveTransport()
  const flushDelayMs = options.flushDelayMs ?? 400
  const tracker = new GoalRunTracker()
  const listeners = new Set<() => void>()
  let archive: readonly ArchivedGoal[] = []
  let goals: readonly GoalRecord[] = []
  let archivedGoals: readonly GoalRecord[] = []
  let board: BoardState = emptyBoard()
  let loaded = false
  let disposed = false
  // Archived Sessions hide their goals; the tracker still needs one completion
  // instant per hidden goal so reopening the Session restarts the clock there.
  const hiddenSince = new Map<string, number>()
  let pending: ArchiveOperation[] = []
  let flushTimer: ReturnType<typeof setTimeout> | undefined

  const notify = (): void => {
    for (const listener of listeners) listener()
  }

  const flush = (): void => {
    flushTimer = undefined
    if (pending.length === 0) return
    const operations = pending
    pending = []
    void transport.apply(operations).catch((error: unknown) => {
      console.warn('[goals-overview] archive write failed:', error)
    })
  }

  const enqueue = (operations: readonly ArchiveOperation[]): void => {
    if (operations.length === 0) return
    pending = [...pending, ...operations]
    if (flushTimer !== undefined) return
    flushTimer = setTimeout(flush, flushDelayMs)
  }

  const rebuild = (at: number): void => {
    board = buildBoard({ profile: readInjectedProfile(), goals, tracker, at, archive, archivedGoals })
    notify()
  }

  /**
   * Project one goal for the tracker only: a goal of an archived Session is
   * settled at the instant it was hidden, so it neither keeps timing nor
   * contributes to the board or the persisted archive.
   */
  const hiddenGoalForTracker = (
    goal: GoalRecord,
    archived: ReadonlySet<string>,
    at: number,
  ): GoalRecord => {
    if (!archived.has(goal.sessionId)) {
      hiddenSince.delete(goalKeyOf(goal))
      return goal
    }
    if (goal.phase !== 'active' && goal.phase !== 'blocked') return goal
    const key = goalKeyOf(goal)
    const hiddenAt = hiddenSince.get(key) ?? at
    hiddenSince.set(key, hiddenAt)
    const { blockedReason: _blockedReason, ...rest } = goal
    return { ...rest, phase: 'complete', updatedAt: Math.max(goal.updatedAt, hiddenAt) }
  }

  const recompute = (): void => {
    if (disposed || !loaded) return
    const at = clock()
    const workspaceSnapshot = options.workspaces?.getSnapshot()
    const archived = workspaceSnapshot === undefined
      ? new Set<string>()
      : archivedSessionIdsOf(workspaceSnapshot)
    const projects = workspaceSnapshot === undefined
      ? undefined
      : workspaceProjectsOf(workspaceSnapshot)
    // DSH's "delete session" archives the session; its goals are simply hidden
    // from this overview, never re-labeled or completed by the plugin. The
    // tracker still sees a settled copy so the clock stops while hidden and
    // restarts when the Session is reopened.
    const observed = readGoals(bridge.list.getSnapshot(), projects)
    const hidden = observed.filter(goal => archived.has(goal.sessionId))
    goals = observed.filter(goal => !archived.has(goal.sessionId))
    archivedGoals = hidden
    tracker.observe(observed.map(goal => hiddenGoalForTracker(goal, archived, at)), at)
    tracker.prune(TRACKER_RETENTION_MS, at)
    const known = new Map(archive.map(entry => [entry.key, entry]))
    const operations: ArchiveOperation[] = []
    for (const goal of goals) {
      const entry = archivedGoalOf(goal, tracker.view(goal, at), at)
      const existing = known.get(entry.key)
      // A tombstone in the same state stays hidden; a real change revives it.
      if (existing !== undefined && sameArchivedState(existing, entry)) continue
      operations.push({ kind: 'upsert', entry })
    }
    if (operations.length > 0) {
      archive = applyArchiveOperations(archive, operations, at)
      enqueue(operations)
    }
    rebuild(at)
  }

  const unsubscribe = bridge.list.subscribe(() => { recompute() })
  const unsubscribeWorkspaces = options.workspaces?.subscribe(() => { recompute() })
  void (async () => {
    try {
      archive = await transport.load()
    } catch (error) {
      console.warn('[goals-overview] archive load failed:', error)
    }
    loaded = true
    recompute()
  })()

  return {
    getSnapshot: () => board,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    refresh: () => { recompute() },
    deleteArchived: (key: string) => {
      const at = clock()
      const operation: ArchiveOperation = { kind: 'remove', key }
      archive = applyArchiveOperations(archive, [operation], at)
      enqueue([operation])
      rebuild(at)
    },
    clearCompleted: () => {
      const targets = board.completed.map(entry => entry.key)
      if (targets.length === 0) return
      const at = clock()
      const operations: ArchiveOperation[] = targets.map(key => ({ kind: 'remove', key }))
      archive = applyArchiveOperations(archive, operations, at)
      enqueue(operations)
      rebuild(at)
    },
    dispose: () => {
      if (disposed) return
      disposed = true
      unsubscribe()
      unsubscribeWorkspaces?.()
      listeners.clear()
      if (flushTimer !== undefined) {
        clearTimeout(flushTimer)
        flushTimer = undefined
        flush()
      }
    },
  }
}

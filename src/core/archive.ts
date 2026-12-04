/**
 * Archive rules: how observed goals become persisted records, how records merge
 * under user deletions, and how the completed list is chosen. Pure functions
 * shared by the browser source and the host store so both sides agree.
 */

import type { ArchivedGoal, ArchiveOperation, GoalPhase, GoalRecord } from './model.ts'
import { liveElapsed, type GoalTimerView } from './timer.ts'

const PHASES: ReadonlySet<string> = new Set<GoalPhase>(['active', 'paused', 'blocked', 'complete'])

/** Longest objective text the archive keeps, in code units. */
export const ARCHIVE_OBJECTIVE_LIMIT = 20_000

/** Longest session label the archive keeps, in code units. */
export const ARCHIVE_TITLE_LIMIT = 500

/** Maximum record key length. */
export const ARCHIVE_KEY_LIMIT = 512

/** Maximum operations accepted in one write. */
export const ARCHIVE_OPERATION_LIMIT = 1_000

/** Narrow an unknown value to a plain record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Read one archived record from wire or file JSON.
 * @param value - untrusted value.
 * @returns the record, or null when required fields are missing or mis-typed.
 */
export function decodeArchivedGoal(value: unknown): ArchivedGoal | null {
  if (!isRecord(value)) return null
  const key = typeof value.key === 'string' ? value.key : ''
  const objective = typeof value.objective === 'string' ? value.objective : null
  const phase = typeof value.phase === 'string' && PHASES.has(value.phase) ? value.phase as GoalPhase : null
  if (key === '' || key.length > ARCHIVE_KEY_LIMIT || objective === null || phase === null) return null
  const integer = (input: unknown, fallback = 0): number => (
    typeof input === 'number' && Number.isFinite(input) ? Math.max(0, Math.trunc(input)) : fallback
  )
  return {
    key,
    sessionId: typeof value.sessionId === 'string' ? value.sessionId : '',
    // Older records stored the session label; promote it to the project field.
    project: (typeof value.project === 'string'
      ? value.project
      : typeof value.sessionTitle === 'string' ? value.sessionTitle : '').slice(0, ARCHIVE_TITLE_LIMIT),
    goalId: typeof value.goalId === 'string' ? value.goalId : '',
    objective: objective.slice(0, ARCHIVE_OBJECTIVE_LIMIT),
    phase,
    roundsStarted: integer(value.roundsStarted),
    maxGoalRounds: integer(value.maxGoalRounds),
    createdAt: integer(value.createdAt),
    updatedAt: integer(value.updatedAt),
    runMs: integer(value.runMs),
    totalMs: integer(value.totalMs),
    savedAt: integer(value.savedAt),
    ...(typeof value.deletedAt === 'number' && Number.isFinite(value.deletedAt)
      ? { deletedAt: Math.max(0, Math.trunc(value.deletedAt)) }
      : {}),
  }
}

/**
 * Read one archive mutation from untrusted JSON.
 * @param value - untrusted operation.
 * @returns the operation, or null when malformed.
 */
export function decodeArchiveOperation(value: unknown): ArchiveOperation | null {
  if (!isRecord(value)) return null
  if (value.kind === 'remove') {
    return typeof value.key === 'string' && value.key !== '' && value.key.length <= ARCHIVE_KEY_LIMIT
      ? { kind: 'remove', key: value.key }
      : null
  }
  if (value.kind === 'upsert') {
    const entry = decodeArchivedGoal(value.entry)
    return entry === null ? null : { kind: 'upsert', entry }
  }
  return null
}

/** Maximum number of records the archive keeps. */
export const ARCHIVE_LIMIT = 500

/** Exact route the host half serves and the browser half calls. */
export const ARCHIVE_ROUTE = '/dsh-goals-overview/archive'

/**
 * Stable archive identity of one goal.
 * @param sessionId - session owning the goal.
 * @param goalId - goal identity inside the session.
 * @returns the record key.
 */
export function archiveKeyOf(sessionId: string, goalId: string): string {
  return `${sessionId}\u0000${goalId}`
}

/**
 * Snapshot one live goal into an archive record.
 * @param goal - current projection of the goal.
 * @param timer - timing read for that goal.
 * @param at - save instant in epoch milliseconds.
 * @returns the persisted record.
 */
export function archivedGoalOf(goal: GoalRecord, timer: GoalTimerView, at: number): ArchivedGoal {
  return {
    key: archiveKeyOf(goal.sessionId, goal.id),
    sessionId: goal.sessionId,
    project: goal.project,
    goalId: goal.id,
    objective: goal.objective,
    phase: goal.phase,
    roundsStarted: goal.roundsStarted,
    maxGoalRounds: goal.maxGoalRounds,
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
    runMs: liveElapsed(timer, at),
    totalMs: Math.max(timer.totalMs, liveElapsed(timer, at)),
    savedAt: at,
  }
}

/** Whether two records carry the same goal state, ignoring save bookkeeping. */
export function sameArchivedState(left: ArchivedGoal, right: ArchivedGoal): boolean {
  return left.objective === right.objective
    && left.phase === right.phase
    && left.updatedAt === right.updatedAt
    && left.roundsStarted === right.roundsStarted
    && left.maxGoalRounds === right.maxGoalRounds
    && left.project === right.project
}

/**
 * Apply archive mutations.
 *
 * A removed record becomes a tombstone instead of disappearing, so a goal the
 * user deleted is not re-added by the next observation of the same state. A
 * real change (objective, phase, revision, or rounds) revives it.
 * @param entries - current records.
 * @param operations - mutations to apply in order.
 * @param at - operation instant in epoch milliseconds.
 * @returns the new records, newest goal mutation first, capped by {@link ARCHIVE_LIMIT}.
 */
export function applyArchiveOperations(
  entries: readonly ArchivedGoal[],
  operations: readonly ArchiveOperation[],
  at: number,
): ArchivedGoal[] {
  const records = new Map<string, ArchivedGoal>()
  for (const entry of entries) records.set(entry.key, entry)
  for (const operation of operations) {
    if (operation.kind === 'remove') {
      const existing = records.get(operation.key)
      if (existing === undefined || existing.deletedAt !== undefined) continue
      records.set(operation.key, { ...existing, deletedAt: at })
      continue
    }
    const incoming = operation.entry
    const existing = records.get(incoming.key)
    if (existing === undefined) {
      records.set(incoming.key, incoming)
      continue
    }
    if (existing.deletedAt !== undefined && sameArchivedState(existing, incoming)) continue
    records.set(incoming.key, incoming)
  }
  return [...records.values()]
    .sort((left, right) => right.updatedAt - left.updatedAt || right.savedAt - left.savedAt)
    .slice(0, ARCHIVE_LIMIT)
}

/**
 * Records the completed list shows: finished goals the user has not deleted,
 * newest completion first.
 * @param entries - archived records.
 * @returns completed records in display order.
 */
export function completedArchived(entries: readonly ArchivedGoal[]): ArchivedGoal[] {
  return entries
    .filter(entry => entry.deletedAt === undefined && entry.phase === 'complete')
    .sort((left, right) => right.updatedAt - left.updatedAt)
}

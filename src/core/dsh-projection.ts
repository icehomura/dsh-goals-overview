/**
 * Readers for the DSH wire shapes this overview consumes: the goal projection
 * of one session, the inbox projection that holds unsent queue rows, and the
 * host-produced profile global. Every reader validates the shape it receives
 * and degrades to "nothing to show" instead of throwing, because projections
 * travel as JSON and may gain or lose fields across DSH versions.
 */

import type { GoalPhase, GoalRecord, ProfileInfo, QueuedGoal } from './model.ts'
import { profileOf } from './model.ts'
import { queuedGoalsOf } from './queue.ts'

/** Global the host plugin writes into the page with the serving profile. */
export const PROFILE_GLOBAL = '__DSH_GOALS_OVERVIEW__'

const PHASES: ReadonlySet<string> = new Set<GoalPhase>(['active', 'paused', 'blocked', 'complete'])

/** Narrow an unknown value to a plain record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Read a finite number, if present. */
function numberOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** Read a non-empty string, if present. */
function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}

/** Read a stable goal phase, if recognized. */
function phaseOf(value: unknown): GoalPhase | null {
  return typeof value === 'string' && PHASES.has(value) ? value as GoalPhase : null
}

/** Flatten a projected goal identity into this overview's record shape. */
function goalRecordOf(sessionId: string, sessionTitle: string, value: unknown): GoalRecord | null {
  if (!isRecord(value)) return null
  const snapshot = isRecord(value.goal) ? value.goal : null
  if (snapshot === null) return null
  const id = stringOf(snapshot.id)
  const phase = phaseOf(snapshot.phase)
  if (id === undefined || phase === null) return null
  const createdAt = numberOf(value.createdAt) ?? numberOf(snapshot.createdAt) ?? 0
  const updatedAt = numberOf(value.updatedAt) ?? numberOf(snapshot.updatedAt) ?? createdAt
  const blockedReason = isRecord(snapshot.blockedReason)
    ? stringOf(snapshot.blockedReason.message) ?? stringOf(snapshot.blockedReason.code)
    : undefined
  const objective = typeof snapshot.objective === 'string' ? snapshot.objective : ''
  return {
    sessionId,
    sessionTitle,
    id,
    objective,
    phase,
    roundsStarted: numberOf(value.roundsStarted) ?? 0,
    maxGoalRounds: numberOf(snapshot.maxGoalRounds) ?? 0,
    createdAt,
    updatedAt,
    ...(phase === 'blocked' && blockedReason !== undefined ? { blockedReason } : {}),
  }
}

/** Current goals and queued goal requests found in one session-list snapshot. */
export interface Observations {
  readonly goals: readonly GoalRecord[]
  readonly queued: readonly QueuedGoal[]
}

/** Empty observations. */
export const NO_OBSERVATIONS: Observations = { goals: [], queued: [] }

/**
 * Read every goal and queued goal request a client session-list snapshot carries.
 *
 * The snapshot is `SessionListState`: `ids` in display order, `byId` row
 * summaries with their own projection values, and `projectionsBySession` with
 * the freshly pulled values for sessions whose projections were read.
 * @param list - session-list snapshot from `ctx.sessions.list`.
 * @returns projections in list order.
 */
export function collectObservations(list: unknown): Observations {
  if (!isRecord(list)) return NO_OBSERVATIONS
  const byId = isRecord(list.byId) ? list.byId : {}
  const projections = isRecord(list.projectionsBySession) ? list.projectionsBySession : {}
  const ids: string[] = []
  if (Array.isArray(list.ids)) {
    for (const id of list.ids) if (typeof id === 'string' && id !== '') ids.push(id)
  }
  for (const id of Object.keys(projections)) if (!ids.includes(id)) ids.push(id)
  const goals: GoalRecord[] = []
  const queued: QueuedGoal[] = []
  for (const id of ids) {
    const row = isRecord(byId[id]) ? byId[id] : undefined
    const title = row === undefined
      ? id
      : stringOf(row.displayTitle) ?? stringOf(row.title) ?? id
    const values: Record<string, unknown> = {}
    if (row !== undefined && isRecord(row.projectionValues)) Object.assign(values, row.projectionValues)
    const projected = projections[id]
    if (isRecord(projected) && isRecord(projected.values)) Object.assign(values, projected.values)
    const goal = goalRecordOf(id, title, values.goal)
    if (goal !== null) goals.push(goal)
    queued.push(...queuedGoalsOf(id, title, values.inbox))
  }
  return { goals, queued }
}

/**
 * Read the profile name the host injected into this page.
 * @param scope - global object to read; defaults to `globalThis`.
 * @returns the profile, unknown when the host injected nothing.
 */
export function readInjectedProfile(scope: unknown = globalThis): ProfileInfo {
  if (!isRecord(scope)) return profileOf(null)
  const injected = scope[PROFILE_GLOBAL]
  if (!isRecord(injected)) return profileOf(null)
  return profileOf(stringOf(injected.profile) ?? null)
}

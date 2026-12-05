/**
 * Board assembly: the one view model the floating ball renders. It joins the
 * current goal projections, the archived completed goals, and the run tracker
 * into counts and rows, and stays free of React and DOM APIs.
 */

import { completedArchived } from './archive.ts'
import { formatRounds } from './format.ts'
import type { ArchivedGoal, GoalPhase, GoalRecord, ProfileInfo } from './model.ts'
import { profileOf } from './model.ts'
import type { GoalRunTracker, GoalTimerView } from './timer.ts'

/** One live goal row of the board. */
export interface GoalItem {
  /** Tracker identity of the goal. */
  readonly key: string
  /** Goal identity inside its session. */
  readonly id: string
  /** Session that owns the goal. */
  readonly sessionId: string
  /** Project the goal belongs to. */
  readonly project: string
  /** Human-requested completion objective. */
  readonly objective: string
  /** Current durable phase. */
  readonly phase: GoalPhase
  /** `started/max` round counter. */
  readonly rounds: string
  /** Timing read at board assembly time. */
  readonly timer: GoalTimerView
  /** Explanation carried only by a blocked goal. */
  readonly blockedReason?: string
}

/** Complete value the floating ball renders. */
export interface BoardState {
  /** Running profile of the host serving the page. */
  readonly profile: ProfileInfo
  /** Goals that are progressing right now, longest run first. */
  readonly running: readonly GoalItem[]
  /** Blocked goals, which the overview surfaces because they stop the clock. */
  readonly blocked: readonly GoalItem[]
  /** Persisted completed goals, newest completion first. */
  readonly completed: readonly ArchivedGoal[]
  /** Goals hidden because their session is archived, newest mutation first. */
  readonly archived: readonly GoalItem[]
  /** Number of progressing goals. */
  readonly runningCount: number
  /** Number of blocked goals. */
  readonly blockedCount: number
  /** Number of persisted completed goals. */
  readonly completedCount: number
  /** Goals hidden because their session is archived. */
  readonly archivedCount: number
  /** Running + blocked + completed + archived goals. */
  readonly totalCount: number
}

/** Empty board for one profile. */
export function emptyBoard(profile: ProfileInfo = profileOf(null)): BoardState {
  return {
    profile,
    running: [],
    blocked: [],
    completed: [],
    archived: [],
    runningCount: 0,
    blockedCount: 0,
    completedCount: 0,
    archivedCount: 0,
    totalCount: 0,
  }
}

/** Inputs of one board assembly. */
export interface BuildBoardInput {
  /** Profile reported by the host. */
  readonly profile: ProfileInfo
  /** Current goal projections. */
  readonly goals: readonly GoalRecord[]
  /** Tracker holding run segments. */
  readonly tracker: GoalRunTracker
  /** Assembly instant in epoch milliseconds. */
  readonly at: number
  /** Persisted goal records, newest first. */
  readonly archive?: readonly ArchivedGoal[]
  /** Goals hidden because their session is archived. */
  readonly archivedGoals?: readonly GoalRecord[]
}

/** Project one live goal into a board row. */
function goalItemOf(goal: GoalRecord, tracker: GoalRunTracker, at: number): GoalItem {
  const timer = tracker.view(goal, at)
  return {
    key: `${goal.sessionId}\u0000${goal.id}`,
    id: goal.id,
    sessionId: goal.sessionId,
    project: goal.project,
    objective: goal.objective,
    phase: goal.phase,
    rounds: formatRounds(goal.roundsStarted, goal.maxGoalRounds),
    timer,
    ...(goal.blockedReason === undefined ? {} : { blockedReason: goal.blockedReason }),
  }
}

/**
 * Assemble the board from the current projections and the persisted archive.
 * @param input - projections, tracker, archive, and assembly instant.
 * @returns counts and rows for the floating ball.
 */
export function buildBoard(input: BuildBoardInput): BoardState {
  const { profile, goals, tracker, at, archive = [], archivedGoals = [] } = input
  const running: GoalItem[] = []
  const blocked: GoalItem[] = []
  const liveGoalKeys = new Set<string>()
  for (const goal of goals) {
    if (goal.phase !== 'active' && goal.phase !== 'blocked') continue
    liveGoalKeys.add(`${goal.sessionId}\u0000${goal.id}`)
    if (goal.phase === 'active') running.push(goalItemOf(goal, tracker, at))
    else blocked.push(goalItemOf(goal, tracker, at))
  }
  running.sort((left, right) => (left.timer.startedAt ?? 0) - (right.timer.startedAt ?? 0))
  blocked.sort((left, right) => left.objective.localeCompare(right.objective))
  const completed = completedArchived(archive).filter(entry => !liveGoalKeys.has(entry.key))
  const archived = [...archivedGoals]
    // A goal that already finished is listed under completed, not again here.
    .filter(goal => goal.phase !== 'complete')
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .map(goal => goalItemOf({ ...goal, phase: 'complete' }, tracker, at))
  return {
    profile,
    running,
    blocked,
    completed,
    archived,
    runningCount: running.length,
    blockedCount: blocked.length,
    completedCount: completed.length,
    archivedCount: archived.length,
    totalCount: running.length + blocked.length + completed.length + archived.length,
  }
}

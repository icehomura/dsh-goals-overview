/**
 * Board assembly: the one view model the floating ball renders. It joins the
 * current goal projections, the pending queue, and the run tracker into counts
 * and rows, and stays free of React and DOM APIs.
 */

import { formatRounds } from './format.ts'
import type { GoalPhase, GoalRecord, ProfileInfo, QueuedGoal } from './model.ts'
import { profileOf } from './model.ts'
import type { GoalRunTracker, GoalTimerView } from './timer.ts'

/** One goal row of the board. */
export interface GoalItem {
  /** Tracker identity of the goal. */
  readonly key: string
  /** Goal identity inside its session. */
  readonly id: string
  /** Session that owns the goal. */
  readonly sessionId: string
  /** Human-facing session label. */
  readonly sessionTitle: string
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
  /** Queued goal requests that have not started yet. */
  readonly queued: readonly QueuedGoal[]
  /** Number of progressing goals. */
  readonly runningCount: number
  /** Number of blocked goals. */
  readonly blockedCount: number
  /** Number of queued goal requests. */
  readonly queuedCount: number
  /** Running plus queued goals: every goal this overview is still waiting on. */
  readonly totalActiveCount: number
}

/** Empty board for one profile. */
export function emptyBoard(profile: ProfileInfo = profileOf(null)): BoardState {
  return {
    profile,
    running: [],
    blocked: [],
    queued: [],
    runningCount: 0,
    blockedCount: 0,
    queuedCount: 0,
    totalActiveCount: 0,
  }
}

/** Inputs of one board assembly. */
export interface BuildBoardInput {
  /** Profile reported by the host. */
  readonly profile: ProfileInfo
  /** Current goal projections. */
  readonly goals: readonly GoalRecord[]
  /** Queued goal requests. */
  readonly queued: readonly QueuedGoal[]
  /** Tracker holding run segments. */
  readonly tracker: GoalRunTracker
  /** Assembly instant in epoch milliseconds. */
  readonly at: number
  /** First observation instant per queued message, keyed by session and message id. */
  readonly queueFirstSeen?: ReadonlyMap<string, number>
}

/** Project one goal into a board row. */
function goalItemOf(goal: GoalRecord, tracker: GoalRunTracker, at: number): GoalItem {
  const timer = tracker.view(goal, at)
  return {
    key: `${goal.sessionId}\u0000${goal.id}`,
    id: goal.id,
    sessionId: goal.sessionId,
    sessionTitle: goal.sessionTitle,
    objective: goal.objective,
    phase: goal.phase,
    rounds: formatRounds(goal.roundsStarted, goal.maxGoalRounds),
    timer,
    ...(goal.blockedReason === undefined ? {} : { blockedReason: goal.blockedReason }),
  }
}

/**
 * Assemble the board from the current projections.
 * @param input - projections, tracker, and assembly instant.
 * @returns counts and rows for the floating ball.
 */
export function buildBoard(input: BuildBoardInput): BoardState {
  const { profile, goals, queued, tracker, at, queueFirstSeen } = input
  const running: GoalItem[] = []
  const blocked: GoalItem[] = []
  for (const goal of goals) {
    if (goal.phase === 'active') running.push(goalItemOf(goal, tracker, at))
    else if (goal.phase === 'blocked') blocked.push(goalItemOf(goal, tracker, at))
  }
  running.sort((left, right) => (left.timer.startedAt ?? 0) - (right.timer.startedAt ?? 0))
  blocked.sort((left, right) => left.objective.localeCompare(right.objective))
  const queuedWithWait: QueuedGoal[] = queued.map((item) => {
    const firstSeenAt = queueFirstSeen?.get(`${item.sessionId}\u0000${item.id}`)
    return firstSeenAt === undefined ? item : { ...item, firstSeenAt }
  })
  return {
    profile,
    running,
    blocked,
    queued: queuedWithWait,
    runningCount: running.length,
    blockedCount: blocked.length,
    queuedCount: queuedWithWait.length,
    totalActiveCount: running.length + queuedWithWait.length,
  }
}

/**
 * Goal run timing. A goal is one durable run that may span many continuation
 * rounds; the clock starts when the run starts and stops only when the goal is
 * completed or blocked. A later resume starts a fresh run, so the live clock
 * restarts while the accumulated total keeps every earlier run.
 */

import type { GoalPhase, GoalRecord } from './model.ts'

/** One contiguous interval during which a goal run was progressing. */
export interface RunSegment {
  /** Epoch milliseconds the segment started. */
  readonly start: number
  /** Epoch milliseconds the segment stopped; `null` while it is still open. */
  readonly end: number | null
}

/** Accumulated timing of one goal identity. */
export interface GoalRunState {
  /** Identity of this tracked goal. */
  readonly key: string
  /** Lifecycle phase last observed. */
  phase: GoalPhase
  /** Contiguous progressing segments in chronological order. */
  readonly segments: RunSegment[]
  /** Latest observation time, used to settle a segment without a projected end. */
  lastObservedAt: number
}

/** Timing read for one goal at one instant. */
export interface GoalTimerView {
  /** Start of the current run, or `null` when the run already stopped. */
  readonly startedAt: number | null
  /** Closed runs before the current one, in milliseconds. */
  readonly baseMs: number
  /** Length of the current run when it already stopped. */
  readonly elapsedMs: number
  /** Total progressing time across every run of this goal, as of the read. */
  readonly totalMs: number
  /** Whether the goal is progressing right now. */
  readonly running: boolean
}

/** Stable tracker key of one projected goal. */
export function goalKeyOf(goal: GoalRecord): string {
  return `${goal.sessionId}\u0000${goal.id}`
}

/**
 * Track goal runs across projection updates.
 *
 * Rules:
 * - A running goal (`active`) is timed from its creation until it stops; every
 *   continuation round keeps the same segment open.
 * - `blocked` and `complete` settle the open segment at the projected mutation
 *   time and stop the clock.
 * - A goal that becomes `active` again starts a new segment at that mutation
 *   time, so the live clock restarts.
 * - A goal this client first sees after it stopped is timed from creation to
 *   its last mutation, so history is not lost.
 */
export class GoalRunTracker {
  private readonly states = new Map<string, GoalRunState>()

  /**
   * Fold the goals projected by one observation into the tracked state.
   * @param goals - current projections; goals absent from the list keep their state.
   * @param at - observation instant in epoch milliseconds.
   */
  observe(goals: readonly GoalRecord[], at: number): void {
    for (const goal of goals) {
      const key = goalKeyOf(goal)
      const state = this.states.get(key)
      if (state === undefined) {
        this.states.set(key, initialState(goal, at))
        continue
      }
      advance(state, goal, at)
    }
  }

  /**
   * Read the timing of one goal.
   * @param goal - current projection of the goal.
   * @param at - instant used to extend an open run.
   * @returns the goal's timing; zeroed when the goal is unknown.
   */
  view(goal: GoalRecord, at: number): GoalTimerView {
    const state = this.states.get(goalKeyOf(goal))
    if (state === undefined) return { startedAt: null, baseMs: 0, elapsedMs: 0, totalMs: 0, running: false }
    return viewOf(state, at)
  }

  /**
   * Drop tracked timing for goals this client has not observed recently.
   * @param olderThan - retention bound in epoch milliseconds.
   * @param at - current instant in epoch milliseconds.
   */
  prune(olderThan: number, at: number): void {
    for (const [key, state] of this.states) {
      if (at - state.lastObservedAt > olderThan) this.states.delete(key)
    }
  }

  /** Drop every tracked goal. */
  reset(): void {
    this.states.clear()
  }

  /** Number of tracked goals. */
  get size(): number {
    return this.states.size
  }
}

/** Build the initial timing of a goal seen for the first time. */
function initialState(goal: GoalRecord, at: number): GoalRunState {
  const stoppedAt = Math.max(goal.updatedAt, goal.createdAt)
  const segments: RunSegment[] = goal.phase === 'active'
    ? [{ start: goal.createdAt, end: null }]
    : [{ start: goal.createdAt, end: stoppedAt }]
  return { key: goalKeyOf(goal), phase: goal.phase, segments, lastObservedAt: at }
}

/** Fold one later observation into an existing state. */
function advance(state: GoalRunState, goal: GoalRecord, at: number): void {
  state.lastObservedAt = Math.max(state.lastObservedAt, at)
  if (goal.phase === state.phase) {
    // A continuation round revisits the same phase: the open segment stays open.
    if (goal.phase === 'active' && state.segments.every(segment => segment.end !== null)) {
      state.segments.push({ start: Math.max(goal.updatedAt, goal.createdAt), end: null })
    }
    return
  }
  const open = state.segments.at(-1)
  const stoppedAt = Math.max(goal.updatedAt, goal.createdAt, open?.start ?? 0)
  if (open !== undefined && open.end === null) {
    state.segments[state.segments.length - 1] = { start: open.start, end: stoppedAt }
  }
  if (goal.phase === 'active') {
    // Never reopen before the instant this client observed the resume: an
    // archive-synthesized completion can sit after the goal's own mutation time.
    state.segments.push({ start: Math.max(stoppedAt, at), end: null })
  }
  state.phase = goal.phase
}

/** Project the timing of one tracked state. */
function viewOf(state: GoalRunState, at: number): GoalTimerView {
  let totalMs = 0
  let baseMs = 0
  for (const segment of state.segments) {
    const end = segment.end ?? (state.phase === 'active' ? at : segment.start)
    const length = Math.max(0, end - segment.start)
    totalMs += length
    if (segment.end !== null) baseMs += length
  }
  const last = state.segments.at(-1)
  if (last === undefined) return { startedAt: null, baseMs: 0, elapsedMs: 0, totalMs: 0, running: false }
  if (last.end === null && state.phase === 'active') {
    return { startedAt: last.start, baseMs, elapsedMs: 0, totalMs, running: true }
  }
  const end = last.end ?? last.start
  return {
    startedAt: null,
    baseMs: totalMs,
    elapsedMs: Math.max(0, end - last.start),
    totalMs,
    running: false,
  }
}

/**
 * Extend a timing view to one instant.
 * @param view - timing read at the last observation.
 * @param at - current instant in epoch milliseconds.
 * @returns the live elapsed milliseconds of the current run.
 */
export function liveElapsed(view: GoalTimerView, at: number): number {
  if (view.startedAt === null) return view.elapsedMs
  return Math.max(0, at - view.startedAt)
}

/**
 * Accumulated progressing time across every run, extended to one instant.
 * A resumed goal keeps the time it already accumulated instead of restarting.
 * @param view - timing read at the last observation.
 * @param at - current instant in epoch milliseconds.
 * @returns total elapsed milliseconds; stopped goals return their final total.
 */
export function accumulatedElapsed(view: GoalTimerView, at: number): number {
  if (view.startedAt === null) return view.totalMs
  return view.baseMs + Math.max(0, at - view.startedAt)
}

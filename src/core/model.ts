/**
 * Domain vocabulary of the goals overview: the durable goal lifecycle a
 * session projects, the pending queues that may hold a goal request, and the
 * running profile reported by the host.
 */

/** Durable goal lifecycle phase, as projected by the DSH goal domain. */
export type GoalPhase = 'active' | 'paused' | 'blocked' | 'complete'

/** Pending agent-input lane a queued goal request waits in. */
export type QueueLane = 'next-turn' | 'next-step'

/** Coarse transport a DSH profile serves. */
export type ProfileKind = 'web' | 'desktop' | 'headless' | 'custom' | 'unknown'

/** Running profile of the host serving the page. */
export interface ProfileInfo {
  /** Profile name reported by the host; `null` when the page has no profile. */
  readonly name: string | null
  /** Coarse classification derived from {@link name}. */
  readonly kind: ProfileKind
}

/** One goal as its session currently projects it. */
export interface GoalRecord {
  /** Session that owns the goal. */
  readonly sessionId: string
  /** Human-facing session label, used to attribute a running goal. */
  readonly sessionTitle: string
  /** Goal identity; stable across every revision of one goal. */
  readonly id: string
  /** Human-requested completion objective. */
  readonly objective: string
  /** Current durable lifecycle phase. */
  readonly phase: GoalPhase
  /** Admitted continuation rounds. */
  readonly roundsStarted: number
  /** Total admitted goal-round cap. */
  readonly maxGoalRounds: number
  /** Epoch milliseconds of the create mutation, i.e. the first run's start. */
  readonly createdAt: number
  /** Epoch milliseconds of the latest goal mutation. */
  readonly updatedAt: number
  /** Explanation carried only while `phase` is `blocked`. */
  readonly blockedReason?: string
}

/** One queued message whose text requests a goal. */
export interface QueuedGoal {
  /** Message identity inside its session's inbox projection. */
  readonly id: string
  /** Objective text after the `/GOAL` prefix, possibly empty. */
  readonly objective: string
  /** Lane the message waits in. */
  readonly lane: QueueLane
  /** Session whose queue holds the message. */
  readonly sessionId: string
  /** Human-facing session label. */
  readonly sessionTitle: string
  /** Attachments carried by the queued message. */
  readonly attachments: QueueAttachments
  /** Epoch milliseconds this browser first observed the entry, absent until then. */
  readonly firstSeenAt?: number
}

/** Attachment summary of one queued message. */
export interface QueueAttachments {
  /** Number of image blocks. */
  readonly images: number
  /** Number of file blocks. */
  readonly files: number
  /** Names of the attached files in block order. */
  readonly fileNames: readonly string[]
}

/** Classify a reported profile name. */
export function profileKindOf(name: string | null): ProfileKind {
  if (name === null || name.trim() === '') return 'unknown'
  switch (name.trim().toLowerCase()) {
    case 'web': return 'web'
    case 'desktop': return 'desktop'
    case 'headless': return 'headless'
    default: return 'custom'
  }
}

/** Build a profile value from a reported name. */
export function profileOf(name: string | null): ProfileInfo {
  const normalized = name === null || name.trim() === '' ? null : name.trim()
  return { name: normalized, kind: profileKindOf(normalized) }
}

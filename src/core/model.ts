/**
 * Domain vocabulary of the goals overview: the durable goal lifecycle a
 * session projects, the archived copy of each goal this plugin keeps, and the
 * running profile reported by the host.
 */

/** Durable goal lifecycle phase, as projected by the DSH goal domain. */
export type GoalPhase = 'active' | 'paused' | 'blocked' | 'complete'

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
  /** Project the goal belongs to: its Workspace title, or the session directory name. */
  readonly project: string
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

/**
 * One persisted goal record. The host keeps these in its archive file so a
 * goal's exact wording survives goal replacement and clearing, which removes
 * the projection the live board reads.
 */
export interface ArchivedGoal {
  /** Stable identity: session id and goal id joined by NUL. */
  readonly key: string
  /** Session that owns the goal. */
  readonly sessionId: string
  /** Project the goal belongs to, at save time. */
  readonly project: string
  /** Goal identity inside its session. */
  readonly goalId: string
  /** Exact objective text, saved verbatim. */
  readonly objective: string
  /** Lifecycle phase at save time. */
  readonly phase: GoalPhase
  /** Admitted continuation rounds at save time. */
  readonly roundsStarted: number
  /** Admitted round cap at save time. */
  readonly maxGoalRounds: number
  /** Epoch milliseconds of the create mutation. */
  readonly createdAt: number
  /** Epoch milliseconds of the latest goal mutation. */
  readonly updatedAt: number
  /** Duration of the goal's last run in milliseconds. */
  readonly runMs: number
  /** Total progressing time across every run in milliseconds. */
  readonly totalMs: number
  /** Epoch milliseconds this record was last written. */
  readonly savedAt: number
  /** Present once the user removed the record from the list. */
  readonly deletedAt?: number
}

/** One mutation of the archive. */
export type ArchiveOperation =
  | { readonly kind: 'upsert'; readonly entry: ArchivedGoal }
  | { readonly kind: 'remove'; readonly key: string }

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

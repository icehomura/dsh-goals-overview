import { describe, expect, it } from 'vitest'
import { applyArchiveOperations, archiveKeyOf } from '../src/core/archive.ts'
import { buildBoard, emptyBoard } from '../src/core/board.ts'
import type { ArchivedGoal, GoalRecord, ProfileInfo } from '../src/core/model.ts'
import { profileOf } from '../src/core/model.ts'
import { GoalRunTracker } from '../src/core/timer.ts'

const T0 = 1_700_000_000_000
const profile: ProfileInfo = profileOf('web')

function goal(overrides: Partial<GoalRecord> = {}): GoalRecord {
  return {
    sessionId: 'session-1',
    project: 'Session one',
    id: 'goal-1',
    objective: 'Ship the release',
    phase: 'active',
    roundsStarted: 2,
    maxGoalRounds: 20,
    createdAt: T0,
    updatedAt: T0 + 5_000,
    ...overrides,
  }
}

function archived(overrides: Partial<ArchivedGoal> = {}): ArchivedGoal {
  return {
    key: archiveKeyOf('session-1', 'done-1'),
    sessionId: 'session-1',
    project: 'Session one',
    goalId: 'done-1',
    objective: 'Finished goal',
    phase: 'complete',
    roundsStarted: 4,
    maxGoalRounds: 20,
    createdAt: T0 - 100_000,
    updatedAt: T0 - 40_000,
    runMs: 60_000,
    totalMs: 60_000,
    savedAt: T0 - 39_000,
    ...overrides,
  }
}

describe('buildBoard', () => {
  it('counts running, blocked, and archived completed goals', () => {
    const tracker = new GoalRunTracker()
    const goals = [
      goal({ id: 'g1', createdAt: T0 }),
      goal({ id: 'g2', createdAt: T0 + 10_000, updatedAt: T0 + 10_000, sessionId: 'session-2' }),
      goal({ id: 'g3', phase: 'blocked', createdAt: T0, updatedAt: T0 + 4_000 }),
      goal({ id: 'g4', phase: 'complete', createdAt: T0, updatedAt: T0 + 4_000 }),
    ]
    tracker.observe(goals, T0 + 20_000)
    const board = buildBoard({ profile, goals, tracker, at: T0 + 20_000, archive: [archived()] })
    expect(board.runningCount).toBe(2)
    expect(board.blockedCount).toBe(1)
    expect(board.completedCount).toBe(1)
    expect(board.archivedCount).toBe(0)
    expect(board.totalCount).toBe(4)
    expect(board.completed[0]?.goalId).toBe('done-1')
    expect(board.profile).toEqual({ name: 'web', kind: 'web' })
  })

  it('counts archived goals in a separate bucket', () => {
    const tracker = new GoalRunTracker()
    const goals = [goal({ id: 'g1' })]
    tracker.observe(goals, T0)
    const archived = [goal({ id: 'a1' }), goal({ id: 'a2' })]
    const board = buildBoard({ profile, goals, tracker, at: T0, archivedGoals: archived })
    expect(board.runningCount).toBe(1)
    expect(board.archivedCount).toBe(2)
    expect(board.archived.map(item => item.id)).toEqual(['a1', 'a2'])
    expect(board.totalCount).toBe(3)
  })

  it('orders running goals by their run start', () => {
    const tracker = new GoalRunTracker()
    const goals = [
      goal({ id: 'late', createdAt: T0 + 30_000, updatedAt: T0 + 30_000 }),
      goal({ id: 'early', createdAt: T0, updatedAt: T0 }),
    ]
    tracker.observe(goals, T0 + 40_000)
    const board = buildBoard({ profile, goals, tracker, at: T0 + 40_000 })
    expect(board.running.map(item => item.id)).toEqual(['early', 'late'])
  })

  it('hides deleted records and records a live goal still shows', () => {
    const tracker = new GoalRunTracker()
    const live = goal({ id: 'done-1', phase: 'complete', createdAt: T0, updatedAt: T0 + 1 })
    tracker.observe([live], T0 + 2)
    const deleted = archived({ deletedAt: T0 })
    const board = buildBoard({ profile, goals: [live], tracker, at: T0 + 2, archive: [deleted] })
    expect(board.completedCount).toBe(0)
  })

  it('formats the round counter and keeps the blocker', () => {
    const tracker = new GoalRunTracker()
    const goals = [goal({ roundsStarted: 3, maxGoalRounds: 12 }), goal({ id: 'b', phase: 'blocked', blockedReason: 'needs input' })]
    tracker.observe(goals, T0)
    const board = buildBoard({ profile, goals, tracker, at: T0 })
    expect(board.running[0]?.rounds).toBe('3/12')
    expect(board.blocked[0]?.blockedReason).toBe('needs input')
  })

  it('returns an empty board without projections', () => {
    expect(emptyBoard(profileOf('headless'))).toMatchObject({
      runningCount: 0,
      completedCount: 0,
      totalCount: 0,
      profile: { name: 'headless', kind: 'headless' },
    })
  })
})

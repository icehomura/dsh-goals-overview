import { describe, expect, it } from 'vitest'
import {
  applyArchiveOperations,
  archiveKeyOf,
  archivedGoalOf,
  completedArchived,
  decodeArchivedGoal,
  sameArchivedState,
} from '../src/core/archive.ts'
import type { ArchivedGoal, GoalRecord } from '../src/core/model.ts'

const T0 = 1_700_000_000_000

function goal(overrides: Partial<GoalRecord> = {}): GoalRecord {
  return {
    sessionId: 's1',
    project: 'Release',
    id: 'g1',
    objective: 'Ship it',
    phase: 'complete',
    roundsStarted: 3,
    maxGoalRounds: 20,
    createdAt: T0,
    updatedAt: T0 + 60_000,
    ...overrides,
  }
}

function entry(overrides: Partial<ArchivedGoal> = {}): ArchivedGoal {
  return {
    key: archiveKeyOf('s1', 'g1'),
    sessionId: 's1',
    project: 'Release',
    goalId: 'g1',
    objective: 'Ship it',
    phase: 'complete',
    roundsStarted: 3,
    maxGoalRounds: 20,
    createdAt: T0,
    updatedAt: T0 + 60_000,
    runMs: 60_000,
    totalMs: 60_000,
    savedAt: T0 + 61_000,
    ...overrides,
  }
}

describe('archivedGoalOf', () => {
  it('snapshots a completed goal with its run duration', () => {
    const record = archivedGoalOf(goal(), { startedAt: null, baseMs: 60_000, elapsedMs: 60_000, totalMs: 60_000, running: false }, T0 + 61_000)
    expect(record.key).toBe(archiveKeyOf('s1', 'g1'))
    expect(record.objective).toBe('Ship it')
    expect(record.runMs).toBe(60_000)
    expect(record.totalMs).toBe(60_000)
    expect(record.deletedAt).toBeUndefined()
  })

  it('measures an open run up to the save instant', () => {
    const active = goal({ phase: 'active' })
    const record = archivedGoalOf(active, { startedAt: T0, baseMs: 0, elapsedMs: 0, totalMs: 30_000, running: true }, T0 + 30_000)
    expect(record.runMs).toBe(30_000)
    expect(record.totalMs).toBe(30_000)
  })
})

describe('applyArchiveOperations', () => {
  it('adds and updates records', () => {
    const added = applyArchiveOperations([], [{ kind: 'upsert', entry: entry() }], T0)
    expect(added).toHaveLength(1)
    const updated = applyArchiveOperations(added, [{
      kind: 'upsert',
      entry: entry({ objective: 'Ship it carefully', updatedAt: T0 + 90_000 }),
    }], T0 + 100)
    expect(updated[0]?.objective).toBe('Ship it carefully')
  })

  it('keeps a removed record as a tombstone', () => {
    const removed = applyArchiveOperations([entry()], [{ kind: 'remove', key: archiveKeyOf('s1', 'g1') }], T0 + 5_000)
    expect(removed[0]?.deletedAt).toBe(T0 + 5_000)
  })

  it('does not revive a tombstone for the same goal state', () => {
    const removed = applyArchiveOperations([entry()], [{ kind: 'remove', key: archiveKeyOf('s1', 'g1') }], T0 + 5_000)
    const replay = applyArchiveOperations(removed, [{ kind: 'upsert', entry: entry({ savedAt: T0 + 9_000 }) }], T0 + 9_000)
    expect(replay[0]?.deletedAt).toBe(T0 + 5_000)
  })

  it('revives a tombstone when the goal really changes', () => {
    const removed = applyArchiveOperations([entry()], [{ kind: 'remove', key: archiveKeyOf('s1', 'g1') }], T0 + 5_000)
    const revived = applyArchiveOperations(removed, [{
      kind: 'upsert',
      entry: entry({ phase: 'active', updatedAt: T0 + 200_000 }),
    }], T0 + 201_000)
    expect(revived[0]?.deletedAt).toBeUndefined()
    expect(revived[0]?.phase).toBe('active')
  })

  it('sorts newest mutation first', () => {
    const older = entry({ key: archiveKeyOf('s1', 'older'), goalId: 'older', updatedAt: T0 })
    const newer = entry({ key: archiveKeyOf('s1', 'newer'), goalId: 'newer', updatedAt: T0 + 10_000 })
    const records = applyArchiveOperations([], [
      { kind: 'upsert', entry: older },
      { kind: 'upsert', entry: newer },
    ], T0)
    expect(records.map(record => record.goalId)).toEqual(['newer', 'older'])
  })
})

describe('sameArchivedState', () => {
  it('ignores save bookkeeping', () => {
    expect(sameArchivedState(entry(), entry({ savedAt: T0 + 1 }))).toBe(true)
    expect(sameArchivedState(entry(), entry({ objective: 'changed' }))).toBe(false)
    expect(sameArchivedState(entry(), entry({ phase: 'active' }))).toBe(false)
    expect(sameArchivedState(entry(), entry({ roundsStarted: 4 }))).toBe(false)
  })
})

describe('completedArchived', () => {
  it('keeps visible completed records newest first', () => {
    const first = entry({ key: 'a', goalId: 'a', updatedAt: T0 + 20_000 })
    const second = entry({ key: 'b', goalId: 'b', updatedAt: T0 + 10_000 })
    const deleted = entry({ key: 'c', goalId: 'c', deletedAt: T0 })
    const running = entry({ key: 'd', goalId: 'd', phase: 'active' })
    expect(completedArchived([first, second, deleted, running]).map(record => record.goalId)).toEqual(['a', 'b'])
  })
})

describe('decodeArchivedGoal', () => {
  it('accepts a complete record', () => {
    const decoded = decodeArchivedGoal(entry())
    expect(decoded?.objective).toBe('Ship it')
  })

  it('rejects missing required fields', () => {
    expect(decodeArchivedGoal(null)).toBeNull()
    expect(decodeArchivedGoal({ ...entry(), key: '' })).toBeNull()
    expect(decodeArchivedGoal({ ...entry(), phase: 'nope' })).toBeNull()
    expect(decodeArchivedGoal({ ...entry(), objective: 42 })).toBeNull()
  })

  it('clamps absent numbers and oversized text', () => {
    const decoded = decodeArchivedGoal({ ...entry(), roundsStarted: 'x', objective: 'a'.repeat(30_000) })
    expect(decoded?.roundsStarted).toBe(0)
    expect(decoded?.objective.length).toBe(20_000)
  })
})

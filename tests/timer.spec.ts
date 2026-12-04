import { describe, expect, it } from 'vitest'
import type { GoalRecord } from '../src/core/model.ts'
import { GoalRunTracker, accumulatedElapsed, liveElapsed } from '../src/core/timer.ts'

const T0 = 1_700_000_000_000

function goal(overrides: Partial<GoalRecord> = {}): GoalRecord {
  return {
    sessionId: 'session-1',
    project: 'Session one',
    id: 'goal-1',
    objective: 'Ship the release',
    phase: 'active',
    roundsStarted: 0,
    maxGoalRounds: 20,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  }
}

describe('GoalRunTracker', () => {
  it('times an active goal from its creation', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    const view = tracker.view(goal(), T0 + 61_000)
    expect(view.running).toBe(true)
    expect(view.startedAt).toBe(T0)
    expect(liveElapsed(view, T0 + 61_000)).toBe(61_000)
  })

  it('keeps timing across continuation rounds', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    tracker.observe([goal({ updatedAt: T0 + 30_000, roundsStarted: 1 })], T0 + 30_000)
    tracker.observe([goal({ updatedAt: T0 + 90_000, roundsStarted: 2 })], T0 + 90_000)
    const view = tracker.view(goal({ updatedAt: T0 + 90_000, roundsStarted: 2 }), T0 + 120_000)
    expect(view.running).toBe(true)
    expect(view.startedAt).toBe(T0)
    expect(liveElapsed(view, T0 + 120_000)).toBe(120_000)
  })

  it('stops at the completion mutation', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    const completed = goal({ phase: 'complete', updatedAt: T0 + 45_000, roundsStarted: 3 })
    tracker.observe([completed], T0 + 46_000)
    const view = tracker.view(completed, T0 + 90_000)
    expect(view.running).toBe(false)
    expect(view.startedAt).toBeNull()
    expect(view.elapsedMs).toBe(45_000)
    expect(liveElapsed(view, T0 + 90_000)).toBe(45_000)
  })

  it('stops at the blocked mutation', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    const blocked = goal({ phase: 'blocked', updatedAt: T0 + 12_000, blockedReason: 'needs input' })
    tracker.observe([blocked], T0 + 13_000)
    const view = tracker.view(blocked, T0 + 60_000)
    expect(view.running).toBe(false)
    expect(view.elapsedMs).toBe(12_000)
  })

  it('accumulates blocked and resumed runs', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    tracker.observe([goal({ phase: 'blocked', updatedAt: T0 + 10_000 })], T0 + 10_000)
    const resumed = goal({ phase: 'active', updatedAt: T0 + 60_000 })
    tracker.observe([resumed], T0 + 60_000)
    const view = tracker.view(resumed, T0 + 65_000)
    expect(view.baseMs).toBe(10_000)
    expect(liveElapsed(view, T0 + 65_000)).toBe(5_000)
    expect(accumulatedElapsed(view, T0 + 65_000)).toBe(15_000)
  })

  it('keeps the accumulated total after completion', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    tracker.observe([goal({ phase: 'blocked', updatedAt: T0 + 10_000 })], T0 + 10_000)
    tracker.observe([goal({ phase: 'active', updatedAt: T0 + 60_000 })], T0 + 60_000)
    const completed = goal({ phase: 'complete', updatedAt: T0 + 90_000 })
    tracker.observe([completed], T0 + 90_000)
    const view = tracker.view(completed, T0 + 120_000)
    expect(view.running).toBe(false)
    expect(accumulatedElapsed(view, T0 + 120_000)).toBe(40_000)
    expect(accumulatedElapsed(view, T0 + 300_000)).toBe(40_000)
  })

  it('restarts the live clock when a stopped goal resumes', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    const blocked = goal({ phase: 'blocked', updatedAt: T0 + 10_000 })
    tracker.observe([blocked], T0 + 10_000)
    const resumed = goal({ phase: 'active', updatedAt: T0 + 60_000 })
    tracker.observe([resumed], T0 + 60_000)
    const view = tracker.view(resumed, T0 + 65_000)
    expect(view.running).toBe(true)
    expect(view.startedAt).toBe(T0 + 60_000)
    expect(liveElapsed(view, T0 + 65_000)).toBe(5_000)
    expect(view.totalMs).toBe(10_000 + 5_000)
  })

  it('restarts the clock for a resumed completed goal', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0 + 1_000)
    tracker.observe([goal({ phase: 'complete', updatedAt: T0 + 20_000 })], T0 + 20_000)
    const restarted = goal({ phase: 'active', updatedAt: T0 + 40_000 })
    tracker.observe([restarted], T0 + 40_000)
    expect(tracker.view(restarted, T0 + 50_000)).toMatchObject({
      running: true,
      startedAt: T0 + 40_000,
      elapsedMs: 0,
      totalMs: 20_000 + 10_000,
    })
  })

  it('times a stopped goal first seen after it ended', () => {
    const tracker = new GoalRunTracker()
    const completed = goal({ phase: 'complete', updatedAt: T0 + 33_000 })
    tracker.observe([completed], T0 + 90_000)
    expect(tracker.view(completed, T0 + 120_000).elapsedMs).toBe(33_000)
  })

  it('never reports negative time', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal({ createdAt: T0 })], T0 + 1_000)
    const view = tracker.view(goal(), T0 - 5_000)
    expect(liveElapsed(view, T0 - 5_000)).toBe(0)
  })

  it('returns a zero view for an unknown goal', () => {
    const tracker = new GoalRunTracker()
    expect(tracker.view(goal(), T0)).toEqual({ startedAt: null, baseMs: 0, elapsedMs: 0, totalMs: 0, running: false })
  })

  it('prunes stale goals', () => {
    const tracker = new GoalRunTracker()
    tracker.observe([goal()], T0)
    expect(tracker.size).toBe(1)
    tracker.prune(60_000, T0 + 120_000)
    expect(tracker.size).toBe(0)
  })
})

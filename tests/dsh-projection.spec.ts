import { describe, expect, it } from 'vitest'
import { PROFILE_GLOBAL, readGoals, readInjectedProfile } from '../src/core/dsh-projection.ts'

const goalProjection = {
  goal: { id: 'goal-1', revision: 2, objective: 'Ship it', phase: 'active', maxGoalRounds: 30 },
  roundsStarted: 4,
  createdAt: 1_000,
  updatedAt: 9_000,
}

describe('readGoals', () => {
  it('reads goals from the session-list snapshot in list order', () => {
    const list = {
      ids: ['s1', 's2'],
      byId: {
        s1: { displayTitle: 'First session', projectionValues: { goal: goalProjection } },
        s2: { displayTitle: 'Second session' },
      },
      projectionsBySession: {
        s1: { values: {}, state: 'ready', error: null },
        s2: {
          values: { goal: { ...goalProjection, goal: { ...goalProjection.goal, id: 'goal-2' } } },
          state: 'ready',
          error: null,
        },
      },
    }
    const goals = readGoals(list)
    expect(goals.map(goal => [goal.sessionId, goal.id, goal.roundsStarted])).toEqual([
      ['s1', 'goal-1', 4],
      ['s2', 'goal-2', 4],
    ])
  })

  it('prefers freshly pulled projection values over row summaries', () => {
    const list = {
      ids: ['s1'],
      byId: { s1: { projectionValues: { goal: { ...goalProjection, roundsStarted: 1 } } } },
      projectionsBySession: { s1: { values: { goal: { ...goalProjection, roundsStarted: 7 } } } },
    }
    expect(readGoals(list)[0]?.roundsStarted).toBe(7)
  })

  it('carries the blocker message only for blocked goals', () => {
    const list = {
      ids: ['s1'],
      byId: {
        s1: {
          projectionValues: {
            goal: {
              ...goalProjection,
              goal: { ...goalProjection.goal, phase: 'blocked', blockedReason: { code: 'needs-input', message: 'Answer the question' } },
            },
          },
        },
      },
    }
    expect(readGoals(list)[0]?.blockedReason).toBe('Answer the question')
  })

  it('attributes a goal to the project directory without a workspace map', () => {
    const list = {
      ids: ['s1'],
      byId: {
        s1: { displayTitle: 'Release', cwd: 'D:/work/dsh-goals-overview', projectionValues: { goal: goalProjection } },
      },
    }
    expect(readGoals(list)[0]?.project).toBe('dsh-goals-overview')
  })

  it('prefers the workspace title for accounted sessions', () => {
    const list = {
      ids: ['s1'],
      byId: {
        s1: { displayTitle: 'Release', cwd: 'D:/work/dsh-goals-overview', projectionValues: { goal: goalProjection } },
      },
    }
    expect(readGoals(list, new Map([['s1', 'Harness']]))[0]?.project).toBe('Harness')
  })

  it('includes projected sessions missing from the list order', () => {
    const list = {
      ids: [],
      byId: {},
      projectionsBySession: { s9: { values: { goal: goalProjection } } },
    }
    expect(readGoals(list).map(goal => goal.sessionId)).toEqual(['s9'])
  })

  it('degrades instead of throwing on malformed snapshots', () => {
    expect(readGoals(null)).toEqual([])
    expect(readGoals({ ids: [1, 's1'], byId: { s1: 'nope' } })).toEqual([])
    const broken = { ids: ['s1'], byId: { s1: { projectionValues: { goal: { goal: { id: 'g' } } } } } }
    expect(readGoals(broken)).toEqual([])
  })
})

describe('readInjectedProfile', () => {
  it('reads the host global', () => {
    expect(readInjectedProfile({ [PROFILE_GLOBAL]: { profile: 'headless' } })).toEqual({
      name: 'headless',
      kind: 'headless',
    })
  })

  it('reports unknown when the host injected nothing', () => {
    expect(readInjectedProfile({})).toEqual({ name: null, kind: 'unknown' })
    expect(readInjectedProfile({ [PROFILE_GLOBAL]: { profile: '  ' } })).toEqual({ name: null, kind: 'unknown' })
  })
})

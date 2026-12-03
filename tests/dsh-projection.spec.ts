import { describe, expect, it } from 'vitest'
import { collectObservations, PROFILE_GLOBAL, readInjectedProfile } from '../src/core/dsh-projection.ts'

const goalProjection = {
  goal: { id: 'goal-1', revision: 2, objective: 'Ship it', phase: 'active', maxGoalRounds: 30 },
  roundsStarted: 4,
  createdAt: 1_000,
  updatedAt: 9_000,
}

const inbox = {
  'next-turn': [
    { id: 'm1', content: [{ type: 'text', text: '/GOAL queued one' }] },
  ],
  'next-step': [],
}

describe('collectObservations', () => {
  it('reads goals and queues from the session-list snapshot', () => {
    const list = {
      ids: ['s1', 's2'],
      byId: {
        s1: { displayTitle: 'First session', projectionValues: { goal: goalProjection, inbox } },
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
    const observations = collectObservations(list)
    expect(observations.goals.map(item => [item.sessionId, item.id, item.roundsStarted])).toEqual([
      ['s1', 'goal-1', 4],
      ['s2', 'goal-2', 4],
    ])
    expect(observations.queued.map(item => [item.id, item.objective, item.sessionTitle])).toEqual([
      ['m1', 'queued one', 'First session'],
    ])
  })

  it('prefers freshly pulled projection values over row summaries', () => {
    const list = {
      ids: ['s1'],
      byId: { s1: { projectionValues: { goal: { ...goalProjection, roundsStarted: 1 } } } },
      projectionsBySession: { s1: { values: { goal: { ...goalProjection, roundsStarted: 7 } } } },
    }
    expect(collectObservations(list).goals[0]?.roundsStarted).toBe(7)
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
    expect(collectObservations(list).goals[0]?.blockedReason).toBe('Answer the question')
  })

  it('includes projected sessions missing from the list order', () => {
    const list = {
      ids: [],
      byId: {},
      projectionsBySession: { s9: { values: { goal: goalProjection } } },
    }
    expect(collectObservations(list).goals.map(item => item.sessionId)).toEqual(['s9'])
  })

  it('degrades instead of throwing on malformed snapshots', () => {
    expect(collectObservations(null)).toEqual({ goals: [], queued: [] })
    expect(collectObservations({ ids: [1, 's1'], byId: { s1: 'nope' } }).goals).toEqual([])
    const broken = { ids: ['s1'], byId: { s1: { projectionValues: { goal: { goal: { id: 'g' } } } } } }
    expect(collectObservations(broken).goals).toEqual([])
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

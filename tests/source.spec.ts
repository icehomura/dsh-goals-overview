import { afterEach, describe, expect, it } from 'vitest'
import { PROFILE_GLOBAL } from '../src/core/dsh-projection.ts'
import type { SessionsBridge } from '../src/plugin/source.ts'
import { createOverviewSource } from '../src/plugin/source.ts'

const T0 = 1_700_000_000_000

interface FakeBridge extends SessionsBridge {
  update(snapshot: unknown): void
  listenerCount(): number
}

function fakeBridge(snapshot: unknown): FakeBridge {
  let current = snapshot
  const listeners = new Set<() => void>()
  return {
    list: {
      getSnapshot: () => current,
      subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    update(next) {
      current = next
      for (const listener of listeners) listener()
    },
    listenerCount: () => listeners.size,
  }
}

function sessionList(options: {
  phase?: string
  updatedAt?: number
  queue?: boolean
} = {}): unknown {
  const phase = options.phase ?? 'active'
  return {
    ids: ['s1'],
    byId: {
      s1: {
        displayTitle: 'Release',
        projectionValues: {
          goal: {
            goal: { id: 'g1', revision: 1, objective: 'Ship it', phase, maxGoalRounds: 20 },
            roundsStarted: 2,
            createdAt: T0,
            updatedAt: options.updatedAt ?? T0,
          },
          inbox: options.queue === false
            ? { 'next-turn': [], 'next-step': [] }
            : { 'next-turn': [{ id: 'm1', content: [{ type: 'text', text: '/GOAL queued one' }] }], 'next-step': [] },
        },
      },
    },
    projectionsBySession: {},
  }
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[PROFILE_GLOBAL]
})

describe('createOverviewSource', () => {
  it('projects counts from the initial session snapshot', () => {
    ;(globalThis as Record<string, unknown>)[PROFILE_GLOBAL] = { profile: 'web' }
    const bridge = fakeBridge(sessionList())
    const source = createOverviewSource(bridge, { now: () => T0 + 5_000 })
    const board = source.getSnapshot()
    expect(board.profile).toEqual({ name: 'web', kind: 'web' })
    expect(board.runningCount).toBe(1)
    expect(board.queuedCount).toBe(1)
    expect(board.totalActiveCount).toBe(2)
    expect(board.queued[0]?.firstSeenAt).toBe(T0 + 5_000)
    source.dispose()
  })

  it('republishes the board when the session list changes', () => {
    const bridge = fakeBridge(sessionList())
    let clock = T0 + 1_000
    const source = createOverviewSource(bridge, { now: () => clock })
    const seen: number[] = []
    source.subscribe(() => { seen.push(source.getSnapshot().runningCount) })
    clock = T0 + 30_000
    bridge.update(sessionList({ phase: 'complete', updatedAt: T0 + 20_000 }))
    expect(source.getSnapshot().runningCount).toBe(0)
    expect(seen).toEqual([0])
    source.dispose()
  })

  it('forgets the first-seen time of a queue entry that leaves the queue', () => {
    const bridge = fakeBridge(sessionList())
    let clock = T0 + 1_000
    const source = createOverviewSource(bridge, { now: () => clock })
    clock = T0 + 10_000
    bridge.update(sessionList({ queue: false }))
    expect(source.getSnapshot().queuedCount).toBe(0)
    clock = T0 + 20_000
    bridge.update(sessionList())
    expect(source.getSnapshot().queued[0]?.firstSeenAt).toBe(T0 + 20_000)
    source.dispose()
  })

  it('stops observing after disposal', () => {
    const bridge = fakeBridge(sessionList())
    const source = createOverviewSource(bridge, { now: () => T0 })
    expect(bridge.listenerCount()).toBe(1)
    source.dispose()
    expect(bridge.listenerCount()).toBe(0)
    source.dispose()
  })
})

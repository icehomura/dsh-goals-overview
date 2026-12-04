import { afterEach, describe, expect, it } from 'vitest'
import { PROFILE_GLOBAL } from '../src/core/dsh-projection.ts'
import { liveElapsed } from '../src/core/timer.ts'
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

interface ListOptions {
  /** Goal lifecycle phase; `null` omits the goal entirely. */
  phase?: string | null
  /** Goal objective. */
  objective?: string
  /** Latest goal mutation timestamp. */
  updatedAt?: number
  /** Text of the queued message; `null` empties the queue. */
  queueText?: string | null
  /** Identity of the queued message. */
  queueId?: string
}

function sessionList(options: ListOptions = {}): unknown {
  const phase = options.phase === undefined ? 'active' : options.phase
  const projectionValues: Record<string, unknown> = {
    inbox: options.queueText === null || options.queueText === undefined
      ? { 'next-turn': [], 'next-step': [] }
      : {
        'next-turn': [{
          id: options.queueId ?? 'm1',
          content: [{ type: 'text', text: options.queueText }],
        }],
        'next-step': [],
      },
  }
  if (phase !== null) {
    projectionValues.goal = {
      goal: {
        id: 'g1',
        revision: 1,
        objective: options.objective ?? 'Ship it',
        phase,
        maxGoalRounds: 20,
      },
      roundsStarted: 2,
      createdAt: T0,
      updatedAt: options.updatedAt ?? T0,
    }
  }
  return {
    ids: ['s1'],
    byId: { s1: { displayTitle: 'Release', projectionValues } },
    projectionsBySession: {},
  }
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[PROFILE_GLOBAL]
})

describe('createOverviewSource', () => {
  it('projects counts from the initial session snapshot', () => {
    ;(globalThis as Record<string, unknown>)[PROFILE_GLOBAL] = { profile: 'web' }
    const bridge = fakeBridge(sessionList({ queueText: '/GOAL queued one' }))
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
    const bridge = fakeBridge(sessionList({ queueText: '/GOAL queued one' }))
    let clock = T0 + 1_000
    const source = createOverviewSource(bridge, { now: () => clock })
    const seen: number[] = []
    source.subscribe(() => { seen.push(source.getSnapshot().runningCount) })
    clock = T0 + 30_000
    bridge.update(sessionList({ phase: 'complete', updatedAt: T0 + 20_000, queueText: '/GOAL queued one' }))
    expect(source.getSnapshot().runningCount).toBe(0)
    expect(seen).toEqual([0])
    source.dispose()
  })

  it('reflects an edited queued goal and keeps its waiting time', () => {
    const bridge = fakeBridge(sessionList({ queueText: '/GOAL first wording' }))
    let clock = T0 + 1_000
    const source = createOverviewSource(bridge, { now: () => clock })
    expect(source.getSnapshot().queued[0]?.objective).toBe('first wording')

    clock = T0 + 40_000
    bridge.update(sessionList({ queueText: '/GOAL revised wording' }))
    const queued = source.getSnapshot().queued[0]
    expect(queued?.objective).toBe('revised wording')
    // The host replaces the message in place, so the identity and its wait survive.
    expect(queued?.id).toBe('m1')
    expect(queued?.firstSeenAt).toBe(T0 + 1_000)
    source.dispose()
  })

  it('drops a queued goal whose edit removes the marker', () => {
    const bridge = fakeBridge(sessionList({ queueText: '/GOAL queued one' }))
    const source = createOverviewSource(bridge, { now: () => T0 })
    expect(source.getSnapshot().queuedCount).toBe(1)
    bridge.update(sessionList({ queueText: 'ordinary message now' }))
    expect(source.getSnapshot().queuedCount).toBe(0)
    source.dispose()
  })

  it('adopts an edited message that starts with the marker', () => {
    const bridge = fakeBridge(sessionList({ queueText: 'ordinary message' }))
    let clock = T0 + 1_000
    const source = createOverviewSource(bridge, { now: () => clock })
    expect(source.getSnapshot().queuedCount).toBe(0)
    clock = T0 + 9_000
    bridge.update(sessionList({ queueText: '/goal now a goal' }))
    expect(source.getSnapshot().queued[0]).toMatchObject({
      objective: 'now a goal',
      firstSeenAt: T0 + 9_000,
    })
    source.dispose()
  })

  it('reflects an edited goal objective without restarting its timer', () => {
    const bridge = fakeBridge(sessionList({ queueText: null, objective: 'Ship it' }))
    let clock = T0 + 5_000
    const source = createOverviewSource(bridge, { now: () => clock })
    expect(source.getSnapshot().running[0]?.objective).toBe('Ship it')

    clock = T0 + 20_000
    bridge.update(sessionList({ queueText: null, objective: 'Ship it carefully', updatedAt: T0 + 15_000 }))
    const running = source.getSnapshot().running[0]
    expect(running?.objective).toBe('Ship it carefully')
    // An edit keeps the same goal identity and phase, so the run keeps its start.
    expect(running?.timer.startedAt).toBe(T0)
    expect(liveElapsed(running!.timer, T0 + 20_000)).toBe(20_000)
    source.dispose()
  })

  it('forgets the first-seen time of a queue entry that leaves the queue', () => {
    const bridge = fakeBridge(sessionList({ queueText: '/GOAL queued one' }))
    let clock = T0 + 1_000
    const source = createOverviewSource(bridge, { now: () => clock })
    clock = T0 + 10_000
    bridge.update(sessionList({ queueText: null }))
    expect(source.getSnapshot().queuedCount).toBe(0)
    clock = T0 + 20_000
    bridge.update(sessionList({ queueText: '/GOAL queued one' }))
    expect(source.getSnapshot().queued[0]?.firstSeenAt).toBe(T0 + 20_000)
    source.dispose()
  })

  it('stops observing after disposal', () => {
    const bridge = fakeBridge(sessionList({ queueText: '/GOAL queued one' }))
    const source = createOverviewSource(bridge, { now: () => T0 })
    expect(bridge.listenerCount()).toBe(1)
    source.dispose()
    expect(bridge.listenerCount()).toBe(0)
    source.dispose()
  })
})

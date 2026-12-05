import { afterEach, describe, expect, it } from 'vitest'
import { applyArchiveOperations, archiveKeyOf } from '../src/core/archive.ts'
import { PROFILE_GLOBAL } from '../src/core/dsh-projection.ts'
import type { ArchivedGoal, ArchiveOperation } from '../src/core/model.ts'
import type { ArchiveTransport } from '../src/plugin/archive-transport.ts'
import type { SessionsBridge } from '../src/plugin/source.ts'
import { createOverviewSource } from '../src/plugin/source.ts'
import { liveElapsed } from '../src/core/timer.ts'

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

interface FakeWorkspaces {
  readonly list: { getSnapshot(): unknown; subscribe(listener: () => void): () => void }
  set(archivedSessionIds: readonly string[]): void
}

function fakeWorkspaces(
  initial: readonly string[] = [],
  items: ReadonlyArray<{ title: string; sessionIds: readonly string[] }> = [],
): FakeWorkspaces {
  let archived = [...initial]
  const listeners = new Set<() => void>()
  return {
    list: {
      getSnapshot: () => ({
        archivedSessionIds: archived,
        items: items.map(item => ({ path: item.title, title: item.title, sessionIds: item.sessionIds })),
      }),
      subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    set(next) {
      archived = [...next]
      for (const listener of listeners) listener()
    },
  }
}

interface FakeTransport extends ArchiveTransport {
  readonly writes: ArchiveOperation[][]
  values(): readonly ArchivedGoal[]
}

function fakeTransport(initial: readonly ArchivedGoal[] = []): FakeTransport {
  let entries: readonly ArchivedGoal[] = [...initial]
  const writes: ArchiveOperation[][] = []
  return {
    writes,
    values: () => entries,
    async load() { return [...entries] },
    async apply(operations) {
      writes.push([...operations])
      entries = applyArchiveOperations(entries, operations, T0)
    },
  }
}

function archived(overrides: Partial<ArchivedGoal> = {}): ArchivedGoal {
  return {
    key: archiveKeyOf('s1', 'done-1'),
    sessionId: 's1',
    project: 'Release',
    goalId: 'done-1',
    objective: 'Finished objective',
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

interface ListOptions {
  phase?: string | null
  objective?: string
  updatedAt?: number
}

function sessionList(options: ListOptions = {}): unknown {
  const phase = options.phase === undefined ? 'active' : options.phase
  const projectionValues: Record<string, unknown> = {}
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

/** Let the async load and the debounced flush settle. */
const settle = (): Promise<void> => new Promise(resolve => { setTimeout(resolve, 15) })

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[PROFILE_GLOBAL]
})

describe('createOverviewSource', () => {
  it('projects running goals and mirrors them into the archive', async () => {
    ;(globalThis as Record<string, unknown>)[PROFILE_GLOBAL] = { profile: 'web' }
    const bridge = fakeBridge(sessionList())
    const transport = fakeTransport()
    const source = createOverviewSource(bridge, { now: () => T0 + 5_000, transport, flushDelayMs: 0 })
    await settle()
    const board = source.getSnapshot()
    expect(board.profile).toEqual({ name: 'web', kind: 'web' })
    expect(board.runningCount).toBe(1)
    expect(board.completedCount).toBe(0)
    expect(transport.writes.flat().some(operation => operation.kind === 'upsert')).toBe(true)
    expect(transport.values()[0]?.objective).toBe('Ship it')
    source.dispose()
  })

  it('loads persisted completed goals on start', async () => {
    const bridge = fakeBridge(sessionList())
    const transport = fakeTransport([archived()])
    const source = createOverviewSource(bridge, { now: () => T0, transport, flushDelayMs: 0 })
    await settle()
    expect(source.getSnapshot().completedCount).toBe(1)
    expect(source.getSnapshot().completed[0]?.objective).toBe('Finished objective')
    source.dispose()
  })

  it('moves a completed goal into the archive', async () => {
    const bridge = fakeBridge(sessionList())
    const transport = fakeTransport()
    let clock = T0 + 5_000
    const source = createOverviewSource(bridge, { now: () => clock, transport, flushDelayMs: 0 })
    await settle()
    clock = T0 + 90_000
    bridge.update(sessionList({ phase: 'complete', updatedAt: T0 + 60_000 }))
    await settle()
    const board = source.getSnapshot()
    expect(board.runningCount).toBe(0)
    expect(board.completedCount).toBe(1)
    expect(board.completed[0]?.runMs).toBe(60_000)
    expect(transport.values()[0]?.phase).toBe('complete')
    source.dispose()
  })

  it('deletes one completed record with a tombstone', async () => {
    const transport = fakeTransport([archived()])
    const source = createOverviewSource(fakeBridge(sessionList({ phase: null })), { now: () => T0, transport, flushDelayMs: 0 })
    await settle()
    expect(source.getSnapshot().completedCount).toBe(1)
    source.deleteArchived(archived().key)
    expect(source.getSnapshot().completedCount).toBe(0)
    await settle()
    expect(transport.values()[0]?.deletedAt).toBeDefined()
    // A reload keeps it hidden.
    const reloaded = createOverviewSource(fakeBridge(sessionList({ phase: null })), { now: () => T0, transport, flushDelayMs: 0 })
    await settle()
    expect(reloaded.getSnapshot().completedCount).toBe(0)
    source.dispose()
    reloaded.dispose()
  })

  it('clears every visible completed record', async () => {
    const first = archived()
    const second = archived({ key: archiveKeyOf('s1', 'done-2'), goalId: 'done-2', updatedAt: T0 - 20_000 })
    const transport = fakeTransport([first, second])
    const source = createOverviewSource(fakeBridge(sessionList({ phase: null })), { now: () => T0, transport, flushDelayMs: 0 })
    await settle()
    expect(source.getSnapshot().completedCount).toBe(2)
    source.clearCompleted()
    expect(source.getSnapshot().completedCount).toBe(0)
    await settle()
    expect(transport.values().every(entry => entry.deletedAt !== undefined)).toBe(true)
    source.dispose()
  })

  it('reflects an edited goal objective without restarting its timer', async () => {
    const bridge = fakeBridge(sessionList())
    let clock = T0 + 5_000
    const source = createOverviewSource(bridge, { now: () => clock, transport: fakeTransport(), flushDelayMs: 0 })
    await settle()
    expect(source.getSnapshot().running[0]?.objective).toBe('Ship it')

    clock = T0 + 20_000
    bridge.update(sessionList({ objective: 'Ship it carefully', updatedAt: T0 + 15_000 }))
    await settle()
    const running = source.getSnapshot().running[0]
    expect(running?.objective).toBe('Ship it carefully')
    expect(running?.timer.startedAt).toBe(T0)
    expect(liveElapsed(running!.timer, T0 + 20_000)).toBe(20_000)
    source.dispose()
  })

  it('hides a goal whose session was archived without completing it', async () => {
    const bridge = fakeBridge(sessionList())
    const workspaces = fakeWorkspaces([])
    let clock = T0 + 5_000
    const transport = fakeTransport()
    const source = createOverviewSource(bridge, {
      now: () => clock,
      transport,
      flushDelayMs: 0,
      workspaces: workspaces.list,
    })
    await settle()
    expect(source.getSnapshot().runningCount).toBe(1)
    await settle()
    const writesBeforeArchive = transport.writes.length

    clock = T0 + 30_000
    workspaces.set(['s1'])
    const board = source.getSnapshot()
    expect(board.runningCount).toBe(0)
    expect(board.completedCount).toBe(0)
    expect(board.blockedCount).toBe(0)
    expect(board.archivedCount).toBe(1)
    expect(board.archived).toHaveLength(1)
    expect(board.archived[0]?.objective).toBe('Ship it')
    expect(board.totalCount).toBe(1)
    await settle()
    // The plugin neither completes nor re-persists a goal it hides.
    expect(transport.writes.length).toBe(writesBeforeArchive)
    expect(transport.values().some(entry => entry.phase === 'complete')).toBe(false)
    source.dispose()
  })

  it('restarts a hidden goal when its session is unarchived', async () => {
    const bridge = fakeBridge(sessionList())
    const workspaces = fakeWorkspaces(['s1'])
    let clock = T0 + 5_000
    const source = createOverviewSource(bridge, {
      now: () => clock,
      transport: fakeTransport(),
      flushDelayMs: 0,
      workspaces: workspaces.list,
    })
    await settle()
    expect(source.getSnapshot().runningCount).toBe(0)
    expect(source.getSnapshot().completedCount).toBe(0)

    clock = T0 + 60_000
    workspaces.set([])
    const running = source.getSnapshot().running[0]
    expect(running?.objective).toBe('Ship it')
    // The reopened run starts at the unarchive observation, not at the old run.
    expect(running?.timer.startedAt).toBe(T0 + 60_000)
    source.dispose()
  })

  it('labels a goal with its workspace project', async () => {
    const workspaces = fakeWorkspaces([], [{ title: 'Harness', sessionIds: ['s1'] }])
    const source = createOverviewSource(fakeBridge(sessionList()), {
      now: () => T0,
      transport: fakeTransport(),
      flushDelayMs: 0,
      workspaces: workspaces.list,
    })
    await settle()
    expect(source.getSnapshot().running[0]?.project).toBe('Harness')
    source.dispose()
  })

  it('ignores archived sessions without a workspace bridge', async () => {
    const source = createOverviewSource(fakeBridge(sessionList()), {
      now: () => T0,
      transport: fakeTransport(),
      flushDelayMs: 0,
    })
    await settle()
    expect(source.getSnapshot().runningCount).toBe(1)
    source.dispose()
  })

  it('does not re-upload an unchanged goal', async () => {
    const transport = fakeTransport([archived({ phase: 'complete', goalId: 'g1', key: archiveKeyOf('s1', 'g1'), objective: 'Ship it', updatedAt: T0, roundsStarted: 2 })])
    const source = createOverviewSource(
      fakeBridge(sessionList({ phase: 'complete', objective: 'Ship it', updatedAt: T0 })),
      { now: () => T0, transport, flushDelayMs: 0 },
    )
    await settle()
    expect(transport.writes).toHaveLength(0)
    source.dispose()
  })

  it('stops observing after disposal', async () => {
    const bridge = fakeBridge(sessionList())
    const source = createOverviewSource(bridge, { now: () => T0, transport: fakeTransport(), flushDelayMs: 0 })
    await settle()
    expect(bridge.listenerCount()).toBe(1)
    source.dispose()
    expect(bridge.listenerCount()).toBe(0)
    source.dispose()
  })
})

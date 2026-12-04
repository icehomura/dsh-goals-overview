import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { archiveKeyOf } from '../src/core/archive.ts'
import type { ArchivedGoal } from '../src/core/model.ts'
import { archivePathOf, createArchiveStore } from '../src/plugin/host.ts'

const T0 = 1_700_000_000_000
const roots: string[] = []

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'dgo-'))
  roots.push(dir)
  return dir
}

function entry(overrides: Partial<ArchivedGoal> = {}): ArchivedGoal {
  return {
    key: archiveKeyOf('s1', 'g1'),
    sessionId: 's1',
    sessionTitle: 'Release',
    goalId: 'g1',
    objective: 'Ship it',
    phase: 'complete',
    roundsStarted: 2,
    maxGoalRounds: 20,
    createdAt: T0,
    updatedAt: T0 + 60_000,
    runMs: 60_000,
    totalMs: 60_000,
    savedAt: T0 + 61_000,
    ...overrides,
  }
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('archivePathOf', () => {
  it('writes under the host home', () => {
    const path = archivePathOf({ profileContext: { home: 'C:/home' } })
    expect(path.endsWith('goals-overview/archive.json') || path.endsWith('goals-overview\\archive.json')).toBe(true)
  })
})

describe('createArchiveStore', () => {
  it('persists records atomically and reads them back', async () => {
    const dir = await tempDir()
    const file = join(dir, 'goals-overview', 'archive.json')
    const store = createArchiveStore(file)
    expect(await store.read()).toEqual([])
    const saved = await store.apply([{ kind: 'upsert', entry: entry() }], T0 + 62_000)
    expect(saved).toHaveLength(1)
    const document = JSON.parse(await readFile(file, 'utf8')) as { version: number; entries: ArchivedGoal[] }
    expect(document.version).toBe(1)
    expect(document.entries[0]?.objective).toBe('Ship it')
    // A fresh store reads what the first one wrote.
    expect((await createArchiveStore(file).read())[0]?.key).toBe(archiveKeyOf('s1', 'g1'))
  })

  it('keeps deletions as tombstones', async () => {
    const dir = await tempDir()
    const store = createArchiveStore(join(dir, 'archive.json'))
    await store.apply([{ kind: 'upsert', entry: entry() }], T0)
    const entries = await store.apply([{ kind: 'remove', key: archiveKeyOf('s1', 'g1') }], T0 + 1_000)
    expect(entries[0]?.deletedAt).toBe(T0 + 1_000)
    expect((await store.read())[0]?.deletedAt).toBe(T0 + 1_000)
  })

  it('serializes concurrent writes', async () => {
    const dir = await tempDir()
    const store = createArchiveStore(join(dir, 'archive.json'))
    const first = entry()
    const second = entry({ key: archiveKeyOf('s1', 'g2'), goalId: 'g2' })
    await Promise.all([
      store.apply([{ kind: 'upsert', entry: first }], T0),
      store.apply([{ kind: 'upsert', entry: second }], T0 + 1),
    ])
    const entries = await store.read()
    expect(entries.map(value => value.goalId).sort()).toEqual(['g1', 'g2'])
  })
})

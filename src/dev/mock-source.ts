/**
 * Scripted stand-in for the live session model, used by the standalone preview.
 * It feeds the same projection readers, tracker, and board builder as the real
 * client so the preview exercises production logic instead of a parallel model.
 */

import { buildBoard, emptyBoard, type BoardState } from '../core/board.ts'
import { collectObservations } from '../core/dsh-projection.ts'
import type { GoalPhase, ProfileInfo } from '../core/model.ts'
import { profileOf } from '../core/model.ts'
import type { OverviewSource } from '../core/source.ts'
import { GoalRunTracker } from '../core/timer.ts'

/** One fixture goal. */
interface MockGoal {
  readonly id: string
  readonly objective: string
  phase: GoalPhase
  readonly roundsStarted: number
  readonly maxGoalRounds: number
  readonly createdAt: number
  updatedAt: number
  blockedReason?: string
}

/** One fixture queue row. */
interface MockQueueRow {
  readonly id: string
  readonly text: string
}

/** One fixture session. */
interface MockSession {
  readonly id: string
  readonly title: string
  goal?: MockGoal
  nextTurn: MockQueueRow[]
  nextStep: MockQueueRow[]
}

/** One scripted transition. */
interface MockEvent {
  /** Milliseconds after the preview started. */
  readonly at: number
  readonly apply: (state: MockState) => void
}

/** Mutable preview world. */
interface MockState {
  sessions: MockSession[]
  startedAt: number
}

const MINUTE = 60_000

/** Build the initial world relative to one start instant. */
function initialSessions(now: number): MockSession[] {
  return [
    {
      id: 'release-0.2.3',
      title: 'release-0.2.3',
      goal: {
        id: 'goal-release',
        objective: '整理 0.2.3 发布清单并验证桌面端安装包',
        phase: 'active',
        roundsStarted: 6,
        maxGoalRounds: 20,
        createdAt: now - 4 * MINUTE,
        updatedAt: now - 30_000,
      },
      nextTurn: [
        { id: 'q-fix-login', text: '/GOAL 修复登录页在窄屏下的回归问题' },
        { id: 'q-cli-docs', text: '/goal 给 CLI 增加 --profile 的帮助说明' },
        { id: 'plain-note', text: '顺便看一下 CI 的缓存命中率' },
      ],
      nextStep: [],
    },
    {
      id: 'docs-refresh',
      title: 'docs-refresh',
      goal: {
        id: 'goal-docs',
        objective: '补充插件市场「发现」页的截图与说明',
        phase: 'active',
        roundsStarted: 2,
        maxGoalRounds: 30,
        createdAt: now - 90_000,
        updatedAt: now - 20_000,
      },
      nextTurn: [],
      nextStep: [
        { id: 'q-market-shot', text: '/GOAL 补充插件市场发现页的截图' },
      ],
    },
    {
      id: 'flaky-tests',
      title: 'flaky-tests',
      goal: {
        id: 'goal-flaky',
        objective: '定位 client-ui-stats 的偶发超时',
        phase: 'blocked',
        roundsStarted: 4,
        maxGoalRounds: 12,
        createdAt: now - 12 * MINUTE,
        updatedAt: now - 5 * MINUTE,
        blockedReason: '需要你确认是否删除旧快照',
      },
      nextTurn: [],
      nextStep: [],
    },
    {
      id: 'cleanup',
      title: 'cleanup',
      goal: {
        id: 'goal-cleanup',
        objective: '清理过期的回归产物',
        phase: 'complete',
        roundsStarted: 3,
        maxGoalRounds: 10,
        createdAt: now - 30 * MINUTE,
        updatedAt: now - 20 * MINUTE,
      },
      nextTurn: [],
      nextStep: [],
    },
  ]
}

/** Scripted transitions that keep the preview alive. */
const EVENTS: readonly MockEvent[] = [
  {
    at: 12_000,
    apply: (state) => {
      const docs = state.sessions.find(session => session.id === 'docs-refresh')
      if (docs?.goal !== undefined) {
        docs.goal.phase = 'complete'
        docs.goal.updatedAt = Date.now()
      }
    },
  },
  {
    at: 24_000,
    apply: (state) => {
      const release = state.sessions.find(session => session.id === 'release-0.2.3')
      if (release === undefined) return
      const [started] = release.nextTurn
      if (started === undefined) return
      release.nextTurn = release.nextTurn.slice(1)
      release.goal = {
        id: 'goal-login',
        objective: started.text.replace(/^\/goal\s*/iu, ''),
        phase: 'active',
        roundsStarted: 0,
        maxGoalRounds: 20,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
    },
  },
  {
    at: 36_000,
    apply: (state) => {
      const flaky = state.sessions.find(session => session.id === 'flaky-tests')
      if (flaky?.goal !== undefined) {
        flaky.goal.phase = 'active'
        flaky.goal.updatedAt = Date.now()
        delete flaky.goal.blockedReason
      }
    },
  },
  {
    at: 50_000,
    apply: (state) => {
      const release = state.sessions.find(session => session.id === 'release-0.2.3')
      if (release?.goal !== undefined) {
        release.goal.phase = 'blocked'
        release.goal.updatedAt = Date.now()
        release.goal.blockedReason = '等待发布窗口确认'
      }
    },
  },
]

/** Session-list snapshot in the shape `ctx.sessions.list` publishes. */
function toSessionList(sessions: readonly MockSession[]): unknown {
  const byId: Record<string, unknown> = {}
  for (const session of sessions) {
    const projectionValues: Record<string, unknown> = {
      inbox: {
        'next-turn': session.nextTurn.map(row => ({ id: row.id, content: [{ type: 'text', text: row.text }] })),
        'next-step': session.nextStep.map(row => ({ id: row.id, content: [{ type: 'text', text: row.text }] })),
      },
    }
    if (session.goal !== undefined) {
      projectionValues.goal = {
        goal: {
          id: session.goal.id,
          revision: 1,
          objective: session.goal.objective,
          phase: session.goal.phase,
          maxGoalRounds: session.goal.maxGoalRounds,
          ...(session.goal.blockedReason === undefined
            ? {}
            : { blockedReason: { code: 'needs-input', message: session.goal.blockedReason } }),
        },
        roundsStarted: session.goal.roundsStarted,
        createdAt: session.goal.createdAt,
        updatedAt: session.goal.updatedAt,
      }
    }
    byId[session.id] = { displayTitle: session.title, projectionValues }
  }
  return { ids: sessions.map(session => session.id), byId, projectionsBySession: {} }
}

/** Live preview source with a looping script and a manual restart. */
export class MockOverviewSource implements OverviewSource {
  private readonly profile: ProfileInfo = profileOf('web')
  private readonly tracker = new GoalRunTracker()
  private readonly listeners = new Set<() => void>()
  private readonly queueFirstSeen = new Map<string, number>()
  private readonly pending = new Set<MockEvent>()
  private state: MockState
  private board: BoardState
  private elapsed = 0
  private timer: ReturnType<typeof setInterval> | undefined

  /** @param stepMs - scripted step in milliseconds. */
  constructor(private readonly stepMs = 1_000) {
    this.state = { sessions: initialSessions(Date.now()), startedAt: Date.now() }
    this.board = emptyBoard(this.profile)
    this.recompute()
    this.pending = new Set(EVENTS)
  }

  /** Begin the scripted clock. */
  start(): void {
    if (this.timer !== undefined) return
    this.timer = setInterval(() => { this.tick() }, this.stepMs)
  }

  /** Stop the scripted clock. */
  stop(): void {
    if (this.timer === undefined) return
    clearInterval(this.timer)
    this.timer = undefined
  }

  /** Restart the scripted world from its first frame. */
  restart(): void {
    this.state = { sessions: initialSessions(Date.now()), startedAt: Date.now() }
    this.tracker.reset()
    this.queueFirstSeen.clear()
    this.pending.clear()
    for (const event of EVENTS) this.pending.add(event)
    this.elapsed = 0
    this.recompute()
  }

  /** Current board; an arrow property so it stays bound when passed as a callback. */
  readonly getSnapshot = (): BoardState => this.board

  /** Subscribe to board changes; an arrow property so it stays bound when passed as a callback. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** Advance the scripted clock one step. */
  private tick(): void {
    this.elapsed += this.stepMs
    for (const event of [...this.pending]) {
      if (event.at > this.elapsed) continue
      this.pending.delete(event)
      event.apply(this.state)
    }
    if (this.elapsed >= 64_000) {
      this.restart()
      return
    }
    this.recompute()
  }

  /** Rebuild the board from the current fixture. */
  private recompute(): void {
    const at = Date.now()
    const observations = collectObservations(toSessionList(this.state.sessions))
    this.tracker.observe(observations.goals, at)
    const queuedKeys = new Set<string>()
    for (const item of observations.queued) {
      const key = `${item.sessionId}\u0000${item.id}`
      queuedKeys.add(key)
      if (!this.queueFirstSeen.has(key)) this.queueFirstSeen.set(key, at)
    }
    for (const key of this.queueFirstSeen.keys()) {
      if (!queuedKeys.has(key)) this.queueFirstSeen.delete(key)
    }
    this.board = buildBoard({
      profile: this.profile,
      goals: observations.goals,
      queued: observations.queued,
      tracker: this.tracker,
      at,
      queueFirstSeen: this.queueFirstSeen,
    })
    for (const listener of this.listeners) listener()
  }
}

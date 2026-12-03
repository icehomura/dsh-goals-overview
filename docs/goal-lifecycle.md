# Does a completed goal disappear?

Research note for the goals overview, verified against the DSH checkout at
`D:\workspace\dsh\deepseek-harness-official` (branch `master`, commit
`841f76d3c5`). Paths below are relative to that checkout.

## Short answer

- **Durable state: no.** A completed goal stays as the session's *current* goal
  with `phase: 'complete'`. It disappears from the projection only when someone
  clears it (`/goal clear`, a durable tombstone) or replaces it with a new goal.
- **Web UI: yes, visually.** The composer's goal strip renders nothing for a
  completed goal, so it *looks* gone. `/goal` still reports it as complete.

## Evidence

### 1. The projection keeps the whole lifecycle value

`packages/goal/goal/src/types.ts`

- `GoalPhase = 'active' | 'paused' | 'blocked' | 'complete'` (lines 52-57).
- Every non-clear mutation writes a **full snapshot** (`GoalSnapshot`) through the
  durable `goal/change` event; the projection type is
  `GoalProjection | null`, so `null` means "no current goal", not "completed"
  (lines 120-134).
- `goal` is an ordinary session projection and is not marked `summary: false`,
  so session-list summaries carry it. The client keeps those values in
  `SessionListState.projectionsBySession`
  (`packages/api/session-controller/src/client/sessions/manager.ts`, lines 61-71).

### 2. `complete` is a phase transition, not a deletion

`packages/goal/goal/src/index.ts`

- `complete(agent, ref)` transitions to `complete` and disarms continuation;
  it returns the completed view and leaves it as the current goal
  (lines 387-403).
- `clear(agent, ref)` is the only removal: it commits a `GoalClearChangeMeta`
  tombstone and disarms (lines 429-450; tombstone shape in
  `packages/goal/goal/src/domain.ts`, lines 38-45).
- `block` behaves like `complete` for persistence: the snapshot stays current
  with `phase: 'blocked'` and its reason (lines 405-427).

### 3. The UI hides completed goals

`packages/client/ui-goal/src/client/GoalBar.tsx`

- The strip's own comment: "Loading, absent, and complete goals have no strip at
  all." The component returns `null` on `goal.phase === 'complete'`
  (lines 86-87). This is a presentation choice, not state deletion.
- A completed goal is replaced by the next `/goal <objective>`: creation is
  allowed when the current phase is `complete`
  (`packages/goal/command-goal/src/index.ts`, the `create` branch that only
  rejects `current.phase !== 'complete'`), and `/goal clear` removes it.

### 4. Queue rows live in the inbox projection

- Pending agent input is the `inbox` projection with two ordered lanes,
  `next-turn` and `next-step` (`packages/core/agent/src/types.ts`, lines 39-64).
- The queue dock renders those rows (`packages/client/ui-conversation/src/client/queue/QueueDock.tsx`),
  which is why this overview reads the same projection.

## What it means for the floating ball

1. **Stop the clock, do not delete the row.** `complete` and `blocked` settle the
   open run at the projected mutation time (`updatedAt`). The goal keeps its
   snapshot, so the timer never needs a disappearance event to stop.
2. **A completed goal is not "running".** It leaves the running count but may
   still be the current goal until the user starts another one. The overview
   therefore shows only `active` (and `blocked`, because it stopped for a
   reason worth surfacing) and ignores `complete`.
3. **Timing restarts on resume.** `activation` is process-local and is not
   persisted; a goal that is active in a new process starts disarmed and only
   continues after `/goal resume`, which is a new run for timing purposes. A
   blocked or completed goal that becomes `active` again opens a fresh segment:
   the live clock restarts, while the accumulated total keeps earlier runs.
4. **Multi-round goals keep one run open.** Each admitted continuation round
   (`<goal_round>` prompts from
   `packages/goal/goal-round-driver/src/prompt.ts`) advances
   `roundsStarted` but leaves the phase `active`; the segment stays open until
   the AI marks the goal complete or blocked.

## 中文结论

目标完成后**不会**在数据层消失：goal 投影会保留当前目标，phase 变成
`complete`，只有 `/goal clear`（写入 tombstone）或新建一个 goal 才会替换它。
但 DSH Web 的输入框目标条（GoalBar）对 `complete` 直接不渲染，所以看起来像是
消失了。悬浮球的处理方式是：完成/阻塞时在 `updatedAt` 停止计时，只把
`active` 目标计入“运行中”；阻塞单独展示；恢复运行后重新开始一段计时，
累计总时长继续保留。

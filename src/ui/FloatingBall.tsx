/**
 * Floating ball surface. A capsule shows the serving profile and the number of
 * goals running; expanding it morphs the same element into a rounded card that
 * lists running, blocked, and persisted completed goals.
 */

import {
  useEffect, useId, useRef, useState,
  type JSX, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react'
import type { BoardState } from '../core/board.ts'
import { ArchivedRow, GoalRow } from './GoalRows.tsx'
import {
  clampInset,
  readStoredInset,
  storeInset,
  type OverlayInset,
} from './inset.ts'
import type { Messages } from './messages.ts'
import { StatusGlyph, type StatusState } from './StatusGlyph.tsx'

/** Movement in pixels that turns a press into a drag instead of a click. */
const DRAG_THRESHOLD = 4

/** Current viewport, safe when no DOM exists. */
function viewportOf(): { width: number; height: number } {
  return {
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  }
}

/** Browser storage, or undefined when it is unavailable. */
function storageOf(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

/** Props of the floating ball. */
export interface FloatingBallProps {
  /** Board to render. */
  readonly board: BoardState
  /** Current instant used for live timers. */
  readonly now: number
  /** Copy table. */
  readonly messages: Messages
  /** Whether the card is expanded. */
  readonly expanded: boolean
  /** Request one expansion state. */
  readonly onExpandedChange: (expanded: boolean) => void
  /** Delete one persisted completed record. */
  readonly onDeleteArchived: (key: string) => void
  /** Delete every visible completed record. */
  readonly onClearCompleted: () => void
  /** Reveal the session that owns a goal. */
  readonly onOpenSession: (sessionId: string) => void
}

/** One titled list section with an optional trailing action. */
function Section({ title, count, action, children }: {
  readonly title: string
  readonly count: number
  readonly action?: ReactNode
  readonly children: ReactNode
}): JSX.Element {
  return (
    <section className="dgo-section">
      <h3 className="dgo-sectionHead">
        <span>{title}</span>
        <span className="dgo-sectionCount">{count}</span>
        {action}
      </h3>
      <ul>{children}</ul>
    </section>
  )
}

/**
 * Render the floating ball.
 * @param props - board, clock, copy, expansion state, and archive actions.
 * @returns the capsule or its expanded card.
 */
export function FloatingBall({
  board, now, messages, expanded, onExpandedChange, onDeleteArchived, onClearCompleted, onOpenSession,
}: FloatingBallProps): JSX.Element {
  const cardId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [inset, setInset] = useState<OverlayInset>(() => clampInset(readStoredInset(storageOf()), viewportOf(), false))
  const drag = useRef<{ pointerId: number; startX: number; startY: number; start: OverlayInset; moved: boolean } | null>(null)
  const suppressClick = useRef(false)
  const profileLabel = board.profile.name ?? messages.unknownProfile
  const empty = board.runningCount === 0 && board.blockedCount === 0 && board.completedCount === 0
  // A running goal owns the spinner; otherwise the latest outcome decides the mark.
  const status: StatusState = board.runningCount > 0
    ? 'running'
    : board.blockedCount > 0
      ? 'blocked'
      : board.completedCount > 0 ? 'complete' : 'idle'

  // Keep the widget on screen while the card is open and after a viewport resize.
  useEffect(() => {
    setInset(current => clampInset(current, viewportOf(), expanded))
  }, [expanded])

  useEffect(() => {
    const onResize = (): void => {
      setInset(current => {
        const next = clampInset(current, viewportOf(), expanded)
        storeInset(storageOf(), next)
        return next
      })
    }
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize) }
  }, [expanded])

  useEffect(() => {
    if (!expanded) return
    closeRef.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onExpandedChange(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [expanded, onExpandedChange])

  /**
   * Begin a drag from the capsule, or from the card header when expanded.
   * A header drag skips its own controls so the close button stays a button.
   */
  const onPointerDown = (
    event: ReactPointerEvent<HTMLElement>,
    options: { readonly skipControls: boolean },
  ): void => {
    if (event.button !== 0) return
    if (options.skipControls && (event.target as Element | null)?.closest?.('button, a') != null) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      start: inset,
      moved: false,
    }
    suppressClick.current = false
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>): void => {
    const current = drag.current
    if (current === null || current.pointerId !== event.pointerId) return
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    if (!current.moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return
    current.moved = true
    suppressClick.current = true
    setInset(clampInset({
      right: current.start.right - dx,
      bottom: current.start.bottom - dy,
    }, viewportOf(), expanded))
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>): void => {
    const current = drag.current
    if (current === null || current.pointerId !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!current.moved) return
    setInset(value => {
      storeInset(storageOf(), value)
      return value
    })
  }

  const clear = (): void => {
    if (board.completedCount === 0) return
    if (window.confirm(messages.clearConfirm(board.completedCount))) onClearCompleted()
  }

  return (
    <div className="dgo-root" style={{ right: inset.right, bottom: inset.bottom }}>
      <div className="dgo-ball" data-open={expanded ? 'true' : 'false'}>
        <button
          type="button"
          className="dgo-pill"
          aria-expanded={expanded}
          aria-controls={cardId}
          aria-label={`${messages.openLabel} · ${messages.runningCount(board.runningCount)}`}
          onClick={() => {
            if (suppressClick.current) {
              suppressClick.current = false
              return
            }
            onExpandedChange(true)
          }}
          onPointerDown={event => { onPointerDown(event, { skipControls: false }) }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          inert={expanded}
        >
          <StatusGlyph state={status} />
          <span className="dgo-pillText">
            <span className="dgo-pillName" title={profileLabel}>{profileLabel}</span>
            <span className="dgo-pillCount">{messages.runningCount(board.runningCount)}</span>
          </span>
        </button>

        <section
          id={cardId}
          className="dgo-card"
          aria-label={messages.title}
          inert={!expanded}
        >
          <header
            className="dgo-head"
            onPointerDown={event => { onPointerDown(event, { skipControls: true }) }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <StatusGlyph state={status} />
            <div className="dgo-headText">
              <div className="dgo-profileRow">
                <span className="dgo-profile" title={profileLabel}>{profileLabel}</span>
                <span className="dgo-kind" title={messages.title}>{board.profile.kind}</span>
              </div>
              <div className="dgo-meta">
                {empty
                  ? messages.idle
                  : `${messages.runningCount(board.runningCount)} · ${messages.completedCount(board.completedCount)}`}
              </div>
            </div>
            <button
              ref={closeRef}
              type="button"
              className="dgo-collapse"
              aria-label={messages.closeLabel}
              aria-controls={cardId}
              onClick={() => { onExpandedChange(false) }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path
                  d="M3 3l8 8M11 3l-8 8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </header>

          <div className="dgo-stats">
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="running">{board.runningCount}</div>
              <div className="dgo-statLabel">{messages.running}</div>
            </div>
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="completed">{board.completedCount}</div>
              <div className="dgo-statLabel">{messages.completed}</div>
            </div>
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="blocked">{board.blockedCount}</div>
              <div className="dgo-statLabel">{messages.blocked}</div>
            </div>
          </div>

          <div className="dgo-list">
            {empty && <div className="dgo-empty">{messages.idle}</div>}
            {board.runningCount > 0 && (
              <Section title={messages.running} count={board.runningCount}>
                {board.running.map(item => (
                  <GoalRow key={item.key} item={item} now={now} messages={messages} onOpenSession={onOpenSession} />
                ))}
              </Section>
            )}
            {board.completedCount > 0
              ? (
                <Section
                  title={messages.completed}
                  count={board.completedCount}
                  action={(
                    <button type="button" className="dgo-sectionAction" onClick={clear}>
                      {messages.clear}
                    </button>
                  )}
                >
                  {board.completed.map(item => (
                    <ArchivedRow
                      key={item.key}
                      item={item}
                      messages={messages}
                      onDelete={onDeleteArchived}
                      onOpenSession={onOpenSession}
                    />
                  ))}
                </Section>
              )
              : !empty && <div className="dgo-empty">{messages.completedEmpty}</div>}
            {board.blockedCount > 0 && (
              <Section title={messages.blocked} count={board.blockedCount}>
                {board.blocked.map(item => (
                  <GoalRow key={item.key} item={item} now={now} messages={messages} onOpenSession={onOpenSession} />
                ))}
              </Section>
            )}
          </div>

          <footer className="dgo-foot">
            <span>{messages.footnote}</span>
          </footer>
        </section>
      </div>
    </div>
  )
}

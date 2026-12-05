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
  EDGE_GAP,
  MIN_CARD_SIZE,
  clampInset,
  clampSize,
  readStoredInset,
  readStoredSize,
  storeInset,
  storeSize,
  type OverlayInset,
  type OverlaySize,
} from './inset.ts'
import type { Messages } from './messages.ts'
import { StatusGlyph, type StatusState } from './StatusGlyph.tsx'

/** Movement in pixels that turns a press into a drag instead of a click. */
const DRAG_THRESHOLD = 4

/** Edges and corners that resize the expanded card. */
const RESIZE_DIRECTIONS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const
type ResizeDirection = (typeof RESIZE_DIRECTIONS)[number]

/** Keep one coordinate inside a range. */
function clampBetween(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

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
  const [size, setSize] = useState<OverlaySize>(() => clampSize(readStoredSize(storageOf()), viewportOf(), inset))
  const [resizing, setResizing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [showCompleted, setShowCompleted] = useState(true)
  const [showArchived, setShowArchived] = useState(false)
  const drag = useRef<{ pointerId: number; startX: number; startY: number; start: OverlayInset; moved: boolean } | null>(null)
  const resize = useRef<{
    pointerId: number
    direction: ResizeDirection
    startX: number
    startY: number
    startSize: OverlaySize
    startInset: OverlayInset
  } | null>(null)
  const suppressClick = useRef(false)
  // Latest placement for the window-resize listener, without re-subscribing on every move.
  const placement = useRef({ inset, size, expanded })
  placement.current = { inset, size, expanded }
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
    if (!expanded) {
      setSettingsOpen(false)
      setQuery('')
    }
  }, [expanded])

  useEffect(() => {
    setInset(current => clampInset(current, viewportOf(), expanded, size))
    // The card size is only read when the card opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded])

  useEffect(() => {
    const onWindowResize = (): void => {
      const current = placement.current
      const viewport = viewportOf()
      const nextInset = clampInset(current.inset, viewport, current.expanded, current.size)
      const nextSize = clampSize(current.size, viewport, nextInset)
      setInset(nextInset)
      setSize(nextSize)
      storeInset(storageOf(), nextInset)
      storeSize(storageOf(), nextSize)
    }
    window.addEventListener('resize', onWindowResize)
    return () => { window.removeEventListener('resize', onWindowResize) }
  }, [])

  useEffect(() => {
    if (!expanded) return
    closeRef.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      if (settingsOpen) setSettingsOpen(false)
      else onExpandedChange(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [expanded, onExpandedChange, settingsOpen])

  /**
   * Begin a drag from the capsule, or from the card header when expanded.
   * A header drag skips its own controls so the close button stays a button.
   */
  const onPointerDown = (
    event: ReactPointerEvent<HTMLElement>,
    options: { readonly skipControls: boolean },
  ): void => {
    if (event.button !== 0) return
    if (options.skipControls && (event.target as Element | null)?.closest?.('button, a, input, label, select, textarea') != null) return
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
    }, viewportOf(), expanded, size))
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

  /** Start resizing from one edge or corner of the expanded card. */
  const beginResize = (event: ReactPointerEvent<HTMLElement>, direction: ResizeDirection): void => {
    if (!expanded || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    resize.current = {
      pointerId: event.pointerId,
      direction,
      startX: event.clientX,
      startY: event.clientY,
      startSize: size,
      startInset: inset,
    }
    setResizing(true)
  }

  const onResizeMove = (event: ReactPointerEvent<HTMLElement>): void => {
    const current = resize.current
    if (current === null || current.pointerId !== event.pointerId) return
    const viewport = viewportOf()
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    const startRight = viewport.width - current.startInset.right
    const startBottom = viewport.height - current.startInset.bottom
    let left = startRight - current.startSize.width
    let right = startRight
    let top = startBottom - current.startSize.height
    let bottom = startBottom
    if (current.direction.includes('w')) {
      left = clampBetween(left + dx, EDGE_GAP, right - MIN_CARD_SIZE.width)
    }
    if (current.direction.includes('e')) {
      right = clampBetween(right + dx, left + MIN_CARD_SIZE.width, viewport.width - EDGE_GAP)
    }
    if (current.direction.includes('n')) {
      top = clampBetween(top + dy, EDGE_GAP, bottom - MIN_CARD_SIZE.height)
    }
    if (current.direction.includes('s')) {
      bottom = clampBetween(bottom + dy, top + MIN_CARD_SIZE.height, viewport.height - EDGE_GAP)
    }
    setSize({ width: right - left, height: bottom - top })
    setInset({ right: viewport.width - right, bottom: viewport.height - bottom })
  }

  const endResize = (event: ReactPointerEvent<HTMLElement>): void => {
    const current = resize.current
    if (current === null || current.pointerId !== event.pointerId) return
    resize.current = null
    setResizing(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setSize(value => {
      storeSize(storageOf(), value)
      return value
    })
    setInset(value => {
      storeInset(storageOf(), value)
      return value
    })
  }

  const clear = (): void => {
    if (board.completedCount === 0) return
    if (window.confirm(messages.clearConfirm(board.completedCount))) onClearCompleted()
  }

  const needle = query.trim().toLocaleLowerCase()
  const matches = (value: string): boolean => needle === '' || value.toLocaleLowerCase().includes(needle)
  const runningRows = board.running.filter(item => matches(item.objective))
  const blockedRows = board.blocked.filter(item => matches(item.objective))
  const completedRows = board.completed.filter(item => matches(item.objective))
  const archivedRows = board.archived.filter(item => matches(item.objective))
  const visibleMatches = runningRows.length + blockedRows.length
    + (showCompleted ? completedRows.length : 0)
    + (showArchived ? archivedRows.length : 0)
  const noMatch = needle !== '' && visibleMatches === 0

  return (
    <div className="dgo-root" style={{ right: inset.right, bottom: inset.bottom }}>
      <div
        className="dgo-ball"
        data-open={expanded ? 'true' : 'false'}
        data-resizing={resizing ? 'true' : 'false'}
        style={expanded ? { width: size.width, height: size.height } : undefined}
      >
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
            <div className="dgo-headLeft">
              <StatusGlyph state={status} />
              <div className="dgo-headText">
                <div className="dgo-profileRow">
                  <span className="dgo-profile" title={profileLabel}>{profileLabel}</span>
                </div>
              </div>
            </div>
            <label className="dgo-search dgo-searchInline">
              <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="6" cy="6" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
                <path d="M9.2 9.2l2.6 2.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                placeholder={messages.searchGoals}
                aria-label={messages.searchGoals}
                onChange={event => { setQuery(event.target.value) }}
              />
              {query !== '' && (
                <button
                  type="button"
                  className="dgo-searchClear"
                  aria-label={messages.clearSearch}
                  onClick={() => { setQuery('') }}
                >
                  ×
                </button>
              )}
            </label>
            <div className="dgo-headActions">
            <button
              type="button"
              className="dgo-collapse"
              aria-label={messages.settings}
              onClick={() => { setSettingsOpen(true) }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M8.7 1.6H7.3l-.3 1.6c-.4.1-.8.3-1.2.5L4.4 2.8 3.4 3.8l.9 1.4c-.2.4-.4.8-.5 1.2l-1.6.3v1.4l1.6.3c.1.4.3.8.5 1.2l-.9 1.4 1 1 1.4-.9c.4.2.8.4 1.2.5l.3 1.6h1.4l.3-1.6c.4-.1.8-.3 1.2-.5l1.4.9 1-1-.9-1.4c.2-.4.4-.8.5-1.2l1.6-.3V6.4l-1.6-.3c-.1-.4-.3-.8-.5-1.2l.9-1.4-1-1-1.4.9c-.4-.2-.8-.4-1.2-.5z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
                <circle cx="8" cy="8" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.1" />
              </svg>
            </button>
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
            </div>
          </header>

          <div className="dgo-stats">
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="total">{board.totalCount}</div>
              <div className="dgo-statLabel">{messages.total}</div>
            </div>
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="running">{board.runningCount}</div>
              <div className="dgo-statLabel">{messages.running}</div>
            </div>
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="blocked">{board.blockedCount}</div>
              <div className="dgo-statLabel">{messages.blocked}</div>
            </div>
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="completed">{board.completedCount}</div>
              <div className="dgo-statLabel">{messages.completed}</div>
            </div>
            <div className="dgo-stat">
              <div className="dgo-statValue" data-tone="archived">{board.archivedCount}</div>
              <div className="dgo-statLabel">{messages.archived}</div>
            </div>
          </div>

          <div className="dgo-list">
            {empty && !(showArchived && board.archivedCount > 0) && (
              <div className="dgo-empty">{messages.idle}</div>
            )}
            {noMatch && <div className="dgo-empty">{messages.noMatches}</div>}
            {runningRows.length > 0 && (
              <Section title={messages.running} count={runningRows.length}>
                {runningRows.map(item => (
                  <GoalRow key={item.key} item={item} now={now} messages={messages} onOpenSession={onOpenSession} />
                ))}
              </Section>
            )}
            {blockedRows.length > 0 && (
              <Section title={messages.blocked} count={blockedRows.length}>
                {blockedRows.map(item => (
                  <GoalRow key={item.key} item={item} now={now} messages={messages} onOpenSession={onOpenSession} />
                ))}
              </Section>
            )}
            {showCompleted && completedRows.length > 0
              ? (
                <Section
                  title={messages.completed}
                  count={completedRows.length}
                  action={(
                    <button type="button" className="dgo-sectionAction" onClick={clear}>
                      {messages.clear}
                    </button>
                  )}
                >
                  {completedRows.map(item => (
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
              : showCompleted && !empty && !noMatch && <div className="dgo-empty">{messages.completedEmpty}</div>}
            {showArchived && archivedRows.length > 0 && (
              <Section title={messages.archived} count={archivedRows.length}>
                {archivedRows.map(item => (
                  <GoalRow key={item.key} item={item} now={now} messages={messages} onOpenSession={onOpenSession} />
                ))}
              </Section>
            )}
            {showArchived && archivedRows.length === 0 && needle === '' && (
              <div className="dgo-empty">{messages.archivedEmpty}</div>
            )}
          </div>

          <footer className="dgo-foot">
            <span>{messages.footnote}</span>
          </footer>

          {settingsOpen && (
            <div
              className="dgo-modalLayer"
              role="presentation"
              onPointerDown={event => {
                if (event.target === event.currentTarget) setSettingsOpen(false)
              }}
            >
              <section className="dgo-modal" role="dialog" aria-modal="true" aria-label={messages.settings}>
                <header className="dgo-modalHead">
                  <span className="dgo-modalTitle">{messages.settings}</span>
                  <button
                    type="button"
                    className="dgo-collapse"
                    aria-label={messages.closeSettings}
                    onClick={() => { setSettingsOpen(false) }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M3 3l8 8M11 3l-8 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </button>
                </header>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCompleted}
                  className="dgo-switch"
                  onClick={() => { setShowCompleted(value => !value) }}
                >
                  <span className="dgo-switchTrack" data-on={showCompleted} aria-hidden="true">
                    <span className="dgo-switchThumb" />
                  </span>
                  <span>{messages.showCompletedGoals}</span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showArchived}
                  className="dgo-switch"
                  onClick={() => { setShowArchived(value => !value) }}
                >
                  <span className="dgo-switchTrack" data-on={showArchived} aria-hidden="true">
                    <span className="dgo-switchThumb" />
                  </span>
                  <span>{messages.showArchivedGoals}</span>
                </button>
              </section>
            </div>
          )}
        </section>

        {expanded && RESIZE_DIRECTIONS.map(direction => (
          <span
            key={direction}
            className="dgo-resize"
            data-dir={direction}
            aria-hidden="true"
            onPointerDown={event => { beginResize(event, direction) }}
            onPointerMove={onResizeMove}
            onPointerUp={endResize}
            onPointerCancel={endResize}
          />
        ))}
      </div>
    </div>
  )
}

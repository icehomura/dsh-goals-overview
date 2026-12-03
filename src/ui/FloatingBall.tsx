/**
 * Floating ball surface. A capsule shows the serving profile and the number of
 * goals running; expanding it morphs the same element into a rounded card that
 * lists running, queued, and blocked goals.
 */

import { useEffect, useId, useRef, type JSX, type ReactNode } from 'react'
import type { BoardState } from '../core/board.ts'
import { GoalRow, QueuedRow } from './GoalRows.tsx'
import type { Messages } from './messages.ts'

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
}

/** One titled list section. */
function Section({ title, count, children }: {
  readonly title: string
  readonly count: number
  readonly children: ReactNode
}): JSX.Element {
  return (
    <section className="dgo-section">
      <h3 className="dgo-sectionHead">
        <span>{title}</span>
        <span className="dgo-sectionCount">{count}</span>
      </h3>
      <ul>{children}</ul>
    </section>
  )
}

/**
 * Render the floating ball.
 * @param props - board, clock, copy, and expansion state.
 * @returns the capsule or its expanded card.
 */
export function FloatingBall({ board, now, messages, expanded, onExpandedChange }: FloatingBallProps): React.JSX.Element {
  const cardId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const profileLabel = board.profile.name ?? messages.unknownProfile
  const empty = board.runningCount === 0 && board.queuedCount === 0 && board.blockedCount === 0

  useEffect(() => {
    if (!expanded) return
    closeRef.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onExpandedChange(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [expanded, onExpandedChange])

  return (
    <div className="dgo-root">
      <div className="dgo-ball" data-open={expanded ? 'true' : 'false'}>
        <button
          type="button"
          className="dgo-pill"
          aria-expanded={expanded}
          aria-controls={cardId}
          aria-label={`${messages.openLabel} · ${messages.runningCount(board.runningCount)}`}
          onClick={() => { onExpandedChange(true) }}
          inert={expanded}
        >
          <span className="dgo-avatar" data-running={board.runningCount > 0} aria-hidden="true" />
          <span className="dgo-pillText">
            <span className="dgo-pillName" title={profileLabel}>{profileLabel}</span>
            <span className="dgo-pillCount">{messages.runningCount(board.runningCount)}</span>
          </span>
          {board.queuedCount > 0 && (
            <span className="dgo-pillQueue" title={messages.queuedCount(board.queuedCount)}>
              +{board.queuedCount}
            </span>
          )}
        </button>

        <section
          id={cardId}
          className="dgo-card"
          aria-label={messages.title}
          inert={!expanded}
        >
          <header className="dgo-head">
            <span className="dgo-avatar" data-running={board.runningCount > 0} aria-hidden="true" />
            <div className="dgo-headText">
              <div className="dgo-profileRow">
                <span className="dgo-profile" title={profileLabel}>{profileLabel}</span>
                <span className="dgo-kind" title={messages.profileLabel}>{board.profile.kind}</span>
              </div>
              <div className="dgo-meta">
                {empty
                  ? messages.idle
                  : `${messages.runningCount(board.runningCount)} · ${messages.queuedCount(board.queuedCount)}`}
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
              <div className="dgo-statValue" data-tone="queued">{board.queuedCount}</div>
              <div className="dgo-statLabel">{messages.queued}</div>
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
                  <GoalRow key={item.key} item={item} now={now} messages={messages} />
                ))}
              </Section>
            )}
            {board.queuedCount > 0 && (
              <Section title={messages.queued} count={board.queuedCount}>
                {board.queued.map(item => (
                  <QueuedRow key={`${item.sessionId}:${item.id}`} item={item} now={now} messages={messages} />
                ))}
              </Section>
            )}
            {board.blockedCount > 0 && (
              <Section title={messages.blocked} count={board.blockedCount}>
                {board.blocked.map(item => (
                  <GoalRow key={item.key} item={item} now={now} messages={messages} />
                ))}
              </Section>
            )}
          </div>

          <footer className="dgo-foot">
            <span>{messages.footnote}</span>
            <span className="dgo-footTotal">{board.totalActiveCount}</span>
          </footer>
        </section>
      </div>
    </div>
  )
}

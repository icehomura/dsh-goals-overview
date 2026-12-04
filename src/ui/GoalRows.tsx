/**
 * One row per tracked goal. Running rows tick with the supplied instant;
 * archived rows show the persisted objective with copy and delete actions.
 */

import { useEffect, useRef, useState, type JSX } from 'react'
import type { GoalItem } from '../core/board.ts'
import { formatDuration, formatTimestamp } from '../core/format.ts'
import type { ArchivedGoal } from '../core/model.ts'
import { accumulatedElapsed } from '../core/timer.ts'
import type { Messages } from './messages.ts'

/** One running or blocked goal row. */
export function GoalRow({ item, now, messages, onOpenSession }: {
  readonly item: GoalItem
  readonly now: number
  readonly messages: Messages
  readonly onOpenSession: (sessionId: string) => void
}): JSX.Element {
  const objective = item.objective.trim()
  return (
    <li className="dgo-row">
      <span className="dgo-dot" data-phase={item.phase} aria-hidden="true" />
      <div className="dgo-rowBody">
        <button
          type="button"
          className="dgo-objective dgo-goalLink"
          data-empty={objective === ''}
          title={objective}
          aria-label={`${messages.openSession}: ${objective}`}
          onClick={() => { onOpenSession(item.sessionId) }}
        >
          {objective === '' ? '…' : objective}
        </button>
        <div className="dgo-rowMeta">
          <span className="dgo-project" title={item.project}>{item.project}</span>
          <span className="dgo-sep" aria-hidden="true">·</span>
          <span className="dgo-rounds">{messages.rounds(item.rounds)}</span>
          {item.blockedReason !== undefined && (
            <span className="dgo-pillTag" title={item.blockedReason}>{messages.blocked}</span>
          )}
        </div>
      </div>
      <div className="dgo-rowSide">
        <span className="dgo-timer" data-running={item.timer.running}>
          {formatDuration(accumulatedElapsed(item.timer, now))}
        </span>
      </div>
    </li>
  )
}

/** Copy one string, falling back to a hidden selection for older contexts. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText !== undefined) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the selection fallback
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  } catch {
    return false
  }
}

/** One persisted completed goal row. */
export function ArchivedRow({ item, messages, onDelete, onOpenSession }: {
  readonly item: ArchivedGoal
  readonly messages: Messages
  readonly onDelete: (key: string) => void
  readonly onOpenSession: (sessionId: string) => void
}): JSX.Element {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => {
    if (timer.current !== undefined) clearTimeout(timer.current)
  }, [])

  const objective = item.objective.trim()
  const copy = async (): Promise<void> => {
    if (!await copyText(item.objective)) return
    setCopied(true)
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = setTimeout(() => { setCopied(false) }, 1_400)
  }

  const duration = formatDuration(Math.max(item.totalMs, item.runMs))
  return (
    <li className="dgo-row">
      <span className="dgo-dot" data-phase="complete" aria-hidden="true" />
      <div className="dgo-rowBody">
        <button
          type="button"
          className="dgo-objective dgo-goalLink"
          data-empty={objective === ''}
          data-done="true"
          title={objective}
          aria-label={`${messages.openSession}: ${objective}`}
          onClick={() => { onOpenSession(item.sessionId) }}
        >
          {objective === '' ? '…' : objective}
        </button>
        <div className="dgo-rowMeta">
          <span className="dgo-project" title={item.project}>{item.project}</span>
        </div>
      </div>
      <div className="dgo-rowSide">
        <span className="dgo-timer" data-tone="completed" title={messages.completedTotal}>
          {duration}
        </span>
        <span className="dgo-sideDate">{formatTimestamp(item.updatedAt)}</span>
        <div className="dgo-actions">
          <button
            type="button"
            className="dgo-iconButton"
            data-copied={copied}
            title={copied ? messages.copied : messages.copy}
            aria-label={copied ? messages.copied : messages.copy}
            onClick={() => { void copy() }}
          >
            {copied
              ? (
                <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
                  <path d="M2.5 7.5l3 3 6-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )
              : (
                <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
                  <rect x="4.5" y="4.5" width="7" height="7" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.3" />
                  <path d="M9.5 4.5V3.6A1.1 1.1 0 008.4 2.5H3.6A1.1 1.1 0 002.5 3.6v4.8A1.1 1.1 0 003.6 9.5h.9" fill="none" stroke="currentColor" strokeWidth="1.3" />
                </svg>
              )}
          </button>
          <button
            type="button"
            className="dgo-iconButton"
            title={messages.delete}
            aria-label={messages.delete}
            onClick={() => { onDelete(item.key) }}
          >
            <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 4h8M5.2 4V2.8h3.6V4M4.2 4l.5 7.2h4.6l.5-7.2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </li>
  )
}

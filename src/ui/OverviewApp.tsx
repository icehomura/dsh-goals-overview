/**
 * Reactive shell around the floating ball: it subscribes to an overview
 * source, follows the browser locale, and ticks the clock only while the card
 * is expanded.
 */

import { useMemo, useState, useSyncExternalStore, type JSX } from 'react'
import type { OverviewSource } from '../core/source.ts'
import { FloatingBall } from './FloatingBall.tsx'
import { messagesFor } from './messages.ts'
import { useNow } from './useNow.ts'

/** Props of the reactive overview. */
export interface OverviewAppProps {
  /** Board source to render. */
  readonly source: OverviewSource
  /** BCP-47 locale override; defaults to the browser locale. */
  readonly locale?: string
  /** Whether the card starts expanded. */
  readonly defaultExpanded?: boolean
  /** Delete one persisted completed record. */
  readonly onDeleteArchived?: (key: string) => void
  /** Delete every visible completed record. */
  readonly onClearCompleted?: () => void
  /** Reveal the session that owns a goal. */
  readonly onOpenSession?: (sessionId: string) => void
}

/** Browser locale, without assuming a DOM exists. */
function detectLocale(): string {
  if (typeof navigator !== 'undefined' && navigator.language !== '') return navigator.language
  return 'en'
}

/**
 * Render the overview from a live source.
 * @param props - source, optional locale, initial expansion, and archive actions.
 * @returns the floating ball.
 */
export function OverviewApp({
  source, locale, defaultExpanded = false, onDeleteArchived, onClearCompleted, onOpenSession,
}: OverviewAppProps): JSX.Element {
  const board = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
  const messages = useMemo(() => messagesFor(locale ?? detectLocale()), [locale])
  const [expanded, setExpanded] = useState(defaultExpanded)
  const now = useNow(expanded)
  return (
    <FloatingBall
      board={board}
      now={now}
      messages={messages}
      expanded={expanded}
      onExpandedChange={setExpanded}
      onDeleteArchived={onDeleteArchived ?? (() => {})}
      onClearCompleted={onClearCompleted ?? (() => {})}
      onOpenSession={onOpenSession ?? (() => {})}
    />
  )
}

/**
 * Imperative mount of the overlay for surfaces that are not React roots, such
 * as a client plugin body.
 */

import { createRoot } from 'react-dom/client'
import type { OverviewSource } from '../core/source.ts'
import { createOverlayRoot } from './host.ts'
import { OverviewApp } from './OverviewApp.tsx'

/** Mount options. */
export interface MountOverviewOptions {
  /** Document to mount into; defaults to the current one. */
  readonly document?: Document
  /** BCP-47 locale override. */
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

/**
 * Mount the overview into its shadow host.
 * @param source - board source to render.
 * @param options - document, locale, and initial expansion.
 * @returns an idempotent unmount function.
 */
export function mountOverview(source: OverviewSource, options: MountOverviewOptions = {}): () => void {
  const doc = options.document ?? document
  const overlay = createOverlayRoot(doc)
  const root = createRoot(overlay.container)
  root.render(
    <OverviewApp
      source={source}
      locale={options.locale}
      defaultExpanded={options.defaultExpanded ?? false}
      onDeleteArchived={options.onDeleteArchived}
      onClearCompleted={options.onClearCompleted}
      onOpenSession={options.onOpenSession}
    />,
  )
  let mounted = true
  return () => {
    if (!mounted) return
    mounted = false
    root.unmount()
    overlay.dispose()
  }
}

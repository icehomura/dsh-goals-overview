/**
 * Browser half of the plugin: subscribe to the client session model and mount
 * the floating ball into its own shadow host.
 */

import { mountOverview } from '../ui/mount.tsx'
import { createOverviewSource, type SessionsBridge } from './source.ts'

/** Plugin name used by the DSH loader. */
export const name = 'goals-overview'

/** The session model is the only service this surface needs. */
export const inject = ['sessions'] as const

/** Minimum client Context face this plugin consumes. */
export interface ClientContext {
  /** Session model published by `@deepseek-ai/dsh-api-session-controller/client`. */
  readonly sessions: SessionsBridge
  /** Cordis effect registration; its callback returns the teardown. */
  effect?(execute: () => () => void, label?: string): unknown
}

/**
 * Client plugin body; every registration rides the caller's fiber effect.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  if (typeof document === 'undefined') return
  if (ctx.sessions === undefined || ctx.sessions === null) return
  const source = createOverviewSource(ctx.sessions)
  const unmount = mountOverview(source, {
    onDeleteArchived: key => { source.deleteArchived(key) },
    onClearCompleted: () => { source.clearCompleted() },
  })
  let released = false
  const dispose = (): void => {
    if (released) return
    released = true
    unmount()
    source.dispose()
  }
  if (typeof ctx.effect === 'function') ctx.effect(() => dispose, 'goals-overview: overlay')
  else window.addEventListener('pagehide', dispose, { once: true })
}

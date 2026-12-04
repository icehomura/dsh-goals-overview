/**
 * Browser half of the plugin: subscribe to the client session model and mount
 * the floating ball into its own shadow host.
 */

import { mountOverview } from '../ui/mount.tsx'
import { createOverviewSource, type SessionsBridge, type WorkspaceListBridge } from './source.ts'

/** Plugin name used by the DSH loader. */
export const name = 'goals-overview'

/** The session model and the workspace archive set. */
export const inject = ['sessions', 'workspaces'] as const

/** Minimum client Context face this plugin consumes. */
export interface ClientContext {
  /** Session model published by `@deepseek-ai/dsh-api-session-controller/client`. */
  readonly sessions: SessionsBridge
  /** Workspace model published by `@deepseek-ai/dsh-api-workspace-controller/client`. */
  readonly workspaces?: { readonly list: WorkspaceListBridge }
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
  const source = createOverviewSource(ctx.sessions, { workspaces: ctx.workspaces?.list })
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

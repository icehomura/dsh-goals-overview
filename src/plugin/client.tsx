/**
 * Browser half of the plugin: subscribe to the client session model and mount
 * the floating ball into its own shadow host.
 */

import { mountOverview } from '../ui/mount.tsx'
import { createOverviewSource, type SessionsBridge, type WorkspaceListBridge } from './source.ts'

/** Plugin name used by the DSH loader. */
export const name = 'goals-overview'

/** Session model, workspace archive set, and session navigation. */
export const inject = ['sessions', 'workspaces', 'uiWorkspace'] as const

/** Minimum client Context face this plugin consumes. */
export interface ClientContext {
  /** Session model published by `@deepseek-ai/dsh-api-session-controller/client`. */
  readonly sessions: SessionsBridge
  /** Workspace model published by `@deepseek-ai/dsh-api-workspace-controller/client`. */
  readonly workspaces?: { readonly list: WorkspaceListBridge }
  /** Session navigation published by `@deepseek-ai/dsh-client-ui-workspace/client`. */
  readonly uiWorkspace?: { openSession(target: string): void }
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
    // Goals are one-to-one with sessions, so the session id is the whole link.
    onOpenSession: sessionId => { ctx.uiWorkspace?.openSession(sessionId) },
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

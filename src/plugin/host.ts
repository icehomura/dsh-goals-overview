/**
 * Node half of the plugin. The browser cannot read the profile that launched
 * DSH, so this half contributes it to the page as a boot global through the
 * web server's structured index injection.
 */

/** Global the page reads the serving profile from. */
export const PROFILE_GLOBAL = '__DSH_GOALS_OVERVIEW__'

/** One structured index injection row the web server renders into the page. */
export interface IndexInjectionRow {
  readonly kind: 'global' | 'script' | 'script-src' | 'style' | 'html'
  readonly [field: string]: unknown
}

/** Minimum host Context face this half consumes. */
export interface HostContext {
  /** Profile facts present only in a profile launched by `dsh`. */
  readonly profileContext?: { readonly name?: string }
  /** Register a callback once the named services are available. */
  inject?(deps: readonly string[], callback: (scope: HostContext) => void): unknown
  /** Subscribe to one host event; returns the disposer. */
  on?(event: string, listener: (...args: unknown[]) => void): () => void
  /** Run an effect whose returned disposer owns the registration. */
  effect?(execute: () => () => void, label?: string): unknown
  /** Read a service that may be absent. */
  get?(name: string): unknown
}

/** Plugin name used by the DSH loader. */
export const name = 'goals-overview'

/** Narrow an unknown value to a plain record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Resolve the profile that launched this host.
 * @param ctx - host context, possibly carrying profile facts.
 * @returns the profile name, or `null` when DSH did not launch through one.
 */
export function profileNameOf(ctx: HostContext): string | null {
  const direct = ctx.profileContext?.name
  if (typeof direct === 'string' && direct.trim() !== '') return direct.trim()
  const fetched = typeof ctx.get === 'function' ? ctx.get('profileContext') : undefined
  if (isRecord(fetched) && typeof fetched.name === 'string' && fetched.name.trim() !== '') {
    return fetched.name.trim()
  }
  return null
}

/**
 * Contribute the serving profile to every rendered page.
 * @param row - row to append to the page's injection table.
 * @param profile - profile name, or null.
 * @returns the injection row.
 */
export function profileRow(profile: string | null): IndexInjectionRow {
  return { kind: 'global', name: PROFILE_GLOBAL, value: { profile } }
}

/**
 * Host plugin body: inject the profile global whenever a page is rendered.
 * @param ctx - host context.
 */
export function apply(ctx: HostContext): void {
  const register = (scope: HostContext): void => {
    const stop = (): (() => void) => {
      if (typeof scope.on !== 'function') return () => {}
      return scope.on('webserver/index-inject', (...args: unknown[]) => {
        const table = args[0]
        if (!Array.isArray(table)) return
        table.push(profileRow(profileNameOf(scope)))
      })
    }
    if (typeof scope.effect === 'function') scope.effect(stop, 'goals-overview: profile injection')
    else stop()
  }
  if (typeof ctx.inject === 'function') ctx.inject(['webServer'], register)
  else register(ctx)
}

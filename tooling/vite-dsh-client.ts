/**
 * Vite output adapter for a DSH client bundle.
 *
 * The browser module loader materializes each package from a closure factory:
 * the bundle calls `window.__ModuleLoader__.load({ id, factory, meta })`, the
 * factory receives the loader's synchronous `require` over the platform module
 * table, and its return value becomes the package's exports. Vite emits a
 * CommonJS module for externalized React, so this adapter wraps that module in
 * the same factory shape without touching the generated statements.
 */

import type { Plugin } from 'vite'

/** Global the DSH client module loader installs before any bundle runs. */
export const MODULE_LOADER_GLOBAL = '__ModuleLoader__'

/** Options of the bundle adapter. */
export interface DshClientBundleOptions {
  /** Package name; it is the module-table key of this bundle. */
  readonly id: string
}

/**
 * Wrap one CommonJS module in a DSH client-bundle factory registration.
 * @param code - CommonJS module body emitted by the bundler.
 * @param id - package name used as the module-table key.
 * @returns the complete registration statement.
 */
export function wrapClientBundle(code: string, id: string): string {
  return [
    `window.${MODULE_LOADER_GLOBAL}.load({id:${JSON.stringify(id)},factory:require=>{`,
    'var module={exports:{}};var exports=module.exports;',
    code,
    '\nreturn module.exports}',
    ',meta:()=>({})})',
    '\n',
  ].join('')
}

/**
 * Vite plugin that turns the entry chunk into a DSH client registration.
 * @param options - package identity.
 * @returns the Vite plugin.
 */
export function dshClientBundle(options: DshClientBundleOptions): Plugin {
  return {
    name: 'dsh-goals-overview:client-bundle',
    apply: 'build',
    enforce: 'post',
    renderChunk(code, chunk) {
      if (!chunk.isEntry) return null
      return { code: wrapClientBundle(code, options.id), map: null }
    },
  }
}

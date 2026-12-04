/**
 * Browser side of the archive: read and mutate the host-owned record file
 * through the plugin's exact route.
 */

import { ARCHIVE_ROUTE, decodeArchivedGoal } from '../core/archive.ts'
import type { ArchivedGoal, ArchiveOperation } from '../core/model.ts'

export { ARCHIVE_ROUTE }

/** Persistence face used by the overview source. */
export interface ArchiveTransport {
  /** Read every persisted record. */
  load(): Promise<readonly ArchivedGoal[]>
  /** Apply mutations; resolves once the host persisted them. */
  apply(operations: readonly ArchiveOperation[]): Promise<void>
}

/** Narrow an unknown value to a plain record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Create the HTTP transport over the plugin route.
 * @param options - route override and fetch implementation, for tests.
 * @returns the transport.
 */
export function createArchiveTransport(options: {
  readonly route?: string
  readonly fetchImpl?: typeof fetch
} = {}): ArchiveTransport {
  const route = options.route ?? ARCHIVE_ROUTE
  const doFetch = options.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init))
  return {
    async load(): Promise<readonly ArchivedGoal[]> {
      const response = await doFetch(route, { headers: { accept: 'application/json' }, credentials: 'same-origin' })
      if (!response.ok) throw new Error(`archive load failed: HTTP ${response.status}`)
      const body: unknown = await response.json()
      if (!isRecord(body) || !Array.isArray(body.entries)) return []
      const entries: ArchivedGoal[] = []
      for (const raw of body.entries) {
        const entry = decodeArchivedGoal(raw)
        if (entry !== null) entries.push(entry)
      }
      return entries
    },
    async apply(operations: readonly ArchiveOperation[]): Promise<void> {
      if (operations.length === 0) return
      const response = await doFetch(route, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ operations }),
      })
      if (!response.ok) throw new Error(`archive write failed: HTTP ${response.status}`)
    },
  }
}

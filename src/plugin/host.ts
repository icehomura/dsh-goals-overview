/**
 * Node half of the plugin. It owns two things the browser cannot do itself:
 * publish the profile that launched DSH into the page, and persist goal records
 * in a JSON file under the Harness home so exact objective text survives goal
 * replacement and clearing.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  ARCHIVE_LIMIT,
  ARCHIVE_OPERATION_LIMIT,
  ARCHIVE_ROUTE,
  applyArchiveOperations,
  decodeArchiveOperation,
  decodeArchivedGoal,
} from '../core/archive.ts'
import type { ArchivedGoal, ArchiveOperation } from '../core/model.ts'

/** Global the page reads the serving profile from. */
export const PROFILE_GLOBAL = '__DSH_GOALS_OVERVIEW__'

/** One structured index injection row the web server renders into the page. */
export interface IndexInjectionRow {
  readonly kind: 'global' | 'script' | 'script-src' | 'style' | 'html'
  readonly [field: string]: unknown
}

/** Minimal named HTTP route the web server accepts. */
export interface WebRouteLike {
  readonly kind: 'exact' | 'prefix'
  readonly path: string
  readonly auth?: 'required' | 'anonymous' | 'deny'
  readonly handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
}

/** Minimal web-server face this half consumes. */
export interface WebServerLike {
  register(route: WebRouteLike): () => void
}

/** Minimum host Context face this half consumes. */
export interface HostContext {
  /** Profile facts present only in a profile launched by `dsh`. */
  readonly profileContext?: { readonly name?: string; readonly home?: string }
  /** Register a callback once the named services are available. */
  inject?(deps: readonly string[], callback: (scope: HostContext) => void): unknown
  /** Subscribe to one host event; returns the disposer. */
  on?(event: string, listener: (...args: unknown[]) => void): () => void
  /** Run an effect whose returned disposer owns the registration. */
  effect?(execute: () => () => void, label?: string): unknown
  /** Read a service that may be absent. */
  get?(name: string): unknown
}

/** Persistence of goal records behind the plugin route. */
export interface ArchiveStore {
  /** Read every record. */
  read(): Promise<ArchivedGoal[]>
  /** Apply mutations and persist the result. */
  apply(operations: readonly ArchiveOperation[], at: number): Promise<ArchivedGoal[]>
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
 * @param profile - profile name, or null.
 * @returns the injection row.
 */
export function profileRow(profile: string | null): IndexInjectionRow {
  return { kind: 'global', name: PROFILE_GLOBAL, value: { profile } }
}

/** Resolve the Harness home this host writes under. */
export function archiveHomeOf(ctx: HostContext): string {
  const direct = ctx.profileContext?.home
  if (typeof direct === 'string' && direct !== '') return direct
  const fetched = typeof ctx.get === 'function' ? ctx.get('profileContext') : undefined
  if (isRecord(fetched) && typeof fetched.home === 'string' && fetched.home !== '') return fetched.home
  const env = typeof process === 'undefined' ? undefined : process.env.DSH_HOME
  if (typeof env === 'string' && env !== '') return env
  return join(homedir(), '.dsh')
}

/**
 * Path of the archive file for one host.
 * @param ctx - host context.
 * @returns absolute JSON path.
 */
export function archivePathOf(ctx: HostContext): string {
  return join(archiveHomeOf(ctx), 'goals-overview', 'archive.json')
}

/** Entire document stored on disk. */
interface ArchiveDocument {
  readonly version: 1
  readonly entries: readonly ArchivedGoal[]
}

/**
 * Create the file-backed archive.
 *
 * Reads are cached after the first load; writes serialize, replace the file
 * atomically, and update the cache only after the rename succeeds.
 * @param file - absolute JSON path.
 * @returns the store.
 */
export function createArchiveStore(file: string): ArchiveStore {
  let cache: ArchivedGoal[] | null = null
  let chain: Promise<unknown> = Promise.resolve()

  const load = async (): Promise<ArchivedGoal[]> => {
    if (cache !== null) return cache
    try {
      const document: unknown = JSON.parse(await readFile(file, 'utf8'))
      const entries: ArchivedGoal[] = []
      if (isRecord(document) && Array.isArray(document.entries)) {
        for (const raw of document.entries) {
          const entry = decodeArchivedGoal(raw)
          if (entry !== null) entries.push(entry)
        }
      }
      cache = entries
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.warn('[goals-overview] archive read failed:', error)
      }
      cache = []
    }
    return cache
  }

  const persist = async (entries: readonly ArchivedGoal[]): Promise<void> => {
    await mkdir(dirname(file), { recursive: true })
    const document: ArchiveDocument = { version: 1, entries }
    const temporary = `${file}.${process.pid}.tmp`
    await writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, 'utf8')
    await rename(temporary, file)
  }

  return {
    read: load,
    apply: (operations, at) => {
      const run = chain.then(async () => {
        const entries = await load()
        const next = applyArchiveOperations(entries, operations, at)
        await persist(next)
        cache = next
        return next
      })
      chain = run.then(() => undefined, () => undefined)
      return run
    },
  }
}

/** Largest accepted request body. */
const BODY_LIMIT = 256 * 1024

/** Read a JSON request body, bounded by {@link BODY_LIMIT}. */
async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk as Buffer
    size += buffer.length
    if (size > BODY_LIMIT) throw new Error('request body too large')
    chunks.push(buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** Write one JSON response. */
function sendJson(response: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  response.statusCode = status
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.end(body)
}

/**
 * Build the exact-route handler that serves the archive.
 * @param store - file store to read and mutate.
 * @returns the HTTP handler.
 */
export function createArchiveHandler(store: ArchiveStore): WebRouteLike['handler'] {
  return async (request, response) => {
    try {
      if (request.method === 'GET' || request.method === 'HEAD') {
        sendJson(response, 200, { version: 1, entries: await store.read() })
        return
      }
      if (request.method !== 'POST') {
        response.setHeader('allow', 'GET, HEAD, POST')
        sendJson(response, 405, { error: 'method not allowed' })
        return
      }
      const body = await readJsonBody(request)
      if (!isRecord(body) || !Array.isArray(body.operations) || body.operations.length > ARCHIVE_OPERATION_LIMIT) {
        sendJson(response, 400, { error: 'invalid operations' })
        return
      }
      const operations: ArchiveOperation[] = []
      for (const raw of body.operations) {
        const operation = decodeArchiveOperation(raw)
        if (operation === null) {
          sendJson(response, 400, { error: 'invalid operation' })
          return
        }
        operations.push(operation)
      }
      const entries = await store.apply(operations, Date.now())
      sendJson(response, 200, { version: 1, entries: entries.slice(0, ARCHIVE_LIMIT) })
    } catch (error) {
      console.warn('[goals-overview] archive route failed:', error)
      sendJson(response, 500, { error: 'archive unavailable' })
    }
  }
}

/**
 * Host plugin body: serve the archive route and inject the profile global.
 * @param ctx - host context.
 */
export function apply(ctx: HostContext): void {
  const register = (scope: HostContext): void => {
    const stop = (): (() => void) => {
      const disposers: Array<() => void> = []
      const server = typeof scope.get === 'function' ? scope.get('webServer') : undefined
      if (server !== undefined && server !== null && typeof (server as WebServerLike).register === 'function') {
        const store = createArchiveStore(archivePathOf(scope))
        disposers.push((server as WebServerLike).register({
          kind: 'exact',
          path: ARCHIVE_ROUTE,
          auth: 'required',
          handler: createArchiveHandler(store),
        }))
      }
      if (typeof scope.on === 'function') {
        disposers.push(scope.on('webserver/index-inject', (...args: unknown[]) => {
          const table = args[0]
          if (!Array.isArray(table)) return
          table.push(profileRow(profileNameOf(scope)))
        }))
      }
      return () => { for (const dispose of disposers) dispose() }
    }
    if (typeof scope.effect === 'function') scope.effect(stop, 'goals-overview: archive route and profile injection')
    else stop()
  }
  if (typeof ctx.inject === 'function') ctx.inject(['webServer'], register)
  else register(ctx)
}

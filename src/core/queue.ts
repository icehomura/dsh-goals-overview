/**
 * Unsent-queue scanning. DSH keeps pending agent input in two ordered inbox
 * lanes; a queued goal request is an ordinary user message whose text begins
 * with the `/GOAL` marker. This module reads those messages out of the wire
 * projection without trusting any field shape.
 */

import type { QueuedGoal, QueueLane } from './model.ts'

/** Marker that opens a queued goal request, matched case-insensitively. */
export const GOAL_QUEUE_MARKER = '/goal'

/** Queues scanned in display order. */
export const QUEUE_LANES: readonly QueueLane[] = ['next-turn', 'next-step']

const GOAL_QUEUE_PATTERN = /^\/goal(?=\s|$)/iu

/** Narrow an unknown value to a plain record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Whether one queued message asks for a goal.
 * @param text - complete message text.
 * @returns true for a `/GOAL` prefix followed by whitespace or the end.
 */
export function isGoalQueueText(text: string): boolean {
  return GOAL_QUEUE_PATTERN.test(text.trimStart())
}

/**
 * Extract the objective of one queued goal request.
 * @param text - complete message text.
 * @returns the trimmed objective, or `null` when the text is not a goal request.
 */
export function goalObjectiveOf(text: string): string | null {
  const trimmed = text.trimStart()
  if (!isGoalQueueText(trimmed)) return null
  return trimmed.slice(GOAL_QUEUE_MARKER.length).trim()
}

/** Everything one queued message carries that the overview can display. */
export interface QueueContent {
  /** Joined text blocks, or `null` when the message carries no text. */
  readonly text: string | null
  /** Number of image blocks. */
  readonly images: number
  /** Number of file blocks. */
  readonly files: number
  /** Names of the attached files in block order. */
  readonly fileNames: readonly string[]
}

/** Read one queued message's text and attachments from its wire content blocks. */
export function queueContentOf(content: unknown): QueueContent {
  if (!Array.isArray(content)) return { text: null, images: 0, files: 0, fileNames: [] }
  const parts: string[] = []
  const fileNames: string[] = []
  let images = 0
  let files = 0
  for (const block of content) {
    if (!isRecord(block)) continue
    if (block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text)
      continue
    }
    if (block.type === 'image') {
      images += 1
      continue
    }
    if (block.type === 'file') {
      files += 1
      const attachment = isRecord(block.attachment) ? block.attachment : null
      if (attachment !== null && typeof attachment.name === 'string' && attachment.name !== '') {
        fileNames.push(attachment.name)
      }
    }
  }
  return { text: parts.length === 0 ? null : parts.join('\n'), images, files, fileNames }
}

/**
 * Read the text of one queued message from its wire content blocks.
 * @param content - projected `content` array of the message.
 * @returns the joined text blocks, or `null` when the message carries no text.
 */
export function queueTextOf(content: unknown): string | null {
  return queueContentOf(content).text
}

/**
 * Collect every queued goal request held by one session's inbox projection.
 * @param sessionId - session owning the inbox.
 * @param sessionTitle - human-facing session label.
 * @param inbox - projected inbox value, in either lane shape.
 * @returns queued goal requests in queue order, deduplicated by message identity.
 */
export function queuedGoalsOf(
  sessionId: string,
  sessionTitle: string,
  inbox: unknown,
): QueuedGoal[] {
  if (!isRecord(inbox)) return []
  const found: QueuedGoal[] = []
  const seen = new Set<string>()
  for (const lane of QUEUE_LANES) {
    const rows = inbox[lane]
    if (!Array.isArray(rows)) continue
    for (const [index, row] of rows.entries()) {
      if (!isRecord(row)) continue
      const content = queueContentOf(row.content)
      if (content.text === null) continue
      const objective = goalObjectiveOf(content.text)
      if (objective === null) continue
      const id = typeof row.id === 'string' && row.id !== '' ? row.id : `${lane}:${index}`
      if (seen.has(id)) continue
      seen.add(id)
      found.push({
        id,
        objective,
        lane,
        sessionId,
        sessionTitle,
        attachments: { images: content.images, files: content.files, fileNames: content.fileNames },
      })
    }
  }
  return found
}

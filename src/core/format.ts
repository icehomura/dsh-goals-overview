/**
 * Pure presentation helpers of the goals overview. They stay free of React and
 * DOM APIs so the timer and queue rules can be tested without a browser.
 */

/**
 * Render an elapsed duration as `m:ss` or `h:mm:ss`.
 * @param ms - elapsed milliseconds; negative values clamp to zero.
 * @returns the compact clock text.
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const seconds = totalSeconds % 60
  const minutes = Math.floor(totalSeconds / 60) % 60
  const hours = Math.floor(totalSeconds / 3600)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}

/**
 * Render one instant as a short local date and time.
 * @param ms - epoch milliseconds.
 * @returns localized text such as `12月3日 14:05`.
 */
export function formatTimestamp(ms: number): string {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/**
 * Render a round counter as `started/max`.
 * @param started - admitted rounds.
 * @param max - admitted round cap.
 * @returns the counter text.
 */
export function formatRounds(started: number, max: number): string {
  if (!Number.isFinite(max) || max <= 0) return String(Math.max(0, started))
  return `${Math.max(0, started)}/${max}`
}

/**
 * Shorten a one-line label without cutting a surrogate pair in half.
 * @param text - source text.
 * @param max - maximum code points to keep.
 * @returns the source text or its ellipsized prefix.
 */
export function ellipsize(text: string, max: number): string {
  const normalized = text.trim().replace(/\s+/gu, ' ')
  if (max <= 0) return ''
  let count = 0
  let end = 0
  for (const codePoint of normalized) {
    if (count === max) return `${normalized.slice(0, Math.max(0, end - 1))}…`
    count++
    end += codePoint.length
  }
  return normalized
}

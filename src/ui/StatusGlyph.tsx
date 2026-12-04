/**
 * Status glyph of the floating ball. A spinning ring while goals run, a
 * checkmark once the latest outcome is completed, an exclamation mark for a
 * blocked goal, and a plain ring when there is nothing to report. Colors come
 * from the theme; the glyph never uses a fixed brand gradient.
 */

import type { JSX } from 'react'

/** Aggregate state the glyph renders. */
export type StatusState = 'running' | 'complete' | 'blocked' | 'idle'

/**
 * Render the status glyph.
 * @param props - aggregate state and pixel size.
 * @returns the inline SVG.
 */
export function StatusGlyph({ state, size = 30 }: {
  readonly state: StatusState
  readonly size?: number
}): JSX.Element {
  return (
    <span className="dgo-status" data-state={state} style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        {state === 'running' && (
          <>
            <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.6" />
            <circle
              cx="16"
              cy="16"
              r="12"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray="30 46"
            />
          </>
        )}
        {state === 'complete' && (
          <>
            <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2.4" />
            <path
              d="M10.4 16.6l3.7 3.7 7.5-7.8"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {state === 'blocked' && (
          <>
            <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2.4" />
            <path d="M16 9.2v8.2" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="16" cy="22.2" r="1.6" fill="currentColor" />
          </>
        )}
        {state === 'idle' && (
          <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.32" strokeWidth="2.4" />
        )}
      </svg>
    </span>
  )
}

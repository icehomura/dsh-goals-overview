/**
 * The one data source the floating ball renders. Implementations own how the
 * board is produced (live DSH projections or the preview fixture) while the UI
 * stays a pure function of the current board.
 */

import type { BoardState } from './board.ts'

/** Observable read source of one overview board. */
export interface OverviewSource {
  /** Current board value; the same object until it changes. */
  getSnapshot(): BoardState
  /** Subscribe to board changes. */
  subscribe(listener: () => void): () => void
}

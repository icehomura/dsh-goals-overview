/**
 * Placement of the floating ball. The widget is anchored by its right and
 * bottom insets so expanding the card grows up and to the left, staying inside
 * the viewport. The chosen inset is remembered per browser.
 */

/** One anchored position from the viewport's right and bottom edges. */
export interface OverlayInset {
  /** Distance from the viewport's right edge, in pixels. */
  readonly right: number
  /** Distance from the viewport's bottom edge, in pixels. */
  readonly bottom: number
}

/** Viewport used to keep the widget on screen. */
export interface OverlayViewport {
  readonly width: number
  readonly height: number
}

/** Collapsed capsule size. */
export const BALL_WIDTH = 170
/** Collapsed capsule height. */
export const BALL_HEIGHT = 46
/** Expanded card width. */
export const CARD_WIDTH = 364
/** Expanded card height. */
export const CARD_HEIGHT = 544

/** Smallest gap kept between the widget and any viewport edge. */
export const EDGE_GAP = 8

/** Default position: bottom-right corner. */
export const DEFAULT_INSET: OverlayInset = { right: 20, bottom: 20 }

/** Where the last drag ended. */
export const INSET_STORAGE_KEY = 'dsh-goals-overview:inset:v1'

/** Expanded card size chosen by the user. */
export interface OverlaySize {
  /** Card width in pixels. */
  readonly width: number
  /** Card height in pixels. */
  readonly height: number
}

/** Smallest resizable card. */
export const MIN_CARD_SIZE: OverlaySize = { width: 300, height: 320 }

/** Default card size. */
export const DEFAULT_CARD_SIZE: OverlaySize = { width: CARD_WIDTH, height: CARD_HEIGHT }

/** Where the last resize ended. */
export const SIZE_STORAGE_KEY = 'dsh-goals-overview:size:v1'

/** Clamp one finite pixel value, falling back when the input is not a number. */
function clampValue(value: unknown, fallback: number, max: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(Math.max(EDGE_GAP, number), Math.max(EDGE_GAP, max))
}

/**
 * Keep the widget fully on screen.
 * @param inset - requested position.
 * @param viewport - current viewport size.
 * @param expanded - whether the card, rather than the capsule, is visible.
 * @param size - chosen card size while expanded.
 * @returns a position that fits the visible size.
 */
export function clampInset(
  inset: OverlayInset,
  viewport: OverlayViewport,
  expanded: boolean,
  size: OverlaySize = DEFAULT_CARD_SIZE,
): OverlayInset {
  const width = expanded ? size.width : BALL_WIDTH
  const height = expanded ? size.height : BALL_HEIGHT
  return {
    right: clampValue(inset.right, DEFAULT_INSET.right, viewport.width - width - EDGE_GAP),
    bottom: clampValue(inset.bottom, DEFAULT_INSET.bottom, viewport.height - height - EDGE_GAP),
  }
}

/** Clamp one length to a range, falling back on a non-number. */
function clampLength(value: unknown, fallback: number, min: number, max: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(Math.max(min, number), Math.max(min, max))
}

/**
 * Keep a resized card inside the viewport and above the minimum size.
 * @param size - requested size.
 * @param viewport - current viewport size.
 * @param inset - anchored position of the widget.
 * @returns a size that fits.
 */
export function clampSize(size: OverlaySize, viewport: OverlayViewport, inset: OverlayInset): OverlaySize {
  const maxWidth = viewport.width - inset.right - EDGE_GAP
  const maxHeight = viewport.height - inset.bottom - EDGE_GAP
  return {
    width: clampLength(size.width, DEFAULT_CARD_SIZE.width, MIN_CARD_SIZE.width, maxWidth),
    height: clampLength(size.height, DEFAULT_CARD_SIZE.height, MIN_CARD_SIZE.height, maxHeight),
  }
}

/**
 * Read the remembered card size.
 * @param storage - browser storage, or undefined when unavailable.
 * @returns the stored size, or the default one.
 */
export function readStoredSize(storage: Pick<Storage, 'getItem'> | undefined): OverlaySize {
  try {
    const raw = storage?.getItem(SIZE_STORAGE_KEY)
    if (raw === null || raw === undefined) return DEFAULT_CARD_SIZE
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return DEFAULT_CARD_SIZE
    const { width, height } = value as Partial<OverlaySize>
    if (typeof width !== 'number' || typeof height !== 'number') return DEFAULT_CARD_SIZE
    return { width, height }
  } catch {
    return DEFAULT_CARD_SIZE
  }
}

/**
 * Remember one card size, ignoring storage failures.
 * @param storage - browser storage, or undefined when unavailable.
 * @param size - size to persist.
 */
export function storeSize(storage: Pick<Storage, 'setItem'> | undefined, size: OverlaySize): void {
  try {
    storage?.setItem(SIZE_STORAGE_KEY, JSON.stringify(size))
  } catch {
    // A full or blocked storage must not break resizing.
  }
}

/**
 * Read the remembered position.
 * @param storage - browser storage, or undefined when unavailable.
 * @returns the stored position, or the default one.
 */
export function readStoredInset(storage: Pick<Storage, 'getItem'> | undefined): OverlayInset {
  try {
    const raw = storage?.getItem(INSET_STORAGE_KEY)
    if (raw === null || raw === undefined) return DEFAULT_INSET
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return DEFAULT_INSET
    const { right, bottom } = value as Partial<OverlayInset>
    if (typeof right !== 'number' || typeof bottom !== 'number') return DEFAULT_INSET
    return { right, bottom }
  } catch {
    return DEFAULT_INSET
  }
}

/**
 * Remember one position, ignoring storage failures.
 * @param storage - browser storage, or undefined when unavailable.
 * @param inset - position to persist.
 */
export function storeInset(storage: Pick<Storage, 'setItem'> | undefined, inset: OverlayInset): void {
  try {
    storage?.setItem(INSET_STORAGE_KEY, JSON.stringify(inset))
  } catch {
    // A full or blocked storage must not break dragging.
  }
}

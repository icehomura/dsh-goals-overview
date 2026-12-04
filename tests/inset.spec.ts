import { describe, expect, it } from 'vitest'
import {
  BALL_HEIGHT,
  BALL_WIDTH,
  CARD_HEIGHT,
  CARD_WIDTH,
  DEFAULT_CARD_SIZE,
  DEFAULT_INSET,
  EDGE_GAP,
  MIN_CARD_SIZE,
  clampInset,
  clampSize,
  readStoredInset,
  readStoredSize,
  storeInset,
  storeSize,
} from '../src/ui/inset.ts'

const viewport = { width: 1280, height: 900 }

describe('clampInset', () => {
  it('keeps the default position inside the viewport', () => {
    expect(clampInset(DEFAULT_INSET, viewport, false)).toEqual(DEFAULT_INSET)
  })

  it('clamps a dragged capsule against every edge', () => {
    expect(clampInset({ right: -50, bottom: -50 }, viewport, false)).toEqual({
      right: EDGE_GAP,
      bottom: EDGE_GAP,
    })
    expect(clampInset({ right: 5000, bottom: 5000 }, viewport, false)).toEqual({
      right: viewport.width - BALL_WIDTH - EDGE_GAP,
      bottom: viewport.height - BALL_HEIGHT - EDGE_GAP,
    })
  })

  it('reserves the card size while expanded', () => {
    const clamped = clampInset({ right: 5000, bottom: 5000 }, viewport, true)
    expect(clamped.right).toBe(viewport.width - CARD_WIDTH - EDGE_GAP)
    expect(clamped.bottom).toBe(viewport.height - CARD_HEIGHT - EDGE_GAP)
  })

  it('falls back when the position is not finite', () => {
    expect(clampInset({ right: Number.NaN, bottom: Number.POSITIVE_INFINITY }, viewport, false)).toEqual({
      right: DEFAULT_INSET.right,
      bottom: DEFAULT_INSET.bottom,
    })
  })
})

describe('clampSize', () => {
  it('keeps the default card size', () => {
    expect(clampSize(DEFAULT_CARD_SIZE, viewport, DEFAULT_INSET)).toEqual(DEFAULT_CARD_SIZE)
  })

  it('enforces the minimum size', () => {
    expect(clampSize({ width: 10, height: 10 }, viewport, DEFAULT_INSET)).toEqual(MIN_CARD_SIZE)
  })

  it('fits the card in the space left of its anchor', () => {
    const inset = { right: 40, bottom: 30 }
    const size = clampSize({ width: 5000, height: 5000 }, viewport, inset)
    expect(size.width).toBe(viewport.width - inset.right - EDGE_GAP)
    expect(size.height).toBe(viewport.height - inset.bottom - EDGE_GAP)
  })
})

describe('stored size', () => {
  function fakeStorage(initial?: string): Storage {
    let value = initial
    return {
      getItem: () => value ?? null,
      setItem: (_key, next) => { value = next },
      removeItem: () => { value = undefined },
      clear: () => { value = undefined },
      key: () => null,
      length: 0,
    } as Storage
  }

  it('round-trips a size', () => {
    const storage = fakeStorage()
    storeSize(storage, { width: 420, height: 500 })
    expect(readStoredSize(storage)).toEqual({ width: 420, height: 500 })
  })

  it('returns the default for missing or malformed values', () => {
    expect(readStoredSize(fakeStorage())).toEqual(DEFAULT_CARD_SIZE)
    expect(readStoredSize(fakeStorage('nope'))).toEqual(DEFAULT_CARD_SIZE)
    expect(readStoredSize(fakeStorage('{"width":"x","height":2}'))).toEqual(DEFAULT_CARD_SIZE)
    expect(readStoredSize(undefined)).toEqual(DEFAULT_CARD_SIZE)
  })
})

describe('stored inset', () => {
  function fakeStorage(initial?: string): Storage {
    let value = initial
    return {
      getItem: () => value ?? null,
      setItem: (_key, next) => { value = next },
      removeItem: () => { value = undefined },
      clear: () => { value = undefined },
      key: () => null,
      length: 0,
    } as Storage
  }

  it('round-trips a position', () => {
    const storage = fakeStorage()
    storeInset(storage, { right: 120, bottom: 80 })
    expect(readStoredInset(storage)).toEqual({ right: 120, bottom: 80 })
  })

  it('returns the default for missing or malformed values', () => {
    expect(readStoredInset(fakeStorage())).toEqual(DEFAULT_INSET)
    expect(readStoredInset(fakeStorage('not json'))).toEqual(DEFAULT_INSET)
    expect(readStoredInset(fakeStorage('{"right":"x","bottom":1}'))).toEqual(DEFAULT_INSET)
    expect(readStoredInset(undefined)).toEqual(DEFAULT_INSET)
  })
})

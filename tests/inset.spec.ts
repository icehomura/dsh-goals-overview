import { describe, expect, it } from 'vitest'
import {
  BALL_HEIGHT,
  BALL_WIDTH,
  CARD_HEIGHT,
  CARD_WIDTH,
  DEFAULT_INSET,
  EDGE_GAP,
  clampInset,
  readStoredInset,
  storeInset,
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

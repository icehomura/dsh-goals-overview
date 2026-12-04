import { describe, expect, it } from 'vitest'
import {
  goalObjectiveOf,
  isGoalQueueText,
  queueContentOf,
  queueTextOf,
  queuedGoalsOf,
} from '../src/core/queue.ts'

describe('isGoalQueueText', () => {
  it.each([
    ['/GOAL build the app', true],
    ['/goal build the app', true],
    ['/Goal build the app', true],
    ['   /GOAL build the app', true],
    ['/goal', true],
    ['/goal\nbuild the app', true],
  ])('accepts %j', (text, expected) => {
    expect(isGoalQueueText(text)).toBe(expected)
  })

  it.each([
    ['/goals build the app', false],
    ['/GOALX build the app', false],
    ['please run /goal later', false],
    ['build the app', false],
    ['', false],
    ['/goal-like text', false],
  ])('rejects %j', (text, expected) => {
    expect(isGoalQueueText(text)).toBe(expected)
  })
})

describe('goalObjectiveOf', () => {
  it('strips the marker and surrounding whitespace', () => {
    expect(goalObjectiveOf('/GOAL   ship the release  ')).toBe('ship the release')
  })

  it('keeps an empty objective', () => {
    expect(goalObjectiveOf('/goal')).toBe('')
  })

  it('rejects non-goal text', () => {
    expect(goalObjectiveOf('hello')).toBeNull()
  })
})

describe('queueTextOf', () => {
  it('joins text blocks', () => {
    expect(queueTextOf([{ type: 'text', text: 'one' }, { type: 'text', text: 'two' }])).toBe('one\ntwo')
  })

  it('ignores non-text blocks and malformed values', () => {
    expect(queueTextOf([{ type: 'image' }, { type: 'text', text: 'ok' }])).toBe('ok')
    expect(queueTextOf([{ type: 'image' }])).toBeNull()
    expect(queueTextOf('nope')).toBeNull()
    expect(queueTextOf(undefined)).toBeNull()
  })
})

describe('queueContentOf', () => {
  it('reads text, image count, file count, and file names', () => {
    const content = queueContentOf([
      { type: 'text', text: '/goal review' },
      { type: 'image', attachment: { id: 'img-1' } },
      { type: 'image', attachment: { id: 'img-2' } },
      { type: 'file', attachment: { name: 'spec.pdf', bytes: 12 } },
      { type: 'file', attachment: { bytes: 3 } },
      { type: 'text', text: 'and the diff' },
    ])
    expect(content.text).toBe('/goal review\nand the diff')
    expect(content.images).toBe(2)
    expect(content.files).toBe(2)
    expect(content.fileNames).toEqual(['spec.pdf'])
  })

  it('defaults to an empty summary for malformed content', () => {
    expect(queueContentOf(null)).toEqual({ text: null, images: 0, files: 0, fileNames: [] })
    expect(queueContentOf([{ type: 'text' }])).toEqual({ text: null, images: 0, files: 0, fileNames: [] })
  })
})

describe('queuedGoalsOf', () => {
  const inbox = {
    'next-turn': [
      { id: 'm1', content: [{ type: 'text', text: '/GOAL finish the docs' }] },
      { id: 'm2', content: [{ type: 'text', text: 'just a note' }] },
      { id: 'm3', content: [{ type: 'image', attachment: { id: 'a1' } }] },
    ],
    'next-step': [
      { id: 'm4', content: [{ type: 'text', text: '/goal refactor the timer' }] },
      { id: 'm1', content: [{ type: 'text', text: '/GOAL duplicated' }] },
    ],
  }

  it('collects goal requests from both lanes in order', () => {
    const queued = queuedGoalsOf('s1', 'Session one', inbox)
    expect(queued.map(item => [item.id, item.objective, item.lane])).toEqual([
      ['m1', 'finish the docs', 'next-turn'],
      ['m4', 'refactor the timer', 'next-step'],
    ])
    expect(queued.every(item => item.sessionId === 's1' && item.sessionTitle === 'Session one')).toBe(true)
  })

  it('carries the queue attachments of a goal request', () => {
    const queued = queuedGoalsOf('s1', 'Session one', {
      'next-turn': [{
        id: 'm9',
        content: [
          { type: 'text', text: '/GOAL use these files' },
          { type: 'image', attachment: { id: 'img-1' } },
          { type: 'file', attachment: { name: 'report.pdf', bytes: 10 } },
        ],
      }],
    })
    expect(queued[0]?.attachments).toEqual({ images: 1, files: 1, fileNames: ['report.pdf'] })
  })

  it('derives a stable fallback identity for rows without one', () => {
    const queued = queuedGoalsOf('s1', 'Session one', {
      'next-turn': [{ content: [{ type: 'text', text: '/GOAL anonymous' }] }],
    })
    expect(queued).toHaveLength(1)
    expect(queued[0]?.id).toBe('next-turn:0')
  })

  it('tolerates a malformed inbox', () => {
    expect(queuedGoalsOf('s1', 'Session one', null)).toEqual([])
    expect(queuedGoalsOf('s1', 'Session one', { 'next-turn': 'nope' })).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { wrapClientBundle } from '../tooling/vite-dsh-client.ts'

describe('wrapClientBundle', () => {
  it('wraps the module in a loader factory registration', () => {
    const wrapped = wrapClientBundle('exports.apply=()=>{};', 'dsh-goals-overview')
    expect(wrapped.startsWith('window.__ModuleLoader__.load({id:"dsh-goals-overview",factory:require=>{')).toBe(true)
    expect(wrapped).toContain('var module={exports:{}};var exports=module.exports;')
    expect(wrapped).toContain('exports.apply=()=>{};')
    expect(wrapped).toContain('return module.exports}')
    expect(wrapped.trimEnd().endsWith(',meta:()=>({})})')).toBe(true)
  })

  it('keeps the package id as a JSON literal', () => {
    expect(wrapClientBundle('', 'x"y')).toContain(`id:${JSON.stringify('x"y')}`)
  })
})

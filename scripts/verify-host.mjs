/**
 * Smoke-check the built node half: apply it to a minimal host context and read
 * the index-injection row it contributes.
 */
import { apply } from '../lib/index.js'

const rows = []
const scope = {
  profileContext: { name: 'headless' },
  on: (_event, listener) => {
    listener(rows, undefined)
    return () => {}
  },
  effect: execute => { execute() },
}
apply({
  profileContext: { name: 'headless' },
  inject: (_deps, callback) => { callback(scope) },
})
const row = rows[0]
if (row?.kind !== 'global' || row.name !== '__DSH_GOALS_OVERVIEW__') {
  throw new Error(`unexpected injection: ${JSON.stringify(row)}`)
}
if (row.value?.profile !== 'headless') throw new Error('profile was not injected')
console.log('host ok:', JSON.stringify(row))

/**
 * Smoke-check the built browser half: register it against a fake module
 * loader, materialize the factory with the platform externals, and confirm the
 * package exports a Cordis plugin.
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'

const nodeRequire = createRequire(import.meta.url)
const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

let registration
const sandbox = {
  window: { __ModuleLoader__: { load: value => { registration = value } } },
  console,
}
vm.createContext(sandbox)
vm.runInContext(source, sandbox, { filename: 'lib/client.js' })
if (registration === undefined) throw new Error('bundle registered nothing')
if (registration.id !== 'dsh-goals-overview') throw new Error(`unexpected id: ${registration.id}`)
if (typeof registration.factory !== 'function') throw new Error('bundle has no factory')

const externals = new Set()
const fakeRequire = specifier => {
  externals.add(specifier)
  if (specifier === 'react-dom/client') return { createRoot: () => ({ render() {}, unmount() {} }) }
  return nodeRequire(specifier)
}
const plugin = registration.factory(fakeRequire)
for (const field of ['name', 'inject', 'apply']) {
  if (!(field in plugin)) throw new Error(`bundle does not export ${field}`)
}
console.log('bundle ok:', plugin.name, '| inject:', plugin.inject.join(','), '| externals:', [...externals].sort().join(','))

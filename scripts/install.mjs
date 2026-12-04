/**
 * Install this plugin into one DSH profile.
 *
 * It packs nothing: run `pnpm release` first. The script then forwards
 * `dsh plugin --profile <name> add file:<tarball>` and makes sure the package
 * is registered in the profile's `dsh.profile.bundles` list, which DSH reads at
 * startup. Restart the profile's DSH process afterwards.
 *
 * Usage: node scripts/install.mjs [profile]
 * Environment: DSH_HOME (default ~/.dsh), DSH_BIN (default dsh)
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Windows resolves the dsh CLI through a .cmd shim, so the child needs a shell.
// The matching Node deprecation note is noise for a one-shot installer.
process.noDeprecation = true

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const profile = process.argv[2] ?? process.env.DSH_PROFILE ?? 'web'
const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const dsh = process.env.DSH_BIN ?? 'dsh'
const packageName = 'dsh-goals-overview'

/** Print one actionable failure and stop. */
function fail(message) {
  console.error(`install: ${message}`)
  process.exit(1)
}

const releaseDir = join(repo, 'release')
if (!existsSync(releaseDir)) fail('release/ is missing; run "pnpm release" first')
const tarball = readdirSync(releaseDir)
  .filter(name => new RegExp(`^${packageName}-.+\.tgz$`).test(name))
  .sort()
  .at(-1)
if (tarball === undefined) fail('no tarball in release/; run "pnpm release" first')

console.log(`install: ${tarball} -> profile "${profile}" (home: ${home})`)
const tarballPath = join(releaseDir, tarball)
const args = ['plugin', '--profile', profile, 'add', `file:${tarballPath}`]
const add = spawnSync(dsh, args, { stdio: 'inherit', shell: process.platform === 'win32' })
if (add.error !== undefined) fail(`cannot run "${dsh}": ${add.error.message} (set DSH_BIN to the CLI path)`)
if (add.status !== 0) fail(`"${dsh} plugin add" exited with code ${add.status}`)

const manifestPath = join(home, 'profiles', profile, 'package.json')
if (!existsSync(manifestPath)) fail(`profile manifest not found: ${manifestPath}`)
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
manifest.dsh ??= {}
manifest.dsh.profile ??= {}
const bundles = Array.isArray(manifest.dsh.profile.bundles) ? [...manifest.dsh.profile.bundles] : []
if (!bundles.includes(packageName)) {
  const webApp = bundles.indexOf('@deepseek-ai/dsh-web-app')
  if (webApp >= 0) bundles.splice(webApp + 1, 0, packageName)
  else bundles.push(packageName)
  manifest.dsh.profile.bundles = bundles
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
}
console.log(`install: profile bundles -> ${bundles.join(', ')}`)
console.log('install: done. Restart the DSH process for this profile, then reload the Web UI.')

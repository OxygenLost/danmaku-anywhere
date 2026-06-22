import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

function loadManifest(target) {
  const manifestUrl = new URL('../manifest.ts', import.meta.url).href
  const script = `
    const { manifest } = await import(${JSON.stringify(manifestUrl)})
    console.log(JSON.stringify(manifest))
  `
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--input-type=module', '--eval', script],
    {
      env: { ...process.env, VITE_TARGET_BROWSER: target },
      encoding: 'utf8',
    }
  )
  if (result.status !== 0) {
    process.stderr.write(result.stderr)
    process.stdout.write(result.stdout)
    process.exit(result.status ?? 1)
  }
  return JSON.parse(result.stdout)
}

function assertSafariWebAccessibleResources(manifest) {
  for (const resource of manifest.web_accessible_resources ?? []) {
    assert.equal(resource.use_dynamic_url, undefined)
    assert.ok(!resource.matches.includes('<all_urls>'))
    assert.ok(!resource.matches.includes('file:///*'))
    assert.ok(!resource.resources.includes('**/*'))
    assert.ok(!resource.resources.includes('*'))
  }
}

function assertBuiltBackgroundProxyConfig() {
  const manifest = JSON.parse(fs.readFileSync(builtManifestPath, 'utf8'))
  const serviceWorker = manifest.background?.service_worker
  assert.equal(typeof serviceWorker, 'string')

  const loaderPath = path.resolve(__dirname, '../build', serviceWorker)
  assert.ok(fs.existsSync(loaderPath), `Missing ${loaderPath}`)
  const loader = fs.readFileSync(loaderPath, 'utf8')
  const workerMatch = loader.match(/import\s+['"](?<path>[^'"]+)['"]/)
  assert.ok(workerMatch?.groups?.path, 'Could not resolve service worker asset')

  const workerPath = path.resolve(
    path.dirname(loaderPath),
    workerMatch.groups.path
  )
  assert.ok(fs.existsSync(workerPath), `Missing ${workerPath}`)
  const worker = fs.readFileSync(workerPath, 'utf8')
  assert.match(worker, /https:\/\/api\.danmaku\.weeblify\.app/)
  assert.doesNotMatch(worker, /baseUrl:void 0/)
  assert.doesNotMatch(worker, /baseUrl:undefined/)
  assert.doesNotMatch(worker, /undefined\/manifest/)
}

const chromeManifest = loadManifest('chrome')
assert.equal(chromeManifest.manifest_version, 3)
assert.equal(
  chromeManifest.background.service_worker,
  'src/background/index.ts'
)
assert.equal(chromeManifest.background.scripts, undefined)
assert.ok(chromeManifest.permissions.includes('fontSettings'))
assert.ok(chromeManifest.externally_connectable)
assert.equal(chromeManifest.browser_specific_settings, undefined)

const firefoxManifest = loadManifest('firefox')
assert.equal(firefoxManifest.manifest_version, 3)
assert.equal(
  firefoxManifest.background.service_worker,
  'src/background/index.ts'
)
assert.deepEqual(firefoxManifest.background.scripts, [
  'src/background/index.ts',
])
assert.ok(!firefoxManifest.permissions.includes('fontSettings'))
assert.equal(firefoxManifest.externally_connectable, undefined)
assert.equal(
  firefoxManifest.browser_specific_settings.gecko.id,
  'danmakuanywhere@quin.fish'
)

const safariManifest = loadManifest('safari')
assert.equal(safariManifest.manifest_version, 3)
assert.equal(
  safariManifest.background.service_worker,
  'src/background/index.ts'
)
assert.equal(safariManifest.background.scripts, undefined)
assert.equal(safariManifest.background.type, 'module')
assert.ok(!safariManifest.permissions.includes('fontSettings'))
assert.equal(safariManifest.externally_connectable, undefined)
assert.equal(safariManifest.browser_specific_settings, undefined)
assertSafariWebAccessibleResources(safariManifest)

const builtManifestPath = path.resolve(__dirname, '../build/manifest.json')
if (process.env.ASSERT_BUILT_SAFARI === '1') {
  assert.ok(
    fs.existsSync(builtManifestPath),
    `Missing built manifest at ${builtManifestPath}`
  )
  const builtManifest = JSON.parse(fs.readFileSync(builtManifestPath, 'utf8'))
  assert.equal(builtManifest.background?.type, 'module')
  assertSafariWebAccessibleResources(builtManifest)
  assertBuiltBackgroundProxyConfig()
}

console.log('Manifest smoke checks passed')

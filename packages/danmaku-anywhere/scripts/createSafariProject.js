import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const extensionRoot = path.resolve(__dirname, '..')
const buildPath = path.join(extensionRoot, 'build')
const projectPath = path.join(extensionRoot, 'safari')

const appName = process.env.SAFARI_APP_NAME || 'Danmaku Anywhere'
const bundleIdentifier =
  process.env.SAFARI_BUNDLE_IDENTIFIER || 'fish.quin.danmaku-anywhere'

if (!fs.existsSync(path.join(buildPath, 'manifest.json'))) {
  console.error(
    `Missing ${path.join(buildPath, 'manifest.json')}. Run pnpm build:safari first.`
  )
  process.exit(1)
}

const converter = spawnSync('xcrun', [
  '--find',
  'safari-web-extension-converter',
])
if (converter.status !== 0) {
  console.error(
    'safari-web-extension-converter was not found. Install Xcode and select it with xcode-select.'
  )
  process.exit(converter.status ?? 1)
}

const result = spawnSync(
  'xcrun',
  [
    'safari-web-extension-converter',
    buildPath,
    '--project-location',
    projectPath,
    '--app-name',
    appName,
    '--bundle-identifier',
    bundleIdentifier,
    '--copy-resources',
    '--no-open',
    '--no-prompt',
    '--force',
  ],
  { stdio: 'inherit' }
)

process.exit(result.status ?? 1)

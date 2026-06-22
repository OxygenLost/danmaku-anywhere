import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import packageJson from '../package.json' with { type: 'json' }
import { getBuildContext } from './getBuildContext.js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

const packageName = packageJson.name.replace(/@.*?\//, '') // Removing scope if present
const packageVersion = getBuildContext().appVersion

const buildPath = path.resolve(__dirname, '../build')
const packagePath = path.resolve(__dirname, '../package')

// create package folder
await fs.promises.mkdir(packagePath, { recursive: true })

const target = process.env.VITE_TARGET_BROWSER || 'chrome'

const tarFileName = `${packageName}-${packageVersion}-${target}.tar.gz`
const zipFileName = `${packageName}-${packageVersion}-${target}.zip`

// delete existing package files if name matches
const files = await fs.promises.readdir(packagePath)
for (const file of files) {
  if (file.startsWith(`${packageName}-${packageVersion}-${target}`)) {
    await fs.promises.unlink(path.resolve(packagePath, file))
  }
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`${command} exited with code ${code}`))
      }
    })
  })
}

await run('tar', [
  '-czf',
  path.join(packagePath, tarFileName),
  '-C',
  buildPath,
  '.',
])
console.log(`Package created: ${path.join(packagePath, tarFileName)}`)

await run('zip', ['-r', path.join(packagePath, zipFileName), '.'], {
  cwd: buildPath,
})
console.log(`Package created: ${path.join(packagePath, zipFileName)}`)

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { crx } from '@crxjs/vite-plugin'
import react from '@vitejs/plugin-react'
import { defaultClientConditions, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { manifest } from './manifest'
import { getBuildContext } from './scripts/getBuildContext.js'
import { vendorRuntimeAssets } from './scripts/vendorRuntimeAssets'

const { browser, appVersion, isDev, daEnv, gitBranch } = getBuildContext()

const { isChrome, isFirefox, isSafari } = browser

const defaultPort = isChrome ? 23333 : isFirefox ? 23334 : 23335
const envPort = process.env.VITE_PORT
  ? Number(process.env.VITE_PORT)
  : undefined
const port = envPort && !Number.isNaN(envPort) ? envPort : defaultPort

console.log('Building for', {
  browser,
  appVersion,
  isDev,
  daEnv,
  gitBranch,
})

const fallbackProxyUrls = {
  dev: 'https://api.danmaku-staging.weeblify.app',
  preview: 'https://api.danmaku-staging.weeblify.app',
  prod: 'https://api.danmaku.weeblify.app',
  e2e: 'https://api.danmaku.test',
}

const fallbackProxyOrigins = {
  dev: 'https://danmaku.weeblify.app',
  preview: 'https://danmaku.weeblify.app',
  prod: 'https://danmaku.weeblify.app',
  e2e: 'https://danmaku.test',
}

const proxyDefines = {
  'import.meta.env.VITE_PROXY_URL': JSON.stringify(
    process.env.VITE_PROXY_URL || fallbackProxyUrls[daEnv]
  ),
  'import.meta.env.VITE_PROXY_ORIGIN': JSON.stringify(
    process.env.VITE_PROXY_ORIGIN || fallbackProxyOrigins[daEnv]
  ),
}

// Stamps the output with build metadata so the e2e setup can refuse to run
// against a stale or wrong-env build (see e2e/setup/globalSetup.ts). Skipped
// for prod so release zips stay free of branch names and timestamps.
function buildInfo(): Plugin {
  let outDir = ''
  return {
    name: 'da:build-info',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      if (daEnv === 'prod') {
        return
      }
      mkdirSync(outDir, { recursive: true })
      writeFileSync(
        path.join(outDir, 'build-info.json'),
        JSON.stringify({ daEnv, gitBranch, appVersion, builtAt: Date.now() })
      )
    },
  }
}

function safariManifestCompat(): Plugin {
  let outDir = ''
  const hostMatches = ['https://*/*', 'http://*/*']
  const allowedResources = new Set([
    'assets/*',
    'pages/segmenter.html',
    'mediapipe/wasm/*',
    'mediapipe/models/*',
    'ort/*',
  ])
  const normalizeMatches = (matches: string[] = []) => {
    const normalized = new Set<string>()
    for (const match of matches) {
      if (match === '<all_urls>') {
        hostMatches.forEach((value) => normalized.add(value))
        continue
      }
      if (match === 'file:///*') {
        continue
      }
      normalized.add(match)
    }
    return [...normalized]
  }

  return {
    name: 'da:safari-manifest-compat',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      if (!isSafari) {
        return
      }

      const manifestPath = path.join(outDir, 'manifest.json')
      const outputManifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      const webAccessibleResources = new Map<string, Set<string>>()
      for (const resource of outputManifest.web_accessible_resources ?? []) {
        const matches = normalizeMatches(resource.matches)
        const resources = (resource.resources ?? []).filter((value: string) => {
          return (
            value !== '**/*' && value !== '*' && allowedResources.has(value)
          )
        })
        if (matches.length === 0 || resources.length === 0) {
          continue
        }
        const key = JSON.stringify(matches)
        const current = webAccessibleResources.get(key) ?? new Set<string>()
        resources.forEach((value: string) => current.add(value))
        webAccessibleResources.set(key, current)
      }

      for (const [key, resources] of webAccessibleResources) {
        const matches = JSON.parse(key)
        if (hostMatches.every((match) => matches.includes(match))) {
          allowedResources.forEach((value) => resources.add(value))
          break
        }
      }

      outputManifest.web_accessible_resources = [
        ...webAccessibleResources.entries(),
      ].map(([key, resources]) => {
        return {
          matches: JSON.parse(key),
          resources: [...resources],
        }
      })

      writeFileSync(
        manifestPath,
        `${JSON.stringify(outputManifest, null, 2)}\n`
      )
    },
  }
}

export default defineConfig({
  // @ts-ignore
  plugins: [
    vendorRuntimeAssets(),
    react({}),
    crx({ manifest, browser: isSafari ? 'chrome' : browser.name }),
    buildInfo(),
    safariManifestCompat(),
  ],
  // Don't pre-bundle the variable font packages: when crxjs serves dev assets,
  // `?url` for pre-bundled CSS resolves to a `/vendor/...__url.js` shim instead
  // of the real CSS path, which breaks <link rel=stylesheet> font loading.
  optimizeDeps: {
    exclude: [
      '@fontsource-variable/noto-sans-jp',
      '@fontsource-variable/noto-sans-sc',
      '@fontsource-variable/noto-sans-tc',
      '@fontsource-variable/plus-jakarta-sans',
    ],
  },
  resolve: {
    // Select onnxruntime-web's extern-wasm webgpu build (ort.webgpu.min.mjs): it
    // loads wasm from the ort/ override instead of inlining it via `new URL`,
    // which would make Vite emit a duplicate copy into assets/ that is never loaded.
    conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions],
    // Specific alias must precede the generic '@' prefix.
    alias: [
      ...(daEnv === 'prod'
        ? [{ find: '@/devApi', replacement: '/src/devApi/index.prod.ts' }]
        : []),
      { find: '@', replacement: '/src' },
    ],
  },
  server: {
    strictPort: true,
    port: port,
    hmr: {
      clientPort: port,
    },
    open: false,
    // Content scripts on host pages fetch font CSS/woff2 cross-origin from
    // localhost — Vite 7 defaults to no CORS, blocking those font requests.
    cors: { origin: '*' },
  },
  define: {
    'import.meta.env.VITE_TARGET_BROWSER': JSON.stringify(browser.name),
    'import.meta.env.VERSION': JSON.stringify(appVersion),
    'import.meta.env.VITE_STANDALONE': JSON.stringify(false),
    'import.meta.env.VITE_DA_ENV': JSON.stringify(daEnv),
    'import.meta.env.VITE_DEV_SERVER_URL': JSON.stringify(
      `http://localhost:${port}`
    ),
    'import.meta.env.VITE_DA_BRANCH': JSON.stringify(
      daEnv === 'prod' ? '' : gitBranch
    ),
    ...proxyDefines,
  },
  build: {
    emptyOutDir: true,
    rollupOptions: {
      input: {
        app: 'pages/popup.html',
        dashboard: 'pages/dashboard.html',
        // Hidden extension page that hosts MediaPipe for the occlusion feature.
        segmenter: 'pages/segmenter.html',
      },
      output: {
        manualChunks: (id) => {
          /**
           * Force reflect-metadata into a vendor chunk
           * This fix an issue where reflect-metadata is split into multiple chunks,
           * which breaks shimming and results in errors like Reflect.getOwnMetadata is not a function.
           * This also forces it to be the top import in the html files.
           */
          if (id.includes('node_modules/reflect-metadata')) {
            return 'vendor'
          }
        },
      },
    },
    outDir: `./dev/${browser.name}`,
    minify: !isFirefox, // don't minify for Firefox, so they can review the code
    // the minimum to support top-level await
    target: ['es2022', 'edge89', 'firefox89', 'chrome89', 'safari15'],
  },
  legacy: {
    skipWebSocketTokenCheck: true,
  },
  test: {
    setupFiles: ['src/tests/mockChromeApis.ts', 'src/tests/mockI18n.ts'],
    environment: 'jsdom',
    exclude: ['e2e/**', 'node_modules/**'],
  },
})

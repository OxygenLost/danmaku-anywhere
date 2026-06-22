import { defineManifest } from '@crxjs/vite-plugin'
import { getBuildContext } from './scripts/getBuildContext.js'

const { isDev, browser, appVersion } = getBuildContext()

const { isChrome, isFirefox, isSafari } = browser

const permissions: chrome.runtime.ManifestPermissions[] = [
  'storage',
  'unlimitedStorage',
  'activeTab',
  'scripting',
  'declarativeNetRequestWithHostAccess',
  'webNavigation',
  'alarms',
  'webRequest',
  'contextMenus',
]

if (isChrome) {
  permissions.push('fontSettings')
}

if (isDev) {
  permissions.push('declarativeNetRequestFeedback')
}

const APP_URLS = [
  'https://danmaku.weeblify.app/*', // prod
  'https://*.quinfish.workers.dev/*', // staging
  'http://localhost:4200/*', // local dev
]

const HOST_MATCHES = ['https://*/*', 'http://*/*'] as const
const ALL_HOST_MATCHES = [...HOST_MATCHES, 'file:///*'] as const

const WEB_ACCESSIBLE_RESOURCES = isSafari
  ? [
      {
        matches: HOST_MATCHES,
        resources: [
          'assets/*',
          'pages/segmenter.html',
          'mediapipe/wasm/*',
          'mediapipe/models/*',
          'ort/*',
        ],
      },
    ]
  : [
      {
        matches: ['<all_urls>', 'file:///*'],
        resources: ['**/*', '*'],
        use_dynamic_url: false,
      },
    ]

export const manifest = defineManifest({
  manifest_version: 3,
  name: '__MSG_extName__',
  description: '__MSG_extDescription__',
  version: appVersion,
  action: {
    default_popup: 'pages/popup.html',
    default_title: 'Danmaku anywhere',
    default_icon: { 32: 'grey_32.png' },
  },
  background: {
    service_worker: 'src/background/index.ts',
    ...(isFirefox && { scripts: ['src/background/index.ts'] }),
    type: 'module',
  },
  content_scripts: [
    {
      matches: APP_URLS,
      js: ['src/content/app/index.ts'],
      run_at: 'document_start',
    },
    {
      matches: ['<all_urls>'],
      js: ['src/content/player/index.ts'],
      run_at: 'document_start',
      all_frames: true,
      // isolated world by default
    },
  ],
  permissions,
  host_permissions: ALL_HOST_MATCHES,
  externally_connectable:
    // not supported in Firefox; Safari support needs separate validation.
    isFirefox || isSafari
      ? undefined
      : {
          matches: [
            '*://danmaku.weeblify.app/*',
            ...(isDev ? ['http://localhost:4321/*'] : []),
          ],
        },
  icons: {
    16: 'normal_16.png',
    32: 'normal_32.png',
    192: 'normal_192.png',
    512: 'normal_512.png',
  },
  default_locale: 'en',
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  },
  ...(isFirefox && {
    browser_specific_settings: {
      gecko: {
        id: 'danmakuanywhere@quin.fish',
      },
    },
  }),
  web_accessible_resources: WEB_ACCESSIBLE_RESOURCES,
  declarative_net_request: {
    rule_resources: [
      {
        id: 'bgm-next',
        enabled: true,
        path: 'rules/bgm.json',
      },
      {
        id: 'danmaku-provider',
        enabled: true,
        path: 'rules/danmaku-provider.json',
      },
    ],
  },
})

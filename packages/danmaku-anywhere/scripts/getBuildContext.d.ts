export function getBuildContext(): {
  browser: {
    name: 'chrome' | 'firefox' | 'safari'
    isChrome: boolean
    isFirefox: boolean
    isSafari: boolean
  }
  appVersion: string
  isDev: boolean
  daEnv: 'dev' | 'preview' | 'prod' | 'e2e'
  gitBranch: string
}

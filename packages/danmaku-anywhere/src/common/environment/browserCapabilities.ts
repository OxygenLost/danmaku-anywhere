function hasChromeApi(): boolean {
  return typeof chrome !== 'undefined'
}

export function hasDnrSessionRules(): boolean {
  return Boolean(
    hasChromeApi() &&
      typeof chrome.declarativeNetRequest?.getSessionRules === 'function' &&
      typeof chrome.declarativeNetRequest.updateSessionRules === 'function'
  )
}

export function hasDnrDynamicRules(): boolean {
  return Boolean(
    hasChromeApi() &&
      typeof chrome.declarativeNetRequest?.updateDynamicRules === 'function'
  )
}

export function hasDnrEnabledRulesets(): boolean {
  return Boolean(
    hasChromeApi() &&
      typeof chrome.declarativeNetRequest?.getEnabledRulesets === 'function'
  )
}

export function hasWebRequestResponseHeaders(): boolean {
  return Boolean(
    hasChromeApi() &&
      typeof chrome.webRequest?.onHeadersReceived?.addListener === 'function'
  )
}

export function hasDynamicContentScripts(): boolean {
  return Boolean(
    hasChromeApi() &&
      typeof chrome.scripting?.getRegisteredContentScripts === 'function' &&
      typeof chrome.scripting.registerContentScripts === 'function' &&
      typeof chrome.scripting.updateContentScripts === 'function' &&
      typeof chrome.scripting.unregisterContentScripts === 'function'
  )
}

export function hasFontSettings(): boolean {
  return Boolean(
    hasChromeApi() && typeof chrome.fontSettings?.getFontList === 'function'
  )
}

export function hasExternalMessaging(): boolean {
  return Boolean(hasChromeApi() && chrome.runtime?.onMessageExternal)
}

export function hasPopupWindows(): boolean {
  return Boolean(hasChromeApi() && typeof chrome.windows?.create === 'function')
}

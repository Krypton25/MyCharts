// The system the window runs on (the renderer has no process.platform). A remote browser reports its own system,
// which is the one whose keyboard is used.
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
export const IS_MAC = /Mac/.test(ua) && !/iPhone|iPad/.test(ua)
export const OS_NAME = ua.includes('Windows')
  ? 'Windows'
  : IS_MAC
    ? 'macOS'
    : ua.includes('Linux')
      ? 'Linux'
      : 'the system'
// Shortcuts as a Mac keyboard names them: Cmd for Ctrl (the handlers accept both), Option for Alt. Ctrl+Tab stays:
// Cmd+Tab belongs to the system.
export const keysFor = (text: string): string =>
  IS_MAC
    ? text.replace(/\bCtrl\+(?!(?:Shift\+)?Tab)/g, 'Cmd+').replace(/\bAlt\+/g, 'Option+')
    : text

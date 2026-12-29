// Settings > System > Updates (main/updates.ts): the versions published on GitHub, compared with the installed one

export type UpdateStep = 'idle' | 'checking' | 'current' | 'found' | 'downloading' | 'ready'
export interface UpdateStatus {
  step: UpdateStep
  version: string | null // the newest published version, when it is newer than this one
  page: string | null // its page, for what the app cannot install itself
  installable: boolean // this app can download and start its installer
  size: number // bytes
  received: number
  error: string | null
  auto: boolean // looks by itself, once a day (app setting updateCheck)
  notify: boolean // a newer version waits and the person wants to be told: dot on the gear
}

const parts = (version: string): number[] | null =>
  /^v?\d+(\.\d+){1,3}$/.test(version) ? version.replace('v', '').split('.').map(Number) : null

// > 0: a is newer than b. A version that is not made of numbers is never newer
export function compareVersions(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)]
  if (!x || !y) return (x ? 1 : 0) - (y ? 1 : 0)
  const at = [0, 1, 2, 3].find((i) => (x[i] ?? 0) !== (y[i] ?? 0))
  return at === undefined ? 0 : (x[at] ?? 0) - (y[at] ?? 0)
}

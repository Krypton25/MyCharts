import { app, BrowserWindow, dialog } from 'electron'
import { readFileSync, statSync, writeFileSync } from 'fs'
import { handle } from '../rpc'
import { isStale, keyRev, prefsReset, prefWritten, revsSnapshot, syncEpoch } from '../sync'
import { ProfileStore } from './profileStore'
import { setTrustPrefsReader } from '../indicators/scriptTrust'
import type {
  PrefsResponse,
  ProfilesResponse,
  RenameProfileRequest,
  SetPrefRequest,
  SetPrefResponse
} from '../../shared/profiles'
import { errorText } from '../../shared/values'

const FILTERS = [{ name: 'MyCharts profile', extensions: ['json'] }]
const MAX_FILE_BYTES = 100 * 1024 * 1024

export function registerProfileIpc(): ProfileStore | null {
  let store: ProfileStore | null = null
  try {
    const s = new ProfileStore()
    s.onWrite = prefWritten // every write gets a revision and is pushed to every client (docs/sync.md)
    store = s
    setTrustPrefsReader(() => s.getPrefs()) // scripts saved in the profile may run from a remote client
    app.on('will-quit', () => s.close()) // not before: a window writes its last changes while it closes
  } catch (e) {
    console.error('[profiles] disabled:', e)
  }

  const unavailable = { ok: false as const, error: 'Profiles are unavailable' }

  // Runs a profile operation and returns the new state (or the error message)
  const guarded = (fn: (s: ProfileStore) => string | undefined): ProfilesResponse => {
    if (!store) return unavailable
    try {
      const id = fn(store)
      return { ok: true, state: store.getState(), id }
    } catch (e) {
      return { ok: false, error: errorText(e) }
    }
  }

  handle('profiles:list', (): ProfilesResponse => guarded(() => undefined))
  handle('profiles:create', (_e, name: string, starter?: boolean): ProfilesResponse =>
    guarded((s) => s.create(name, starter === true).id)
  )
  handle('profiles:saveCopy', (_e, name: string, overwrite?: boolean): ProfilesResponse =>
    guarded((s) => s.saveCopy(name, overwrite === true).id)
  )
  handle('profiles:rename', (_e, req: RenameProfileRequest): ProfilesResponse =>
    guarded((s) => {
      s.rename(req.id, req.name)
      return req.id
    })
  )
  handle('profiles:delete', (_e, id: string): ProfilesResponse =>
    guarded((s) => {
      const wasActive = s.getState().activeId === id
      s.remove(id)
      if (wasActive) prefsReset()
      return undefined
    })
  )
  handle('profiles:switch', (_e, id: string): ProfilesResponse =>
    guarded((s) => {
      s.switchTo(id)
      prefsReset()
      return id
    })
  )

  // One file with everything the active profile holds, and back as a new profile. A closed dialog changes nothing
  handle('profiles:export', async (event): Promise<ProfilesResponse> => {
    if (!store) return unavailable
    const safe = store.exportActive().name.replace(/[<>:"/\\|?*]/g, '-')
    const options: Electron.SaveDialogOptions = {
      title: 'Export the profile',
      defaultPath: `mycharts-profile-${safe}.json`,
      filters: FILTERS
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePath } = await (win
      ? dialog.showSaveDialog(win, options)
      : dialog.showSaveDialog(options))
    return guarded((s) => {
      if (canceled || !filePath) return undefined
      writeFileSync(filePath, s.exportActive().text)
      return s.getState().activeId
    })
  })
  handle('profiles:import', async (event): Promise<ProfilesResponse> => {
    const options: Electron.OpenDialogOptions = {
      title: 'Import a profile',
      properties: ['openFile'],
      filters: FILTERS
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = await (win
      ? dialog.showOpenDialog(win, options)
      : dialog.showOpenDialog(options))
    return guarded((s) => {
      if (canceled || !filePaths[0]) return undefined
      if (statSync(filePaths[0]).size > MAX_FILE_BYTES) throw new Error('This file is too large')
      return s.importText(readFileSync(filePaths[0], 'utf8')).id
    })
  })

  handle('prefs:get', (): PrefsResponse => {
    if (!store) return unavailable
    try {
      return { ok: true, prefs: store.getPrefs(), revs: revsSnapshot(), epoch: syncEpoch() }
    } catch (e) {
      return { ok: false, error: errorText(e) }
    }
  })
  handle('prefs:set', (_e, req: SetPrefRequest): SetPrefResponse => {
    if (!store) return unavailable
    try {
      const client = typeof req.client === 'string' ? req.client : undefined
      if (isStale(req.key, req.baseRev, client, req.epoch))
        return {
          ok: false,
          error: 'Changed elsewhere meanwhile',
          conflict: true,
          value: store.getPref(req.key),
          rev: keyRev(req.key)
        }
      store.setPref(req.key, req.value, client)
      return { ok: true, rev: keyRev(req.key) }
    } catch (e) {
      return { ok: false, error: errorText(e) }
    }
  })
  return store
}

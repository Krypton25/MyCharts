import { app } from 'electron'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { basename, dirname, join } from 'path'
import { randomUUID } from 'crypto'
import { hasTable, openDatabase, openOrReplace, type Db } from '../db/sqlite'
import { readJson, writeJson } from '../jsonFile'
import { starterPrefs } from '../../shared/starterView'
import { asArray, asRecord } from '../../shared/values'
import type { ProfileInfo, ProfilesState } from '../../shared/profiles'

const DEFAULT_PROFILE_NAME = 'Default'
const MAX_PROFILES = 20
const MAX_NAME_LENGTH = 40
const MAX_KEY_LENGTH = 500 // the drawings of a calculated symbol are saved under its whole expression
const MAX_VALUE_LENGTH = 2_000_000 // characters of JSON per preference (a watchlist of 500 symbols is ~25,000)
const KEPT_BACKUPS = 5 // automatic copies of the profiles kept in profile-backups (the oldest go first)
const BACKUPS = 'profile-backups'
const INDEX = 'index.json'
const EXPORT_KIND = 'mycharts-profile'
const NO_DB = 'The database of this profile cannot be opened: nothing is saved. Restart the app.'

// The automatic copies made below (only those), the newest first: their names end with the date
const backupFolders = (): string[] => {
  const root = join(app.getPath('userData'), BACKUPS)
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /_\d{4}-\d{2}-\d{2}-\d{2}-\d{2}$/.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => b.slice(-16).localeCompare(a.slice(-16)))
    .map((name) => join(root, name))
}

// Before a new version of the app opens the profiles for the first time, the whole profiles folder is copied to
// profile-backups/<previous version>_<date>: a version that damages the preferences can be undone by hand
// (close the app, copy the files back into profiles). Nothing is open yet, so the files are copied as they are.
function backupOnNewVersion(dir: string): void {
  const stampPath = join(dir, 'version.txt')
  const previous = existsSync(stampPath) ? readFileSync(stampPath, 'utf8').trim() : ''
  if (previous === __APP_VERSION__) return
  const files = readdirSync(dir).filter((f) => f === INDEX || /\.sqlite(-wal|-shm)?$/.test(f))
  if (files.length > 0) {
    const root = join(dir, '..', BACKUPS)
    const date = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
    const target = join(root, `${previous || 'before-' + __APP_VERSION__}_${date}`)
    try {
      mkdirSync(target, { recursive: true })
      files.forEach((f) => copyFileSync(join(dir, f), join(target, f)))
      backupFolders()
        .slice(KEPT_BACKUPS)
        .forEach((folder) => rmSync(folder, { recursive: true, force: true }))
    } catch (e) {
      console.error('[profiles] automatic backup failed:', e)
      return // the stamp is not written: the next start tries again
    }
  }
  writeFileSync(stampPath, __APP_VERSION__)
}

interface IndexFile {
  version: number
  activeId: string
  profiles: ProfileInfo[]
}

// Ids end up in file names: only accept a strict format when reading index.json
function isProfileInfo(v: unknown): v is ProfileInfo {
  if (typeof v !== 'object' || v === null) return false
  const p = v as Record<string, unknown>
  return (
    typeof p.id === 'string' &&
    /^[A-Za-z0-9-]{1,64}$/.test(p.id) &&
    typeof p.name === 'string' &&
    typeof p.createdAt === 'number'
  )
}

const profilesIn = (index: unknown): ProfileInfo[] =>
  asArray(asRecord(index).profiles).filter(isProfileInfo)

// Profile registry (profiles/index.json) + one SQLite database per profile (profiles/<id>.sqlite).
// Each database holds that profile's preferences; drawings, watchlists, etc. will join it in later phases.
export class ProfileStore {
  private readonly dir: string
  private profiles: ProfileInfo[] = []
  private activeId = ''
  private db: Db | null = null
  private notice: string | undefined // a damaged file was replaced: told once by the window
  onWrite: ((key: string, value: unknown, client?: string) => void) | null = null // main/sync.ts

  constructor() {
    this.dir = join(app.getPath('userData'), 'profiles')
    mkdirSync(this.dir, { recursive: true })
    backupOnNewVersion(this.dir)
    this.load()
    this.openActiveDb()
  }

  // ---------- Profiles ----------

  getState(): ProfilesState {
    return {
      profiles: this.profiles.map((p) => ({ ...p })),
      activeId: this.activeId,
      ...(this.notice === undefined ? {} : { notice: this.notice })
    }
  }

  // `starter`: with the example view (shared/starterView.ts); otherwise every preference has its default
  create(name: string, starter = false): ProfileInfo {
    if (this.profiles.length >= MAX_PROFILES) {
      throw new Error(`Too many profiles (max ${MAX_PROFILES})`)
    }
    const profile: ProfileInfo = {
      id: randomUUID(),
      name: this.checkName(name),
      createdAt: Date.now()
    }
    this.profiles.push(profile)
    this.save()
    if (starter) this.writeStarter(profile.id)
    return { ...profile }
  }

  // "Save current view": a new profile that starts as a copy of the preferences of the active one. The active profile
  // stays active (the saved one is a snapshot until it is loaded)
  // `overwrite`: a saved profile of that name gets the current view instead (same id, its preferences replaced)
  saveCopy(name: string, overwrite = false): ProfileInfo {
    const prefs = this.getPrefs()
    const clean = String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
    const existing = overwrite
      ? this.profiles.find((p) => p.name.toLowerCase() === clean)
      : undefined
    if (existing?.id === this.activeId) return { ...existing } // the active profile already holds the current view
    const profile = existing ? { ...existing } : this.create(name)
    this.writePrefs(profile.id, prefs)
    return profile
  }

  // The active profile as one file, to keep or to open on another computer. No key nor token: they are not preferences
  exportActive(): { name: string; text: string } {
    const { name } = this.find(this.activeId)
    const data = { kind: EXPORT_KIND, app: __APP_VERSION__, name, prefs: this.getPrefs() }
    return { name, text: JSON.stringify(data) }
  }

  // A new profile from such a file. Nothing is written unless every preference can be
  importText(text: string): ProfileInfo {
    const data = ((): Record<string, unknown> => {
      try {
        return asRecord(JSON.parse(text))
      } catch {
        return {}
      }
    })()
    const prefs = asRecord(data.prefs)
    if (data.kind !== EXPORT_KIND || Object.keys(prefs).length === 0)
      throw new Error('This file is not an exported profile')
    if (
      Object.entries(prefs).some(
        ([k, v]) =>
          k === '' || k.length > MAX_KEY_LENGTH || JSON.stringify(v).length > MAX_VALUE_LENGTH
      )
    )
      throw new Error('This file holds a preference that is too large')
    const profile = this.create(this.freeName(typeof data.name === 'string' ? data.name : ''))
    try {
      this.writePrefs(profile.id, prefs)
    } catch (e) {
      this.remove(profile.id)
      throw e
    }
    return profile
  }

  rename(id: string, name: string): void {
    const profile = this.find(id)
    profile.name = this.checkName(name, id)
    this.save()
  }

  switchTo(id: string): void {
    this.find(id)
    if (id === this.activeId) return
    this.activeId = id
    this.save()
    this.openActiveDb()
  }

  remove(id: string): void {
    this.find(id)
    if (this.profiles.length <= 1) throw new Error('Cannot delete the last profile')
    const wasActive = id === this.activeId
    if (wasActive) this.closeDb()
    this.profiles = this.profiles.filter((p) => p.id !== id)
    if (wasActive) this.activeId = this.profiles[0].id
    this.save()
    // Delete the database files (WAL mode creates -wal and -shm companions)
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        rmSync(this.dbPath(id) + suffix, { force: true })
      } catch (e) {
        console.error('[profiles] could not delete file:', e)
      }
    }
    if (wasActive) this.openActiveDb()
  }

  // ---------- Preferences of the active profile ----------

  getPrefs(): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    if (!this.db) throw new Error(NO_DB)
    for (const row of this.db.all<{ key: string; value: string }>('SELECT key, value FROM prefs')) {
      try {
        out[row.key] = JSON.parse(row.value)
      } catch {
        /* corrupt value: skip it */
      }
    }
    return out
  }

  getPref(key: string): unknown {
    if (!this.db) return undefined
    const row = this.db.get<{ value: string }>('SELECT value FROM prefs WHERE key = ?', key)
    if (!row) return undefined
    try {
      return JSON.parse(row.value)
    } catch {
      return undefined
    }
  }

  // What the engines remember for this profile (alerts): beside the preferences, sent to no window, not copied with them
  readState(key: string): unknown {
    const row = this.db?.get<{ value: string }>('SELECT value FROM state WHERE key = ?', key)
    try {
      return row && JSON.parse(row.value)
    } catch {
      return undefined
    }
  }
  writeState(key: string, value: unknown): void {
    this.db?.run(
      'INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      JSON.stringify(value)
    )
  }

  // client: id of the api that writes (a window or a browser); none = the main process
  setPref(key: string, value: unknown, client?: string): void {
    if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH) {
      throw new Error('Invalid preference key')
    }
    if (!this.db) throw new Error(NO_DB)
    if (value === undefined) {
      this.db.run('DELETE FROM prefs WHERE key = ?', key)
      this.onWrite?.(key, undefined, client)
      return
    }
    const json = JSON.stringify(value)
    if (json === undefined || json.length > MAX_VALUE_LENGTH) {
      throw new Error('Invalid or too large preference value')
    }
    this.db.run(
      'INSERT INTO prefs (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      json
    )
    this.onWrite?.(key, value, client)
  }

  close(): void {
    this.closeDb()
  }

  // ---------- Internals ----------

  // Replaces every preference of a profile that is not open
  private writePrefs(id: string, prefs: Record<string, unknown>): void {
    const db = openDatabase(this.dbPath(id))
    try {
      db.exec('CREATE TABLE IF NOT EXISTS prefs (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
      // in one go: a failure half-way leaves the saved profile as it was
      db.transaction(() => {
        db.exec('DELETE FROM prefs')
        for (const [k, v] of Object.entries(prefs))
          db.run('INSERT INTO prefs (key, value) VALUES (?, ?)', k, JSON.stringify(v))
      })
    } finally {
      db.close()
    }
  }

  // The examples are a help, not a need: without them the profile starts with the defaults
  private writeStarter(id: string): void {
    try {
      this.writePrefs(id, starterPrefs())
    } catch (e) {
      console.error('[profiles] example view not written:', e)
    }
  }

  private find(id: string): ProfileInfo {
    const profile = this.profiles.find((p) => p.id === id)
    if (!profile) throw new Error('Unknown profile')
    return profile
  }

  // "Main" is taken: "Main (2)"
  private freeName(name: string): string {
    const base =
      name
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_NAME_LENGTH - 5) || 'Imported'
    const taken = new Set(this.profiles.map((p) => p.name.toLowerCase()))
    const names = [base, ...Array.from({ length: MAX_PROFILES }, (_, i) => `${base} (${i + 2})`)]
    return names.find((n) => !taken.has(n.toLowerCase())) ?? base
  }

  private checkName(name: string, exceptId?: string): string {
    const clean = String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!clean) throw new Error('Profile name is empty')
    if (clean.length > MAX_NAME_LENGTH) {
      throw new Error(`Profile name is too long (max ${MAX_NAME_LENGTH} characters)`)
    }
    const taken = this.profiles.some(
      (p) => p.id !== exceptId && p.name.toLowerCase() === clean.toLowerCase()
    )
    if (taken) throw new Error('A profile with this name already exists')
    return clean
  }

  private dbPath(id: string): string {
    return join(this.dir, `${id}.sqlite`)
  }

  private tell(text: string): void {
    this.notice = this.notice === undefined ? text : `${this.notice} ${text}`
  }

  private load(): void {
    const data = asRecord(readJson(join('profiles', INDEX)))
    const list = profilesIn(data)
    this.profiles = list.length > 0 ? list : this.found()
    this.activeId = this.profiles.find((p) => p.id === data.activeId)?.id ?? this.profiles[0].id
    if (list.length > 0) return
    this.save()
    // neither a list nor a database: the first start of a new user
    if (!existsSync(this.dbPath(this.activeId))) this.writeStarter(this.activeId)
  }

  // No usable list: the profiles whose databases are in the folder (their names come from the last automatic copy), or
  // a first one
  private found(): ProfileInfo[] {
    const ids = readdirSync(this.dir)
      .filter((f) => /^[A-Za-z0-9-]{1,64}\.sqlite$/.test(f))
      .map((f) => f.replace(/\.sqlite$/, ''))
      .slice(0, MAX_PROFILES)
    if (ids.length === 0)
      return [{ id: randomUUID(), name: DEFAULT_PROFILE_NAME, createdAt: Date.now() }]
    const named = backupFolders()
      .map((folder) => profilesIn(readJson(join(BACKUPS, basename(folder), INDEX))))
      .find((list) => list.length > 0)
    const known = new Map((named ?? []).map((p) => [p.id, p]))
    this.tell('The list of the profiles was damaged: it was built again from their files.')
    return ids.map(
      (id, i) =>
        known.get(id) ?? {
          id,
          name: `Recovered ${i + 1}`,
          createdAt: Math.round(statSync(this.dbPath(id)).birthtimeMs)
        }
    )
  }

  private save(): void {
    const data: IndexFile = { version: 1, activeId: this.activeId, profiles: this.profiles }
    if (!writeJson(join('profiles', INDEX), data))
      throw new Error('The list of the profiles could not be saved')
  }

  private closeDb(): void {
    if (!this.db) return
    try {
      this.db.close()
    } catch (e) {
      console.error('[profiles] close failed:', e)
    }
    this.db = null
  }

  private openActiveDb(): void {
    this.closeDb()
    const file = `${this.activeId}.sqlite`
    let copy: string | undefined
    try {
      const { db, damaged } = openOrReplace(join(this.dir, file), () => {
        copy = backupFolders()
          .map((folder) => join(folder, file))
          .find((path) => existsSync(path) && hasTable(path, 'prefs')) // one may hold the damage already
        return copy
      })
      if (damaged)
        this.tell(
          copy
            ? `The database of this profile was damaged: the copy made by the app was put back (${basename(dirname(copy))}).`
            : 'The database of this profile was damaged and no copy of it exists: it starts empty.'
        )
      for (const table of ['prefs', 'state'])
        db.exec(`CREATE TABLE IF NOT EXISTS ${table} (key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
      this.db = db
    } catch (e) {
      console.error('[profiles] cannot open profile database:', e)
      this.db = null
    }
  }
}

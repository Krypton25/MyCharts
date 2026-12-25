// Types shared by main, preload and renderer for profiles and preferences.

export interface ProfileInfo {
  id: string
  name: string
  createdAt: number // ms since epoch
}

export interface ProfilesState {
  profiles: ProfileInfo[]
  activeId: string
  notice?: string // a damaged file was replaced when the app started
}

// `id` = the profile the call created or switched to (when relevant)
export type ProfilesResponse =
  { ok: true; state: ProfilesState; id?: string } | { ok: false; error: string }

// revs: revision of each key changed since the profile was opened (docs/sync.md); epoch: id of this opening, another one
// after a restart of the app or a change of profile
export type PrefsResponse =
  | { ok: true; prefs: Record<string, unknown>; revs?: Record<string, number>; epoch?: string }
  | { ok: false; error: string }

export type ReadPrefResponse = { ok: true; value: unknown } | { ok: false; error: string }

// conflict: someone else wrote the key after `baseRev`; value / rev = what is saved now (the client adopts it)
export type SetPrefResponse =
  | { ok: true; rev?: number }
  | { ok: false; error: string; conflict?: true; value?: unknown; rev?: number }

export interface RenameProfileRequest {
  id: string
  name: string
}

// value === undefined removes the preference. The other fields are filled in by the api (shared/api.ts), not by callers
export interface SetPrefRequest {
  key: string
  value: unknown
  baseRev?: number // revision of the key the writer last knew
  client?: string // id of the writing api (a window or a browser)
  epoch?: string // the opening of the profile the writer read
}

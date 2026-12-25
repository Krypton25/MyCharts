// Keyboard shortcuts the person can change (Settings > Shortcuts). A combo is written "Ctrl+Alt+Shift+K": modifiers in
// that order, then the key (a letter in capitals, a digit, a named key such as Enter or F5, or a sign such as / or ,).
// Ctrl also stands for Cmd on macOS. The profile keeps only what differs from the defaults (preference "shortcuts"):
// command id -> combo, or '' for a shortcut turned off.

export type ShortcutMap = Record<string, string>

// Commands with a fixed id; panels ("panel:<id>") and drawing tools ("tool:<kind>") are added by the renderer
export const SHORTCUT_COMMANDS = [
  'palette',
  'settings',
  'tab:new',
  'tab:close',
  'tab:reopen',
  'focusSearch',
  'replay',
  'watchlist:add',
  'overview',
  'enlarge',
  'scale:log',
  'scale:percent',
  'scale:invert',
  // the first ten buttons of the favorites bar, by their place on it (fav:0 = the tenth)
  'fav:1',
  'fav:2',
  'fav:3',
  'fav:4',
  'fav:5',
  'fav:6',
  'fav:7',
  'fav:8',
  'fav:9',
  'fav:0'
] as const

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  palette: 'Ctrl+K',
  settings: 'Ctrl+,',
  'tab:new': 'Ctrl+T',
  'tab:close': 'Ctrl+W',
  'tab:reopen': 'Ctrl+Shift+T',
  focusSearch: '/',
  replay: 'R',
  'watchlist:add': 'Alt+Shift+W',
  overview: 'Alt+Shift+O',
  enlarge: 'Alt+Enter',
  'scale:log': 'Alt+L',
  'scale:percent': 'Alt+P',
  'scale:invert': 'Alt+I',
  'panel:watchlists': 'Alt+W',
  'panel:alerts': 'Alt+A',
  'panel:screener': 'Alt+S',
  'panel:options': 'Alt+O',
  'panel:notes': 'Alt+Shift+J',
  'panel:objectTree': 'Alt+Shift+D',
  'panel:hot': 'Alt+Shift+H',
  'panel:pine': 'Alt+Shift+E',
  'panel:calendar': 'Alt+Shift+C',
  'panel:paper': 'Alt+Shift+P',
  'panel:strategy': 'Alt+Shift+T',
  'panel:bitcoin': 'Alt+Shift+B',
  'panel:macro': 'Alt+Shift+M',
  'tool:cursor': 'Alt+C',
  'tool:hline': 'Alt+H',
  'tool:vline': 'Alt+V',
  'tool:trend': 'Alt+T',
  'tool:fib': 'Alt+F',
  'tool:rect': 'Alt+R',
  'tool:text': 'Alt+N',
  'tool:measure': 'Alt+M',
  'tool:brush': 'Alt+B',
  'tool:hray': 'Alt+J', // next to H, the horizontal line
  'tool:channel': 'Alt+K',
  'tool:fibExt': 'Alt+X', // eXtension
  'tool:long': 'Alt+U', // Up
  'tool:short': 'Alt+D', // Down
  'tool:eraser': 'Alt+E',
  'fav:1': 'Alt+1',
  'fav:2': 'Alt+2',
  'fav:3': 'Alt+3',
  'fav:4': 'Alt+4',
  'fav:5': 'Alt+5',
  'fav:6': 'Alt+6',
  'fav:7': 'Alt+7',
  'fav:8': 'Alt+8',
  'fav:9': 'Alt+9',
  'fav:0': 'Alt+0'
}

// Keys that keep their fixed meaning (moving in time, timeframes 1…9 and 0, undo, clipboard, chart tabs, panels in turn…):
// they cannot be given to a command
const MODS = ['', 'Shift+']
export const RESERVED_COMBOS = new Set<string>([
  ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].flatMap((k) => MODS.map((m) => m + k)),
  'Home',
  '+',
  '=',
  '-',
  'Escape',
  'Delete',
  'Backspace',
  'Tab',
  'Shift+Tab',
  'Enter',
  'Space',
  ...'0123456789'.split(''),
  'Ctrl+Z',
  'Ctrl+Shift+Z',
  'Ctrl+Y',
  'Ctrl+C',
  'Ctrl+X',
  'Ctrl+V',
  'Ctrl+A',
  'Ctrl+Tab',
  'Ctrl+Shift+Tab',
  'Alt+ArrowUp',
  'Alt+ArrowDown',
  'Ctrl+Enter'
])

const COMBO_RE =
  /^(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|F[1-9]|F1[0-2]|Num[0-9]|[A-Za-z]{3,11}|[^\sA-Za-z0-9+])$/
export const isCombo = (v: string): boolean => COMBO_RE.test(v) && !RESERVED_COMBOS.has(v)
const COMMAND_RE = /^(panel|tool):[A-Za-z0-9_-]{1,40}$/
export const isShortcutCommand = (id: string): boolean =>
  (SHORTCUT_COMMANDS as readonly string[]).includes(id) || COMMAND_RE.test(id)

// Only valid commands and combos; a combo given to two commands stays with the first one
export function sanitizeShortcuts(raw: unknown): ShortcutMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const out: ShortcutMap = {}
  for (const [id, v] of Object.entries(raw as Record<string, unknown>).slice(0, 300)) {
    if (!isShortcutCommand(id) || typeof v !== 'string') continue
    if (v === '' || isCombo(v)) out[id] = v
  }
  return out
}

// The combo of every command: the defaults with the person's changes on top ('' = none)
export function effectiveShortcuts(overrides: ShortcutMap): ShortcutMap {
  const all: ShortcutMap = { ...DEFAULT_SHORTCUTS, ...overrides }
  const taken = new Set<string>()
  // a changed command wins over a default that uses the same combo
  const order = [...Object.keys(overrides), ...Object.keys(all).filter((id) => !(id in overrides))]
  const out: ShortcutMap = {}
  for (const id of order) {
    const c = all[id]
    if (!c || taken.has(c)) continue
    taken.add(c)
    out[id] = c
  }
  return out
}

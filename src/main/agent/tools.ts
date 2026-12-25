import { invokeLocal } from '../rpc'
import { askWindow } from './bridge'
import { addLog, addProposal, isPaused } from './state'
import { newId } from '../../shared/newId'
import type { AgentScope } from '../../shared/agent'
import type { Candle, CandlesResponse, ProviderInfo, Timeframe } from '../../shared/types'
import type { IndicatorRunResponse } from '../../shared/indicators'
import type { PrefsResponse } from '../../shared/profiles'
import {
  MAX_ALERTS,
  pineTimeframeOf,
  sanitizeAlerts,
  sanitizeAlertLog,
  type AlertDef
} from '../../shared/alerts'
import type { QuotesResponse, WatchlistsState } from '../../shared/watchlists'
import {
  ASSET_CLASSES,
  FILTER_FIELDS,
  MEASURES,
  SCREENER_PATTERNS,
  type ScanResponse,
  type ScreenerFilter
} from '../../shared/screener'
import { isTimeframeName } from '../../shared/timeframes'
import { asRecord, errorText } from '../../shared/values'
import { getProvider } from '../providers'
import { EDITION } from '../../shared/edition'

// The one catalogue of what an AI agent can do in MyCharts. MCP (main/agent/mcp.ts), the in-app Agent panel
// (main/agent/chat.ts) and llms.txt (main/agent/llms.ts) are all made from it, so they never differ.
//
// Rules (docs/agents.md): no raw prefs:set (each tool builds its own change), no script ever runs unless it is
// already in the app (propose_script only stores a proposal the person accepts), and every change is logged.

export type JsonSchema = Record<string, unknown>

export interface ToolCtx {
  agent: string // name shown in the log
  scopes: ReadonlySet<AgentScope>
  chartId?: string // the token is limited to this chart
}

export interface ToolDef {
  name: string
  scope: AgentScope
  description: string
  input: JsonSchema // JSON Schema of the arguments (type: object)
  run: (args: Record<string, unknown>, ctx: ToolCtx) => Promise<unknown>
  summary?: (args: Record<string, unknown>, result: unknown) => string // line of the log (writes)
}

// ---------- Arguments ----------
const str = (a: Record<string, unknown>, k: string): string =>
  typeof a[k] === 'string' ? (a[k] as string).trim() : ''
const num = (a: Record<string, unknown>, k: string): number | undefined =>
  typeof a[k] === 'number' && Number.isFinite(a[k]) ? (a[k] as number) : undefined
const int = (
  a: Record<string, unknown>,
  k: string,
  def: number,
  min: number,
  max: number
): number => Math.max(min, Math.min(max, Math.round(num(a, k) ?? def)))
const need = (a: Record<string, unknown>, k: string): string => {
  const v = str(a, k)
  if (!v) throw new Error(`Missing argument: ${k}`)
  return v
}

// Inputs of a script: plain values only
function inputsOf(v: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, x] of Object.entries(asRecord(v)).slice(0, 100))
    if (typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)))
      out[k.slice(0, 100)] = x
    else if (typeof x === 'string') out[k.slice(0, 100)] = x.slice(0, 200)
  return out
}

// A source or a timeframe that does not exist is said at once: an alert on it would wait for ever
function sourceOf(id: string): string {
  if (!getProvider(id)) throw new Error(`Unknown source ${id} (see list_sources)`)
  return id
}
function timeframeOf(a: Record<string, unknown>): Timeframe | undefined {
  const tf = str(a, 'timeframe')
  if (!tf) return undefined
  if (!isTimeframeName(tf)) throw new Error(`Unknown timeframe ${tf}`)
  return tf
}

// "iex:AAPL" → { providerId, symbol }
function pairOf(s: string): { providerId: string; symbol: string } {
  const i = s.indexOf(':')
  if (i <= 0 || i === s.length - 1)
    throw new Error(`"${s}": write symbols as source:SYMBOL (iex:AAPL, binance:BTCUSDT)`)
  return {
    providerId: sourceOf(s.slice(0, i).trim()),
    symbol: s
      .slice(i + 1)
      .trim()
      .toUpperCase()
  }
}

// Chart arguments go to the window with the token's limit (`lock`), which it enforces
const chartArgs = (a: Record<string, unknown>, ctx: ToolCtx): Record<string, unknown> => ({
  ...a,
  ...(ctx.chartId !== undefined ? { lock: ctx.chartId } : {})
})

async function prefs(): Promise<Record<string, unknown>> {
  const res = (await invokeLocal('prefs:get')) as PrefsResponse
  if (!res.ok) throw new Error(res.error)
  return res.prefs
}
async function setPref(key: string, value: unknown): Promise<void> {
  const res = (await invokeLocal('prefs:set', { key, value })) as { ok: boolean; error?: string }
  if (!res.ok) throw new Error(res.error ?? 'Not saved')
}

// The source, symbol and timeframe asked for, or those of a chart of the window
async function seriesOf(
  a: Record<string, unknown>,
  ctx: ToolCtx
): Promise<{ providerId: string; symbol: string; timeframe: Timeframe }> {
  const source = str(a, 'source')
  const symbol = str(a, 'symbol')
  const timeframe = timeframeOf(a)
  if (source && symbol)
    return {
      providerId: sourceOf(source),
      symbol: symbol.toUpperCase(),
      timeframe: timeframe ?? '1d'
    }
  if (source || symbol)
    throw new Error('Give both source and symbol, or neither (the chart of the app is then read)')
  const cell = (await askWindow('chartOf', chartArgs(a, ctx))) as {
    providerId: string
    symbol: string
    timeframe: Timeframe
  }
  return { ...cell, ...(timeframe ? { timeframe } : {}) }
}

async function candlesOf(s: {
  providerId: string
  symbol: string
  timeframe: Timeframe
}): Promise<{ candles: Candle[]; info?: unknown }> {
  const res = (await invokeLocal('candles:get', s)) as CandlesResponse
  if (!res.ok) throw new Error(res.error)
  return { candles: res.candles, info: res.info }
}

const round = (v: number): number =>
  Math.abs(v) >= 1 ? Math.round(v * 1e4) / 1e4 : Number(v.toPrecision(6))
const iso = (sec: number): string => new Date(sec * 1000).toISOString().replace('.000Z', 'Z')

// ---------- Shared schema pieces ----------
const CHART = {
  type: 'integer',
  minimum: 0,
  description:
    'Index of the chart in the open tab (0 = first; see get_app_state). Default: the active chart.'
}
const SERIES = {
  source: { type: 'string', description: 'Data source id (list_sources), e.g. iex, binance' },
  symbol: { type: 'string', description: 'Symbol on that source, e.g. AAPL, BTCUSDT, ^GSPC' },
  timeframe: {
    type: 'string',
    description: '1m 5m 15m 30m 1h 2h 4h 6h 12h 1d 1w 1M (or custom like 3h, 2d). Default 1d.'
  },
  chart: CHART
}
const obj = (properties: Record<string, unknown>, required: string[] = []): JsonSchema => ({
  type: 'object',
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false
})

// ---------- The tools ----------
export const TOOLS: ToolDef[] = [
  // ----- read -----
  {
    name: 'get_app_state',
    scope: 'read',
    description:
      'What MyCharts shows now: the tabs, the grid of the open tab and, for each chart, its source, symbol, timeframe, chart type and indicators. Call this first.',
    input: obj({}),
    run: async (_a, ctx) => {
      const state = (await askWindow('state', chartArgs({}, ctx))) as Record<string, unknown>
      return { ...state, limitedToChart: ctx.chartId !== undefined, scopes: [...ctx.scopes] }
    }
  },
  {
    name: 'list_sources',
    scope: 'read',
    description:
      'Data sources of the app (free sources; some need an API key) and the timeframes each serves.',
    input: obj({}),
    run: async () =>
      ((await invokeLocal('providers:list')) as ProviderInfo[]).map((p) => ({
        id: p.id,
        name: p.name,
        available: p.available !== false,
        timeframes: p.timeframes
      }))
  },
  {
    name: 'search_symbols',
    scope: 'read',
    description: 'Finds symbols on a source by ticker or name.',
    input: obj(
      {
        query: { type: 'string' },
        source: { type: 'string', description: `Source id, default ${EDITION.start.providerId}` }
      },
      ['query']
    ),
    run: async (a) => {
      const res = (await invokeLocal('symbols:search', {
        providerId: str(a, 'source') || EDITION.start.providerId,
        query: need(a, 'query')
      })) as { ok: boolean; results?: unknown[]; error?: string }
      if (!res.ok) throw new Error(res.error)
      return (res.results ?? []).slice(0, 25)
    }
  },
  {
    name: 'get_candles',
    scope: 'read',
    description:
      'OHLCV candles (oldest first, time in seconds UTC) of a symbol, or of a chart of the app when source/symbol are left out. Free sources: Equities stocks are delayed ~15 min.',
    input: obj({
      ...SERIES,
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 1500,
        description: 'Last N candles, default 200'
      }
    }),
    run: async (a, ctx) => {
      const s = await seriesOf(a, ctx)
      const { candles, info } = await candlesOf(s)
      const last = candles.slice(-int(a, 'limit', 200, 1, 1500))
      return {
        ...s,
        info,
        count: last.length,
        from: last[0] ? iso(last[0].time) : null,
        to: last.length ? iso(last[last.length - 1].time) : null,
        columns: ['time', 'open', 'high', 'low', 'close', 'volume'],
        rows: last.map((c) => [c.time, c.open, c.high, c.low, c.close, c.volume])
      }
    }
  },
  {
    name: 'get_quotes',
    scope: 'read',
    description:
      'Last price and day change of up to 50 symbols, written source:SYMBOL (iex:AAPL, binance:BTCUSDT).',
    input: obj({ symbols: { type: 'array', items: { type: 'string' }, maxItems: 50 } }, [
      'symbols'
    ]),
    run: async (a) => {
      const items = (Array.isArray(a.symbols) ? a.symbols : [])
        .filter((s): s is string => typeof s === 'string')
        .slice(0, 50)
        .map(pairOf)
      if (!items.length) throw new Error('symbols: at least one source:SYMBOL')
      const res = (await invokeLocal('quotes:get', { items })) as QuotesResponse
      if (!res.ok) throw new Error(res.error)
      return res.quotes
    }
  },
  {
    name: 'list_scripts',
    scope: 'read',
    description:
      'Indicator scripts of the app (included library and personal scripts): id, name, category. Use the id or the name with add_indicator / run_indicator.',
    input: obj({ query: { type: 'string', description: 'Part of a name, case ignored' } }),
    run: async (a) => askWindow('listScripts', { query: str(a, 'query') })
  },
  {
    name: 'get_script_code',
    scope: 'read',
    description:
      'Source code (Pine Script v5/v6, or JavaScript / TypeScript in the PineTS syntax) of a script.',
    input: obj({ script: { type: 'string', description: 'Script id or name' } }, ['script']),
    run: async (a) => askWindow('scriptCode', { script: need(a, 'script') })
  },
  {
    name: 'run_indicator',
    scope: 'read',
    description:
      'Runs a script of the app on a symbol (or on a chart) and returns the last values of each of its lines. `script` may also be the uid of an indicator on the chart (its inputs are used). Only scripts already in the app run.',
    input: obj(
      {
        script: { type: 'string', description: 'Script id, name, or indicator uid' },
        inputs: { type: 'object', description: 'Inputs by their title, e.g. {"Length": 21}' },
        last: {
          type: 'integer',
          minimum: 1,
          maximum: 500,
          description: 'Values per line, default 20'
        },
        ...SERIES
      },
      ['script']
    ),
    run: async (a, ctx) => {
      const s = await seriesOf(a, ctx)
      const script = (await askWindow(
        'scriptCode',
        chartArgs({ script: need(a, 'script'), chart: a.chart }, ctx)
      )) as { name: string; code: string; inputs?: Record<string, unknown>; native?: string }
      if (script.native)
        throw new Error(`${script.name} is drawn by the app itself: it has no values to read`)
      const { candles } = await candlesOf(s)
      const res = (await invokeLocal('indicators:run', {
        code: script.code,
        inputs: { ...inputsOf(script.inputs), ...inputsOf(a.inputs) },
        timeframe: pineTimeframeOf(s.timeframe),
        candles,
        feed: { providerId: s.providerId, symbol: s.symbol }
      })) as IndicatorRunResponse
      if (!res.ok) throw new Error(res.error)
      const n = int(a, 'last', 20, 1, 500)
      return {
        script: script.name,
        ...s,
        overlay: res.overlay,
        warnings: res.warnings,
        lines: res.plots
          .filter((p) => p.style !== 'level')
          .map((p) => ({
            title: p.title,
            values: p.points
              .filter((pt) => pt.value !== null)
              .slice(-n)
              .map((pt) => [pt.time, round(pt.value as number)])
          })),
        levels: res.plots
          .filter((p) => p.style === 'level')
          .map((p) => ({
            title: p.title,
            value: p.points.find((pt) => pt.value !== null)?.value ?? null
          }))
      }
    }
  },
  {
    name: 'get_drawings',
    scope: 'read',
    description:
      'Drawings of a chart (lines, levels, shapes, Fibonacci…): id, kind, points (time seconds UTC, price), text.',
    input: obj({ chart: CHART }),
    run: async (a, ctx) => askWindow('listDrawings', chartArgs(a, ctx))
  },
  {
    name: 'get_watchlists',
    scope: 'read',
    description: 'Watchlists of the profile and their symbols (source:SYMBOL).',
    input: obj({}),
    run: async () => {
      const w = (await prefs()).watchlists as WatchlistsState | undefined
      return (w?.lists ?? []).map((l) => ({
        id: l.id,
        name: l.name,
        active: l.id === w?.activeId,
        symbols: l.items
          .filter((i): i is { providerId: string; symbol: string } => 'symbol' in i)
          .map((i) => `${i.providerId}:${i.symbol}`)
      }))
    }
  },
  {
    name: 'get_alerts',
    scope: 'read',
    description: 'Alerts of the profile and the last ones that fired.',
    input: obj({}),
    run: async () => {
      const p = await prefs()
      return {
        alerts: sanitizeAlerts(p.alerts).map((x) => ({
          id: x.id,
          name: x.name,
          symbol: `${x.providerId}:${x.symbol}`,
          timeframe: x.timeframe,
          enabled: x.enabled,
          condition:
            x.condition.kind === 'pine' || x.condition.kind === 'plot'
              ? { kind: x.condition.kind, script: x.condition.script.name }
              : x.condition
        })),
        fired: sanitizeAlertLog(p.alertLog)
          .slice(0, 20)
          .map((e) => ({ time: new Date(e.time).toISOString(), name: e.name, message: e.message }))
      }
    }
  },
  {
    name: 'screener_scan',
    scope: 'read',
    description:
      'Scans a market with filters (all must match) and returns the matching symbols. quote: last/changePct/volume/volumePct30/marketCap/avgVolume > or < a value. measure: rsi, pctFromSma, pctFromEma, macd, macdSignal, macdHist, stoch, atrPct, volRatio, chg with a length, op > < crossUp crossDown. pattern: any hs invHs doubleTop doubleBottom triangle within lookback bars. Can take a minute.',
    input: obj(
      {
        assetClass: { type: 'string', enum: ASSET_CLASSES },
        filters: {
          type: 'array',
          maxItems: 6,
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['quote', 'measure', 'pattern'] },
              field: { type: 'string', enum: FILTER_FIELDS },
              measure: { type: 'string', enum: MEASURES },
              pattern: { type: 'string', enum: SCREENER_PATTERNS },
              length: { type: 'integer' },
              lookback: { type: 'integer' },
              op: { type: 'string', enum: ['>', '<', 'crossUp', 'crossDown'] },
              value: { type: 'number' }
            },
            required: ['kind']
          }
        },
        timeframe: {
          type: 'string',
          description: 'Candles of the measure / pattern filters, default 1d'
        },
        limit: { type: 'integer', minimum: 1, maximum: 100 }
      },
      ['assetClass', 'filters']
    ),
    run: async (a) => {
      const assetClass = need(a, 'assetClass')
      if (!(ASSET_CLASSES as string[]).includes(assetClass)) throw new Error('Unknown assetClass')
      const filters: ScreenerFilter[] = (Array.isArray(a.filters) ? a.filters : [])
        .slice(0, 6)
        .map((raw) => {
          const f = asRecord(raw)
          const op = str(f, 'op')
          const value = num(f, 'value') ?? 0
          if (f.kind === 'quote') {
            const field = str(f, 'field')
            if (!(FILTER_FIELDS as string[]).includes(field))
              throw new Error(`Unknown field ${field}`)
            return { kind: 'quote', field, op: op === '<' ? '<' : '>', value } as ScreenerFilter
          }
          if (f.kind === 'measure') {
            const measure = str(f, 'measure')
            if (!(MEASURES as string[]).includes(measure))
              throw new Error(`Unknown measure ${measure}`)
            return {
              kind: 'measure',
              measure,
              length: int(f, 'length', 14, 1, 500),
              op: ['>', '<', 'crossUp', 'crossDown'].includes(op) ? op : '>',
              value
            } as ScreenerFilter
          }
          if (f.kind === 'pattern') {
            const pattern = str(f, 'pattern') || 'any'
            if (!(SCREENER_PATTERNS as string[]).includes(pattern))
              throw new Error(`Unknown pattern ${pattern}`)
            return {
              kind: 'pattern',
              pattern,
              lookback: int(f, 'lookback', 60, 10, 500)
            } as ScreenerFilter
          }
          throw new Error('Filter kind: quote, measure or pattern')
        })
      const res = (await invokeLocal('screener:scan', {
        assetClass,
        filters,
        timeframe: timeframeOf(a) ?? '1d',
        limit: int(a, 'limit', 30, 1, 100)
      })) as ScanResponse
      if (!res.ok) throw new Error(res.error)
      return {
        scanned: res.scanned,
        universe: res.universe,
        truncated: res.truncated,
        rows: res.rows.map((r) => ({
          symbol: `${r.providerId}:${r.symbol}`,
          name: r.name,
          last: r.last,
          changePct: r.changePct,
          volume: r.volume,
          ...(r.metrics ? { metrics: r.metrics } : {}),
          ...(r.pattern ? { pattern: r.pattern } : {})
        }))
      }
    }
  },

  // ----- chart -----
  {
    name: 'set_chart',
    scope: 'chart',
    description:
      'Changes the symbol, timeframe and/or chart type of a chart (as if the person did it).',
    input: obj({
      ...SERIES,
      chartType: {
        type: 'string',
        description:
          'candles, bars, line, area, heikinAshi, hollow, baseline… (as in the chart type menu)'
      }
    }),
    run: async (a, ctx) => askWindow('setChart', chartArgs(a, ctx)),
    summary: (a) =>
      [
        str(a, 'source') && str(a, 'symbol') ? `${str(a, 'source')}:${str(a, 'symbol')}` : '',
        str(a, 'timeframe'),
        str(a, 'chartType')
      ]
        .filter(Boolean)
        .join(' ') + (a.chart !== undefined ? ` (chart ${String(a.chart)})` : '')
  },
  {
    name: 'focus_chart',
    scope: 'chart',
    description: 'Makes a chart of the grid the active one.',
    input: obj({ chart: CHART }, ['chart']),
    run: async (a, ctx) => askWindow('focusChart', chartArgs(a, ctx)),
    summary: (a) => `chart ${String(a.chart)}`
  },
  {
    name: 'set_grid',
    scope: 'chart',
    description:
      'Shape of the chart grid of the open tab: columns × rows (1 to 4 each, 16 charts at most).',
    input: obj(
      {
        cols: { type: 'integer', minimum: 1, maximum: 4 },
        rows: { type: 'integer', minimum: 1, maximum: 4 }
      },
      ['cols', 'rows']
    ),
    run: async (a, ctx) => {
      if (ctx.chartId !== undefined) throw new Error('This agent is limited to one chart')
      return askWindow('setGrid', a)
    },
    summary: (a) => `${String(a.cols)}×${String(a.rows)}`
  },
  {
    name: 'select_tab',
    scope: 'chart',
    description: 'Opens another chart tab (index from get_app_state).',
    input: obj({ tab: { type: 'integer', minimum: 0 } }, ['tab']),
    run: async (a, ctx) => {
      if (ctx.chartId !== undefined) throw new Error('This agent is limited to one chart')
      return askWindow('selectTab', a)
    },
    summary: (a) => `tab ${String(a.tab)}`
  },
  {
    name: 'add_indicator',
    scope: 'chart',
    description:
      'Adds an indicator script of the app to a chart (id or name from list_scripts), with optional inputs. Returns its uid.',
    input: obj(
      {
        script: { type: 'string' },
        inputs: { type: 'object', description: 'Inputs by their title' },
        chart: CHART
      },
      ['script']
    ),
    run: async (a, ctx) =>
      askWindow('addIndicator', chartArgs({ ...a, inputs: inputsOf(a.inputs) }, ctx)),
    summary: (a) => str(a, 'script')
  },
  {
    name: 'remove_indicator',
    scope: 'chart',
    description: 'Takes an indicator off a chart (uid from get_app_state).',
    input: obj({ uid: { type: 'string' }, chart: CHART }, ['uid']),
    run: async (a, ctx) => askWindow('removeIndicator', chartArgs(a, ctx)),
    summary: (a) => str(a, 'uid')
  },
  {
    name: 'set_indicator_inputs',
    scope: 'chart',
    description:
      'Changes the inputs of an indicator on a chart (by input title). Inputs not given keep their value.',
    input: obj({ uid: { type: 'string' }, inputs: { type: 'object' }, chart: CHART }, [
      'uid',
      'inputs'
    ]),
    run: async (a, ctx) =>
      askWindow('setInputs', chartArgs({ ...a, inputs: inputsOf(a.inputs) }, ctx)),
    summary: (a) => `${str(a, 'uid')} ${JSON.stringify(inputsOf(a.inputs)).slice(0, 120)}`
  },
  {
    name: 'add_drawing',
    scope: 'chart',
    description:
      'Draws on a chart. Points are {time: seconds UTC, price}. Kinds and their points: hline (1: a price level), hray (1), vline (1: a time), trend (2), ray (2), extLine (2), rect (2 corners), fib (2: from, to), priceRange (2), dateRange (2), channel (3), long / short (3: entry, stop, target), text (1, with text), note (1, with text), arrowUp / arrowDown (1). Returns the drawing id.',
    input: obj(
      {
        kind: { type: 'string' },
        points: {
          type: 'array',
          minItems: 1,
          maxItems: 10,
          items: obj({ time: { type: 'number' }, price: { type: 'number' } }, ['time', 'price'])
        },
        color: { type: 'string', description: '#rrggbb' },
        text: {
          type: 'string',
          description: 'Text of a text / note drawing, or label shown with a line or shape'
        },
        lineStyle: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
        chart: CHART
      },
      ['kind', 'points']
    ),
    run: async (a, ctx) => askWindow('addDrawing', chartArgs(a, ctx)),
    summary: (a) => {
      const pts = Array.isArray(a.points) ? a.points.map(asRecord) : []
      return `${str(a, 'kind')} ${pts.map((p) => String(p.price)).join(' / ')}${str(a, 'text') ? ` "${str(a, 'text').slice(0, 40)}"` : ''}`
    }
  },
  {
    name: 'remove_drawings',
    scope: 'chart',
    description: 'Erases drawings of a chart by id (get_drawings). Locked drawings stay.',
    input: obj({ ids: { type: 'array', items: { type: 'string' }, maxItems: 200 }, chart: CHART }, [
      'ids'
    ]),
    run: async (a, ctx) => askWindow('removeDrawings', chartArgs(a, ctx)),
    summary: (a) => `${Array.isArray(a.ids) ? a.ids.length : 0} drawing(s)`
  },

  // ----- write -----
  {
    name: 'add_to_watchlist',
    scope: 'write',
    description:
      'Adds symbols (source:SYMBOL) to a watchlist, by name (made if missing) or the active one.',
    input: obj(
      {
        symbols: { type: 'array', items: { type: 'string' }, maxItems: 50 },
        list: { type: 'string', description: 'Watchlist name; default: the active list' }
      },
      ['symbols']
    ),
    run: async (a) => {
      const items = (Array.isArray(a.symbols) ? a.symbols : [])
        .filter((s): s is string => typeof s === 'string')
        .slice(0, 50)
        .map(pairOf)
      if (!items.length) throw new Error('symbols: at least one source:SYMBOL')
      const cur = ((await prefs()).watchlists as WatchlistsState | undefined) ?? {
        lists: [],
        activeId: ''
      }
      const name = str(a, 'list')
      let lists = cur.lists.slice()
      let target =
        (name && lists.find((l) => l.name.toLowerCase() === name.toLowerCase())) ||
        (!name && lists.find((l) => l.id === cur.activeId)) ||
        null
      if (!target) {
        if (lists.length >= 50) throw new Error('Too many watchlists')
        target = { id: newId(), name: name || 'Agent', items: [] }
        lists = [...lists, target]
      }
      const have = new Set(
        target.items
          .filter((i) => 'symbol' in i)
          .map(
            (i) => `${(i as { providerId: string }).providerId}|${(i as { symbol: string }).symbol}`
          )
      )
      const added = items.filter((i) => !have.has(`${i.providerId}|${i.symbol}`))
      const next = { ...target, items: [...target.items, ...added].slice(0, 1000) }
      lists = lists.map((l) => (l.id === next.id ? next : l))
      await setPref('watchlists', { ...cur, lists, activeId: cur.activeId || next.id })
      return { list: next.name, added: added.map((i) => `${i.providerId}:${i.symbol}`) }
    },
    summary: (a, r) =>
      `${asRecord(r).list ?? ''}: ${(Array.isArray(a.symbols) ? a.symbols : []).join(', ')}`
  },
  {
    name: 'create_alert',
    scope: 'write',
    description:
      'Creates a price alert: fires when the price crosses the level (cross, up, down) or is above / below it. Checked by the app even when its window is hidden.',
    input: obj(
      {
        symbol: { type: 'string', description: 'source:SYMBOL' },
        price: { type: 'number' },
        direction: { type: 'string', enum: ['cross', 'up', 'down', 'above', 'below'] },
        name: { type: 'string' },
        once: { type: 'boolean', description: 'Turns itself off after firing (default true)' }
      },
      ['symbol', 'price']
    ),
    run: async (a) => {
      const { providerId, symbol } = pairOf(need(a, 'symbol'))
      const level = num(a, 'price')
      if (level === undefined) throw new Error('price: a number')
      const d = str(a, 'direction')
      const dir = d === 'up' || d === 'down' || d === 'above' || d === 'below' ? d : 'cross'
      const list = sanitizeAlerts((await prefs()).alerts)
      if (list.length >= MAX_ALERTS) throw new Error(`At most ${MAX_ALERTS} alerts`)
      const alert: AlertDef = {
        id: newId(),
        name: str(a, 'name').slice(0, 80) || `${symbol} ${dir} ${level}`,
        providerId,
        symbol,
        timeframe: '1d',
        condition: { kind: 'price', level, dir },
        enabled: true,
        once: a.once !== false,
        sound: true,
        createdAt: Date.now()
      }
      await setPref('alerts', [...list, alert])
      return { id: alert.id, name: alert.name }
    },
    summary: (a) => `${str(a, 'symbol')} ${str(a, 'direction') || 'cross'} ${String(a.price)}`
  },
  {
    name: 'delete_alert',
    scope: 'write',
    description: 'Deletes an alert by id (get_alerts).',
    input: obj({ id: { type: 'string' } }, ['id']),
    run: async (a) => {
      const id = need(a, 'id')
      const list = sanitizeAlerts((await prefs()).alerts)
      const gone = list.find((x) => x.id === id)
      if (!gone) throw new Error('No alert with this id')
      await setPref(
        'alerts',
        list.filter((x) => x.id !== id)
      )
      return { deleted: gone.name }
    },
    summary: (_a, r) => String(asRecord(r).deleted ?? '')
  },

  // ----- script -----
  {
    name: 'propose_script',
    scope: 'script',
    description:
      'Proposes an indicator script (Pine Script v5/v6, JavaScript starting with the line //@PineTS, or TypeScript starting with the line //@TypeScript: types only, no enum or import). Nothing runs: the person reviews it in the Agent panel and accepts it (saved as a personal script) or rejects it. Give `replaces` (a script id) to propose a change to an existing script.',
    input: obj(
      {
        name: { type: 'string' },
        code: { type: 'string' },
        note: { type: 'string', description: 'What it does and why, shown to the person' },
        replaces: { type: 'string', description: 'Id of the script it changes (optional)' }
      },
      ['name', 'code']
    ),
    run: async (a, ctx) => {
      const p = addProposal({
        name: need(a, 'name'),
        source: need(a, 'code'),
        ...(str(a, 'note') ? { note: str(a, 'note') } : {}),
        ...(str(a, 'replaces') ? { replaces: str(a, 'replaces') } : {}),
        agent: ctx.agent
      })
      return { proposal: p.id, status: 'Waiting for the person to accept it in the Agent panel' }
    },
    summary: (a) => str(a, 'name')
  }
]

export const toolsFor = (scopes: ReadonlySet<AgentScope>): ToolDef[] =>
  TOOLS.filter((t) => scopes.has(t.scope))

// Runs one tool for an agent: scope check, the "stop all agents" switch, log of the writes
export async function runTool(name: string, args: unknown, ctx: ToolCtx): Promise<unknown> {
  const tool = TOOLS.find((t) => t.name === name)
  if (!tool) throw new Error(`Unknown tool ${name}`)
  const a = asRecord(args)
  const refuse = (why: string): never => {
    addLog({ agent: ctx.agent, tool: name, summary: why, ok: false })
    throw new Error(why)
  }
  if (isPaused()) refuse('Agents are stopped in MyCharts')
  if (!ctx.scopes.has(tool.scope)) refuse(`This agent has no "${tool.scope}" permission`)
  try {
    const result = await tool.run(a, ctx)
    if (tool.scope !== 'read')
      addLog({ agent: ctx.agent, tool: name, summary: tool.summary?.(a, result) ?? '', ok: true })
    return result
  } catch (e) {
    const msg = errorText(e)
    if (tool.scope !== 'read') addLog({ agent: ctx.agent, tool: name, summary: msg, ok: false })
    throw e
  }
}

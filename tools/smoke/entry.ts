const now = Math.floor(Date.now() / 1000 / 3600) * 3600
const candles = Array.from({ length: 300 }, (_, i) => {
  const c = 100 + Math.sin(i / 10) * 10 + i * 0.05
  return {
    time: now - (300 - i) * 3600,
    open: c,
    high: c + 1,
    low: c - 1,
    close: c + 0.3,
    volume: 1000 + i
  }
})
const providers = [
  {
    id: 'binance',
    name: 'Binance',
    timeframes: ['1m', '5m', '15m', '1h', '4h', '1d', '1w', '1M'],
    available: true
  },
  {
    id: 'equities',
    name: 'Equities',
    timeframes: ['1m', '5m', '15m', '1h', '1d', '1w', '1M'],
    available: true
  },
  { id: 'cryptocap', name: 'Market caps', timeframes: ['1d'], available: true }
]
const serverStatus = {
  settings: { enabled: false, port: 8765, bind: 'lan', remoteScripts: true, tunnel: 'none' },
  running: false,
  addresses: [],
  clientCount: 0,
  requests: 0,
  tailscale: { installed: false },
  cloudflare: { installed: true, path: 'x' }
}
const known: Record<string, (...a: any[]) => any> = {
  listProviders: async () => providers,
  getCandles: async () => ({ ok: true, candles, hasMore: false }),
  runIndicator: async () => ({
    ok: true,
    overlay: false,
    warnings: [],
    fills: [],
    backgrounds: [],
    shapes: [],
    labels: [],
    lines: [],
    boxes: [],
    plots: [
      {
        title: 'RSI',
        color: '#f0a020',
        lineWidth: 1,
        style: 'line',
        points: candles.map((c, i) => ({ time: c.time, value: 50 + Math.sin(i / 7) * 20 }))
      }
    ]
  }),
  chartEvents: async () => ({
    ok: true,
    fetchedAt: Date.now(),
    events: [
      {
        time: candles[250].time,
        kind: 'earnings',
        text: 'Earnings',
        epsActual: 1.65,
        epsEstimate: 1.5
      },
      {
        time: candles[200].time,
        kind: 'earnings',
        text: 'Earnings',
        epsActual: 1.2,
        epsEstimate: 1.4
      },
      { time: candles[150].time, kind: 'dividend', text: 'Dividend', amount: 0.26 },
      { time: candles[100].time, kind: 'split', text: 'Split', ratio: '4:1' }
    ]
  }),
  optionChain: async () => ({
    ok: true,
    chain: { expiration: now, expirations: [now], calls: [], puts: [], underlyingPrice: 100 }
  })
}
function make(path: string[]): any {
  return new Proxy(function () {}, {
    get: (_t, k: string) => (k === 'then' ? undefined : make([...path, k])),
    apply: (_t, _this, args) => {
      const name = path[path.length - 1]
      const full = path.join('.')
      if (known[name]) return known[name](...args)
      if (full === 'server.status' || full === 'server.set' || full === 'server.detect')
        return Promise.resolve(serverStatus)
      if (full === 'server.token' || full === 'server.newToken')
        return Promise.resolve('ab'.repeat(32))
      if (/^on[A-Z]/.test(name)) return () => undefined
      if (full === 'prefs.get')
        return Promise.resolve({
          ok: true,
          prefs: { indicatorsActive: [{ uid: 'u1', scriptId: 'builtin:atr', visible: true }] }
        })
      if (full === 'profiles.list')
        return Promise.resolve({
          ok: true,
          state: {
            profiles: [{ id: '00000000-0000-4000-8000-000000000000', name: 'Main' }],
            activeId: '00000000-0000-4000-8000-000000000000'
          }
        })
      if (full === 'onchain.series')
        return Promise.resolve({
          ok: true,
          metric: args[0],
          points: Array.from({ length: 200 }, (_, i) => ({
            t: now - (200 - i) * 86400,
            v: 1 + i / 100
          })),
          fetchedAt: Date.now(),
          stale: false,
          due: args[2] === true
        })
      if (full === 'onchain.market')
        return Promise.resolve({
          asOf: Date.now(),
          errors: [],
          marketCap: 2.1e12,
          btcDominance: 56.1,
          fearGreed: 22,
          fearGreedLabel: 'Extreme Fear',
          fearGreedHistory: { yesterday: 25, week: 30, month: 48 },
          top: []
        })
      if (full === 'onchain.snapshot')
        return Promise.resolve({
          asOf: Date.now(),
          errors: [],
          hashrate: 930,
          difficulty: 1.3e14,
          priceUsd: 59600,
          subsidy: 3.125,
          feePerBlock: 0.03,
          minerRevenueUsd: 27e6,
          hashpriceUsd: 29.1,
          feeSharePct: 1.1,
          productionCost: 48000,
          blockHeight: 925000,
          supplyMined: 19.95e6,
          halvingInDays: 500,
          halvingDate: Date.now() + 500 * 864e5,
          topPools: [
            { name: 'Foundry USA', share: 29.5 },
            { name: 'AntPool', share: 17.2 }
          ]
        })
      if (full === 'caps.status')
        return Promise.resolve({
          building: false,
          refreshing: false,
          filling: { done: 12, total: 80 },
          members: 280,
          builtAt: Date.now()
        })
      if (full === 'caps.check')
        return Promise.resolve({
          ok: true,
          ours: { total: 2.03e12, btcD: 58.6, ethD: 9.9, stableD: 12.8, members: 291 },
          coins: { total: 2.14e12, btcD: 56.1, ethD: 9.5, coins: 21100 },
          missing: [{ symbol: 'STETH', name: 'Lido Staked Ether', marketCap: 2.1e10 }]
        })
      if (full === 'onchain.etf')
        return Promise.resolve({
          ok: true,
          days: Array.from({ length: 60 }, (_, i) => ({
            date: new Date(now * 1000 - (60 - i) * 864e5).toISOString().slice(0, 10),
            flow: Math.sin(i / 4) * 4e8 + (i % 7) * 3e7
          })),
          cumulative: 5.71e10,
          netAssets: 1.12e11,
          attribution: 'ETF flow data: TFTC (tftc.io), CC BY 4.0'
        })
      if (full === 'onchain.altSeason')
        return Promise.resolve({
          ok: true,
          index: 31,
          beat: 15,
          count: 48,
          history: { yesterday: 29, week: 27, month: 40 },
          best: [
            { symbol: 'HYPE', vsBtc: 42 },
            { symbol: 'XMR', vsBtc: 18 }
          ]
        })
      if (full === 'sourcesHealth')
        return Promise.resolve([
          {
            host: 'bitcoin-data.com',
            lastOk: 0,
            lastError: Date.now(),
            error: 'HTTP 404',
            status: 404,
            failures: 4
          }
        ])
      if (full.startsWith('onchain.')) return Promise.resolve({ asOf: Date.now(), errors: [] })
      return Promise.resolve({
        ok: true,
        results: [],
        quotes: [],
        rows: [],
        items: [],
        events: [],
        prefs: {}
      })
    }
  })
}
;(window as any).api = make([])
await import('../../src/renderer/src/main')

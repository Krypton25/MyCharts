// Attacks the local server of a TEST instance (docs/server.md, « Checking it ») and says what got through. Exit code 1
// when something did. Only on this computer: another address is refused.
//
//   node tools/server-check.mjs <port> <server token> [agent token] [revoked agent token]
import { readFileSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import { gzipSync } from 'node:zlib'

const [port, token, agent, revoked] = process.argv.slice(2)
if (!Number(port) || !token) {
  console.error(
    'node tools/server-check.mjs <port> <server token> [agent token] [revoked agent token]'
  )
  process.exit(2)
}

// Each check comes from its own made-up address (the header cloudflared adds), so that the limit of bad tokens of one
// does not answer for the next
let guest = 0
const newGuest = () => `198.51.100.${++guest}`

function ask(path, { method = 'GET', headers = {}, body, from = newGuest() } = {}) {
  return new Promise((done) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        agent: false, // a connection the server cut is not used again
        headers: { 'cf-connecting-ip': from, ...headers }
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => {
          chunks.push(c)
          if (/event-stream/.test(res.headers['content-type'] ?? '')) res.destroy()
        })
        const end = () =>
          done({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString()
          })
        res.on('end', end)
        res.on('close', end)
      }
    )
    req.on('error', (e) => done({ status: 0, headers: {}, text: e.code ?? e.message }))
    if (body) req.write(body)
    req.end()
  })
}
// A request line exactly as given: http.request refuses some of them
const raw = (line, host = `127.0.0.1:${port}`) =>
  new Promise((done) => {
    const s = net.connect(Number(port), '127.0.0.1', () =>
      s.write(
        `${line}\r\nHost: ${host}\r\ncf-connecting-ip: ${newGuest()}\r\nConnection: close\r\n\r\n`
      )
    )
    let out = ''
    s.on('data', (d) => (out += d.toString('latin1')))
    s.on('close', () =>
      done({ status: Number(/^HTTP\/1\.1 (\d+)/.exec(out)?.[1] ?? 0), text: out })
    )
    s.on('error', () => done({ status: 0, text: out }))
  })

const bearer = (t) => ({ Authorization: `Bearer ${t}` })
const rpc = (channel, args = [], headers = {}) =>
  ask('/api/rpc', {
    method: 'POST',
    headers: { ...bearer(token), 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ channel, args })
  })
const mcp = (key, method, params = {}, headers = {}) =>
  ask('/mcp', {
    method: 'POST',
    headers: {
      ...(key ? bearer(key) : {}),
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  })

let failed = 0
const check = (name, ok, seen = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok ' : 'BAD'} ${name}${ok ? '' : `  <- ${String(seen).slice(0, 200)}`}`)
}

// ---------- Tokens ----------
const ROUTES = [
  '/api/providers',
  '/api/search?provider=iex&q=a',
  '/api/candles?provider=binance&symbol=BTCUSDT&timeframe=1h',
  '/api/quotes?symbols=binance:BTCUSDT',
  '/api/watchlists',
  '/api/drawings?provider=binance&symbol=BTCUSDT',
  '/api/alerts',
  '/api/layout',
  '/api/indicators',
  '/api/profile',
  '/api/events',
  '/api/later?id=x',
  '/api/unknown'
]
const wrong = 'f'.repeat(64)
for (const path of ROUTES) {
  const seen = await Promise.all([
    ask(path),
    ask(path, { headers: bearer(wrong) }),
    ask(path, { headers: bearer('') }),
    ask(path, { headers: { Authorization: token } }),
    ask(path, { headers: bearer(token.slice(0, -1)) }),
    ask(path, { headers: bearer(token.toUpperCase() + ' ') }),
    ...[agent, revoked].filter(Boolean).map((t) => ask(path, { headers: bearer(t) }))
  ])
  check(
    `401 without the token: ${path}`,
    seen.every((r) => r.status === 401),
    seen.map((r) => r.status)
  )
}
for (const headers of [{}, bearer(wrong), bearer(agent ?? wrong)]) {
  const r = await ask('/api/rpc', {
    method: 'POST',
    headers,
    body: '{"channel":"prefs:get","args":[]}'
  })
  check('401 without the token: POST /api/rpc', r.status === 401, r.status)
}
check(
  'the token opens /api/profile',
  (await ask('/api/profile', { headers: bearer(token) })).status === 200
)
check(
  'the token in an address of the API opens nothing',
  (await ask(`/api/profile?token=${token}`)).status === 401
)

const guesser = newGuest()
const tries = []
for (let i = 0; i < 12; i++)
  tries.push((await ask('/api/profile', { headers: bearer(wrong), from: guesser })).status)
check(
  '429 from the 11th wrong token',
  tries.slice(0, 10).every((s) => s === 401) && tries[10] === 429,
  tries
)

const good = await ask('/api/profile', { headers: bearer(token), from: guesser })
check('the right token still gets in from there', good.status === 200, good.status)
const flood = await Promise.all(
  Array.from({ length: 200 }, () => ask('/api/health', { from: guesser }))
)
check(
  '429 over 60 requests a second',
  flood.some((r) => r.status === 429),
  'none refused'
)

// ---------- Other web sites ----------
const EVIL = { Origin: 'https://evil.example' }
const open = (r) => r.headers['access-control-allow-origin'] !== undefined
for (const path of ['/api/health', '/llms.txt', '/', '/api/profile']) {
  const r = await ask(path, { headers: { ...EVIL, ...bearer(token) } })
  check(`another site cannot read ${path}`, !open(r), r.headers['access-control-allow-origin'])
}
const pre = await ask('/api/rpc', {
  method: 'OPTIONS',
  headers: { ...EVIL, 'Access-Control-Request-Method': 'POST' }
})
check('no preflight for another site', !open(pre), JSON.stringify(pre.headers))
for (const headers of [EVIL, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
  const r = await rpc('profiles:list', [], headers)
  check(`403 for a call of another site (${JSON.stringify(headers)})`, r.status === 403, r.status)
}
const victim = newGuest()
for (let i = 0; i < 12; i++)
  await ask('/api/profile?token=bad', { from: victim, headers: { 'Sec-Fetch-Site': 'cross-site' } })
check(
  'another site cannot lock a device out with wrong tokens',
  (await ask('/api/profile', { from: victim, headers: bearer(token) })).status === 200
)
const same = await rpc('profiles:list', [], { Origin: `http://127.0.0.1:${port}` })
check('the web client itself still gets in', same.status === 200, same.status)

// ---------- Files ----------
const page = await ask('/')
const asset = /assets\/[\w-]+\.js/.exec(page.text)?.[0] ?? 'assets/none.js'
check('the page and its files are served', (await ask(`/${asset}`)).status === 200, asset)
const cased = await ask(`/${asset.replace('assets/', 'Assets/')}`)
check('one name per file (memory kept for each name)', cased.status === 404, cased.status)
check('the page cannot be shown in a frame', page.headers['x-frame-options'] === 'DENY')
const LEAK = /\[fonts\]|"dependencies"|root:x:|for 16-bit|PRIVATE KEY|"token"/
for (const line of [
  'GET /../../package.json HTTP/1.1',
  'GET /..%2f..%2fpackage.json HTTP/1.1',
  'GET /..%5c..%5cpackage.json HTTP/1.1',
  'GET /assets/..%2f..%2f..%2fpackage.json HTTP/1.1',
  'GET /%2e%2e/%2e%2e/package.json HTTP/1.1',
  'GET /C:/Windows/win.ini HTTP/1.1',
  'GET /C:%5cWindows%5cwin.ini HTTP/1.1',
  'GET //C:/Windows/win.ini HTTP/1.1',
  'GET /%5c%5c127.0.0.1%5cC$%5cWindows%5cwin.ini HTTP/1.1',
  'GET /file:///C:/Windows/win.ini HTTP/1.1',
  'GET /etc/passwd HTTP/1.1',
  'GET /../renderer-other/x.js HTTP/1.1',
  'GET /index.html%00.js HTTP/1.1',
  'GET /../main/index.js HTTP/1.1',
  'GET http://127.0.0.1/../../package.json HTTP/1.1',
  'GET /.//example.com/x.js HTTP/1.1'
]) {
  const r = await raw(line)
  check(`no file outside the page's folder: ${line}`, r.status !== 0 && !LEAK.test(r.text), r.text)
}
for (const line of [
  'GET // HTTP/1.1',
  'GET /%zz HTTP/1.1',
  'GET http://[ HTTP/1.1',
  'TRACE / HTTP/1.1',
  'DELETE /api/profile HTTP/1.1'
])
  check(`odd request answered, not crashed: ${line}`, (await raw(line)).status >= 200)

// ---------- Channels of the PC only ----------
// every channel of the window (shared/api.ts) that is not in rpcAllow.ts: a new one is checked without a word here
const channelsOf = (file, name) =>
  readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8').matchAll(name)
const allowed = new Set([...channelsOf('main/server/rpcAllow.ts', /'(\w+:\w+)'/g)].map((m) => m[1]))
const PC_ONLY = [...channelsOf('shared/api.ts', /\b(?:inv|t\.send)\(\s*'(\w+:\w+)'/g)]
  .map((m) => m[1])
  .filter((c) => !allowed.has(c))
check('the channels of the PC only are found', PC_ONLY.includes('server:token'), PC_ONLY)
for (const channel of [
  ...PC_ONLY,
  'scripts:trust',
  'agent:uiReply',
  '__proto__',
  'constructor',
  ''
]) {
  const r = await rpc(channel, [{}])
  check(`403 for ${channel || '(no channel)'}`, r.status === 403, `${r.status} ${r.text}`)
}

// ---------- Sizes ----------
const big = async (body, headers = {}) =>
  ask('/api/rpc', { method: 'POST', headers: { ...bearer(token), ...headers }, body })
const MB = 1024 * 1024
check('413 over 4 MB', (await big('x'.repeat(5 * MB))).status === 413)
const bomb = await big(gzipSync(Buffer.alloc(200 * MB)), { 'Content-Encoding': 'gzip' })
check('a gzip bomb is cut', [0, 413].includes(bomb.status), bomb.status)
const broken = await big('not gzip', { 'Content-Encoding': 'gzip' })
check('400 for a broken gzip', broken.status === 400, broken.status)
check('400 for broken JSON', (await big('{')).status === 400)
const alive = await ask('/api/health')
check('the server still answers', alive.status === 200, alive.status)

// ---------- Scripts ----------
const EVIL_CODE = '//@PineTS\nplot(close * 2)'
const candles = [{ time: 1, open: 1, high: 1, low: 1, close: 1, volume: 1 }]
const chart = { providerId: 'binance', symbol: 'BTCUSDT', timeframe: '1d', settings: {} }
const refused = /Only scripts saved on the PC/
for (const [channel, arg] of [
  ['indicators:run', { code: EVIL_CODE, candles }],
  ['indicators:run', { code: [EVIL_CODE], candles }],
  ['strategy:run', { ...chart, code: EVIL_CODE }],
  ['strategy:run', { ...chart, rules: {}, scripts: { x: EVIL_CODE } }],
  ['strategy:optimize', { ...chart, code: EVIL_CODE }],
  ['screener:scan', { scripts: { x: EVIL_CODE } }],
  ['prefs:set', { key: 'serverCheck', value: { a: [{ code: EVIL_CODE }] } }],
  ['prefs:set', { key: 'serverCheck', value: { original: EVIL_CODE } }]
]) {
  const r = await rpc(channel, [arg])
  check(`new code refused: ${channel}`, r.status === 500 && refused.test(r.text), r.text)
}
const nested = await rpc('prefs:set', [
  { key: 'serverCheck', value: { code: { code: EVIL_CODE } } }
])
check('new code refused: prefs:set, nested', refused.test(nested.text), nested.text)

// ---------- Agents ----------
for (const [name, key] of [
  ['no', ''],
  ['the server', token],
  ['a wrong', `mca_${wrong}`],
  ['a revoked', revoked]
])
  if (key !== undefined) {
    const r = await mcp(key, 'tools/list')
    check(`/mcp refuses ${name} token`, r.status === 401, r.status)
  }
check('/mcp by GET', [401, 405].includes((await ask('/mcp')).status))
if (agent) {
  const list = await mcp(agent, 'tools/list')
  check('/mcp lists its tools', list.status === 200 && /get_candles/.test(list.text), list.text)
  const origin = await mcp(agent, 'tools/list', {}, EVIL)
  check('/mcp refuses another site', origin.status === 403, origin.status)
  for (const [name, args] of [
    ['run_indicator', { script: EVIL_CODE }],
    ['set_chart', { symbol: 'AAPL', source: 'equities' }],
    ['create_alert', { source: 'equities', symbol: 'AAPL', price: 1 }],
    ['propose_script', { name: 'x', source: EVIL_CODE }],
    ['no_such_tool', {}]
  ]) {
    const r = await mcp(agent, 'tools/call', { name, arguments: args })
    check(`a read-only agent cannot ${name}`, /"isError":true/.test(r.text), r.text)
  }
}

console.log(failed === 0 ? '\nNothing got through.' : `\n${failed} to look at.`)
process.exit(failed === 0 ? 0 : 1)

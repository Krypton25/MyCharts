// Start-up smoke test of the real app (npm run smoke): starts it in development mode with the DevTools protocol on,
// opens every side panel, every tab of the ₿ panel, the Pine editor (Monaco) and the settings, and reports the page
// errors. Exit code 1 when the page threw. Console errors (a source that did not answer...) are listed, not counted.
import { spawn, execSync } from 'node:child_process'

const PORT = 9334
const WAIT_START_MS = 90_000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const app = spawn(`npx electron-vite dev --remoteDebuggingPort ${PORT}`, {
  shell: true,
  stdio: ['ignore', 'pipe', 'pipe']
})
const mainLog = []
for (const s of [app.stdout, app.stderr])
  s.on('data', (d) => mainLog.push(...String(d).split('\n')))

const stop = () => {
  try {
    if (process.platform === 'win32')
      execSync(`taskkill /pid ${app.pid} /T /F`, { stdio: 'ignore' })
    else app.kill('SIGTERM')
  } catch {
    // already gone
  }
}

async function pageSocket() {
  const until = Date.now() + WAIT_START_MS
  while (Date.now() < until) {
    try {
      const list = await (await fetch(`http://localhost:${PORT}/json/list`)).json()
      const page = list.find((p) => p.type === 'page' && !p.url.startsWith('devtools'))
      if (page) return new WebSocket(page.webSocketDebuggerUrl)
    } catch {
      // not up yet
    }
    await sleep(1000)
  }
  throw new Error('the app did not start')
}

const exceptions = []
const consoleErrors = []
let id = 0
const pending = new Map()
let ws

const send = (method, params = {}) =>
  new Promise((resolve) => {
    const my = ++id
    pending.set(my, resolve)
    ws.send(JSON.stringify({ id: my, method, params }))
  })
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
    ?.result?.value

const step = async (name, expression, waitMs = 2500) => {
  const before = exceptions.length
  const result = await evaluate(expression)
  await sleep(waitMs)
  const thrown = exceptions.length - before
  console.log(
    `${thrown === 0 ? 'ok ' : 'ERR'} ${name}${result === false ? ' (not found)' : ''}${thrown ? ` - ${thrown} error(s)` : ''}`
  )
  return result
}

try {
  ws = await pageSocket()
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails
      exceptions.push(`${d.exception?.description ?? d.text}`.split('\n').slice(0, 3).join(' | '))
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(
        m.params.args
          .map((a) => a.value ?? a.description ?? '')
          .join(' ')
          .slice(0, 200)
      )
    }
  })
  await send('Runtime.enable')
  await sleep(8000) // first charts and prices
  console.log(`ok  start (${await evaluate('document.title')})`)

  const panels = await evaluate(
    `[...document.querySelectorAll('.sidebar button')].map((b) => b.title).filter(Boolean)`
  )
  for (const title of panels ?? []) {
    const open = `(() => { const b = [...document.querySelectorAll('.sidebar button')].find((x) => x.title === ${JSON.stringify(title)}); if (!b) return false; if (!document.querySelector('.side-pane') || !document.querySelector('.side-pane-title')?.textContent || document.querySelector('.side-pane-title').textContent !== b.title.replace(/ \\(.*\\)$/, '')) b.click(); return true })()`
    await step(`panel ${title}`, open)
    if (title.startsWith('Crypto')) {
      for (const tab of [
        'Market',
        'Caps',
        'Valuation',
        'On-chain',
        'Network',
        'Derivatives',
        'Flows'
      ]) {
        await step(
          `  ₿ ${tab}`,
          `(() => { const b = [...document.querySelectorAll('.side-pane button')].find((x) => x.textContent.trim() === ${JSON.stringify(tab)}); b?.click(); return !!b })()`,
          3000
        )
      }
      await step(
        '  ₿ 4-year cycles',
        `(() => { const b = [...document.querySelectorAll('.side-pane button')].find((x) => x.textContent.trim() === '4-year cycles'); b?.click(); return !!b })()`
      )
    }
    if (title.startsWith('Pine')) {
      // the panel lists the scripts: the first one opens in the editor (nothing is saved)
      const listed = await step(
        '  open the first script',
        `(() => { const b = document.querySelector('.pine-panel-item'); b?.click(); return !!b })()`,
        5000
      )
      const monaco = await evaluate(
        `!!document.querySelector('.side-pane .monaco-editor .view-line')`
      )
      if (listed) console.log(`${monaco ? 'ok ' : 'ERR'}   Monaco editor shown`)
      if (listed && !monaco) exceptions.push('Monaco editor not shown in the Pine panel')
    }
  }
  await step(
    'settings',
    `(() => { const b = document.querySelector('[title^="Settings"]'); b?.click(); return !!b })()`
  )
  await step(
    'close settings',
    `(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()`,
    800
  )
} catch (e) {
  exceptions.push(String(e))
} finally {
  ws?.close()
  stop()
}

const mainErrors = mainLog.filter((l) =>
  /Uncaught|UnhandledPromiseRejection|TypeError|ReferenceError/.test(l)
)
console.log(`\nPage errors: ${exceptions.length}`)
exceptions.forEach((e) => console.log('  ' + e))
console.log(`Main process errors: ${mainErrors.length}`)
mainErrors.slice(0, 10).forEach((e) => console.log('  ' + e.trim().slice(0, 200)))
console.log(`Console errors (listed only): ${consoleErrors.length}`)
;[...new Set(consoleErrors)].slice(0, 10).forEach((e) => console.log('  ' + e))
process.exit(exceptions.length + mainErrors.length > 0 ? 1 : 0)

#!/usr/bin/env node
// MyCharts MCP bridge (stdio <-> HTTP). A desktop AI app starts this script and talks MCP on its stdin / stdout
// (one JSON-RPC message per line); each message is relayed to the /mcp route of the MyCharts local server with the
// agent token. No dependency: run it with the MyCharts executable itself (ELECTRON_RUN_AS_NODE=1) or any Node 18+.
//
//   MYCHARTS_URL    http://127.0.0.1:8765/mcp (default)
//   MYCHARTS_TOKEN  the agent token made in MyCharts (Agents button)
/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript, run outside the build */
'use strict'

const url = process.env.MYCHARTS_URL || 'http://127.0.0.1:8765/mcp'
const token = process.env.MYCHARTS_TOKEN || ''

const write = (msg) => process.stdout.write(JSON.stringify(msg) + '\n')
const fail = (id, message) => {
  if (id !== undefined && id !== null)
    write({ jsonrpc: '2.0', id, error: { code: -32000, message } })
  else process.stderr.write('[mycharts-mcp] ' + message + '\n')
}

async function relay(line) {
  let msg
  try {
    msg = JSON.parse(line)
  } catch {
    return fail(null, 'Bad JSON from the client')
  }
  const id = Array.isArray(msg) ? undefined : msg.id
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: 'Bearer ' + token
      },
      body: line
    })
    const text = await res.text()
    if (!text.trim()) return // a notification: nothing comes back
    let out
    try {
      out = JSON.parse(text)
    } catch {
      return fail(id, `MyCharts answered ${res.status}: ${text.slice(0, 200)}`)
    }
    // refused before the message was read (token, too many requests): the answer has no id, the app would wait for ever
    if (!res.ok && out?.id == null) return fail(id, out?.error?.message ?? `HTTP ${res.status}`)
    for (const m of Array.isArray(out) ? out : [out]) write(m)
  } catch (e) {
    fail(
      id,
      `Cannot reach MyCharts at ${url} (${e && e.message ? e.message : e}). Is the app open with its local server on?`
    )
  }
}

let buffer = ''
let pending = 0
let ended = false
const done = () => {
  if (ended && pending === 0) process.exit(0)
}
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  buffer += chunk
  let i
  while ((i = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, i).trim()
    buffer = buffer.slice(i + 1)
    if (!line) continue
    pending++
    void relay(line).finally(() => {
      pending--
      done()
    })
  }
})
process.stdin.on('end', () => {
  ended = true
  done()
})

import { TOOLS, type JsonSchema } from './tools'
import type { AgentScope } from '../../shared/agent'

// GET /llms.txt of the local server (no token: it holds no data). Plain text for AI agents, made from the tool
// catalogue so it never differs from what the app really does.

const SCOPE_TITLES: Record<AgentScope, string> = {
  read: 'Read (every connection)',
  chart: 'Charts (permission "chart")',
  write: 'Watchlists and alerts (permission "write")',
  script: 'Scripts (permission "script")'
}

function params(schema: JsonSchema): string {
  const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>
  const required = new Set((schema.required as string[] | undefined) ?? [])
  const names = Object.keys(props)
  if (!names.length) return '  (no arguments)'
  return names
    .map((n) => {
      const p = props[n]
      const type = Array.isArray(p.enum) ? (p.enum as string[]).join(' | ') : String(p.type ?? '')
      const desc = typeof p.description === 'string' ? ` — ${p.description}` : ''
      return `  - ${n}${required.has(n) ? '' : '?'}: ${type}${desc}`
    })
    .join('\n')
}

export function llmsText(origin: string): string {
  const groups = (['read', 'chart', 'write', 'script'] as AgentScope[]).map((scope) =>
    [
      `### ${SCOPE_TITLES[scope]}`,
      '',
      ...TOOLS.filter((t) => t.scope === scope).map(
        (t) => `#### ${t.name}\n${t.description}\n${params(t.input)}\n`
      )
    ].join('\n')
  )
  return `# MyCharts

> Personal, local-first charting app running on the user's computer: free market data (Binance, IEX and other
> public sources), Pine Script indicators run by PineTS, drawings, alerts, a screener. No account, no cloud, no real
> orders: nothing an agent does here can trade.

## Connect

- MCP over HTTP (Streamable HTTP, JSON answers): ${origin}/mcp
  Header: \`Authorization: Bearer <agent token>\`. The person makes the token in MyCharts (Agents button of the
  left toolbar); it carries permissions (read, chart, write, script) and may be limited to one chart.
- MCP over stdio: MyCharts ships a small bridge (Agents button → "Copy stdio config") that relays to the URL above.
- The local server must be on (Server button of the top bar). From another device only through a private network
  such as Tailscale, never through an open port.

## Conventions

- Symbols: \`source:SYMBOL\` — iex:AAPL, ecb:EURUSD, hyperliquid:NVDA:XYZ, binance:BTCUSDT. list_sources gives the ids.
- Timeframes: 1m 5m 15m 30m 1h 2h 4h 6h 12h 1d 1w 1M, or custom (3h, 2d).
- Times: seconds since 1970, UTC. Candles come oldest first.
- Charts: \`chart\` is the index of a chart in the grid of the open tab (get_app_state); default = the active chart.
- IEX stocks are daily, a day late; crypto sources are real time.
- Scripts: Pine Script v5/v6 (the subset PineTS 0.13 supports: ta.*, math.*, plot, plotshape, hline, fill, bgcolor,
  label, line, box, input.*, request.security; another symbol only by its full name, daily or longer:
  "ONCHAIN:mvrv", "MACRO:GLI", "IEX:SPY"), JavaScript in the PineTS syntax starting with the line //@PineTS, or the same in TypeScript
  starting with the line //@TypeScript (types are erased: no enum, namespace or import).
  An agent never runs new code: propose_script stores a proposal the person accepts in the app.
- Changes an agent makes are logged in the app; the person can stop every agent with one switch.

## Tools

${groups.join('\n')}
## Good habits

1. get_app_state first, then act on the chart the person is looking at.
2. Prefer run_indicator over computing indicators yourself from candles: it uses the app's own scripts.
3. Draw levels with add_drawing (hline / rect / fib) using prices from get_candles.
4. Say what you changed; the person sees it on the chart at once.
`
}

import type { IncomingMessage, ServerResponse } from 'http'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type { AgentTokenView } from '../../shared/agent'
import { runTool, toolsFor, type ToolCtx } from './tools'
import { errorText } from '../../shared/values'

// MCP over Streamable HTTP, route /mcp of the local server (main/server/server.ts checks the agent token first). Stateless:
// one MCP server and transport per request, answers as plain JSON (no session to keep, works through the stdio
// bridge resources/mcp/mycharts-mcp.cjs and any MCP client that speaks HTTP).

const INSTRUCTIONS = (agent: AgentTokenView): string =>
  [
    'You are connected to MyCharts, a personal charting app (free market data, Pine Script indicators, no real orders).',
    'Call get_app_state first to see the charts. Symbols are source:SYMBOL (iex:AAPL, binance:BTCUSDT), times are seconds UTC.',
    agent.chartId ? 'This connection is limited to one chart: chart arguments are ignored.' : '',
    `Permissions of this connection: ${agent.scopes.join(', ')}.`,
    'Full guide: the llms.txt resource of the app (GET /llms.txt).'
  ]
    .filter(Boolean)
    .join('\n')

function mcpServer(agent: AgentTokenView): Server {
  const ctx: ToolCtx = {
    agent: agent.name,
    scopes: new Set(agent.scopes),
    ...(agent.chartId !== undefined ? { chartId: agent.chartId } : {})
  }
  const server = new Server(
    { name: 'mycharts', version: __APP_VERSION__ },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS(agent) }
  )
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: toolsFor(ctx.scopes).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.input as { type: 'object'; [k: string]: unknown },
      annotations: { readOnlyHint: t.scope === 'read' }
    }))
  }))
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    try {
      const result = await runTool(req.params.name, req.params.arguments ?? {}, ctx)
      return { content: [{ type: 'text', text: JSON.stringify(result ?? null) }] }
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: errorText(e) }]
      }
    }
  })
  return server
}

export async function handleMcp(
  req: IncomingMessage,
  res: ServerResponse,
  agent: AgentTokenView,
  body: unknown
): Promise<void> {
  const server = mcpServer(agent)
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  })
  res.on('close', () => {
    void transport.close()
    void server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(req, res, body)
}

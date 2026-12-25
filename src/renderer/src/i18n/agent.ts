// UI texts: AI agents (Agent panel, connections, activity, script proposals)
export const agent = {
  panelAgent: 'AI agent',
  agentsTip:
    'AI agent: a chat that reads your charts and acts in the app, and connections for outside AI apps (MCP)',
  agDesktopOnly: 'The AI agent is available in the desktop app only.',
  agTabChat: 'Chat',
  agTabConnect: 'Connections',
  agTabActivity: 'Activity',
  agTabProposals: 'Scripts',
  agPaused: 'Agents are stopped: every connection and the chat are refused.',
  agResume: 'Switch agents back on',
  agStopAll: 'Stop all agents',
  agStopAllTip: 'Refuses every connection and the chat at once, until switched back on',
  // chat
  agPlaceholder:
    'Ask about your charts, or ask for a change (Enter to send, Shift+Enter for a new line)',
  agSend: 'Send',
  agStop: 'Stop',
  agClear: 'New conversation',
  agThinking: 'Working…',
  agEmpty:
    'The agent sees your charts through the same tools as outside agents: it can read prices and indicators, change a chart, draw levels, add alerts and propose scripts (you accept them). Try: "What is the RSI of the active chart?" or "Draw the last swing high and low as levels".',
  agSettings: 'Model settings',
  agProvider: 'Model',
  agModel: 'Model name',
  agModels: 'Installed / offered models',
  agRefreshModels: 'List the models',
  agBaseUrl: 'Address',
  agApiKey: 'API key',
  agKeySaved: 'Key saved (stored encrypted on this PC)',
  agKeyNone: 'No key saved',
  agSaveKey: 'Save the key',
  agClearKey: 'Remove the key',
  agScopes: 'The chat agent may',
  agCloudWarn:
    'With this model, what the agent reads (prices, your charts, drawings, watchlists) is sent to {name}.',
  agLocalHint:
    'Runs on this PC, free and private. Install Ollama (ollama.com), then in a terminal: ollama pull qwen3:14b (about 9 GB, fits a 16 GB graphics card). Smaller: qwen3:8b.',
  agToolOk: 'done',
  agToolErr: 'failed',
  // permissions
  scopeRead: 'Read market data and the charts',
  scopeChart: 'Change the charts (symbol, indicators, drawings)',
  scopeWrite: 'Change watchlists and alerts',
  scopeScript: 'Propose scripts (you accept them)',
  // connections
  agServerOff:
    'Outside agents connect through the local server, which is off. Turning it on for this PC only opens nothing to the network.',
  agServerOn: 'Turn the server on (this PC only)',
  agServerRunning: 'Local server running on port {port}.',
  agServerLan: 'It also listens on the network (Server button): an agent token is still needed.',
  agNewTitle: 'Connect an outside AI app',
  agNewHint:
    'Each app gets its own token, with its own permissions. The token is shown once: copy the setup you need.',
  agName: 'Name',
  agNamePlaceholder: 'e.g. Desktop assistant',
  agLimitChart: 'Only the active chart ({label})',
  agExpiry: 'Expires',
  agExpiryNever: 'Never',
  agExpiryDay: 'After 1 day',
  agExpiryWeek: 'After 7 days',
  agExpiryMonth: 'After 30 days',
  agCreate: 'Make the token',
  agCreatedTitle: 'Token made: copy now, it is not shown again',
  agSetupStdio:
    'Desktop AI app that starts MCP servers itself (stdio): paste in its MCP configuration',
  agSetupHttp: 'App or command line that speaks MCP over HTTP',
  agSetupPrompt: 'Any agent: paste this sentence',
  agCopy: 'Copy',
  agCopied: 'Copied',
  agDone: 'Done, hide it',
  agTokens: 'Connections',
  agNoTokens: 'No outside agent connected yet.',
  agLastUsed: 'last used {when}',
  agNeverUsed: 'never used',
  agExpires: 'expires {when}',
  agExpired: 'expired',
  agRevoke: 'Revoke',
  agRevokeAsk: 'Revoke "{name}"? That app will be refused from now on.',
  agLlms: 'Guide for agents (llms.txt)',
  // activity
  agLogEmpty: 'Nothing yet: every change an agent makes (and every refusal) is listed here.',
  agLogClear: 'Clear the list',
  agLogAgents: 'Agents',
  agLogRemote: 'Other devices',
  agLogRemoteEmpty:
    'No call yet: what a phone or another computer asks of the server is counted here.',
  // proposals
  agNoProposals:
    'No script waiting. When an agent proposes a script, it appears here: nothing runs until you accept it.',
  agProposalBy: 'by {agent}, {when}',
  agReplaces: 'Change to {name}',
  agAccept: 'Accept (save as a script)',
  agReject: 'Reject',
  agAccepted: '"{name}" saved: add it from Indicators.',
  agShowDiff: 'Compare with the current code',
  agHideDiff: 'Hide the comparison',
  // review of a script someone else wrote
  srAccept: 'written by {agent}. Read it before you save it.',
  srFirstRun: 'First run of a script written by an agent. Run it?',
  srRunYes: 'Run it',
  srCheck: 'Check the code',
  srCheckTip:
    'For code found on the web or given by someone: looks for what an indicator has no use for, and tells what a script can reach',
  srCheckIntro: 'What the scan found, and what this script can reach.',
  srProgram:
    'This is a program (JavaScript or TypeScript), not only a list of indicator functions.',
  srNoVersion:
    'It has no //@version line: the engine runs it as a program (JavaScript), even if it looks like Pine.',
  srPine: 'This is Pine: it can only use the functions of the script engine.',
  srCannot:
    'It cannot reach your files, your API keys, the internet or other programs: scripts run in an isolated process.',
  srCan:
    'It can read the candles and settings it is given and the other scripts of the same process, draw or signal something false, and use the processor and memory until it is stopped.',
  srNothing:
    'Nothing suspicious found. This is a quick look for known signs, not a proof: read the code.',
  srFound: '{n} suspicious item(s): an indicator has no use for these',
  srLine: 'Line {n}',
  srSystem: 'access to the system',
  srModules: 'loads other code',
  srNetwork: 'internet address or connection',
  srCodeFromText: 'makes code from text',
  srInnards: 'reaches the inner workings of the language',
  srHidden: 'hidden or encoded text',
  srStorage: 'browser storage'
}

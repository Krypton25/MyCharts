# MyCharts — local server (API for the other devices)

The desktop app can act as a small server for **one person and their own devices**. Since v3.56 it serves the
**web client** at `/`: the window's own React UI, in a browser, on the PC or through Tailscale. Its `window.api` is the
same object as the window's (`src/shared/api.ts`) with HTTP instead of IPC: `POST /api/rpc` calls the same handlers,
`GET /api/events` pushes changes. Who wins when both sides edit: **`docs/sync.md`**. The `GET` routes below stay for
light clients (a widget, a script).

Code: `src/main/server/server.ts` (server), `src/shared/server.ts` (types), `src/renderer/src/components/ServerButton.tsx` (top bar),
`src/main/rpc.ts` + `rpcAllow.ts` (channels a browser may call), `src/main/sync.ts` (revisions, push), `src/renderer/src/lib/webApi.ts` (web client).

## Turning it on

Top bar → **Server** → **On**. The light is grey (off), green (listening) or red (could not listen, e.g. port taken). It does not
depend on clients: the popover shows how many came in the last 10 minutes. Settings are kept in `%APPDATA%\MyCharts\server-settings.json`;
the token is encrypted there by the system (DPAPI, Keychain, keyring; `main/secret.ts`). It is made when the server is first
turned on. A token the system refuses to give back is never replaced on its own: the popover says it, **New** makes another one.

- **Port**: 8765 by default (1024–65535).
- **Listen on**:
  - _Home network + Tailscale_ (`0.0.0.0`): every network card of the PC, so the phone on the same Wi-Fi and the
    Tailscale address both work. Windows asks once whether MyCharts may receive connections: allow **private**
    networks only.
  - _This PC only_ (`127.0.0.1`): for a tunnel (cloudflared) that connects from the PC itself.

## Authentication

Every `/api/…` route except `/api/health` needs the token:

```
Authorization: Bearer <64 hex characters>
```

Only there: `?token=` in an address of the API is ignored, since addresses end up in histories and logs. The page itself still
takes it once, at the first visit (links and QR code of the popover), and removes it from the address. Ten wrong tokens from one address in ten minutes → the next wrong ones get `429` for a while;
the right token is always accepted, so an old tab or a page that sends wrong ones cannot lock a device out.
60 requests per second per address at most (calls only, not the page's files). **New** in the popover replaces the token: the pages connected
are cut off at once and every client must be given it again.

### Scripts and security

**How a script runs.** Pine, JavaScript (first line `//@PineTS`) and TypeScript (first line `//@TypeScript`) all go
through PineTS, which turns them into JavaScript. PineTS decides by the `//@version=N` marker: any source **without** it
runs as a program (`runsAsCode`, `shared/scriptLanguage.ts`), whatever the app shows. Every run (chart, strategy tester,
optimization, screener, alerts, paper trading, agents) goes through `indicators/runner.ts`, which keeps a pool of
isolated processes. The patterns backtest runs no script: it stays in its own worker thread.

**The two barriers.**

1. _The process_ (`indicators/sandbox.ts`): `child_process.fork` of the app's own executable as plain Node, with
   `--permission` (reads: its two files, or `app.asar` once packaged; no write, child process, thread, native module or
   inspector), `--disallow-code-generation-from-strings`, an empty environment (time zone and language only), 1.5 GB of
   heap. Checked in Electron 44 (Node 24.22): `utilityProcess` ignores these flags; `--allow-net` does not exist, so the
   permission model says nothing of the network; `node:sqlite` bypasses it and writes files, hence
   `--no-experimental-sqlite`.
2. _The context_ (`indicators/scriptHost.ts`): the engine and the scripts are evaluated in a `node:vm` context that has
   the language and nothing of Node (no `process`, `require`, `fetch`, timers), without code from strings. PineTS needs
   `new Function`: it gets a stand-in that compiles inside the same context, out of the scripts' sight. Data goes in and
   out by a message port moved into the context, so no object of the Node side reaches a script. Before the first
   script, the Node side also loses sockets, DNS, module loading and the useful functions of `process`.

A script that changes the language itself (`Array.prototype.map = ...`) has its process replaced after the run. A script
that never ends is stopped after 30 s (backtest: 120 s), one that fills the heap at 1.5 GB.

Checked with hostile scripts (file read and write, child process, network, `eval`, `constructor.constructor`, `import()`,
stack frames, infinite loop, memory), then with the second barrier removed on purpose: all refused, in development and
from a packaged `app.asar` on Windows. **Not tried on macOS nor Linux.** Speed: same as the worker threads before
(5,000 candles: 35 to 120 ms); the first run of a process takes about 70 ms more. 131 scripts gave the same results.

**What the barriers do not stop.**

- A flaw of V8 or Node themselves: `vm` is not a security boundary (Node docs), the process around it is Node's
  permission model, which its docs do not present as a wall against malicious code either. The process runs as the
  Windows user: whoever broke both would have that user's rights.
- The network has one barrier less than files and programs: the functions are taken away, but no option of Node forbids
  it to the process.
- A script that lies: false lines, false signals, false backtest. Scripts of the same process share a context: a hostile
  one can read the code and inputs of the others, or falsify their results. It has no way to send them out.
- Processor and memory until it is stopped. Typed arrays are outside the heap limit: only the time limit stops them.

**Who can bring code.**

| Key            | Reaches                                                        | New code?                                                                                                                                                                              |
| -------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop window | the script editor, _Accept_ on an agent's proposal             | **Yes**, the only one                                                                                                                                                                  |
| Server token   | `GET /api/*`, `POST /api/rpc` (channels of `rpcAllow.ts` only) | **No**: `checkRemoteCode` (`main/indicators/scriptTrust.ts`) refuses any `code` / `original` not already on the PC, in `indicators:run`, `strategy:*`, `screener:scan` and `prefs:set` |
| Agent token    | `/mcp` (tools of `agent/tools.ts`)                             | **No**: `run_indicator` only runs scripts the window already has; `propose_script` stores a proposal (`source`, never `code`)                                                          |

Already on the PC = the included scripts, whose code the desktop window sends at start-up (`scripts:trust`, never callable
remotely), and every `code` / `original` field saved in the active profile. A remote client runs them and edits their
inputs; it can neither run nor save a new one.

Rules to keep: a new channel carrying code goes into `CODE_CHANNELS` (`scriptTrust.ts`); `invokeLocal` skips that check,
so an agent tool never passes code it was given; a stored field named `code` / `original` is always a script the person
saved. The trust check, the hold and the history all look at the source **as saved**: types are erased later, in the
isolated process.

**The other mitigations.**

- _Other devices_ : « Other devices can run scripts » in the Server menu (on by default; off: `checkRemoteCode` refuses
  every run of a script). A server token has no scopes, and never gives a right to bring a script.
- _Review_: accepting a proposal that `runsAsCode` shows the whole code, the scan and what a script can reach
  (`components/ScriptReview.tsx`). « Check the code » in the script editor does the same on demand, for code found
  elsewhere. The app has no import of script files.
- _First run_: such a proposal is held by its hash from the moment it is made (`main/indicators/scriptHolds.ts`); its first run,
  whoever asks for it, waits for a yes in the desktop window. The channels of the question are not in `rpcAllow.ts`.
- _Scan_ (`shared/scriptScan.ts`): suspicious constructs with their lines, on every proposal. Easy to escape: a tripwire,
  not a wall. It says « nothing suspicious found », never « safe ».
- _Log_ (`main/server/remoteLog.ts`): calls of the other devices, in the Activity tab of the Agent panel, one counted line per
  address, call and day.
- _Token hygiene_: prefer Tailscale over the Cloudflare quick tunnel (public URL, the token is the only barrier);
  Tailscale ACLs limiting port 8765 to the person's own devices; "New token" after any doubt; never share the QR code.

**Plain scripts.** First lines `//@TypeScript` then `//@plain` (`isPlainScript`): no PineTS, `main(candles, inputs,
chart)` gives back lines, labels, boxes, polygons, tables, plots, warnings and alerts (`indicators/plainScript.ts`, same
isolated process and context, same review and hold as any program; every field is checked on the way out). Never with a
`//@version=N` line. The settings are declared in Pine's words in the text `SETTINGS`. This is the form of the editable
copies of the MyCharts Patterns drawings.

**TypeScript.** Types erased by Node's `module.stripTypeScriptTypes` (spaces in their place: lines and columns stay).
No enum, namespace, constructor parameter property, `<T>value` nor `import`; types are not checked. Checking them needs
the TypeScript compiler in the app (Monaco's own language worker, about 7 MB, already in `node_modules`): not done.

**Stronger options, each a new package (ask first).** `isolated-vm`: a separate V8 isolate with its own memory limit;
native module to rebuild for each Electron and each system. QuickJS in WebAssembly: another engine altogether, the
strongest wall, but an interpreter without JIT, many times slower on this kind of loop. Worth it only if scripts of
strangers are to be shared.

## Web client

Open `http://<address>:8765/` in a browser. The page asks for the token once (or takes it from `?token=…` in the
address, then removes it from there) and keeps it in the browser's `localStorage`. The **🔗** button next to each
address in the Server popover copies the link with the token; **▦** shows it as a QR code (v3.99.34,
`components/QrCode.tsx`, package `qrcode`): the phone camera opens the web client with the token, nothing to type or
send. Anyone who sees it gets in: shown only on demand.

- The files of the page need no token (they hold no data) and are not rate limited; every call does.
- Built app: the files come from `out/renderer` (inside the installed app). `npm run dev`: the server forwards the page
  requests to Vite's dev server, so the browser runs the current code; hot reload does not reach it (reload by hand).
- Speed (v3.62): answers over 1 KB, the page files and the proxied Vite modules are gzipped when the browser accepts
  it (plain http: gzip, not br); `npm run dev` passes `If-None-Match` to Vite, so a reload gets 304 for unchanged
  modules. A call over 16 KB leaves the browser gzipped (`Content-Encoding: gzip`, unzipped size limit 4 MB).
  `indicators:run` from a browser only carries the last 2 bars: the candles are named (`candlesBase {key, length}`,
  `shared/candleBlocks.ts`, `main/server/keptCandles.ts`), by blocks the PC kept when it sent them (`candles:get`,
  `candles:live`); the few it lacks are given in small calls (`candles:keep`). The code is named too (`codeKey`), among
  the scripts the PC trusts. 409 when the server lost something: the client gives it again. A call without an answer is
  sent again after 12, 25 and 50 s.
  The built app is much faster to open than `npm run dev` (one minified bundle instead of hundreds of modules).
- **`X-Rows: 1`**: a client that sends this header gets the answers of `candles:get` and `indicators:run` as columns
  instead of a list of objects, which repeats field names and times on every row (`shared/wireRows.ts`, `rows: true` in
  the answer, `unpackRows` to read it). Nothing is rounded. Without the header the answer is the plain one. A new channel
  with long lists of candles or points can join them (`ROW_CHANNELS`, `server.ts`).
- **Preload of the app's script**: the built page names the big `App` chunk in a `modulepreload` link added by the server
  (`pageForBrowser`, not in `index.html`: the window does not need it), so it downloads during the first calls.
- **`onchain:series` with `have`**: the client gives back the `tag` of the points it holds; unchanged points are answered
  by `same: true` alone (`withTag`, `main/crypto/onchain.ts`). The server keeps nothing per client.
- **Lost line** (`webApi.ts`, `lib/connection.ts`, `ConnectionNotice.tsx`): the stream cut for 2 s, or silent for 25 s
  with two questions to `/api/health` unanswered, shows « Connection lost » and greys the prices. After 50 s of silence
  the stream is closed; once the server answers again the page reloads.
- **Phone layout** (`lib/usePhone.ts`, `css/phone.css`): touch screens narrower than 600 px, or whose short side is at
  most 500 px (a phone held sideways).
- What a browser keeps for itself (its view: tabs, grid, symbol, timeframe, indicators of its charts…) and what it
  shares with the window: `docs/sync.md`.
- Desktop only, refused with `403`: profiles management, API keys, server settings and token, cache cleanup / backup /
  restore, app settings, Tailscale install (`src/main/server/rpcAllow.ts`). The Server button is hidden in a browser.

| Route                               | Answer                                                                                                                                                                                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /` and any path without `/api` | the web client (static files)                                                                                                                                                                                                                                                                |
| `POST /api/rpc`                     | body `{ channel, args }` → `{ ok: true, result }` or `{ ok: false, error }`. `channel` = an IPC channel of the window allowed in `rpcAllow.ts` (`candles:get`, `indicators:run`, `prefs:set`…). Header `X-Client: <id>` names the page so replies meant for it only (scan progress) reach it |
| `GET /api/events`                   | Server-Sent Events: `hello {epoch}`, `prefs:changed {key, value, rev, client}`, `prefs:reset`, `alerts:fired`, `caps:updated`, `cache:cleared`; to the page that asked: `screener:progress`, `strategy:optProgress`, `patterns:progress`, `rpc:done`. A comment every 20 s keeps it open     |

## Routes

| Route                                                                        | Answer                                                                                                                |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                                                            | `{ ok, app, version, time }` — no token, to check that the server answers                                             |
| `POST /api/signin` | `{ code }` → `{ ok, token }` — no token: the code of a link made by a connected browser (`server:signInCode`, `signInCodes.ts`), one use, 5 minutes, in memory only, forgotten with a new token. A wrong code counts as a wrong token |
| `GET /api/providers`                                                         | data sources (`ProviderInfo[]`)                                                                                       |
| `GET /api/search?provider=iex&q=apple`                                     | `SymbolSearchResponse`                                                                                                |
| `GET /api/candles?provider=binance&symbol=BTCUSDT&timeframe=1h[&before=<s>]` | `CandlesResponse` (`candles[{time,open,high,low,close,volume}]`, time in seconds UTC); `before` pages back in history |
| `GET /api/quotes?symbols=binance:BTCUSDT,iex:AAPL`                         | `QuotesResponse` (last, change %, volume, volume vs 30 days…), 100 symbols at most                                    |
| `GET /api/watchlists`                                                        | the watchlists of the active profile, as stored (`prefs.watchlists`)                                                  |
| `GET /api/drawings?provider=binance&symbol=BTCUSDT`                          | the drawings of that ticker (`Drawing[]`, anchored on time and price)                                                 |
| `GET /api/alerts`                                                            | `{ alerts, log }`                                                                                                     |
| `GET /api/layout`                                                            | the window tabs and the grid of each (`prefs.workspace`)                                                              |
| `GET /api/indicators`                                                        | which indicators each chart shows (`indicatorsActive*`); the values: `POST /api/rpc`, channel `indicators:run`        |
| `GET /api/profile`                                                           | `{ name }` of the active profile                                                                                      |

AI agents (v3.100, `docs/agents.md`) have their own two routes, outside `/api`:

| Route           | Answer                                                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /mcp`     | MCP (Streamable HTTP, stateless, JSON answers). Needs an **agent token** (`Authorization: Bearer mca_…`, made in the AI agent panel), never the server token. GET / DELETE → 405 |
| `GET /llms.txt` | plain-text guide for agents, made from the tool catalogue; no token (it holds no data)                                                                                           |

Timeframes: `1m 5m 15m 30m 1h 2h 4h 6h 12h 1d 1w 1M 3M 6M 1Y`. Errors come back as `{ ok: false, error }`
with 400 (bad parameter), 401 (token), 403 (desktop only), 404 (route), 405 (not GET / POST rpc), 413 (over 4 MB), 429 (too many), 500.

**Other web sites are refused** (`fromOtherSite`, `server.ts`): a request whose `Origin` is not the host it is sent to, or that
the browser marks `Sec-Fetch-Site: cross-site` (following a link is allowed), gets `403` on every route, `/mcp` and
`/api/health` included, and no CORS header is ever sent. A page of the web can thus neither call the API nor learn that the
app runs. Programs (curl, a widget, an AI app) send neither header and are not concerned.
The `Host` header itself is not checked, so that a tunnel or a proxy with its own name works. DNS rebinding (a site whose
name is made to point to this PC) then reaches the page's files, `/api/health` and `/llms.txt`, which hold no data; the token
is kept by the browser per address, that site never has it.

Example (PowerShell: use `curl.exe`, not the `curl` alias):

```
curl.exe -H "Authorization: Bearer <token>" "http://192.168.1.20:8765/api/quotes?symbols=binance:BTCUSDT"
```

## From outside the home: Tailscale **or** Cloudflare

Step-by-step guide for the user (server + clients, firewall, troubleshooting): `docs/remote-access.md`.

Never forward the port on the router: the API holds your watchlists and alerts, with a single token as
protection. Two ways that open nothing:

### Tailscale (recommended)

Free for personal use. A private, encrypted network between _your_ devices.

1. Install Tailscale on the PC and on the phone, sign in with the same account. On the PC, the Server popover has an **Install Tailscale (winget)** button: it shows the exact command (`winget install --id Tailscale.Tailscale -e --silent …`) and runs it only after you confirm.
2. MyCharts → Server → _Home network + Tailscale_. The popover shows the PC's `100.x.y.z` address
   (and its tailnet name, e.g. `mypc.tail1234.ts.net`).
3. On the phone: `http://100.x.y.z:8765` + the token. Works on mobile data as if at home.

MyCharts reads `tailscale status --json` and `tailscale serve status --json`. It changes one thing, on request and after showing the
command: _Private https address_ runs `tailscale serve --bg --tls-terminated-tcp=443 tcp://127.0.0.1:<port>`
(off: `tailscale serve --tls-terminated-tcp=443 off`), never over something else already served there. Not the web server of
Tailscale (`--bg <port>`, used by v3.176 and changed at start-up): it talks HTTP/2, one connection for everything, and Firefox
holds on to it once dead (a phone changing network) until it is restarted; measured with a real Firefox: still stuck after 45 s,
against 6 s with separate connections. In exchange, all the devices of that address have one name (`https`) in the activity list.

**Notifications** (`main/push/`): Web Push without a library (`webPush.ts`: RFC 8291 encryption, RFC 8292 signature). A browser
subscribes through `push:subscribe`; the PC only writes to the push services of the browsers (`isPushEndpoint`,
`shared/push.ts`). Keys and devices are in `push.json`, the private key encrypted. A new server token forgets every device. The
service worker is `renderer/public/sw.js`; it shows nothing while the page is on screen.

### Cloudflare quick tunnel

No account needed, a public `https://….trycloudflare.com` address that **changes at every start** and is
reachable by anyone who knows it (the token is then the only protection).

1. Install cloudflared: `winget install Cloudflare.cloudflared` (then **⟳** in the popover).
2. Server → tick _Start a Cloudflare quick tunnel with the server_. MyCharts runs
   `cloudflared tunnel --no-autoupdate --url http://127.0.0.1:<port>` and shows the address it prints.
   _This PC only_ is enough for this mode.
3. The tunnel stops with the server or the app.

A fixed address (named tunnel on your own domain, Cloudflare account) is possible later with
`cloudflared tunnel create …`; the server needs nothing more, only the tunnel command changes.

## Checking it

`node tools/server-check.mjs <port> <server token> [agent token] [revoked agent token]` attacks a running server from this
PC (about 140 checks: tokens, other sites, files outside the page's folder, channels of the PC only, sizes, new code, agents)
and lists what got through. On a **test instance** only (the app started with `MYCHARTS_DATA_DIR` on a throwaway folder,
another port, _This PC only_): it sends wrong tokens and huge bodies. The channels are read from the code, so a new one
that should not be remote is checked without touching the script. To run before each public release and after any change
of `server.ts` or `rpcAllow.ts`.

## Limits

- One token for every client: no scopes, the allow list is the same for every browser. The only switch is « Other devices
  can run scripts ».
- Plain `http://`: no installable page (PWA), no clipboard nor notifications in the browser (they need a secure origin).
  On the home network the token travels in clear.
- The PC must be on (the tray mode keeps the app running when the window is closed).

## Decisions

- **The PC stays the source.** One person, several devices. No VPS: it would be another program, with a single address for
  every free source and the keys away from home.
- **No port opened on the router.** Tailscale first; the Cloudflare tunnel is for tests.
- **No admin rights for the installer** (user, 2026-12). So Tailscale is neither bundled (its MSI needs them) nor embedded.
  The Server popover detects it and offers the `winget` button, run only after a yes; the sign-in stays by hand.
- **The web client is the app's own React UI**, served by the PC (v3.56), not a separate project.
- **New code comes only from the desktop window** (see Scripts and security).

## Next (nothing started)

1. **HTTPS on the tailnet**: a button running `tailscale serve --bg 8765`, for the PWA, the clipboard and notifications.
2. **« Tailscale only » binding** (listen on the 100.x address), wanted before `/mcp` is used from other devices.
3. **One token per client with scopes** (read / watchlists / drawings / alerts), listed and revocable in the popover. To
   discuss before any code.
4. **Android** (started 2026-12-31): app and widgets in their own repository, `C:\Dev\MyCharts-Android`. It uses `/api/signin`,
   `server:signInCode`, `?open=` and the `GET` routes above: changing one of them breaks it. Point 3 comes before its release.
   iOS: not planned.

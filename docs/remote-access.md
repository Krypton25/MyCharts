# Reaching MyCharts from another device

The PC running MyCharts is the **server**. The phone, tablet or other PC is the **client**.
Both go through **Tailscale**: a private, encrypted network between your own devices, free for personal use.
No port is opened on the router.

## 1. On the server PC (once)

1. **Install Tailscale**:
   - Windows: **Server** popover → *Install Tailscale (winget)*, or by hand: `winget install --id Tailscale.Tailscale -e`
   - macOS: the Mac App Store (*Tailscale*), or `brew install --cask tailscale`
   - Linux: `curl -fsSL https://tailscale.com/install.sh | sh`, then `sudo tailscale up`
   Then press the search button in the **Server** popover.
2. **Sign in** in the Tailscale window (browser), with the account the clients will use too.
3. **MyCharts** → **Server** → *Listen on*: **Home network + Tailscale** → **On** (green light).
   The popover shows the PC's `100.x.y.z` address and the token.
4. **Firewall**: if the system asks whether MyCharts may receive connections, allow it. If a client cannot reach
   the server, open the port to Tailscale addresses only:
   - Windows (PowerShell **as administrator**):
     ```powershell
     New-NetFirewallRule -DisplayName "MyCharts server (Tailscale)" -Direction Inbound -Protocol TCP -LocalPort 8765 -RemoteAddress 100.64.0.0/10 -Action Allow
     ```
   - macOS: System Settings → Network → Firewall → Options: MyCharts set to *Allow incoming connections*.
   - Linux with ufw: `sudo ufw allow in on tailscale0 to any port 8765 proto tcp` (no firewall active: nothing to do).
5. **Keep the server up**: Settings → System → Background → *Keep running in the system tray* (the menu bar on
   macOS). Closing the window then no longer stops the server. The computer must stay on (not asleep).

## 2. On each client (once per device)

1. **Install Tailscale**: Play Store (Android), App Store (iOS) or tailscale.com/download (Windows, macOS, Linux).
2. **Sign in with the same account** as the server PC, and leave Tailscale on.
3. Open the server's address, `http://100.x.y.z:8765`, then enter the token: the MyCharts web app opens (charts,
   watchlists, indicators, drawings). Easier: **🔗** next to the Tailscale address in the Server popover copies the link
   with the token, and **▦** shows it as a QR code to scan. The link opens everything: if you send it to yourself, delete the message
   afterwards. The browser keeps the token and removes it from the
   address.
   A web page cannot install Tailscale for the device: this step is always done by hand.

### What the web app shares with the PC

- **Shared, live**: watchlists, drawings, alerts, indicator scripts, saved screens. A change on one side shows on the
  other within a second.
- **Per device**: what you look at (tabs, grid, symbol, timeframe, the indicators of each chart, theme). The PC does not
  jump to the ticker you open on the phone. A new device starts from the PC's view.
- **Another browser or device**: on a connected one, Settings → System → *Connect another browser or device* makes a link and its
  QR code. It signs the other one in without the token, works once and expires after 5 minutes.
- **PC only**: profiles, API keys, server settings, cache and backups.
- If both sides change the same thing at the same instant, the first one wins and the other screen shows that result.
- The page reloads by itself when the PC app restarts, when the profile changes on the PC, or after the connection
  dropped (phone asleep).

## 3. Notifications with the page closed (optional)

The alerts of the PC can reach a phone whose screen is off. Browsers only allow it on an `https` address, which Tailscale
gives for free, to your own devices only.

1. **Name**: the names of the PC and of your Tailscale network end up in a public list of certificates. If the PC's name
   says too much, change it first in the Tailscale admin console (*Machines* → *Edit machine name*).
2. **Account**: admin console → [DNS](https://login.tailscale.com/admin/dns) → *HTTPS Certificates* → *Enable HTTPS*.
   Any browser will do, the phone's included.
3. **PC**: Server popover → search button → *Private https address*. It runs
   `tailscale serve --bg --tls-terminated-tcp=443 tcp://127.0.0.1:8765`.
4. **Phone**: open the new `https://….ts.net` address (link or QR code of the popover, or *Open the https address* in the Alerts panel of the old page: no token to type),
   then the Alerts panel → *Notifications* → *Test*, and lock the screen. On an iPhone (iOS 16.4 or later), add the page to
   the home screen first and open it from there.

The PC must be on, with MyCharts running. The message goes through the notification service of the browser (Google,
Mozilla, Apple or Microsoft), encrypted for the phone: that service sees when a message passes, not what it says. *New* token
stops them all; the popover lists the devices and removes one. If they come late, take the browser out of the battery savings of the phone.

## 4. Check

Open `http://100.x.y.z:8765` in the client's browser: the web app should ask for the token. Or from PowerShell:

```powershell
curl.exe http://100.x.y.z:8765/api/health
```

```powershell
curl.exe -H "Authorization: Bearer <token>" "http://100.x.y.z:8765/api/quotes?symbols=binance:BTCUSDT"
```

In PowerShell, type `curl.exe`: plain `curl` is another tool (`Invoke-WebRequest`).

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Timeout (`Failed to connect … after 21000 ms`) | Tailscale missing or off on the client, another account, or the server's firewall (step 1.4) |
| `tailscale ping 100.x.y.z` gets no answer | A Tailscale issue, not MyCharts: check both devices in the Tailscale admin console |
| `401` | Missing or wrong token (**New** in the popover makes another one: give it to every client again) |
| `403` « Not from another site » | The page or tool that calls the server is on another site: only the web client itself and programs may |
| `429` | Too many wrong tokens or requests. The right token always works, even then |
| Works on the PC, not elsewhere | *Listen on* is set to *This PC only*, or the firewall |
| The web app asks for the token again | **New** was pressed in the popover, or the browser's data was cleared |
| Keys, profiles, backup, the online switch are missing or greyed | Those are PC only |

## Without Tailscale on the client (optional)

The popover's Cloudflare tunnel (or Tailscale Funnel) gives a public `https://` address that works anywhere, with
nothing to install on the client. The server is then reachable from the Internet, and the token is its only
protection. Keep it for tests.

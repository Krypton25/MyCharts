# tools

Small helpers for this repository.

## Pattern scripts (`tools/patterns`)

The Pine sources of the built-in pattern indicators (`builtin:pat-*`). `src/renderer/src/lib/patternSuite.ts` is
generated from them; do not edit it by hand.

```powershell
python tools/patterns/build.py
npx prettier --write src/renderer/src/lib/patternSuite.ts
```

A `.src` file gets the shared blocks `common_inputs.txt` and `common_stats.txt` in place of its `//#INPUTS`,
`//#INPUTS_NOWAIT` and `//#STATS` lines; `candles.pine` is used as it is.

## App icons (`tools/make-icons.mjs`)

Makes `resources/icon.png`, `build/icon.png` and `build/icon.ico` from `resources/logo.svg`, drawn by Electron
itself (no image package). Run it again after changing the logo:

```powershell
npx electron tools/make-icons.mjs
```

`resources/logo-source.svg` is the logo as it was given (with its cream background); `logo.svg` is the same without
the background, so the corners of the icon are transparent. Keep `src/renderer/src/assets/logo.svg` a copy of it.

## Installer pictures (`tools/make-installer-art.mjs`)

Makes `build/installerSidebar.bmp` (164x314: finish page of the installer and pages of the uninstaller) and
`build/installerHeader.bmp` (150x57: top of the other pages) from `resources/logo.svg` and the Lexend font, drawn by
Electron. NSIS only reads 24-bit BMP, which the script writes itself. Run it again after changing the logo:

```powershell
npx electron tools/make-installer-art.mjs
```

## Writing a commit message of several lines

PowerShell runs each pasted line as its own command, so a `git commit -m "..."`
copied over several lines falls apart. Three ways out, from best to worst:

1. **A file** — the message of each version lives in `docs/commits`:

   ```powershell
   .\tools\commit.ps1 docs\commits\v3.12.txt      # add -All to stage everything
   ```

   which is just `git commit -F docs\commits\v3.12.txt`.

2. **A here-string**, when the message is not in a file yet. Paste the whole
   block at once (it is a single command, so the console waits for the closing
   `"@`):

   ```powershell
   $msg = @"
   v3.12: short subject line

   The body, as many lines as needed.
   "@
   $msg | git commit -F -
   ```

3. **Several `-m`**, each one becoming its own paragraph. No blank lines
   inside a paragraph, and it gets unreadable quickly:

   ```powershell
   git commit -m "subject" -m "first paragraph" -m "second paragraph"
   ```

## Filling in the past

- `add-commit-notes.ps1` attaches the file of each version to its commit as a
  **git note**. Nothing is rewritten, the hashes stay, and `git log --notes`
  shows them. This is the one to use.
- `rewrite-commit-messages.ps1 -Confirm` really rewrites the messages, so every
  commit it touches gets a new hash. Make `git branch backup-before-rewrite`
  first, and never do it on a branch someone else has pulled.

## smoke/ — render smoke test (outside Electron)

A typecheck does not see render loops (the blank window of v3.13). `tools/smoke` runs the renderer in a plain
browser with a fake `window.api` and Monaco stubbed:

```powershell
npx vite --config tools/smoke/vite.config.mjs
# then open http://localhost:5199/tools/smoke/index.html, or with Playwright for Python:
python tools/smoke/smoke.py
```

Errors that come from the fake API itself (a field it does not return) are not bugs of the app.

## Native broker check (`tools/check-rule-broker.mjs`)

Strategies built from rules are backtested by a native broker (`src/main/strategy/ruleBroker.ts`) instead of PineTS's broker
emulator. This plays the same signals through both, on series of the local cache (read-only: BTC / ETH / SHIB / XRP 4h,
BTC 1h, NVDA daily, as far as the cache has them), with several rule sets, settings and pyramiding 1 / 3, and lists any figure or
trade that differs. Cases where PineTS carries float-dust lots (a billion SHIB units) are set aside:
PineTS counts such a lot as an open trade, the native broker does not. Run it after upgrading PineTS or changing `ruleStrategyCode` / `ruleBroker.ts`:

```powershell
node tools/check-rule-broker.mjs
```

`tools/rule-broker/entry.ts` is what it bundles (with rolldown, already installed through electron-vite).

## Trade plan check (`tools/check-trade-plan.mjs`)

The stop, the targets and the scale-in steps have no PineTS counterpart. This check plays them against a second broker
written apart in the script, on prices drawn from a fixed seed (no cache, no network), and against a few cases worked
out by hand. Run it after a change of `ruleBroker.ts`:

```
node tools/check-trade-plan.mjs
```

## Paper trading check (`tools/check-paper.mjs`)

Cases worked out by hand: waiting orders, liquidation on a wick (the account stops at 0), a strategy followed live that
buys in parts, and a trade closed in several parts in the Journal. Run it after a change of `src/shared/paper.ts` or
`tradeResult.ts`:

```
node --no-warnings tools/check-paper.mjs
```

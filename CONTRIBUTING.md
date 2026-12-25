# Contributing

Thank you for looking. MyCharts is one person's project: small, focused changes are the easiest to accept. For anything
larger, open an issue first so that nobody works for nothing.

## Run it

Node.js 24 and npm 11.

```bash
npm install
npm run dev            # the app, on your real data folder
npm run dev:new-user   # the app as on a first launch, on a throwaway folder
```

`MYCHARTS_DATA_DIR=<folder>` starts it on another data folder, so that your own profile is never at risk.

## Before a pull request

- `npm run typecheck` and `npm run lint` pass.
- Say what you tried in the app, on which system, and what you did not try.
- Code, comments and texts are in English. Texts of the interface go in `src/renderer/src/i18n/`.
- Never rename the id of an included script (`builtin:*`) nor the title of one of its inputs: people's settings are saved under them.
- No new dependency without talking about it first.
- A change of `src/main/server/` is checked with `node tools/server-check.mjs` on a test instance ([docs/server.md](docs/server.md)).

## What cannot be accepted

- Real orders, accounts, telemetry, or a server run by the project.
- A data source whose terms forbid this use, or that needs a paid plan. A new source is added to `src/renderer/src/lib/providerDocs.ts` and, when it asks for a
  credit, to `src/renderer/src/lib/credits.ts`.
- Code copied from a closed or invite-only script, or whose licence does not fit the AGPL-3.0. Say where borrowed code comes from and keep its notice.
- Logos, fonts and pictures without a licence that allows them.

By contributing you agree that your work is published under the licence of the project, the [GNU AGPL-3.0](LICENSE) (MPL-2.0 for the
scripts of the NS suite).

Security problems: [SECURITY.md](SECURITY.md), not a public issue.

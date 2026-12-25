# Security

## Reporting a problem

Please **do not open a public issue** for a security problem. Use GitHub's private reporting instead: the **Security** tab of this
repository → **Report a vulnerability**. Only the maintainer sees it.

Useful in a report: the version (Settings > About), the system, the steps, and what an attacker gains. Please do not send
your profile, your database, a token or an API key: a made-up example is enough. Test on your own computer only, never on someone else's.

This is a one-person volunteer project: expect a first answer within a couple of weeks, and a fix as soon as reasonably possible. There is no reward programme.
Fixes go in the latest version only.

## What is worth reporting

- **The local server** (off by default): getting an answer that holds data without the token, reading a file it should not serve, calling a channel
  reserved to the PC, or running new code from another device.
- **Scripts** (Pine, JavaScript, TypeScript): leaving the isolated process, that is reading or writing files, reaching the network or starting a program.
- **AI agents**: doing more than the permissions of their token, or running a script nobody accepted.
- **The window**: a page, a news item, a script name or any downloaded data that runs code in the app.
- **Secrets**: a key or token written in clear where it should not be.

## Known limits, by design

- The server token opens everything the web client can do: there is one token, without scopes. Whoever holds it reads the active
  profile and changes it. *New* in the Server menu replaces it.
- On a home network the traffic is plain `http`. Prefer Tailscale, and never forward the port on a router.
- On Linux without a keyring, keys and tokens are stored in plain text in the data folder.
- Script isolation relies on Node's permission model and `vm`, which are not presented by Node as a wall against malicious code. Read a
  script from a stranger before running it.
- The installers are not code signed.

How it all works: [docs/server.md](docs/server.md).

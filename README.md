# Novion and CurrentFlo

The code behind Novion and CurrentFlo. Novion App (app.novionai.currentflo.com, the Cloudflare Worker `novion-app`)
is in `worker/` with its tests and a guarded deploy. Every other Novion and CurrentFlo Worker is in `workers/`, one
folder each: see [workers/README.md](workers/README.md).

This repo replaces editing the live Worker's files in place. The code lives here in many small files, changes are
tested before they go out, and a deploy can't silently overwrite a change someone else made live.

## Layout

| Path | What it is |
|---|---|
| `worker/src/` | The server: one file per module, exactly as the Worker runs them. `index.js` is the entry. |
| `worker/client/` | The browser app, split into ordered parts (`000-…js` to `990-boot.js`). The build joins them into `worker/src/client/app.txt`. |
| `worker/src/client/` | The page shell (`index.html`), styles (`styles.css`) and the kit that published apps use (`kit.txt`). |
| `worker/test/` | Unit suites that run the real engine against an in-memory database and a scripted model, plus browser suites that drive the real client in Chrome. |
| `worker/scripts/` | Build, pre-deploy check and test runner. |
| `worker/wrangler.jsonc` | Deploy settings: bindings, routes, placement. No secrets. |
| `worker/live.lock.json` | Fingerprints of what is live. The deploy compares against it. |
| `tools/live.mjs` | Keeps the repo and the live Worker in step (`status`, `pull`, `lock`). |
| `workers/` | Every other Novion and CurrentFlo Worker (35), each with its code and deploy settings. |
| `docs/` | How to work in the repo and how to deploy. |

## Everyday commands

```
npm install          # once
npm run build        # joins worker/client/*.js into the file the Worker serves
npm test             # unit suites
npm run test:browser # unit suites, then the browser suites (needs Chrome)
npm run check        # every module parses and every import resolves
```

## Deploying

See [docs/DEPLOY.md](docs/DEPLOY.md). In short: run the Deploy workflow on GitHub, or `npm run deploy` on a computer
that has the Cloudflare token. Both stop if the live Worker changed outside the repo; `npm run live:pull` brings that
change in.

## Rules that keep it safe

- No keys or passwords in the repo. Secrets live on Cloudflare (`VAULT_KEY`, `HUB_LINK_SECRET`, `MESH_BRIDGE_KEY`, `STUDY_KEY`), and so does `OWNER_ID`.
- This repo is public. Personal details (emails, account IDs, the owner's business line) were taken out; see workers/README.md for what to put back before deploying those Workers.
- New code goes in a new, focused file (a server module, or a client part) instead of growing the big ones.
- No template literals in server modules or client parts: plain strings only.

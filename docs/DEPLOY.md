# Deploying Novion App

The live Worker can be changed from more than one place: this repo, or a session that edits the Worker directly.
The lock file is what stops one from overwriting the other.

## The safe order, every time

1. `npm run build && npm run check && npm test`
2. `npm run live:status` asks Cloudflare for the live Worker and compares it with `worker/live.lock.json`.
   - "ok": live is what this repo last deployed (or last pulled). Go on.
   - "STOP": something was deployed outside the repo. Run `npm run live:pull`, read the diff with `git diff`,
     commit it, re-apply or merge your own change on top, and start again from step 1.
3. Deploy: `npm run deploy:push -w worker` (wrangler).
4. `npm run live:lock`, then commit `worker/live.lock.json`.

`npm run deploy` runs all four steps in that order. The Deploy workflow on GitHub does the same.

## What you need

- `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in the environment (or as repository secrets for the workflow).
  The token needs Workers Scripts: Edit on the account. Create it in the Cloudflare dashboard, under API Tokens.
  Never commit it.

## Without network access to Cloudflare

A session that can only reach Cloudflare through a connector saves the Worker's code to a file and passes it in:

```
node tools/live.mjs status --from-file /path/to/saved-worker-code.txt
node tools/live.mjs pull   --from-file /path/to/saved-worker-code.txt
```

## After a deploy

- Placement must stay on `aws:us-east-1` (it is set in `wrangler.jsonc`). If a deploy made another way reset it,
  set it again in the Worker's settings.
- Open the app and send one message as a smoke test.

## The first deploy from this repo

The Worker has always been uploaded as separate modules. `wrangler.jsonc` keeps that layout (`no_bundle`), and
`npm run deploy:dry -w worker` lists the 76 files it would upload. Compare that list with `worker/live.lock.json`
before the first real deploy.

## The preview: next.novionai.currentflo.com

Every push to a branch other than `main` runs the tests and deploys that branch to the preview Worker
`novion-app-next` (the `next` environment in `worker/wrangler.jsonc`). The preview has its own empty database
(`novion-next`), its own random secrets, no crons and no background workflow, so testing never touches real users
or real data. Try a change there, then merge to `main` and run the production Deploy.

## Deploying without wrangler (patch sets)

A session that reaches Cloudflare only through a connector can't upload the whole Worker. It sends a patch set
instead: `node tools/patchset.mjs --from-file <saved live code>` writes the few replacements that turn the live
Worker into this repo's build. The deploy side checks every file's fingerprint before and after applying it, so a
patch set never lands on a Worker that changed in the meantime.

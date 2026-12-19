# All Novion and CurrentFlo Workers

Every Cloudflare Worker behind Novion and CurrentFlo, copied from the live account on 2026-12-19.
Novion App itself (`novion-app`) lives in [`../worker`](../worker) with its tests and the guarded deploy.

Each folder has `src/` (the code exactly as it runs, apart from the redactions below) and `wrangler.jsonc`
(bindings, addresses, crons and placement read from the live Worker). Every `wrangler.jsonc` passes
`wrangler deploy --dry-run`.

| Worker | What it is | Address | Notes |
|---|---|---|---|
| `baby-novion` | babynovion.com. | babynovion.com | |
| `currentflo` | currentflo.com, the CRM, checkout and the team application pages. | currentflo.com, www.currentflo.com, crm.currentflo.com, checkout.currentflo.com, www.currentflo.com/crm*, currentflo.com/crm* | |
| `currentflo-brain` | The backend brain: studies the other databases. | (no public address) | |
| `currentflo-brain-view` | The 3D brain view. | www.currentflo.com/brain*, currentflo.com/brain* | |
| `currentflo-crm` | The first lead-intake CRM (retired). | (no public address) | |
| `currentflo-crm-app` | CRM app build. | (no public address) | assets not in repo yet |
| `currentflo-crm-plus` | The CRM with Novion built in (used by currentflo). | (no public address) | |
| `currentflo-healing` | healing.currentflo.com (Healing Center). | healing.currentflo.com | assets not in repo yet |
| `currentflo-leads` | leads.currentflo.com. | leads.currentflo.com | assets not in repo yet |
| `currentflo-nexus` | nexus.currentflo.com. | nexus.currentflo.com | assets not in repo yet |
| `currentflo-novamind` | novamind.currentflo.com. | novamind.currentflo.com | assets not in repo yet |
| `currentflo-team` | team.currentflo.com: staff dashboard. | team.currentflo.com | |
| `donation-agent` | The X donation bot (turned off Dec 13). | donatronxai.currentflo.com | |
| `gypsy` | Gypsy model worker. | (no public address) | |
| `hearing-live` | Hearing Live (used by the brain). | (no public address) | |
| `infinity-ai` | Infinity AI: the self-improving learning agent. | (no public address) | |
| `macro-brain` | Economics AI / Macro Brain (macro.currentflo.com). | macro.currentflo.com | |
| `novion` | novionai.currentflo.com. | novionai.currentflo.com | |
| `novion-app-devtest` | The test copy of Novion App. | (no public address) | |
| `novion-autopilot` | The autopilot copy of Novion (autopilot-beta.novion). | autopilot-beta.novion.currentflo.com | |
| `novion-data` | Novion Data: file storage the AI can read (data.novion.currentflo.com). | data.novion.currentflo.com | |
| `novion-downloads` | downloads.novion.currentflo.com: the desktop installers. | downloads.novion.currentflo.com | |
| `novion-face` | Face to Face AI (real-time video persona). | (no public address) | |
| `novion-hub` | Novion home and product sites: novion.currentflo.com, Trader, Console, API, Docs, Models, Brand, Playground. Pages come from KV. | novion.currentflo.com, trader.novion.currentflo.com, console.novion.currentflo.com, api.novion.currentflo.com, docs.novion.currentflo.com, models.novion.currentflo.com, brand.novion.currentflo.com, app.trade.novionai.currentflo.com, trade.novionai.currentflo.com, playground.currentflo.com | |
| `novion-lab` | Beta One: the learning-loop copy of Novion (beta.novion). | beta.novion.currentflo.com | |
| `novion-music` | Novion Music / Kundert Records catalog (owner only). | music.novion.currentflo.com | |
| `novion-staging` | An older staging copy of Novion App. | (no public address) | |
| `novion-tools` | security.novion and contact.novion pages. | security.novion.currentflo.com, contact.novion.currentflo.com | |
| `novion-trader` | Novion Trader: the trading bot. | (no public address) | |
| `novion-trader-alerts` | Trader alerts. | (no public address) | |
| `novion-training-data` | The public Training Data page. | novion.currentflo.com/training-data* | |
| `novion-xlightning` | XLightning bot runner. | currentflo.com/xlightning*, www.currentflo.com/xlightning* | |
| `owner-dashboard` | dashboard.owner.currentflo.com. | dashboard.owner.currentflo.com | |
| `plexus` | Plexus (plexus.currentflo.com). | plexus.currentflo.com | |
| `workers-hub` | An early hub listing the workers. | (no public address) | |

## Before deploying any of these from the repo

- Only `novion-app` has a guarded deploy (it refuses to overwrite live changes). These have not been switched over
  yet: deploying one replaces the live Worker with what is here, so pull from live first if in doubt.
- Secrets and plain variables are never in this repo. They stay on Cloudflare (`keep_vars` is on); each
  `wrangler.jsonc` lists their names at the top.
- Five Workers serve static files (`assets`) that the Cloudflare API can't download, so their `public/` folder is
  missing and a deploy fails on purpose instead of wiping the live site.
- Personal details were taken out because this repo is public. Before deploying the Worker in question, put the
  real values back from the live copy (or better, move them to a Cloudflare variable):
  - `*.workers.dev` addresses now say `ACCOUNT-SUBDOMAIN` (the account's subdomain is the owner's email name).
  - `novion-music`: the owner sign-in emails (`ALLOWED`).
  - `currentflo-brain`: the account IDs whose chats it studies (`OWNERS`).
  - `novion-lab`, `novion-staging`, `novion-autopilot`, `novion-app-devtest`: the owner account ID fallback and the
    owner's business line (now read from an `OWNER_BRIEF` variable).

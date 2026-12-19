// Keeps the repo and the live Worker in step, so two people (or two sessions) never overwrite each other.
//
//   node tools/live.mjs status              is the live Worker still what worker/live.lock.json says?
//   node tools/live.mjs pull                copy the live Worker into worker/src and worker/client, then update the lock
//   node tools/live.mjs lock                record the repo's current build as the live state (run right after a deploy)
//
// status and pull read the live Worker from Cloudflare and need two environment variables:
//   CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (a token that can read Workers scripts).
// Without network access, save the Worker's code to a file first (the Cloudflare "get worker code" result) and pass it:
//   node tools/live.mjs pull --from-file /path/to/saved.txt
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";

const root = new URL("../", import.meta.url).pathname;
const SRC = join(root, "worker/src"), LOCK = join(root, "worker/live.lock.json"), WORKER = "novion-app";
const fp = (text) => createHash("sha256").update(String(text).replace(/\n+$/, "")).digest("hex").slice(0, 16);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ""; };

// The Worker comes back as multipart/form-data: one part per module, named by its path.
export function parseMultipart(raw) {
  const text = typeof raw === "string" ? raw : Buffer.from(raw).toString("utf8");
  const nl = text.indexOf("\n"), boundary = text.slice(0, nl).replace(/\r$/, "");
  if (!boundary.startsWith("--")) throw new Error("that does not look like a Worker's multipart body");
  const files = {};
  for (let part of text.split(boundary).slice(1)) {
    if (part.startsWith("--")) break;
    part = part.replace(/^\r?\n/, "");
    const m = /\r?\n\r?\n/.exec(part); if (!m) continue;
    const head = part.slice(0, m.index), name = /name="([^"]+)"/.exec(head);
    if (!name) continue;
    files[name[1]] = part.slice(m.index + m[0].length).replace(/\r?\n$/, "");
  }
  return files;
}

async function fetchLive() {
  const from = arg("--from-file");
  if (from) return parseMultipart(readFileSync(from));
  const acct = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_API_TOKEN;
  if (!acct || !token) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, or pass --from-file <saved worker code>.");
  const res = await fetch("https://api.cloudflare.com/client/v4/accounts/" + acct + "/workers/scripts/" + WORKER + "/content/v2", { headers: { authorization: "Bearer " + token } });
  if (!res.ok) throw new Error("Cloudflare answered " + res.status + " when reading the live Worker.");
  return parseMultipart(Buffer.from(await res.arrayBuffer()));
}

const repoPrints = () => { const out = {}; for (const f of walk(SRC).sort()) out[f.slice(SRC.length + 1)] = fp(readFileSync(f, "utf8")); return out; };
const readLock = () => (existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, "utf8")).files : {});
const writeLock = (files) => { const sorted = {}; for (const k of Object.keys(files).sort()) sorted[k] = files[k]; writeFileSync(LOCK, JSON.stringify({ worker: WORKER, files: sorted }, null, 1) + "\n"); };
const diff = (a, b) => {
  const names = Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).sort(), out = [];
  for (const n of names) { if (a[n] === b[n]) continue; out.push(!(n in a) ? "added   " + n : !(n in b) ? "removed " + n : "changed " + n); }
  return out;
};

const cmd = process.argv[2];
if (cmd === "status") {
  const live = await fetchLive(), prints = {};
  for (const n of Object.keys(live)) prints[n] = fp(live[n]);
  const d = diff(readLock(), prints);
  if (!d.length) { console.log("ok: the live Worker matches worker/live.lock.json (" + Object.keys(prints).length + " files). Safe to deploy from the repo."); process.exit(0); }
  console.log("STOP: the live Worker changed outside this repo since the last lock:\n  " + d.join("\n  ") + "\nRun `node tools/live.mjs pull`, review the diff, commit it, then deploy.");
  process.exit(1);
} else if (cmd === "pull") {
  const live = await fetchLive(), before = repoPrints(), prints = {};
  for (const n of Object.keys(live)) {
    prints[n] = fp(live[n]);
    const p = join(SRC, n); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, live[n].replace(/\n+$/, "") + "\n");
  }
  for (const n of Object.keys(before)) if (!(n in live)) rmSync(join(SRC, n));
  execFileSync(process.execPath, [join(root, "worker/scripts/split-client.mjs")], { stdio: "inherit" });
  writeLock(prints);
  const d = diff(before, prints);
  console.log(d.length ? "pulled " + d.length + " change(s) from live:\n  " + d.join("\n  ") : "already up to date with live");
} else if (cmd === "lock") {
  execFileSync(process.execPath, [join(root, "worker/scripts/build-client.mjs")], { stdio: "inherit" });
  const prints = repoPrints(); writeLock(prints);
  console.log("locked " + Object.keys(prints).length + " files");
} else if (import.meta.url === "file://" + process.argv[1]) {
  console.log("usage: node tools/live.mjs status | pull | lock   [--from-file <saved worker code>]");
  process.exit(cmd ? 1 : 0);
}

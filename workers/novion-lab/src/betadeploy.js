// Beta One writer: lets Novion read and change THIS worker's own code (the Beta One copy) and nothing else.
// Every Cloudflare call goes through the live app's key-protected relay (/api/beta-relay), which holds the Cloudflare login
// and re-checks every rule on its side. This worker never receives a Cloudflare credential, and the relay's target is fixed
// to this worker, so these tools cannot touch novion-app (the live app) or any other worker. Promotion to live stays a manual yes.
// Rules: exact-match patches (each anchor must appear exactly once), new files must be .js, this file and the journal
// cannot be edited by Novion, every deploy is recorded in the learning journal, and beta_rollback undoes the last deploy.
import { clip } from "./util.js";
import { one } from "./db.js";
import { logEvent } from "./journal.js";

const TARGET = "novion-lab";                              // Beta One. The only script these tools will ever touch.
const PROTECTED = ["betadeploy.js", "journal.js", "mind.js"];        // the guard and the audit trail
const NAME_RE = /^[A-Za-z0-9_.\/-]{1,80}$/;
const MAX_PATCHES = 20, MAX_FIND = 20000, MAX_FILE = 200000, MAX_TOTAL = 400000;

async function viaRelay(env, op, payload) {
  if (!env.STUDY_KEY) throw new Error("Beta One writing needs the STUDY_KEY secret on this worker.");
  const base = env.STUDY_FEED_URL || "https://app.novionai.currentflo.com";
  let r;
  try { r = await fetch(base + "/api/beta-relay", { method: "POST", headers: { "x-study-key": env.STUDY_KEY, "content-type": "application/json" }, body: JSON.stringify(Object.assign({ op }, payload || {})) }); }
  catch (e) { throw new Error("Could not reach the relay: " + clip(String((e && e.message) || e), 120)); }
  let j = null; try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error("Relay " + r.status + (j && j.error ? ": " + j.error : ""));
  return j;
}

// Hourly health check from the study loop: proves the whole write path works end to end without changing anything.
export async function betaPing(env) {
  try {
    const r = await viaRelay(env, "status");
    await setMeta(env, "beta_relay", "ok at " + new Date().toISOString() + ", " + ((r.mods || []).length) + " modules, latest deployment " + ((r.deployments && r.deployments[0] && r.deployments[0].id) || "?"));
  } catch (e) {
    await setMeta(env, "beta_relay", "error at " + new Date().toISOString() + ": " + clip(String((e && e.message) || e), 160)).catch(() => {});
  }
}

// Early check so mistakes come back at once; the relay checks again on its side.
export function checkSpec(a) {
  a = a || {};
  const note = String(a.note || "").trim();
  if (note.length < 5 || note.length > 200) throw new Error("note is required (5 to 200 characters): say what the change does and why");
  const patches = Array.isArray(a.patches) ? a.patches : [], files = Array.isArray(a.files) ? a.files : [];
  if (!patches.length && !files.length) throw new Error("nothing to change: give patches and/or files");
  if (patches.length > MAX_PATCHES) throw new Error("too many patches (max " + MAX_PATCHES + "): ship smaller batches");
  let total = 0;
  const outP = patches.map((p) => {
    const file = String((p && p.file) || ""), find = String((p && p.find) || ""), rep = String((p && p.replace) == null ? "" : p.replace);
    if (!NAME_RE.test(file) || file.indexOf("..") >= 0 || file === "metadata") throw new Error("bad file name: " + file.slice(0, 60));
    if (PROTECTED.indexOf(file) >= 0) throw new Error(file + " is protected and cannot be edited by Novion");
    if (!find || find.length > MAX_FIND) throw new Error("each patch needs a non-empty find text up to " + MAX_FIND + " characters");
    total += find.length + rep.length;
    return { file, find, replace: rep };
  });
  const outF = files.map((f) => {
    const name = String((f && f.name) || ""), content = String((f && f.content) == null ? "" : f.content);
    if (!NAME_RE.test(name) || name.indexOf("..") >= 0 || name.indexOf("/") >= 0 || !/\.js$/.test(name)) throw new Error("new or replaced files must be top-level .js modules: " + name.slice(0, 60));
    if (PROTECTED.indexOf(name) >= 0) throw new Error(name + " is protected and cannot be edited by Novion");
    if (!content || content.length > MAX_FILE) throw new Error(name + " must have content up to " + MAX_FILE + " characters");
    total += content.length;
    return { name, content };
  });
  if (total > MAX_TOTAL) throw new Error("change is too large (max " + MAX_TOTAL + " characters in one deploy)");
  return { note, patches: outP, files: outF, dry: !!a.dry_run };
}

export const BETA_DEFS = [
  { name: "beta_status", group: "builder", description: "Beta One (this app's own worker): list its code modules with sizes and hashes, and its last deployments (ids, times, messages, version ids). Call before changing anything.", parameters: { type: "object", properties: {} } },
  { name: "beta_read", group: "builder", description: "Read the live code of one Beta One module (for example agent.js) so a patch can be written against the real text. Long files come back in pieces: pass offset to continue.", parameters: { type: "object", properties: { file: { type: "string" }, offset: { type: "number" }, limit: { type: "number", description: "characters, default 12000, max 30000" } }, required: ["file"] } },
  { name: "beta_deploy", group: "builder", description: "Write code to Beta One. patches: [{file, find, replace}] where find must appear exactly once in the live module; files: [{name, content}] adds or replaces a top-level .js module. note says what and why. Use dry_run true first to check every anchor without deploying. Cloudflare rejects code with syntax errors, so a bad upload changes nothing. It can only change Beta One, never the live app. If a deployed change misbehaves, call beta_rollback.", parameters: { type: "object", properties: { note: { type: "string" }, patches: { type: "array", items: { type: "object", properties: { file: { type: "string" }, find: { type: "string" }, replace: { type: "string" } }, required: ["file", "find", "replace"] } }, files: { type: "array", items: { type: "object", properties: { name: { type: "string" }, content: { type: "string" } }, required: ["name", "content"] } }, dry_run: { type: "boolean" } }, required: ["note"] } },
  { name: "beta_rollback", group: "builder", description: "Undo the last Beta One deploy by redeploying the version that was live before it. Give version_id (from beta_status or the deploy result) or leave it out to use the version recorded before the last beta_deploy.", parameters: { type: "object", properties: { version_id: { type: "string" } } } },
];

async function ensureMeta(env) { await env.DB.prepare("CREATE TABLE IF NOT EXISTS code_meta (k TEXT PRIMARY KEY, v TEXT)").run(); }
async function meta(env, k) { await ensureMeta(env); const r = await one(env, "SELECT v FROM code_meta WHERE k = ?", k); return r ? r.v : null; }
async function setMeta(env, k, v) { await ensureMeta(env); await env.DB.prepare("INSERT INTO code_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(v)).run(); }

export async function runBetaTool(env, user, name, a) {
  if (!user || user.guest) throw new Error("Beta One writing is only open to the signed-in owner.");
  a = a || {};
  if (name === "beta_status") return viaRelay(env, "status");
  if (name === "beta_read") {
    const file = String(a.file || "");
    if (!NAME_RE.test(file) || file.indexOf("..") >= 0) throw new Error("bad file name");
    const r = await viaRelay(env, "read", { file });
    if (r.text == null) throw new Error("module not found: " + file);
    const off = Math.max(0, Number(a.offset) || 0), lim = Math.max(500, Math.min(30000, Number(a.limit) || 12000));
    return { file, total_chars: r.text.length, offset: off, text: r.text.slice(off, off + lim), next_offset: off + lim < r.text.length ? off + lim : null };
  }
  if (name === "beta_deploy") {
    const spec = checkSpec(a);
    let r;
    try { r = await viaRelay(env, "deploy", spec); }
    catch (e) {
      if (!spec.dry) await logEvent(env, "deploy", "Beta One deploy failed: " + spec.note.slice(0, 100), "Nothing was changed.\nReason: " + clip(String((e && e.message) || e), 600)).catch(() => {});
      throw e;
    }
    if (spec.dry) return r;
    if (r.previous_version) await setMeta(env, "beta_prev_version", r.previous_version);
    const lines = ["Note: " + spec.note, "Changed: " + (r.changed || []).join(", "), "Previous version (rollback target): " + (r.previous_version || "unknown"), "Bindings unchanged: " + r.bindings_same];
    spec.patches.slice(0, 6).forEach((p) => lines.push("Patch in " + p.file + ": anchor " + clip(p.find, 80).replace(/\n/g, " ") + " (" + p.find.length + " -> " + p.replace.length + " chars)"));
    spec.files.forEach((f) => lines.push("File " + f.name + ": " + f.content.length + " chars"));
    await logEvent(env, "deploy", "Beta One deploy: " + spec.note.slice(0, 100), lines.join("\n")).catch(() => {});
    return Object.assign({ deployed: true, rollback: "beta_rollback" }, r);
  }
  if (name === "beta_rollback") {
    const v = String(a.version_id || (await meta(env, "beta_prev_version")) || "");
    if (!/^[0-9a-f-]{20,40}$/i.test(v)) throw new Error("no rollback version known: call beta_status and pass version_id");
    const r = await viaRelay(env, "rollback", { version_id: v });
    await logEvent(env, "deploy", "Beta One rolled back to " + v.slice(0, 8), "Redeployed version " + v + ". ok: " + r.ok).catch(() => {});
    return Object.assign({ rolled_back_to: v }, r);
  }
  throw new Error("unknown beta tool");
}

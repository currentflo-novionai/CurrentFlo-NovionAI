// Beta One relay: the only write path from the Beta One worker (novion-lab) to Cloudflare.
// The Cloudflare login stays in this app. Beta One never receives it; it sends a request signed with the shared study key,
// and this route runs one of four FIXED operations against ONE fixed script (novion-lab) through the Cloudflare connector:
// status, read a module, deploy exact-match patches / new .js files, or roll back. It cannot name another script, never
// returns a credential, and re-checks every rule here, so editing Beta One's own code cannot loosen them.
import { json, err, clip, sha256 } from "./util.js";
import { one } from "./db.js";
import { connectorPool } from "./mcp.js";
import { logRun } from "./devtools.js";

const TARGET = "novion-lab";                              // the only script this route will ever change
const PROTECTED = ["betadeploy.js", "journal.js"];        // Beta One's guard and audit trail
const NAME_RE = /^[A-Za-z0-9_.\/-]{1,80}$/;
const MAX_PATCHES = 20, MAX_FIND = 20000, MAX_FILE = 200000, MAX_TOTAL = 400000;

// These functions run inside Cloudflare's own sandbox (sent as text through the connector). __TARGET__ is filled in below.
const STATUS_FN = async () => {
  const base = "/accounts/" + accountId + "/workers/scripts/__TARGET__";
  const raw = String(await cloudflare.request({ method: "GET", path: base }));
  const bm = raw.match(/^--(\S+)/);
  if (!bm) throw new Error("unexpected response");
  const mods = [];
  for (const p of raw.split("--" + bm[1]).slice(1)) {
    if (!p.trim() || p.trim() === "--") continue;
    const he = p.search(/\r?\n\r?\n/);
    if (he < 0) continue;
    const nm = (p.slice(0, he).match(/name="([^"]+)"/) || [])[1];
    if (!nm || nm === "metadata") continue;
    let body = p.slice(he).replace(/^\r?\n\r?\n/, "");
    if (body.endsWith("\r\n")) body = body.slice(0, -2);
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
    mods.push({ name: nm, chars: body.length, hash: Array.from(d.slice(0, 6)).map((x) => x.toString(16).padStart(2, "0")).join("") });
  }
  const dep = await cloudflare.request({ method: "GET", path: base + "/deployments" });
  const deployments = ((dep.result && dep.result.deployments) || []).slice(0, 4).map((x) => ({ id: x.id, created: x.created_on, message: x.annotations && x.annotations["workers/message"], versions: (x.versions || []).map((v) => v.version_id) }));
  return { mods, deployments };
};

const READ_FN = async (want) => {
  const raw = String(await cloudflare.request({ method: "GET", path: "/accounts/" + accountId + "/workers/scripts/__TARGET__" }));
  const bm = raw.match(/^--(\S+)/);
  if (!bm) throw new Error("unexpected response");
  for (const p of raw.split("--" + bm[1]).slice(1)) {
    if (!p.trim() || p.trim() === "--") continue;
    const he = p.search(/\r?\n\r?\n/);
    if (he < 0) continue;
    const nm = (p.slice(0, he).match(/name="([^"]+)"/) || [])[1];
    if (nm !== want) continue;
    let body = p.slice(he).replace(/^\r?\n\r?\n/, "");
    if (body.endsWith("\r\n")) body = body.slice(0, -2);
    return { name: nm, text: body };
  }
  return { name: want, text: null };
};

const DEPLOY_FN = async (spec) => {
  const base = "/accounts/" + accountId + "/workers/scripts/__TARGET__";
  const raw = String(await cloudflare.request({ method: "GET", path: base }));
  const bm = raw.match(/^--(\S+)/);
  if (!bm) throw new Error("unexpected response reading the script");
  const parts = [];
  for (const p of raw.split("--" + bm[1]).slice(1)) {
    if (!p.trim() || p.trim() === "--") continue;
    const he = p.search(/\r?\n\r?\n/);
    if (he < 0) continue;
    const nm = (p.slice(0, he).match(/name="([^"]+)"/) || [])[1];
    if (!nm || nm === "metadata") continue;
    let body = p.slice(he).replace(/^\r?\n\r?\n/, "");
    if (body.endsWith("\r\n")) body = body.slice(0, -2);
    parts.push({ name: nm, body });
  }
  const byName = {};
  parts.forEach((x) => { byName[x.name] = x; });
  const changed = {};
  for (const pt of spec.patches) {
    const part = byName[pt.file];
    if (!part) throw new Error("module not found: " + pt.file);
    const n = part.body.split(pt.find).length - 1;
    if (n !== 1) throw new Error("anchor must appear exactly once, found " + n + " in " + pt.file + ": " + pt.find.slice(0, 60));
    part.body = part.body.replace(pt.find, () => pt.replace);
    changed[pt.file] = true;
  }
  for (const f of spec.files) {
    if (byName[f.name]) { byName[f.name].body = f.content; }
    else { const np = { name: f.name, body: f.content }; parts.push(np); byName[f.name] = np; }
    changed[f.name] = true;
  }
  const dep = await cloudflare.request({ method: "GET", path: base + "/deployments" });
  const prev = ((dep.result && dep.result.deployments) || [])[0] || {};
  const prevVersion = prev.versions && prev.versions[0] ? prev.versions[0].version_id : null;
  if (spec.dry) return { dry_run: true, would_change: Object.keys(changed), anchors_ok: true, previous_deployment: prev.id || null, previous_version: prevVersion };
  const st = (await cloudflare.request({ method: "GET", path: base + "/settings" })).result;
  const meta = { main_module: "index.js", compatibility_date: st.compatibility_date, compatibility_flags: st.compatibility_flags || [], bindings: (st.bindings || []).filter((b) => b.type !== "secret_text"), keep_bindings: ["secret_text"], annotations: { "workers/message": String(spec.note).slice(0, 200) } };
  ["usage_model", "limits", "placement", "observability", "logpush", "tags", "tail_consumers"].forEach((k) => { if (st[k] != null) meta[k] = st[k]; });
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
  for (const x of parts) form.append(x.name, new Blob([x.body], { type: /\.js$/.test(x.name) ? "application/javascript+module" : "text/plain" }), x.name);
  const put = await cloudflare.request({ method: "PUT", path: base, body: form });
  const st2 = (await cloudflare.request({ method: "GET", path: base + "/settings" })).result;
  const names = (a) => (a || []).map((b) => b.name + ":" + b.type).sort().join(",");
  return { ok: !!put.success, changed: Object.keys(changed), previous_deployment: prev.id || null, previous_version: prevVersion, bindings_same: names(st.bindings) === names(st2.bindings) };
};

const ROLLBACK_FN = async (versionId) => {
  const base = "/accounts/" + accountId + "/workers/scripts/__TARGET__";
  const r = await cloudflare.request({ method: "POST", path: base + "/deployments", body: { strategy: "percentage", versions: [{ percentage: 100, version_id: versionId }], annotations: { "workers/message": "Rollback by Novion" } } });
  return { ok: !!r.success, deployment: r.result && r.result.id };
};

function codeFor(fn, arg) {
  const src = fn.toString().split("__TARGET__").join(TARGET);
  return "async () => { return await (" + src + ")(" + JSON.stringify(arg === undefined ? null : arg) + "); }";
}
function parseResult(text) {
  try { return JSON.parse(text); } catch {}
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

// Checks everything about a change request before any code is sent anywhere.
function checkSpec(a) {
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


async function sameKey(a, b) {
  const x = await sha256(String(a)), y = await sha256(String(b));
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

// pool is injectable for tests; in production it is the connector pool.
export async function betaRelay(env, req, pool) {
  const key = env.STUDY_KEY;
  if (!key || String(key).length < 24) return err("Not found", 404);
  if (req.method !== "POST") return err("Not found", 404);
  const given = req.headers.get("x-study-key") || "";
  if (!given || !(await sameKey(given, key))) return err("Not found", 404);
  const text = await req.text();
  if (text.length > 700000) return err("Request too large", 413);
  let b; try { b = JSON.parse(text); } catch { return err("Bad JSON", 400); }
  let code, label;
  try {
    if (b.op === "status") { code = codeFor(STATUS_FN); label = "status"; }
    else if (b.op === "read") {
      const f = String(b.file || "");
      if (!NAME_RE.test(f) || f.indexOf("..") >= 0 || f === "metadata") return err("Bad file name", 400);
      code = codeFor(READ_FN, f); label = "read";
    } else if (b.op === "deploy") { code = codeFor(DEPLOY_FN, checkSpec(b)); label = "deploy"; }
    else if (b.op === "rollback") {
      const v = String(b.version_id || "");
      if (!/^[0-9a-f-]{20,40}$/i.test(v)) return err("Bad version id", 400);
      code = codeFor(ROLLBACK_FN, v); label = "rollback";
    } else return err("Unknown operation", 400);
  } catch (e) { return err(String((e && e.message) || e), 400); }
  const owner = env.OWNER_ID || "";
  const conn = await one(env, "SELECT * FROM connectors WHERE preset = 'cloudflare' AND enabled = 1 AND user_id = ? ORDER BY updated DESC LIMIT 1", owner);
  if (!conn) return err("No Cloudflare connector is connected in this app", 409);
  const p = pool || connectorPool(env);
  const t0 = Date.now();
  try {
    const r = await p.call(conn, "execute", { code, truncate: false });
    await logRun(env, { id: conn.user_id }, null, { label: "beta-relay " + label, kind: "connector", ok: r.ok, ms: Date.now() - t0, output: r.ok ? "" : r.text }).catch(() => {});
    if (!r.ok) return err("Cloudflare said: " + clip(String(r.text), 400), 502);
    const data = parseResult(String(r.text));
    if (!data) return err("Unreadable reply from Cloudflare", 502);
    return json(data);
  } catch (e) {
    await logRun(env, { id: conn.user_id }, null, { label: "beta-relay " + label, kind: "connector", ok: false, ms: Date.now() - t0, output: String((e && e.message) || e) }).catch(() => {});
    return err("Connector failed: " + clip(String((e && e.message) || e), 200), 502);
  } finally { if (!pool) { try { await p.closeAll(); } catch {} } }
}
export const _test = { codeFor, DEPLOY_FN, STATUS_FN, READ_FN, ROLLBACK_FN };

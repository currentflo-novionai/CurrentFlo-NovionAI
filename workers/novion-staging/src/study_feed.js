// Read-only code feed for the Novion learning lab.
// The lab asks this route for the app's own source. The route reads it through the Cloudflare connector
// the app already has. Everything it can do is fixed here: GET one named worker script, return its modules.
// It never accepts code from the caller, never writes, and does nothing without the STUDY_KEY secret.
import { json, err, sha256 } from "./util.js";
import { one } from "./db.js";
import { connectorPool } from "./mcp.js";
import { logRun } from "./devtools.js";

const TARGET = "novion-app";           // the only script this route will ever read
const MAX_BATCH = 8;                   // modules per request
const NAME_RE = /^[A-Za-z0-9_.\/-]{1,80}$/;

// These two functions run inside Cloudflare's own sandbox (sent as text). They only issue a GET.
const LIST_FN = async () => {
  const raw = await cloudflare.request({ method: "GET", path: "/accounts/" + accountId + "/workers/scripts/__TARGET__" });
  const bm = raw.match(/^--(\S+)/);
  if (!bm) throw new Error("unexpected response");
  const out = [];
  for (const p of raw.split("--" + bm[1]).slice(1)) {
    if (!p.trim() || p.trim() === "--") continue;
    const he = p.search(/\r?\n\r?\n/);
    if (he < 0) continue;
    const nm = (p.slice(0, he).match(/name="([^"]+)"/) || [])[1];
    if (!nm || nm === "metadata") continue;
    let body = p.slice(he).replace(/^\r?\n\r?\n/, "");
    if (body.endsWith("\r\n")) body = body.slice(0, -2);
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
    out.push({ name: nm, len: body.length, hash: Array.from(d.slice(0, 12)).map((x) => x.toString(16).padStart(2, "0")).join("") });
  }
  return { mods: out };
};

const FETCH_FN = async (want) => {
  const raw = await cloudflare.request({ method: "GET", path: "/accounts/" + accountId + "/workers/scripts/__TARGET__" });
  const bm = raw.match(/^--(\S+)/);
  if (!bm) throw new Error("unexpected response");
  const out = {};
  for (const p of raw.split("--" + bm[1]).slice(1)) {
    if (!p.trim() || p.trim() === "--") continue;
    const he = p.search(/\r?\n\r?\n/);
    if (he < 0) continue;
    const nm = (p.slice(0, he).match(/name="([^"]+)"/) || [])[1];
    if (!nm || nm === "metadata" || want.indexOf(nm) < 0) continue;
    let body = p.slice(he).replace(/^\r?\n\r?\n/, "");
    if (body.endsWith("\r\n")) body = body.slice(0, -2);
    out[nm] = body;
  }
  return { mods: out };
};

export function listCode() { return LIST_FN.toString().split("__TARGET__").join(TARGET); }
export function fetchCode(names) { return "async () => { const WANT = " + JSON.stringify(names) + "; return await (" + FETCH_FN.toString().split("__TARGET__").join(TARGET) + ")(WANT); }"; }

async function sameKey(a, b) {
  const x = await sha256(String(a)), y = await sha256(String(b));
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

function parseResult(text) {
  try { return JSON.parse(text); } catch {}
  const i = text.indexOf("{"), j = text.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(text.slice(i, j + 1)); } catch {} }
  return null;
}

export async function studyFeed(env, req) {
  const key = env.STUDY_KEY;
  if (!key || String(key).length < 24) return err("Not found", 404);
  if (req.method !== "GET") return err("Not found", 404);
  const given = req.headers.get("x-study-key") || "";
  if (!given || !(await sameKey(given, key))) return err("Not found", 404);
  const url = new URL(req.url);
  const m = url.searchParams.get("m");
  let code;
  if (!m) code = listCode();
  else {
    const names = m.split(",").filter(Boolean);
    if (!names.length || names.length > MAX_BATCH || names.some((n) => !NAME_RE.test(n) || n.indexOf("..") >= 0)) return err("Bad module list", 400);
    code = fetchCode(names);
  }
  const conn = await one(env, "SELECT * FROM connectors WHERE preset = 'cloudflare' AND enabled = 1 ORDER BY updated DESC LIMIT 1");
  if (!conn) return err("No Cloudflare connector is connected in this app", 409);
  const pool = connectorPool(env);
  const t0 = Date.now();
  try {
    const r = await pool.call(conn, "execute", { code, truncate: false });
    await logRun(env, { id: conn.user_id }, null, { label: "study-feed " + (m ? "modules" : "list"), kind: "connector", ok: r.ok, ms: Date.now() - t0, output: r.ok ? "" : r.text }).catch(() => {});
    if (!r.ok) return err("Cloudflare connector error: " + String(r.text).slice(0, 200), 502);
    const data = parseResult(r.text);
    if (!data || !data.mods) return err("Unreadable connector reply", 502);
    return json(data);
  } catch (e) {
    await logRun(env, { id: conn.user_id }, null, { label: "study-feed", kind: "connector", ok: false, ms: Date.now() - t0, output: String(e && e.message || e) }).catch(() => {});
    return err("Connector failed: " + String(e && e.message || e).slice(0, 200), 502);
  } finally { try { await pool.closeAll(); } catch {} }
}

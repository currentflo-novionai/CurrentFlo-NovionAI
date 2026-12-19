// Self-study loop (read-only). Watches the target worker's code, records what changed, and writes
// lessons about how the code is being changed. It never edits or deploys anything.
import { all, one, run } from "./db.js";
import { logCycle, enrichPending } from "./journal.js";
import { betaPing } from "./betadeploy.js";
import { mindCycle } from "./mind.js";

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS code_meta (k TEXT PRIMARY KEY, v TEXT)",
  "CREATE TABLE IF NOT EXISTS code_snap (path TEXT PRIMARY KEY, hash TEXT, body TEXT, ts INTEGER)",
  "CREATE TABLE IF NOT EXISTS code_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, path TEXT, added INTEGER, removed INTEGER, excerpt TEXT, studied INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS code_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, note TEXT, studied INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS code_lessons (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, text TEXT, basis TEXT)",
];
let ready = false;
async function ensure(env) { if (ready) return; await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))); ready = true; }
async function getMeta(env, k) { const r = await one(env, "SELECT v FROM code_meta WHERE k = ?", k); return r ? r.v : null; }
async function setMeta(env, k, v) { await run(env, "INSERT INTO code_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v)); }

async function sha(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Count-based line diff: good enough to show what a patch added and removed.
export function lineDiff(oldS, newS) {
  const o = oldS.split("\n"), n = newS.split("\n");
  const cnt = new Map();
  o.forEach((l) => cnt.set(l, (cnt.get(l) || 0) + 1));
  const added = [];
  const left = new Map(cnt);
  let prev = "";
  n.forEach((l) => {
    const c = left.get(l) || 0;
    if (c > 0) { left.set(l, c - 1); prev = l; } else { added.push({ line: l, after: prev }); prev = l; }
  });
  const removed = [];
  const nc = new Map();
  n.forEach((l) => nc.set(l, (nc.get(l) || 0) + 1));
  o.forEach((l) => { const c = nc.get(l) || 0; if (c > 0) nc.set(l, c - 1); else removed.push(l); });
  return { added, removed };
}

function excerptOf(d) {
  const out = [];
  let last = null;
  d.added.slice(0, 60).forEach((a) => {
    if (a.after !== last) out.push("@ after: " + a.after.trim().slice(0, 110));
    last = a.line;
    out.push("+ " + a.line.slice(0, 180));
  });
  d.removed.slice(0, 20).forEach((l) => out.push("- " + l.slice(0, 180)));
  return out.join("\n").slice(0, 5000);
}

// Reads the app's code through the app's own read-only /api/study-feed route (needs the STUDY_KEY secret).
async function feedGet(env, q) {
  const base = env.STUDY_FEED_URL || "https://app.novionai.currentflo.com";
  const r = await fetch(base + "/api/study-feed" + q, { headers: { "x-study-key": env.STUDY_KEY } });
  if (!r.ok) { let m = ""; try { m = (await r.json()).error || ""; } catch {} throw new Error("feed HTTP " + r.status + (m ? ": " + m : "")); }
  return r.json();
}

let feedPending = 0;
async function fetchViaFeed(env) {
  const list = await feedGet(env, "");
  const fhs = await all(env, "SELECT k, v FROM code_meta WHERE k LIKE 'fh:%'");
  const have = {};
  fhs.forEach((r) => { have[r.k.slice(3)] = r.v; });
  const need = (list.mods || []).filter((m) => have[m.name] !== m.hash);
  const take = need.slice(0, 6);
  feedPending = need.length - take.length;
  const mods = {};
  if (take.length) {
    const got = await feedGet(env, "?m=" + take.map((m) => encodeURIComponent(m.name).replace(/%2F/g, "/")).join(","));
    for (const m of take) if (got.mods && got.mods[m.name] != null) { mods[m.name] = got.mods[m.name]; await setMeta(env, "fh:" + m.name, m.hash); }
  }
  return mods;
}

async function fetchTarget(env) {
  const name = env.STUDY_TARGET || "novion-app";
  const r = await fetch("https://api.cloudflare.com/client/v4/accounts/" + env.CF_ACCOUNT_ID + "/workers/scripts/" + name, { headers: { authorization: "Bearer " + env.CF_API_TOKEN } });
  if (!r.ok) throw new Error("Cloudflare answered HTTP " + r.status + " when reading " + name);
  const raw = await r.text();
  const bm = raw.match(/^--(\S+)/);
  if (!bm) throw new Error("Unexpected response reading " + name);
  const mods = {};
  raw.split("--" + bm[1]).slice(1).forEach((p) => {
    if (!p.trim() || p.trim() === "--") return;
    const he = p.search(/\r?\n\r?\n/);
    if (he < 0) return;
    const nm = (p.slice(0, he).match(/name="([^"]+)"/) || [])[1];
    if (!nm || nm === "metadata") return;
    let body = p.slice(he).replace(/^\r?\n\r?\n/, "");
    if (body.endsWith("\r\n")) body = body.slice(0, -2);
    mods[nm] = body;
  });
  return mods;
}

async function writeLessons(env, changes, notes) {
  const parts = [];
  notes.forEach((n) => parts.push("NOTE (what the engineer said they did and why): " + n.note));
  changes.forEach((c) => parts.push("CHANGE in " + c.path + " (+" + c.added + "/-" + c.removed + "):\n" + (c.excerpt || "").slice(0, 1800)));
  const prompt = "You study how an engineer changes a Cloudflare Worker codebase. Below are notes and code changes. Write 1 to 4 short, concrete lessons about HOW they work (patterns, checks, ordering, safety habits) that another coder could copy. One lesson per line, starting with '- '. Max 30 words each. No lessons about the product itself.\n\n" + parts.join("\n\n").slice(0, 9000);
  const res = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "user", content: prompt }], max_tokens: 400 });
  const text = String((res && (res.response || res.result)) || "");
  return text.split("\n").map((l) => l.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim()).filter((l) => l.length > 15 && l.length < 300).slice(0, 4);
}

export async function studyStatus(env) {
  await ensure(env);
  const started = Number(await getMeta(env, "started")) || 0;
  const days = started ? Math.floor((Date.now() - started) / 86400000) : 0;
  return { status: await getMeta(env, "status"), started, day: days, learning_until: started ? started + 30 * 86400000 : 0, phase: started && Date.now() >= started + 30 * 86400000 ? "ready-for-review" : "learning" };
}

export async function studyDue(env, ctx, force) {
  await ensure(env);
  if (!(await getMeta(env, "started"))) await setMeta(env, "started", Date.now());
  const last = Number(await getMeta(env, "last_run")) || 0;
  if (!force && Date.now() - last < 50 * 60000) return;
  await setMeta(env, "last_run", Date.now());
  await betaPing(env);
  await mindCycle(env);
  const viaFeed = !!env.STUDY_KEY;
  const haveToken = viaFeed || !!(env.CF_API_TOKEN && env.CF_ACCOUNT_ID);
  if (haveToken) {
    try {
      const mods = viaFeed ? await fetchViaFeed(env) : await fetchTarget(env);
      const hadSnap = await one(env, "SELECT COUNT(*) AS n FROM code_snap");
      const first = viaFeed ? (await getMeta(env, "baseline")) !== "1" : (!hadSnap || !hadSnap.n);
      let changed = 0;
      for (const path of Object.keys(mods)) {
        const body = mods[path], h = await sha(body);
        const old = await one(env, "SELECT hash, body FROM code_snap WHERE path = ?", path);
        if (old && old.hash === h) continue;
        if (!first && old && old.body != null) {
          const d = lineDiff(old.body, body);
          if (d.added.length || d.removed.length) { await run(env, "INSERT INTO code_changes (ts, path, added, removed, excerpt) VALUES (?, ?, ?, ?, ?)", Date.now(), path, d.added.length, d.removed.length, excerptOf(d)); changed++; }
        } else if (!first && !old) await run(env, "INSERT INTO code_changes (ts, path, added, removed, excerpt) VALUES (?, ?, ?, ?, ?)", Date.now(), path, body.split("\n").length, 0, "(new module)");
        await run(env, "INSERT INTO code_snap (path, hash, body, ts) VALUES (?, ?, ?, ?) ON CONFLICT(path) DO UPDATE SET hash = excluded.hash, body = excluded.body, ts = excluded.ts", path, h, body.length < 1500000 ? body : null, Date.now());
      }
      if (viaFeed && first && !feedPending) await setMeta(env, "baseline", "1");
      await setMeta(env, "status", (first ? (feedPending ? "baseline in progress, " + feedPending + " module(s) left" : "baseline saved") : changed + " module(s) changed") + " at " + new Date().toISOString());
    } catch (e) { await setMeta(env, "status", "error: " + String((e && e.message) || e).slice(0, 200)); }
  } else await setMeta(env, "status", "waiting for STUDY_KEY (or CF_API_TOKEN); learning from logged notes only");
  const changes = await all(env, "SELECT id, path, added, removed, excerpt FROM code_changes WHERE studied = 0 ORDER BY id LIMIT 6");
  const notes = await all(env, "SELECT id, note FROM code_notes WHERE studied = 0 ORDER BY id LIMIT 6");
  if (!changes.length && !notes.length) { await enrichPending(env).catch(() => {}); return; }
  let aiLs = [], aiErr = "";
  try {
    if (Date.now() < (Number(await getMeta(env, "ai_retry_after")) || 0)) throw new Error("AI allowance used up; retrying later");
    aiLs = await writeLessons(env, changes, notes);
  } catch (e) {
    aiErr = String((e && e.message) || e).slice(0, 160);
    if (/4006|allocation|quota|limit/i.test(aiErr)) await setMeta(env, "ai_retry_after", Date.now() + 3 * 3600000);
  }
  try {
    const jr = await logCycle(env, changes, notes, aiLs, aiErr);
    const basis = changes.map((c) => c.path).concat(notes.length ? ["notes"] : []).join(",").slice(0, 200);
    for (const t of jr.lessons) await run(env, "INSERT INTO code_lessons (ts, text, basis) VALUES (?, ?, ?)", Date.now(), t, basis);
    for (const c of changes) await run(env, "UPDATE code_changes SET studied = 1 WHERE id = ?", c.id);
    for (const n of notes) await run(env, "UPDATE code_notes SET studied = 1 WHERE id = ?", n.id);
    if (aiErr) await setMeta(env, "status", "lessons written by rules, AI unavailable: " + aiErr + " at " + new Date().toISOString());
  } catch (e) { await setMeta(env, "status", "lesson error: " + String((e && e.message) || e).slice(0, 160)); }
  await enrichPending(env).catch(() => {});
}

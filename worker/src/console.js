// Novion Console: API keys + an OpenAI-compatible endpoint (/v1/chat/completions, /v1/models) + a small dashboard (/console).
// Keys are stored as SHA-256 hashes (shown once). Each key runs on its owner's own models and providers.
import { json, err, body, uid, now, randomToken, sha256 } from "./util.js";
import { all, one, run } from "./db.js";
import { complete, completeStream, modelList } from "./llm.js";

const EVALS = [
  { id: "echo", p: "Reply with exactly the word: pong", ok: function (o) { return /^\W*pong\W*$/i.test(o.trim()); } },
  { id: "math", p: "What is 17*23? Answer with just the number.", ok: function (o) { return /\b391\b/.test(o); } },
  { id: "js_function", p: "Write a JavaScript function isPalindrome(s) that returns true if s reads the same backwards. Code only.", ok: function (o) { return /isPalindrome/.test(o) && /(function|=>)/.test(o) && /reverse|for|while|===/.test(o); } },
  { id: "py_fizzbuzz", p: "Write a Python function fizzbuzz(n) that prints FizzBuzz for 1..n. Code only.", ok: function (o) { return /def\s+fizzbuzz/.test(o) && /FizzBuzz/.test(o) && /%/.test(o); } },
  { id: "json_only", p: "Return only valid JSON with keys name (string) and age (number) for a person named Sam aged 30.", ok: function (o) { const j = jsonOf(o); return !!j && j.name === "Sam" && Number(j.age) === 30; } },
  { id: "cloudflare", p: "In one sentence, what is a Cloudflare Worker?", ok: function (o) { return /worker/i.test(o) && /(edge|serverless|javascript|cloud)/i.test(o); } },
  { id: "sql", p: "Write a SQL query that counts users per country from table users(country). SQL only.", ok: function (o) { return /group\s+by/i.test(o) && /count\s*\(/i.test(o); } },
  { id: "regex", p: "Give a JavaScript regex that matches a 5-digit US ZIP code. Output only the regex.", ok: function (o) { try { let s = o.trim().replace(/[\x60]/g, "").split("\n")[0].trim(); const m = s.match(/^\/(.+)\/[a-z]*$/); if (m) s = m[1]; const re = new RegExp(s); return re.test("97038") && !re.test("9703"); } catch (e) { return false; } } },
  { id: "bugfix", p: "Fix the bug and return only the corrected code: function add(a, b) { return a - b }", ok: function (o) { return /a\s*\+\s*b/.test(o) && !/a\s*-\s*b/.test(o); } },
  { id: "format", p: "List exactly three fruits, comma-separated, lowercase, no other text.", ok: function (o) { const p = o.trim().replace(/\.$/, "").split(","); return p.length === 3 && p.every(function (x) { return /^[a-z ]+$/.test(x.trim()) && x.trim().length > 2; }); } },
  { id: "reasoning", p: "A bat and a ball cost 1.10 dollars in total. The bat costs 1 dollar more than the ball. How many cents does the ball cost? Answer with just the number.", ok: function (o) { return /^\D*5\D*$/.test(o.trim()); } },
  { id: "short_summary", p: "Summarize in under 15 words: Cloudflare Workers run JavaScript at the edge close to users, reducing latency and removing server management.", ok: function (o) { const n = o.trim().split(/\s+/).length; return n > 2 && n < 15; } },
];
function jsonOf(o) { const a = o.indexOf("{"), b = o.lastIndexOf("}"); if (a < 0 || b < a) return null; try { return JSON.parse(o.slice(a, b + 1)); } catch (e) { return null; } }
async function runEvals(env, userId) {
  const runId = uid("ev"), ts = now(), results = [];
  for (let i = 0; i < EVALS.length; i += 4) {
    const rs = await Promise.all(EVALS.slice(i, i + 4).map(async function (t) {
      const t0 = now(); let out = "", pass = 0;
      try {
        out = await Promise.race([complete(env, userId, "You are a precise assistant. Follow the instruction exactly.", t.p, { max_tokens: 400, effort: "low" }), new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, 45000); })]);
        pass = t.ok(String(out)) ? 1 : 0;
      } catch (e) { out = "ERROR: " + String(e && e.message || e).slice(0, 200); }
      return { task: t.id, pass: pass, ms: now() - t0, out: String(out).slice(0, 500) };
    }));
    rs.forEach(function (r) { results.push(r); });
  }
  for (const r of results) await run(env, "INSERT INTO evals (run_id, ts, task, pass, ms, out) VALUES (?, ?, ?, ?, ?, ?)", runId, ts, r.task, r.pass, r.ms, r.out);
  return { run_id: runId, passed: results.filter(function (r) { return r.pass; }).length, total: results.length };
}
const MAX_KEYS = 5;
const DEFAULT_DAILY = 500;
const MAX_MSGS = 60;
const MAX_CHARS = 60000;
let ready = false;
const MINUTE = {};
const PER_MINUTE = 30;

async function schema(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS console_keys (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, prefix TEXT, hash TEXT UNIQUE, daily_limit INTEGER, created INTEGER, last_used INTEGER, revoked INTEGER DEFAULT 0)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS console_keys_user ON console_keys(user_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS evals (run_id TEXT, ts INTEGER, task TEXT, pass INTEGER, ms INTEGER, out TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS console_usage (key_id TEXT, day TEXT, requests INTEGER DEFAULT 0, tokens INTEGER DEFAULT 0, errors INTEGER DEFAULT 0, PRIMARY KEY (key_id, day))"),
  ]);
  ready = true;
}

function hex(u8) { return Array.from(u8, function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }
function today() { return new Date().toISOString().slice(0, 10); }
function cors(res) {
  const h = new Headers(res.headers);
  h.set("access-control-allow-origin", "*");
  h.set("access-control-allow-headers", "authorization, content-type");
  h.set("access-control-allow-methods", "GET, POST, OPTIONS");
  return new Response(res.body, { status: res.status, headers: h });
}
function oaiErr(msg, status, type) {
  return cors(json({ error: { message: msg, type: type || "invalid_request_error", code: status } }, status));
}

// ---- Public API (Bearer nvn_...) ------------------------------------------------------------
export async function v1Routes(env, req, path) {
  if (req.method === "OPTIONS") return cors(new Response(null, { status: 204 }));
  await schema(env);
  const auth = req.headers.get("authorization") || "";
  const key = auth.replace(/^Bearer\s+/i, "").trim();
  if (!/^nvn_[A-Za-z0-9_-]{20,}$/.test(key)) return oaiErr("Missing or malformed API key. Send Authorization: Bearer nvn_...", 401, "authentication_error");
  const row = await one(env, "SELECT * FROM console_keys WHERE hash = ? AND revoked = 0 AND user_id NOT IN (SELECT user_id FROM blocked_users)", hex(await sha256(key)));
  if (!row) return oaiErr("That API key is invalid or was revoked.", 401, "authentication_error");

  if (path === "/v1/models" && req.method === "GET") {
    let ids = [];
    try { ids = (await modelList(env, row.user_id)).map(function (m) { return m.id || m.name; }).filter(Boolean); } catch (e) {}
    const data = [{ id: "novion", object: "model", owned_by: "novion" }].concat(ids.slice(0, 200).map(function (id) { return { id: id, object: "model", owned_by: "novion" }; }));
    return cors(json({ object: "list", data: data }));
  }
  if (!(req.method === "POST" && (path === "/v1/chat/completions" || path === "/v1/embeddings"))) return oaiErr("Unknown endpoint. Use POST /v1/chat/completions or GET /v1/models.", 404);

  const day = today();
  const mk = row.id + ":" + Math.floor(now() / 60000);
  const ks = Object.keys(MINUTE); if (ks.length > 400) ks.forEach(function (k) { if (k !== mk) delete MINUTE[k]; });
  MINUTE[mk] = (MINUTE[mk] || 0) + 1;
  if (MINUTE[mk] > PER_MINUTE) return oaiErr("Rate limit: " + PER_MINUTE + " requests per minute per key. Slow down and retry.", 429, "rate_limit_error");
  const use = await one(env, "SELECT requests FROM console_usage WHERE key_id = ? AND day = ?", row.id, day);
  const limit = row.daily_limit == null ? DEFAULT_DAILY : row.daily_limit;
  if (limit > 0 && use && use.requests >= limit) return oaiErr("Daily limit of " + limit + " requests reached for this key.", 429, "rate_limit_error");
  if (path === "/v1/embeddings") {
    const eb = await body(req);
    const inp = Array.isArray(eb.input) ? eb.input : [eb.input];
    const texts = inp.map(function (x) { return String(x == null ? "" : x).slice(0, 8000); }).filter(Boolean).slice(0, 64);
    if (!texts.length) return oaiErr("input must be a string or an array of strings.", 400);
    let er; try { er = await env.AI.run("@cf/baai/bge-base-en-v1.5", { text: texts }); } catch (e) { return oaiErr("Embedding model failed: " + String(e && e.message || e).slice(0, 200), 502, "api_error"); }
    const etok = Math.ceil(texts.join("").length / 4);
    await run(env, "INSERT INTO console_usage (key_id, day, requests, tokens, errors) VALUES (?, ?, 1, ?, 0) ON CONFLICT(key_id, day) DO UPDATE SET requests = requests + 1, tokens = tokens + excluded.tokens", row.id, day, etok);
    await run(env, "UPDATE console_keys SET last_used = ? WHERE id = ?", now(), row.id);
    return cors(json({ object: "list", model: "novion-embed", data: (er.data || []).map(function (v, i) { return { object: "embedding", index: i, embedding: v }; }), usage: { prompt_tokens: etok, total_tokens: etok } }));
  }

  const b = await body(req);
  const msgs = Array.isArray(b.messages) ? b.messages.slice(-MAX_MSGS) : [];
  if (!msgs.length) return oaiErr("messages must be a non-empty array.", 400);
  const text = function (c) { return typeof c === "string" ? c : Array.isArray(c) ? c.map(function (p) { return p && p.text ? p.text : ""; }).join("") : ""; };
  const system = msgs.filter(function (m) { return m.role === "system"; }).map(function (m) { return text(m.content); }).join("\n\n") || "You are Novion, a helpful, accurate AI assistant. Be direct and concise.";
  const rest = msgs.filter(function (m) { return m.role !== "system"; });
  let convo = rest.length === 1 ? text(rest[0].content) : rest.map(function (m) { return (m.role === "assistant" ? "Assistant: " : "User: ") + text(m.content); }).join("\n\n") + "\n\nAssistant:";
  if (convo.length > MAX_CHARS) convo = convo.slice(-MAX_CHARS);
  const model = typeof b.model === "string" && b.model && b.model !== "novion" ? b.model : undefined;
  const maxTokens = Math.min(Math.max(parseInt(b.max_tokens || b.max_completion_tokens || 1500, 10) || 1500, 16), 8000);

  if (b.stream) {
    const enc = new TextEncoder();
    const sid = "chatcmpl-" + uid(), sc = Math.floor(now() / 1000), sname = model || "novion";
    const chunk = function (delta, fin) { return enc.encode("data: " + JSON.stringify({ id: sid, object: "chat.completion.chunk", created: sc, model: sname, choices: [{ index: 0, delta: delta, finish_reason: fin || null }] }) + "\n\n"); };
    const tin = Math.ceil((system.length + convo.length) / 4);
    const rs2 = new ReadableStream({ async start(c) {
      let outS = "", bad = false;
      try {
        c.enqueue(chunk({ role: "assistant", content: "" }));
        outS = await completeStream(env, row.user_id, system, convo, { model: model, max_tokens: maxTokens, effort: "low" }, function (t) { c.enqueue(chunk({ content: t })); });
        c.enqueue(chunk({}, "stop"));
      } catch (e) { bad = true; c.enqueue(enc.encode("data: " + JSON.stringify({ error: { message: "The model could not answer: " + String(e && e.message || e).slice(0, 300), type: "api_error" } }) + "\n\n")); }
      c.enqueue(enc.encode("data: [DONE]\n\n"));
      try {
        await run(env, "INSERT INTO console_usage (key_id, day, requests, tokens, errors) VALUES (?, ?, 1, ?, ?) ON CONFLICT(key_id, day) DO UPDATE SET requests = requests + 1, tokens = tokens + excluded.tokens, errors = errors + excluded.errors", row.id, day, bad ? 0 : tin + Math.ceil(outS.length / 4), bad ? 1 : 0);
        await run(env, "UPDATE console_keys SET last_used = ? WHERE id = ?", now(), row.id);
      } catch (e) {}
      c.close();
    } });
    return cors(new Response(rs2, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } }));
  }
  let out = "", failed = false;
  try { out = await complete(env, row.user_id, system, convo, { model: model, max_tokens: maxTokens, effort: "low" }); }
  catch (e) { failed = true; out = String(e && e.message || e); }
  const tokensIn = Math.ceil((system.length + convo.length) / 4), tokensOut = Math.ceil(out.length / 4);
  await run(env, "INSERT INTO console_usage (key_id, day, requests, tokens, errors) VALUES (?, ?, 1, ?, ?) ON CONFLICT(key_id, day) DO UPDATE SET requests = requests + 1, tokens = tokens + excluded.tokens, errors = errors + excluded.errors", row.id, day, failed ? 0 : tokensIn + tokensOut, failed ? 1 : 0);
  await run(env, "UPDATE console_keys SET last_used = ? WHERE id = ?", now(), row.id);
  if (failed) return oaiErr("The model could not answer: " + out.slice(0, 300), 502, "api_error");

  const id = "chatcmpl-" + uid(), created = Math.floor(now() / 1000), mname = model || "novion";
  if (b.stream) {
    const enc = new TextEncoder();
    const sse = function (o) { return enc.encode("data: " + JSON.stringify(o) + "\n\n"); };
    const rs = new ReadableStream({ start(c) {
      c.enqueue(sse({ id: id, object: "chat.completion.chunk", created: created, model: mname, choices: [{ index: 0, delta: { role: "assistant", content: "" }, finish_reason: null }] }));
      const step = 240;
      for (let i = 0; i < out.length; i += step) c.enqueue(sse({ id: id, object: "chat.completion.chunk", created: created, model: mname, choices: [{ index: 0, delta: { content: out.slice(i, i + step) }, finish_reason: null }] }));
      c.enqueue(sse({ id: id, object: "chat.completion.chunk", created: created, model: mname, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }));
      c.enqueue(enc.encode("data: [DONE]\n\n")); c.close();
    } });
    return cors(new Response(rs, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } }));
  }
  return cors(json({ id: id, object: "chat.completion", created: created, model: mname, choices: [{ index: 0, message: { role: "assistant", content: out }, finish_reason: "stop" }], usage: { prompt_tokens: tokensIn, completion_tokens: tokensOut, total_tokens: tokensIn + tokensOut } }));
}

// ---- Owner API (signed in) -------------------------------------------------------------------
export async function consoleRoutes(env, req, path, user) {
  await schema(env);
  const m = req.method;
  if (path === "/api/console/keys" && m === "GET") {
    const keys = await all(env, "SELECT id, name, prefix, daily_limit, created, last_used FROM console_keys WHERE user_id = ? AND revoked = 0 ORDER BY created DESC", user.id);
    const usage = await all(env, "SELECT key_id, day, requests, tokens, errors FROM console_usage WHERE key_id IN (SELECT id FROM console_keys WHERE user_id = ?) AND day >= ? ORDER BY day DESC", user.id, new Date(now() - 13 * 864e5).toISOString().slice(0, 10));
    return json({ keys: keys, usage: usage, default_daily: DEFAULT_DAILY, today: today() });
  }
  if (path === "/api/console/keys" && m === "POST") {
    return err("API keys now live in the Novion Console: https://console.novion.currentflo.com", 410);
    const b = await body(req);
    const n = await one(env, "SELECT COUNT(*) AS c FROM console_keys WHERE user_id = ? AND revoked = 0", user.id);
    if (n && n.c >= MAX_KEYS) return err("You can have up to " + MAX_KEYS + " active keys. Revoke one first.", 400);
    const name = String(b.name || "My key").trim().slice(0, 60) || "My key";
    let lim = b.daily_limit === undefined || b.daily_limit === "" ? DEFAULT_DAILY : parseInt(b.daily_limit, 10);
    if (!(lim >= 0)) lim = DEFAULT_DAILY;
    if (lim > 100000) lim = 100000;
    const secret = "nvn_" + randomToken(30);
    await run(env, "INSERT INTO console_keys (id, user_id, name, prefix, hash, daily_limit, created) VALUES (?, ?, ?, ?, ?, ?, ?)", uid("ck"), user.id, name, secret.slice(0, 10), hex(await sha256(secret)), lim, now());
    return json({ ok: true, key: secret, name: name, daily_limit: lim, note: "Copy this key now. It is shown only once." });
  }
  if (path === "/api/console/perf" && m === "GET") {
    if (user.id !== env.OWNER_ID) return err("Owner only", 403);
    const since = now() - 864e5;
    const rows = await all(env, "SELECT kind, name, ms, ok FROM perf WHERE created > ? ORDER BY id DESC LIMIT 5000", since).catch(function () { return []; });
    const tr = await all(env, "SELECT name, ms, ok FROM tool_runs WHERE created > ? ORDER BY id DESC LIMIT 5000", since).catch(function () { return []; });
    const g = {};
    rows.concat(tr.map(function (r) { return { kind: "tool", name: r.name, ms: r.ms, ok: r.ok }; })).forEach(function (r) { const k = r.kind + "|" + r.name; if (!g[k]) g[k] = { kind: r.kind, name: r.name, v: [], fail: 0 }; g[k].v.push(r.ms || 0); if (!r.ok) g[k].fail++; });
    const pc = function (a, p) { a.sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
    const out = Object.keys(g).map(function (k) { const x = g[k]; return { kind: x.kind, name: x.name, calls: x.v.length, p50: pc(x.v, 0.5), p95: pc(x.v, 0.95), fails: x.fail }; }).sort(function (a, b) { return b.p95 * b.calls - a.p95 * a.calls; }).slice(0, 25);
    return json({ hours: 24, rows: out });
  }
  if (path === "/api/console/evals/run" && m === "POST") {
    if (user.id !== env.OWNER_ID) return err("Owner only", 403);
    return json(await runEvals(env, user.id));
  }
  if (path === "/api/console/evals" && m === "GET") {
    if (user.id !== env.OWNER_ID) return err("Owner only", 403);
    const runs = await all(env, "SELECT run_id, MAX(ts) AS ts, SUM(pass) AS passed, COUNT(*) AS total, CAST(AVG(ms) AS INTEGER) AS avg_ms FROM evals GROUP BY run_id ORDER BY ts DESC LIMIT 5");
    let last = [], regressions = [];
    if (runs.length) {
      last = await all(env, "SELECT task, pass, ms FROM evals WHERE run_id = ? ORDER BY task", runs[0].run_id);
      if (runs[1]) { const prev = await all(env, "SELECT task, pass FROM evals WHERE run_id = ?", runs[1].run_id); const pm = {}; prev.forEach(function (p) { pm[p.task] = p.pass; }); regressions = last.filter(function (r) { return !r.pass && pm[r.task]; }).map(function (r) { return r.task; }); }
    }
    return json({ runs: runs, last: last, regressions: regressions });
  }
  if (path === "/api/console/ai" && m === "GET") {
    if (user.id !== env.OWNER_ID) return err("Owner only", 403);
    const since = new Date(now() - 6 * 864e5).toISOString().slice(0, 10);
    const qq = function (sql) { const a = Array.prototype.slice.call(arguments, 1); return all.apply(null, [env, sql].concat(a)).catch(function () { return []; }); };
    const days = await qq("SELECT day, provider, SUM(calls) AS calls, SUM(units) AS units FROM model_usage WHERE scope = '*' AND day >= ? GROUP BY day, provider ORDER BY day DESC", since);
    const models = await qq("SELECT provider, model, SUM(calls) AS calls, SUM(fails) AS fails, SUM(neurons) AS neurons FROM usage_daily WHERE day >= ? GROUP BY provider, model ORDER BY calls DESC LIMIT 15", since);
    const cool = await qq("SELECT provider, until, reason FROM cooldowns WHERE until > ? ORDER BY until DESC LIMIT 20", now());
    let hub = null;
    if (env.HUB_DB) { try { const hd = now() - 6 * 864e5; const hr = await env.HUB_DB.batch([env.HUB_DB.prepare("SELECT model, COUNT(*) AS calls, COALESCE(SUM(in_tok + out_tok), 0) AS tokens, COALESCE(SUM(1 - ok), 0) AS errs FROM usage WHERE ts >= ? GROUP BY model ORDER BY calls DESC").bind(hd), env.HUB_DB.prepare("SELECT COUNT(*) AS n FROM usage WHERE ts >= ?").bind(new Date().setUTCHours(0, 0, 0, 0))]); hub = { models: hr[0].results, today: hr[1].results[0].n }; } catch (e) { hub = null; } }
    return json({ today: today(), free_limit: 10000, days: days, models: models, cooldowns: cool, hub: hub });
  }
  if (path === "/api/console/smoke" && m === "GET") {
    if (user.id !== env.OWNER_ID) return err("Owner only", 403);
    const checks = [];
    const add = function (name, ok, note) { checks.push({ name: name, ok: !!ok, note: note || "" }); };
    try { const r = await one(env, "SELECT 1 AS x"); add("Database", r && r.x === 1); } catch (e) { add("Database", false, String(e.message).slice(0, 120)); }
    const need = { users: ["plan", "plan_status", "stripe_customer"], convs: ["kind"] };
    for (const t of Object.keys(need)) { try { const cols = (await all(env, "SELECT name FROM pragma_table_info('" + t + "')")).map(function (c) { return c.name; }); const miss = need[t].filter(function (c) { return cols.indexOf(c) < 0; }); add("Table " + t, !miss.length, miss.length ? "missing columns: " + miss.join(", ") : ""); } catch (e) { add("Table " + t, false, String(e.message).slice(0, 120)); } }
    try { const e = await env.AI.run("@cf/baai/bge-base-en-v1.5", { text: ["ping"] }); add("AI binding", e && e.data && e.data[0] && e.data[0].length > 100); } catch (e) { add("AI binding", false, String(e.message).slice(0, 120)); }
    try { const t0 = now(); const o = await complete(env, user.id, "Reply with one word.", "Say: pong", { max_tokens: 50, effort: "low" }); add("Model reply", /pong/i.test(o), (now() - t0) + " ms"); } catch (e) { add("Model reply", false, String(e.message).slice(0, 160)); }
    const eco = [["Novion home", "https://novion.currentflo.com/health"], ["Novion API", "https://api.novion.currentflo.com/"], ["Console site", "https://console.novion.currentflo.com/"], ["Trader", "https://trader.novion.currentflo.com/"], ["Novion App", "https://app.novionai.currentflo.com/"], ["Current Flo", "https://currentflo.com/"], ["Baby Novion", "https://babynovion.com/"], ["Beta Lab (locked)", "https://beta.novion.currentflo.com/"], ["Autopilot (locked)", "https://autopilot-beta.novion.currentflo.com/"]];
    await Promise.all(eco.map(async function (e) { try { const r = await fetch(e[1], { redirect: "manual" }); add(e[0], r.status < 400, "HTTP " + r.status); } catch (x) { add(e[0], false, String(x && x.message || x).slice(0, 80)); } }));
    add("Vault key set", !!env.VAULT_KEY);
    return json({ ok: checks.every(function (c) { return c.ok; }), checks: checks });
  }
  const rot = path.match(/^\/api\/console\/keys\/([\w-]+)\/rotate$/);
  if (rot && m === "POST") {
    return err("API keys now live in the Novion Console: https://console.novion.currentflo.com", 410);
    const old = await one(env, "SELECT * FROM console_keys WHERE id = ? AND user_id = ? AND revoked = 0", rot[1], user.id);
    if (!old) return err("Key not found", 404);
    const secret2 = "nvn_" + randomToken(30);
    await run(env, "UPDATE console_keys SET revoked = 1 WHERE id = ?", old.id);
    await run(env, "INSERT INTO console_keys (id, user_id, name, prefix, hash, daily_limit, created) VALUES (?, ?, ?, ?, ?, ?, ?)", uid("ck"), user.id, old.name, secret2.slice(0, 10), hex(await sha256(secret2)), old.daily_limit, now());
    return json({ ok: true, key: secret2, name: old.name, daily_limit: old.daily_limit, note: "New key created and the old one revoked. Copy it now, it is shown only once." });
  }
  const del = path.match(/^\/api\/console\/keys\/([\w-]+)$/);
  if (del && m === "DELETE") {
    await run(env, "UPDATE console_keys SET revoked = 1 WHERE id = ? AND user_id = ?", del[1], user.id);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

// ---- Dashboard page --------------------------------------------------------------------------
const CSS = "*{box-sizing:border-box}body{margin:0;background:#070b16;color:#e8ecf6;font:15px/1.5 -apple-system,system-ui,Segoe UI,sans-serif;padding:20px;max-width:880px;margin:0 auto}h1{font-size:26px;margin:8px 0 2px}h2{font-size:17px;margin:0 0 10px}.sub{color:#8d97b3;margin:0 0 20px}.card{background:#0d1426;border:1px solid #1c2744;border-radius:14px;padding:16px;margin-bottom:16px}.logo{display:inline-block;width:22px;height:22px;border-radius:50%;border:4px solid #3fd0ff;position:relative;vertical-align:-4px;margin-right:8px}.logo:after{content:'';position:absolute;left:3px;top:3px;width:6px;height:6px;border-radius:50%;background:#7be6ff}input,button,select,textarea{font:inherit;color:inherit}input,textarea{background:#070b16;border:1px solid #243257;border-radius:10px;padding:9px 11px;width:100%}button{background:linear-gradient(90deg,#4aa8ff,#2fe0e8);color:#04101c;border:0;border-radius:10px;padding:9px 14px;font-weight:600;cursor:pointer}button.ghost{background:#16213d;color:#cfd8f2}button.red{background:#3a1620;color:#ff9aa8}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.row>input{flex:1;min-width:140px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid #18223c;font-size:14px}th{color:#8d97b3;font-weight:500}pre{background:#050810;border:1px solid #18223c;border-radius:10px;padding:12px;overflow:auto;font-size:13px;white-space:pre-wrap;word-break:break-all}.key{background:#0b2a1f;border:1px solid #1f6b4c;border-radius:10px;padding:10px;margin-top:10px;word-break:break-all}.muted{color:#8d97b3;font-size:13px}.bars{display:flex;gap:4px;align-items:flex-end;height:70px;margin-top:8px}.bars div{flex:1;background:linear-gradient(#2fe0e8,#4aa8ff);border-radius:3px 3px 0 0;min-height:2px}";
const JS = [
  "var $=function(s){return document.querySelector(s)};var KEYS=[];var SECRET='';",
  "function api(p,o){o=o||{};var init={method:o.method||'GET',headers:{}};if(o.body){init.method=o.method||'POST';init.headers['content-type']='application/json';init.body=JSON.stringify(o.body)}return fetch(p,init).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||('HTTP '+r.status));return j})})}",
  "function el(t,a,c){var e=document.createElement(t);for(var k in (a||{}))e.setAttribute(k,a[k]);(c||[]).forEach(function(x){e.appendChild(typeof x==='string'?document.createTextNode(x):x)});return e}",
  "function ago(t){if(!t)return 'never';var s=Math.floor((Date.now()-t)/1000);if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago'}",
  "function load(){api('/api/console/keys').then(function(d){KEYS=d.keys;var tb=$('#keys');tb.innerHTML='';var todayN={};d.usage.forEach(function(u){if(u.day===d.today)todayN[u.key_id]=u});",
  " if(!d.keys.length){tb.appendChild(el('tr',{},[el('td',{colspan:'5',class:'muted'},['No keys yet. Create one above.'])]))}",
  " d.keys.forEach(function(k){var t=todayN[k.id]||{requests:0,tokens:0};var b=el('button',{class:'red'},['Revoke']);var rb=el('button',{class:'ghost'},['Rotate']);rb.onclick=function(){if(confirm('Rotate '+k.name+'? The old key stops working now.'))api('/api/console/keys/'+k.id+'/rotate',{method:'POST',body:{}}).then(function(r){var nb=$('#newkey');nb.style.display='block';nb.innerHTML='';nb.appendChild(el('div',{class:'muted'},[r.note]));nb.appendChild(el('div',{},[r.key]));$('#tkey').value=r.key;load()}).catch(function(e){alert(e.message)})};b.onclick=function(){if(confirm('Revoke '+k.name+'? Apps using it will stop working.'))api('/api/console/keys/'+k.id,{method:'DELETE'}).then(load)};",
  "  tb.appendChild(el('tr',{},[el('td',{},[k.name]),el('td',{},[k.prefix+'...']),el('td',{},[t.requests+' / '+(k.daily_limit||'unlimited')+' · '+(t.tokens||0)+' tok'+(t.errors?' · '+t.errors+' err':'')]),el('td',{},[ago(k.last_used)]),el('td',{},[rb,b])]))});",
  " var days={};d.usage.forEach(function(u){days[u.day]=(days[u.day]||0)+u.requests});var keys=Object.keys(days).sort();var mx=Math.max.apply(null,keys.map(function(k){return days[k]}).concat([1]));var bars=$('#bars');bars.innerHTML='';keys.forEach(function(k){var bar=el('div',{title:k+': '+days[k]+' requests'});bar.style.height=Math.max(3,days[k]/mx*100)+'%';bars.appendChild(bar)});$('#usageNote').textContent=keys.length?('Requests per day, last 14 days (max '+mx+')'):'No usage yet.'",
  "}).catch(function(e){$('#err').textContent=e.message.indexOf('Sign in')>-1?'Sign in at the Novion app first, then reload this page.':e.message})}",
  "$('#create').onclick=function(){api('/api/console/keys',{body:{name:$('#kname').value||'My key',daily_limit:$('#klimit').value}}).then(function(r){SECRET=r.key;var b=$('#newkey');b.style.display='block';b.innerHTML='';b.appendChild(el('div',{class:'muted'},[r.note]));b.appendChild(el('div',{},[r.key]));$('#kname').value='';load();$('#tkey').value=r.key}).catch(function(e){alert(e.message)})};",
  "$('#send').onclick=function(){var k=$('#tkey').value.trim();if(!k){alert('Paste a key first');return}var o=$('#out');o.textContent='...';fetch('/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+k},body:JSON.stringify({stream:true,model:($('#tmodel')&&$('#tmodel').value)||'novion',messages:($('#tsys')&&$('#tsys').value?[{role:'system',content:$('#tsys').value}]:[]).concat([{role:'user',content:$('#prompt').value}])})}).then(function(r){var ct=r.headers.get('content-type')||'';if(ct.indexOf('event-stream')<0)return r.json().then(function(j){o.textContent=j.error?('Error: '+j.error.message):j.choices[0].message.content;load()});o.textContent='';var rd=r.body.getReader(),dc=new TextDecoder(),buf='';function pump(){return rd.read().then(function(x){if(x.done){load();return}buf+=dc.decode(x.value,{stream:true});var ls=buf.split('\\n\\n');buf=ls.pop();ls.forEach(function(l){if(l.indexOf('data: ')!==0)return;var d=l.slice(6);if(d==='[DONE]')return;try{var j=JSON.parse(d);if(j.error)o.textContent+='\\nError: '+j.error.message;else if(j.choices&&j.choices[0].delta&&j.choices[0].delta.content)o.textContent+=j.choices[0].delta.content}catch(e){}});return pump()})}return pump()}).catch(function(e){o.textContent=e.message})};",
  "var tk=$('#tkey');var ts=el('input',{id:'tsys',placeholder:'System prompt (optional)'});var tm=el('select',{id:'tmodel'},[el('option',{value:'novion'},['novion (default)'])]);tk.parentNode.parentNode.insertBefore(ts,tk.parentNode.nextSibling);tk.parentNode.appendChild(tm);tk.onchange=function(){fetch('/v1/models',{headers:{authorization:'Bearer '+tk.value.trim()}}).then(function(r){return r.json()}).then(function(j){if(!j.data)return;tm.innerHTML='';j.data.forEach(function(m){tm.appendChild(el('option',{value:m.id},[m.id]))})}).catch(function(){})};api('/api/console/perf').then(function(d){var c=el('div',{class:'card'},[el('h2',{},['Performance, last 24h (owner)'])]);var t=el('table',{},[el('tr',{},['Type','Name','Calls','p50 ms','p95 ms','Fails'].map(function(x){return el('th',{},[x])}))]);d.rows.forEach(function(r){t.appendChild(el('tr',{},[r.kind,r.name,r.calls,r.p50,r.p95,r.fails].map(function(x){return el('td',{},[String(x)])})))});c.appendChild(t);document.body.insertBefore(c,document.querySelector('script'))}).catch(function(){});api('/api/console/evals').then(function(d){var c=el('div',{class:'card'},[el('h2',{},['Regression tests (owner)'])]);var info=el('p',{class:'muted'},[]);var tb=el('table',{});var btn=el('button',{},['Run tests']);function draw(d){tb.innerHTML='';info.textContent=d.runs.length?('Last run '+new Date(d.runs[0].ts).toLocaleString()+': '+d.runs[0].passed+'/'+d.runs[0].total+' passed, avg '+d.runs[0].avg_ms+' ms'+(d.runs[1]?(' (previous '+d.runs[1].passed+'/'+d.runs[1].total+')'):'')+(d.regressions&&d.regressions.length?(' · REGRESSIONS: '+d.regressions.join(', ')):'')):'No runs yet.';(d.last||[]).forEach(function(r){tb.appendChild(el('tr',{},[r.pass?'PASS':'FAIL',r.task,r.ms+' ms'].map(function(x){return el('td',{},[x])})))})}btn.onclick=function(){btn.disabled=true;btn.textContent='Running... (up to a minute)';api('/api/console/evals/run',{method:'POST',body:{}}).then(function(){return api('/api/console/evals')}).then(function(d2){draw(d2);btn.disabled=false;btn.textContent='Run tests'}).catch(function(e){alert(e.message);btn.disabled=false;btn.textContent='Run tests'})};c.appendChild(btn);c.appendChild(info);c.appendChild(tb);draw(d);document.body.insertBefore(c,document.querySelector('script'))}).catch(function(){});api('/api/console/ai').then(function(d){var c=el('div',{class:'card'},[el('h2',{},['AI usage and limits (owner)'])]);var w=0,wc=0;d.days.forEach(function(r){if(r.day===d.today&&r.provider==='workers'){w=r.units||0;wc=r.calls||0}});var pct=Math.round(w/d.free_limit*100);var s=el('p',{},['Cloudflare free AI today: about '+w+' of '+d.free_limit+' units ('+pct+'%), '+wc+' calls'+(pct>=100?'. Over the free limit, so Novion should be switching models.':pct>=80?'. Close to the free limit.':'.')]);s.style.color=pct>=100?'#ff9aa8':pct>=80?'#ffd27a':'#7be6c0';c.appendChild(s);var t1=el('table',{},[el('tr',{},['Provider','Model','Calls (7d)','Fails','Neurons'].map(function(x){return el('th',{},[x])}))]);d.models.forEach(function(r){t1.appendChild(el('tr',{},[r.provider,r.model,r.calls,r.fails,r.neurons].map(function(x){return el('td',{},[String(x==null?'':x)])})))});c.appendChild(t1);if(d.hub){c.appendChild(el('p',{class:'muted'},['Novion API (hub), last 7 days: '+(d.hub.models.length?d.hub.models.map(function(r){return r.model+' '+r.calls+' calls'+(r.errs?' ('+r.errs+' errors)':'')}).join(', '):'no calls yet')+'. Today: '+d.hub.today+' requests.']))}if(d.cooldowns.length){c.appendChild(el('p',{class:'muted'},['Paused models (cooling down): '+d.cooldowns.map(function(r){return r.provider+' until '+new Date(r.until).toLocaleTimeString()+' ('+r.reason+')'}).join('; ')]))}document.body.insertBefore(c,document.querySelector('script'))}).catch(function(){});(function(){var c=el('div',{class:'card'},[el('h2',{},['Smoke test (owner)'])]);var info=el('p',{class:'muted'},['Quick health check: database, tables, AI, a model reply.']);var tb=el('table',{});var btn=el('button',{},['Run smoke test']);btn.onclick=function(){btn.disabled=true;btn.textContent='Checking...';api('/api/console/smoke').then(function(d){tb.innerHTML='';info.textContent=d.ok?'All checks passed.':'Some checks FAILED.';d.checks.forEach(function(r){tb.appendChild(el('tr',{},[r.ok?'PASS':'FAIL',r.name,r.note].map(function(x){return el('td',{},[x])})))});btn.disabled=false;btn.textContent='Run smoke test'}).catch(function(e){alert(e.message);btn.disabled=false;btn.textContent='Run smoke test'})};c.appendChild(btn);c.appendChild(info);c.appendChild(tb);document.body.insertBefore(c,document.querySelector('script'))})();(function(){var b=el('div',{class:'card'},[el('h2',{},['Novion network']),el('p',{class:'muted'},['API keys now live in the Novion Console. This page is the owner toolbox: performance, tests, smoke test and AI usage.'])]);var r=el('div',{class:'row'},[]);[['Console','https://console.novion.currentflo.com'],['Novion App','https://app.novionai.currentflo.com'],['Trader','https://trader.novion.currentflo.com'],['Beta','https://beta.novion.currentflo.com'],['Current Flo','https://currentflo.com']].forEach(function(x){var a=el('a',{href:x[1],target:'_blank'},[x[0]]);a.style.cssText='background:#16213d;color:#cfd8f2;padding:8px 12px;border-radius:10px;text-decoration:none';r.appendChild(a)});b.appendChild(r);document.body.insertBefore(b,document.querySelector('.card'))})();$('#origin').textContent=location.origin;$('#origin2').textContent=location.origin;load();",
].join("\n");

export function consolePage() {
  const html = "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Novion Owner Tools</title><meta name=\"theme-color\" content=\"#070b16\"><style>" + CSS + "</style></head><body>"
    + "<h1><span class=\"logo\"></span>Novion Owner Tools</h1><p class=\"sub\">API keys for the Novion models. OpenAI-compatible, so most SDKs work by changing the base URL.</p><p id=\"err\" style=\"color:#ff9aa8\"></p>"
    + "<div class=\"card\"><h2>Create a key</h2><div class=\"row\"><input id=\"kname\" placeholder=\"Name, e.g. My app\"><input id=\"klimit\" type=\"number\" min=\"0\" placeholder=\"Daily request limit (default 500, 0 = none)\"><button id=\"create\">Create key</button></div><div id=\"newkey\" class=\"key\" style=\"display:none\"></div></div>"
    + "<div class=\"card\"><h2>Your keys</h2><table><thead><tr><th>Name</th><th>Key</th><th>Today</th><th>Last used</th><th></th></tr></thead><tbody id=\"keys\"></tbody></table><div class=\"bars\" id=\"bars\"></div><p class=\"muted\" id=\"usageNote\"></p></div>"
    + "<div class=\"card\"><h2>Try it</h2><div class=\"row\"><input id=\"tkey\" placeholder=\"nvn_... key\"></div><div style=\"height:8px\"></div><textarea id=\"prompt\" rows=\"3\">Write a Python function that checks if a string is a palindrome.</textarea><div style=\"height:8px\"></div><button id=\"send\">Send</button><pre id=\"out\" style=\"margin-top:10px\"></pre></div>"
    + "<div class=\"card\"><h2>Use it</h2><pre>curl <span id=\"origin\"></span>/v1/chat/completions \\\n  -H \"Authorization: Bearer nvn_YOUR_KEY\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"model\":\"novion\",\"messages\":[{\"role\":\"user\",\"content\":\"Hello\"}]}'</pre><p class=\"muted\">Base URL for SDKs: <b><span id=\"origin2\"></span>/v1</b>. Also: GET /v1/models, POST /v1/embeddings, stream:true, max_tokens. Requests run on the models and providers set up in your Novion account.</p></div>"
    + "<script>" + JS + "</script></body></html>";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// Split out of agent.js. Behaviour unchanged.
import { PROVIDERS as PROV_LABELS } from "./llm.js";
import { now, parse } from "./util.js";
import { all, one, run } from "./db.js";

export const AUTO = {
  ollama_local: { model: "ollama_local:gpt-oss:20b", cap: 100000, own: true },
  workers: { model: "@cf/openai/gpt-oss-20b", cap: 9000, neurons: true },
  groq: { model: "groq:openai/gpt-oss-20b", cap: 900, slow: 0, pinned: true },
  cerebras: { model: "cerebras:gpt-oss-120b", cap: 600 },
  nvidia: { pinned: true, cap: 800, slow: 0.1 },
  gemini: { pinned: true, cap: 200 },
  mistral: { pinned: true, cap: 300 },
  sambanova: { pinned: true, cap: 300, slow: 0.2 },
  ollama: { model: "ollama:gpt-oss:20b", cap: 600, slow: 0.4 },
  openrouter: { model: "openrouter:openai/gpt-oss-20b:free", cap: 45 },
  bedrock: { model: "bedrock:openai.gpt-oss-20b", cap: 100000, paid: true },
};

let usageReady = false;

async function usageTable(env) {
  if (usageReady) return;
  await run(env, "CREATE TABLE IF NOT EXISTS model_usage (scope TEXT, provider TEXT, day TEXT, calls INTEGER DEFAULT 0, units INTEGER DEFAULT 0, out INTEGER DEFAULT 0, PRIMARY KEY (scope, provider, day))");
  usageReady = true;
}

export const usageDay = () => new Date().toISOString().slice(0, 10);

export const usageScope = (userId, provider) => (provider === "workers" ? "*" : userId);

export async function pickAuto(env, userId, tried) {
  await usageTable(env);
  const rows = await all(env, "SELECT provider, pinned, secret, base_url FROM providers WHERE user_id = ?", userId);
  const cands = [];
  if (env.AI && !tried.has("workers")) cands.push({ p: "workers", model: AUTO.workers.model });
  for (const r of rows) {
    const a = AUTO[r.provider];
    if (!a || tried.has(r.provider)) continue;
    if (!r.secret && !(r.provider === "ollama_local" && r.base_url)) continue;
    cands.push({ p: r.provider, pins: parse(r.pinned, []), a });
  }
  if (!cands.length) return null;
  const used = await all(env, "SELECT provider, calls, units, out FROM model_usage WHERE day = ? AND (scope = ? OR scope = '*')", usageDay(), userId);
  const u = new Map(used.map((x) => [x.provider, x]));
  // Each pinned model has its own daily limit: use the first one that isn't out.
  const isOutRow = (x) => !!x && (x.out === 1 || x.out > Date.now());
  for (const c of cands) {
    if (!c.a) continue;
    if (c.a.pinned || c.a.own) { const okPin = c.pins.find((pn) => !isOutRow(u.get(c.p + "|" + pn))); c.model = okPin ? c.p + ":" + okPin : (!c.pins.length && c.a.model && !c.a.own ? c.a.model : null); }
    else c.model = c.a.model;
  }
  for (let i = cands.length - 1; i >= 0; i--) if (!cands[i].model) cands.splice(i, 1);
  if (!cands.length) return null;
  const since = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const speed = new Map((await all(env, "SELECT provider, SUM(ms) ms, SUM(n) n FROM model_usage WHERE day >= ? AND (scope = ? OR scope = '*') GROUP BY provider", since, userId).catch(() => [])).map((x) => [x.provider, x]));
  let best = null, bestScore = Infinity;
  for (const c of cands) {
    const a = AUTO[c.p];
    const x = u.get(c.p) || { calls: 0, units: 0, out: 0 };
    if (x.out === 1 || x.out > Date.now()) continue; // out for today (1), or busy for a few minutes (timestamp)
    let s = a.neurons ? x.units / a.cap : x.calls / a.cap;
    if (a.own) s -= 1;  // the user's own machine first
    if (a.paid) s += 2; // paid providers last
    const sp = speed.get(c.p);
    const avg = sp && sp.n ? sp.ms / sp.n : 0;
    s += !sp || !sp.n ? (a.slow || 0) : avg >= 20000 ? 5 : avg / 12000; // measured seconds per move: 6s → +0.5, 24s → +2
    if (s < bestScore) { bestScore = s; best = c; }
  }
  return best ? best.model : null;
}

export async function bumpUsage(env, userId, target, usage, ms) {
  if (!target || !AUTO[target.provider]) return;
  await usageTable(env);
  const big = /120b/i.test(target.model || "");
  const neurons = target.provider === "workers" ? Math.round(((usage && usage.in) || 0) * (big ? 0.0318 : 0.0182) + ((usage && usage.out) || 0) * (big ? 0.0682 : 0.0273)) : 0;
  const t = Math.max(0, Math.round(ms || 0)), tn = ms ? 1 : 0;
  await run(env, "INSERT INTO model_usage (scope, provider, day, calls, units, ms, n) VALUES (?, ?, ?, 1, ?, ?, ?) ON CONFLICT(scope, provider, day) DO UPDATE SET calls = calls + 1, units = units + excluded.units, ms = ms + excluded.ms, n = n + excluded.n", usageScope(userId, target.provider), target.provider, usageDay(), neurons, t, tn);
}

export async function markOut(env, userId, provider, model, hard) {
  if (model) provider = provider + "|" + model; // pinned models are tracked one by one
  await usageTable(env);
  const val = hard ? 1 : Date.now() + 15 * 60000; // daily limits block until tomorrow; everything else only for 15 minutes
  await run(env, "INSERT INTO model_usage (scope, provider, day, out) VALUES (?, ?, ?, ?) ON CONFLICT(scope, provider, day) DO UPDATE SET out = CASE WHEN out = 1 THEN 1 ELSE excluded.out END", usageScope(userId, provider), provider, usageDay(), val);
}

let tracesReady = false;

export async function saveTrace(env, user, convId, data) {
  if (!tracesReady) { await run(env, "CREATE TABLE IF NOT EXISTS traces (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, conv_id TEXT, ok INTEGER, created INTEGER, data TEXT)"); tracesReady = true; }
  let s = JSON.stringify(data);
  if (s.length > 200000) { data.messages = data.messages.slice(-40); s = JSON.stringify(data).slice(0, 200000); }
  await run(env, "INSERT INTO traces (user_id, conv_id, ok, created, data) VALUES (?, ?, ?, ?, ?)", user.id, convId, data.done ? 1 : 0, now(), s);
}

export async function outToday(env, userId) {
  await usageTable(env);
  const r = await all(env, "SELECT provider FROM model_usage WHERE day = ? AND (out = 1 OR out > ?) AND (scope = ? OR scope = '*')", usageDay(), Date.now(), userId);
  return new Set(r.map((x) => x.provider));
}
// When a provider rejects a request as too large (Groq's free tier caps each request at 8,000 tokens),
// keep only the tools this job needs and shorter descriptions.

export async function usageReport(env, userId) {
  await usageTable(env);
  const today = usageDay();
  const since = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const rows = await all(env, "SELECT provider, day, calls, units, out FROM model_usage WHERE day >= ? AND (scope = ? OR scope = '*') ORDER BY day", since, userId).catch(() => []);
  const connected = new Set((await all(env, "SELECT provider FROM providers WHERE user_id = ?", userId).catch(() => [])).map((r) => r.provider));
  if (env.AI) connected.add("workers");
  const byP = {};
  for (const r of rows) {
    if (String(r.provider).indexOf("|") >= 0) continue; // per-model limit rows
    const p = byP[r.provider] = byP[r.provider] || { provider: r.provider, today: 0, units: 0, out: false, week: 0 };
    p.week += r.calls || 0;
    if (r.day === today) { p.today = r.calls || 0; p.units = r.units || 0; p.out = r.out === 1 || (r.out > Date.now()); }
  }
  for (const p of connected) if (!byP[p] && AUTO[p]) byP[p] = { provider: p, today: 0, units: 0, out: false, week: 0 };
  const providers = Object.values(byP).map((p) => {
    const a = AUTO[p.provider] || {};
    const neurons = !!a.neurons;
    const cap = neurons ? 10000 : (a.cap || 0);
    const used = neurons ? p.units : p.today;
    const label = (PROV_LABELS[p.provider] && PROV_LABELS[p.provider].label) || p.provider;
    return { provider: p.provider, label, today: p.today, week: p.week, used, cap, unit: neurons ? "neurons" : "calls", pct: cap && !a.paid && !a.own ? Math.min(100, Math.round(used / cap * 100)) : null, out: p.out, paid: !!a.paid, own: !!a.own, connected: connected.has(p.provider) };
  }).sort((x, y) => (y.today - x.today) || (y.week - x.week));
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); days.push({ day: d, ai: rows.filter((r) => r.day === d).reduce((s, r) => s + (r.calls || 0), 0), instant: 0 }); }
  const start = Date.parse(since + "T00:00:00Z");
  const inst = await all(env, "SELECT m.created FROM msgs m JOIN convs c ON c.id = m.conv_id WHERE c.user_id = ? AND c.updated >= ? AND m.created >= ? AND m.role = 'assistant' AND json_extract(m.content, '$.instant') IS NOT NULL", userId, start, start).catch(() => []);
  for (const r of inst) { const d = new Date(r.created).toISOString().slice(0, 10); const x = days.find((y) => y.day === d); if (x) x.instant++; }
  const t = days[days.length - 1];
  return { today: { ai: t.ai, instant: t.instant, maxed: providers.filter((p) => p.out).map((p) => p.label) }, week: { ai: days.reduce((s, d) => s + d.ai, 0), instant: days.reduce((s, d) => s + d.instant, 0) }, days, providers, resets: "Free limits reset at 00:00 UTC (4 PM Pacific)." };
}

// D1 schema and query helpers.

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE, name TEXT, pass TEXT, guest INTEGER DEFAULT 0, created INTEGER)",
  "CREATE TABLE IF NOT EXISTS settings (user_id TEXT PRIMARY KEY, data TEXT)",
  "CREATE TABLE IF NOT EXISTS convs (id TEXT PRIMARY KEY, user_id TEXT, project_id TEXT, title TEXT, model TEXT, starred INTEGER DEFAULT 0, created INTEGER, updated INTEGER)",
  "CREATE INDEX IF NOT EXISTS convs_user ON convs(user_id, updated)",
  "CREATE TABLE IF NOT EXISTS msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT, role TEXT, content TEXT, created INTEGER)",
  "CREATE INDEX IF NOT EXISTS msgs_conv ON msgs(conv_id, id)",
  "CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, description TEXT, instructions TEXT, created INTEGER, updated INTEGER)",
  "CREATE TABLE IF NOT EXISTS project_files (id TEXT PRIMARY KEY, project_id TEXT, user_id TEXT, name TEXT, content TEXT, created INTEGER)",
  "CREATE TABLE IF NOT EXISTS memories (id TEXT PRIMARY KEY, user_id TEXT, content TEXT, created INTEGER)",
  "CREATE TABLE IF NOT EXISTS artifacts (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, title TEXT, type TEXT, language TEXT, content TEXT, version INTEGER DEFAULT 1, created INTEGER, updated INTEGER)",
  "CREATE TABLE IF NOT EXISTS connectors (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, url TEXT, transport TEXT, auth TEXT, secret TEXT, enabled INTEGER DEFAULT 1, tools TEXT, disabled_tools TEXT, status TEXT, preset TEXT, created INTEGER, updated INTEGER)",
  "CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, user_id TEXT, connector_id TEXT, data TEXT, created INTEGER)",
  "CREATE TABLE IF NOT EXISTS tools (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, description TEXT, kind TEXT, spec TEXT, params TEXT, enabled INTEGER DEFAULT 0, runs INTEGER DEFAULT 0, created INTEGER, updated INTEGER)",
  "CREATE TABLE IF NOT EXISTS secrets (user_id TEXT, name TEXT, value TEXT, updated INTEGER, PRIMARY KEY (user_id, name))",
  "CREATE TABLE IF NOT EXISTS providers (user_id TEXT, provider TEXT, secret TEXT, base_url TEXT, models TEXT, pinned TEXT, status TEXT, updated INTEGER, PRIMARY KEY (user_id, provider))",
  "CREATE TABLE IF NOT EXISTS automations (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, prompt TEXT, schedule TEXT, tz TEXT, model TEXT, enabled INTEGER DEFAULT 1, next_run INTEGER, last_run INTEGER, last_conv_id TEXT, last_status TEXT, created INTEGER)",
  "CREATE INDEX IF NOT EXISTS automations_due ON automations(enabled, next_run)",
  "CREATE TABLE IF NOT EXISTS tool_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, conv_id TEXT, name TEXT, kind TEXT, ok INTEGER, ms INTEGER, error TEXT, created INTEGER)",
  "CREATE INDEX IF NOT EXISTS tool_runs_user ON tool_runs(user_id, id)",
  "CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, label TEXT, connector_id TEXT, tool TEXT, args TEXT, status TEXT, result TEXT, reported INTEGER DEFAULT 0, created INTEGER, decided INTEGER)",
  "CREATE TABLE IF NOT EXISTS blocked_users (user_id TEXT PRIMARY KEY, created INTEGER)",
  "CREATE INDEX IF NOT EXISTS approvals_conv ON approvals(user_id, conv_id, reported)",
  "CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, user_id TEXT, mime TEXT, data TEXT, prompt TEXT, created INTEGER)",
];

// Columns that older databases gained over time; a fresh database needs them too.
const FIX_COLS = ["ALTER TABLE users ADD COLUMN plan TEXT","ALTER TABLE users ADD COLUMN plan_status TEXT","ALTER TABLE users ADD COLUMN plan_until INTEGER","ALTER TABLE users ADD COLUMN plan_interval TEXT","ALTER TABLE users ADD COLUMN stripe_customer TEXT","ALTER TABLE users ADD COLUMN stripe_sub TEXT","ALTER TABLE convs ADD COLUMN kind TEXT","ALTER TABLE memories ADD COLUMN topic TEXT","ALTER TABLE memories ADD COLUMN updated INTEGER","ALTER TABLE memories ADD COLUMN source TEXT","ALTER TABLE memories ADD COLUMN uses INTEGER DEFAULT 0","ALTER TABLE providers ADD COLUMN last_seen INTEGER","ALTER TABLE automations ADD COLUMN project_id TEXT"];

let ready = false;
// v19: one read tells a fresh isolate that the schema is already in place, instead of re-running every CREATE and ALTER on each cold start.
// The stamp is a hash of the statements themselves, so any change to the schema runs the full setup once and re-stamps it.
const hash19 = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return x.toString(36) + "." + s.length; };
const STAMP19 = () => hash19(SCHEMA.join(";") + "|" + FIX_COLS.join(";"));
export async function ensureSchema(env) {
  if (ready) return;
  if (!env.DB) throw new Error("This Worker needs a D1 binding named DB.");
  const stamp = STAMP19();
  try { const v = await env.DB.prepare("SELECT value FROM app_config WHERE key = 'schema_stamp'").first(); if (v && v.value === stamp) { ready = true; return; } } catch (e) { /* first run: the table isn't there yet */ }
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  for (const f of FIX_COLS) { try { await env.DB.prepare(f).run(); } catch (e) {} }
  try { await env.DB.prepare("CREATE TABLE IF NOT EXISTS app_config (key TEXT PRIMARY KEY, value TEXT)").run(); await env.DB.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('schema_stamp', ?)").bind(stamp).run(); } catch (e) {}
  ready = true;
}
export async function all(env, sql, ...args) { const r = await env.DB.prepare(sql).bind(...args).all(); return r.results || []; }
export async function one(env, sql, ...args) { return (await env.DB.prepare(sql).bind(...args).first()) || null; }
export async function run(env, sql, ...args) { return env.DB.prepare(sql).bind(...args).run(); }
// Timing log for model calls (read by the Console performance card).
let perfReady = false;
export function perfLog(env, kind, name, ms, ok) {
  return (async () => {
    if (!perfReady) { await env.DB.prepare("CREATE TABLE IF NOT EXISTS perf (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, name TEXT, ms INTEGER, ok INTEGER, created INTEGER)").run(); await env.DB.prepare("CREATE INDEX IF NOT EXISTS perf_created ON perf(created)").run(); perfReady = true; }
    await env.DB.prepare("INSERT INTO perf (kind, name, ms, ok, created) VALUES (?, ?, ?, ?, ?)").bind(kind, String(name).slice(0, 80), Math.round(ms), ok ? 1 : 0, Date.now()).run();
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM perf WHERE created < ?").bind(Date.now() - 7 * 864e5).run();
  })().catch(function () {});
}

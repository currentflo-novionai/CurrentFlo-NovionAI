// Live self-test: rows queued in the selftest table are run through the real agent (real models, tools and connectors)
// by the cron trigger, and the event trace is stored so the build can be checked end to end.
import { clip } from "./util.js";
import { one, run } from "./db.js";
import { runTurn } from "./agent.js";

let ready = false;
export async function selftestDue(env, ctx) {
  if (!ready) { await run(env, "CREATE TABLE IF NOT EXISTS selftest (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, prompt TEXT, status TEXT, created INTEGER, conv_id TEXT, result TEXT)"); ready = true; }
  const t = await one(env, "SELECT * FROM selftest WHERE status = 'queued' ORDER BY id LIMIT 1");
  if (!t) return 0;
  await run(env, "UPDATE selftest SET status = 'running' WHERE id = ?", t.id);
  const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", t.user_id);
  if (!user) { await run(env, "UPDATE selftest SET status = 'error', result = 'no user' WHERE id = ?", t.id); return 0; }
  const evs = []; let convId = null; const t0 = Date.now();
  const keep = (e) => {
    if (e.type === "tool_start") return { type: e.type, label: e.label };
    if (e.type === "tool_end") return { type: e.type, ok: e.ok, out: clip(e.output, 300) };
    if (e.type === "status" || e.type === "notice") return { type: e.type, text: e.text };
    if (e.type === "plan") return { type: e.type, tasks: (e.tasks || []).map((x) => x.title + " [" + x.status + "]") };
    if (e.type === "task") return { type: e.type, id: e.id, status: e.status, note: e.note };
    if (e.type === "error") return { type: e.type, error: e.error };
    if (e.type === "text_replace") return { type: e.type, len: String(e.text || "").length };
    return { type: e.type };
  };
  const out = { closed: false, send(e) { if (e.type === "conv") convId = e.id; if (e.type !== "reasoning") { const k = keep(e); k.t = Date.now() - t0; evs.push(k); } return Promise.resolve(); }, close() {} };
  ctx.waitUntil((async () => {
    let status = "done";
    try { let tb = { text: t.prompt, model: "auto" }; if (/^\s*\{/.test(t.prompt)) { try { tb = Object.assign(JSON.parse(t.prompt), { model: "auto" }); } catch (e) {} } await runTurn(env, user, tb, out); } catch (e) { status = "error"; evs.push({ type: "throw", error: String(e && e.stack || e).slice(0, 800) }); }
    await run(env, "UPDATE selftest SET status = ?, conv_id = ?, result = ? WHERE id = ?", status, convId, JSON.stringify({ ms: Date.now() - t0, events: evs.slice(0, 150) }).slice(0, 60000), t.id);
  })());
  return 1;
}

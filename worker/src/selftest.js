// Live self-test: rows queued in the selftest table are run through the real agent (real models, tools and connectors)
// by the cron trigger, and the event trace is stored so the build can be checked end to end.
import { clip } from "./util.js";
import { one, run } from "./db.js";
import { runTurn } from "./agent.js";
import { runBuiltin } from "./builtins.js";
import { uid } from "./util.js";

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
    if (e.type === "tool_live") return { type: e.type, file: e.file, lines: e.lines, n: e.n };
    if (e.type === "text_replace") return { type: e.type, len: String(e.text || "").length };
    return { type: e.type };
  };
  const out = { closed: false, send(e) { if (e.type === "conv") convId = e.id; if (e.type !== "reasoning") { const k = keep(e); k.t = Date.now() - t0; const p19 = evs[evs.length - 1]; if ((k.type === "tool_live" || k.type === "text") && p19 && p19.type === k.type && p19.file === k.file) { k.first = p19.first == null ? p19.t : p19.first; evs[evs.length - 1] = k; } else evs.push(k); } return Promise.resolve(); }, close() {} };
  ctx.waitUntil((async () => {
    let status = "done";
    // v18: direct mode runs tools without a model: {"direct":[{"name":"toolbox","args":{...}}], "new_conv":true}
    if (/^\s*\{\s*"direct"/.test(t.prompt)) {
      let dj = null; try { dj = JSON.parse(t.prompt); } catch (e) {}
      const res = [];
      try {
        let conv = dj && dj.conv_id ? { id: String(dj.conv_id) } : null;
        if (!conv && dj && dj.new_conv) { conv = { id: uid("cv") }; await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, NULL, 'Self-test', 'auto', ?, ?, 'incognito')", conv.id, user.id, Date.now(), Date.now()); }
        if (conv) convId = conv.id;
        for (const c of ((dj && dj.direct) || []).slice(0, 40)) {
          const t1 = Date.now();
          try { const r = await runBuiltin(env, user, conv, String(c.name), c.args || {}, async () => {}); res.push({ name: c.name, tool: c.args && c.args.tool, ok: true, ms: Date.now() - t1, output: String(JSON.stringify(r && r.output)).slice(0, c.clip || 3000) }); }
          catch (e) { res.push({ name: c.name, tool: c.args && c.args.tool, ok: false, ms: Date.now() - t1, error: String((e && e.message) || e).slice(0, 1500) }); }
        }
      } catch (e) { res.push({ name: "harness", ok: false, error: String((e && e.stack) || e).slice(0, 800) }); }
      await run(env, "UPDATE selftest SET status = 'done', conv_id = ?, result = ? WHERE id = ?", convId, JSON.stringify({ ms: Date.now() - t0, direct: res }).slice(0, 900000), t.id);
      return;
    }
    try { let tb = { text: t.prompt, model: "auto" }; if (/^\s*\{/.test(t.prompt)) { try { const pj16 = JSON.parse(t.prompt); tb = Object.assign(pj16, { model: pj16.model || "auto" }); } catch (e) {} } await runTurn(env, user, tb, out); } catch (e) { status = "error"; evs.push({ type: "throw", error: String(e && e.stack || e).slice(0, 800) }); }
    await run(env, "UPDATE selftest SET status = ?, conv_id = ?, result = ? WHERE id = ?", status, convId, JSON.stringify({ ms: Date.now() - t0, events: evs.slice(0, 150) }).slice(0, 60000), t.id);
  })());
  return 1;
}

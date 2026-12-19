// Developer tooling: an activity log of every tool and connector call, and export / import of custom tools.
import { json, err, body, now, parse, uid } from "./util.js";
import { all, one, run } from "./db.js";
import { saveTool, toolView } from "./custom.js";

const MAX_RUNS = 500;
const MAX_IMPORT = 50;
const FORMAT = "novion-tools";

// Records one tool or connector call. Keeps the newest MAX_RUNS per user; pruning runs on about 1 in 20 writes.
export async function logRun(env, user, convId, e) {
  await run(env, "INSERT INTO tool_runs (user_id, conv_id, name, kind, ok, ms, error, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    user.id, convId || null, String(e.label || e.name || "").slice(0, 120), String(e.kind || ""), e.ok ? 1 : 0, Math.round(e.ms || 0),
    e.ok ? null : String(e.output || "").slice(0, 300), now());
  if (Math.random() < 0.05) {
    await run(env, "DELETE FROM tool_runs WHERE user_id = ? AND id NOT IN (SELECT id FROM tool_runs WHERE user_id = ? ORDER BY id DESC LIMIT ?)", user.id, user.id, MAX_RUNS);
  }
}

// Secret names a tool needs, found from its {{secrets.NAME}} placeholders. Values are never exported.
function secretsIn(spec) {
  const found = new Set();
  const re = /\{\{\s*secrets\.([A-Z][A-Z0-9_]*)/g;
  const text = JSON.stringify(spec || {});
  let m;
  while ((m = re.exec(text))) found.add(m[1]);
  return [...found];
}

export async function devRoutes(env, req, path, user) {
  if (path === "/api/activity" && req.method === "GET") {
    const runs = await all(env, "SELECT id, conv_id, name, kind, ok, ms, error, created FROM tool_runs WHERE user_id = ? ORDER BY id DESC LIMIT 100", user.id);
    return json({ runs: runs.map((r) => ({ id: r.id, conv_id: r.conv_id, name: r.name, kind: r.kind, ok: !!r.ok, ms: r.ms || 0, error: r.error, created: r.created })) });
  }
  if (path === "/api/tools/export" && req.method === "GET") {
    const rows = await all(env, "SELECT * FROM tools WHERE user_id = ? ORDER BY name", user.id);
    const tools = rows.map((r) => { const t = toolView(r); return { name: t.name, description: t.description, kind: t.kind, spec: t.spec, parameters: t.parameters }; });
    const secrets = [...new Set(tools.flatMap((t) => secretsIn(t.spec)))].sort();
    return json({ format: FORMAT, version: 1, exported: new Date().toISOString(), tools, secrets_needed: secrets });
  }
  if (path === "/api/tools/import" && req.method === "POST") {
    const b = await body(req);
    const data = b.data || {};
    if (data.format !== FORMAT || !Array.isArray(data.tools)) return err("That file is not a Novion tools export.");
    const imported = [], skipped = [];
    for (const t of data.tools.slice(0, MAX_IMPORT)) {
      try {
        const saved = await saveTool(env, user, { name: t.name, description: t.description, kind: t.kind, spec: t.spec, parameters: t.parameters }, null, false);
        imported.push(saved.name);
      } catch (e) { skipped.push({ name: String(t && t.name || "?"), reason: String(e.message || e).slice(0, 160) }); }
    }
    const secrets = [...new Set(data.tools.flatMap((t) => secretsIn(t && t.spec)))].sort();
    return json({ ok: true, imported: imported.length, imported_names: imported, skipped, secrets_needed: secrets, note: "Imported tools are drafts. Add their secrets, test them, then deploy." });
  }
  return err("Not found", 404);
}

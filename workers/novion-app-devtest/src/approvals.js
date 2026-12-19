// Approvals: write actions in connected apps wait for the user's OK in chat, the way Claude asks before it acts.
// A held action is stored with its arguments. Approving runs it; denying drops it. The next message tells the model the outcome.
import { json, err, body, uid, now, parse } from "./util.js";
import { all, one, run } from "./db.js";
import { connectorPool } from "./mcp.js";
import { logRun } from "./devtools.js";

const WRITE = /(^|[_\-.])(create|update|delete|remove|send|post|add|write|edit|move|archive|complete|assign|book|pay|refund|transfer|draft|reply|forward|upload|set|modify|publish|share|invite|cancel|schedule|respond|approve|merge|close|label|tag|mark|trash|comment|execute|submit|apply|checkout|buy|order|void|reset|rename|revoke)([_\-.]|$)/i;

// True when a connector tool may change something (so it should wait for approval).
export function isWriteTool(name, readOnlyHint) {
  if (readOnlyHint) return false;
  return WRITE.test(String(name || ""));
}

// Stores a held action and returns its id.
export async function holdAction(env, user, convId, info) {
  const id = uid("ap");
  await run(env, "INSERT INTO approvals (id, user_id, conv_id, label, connector_id, tool, args, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
    id, user.id, convId || null, String(info.label || "").slice(0, 160), info.connector_id, info.tool, JSON.stringify(info.args || {}).slice(0, 8000), now());
  return id;
}

// Results of decided actions that the model has not been told about yet, for the next turn.
export async function pendingReports(env, userId, convId) {
  const rows = await all(env, "SELECT id, label, status, result FROM approvals WHERE user_id = ? AND conv_id = ? AND reported = 0 AND status != 'pending' ORDER BY created", userId, convId);
  if (rows.length) await run(env, "UPDATE approvals SET reported = 1 WHERE user_id = ? AND conv_id = ? AND reported = 0 AND status != 'pending'", userId, convId);
  return rows;
}

export async function approvalRoutes(env, req, path, user) {
  if (path === "/api/approvals" && req.method === "GET") {
    const rows = await all(env, "SELECT id, conv_id, label, status, result, created FROM approvals WHERE user_id = ? ORDER BY created DESC LIMIT 50", user.id);
    return json({ approvals: rows });
  }
  if (path === "/api/approvals/resolve" && req.method === "POST") {
    const b = await body(req);
    const a = await one(env, "SELECT * FROM approvals WHERE id = ? AND user_id = ?", b.id, user.id);
    if (!a) return err("That action is no longer waiting for approval.", 404);
    if (a.status !== "pending") return json({ ok: true, status: a.status, result: a.result });
    if (!b.approve) {
      await run(env, "UPDATE approvals SET status = 'denied', decided = ?, result = ? WHERE id = ?", now(), "The user declined this action.", a.id);
      return json({ ok: true, status: "denied" });
    }
    const builtin = a.connector_id === "builtin";
    const conn = builtin ? null : await one(env, "SELECT * FROM connectors WHERE id = ? AND user_id = ?", a.connector_id, user.id);
    const started = Date.now();
    let ok = false, text = "";
    if (builtin) {
      try { const { apiCall } = await import("./apitools.js"); const res = await apiCall(env, user, parse(a.args, {}), { write: true }); ok = !!res.ok; text = JSON.stringify(res); }
      catch (e) { text = String(e && e.message || e); }
    } else if (!conn) text = "The app is no longer connected.";
    else {
      const pool = connectorPool(env);
      try {
        const res = await pool.call(conn, a.tool, parse(a.args, {}));
        ok = res.ok; text = res.text;
      } catch (e) { text = String(e && e.message || e); }
      finally { await pool.closeAll(); }
    }
    const status = ok ? "done" : "failed";
    await run(env, "UPDATE approvals SET status = ?, decided = ?, result = ? WHERE id = ?", status, now(), text.slice(0, 4000), a.id);
    await logRun(env, user, a.conv_id, { label: (builtin ? "API" : conn ? conn.name : "app") + " · " + a.tool, kind: builtin ? "api" : "mcp", ok, ms: Date.now() - started, output: text }).catch(() => {});
    return json({ ok: true, status, result: text.slice(0, 4000) });
  }
  return err("Not found", 404);
}

// Share links: a read-only snapshot of a chat that anyone with the link can open. Tool outputs are never included.
import { json, err, body, now } from "./util.js";
import { all, one, run } from "./db.js";

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, title TEXT, snapshot TEXT, created INTEGER, revoked INTEGER DEFAULT 0)");
  ready = true;
}
const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function snapshot(env, convId) {
  const rows = await all(env, "SELECT role, content, created FROM msgs WHERE conv_id = ? ORDER BY created, id", convId);
  return rows.map((r) => {
    let c; try { c = JSON.parse(r.content); } catch (e) { c = { text: String(r.content || "") }; }
    if (typeof c === "string") c = { text: c };
    c = c || {};
    return { role: r.role === "user" ? "user" : "assistant", text: String(c.text || "").replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+/g, "").slice(0, 60000), steps: (c.tools || []).filter((t) => t && t.label).map((t) => String(t.label).slice(0, 80)).slice(0, 30), at: r.created };
  }).filter((m) => m.text.trim() || m.steps.length);
}
export async function shareRoutes(env, req, path, user) {
  await tables(env);
  const b = await body(req);
  if (path === "/api/share" && req.method === "POST") {
    const conv = await one(env, "SELECT id, title FROM convs WHERE id = ? AND user_id = ?", String(b.conv_id || ""), user.id);
    if (!conv) return err("Chat not found", 404);
    const snap = JSON.stringify(await snapshot(env, conv.id));
    const ex = await one(env, "SELECT token FROM shares WHERE conv_id = ? AND user_id = ? AND revoked = 0", conv.id, user.id);
    let t;
    if (ex) { t = ex.token; await run(env, "UPDATE shares SET snapshot = ?, title = ?, created = ? WHERE token = ?", snap, conv.title, now(), t); }
    else { t = newToken(); await run(env, "INSERT INTO shares (token, user_id, conv_id, title, snapshot, created) VALUES (?, ?, ?, ?, ?, ?)", t, user.id, conv.id, conv.title, snap, now()); }
    return json({ ok: true, url: new URL(req.url).origin + "/s/" + t });
  }
  if (path === "/api/share/revoke" && req.method === "POST") {
    await run(env, "UPDATE shares SET revoked = 1 WHERE conv_id = ? AND user_id = ?", String(b.conv_id || ""), user.id);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function md(src) {
  const parts = String(src || "").split(/\x60\x60\x60/);
  return parts.map((p, i) => {
    if (i % 2 === 1) return "<pre><code>" + esc(p.replace(/^[a-zA-Z0-9_-]*\n/, "")) + "</code></pre>";
    let h = esc(p);
    h = h.replace(/\x60([^\x60\n]+)\x60/g, "<code>$1</code>");
    h = h.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
    h = h.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="nofollow noopener" target="_blank">$1</a>');
    h = h.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" rel="nofollow noopener" target="_blank">$2</a>');
    h = h.replace(/^#{1,6} (.+)$/gm, "<h3>$1</h3>");
    h = h.replace(/^\s*[-*] (.+)$/gm, "<li>$1</li>");
    h = h.replace(/^\|.*\|$/gm, (row) => /^\|[\s:|-]+\|$/.test(row) ? "" : "<div class=\"tr\">" + row.slice(1, -1).split("|").map((c) => "<span>" + c.trim() + "</span>").join("") + "</div>");
    return h.split(/\n{2,}/).map((b) => /^<(h3|li|div|pre)/.test(b.trim()) ? b.replace(/\n/g, "") : "<p>" + b.replace(/\n/g, "<br>") + "</p>").join("");
  }).join("");
}
export async function sharePage(env, token) {
  await tables(env);
  const s = /^[0-9a-f]{32}$/.test(token) ? await one(env, "SELECT title, snapshot, created FROM shares WHERE token = ? AND revoked = 0", token) : null;
  const head = (t) => "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex\"><title>" + esc(t) + " · Novion</title><style>" +
    "body{margin:0;background:#0b0d12;color:#e7e9ee;font:15px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}main{max-width:760px;margin:0 auto;padding:28px 18px 80px}" +
    "header{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid #1f2430;padding-bottom:14px;margin-bottom:22px}h1{font-size:20px;margin:0}small,.meta{color:#8b93a7;font-size:12.5px}" +
    ".m{margin:18px 0}.u{background:#161a24;border:1px solid #232a38;border-radius:14px;padding:10px 14px;margin-left:12%}.a h3{font-size:16px;margin:14px 0 6px}" +
    ".steps{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.steps span{font-size:12px;color:#8b93a7;border:1px solid #232a38;border-radius:999px;padding:2px 9px}" +
    "pre{background:#11141b;border:1px solid #232a38;border-radius:10px;padding:12px;overflow:auto}code{font-family:ui-monospace,Menlo,monospace;font-size:13px}a{color:#a5b4fc}li{margin-left:18px}" +
    ".tr{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px;border-bottom:1px solid #1f2430;padding:4px 0;font-size:13.5px}.cta{display:inline-block;background:#a5b4fc;color:#0b0d12;border-radius:999px;padding:7px 14px;font-weight:600;text-decoration:none}" +
    "</style></head><body><main>";
  if (!s) return new Response(head("Not found") + "<h1>This shared chat isn't available</h1><p class=\"meta\">The link may have been turned off by its owner.</p></main></body></html>", { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  let msgs = []; try { msgs = JSON.parse(s.snapshot); } catch (e) {}
  const body = msgs.map((m) => m.role === "user" ? "<div class=\"m u\">" + md(m.text) + "</div>" : "<div class=\"m a\">" + (m.steps.length ? "<div class=\"steps\">" + m.steps.map((x) => "<span>" + esc(x) + "</span>").join("") + "</div>" : "") + md(m.text) + "</div>").join("");
  return new Response(head(s.title || "Shared chat") + "<header><div><h1>" + esc(s.title || "Shared chat") + "</h1><div class=\"meta\">Shared from Novion · " + new Date(s.created).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + "</div></div><a class=\"cta\" href=\"/\">Try Novion</a></header>" + body + "</main></body></html>", { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

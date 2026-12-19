// CurrentFlo CRM link — connects a Novion account and a CurrentFlo CRM team, both ways.
//   Novion -> CRM: a "CurrentFlo CRM" Pipeline (MCP connector at https://currentflo.com/mcp) with a key the CRM issues.
//   CRM -> Novion: the CRM posts to /hook/crm/<code> ("ask" answers questions about a contact from inside the CRM).
// Pairing: CRM "Connect Novion" -> GET /connect/currentflo (signed-in user approves) -> back to the CRM with a one-time code
//   -> the CRM calls /hook/crm/<code> {action:"pair", key} and Novion saves the connector, sealed with VAULT_KEY.
// House rule: no template literals.
import { json, err, uid, now, clip, seal } from "./util.js";
import { one, run } from "./db.js";
import { refreshTools } from "./mcp.js";
import { complete } from "./llm.js";
import { currentUser } from "./auth.js";

const CRM_MCP = "https://currentflo.com/mcp";
const CRM_BACK = "https://currentflo.com/crm";
let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS crm_link (user_id TEXT PRIMARY KEY, code TEXT UNIQUE, created INTEGER, paired INTEGER, team TEXT, connector_id TEXT, last_seen INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS crm_asks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, at INTEGER)");
  ready = true;
}
function newCode() { const b = new Uint8Array(24); crypto.getRandomValues(b); return Array.from(b, function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
function page(title, inner) {
  const html = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + esc(title) + " · Novion</title>" +
    "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B0F17;color:#E6EAF2;font:15px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}" +
    ".c{width:min(440px,92vw);background:#121826;border:1px solid #232B3D;border-radius:18px;padding:28px}h1{font-size:21px;margin:14px 0 6px}p{color:#9AA4B8;margin:8px 0}" +
    "ul{color:#C8D0DE;padding-left:20px;margin:12px 0}li{margin:4px 0}.r{display:flex;gap:10px;margin-top:22px}" +
    ".b{flex:1;display:block;text-align:center;padding:12px;border-radius:12px;border:1px solid #2A3348;background:#1A2132;color:#E6EAF2;font:600 15px inherit;text-decoration:none;cursor:pointer}" +
    ".b.p{background:linear-gradient(135deg,#7DD3FC,#22D3EE);color:#04121A;border:0}.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:17px}" +
    ".ring{width:26px;height:26px;border-radius:50%;border:3px solid #22D3EE;border-right-color:#7DD3FC;display:grid;place-items:center}.ring i{width:6px;height:6px;border-radius:50%;background:#7DD3FC}</style></head><body><div class=\"c\">" +
    "<div class=\"logo\"><span class=\"ring\"><i></i></span>Novion</div>" + inner + "</div></body></html>";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "x-content-type-options": "nosniff" } });
}

// GET shows the approval screen; POST (same-origin form) issues a fresh one-time code and returns to the CRM.
export async function crmConnectPage(env, req) {
  await tables(env);
  const url = new URL(req.url);
  const user = await currentUser(env, req);
  if (!user || user.guest) {
    return page("Connect CurrentFlo CRM", "<h1>Sign in to connect</h1><p>Sign in to your Novion account (not a guest session), then open this link again to connect your CurrentFlo CRM.</p><div class=\"r\"><a class=\"b\" href=\"" + CRM_BACK + "\">Back to CRM</a><a class=\"b p\" href=\"/\">Sign in to Novion</a></div>");
  }
  if (req.method === "POST") {
    if (req.headers.get("origin") !== url.origin) return err("Cross-origin request blocked", 403);
    const code = newCode();
    const have = await one(env, "SELECT user_id FROM crm_link WHERE user_id = ?", user.id);
    if (have) await run(env, "UPDATE crm_link SET code = ?, created = ? WHERE user_id = ?", code, now(), user.id);
    else await run(env, "INSERT INTO crm_link (user_id, code, created) VALUES (?, ?, ?)", user.id, code, now());
    return new Response(null, { status: 303, headers: { location: CRM_BACK + "#novion=" + code, "cache-control": "no-store" } });
  }
  return page("Connect CurrentFlo CRM", "<h1>Connect CurrentFlo CRM?</h1><p>Signed in as <b>" + esc(user.email || user.name) + "</b>.</p>" +
    "<ul><li>Novion gets a <b>CurrentFlo CRM</b> Pipeline: search, add and update contacts, log calls and follow-ups, work the lead inbox.</li>" +
    "<li>Your CRM gets <b>Ask Novion</b> on every contact for drafts, call openers and next steps, using your Novion model.</li>" +
    "<li>Changes Novion makes follow your approval settings. Disconnect any time from the CRM.</li></ul>" +
    "<form method=\"post\" class=\"r\"><a class=\"b\" href=\"" + CRM_BACK + "\">Cancel</a><button class=\"b p\" type=\"submit\">Connect</button></form>");
}

// Called by the CurrentFlo worker (service binding). The 48-hex code is the shared secret.
export async function crmHook(env, req, path) {
  await tables(env);
  if (req.method !== "POST") return err("Not found", 404);
  const code = path.split("/")[3] || "";
  if (!/^[a-f0-9]{48}$/.test(code)) return err("Not found", 404);
  const link = await one(env, "SELECT * FROM crm_link WHERE code = ?", code);
  if (!link) return err("This Novion link is no longer valid. Click Connect Novion in the CRM again.", 404);
  let b = {}; try { b = JSON.parse(await req.text()) || {}; } catch (e) { return err("Bad request", 400); }
  await run(env, "UPDATE crm_link SET last_seen = ? WHERE user_id = ?", now(), link.user_id);

  if (b.action === "pair") {
    if (b.mcp_url !== CRM_MCP) return err("Unknown CRM address", 400);
    const key = String(b.key || "");
    if (!/^cfk_[A-Za-z0-9_-]{20,80}$/.test(key)) return err("Bad key", 400);
    if (link.paired && now() - link.created > 900000) return err("This link code was already used. Click Connect Novion again.", 409);
    if (!link.paired && now() - link.created > 900000) return err("This link code expired. Click Connect Novion again.", 410);
    const secret = await seal(env, { token: key });
    let c = link.connector_id ? await one(env, "SELECT id FROM connectors WHERE id = ? AND user_id = ?", link.connector_id, link.user_id) : null;
    if (!c) c = await one(env, "SELECT id FROM connectors WHERE user_id = ? AND preset = 'currentflo'", link.user_id);
    let id;
    if (c) { id = c.id; await run(env, "UPDATE connectors SET url = ?, transport = 'http', auth = 'bearer', secret = ?, enabled = 1, status = 'new', updated = ? WHERE id = ?", CRM_MCP, secret, now(), id); }
    else { id = uid("c"); await run(env, "INSERT INTO connectors (id, user_id, name, url, transport, auth, secret, enabled, status, preset, created, updated) VALUES (?, ?, ?, ?, 'http', 'bearer', ?, 1, 'new', 'currentflo', ?, ?)", id, link.user_id, "CurrentFlo CRM", CRM_MCP, secret, now(), now()); }
    await run(env, "UPDATE crm_link SET paired = ?, team = ?, connector_id = ? WHERE user_id = ?", now(), clip(String(b.team || ""), 80), id, link.user_id);
    let tools = 0, error = null;
    try { tools = (await refreshTools(env, await one(env, "SELECT * FROM connectors WHERE id = ?", id))).length; } catch (e) { error = "Saved. Tools will load on first use (" + String(e.message).slice(0, 120) + ")"; }
    return json({ ok: true, tools: tools, error: error });
  }

  if (!link.paired) return err("Finish connecting Novion first.", 400);

  if (b.action === "ask") {
    const day = await one(env, "SELECT COUNT(*) n FROM crm_asks WHERE user_id = ? AND at >= ?", link.user_id, now() - 86400000);
    if (day && day.n >= 300) return err("Novion answered 300 CRM questions today. Try again tomorrow.", 429);
    const prompt = String(b.prompt || "").trim().slice(0, 2000);
    if (!prompt) return err("Ask a question first.", 400);
    const ctx = String(b.context || "").slice(0, 6000);
    await run(env, "INSERT INTO crm_asks (user_id, at) VALUES (?, ?)", link.user_id, now());
    const system = "You are Novion, an AI assistant built by CurrentFlo, answering inside the CurrentFlo CRM for a licensed sales rep. " +
      "Use only the contact record you are given and never invent facts about the person. Keep answers short and ready to use, in plain text without markdown headers. " +
      "Texts: friendly, honest, under 60 words, sign off with the rep's first name placeholder [Your name]; for a first outreach add 'Reply STOP to opt out'. " +
      "Never pressure, never promise rates or approval, never claim to be human. If the record says the person asked not to be contacted, do not draft any outreach and say so.";
    let text;
    try { text = await complete(env, link.user_id, system, "Contact record:\n" + ctx + "\n\nRequest: " + prompt, { max_tokens: 900, effort: "low" }); }
    catch (e) { return err("Novion's model is unavailable: " + String(e.message).slice(0, 160), 503); }
    return json({ text: String(text || "").slice(0, 4000) });
  }

  if (b.action === "unpair") {
    if (link.connector_id) await run(env, "DELETE FROM connectors WHERE id = ? AND user_id = ?", link.connector_id, link.user_id);
    await run(env, "UPDATE crm_link SET paired = NULL, connector_id = NULL, code = ? WHERE user_id = ?", newCode(), link.user_id);
    return json({ ok: true });
  }
  if (b.action === "status") return json({ ok: true, paired: true, team: link.team || "" });
  return err("Unknown action", 400);
}

// Novion v15: Publish. Anything Novion builds (a web page, game or React app) gets a public link that always
// shows the latest version, so an Autopilot build updates live while the council keeps improving it.
// The built code runs only inside a sandboxed iframe (no access to Novion's cookies or API). No template literals.
import { json, err, body, now } from "./util.js";
import { one, run } from "./db.js";
import APP from "./client/app.txt";

let ready = false;
async function table(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS pubs (token TEXT PRIMARY KEY, user_id TEXT, artifact_id TEXT, created INTEGER, revoked INTEGER DEFAULT 0)");
  await run(env, "CREATE INDEX IF NOT EXISTS pubs_art ON pubs(artifact_id)");
  ready = true;
}
const OK_TYPES = ["html", "react", "svg"];
const tok = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(new RegExp("\u2028", "g"), "\\u2028").replace(new RegExp("\u2029", "g"), "\\u2029");
// The preview helpers from the app (storageShim + reactDoc), so a published React app renders exactly like the preview.
const LIB = (() => { const a = APP.indexOf("function storageShim("), b = APP.indexOf("function extFor("); return a > 0 && b > a ? APP.slice(a, b) : ""; })();

export async function publishRoutes(env, req, path, user) {
  await table(env);
  const origin = new URL(req.url).origin;
  if (path.startsWith("/api/publish/") && req.method === "GET") {
    const id = path.slice(13);
    const p = await one(env, "SELECT token FROM pubs WHERE artifact_id = ? AND user_id = ? AND revoked = 0", id, user.id);
    return json({ url: p ? origin + "/p/" + p.token : null });
  }
  if (req.method !== "POST") return err("Not found", 404);
  const b = await body(req);
  const a = await one(env, "SELECT id, type, title FROM artifacts WHERE id = ? AND user_id = ?", String(b.artifact_id || ""), user.id);
  if (!a) return err("Artifact not found", 404);
  if (path === "/api/publish") {
    if (!OK_TYPES.includes(a.type)) return err("Only web pages, games, apps and SVG graphics can be published.", 400);
    const ex = await one(env, "SELECT token FROM pubs WHERE artifact_id = ? AND user_id = ? AND revoked = 0", a.id, user.id);
    let t = ex && ex.token;
    if (!t) { t = tok(); await run(env, "INSERT INTO pubs (token, user_id, artifact_id, created) VALUES (?, ?, ?, ?)", t, user.id, a.id, now()); }
    return json({ ok: true, url: origin + "/p/" + t });
  }
  if (path === "/api/publish/off") {
    await run(env, "UPDATE pubs SET revoked = 1 WHERE artifact_id = ? AND user_id = ?", a.id, user.id);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

async function load(env, token) {
  if (!/^[0-9a-f]{24}$/.test(token)) return null;
  return one(env, "SELECT a.id, a.type, a.title, a.content, a.version FROM pubs p JOIN artifacts a ON a.id = p.artifact_id AND a.user_id = p.user_id WHERE p.token = ? AND p.revoked = 0", token);
}

export async function publicPage(env, rest) {
  await table(env);
  const isJson = rest.endsWith(".json"), token = isJson ? rest.slice(0, -5) : rest;
  const a = await load(env, token);
  if (isJson) {
    const h = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" };
    if (!a) return new Response(JSON.stringify({ error: "not found" }), { status: 404, headers: h });
    return new Response(JSON.stringify({ id: a.id, type: a.type, title: a.title, version: a.version, content: a.content }), { headers: h });
  }
  if (!a) return new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Not found</title><body style='margin:0;display:grid;place-items:center;min-height:100vh;background:#000;color:#9db0cf;font:15px system-ui'><div style='text-align:center'><h1 style='color:#e8f0ff;font-size:20px'>This page isn't published</h1><p>The owner may have turned the link off.</p></div>", { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  const data = { id: a.id, type: a.type, title: a.title, version: a.version, content: a.content };
  const page = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + esc(a.title || "Built with Novion") + "</title>" +
    "<meta property=\"og:title\" content=\"" + esc(a.title || "Built with Novion") + "\"><meta property=\"og:description\" content=\"Built with Novion, the AI workspace from CurrentFlo.\">" +
    "<style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}.nv{position:fixed;right:10px;bottom:10px;z-index:9;font:12px/1 system-ui,sans-serif;background:rgba(0,0,0,.72);color:#cfe8ff;padding:7px 10px;border-radius:999px;text-decoration:none;opacity:.85}.nv:hover{opacity:1}</style></head><body>" +
    "<iframe id=\"f\" title=\"" + esc(a.title || "App") + "\" sandbox=\"allow-scripts allow-forms allow-modals allow-popups allow-downloads\"></iframe>" +
    "<a class=\"nv\" href=\"https://novion.currentflo.com/\" target=\"_blank\" rel=\"noopener\">Built with Novion</a>" +
    "<script>(function(){\n" + LIB + "\nfunction esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}\n" +
    "var TOKEN=" + safeJson(token) + ",cur=" + safeJson(data) + ",f=document.getElementById('f');\n" +
    "function docFor(a){if(a.type==='react')return reactDoc(a.content,a.id);if(a.type==='svg')return '<!doctype html><body style=\"margin:0;display:grid;place-items:center;min-height:100vh;background:#fff\">'+a.content+'</body>';return a.content;}\n" +
    "function show(a){document.title=a.title||'Built with Novion';f.srcdoc=docFor(a);}\n" +
    "show(cur);\n" +
    "setInterval(function(){if(document.visibilityState!=='visible')return;fetch('/p/'+TOKEN+'.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(n){if(n&&n.version!==cur.version){cur=n;show(n);}}).catch(function(){});},20000);\n" +
    "})();</script></body></html>";
  return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } });
}

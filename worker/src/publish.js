// Novion v15: Publish. Anything Novion builds (a web page, game or React app) gets a public link that always
// shows the latest version, so an Autopilot build updates live while the council keeps improving it.
// The built code runs only inside a sandboxed iframe (no access to Novion's cookies or API). No template literals.
import { json, err, body, now, uid, fitHtml, niceTitle } from "./util.js";
import { all, one, run } from "./db.js";
import { shootArtifact } from "./builtins.js";
import { KIT_APP, KIT_HOST, homeTables } from "./appkit.js";
import { remixSources34 } from "./real34.js";
import { ensureHome, homeInfo, homeSave, byName, recheck, makeIcon, barParts, appLd } from "./explore.js";
import APP from "./client/app.txt";

let ready = false;
async function table(env) {
  if (ready) return;
  await homeTables(env);
  await run(env, "CREATE TABLE IF NOT EXISTS pubs (token TEXT PRIMARY KEY, user_id TEXT, artifact_id TEXT, created INTEGER, revoked INTEGER DEFAULT 0)");
  await run(env, "CREATE INDEX IF NOT EXISTS pubs_art ON pubs(artifact_id)");
  // v20: remix switch, front-page pick, preview pictures. The probe keeps cold starts to one read.
  const ok = await one(env, "SELECT remix, featured, blurb, remixes FROM pubs LIMIT 1").then(() => true, () => false);
  if (!ok) for (const c of ["remix INTEGER DEFAULT 0", "featured INTEGER DEFAULT 0", "blurb TEXT", "remixes INTEGER DEFAULT 0"]) await run(env, "ALTER TABLE pubs ADD COLUMN " + c).catch(() => {});
  await run(env, "CREATE TABLE IF NOT EXISTS pub_shots (token TEXT PRIMARY KEY, version INTEGER, b64 TEXT, created INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS pub_remixes (conv_id TEXT PRIMARY KEY, token TEXT, user_id TEXT, created INTEGER)");
  ready = true;
}
const ownerOf = (env, user) => !!env.OWNER_ID && !!user && user.id === env.OWNER_ID;

// v20: one picture per published page, for link previews (Facebook, X, iMessage) and the example cards.
// Taken after publishing and again when the page changed, at most every 10 minutes per page and 80 a day in all.
async function shoot(env, token, a) {
  try {
    if (!env.BROWSER || !OK_TYPES.includes(a.type)) return;
    const s = await one(env, "SELECT version, created, (b64 IS NOT NULL) AS has FROM pub_shots WHERE token = ?", token);
    if (s && s.has && s.version === a.version) return;
    if (s && now() - s.created < (s.has ? 600000 : 1800000)) return;
    const n = await one(env, "SELECT COUNT(*) AS n FROM pub_shots WHERE created > ?", now() - 86400000);
    if (n && n.n >= 80) return;
    await run(env, "INSERT INTO pub_shots (token, version, b64, created) VALUES (?, ?, NULL, ?) ON CONFLICT(token) DO UPDATE SET created = excluded.created", token, a.version, now());
    const b64 = await shootArtifact(env, a.type, a.content);
    if (b64 && b64.length < 1500000) await run(env, "UPDATE pub_shots SET b64 = ?, version = ?, created = ? WHERE token = ?", b64, a.version, now(), token);
  } catch (e) { console.log("shot: " + (e && e.message)); }
}
const OK_TYPES = ["html", "react", "svg"];
const tok = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(new RegExp("\u2028", "g"), "\\u2028").replace(new RegExp("\u2029", "g"), "\\u2029");
// The preview helpers from the app (storageShim + reactDoc), so a published React app renders exactly like the preview.
const LIB = (() => { const a = APP.indexOf("function storageShim("), b = APP.indexOf("function extFor("); return (a > 0 && b > a ? APP.slice(a, b).replace("/*__KIT21__*/", () => KIT_APP) : "") + "\n" + KIT_HOST; })();

export async function publishRoutes(env, req, path, user, ctx) {
  await table(env);
  const origin = new URL(req.url).origin;
  if (path.startsWith("/api/publish/") && req.method === "GET") {
    const id = path.slice(13);
    const p = await one(env, "SELECT token, remix, featured, remixes FROM pubs WHERE artifact_id = ? AND user_id = ? AND revoked = 0", id, user.id);
    const a0 = p ? await one(env, "SELECT id, title FROM artifacts WHERE id = ? AND user_id = ?", id, user.id) : null, home = a0 ? await homeInfo(env, user, a0, p.token) : null;
    return json({ home, url: p ? origin + (home ? "/a/" + home.slug : "/p/" + p.token) : null, remix: !!(p && p.remix), remixes: (p && p.remixes) || 0, featured: !!(p && p.featured), owner: ownerOf(env, user) });
  }
  if (req.method !== "POST") return err("Not found", 404);
  const b = await body(req);
  const a = await one(env, "SELECT id, type, title, content, version FROM artifacts WHERE id = ? AND user_id = ?", String(b.artifact_id || ""), user.id);
  if (!a) return err("Artifact not found", 404);
  if (path === "/api/publish/home") {
    const p = await one(env, "SELECT token FROM pubs WHERE artifact_id = ? AND user_id = ? AND revoked = 0", a.id, user.id);
    return homeSave(env, user, a, p && p.token, b);
  }
  if (path === "/api/publish") {
    if (!OK_TYPES.includes(a.type)) return err("Only web pages, games, apps and SVG graphics can be published.", 400);
    const ex = await one(env, "SELECT token FROM pubs WHERE artifact_id = ? AND user_id = ? AND revoked = 0", a.id, user.id);
    let t = ex && ex.token;
    const home = await ensureHome(env, user.id, a.id, niceTitle(a.title, a.type, a.content));
    if (!t && home && home.state === "down" && /took this app down/.test(home.reason || "")) return err("Novion took this app down, so it can't be published again. Write to help@novionai.currentflo.com if you think that's a mistake.", 403);
    if (!t) { t = tok(); await run(env, "INSERT INTO pubs (token, user_id, artifact_id, created, remix) VALUES (?, ?, ?, ?, 1)", t, user.id, a.id, now()); }
    if (ctx) ctx.waitUntil(shoot(env, t, a).then(() => makeIcon(env, { id: a.id, uid: user.id, title: niceTitle(a.title, a.type, a.content), content: a.content })));
    return json({ ok: true, url: origin + (home ? "/a/" + home.slug : "/p/" + t), remix: !ex, home: home ? await homeInfo(env, user, a, t) : null });
  }
  if (path === "/api/publish/remix") {
    await run(env, "UPDATE pubs SET remix = ? WHERE artifact_id = ? AND user_id = ? AND revoked = 0", b.on ? 1 : 0, a.id, user.id);
    return json({ ok: true, remix: !!b.on });
  }
  if (path === "/api/publish/feature") {
    if (!ownerOf(env, user)) return err("Owner only.", 403);
    await run(env, "UPDATE pubs SET featured = ?, remix = CASE WHEN ? THEN 1 ELSE remix END WHERE artifact_id = ? AND user_id = ? AND revoked = 0", b.on ? now() : 0, b.on ? 1 : 0, a.id, user.id);
    return json({ ok: true, featured: !!b.on });
  }
  if (path === "/api/publish/off") {
    await run(env, "UPDATE pubs SET revoked = 1 WHERE artifact_id = ? AND user_id = ?", a.id, user.id);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

async function load(env, token) {
  if (!/^[0-9a-f]{24}$/.test(token)) return null;
  const a = await one(env, "SELECT a.id, a.user_id AS uid, a.type, a.title, a.content, a.version, p.remix, COALESCE(NULLIF(h.blurb, ''), p.blurb) AS blurb, s.version AS shot_v, h.slug, h.title AS name, h.state, h.cat, h.maker, h.likes, h.color, h.checked_v, h.checked_at, i.i512 IS NOT NULL AS icon FROM pubs p JOIN artifacts a ON a.id = p.artifact_id AND a.user_id = p.user_id LEFT JOIN pub_shots s ON s.token = p.token AND s.b64 IS NOT NULL LEFT JOIN app_homes h ON h.app = p.artifact_id LEFT JOIN app_icons i ON i.app = p.artifact_id WHERE p.token = ? AND p.revoked = 0", token);
  if (a) { if (a.type === "html") a.content = fitHtml(a.content); a.title = a.name || niceTitle(a.title, a.type, a.content); }
  return a;
}

// v20: the apps shown on the front door and on currentflo.com. Public, so it only ever lists pages picked by the owner.
export async function publicExamples(env) {
  await table(env);
  const rows = await all(env, "SELECT p.token, p.blurb, h.slug, h.title AS name, a.title, a.type, substr(a.content, 1, 4000) AS head, s.version AS v FROM pubs p JOIN artifacts a ON a.id = p.artifact_id AND a.user_id = p.user_id LEFT JOIN app_homes h ON h.app = p.artifact_id LEFT JOIN pub_shots s ON s.token = p.token AND s.b64 IS NOT NULL WHERE p.featured > 0 AND p.revoked = 0 ORDER BY p.featured LIMIT 12");
  return new Response(JSON.stringify({ examples: rows.map((r) => ({ token: r.token, slug: r.slug || null, title: r.name || niceTitle(r.title, r.type, r.head), blurb: r.blurb || "", type: r.type, image: r.v ? "/p/" + r.token + ".jpg?v=" + r.v : null })) }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } });
}

// v20: Remix. Copies a published app into the visitor's own new chat, ready to change. The original is never touched.
export async function remixRoute(env, req, user) {
  await table(env);
  const b = await body(req), token = String(b.token || "");
  const a = await load(env, token);
  if (!a || !a.remix) return err("This app can't be remixed. Its owner may have turned that off.", 404);
  const n = await one(env, "SELECT COUNT(*) AS n FROM pub_remixes WHERE user_id = ? AND created > ?", user.id, now() - 86400000);
  if (n && n.n >= 40) return err("You've remixed 40 apps today. Try again tomorrow.", 429);
  const t = now(), cid = uid("cv"), aid = uid("a"), title = String(a.title || "App").slice(0, 120);
  const plain = title.replace(/[^\p{L}\p{N} .,'&+-]/gu, " ").replace(/\s+/g, " ").trim() || "this app";
  const card = { id: aid, title: title, type: a.type };
  const msg = { text: "This is your own copy of " + plain + ". Tell me what to change and I'll edit it. The original stays as it is.", tools: [{ id: "remix", name: "create_artifact", label: "Copied " + plain, input: { title: plain, type: a.type }, ok: true, output: "", ui: { artifact: card }, ms: 0 }], model: "novion:remix", modelLabel: "Novion" };
  await env.DB.batch([
    env.DB.prepare("INSERT INTO convs (id, user_id, project_id, title, model, created, updated) VALUES (?, ?, NULL, ?, 'auto', ?, ?)").bind(cid, user.id, ("Remix: " + plain).slice(0, 80), t, t),
    env.DB.prepare("INSERT INTO artifacts (id, user_id, conv_id, title, type, language, content, version, created, updated) VALUES (?, ?, ?, ?, ?, NULL, ?, 1, ?, ?)").bind(aid, user.id, cid, title, a.type, a.content, t, t),
    env.DB.prepare("INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)").bind(cid, JSON.stringify(msg), t),
    env.DB.prepare("INSERT INTO pub_remixes (conv_id, token, user_id, created) VALUES (?, ?, ?, ?)").bind(cid, token, user.id, t),
    env.DB.prepare("UPDATE pubs SET remixes = COALESCE(remixes, 0) + 1 WHERE token = ?").bind(token)
  ]);
  if (a.type === "html") await remixSources34(env, user, cid, aid, a.content, t - 1).catch(() => 0); // v34: a multi-file app is remixed with its source files
  return json({ ok: true, conv_id: cid, artifact_id: aid, title: title });
}

// v22: /a/connect-four. An old name sends people on to the current one.
export async function namedPage(env, rest, url, ctx) {
  await table(env);
  const slug = String(rest || "").replace(/\/+$/, "").toLowerCase(), r = /^[a-z0-9-]{3,40}$/.test(slug) ? await byName(env, slug) : null;
  if (r && (r.current !== slug || rest !== slug)) return new Response(null, { status: 301, headers: { location: "/a/" + r.current + url.search, "cache-control": "public, max-age=300" } });
  return publicPage(env, r ? r.token : "-", url, ctx, slug);
}
export async function publicPage(env, rest, url, ctx, named) {
  await table(env);
  if (rest.endsWith(".jpg")) {
    const tk = rest.slice(0, -4);
    const s = /^[0-9a-f]{24}$/.test(tk) ? await one(env, "SELECT s.b64 FROM pub_shots s JOIN pubs p ON p.token = s.token WHERE s.token = ? AND p.revoked = 0", tk) : null;
    if (!s || !s.b64) return new Response(null, { status: 302, headers: { location: "/og-v4.png", "cache-control": "no-store" } });
    return new Response(Uint8Array.from(atob(s.b64), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=" + (url && url.searchParams.get("v") ? 604800 : 600), "x-content-type-options": "nosniff" } });
  }
  const isJson = rest.endsWith(".json"), token = isJson ? rest.slice(0, -5) : rest;
  const a = await load(env, token);
  if (isJson) {
    const h = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" };
    if (!a) return new Response(JSON.stringify({ error: "not found" }), { status: 404, headers: h });
    return new Response(JSON.stringify({ id: a.id, type: a.type, title: a.title, version: a.version, content: a.content }), { headers: h });
  }
  if (!a) return new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Not found</title><body style='margin:0;display:grid;place-items:center;min-height:100vh;background:#000;color:#9db0cf;font:15px system-ui'><div style='text-align:center'><h1 style='color:#e8f0ff;font-size:20px'>This page isn't published</h1><p>The owner may have turned the link off.</p></div>", { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  if (!a.slug) { const h = await ensureHome(env, a.uid, a.id, a.title).catch(() => null); if (h) a.slug = h.slug; }
  const embed = !!(url && url.searchParams.get("embed")), listed = a.state === "on", bar = (!!a.remix || listed) && !!a.slug && !embed;
  if (!named && !embed && a.slug) return new Response(null, { status: 302, headers: { location: "/a/" + a.slug + (url ? url.search : ""), "cache-control": "no-store" } });
  if (ctx) ctx.waitUntil((a.shot_v !== a.version ? shoot(env, token, a) : Promise.resolve()).then(() => a.icon ? null : makeIcon(env, a)).then(() => listed ? recheck(env, a) : null));
  const part = bar ? await barParts(env, a, token) : null;
  const here = "https://app.novionai.currentflo.com" + (a.slug ? "/a/" + a.slug : "/p/" + token), shot = "https://app.novionai.currentflo.com/p/" + token, name = esc(a.title || "Built with Novion");
  const pic = a.shot_v ? shot + ".jpg?v=" + a.shot_v : "https://app.novionai.currentflo.com/og-v4.png";
  const desc = esc((a.blurb ? a.blurb + " " : "") + (a.remix ? "Made with Novion. Open it, then remix it into your own." : "Built with Novion, the AI workspace from CurrentFlo."));
  const data = { id: a.id, type: a.type, title: a.title, version: a.version, content: a.content };
  const report = "mailto:help@novionai.currentflo.com?subject=" + encodeURIComponent("Report a Novion app") + "&amp;body=" + encodeURIComponent("What's wrong with this app?\n\n\n" + here);
  const page = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + esc(a.title || "Built with Novion") + "</title>" +
    "<meta name=\"description\" content=\"" + desc + "\"><link rel=\"canonical\" href=\"" + here + "\"><meta name=\"robots\" content=\"" + (listed && !embed ? "index,follow" : "noindex") + "\"><meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"Novion\"><meta property=\"og:url\" content=\"" + here + "\"><meta property=\"og:title\" content=\"" + name + "\"><meta property=\"og:description\" content=\"" + desc + "\">" +
    "<meta property=\"og:image\" content=\"" + pic + "\"><meta property=\"og:image:width\" content=\"1200\"><meta property=\"og:image:height\" content=\"630\"><meta property=\"og:image:alt\" content=\"" + name + "\">" +
    "<meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"twitter:title\" content=\"" + name + "\"><meta name=\"twitter:description\" content=\"" + desc + "\"><meta name=\"twitter:image\" content=\"" + pic + "\"><link rel=\"icon\" href=\"/p/" + token + "/icon-192.png\"><link rel=\"apple-touch-icon\" href=\"/p/" + token + "/icon-192.png\"><link rel=\"manifest\" href=\"/p/" + token + "/app.webmanifest\"><meta name=\"theme-color\" content=\"#000000\"><meta name=\"mobile-web-app-capable\" content=\"yes\"><meta name=\"apple-mobile-web-app-capable\" content=\"yes\"><meta name=\"apple-mobile-web-app-title\" content=\"" + name.slice(0, 30) + "\">" + (listed ? appLd(a, here, pic) : "") +
    "<style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}.nv{position:fixed;right:10px;bottom:10px;z-index:9;font:12px/1 system-ui,sans-serif;background:rgba(0,0,0,.72);color:#cfe8ff;padding:7px 10px;border-radius:999px;text-decoration:none;opacity:.85}.nv:hover{opacity:1}.rp2{right:auto;left:10px;opacity:.6}" +
    (part ? part.css : "") +
    "</style></head><body>" +
    "<iframe id=\"f\" title=\"" + esc(a.title || "App") + "\" sandbox=\"allow-scripts allow-forms allow-modals allow-popups allow-downloads\" allow=\"clipboard-write *; fullscreen *; autoplay *\"></iframe>" +
    (part ? part.html : embed ? "" : "<a class=\"nv\" href=\"https://novion.currentflo.com/\" target=\"_blank\" rel=\"noopener\">Built with Novion</a><a class=\"nv rp2\" href=\"" + report + "\">Report</a>") +
    "<script>(function(){\n" + LIB + "\nfunction esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}\n" +
    "var NVK21={live:true,joined:(new URLSearchParams(location.search).get('room')||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,24),url:location.origin+location.pathname};var TOKEN=" + safeJson(token) + ",cur=" + safeJson(data) + ",f=document.getElementById('f');\n" +
    "function docFor(a){if(a.type==='react')return reactDoc(a.content,a.id);if(a.type==='svg')return '<!doctype html><body style=\"margin:0;display:grid;place-items:center;min-height:100vh;background:#fff\">'+a.content+'</body>';var s=storageShim(a.id),H=/<head[^>]*>/i;return H.test(a.content)?a.content.replace(H,function(m){return m+s;}):s+a.content;}\n" +
    "function show(a){document.title=a.title||'Built with Novion';f.srcdoc=docFor(a);}\n" +
    "var host=novionHost21(TOKEN,f," + (embed ? "true" : "false") + ");show(cur);\n" +
    "setInterval(function(){if(document.visibilityState!=='visible')return;fetch('/p/'+TOKEN+'.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(n){if(n&&n.version!==cur.version){cur=n;host.reset();show(n);}}).catch(function(){});},20000);\n" +
    "})();</script>" + (part ? "<script>" + part.js + "</script>" : "") + "</body></html>";
  return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-robots-tag": listed && !embed ? "all" : "noindex" } });
}

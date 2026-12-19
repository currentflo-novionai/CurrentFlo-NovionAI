// Installable app (PWA): web manifest, service worker, and app icons.
// Icons are drawn once by the signed-in browser (canvas) from the Novion logo, uploaded, and served from D1.
// House rule: no template literals.
import { json, err, body } from "./util.js";
import { one, run } from "./db.js";

const MANIFEST = {
  name: "Novion", short_name: "Novion", description: "The orchestra you always needed: every model, bot and tool playing as one.",
  id: "/", start_url: "/?source=app", scope: "/", display: "standalone", display_override: ["standalone", "minimal-ui"],
  lang: "en-US", dir: "ltr", prefer_related_applications: false, launch_handler: { client_mode: "focus-existing" },
  orientation: "portrait", background_color: "#000000", theme_color: "#000000", categories: ["productivity", "business"],
  icons: [
    { src: "/icon-192.png?v=5", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png?v=5", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-maskable-512.png?v=5", sizes: "512x512", type: "image/png", purpose: "maskable" }
  ],
  shortcuts: [{ name: "New chat", url: "/?source=shortcut" }, { name: "Research", url: "/?source=shortcut&prompt=%2Fresearch%20" }, { name: "Build a tool", url: "/?source=shortcut&prompt=Build%20a%20tool%20that%20" }],
  share_target: { action: "/", method: "GET", params: { title: "title", text: "text", url: "url" } }
};
const OFFLINE = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Novion</title><body style='margin:0;min-height:100vh;display:grid;place-items:center;background:#212121;color:#e8f1ff;font:16px system-ui,sans-serif;text-align:center'><div><div style='width:64px;height:64px;margin:0 auto 18px;border-radius:50%;border:6px solid #38d4f5;border-top-color:#7ab8ff;box-sizing:border-box'></div><h1 style='font-size:22px;margin:0 0 8px'>Novion is offline</h1><p style='margin:0 0 18px;opacity:.7'>Your chats and tools are safe. Reconnect and Novion picks up where you left off.</p><button onclick='location.reload()' style='background:#38d4f5;color:#06101c;border:0;border-radius:10px;padding:10px 18px;font-size:16px'>Try again</button></div>";
const SW = [
  "const SHELL = 'novion-shell-v4', ASSETS = 'novion-assets-v5';",
  "const OFFLINE = " + JSON.stringify(OFFLINE) + ";",
  "self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/']).catch(() => {}))); });",
  "self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });",
  "self.addEventListener('fetch', (e) => {",
  "  const u = new URL(e.request.url);",
  "  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/hook/')) return;",
  "  if (e.request.mode === 'navigate') {",
  "    const off = () => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } });",
  "    if (!(u.pathname === '/' || /^\\/c\\/[\\w-]+$/.test(u.pathname))) { e.respondWith(fetch(e.request).catch(() => caches.match('/').then((r) => r || off()))); return; }",
  "    const net = fetch(e.request);",
  "    e.waitUntil(net.then((r) => { if (r.ok && (r.headers.get('content-type') || '').indexOf('text/html') === 0) { const copy = r.clone(); return caches.open(SHELL).then((c) => c.put('/', copy)); } }).catch(() => {}));",
  "    e.respondWith(caches.open(SHELL).then((c) => c.match('/')).then((hit) => hit || net).catch(() => net).catch(() => off()));",
  "    return;",
  "  }",
  "  if (/\\.(png|svg|ico|webmanifest)$/.test(u.pathname)) e.respondWith(caches.open(ASSETS).then((c) => c.match(e.request).then((hit) => { const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit); return hit || net; })));",
  "});",
  "self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch (x) { d = { title: 'Novion', body: e.data && e.data.text() }; } e.waitUntil(self.registration.showNotification(d.title || 'Novion', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url || '/' } })); });",
  "self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { const u = (e.notification.data && e.notification.data.url) || '/'; for (const c of cs) { if ('focus' in c) { c.navigate(u).catch(() => {}); return c.focus(); } } return self.clients.openWindow(u); })); });"
].join("\n");
const SIZES = { "180": 1, "192": 1, "512": 1, "m512": 1, "og": 1, "og2": 1, "og3": 1, "og4": 1 };
let ready = false;
async function iconTable(env) { if (ready) return; await run(env, "CREATE TABLE IF NOT EXISTS pwa_icons (k TEXT PRIMARY KEY, b64 TEXT, updated INTEGER)"); ready = true; }
const CACHE = new Map();
function iconKey(path) {
  if (path === "/og-v4.png" || path === "/og.png" || path === "/og-image.png") return "og4";
  if (path === "/og-v3.png") return "og3";
  if (path === "/og-v2.png") return "og2";
  const m = path.match(/^\/(apple-touch-icon(?:-precomposed)?|icon-(maskable-)?(\d+))\.png$/);
  if (!m) return null;
  if (m[2]) return m[3] === "512" ? "m512" : null;
  if (!m[3]) return "180";
  return SIZES[m[3]] ? m[3] : null;
}
export async function pwaAsset(env, path) {
  if (path === "/.well-known/assetlinks.json") { await iconTable(env); const r = await one(env, "SELECT b64 FROM pwa_icons WHERE k = 'android'"); const cfg = r ? JSON.parse(r.b64) : null; return new Response(JSON.stringify(cfg ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: cfg.package, sha256_cert_fingerprints: [cfg.sha256] } }] : []), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } }); }
  if (path === "/.well-known/apple-app-site-association" || path === "/apple-app-site-association") { await iconTable(env); const r = await one(env, "SELECT b64 FROM pwa_icons WHERE k = 'ios'"); const cfg = r ? JSON.parse(r.b64) : null; const app = cfg ? cfg.team + "." + cfg.bundle : null; return new Response(JSON.stringify({ applinks: { apps: [], details: app ? [{ appID: app, appIDs: [app], components: [{ "/": "/*" }], paths: ["*"] }] : [] }, webcredentials: { apps: app ? [app] : [] } }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600" } }); }
  if (path === "/manifest.webmanifest") return new Response(JSON.stringify(MANIFEST), { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } });
  if (path === "/sw.js") return new Response(SW, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" } });
  const k = iconKey(path);
  if (!k) return null;
  if (!CACHE.has(k)) {
    await iconTable(env);
    const r = await one(env, "SELECT b64 FROM pwa_icons WHERE k = ?", k);
    if (!r && /^og/.test(k)) { for (const alt of ["og4", "og3", "og2", "og"]) { if (alt === k) continue; const f = await one(env, "SELECT b64 FROM pwa_icons WHERE k = ?", alt); if (f) { const s2 = atob(f.b64), b2 = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) b2[i] = s2.charCodeAt(i); return new Response(b2, { headers: { "content-type": "image/png", "cache-control": "no-cache" } }); } } }
    if (!r) return new Response("icon not generated yet", { status: 404 });
    const s = atob(r.b64), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    CACHE.set(k, b);
  }
  return new Response(CACHE.get(k), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
}
// GET /api/pwa/icons -> which icons exist; POST /api/pwa/icons { icons: { "180": "<base64 png>", ... } } fills missing ones.
export async function pwaRoutes(env, req, path, user) {
  await iconTable(env);
  if (path === "/api/pwa/android") {
    if (req.method === "GET") { const r = await one(env, "SELECT b64 FROM pwa_icons WHERE k = 'android'"); return json(r ? JSON.parse(r.b64) : {}); }
    if (env.OWNER_ID && user.id !== env.OWNER_ID) return err("Only the app owner can change this.", 403);
    const b2 = await body(req); const pkg = String(b2.package || "").trim(), sha = String(b2.sha256 || "").trim().toUpperCase();
    if (!/^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/.test(pkg)) return err("The package ID looks like com.currentflo.novion", 400);
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(sha)) return err("The SHA-256 fingerprint is 32 pairs separated by colons (AA:BB:...)", 400);
    await run(env, "INSERT INTO pwa_icons (k, b64, updated) VALUES ('android', ?, ?) ON CONFLICT(k) DO UPDATE SET b64 = excluded.b64, updated = excluded.updated", JSON.stringify({ package: pkg, sha256: sha }), Date.now());
    return json({ ok: true });
  }
  if (path === "/api/pwa/ios") {
    if (req.method === "GET") { const r = await one(env, "SELECT b64 FROM pwa_icons WHERE k = 'ios'"); return json(r ? JSON.parse(r.b64) : {}); }
    if (env.OWNER_ID && user.id !== env.OWNER_ID) return err("Only the app owner can change this.", 403);
    const bi = await body(req); const team = String(bi.team || "").trim().toUpperCase(), bundle = String(bi.bundle || "").trim();
    if (!/^[A-Z0-9]{10}$/.test(team)) return err("The Apple Team ID is 10 letters and numbers (find it at developer.apple.com under Membership).", 400);
    if (!/^[a-zA-Z][\w-]*(\.[a-zA-Z][\w-]*)+$/.test(bundle)) return err("The bundle ID looks like com.currentflo.novion", 400);
    await run(env, "INSERT INTO pwa_icons (k, b64, updated) VALUES ('ios', ?, ?) ON CONFLICT(k) DO UPDATE SET b64 = excluded.b64, updated = excluded.updated", JSON.stringify({ team: team, bundle: bundle }), Date.now());
    return json({ ok: true });
  }
  if (path === "/api/pwa/readiness") {
    const have = new Set(((await env.DB.prepare("SELECT k FROM pwa_icons").all()).results || []).map((r) => r.k));
    const checks = [
      { id: "manifest", label: "Web app manifest (name, start URL, standalone display)", ok: true },
      { id: "sw", label: "Service worker with offline screen", ok: true },
      { id: "icons", label: "App icons 192, 512 and maskable", ok: have.has("192") && have.has("512") && have.has("m512") },
      { id: "apple_icon", label: "iPhone home-screen icon (180)", ok: have.has("180") },
      { id: "android", label: "Android package ID and signing fingerprint saved (full-screen, no browser bar)", ok: have.has("android") },
      { id: "ios", label: "Apple Team ID and bundle ID saved (universal links)", ok: have.has("ios") },
      { id: "push", label: "Push notifications handled by the service worker", ok: true }
    ];
    return json({ ready: checks.every((c) => c.ok), done: checks.filter((c) => c.ok).length, total: checks.length, checks: checks });
  }
  if (path !== "/api/pwa/icons") return err("Not found", 404);
  if (req.method === "GET") { const rows = await env.DB.prepare("SELECT k FROM pwa_icons").all(); return json({ have: (rows.results || []).map((r) => r.k) }); }
  const b = await body(req);
  const icons = b && b.icons || {};
  let saved = 0;
  for (const k of Object.keys(SIZES)) {
    const v = String(icons[k] || "");
    if (!/^[A-Za-z0-9+/=]{200,900000}$/.test(v) || !v.startsWith("iVBORw0KGgo")) continue;
    const have = await one(env, "SELECT k FROM pwa_icons WHERE k = ?", k);
    if (have && !(env.OWNER_ID && user.id === env.OWNER_ID && b.replace)) continue;
    await run(env, "INSERT INTO pwa_icons (k, b64, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET b64 = excluded.b64, updated = excluded.updated", k, v, Date.now());
    CACHE.delete(k); saved++;
  }
  return json({ saved: saved });
}

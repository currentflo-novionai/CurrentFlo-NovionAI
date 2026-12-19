// Installable app (PWA): web manifest, service worker, and app icons.
// Icons are drawn once by the signed-in browser (canvas) from the Novion logo, uploaded, and served from D1.
// House rule: no template literals.
import { json, err, body } from "./util.js";
import { one, run } from "./db.js";

const MANIFEST = {
  name: "Novion", short_name: "Novion", description: "Your AI workspace: chat, connectors and tools you build.",
  id: "/", start_url: "/?source=app", scope: "/", display: "standalone", display_override: ["standalone", "minimal-ui"],
  orientation: "portrait", background_color: "#070b16", theme_color: "#070b16", categories: ["productivity", "business"],
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
  ],
  shortcuts: [{ name: "New chat", url: "/?source=shortcut" }]
};
const SW = [
  "const SHELL = 'novion-shell-v1';",
  "self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/']).catch(() => {}))); });",
  "self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });",
  "self.addEventListener('fetch', (e) => {",
  "  const u = new URL(e.request.url);",
  "  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/hook/')) return;",
  "  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(SHELL).then((c) => c.put('/', copy)); return r; }).catch(() => caches.match('/').then((r) => r || new Response('You are offline', { headers: { 'content-type': 'text/plain' } }))));",
  "});",
  "self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch (x) { d = { title: 'Novion', body: e.data && e.data.text() }; } e.waitUntil(self.registration.showNotification(d.title || 'Novion', { body: d.body || '', icon: '/icon-192.png', data: { url: d.url || '/' } })); });",
  "self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.openWindow((e.notification.data && e.notification.data.url) || '/')); });"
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

// Novion 1.2.0 (v35): the Arcade is its own site, and Novion App no longer has an Arcade menu or tab.
// Runs the real Worker against an in-memory database.
import { DatabaseSync } from "node:sqlite"; import assert from "node:assert/strict"; import fs from "node:fs";
const S = process.env.SRC || new URL("../src/", import.meta.url).pathname;
const db = new DatabaseSync(":memory:");
const fix = (a) => a.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v));
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...fix(args)) ?? null, all: async () => ({ results: db.prepare(sql).all(...fix(args)) }), run: async () => { const r = db.prepare(sql).run(...fix(args)); return { meta: { changes: Number(r.changes) } }; } });
const env = { OWNER_ID: "boss", VAULT_KEY: "k", DEFAULT_TZ: "America/Los_Angeles", DB: { prepare: (sql) => stmt(sql), batch: async (l) => Promise.all(l.map((s) => s.run())) } };
globalThis.fetch = async () => new Response("{}", { status: 503, headers: { "content-type": "application/json" } });
const { ensureSchema } = await import(S + "db.js"); const { homeTables } = await import(S + "appkit.js");
await ensureSchema(env); await homeTables(env);
const { run } = await import(S + "db.js");
// tables the live app creates the first time something is published
for (const s of ["CREATE TABLE IF NOT EXISTS app_days (app TEXT, user_id TEXT, day TEXT, views INTEGER DEFAULT 0, people INTEGER DEFAULT 0, writes INTEGER DEFAULT 0, ai INTEGER DEFAULT 0, errors INTEGER DEFAULT 0, PRIMARY KEY (app, day))", "CREATE TABLE IF NOT EXISTS app_icons (app TEXT PRIMARY KEY, user_id TEXT, i512 TEXT, i192 TEXT, created INTEGER)", "CREATE TABLE IF NOT EXISTS pubs (token TEXT PRIMARY KEY, user_id TEXT, artifact_id TEXT, created INTEGER, revoked INTEGER DEFAULT 0, remix INTEGER DEFAULT 0, featured INTEGER DEFAULT 0, blurb TEXT, remixes INTEGER DEFAULT 0)", "CREATE TABLE IF NOT EXISTS pub_shots (token TEXT PRIMARY KEY, version INTEGER, b64 TEXT, created INTEGER)", "CREATE TABLE IF NOT EXISTS pub_remixes (conv_id TEXT PRIMARY KEY, token TEXT, user_id TEXT, created INTEGER)"]) await run(env, s);
const A = await import(S + "arcade.js");
const W = (await import(S + "index.js")).default;
const ctx = { waitUntil() {}, passThroughOnException() {} };
const APP = "https://app.novionai.currentflo.com", ARC = "https://arcade.novion.currentflo.com";
const get = async (u, init) => { const r = await W.fetch(new Request(u, Object.assign({ redirect: "manual" }, init || {})), env, ctx); return { s: r.status, loc: r.headers.get("location"), t: r.status === 200 ? await r.text() : "", ct: r.headers.get("content-type") || "" }; };
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);

// ---- 1. what each address on the Arcade's site gets
assert.equal(A.ARCADE_ORIGIN35, ARC);
assert.equal(A.arcadeHost35("/", ""), "page"); assert.equal(A.arcadeHost35("/arcade", "?play=neon"), "page"); assert.equal(A.arcadeHost35("/", "?play=neon"), "page");
assert.equal(A.arcadeHost35("/p/0123456789abcdef01234567", "?embed=1"), ""); assert.equal(A.arcadeHost35("/a/neon-brick-breaker", ""), ""); assert.equal(A.arcadeHost35("/p/0123456789abcdef01234567/kit", ""), "");
assert.equal(A.arcadeHost35("/", "?prompt=Build%20a%20game"), APP + "/?prompt=Build%20a%20game"); assert.equal(A.arcadeHost35("/", "?remix=abc"), APP + "/?remix=abc"); assert.equal(A.arcadeHost35("/", "?app=a1"), APP + "/?app=a1");
assert.equal(A.arcadeHost35("/explore", ""), APP + "/explore"); assert.equal(A.arcadeHost35("/community/by/ann", "?x=1"), APP + "/community/by/ann?x=1"); assert.equal(A.arcadeHost35("/c/cv_1", ""), APP + "/c/cv_1");
for (const p of ["/api/auth/me", "/api/arcade/mine", "/internal/mesh/x", "/hook/phone/1", "/v1/chat/completions", "/sw.js", "/manifest.webmanifest"]) assert.equal(A.arcadeHost35(p, ""), "none", p);
assert.equal(A.arcadeHost35("/favicon.ico", ""), ""); assert.equal(A.arcadeHost35("/og-v4.png", ""), "");
ok("the Arcade's address serves the Arcade and its games, and hands everything else to Novion App");

// ---- 2. the real Worker on the Arcade's address
let r = await get(ARC + "/");
assert.equal(r.s, 200); assert.match(r.t, /<title>Novion Arcade/); assert.ok(r.t.includes("<link rel=\"canonical\" href=\"" + ARC + "/\">"), "canonical is the Arcade's own address");
assert.ok(r.t.includes("<meta property=\"og:url\" content=\"" + ARC + "/\">"));
assert.ok(!r.t.includes("id=\"app\"") && !/How can I help you today/.test(r.t), "it is not the chat app");
r = await get(ARC + "/arcade?play=x"); assert.equal(r.s, 200); assert.match(r.t, /Novion Arcade/);
r = await get(ARC + "/?prompt=Build%20a%20puzzle%20game"); assert.equal(r.s, 302); assert.equal(r.loc, APP + "/?prompt=Build%20a%20puzzle%20game");
r = await get(ARC + "/explore"); assert.equal(r.s, 302); assert.equal(r.loc, APP + "/explore");
r = await get(ARC + "/settings"); assert.equal(r.s, 302); assert.equal(r.loc, APP + "/settings");
r = await get(ARC + "/api/auth/me"); assert.equal(r.s, 404);
r = await get(ARC + "/api/auth/login", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }); assert.equal(r.s, 404, "nobody can sign in on the Arcade's address");
r = await get(ARC + "/manifest.webmanifest"); assert.equal(r.s, 404);
r = await get(ARC + "/p/0123456789abcdef01234567"); assert.notEqual(r.s, 302, "games are served on the Arcade's own address");
ok("on its own address the Worker shows the Arcade, redirects app pages and refuses the app's API");

// ---- 3. Novion App is unchanged on its own address, and old /arcade links still open the Arcade
r = await get(APP + "/arcade"); assert.equal(r.s, 200); assert.match(r.t, /Novion Arcade/); assert.ok(r.t.includes("<link rel=\"canonical\" href=\"" + APP + "/arcade\">"));
r = await get(APP + "/"); assert.equal(r.s, 200); assert.ok(!/<title>Novion Arcade/.test(r.t));
r = await get(APP + "/healthz"); assert.equal(r.s, 200);
ok("the app's address still works, and /arcade there still opens the Arcade");

// ---- 4. the app's client no longer has an Arcade menu, tab or embedded view
const app = fs.readFileSync(S + "client/app.txt", "utf8");
for (const gone of ["arcadeView27", "iframe.arc27", "novionArcade", "\"Arcade\")"]) assert.ok(!app.includes(gone), gone + " is still in the client");
assert.ok(app.includes("data-art35"), "the 1.2.0 client layer is in the build");
assert.ok(app.trimEnd().endsWith("boot();\n})();"), "the client still ends with the boot call");
ok("the client has no Arcade menu item, tab or embedded Arcade view");

console.log("ARCADE35 PASSED (" + n + " checks)");

import { DatabaseSync } from "node:sqlite"; import assert from "node:assert/strict"; import fs from "node:fs";
const S = process.env.SRC || new URL("../src/", import.meta.url).pathname;
const db = new DatabaseSync(":memory:");
const fix = (a) => a.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v));
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...fix(args)) ?? null, all: async () => ({ results: db.prepare(sql).all(...fix(args)) }), run: async () => { const r = db.prepare(sql).run(...fix(args)); return { meta: { changes: Number(r.changes) } }; } });
const env = { OWNER_ID: "boss", VAULT_KEY: "k", DB: { prepare: (sql) => stmt(sql), batch: async (l) => Promise.all(l.map((s) => s.run())) } };
const { ensureSchema, run, one } = await import(S + "db.js"); const { homeTables } = await import(S + "appkit.js");
await ensureSchema(env); await homeTables(env);
for (const s of ["CREATE TABLE IF NOT EXISTS app_days (app TEXT, user_id TEXT, day TEXT, views INTEGER DEFAULT 0, people INTEGER DEFAULT 0, writes INTEGER DEFAULT 0, ai INTEGER DEFAULT 0, errors INTEGER DEFAULT 0, PRIMARY KEY (app, day))", "CREATE TABLE IF NOT EXISTS app_icons (app TEXT PRIMARY KEY, user_id TEXT, i512 TEXT, i192 TEXT, created INTEGER)", "CREATE TABLE IF NOT EXISTS pubs (token TEXT PRIMARY KEY, user_id TEXT, artifact_id TEXT, created INTEGER, revoked INTEGER DEFAULT 0, remix INTEGER DEFAULT 0, featured INTEGER DEFAULT 0, blurb TEXT, remixes INTEGER DEFAULT 0)", "CREATE TABLE IF NOT EXISTS pub_shots (token TEXT PRIMARY KEY, version INTEGER, b64 TEXT, created INTEGER)", "CREATE TABLE IF NOT EXISTS pub_remixes (conv_id TEXT PRIMARY KEY, token TEXT, user_id TEXT, created INTEGER)"]) await run(env, s);
const T = Date.now();
const { TOOLS28 } = await import(S + "tools.js");
const tok = (i) => (i.toString(16).padStart(4, "0") + "abcdef0123456789abcdef").slice(0, 24);
let i = 0; const skip = "drum-machine"; const TK = {}; // one example missing: its page must not appear
for (const app of [...new Set(TOOLS28.map((t) => t.app))]) { const t = { app }; i++; TK[app] = tok(i); if (t.app === skip) continue; await run(env, "INSERT INTO artifacts (id, user_id, conv_id, title, type, content, version, created, updated) VALUES (?, 'ex', ?, ?, 'html', '<p>x</p>', 1, ?, ?)", "a" + i, "c" + i, t.app, T, T); await run(env, "INSERT INTO pubs (token, user_id, artifact_id, created, remix) VALUES (?, 'ex', ?, ?, 1)", tok(i), "a" + i, T); await run(env, "INSERT INTO app_homes (app, user_id, slug, title, state, cat, blurb, likes, listed_at) VALUES (?, 'ex', ?, ?, 'on', 'games', 'A thing', 0, ?)", "a" + i, t.app, t.app, T - i); if (i % 2) await run(env, "INSERT INTO pub_shots (token, version, b64, created) VALUES (?, 1, 'eA==', ?)", tok(i), T); }
const { toolsRoutes, toolsPing, toolsUrls, INDEXNOW_KEY } = await import(S + "tools.js");
const O = "https://app.novionai.currentflo.com";
const sent = []; globalThis.fetch = async (u, o) => { sent.push({ u: String(u), b: o && o.body ? JSON.parse(o.body) : null }); return new Response("", { status: 202 }); };
const waits = []; const ctx = { waitUntil: (p) => waits.push(p) };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const get = async (p, h) => { const r = await toolsRoutes(env, new Request(O + p, { headers: h || { "user-agent": UA } }), new URL(O + p), p.split("?")[0], ctx); return { s: r.status, loc: r.headers.get("location"), t: r.status === 200 ? await r.text() : "" }; };
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);
const lds = (t) => [...t.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const inlineJs = (t) => [...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const meta = (t, k) => { const m = new RegExp("<meta name=\"" + k + "\" content=\"([^\"]*)\"").exec(t); return m ? m[1] : null; };
const title = (t) => /<title>([^<]*)<\/title>/.exec(t)[1].replace(/&amp;/g, "&").replace(/&#39;/g, "'");

// hub
let r = await get("/tools");
assert.equal(r.s, 200); const live = TOOLS28.filter((t) => t.app !== skip);
for (const t of live) assert.ok(r.t.includes("href=\"/tools/" + t.s + "\""), t.s);
assert.ok(!r.t.includes("/tools/online-drum-machine")); ok("the hub lists every tool whose example is live, and skips the missing one");
assert.ok(r.t.indexOf("Plan an event") < r.t.indexOf("Party games") && r.t.indexOf("Party games") < r.t.indexOf("Pick at random") && r.t.indexOf("Pick at random") < r.t.indexOf("For your small business") && r.t.indexOf("Money") < r.t.indexOf("Play with friends")); ok("groups come in order");
const hl = lds(r.t); assert.equal(hl[0]["@type"], "CollectionPage"); assert.equal(hl[0].mainEntity.itemListElement.length, live.length); ok("hub structured data lists them all");
assert.ok(r.t.includes("<link rel=\"canonical\" href=\"" + O + "/tools\">") && r.t.includes("name=\"prompt\"")); ok("hub has its canonical address and a build-your-own box");


// every tool page
const titles = new Set(), descs = new Set();
for (const t of live) {
  const k = null; r = await get("/tools/" + t.s); assert.equal(r.s, 200, t.s);
  const ti = title(r.t), d = meta(r.t, "description").replace(/&#39;/g, "'").replace(/&quot;/g, "\"");
  assert.ok(ti.length >= 30 && ti.length <= 62, t.s + " title " + ti.length + ": " + ti); assert.ok(d.length >= 90 && d.length <= 160, t.s + " desc " + d.length);
  assert.ok(!titles.has(ti) && !descs.has(d)); titles.add(ti); descs.add(d);
  assert.ok(r.t.includes("<h1>" + t.h1.replace(/'/g, "&#39;") + "</h1>"), t.s + " h1");
  assert.ok(r.t.includes("<iframe src=\"/p/" + TK[t.app] + "?embed=1\""), t.s + " frame");
  assert.ok(r.t.includes("<input type=\"hidden\" name=\"remix\" value=\"" + TK[t.app] + "\"><textarea name=\"change\" maxlength=\"300\" required"), t.s + " remix form");
  assert.equal((r.t.match(/<details>/g) || []).length, t.faq.length);
  const L = lds(r.t); assert.deepEqual(L.map((x) => x["@type"]), ["WebApplication", "BreadcrumbList", "FAQPage"]); assert.equal(L[2].mainEntity.length, t.faq.length); assert.equal(L[0].offers.price, "0");
  assert.ok(r.t.includes("<link rel=\"canonical\" href=\"" + O + "/tools/" + t.s + "\">"));
  assert.ok(t.kind === "make" ? r.t.includes("class=\"ex\"") && r.t.includes("href=\"#yours\">Make yours</a>") : !r.t.includes("class=\"ex\"") && r.t.includes("id=\"shr\""), t.s + " kind");
  assert.ok(!/<(h1|p|summary|b|span)>[^<]*(undefined|null)[^<]*</.test(r.t), t.s + " no blanks");
  assert.ok(t.ph.length <= 300 && t.steps.length === 3 && t.faq.length >= 2);
  assert.equal((r.t.match(/class="tc"/g) || []).length, 3); assert.ok(!r.t.includes("href=\"/tools/" + t.s + "\" class") && !new RegExp("class=\"tc\" href=\"/tools/" + t.s + "\"").test(r.t), t.s + " links to itself");
  for (const js of inlineJs(r.t)) new Function(js);
}
ok("all " + live.length + " tool pages: title, description, h1, live example, remix form, FAQ and structured data check out");
ok("titles and descriptions are unique and within search-result lengths");
r = await get("/tools/potluck-sign-up-sheet");
assert.ok(r.t.includes("Make my copy") && r.t.includes("made-up name") && r.t.includes("name=\"change\"")); ok("an example page warns it's made up and offers to make your own");
r = await get("/tools/brick-breaker"); assert.ok(r.t.includes("href=\"/a/neon-brick-breaker\">Play full screen</a>") && r.t.includes("Build my version")); ok("games offer full screen");
r = await get("/tools/split-the-bill-calculator");

// unknown and missing
r = await get("/tools/nope"); assert.equal(r.s, 302); assert.equal(r.loc, O + "/tools");
r = await get("/tools/online-drum-machine"); assert.equal(r.s, 302); ok("unknown pages and pages whose example is gone send people to /tools");
r = await get("/tools/Potluck-Sign-Up-Sheet/"); assert.equal(r.s, 200); ok("case and a trailing slash don't matter");

// counting views
sent.length = 0; waits.length = 0;
await get("/tools/typing-race?utm_source=x", { "user-agent": UA, referer: "https://www.google.com/" }); await Promise.all(waits);
assert.equal(sent.length, 1); const ev = sent[0]; assert.equal(ev.u, "https://us.i.posthog.com/i/v0/e/"); assert.equal(ev.b.event, "tool_page_viewed"); assert.equal(ev.b.properties.tool, "typing-race"); assert.equal(ev.b.properties.ref, "www.google.com"); assert.equal(ev.b.properties.utm_source, "x"); assert.equal(ev.b.properties.$process_person_profile, false); assert.ok(/^tools_/.test(ev.b.distinct_id));
assert.ok(!JSON.stringify(ev.b).includes("iPhone")); ok("a view is counted with the tool, the referring site and the campaign, and nothing about the person");
sent.length = 0; await get("/tools/typing-race", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }); await get("/tools/typing-race", {}); await get("/tools/typing-race", { "user-agent": UA, referer: O + "/tools" }); await Promise.all(waits);
assert.equal(sent.length, 1); assert.equal(sent[0].b.properties.ref, "(direct)"); ok("bots and requests with no browser aren't counted; moving between our own pages counts as direct");

// sitemap
const { exploreMap } = await import(S + "explore.js");
const sm = await (await exploreMap(env)).text();
assert.ok(sm.includes("<loc>" + O + "/tools</loc>")); for (const t of live) assert.ok(sm.includes("<loc>" + O + "/tools/" + t.s + "</loc>")); assert.equal((await toolsUrls(env)).length, live.length); ok("the sitemap carries /tools and every tool page");

// IndexNow
sent.length = 0; await toolsPing(env); assert.equal(sent.length, 1); const p = sent[0];
assert.equal(p.u, "https://api.indexnow.org/indexnow"); assert.equal(p.b.host, "app.novionai.currentflo.com"); assert.equal(p.b.key, INDEXNOW_KEY); assert.equal(p.b.keyLocation, O + "/" + INDEXNOW_KEY + ".txt"); assert.equal(p.b.urlList.length, live.length + 3); assert.ok(p.b.urlList.includes(O + "/tools/potluck-sign-up-sheet"));
await toolsPing(env); assert.equal(sent.length, 1); ok("search engines are told once about the tool pages");
await run(env, "UPDATE site_meta SET at = ? WHERE k = 'indexnow'", T - 2 * 3600000); await toolsPing(env); assert.equal(sent.length, 1); ok("nothing changed, so no second ping even after an hour");
await run(env, "UPDATE site_meta SET v = 'old', at = ? WHERE k = 'indexnow'", T - 2 * 3600000); globalThis.fetch = async (u, o) => { sent.push({ u: String(u), b: JSON.parse(o.body) }); return new Response("", { status: 403 }); };
await toolsPing(env); assert.equal(sent.length, 2); assert.ok((await one(env, "SELECT at FROM site_meta WHERE k = 'indexnow'")).at >= T); await toolsPing(env); assert.equal(sent.length, 2); assert.equal((await one(env, "SELECT v FROM site_meta WHERE k = 'indexnow'")).v, "failed: 403 "); ok("a refused ping is retried an hour later, not every few minutes, and the reason is kept");
await run(env, "UPDATE site_meta SET at = ? WHERE k = 'indexnow'", T - 2 * 3600000); globalThis.fetch = async () => { throw new Error("network down"); }; await toolsPing(env); assert.equal((await one(env, "SELECT v FROM site_meta WHERE k = 'indexnow'")).v, "failed: threw network down"); ok("a ping that can't connect is recorded too");
console.log("ALL " + n + " PASSED");

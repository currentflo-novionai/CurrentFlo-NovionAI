// Runs the real Novion worker (src-v30) on http://localhost:8730 with an in-memory database and a scripted, streaming model,
// so the real app can be driven in a browser end to end.
import { DatabaseSync } from "node:sqlite"; import http from "node:http"; import { Readable } from "node:stream";
const S = process.env.SRC || new URL("../../src/", import.meta.url).pathname, PORT = Number(process.env.PORT || 8730);
const db = new DatabaseSync(":memory:");
const fix = (a) => a.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v));
const T = { age: 0, calls: [], n: 0 };
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...fix(args)) ?? null, all: async () => ({ results: db.prepare(sql).all(...fix(args)) }), run: async () => {
  let a = fix(args);
  // Test hook: make the running job look older, to exercise the timer and the "Worked for" line without waiting minutes.
  if (T.age && /INTO work_state/.test(sql)) a = a.map((v) => (typeof v === "string" && /"t30":\d+/.test(v) && /"resume":\{[^}]*"owner":null/.test(v) ? (v.replace(/"t30":(\d+)/, (m, d) => { const out = "\"t30\":" + (Number(d) - T.age); T.age = 0; return out; })) : v));
  const r = db.prepare(sql).run(...a); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; } });
const enc = new TextEncoder(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A streamed reply: reasoning first, then text or a tool call, a few characters at a time.
function stream(parts, gap) {
  return new ReadableStream({ async start(c) {
    const put = (d) => c.enqueue(enc.encode("data: " + JSON.stringify({ choices: [{ delta: d }] }) + "\n\n"));
    for (const p of parts) {
      if (p.reasoning) for (const w of p.reasoning.match(/.{1,12}/gs) || []) { put({ reasoning_content: w }); await sleep(gap); }
      if (p.text) for (const w of p.text.match(/.{1,16}/gs) || []) { put({ content: w }); await sleep(Math.min(gap, 15)); }
      if (p.tool) put({ tool_calls: [{ index: 0, id: "c" + (++T.n), function: { name: p.tool[0], arguments: JSON.stringify(p.tool[1]) } }] });
    }
    c.enqueue(enc.encode("data: " + JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 20, completion_tokens: 10 } }) + "\n\ndata: [DONE]\n\n")); c.close();
  } });
}
const env = { OWNER_ID: "boss", VAULT_KEY: "k", DEFAULT_TZ: "America/Los_Angeles",
  DB: { prepare: (sql) => stmt(sql), batch: async (l) => Promise.all(l.map((s) => s.run())) },
  AI: { run: async (model, body) => {
    const sys = body && body.messages && body.messages[0] && String(body.messages[0].content || "");
    if (!body || !body.messages || !/## How to answer in this chat|## Effort:/.test(sys)) { if (body && body.text) return { data: [new Array(8).fill(0)] }; return { response: "Test chat" }; }
    const users = body.messages.filter((m) => m.role === "user"), ask = String(users.length ? users[0].content : ""), lastUser = String(users.length ? users[users.length - 1].content : "");
    const toolsRan = body.messages.filter((m) => m.role === "tool").length, hasTools = !!(body.tools && body.tools.length);
    const firstAsk = String((users.filter((m) => !/^\(/.test(String(m.content))).pop() || {}).content || "");
    T.calls.push({ model, effort: body.reasoning && body.reasoning.effort, level: (/## Effort: ([A-Za-z ]+)\n/.exec(sys) || [])[1] || "", ask: firstAsk.slice(0, 80), toolsRan, hasTools, review: /Automatic check, not from the user\.\) Before you finish, review/.test(lastUser) });
    if (/long job/i.test(firstAsk)) {
      if (!hasTools) return stream([{ text: "Here is where things stand after a long run." }], 5);
      if (toolsRan === 11 && !T.aged) { T.aged = 1; T.age = 130000; }
      if (toolsRan < 14) return stream([{ reasoning: "Working through part " + (toolsRan + 1) + " of the job.", tool: ["toolbox", { tool: "calculate", args: { expression: (toolsRan + 1) + "*7" } }] }], 25);
      return stream([{ reasoning: "Everything checks out.", text: "The long job is finished: 14 parts done and checked." }], 25);
    }
    if (/think slowly/i.test(firstAsk)) return stream([{ reasoning: "First I consider the question carefully.\nThen I weigh the options one by one.\nFinally I settle on the clearest answer.", text: "Here is the careful answer." }], 230);
    return stream([{ reasoning: "A quick thought about: " + firstAsk.slice(0, 40), text: "Answer to: " + firstAsk.slice(0, 60) }], 20);
  } } };
globalThis.fetch = async () => new Response("{}", { status: 503, headers: { "content-type": "application/json" } });
const { ensureSchema, run, all } = await import(S + "db.js"); const { homeTables } = await import(S + "appkit.js");
await ensureSchema(env); await homeTables(env).catch(() => {});
const W = (await import(S + "index.js")).default;
const O = "https://app.novionai.currentflo.com";
http.createServer(async (q, s) => {
  try {
    const u = new URL(O + q.url);
    if (u.pathname === "/__test/calls") { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(T.calls)); return; }
    if (u.pathname === "/__test/reset") { T.calls = []; T.aged = 0; T.age = 0; s.writeHead(200); s.end("ok"); return; }
    if (u.pathname === "/__test/promote") { await run(env, "UPDATE users SET guest = 0, email = 'tester@example.com', name = 'Tess'"); s.writeHead(200); s.end("ok"); return; }
    if (u.pathname === "/__test/sql") { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(await all(env, u.searchParams.get("q")))); return; }
    const chunks = []; for await (const c of q) chunks.push(c);
    const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (!/^(host|connection|content-length|origin|referer)$/i.test(k)) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    if (q.headers.origin) headers.set("origin", O); if (q.headers.referer) headers.set("referer", O + "/");
    const waits = [], ctx = { waitUntil(p) { waits.push(Promise.resolve(p).catch((e) => console.log("waitUntil: " + (e && e.message)))); }, passThroughOnException() {} };
    const r = await W.fetch(new Request(u.href, { method: q.method, headers, body: /^(GET|HEAD)$/.test(q.method) ? undefined : Buffer.concat(chunks) }), env, ctx);
    const h = {}; r.headers.forEach((v, k) => { if (k !== "set-cookie" && k !== "content-security-policy" && k !== "strict-transport-security") h[k] = v; });
    const sc = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : []; if (sc.length) h["set-cookie"] = sc.map((c) => c.replace(/;\s*Domain=[^;]+/i, ""));
    s.writeHead(r.status, h);
    if (r.body) Readable.fromWeb(r.body).pipe(s); else s.end();
  } catch (e) { console.log("server error: " + (e && e.stack || e)); try { s.writeHead(500); s.end(String(e && e.message || e)); } catch (x) {} }
}).listen(PORT, "127.0.0.1", () => console.log("up " + PORT));

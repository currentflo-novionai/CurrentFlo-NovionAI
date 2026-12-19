// v35 harness: the v33 scenarios plus a planned job that keeps its task list and a job that edits one file several times.
// so the real app can be driven in a browser end to end.
import { DatabaseSync } from "node:sqlite"; import http from "node:http"; import { Readable } from "node:stream";
const S = process.env.SRC || new URL("../../src/", import.meta.url).pathname, PORT = Number(process.env.PORT || 8730);
const db = new DatabaseSync(":memory:");
const fix = (a) => a.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v));
const T = { age: 0, calls: [], n: 0, failFirst: 1 };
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
    T.calls.push({ model, effort: body.reasoning && body.reasoning.effort, level: (/## Effort: ([A-Za-z ]+)\n/.exec(sys) || [])[1] || "", ask: firstAsk.slice(0, 80), toolsRan, hasTools, review: /Before this goes to the user, review your work/.test(lastUser) });
    if (/long job/i.test(firstAsk)) {
      if (!hasTools) return stream([{ text: "Here is where things stand after a long run." }], 5);
      if (toolsRan === 11 && !T.aged) { T.aged = 1; T.age = 130000; }
      if (toolsRan < 14) return stream([{ reasoning: "Working through part " + (toolsRan + 1) + " of the job.", tool: ["toolbox", { tool: "calculate", args: { expression: (toolsRan + 1) + "*7" } }] }], 25);
      return stream([{ reasoning: "Everything checks out.", text: "The long job is finished: 14 parts done and checked." }], 25);
    }
    // v35: a planned job that keeps its task list up to date, and a job that edits the same file several times
    if (users.some((m) => /plan a dice app/i.test(String(m.content)))) {
      const names = (body.tools || []).map((t) => t.function.name), tm = body.messages.filter((m) => m.role === "tool").length;
      T.calls[T.calls.length - 1].tools = names; T.calls[T.calls.length - 1].approved = /## Approved plan/.test(sys);
      if (names.includes("present_plan")) {
        if (tm === 0) return stream([{ reasoning: "Plan the dice app.", tool: ["present_plan", { summary: "A dice roller with tests.", steps: ["Write dice.py with roll(sides, seed)", "Write tests/test_dice.py", "Run python -m pytest -q"] }] }], 15);
        return stream([{ text: "Here's the plan. Tap Build it when it looks right." }], 10);
      }
      const D = (a, b, c) => ({ todos: [{ content: "Write dice.py with roll(sides, seed)", status: a }, { content: "Write tests/test_dice.py", status: b }, { content: "Run python -m pytest -q", status: c }] });
      if (tm === 0) return stream([{ reasoning: "Write the roller slowly so the list can be seen. ".repeat(6), tool: ["write_files", { files: [{ path: "dice.py", content: "import random\n\ndef roll(sides=6, seed=None):\n    return random.Random(seed).randint(1, sides)\n" }] }] }], 120);
      if (tm === 1) return stream([{ tool: ["todo_write", D("completed", "completed", "completed")] }], 15);
      return stream([{ text: "Built dice.py as planned." }], 10);
    }
    if (/unit converter/i.test(firstAsk)) {
      const tm = body.messages.filter((m) => m.role === "tool").length;
      if (tm === 0) return stream([{ tool: ["write_files", { files: [{ path: "conv.py", content: "def c_to_f(c):\n    return c * 9 / 5 + 32\n" }, { path: "tests/test_conv.py", content: "from conv import c_to_f\n\ndef test_boil():\n    assert c_to_f(100) == 212\n" }] }] }], 15);
      if (tm === 1) return stream([{ tool: ["edit_files", { edits: [{ file: "conv.py", old_str: "    return c * 9 / 5 + 32\n", new_str: "    return c * 9 / 5 + 32\n\ndef f_to_c(f):\n    return (f - 32) * 5 / 9\n" }] }] }], 15);
      if (tm === 2) return stream([{ tool: ["edit_files", { edits: [{ file: "conv.py", old_str: "def f_to_c(f):", new_str: "def f_to_c(f: float) -> float:" }] }] }], 15);
      if (tm === 3) return stream([{ tool: ["edit_files", { edits: [{ file: "tests/test_conv.py", old_str: "    assert c_to_f(100) == 212\n", new_str: "    assert c_to_f(100) == 212\n\ndef test_freeze():\n    assert c_to_f(0) == 32\n" }] }] }], 15);
      return stream([{ text: "Built conv.py with tests in tests/test_conv.py." }], 10);
    }
    if (users.some((m) => /plan a quote app/i.test(String(m.content)))) {
      const names = (body.tools || []).map((t) => t.function.name), tm = body.messages.filter((m) => m.role === "tool").length;
      T.calls[T.calls.length - 1].tools = names;
      if (names.includes("present_plan")) {
        if (tm === 0) return stream([{ reasoning: "Plan the quote app.", tool: ["present_plan", { summary: "A random quote picker with tests.", steps: ["Write quotes.py with pick(seed)", "Write tests/test_quotes.py", "Run python -m pytest -q"], questions: ["Should quotes repeat?"] }] }], 15);
        return stream([{ text: "Here's the plan. Tap Build it when it looks right." }], 10);
      }
      const last = String(body.messages[body.messages.length - 1].content || "");
      if (tm === 0 && /Build it as planned/.test(last)) return stream([{ tool: ["write_files", { files: [{ path: "quotes.py", content: "import random\n\ndef pick(seed=None):\n    return random.Random(seed).choice(['a', 'b'])\n" }] }] }], 10);
      return stream([{ text: "Built quotes.py as planned." }], 10);
    }
    if (users.some((m) => /count slowly/i.test(String(m.content)))) {
      const tm = body.messages.filter((m) => m.role === "tool").length;
      const steered = body.messages.some((m) => m.role === "user" && /while you were working/.test(String(m.content || "")));
      if (tm < 2) return stream([{ reasoning: "Counting step " + (tm + 1) + ". ".repeat(1) + "Taking my time on this step so there is room to add a note. ".repeat(4), tool: ["toolbox", { tool: "calculate", args: { expression: (tm + 1) + "+1" } }] }], 140);
      return stream([{ text: steered ? "Done counting. I saw your note and switched to tens." : "Done counting: 2, 3." }], 10);
    }
    if (/tip calculator/i.test(firstAsk)) {
      const tm = body.messages.filter((m) => m.role === "tool").length;
      const L = (a, b, c) => ({ todos: [{ content: "Write the tip calculator", status: a }, { content: "Write the tests", status: b }, { content: "Run the tests", status: c }] });
      T.calls[T.calls.length - 1].tools = (body.tools || []).map((t) => t.function.name);
      if (tm === 0) return stream([{ reasoning: "Plan the job first.", text: "Here is the plan.", tool: ["todo_write", L("in_progress", "pending", "pending")] }], 15);
      if (tm === 1) return stream([{ reasoning: "Write both files.", tool: ["write_files", { files: [{ path: "tip.py", content: "def tip(total, pct):\n    return round(total * pct / 100, 2)\n" }, { path: "tests/test_tip.py", content: "from tip import tip\n\ndef test_tip():\n    assert tip(50, 20) == 10\n" }] }] }], 15);
      if (tm === 2) return stream([{ tool: ["todo_write", L("completed", "completed", "in_progress")] }], 15);
      if (tm === 3) return stream([{ reasoning: "Now I run the whole test suite to make sure the tip math is right for every case, then I report back. ".repeat(2), tool: ["run_project", { commands: ["python -m pytest -q"] }] }], 120);
      if (tm === 4) return stream([{ tool: ["todo_write", L("completed", "completed", "completed")] }], 15);
      return stream([{ text: "Built **tip.py** with a test in tests/test_tip.py. The last run: 1 passed." }], 10);
    }
    if (/edit the tip/i.test(firstAsk)) {
      const tm = body.messages.filter((m) => m.role === "tool").length;
      if (tm === 0) return stream([{ tool: ["edit_files", { edits: [{ file: "tip.py", old_str: "round(total * pct / 100, 2)", new_str: "round(total * pct / 100.0, 2)" }] }] }], 15);
      return stream([{ text: "Changed tip.py to divide by 100.0." }], 10);
    }
    if (/expense tracker/i.test(firstAsk)) {
      const toolMsgs = body.messages.filter((m) => m.role === "tool").length;
      const APP = "import json\nimport sys\n\ndef add(items, amount, category):\n    items.append({'amount': amount, 'category': category})\n    return items\n\ndef total(items):\n    return sum(x['amount'] for x in items)\n\nif __name__ == '__main__':\n    print('Expense added.')\n";
      if (toolMsgs === 0) return stream([{ reasoning: "Two files: the app and its tests.", text: "I'll write the tracker and its tests.", tool: ["write_files", { files: [{ path: "tracker.py", content: APP }, { path: "tests/test_tracker.py", content: "from tracker import add, total\n\ndef test_total():\n    assert total(add([], 2, 'food')) == 3\n" }] }] }], 15);
      if (toolMsgs === 1) return stream([{ reasoning: "Run the tests.", tool: ["run_project", { commands: ["python -m pytest -q"] }] }], 15);
      if (toolMsgs === 2) return stream([{ reasoning: "The test expects 3 but the total is 2: the test is wrong.", tool: ["edit_files", { edits: [{ file: "tests/test_tracker.py", old_str: "    assert total(add([], 2, 'food')) == 3\n", new_str: "    assert total(add([], 2, 'food')) == 2\n\ndef test_empty():\n    assert total([]) == 0\n" }] }] }], 15);
      if (toolMsgs === 3) return stream([{ tool: ["run_project", { commands: ["python -m pytest -q", "python tracker.py"] }] }], 15);
      if (toolMsgs === 4) return stream([{ tool: ["read_artifact", { search: "def total" }] }], 15);
      return stream([{ text: "Built **tracker.py** with tests in tests/test_tracker.py. The last run: 3 passed, and the CLI prints Expense added.\n\nRun it with python -m pytest -q." }], 10);
    }
    if (/think slowly/i.test(firstAsk)) return stream([{ reasoning: "First I consider the question carefully.\nThen I weigh the options one by one.\nFinally I settle on the clearest answer.", text: "Here is the careful answer." }], 230);
    return stream([{ reasoning: "A quick thought about: " + firstAsk.slice(0, 40), text: "Answer to: " + firstAsk.slice(0, 60) }], 20);
  } } };
globalThis.fetch = async (u, o) => {
  u = String((u && u.url) || u);
  if (/wandbox\.org\/api\/list\.json/.test(u)) return new Response(JSON.stringify([{ name: "cpython-3.12.0", language: "Python", version: "3.12.0", "display-name": "CPython" }]), { status: 200, headers: { "content-type": "application/json" } });
  if (/wandbox\.org\/api\/compile\.json/.test(u)) {
    const code = JSON.parse(o.body).code, cm = /CMDS_JSON = "((?:[^"\\]|\\.)*)"/.exec(code), cmds = cm ? JSON.parse(JSON.parse('"' + cm[1] + '"')) : [];
    const results = cmds.map((c) => /pytest/.test(c) ? { cmd: c, exit: T.failFirst-- > 0 ? 1 : 0, stdout: T.failFirst >= 0 ? "F.\n=================================== FAILURES ===================================\nE   AssertionError: assert 2 == 3\n1 failed, 1 passed in 0.03s" : "...\n3 passed in 0.04s", stderr: "", sec: 0.4 } : { cmd: c, exit: 0, stdout: "Expense added.\n", stderr: "", sec: 0.1 });
    return new Response(JSON.stringify({ status: "0", program_output: "NOVION_PROJECT " + JSON.stringify({ results, toolchains: true, pytest: "real" }) + "\n" }), { status: 200, headers: { "content-type": "application/json" } });
  }
  return new Response("{}", { status: 503, headers: { "content-type": "application/json" } });
};
const { ensureSchema, run, all } = await import(S + "db.js"); const { homeTables } = await import(S + "appkit.js");
await ensureSchema(env); await homeTables(env).catch(() => {});
const W = (await import(S + "index.js")).default;
const O = "https://app.novionai.currentflo.com";
http.createServer(async (q, s) => {
  try {
    const u = new URL(O + q.url);
    if (u.pathname === "/__test/calls") { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(T.calls)); return; }
    if (u.pathname === "/__test/reset") { T.calls = []; T.aged = 0; T.age = 0; T.failFirst = u.searchParams.get("fail") === "0" ? 0 : 1; s.writeHead(200); s.end("ok"); return; }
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

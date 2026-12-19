// Novion 1.2.0 (v35): an approved plan becomes the task list, the review stays on the request, and the reply ends with one summary.
// Runs the real engine against an in-memory database and a scripted model.
import { DatabaseSync } from "node:sqlite"; import assert from "node:assert/strict";
const S = process.env.SRC || new URL("../src/", import.meta.url).pathname;
const db = new DatabaseSync(":memory:");
const fix = (a) => a.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v));
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...fix(args)) ?? null, all: async () => ({ results: db.prepare(sql).all(...fix(args)) }), run: async () => { const r = db.prepare(sql).run(...fix(args)); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; } });

const AI = { script: [], calls: [], other: 0 };
const say = (content, reasoning, tool_calls) => ({ choices: [{ message: { content: content || "", reasoning_content: reasoning || undefined, tool_calls: tool_calls || undefined }, finish_reason: tool_calls ? "tool_calls" : "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
const tool = (name, args, id) => [{ id: id || ("c" + Math.random().toString(36).slice(2, 8)), type: "function", function: { name, arguments: JSON.stringify(args) } }];
const env = {
  OWNER_ID: "boss", VAULT_KEY: "k", DEFAULT_TZ: "America/Los_Angeles",
  DB: { prepare: (sql) => stmt(sql), batch: async (l) => Promise.all(l.map((s) => s.run())) },
  AI: { run: async (model, body) => {
    const sys = body && body.messages && body.messages[0] && String(body.messages[0].content || "");
    if (!body || !body.messages || !/You are Novion|## How to answer in this chat|## Effort:/.test(sys)) { AI.other++; if (body && body.text) return { data: [new Array(8).fill(0)] }; return { response: "A title" }; }
    AI.calls.push({ model, sys, tools: (body.tools || []).map((t) => t.function.name), messages: body.messages });
    const next = AI.script.shift();
    if (!next) return say("(script ran out)");
    return typeof next === "function" ? next(body) : next;
  } }
};
globalThis.fetch = async () => new Response("{}", { status: 503, headers: { "content-type": "application/json" } });

const { ensureSchema, run, one, all } = await import(S + "db.js");
await ensureSchema(env);
const { runTurn, history } = await import(S + "agent.js");
const C = await import(S + "claude32.js");
const C33 = await import(S + "claude33.js");
const now = Date.now();
for (const u of [["u1", "a@example.com", "Ann"], ["u2", "b@example.com", "Bob"]]) await run(env, "INSERT INTO users (id, email, name, created) VALUES (?, ?, ?, ?)", u[0], u[1], u[2], now);
const U = { id: "u1", email: "a@example.com", name: "Ann", guest: 0 }, U2 = { id: "u2", email: "b@example.com", name: "Bob", guest: 0 };
const turn = async (user, b) => { const ev = []; const out = { closed: false, send(e) { ev.push(e); return Promise.resolve(); }, close() {} }; AI.calls = []; await runTurn(env, user, Object.assign({ fast: true }, b), out); return { ev, of: (t) => ev.filter((e) => e.type === t), last: (t) => ev.filter((e) => e.type === t).pop() }; };
const lastMsg = async (convId) => { const r = await one(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1", convId); return Object.assign(JSON.parse(r.content), { _id: r.id }); };
const file = async (cv, title) => one(env, "SELECT id, content, version FROM artifacts WHERE conv_id = ? AND title = ?", cv, title);
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);
const C35 = await import(S + "claude35.js");
const E = await import(S + "effort.js");

// ---- 1. the plan's steps are read back from the history text
const planText = C33.planText33({ summary: "A tip calculator CLI with tests.", steps: ["Write tip.py with tip(total, pct)", "Write tests/test_tip.py", "Run python -m pytest -q"], questions: ["Round to cents?"] });
assert.deepEqual(C35.planSteps35("Here's the plan.\n\n" + planText), ["Write tip.py with tip(total, pct)", "Write tests/test_tip.py", "Run python -m pytest -q"]);
assert.deepEqual(C35.planSteps35("1. not a plan\n2. just a list"), []);
assert.deepEqual(C35.planSteps35(null), []); assert.deepEqual(C35.planSteps35([{ type: "text", text: "x" }]), []);
ok("plan steps are read from the plan text only");

// ---- 2. Plan, then Build it: the approved steps are the task list before the model does anything
AI.script = [
  say("", "", tool("present_plan", { summary: "A tip calculator CLI with tests.", steps: ["Write tip.py with tip(total, pct)", "Write tests/test_tip.py", "Run python -m pytest -q"] }, "p1")),
  say("Here's the plan. Tap Build it when it looks right.")
];
let r = await turn(U, { text: "Build a tip calculator CLI in Python with tests", effort: "high", plan: true });
const cvP = r.of("conv")[0].id;
assert.equal(r.of("todos").length, 0, "no task list while planning");
AI.script = [
  say("", "", tool("write_files", { files: [{ path: "tip.py", content: "def tip(t, p):\n    return round(t * p / 100, 2)\n" }] })),
  say("", "", tool("todo_write", { todos: [{ content: "Write tip.py with tip(total, pct)", status: "completed" }, { content: "Write tests/test_tip.py", status: "completed" }, { content: "Run python -m pytest -q", status: "completed" }] })),
  say("Built tip.py.")
];
r = await turn(U, { conv_id: cvP, text: "Approved. Build it as planned.", effort: "medium" });
const td = r.of("todos");
assert.deepEqual(td[0].todos, [{ content: "Write tip.py with tip(total, pct)", status: "in_progress" }, { content: "Write tests/test_tip.py", status: "pending" }, { content: "Run python -m pytest -q", status: "pending" }]);
assert.ok(r.ev.indexOf(td[0]) < r.ev.findIndex((e) => e.type === "tool_start"), "the list is on screen before the first tool runs");
assert.match(AI.calls[0].sys, /## Approved plan/); assert.doesNotMatch(AI.calls[0].sys, /## Plan mode/);
let m = await lastMsg(cvP);
assert.equal(m.todos.length, 3); assert.ok(m.todos.every((t) => t.status === "completed"), "the model's own updates replace the seeded list");
ok("Build it: the plan's steps are the task list from the first moment, and the model is told so");

// a later message in the same chat does not seed the list again
AI.script = [say("Sure: tip(50, 20) is 10.0.")];
r = await turn(U, { conv_id: cvP, text: "What does tip(50, 20) return?", effort: "low" });
assert.equal(r.of("todos").length, 0); assert.doesNotMatch(AI.calls[0].sys, /## Approved plan/);
ok("only the reply right after the plan is seeded");

// an unfinished seeded list is still caught by the task-list check
AI.script = [
  say("", "", tool("present_plan", { summary: "Two files.", steps: ["Write a.py", "Write b.py"] }, "p2")), say("Plan is up."),
];
r = await turn(U, { text: "Make two small Python files a.py and b.py", effort: "medium", plan: true });
const cvQ = r.of("conv")[0].id;
AI.script = [
  say("", "", tool("write_files", { files: [{ path: "a.py", content: "A = 1\n" }] })),
  say("Done with a.py."),
  (body) => { AI.nudge = String(body.messages[body.messages.length - 1].content); return say("", "", tool("write_files", { files: [{ path: "b.py", content: "B = 2\n" }] })); },
  say("", "", tool("todo_write", { todos: [{ content: "Write a.py", status: "completed" }, { content: "Write b.py", status: "completed" }] })),
  say("Both files are written.")
];
r = await turn(U, { conv_id: cvQ, text: "Approved. Build it as planned.", effort: "medium" });
assert.match(AI.nudge || "", /task list still has unfinished items: Write a\.py; Write b\.py/);
assert.ok(await file(cvQ, "b.py"), "the second step was done after the check");
ok("stopping early with approved steps left is caught and finished");

// ---- 3. the code review checks the request and does not grow it
assert.match(E.REVIEW_CODE30, /do not add a feature, command line, screen, option or file the user did not ask for/);
assert.match(E.REVIEW_CODE30, /ONE final reply, which replaces everything you wrote before/);
ok("the review prompt forbids growing the scope and asks for one final reply");

// ---- 4. after the review starts, a long summary followed by more tool calls is interim: one summary at the end
const LONG = "All done! The package is built. " + "It has conversions for every unit and every test passes. ".repeat(12);
assert.ok(LONG.length > 400);
AI.script = [
  say("", "", tool("write_files", { files: [{ path: "conv.py", content: "def c_to_f(c):\n    return c * 9 / 5 + 32\n" }] })),
  say("First draft: conv.py is written."),
  say(LONG, "", tool("write_files", { files: [{ path: "tests/test_conv.py", content: "from conv import c_to_f\n\ndef test_c_to_f():\n    assert c_to_f(100) == 212\n" }] })),
  say("Built conv.py with tests/test_conv.py. Last run: 1 passed. Run it with python -m pytest -q.")
];
r = await turn(U, { text: "Write a Python module conv.py with c_to_f and a pytest test", effort: "high" });
const cvR = r.of("conv")[0].id;
m = await lastMsg(cvR);
assert.match(AI.calls[2].messages[AI.calls[2].messages.length - 1].content, /review the code like a senior engineer/, "the third call is the review");
assert.ok(!m.text.includes("All done! The package is built."), "the interim summary is not kept: " + m.text.slice(0, 200));
assert.equal((m.text.match(/Built conv\.py/g) || []).length, 1);
assert.match(m.text, /1 passed/);
assert.ok(r.of("text_replace").length >= 1, "the screen is told to drop the interim text");
ok("a long summary written before more review work is dropped, so the reply ends with one summary");

// before any review, a long first explanation that is followed by tool calls is still kept (unchanged behaviour)
AI.script = [
  say("Here is how I will approach it."),
  say("Starting."),
];
r = await turn(U, { text: "Say hello in one line", effort: "low" });
assert.match((await lastMsg(r.of("conv")[0].id)).text, /approach|Starting/);
ok("replies without a review are unchanged");

console.log("ENGINE35 PASSED (" + n + " checks)");

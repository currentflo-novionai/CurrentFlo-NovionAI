// Novion v33: steering while Novion works, and Plan mode.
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


const latestConv = async () => (await one(env, "SELECT id FROM convs WHERE user_id = 'u1' ORDER BY rowid DESC LIMIT 1")).id;
// ---- 1. Plan mode: read-only tools plus present_plan, a plan card event, no review or build nudges
AI.script = [
  say("", "", tool("read_artifact", {}, "r1")),
  say("", "", tool("present_plan", { summary: "A tip calculator CLI with tests.", steps: ["1. Write tip.py with tip(total, pct)", "- Write tests/test_tip.py", "Run python -m pytest -q"], questions: ["Round to cents?"] }, "p1")),
  say("Here's the plan. Tap Build it when it looks right.")
];
let r = await turn(U, { text: "Build a tip calculator CLI in Python with tests", effort: "high", plan: true });
const cvP = r.of("conv")[0].id;
const t0 = AI.calls[0].tools;
assert.ok(t0.includes("present_plan") && t0.includes("read_artifact"), t0.join(","));
for (const bad of ["write_files", "edit_files", "create_artifact", "update_artifact", "project_files", "todo_write", "remember", "generate_image"]) assert.ok(!t0.includes(bad), bad + " must not be offered in Plan mode");
assert.match(AI.calls[0].sys, /## Plan mode/);
assert.equal(AI.calls.length, 3, "no review pass and no build nudges in Plan mode");
const pe = r.of("plan33"); assert.equal(pe.length, 1);
assert.deepEqual(pe[0].plan.steps, ["Write tip.py with tip(total, pct)", "Write tests/test_tip.py", "Run python -m pytest -q"]);
let m = await lastMsg(cvP);
assert.equal(m.plan33.summary, "A tip calculator CLI with tests."); assert.deepEqual(m.plan33.questions, ["Round to cents?"]);
ok("Plan mode: only reading tools plus present_plan, the plan is streamed and saved, and no build checks run");

AI.script = [say("", "", tool("write_files", { files: [{ path: "tip.py", content: "def tip(t, p):\n    return round(t * p / 100, 2)\n" }] })), say("Built tip.py.")];
r = await turn(U, { conv_id: cvP, text: "Approved. Build it as planned.", effort: "medium" });
assert.ok(AI.calls[0].tools.includes("write_files") && !AI.calls[0].tools.includes("present_plan"));
assert.doesNotMatch(AI.calls[0].sys, /## Plan mode/);
const hist = AI.calls[0].messages.map((x) => String(x.content)).join("\n");
assert.match(hist, /\[Plan shown to the user for approval\]\nA tip calculator CLI with tests\.\n1\. Write tip\.py/); assert.match(hist, /todo_write list/);
ok("after Build it, the full tools come back and the approved plan is in the history");

// ---- 2. steering: a message sent mid-run is read at the next step and kept in the history
AI.script = [
  async () => { const cv = await latestConv(); AI.steer = await C33.steerPost33(env, U, { conv_id: cv, text: "Use 7 instead of 5" }); AI.steerBad = await C33.steerPost33(env, U2, { conv_id: cv, text: "hi" }); return say("", "", tool("toolbox", { tool: "calculate", args: { expression: "5*3" } })); },
  (body) => { AI.seen = body.messages.slice(-2).map((x) => x.role + ":" + String(x.content).slice(0, 160)); return say("", "", tool("toolbox", { tool: "calculate", args: { expression: "7*3" } })); },
  say("With 7 the answer is 21.")
];
r = await turn(U, { text: "Multiply 5 by 3 for me with the calculator", effort: "medium" });
const cvS = r.of("conv")[0].id;
assert.equal(AI.steer.ok, true); assert.match(AI.steerBad.error, /wasn't found/);
assert.match(AI.seen[1], /^user:\(The user sent this while you were working[\s\S]*Use 7 instead of 5/);
assert.deepEqual(r.of("steer33").map((x) => x.text), ["Use 7 instead of 5"]);
m = await lastMsg(cvS); assert.deepEqual(m.steers33.map((x) => x.text), ["Use 7 instead of 5"]); assert.match(m.text, /21/);
assert.deepEqual(await C33.steerPost33(env, U, { conv_id: cvS, text: "late" }), { late: true });
ok("steering: a message sent while it works reaches the model at the next step, is shown, saved, and a late one is refused as late");

// a message that lands just as it is about to finish keeps it going
AI.script = [
  async () => { const cv = await latestConv(); await C33.steerPost33(env, U, { conv_id: cv, text: "Also say it in French" }); return say("The capital of France is Paris."); },
  (body) => { AI.seen2 = body.messages.slice(-2).map((x) => x.role + ":" + String(x.content).slice(0, 400)); return say("The capital of France is Paris. En français : la capitale de la France est Paris."); }
];
r = await turn(U, { text: "What is the capital of France? Answer in one sentence please.", effort: "medium" });
assert.equal(AI.calls.length, 2);
assert.match(AI.seen2[0], /^assistant:The capital of France is Paris\./); assert.match(AI.seen2[1], /Also say it in French/);
m = await lastMsg(r.of("conv")[0].id); assert.match(m.text, /français/);
AI.script = [say("ok")];
r = await turn(U, { conv_id: r.of("conv")[0].id, text: "thanks", effort: "low" });
assert.match(AI.calls[0].messages.map((x) => String(x.content)).join("\n"), /\[Sent while Novion was working on the reply below:\] Also say it in French/);
ok("a message that arrives as it finishes keeps it working, and later turns see it in the history");

console.log("ENGINE33 PASSED (" + n + " checks)");

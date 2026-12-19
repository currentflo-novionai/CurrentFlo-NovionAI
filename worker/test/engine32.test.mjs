// Novion v32: the live task list (todo_write), undo/redo of a reply's file changes, and NOVION.md project notes.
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
const now = Date.now();
for (const u of [["u1", "a@example.com", "Ann"], ["u2", "b@example.com", "Bob"]]) await run(env, "INSERT INTO users (id, email, name, created) VALUES (?, ?, ?, ?)", u[0], u[1], u[2], now);
const U = { id: "u1", email: "a@example.com", name: "Ann", guest: 0 }, U2 = { id: "u2", email: "b@example.com", name: "Bob", guest: 0 };
const turn = async (user, b) => { const ev = []; const out = { closed: false, send(e) { ev.push(e); return Promise.resolve(); }, close() {} }; AI.calls = []; await runTurn(env, user, Object.assign({ fast: true }, b), out); return { ev, of: (t) => ev.filter((e) => e.type === t), last: (t) => ev.filter((e) => e.type === t).pop() }; };
const lastMsg = async (convId) => { const r = await one(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1", convId); return Object.assign(JSON.parse(r.content), { _id: r.id }); };
const file = async (cv, title) => one(env, "SELECT id, content, version FROM artifacts WHERE conv_id = ? AND title = ?", cv, title);
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);

// ---- 1. the task list: offered from Medium up, shown live, kept, and the model may not stop with open items
const L1 = [{ content: "Add the numbers", status: "in_progress" }, { content: "Multiply the result", status: "pending" }, { content: "Explain the answer", status: "pending" }];
AI.script = [
  say("Here is the plan.", "plan", tool("todo_write", { todos: L1 }, "t1")),
  say("", "", tool("toolbox", { tool: "calculate", args: { expression: "2+3" } }, "k1")),
  say("", "", tool("todo_write", { todos: [{ content: "Add the numbers", status: "done" }, { content: "Multiply the result", status: "in progress" }, { content: "Explain the answer", status: "in_progress" }] }, "t2")),
  say("", "", tool("toolbox", { tool: "calculate", args: { expression: "5*4" } }, "k2")),
  say("The answer is 20."),
  (body) => { const last = body.messages[body.messages.length - 1].content; AI.nudge = last; return say("", "", tool("todo_write", { todos: L1.map((x) => ({ content: x.content, status: "completed" })) }, "t3")); },
  say("2 + 3 = 5, and 5 x 4 = 20, so the answer is 20. Each step was computed with the calculator. " + "x".repeat(200)),
  say("2 + 3 = 5, and 5 x 4 = 20, so the answer is 20. Checked. " + "y".repeat(200))
];
let r = await turn(U, { text: "Add 2 and 3, multiply by 4, and explain each step carefully.", effort: "high" });
const cv1 = r.of("conv")[0].id;
assert.ok(AI.calls[0].tools.includes("todo_write"), "todo_write is offered at High");
assert.match(AI.calls[0].sys, /todo_write/);
const tev = r.of("todos");
assert.equal(tev.length, 3, JSON.stringify(tev));
assert.deepEqual(tev[0].todos.map((x) => x.status), ["in_progress", "pending", "pending"]);
assert.deepEqual(tev[1].todos.map((x) => x.status), ["completed", "in_progress", "pending"], "statuses are normalized and only one item is in progress");
assert.match(AI.nudge || "", /task list still has unfinished items: Multiply the result; Explain the answer/);
let m = await lastMsg(cv1);
assert.deepEqual(m.todos.map((x) => x.status), ["completed", "completed", "completed"]);
assert.ok(m.tools.some((x) => x.name === "todo_write" && x.kind === "task"));
const res1 = JSON.parse(m.tools.find((x) => x.id === "t2").output); assert.equal(res1.done, 1); assert.equal(res1.working_on, "Multiply the result");
assert.match(m.text, /answer is 20/);
assert.ok(!m.ck32 && !r.last("done").ck32, "no files changed, so there is nothing to undo");
ok("todo_write: offered at High, streamed as todos events, normalized, saved, and open items get an automatic nudge");

AI.script = [say("5")];
r = await turn(U, { text: "2+3?", effort: "low" });
assert.ok(!AI.calls[0].tools.includes("todo_write")); assert.doesNotMatch(AI.calls[0].sys, /todo_write \(a checklist/);
ok("Low does not offer the task list");

// a list that is left open is not nudged when the reply asks the user a question
assert.equal(C.todoNudge32([{ content: "a", status: "pending" }], "Which file should I change?"), "");
assert.equal(C.todoNudge32([{ content: "a", status: "completed" }], "done"), "");
assert.deepEqual(C.normTodos32({ todos: "- [x] one\n- two" }).map((x) => [x.content, x.status]), [["one", "completed"], ["two", "pending"]]);
assert.equal(C.normTodos32({ todos: new Array(30).fill({ content: "x", status: "pending" }) }).length, 20);
ok("task list helpers: questions are not nudged, text lists parse, at most 20 items");

// ---- 2. checkpoints, undo and redo
const V1 = "def total(xs):\n    return sum(xs)\n", V2 = "def total(xs):\n    return sum(x for x in xs if x)\n";
AI.script = [
  say("", "", tool("write_files", { files: [{ path: "app.py", content: V1 }, { path: "notes.md", content: "# Notes\n" }] }, "w1")),
  say("Wrote app.py and notes.md.")
];
r = await turn(U, { text: "write app.py with a total function and a notes file", effort: "medium" });
const cv = r.of("conv")[0].id;
const mA = await lastMsg(cv);
assert.deepEqual(mA.ck32.files, {}, "the checkpoint is taken before the first file change"); assert.equal(mA.ch32, 1); assert.equal(r.last("done").ck32, 1);
AI.script = [
  say("", "", tool("edit_files", { edits: [{ file: "app.py", old_str: "return sum(xs)", new_str: "return sum(x for x in xs if x)" }] }, "e1"), ),
  say("", "", tool("write_files", { files: [{ path: "extra.py", content: "X = 1\n" }] }, "w2")),
  say("Changed app.py and added extra.py.")
];
r = await turn(U, { conv_id: cv, text: "skip empty values and add extra.py", effort: "medium" });
const mB = await lastMsg(cv);
const app0 = await file(cv, "app.py"), notes0 = await file(cv, "notes.md");
assert.deepEqual(mB.ck32.files, { [app0.id]: 1, [notes0.id]: 1 });
assert.equal(app0.content, V2); assert.equal(app0.version, 2);
ok("each reply that changes files keeps the file versions from just before it");

let u = await C.undoMsg32(env, U, { msg_id: mB._id });
assert.equal(u.ok, true); assert.deepEqual(u.restored, ["app.py"]); assert.deepEqual(u.removed, ["extra.py"]);
let app1 = await file(cv, "app.py");
assert.equal(app1.content, V1); assert.equal(app1.version, 3, "undo adds a new version, so nothing is lost");
assert.equal(await file(cv, "extra.py"), null); assert.equal((await file(cv, "notes.md")).content, "# Notes\n");
assert.ok((await lastMsg(cv)).undone32);
const h = await history(env, cv);
assert.match(h.filter((x) => x.role === "assistant").pop().content, /undid this reply's file changes/);
ok("undo puts changed files back, removes files the reply created, and the model is told");

assert.match((await C.undoMsg32(env, U, { msg_id: mB._id })).error, /already undone/);
assert.match((await C.undoMsg32(env, U2, { msg_id: mB._id })).error, /wasn't found/);
u = await C.undoMsg32(env, U, { msg_id: mB._id, action: "redo" });
assert.equal(u.ok, true); assert.deepEqual(u.brought_back, ["extra.py"]);
app1 = await file(cv, "app.py"); assert.equal(app1.content, V2); assert.equal(app1.version, 4);
assert.equal((await file(cv, "extra.py")).content, "X = 1\n"); assert.ok(!(await lastMsg(cv)).undone32);
ok("redo brings the changes back; a second undo and another user's undo are refused");

u = await C.undoMsg32(env, U, { msg_id: mA._id });
assert.deepEqual(u.removed.sort(), ["app.py", "extra.py", "notes.md"]);
assert.equal((await all(env, "SELECT id FROM artifacts WHERE conv_id = ?", cv)).length, 0);
u = await C.undoMsg32(env, U, { msg_id: mA._id, action: "redo" });
assert.deepEqual(u.brought_back.sort(), ["app.py", "extra.py", "notes.md"]); assert.equal((await file(cv, "app.py")).content, V2);
ok("undoing an earlier reply rewinds every later change too, and redo restores it all");

await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, mB, { pending: true, _id: undefined })), mB._id);
assert.match((await C.undoMsg32(env, U, { msg_id: mB._id })).error, /still working/);
ok("a reply that is still working can't be undone");

// ---- 3. NOVION.md project notes
AI.script = [say("", "", tool("write_files", { files: [{ path: "NOVION.md", content: "# Project rules\n- Use tabs for indentation.\n- Run tests with python -m pytest -q.\n" }] })), say("Saved the rule in NOVION.md.")];
r = await turn(U, { conv_id: cv, text: "from now on always use tabs in this python project", effort: "medium" });
AI.script = [say("ok")];
r = await turn(U, { conv_id: cv, text: "add a mean function to app.py", effort: "medium" });
assert.match(AI.calls[0].sys, /## Project notes \(NOVION\.md\)/); assert.match(AI.calls[0].sys, /Use tabs for indentation/);
assert.match(AI.calls[0].sys, /save it in NOVION\.md/);
r = await turn(U, { text: "add a mean function to app.py in python", effort: "medium" });
assert.doesNotMatch(AI.calls[0].sys, /## Project notes/);
ok("NOVION.md in a chat's files is read into every turn of that chat only");

if (process.env.V321) {
  // v32.1: a job that reaches 3 tool steps without a task list gets one reminder to show it
  const calc = (e) => say("", "", tool("toolbox", { tool: "calculate", args: { expression: e } }));
  AI.script = [calc("1+1"), calc("2+2"), calc("3+3"), calc("4+4"), say("Done: 2, 4, 6 and 8. " + "z".repeat(200)), say("Done: 2, 4, 6 and 8, checked. " + "z".repeat(200))];
  r = await turn(U, { text: "Work out 1+1, 2+2, 3+3 and 4+4 step by step", effort: "high" });
  const seen = AI.calls.map((c) => c.messages.filter((m) => m.role === "tool" && /Reminder from Novion/.test(String(m.content))).length);
  assert.deepEqual(seen.slice(0, 4), [0, 0, 0, 1], JSON.stringify(seen)); assert.ok(seen.every((x) => x <= 1));
  m = await lastMsg(r.of("conv")[0].id); assert.equal(m.tdr32, 1);
  AI.script = [say("", "", tool("todo_write", { todos: [{ content: "a", status: "in_progress" }, { content: "b", status: "pending" }] })), calc("1+1"), calc("2+2"), calc("3+3"), say("", "", tool("todo_write", { todos: [{ content: "a", status: "completed" }, { content: "b", status: "completed" }] })), say("All done. " + "q".repeat(200)), say("All done, checked. " + "q".repeat(200))];
  r = await turn(U, { text: "Do a and b carefully with the calculator", effort: "high" });
  assert.ok(!AI.calls.some((c) => c.messages.some((x) => x.role === "tool" && /Reminder from Novion/.test(String(x.content)))), "no reminder once a list exists");
  AI.script = [say("ok")]; r = await turn(U, { text: "build a flask app in python", effort: "medium" });
  assert.match(AI.calls[0].sys, /never patch a library's internals/);
  ok("v32.1: one reminder to show a task list after 3 steps without one, none when a list exists; package-version rule in the coding instructions");
}
if (process.env.V322) {
  AI.script = [
    say("", "", tool("update_files", { files: [{ path: "calc.py", content: "def add(a, b):\n    return a + b\n" }] }, "u1")),
    say("", "", tool("update_files", { edits: [{ file: "calc.py", old_str: "return a + b", new_str: "return a + b  # sum" }] }, "u2")),
    say("", "", tool("read_file", { path: "calc.py" }, "u3")),
    say("", "", tool("search_chats", { query: "add" }, "u4")),
    say("Done. " + "w".repeat(300)), say("Done, checked. " + "w".repeat(300))
  ];
  r = await turn(U, { text: "write calc.py with an add function in python", effort: "medium" });
  const cv2 = r.of("conv")[0].id; m = await lastMsg(cv2);
  assert.deepEqual(m.tools.slice(0, 4).map((t) => [t.name, t.ok !== false]), [["write_files", true], ["edit_files", true], ["read_artifact", true], ["search_chats", true]]);
  assert.match((await file(cv2, "calc.py")).content, /# sum/);
  assert.match(m.tools[2].output, /return a \+ b/);
  assert.match(m.tools[3].output, /OTHER chats/);
  ok("v32.2: invented file-tool names (update_files, read_file) go to the real tools, and search_chats in a coding chat points to read_artifact search");
}
console.log("ENGINE32 PASSED (" + n + " checks)");

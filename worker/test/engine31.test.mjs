// Novion v31: Claude Code-style edits (replace_all, numbered old_str), the code review, and no pasted files in replies.
// Runs the real engine against an in-memory database and a scripted model.
import { DatabaseSync } from "node:sqlite"; import assert from "node:assert/strict";
const S = process.env.SRC || new URL("../src/", import.meta.url).pathname;
const db = new DatabaseSync(":memory:");
const fix = (a) => a.map((v) => (typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v));
const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...fix(args)) ?? null, all: async () => ({ results: db.prepare(sql).all(...fix(args)) }), run: async () => { const r = db.prepare(sql).run(...fix(args)); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; } });

// ---- scripted model
const AI = { script: [], calls: [], other: 0 };
const say = (content, reasoning, tool_calls) => ({ choices: [{ message: { content: content || "", reasoning_content: reasoning || undefined, tool_calls: tool_calls || undefined }, finish_reason: tool_calls ? "tool_calls" : "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
const tool = (name, args, id) => [{ id: id || ("c" + Math.random().toString(36).slice(2, 8)), type: "function", function: { name, arguments: JSON.stringify(args) } }];
const env = {
  OWNER_ID: "boss", VAULT_KEY: "k", DEFAULT_TZ: "America/Los_Angeles", ANTHROPIC_API_KEY: "sk-ant-should-never-be-used",
  DB: { prepare: (sql) => stmt(sql), batch: async (l) => Promise.all(l.map((s) => s.run())) },
  AI: { run: async (model, body) => {
    const sys = body && body.messages && body.messages[0] && String(body.messages[0].content || "");
    if (!body || !body.messages || !/You are Novion|## How to answer in this chat|## Effort:/.test(sys)) { AI.other++; if (body && body.text) return { data: [new Array(8).fill(0)] }; return { response: "A title" }; }
    AI.calls.push({ model, effort: body.reasoning && body.reasoning.effort, sys, tools: (body.tools || []).map((t) => t.function.name), messages: body.messages });
    const next = AI.script.shift();
    if (!next) return say("(script ran out)");
    return typeof next === "function" ? next(body) : next;
  } }
};
const netLog = [];
globalThis.fetch = async (u) => { netLog.push(String((u && u.url) || u)); return new Response("{}", { status: 503, headers: { "content-type": "application/json" } }); };

const { ensureSchema, run, one, all } = await import(S + "db.js");
await ensureSchema(env);
const { runTurn, resumeDue } = await import(S + "agent.js");
const E = await import(S + "effort.js");
const now = Date.now();
for (const u of [["u1", "a@example.com", "Ann", 0], ["g1", null, "Guest", 1]]) await run(env, "INSERT INTO users (id, email, name, created, guest) VALUES (?, ?, ?, ?, ?)", u[0], u[1], u[2], now, u[3]).catch(async () => { await run(env, "INSERT INTO users (id, email, name, created) VALUES (?, ?, ?, ?)", u[0], u[1], u[2], now); await run(env, "UPDATE users SET guest = ? WHERE id = ?", u[3], u[0]).catch(() => {}); });
const U = { id: "u1", email: "a@example.com", name: "Ann", guest: 0 }, G = { id: "g1", email: null, name: "Guest", guest: 1 };

const turn = async (user, b) => { const ev = []; const out = { closed: false, send(e) { ev.push(e); return Promise.resolve(); }, close() {} }; AI.calls = []; await runTurn(env, user, Object.assign({ fast: true }, b), out); return { ev, of: (t) => ev.filter((e) => e.type === t), text: ev.filter((e) => e.type === "text").map((e) => e.delta).join(""), last: (t) => ev.filter((e) => e.type === t).pop() }; };
const lastMsg = async (convId) => JSON.parse((await one(env, "SELECT content FROM msgs WHERE conv_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1", convId)).content);
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);


const F = String.fromCharCode(96).repeat(3);
const APP = ["import json", "", "def total(items):", "    count = 0", "    for x in items:", "        count += x", "    return count", "", "def label(count):", "    return 'count=' + str(count)", "", "def main():", "    count = total([1, 2, 3])", "    print(label(count))", "", "if __name__ == '__main__':", "    main()"].join("\n");

// 1. High, coding: write the files, edit with replace_all and with a line-numbered old_str, run, then the code review.
AI.script = [
  say("Writing the files.", "plan", tool("write_files", { files: [{ path: "app.py", content: APP }, { path: "tests/test_app.py", content: "from app import total\n\ndef test_total():\n    assert total([1, 2]) == 3\n" }] }, "w1")),
  say("", "rename", tool("edit_files", { edits: [{ file: "app.py", old_str: "count", new_str: "n", replace_all: true }, { file: "app.py", old_str: "    16\tif __name__ == '__main__':\n    17\t    main()", new_str: "if __name__ == '__main__':\n    raise SystemExit(main())" }] }, "e1")),
  say("Done. Here is the code:\n\n" + F + "python\n" + APP.replace(/count/g, "n") + "\n" + F + "\n\nRun it with python app.py.", "draft"),
  (body) => say("", "add edge tests", tool("edit_files", { edits: [{ file: "tests/test_app.py", old_str: "    assert total([1, 2]) == 3\n", new_str: "    assert total([1, 2]) == 3\n\ndef test_empty():\n    assert total([]) == 0\n" }] }, "e2")),
  say("Built app.py with tests in tests/test_app.py (edge case for an empty list added). Here it is again:\n\n" + F + "python\n" + APP.replace(/count/g, "n").replace("    main()", "    raise SystemExit(main())") + "\n" + F + "\n\nRun: python -m pytest -q", "final")
];
let r = await turn(U, { text: "Write a small Python app that totals numbers, with pytest tests, and rename count to n everywhere.", effort: "high" });
const cv = r.of("conv")[0].id;
const app = (await one(env, "SELECT content FROM artifacts WHERE conv_id = ? AND title = 'app.py'", cv)).content;
assert.ok(!/count/.test(app), "replace_all renamed every count:\n" + app);
assert.ok(app.includes("raise SystemExit(main())"), "the line-numbered old_str still matched");
let m = await lastMsg(cv);
const e1 = JSON.parse(m.tools.find((t) => t.id === "e1").output);
assert.equal(e1.changed, 1, JSON.stringify(e1)); assert.ok(e1.files[0].saved);
ok("edit_files: replace_all renames every place, and old_str copied with line numbers still applies");

const reviewMsg = AI.calls[3].messages[AI.calls[3].messages.length - 1].content;
assert.match(reviewMsg, /senior engineer/); assert.match(reviewMsg, /edge cases/); assert.match(reviewMsg, /never paste their contents/);
ok("High review for code asks for the entry point, edge-case tests, a fresh run and no pasted files");

assert.ok(!m.text.includes(F + "python"), "the pasted copy of app.py was removed:\n" + m.text);
assert.match(m.text, /_Saved as \x60app\.py\x60\._/); assert.match(m.text, /Run: python -m pytest -q/);
assert.equal(r.last("text_replace").text, m.text);
const tst = (await one(env, "SELECT content FROM artifacts WHERE conv_id = ? AND title = 'tests/test_app.py'", cv)).content; assert.match(tst, /def test_empty/);
ok("a fenced copy of a saved file in the reply becomes one line naming the file");

// 2. A short code block that is not a saved file stays.
AI.script = [say("Use this:\n\n" + F + "bash\npip install requests\n" + F)];
r = await turn(U, { text: "how do i install requests", effort: "low" });
assert.match(r.last("text_replace").text, /pip install requests/); ok("other code blocks are left alone");

// 3. A chat without code tools gets the plain review (High, after a tool).
AI.script = [say("", "", tool("toolbox", { tool: "calculate", args: { expression: "2+2" } })), say("It is 4. " + "x".repeat(300)), say("It is 4, checked. " + "y".repeat(300))];
r = await turn(U, { text: "What is two plus two, checked carefully please?", effort: "high" });
assert.doesNotMatch(AI.calls[2].messages[AI.calls[2].messages.length - 1].content, /senior engineer/); assert.match(AI.calls[2].messages[AI.calls[2].messages.length - 1].content, /never paste their contents/);
ok("non-code work gets the plain review");

// 4. The coding instructions carry the Claude Code rules.

AI.script = [say("ok")];
r = await turn(U, { text: "Fix the bug in my python function that sorts a list", effort: "low" });
assert.match(AI.calls[0].sys, /Work like Claude Code: read the files you will change first/); assert.match(AI.calls[0].sys, /replace_all: true/);
ok("coding requests get the Claude Code working rules");
console.log("ENGINE31 PASSED (" + n + " checks)");

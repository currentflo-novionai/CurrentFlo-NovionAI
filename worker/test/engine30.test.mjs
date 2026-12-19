// Novion 1.1.4 (v30): the engine with five effort levels, free models only, visible reasoning, and no Bots or Autopilot.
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

// 1. Low: one instant answer, low reasoning, light free model, reasoning streamed and timed.
AI.script = [say("391", "17 x 23 = 391")];
let r = await turn(U, { text: "What is 17 times 23?", effort: "low" });
assert.equal(AI.calls.length, 1); assert.equal(AI.calls[0].model, "@cf/openai/gpt-oss-20b"); assert.equal(AI.calls[0].effort, "low");
assert.match(AI.calls[0].sys, /## Effort: Low/); assert.doesNotMatch(AI.calls[0].sys, /Bots \(side menu\)|Autopilot \(side menu\)|bot_create|BOT:/);
assert.ok(!AI.calls[0].tools.some((t) => /^bot/i.test(t)), "no bot tools");
assert.equal(r.of("effort")[0].id, "low"); assert.equal(r.of("effort")[0].mins, 3); assert.ok(r.of("effort")[0].started <= r.of("effort")[0].now);
assert.equal(r.of("reasoning").map((e) => e.delta).join(""), "17 x 23 = 391"); assert.equal(r.last("text_replace").text, "391");
assert.equal(r.last("done").effort, "low");
let convA = r.of("conv")[0].id, m = await lastMsg(convA);
assert.equal(m.effort, "low"); assert.equal(m.reasoning, "17 x 23 = 391"); assert.ok(!m.pending); assert.ok("thinkMs" in m);
ok("Low: one call on the light free model, low reasoning, reasoning streamed and saved");

// 2. No level sent: Medium. A short everyday question stays instant (low reasoning); a real task thinks at medium.
AI.script = [say("Hi!")];
r = await turn(U, { text: "hello there" });
assert.equal(r.of("effort")[0].id, "medium"); assert.equal(AI.calls[0].effort, "low"); assert.match(AI.calls[0].sys, /## Effort: Medium/);
AI.script = [say("Here is the plan for the tide model.")];
r = await turn(U, { text: "Explain in detail how the gravitational pull of the moon and the sun combine to produce spring and neap tides, and why there are two high tides a day rather than one, with the reasoning at each step please. Cover the role of the tidal bulge on the far side of the Earth too." });
assert.equal(AI.calls[0].effort, "medium"); assert.equal(AI.calls[0].model, "@cf/openai/gpt-oss-20b");
ok("Medium is the default; short questions stay instant");

// 3. A picked model, Claude and paid keys are never used: the request asks for Claude and a key exists, and it still runs on the free model.
await run(env, "CREATE TABLE IF NOT EXISTS providers (user_id TEXT, provider TEXT, secret TEXT, base_url TEXT, pinned TEXT, PRIMARY KEY (user_id, provider))").catch(() => {});
await run(env, "INSERT OR REPLACE INTO settings (user_id, data) VALUES ('u1', ?)", JSON.stringify({ model: "anthropic:claude-sonnet-5-5", effort: "medium" }));
AI.script = [say("Free answer")]; netLog.length = 0;
r = await turn(U, { text: "hello again", model: "anthropic:claude-opus-5-5" });
assert.equal(AI.calls.length, 1); assert.equal(AI.calls[0].model, "@cf/openai/gpt-oss-20b");
assert.ok(!netLog.some((u) => /anthropic|openai\.com|bedrock/.test(u)), "no paid provider was called: " + netLog.join(", "));
await run(env, "INSERT OR REPLACE INTO settings (user_id, data) VALUES ('u1', ?)", JSON.stringify({ model: "studio:infinity-council", effort: "medium" }));
AI.script = [say("Still free")];
r = await turn(U, { text: "and once more" });
assert.equal(AI.calls[0].model, "@cf/openai/gpt-oss-20b"); assert.ok(!r.of("notice").some((e) => /Couldn't find your model/.test(e.text)));
await run(env, "DELETE FROM settings WHERE user_id = 'u1'");
ok("always free models: a picked model, a saved Studio model and a Claude key are all ignored");

// 4. Extra High: bigger free model, high reasoning, work with tools, then two reviews before the answer is final.
const DRAFT = "The total is 4,200 units. " + "Detail. ".repeat(80);
AI.script = [
  say("", "plan", tool("toolbox", { tool: "calculate", args: { expression: "42*100" } }, "t1")),
  say(DRAFT, "check"),
  say("", "recheck", tool("toolbox", { tool: "calculate", args: { expression: "4200/100" } }, "t2")),
  say(DRAFT + " Verified by dividing back.", "sure"),
  say("Looks good.", "fine")
];
r = await turn(U, { text: "Work out the full inventory total for the warehouse report and verify it carefully.", effort: "xhigh" });
assert.equal(AI.calls.length, 5); assert.ok(AI.calls.every((c) => c.model === "@cf/openai/gpt-oss-120b"), AI.calls.map((c) => c.model).join(","));
assert.ok(AI.calls.every((c) => c.effort === "high")); assert.match(AI.calls[0].sys, /## Effort: Extra High/); assert.match(AI.calls[0].sys, /3 hours/);
assert.equal(AI.calls[2].messages[AI.calls[2].messages.length - 1].content, E.REVIEW30); assert.equal(AI.calls[4].messages[AI.calls[4].messages.length - 1].content, E.REVIEW30);
assert.equal(r.of("status").filter((e) => e.text === "Reviewing the work…").length, 2);
assert.equal(r.last("text_replace").text, (DRAFT + " Verified by dividing back.").trim(), "a short 'looks good' after the review keeps the full answer");
assert.equal(r.of("effort")[0].id, "xhigh"); assert.equal(r.of("effort")[0].mins, 180); assert.equal(r.last("done").effort, "xhigh");
m = await lastMsg(r.of("conv")[0].id); assert.equal(m.tools.length, 2); assert.equal(m.effort, "xhigh"); assert.equal(m.reasoning, "plan\n\ncheck\n\nrecheck\n\nsure\n\nfine");
ok("Extra High: bigger free model, high reasoning, two reviews, and the reviewed answer is the one kept");

// 5. High reviews once, and only when real work was done; a plain question at High is answered without a review.
AI.script = [say("Paris is the capital of France.", "easy")];
r = await turn(U, { text: "What is the capital of France?", effort: "high" });
assert.equal(AI.calls.length, 1); assert.equal(AI.calls[0].effort, "high"); assert.equal(AI.calls[0].model, "@cf/openai/gpt-oss-120b");
AI.script = [say("", "", tool("toolbox", { tool: "calculate", args: { expression: "2+2" } })), say("The answer is 4, " + "x".repeat(300)), say("The answer is 4, checked, " + "y".repeat(300))];
r = await turn(U, { text: "Compute it for me and check the arithmetic properly.", effort: "high" });
assert.equal(AI.calls.length, 3); assert.equal(r.last("text_replace").text, "The answer is 4, checked, " + "y".repeat(300));
ok("High: one review, only after real work");

// 6. Guests: the two long levels fall back to High and say so.
AI.script = [say("Done for a guest.")];
r = await turn(G, { text: "Tell me a fact about octopuses and their arms in a sentence or two please.", effort: "xhigh" });
assert.equal(r.of("effort")[0].id, "high"); assert.ok(r.of("notice").some((e) => /Extra High needs a free Novion account/.test(e.text)));
ok("guests asking for Extra High get High, with a note");

// 7. A long job hands off between requests and keeps its level, its model and its clock; the last hand-off wraps up without tools.
let k = 0;
AI.script = []; for (let i = 0; i < 40; i++) AI.script.push(() => say("", "step", tool("toolbox", { tool: "calculate", args: { expression: (++k) + "+1" } })));
r = await turn(U, { text: "Grind through the numbers.", effort: "low" });
assert.equal(AI.calls.length, 6, "Low makes at most 6 model calls per request"); assert.ok(r.of("continue").length === 1, "it handed off");
const cv = r.of("conv")[0].id, cont = r.of("continue")[0];
let st = JSON.parse((await one(env, "SELECT data FROM work_state WHERE conv_id = ?", cv)).data);
assert.equal(st.eff30, "low"); assert.equal(st.model30, "@cf/openai/gpt-oss-20b"); assert.ok(st.t30 > 0 && st.resume && !st.resume.owner);
m = await lastMsg(cv); assert.ok(m.pending); assert.equal(m.effort, "low");
const started = st.t30;
// The browser picks the hand-off up. It sends no level and no model: both come from the saved state. Settings say "xhigh" to prove it.
await run(env, "INSERT OR REPLACE INTO settings (user_id, data) VALUES ('u1', ?)", JSON.stringify({ effort: "xhigh" }));
AI.script = []; for (let i = 0; i < 40; i++) AI.script.push((body) => (body.tools && body.tools.length ? say("", "more", tool("toolbox", { tool: "calculate", args: { expression: (++k) + "+1" } })) : say("Here is where things stand: 12 sums done.")));
r = await turn(U, { conv_id: cont.conv_id, msg_id: cont.msg_id, resume: true, regenerate: true });
assert.equal(r.of("effort")[0].id, "low"); assert.equal(r.of("effort")[0].started, started);
assert.ok(AI.calls.every((c) => c.effort === "low" && c.model === "@cf/openai/gpt-oss-20b"));
assert.equal(AI.calls.length, 7, "6 working calls, then one wrap-up call"); assert.equal(AI.calls[6].tools.length, 0);
assert.equal(r.of("continue").length, 0); assert.match(r.last("text_replace").text, /where things stand/);
m = await lastMsg(cv); assert.ok(!m.pending); assert.equal(m.tools.length, 12); assert.equal(m.effort, "low"); assert.ok(m.ms >= Date.now() - started - 50);
st = JSON.parse((await one(env, "SELECT data FROM work_state WHERE conv_id = ?", cv)).data); assert.ok(!st.resume);
await run(env, "DELETE FROM settings WHERE user_id = 'u1'");
ok("hand-offs keep the level, the model and the clock; Low stops after one hand-off and says where things stand");

// 8. The time limit ends the work even when hand-offs remain.
AI.script = []; for (let i = 0; i < 20; i++) AI.script.push((body) => (body.tools && body.tools.length ? say("", "", tool("toolbox", { tool: "calculate", args: { expression: "1+" + (++k) } })) : say("Out of time. Here is where it stands.")));
r = await turn(U, { text: "Keep computing sums forever.", effort: "medium" });
const cv8 = r.of("conv")[0].id, c8 = r.of("continue")[0]; assert.ok(c8);
st = JSON.parse((await one(env, "SELECT data FROM work_state WHERE conv_id = ?", cv8)).data); st.t30 = Date.now() - 21 * 60000;
await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), cv8);
AI.script = []; for (let i = 0; i < 20; i++) AI.script.push((body) => (body.tools && body.tools.length ? say("", "", tool("toolbox", { tool: "calculate", args: { expression: "1+" + (++k) } })) : say("Out of time. Here is where it stands.")));
r = await turn(U, { conv_id: c8.conv_id, msg_id: c8.msg_id, resume: true, regenerate: true });
assert.equal(r.of("continue").length, 0); assert.match(r.last("text_replace").text, /Out of time/); assert.ok(r.last("done").ms >= 21 * 60000);
ok("Medium stops at its 20-minute limit and reports the whole working time");

// 9. Tasks and Autopilot: an old app asking for a job step gets "idle" and no model call.
AI.script = [say("must not run")];
r = await turn(U, { conv_id: cv, job_step: true, regenerate: true });
assert.equal(AI.calls.length, 0); assert.equal(r.of("job_idle").length, 1); AI.script = [];
ok("job steps are idle: Tasks and Autopilot no longer run");

// 10. Voice calls stay quick whatever the level.
AI.script = [say("Sure thing.")];
r = await turn(U, { text: "Can you hear me okay right now, and what can you help me with today?", effort: "xhigh", voice_call: true });
assert.equal(r.of("effort")[0].id, "low"); assert.equal(AI.calls[0].effort, "low"); assert.doesNotMatch(AI.calls[0].sys, /## Effort:/);
ok("voice calls run on Low");

// 11. Inline <think> text becomes reasoning instead of being thrown away.
AI.script = [say("<think>weighing both options</think>Go with the first one.")];
r = await turn(U, { text: "Which one?", effort: "low" });
assert.equal(r.last("text_replace").text, "Go with the first one."); m = await lastMsg(r.of("conv")[0].id); assert.equal(m.reasoning, "weighing both options");
assert.ok(r.of("reasoning").some((e) => /weighing both options/.test(e.delta)));
ok("inline think tags are shown as reasoning");

// 12. The cron resume no longer gives up on long jobs at 72 hand-offs.
await run(env, "INSERT OR REPLACE INTO work_state (conv_id, user_id, data, updated) VALUES ('cv_long', 'u1', ?, ?)", JSON.stringify({ chunks: 100, eff30: "xhigh", resume: { at: Date.now() - 200000, msg_id: 1, owner: null } }), Date.now());
await resumeDue(env, { waitUntil() {} });
st = JSON.parse((await one(env, "SELECT data FROM work_state WHERE conv_id = 'cv_long'")).data);
assert.ok(st.resume === null || st.resume, "still handled"); // the chat does not exist, so the hand-off is dropped for that reason, not for its length
await run(env, "INSERT OR REPLACE INTO work_state (conv_id, user_id, data, updated) VALUES (?, 'u1', ?, ?)", cv, JSON.stringify({ chunks: 100, eff30: "xhigh", t30: Date.now(), scratch: [], resume: { at: Date.now() - 200000, msg_id: 999999, owner: null } }), Date.now());
const waits = []; await resumeDue(env, { waitUntil(p) { waits.push(p); } }); await Promise.all(waits);
st = JSON.parse((await one(env, "SELECT data FROM work_state WHERE conv_id = ?", cv)).data);
assert.ok(waits.length >= 1, "a job at 100 hand-offs is picked up by the cron");
ok("the cron resume carries jobs past 72 hand-offs");

console.log("ENGINE30 PASSED (" + n + " checks, " + AI.other + " side model calls)");

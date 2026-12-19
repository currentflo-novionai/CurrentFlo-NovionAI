// Novion Bots (v16, 2026-12-06): simple text-defined automations.
//
//   BOT: shopify-builder
//   TRIGGER: "build my shopify store", "make me a store"
//   GOAL: Build a complete launch-ready store.
//   ALLOWED TOOLS: web_search, web_fetch, create_artifact, toolbox
//   WORKFLOW:
//   1. Research competitors ...
//   2. ...
//
// When a chat message contains a trigger phrase, the bot takes over that turn: it runs its own
// tool loop (only its allowed tools), follows its workflow, and answers. Bots can also be run
// by name with "run <bot name>". House rule: no template literals.
import { json, err, body, uid, now, parse, clip } from "./util.js";
import { all, one, run } from "./db.js";
import { chatTurn, resolveModel, defaultModelFor, DEFAULT_MODEL, CLAUDE_DEFAULT } from "./llm.js";
import { BUILTINS, runBuiltin } from "./builtins.js";
import { TOOLBOX_DEF } from "./toolbox.js";
import { runCustomTool, toolView, saveTool } from "./custom.js";
import { connectorPool } from "./mcp.js";
import { holdAction, isWriteTool } from "./approvals.js";
import { autoEnsemble } from "./studio_link.js";
import { recallMemories, memoryPromptBlock, memoryCount } from "./brain.js";
import { deviceTools, runDeviceTool, DEVICE_TOOLS } from "./devices.js";
import { runNqlProgram, summary as nqlSummary, nqlReport, isNqlText, nqlBody } from "./nql.js";

const MAX_BOT_STEPS = 20;
const TOOL_CLIP = 8000;
const BLOCKED = /^(api_write|phone_action|forget_memory)$|(^|_)(pay|payment|refund|transfer|checkout|purchase|buy|trade|order|withdraw)(_|$)/i;
// Common names people write in ALLOWED TOOLS -> Novion's real tool names.
const ALIAS = { make_tool: "create_tool", build_tool: "create_tool", new_tool: "create_tool", search_web: "web_search", search: "web_search", google: "web_search", fetch: "web_fetch", read_url: "web_fetch", scrape: "web_fetch", http_request: "api_request", http: "api_request", make_image: "generate_image", image: "generate_image", write_file: "create_artifact", save_file: "create_artifact", file: "create_artifact", code: "run_code", python: "run_code", pdf: "export_pdf", memory: "recall_memory", browser: "browse" };
const LABELS = ["BOT", "NAME", "TRIGGER", "TRIGGERS", "GOAL", "ALLOWED TOOLS", "TOOLS", "WORKFLOW", "STEPS", "RULES", "SCHEDULE", "EVERY"];

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS trigger_bots (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, trigger_phrases TEXT, goal TEXT, allowed_tools TEXT, workflow TEXT, rules TEXT, source TEXT, enabled INTEGER DEFAULT 1, runs INTEGER DEFAULT 0, last_run INTEGER, created INTEGER, updated INTEGER)");
  await run(env, "CREATE INDEX IF NOT EXISTS trigger_bots_user ON trigger_bots(user_id)");
  for (const col of ["schedule_minutes INTEGER", "next_run INTEGER", "conv_id TEXT"]) { try { await run(env, "ALTER TABLE trigger_bots ADD COLUMN " + col); } catch (e) {} }
  ready = true;
}

function toolboxNames() {
  const p = TOOLBOX_DEF && TOOLBOX_DEF.parameters && TOOLBOX_DEF.parameters.properties && TOOLBOX_DEF.parameters.properties.tool;
  return new Set((p && p.enum) || []);
}

// "every 30 minutes", "hourly", "daily", "2h", "off" -> minutes (0 = no schedule). Minimum 15 minutes.
export function parseSchedule(raw) {
  const s = String(raw || "").toLowerCase().trim();
  if (!s || /^(none|off|never|no|manual|trigger)\b/.test(s)) return 0;
  let mins = 0;
  if (/\bhourly\b/.test(s)) mins = 60;
  else if (/\bdaily\b|every day/.test(s)) mins = 1440;
  else if (/\bweekly\b|every week/.test(s)) mins = 10080;
  else {
    const m = s.match(/(\d+(?:\.\d+)?)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w)?\b/);
    if (m) { const n = parseFloat(m[1]); const u = m[2] || "m"; mins = /^h/.test(u) ? n * 60 : /^d/.test(u) ? n * 1440 : /^w/.test(u) ? n * 10080 : n; }
    else if (/every hour/.test(s)) mins = 60;
  }
  if (!mins) return 0;
  return Math.max(15, Math.min(Math.round(mins), 43200));
}

// ---- the simple command format -> fields
export const BOT_ADJ = ["Amber","Brisk","Calm","Clever","Cobalt","Daring","Eager","Gentle","Hazel","Ivory","Jolly","Keen","Lucid","Mellow","Nimble","Onyx","Plucky","Quiet","Rapid","Silver","Steady","Swift","Tidy","Vivid","Witty"];
const BOT_NOUN = ["Falcon","Otter","Comet","Harbor","Lynx","Maple","Orbit","Pebble","Quartz","Raven","Sparrow","Tundra","Willow","Badger","Beacon","Cedar","Ember","Fjord","Heron","Juniper"];
function autoBotName() { const r = (n) => Math.floor(Math.random() * n); return BOT_ADJ[r(BOT_ADJ.length)] + " " + BOT_NOUN[r(BOT_NOUN.length)]; }
function parseBotText(raw) {
  const lines = String(raw || "").replace(/\r/g, "").split("\n");
  const fields = {};
  let cur = null;
  const head = new RegExp("^\\s*(" + LABELS.join("|") + ")\\s*:\\s*(.*)$", "i");
  for (const line of lines) {
    const m = line.match(head);
    if (m) { cur = m[1].toUpperCase(); fields[cur] = (fields[cur] ? fields[cur] + "\n" : "") + m[2]; continue; }
    if (cur) fields[cur] += "\n" + line;
  }
  const get = (...ks) => { for (const k of ks) if (fields[k] != null) return String(fields[k]).trim(); return ""; };
  let name = get("BOT", "NAME").split("\n")[0].trim();
  const goal = get("GOAL") || (Object.keys(fields).length ? "" : String(raw || "").trim());
  const trigRaw = get("TRIGGER", "TRIGGERS");
  const quoted = trigRaw.match(/"([^"]+)"|'([^']+)'|“([^”]+)”/g);
  const triggers = (quoted ? quoted.map((q) => q.replace(/^["'“]|["'”]$/g, "")) : trigRaw.split(/[,\n]/))
    .map((s) => s.trim().toLowerCase()).filter((s) => s.length >= 3);
  const toolsRaw = get("ALLOWED TOOLS", "TOOLS");
  const allowed = !toolsRaw || /^(all|any|\*)$/i.test(toolsRaw) ? "all" : toolsRaw.split(/[,\n]/).map((s) => s.trim().replace(/^[-*\d.)\s]+/, "").split(/[\s(]/)[0].toLowerCase()).filter(Boolean);
  if (!name) name = autoBotName(goal);
  if (!goal) throw new Error("Add a GOAL: line that says what the bot should do");
  if (/^What the bot should get done/i.test(goal)) throw new Error("Replace the example GOAL with what you want this bot to do (or use Write it for me)");
  return { name: name.slice(0, 80), triggers: [...new Set(triggers)].slice(0, 20), goal: goal.slice(0, 4000), allowed, workflow: get("WORKFLOW", "STEPS").slice(0, 6000), rules: get("RULES").slice(0, 3000), schedule: parseSchedule(get("SCHEDULE", "EVERY")) };
}

function rowOut(r) {
  return { id: r.id, name: r.name, triggers: parse(r.trigger_phrases, []), goal: r.goal, allowed_tools: parse(r.allowed_tools, "all"), workflow: r.workflow || "", rules: r.rules || "", source: r.source || "", enabled: r.enabled !== 0, schedule_minutes: r.schedule_minutes || 0, next_run: r.next_run || null, conv_id: r.conv_id || null, runs: r.runs || 0, last_run: r.last_run || null, created: r.created, updated: r.updated };
}

// Tools a bot may use: its allowed list, matched against Novion's built-in tools and the ToolBox.
// ---- Trace: every tool call a bot makes, with the code or request behind it, so the user can see what ran.
function traceCode(name, args, ex) {
  const a = args || {};
  if (name === "create_tool") return clip("create_tool " + String(a.name || "") + " (" + String(a.kind || "") + ")\n" + JSON.stringify(a.spec || {}, null, 2), 1200);
  if (ex && ex.type === "custom" && ex.tool) {
    const sp = ex.tool.spec || {}, k = ex.tool.kind;
    if (k === "code") return clip(String(sp.code || ""), 1200);
    if (k === "http") return clip(String(sp.method || "GET") + " " + String(sp.url || "") + (sp.query ? "\n" + JSON.stringify(sp.query) : "") + "\n// args: " + JSON.stringify(a), 1200);
    if (k === "prompt") return clip(String(sp.prompt || "") + "\n// args: " + JSON.stringify(a), 1200);
    return clip(JSON.stringify(sp, null, 2), 1200);
  }
  if (typeof a.code === "string") return clip(a.code, 1200);
  if (typeof a.command === "string") return clip(a.command, 1200);
  if (typeof a.script === "string") return clip(a.script, 1200);
  return clip(name + "(" + JSON.stringify(a, null, 2) + ")", 1200);
}
function addTrace(usage, name, args, ex, output) {
  usage.trace = usage.trace || [];
  if (name === "create_artifact" && output && typeof output === "object" && output.artifact_id) { usage.files = usage.files || []; usage.files.push({ id: output.artifact_id, title: String((args && args.title) || "Untitled").slice(0, 120), type: String((args && args.type) || "markdown") }); }
  if (usage.trace.length >= 40) return;
  let out = "";
  try { out = typeof output === "string" ? output : JSON.stringify(output == null ? {} : output); } catch (e) {}
  usage.trace.push({ tool: name === "toolbox" && args && args.tool ? "toolbox:" + args.tool : name, code: traceCode(name, args, ex), out: clip(String(out || ""), 500), err: !!(output && typeof output === "object" && output.error) });
}
// ---- Extra bot tools: read the user's Code section and Files, and fan out searches and page fetches in parallel.
const BOT_EXTRA_DEFS = [
  { name: "list_artifacts", description: "List the files (documents, code, data) saved in the user's Code section, newest first. Optionally filter by words in the title.", parameters: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } } } },
  { name: "read_artifact", description: "Read a file from the user's Code section by id or title, for example to build on an earlier bot result.", parameters: { type: "object", properties: { id: { type: "string" }, title: { type: "string" } } } },
  { name: "list_files", description: "List the user's uploaded and generated files (Novion Files).", parameters: { type: "object", properties: { query: { type: "string" }, limit: { type: "number" } } } },
  { name: "read_file", description: "Read a text file (txt, csv, json, md, code) from the user's Files by id or name. Binary files return only their type and size.", parameters: { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } } },
  { name: "search_many", description: "Run up to 6 web searches at the same time and get all the results back. Use it to cover several angles quickly.", parameters: { type: "object", properties: { queries: { type: "array", items: { type: "string" } } }, required: ["queries"] } },
  { name: "fetch_many", description: "Open up to 8 web pages at the same time and get the text of each back.", parameters: { type: "object", properties: { urls: { type: "array", items: { type: "string" } } }, required: ["urls"] } },
  { name: "post_to_app", description: "Post a message into the user's Novion app (it shows up as a chat, default name From your computer). Use it to send results or alerts to the user's phone.", parameters: { type: "object", properties: { text: { type: "string" }, chat: { type: "string", description: "Chat name to post into" } }, required: ["text"] } },
  { name: "run_nql", description: "Run an NQL Core program (Novion's own language): one call runs many tool steps, loops and AI steps. Returns its output, files and steps.", parameters: { type: "object", properties: { code: { type: "string", description: "The NQL program" }, input: { type: "string" } }, required: ["code"] } }
];
const noopEmit = () => Promise.resolve();
async function fanOut(env, user, conv, tool, key, items, label) {
  const per = Math.max(500, Math.floor(7000 / Math.max(1, items.length)));
  return await Promise.all(items.map((it) => runBuiltin(env, user, conv, tool, { [key]: it }, noopEmit)
    .then((r) => { const o = r && r.output !== undefined ? r.output : r; return { [label]: it, result: clip(typeof o === "string" ? o : JSON.stringify(o), per) }; })
    .catch((e) => ({ [label]: it, error: String((e && e.message) || e).slice(0, 200) }))));
}
const BOT_EXTRA_RUN = {
  post_to_app: async (env, user, conv, a) => {
    const text = String(a.text || "").trim();
    if (!text) return { error: "Give text to post." };
    const title = String(a.chat || "From your computer").slice(0, 80);
    let c = await one(env, "SELECT id FROM convs WHERE user_id = ? AND title = ? ORDER BY updated DESC LIMIT 1", user.id, title);
    if (!c) { c = { id: uid("cv") }; await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, NULL, ?, ?, ?, ?, NULL)", c.id, user.id, title, "nql", now(), now()); }
    await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", c.id, JSON.stringify({ text: clip(text, 20000), tools: [], model: "nql", modelLabel: "NQL Core" }), now());
    await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), c.id);
    return { posted: true, chat: title, conv_id: c.id };
  },
  run_nql: async (env, user, conv, a) => nqlSummary(await runNqlProgram(env, user, conv, String(a.code || ""), { input: a.input })),
  list_artifacts: async (env, user, conv, a) => {
    const lim = Math.max(1, Math.min(100, Number(a.limit) || 30)), q = String(a.query || "").trim();
    const rows = q ? await all(env, "SELECT id, title, type, language, updated FROM artifacts WHERE user_id = ? AND title LIKE ? ORDER BY updated DESC LIMIT ?", user.id, "%" + q + "%", lim)
      : await all(env, "SELECT id, title, type, language, updated FROM artifacts WHERE user_id = ? ORDER BY updated DESC LIMIT ?", user.id, lim);
    return { files: rows };
  },
  read_artifact: async (env, user, conv, a) => {
    const id = String(a.id || ""), title = String(a.title || "");
    if (!id && !title) return { error: "Give an id or a title." };
    let r = await one(env, "SELECT id, title, type, language, content, version FROM artifacts WHERE user_id = ? AND (id = ? OR title = ?) ORDER BY updated DESC LIMIT 1", user.id, id, title);
    if (!r && title) r = await one(env, "SELECT id, title, type, language, content, version FROM artifacts WHERE user_id = ? AND title LIKE ? ORDER BY updated DESC LIMIT 1", user.id, "%" + title + "%");
    if (!r) return { error: "No file with that id or title in Code." };
    return { id: r.id, title: r.title, type: r.type, language: r.language, version: r.version, content: clip(String(r.content || ""), 12000) };
  },
  list_files: async (env, user, conv, a) => {
    const lim = Math.max(1, Math.min(100, Number(a.limit) || 30)), q = String(a.query || "").trim();
    const rows = q ? await all(env, "SELECT id, name, mime, size, created FROM files WHERE user_id = ? AND name LIKE ? ORDER BY created DESC LIMIT ?", user.id, "%" + q + "%", lim)
      : await all(env, "SELECT id, name, mime, size, created FROM files WHERE user_id = ? ORDER BY created DESC LIMIT ?", user.id, lim);
    return { files: rows };
  },
  read_file: async (env, user, conv, a) => {
    const id = String(a.id || ""), name = String(a.name || "");
    if (!id && !name) return { error: "Give an id or a name." };
    const f = await one(env, "SELECT id, name, mime, size, data FROM files WHERE user_id = ? AND (id = ? OR name = ?) ORDER BY created DESC LIMIT 1", user.id, id, name);
    if (!f) return { error: "No file with that id or name." };
    const texty = /^text\//.test(f.mime || "") || /json|xml|javascript|csv|markdown/.test(f.mime || "") || /\.(txt|md|csv|json|js|ts|py|html|css|xml|yml|yaml|sql|sh)$/i.test(f.name || "");
    if (!texty) return { id: f.id, name: f.name, mime: f.mime, size: f.size, note: "Binary file: only its type and size are available." };
    const bin = Uint8Array.from(atob(f.data || ""), (c) => c.charCodeAt(0));
    return { id: f.id, name: f.name, mime: f.mime, size: f.size, content: clip(new TextDecoder().decode(bin), 12000) };
  },
  search_many: async (env, user, conv, a) => {
    const qs = (Array.isArray(a.queries) ? a.queries : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 6);
    if (!qs.length) return { error: "Give queries: a list of search phrases." };
    return { searches: await fanOut(env, user, conv, "web_search", "query", qs, "query") };
  },
  fetch_many: async (env, user, conv, a) => {
    const us = (Array.isArray(a.urls) ? a.urls : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8);
    if (!us.length) return { error: "Give urls: a list of page addresses." };
    return { pages: await fanOut(env, user, conv, "web_fetch", "url", us, "url") };
  }
};
// ---- What the bot knows about the user and the moment: date and time, name, standing instructions, memories.
async function botContext(env, user, ask) {
  let s = {};
  try { const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", user.id); s = parse(r && r.data, {}) || {}; } catch (e) {}
  const parts = [];
  const tz = s.tz || env.DEFAULT_TZ || "America/Los_Angeles";
  try { parts.push("Right now it is " + new Date().toLocaleString("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " (" + tz + "). Use this date for anything about today, this week or recent."); } catch (e) {}
  if (s.name) parts.push("The user's name is " + s.name + ".");
  if (s.instructions) parts.push("The user's standing instructions (follow them):\n" + clip(s.instructions, 2000));
  if (s.memory !== false) {
    try { const mems = await recallMemories(env, user, String(ask || ""), 14); const n = await memoryCount(env, user); const blk = memoryPromptBlock(mems, n); if (blk) parts.push(blk); } catch (e) {}
  }
  return parts.length ? "\n\nABOUT THE USER AND THE MOMENT:\n" + parts.join("\n\n") : "";
}
// ---- A finished run keeps a compact copy of its conversation (memo) so it can be continued later.
function memoOf(messages, final, model) {
  const ms = (messages || []).map((m) => (m.role === "tool" ? Object.assign({}, m, { content: clip(String(m.content || ""), 1500) }) : m));
  if (final != null) ms.push({ role: "assistant", content: String(final) });
  let s = JSON.stringify({ messages: ms, model: model || null });
  if (s.length > 600000) s = JSON.stringify({ messages: [ms[0], ms[1], { role: "assistant", content: String(final || "") }], model: model || null });
  return s;
}
async function seedFor(env, user, bot, src, text) {
  const memo = parse(src && src.memo, null);
  if (memo && Array.isArray(memo.messages) && memo.messages.length) return { messages: memo.messages, model: memo.model || null };
  return { messages: [{ role: "system", content: systemFor(bot, toolsFor("all")) + (await botContext(env, user, text)) }, { role: "user", content: String((src && src.input) || "Run now.") }, { role: "assistant", content: String((src && src.result) || "(no earlier result)") }], model: null };
}
// Start a follow-up run that continues an earlier run with everything it learned.
async function continueRun(env, user, bot, src, text, mode, convId, post) {
  await ensureRuns(env);
  const act = await one(env, "SELECT COUNT(*) AS n FROM bot_runs WHERE user_id = ? AND status IN ('queued', 'running')", user.id);
  if (act && act.n >= MAX_ACTIVE) return { error: "You already have " + MAX_ACTIVE + " bot runs going." };
  const txt = String(text || "").trim() || "Keep going: go deeper on the same task, fill the gaps and improve the result.";
  const sd = await seedFor(env, user, bot, src, txt);
  const msgs = sd.messages.concat([{ role: "user", content: (mode === "new" ? "New task (use what you learned above where it helps): " : "Follow-up: ") + clip(txt, 6000) }]);
  const st = { messages: msgs, used: [], usage: { in: 0, out: 0 }, model: sd.model };
  const id = uid("br"), t = now();
  await run(env, "INSERT INTO bot_runs (id, user_id, bot_id, conv_id, input, status, turn, state, post, parent, created, updated) VALUES (?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?, ?)", id, user.id, bot.id, convId || (src && src.conv_id) || null, clip(txt, 6000), JSON.stringify(st), post ? 1 : 0, (src && src.id) || null, t, t);
  await launch(env, [id]);
  return { ok: true, id };
}
// In chat: a message right after a bot's reply that reads like a follow-up goes back to that bot.
const FOLLOW_RE = /^(continue|keep going|keep working|go on|go deeper|dig deeper|more\b|next\b|again|redo|retry|also\b|and\b|then\b|now\b|ok\b|okay|great|good|nice|perfect|do (it|that|the same|more)|fix|expand|add\b|include|change|make (it|them|this)|try\b|what about|how about|can you|could you|please)/i;
async function followUpBot(env, user, conv, raw) {
  if (!conv || !conv.id) return null;
  const msg = String(raw || "").trim();
  if (!msg || /^(exit|stop|leave|quit)( the)? bot\b|^novion\b/i.test(msg)) return null;
  const last = await one(env, "SELECT content FROM msgs WHERE conv_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1", conv.id).catch(() => null);
  const lj = parse(last && last.content, {}) || {};
  const mid = String(lj.model || "");
  if (mid.indexOf("bot:") !== 0) return null;
  const bot = await one(env, "SELECT * FROM trigger_bots WHERE id = ? AND user_id = ? AND (enabled IS NULL OR enabled = 1)", mid.slice(4), user.id);
  if (!bot) return null;
  if (!FOLLOW_RE.test(msg) && msg.toLowerCase().indexOf(String(bot.name).toLowerCase()) < 0) return null;
  await ensureRuns(env);
  const r = await one(env, "SELECT id, memo, input, result, conv_id, updated FROM bot_runs WHERE user_id = ? AND conv_id = ? AND bot_id = ? AND status = 'done' ORDER BY updated DESC LIMIT 1", user.id, conv.id, bot.id);
  if (!r || Date.now() - (r.updated || 0) > 6 * 3600000) return null;
  const sd = await seedFor(env, user, bot, r, msg);
  return { bot, seed: sd.messages, parent: r.id };
}
async function findBot(env, user, ref) {
  const q = String(ref || "").trim();
  if (!q) return null;
  await tables(env);
  return (await one(env, "SELECT * FROM trigger_bots WHERE user_id = ? AND (id = ? OR lower(name) = ?)", user.id, q, q.toLowerCase()))
    || (await one(env, "SELECT * FROM trigger_bots WHERE user_id = ? AND lower(name) LIKE ? ORDER BY updated DESC LIMIT 1", user.id, "%" + q.toLowerCase() + "%"));
}
async function startHere(env, user, bot, task, convId) {
  await ensureRuns(env);
  const act = await one(env, "SELECT COUNT(*) AS n FROM bot_runs WHERE user_id = ? AND status IN ('queued', 'running')", user.id);
  if (act && act.n >= MAX_ACTIVE) return { error: "You already have " + MAX_ACTIVE + " bot runs going." };
  const id = uid("br"), t = now();
  await run(env, "INSERT INTO bot_runs (id, user_id, bot_id, conv_id, input, status, turn, post, created, updated) VALUES (?, ?, ?, ?, ?, 'queued', 0, 1, ?, ?)", id, user.id, bot.id, convId, clip(String(task || "Run now."), 6000), t, t);
  await launch(env, [id]);
  return { ok: true, id };
}
// ---- Novion's own tools for managing bots: it can hand jobs to bots, make new ones, and send follow-ups.
export const BOT_ADMIN_DEFS = [
  { name: "list_bots", description: "List the user's bots with what each one does, its schedule and its latest result.", parameters: { type: "object", properties: {} } },
  { name: "run_bot", description: "Hand a task to one of the user's bots. It runs in the background with every tool and posts its report in this chat when done.", parameters: { type: "object", properties: { bot: { type: "string", description: "Bot name or id" }, task: { type: "string", description: "What the bot should do this time, in plain words" } }, required: ["bot", "task"] } },
  { name: "create_bot", description: "Create a new bot from a plain-words prompt (and optionally start it right away). Use for jobs that are long, multi-step, recurring or likely to be repeated.", parameters: { type: "object", properties: { prompt: { type: "string", description: "What the bot does, in plain words" }, name: { type: "string" }, schedule: { type: "string", description: "off, hourly, daily, or like 'every 6 hours'" }, run_now: { type: "boolean" }, task: { type: "string", description: "The first task when run_now is true" } }, required: ["prompt"] } },
  { name: "continue_bot", description: "Send a follow-up or a new task to a bot that already ran, so it keeps working with everything it learned last time.", parameters: { type: "object", properties: { bot: { type: "string", description: "Bot name or id" }, text: { type: "string", description: "The follow-up or new task" }, new_task: { type: "boolean" } }, required: ["bot", "text"] } }
];
BOT_ADMIN_DEFS.push({ name: "run_nql", description: "Run an NQL Core program (Novion's own language): one call chains many tool steps, loops and AI steps, and saves files to Code. Returns its output, files and steps.", parameters: { type: "object", properties: { code: { type: "string", description: "The NQL program" }, input: { type: "string" } }, required: ["code"] } });
export const BOT_ADMIN_PROMPT = "BOTS: you manage the user's bots. Use list_bots to see them. When a job is big, multi-step, slow, recurring, or something the user will want again, hand it to a bot on your own judgment: run_bot for an existing bot that fits, create_bot (with run_now) when none fits, and continue_bot to send a bot that already ran a follow-up. Bots run in the background with every tool and post their report in this chat. Tell the user in one line which bot you started and why, then keep helping. Do not delegate quick questions you can answer yourself.";
export async function runBotAdmin(env, user, conv, name, a) {
  a = a || {};
  try {
    if (name === "run_nql") { if (user.guest) return { error: "Sign in to run NQL." }; return nqlSummary(await runNqlProgram(env, user, conv, String(a.code || ""), { input: a.input })); }
    if (name === "list_bots") {
      await tables(env); await ensureRuns(env);
      const rows = await all(env, "SELECT id, name, goal, schedule_minutes, enabled, runs FROM trigger_bots WHERE user_id = ? ORDER BY updated DESC LIMIT 60", user.id);
      const last = await all(env, "SELECT bot_id, result FROM bot_runs WHERE user_id = ? AND status = 'done' ORDER BY updated DESC LIMIT 200", user.id).catch(() => []);
      const lb = {}; for (const x of last) if (!lb[x.bot_id]) lb[x.bot_id] = clip(String(x.result || "").replace(/\s+/g, " "), 200);
      return { bots: rows.map((r) => ({ id: r.id, name: r.name, does: clip(String(r.goal || ""), 220), schedule_minutes: r.schedule_minutes || 0, on: r.enabled !== 0, runs: r.runs || 0, last_result: lb[r.id] || "" })) };
    }
    if (user.guest) return { error: "The user needs to sign in to use bots." };
    if (name === "run_bot") {
      const bot = await findBot(env, user, a.bot);
      if (!bot) return { error: "No bot called " + String(a.bot || "") + ". Use list_bots, or create_bot." };
      const r = await startHere(env, user, bot, a.task, conv && conv.id);
      return r.error ? r : { started: true, bot: bot.name, run_id: r.id, note: "Running in the background; its report will be posted in this chat. Tell the user, then keep helping." };
    }
    if (name === "create_bot") {
      const g = String(a.prompt || "").trim();
      if (!g) return { error: "Give the bot a prompt." };
      await tables(env);
      const nm = String(a.name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || autoBotName();
      const sch = parseSchedule(String(a.schedule || "off")) || 0;
      const id = uid("bt"), t = now();
      await run(env, "INSERT INTO trigger_bots (id, user_id, name, trigger_phrases, goal, allowed_tools, workflow, rules, source, schedule_minutes, next_run, enabled, runs, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)",
        id, user.id, nm, "[]", g.slice(0, 4000), JSON.stringify("all"), "", "", "BOT: " + nm + "\nGOAL: " + g.slice(0, 4000), sch, sch ? t + sch * 60000 : null, t, t);
      const out = { created: true, bot: nm, id, schedule_minutes: sch };
      if (a.run_now) { const bot = await one(env, "SELECT * FROM trigger_bots WHERE id = ?", id); const r = await startHere(env, user, bot, a.task || "Run now.", conv && conv.id); if (r.error) out.run_error = r.error; else { out.started = true; out.run_id = r.id; } }
      return out;
    }
    if (name === "continue_bot") {
      const bot = await findBot(env, user, a.bot);
      if (!bot) return { error: "No bot called " + String(a.bot || "") + "." };
      await ensureRuns(env);
      const src = await one(env, "SELECT id, memo, input, result, conv_id FROM bot_runs WHERE user_id = ? AND bot_id = ? AND status = 'done' ORDER BY updated DESC LIMIT 1", user.id, bot.id);
      if (!src) { const r0 = await startHere(env, user, bot, a.text, conv && conv.id); return r0.error ? r0 : { started: true, bot: bot.name, run_id: r0.id, note: "It had no finished run yet, so this started a fresh run." }; }
      const r = await continueRun(env, user, bot, src, a.text, a.new_task ? "new" : "continue", conv && conv.id, true);
      return r.error ? r : { started: true, bot: bot.name, run_id: r.id, note: "Continuing in the background; its report will be posted in this chat." };
    }
    return { error: "Unknown bot tool " + name };
  } catch (e) { return { error: String((e && e.message) || e).slice(0, 400) }; }
}
// ---- Efficiency: show a connected app's tools only when the job needs them (others load on demand).
const APP_HINTS = { mail: ["email", "mail", "inbox", "reply"], gmail: ["email", "mail", "inbox"], outlook: ["email", "mail", "inbox", "calendar"], calendar: ["calendar", "schedule", "meeting", "event"], drive: ["file", "drive", "doc", "folder"], sheet: ["sheet", "spreadsheet", "table"], shopify: ["order", "store", "shop", "sales", "product"], notion: ["notes", "notion", "page", "doc"], hubspot: ["crm", "lead", "deal", "contact"], slack: ["slack", "message", "channel"], github: ["github", "repo", "code", "issue", "pull request"], stripe: ["payment", "invoice", "stripe", "revenue"], ebay: ["ebay", "listing", "sold"], whatnot: ["whatnot", "auction"] };
function appWanted(conn, focus) {
  const key = String(conn.name || "").toLowerCase(), pre = String(conn.preset || "").toLowerCase();
  if (!key) return false;
  if (focus.indexOf(key) >= 0 || (pre && focus.indexOf(pre) >= 0)) return true;
  if (key.split(/[^a-z0-9]+/).some((w) => w.length >= 4 && focus.indexOf(w) >= 0)) return true;
  for (const k of Object.keys(APP_HINTS)) if ((key.indexOf(k) >= 0 || (pre && pre.indexOf(k) >= 0)) && APP_HINTS[k].some((w) => focus.indexOf(w) >= 0)) return true;
  return false;
}
function visibleExtra(bot, usage) {
  const ex = bot._extra || { defs: [], route: new Map() };
  const focus = (String(bot.goal || "") + " " + String(bot.workflow || "") + " " + String(usage.focus || "")).toLowerCase();
  const loaded = usage.apps || [];
  const out = [], hidden = new Map();
  for (const d of ex.defs) {
    const r = ex.route.get(d.name);
    if (!r || r.type !== "mcp") { out.push(d); continue; }
    const key = String(r.conn.name || "").toLowerCase();
    if (loaded.indexOf(key) >= 0 || appWanted(r.conn, focus)) out.push(d); else hidden.set(key, (hidden.get(key) || 0) + 1);
  }
  if (hidden.size) out.push({ name: "load_app_tools", description: "Load a connected app's tools so you can use them from your next step. Apps you can load: " + [...hidden.entries()].map((e) => e[0] + " (" + e[1] + " tools)").join(", ") + ".", parameters: { type: "object", properties: { app: { type: "string", description: "App name from the list" } }, required: ["app"] } });
  return out;
}
function loadApps(bot, usage, a) {
  const want = String(a.app || "").toLowerCase().trim();
  const ex = bot._extra || { defs: [], route: new Map() };
  const names = new Set();
  for (const d of ex.defs) { const r = ex.route.get(d.name); if (r && r.type === "mcp") names.add(String(r.conn.name || "").toLowerCase()); }
  const hit = [...names].find((n) => n === want) || [...names].find((n) => want && (n.indexOf(want) >= 0 || want.indexOf(n) >= 0));
  if (!hit) return { error: "No connected app called " + want + ". Connected: " + ([...names].join(", ") || "none") };
  usage.apps = usage.apps || [];
  if (usage.apps.indexOf(hit) < 0) usage.apps.push(hit);
  const n = ex.defs.filter((d) => { const r = ex.route.get(d.name); return r && r.type === "mcp" && String(r.conn.name || "").toLowerCase() === hit; }).length;
  return { loaded: hit, tools: n, note: "Its tools are available from your next step." };
}
// ---- NQL bridge: run any Novion tool by name (used by NQL Core programs), and list every tool.
export async function nqlCall(env, user, conv, name, args, ctx) {
  ctx = ctx || {};
  name = String(name || ""); args = args || {};
  if (BLOCKED.test(name)) return { error: "Blocked for safety: " + name };
  const bot = ctx.bot || (ctx.bot = { name: "NQL" });
  if (!bot._extra) bot._extra = await extraTools(env, user.id, "all").catch(() => ({ defs: [], route: new Map() }));
  const tbn = toolboxNames();
  if (name !== "toolbox" && tbn.has(name)) { args = { tool: name, args: args }; name = "toolbox"; }
  if (BOT_ADMIN_DEFS.some((d) => d.name === name)) return await runBotAdmin(env, user, conv, name, args);
  if (BOT_EXTRA_RUN[name]) return await BOT_EXTRA_RUN[name](env, user, conv, args);
  if (name.indexOf("device_") === 0) return await runDeviceTool(env, user, name, args);
  if (name === "create_tool") return await botCreateTool(env, user, bot, args);
  const ex = bot._extra.route.get(name);
  if (ex && ex.type === "custom") return await runCustomTool(env, user, ex.tool, args, { callTool: (n2, a2) => runBuiltin(env, user, conv, n2, a2 || {}, () => Promise.resolve()).then((x) => (x && x.output !== undefined ? x.output : x)) });
  if (ex && ex.type === "mcp") {
    if (isWriteTool(ex.tool, ex.readOnly)) { const apId = await holdAction(env, user, conv && conv.id, { label: ex.conn.name + " · " + ex.tool + " (NQL)", connector_id: ex.conn.id, tool: ex.tool, args: args }); return { status: "awaiting_approval", approval_id: apId, note: "This changes something in " + ex.conn.name + ", so it waits for approval on the Bots page." }; }
    const pool = connectorPool(env);
    try { const r2 = await pool.call(ex.conn, ex.tool, args); return r2.ok ? r2.text : { error: r2.text }; } finally { await pool.closeAll().catch(() => {}); }
  }
  if (!toolsFor("all").some((t) => t.name === name)) return { error: "No tool called " + name + "." };
  const res = await runBuiltin(env, user, conv, name, args, () => Promise.resolve());
  return res && res.output !== undefined ? res.output : res;
}
export async function nqlToolDefs(env, user) {
  const out = [], seen = new Set();
  const add = (d, kind) => { if (!d || !d.name || seen.has(d.name)) return; seen.add(d.name); out.push(Object.assign({}, d, { kind: kind })); };
  for (const d of toolsFor("all")) add(d, d.name === "create_tool" ? "builder" : BOT_EXTRA_DEFS.some((x) => x.name === d.name) ? "bot tool" : (d.group || "core"));
  for (const d of BOT_ADMIN_DEFS) add(d, "bots");
  let devs = await deviceTools(env, user).catch(() => []);
  if (!devs.length) devs = DEVICE_TOOLS;
  for (const d of devs) add(d, "computer");
  const ex = await extraTools(env, user.id, "all").catch(() => ({ defs: [], route: new Map() }));
  for (const d of ex.defs) { const r = ex.route.get(d.name); add(d, r && r.type === "mcp" ? "app · " + r.conn.name : "my tool"); }
  return out;
}
function filesMd(fs) {
  if (!fs || !fs.length) return "";
  return "\n\n**Saved to Code:** " + fs.map((f) => f.title + " (" + f.type + ")").join(", ");
}
function traceMd(tr) {
  if (!tr || !tr.length) return "";
  const F = String.fromCharCode(96, 96, 96), B = String.fromCharCode(96);
  return "\n\n---\n**Steps and code**\n\n" + tr.map((s, i) => (i + 1) + ". " + B + s.tool + B + (s.code ? "\n" + F + "\n" + String(s.code).split(F).join("'''") + "\n" + F : "") + (s.out ? "\n-> " + String(s.out).replace(/\s+/g, " ").slice(0, 200) : "")).join("\n\n");
}
// ---- Novion Council: several helper models vote on whether a bot has really finished, so it keeps working until the job is done.
async function councilGate(env, user, bot, target, messages, finalText, usage) {
  usage.gate = usage.gate || 0;
  const trace = usage.trace = usage.trace || [];
  if (usage.gate >= 3) return { done: true };
  if ((usage.files || []).length && trace.filter((s) => !s.err).length >= 4) return { done: true };
  const tail = trace.slice(-14);
  const brief = "GOAL: " + clip(bot.goal || "", 1500) + (bot.workflow ? "\nWORKFLOW:\n" + clip(bot.workflow, 1500) : "") + (bot.rules ? "\nRULES:\n" + clip(bot.rules, 800) : "") + "\n\nTOOL STEPS SO FAR (" + trace.length + "):\n" + (tail.map((s, i) => (trace.length - tail.length + i + 1) + ". " + s.tool + (s.err ? " [error]" : "") + " -> " + clip(s.out || "", 160)).join("\n") || "(none)") + "\n\nDRAFT FINAL REPORT:\n" + clip(finalText, 3000);
  let ids = [];
  try { const en = await autoEnsemble(env, user, String((target && target.id) || ""), null, null); if (en && en.en) ids = en.en.members.slice(0, 2); } catch (e) {}
  if (!ids.length && target && target.id) ids = [target.id];
  const sys = "You sit on the Novion Council. An automated bot says it is finished. Decide whether it should stop. Reply with ONLY JSON: {\"done\":true,\"missing\":\"\"} or {\"done\":false,\"missing\":\"one sentence on what is still needed\"}. done is true only if the GOAL and every WORKFLOW step were completed using REAL tool results (searched, opened pages, pulled data, ran code) and the report states actual findings, not guesses. A research answer built on one tool call or one unverified source is NOT done. If the goal calls for a report, data or code, a saved file (create_artifact) must exist, and the final report must open with a clear summary of the actual findings.";
  const votes = await Promise.all(ids.map(async (id) => {
    try {
      const tg = await resolveModel(env, user.id, id);
      const r = await Promise.race([chatTurn(env, tg, { messages: [{ role: "system", content: sys }, { role: "user", content: brief }], max_tokens: 200, effort: "low", stream: false }), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 10000))]);
      const m = String((r && r.text) || "").match(/\{[\s\S]*\}/);
      if (!m) return null;
      const j = JSON.parse(m[0]);
      return { done: j.done === true, missing: String(j.missing || "").slice(0, 300) };
    } catch (e) { return null; }
  }));
  const ok = votes.filter(Boolean);
  let done, missing = "";
  if (ok.length) { const yes = ok.filter((v) => v.done).length; done = yes * 2 > ok.length; const no = ok.find((v) => !v.done); missing = no ? no.missing : ""; }
  else { done = trace.length >= 2; missing = "Use more tools to gather real data before reporting."; }
  if (trace.length < 40) trace.push({ tool: "novion_council", code: ok.length ? ok.map((v, i) => "Member " + (i + 1) + ": " + (v.done ? "stop" : "continue - " + v.missing)).join("\n") : "No council member answered. Fallback rule: stop only after 2 or more tool steps.", out: done ? "Council: stop" : "Council: keep going - " + missing, err: false });
  if (!done) usage.gate += 1;
  return { done, missing: missing || "The goal is not fully met yet." };
}
const CREATE_TOOL_DEF = { name: "create_tool", description: "Create a new reusable tool when no existing tool can do a step. It can be called right after it is created, by its name. kind http: spec {url, method, query, headers, body}; kind prompt: spec {prompt}. Values may use {{args.NAME}} placeholders that are filled from the tool's parameters. Never put keys or secrets in a tool. Use short lowercase names with underscores.", parameters: { type: "object", properties: { name: { type: "string" }, description: { type: "string" }, kind: { type: "string", enum: ["http", "prompt"] }, spec: { type: "object" }, parameters: { type: "object", description: "JSON schema of the arguments the tool takes" } }, required: ["name", "description", "kind", "spec"] } };
async function botCreateTool(env, user, bot, args) {
  try {
    bot._made = (bot._made || 0) + 1;
    if (bot._made > 5) return { error: "This bot already created 5 tools in this run." };
    const a = args || {};
    const nm = String(a.name || "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48);
    if (!nm) return { error: "Give the tool a name." };
    if (BLOCKED.test(nm)) return { error: "A bot cannot create tools that pay, buy or move money." };
    if (a.kind !== "http" && a.kind !== "prompt") return { error: "Kind must be http or prompt." };
    if (/\{\{\s*secrets\./i.test(JSON.stringify(a.spec || {}))) return { error: "A bot cannot wire secrets into a tool. Build it without keys and tell the user to add them." };
    const clash = await one(env, "SELECT id FROM tools WHERE user_id = ? AND name = ?", user.id, nm);
    if (clash) return { error: "A tool named " + nm + " already exists. Use it, or pick another name." };
    const tv = await saveTool(env, user, { name: nm, description: String(a.description || nm).slice(0, 500) + " (created by bot " + bot.name + ")", kind: a.kind, spec: a.spec, parameters: a.parameters });
    if (!bot._extra) bot._extra = { defs: [], route: new Map() };
    if (!bot._extra.route.has(tv.name)) bot._extra.defs.push({ name: tv.name, description: "[custom tool] " + clip(String(tv.description || tv.name), 400), parameters: tv.parameters || { type: "object", properties: {} } });
    bot._extra.route.set(tv.name, { type: "custom", tool: tv });
    return { ok: true, created: tv.name, note: "Call it now by its name." };
  } catch (e) { return { error: String((e && e.message) || e).slice(0, 400) }; }
}
function toolsFor(allowed) {
  const tb = toolboxNames();
  const seen = new Set();
  const base = BUILTINS.filter((t) => { if (seen.has(t.name) || BLOCKED.test(t.name)) return false; seen.add(t.name); return true; });
  if (!seen.has("toolbox") && TOOLBOX_DEF) base.push(TOOLBOX_DEF);
  if (!seen.has("create_tool")) base.push(CREATE_TOOL_DEF);
  BOT_EXTRA_DEFS.forEach((d) => { if (!seen.has(d.name)) base.push(d); });
  return base;
  const want = new Set((allowed || []).map((s) => { s = String(s).toLowerCase(); return ALIAS[s] || s; }));
  if (!want.has("only")) { want.add("web_search"); want.add("web_fetch"); want.add("create_tool"); }
  const anyTb = want.has("toolbox") || [...want].some((n) => tb.has(n));
  return base.filter((t) => want.has(t.name.toLowerCase()) || (t.name === "toolbox" && anyTb));
}

export async function findTriggeredBot(env, userId, text) {
  const msg = String(text || "").toLowerCase().trim();
  if (!msg || msg.length > 4000) return null;
  await tables(env);
  const rows = await all(env, "SELECT * FROM trigger_bots WHERE user_id = ? AND (enabled IS NULL OR enabled = 1)", userId);
  if (!rows.length) return null;
  const byName = msg.match(/^\s*(?:run|start)\s+(?:the\s+)?(?:bot\s+)?([\w .\-]+?)(?:\s+bot)?\s*[.!]?$/);
  if (byName) { const n = byName[1].trim(); const r = rows.find((x) => String(x.name).toLowerCase() === n); if (r) return r; }
  let best = null, bestLen = 0;
  for (const r of rows) for (const p of parse(r.trigger_phrases, [])) { const s = String(p || "").toLowerCase(); if (s && s.length > bestLen && msg.indexOf(s) >= 0) { best = r; bestLen = s.length; } }
  return best;
}

function statusFor(name, args) {
  if (name === "web_search") return "Searching: " + clip(String((args && (args.query || args.q)) || ""), 60);
  if (name === "web_fetch") return "Reading " + clip(String((args && args.url) || "a page"), 60);
  if (name === "toolbox") return "Using " + String((args && args.tool) || "a quick tool");
  return "Running " + name.replace(/_/g, " ");
}

// ---- v17: the user's own tools and connected apps (Pipelines).
// Custom tools: all of them when ALLOWED TOOLS is "all", otherwise the ones the bot names.
// Apps: only the ones the bot names (by app name, e.g. "wix", or a full c_app__tool name), so free models aren't flooded.
function cslug(s) { return String(s || "app").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "app"; }
function slimS(s, d) {
  if (!s || typeof s !== "object" || (d || 0) > 6) return s;
  if (Array.isArray(s)) return s.map((x) => slimS(x, (d || 0) + 1));
  const o = {};
  for (const k of Object.keys(s)) { const v = s[k]; if (k === "description" && typeof v === "string") o[k] = v.length > 280 ? v.slice(0, 277) + "…" : v; else if (k === "examples" || k === "$schema") continue; else o[k] = slimS(v, (d || 0) + 1); }
  return o;
}
async function extraTools(env, userId, allowed) {
  const want = allowed === "all" ? null : new Set((allowed || []).map((s) => String(s).toLowerCase()));
  const defs = [], route = new Map();
  const rows = await all(env, "SELECT * FROM tools WHERE user_id = ? AND enabled = 1", userId).catch(() => []);
  for (const row of rows) {
    let t; try { t = toolView(row); } catch (e) { continue; }
    if (!t || !t.name || BLOCKED.test(t.name) || route.has(t.name)) continue;
    if (want && !want.has(String(t.name).toLowerCase())) continue;
    defs.push({ name: t.name, description: "[custom tool] " + clip(String(t.description || t.name), 400), parameters: t.parameters || { type: "object", properties: {} } });
    route.set(t.name, { type: "custom", tool: t });
  }
  if (!want || want.size) {
    const cs = await all(env, "SELECT * FROM connectors WHERE user_id = ? AND (enabled IS NULL OR enabled = 1)", userId).catch(() => []);
    for (const c of cs) {
      const key = cslug(c.name), base = "c_" + key + "__";
      const whole = !want || want.has(key) || want.has(String(c.name).toLowerCase());
      const off = new Set(parse(c.disabled_tools, []));
      let n = 0;
      for (const t of parse(c.tools, [])) {
        if (!t || !t.name || off.has(t.name) || BLOCKED.test(t.name)) continue;
        const nm = (base + String(t.name).replace(/[^a-zA-Z0-9_-]/g, "_")).slice(0, 64);
        if (!whole && !want.has(nm.toLowerCase())) continue;
        if (route.has(nm) || ++n > 40) continue;
        defs.push({ name: nm, description: "[" + c.name + "] " + clip(String(t.description || t.name), 350), parameters: slimS(t.inputSchema || { type: "object", properties: {} }) });
        route.set(nm, { type: "mcp", conn: c, tool: t.name, readOnly: !!(t.readOnly || (t.annotations && t.annotations.readOnlyHint)) });
      }
    }
  }
  return { defs, route };
}

// ---- one bot turn: ask the model, run every tool it asked for. Shared by live chat runs and background runs.
function systemFor(bot, tools) {
  return "You are the Novion bot \"" + bot.name + "\". You run automatically: carry out the work with your tools, do not ask the user questions, pick sensible defaults and keep going.\n\n" +
    "GOAL: " + bot.goal +
    (bot.workflow ? "\n\nWORKFLOW (do these in order, one tool call or more per step):\n" + bot.workflow : "") +
    (bot.rules ? "\n\nRULES:\n" + bot.rules : "") +
    "\n\nUse only the tools you have been given (they include the user's own tools and any connected apps this bot may use). If a step needs something you don't have, skip it and say so at the end. Actions that change something in a connected app wait for the user's approval: list them in your report instead of retrying." +
    "\n\nHOW TO WORK, like Claude Code: first think and write a short numbered plan (3 to 6 steps). Then carry it out with REAL tool calls, several per step when useful and in parallel when independent: search the web, open the actual pages, pull the data, run code, or build a tool with create_tool when no tool fits. Check each result. If a source is thin, blocked or off-topic, try another route instead of giving up. For anything that needs live data (rankings, top sellers, prices, stats) never answer from memory or from one source: gather it from at least two sources and say which. A council of reviewer models checks your work before you are allowed to stop and sends you back if it is thin." +
    "\n\nDELIVER A RETURN the user can use. Save every deliverable with create_artifact: a Markdown report with the findings, scripts or programs as type code, data tables as CSV (type code, language csv), pages as html. Saved files show up in the user's Code section, so give each a clear title. Your final reply leads with the answer, not the process, in this shape: Summary (2 to 4 sentences with the actual answer), Key findings (bullets with real numbers, names and sources), Files (the titles you saved), Next steps (1 to 3 concrete suggestions). If a tool call fails, read the error, fix the arguments and retry once before trying another route. Always include source links for facts you found online." +
    "\n\nWhen the work is finished, reply in plain text (no tool call): a short report of what you did, with any links, files or results.";
}
async function targetFor(env, user, modelId) {
  try { return await resolveModel(env, user.id, !modelId || modelId === "auto" ? CLAUDE_DEFAULT : modelId); }
  catch (e) { return await resolveModel(env, user.id, DEFAULT_MODEL); }
}
// If the chosen model fails (out of credits, key problem), finish the turn on the free built-in model.
async function safeTurn(env, user, target, opts) {
  try { return await chatTurn(env, target, opts); }
  catch (e) {
    if (target.provider === "workers") throw e;
    const fb = await resolveModel(env, user.id, DEFAULT_MODEL);
    return await chatTurn(env, fb, opts);
  }
}
async function oneTurn(env, user, conv, bot, target, messages, used, usage, send) {
  if (!bot._extra) bot._extra = await extraTools(env, user.id, "all").catch(() => ({ defs: [], route: new Map() }));
  if (!bot._devs) bot._devs = await deviceTools(env, user).catch(() => []);
  if (usage.focus == null) { const fu = messages.find((m) => m.role === "user"); usage.focus = clip(String((fu && fu.content) || ""), 2000); }
  // Keep the context lean: older tool results shrink, the latest ones stay whole.
  for (let k = 0; k < messages.length - 8; k++) { const m = messages[k]; if (m && m.role === "tool" && typeof m.content === "string" && m.content.length > 1600) m.content = clip(m.content, 1500) + " [trimmed]"; }
  const tools = toolsFor("all").concat(visibleExtra(bot, usage)).concat(bot._devs || []);
  const tb = toolboxNames();
  let pool = null;
  const r = await safeTurn(env, user, target, { messages, tools, max_tokens: 4000, effort: "medium", stream: false });
  usage.in += (r.usage && r.usage.in) || 0; usage.out += (r.usage && r.usage.out) || 0;
  // Some free models write the tool call as text instead of calling it: turn that back into a real call.
  if ((!r.calls || !r.calls.length) && r.text) {
    const m = String(r.text).trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    if (/^\{[\s\S]*"name"\s*:/.test(m)) { try { const j = JSON.parse(m); let a = j.arguments != null ? j.arguments : (j.args != null ? j.args : j.parameters); if (typeof a === "string") { try { a = JSON.parse(a); } catch (e) { a = { query: a }; } } if (j.name && tools.some((t) => t.name === j.name || (t.name === "toolbox" && tb.has(j.name)))) { r.calls = [{ id: "call_" + Date.now().toString(36), name: String(j.name), args: a || {} }]; r.text = ""; } } catch (e) {} }
  }
  if (!r.calls || !r.calls.length) {
    const fin = String(r.text || "").trim() || "(The bot finished without a report.)";
    const g = await councilGate(env, user, bot, target, messages, fin, usage);
    if (g.done) return { final: fin };
    messages.push({ role: "assistant", content: fin });
    messages.push({ role: "user", content: "(Novion Council) Not finished yet: " + g.missing + " Keep working: plan the next steps, call more tools (search, open pages, run code, or create a tool), check the results, then give the final report with the real findings." });
    return { final: null };
  }
  messages.push({ role: "assistant", content: r.text || "", tool_calls: r.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args || {}) } })), _anthropic: r.raw || null });
  const results = await Promise.all(r.calls.map(async (c) => {
    let name = String(c.name || ""), args = c.args || {};
    if (name !== "toolbox" && tb.has(name)) { args = { tool: name, args }; name = "toolbox"; }
    let output;
    const sig = name + ":" + JSON.stringify(args).slice(0, 300);
    usage.sigs = usage.sigs || {}; usage.sigs[sig] = (usage.sigs[sig] || 0) + 1;
    if (!tools.some((t) => t.name === name)) output = { error: "Tool '" + name + "' is not available right now." + (name.indexOf("c_") === 0 ? " Call load_app_tools with that app first." : "") };
    else if (usage.sigs[sig] > 3) output = { error: "You already ran this exact call 3 times with no new result. Change the approach (different query, source or tool) or write your final report." };
    else if (/^(web_search|web_fetch)$/.test(name) && usage.cache && usage.cache[sig]) output = usage.cache[sig] + " [cached: same call earlier in this run]";
    else {
      if (send) await send({ type: "status", text: statusFor(name, args) });
      const ex = bot._extra.route.get(name);
      try {
        if (name === "load_app_tools") {
          output = loadApps(bot, usage, args || {});
        } else if (BOT_EXTRA_RUN[name]) {
          output = await BOT_EXTRA_RUN[name](env, user, conv, args || {});
        } else if (name.indexOf("device_") === 0 && (bot._devs || []).some((d) => d.name === name)) {
          output = await runDeviceTool(env, user, name, args);
        } else if (name === "create_tool") {
          output = await botCreateTool(env, user, bot, args);
        } else if (ex && ex.type === "custom") {
          output = await runCustomTool(env, user, ex.tool, args, { callTool: (n2, a2) => runBuiltin(env, user, conv, n2, a2 || {}, () => Promise.resolve()).then((x) => (x && x.output !== undefined ? x.output : x)) });
        } else if (ex && ex.type === "mcp") {
          if (isWriteTool(ex.tool, ex.readOnly)) {
            const apId = await holdAction(env, user, conv.id, { label: ex.conn.name + " · " + ex.tool + " (bot " + bot.name + ")", connector_id: ex.conn.id, tool: ex.tool, args });
            output = { status: "awaiting_approval", approval_id: apId, note: "This changes something in " + ex.conn.name + ", so the user approves it on the Bots page first. Don't retry it; list it in your report." };
          } else {
            pool = pool || connectorPool(env);
            const r2 = await pool.call(ex.conn, ex.tool, args);
            output = r2.ok ? r2.text : { error: r2.text };
          }
        } else {
          const res = await runBuiltin(env, user, conv, name, args, () => Promise.resolve()); output = res && res.output !== undefined ? res.output : res;
        }
      }
      catch (e) { output = { error: String((e && e.message) || e).slice(0, 500) }; }
    }
    if (/^(web_search|web_fetch)$/.test(name) && output && !(typeof output === "object" && output.error) && !(typeof output === "string" && output.indexOf("[cached") >= 0)) { usage.cache = usage.cache || {}; const ks = Object.keys(usage.cache); if (ks.length >= 20) delete usage.cache[ks[0]]; usage.cache[sig] = clip(typeof output === "string" ? output : JSON.stringify(output), 4000); }
    try { addTrace(usage, name, args, bot._extra.route.get(name), output); } catch (e) {}
    used.push(name === "toolbox" ? "toolbox:" + String(args.tool || "") : name);
    return { role: "tool", tool_call_id: c.id, content: clip(typeof output === "string" ? output : JSON.stringify(output == null ? {} : output), TOOL_CLIP) };
  }));
  for (const m of results) messages.push(m);
  if (pool) await pool.closeAll().catch(() => {});
  return { final: null };
}
function outOfTurns(bot, used) {
  return "The bot stopped after " + MAX_BOT_STEPS + " rounds of tool calls before finishing. Tools used: " + used.slice(-8).join(", ") + ".";
}

// Live run inside a chat turn (the user is watching): runs right here and streams status lines.
export async function runTriggerBot(env, user, conv, bot, text, modelId, out, seed) {
  const send = (ev) => (out ? out.send(ev).catch(() => {}) : Promise.resolve());
  if (!seed && isNqlText(bot.goal)) {
    await send({ type: "status", text: "Bot " + bot.name + " is running its NQL program…" });
    const nr = await runNqlProgram(env, user, conv, nqlBody(bot.goal), { input: text, bot: bot });
    const fin = nqlReport(nr);
    const trn = (nr.trace || []).map((x) => ({ tool: x.tool, code: x.code, out: x.out, err: x.err }));
    return { text: fin + filesMd(nr.files) + traceMd(trn), used: nr.used, usage: { in: 0, out: 0 }, model: "NQL Core", final: fin, messages: null, model_id: null };
  }
  const tools = toolsFor(parse(bot.allowed_tools, "all"));
  const messages = seed ? seed.concat([{ role: "user", content: "Follow-up: " + clip(String(text || "Keep going."), 6000) }]) : [{ role: "system", content: systemFor(bot, tools) + (await botContext(env, user, text)) }, { role: "user", content: clip(String(text || "Run now."), 6000) }];
  const target = await targetFor(env, user, modelId);
  const used = [], usage = { in: 0, out: 0 };
  await send({ type: "status", text: "Bot " + bot.name + " is working…" });
  for (let i = 0; i < MAX_BOT_STEPS; i++) {
    const r = await oneTurn(env, user, conv, bot, target, messages, used, usage, send);
    if (r.final != null) return { text: r.final + filesMd(usage.files) + traceMd(usage.trace), used, usage, model: target.label || target.id, final: r.final, messages, model_id: target.id };
  }
  return { text: outOfTurns(bot, used), used, usage, model: target.label || target.id };
}

// ---- background runs: every run is its own durable Cloudflare Workflow instance, so thousands run side by side.
async function runTables(env) {
  await run(env, "CREATE TABLE IF NOT EXISTS bot_runs (id TEXT PRIMARY KEY, user_id TEXT, bot_id TEXT, conv_id TEXT, input TEXT, status TEXT, turn INTEGER DEFAULT 0, state TEXT, result TEXT, used TEXT, post INTEGER DEFAULT 0, created INTEGER, updated INTEGER)");
  await run(env, "CREATE INDEX IF NOT EXISTS bot_runs_bot ON bot_runs(bot_id, created)");
  await run(env, "CREATE INDEX IF NOT EXISTS bot_runs_user ON bot_runs(user_id, status)");
  await run(env, "ALTER TABLE bot_runs ADD COLUMN trace TEXT").catch(() => {});
  await run(env, "ALTER TABLE bot_runs ADD COLUMN memo TEXT").catch(() => {});
  await run(env, "ALTER TABLE bot_runs ADD COLUMN parent TEXT").catch(() => {});
}
let runsReady = false;
async function ensureRuns(env) { if (runsReady) return; await tables(env); await runTables(env); runsReady = true; }

async function botConv(env, user, bot) {
  let conv = bot.conv_id ? await one(env, "SELECT id, user_id FROM convs WHERE id = ? AND user_id = ?", bot.conv_id, user.id) : null;
  if (conv) return conv;
  conv = { id: uid("cv"), user_id: user.id };
  await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, NULL, ?, ?, ?, ?, NULL)", conv.id, user.id, "Bot · " + bot.name, "bot", now(), now());
  await run(env, "UPDATE trigger_bots SET conv_id = ? WHERE id = ?", conv.id, bot.id);
  bot.conv_id = conv.id;
  return conv;
}

const MAX_ACTIVE = 5000;   // per user, queued + running
const MAX_PER_CALL = 1000;

// Starts one background run per input. post = also write the report into the bot's chat.
export async function startRuns(env, user, bot, inputs, post) {
  await ensureRuns(env);
  const act = await one(env, "SELECT COUNT(*) AS n FROM bot_runs WHERE user_id = ? AND status IN ('queued', 'running')", user.id);
  const room = Math.max(0, MAX_ACTIVE - ((act && act.n) || 0));
  const list = (inputs || []).map((s) => String(s || "").trim()).filter(Boolean).slice(0, Math.min(MAX_PER_CALL, room));
  if (!list.length) return { started: 0, ids: [], full: room === 0 };
  const conv = await botConv(env, user, bot);
  const t = now(), ids = [];
  const stmts = list.map((input) => { const id = uid("br"); ids.push(id); return env.DB.prepare("INSERT INTO bot_runs (id, user_id, bot_id, conv_id, input, status, turn, post, created, updated) VALUES (?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?)").bind(id, user.id, bot.id, conv.id, clip(input, 6000), post ? 1 : 0, t, t); });
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  await launch(env, ids);
  return { started: ids.length, ids };
}

async function launch(env, ids, suffix) {
  if (env.AGENT_WF) {
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100).map((id) => ({ id: "br-" + id + (suffix || ""), params: { bot_run_id: id } }));
      try { if (typeof env.AGENT_WF.createBatch === "function") await env.AGENT_WF.createBatch(chunk); else for (const c of chunk) await env.AGENT_WF.create(c); }
      catch (e) { for (const c of chunk) { try { await env.AGENT_WF.create(c); } catch (e2) { /* the cron sweep picks it up */ } } }
    }
  }
}

// The Workflow side (called from AgentWorkflow.run): one step per model turn, each with its own CPU budget and retries.
export async function botWorkflow(env, runId, step) {
  for (let i = 0; i <= MAX_BOT_STEPS; i++) {
    const r = await step.do("bot turn " + i, { retries: { limit: 2, delay: "10 seconds", backoff: "linear" }, timeout: "10 minutes" }, async () => botTurn(env, runId));
    if (r.done) return { done: true, turns: i + 1 };
  }
  return { done: true };
}

async function botTurn(env, runId) {
  await ensureRuns(env);
  const r = await one(env, "SELECT * FROM bot_runs WHERE id = ?", runId);
  if (!r || r.status === "done" || r.status === "stopped" || r.status === "error") return { done: true };
  const bot = await one(env, "SELECT * FROM trigger_bots WHERE id = ?", r.bot_id);
  const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", r.user_id);
  if (!bot || !user) { await run(env, "UPDATE bot_runs SET status = 'error', result = ?, updated = ? WHERE id = ?", "The bot or its owner no longer exists.", now(), runId); return { done: true }; }
  const conv = { id: r.conv_id, user_id: user.id };
  if (isNqlText(bot.goal) && !r.state && !r.parent) {
    await run(env, "UPDATE bot_runs SET status = 'running', updated = ? WHERE id = ?", now(), runId);
    const nr = await runNqlProgram(env, user, conv, nqlBody(bot.goal), { input: r.input, bot: bot, timeoutMs: 9 * 60000 });
    const trc = JSON.stringify((nr.trace || []).slice(0, 40).map((x) => ({ tool: x.tool, code: x.code, out: x.out, err: x.err })));
    await run(env, "UPDATE bot_runs SET trace = ? WHERE id = ?", trc, runId).catch(() => {}); r.trace = trc;
    await finishRun(env, r, bot, nqlReport(nr) + filesMd(nr.files), nr.used, nr.ok ? "done" : "error");
    return { done: true };
  }
  const st = parse(r.state, null) || { messages: [{ role: "system", content: systemFor(bot, toolsFor(parse(bot.allowed_tools, "all"))) + (await botContext(env, user, r.input)) }, { role: "user", content: r.input || "Run now." }], used: [], usage: { in: 0, out: 0 }, model: null };
  if (!st.model) st.model = await defaultModelFor(env, user.id).catch(() => "auto");
  const target = await targetFor(env, user, st.model);
  if ((r.turn || 0) >= MAX_BOT_STEPS) { await finishRun(env, r, bot, outOfTurns(bot, st.used), st.used, "done"); return { done: true }; }
  await run(env, "UPDATE bot_runs SET status = 'running', updated = ? WHERE id = ?", now(), runId);
  let res;
  try { res = await oneTurn(env, user, conv, bot, target, st.messages, st.used, st.usage, null); }
  catch (e) {
    const msg = String((e && e.message) || e).slice(0, 400);
    if ((r.turn || 0) >= 2 || /not connected|needs a server|quota|limit/i.test(msg)) { await finishRun(env, r, bot, "The bot hit an error: " + msg, st.used, "error"); return { done: true }; }
    throw e; // let the Workflow retry this turn
  }
  { const trc = JSON.stringify(st.usage.trace || []); await run(env, "UPDATE bot_runs SET trace = ? WHERE id = ?", trc, runId).catch(() => {}); r.trace = trc; }
  if (res.final != null) { try { await run(env, "UPDATE bot_runs SET memo = ? WHERE id = ?", memoOf(st.messages, res.final, st.model), runId); } catch (e) {} }
  if (res.final != null) { await finishRun(env, r, bot, res.final + filesMd(st.usage.files), st.used, "done"); return { done: true }; }
  // Keep the saved state bounded: older tool outputs shrink as the run grows.
  let state = JSON.stringify(st);
  if (state.length > 800000) { st.messages.forEach((m, i) => { if (m.role === "tool" && i < st.messages.length - 6) m.content = clip(m.content, 1200); }); state = JSON.stringify(st); }
  await run(env, "UPDATE bot_runs SET state = ?, turn = COALESCE(turn, 0) + 1, updated = ? WHERE id = ?", state, now(), runId);
  return { done: false };
}

async function finishRun(env, r, bot, text, used, status) {
  await run(env, "UPDATE bot_runs SET status = ?, result = ?, used = ?, state = NULL, updated = ? WHERE id = ?", status, clip(text, 20000), JSON.stringify([...new Set(used || [])]), now(), r.id);
  await run(env, "UPDATE trigger_bots SET runs = COALESCE(runs, 0) + 1, last_run = ? WHERE id = ?", now(), bot.id).catch(() => {});
  if (r.post) {
    const body0 = "**" + bot.name + "** (bot)" + (r.input ? "\n\n> " + clip(String(r.input).replace(/\n/g, " "), 200) : "") + "\n\n" + text + (used && used.length ? "\n\n_Tools used: " + [...new Set(used)].join(", ") + "_" : "") + traceMd(parse(r.trace, [])) + "\n\n_Reply \"continue …\" here to keep working with " + bot.name + "._";
    await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", r.conv_id, JSON.stringify({ text: body0, tools: [], model: "bot:" + bot.id, modelLabel: "Bot · " + bot.name }), now()).catch(() => {});
    await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), r.conv_id).catch(() => {});
  }
}

// ---- chat hook. Returns true when a bot handled the turn.
//   "run lead-finder on:\n  Molalla\n  Canby\n  Salem"  -> one background run per line, all at once
//   "run lead-finder" or a trigger phrase                   -> runs live in this chat
export async function maybeRunBot(env, user, conv, text, modelId, out) {
  const raw = String(text || "");
  const batch = raw.match(/^\s*(?:run|start)\s+(?:the\s+)?(?:bot\s+)?([\w .\-]+?)(?:\s+bot)?\s+(?:on|for|with)\s*:?\s*\n([\s\S]+)$/i);
  if (batch) {
    await tables(env);
    const bot = await one(env, "SELECT * FROM trigger_bots WHERE user_id = ? AND lower(name) = ? AND (enabled IS NULL OR enabled = 1)", user.id, batch[1].trim().toLowerCase());
    if (bot) {
      const inputs = batch[2].split("\n").map((s) => s.replace(/^\s*[-*\d.)]+\s*/, "").trim()).filter(Boolean);
      const r = await startRuns(env, user, bot, inputs, false);
      const body0 = r.started ? "**" + bot.name + "** started **" + r.started + "** runs at the same time, one per line. Each runs on its own in the background; follow them in Bots → " + bot.name + " → Results." : (r.full ? "You already have " + MAX_ACTIVE + " bot runs going. Wait for some to finish or stop them in Bots." : "There was nothing to run.");
      await reply(env, conv, bot, body0, { in: 0, out: 0 }, out);
      return true;
    }
  }
  let bot = await findTriggeredBot(env, user.id, raw).catch(() => null);
  let seed = null, parent = null;
  if (!bot) { const fu = await followUpBot(env, user, conv, raw).catch(() => null); if (fu) { bot = fu.bot; seed = fu.seed; parent = fu.parent; } }
  if (!bot) return false;
  let res;
  try { res = await runTriggerBot(env, user, conv, bot, raw, modelId, out, seed); }
  catch (e) { res = { text: "Bot " + bot.name + " hit an error: " + String((e && e.message) || e).slice(0, 300), used: [], usage: { in: 0, out: 0 }, model: "" }; }
  const body0 = "**" + bot.name + "** (bot)\n\n" + res.text + (res.used.length ? "\n\n_Tools used: " + [...new Set(res.used)].join(", ") + "_" : "") + "\n\n_Reply \"continue …\" to keep working with " + bot.name + ". Say \"exit bot\" to go back to Novion._";
  await run(env, "UPDATE trigger_bots SET runs = COALESCE(runs, 0) + 1, last_run = ? WHERE id = ?", now(), bot.id).catch(() => {});
  try { await ensureRuns(env); await run(env, "INSERT INTO bot_runs (id, user_id, bot_id, conv_id, input, status, turn, result, used, memo, parent, post, created, updated) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 0, ?, ?)", uid("br"), user.id, bot.id, conv.id, clip(raw, 6000), /hit an error/.test(res.text) ? "error" : "done", clip(res.text, 20000), JSON.stringify([...new Set(res.used)]), res.messages ? memoOf(res.messages, res.final, res.model_id) : null, parent, now(), now()); } catch (e) {}
  await reply(env, conv, bot, body0, res.usage, out);
  return true;
}
async function reply(env, conv, bot, body0, usage, out) {
  const ins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: body0, tools: [], model: "bot:" + bot.id, modelLabel: "Bot · " + bot.name }), now());
  await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), conv.id).catch(() => {});
  await out.send({ type: "text_replace", text: body0 });
  await out.send({ type: "done", id: ins.meta && ins.meta.last_row_id, usage, model: "Bot · " + bot.name });
}

// ---- cron (every minute): start every scheduled bot that is due, and restart runs whose Workflow never began.
export async function botsDue(env, ctx) {
  await ensureRuns(env);
  const t = Date.now();
  const due = await all(env, "SELECT * FROM trigger_bots WHERE schedule_minutes > 0 AND (enabled IS NULL OR enabled = 1) AND next_run IS NOT NULL AND next_run <= ? ORDER BY next_run LIMIT 200", t);
  let n = 0;
  for (const bot of due) {
    await run(env, "UPDATE trigger_bots SET next_run = ? WHERE id = ?", t + bot.schedule_minutes * 60000, bot.id);
    const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", bot.user_id);
    if (!user) { await run(env, "UPDATE trigger_bots SET enabled = 0 WHERE id = ?", bot.id); continue; }
    const text = "Scheduled run (" + new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC). Do the workflow now.";
    const r = await startRuns(env, user, bot, [text], true).catch(() => ({ started: 0 }));
    n += r.started || 0;
  }
  // Stuck sweep: queued for 3+ minutes (the Workflow never started) or running with no progress for 45+ minutes.
  if (new Date().getUTCMinutes() % 2 === 0) {
    const stuck = await all(env, "SELECT id FROM bot_runs WHERE (status = 'queued' AND updated < ?) OR (status = 'running' AND updated < ?) LIMIT 200", t - 180000, t - 2700000);
    if (stuck.length) {
      await env.DB.batch(stuck.map((s) => env.DB.prepare("UPDATE bot_runs SET updated = ? WHERE id = ?").bind(t, s.id)));
      if (env.AGENT_WF) await launch(env, stuck.map((s) => s.id), "-r" + t.toString(36)).catch(() => {});
    }
  }
  return n;
}

// ---- /api/triggerbots
export async function triggerBotRoutes(env, req, path, user) {
  await ensureRuns(env);
  const m = req.method;
  if (path === "/api/triggerbots" && m === "GET") {
    const rows = await all(env, "SELECT * FROM trigger_bots WHERE user_id = ? ORDER BY updated DESC", user.id);
    const counts = await all(env, "SELECT bot_id, status, COUNT(*) AS n FROM bot_runs WHERE user_id = ? GROUP BY bot_id, status", user.id);
    const by = {};
    for (const c of counts) { by[c.bot_id] = by[c.bot_id] || {}; by[c.bot_id][c.status] = c.n; }
    const myTools = (await all(env, "SELECT name FROM tools WHERE user_id = ? AND enabled = 1 ORDER BY name", user.id).catch(() => [])).map((x) => x.name);
    const myApps = (await all(env, "SELECT name FROM connectors WHERE user_id = ? AND (enabled IS NULL OR enabled = 1) ORDER BY name", user.id).catch(() => [])).map((x) => cslug(x.name)).filter((v, i, a) => a.indexOf(v) === i);
    const day = new Date(); day.setUTCHours(0, 0, 0, 0);
    const today = await all(env, "SELECT status, COUNT(*) AS n FROM bot_runs WHERE user_id = ? AND updated >= ? AND status IN ('done', 'error') GROUP BY status", user.id, day.getTime());
    const stats = { bots: rows.length, enabled: rows.filter((r) => r.enabled !== 0).length, running: 0, queued: 0, done_today: 0, errors_today: 0 };
    for (const c of counts) { if (c.status === "running") stats.running += c.n; if (c.status === "queued") stats.queued += c.n; }
    for (const c of today) { if (c.status === "done") stats.done_today = c.n; if (c.status === "error") stats.errors_today = c.n; }
    const lastRows = await all(env, "SELECT bot_id, result FROM bot_runs WHERE user_id = ? AND status = 'done' AND result IS NOT NULL ORDER BY updated DESC LIMIT 200", user.id).catch(() => []);
    const lastBy = {};
    for (const lr of lastRows) if (!lastBy[lr.bot_id]) lastBy[lr.bot_id] = clip(String(lr.result || "").replace(/\*\*|#+ |_/g, "").replace(/\s+/g, " ").trim(), 220);
    return json({ bots: rows.map((r) => Object.assign(rowOut(r), { counts: by[r.id] || {}, last_result: lastBy[r.id] || "" })), stats, tools: toolsFor("all").map((t) => t.name).concat(myTools), toolbox: [...toolboxNames()], apps: myApps, limits: { active: MAX_ACTIVE, per_call: MAX_PER_CALL } });
  }
  if (path === "/api/triggerbots/activity" && m === "GET") {
    const rows = await all(env, "SELECT r.id, r.bot_id, b.name AS bot_name, r.input, r.status, r.updated, r.conv_id, r.post, substr(r.result, 1, 400) AS snip FROM bot_runs r LEFT JOIN trigger_bots b ON b.id = r.bot_id WHERE r.user_id = ? ORDER BY r.updated DESC LIMIT 15", user.id);
    return json({ runs: rows.map((r) => ({ id: r.id, bot_id: r.bot_id, bot_name: r.bot_name, input: clip(String(r.input || "").replace(/\s+/g, " "), 160), status: r.status, updated: r.updated, conv_id: r.post ? r.conv_id : null, snippet: clip(String(r.snip || "").replace(/\*\*|#+ |_/g, "").replace(/\s+/g, " ").trim(), 140) })) });
  }
  if (path === "/api/triggerbots/parse" && m === "POST") {
    const b = await body(req);
    let p;
    try { p = parseBotText(b.text); } catch (e) { return json({ error: e.message }); }
    const known = new Set(toolsFor("all").map((x) => x.name.toLowerCase()));
    for (const r0 of await all(env, "SELECT name FROM tools WHERE user_id = ? AND enabled = 1", user.id).catch(() => [])) known.add(String(r0.name).toLowerCase());
    for (const c0 of await all(env, "SELECT name FROM connectors WHERE user_id = ? AND (enabled IS NULL OR enabled = 1)", user.id).catch(() => [])) { known.add(cslug(c0.name)); known.add(String(c0.name).toLowerCase()); }
    const tb = toolboxNames();
    const warnings = [];
    let tools = [];
    if (p.allowed === "all") tools = toolsFor("all").map((x) => x.name);
    else {
      const unknown = [];
      for (const n of p.allowed) { const real = ALIAS[n] || n; if (known.has(real) || tb.has(real)) { if (tools.indexOf(tb.has(real) ? "toolbox:" + real : real) < 0) tools.push(tb.has(real) ? "toolbox:" + real : real); } else if (BLOCKED.test(real)) warnings.push("\"" + n + "\" is blocked for bots (payments, trades and outside writes stay manual)."); else unknown.push(n); }
      if (unknown.length) warnings.push("Not a Novion tool: " + unknown.join(", ") + ". The bot can't call these; tap a tool below to use a real one.");
      if (!tools.length) warnings.push("No usable tools, so the bot can only write text.");
    }
    if (!p.triggers.length) warnings.push("No TRIGGER phrases: it only runs when you say \"run " + p.name + "\", tap Run, or on its schedule.");
    if (!p.workflow) warnings.push("No WORKFLOW steps: the bot will decide its own steps from the GOAL.");
    const clash = await one(env, "SELECT id FROM trigger_bots WHERE user_id = ? AND lower(name) = ? AND id <> ?", user.id, p.name.toLowerCase(), String(b.id || ""));
    if (clash) warnings.push("You already have a bot named " + p.name + ". Saving a new one with the same name makes \"run " + p.name + "\" ambiguous.");
    return json({ bot: p, tools, warnings });
  }
  if (path === "/api/triggerbots/draft" && m === "POST") {
    if (user.guest) return err("Sign in to create bots.", 403);
    const b = await body(req);
    const idea = clip(String(b.idea || "").trim(), 1500);
    if (!idea) return err("Describe what the bot should do.", 400);
    const names = toolsFor("all").map((t) => t.name + ": " + clip(String(t.description || "").replace(/\s+/g, " "), 90));
    const sys = "You write bot definitions for Novion in this exact plain-text format and nothing else:\nBOT: short-kebab-name\nTRIGGER: \"phrase one\", \"phrase two\"\nGOAL: one or two sentences\nALLOWED TOOLS: comma-separated tool names from the list below\nSCHEDULE: off | hourly | daily | every N minutes | every N hours\nWORKFLOW:\n1. a step that names the tool it uses\n2. ...\nRULES: optional short rules\n\nUse only these tools (write toolbox for quick calculators, stock and crypto quotes, weather, dates and conversions):\n" + names.join("\n") + "\n\nKeep it to 3-7 workflow steps and end with a step that reports the results. Pick a schedule only when the user asks for something recurring. Never include payments, purchases or trades. Output only the definition: no code fences, no commentary.";
    const model = await defaultModelFor(env, user.id).catch(() => "auto");
    const target = await targetFor(env, user, model);
    let text = "", lastErr = "";
    for (let i = 0; i < 2 && !text; i++) {
      try {
        const r = await safeTurn(env, user, target, { messages: [{ role: "system", content: sys }, { role: "user", content: idea }], max_tokens: 1500, effort: "low", stream: false });
        let tx = String(r.text || "").replace(/^```[a-z]*\s*|\s*```$/g, "").trim();
        const at = tx.search(/^\s*BOT\s*:/im); if (at > 0) tx = tx.slice(at);
        parseBotText(tx); text = tx;
      } catch (e) { lastErr = String((e && e.message) || e).slice(0, 160); }
    }
    if (!text) return err("Couldn't write that bot (" + lastErr + "). Try describing it a little differently.", 502);
    return json({ text });
  }
  if (path === "/api/triggerbots/duplicate" && m === "POST") {
    const b = await body(req);
    const src = await one(env, "SELECT * FROM trigger_bots WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!src) return err("Bot not found", 404);
    const id = uid("bt"), t = now(), name = String(src.name).slice(0, 70) + "-copy";
    const source = src.source ? String(src.source).replace(/^(\s*(?:BOT|NAME)\s*:\s*).*$/im, (m0, a) => a + name) : "";
    await run(env, "INSERT INTO trigger_bots (id, user_id, name, trigger_phrases, goal, allowed_tools, workflow, rules, source, schedule_minutes, next_run, enabled, runs, created, updated) VALUES (?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)",
      id, user.id, name, src.goal, src.allowed_tools, src.workflow, src.rules, source, src.schedule_minutes || 0, src.schedule_minutes ? t + src.schedule_minutes * 60000 : null, t, t);
    return json({ ok: true, id });
  }
  if (path === "/api/triggerbots/run" && m === "POST") {
    if (user.guest) return err("Sign in to run bots.", 403);
    const b = await body(req);
    const bot = await one(env, "SELECT * FROM trigger_bots WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!bot) return err("Bot not found", 404);
    let inputs = Array.isArray(b.inputs) ? b.inputs : String(b.inputs || b.text || "").split("\n");
    inputs = inputs.map((s) => String(s || "").trim()).filter(Boolean);
    const times = Math.max(1, Math.min(Number(b.times) || 1, MAX_PER_CALL));
    if (!inputs.length) inputs = ["Run now."];
    if (inputs.length === 1 && times > 1) inputs = Array.from({ length: times }, (_, i) => inputs[0] + " (run " + (i + 1) + " of " + times + ")");
    const r = await startRuns(env, user, bot, inputs, !!b.post);
    if (!r.started) return err(r.full ? "You already have " + MAX_ACTIVE + " runs going." : "Nothing to run.", 400);
    return json({ ok: true, started: r.started });
  }
  if (path === "/api/triggerbots/runs/continue" && m === "POST") {
    if (user.guest) return err("Sign in to use bots.", 403);
    const b = await body(req);
    const src = await one(env, "SELECT * FROM bot_runs WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!src) return err("Run not found", 404);
    const bot = await one(env, "SELECT * FROM trigger_bots WHERE id = ? AND user_id = ?", src.bot_id, user.id);
    if (!bot) return err("Bot not found", 404);
    const r = await continueRun(env, user, bot, src, b.text, b.mode === "new" ? "new" : "continue", src.conv_id, !!src.post);
    if (r.error) return err(r.error, 400);
    return json({ ok: true, id: r.id });
  }
  if (path === "/api/triggerbots/runs" && m === "GET") {
    const u = new URL(req.url), botId = u.searchParams.get("bot") || "";
    const rows = await all(env, "SELECT id, bot_id, input, status, turn, result, used, trace, parent, created, updated FROM bot_runs WHERE user_id = ? AND bot_id = ? ORDER BY created DESC LIMIT 200", user.id, botId);
    return json({ runs: rows.map((r) => ({ id: r.id, input: r.input, status: r.status, turn: r.turn || 0, result: r.result || "", used: parse(r.used, []), trace: parse(r.trace, []), parent: r.parent || null, created: r.created, updated: r.updated })) });
  }
  if (path === "/api/triggerbots/runs/export" && m === "GET") {
    const u = new URL(req.url), botId = u.searchParams.get("bot") || "";
    const bot = await one(env, "SELECT name FROM trigger_bots WHERE id = ? AND user_id = ?", botId, user.id);
    if (!bot) return err("Bot not found", 404);
    const rows = await all(env, "SELECT input, status, result, used, created, updated FROM bot_runs WHERE user_id = ? AND bot_id = ? ORDER BY created DESC LIMIT 5000", user.id, botId);
    const cell = (v) => { const s = String(v == null ? "" : v); return /[",\n\r]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
    const lines = ["command,status,result,tools_used,started,finished"];
    for (const r of rows) lines.push([r.input, r.status, r.result, parse(r.used, []).join(" "), new Date(r.created).toISOString(), new Date(r.updated).toISOString()].map(cell).join(","));
    const fname = String(bot.name).replace(/[^a-z0-9_-]+/gi, "-") + "-results.csv";
    return new Response("\ufeff" + lines.join("\r\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": "attachment; filename=\"" + fname + "\"", "cache-control": "no-store" } });
  }
  if (path === "/api/triggerbots/runs/retry" && m === "POST") {
    const b = await body(req);
    const bot = await one(env, "SELECT * FROM trigger_bots WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!bot) return err("Bot not found", 404);
    const bad = await all(env, "SELECT id, input FROM bot_runs WHERE user_id = ? AND bot_id = ? AND status IN ('error', 'stopped') ORDER BY created DESC LIMIT ?", user.id, bot.id, MAX_PER_CALL);
    if (!bad.length) return err("No failed runs to retry.", 400);
    const r = await startRuns(env, user, bot, bad.map((x) => x.input || "Run now."), false);
    const done = bad.slice(0, r.started || 0);
    for (let i = 0; i < done.length; i += 50) await env.DB.batch(done.slice(i, i + 50).map((x) => env.DB.prepare("UPDATE bot_runs SET status = 'retried', updated = ? WHERE id = ?").bind(now(), x.id)));
    if (!r.started) return err(r.full ? "You already have " + MAX_ACTIVE + " runs going." : "Nothing to retry.", 400);
    return json({ ok: true, started: r.started });
  }
  if (path === "/api/triggerbots/runs/stop" && m === "POST") {
    const b = await body(req);
    const res = await run(env, "UPDATE bot_runs SET status = 'stopped', state = NULL, result = COALESCE(result, 'Stopped.'), updated = ? WHERE user_id = ? AND bot_id = ? AND status IN ('queued', 'running')", now(), user.id, String(b.id || ""));
    return json({ ok: true, stopped: (res.meta && res.meta.changes) || 0 });
  }
  if (path === "/api/triggerbots/runs/clear" && m === "POST") {
    const b = await body(req);
    await run(env, "DELETE FROM bot_runs WHERE user_id = ? AND bot_id = ? AND status NOT IN ('queued', 'running')", user.id, String(b.id || ""));
    return json({ ok: true });
  }
  if (path === "/api/triggerbots/rename" && m === "POST") {
    const b = await body(req);
    const nm = String(b.name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80);
    if (!nm) return err("Give the bot a name.", 400);
    const row = await one(env, "SELECT id, source FROM trigger_bots WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!row) return err("Bot not found", 404);
    let src = String(row.source || "");
    const re = /^(\s*)(BOT|NAME)\s*:.*$/im;
    src = re.test(src) ? src.replace(re, (m0, sp) => sp + "BOT: " + nm) : "BOT: " + nm + "\n" + src;
    await run(env, "UPDATE trigger_bots SET name = ?, source = ?, updated = ? WHERE id = ? AND user_id = ?", nm, src, now(), row.id, user.id);
    return json({ ok: true, name: nm });
  }
  if (path === "/api/triggerbots/save" && m === "POST") {
    if (user.guest) return err("Sign in to create bots.", 403);
    const b = await body(req);
    let p;
    if (typeof b.prompt === "string") {
      const g0 = b.prompt.trim();
      if (!g0) return err("Tell the bot what to do.", 400);
      p = { name: String(b.name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || autoBotName(), triggers: [], goal: g0.slice(0, 4000), allowed: "all", workflow: "", rules: "", schedule: parseSchedule(String(b.schedule || "off")) };
      b.text = "BOT: " + p.name + "\nGOAL: " + p.goal;
    } else {
      try { p = parseBotText(b.text); } catch (e) { return err(e.message, 400); }
    }
    let srcText = String(b.text || ""); if (!/^\s*(BOT|NAME|TRIGGER|TRIGGERS|GOAL|ALLOWED TOOLS|TOOLS|SCHEDULE|EVERY|WORKFLOW|STEPS|RULES)\s*:/im.test(srcText)) srcText = "BOT: " + p.name + "\nGOAL: " + srcText; else if (!/^\s*(BOT|NAME)\s*:/im.test(srcText)) srcText = "BOT: " + p.name + "\n" + srcText; srcText = srcText.slice(0, 20000);
    const t = now();
    const existing = b.id ? await one(env, "SELECT id FROM trigger_bots WHERE id = ? AND user_id = ?", String(b.id), user.id) : null;
    if (existing) {
      await run(env, "UPDATE trigger_bots SET name = ?, trigger_phrases = ?, goal = ?, allowed_tools = ?, workflow = ?, rules = ?, source = ?, schedule_minutes = ?, next_run = ?, updated = ? WHERE id = ? AND user_id = ?",
        p.name, JSON.stringify(p.triggers), p.goal, JSON.stringify(p.allowed), p.workflow, p.rules, srcText, p.schedule || 0, p.schedule ? t + p.schedule * 60000 : null, t, existing.id, user.id);
      return json({ ok: true, id: existing.id, bot: p });
    }
    const count = await one(env, "SELECT COUNT(*) AS n FROM trigger_bots WHERE user_id = ?", user.id);
    if (count && count.n >= 5000) return err("You have 5000 bots. Delete some first.", 400);
    const id = uid("bt");
    await run(env, "INSERT INTO trigger_bots (id, user_id, name, trigger_phrases, goal, allowed_tools, workflow, rules, source, schedule_minutes, next_run, enabled, runs, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)",
      id, user.id, p.name, JSON.stringify(p.triggers), p.goal, JSON.stringify(p.allowed), p.workflow, p.rules, srcText, p.schedule || 0, p.schedule ? t + p.schedule * 60000 : null, t, t);
    return json({ ok: true, id, bot: p });
  }
  if (path === "/api/triggerbots/toggle" && m === "POST") {
    const b = await body(req);
    await run(env, "UPDATE trigger_bots SET enabled = ?, updated = ? WHERE id = ? AND user_id = ?", b.enabled ? 1 : 0, now(), String(b.id || ""), user.id);
    return json({ ok: true });
  }
  if (path === "/api/triggerbots/delete" && m === "POST") {
    const b = await body(req);
    await run(env, "UPDATE bot_runs SET status = 'stopped' WHERE user_id = ? AND bot_id = ? AND status IN ('queued', 'running')", user.id, String(b.id || ""));
    await run(env, "DELETE FROM trigger_bots WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

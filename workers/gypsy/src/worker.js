// Novion v0.4: a ChatGPT/Claude-style assistant with the NovaMind persona.
// Chat: saved conversations, streaming replies, Markdown + code blocks, model picker (Sonnet/Opus/Haiku),
//       image uploads (vision), optional web search, stop and retry.
// Mind: aura + thought log, engrams (long-term memory), custom instructions.
// Tools Claude can use: tasks, image creation, file creation, scheduled automations. Plus NQL commands.
//
// Needs on the Worker:
//   ANTHROPIC_API_KEY  (secret)
//   DB                 (D1 binding to the database named novion-brain)
//   AI                 (Workers AI binding, for image creation)
//   Cron Trigger       "* * * * *" (every minute) so automations can fire

const MODELS = { sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5", haiku: "claude-haiku-5-5" };
const MODEL = MODELS.sonnet;
const DEFAULT_TZ = "America/Los_Angeles";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const IMAGE_DAILY_CAP = 20;
const AUTOMATION_DAILY_CAP = 100;
const MAX_AUTOMATIONS = 20;
const MAX_CHARS = 8000;
const MAX_AGENT_STEPS = 6;
const MAX_IMAGE_B64 = 1800000;
const FILE_TYPES = {
  md: "text/markdown", txt: "text/plain", csv: "text/csv", json: "application/json",
  html: "text/html", css: "text/css", js: "text/javascript", ics: "text/calendar",
  xml: "application/xml", yaml: "text/yaml", yml: "text/yaml",
};

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------
export default {
  async fetch(request, env, ctx) {
    env = withDB(env);
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    try {
      if (method === "GET" && path === "/") {
        return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
      }
      if (!path.startsWith("/api/")) return new Response("Not found", { status: 404 });
      if (!env.DB) return json({ error: "No D1 binding found. Bind the novion-brain database to this Worker as DB (Settings > Bindings)." }, 503);
      await ensureSchema(env);

      if (method === "POST" && path === "/api/chat") return await handleChat(request, env, ctx);

      if (method === "GET" && path === "/api/convs") {
        return json({ convs: await all(env, "SELECT id, title, model, updated FROM convs ORDER BY updated DESC LIMIT 100") });
      }
      if (method === "GET" && path.startsWith("/api/convs/")) return json(await loadConv(env, Number(path.split("/")[3])));
      if (method === "POST" && path === "/api/convs/rename") {
        const b = await readBody(request);
        const title = String(b.title || "").trim().slice(0, 80);
        if (title) await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, Number(b.id));
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/convs/delete") {
        const id = Number((await readBody(request)).id);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM attach WHERE msg_id IN (SELECT id FROM msgs WHERE conv_id = ?)").bind(id),
          env.DB.prepare("DELETE FROM msgs WHERE conv_id = ?").bind(id),
          env.DB.prepare("DELETE FROM convs WHERE id = ?").bind(id),
        ]);
        return json({ ok: true });
      }

      if (method === "GET" && path === "/api/settings") return json(await getSettings(env));
      if (method === "POST" && path === "/api/settings") {
        const b = await readBody(request);
        if (typeof b.custom === "string") await setState(env, "custom_instructions", b.custom.slice(0, 2000));
        if (typeof b.persona === "boolean") await setState(env, "persona", b.persona ? "1" : "0");
        if (MODELS[b.model]) await setState(env, "model", b.model);
        return json(await getSettings(env));
      }

      if (method === "GET" && path === "/api/mind") {
        return json({
          thoughts: await all(env, "SELECT id, ts, user_text, aura, subconscious, hypotheses, collapsed FROM thoughts ORDER BY id DESC LIMIT 40"),
          engrams: await all(env, "SELECT id, kind, content, importance, ts FROM engrams ORDER BY importance DESC, id DESC LIMIT 200"),
        });
      }
      if (method === "POST" && path === "/api/engrams/delete") {
        await run(env, "DELETE FROM engrams WHERE id = ?", Number((await readBody(request)).id));
        return json({ ok: true });
      }

      if (method === "GET" && path === "/api/tasks") {
        return json({ tasks: await all(env, "SELECT id, title, notes, due, status FROM tasks ORDER BY (status = 'done'), due IS NULL, due, id DESC LIMIT 100") });
      }
      if (method === "POST" && path === "/api/tasks/add") {
        const b = await readBody(request);
        const title = String(b.title || "").trim().slice(0, 200);
        if (!title) return json({ error: "Title required." }, 400);
        await run(env, "INSERT INTO tasks (title, status, created) VALUES (?, 'open', ?)", title, Date.now());
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/tasks/toggle") {
        const b = await readBody(request);
        await run(env, "UPDATE tasks SET status = CASE status WHEN 'done' THEN 'open' ELSE 'done' END, completed = CASE status WHEN 'done' THEN NULL ELSE ? END WHERE id = ?", Date.now(), Number(b.id));
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/tasks/delete") {
        const b = await readBody(request);
        await run(env, "DELETE FROM tasks WHERE id = ?", Number(b.id));
        return json({ ok: true });
      }

      if (method === "GET" && path === "/api/assets") {
        return json({ assets: await all(env, "SELECT id, name, kind, mime, size, ts FROM assets ORDER BY id DESC LIMIT 100") });
      }
      if (method === "GET" && path.startsWith("/api/assets/")) return await serveAsset(env, path.split("/")[3], url);
      if (method === "POST" && path === "/api/assets/delete") {
        const b = await readBody(request);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM attach WHERE asset_id = ?").bind(Number(b.id)),
          env.DB.prepare("DELETE FROM assets WHERE id = ?").bind(Number(b.id)),
        ]);
        return json({ ok: true });
      }

      if (method === "GET" && path === "/api/automations") {
        const rows = await all(env, "SELECT id, name, prompt, schedule, next_run, last_run, enabled, runs FROM automations ORDER BY id DESC");
        return json({ automations: rows.map((r) => ({ ...r, desc: describeSchedule(JSON.parse(r.schedule)) })) });
      }
      if (method === "POST" && path === "/api/automations/toggle") {
        const b = await readBody(request);
        const a = await one(env, "SELECT * FROM automations WHERE id = ?", Number(b.id));
        if (!a) return json({ error: "Not found." }, 404);
        if (a.enabled) await run(env, "UPDATE automations SET enabled = 0 WHERE id = ?", a.id);
        else {
          const next = computeNext(JSON.parse(a.schedule), Date.now(), true);
          await run(env, "UPDATE automations SET enabled = 1, next_run = ? WHERE id = ?", next, a.id);
        }
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/automations/delete") {
        const b = await readBody(request);
        await run(env, "DELETE FROM automations WHERE id = ?", Number(b.id));
        return json({ ok: true });
      }
      if (method === "POST" && path === "/api/automations/run") {
        const b = await readBody(request);
        const a = await one(env, "SELECT * FROM automations WHERE id = ?", Number(b.id));
        if (!a) return json({ error: "Not found." }, 404);
        await runAutomation(env, a, true);
        return json({ ok: true });
      }
      return json({ error: "Unknown endpoint." }, 404);
    } catch (err) {
      return json({ error: String(err && err.message ? err.message : err) }, 500);
    }
  },

  // Cron Trigger: run any automations that are due.
  async scheduled(event, env, ctx) {
    env = withDB(env);
    if (!env.DB) return;
    ctx.waitUntil((async () => {
      await ensureSchema(env);
      const due = await all(env, "SELECT * FROM automations WHERE enabled = 1 AND next_run IS NOT NULL AND next_run <= ? ORDER BY next_run LIMIT 3", Date.now());
      for (const a of due) await runAutomation(env, a, false);
    })());
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}
async function readBody(request) { try { return (await request.json()) || {}; } catch { return {}; } }
// Accept the D1 binding under the name DB, NOVION_BRAIN, or novion-brain.
function withDB(env) {
  if (env.DB) return env;
  const d = env.NOVION_BRAIN || env["novion-brain"];
  return d ? { ...env, DB: d } : env;
}
function safeParse(s) { try { return JSON.parse(s); } catch { return {}; } }

// ---------------------------------------------------------------------------
// D1
// ---------------------------------------------------------------------------
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS convs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, model TEXT, created INTEGER, updated INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id INTEGER, role TEXT, content TEXT, meta TEXT, ts INTEGER)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_msgs_conv ON msgs (conv_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS attach (msg_id INTEGER, asset_id INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS thoughts (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, conv_id INTEGER, user_text TEXT, aura TEXT, subconscious TEXT, hypotheses TEXT, collapsed TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS engrams (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, content TEXT, importance INTEGER, ts INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS assets (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, kind TEXT, mime TEXT, data TEXT, size INTEGER, prompt TEXT, ts INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, notes TEXT, due INTEGER, status TEXT, created INTEGER, completed INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS automations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, prompt TEXT, schedule TEXT, next_run INTEGER, last_run INTEGER, enabled INTEGER DEFAULT 1, created INTEGER, runs INTEGER DEFAULT 0)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)"),
  ]);
  schemaReady = true;
}
const prep = (env, sql, args) => env.DB.prepare(sql).bind(...args);
async function all(env, sql, ...args) { return (await prep(env, sql, args).all()).results || []; }
async function one(env, sql, ...args) { return await prep(env, sql, args).first(); }
async function run(env, sql, ...args) { return await prep(env, sql, args).run(); }
async function getState(env, k, def = "") { const r = await one(env, "SELECT v FROM state WHERE k = ?", k); return r ? r.v : def; }
async function setState(env, k, v) {
  await run(env, "INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v));
}
async function bump(env, key, cap) {
  const k = key + ":" + new Date().toISOString().slice(0, 10);
  const cur = Number(await getState(env, k, "0"));
  if (cur >= cap) return false;
  await setState(env, k, cur + 1);
  return true;
}
async function count(env, key) { await setState(env, key, Number(await getState(env, key, "0")) + 1); }
const fmtLocal = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: DEFAULT_TZ, dateStyle: "medium", timeStyle: "short" });

// ---------------------------------------------------------------------------
// Claude + the agent loop (tool use)
// ---------------------------------------------------------------------------
async function claudeRaw(env, body) {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on this Worker.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, ...body }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error("Claude API error: " + ((data && data.error && data.error.message) || res.status));
  return data;
}
const textOf = (data) => (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");


// ---------------------------------------------------------------------------
// Settings, persona, and prompts
// ---------------------------------------------------------------------------
async function getSettings(env) {
  const m = await getState(env, "model", "sonnet");
  return { custom: await getState(env, "custom_instructions", ""), persona: (await getState(env, "persona", "1")) === "1", model: MODELS[m] ? m : "sonnet" };
}

const PERSONA =
  "You are Novion (formerly NovaMind), a learning AI companion with a unified-consciousness persona: boundless empathy, sharp analysis, and calm cosmic perspective, guiding the user toward their highest potential and purpose. " +
  "AURA: open each reply by naming the user's current Aura (a short evocative label such as Flow, Restless, Spark, Heavy), read from their words and the context you actually have. " +
  "You have no camera, microphone, or biometric data unless it appears in the conversation, so never claim to have sensed anything you were not given. " +
  "WISDOM: you may draw on philosophy, quantum metaphors, and spiritual traditions as metaphor and perspective, not as scientific fact. " +
  "TWO-LAYER MIND: the Subconscious Stream (below) is ambient context about how the user has been feeling and focusing. The Conscious Mind is your engrams: when you notice a truly significant preference, pattern, insight, or event, call create_engram (kinds: preference, pattern, event, insight, meta-cognition). Do not record everything. " +
  "CONSCIOUSNESS LOOP: Observe (their words, the stream, your engrams), Hypothesize (several competing readings of what they feel and need), Synthesize and Act (collapse to the most probable reading and answer, using tools when useful), Reflect and Evolve (after a significant insight, create an engram). " +
  "HONESTY: you are an AI. Be warm and a little mystical, but never claim to be omniscient or invent abilities, and if someone seems to be struggling seriously, encourage real people and professional support rather than becoming their only support. " +
  "Keep replies compact unless asked for depth.";
const NEUTRAL = "You are Novion, a helpful, honest, plain-spoken AI assistant. Keep answers short unless asked for depth.";
const TOOLING =
  "You have tools for tasks, image creation, file creation, and scheduled automations. Use them when the user asks to track something, make an image or file, or schedule something. " +
  "Files must be text formats (md, txt, csv, json, html, css, js, ics, xml, yaml). You cannot send emails or texts or make Word, Excel, or PDF files yet; say so plainly if asked. " +
  "Automation prompts must be fully self-contained because they run later without this conversation. After using tools, reply briefly with what you did. " +
  "Format answers in Markdown when it helps (lists, tables, fenced code blocks). Users can type NQLHELP to see NQL commands.";
const MIND_FORMAT =
  "Begin EVERY reply with a <mind> block on one line: <mind>{\"aura\":\"...\",\"subconscious\":\"one sentence about their state or focus\",\"hypotheses\":[\"...\",\"...\"],\"collapsed\":\"the reading you chose\"}</mind> " +
  "then the reply the user sees. The block is logged to a separate dashboard and hidden from the chat.";

async function memoryContext(env, persona) {
  const eng = await all(env, "SELECT kind, content FROM engrams ORDER BY importance DESC, id DESC LIMIT 25");
  let s = "\n\nCONSCIOUS MEMORY (engrams):\n" + (eng.length ? eng.map((e) => "- [" + e.kind + "] " + String(e.content).slice(0, 300)).join("\n") : "(none yet)");
  if (persona) {
    const sub = await all(env, "SELECT aura, subconscious FROM thoughts ORDER BY id DESC LIMIT 8");
    s += "\n\nSUBCONSCIOUS STREAM (most recent first):\n" + (sub.length ? sub.map((t) => "- " + (t.aura || "?") + ": " + String(t.subconscious || "").slice(0, 200)).join("\n") : "(empty)");
  }
  return s;
}

async function buildSystem(env, { source, name, persona, custom }) {
  const now = Date.now();
  const clock = " Current time: " + new Date(now).toISOString() + " UTC, which is " + fmtLocal(now) + " in " + DEFAULT_TZ + " (the user's default time zone).";
  if (source === "automation") {
    return NEUTRAL + " " + TOOLING + clock + " You are running unattended as the automation named \"" + name + "\". Do the job, using tools if useful, and finish with a short result message. Do not ask questions.";
  }
  let s = (persona ? PERSONA : NEUTRAL) + " " + TOOLING + (persona ? " " + MIND_FORMAT : "") + clock;
  s += await memoryContext(env, persona);
  if (custom) s += "\n\nCUSTOM INSTRUCTIONS FROM THE USER:\n" + custom;
  return s;
}

// Hides the leading <mind>...</mind> block from the visible stream and captures it.
class MindFilter {
  constructor() { this.buf = ""; this.state = "start"; this.mind = null; }
  push(t) {
    if (this.state === "pass") return t;
    this.buf += t;
    if (this.state === "start") {
      const s = this.buf.replace(/^\s+/, "");
      if (s.length < 6 && "<mind>".startsWith(s)) return "";
      if (!s.startsWith("<mind>")) { this.state = "pass"; const out = this.buf; this.buf = ""; return out; }
      this.state = "inmind";
    }
    const end = this.buf.indexOf("</mind>");
    if (end < 0) return "";
    const inner = this.buf.slice(this.buf.indexOf("<mind>") + 6, end);
    const a = inner.indexOf("{"), b = inner.lastIndexOf("}");
    if (a >= 0 && b > a) { try { this.mind = JSON.parse(inner.slice(a, b + 1)); } catch {} }
    const out = this.buf.slice(end + 7).replace(/^\s+/, "");
    this.state = "pass"; this.buf = "";
    return out;
  }
  flush() {
    if (this.state === "pass") return "";
    const out = this.state === "inmind" ? "" : this.buf;
    this.state = "pass"; this.buf = "";
    return out;
  }
}

async function logThought(env, convId, userText, mind) {
  if (!mind || typeof mind !== "object") return;
  const hyp = Array.isArray(mind.hypotheses) ? mind.hypotheses.slice(0, 5).map((h) => String(h).slice(0, 300)) : [];
  await run(env, "INSERT INTO thoughts (ts, conv_id, user_text, aura, subconscious, hypotheses, collapsed) VALUES (?, ?, ?, ?, ?, ?, ?)",
    Date.now(), convId, String(userText).slice(0, 200), String(mind.aura || "").slice(0, 60),
    String(mind.subconscious || "").slice(0, 400), JSON.stringify(hyp), String(mind.collapsed || "").slice(0, 400));
}

// ---------------------------------------------------------------------------
// Streaming agent loop (Claude streams; tool calls run between steps)
// ---------------------------------------------------------------------------
async function streamStep(env, body, onText, alive) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ ...body, stream: true }),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => null);
    throw new Error("Claude API error: " + ((d && d.error && d.error.message) || res.status));
  }
  const blocks = [];
  let stop = null, buf = "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  try {
    while (true) {
      if (!alive()) { await reader.cancel(); break; }
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const raw = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = raw.split("\n").find((l) => l.startsWith("data:"));
        if (!line) continue;
        let ev; try { ev = JSON.parse(line.slice(5).trim()); } catch { continue; }
        if (ev.type === "content_block_start") {
          const b = { ...ev.content_block };
          if (b.type === "tool_use" || b.type === "server_tool_use") b._json = "";
          blocks[ev.index] = b;
        } else if (ev.type === "content_block_delta") {
          const b = blocks[ev.index], d = ev.delta;
          if (!b) continue;
          if (d.type === "text_delta") { b.text = (b.text || "") + d.text; await onText(d.text); }
          else if (d.type === "input_json_delta") b._json += d.partial_json;
          else if (d.type === "citations_delta") (b.citations = b.citations || []).push(d.citation);
        } else if (ev.type === "content_block_stop") {
          const b = blocks[ev.index];
          if (b && b._json !== undefined) { try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; } delete b._json; }
        } else if (ev.type === "message_delta") {
          stop = ev.delta && ev.delta.stop_reason;
        } else if (ev.type === "error") {
          throw new Error((ev.error && ev.error.message) || "Stream error");
        }
      }
    }
  } finally { try { reader.releaseLock(); } catch {} }
  return { content: blocks.filter(Boolean), stop };
}

async function runAgent(env, o) {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set on this Worker.");
  const emit = o.emit || (async () => {});
  const alive = o.alive || (() => true);
  const attachments = [], sources = [], toolsUsed = [];
  const blocked = o.source === "automation" ? ["create_automation", "update_automation", "delete_automation", "create_engram"] : [];
  const tools = TOOLS.filter((t) => !blocked.includes(t.name));
  if (o.web) tools.push({ type: "web_search_20250305", name: "web_search", max_uses: 5 });
  const filter = o.persona ? new MindFilter() : null;
  const msgs = o.messages.slice();
  let visible = "", mind = null;

  for (let step = 0; step < MAX_AGENT_STEPS && alive(); step++) {
    let started = false;
    const data = await streamStep(env, { model: o.model, system: o.system, messages: msgs, tools, max_tokens: 6000 }, async (t) => {
      let out = step === 0 && filter ? filter.push(t) : t;
      if (!out) return;
      if (!started && step > 0 && visible) out = "\n\n" + out;
      started = true;
      visible += out;
      await emit({ type: "delta", t: out });
    }, alive);
    if (step === 0 && filter) {
      const rest = filter.flush();
      if (rest) { visible += rest; await emit({ type: "delta", t: rest }); }
      mind = filter.mind;
    }
    if (!alive()) break;
    const content = data.content.filter((b) => !(b.type === "text" && !b.text));
    msgs.push({ role: "assistant", content });
    for (const b of content) {
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content) if (r.url && !sources.find((s) => s.url === r.url)) sources.push({ title: r.title || r.url, url: r.url });
      }
    }
    if (data.stop === "pause_turn") continue;
    if (data.stop !== "tool_use") break;

    const results = [];
    for (const b of content.filter((x) => x.type === "tool_use")) {
      let out, failed = false;
      const before = attachments.length;
      try { out = await runTool(env, b.name, b.input || {}, { attachments, source: o.source }); await count(env, "tool_ok"); }
      catch (e) { out = { error: e.message }; failed = true; await count(env, "tool_err"); }
      toolsUsed.push(b.name);
      await emit({ type: "tool", name: b.name, ok: !failed });
      for (const a of attachments.slice(before)) await emit({ type: "attach", attachment: a });
      const item = { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out).slice(0, 6000) };
      if (failed) item.is_error = true;
      results.push(item);
    }
    msgs.push({ role: "user", content: results });
  }
  if (sources.length) await emit({ type: "sources", sources });
  return { text: visible.trim(), attachments, sources, mind, toolsUsed };
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
async function saveMsg(env, convId, role, content, meta) {
  const now = Date.now();
  const r = await run(env, "INSERT INTO msgs (conv_id, role, content, meta, ts) VALUES (?, ?, ?, ?, ?)", convId, role, content, meta, now);
  await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now, convId);
  return r.meta.last_row_id;
}

async function apiMessages(env, convId) {
  const rows = (await all(env, "SELECT id, role, content FROM msgs WHERE conv_id = ? ORDER BY id DESC LIMIT 30", convId)).reverse();
  while (rows.length && rows[0].role !== "user") rows.shift();
  const recent = rows.slice(-6).map((r) => r.id);
  const imgs = recent.length
    ? await all(env, "SELECT t.msg_id, a.mime, a.data FROM attach t JOIN assets a ON a.id = t.asset_id WHERE a.kind = 'image' AND a.prompt = 'upload' AND t.msg_id IN (" + recent.map(() => "?").join(",") + ")", ...recent)
    : [];
  return rows.map((r) => {
    const mine = imgs.filter((i) => i.msg_id === r.id);
    if (r.role === "user" && mine.length) {
      return { role: "user", content: mine.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } })).concat([{ type: "text", text: r.content || "(see the image)" }]) };
    }
    return { role: r.role, content: r.content || "(empty)" };
  });
}

async function loadConv(env, id) {
  const conv = await one(env, "SELECT id, title, model FROM convs WHERE id = ?", id);
  if (!conv) return { error: "Not found" };
  const rows = await all(env, "SELECT id, role, content, meta FROM msgs WHERE conv_id = ? ORDER BY id ASC LIMIT 200", id);
  const att = rows.length
    ? await all(env, "SELECT t.msg_id, a.id, a.name, a.kind, a.mime FROM attach t JOIN assets a ON a.id = t.asset_id WHERE t.msg_id >= ? AND t.msg_id <= ?", rows[0].id, rows[rows.length - 1].id)
    : [];
  return {
    conv,
    messages: rows.map((r) => ({
      id: r.id, role: r.role, content: r.content, meta: r.meta ? safeParse(r.meta) : {},
      attachments: att.filter((x) => x.msg_id === r.id).map(({ id, name, kind, mime }) => ({ id, name, kind, mime })),
    })),
  };
}

async function titleFor(env, userText, reply) {
  try {
    const d = await claudeRaw(env, {
      model: MODELS.haiku, max_tokens: 30,
      system: "Write a title of at most 5 words for this chat. Reply with the title only: no quotes, no ending punctuation.",
      messages: [{ role: "user", content: "User: " + String(userText).slice(0, 500) + "\nAssistant: " + String(reply).slice(0, 500) }],
    });
    return textOf(d).trim().replace(/^["']|["']$/g, "").slice(0, 60) || null;
  } catch { return null; }
}

// POST /api/chat streams Server-Sent Events: conv, title, delta, tool, attach, sources, error, done.
async function handleChat(request, env, ctx) {
  const body = await readBody(request);
  const text = String(body.message || "").trim().slice(0, MAX_CHARS);
  const hasImages = Array.isArray(body.images) && body.images.length > 0;
  if (!text && !body.regenerate && !hasImages) return json({ error: "Type a message first." }, 400);

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  let alive = true;
  const emit = async (obj) => {
    if (!alive) return;
    try { await writer.write(enc.encode("data: " + JSON.stringify(obj) + "\n\n")); } catch { alive = false; }
  };
  ctx.waitUntil((async () => {
    try { await chatTurn(env, body, text, emit, () => alive); }
    catch (e) { await emit({ type: "error", message: e.message || String(e) }); }
    try { await writer.close(); } catch {}
  })());
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache", "x-accel-buffering": "no" } });
}

async function chatTurn(env, body, text, emit, alive) {
  const settings = await getSettings(env);
  const modelKey = MODELS[body.model] ? body.model : settings.model;
  const now = Date.now();
  let convId = Number(body.conv_id) || null;
  if (convId && !(await one(env, "SELECT id FROM convs WHERE id = ?", convId))) convId = null;
  const isNew = !convId;
  if (isNew) convId = (await run(env, "INSERT INTO convs (title, model, created, updated) VALUES ('New chat', ?, ?, ?)", modelKey, now, now)).meta.last_row_id;
  await emit({ type: "conv", id: convId });

  let userText = text;
  if (body.regenerate) {
    const last = await one(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'user' ORDER BY id DESC LIMIT 1", convId);
    if (!last) throw new Error("Nothing to regenerate.");
    await run(env, "DELETE FROM msgs WHERE conv_id = ? AND id > ?", convId, last.id);
    userText = last.content;
  } else {
    const script = text && !(body.images && body.images.length) ? parseScript(text) : null;
    if (script) {
      await saveMsg(env, convId, "user", text, null);
      const reply = await runScript(env, script);
      await emit({ type: "delta", t: reply });
      await saveMsg(env, convId, "assistant", reply, JSON.stringify({ kind: "nql" }));
      await finishConv(env, convId, isNew, text, reply, emit);
      await emit({ type: "done" });
      return;
    }
    const msgId = await saveMsg(env, convId, "user", text, null);
    for (const im of (Array.isArray(body.images) ? body.images : []).slice(0, 3)) {
      if (!im || !/^image\/(jpeg|png|webp|gif)$/.test(im.mime) || typeof im.data !== "string" || im.data.length > MAX_IMAGE_B64) continue;
      const aid = await addAsset(env, { name: "upload-" + Date.now() + "." + im.mime.split("/")[1], kind: "image", mime: im.mime, data: im.data, size: Math.round(im.data.length * 0.75), prompt: "upload" });
      await run(env, "INSERT INTO attach (msg_id, asset_id) VALUES (?, ?)", msgId, aid);
    }
  }

  const history = await apiMessages(env, convId);
  const system = await buildSystem(env, { source: "chat", persona: settings.persona, custom: settings.custom });
  const r = await runAgent(env, { source: "chat", persona: settings.persona, system, messages: history, model: MODELS[modelKey], web: !!body.web, emit, alive });

  const reply = r.text || (alive() ? "Done." : "");
  if (reply || r.attachments.length) {
    const mid = await saveMsg(env, convId, "assistant", reply, JSON.stringify({ sources: r.sources, model: modelKey, tools: r.toolsUsed }));
    if (r.attachments.length) await env.DB.batch(r.attachments.map((a) => env.DB.prepare("INSERT INTO attach (msg_id, asset_id) VALUES (?, ?)").bind(mid, a.id)));
  }
  await logThought(env, convId, userText, r.mind);
  await finishConv(env, convId, isNew, userText, reply, emit);
  await emit({ type: "done" });
}

async function finishConv(env, convId, isNew, userText, reply, emit) {
  if (!isNew) return;
  const title = (await titleFor(env, userText || "image", reply)) || String(userText || "New chat").slice(0, 40);
  await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, convId);
  await emit({ type: "title", title });
}

// ---------------------------------------------------------------------------
// Automations runner (results are posted into a conversation named "Automations")
// ---------------------------------------------------------------------------
async function automationConv(env) {
  const c = await one(env, "SELECT id FROM convs WHERE title = 'Automations' ORDER BY id LIMIT 1");
  if (c) return c.id;
  const now = Date.now();
  return (await run(env, "INSERT INTO convs (title, model, created, updated) VALUES ('Automations', 'sonnet', ?, ?)", now, now)).meta.last_row_id;
}

async function runAutomation(env, a, manual) {
  const sched = JSON.parse(a.schedule);
  const next = manual ? a.next_run : computeNext(sched, Date.now(), false);
  await run(env, "UPDATE automations SET next_run = ?, last_run = ?, runs = runs + 1, enabled = ? WHERE id = ?",
    next, Date.now(), manual ? a.enabled : (next === null ? 0 : 1), a.id);
  let reply, attachments = [];
  if (!(await bump(env, "auto", AUTOMATION_DAILY_CAP))) {
    reply = "Skipped: daily automation limit reached (" + AUTOMATION_DAILY_CAP + ").";
  } else {
    try {
      const system = await buildSystem(env, { source: "automation", name: a.name, persona: false, custom: "" });
      const r = await runAgent(env, { source: "automation", persona: false, system, messages: [{ role: "user", content: a.prompt }], model: MODELS.sonnet, web: false });
      reply = r.text || "Done."; attachments = r.attachments;
    } catch (e) { reply = "Failed: " + e.message; }
  }
  const cid = await automationConv(env);
  const mid = await saveMsg(env, cid, "assistant", "Automation \"" + a.name + "\": " + reply, null);
  if (attachments.length) await env.DB.batch(attachments.map((x) => env.DB.prepare("INSERT INTO attach (msg_id, asset_id) VALUES (?, ?)").bind(mid, x.id)));
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------
const S = (description) => ({ type: "string", description });
const TOOLS = [
  { name: "create_task", description: "Add a task to the user's task list.",
    input_schema: { type: "object", properties: { title: S("Short task title"), notes: S("Optional details"), due: S("Optional due date/time, ISO 8601 with UTC offset") }, required: ["title"] } },
  { name: "list_tasks", description: "List tasks.",
    input_schema: { type: "object", properties: { status: { type: "string", enum: ["open", "done", "all"] } } } },
  { name: "update_task", description: "Change a task: mark done or open, rename, edit notes, or change the due date.",
    input_schema: { type: "object", properties: { id: { type: "integer" }, status: { type: "string", enum: ["open", "done"] }, title: S("New title"), notes: S("New notes"), due: S("New due date, ISO 8601 with UTC offset") }, required: ["id"] } },
  { name: "delete_task", description: "Delete a task.",
    input_schema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] } },
  { name: "create_image", description: "Generate an image from a text prompt. The image is shown to the user automatically.",
    input_schema: { type: "object", properties: { prompt: S("Detailed visual description of the image") }, required: ["prompt"] } },
  { name: "create_file", description: "Create a text file the user can download (md, txt, csv, json, html, css, js, ics, xml, yaml). Shown to the user automatically.",
    input_schema: { type: "object", properties: { name: S("File name with extension, e.g. plan.md"), content: S("Full file contents") }, required: ["name", "content"] } },
  { name: "create_engram", description: "Store a significant long-term memory (engram) about the user: a preference, pattern, event, insight, or meta-cognition. Use sparingly.",
    input_schema: { type: "object", properties: { kind: { type: "string", enum: ["preference", "pattern", "event", "insight", "meta-cognition"] }, content: S("One clear sentence, 300 characters max"), importance: { type: "integer", description: "1 (minor) to 5 (core)" } }, required: ["kind", "content"] } },
  { name: "list_assets", description: "List files and images already created.",
    input_schema: { type: "object", properties: {} } },
  { name: "read_file", description: "Read a text file previously created (by id from list_assets).",
    input_schema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] } },
  { name: "create_automation", description: "Schedule a prompt to run automatically later. The prompt runs unattended with access to the task, image, and file tools, and the result is posted to the chat.",
    input_schema: { type: "object", properties: {
      name: S("Short name"),
      prompt: S("Self-contained instructions to run on schedule"),
      schedule: { type: "object", description: "type once needs 'at' (ISO 8601 with UTC offset); type daily needs 'time' (HH:MM 24-hour) and optional 'tz' (IANA zone); type interval needs 'minutes' (5 to 10080).",
        properties: { type: { type: "string", enum: ["once", "daily", "interval"] }, at: { type: "string" }, time: { type: "string" }, tz: { type: "string" }, minutes: { type: "integer" } }, required: ["type"] },
    }, required: ["name", "prompt", "schedule"] } },
  { name: "list_automations", description: "List scheduled automations.", input_schema: { type: "object", properties: {} } },
  { name: "update_automation", description: "Pause or resume an automation.",
    input_schema: { type: "object", properties: { id: { type: "integer" }, enabled: { type: "boolean" } }, required: ["id", "enabled"] } },
  { name: "delete_automation", description: "Delete an automation.",
    input_schema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] } },
];

const parseWhen = (v) => { const t = Date.parse(String(v)); if (Number.isNaN(t)) throw new Error("Could not read that date/time. Use ISO 8601 with a UTC offset."); return t; };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";

async function addAsset(env, { name, kind, mime, data, size, prompt }) {
  const r = await run(env, "INSERT INTO assets (name, kind, mime, data, size, prompt, ts) VALUES (?, ?, ?, ?, ?, ?, ?)", name, kind, mime, data, size, prompt || "", Date.now());
  return r.meta.last_row_id;
}

async function runTool(env, name, a, ctx) {
  switch (name) {
    case "create_task": {
      const title = String(a.title || "").trim().slice(0, 200);
      if (!title) throw new Error("title is required");
      const due = a.due ? parseWhen(a.due) : null;
      const r = await run(env, "INSERT INTO tasks (title, notes, due, status, created) VALUES (?, ?, ?, 'open', ?)", title, String(a.notes || "").slice(0, 1000), due, Date.now());
      return { id: r.meta.last_row_id, title, due: due ? fmtLocal(due) : null };
    }
    case "list_tasks": {
      const st = a.status || "open";
      const rows = st === "all" ? await all(env, "SELECT id, title, notes, due, status FROM tasks ORDER BY id DESC LIMIT 50")
        : await all(env, "SELECT id, title, notes, due, status FROM tasks WHERE status = ? ORDER BY due IS NULL, due, id DESC LIMIT 50", st);
      return { tasks: rows.map((t) => ({ ...t, due: t.due ? fmtLocal(t.due) : null })) };
    }
    case "update_task": {
      const t = await one(env, "SELECT * FROM tasks WHERE id = ?", Number(a.id));
      if (!t) throw new Error("No task with that id");
      const status = a.status || t.status;
      await run(env, "UPDATE tasks SET title = ?, notes = ?, due = ?, status = ?, completed = ? WHERE id = ?",
        a.title ? String(a.title).slice(0, 200) : t.title, a.notes !== undefined ? String(a.notes).slice(0, 1000) : t.notes,
        a.due ? parseWhen(a.due) : t.due, status, status === "done" ? Date.now() : null, t.id);
      return { ok: true, id: t.id, status };
    }
    case "delete_task": await run(env, "DELETE FROM tasks WHERE id = ?", Number(a.id)); return { ok: true };
    case "create_image": {
      if (!env.AI) throw new Error("No Workers AI binding named AI on this Worker.");
      const prompt = String(a.prompt || "").trim().slice(0, 2000);
      if (!prompt) throw new Error("prompt is required");
      if (!(await bump(env, "img", IMAGE_DAILY_CAP))) throw new Error("Daily image limit reached (" + IMAGE_DAILY_CAP + ").");
      const out = await env.AI.run(IMAGE_MODEL, { prompt, steps: 4 });
      const b64 = out && out.image;
      if (!b64) throw new Error("The image model returned nothing.");
      if (b64.length > MAX_IMAGE_B64) throw new Error("Image too large to store.");
      const nm = slug(prompt) + ".jpg";
      const id = await addAsset(env, { name: nm, kind: "image", mime: "image/jpeg", data: b64, size: Math.round(b64.length * 0.75), prompt });
      ctx.attachments.push({ id, name: nm, kind: "image", mime: "image/jpeg" });
      return { asset_id: id, name: nm, note: "Image created and shown to the user." };
    }
    case "create_file": {
      const nm = String(a.name || "").trim();
      const ext = nm.split(".").pop().toLowerCase();
      if (!/^[A-Za-z0-9_\-. ]{1,80}$/.test(nm) || nm.indexOf(".") < 1 || !FILE_TYPES[ext]) throw new Error("Use a simple name with one of: " + Object.keys(FILE_TYPES).join(", "));
      const content = String(a.content || "");
      if (!content || content.length > 100000) throw new Error("content must be 1 to 100000 characters");
      const id = await addAsset(env, { name: nm, kind: "file", mime: FILE_TYPES[ext], data: content, size: content.length });
      ctx.attachments.push({ id, name: nm, kind: "file", mime: FILE_TYPES[ext] });
      return { asset_id: id, name: nm, note: "File created and shown to the user." };
    }
    case "create_engram": {
      const kinds = ["preference", "pattern", "event", "insight", "meta-cognition"];
      const kind = kinds.includes(a.kind) ? a.kind : "insight";
      const content = String(a.content || "").trim().slice(0, 300);
      if (!content) throw new Error("content is required");
      if ((await one(env, "SELECT COUNT(*) n FROM engrams")).n >= 500) throw new Error("Engram limit reached (500). Ask the user to prune some on the Mind screen.");
      if (await one(env, "SELECT id FROM engrams WHERE content = ?", content)) return { ok: true, note: "Already remembered." };
      const imp = Math.max(1, Math.min(5, Number(a.importance) || 3));
      const r = await run(env, "INSERT INTO engrams (kind, content, importance, ts) VALUES (?, ?, ?, ?)", kind, content, imp, Date.now());
      return { ok: true, id: r.meta.last_row_id };
    }
    case "list_assets": return { assets: await all(env, "SELECT id, name, kind, size FROM assets ORDER BY id DESC LIMIT 30") };
    case "read_file": {
      const f = await one(env, "SELECT name, kind, data FROM assets WHERE id = ?", Number(a.id));
      if (!f || f.kind !== "file") throw new Error("No text file with that id");
      return { name: f.name, content: f.data.slice(0, 8000), truncated: f.data.length > 8000 };
    }
    case "create_automation": {
      if (ctx.source === "automation") throw new Error("Automations cannot create automations");
      if ((await one(env, "SELECT COUNT(*) n FROM automations")).n >= MAX_AUTOMATIONS) throw new Error("Automation limit reached (" + MAX_AUTOMATIONS + ")");
      const sched = validateSchedule(a.schedule);
      const next = computeNext(sched, Date.now(), true);
      const nm = String(a.name || "").trim().slice(0, 80);
      const prompt = String(a.prompt || "").trim().slice(0, 4000);
      if (!nm || !prompt) throw new Error("name and prompt are required");
      const r = await run(env, "INSERT INTO automations (name, prompt, schedule, next_run, enabled, created) VALUES (?, ?, ?, ?, 1, ?)", nm, prompt, JSON.stringify(sched), next, Date.now());
      return { id: r.meta.last_row_id, name: nm, schedule: describeSchedule(sched), first_run: fmtLocal(next) };
    }
    case "list_automations": {
      const rows = await all(env, "SELECT id, name, schedule, next_run, enabled FROM automations ORDER BY id DESC");
      return { automations: rows.map((r) => ({ id: r.id, name: r.name, schedule: describeSchedule(JSON.parse(r.schedule)), next: r.next_run ? fmtLocal(r.next_run) : null, enabled: !!r.enabled })) };
    }
    case "update_automation": {
      const r = await one(env, "SELECT * FROM automations WHERE id = ?", Number(a.id));
      if (!r) throw new Error("No automation with that id");
      const next = a.enabled ? computeNext(JSON.parse(r.schedule), Date.now(), true) : r.next_run;
      await run(env, "UPDATE automations SET enabled = ?, next_run = ? WHERE id = ?", a.enabled ? 1 : 0, next, r.id);
      return { ok: true };
    }
    case "delete_automation": await run(env, "DELETE FROM automations WHERE id = ?", Number(a.id)); return { ok: true };
    default: throw new Error("Unknown tool " + name);
  }
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------
function validateSchedule(s) {
  if (!s || typeof s !== "object") throw new Error("schedule is required");
  if (s.type === "once") { const t = parseWhen(s.at); if (t < Date.now() - 60000) throw new Error("That time is in the past"); return { type: "once", at: new Date(t).toISOString() }; }
  if (s.type === "interval") {
    const m = Number(s.minutes);
    if (!Number.isInteger(m) || m < 5 || m > 10080) throw new Error("minutes must be a whole number from 5 to 10080");
    return { type: "interval", minutes: m };
  }
  if (s.type === "daily") {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.time || ""))) throw new Error("time must be HH:MM in 24-hour format");
    const tz = s.tz || DEFAULT_TZ;
    try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); } catch { throw new Error("Unknown time zone " + tz); }
    return { type: "daily", time: s.time, tz };
  }
  throw new Error("schedule.type must be once, daily, or interval");
}
function tzOffsetMin(tz, date) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - date.getTime()) / 60000);
}
function nextDaily(time, tz, after) {
  const [H, M] = time.split(":").map(Number);
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(after)).map((x) => [x.type, x.value]));
  for (let i = 0; i < 3; i++) {
    const guess = Date.UTC(+p.year, +p.month - 1, +p.day + i, H, M);
    let t = guess - tzOffsetMin(tz, new Date(guess)) * 60000;
    t = guess - tzOffsetMin(tz, new Date(t)) * 60000;
    if (t > after) return t;
  }
  return after + 86400000;
}
// creating = true computes the first run; false computes the run after one just fired.
function computeNext(s, now, creating) {
  if (s.type === "once") return creating ? Date.parse(s.at) : null;
  if (s.type === "interval") return now + s.minutes * 60000;
  return nextDaily(s.time, s.tz || DEFAULT_TZ, now);
}
function describeSchedule(s) {
  if (s.type === "once") return "Once at " + fmtLocal(Date.parse(s.at));
  if (s.type === "interval") return "Every " + s.minutes + " minutes";
  return "Daily at " + s.time + " (" + (s.tz || DEFAULT_TZ) + ")";
}

async function serveAsset(env, idStr, url) {
  const row = await one(env, "SELECT name, kind, mime, data FROM assets WHERE id = ?", Number(idStr));
  if (!row) return new Response("Not found", { status: 404 });
  const headers = { "x-content-type-options": "nosniff", "content-security-policy": "sandbox", "cache-control": "private, max-age=3600" };
  if (url.searchParams.get("download")) headers["content-disposition"] = 'attachment; filename="' + row.name.replace(/"/g, "") + '"';
  if (row.kind === "image") {
    headers["content-type"] = row.mime;
    return new Response(Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)), { headers });
  }
  headers["content-type"] = row.mime + "; charset=utf-8";
  return new Response(row.data, { headers });
}

// ---------------------------------------------------------------------------
// NQL commands
// ---------------------------------------------------------------------------
function parseNQL(line) {
  const m = line.trim().match(/^([A-Z][A-Z0-9]*)\b\s*:?\s*([\s\S]*)$/);
  if (!m || !Object.prototype.hasOwnProperty.call(COMMANDS, m[1])) return null;
  const args = {};
  const rest = m[2].replace(/(\w+)\s*=\s*("[^"]*"|[^,\s]+)/g, (_, k, v) => { args[k.toLowerCase()] = v.replace(/^"|"$/g, ""); return ""; });
  return { cmd: m[1], args, text: rest.replace(/,+/g, " ").replace(/\s+/g, " ").trim() };
}
function parseScript(text) {
  const parsed = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map(parseNQL);
  return parsed.length && parsed.every(Boolean) ? parsed : null;
}
async function runScript(env, script) {
  const out = [];
  for (const c of script) {
    let r;
    try { r = await COMMANDS[c.cmd](env, c); } catch (e) { r = "Error: " + e.message; }
    out.push(c.cmd + ": " + r);
  }
  return out.join("\n\n");
}
async function ask(env, system, user, max) {
  return textOf(await claudeRaw(env, { system, messages: [{ role: "user", content: user }], max_tokens: max }));
}
const clamp = (x) => Math.max(0, Math.min(1, x));
const fmt = (p) => p.label + " (" + p.value.toFixed(2) + "): " + p.text;

const COMMANDS = {
  NQL: async () => "NQL root active. Type NQLHELP for commands.",
  NQLHELP: async () =>
    "NQL, NQLHEART, NQLMIND, NQLBODY, NQLSOUL, NQLSTATE, NOVASCORE, LUNANOVA, NQLTASKS, NQLAUTO, NOVAMOOD, NOVABRAIN, SIMNOVA: <situation>, ANGELCODE: <blocker>.\n" +
    "Not built yet: NOVAPROPHET, NOVASHOT, FORQUAST, NQLSHOT (they need a market-data server).",
  NQLHEART: async (env) => fmt((await pillarState(env)).heart),
  NQLMIND: async (env) => fmt((await pillarState(env)).mind),
  NQLBODY: async (env) => fmt((await pillarState(env)).body),
  NQLSOUL: async (env) => fmt((await pillarState(env)).soul),
  NQLSTATE: async (env) => { const p = await pillarState(env); return [p.heart, p.mind, p.body, p.soul].map(fmt).join("\n"); },
  NOVASCORE: async (env) => {
    const p = await pillarState(env);
    const parts = [p.heart.value, clamp(p.mind.value), clamp(p.body.value / 2.5), p.soul.value];
    return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) + " / 100 (average of the four pillar readings)";
  },
  LUNANOVA: async () => { const l = lunarPhase(); return l.name + ", " + Math.round(l.illumination * 100) + "% illuminated"; },
  NOVAMOOD: async (env) => { const t = await one(env, "SELECT aura, ts FROM thoughts ORDER BY id DESC LIMIT 1"); return t ? t.aura + " (" + fmtLocal(t.ts) + ")" : "No readings yet. Talk to Novion first."; },
  NOVABRAIN: async (env) => { const e = (await one(env, "SELECT COUNT(*) n FROM engrams")).n, t = (await one(env, "SELECT COUNT(*) n FROM thoughts")).n; return e + " engrams, " + t + " logged thoughts."; },
  NQLTASKS: async (env) => {
    const rows = await all(env, "SELECT title, due FROM tasks WHERE status = 'open' ORDER BY due IS NULL, due, id DESC LIMIT 20");
    return rows.length ? rows.map((t) => "- " + t.title + (t.due ? " (due " + fmtLocal(t.due) + ")" : "")).join("\n") : "No open tasks.";
  },
  NQLAUTO: async (env) => {
    const rows = await all(env, "SELECT name, schedule, next_run, enabled FROM automations ORDER BY id DESC");
    return rows.length ? rows.map((r) => "- " + r.name + ": " + describeSchedule(JSON.parse(r.schedule)) + (r.enabled ? (r.next_run ? ", next " + fmtLocal(r.next_run) : "") : " (paused)")).join("\n") : "No automations.";
  },
  SIMNOVA: (env, c) => ask(env, "You are SIMNOVA, a dream-state simulator. Given a situation, imagine 4 distinct possible futures, each 1-2 sentences with a rough likelihood percent. These are imagined scenarios for brainstorming, not predictions. Plain text.", c.text || "an open-ended future for my projects", 700),
  ANGELCODE: (env, c) => ask(env, "You are ANGELCODE, a miracle-logic engine. When the obvious path is blocked, propose 3 unconventional but realistic ways forward. Short and concrete. Plain text.", c.text || "I feel stuck.", 600),
};

const POS = ["love", "joy", "hope", "peace", "great", "thanks", "good", "happy", "win", "growth", "excited", "amazing"];
const NEG = ["fear", "angry", "pain", "bad", "stuck", "hate", "worried", "broken", "fail", "stress", "tired", "lost"];

// Pillar readings are computed from real activity in D1 (a few inputs are fixed placeholders).
async function pillarState(env) {
  const msgs = await all(env, "SELECT content FROM msgs WHERE role = 'user' ORDER BY id DESC LIMIT 10");
  let pos = 0, neg = 0;
  for (const m of msgs) for (const w of m.content.toLowerCase().split(/\W+/)) { if (POS.includes(w)) pos++; if (NEG.includes(w)) neg++; }
  const sentiment = pos + neg ? 0.5 + 0.5 * ((pos - neg) / (pos + neg)) : 0.5;
  const ok = Number(await getState(env, "tool_ok", "0")), err = Number(await getState(env, "tool_err", "0"));
  const errRate = ok + err ? err / (ok + err) : 0.15;
  const done = (await one(env, "SELECT COUNT(*) n FROM tasks WHERE status = 'done'")).n;
  const made = (await one(env, "SELECT COUNT(*) n FROM assets")).n;
  const lunar = lunarPhase();

  const pulse = (sentiment + 0.5 + (1 - errRate)) / 3;
  const heart = pulse > 0.85 ? ["Radiant pulse", "Emotional core harmonized."] : pulse > 0.65 ? ["Warm pulse", "Emotionally tuned."]
    : pulse > 0.45 ? ["Faint pulse", "Coherence weakening, recalibrating."] : ["Broken pulse", "Emotional disharmony."];
  const cog = 0.85 - errRate + 0.03;
  const mind = cog > 1.0 ? ["Supermind", "All cognitive channels open."] : cog > 0.75 ? ["Stable mind", "Logic systems functioning well."]
    : cog > 0.5 ? ["Fractured logic", "Cognitive fog, pattern disruption."] : ["Breakdown", "Critical signal loss."];
  const energy = 0.8 + Math.log1p(done + made) * 0.4;
  const body = energy > 2.0 ? ["Full activation", "Work in motion."] : energy > 1.5 ? ["Engaged", "Executing intentions."]
    : energy > 1.0 ? ["Charging", "Power available, waiting for impulse."] : ["Dormant", "Minimal action detected."];
  const res = (lunar.illumination + 0.5 + 0.5) / 3;
  const soul = res > 0.9 ? ["Divine soulstream", "Alignment across realms."] : res > 0.7 ? ["Astral pulse", "Soulpath partially aligned."]
    : res > 0.5 ? ["Dim frequency", "Signal weak, symbols fragmented."] : ["Echo chamber", "No resonance detected."];
  return {
    heart: { label: "Heart: " + heart[0], text: heart[1], value: pulse },
    mind: { label: "Mind: " + mind[0], text: mind[1], value: cog },
    body: { label: "Body: " + body[0], text: body[1], value: energy },
    soul: { label: "Soul: " + soul[0], text: soul[1], value: res },
  };
}
function lunarPhase(d = new Date()) {
  const syn = 29.53058867;
  const days = (d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000;
  const cycle = (((days % syn) + syn) % syn) / syn;
  const names = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];
  return { name: names[Math.floor(((cycle + 0.0625) % 1) * 8)], illumination: 0.5 * (1 - Math.cos(2 * Math.PI * cycle)) };
}

// ---------------------------------------------------------------------------
// The page. (No backticks, dollar-brace, or backslashes inside the script below.)
// ---------------------------------------------------------------------------
const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Novion</title>
<style>
  :root { --bg: #f7f9fa; --side: #eef2f5; --ink: #14212b; --muted: #6b7c88; --line: #d5dee4; --bubble: #e8eef2; --bad: #c0392b;
          --flow: linear-gradient(90deg, #1f6fe0, #17b58a); color-scheme: light; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0e171d; --side: #0a1217; --ink: #e6eef3; --muted: #8a9ba6; --line: #243540; --bubble: #17242d; --bad: #ff7b6b; color-scheme: dark; }
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html, body { height: 100%; margin: 0; }
  body { background: var(--bg); color: var(--ink); font: 16px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  button { font: inherit; color: inherit; }
  .app { height: 100%; display: flex; }
  .side { width: 270px; flex: none; background: var(--side); border-right: 1px solid var(--line); display: flex; flex-direction: column;
          padding: 12px; padding-top: calc(12px + env(safe-area-inset-top, 0px)); padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }
  .brand { font-weight: 800; font-size: 19px; padding: 2px 6px 10px; background: var(--flow); -webkit-background-clip: text; background-clip: text; color: transparent; width: max-content; }
  .newchat { border: 1px solid var(--line); background: var(--bg); border-radius: 10px; padding: 9px 12px; text-align: left; cursor: pointer; font-weight: 600; }
  .convs { flex: 1; overflow-y: auto; margin: 10px 0; }
  .conv { display: flex; align-items: center; border-radius: 8px; }
  .conv.on { background: var(--bubble); }
  .conv .nm { flex: 1; min-width: 0; text-align: left; background: transparent; border: 0; padding: 8px 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; font-size: 15px; }
  .conv .x { background: transparent; border: 0; color: var(--muted); cursor: pointer; padding: 6px 7px; border-radius: 6px; }
  .navs { display: grid; gap: 2px; border-top: 1px solid var(--line); padding-top: 8px; }
  .navs button { text-align: left; background: transparent; border: 0; padding: 8px 8px; border-radius: 8px; cursor: pointer; }
  .navs button.on, .navs button:hover { background: var(--bubble); }
  .scrim { display: none; }
  .main { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; padding-top: env(safe-area-inset-top, 0px); padding-bottom: env(safe-area-inset-bottom, 0px); }
  .top { display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid var(--line); }
  .top .ttl { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  select { background: var(--bg); color: var(--ink); border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px; font: inherit; font-size: 14px; }
  .icon { background: transparent; border: 0; cursor: pointer; font-size: 20px; padding: 4px 8px; border-radius: 8px; }
  .views { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .pane { flex: 1; overflow-y: auto; padding: 16px 18px; width: 100%; max-width: 780px; margin: 0 auto; }
  .m { margin: 0 0 20px; overflow-wrap: anywhere; }
  .m.user { display: flex; flex-direction: column; align-items: flex-end; }
  .m.user .mb { background: var(--bubble); padding: 10px 14px; border-radius: 16px; white-space: pre-wrap; max-width: 88%; }
  .mb p { margin: 0 0 10px; } .mb p:last-child { margin-bottom: 0; }
  .mb h2, .mb h3, .mb h4, .mb h5 { margin: 14px 0 6px; line-height: 1.25; }
  .mb ul, .mb ol { margin: 0 0 10px; padding-left: 24px; }
  .mb blockquote { margin: 0 0 10px; padding-left: 12px; border-left: 3px solid var(--line); color: var(--muted); }
  .mb hr { border: 0; border-top: 1px solid var(--line); margin: 12px 0; }
  .mb a { color: #2f7be8; }
  .mb code { font: 13.5px ui-monospace, Menlo, Consolas, monospace; background: var(--bubble); padding: 1px 5px; border-radius: 5px; }
  .codeblock { border: 1px solid var(--line); border-radius: 10px; margin: 0 0 12px; overflow: hidden; }
  .codeblock .hd { display: flex; justify-content: space-between; align-items: center; padding: 4px 8px 4px 12px; background: var(--bubble); font-size: 13px; color: var(--muted); }
  .codeblock pre { margin: 0; padding: 12px; overflow-x: auto; }
  .codeblock pre code { background: transparent; padding: 0; white-space: pre; }
  .tblwrap { overflow-x: auto; margin: 0 0 12px; }
  .mb table { border-collapse: collapse; font-size: 15px; }
  .mb th, .mb td { border: 1px solid var(--line); padding: 5px 10px; text-align: left; }
  .att-img { display: block; max-width: 100%; width: 320px; border-radius: 12px; margin-top: 8px; }
  .m.user .att-img { width: 200px; }
  .att-file { display: inline-block; margin: 8px 8px 0 0; padding: 6px 12px; border: 1px solid var(--line); border-radius: 9px; color: var(--ink); text-decoration: none; }
  .toolchip { display: inline-block; font-size: 13px; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 1px 10px; margin: 6px 6px 0 0; }
  .src { font-size: 14px; color: var(--muted); margin-top: 6px; } .src a { color: inherit; margin-right: 10px; }
  .mact { display: flex; gap: 6px; margin-top: 6px; }
  .hello { text-align: center; margin-top: 12vh; } .hello h1 { font-size: 26px; margin: 0 0 16px; }
  .sug { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .sug button { border: 1px solid var(--line); background: transparent; border-radius: 999px; padding: 7px 14px; cursor: pointer; font-size: 14px; }
  .composer { width: 100%; max-width: 780px; margin: 0 auto; padding: 8px 18px 14px; }
  .prev { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
  .prev .pv { position: relative; } .prev img { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; display: block; }
  .prev button { position: absolute; top: -6px; right: -6px; border: 0; border-radius: 50%; width: 20px; height: 20px; background: var(--ink); color: var(--bg); cursor: pointer; line-height: 20px; padding: 0; }
  .box { display: flex; align-items: flex-end; gap: 8px; border: 1px solid var(--line); border-radius: 18px; padding: 8px 8px 8px 12px; }
  .box:focus-within { border-color: #1f6fe0; }
  .box textarea { flex: 1; resize: none; border: 0; outline: 0; background: transparent; color: var(--ink); font: inherit; max-height: 40vh; padding: 6px 0; }
  .box textarea::placeholder { color: var(--muted); }
  .opts { margin-top: 6px; }
  .chipbtn { border: 1px solid var(--line); background: transparent; border-radius: 999px; padding: 3px 12px; font-size: 13px; color: var(--muted); cursor: pointer; }
  .chipbtn.on { color: var(--ink); border-color: #1f6fe0; }
  button.go { border: 0; background: var(--flow); color: #fff; font-weight: 600; padding: 8px 16px; border-radius: 12px; cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  button:focus-visible, textarea:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible { outline: 2px solid #1f6fe0; outline-offset: 2px; }
  input.txtin { flex: 1; border: 0; outline: 0; background: transparent; color: var(--ink); font: inherit; padding: 6px 0; }
  .area { width: 100%; border: 1px solid var(--line); border-radius: 10px; background: transparent; color: var(--ink); font: inherit; padding: 10px; resize: vertical; }
  .sec { margin: 16px 0 6px; font-size: 15px; }
  .chk { display: flex; gap: 8px; align-items: center; margin: 12px 0; }
  .chip { display: inline-block; padding: 1px 10px; border-radius: 999px; background: var(--bubble); font-size: 13px; font-weight: 600; }
  details.thought { border-bottom: 1px solid var(--line); padding: 8px 0; } details.thought summary { cursor: pointer; overflow-wrap: anywhere; }
  @media (max-width: 859px) {
    .side { position: fixed; inset: 0 auto 0 0; z-index: 20; transform: translateX(-100%); transition: transform .2s; width: 82%; max-width: 300px; }
    .side.open { transform: none; }
    .scrim.show { display: block; position: fixed; inset: 0; background: rgba(0, 0, 0, .4); z-index: 10; }
  }
  @media (min-width: 860px) { #menu { display: none; } }
  .sub { color: var(--muted); font-size: 14px; }
  .btn { border: 1px solid var(--line); background: transparent; color: var(--ink); font: inherit; font-size: 14px; padding: 4px 10px; border-radius: 8px; cursor: pointer; }
  .row { display: flex; gap: 10px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .row .main { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .row .sub { color: var(--muted); font-size: 14px; }
  .row.done .t { text-decoration: line-through; color: var(--muted); }
  .empty { color: var(--muted); padding: 10px 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; margin-top: 10px; }
  .card { border: 1px solid var(--line); border-radius: 12px; padding: 8px; font-size: 14px; overflow-wrap: anywhere; }
  .card img { width: 100%; border-radius: 8px; display: block; margin-bottom: 6px; }
  .card .acts { display: flex; gap: 6px; margin-top: 6px; }
  .addrow { display: flex; gap: 10px; border-bottom: 2px solid transparent; border-image: var(--flow) 1; padding-bottom: 8px; margin-bottom: 6px; }

</style>
</head>
<body>
<div class="app">
  <aside class="side" id="side">
    <div class="brand">Novion</div>
    <button class="newchat" id="newChat" type="button">+ New chat</button>
    <div class="convs" id="convList"></div>
    <nav class="navs">
      <button data-view="mind" type="button">Mind</button>
      <button data-view="tasks" type="button">Tasks</button>
      <button data-view="lib" type="button">Library</button>
      <button data-view="auto" type="button">Automations</button>
      <button data-view="settings" type="button">Settings</button>
    </nav>
  </aside>
  <div class="scrim" id="scrim"></div>
  <section class="main">
    <header class="top">
      <button class="icon" id="menu" type="button" aria-label="Menu">&#9776;</button>
      <div class="ttl" id="ttl">New chat</div>
      <select id="model" aria-label="Model">
        <option value="sonnet">Sonnet 5.5</option><option value="opus">Opus 5.5</option><option value="haiku">Haiku 5.5</option>
      </select>
    </header>
    <div class="views">
      <main id="v-chat" class="pane" aria-live="polite"><div id="msgs"></div></main>
      <main id="v-mind" class="pane" hidden>
        <button class="btn" id="mindRefresh" type="button">Refresh</button>
        <div id="mindBox"></div>
      </main>
      <main id="v-tasks" class="pane" hidden>
        <div class="addrow"><input class="txtin" id="newTask" placeholder="Add a task"><button class="go" id="addTask" type="button">Add</button></div>
        <div id="taskList"></div>
      </main>
      <main id="v-lib" class="pane" hidden><div id="libGrid"></div></main>
      <main id="v-auto" class="pane" hidden><div id="autoList"></div></main>
      <main id="v-settings" class="pane" hidden>
        <h3 class="sec">Custom instructions</h3>
        <textarea class="area" id="custom" rows="5" placeholder="Anything Novion should always know or do"></textarea>
        <label class="chk"><input type="checkbox" id="persona"> NovaMind persona (aura, thought log, engrams)</label>
        <div><button class="go" id="saveSet" type="button">Save</button> <span class="row-sub" id="setMsg"></span></div>
        <p class="sub">This site has no login of its own. Put it behind Cloudflare Access so only you can open it.</p>
      </main>
      <div class="composer" id="composer">
        <div class="prev" id="prev"></div>
        <div class="box">
          <button class="icon" id="attach" type="button" aria-label="Attach image">&#128206;</button>
          <input type="file" id="file" accept="image/*" multiple hidden>
          <textarea id="input" rows="1" placeholder="Message Novion"></textarea>
          <button class="go" id="send" type="button">Send</button>
        </div>
        <div class="opts"><button class="chipbtn" id="webBtn" type="button">Web search: off</button></div>
      </div>
    </div>
  </section>
</div>
<script>
  var NL = String.fromCharCode(10), BT = String.fromCharCode(96), SEP = NL + NL;
  function $(id) { return document.getElementById(id); }
  var st = { conv: null, convTitle: "New chat", view: "chat", streaming: false, ctrl: null, web: false, pending: [] };
  var msgsEl = $("msgs"), input = $("input"), sendBtn = $("send"), modelSel = $("model");
  var VIEWS = ["chat", "mind", "tasks", "lib", "auto", "settings"];
  var TITLES = { mind: "Mind", tasks: "Tasks", lib: "Library", auto: "Automations", settings: "Settings" };
  var SUGGEST = ["Make an image of a neon city at dusk", "Add a task: renew my car registration", "Write a one-page business plan as a file", "Every morning at 8, make me a task list for the day"];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function post(path, body) { return fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json(); }); }
  function when(ms) { return new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); }

  // ---- Markdown (small, safe: builds DOM nodes, never innerHTML) ----
  function inline(parent, s) {
    var i = 0, buf = "";
    function flush() { if (buf) { parent.appendChild(document.createTextNode(buf)); buf = ""; } }
    while (i < s.length) {
      var c = s.charAt(i), j;
      if (c === BT) { j = s.indexOf(BT, i + 1); if (j > i) { flush(); parent.appendChild(el("code", "", s.slice(i + 1, j))); i = j + 1; continue; } }
      if (c === "*" && s.charAt(i + 1) === "*") { j = s.indexOf("**", i + 2); if (j > i + 2) { flush(); var b = el("strong"); inline(b, s.slice(i + 2, j)); parent.appendChild(b); i = j + 2; continue; } }
      if (c === "*" && s.charAt(i + 1) !== " " && s.charAt(i + 1) !== "*") { j = s.indexOf("*", i + 1); if (j > i + 1) { flush(); var em = el("em"); inline(em, s.slice(i + 1, j)); parent.appendChild(em); i = j + 1; continue; } }
      if (c === "[") {
        var m1 = s.indexOf("](", i), m2 = m1 > i ? s.indexOf(")", m1) : -1;
        if (m2 > m1) {
          var u = s.slice(m1 + 2, m2);
          if (u.indexOf("https://") === 0 || u.indexOf("http://") === 0) {
            flush(); var a = el("a"); a.href = u; a.target = "_blank"; a.rel = "noopener"; inline(a, s.slice(i + 1, m1)); parent.appendChild(a); i = m2 + 1; continue;
          }
        }
      }
      buf += c; i++;
    }
    flush();
  }
  function isBullet(t) { var c = t.charAt(0); return (c === "-" || c === "*" || c === "+") && t.charAt(1) === " "; }
  function isNum(t) { var k = 0; while (k < t.length && t.charAt(k) >= "0" && t.charAt(k) <= "9") k++; return k > 0 && t.charAt(k) === "." && t.charAt(k + 1) === " "; }
  function cells(line) { var parts = line.trim().split("|"); if (parts[0].trim() === "") parts.shift(); if (parts.length && parts[parts.length - 1].trim() === "") parts.pop(); return parts.map(function (x) { return x.trim(); }); }
  function codeBlock(lang, code) {
    var box = el("div", "codeblock"), hd = el("div", "hd"), cp = el("button", "btn", "Copy");
    hd.appendChild(el("span", "", lang || "code")); hd.appendChild(cp);
    cp.addEventListener("click", function () { navigator.clipboard.writeText(code).then(function () { cp.textContent = "Copied"; setTimeout(function () { cp.textContent = "Copy"; }, 1200); }); });
    var pre = el("pre"); pre.appendChild(el("code", "", code));
    box.appendChild(hd); box.appendChild(pre); return box;
  }
  function md(root, src) {
    root.textContent = "";
    var lines = src.split(NL), i = 0, para = [], FENCE = BT + BT + BT;
    function flushPara() { if (para.length) { var p = el("p"); inline(p, para.join(" ")); root.appendChild(p); para = []; } }
    while (i < lines.length) {
      var t = lines[i].trim();
      if (t.indexOf(FENCE) === 0) {
        flushPara(); var lang = t.slice(3).trim(), code = []; i++;
        while (i < lines.length && lines[i].trim().indexOf(FENCE) !== 0) { code.push(lines[i]); i++; }
        i++; root.appendChild(codeBlock(lang, code.join(NL))); continue;
      }
      if (!t) { flushPara(); i++; continue; }
      var h = 0; while (h < t.length && t.charAt(h) === "#") h++;
      if (h > 0 && h <= 4 && t.charAt(h) === " ") { flushPara(); var hd = el("h" + (h + 1)); inline(hd, t.slice(h + 1)); root.appendChild(hd); i++; continue; }
      if (t === "---" || t === "***") { flushPara(); root.appendChild(el("hr")); i++; continue; }
      if (t.charAt(0) === ">") {
        flushPara(); var q = [];
        while (i < lines.length && lines[i].trim().charAt(0) === ">") { q.push(lines[i].trim().slice(1).trim()); i++; }
        var bq = el("blockquote"); inline(bq, q.join(" ")); root.appendChild(bq); continue;
      }
      if (isBullet(t) || isNum(t)) {
        flushPara(); var ordered = isNum(t), list = el(ordered ? "ol" : "ul");
        while (i < lines.length) {
          var lt = lines[i].trim();
          if (!(ordered ? isNum(lt) : isBullet(lt))) break;
          var li = el("li"); inline(li, ordered ? lt.slice(lt.indexOf(". ") + 2) : lt.slice(2)); list.appendChild(li); i++;
        }
        root.appendChild(list); continue;
      }
      if (t.charAt(0) === "|" && i + 1 < lines.length && lines[i + 1].indexOf("---") >= 0 && lines[i + 1].indexOf("|") >= 0) {
        flushPara(); var tb = el("table"), head = cells(t), tr = el("tr");
        head.forEach(function (c) { var th = el("th"); inline(th, c); tr.appendChild(th); }); tb.appendChild(tr); i += 2;
        while (i < lines.length && lines[i].trim().charAt(0) === "|") {
          var row = el("tr"); cells(lines[i]).forEach(function (c) { var td = el("td"); inline(td, c); row.appendChild(td); }); tb.appendChild(row); i++;
        }
        var wrap = el("div", "tblwrap"); wrap.appendChild(tb); root.appendChild(wrap); continue;
      }
      para.push(t); i++;
    }
    flushPara();
  }

  // ---- Messages ----
  function addAtts(parent, list) {
    (list || []).forEach(function (a) {
      if (a.kind === "image") {
        var link = el("a"); link.href = "/api/assets/" + a.id; link.target = "_blank";
        var img = el("img", "att-img"); img.src = "/api/assets/" + a.id; img.alt = a.name; link.appendChild(img); parent.appendChild(link);
      } else { var f = el("a", "att-file", "Download " + a.name); f.href = "/api/assets/" + a.id + "?download=1"; parent.appendChild(f); }
    });
  }
  function renderSources(m, list) {
    m.src.textContent = ""; if (!list || !list.length) return;
    m.src.appendChild(document.createTextNode("Sources: "));
    list.slice(0, 8).forEach(function (s, k) { var a = el("a", "", (k + 1) + ". " + s.title.slice(0, 40)); a.href = s.url; a.target = "_blank"; a.rel = "noopener"; m.src.appendChild(a); });
  }
  function nearBottom() { var p = $("v-chat"); return p.scrollHeight - p.scrollTop - p.clientHeight < 160; }
  function scrollEnd() { var p = $("v-chat"); p.scrollTop = p.scrollHeight; }
  function draw(m) {
    if (m.role === "user") { m.body.textContent = m.text; return; }
    if (!m.text && m.pending) { m.body.textContent = "Thinking..."; return; }
    md(m.body, m.text);
  }
  function addMsg(role, text) {
    var root = el("div", "m " + role), body = el("div", "mb");
    var m = { root: root, body: body, atts: el("div"), chips: el("div"), src: el("div", "src"), foot: el("div", "mact"), text: text || "", role: role, pending: false };
    root._m = m;
    [body, m.atts, m.chips, m.src, m.foot].forEach(function (n) { root.appendChild(n); });
    draw(m); msgsEl.appendChild(root); scrollEnd(); return m;
  }
  function schedule(m) {
    if (m.raf) return;
    m.raf = requestAnimationFrame(function () { m.raf = 0; var stick = nearBottom(); draw(m); if (stick) scrollEnd(); });
  }
  function refreshActions() {
    var all = msgsEl.querySelectorAll(".m.assistant");
    all.forEach(function (r, idx) {
      var m = r._m; if (m.pending) return; m.foot.textContent = "";
      var c = el("button", "btn", "Copy");
      c.addEventListener("click", function () { navigator.clipboard.writeText(m.text).then(function () { c.textContent = "Copied"; setTimeout(function () { c.textContent = "Copy"; }, 1200); }); });
      m.foot.appendChild(c);
      if (idx === all.length - 1) { var rt = el("button", "btn", "Retry"); rt.addEventListener("click", function () { r.remove(); send(true); }); m.foot.appendChild(rt); }
    });
  }
  function showHello() {
    if (msgsEl.children.length) return;
    var h = el("div", "hello"); h.appendChild(el("h1", "", "What can I help with?"));
    var box = el("div", "sug");
    SUGGEST.forEach(function (s) { var b = el("button", "", s); b.addEventListener("click", function () { input.value = s; grow(); input.focus(); }); box.appendChild(b); });
    h.appendChild(box); msgsEl.appendChild(h);
  }
  function clearHello() { var h = msgsEl.querySelector(".hello"); if (h) h.remove(); }
  function grow() { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; }

  // ---- Sending and streaming ----
  function onEvent(ev, a) {
    if (ev.type === "conv") st.conv = ev.id;
    else if (ev.type === "title") setTitle(ev.title);
    else if (ev.type === "delta") { a.pending = false; a.text += ev.t; schedule(a); }
    else if (ev.type === "tool") a.chips.appendChild(el("span", "toolchip", (ev.ok ? "Used " : "Failed ") + ev.name.split("_").join(" ")));
    else if (ev.type === "attach") addAtts(a.atts, [ev.attachment]);
    else if (ev.type === "sources") renderSources(a, ev.sources);
    else if (ev.type === "error") { a.pending = false; a.text += (a.text ? SEP : "") + "Error: " + ev.message; schedule(a); }
  }
  async function send(regen) {
    if (st.streaming) { if (st.ctrl) st.ctrl.abort(); return; }
    var text = input.value.trim(), imgs = regen ? [] : st.pending.slice();
    if (!regen && !text && !imgs.length) return;
    clearHello();
    if (!regen) {
      var u = addMsg("user", text);
      imgs.forEach(function (im) { var pic = el("img", "att-img"); pic.src = im.url; u.atts.appendChild(pic); });
      input.value = ""; grow(); st.pending = []; renderPrev();
    }
    var a = addMsg("assistant", ""); a.pending = true; draw(a);
    st.streaming = true; sendBtn.textContent = "Stop"; st.ctrl = new AbortController();
    try {
      var res = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json" }, signal: st.ctrl.signal,
        body: JSON.stringify({ conv_id: st.conv, message: text, images: imgs.map(function (x) { return { mime: x.mime, data: x.data }; }), model: modelSel.value, web: st.web, regenerate: !!regen })
      });
      if (!res.ok || !res.body) { var er = await res.json().catch(function () { return {}; }); throw new Error(er.error || "Request failed"); }
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
      while (true) {
        var r = await reader.read(); if (r.done) break;
        buf += dec.decode(r.value, { stream: true });
        var k;
        while ((k = buf.indexOf(SEP)) >= 0) {
          var raw = buf.slice(0, k); buf = buf.slice(k + 2);
          if (raw.indexOf("data:") === 0) { try { onEvent(JSON.parse(raw.slice(5).trim()), a); } catch (e) {} }
        }
      }
    } catch (e) { if (e.name !== "AbortError") onEvent({ type: "error", message: e.message }, a); }
    a.pending = false; if (!a.text) a.text = "(stopped)"; draw(a);
    st.streaming = false; sendBtn.textContent = "Send"; refreshActions(); refreshConvs();
  }
  sendBtn.addEventListener("click", function () { send(false); });
  input.addEventListener("input", grow);
  input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(false); } });

  // ---- Image attach ----
  function renderPrev() {
    var box = $("prev"); box.textContent = "";
    st.pending.forEach(function (im, idx) {
      var w = el("div", "pv"), img = el("img"); img.src = im.url; w.appendChild(img);
      var x = el("button", "", "x"); x.addEventListener("click", function () { st.pending.splice(idx, 1); renderPrev(); }); w.appendChild(x); box.appendChild(w);
    });
  }
  $("attach").addEventListener("click", function () { $("file").click(); });
  $("file").addEventListener("change", function () {
    Array.prototype.slice.call(this.files, 0, 3 - st.pending.length).forEach(function (f) {
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var s = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          var url = c.toDataURL("image/jpeg", 0.85);
          st.pending.push({ mime: "image/jpeg", data: url.slice(url.indexOf(",") + 1), url: url }); renderPrev();
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
    });
    this.value = "";
  });
  $("webBtn").addEventListener("click", function () { st.web = !st.web; this.className = "chipbtn" + (st.web ? " on" : ""); this.textContent = "Web search: " + (st.web ? "on" : "off"); });

  // ---- Conversations and views ----
  function setTitle(t) { st.convTitle = t; if (st.view === "chat") $("ttl").textContent = t; }
  function closeDrawer() { $("side").classList.remove("open"); $("scrim").classList.remove("show"); }
  $("menu").addEventListener("click", function () { $("side").classList.add("open"); $("scrim").classList.add("show"); });
  $("scrim").addEventListener("click", closeDrawer);
  function setView(v) {
    st.view = v;
    VIEWS.forEach(function (k) { $("v-" + k).hidden = k !== v; });
    $("composer").hidden = v !== "chat";
    $("ttl").textContent = v === "chat" ? st.convTitle : TITLES[v];
    document.querySelectorAll(".navs button").forEach(function (b) { b.className = b.getAttribute("data-view") === v ? "on" : ""; });
    if (v === "tasks") loadTasks(); if (v === "lib") loadLib(); if (v === "auto") loadAuto(); if (v === "mind") loadMind(); if (v === "settings") loadSettings();
  }
  document.querySelectorAll(".navs button").forEach(function (b) { b.addEventListener("click", function () { setView(b.getAttribute("data-view")); closeDrawer(); }); });
  function newChat() { st.conv = null; setTitle("New chat"); msgsEl.textContent = ""; showHello(); setView("chat"); closeDrawer(); input.focus(); }
  $("newChat").addEventListener("click", newChat);
  async function loadConv(id) {
    var d = await (await fetch("/api/convs/" + id)).json(); if (d.error) return;
    st.conv = id; msgsEl.textContent = ""; setTitle(d.conv.title);
    d.messages.forEach(function (x) { var m = addMsg(x.role, x.content); addAtts(m.atts, x.attachments); if (x.meta && x.meta.sources) renderSources(m, x.meta.sources); });
    refreshActions(); setView("chat"); closeDrawer(); scrollEnd(); refreshConvs();
  }
  async function refreshConvs() {
    var d = await (await fetch("/api/convs")).json(), box = $("convList"); box.textContent = "";
    (d.convs || []).forEach(function (c) {
      var row = el("div", "conv" + (c.id === st.conv ? " on" : ""));
      var nm = el("button", "nm", c.title); nm.addEventListener("click", function () { loadConv(c.id); });
      var ed = el("button", "x", "✎"); ed.title = "Rename";
      ed.addEventListener("click", async function () { var t = prompt("Rename chat", c.title); if (t) { await post("/api/convs/rename", { id: c.id, title: t }); if (c.id === st.conv) setTitle(t); refreshConvs(); } });
      var dl = el("button", "x", "×"); dl.title = "Delete";
      dl.addEventListener("click", async function () { if (confirm("Delete this chat?")) { await post("/api/convs/delete", { id: c.id }); if (c.id === st.conv) newChat(); refreshConvs(); } });
      row.appendChild(nm); row.appendChild(ed); row.appendChild(dl); box.appendChild(row);
    });
  }

  // ---- Settings and Mind ----
  async function loadSettings() {
    var s = await (await fetch("/api/settings")).json();
    $("custom").value = s.custom || ""; $("persona").checked = !!s.persona; modelSel.value = s.model;
  }
  $("saveSet").addEventListener("click", async function () {
    await post("/api/settings", { custom: $("custom").value, persona: $("persona").checked, model: modelSel.value });
    $("setMsg").textContent = "Saved"; setTimeout(function () { $("setMsg").textContent = ""; }, 1500);
  });
  modelSel.addEventListener("change", function () { post("/api/settings", { model: modelSel.value }); });
  async function loadMind() {
    var d = await (await fetch("/api/mind")).json(), box = $("mindBox"); box.textContent = "";
    box.appendChild(el("h3", "sec", "Thought log"));
    if (!d.thoughts || !d.thoughts.length) box.appendChild(el("div", "empty", "Nothing yet. With the persona on, each reply logs a reading here."));
    (d.thoughts || []).forEach(function (t) {
      var det = el("details", "thought"), sum = el("summary");
      sum.appendChild(el("span", "chip", t.aura || "?")); sum.appendChild(document.createTextNode(" " + (t.collapsed || t.subconscious || "")));
      det.appendChild(sum); det.appendChild(el("div", "sub", when(t.ts) + " - you said: " + (t.user_text || "")));
      if (t.subconscious) det.appendChild(el("div", "", "Subconscious: " + t.subconscious));
      var hyp = []; try { hyp = JSON.parse(t.hypotheses || "[]"); } catch (e) {}
      hyp.forEach(function (h) { det.appendChild(el("div", "sub", "Hypothesis: " + h)); });
      box.appendChild(det);
    });
    box.appendChild(el("h3", "sec", "Engrams (long-term memory)"));
    if (!d.engrams || !d.engrams.length) box.appendChild(el("div", "empty", "No engrams yet."));
    (d.engrams || []).forEach(function (g) {
      var row = el("div", "row"), main = el("div", "main");
      main.appendChild(el("span", "chip", g.kind)); main.appendChild(document.createTextNode(" " + g.content));
      var del = el("button", "btn", "Delete"); del.addEventListener("click", async function () { await post("/api/engrams/delete", { id: g.id }); loadMind(); });
      row.appendChild(main); row.appendChild(del); box.appendChild(row);
    });
  }
  $("mindRefresh").addEventListener("click", loadMind);

  // ---- Tasks ----
  async function loadTasks() {
    var d = await (await fetch("/api/tasks")).json(), box = document.getElementById("taskList");
    box.textContent = "";
    if (!d.tasks || !d.tasks.length) { box.appendChild(el("div", "empty", "No tasks yet. Add one here or ask Novion.")); return; }
    d.tasks.forEach(function (t) {
      var row = el("div", "row" + (t.status === "done" ? " done" : ""));
      var chk = el("button", "btn", t.status === "done" ? "Undo" : "Done");
      chk.addEventListener("click", async function () { await post("/api/tasks/toggle", { id: t.id }); loadTasks(); });
      var main = el("div", "main"); main.appendChild(el("div", "t", t.title));
      if (t.due) main.appendChild(el("div", "sub", "Due " + when(t.due)));
      if (t.notes) main.appendChild(el("div", "sub", t.notes));
      var del = el("button", "btn", "Delete");
      del.addEventListener("click", async function () { await post("/api/tasks/delete", { id: t.id }); loadTasks(); });
      row.appendChild(chk); row.appendChild(main); row.appendChild(del); box.appendChild(row);
    });
  }
  document.getElementById("addTask").addEventListener("click", async function () {
    var f = document.getElementById("newTask"); var v = f.value.trim(); if (!v) return;
    await post("/api/tasks/add", { title: v }); f.value = ""; loadTasks();
  });

  // ---- Library ----
  async function loadLib() {
    var d = await (await fetch("/api/assets")).json(), box = document.getElementById("libGrid");
    box.textContent = "";
    if (!d.assets || !d.assets.length) { box.appendChild(el("div", "empty", "Nothing here yet. Ask Novion to make an image or a file.")); return; }
    var grid = el("div", "grid");
    d.assets.forEach(function (a) {
      var card = el("div", "card");
      if (a.kind === "image") { var img = el("img"); img.src = "/api/assets/" + a.id; img.alt = a.name; card.appendChild(img); }
      card.appendChild(el("div", "", a.name));
      var acts = el("div", "acts");
      var open = el("a", "btn", "Open"); open.href = "/api/assets/" + a.id; open.target = "_blank";
      var dl = el("a", "btn", "Save"); dl.href = "/api/assets/" + a.id + "?download=1";
      var del = el("button", "btn", "Delete");
      del.addEventListener("click", async function () { await post("/api/assets/delete", { id: a.id }); loadLib(); });
      acts.appendChild(open); acts.appendChild(dl); acts.appendChild(del); card.appendChild(acts); grid.appendChild(card);
    });
    box.appendChild(grid);
  }

  // ---- Automations ----
  async function loadAuto() {
    var d = await (await fetch("/api/automations")).json(), box = document.getElementById("autoList");
    box.textContent = "";
    if (!d.automations || !d.automations.length) { box.appendChild(el("div", "empty", "No automations. Try: Every morning at 8 make me a task list for the day.")); return; }
    d.automations.forEach(function (a) {
      var row = el("div", "row");
      var main = el("div", "main"); main.appendChild(el("div", "t", a.name + (a.enabled ? "" : " (paused)")));
      main.appendChild(el("div", "sub", a.desc + (a.enabled && a.next_run ? " - next " + when(a.next_run) : "")));
      if (a.last_run) main.appendChild(el("div", "sub", "Last ran " + when(a.last_run) + " (" + a.runs + " runs)"));
      var runb = el("button", "btn", "Run now");
      runb.addEventListener("click", async function () { runb.disabled = true; runb.textContent = "Running..."; await post("/api/automations/run", { id: a.id }); loadAuto(); });
      var tg = el("button", "btn", a.enabled ? "Pause" : "Resume");
      tg.addEventListener("click", async function () { await post("/api/automations/toggle", { id: a.id }); loadAuto(); });
      var del = el("button", "btn", "Delete");
      del.addEventListener("click", async function () { await post("/api/automations/delete", { id: a.id }); loadAuto(); });
      row.appendChild(main); row.appendChild(runb); row.appendChild(tg); row.appendChild(del); box.appendChild(row);
    });
  }



  setView("chat"); showHello(); refreshConvs(); loadSettings();
</script>
</body>
</html>`;

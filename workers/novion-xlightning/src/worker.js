// Novion XLightning — chat + Bot Runner + Secrets vault, built for Tools + Bots.
// Backed by Novion's own API (hardwired key as a Worker secret).

const BASE = "/xlightning";
const NOVION_API_URL = "https://api.novion.currentflo.com/v1/chat/completions";
const MAX_TOOL_LOOPS_CHAT = 6;
const MAX_TOOL_LOOPS_BOT = 12;

function json(data, status) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { "content-type": "application/json" } });
}
function html(body) {
  return new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hashHex(algo, text) {
  const buf = await crypto.subtle.digest(algo, new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function getCookie(req, name) {
  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(name + "=([^;]+)"));
  return match ? match[1] : null;
}
async function requireSession(req, env) {
  const expected = await sha256Hex(env.XL_ADMIN_KEY);
  const cookieVal = getCookie(req, "xl_session");
  if (cookieVal && cookieVal === expected) return true;
  const auth = req.headers.get("authorization") || "";
  if (auth === "Bearer " + env.XL_ADMIN_KEY) return true;
  return false;
}

const TOOL_SPECS = [{"name":"web_fetch","desc":"Fetch a web page and return its visible text. Can reference a stored secret in the url as {{secret:NAME}}.","args":[{"n":"url","t":"text","p":"https://example.com"}]},{"name":"http_request","desc":"Make a generic HTTP request to any API. Reference a stored secret in url/headers/body as {{secret:NAME}} — never paste real key values here.","args":[{"n":"url","t":"text","p":"https://api.example.com/..."},{"n":"method","t":"text","p":"GET"},{"n":"headers","t":"text","p":"{\"Authorization\":\"Bearer {{secret:my_api_key}}\"} (optional, JSON)"},{"n":"body","t":"text","p":"optional request body"}]},{"name":"calculator","desc":"Evaluate an arithmetic expression","args":[{"n":"expression","t":"text","p":"2 * (3 + 4)"}]},{"name":"datetime_now","desc":"Current date/time (UTC, ISO 8601)","args":[]},{"name":"unix_to_date","desc":"Convert a unix timestamp (seconds) to an ISO date","args":[{"n":"timestamp","t":"number","p":"1765000000"}]},{"name":"date_to_unix","desc":"Convert an ISO date string to a unix timestamp (seconds)","args":[{"n":"date","t":"text","p":"2026-12-06T00:00:00Z"}]},{"name":"uuid","desc":"Generate a random UUID","args":[]},{"name":"random_number","desc":"Random integer between min and max (inclusive)","args":[{"n":"min","t":"number","p":"1"},{"n":"max","t":"number","p":"100"}]},{"name":"hash_text","desc":"Hash text with SHA-1/256/384/512","args":[{"n":"text","t":"text","p":"hello"},{"n":"algo","t":"text","p":"SHA-256"}]},{"name":"base64_encode","desc":"Base64-encode text","args":[{"n":"text","t":"text","p":"hello"}]},{"name":"base64_decode","desc":"Base64-decode text","args":[{"n":"text","t":"text","p":"aGVsbG8="}]},{"name":"url_encode","desc":"URL-encode text","args":[{"n":"text","t":"text","p":"hello world"}]},{"name":"url_decode","desc":"URL-decode text","args":[{"n":"text","t":"text","p":"hello%20world"}]},{"name":"json_format","desc":"Pretty-print a JSON string","args":[{"n":"text","t":"text","p":"{\"a\":1}"}]},{"name":"json_extract","desc":"Extract a value from JSON by dot path (e.g. a.b.0.c)","args":[{"n":"json","t":"text","p":"{\"a\":{\"b\":[1,2]}}"},{"n":"path","t":"text","p":"a.b.0"}]},{"name":"regex_extract","desc":"Extract all matches of a regex from text","args":[{"n":"text","t":"text","p":"..."},{"n":"pattern","t":"text","p":"\\\\d+"}]},{"name":"text_stats","desc":"Word/character/line counts for text","args":[{"n":"text","t":"text","p":"..."}]},{"name":"case_convert","desc":"Convert text case: upper, lower, title, snake, camel","args":[{"n":"text","t":"text","p":"hello world"},{"n":"mode","t":"text","p":"snake"}]},{"name":"lorem_ipsum","desc":"Generate placeholder paragraphs","args":[{"n":"paragraphs","t":"number","p":"2"}]},{"name":"qr_code","desc":"Get a QR code image URL encoding the given text","args":[{"n":"text","t":"text","p":"https://currentflo.com"}]},{"name":"weather","desc":"Current weather for a latitude/longitude (no key needed)","args":[{"n":"latitude","t":"number","p":"45.26"},{"n":"longitude","t":"number","p":"-122.58"}]},{"name":"currency_convert","desc":"Convert an amount between currencies (ECB rates)","args":[{"n":"amount","t":"number","p":"100"},{"n":"from","t":"text","p":"USD"},{"n":"to","t":"text","p":"EUR"}]},{"name":"ip_lookup","desc":"Geolocate/info-lookup an IP address","args":[{"n":"ip","t":"text","p":"8.8.8.8"}]},{"name":"unit_convert","desc":"Convert between units (length: m/km/mi/ft/in; weight: kg/lb/g/oz; temp: c/f/k)","args":[{"n":"value","t":"number","p":"10"},{"n":"from","t":"text","p":"km"},{"n":"to","t":"text","p":"mi"}]},{"name":"color_convert","desc":"Convert a hex color to RGB and HSL","args":[{"n":"hex","t":"text","p":"#2dd4bf"}]},{"name":"remember","desc":"Save a value under a key in persistent memory (plain, not a secret — use the Secrets tab for API keys)","args":[{"n":"key","t":"text","p":"project_name"},{"n":"value","t":"text","p":"..."}]},{"name":"recall","desc":"Read back a value saved with remember","args":[{"n":"key","t":"text","p":"project_name"}]},{"name":"list_memory","desc":"List all keys currently in memory","args":[]},{"name":"list_secrets","desc":"List the NAMES of stored secrets (never their values) that can be referenced in http_request/web_fetch as {{secret:NAME}}","args":[]},{"name":"create_bot","desc":"Create a named bot. A bot with trigger_phrases becomes a Bot Runner: when a chat message contains one of its triggers, its workflow executes step-by-step instead of normal chat.","args":[{"n":"name","t":"text","p":"shopify-builder"},{"n":"goal","t":"text","p":"Build a complete launch-ready store page"},{"n":"trigger_phrases","t":"text","p":"build my store, make me a store (comma-separated, optional)"},{"n":"allowed_tools","t":"text","p":"web_fetch,http_request,qr_code (comma-separated, blank = all tools)"},{"n":"workflow","t":"text","p":"1. Research with web_fetch\\n2. ...\\n3. ... (numbered steps, optional)"},{"n":"schedule_minutes","t":"number","p":"1440 (optional — runs automatically on a timer too)"}]},{"name":"list_bots","desc":"List existing bots and their trigger phrases / workflow","args":[]},{"name":"run_bot","desc":"Run a named bot's workflow right now","args":[{"n":"name","t":"text","p":"shopify-builder"}]},{"name":"delete_bot","desc":"Delete a bot by name","args":[{"n":"name","t":"text","p":"shopify-builder"}]}];

// ---------------- Secrets ----------------

async function substituteSecrets(env, text) {
  if (!text || typeof text !== "string" || text.indexOf("{{secret:") === -1) return text;
  const names = new Set();
  const re = /\{\{secret:([a-zA-Z0-9_\-]+)\}\}/g;
  let m;
  while ((m = re.exec(text))) names.add(m[1]);
  let out = text;
  for (const name of names) {
    const row = await env.DB.prepare("SELECT value FROM xl_secrets WHERE name=?").bind(name).first();
    out = out.split("{{secret:" + name + "}}").join(row ? row.value : "");
  }
  return out;
}

// ---------------- Tools ----------------

function safeEvalArithmetic(expr) {
  if (!/^[0-9+\-*/().\s%.]+$/.test(expr)) throw new Error("Only numbers and + - * / % ( ) are allowed");
  return Function('"use strict"; return (' + expr + ")")();
}

function titleCase(s) { return s.replace(/\w\S*/g, (t) => t[0].toUpperCase() + t.slice(1).toLowerCase()); }
function snakeCase(s) { return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); }
function camelCase(s) {
  const parts = s.trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return parts.map((p, i) => (i === 0 ? p : p[0].toUpperCase() + p.slice(1))).join("");
}

function toCelsius(v, unit) { return unit === "f" ? (v - 32) * 5 / 9 : unit === "k" ? v - 273.15 : v; }
function fromCelsius(v, unit) { return unit === "f" ? v * 9 / 5 + 32 : unit === "k" ? v + 273.15 : v; }

const LENGTH_TO_M = { m: 1, km: 1000, mi: 1609.344, ft: 0.3048, in: 0.0254, cm: 0.01, yd: 0.9144 };
const WEIGHT_TO_KG = { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.028349523125 };

function hexToRgb(hex) {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function getPath(obj, path) {
  const parts = path.split(".").filter(Boolean);
  let cur = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

const LOREM_WORDS = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua".split(" ");
function loremParagraph() {
  const len = 30 + Math.floor(Math.random() * 30);
  const words = [];
  for (let i = 0; i < len; i++) words.push(LOREM_WORDS[Math.floor(Math.random() * LOREM_WORDS.length)]);
  const text = words.join(" ");
  return text[0].toUpperCase() + text.slice(1) + ".";
}

async function runTool(env, name, args) {
  args = args || {};
  switch (name) {
    case "web_fetch": {
      const resolvedUrl = await substituteSecrets(env, args.url);
      const res = await fetch(resolvedUrl, { redirect: "follow" });
      const text = await res.text();
      const stripped = text.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      return { status: res.status, content: stripped.slice(0, 4000) };
    }
    case "http_request": {
      const resolvedUrl = await substituteSecrets(env, args.url);
      const resolvedHeadersRaw = await substituteSecrets(env, args.headers);
      const resolvedBody = await substituteSecrets(env, args.body);
      let headers = {};
      if (resolvedHeadersRaw) { try { headers = JSON.parse(resolvedHeadersRaw); } catch (e) { return { error: "headers must be valid JSON" }; } }
      const method = (args.method || "GET").toUpperCase();
      const res = await fetch(resolvedUrl, { method, headers, body: method === "GET" || method === "HEAD" ? undefined : resolvedBody });
      const text = await res.text();
      return { status: res.status, body: text.slice(0, 4000) };
    }
    case "calculator":
      return { result: safeEvalArithmetic(String(args.expression || "")) };
    case "datetime_now":
      return { iso: new Date().toISOString() };
    case "unix_to_date":
      return { iso: new Date(Number(args.timestamp) * 1000).toISOString() };
    case "date_to_unix":
      return { timestamp: Math.floor(new Date(args.date).getTime() / 1000) };
    case "uuid":
      return { uuid: crypto.randomUUID() };
    case "random_number": {
      const min = Math.ceil(Number(args.min ?? 0)), max = Math.floor(Number(args.max ?? 100));
      return { result: Math.floor(Math.random() * (max - min + 1)) + min };
    }
    case "hash_text": {
      const algoMap = { "SHA-1": "SHA-1", "SHA-256": "SHA-256", "SHA-384": "SHA-384", "SHA-512": "SHA-512" };
      const algo = algoMap[String(args.algo || "SHA-256").toUpperCase()] || "SHA-256";
      return { hash: await hashHex(algo, String(args.text || "")) };
    }
    case "base64_encode":
      return { result: btoa(String(args.text || "")) };
    case "base64_decode":
      return { result: atob(String(args.text || "")) };
    case "url_encode":
      return { result: encodeURIComponent(String(args.text || "")) };
    case "url_decode":
      return { result: decodeURIComponent(String(args.text || "")) };
    case "json_format":
      return { result: JSON.stringify(JSON.parse(String(args.text || "{}")), null, 2) };
    case "json_extract": {
      let obj; try { obj = JSON.parse(String(args.json || "{}")); } catch (e) { return { error: "json must be valid JSON" }; }
      return { value: getPath(obj, String(args.path || "")) };
    }
    case "regex_extract": {
      try {
        const re = new RegExp(String(args.pattern || ""), "g");
        return { matches: String(args.text || "").match(re) || [] };
      } catch (e) { return { error: String(e.message || e) }; }
    }
    case "text_stats": {
      const t = String(args.text || "");
      return { characters: t.length, words: (t.trim().match(/\S+/g) || []).length, lines: t.split("\n").length };
    }
    case "case_convert": {
      const t = String(args.text || ""), mode = String(args.mode || "lower").toLowerCase();
      if (mode === "upper") return { result: t.toUpperCase() };
      if (mode === "lower") return { result: t.toLowerCase() };
      if (mode === "title") return { result: titleCase(t) };
      if (mode === "snake") return { result: snakeCase(t) };
      if (mode === "camel") return { result: camelCase(t) };
      return { error: "mode must be upper, lower, title, snake or camel" };
    }
    case "lorem_ipsum": {
      const n = Math.max(1, Math.min(10, Number(args.paragraphs) || 1));
      return { result: Array.from({ length: n }, loremParagraph).join("\n\n") };
    }
    case "qr_code":
      return { image_url: "https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=" + encodeURIComponent(String(args.text || "")) };
    case "weather": {
      const u = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(args.latitude) + "&longitude=" + encodeURIComponent(args.longitude) + "&current_weather=true";
      const res = await fetch(u);
      if (!res.ok) return { error: "weather lookup failed: " + res.status };
      const data = await res.json();
      return data.current_weather || { error: "no data" };
    }
    case "currency_convert": {
      const u = "https://api.frankfurter.app/latest?amount=" + encodeURIComponent(args.amount) + "&from=" + encodeURIComponent(args.from) + "&to=" + encodeURIComponent(args.to);
      const res = await fetch(u);
      if (!res.ok) return { error: "currency lookup failed: " + res.status };
      const data = await res.json();
      return { result: data.rates ? data.rates[args.to] : null, rates: data.rates };
    }
    case "ip_lookup": {
      const res = await fetch("http://ip-api.com/json/" + encodeURIComponent(args.ip || ""));
      if (!res.ok) return { error: "ip lookup failed: " + res.status };
      return await res.json();
    }
    case "unit_convert": {
      const from = String(args.from || "").toLowerCase(), to = String(args.to || "").toLowerCase(), v = Number(args.value);
      if (["c", "f", "k"].includes(from) && ["c", "f", "k"].includes(to)) return { result: fromCelsius(toCelsius(v, from), to) };
      if (LENGTH_TO_M[from] && LENGTH_TO_M[to]) return { result: (v * LENGTH_TO_M[from]) / LENGTH_TO_M[to] };
      if (WEIGHT_TO_KG[from] && WEIGHT_TO_KG[to]) return { result: (v * WEIGHT_TO_KG[from]) / WEIGHT_TO_KG[to] };
      return { error: "Unsupported unit pair. Length: m/km/mi/ft/in/cm/yd. Weight: kg/g/lb/oz. Temp: c/f/k." };
    }
    case "color_convert": {
      const { r, g, b } = hexToRgb(String(args.hex || "#000000"));
      const hsl = rgbToHsl(r, g, b);
      return { rgb: "rgb(" + r + "," + g + "," + b + ")", hsl: "hsl(" + hsl.h + "," + hsl.s + "%," + hsl.l + "%)" };
    }
    case "remember":
      await env.DB.prepare("INSERT INTO xl_memory (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')")
        .bind(String(args.key), String(args.value)).run();
      return { ok: true };
    case "recall": {
      const row = await env.DB.prepare("SELECT value FROM xl_memory WHERE key=?").bind(String(args.key)).first();
      return { value: row ? row.value : null };
    }
    case "list_memory": {
      const { results } = await env.DB.prepare("SELECT key, updated_at FROM xl_memory ORDER BY updated_at DESC LIMIT 100").all();
      return { keys: results };
    }
    case "list_secrets": {
      const { results } = await env.DB.prepare("SELECT name, created_at FROM xl_secrets ORDER BY name").all();
      return { secrets: results };
    }
    case "create_bot": {
      const triggerArr = args.trigger_phrases
        ? (Array.isArray(args.trigger_phrases) ? args.trigger_phrases : String(args.trigger_phrases).split(",").map((s) => s.trim()).filter(Boolean))
        : [];
      const toolsVal = args.allowed_tools && args.allowed_tools !== "all"
        ? JSON.stringify(Array.isArray(args.allowed_tools) ? args.allowed_tools : String(args.allowed_tools).split(",").map((s) => s.trim()).filter(Boolean))
        : "all";
      const r = await env.DB.prepare(
        "INSERT INTO xl_bots (name, instructions, tools, goal, trigger_phrases, allowed_tools, workflow, schedule_minutes) VALUES (?, ?, 'all', ?, ?, ?, ?, ?)"
      ).bind(
        String(args.name),
        String(args.goal || args.instructions || ""),
        String(args.goal || args.instructions || ""),
        JSON.stringify(triggerArr),
        toolsVal,
        args.workflow ? String(args.workflow) : null,
        args.schedule_minutes ? Number(args.schedule_minutes) : null
      ).run();
      return { ok: true, id: r.meta.last_row_id };
    }
    case "list_bots": {
      const { results } = await env.DB.prepare("SELECT id, name, goal, instructions, trigger_phrases, allowed_tools, workflow, schedule_minutes, last_run FROM xl_bots ORDER BY created_at DESC").all();
      return { bots: results };
    }
    case "run_bot": {
      const bot = await env.DB.prepare("SELECT * FROM xl_bots WHERE name=?").bind(String(args.name)).first();
      if (!bot) return { error: "No bot named " + args.name };
      const out = await runBot(env, bot, null);
      return { output: out };
    }
    case "delete_bot":
      await env.DB.prepare("DELETE FROM xl_bots WHERE name=?").bind(String(args.name)).run();
      return { ok: true };
    default:
      return { error: "Unknown tool: " + name };
  }
}

function toolDocsFor(allowedToolsRaw) {
  let specs = TOOL_SPECS;
  if (allowedToolsRaw && allowedToolsRaw !== "all") {
    let names;
    try { names = JSON.parse(allowedToolsRaw); } catch (e) { names = String(allowedToolsRaw).split(","); }
    names = (names || []).map((n) => String(n).trim());
    if (names.length) specs = TOOL_SPECS.filter((t) => names.includes(t.name));
  }
  const lines = specs.map((t) => "- " + t.name + " {" + t.args.map((a) => a.n).join(", ") + "}: " + t.desc);
  return (
    'You can call tools by replying with EXACTLY one line in this form and nothing else:\n' +
    'TOOL_CALL {"tool": "<name>", "args": { ... }}\n\n' +
    "Available tools:\n" + lines.join("\n") +
    '\n\nTo authenticate a request with a stored secret, reference it by name as {{secret:NAME}} inside a url, headers, or body argument — never ask the user for a real key value or type one into a tool call yourself; use list_secrets to see what names exist.\n\n' +
    'After you see a tool result (sent back to you as a user message starting with "TOOL_RESULT"), either call another tool the same way, or give your final answer prefixed with:\n' +
    "FINAL: <your answer to the user>\n\n" +
    "If you don't need any tool, just reply directly prefixed with FINAL: ."
  );
}

const FULL_TOOL_DOCS = toolDocsFor("all");

async function callNovion(env, systemPrompt, messages) {
  const body = {
    max_tokens: 1200,
    messages: [{ role: "system", content: systemPrompt }].concat(messages),
  };
  const res = await fetch(NOVION_API_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + env.NOVION_API_KEY },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error("Novion API error " + res.status + ": " + errText.slice(0, 300));
  }
  const data = await res.json();
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
}

async function toolLoop(env, systemPrompt, history, trace, maxLoops) {
  let convo = history.slice();
  for (let i = 0; i < maxLoops; i++) {
    const reply = await callNovion(env, systemPrompt, convo);
    const trimmed = reply.trim();
    const toolMatch = trimmed.match(/^TOOL_CALL\s*(\{[\s\S]*\})\s*$/);
    if (toolMatch) {
      let call;
      try { call = JSON.parse(toolMatch[1]); } catch (e) {
        convo.push({ role: "assistant", content: reply });
        convo.push({ role: "user", content: "TOOL_RESULT: Your TOOL_CALL JSON did not parse: " + String(e.message) });
        continue;
      }
      let result;
      try { result = await runTool(env, call.tool, call.args); } catch (e) { result = { error: String(e.message || e) }; }
      if (trace) trace.push({ tool: call.tool, args: call.args, result });
      convo.push({ role: "assistant", content: reply });
      convo.push({ role: "user", content: "TOOL_RESULT(" + call.tool + "): " + JSON.stringify(result).slice(0, 3000) });
      continue;
    }
    const finalMatch = trimmed.match(/^FINAL:\s*([\s\S]*)$/);
    return finalMatch ? finalMatch[1].trim() : trimmed;
  }
  return "I made too many tool calls in a row without reaching an answer — try rephrasing.";
}

function findTriggeredBot(bots, message) {
  const lower = message.toLowerCase();
  for (const bot of bots) {
    if (!bot.trigger_phrases) continue;
    let triggers;
    try { triggers = JSON.parse(bot.trigger_phrases); } catch (e) { continue; }
    if (!triggers || !triggers.length) continue;
    for (const t of triggers) {
      if (t && lower.indexOf(String(t).toLowerCase()) >= 0) return bot;
    }
  }
  return null;
}

async function runBot(env, bot, triggerMessage) {
  const trace = [];
  let output, error;
  const goal = bot.goal || bot.instructions || "";
  const workflowText = bot.workflow
    ? "WORKFLOW (execute these steps in order; call ONE tool per step, read its result, then move to the next step; only stop early if a REQUIRED input is missing — ask for it in your FINAL reply; after finishing all steps, FINAL: should summarize what each phase did):\n" + bot.workflow
    : "You have no fixed workflow — use your best judgment and whatever tools you need to accomplish the goal.";
  const systemPrompt =
    'You are the bot "' + bot.name + '", running in BOT RUNNER mode (not ordinary chat).\n' +
    "GOAL: " + goal + "\n\n" +
    workflowText + "\n\n" +
    toolDocsFor(bot.allowed_tools);
  try {
    output = await toolLoop(
      env,
      systemPrompt,
      [{ role: "user", content: triggerMessage || "Run your workflow now." }],
      trace,
      MAX_TOOL_LOOPS_BOT
    );
  } catch (e) {
    error = String(e.message || e);
  }
  const traceText = trace.length ? "\n\n[tools used: " + trace.map((t) => t.tool).join(", ") + "]" : "";
  await env.DB.prepare("INSERT INTO xl_bot_runs (bot_id, output, error) VALUES (?, ?, ?)")
    .bind(bot.id, output ? output + traceText : null, error || null).run();
  await env.DB.prepare("UPDATE xl_bots SET last_run = datetime('now') WHERE id = ?").bind(bot.id).run();
  return output || ("ERROR: " + error);
}

async function runDueBots(env) {
  const { results } = await env.DB.prepare("SELECT * FROM xl_bots WHERE schedule_minutes IS NOT NULL").all();
  const now = Date.now();
  for (const bot of results) {
    const due = !bot.last_run || (now - new Date(bot.last_run + "Z").getTime()) >= bot.schedule_minutes * 60000;
    if (due) await runBot(env, bot, null);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    let path = url.pathname;
    if (!path.startsWith(BASE)) return new Response("Not found", { status: 404 });
    path = path.slice(BASE.length) || "/";

    if (path === "/" && req.method === "GET") return html(DASHBOARD_HTML);

    if (path === "/api/login" && req.method === "POST") {
      const { key } = await req.json();
      if (key !== env.XL_ADMIN_KEY) return json({ error: "invalid key" }, 401);
      const sessionVal = await sha256Hex(env.XL_ADMIN_KEY);
      return new Response(JSON.stringify({ ok: true }), {
        headers: {
          "content-type": "application/json",
          "set-cookie": "xl_session=" + sessionVal + "; HttpOnly; Secure; Path=" + BASE + "; Max-Age=86400; SameSite=Lax",
        },
      });
    }

    if (!(await requireSession(req, env))) return json({ error: "unauthorized" }, 401);

    if (path === "/api/tools" && req.method === "GET") {
      return json(TOOL_SPECS.map((t) => ({ name: t.name, desc: t.desc, args: t.args })));
    }

    const toolRunMatch = path.match(/^\/api\/tools\/([a-z_]+)\/run$/);
    if (toolRunMatch && req.method === "POST") {
      const { args } = await req.json();
      try {
        const result = await runTool(env, toolRunMatch[1], args || {});
        return json(result);
      } catch (e) {
        return json({ error: String(e.message || e) }, 500);
      }
    }

    if (path === "/api/secrets" && req.method === "GET") {
      const { results } = await env.DB.prepare("SELECT name, created_at FROM xl_secrets ORDER BY name").all();
      return json(results);
    }

    if (path === "/api/secrets" && req.method === "POST") {
      const { name, value } = await req.json();
      if (!name || !value) return json({ error: "name and value required" }, 400);
      if (!/^[a-zA-Z0-9_\-]+$/.test(name)) return json({ error: "name may only contain letters, numbers, _ and -" }, 400);
      await env.DB.prepare("INSERT INTO xl_secrets (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value=excluded.value").bind(name, value).run();
      return json({ ok: true });
    }

    const secretDelMatch = path.match(/^\/api\/secrets\/([^/]+)$/);
    if (secretDelMatch && req.method === "DELETE") {
      await env.DB.prepare("DELETE FROM xl_secrets WHERE name=?").bind(decodeURIComponent(secretDelMatch[1])).run();
      return json({ ok: true });
    }

    if (path === "/api/messages" && req.method === "GET") {
      const { results } = await env.DB.prepare("SELECT role, content FROM xl_messages ORDER BY id ASC LIMIT 200").all();
      return json(results);
    }

    if (path === "/api/chat" && req.method === "POST") {
      const { message } = await req.json();
      if (!message) return json({ error: "message required" }, 400);
      await env.DB.prepare("INSERT INTO xl_messages (role, content) VALUES ('user', ?)").bind(message).run();

      const { results: bots } = await env.DB.prepare("SELECT * FROM xl_bots WHERE trigger_phrases IS NOT NULL").all();
      const triggeredBot = findTriggeredBot(bots, message);

      let reply;
      if (triggeredBot) {
        reply = await runBot(env, triggeredBot, message);
        reply = "[Bot Runner: " + triggeredBot.name + "]\n" + reply;
        await env.DB.prepare("INSERT INTO xl_messages (role, content) VALUES ('assistant', ?)").bind(reply).run();
      } else {
        const { results: history } = await env.DB.prepare("SELECT role, content FROM xl_messages ORDER BY id ASC LIMIT 200").all();
        const convo = history.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
        const trace = [];
        try {
          reply = await toolLoop(env, "You are Novion, a helpful assistant with tool-calling and bot-building abilities. If the user describes a repeatable task, you can create a bot for it with create_bot.\n\n" + FULL_TOOL_DOCS, convo, trace, MAX_TOOL_LOOPS_CHAT);
        } catch (e) {
          reply = "Something went wrong calling Novion: " + String(e.message || e);
        }
        for (const t of trace) {
          await env.DB.prepare("INSERT INTO xl_messages (role, content) VALUES ('tool', ?)")
            .bind("Tool: " + t.tool + "(" + JSON.stringify(t.args) + ") -> " + JSON.stringify(t.result).slice(0, 500)).run();
        }
        await env.DB.prepare("INSERT INTO xl_messages (role, content) VALUES ('assistant', ?)").bind(reply).run();
      }

      const { results: finalHistory } = await env.DB.prepare("SELECT role, content FROM xl_messages ORDER BY id ASC LIMIT 200").all();
      return json({ messages: finalHistory });
    }

    if (path === "/api/bots" && req.method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM xl_bots ORDER BY created_at DESC").all();
      return json(results);
    }

    if (path === "/api/bots" && req.method === "POST") {
      const body = await req.json();
      const name = body.name, goal = body.goal || body.instructions;
      if (!name || !goal) return json({ error: "name and goal required" }, 400);
      const triggerArr = Array.isArray(body.trigger_phrases) ? body.trigger_phrases : [];
      const toolsVal = body.allowed_tools && body.allowed_tools !== "all" ? JSON.stringify(body.allowed_tools) : "all";
      await env.DB.prepare(
        "INSERT INTO xl_bots (name, instructions, tools, goal, trigger_phrases, allowed_tools, workflow, schedule_minutes) VALUES (?, ?, 'all', ?, ?, ?, ?, ?)"
      ).bind(name, goal, goal, JSON.stringify(triggerArr), toolsVal, body.workflow || null, body.schedule_minutes || null).run();
      return json({ ok: true });
    }

    const runMatch = path.match(/^\/api\/bots\/(\d+)\/run$/);
    if (runMatch && req.method === "POST") {
      const bot = await env.DB.prepare("SELECT * FROM xl_bots WHERE id=?").bind(runMatch[1]).first();
      if (!bot) return json({ error: "not found" }, 404);
      const output = await runBot(env, bot, null);
      return json({ ok: true, output });
    }

    const runsMatch = path.match(/^\/api\/bots\/(\d+)\/runs$/);
    if (runsMatch && req.method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM xl_bot_runs WHERE bot_id=? ORDER BY created_at DESC LIMIT 20").bind(runsMatch[1]).all();
      return json(results);
    }

    const delMatch = path.match(/^\/api\/bots\/(\d+)$/);
    if (delMatch && req.method === "DELETE") {
      await env.DB.prepare("DELETE FROM xl_bots WHERE id=?").bind(delMatch[1]).run();
      return json({ ok: true });
    }

    return json({ error: "not found" }, 404);
  },

  async scheduled(event, env) {
    await runDueBots(env);
  },
};

const DASHBOARD_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\" />\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n<title>Novion XLightning</title>\n<style>\n  :root { --bg:#0b1414; --panel:#0f1b1b; --line:#163232; --teal:#2dd4bf; --teal-dim:#1c7f74; --text:#e6fdfb; --muted:#8fb3af; --you:#113030; --bot:#0a1f1f; --amber:#f0b429; }\n  * { box-sizing: border-box; }\n  body { margin:0; background:var(--bg); color:var(--text); font-family: -apple-system, Segoe UI, Roboto, sans-serif; height:100vh; overflow:hidden; }\n  header { padding:14px 20px; border-bottom:1px solid var(--line); display:flex; align-items:center; justify-content:space-between; }\n  header h1 { margin:0; font-size:18px; }\n  header h1 span { color:var(--teal); }\n  .tabs { display:flex; gap:4px; }\n  .tab { padding:6px 14px; border-radius:8px; cursor:pointer; font-size:13px; color:var(--muted); }\n  .tab.active { background:var(--panel); color:var(--teal); }\n  main { display:flex; height:calc(100vh - 53px); }\n  #view-chat, #view-bots, #view-tools, #view-secrets { flex:1; display:none; flex-direction:column; padding:16px; overflow:hidden; }\n  #view-chat.active, #view-bots.active, #view-tools.active, #view-secrets.active { display:flex; }\n  #view-tools, #view-bots, #view-secrets { overflow-y:auto; display:none; }\n  #view-tools.active, #view-bots.active, #view-secrets.active { display:block; }\n  #messages { flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:10px; padding:4px 0 12px; }\n  .msg { max-width:80%; padding:10px 14px; border-radius:12px; font-size:14px; line-height:1.45; white-space:pre-wrap; }\n  .msg.user { align-self:flex-end; background:var(--you); }\n  .msg.assistant { align-self:flex-start; background:var(--bot); border:1px solid var(--line); }\n  .msg.tool { align-self:flex-start; background:transparent; border:1px dashed var(--line); color:var(--muted); font-size:12px; font-family:ui-monospace,monospace; max-width:90%; }\n  .inputrow { display:flex; gap:8px; }\n  textarea, input[type=text], input[type=number], input[type=password] { background:#081111; border:1px solid var(--line); color:var(--text); border-radius:8px; padding:8px 10px; font-family:inherit; font-size:13px; width:100%; }\n  #input { flex:1; resize:none; height:46px; }\n  button { background:var(--teal-dim); color:#fff; border:none; border-radius:8px; padding:9px 16px; font-size:13px; cursor:pointer; }\n  button:hover { background:var(--teal); color:#06201d; }\n  button.ghost { background:transparent; border:1px solid var(--line); color:var(--muted); }\n  button.danger { background:transparent; border:1px solid #8f2d2d; color:#e38787; }\n  .botcard, .toolcard, .secretcard { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:12px; margin-bottom:10px; }\n  .botcard h3, .toolcard h3, .secretcard h3 { margin:0 0 4px; font-size:14px; color:var(--teal); display:flex; align-items:center; gap:6px; justify-content:space-between; }\n  .botcard .badge { font-size:9px; text-transform:uppercase; letter-spacing:0.5px; background:var(--teal-dim); color:#06201d; padding:2px 6px; border-radius:4px; }\n  .botcard .badge.manual { background:var(--line); color:var(--muted); }\n  .botcard .goal { font-size:12px; color:var(--text); margin-bottom:6px; }\n  .botcard .meta, .toolcard .desc, .secretcard .meta { font-size:11px; color:var(--muted); margin-bottom:4px; }\n  .botcard .workflow { font-size:11px; color:var(--muted); white-space:pre-wrap; background:#081111; border-radius:6px; padding:8px; margin:6px 0; }\n  .botcard .runs { font-size:12px; color:var(--muted); white-space:pre-wrap; max-height:120px; overflow-y:auto; background:#081111; border-radius:6px; padding:8px; margin-top:6px; }\n  .newbot, .newsecret { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:12px; margin-bottom:14px; display:flex; flex-direction:column; gap:8px; }\n  .newbot .field label, .newsecret .field label { font-size:10px; color:var(--muted); display:block; margin-bottom:3px; text-transform:uppercase; letter-spacing:0.5px; }\n  .row { display:flex; gap:8px; }\n  .row input, .row textarea { flex:1; }\n  .toolgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:10px; }\n  .toolcard .field { margin-bottom:6px; }\n  .toolcard .field label { font-size:10px; color:var(--muted); display:block; margin-bottom:2px; }\n  .toolcard .out { margin-top:8px; font-size:11px; font-family:ui-monospace,monospace; white-space:pre-wrap; background:#081111; border-radius:6px; padding:8px; max-height:160px; overflow-y:auto; color:var(--muted); }\n  .secretcard code { font-family:ui-monospace,monospace; font-size:12px; color:var(--amber); background:#081111; padding:2px 6px; border-radius:4px; }\n  #gate { position:fixed; inset:0; background:var(--bg); display:flex; align-items:center; justify-content:center; flex-direction:column; gap:12px; z-index:10; }\n  #gate input { width:260px; }\n  .muted { color:var(--muted); font-size:12px; }\n  #tools-search { margin-bottom:12px; }\n  .hint { font-size:11px; color:var(--muted); margin-bottom:10px; }\n</style>\n</head>\n<body>\n<div id=\"gate\">\n  <h2>Novion <span style=\"color:var(--teal)\">XLightning</span></h2>\n  <input type=\"text\" id=\"key\" placeholder=\"Access key\" />\n  <button onclick=\"login()\">Enter</button>\n  <div class=\"muted\" id=\"gate-err\"></div>\n</div>\n\n<div id=\"app\" style=\"display:none; height:100%\">\n<header>\n  <h1>Novion <span>XLightning</span></h1>\n  <div class=\"tabs\">\n    <div class=\"tab\" data-view=\"chat\" onclick=\"showView('chat')\">Chat</div>\n    <div class=\"tab active\" data-view=\"tools\" onclick=\"showView('tools')\">Tools</div>\n    <div class=\"tab\" data-view=\"bots\" onclick=\"showView('bots')\">Bots</div>\n    <div class=\"tab\" data-view=\"secrets\" onclick=\"showView('secrets')\">Secrets</div>\n  </div>\n</header>\n<main>\n  <div id=\"view-chat\">\n    <div id=\"messages\"></div>\n    <div class=\"inputrow\">\n      <textarea id=\"input\" placeholder=\"Message Novion... (a bot's trigger phrase here runs its workflow instead of normal chat)\"></textarea>\n      <button onclick=\"send()\">Send</button>\n    </div>\n  </div>\n\n  <div id=\"view-tools\" class=\"active\">\n    <input type=\"text\" id=\"tools-search\" placeholder=\"Search tools...\" oninput=\"renderTools()\" />\n    <div class=\"toolgrid\" id=\"tools-grid\"></div>\n  </div>\n\n  <div id=\"view-bots\">\n    <div class=\"newbot\">\n      <div class=\"field\"><label>Name</label><input type=\"text\" id=\"bot-name\" placeholder=\"shopify-builder\" /></div>\n      <div class=\"field\"><label>Goal</label><textarea id=\"bot-goal\" rows=\"2\" placeholder=\"What this bot accomplishes\"></textarea></div>\n      <div class=\"field\"><label>Trigger phrases (comma-separated — blank = manual/scheduled only, never auto-fires from chat)</label><input type=\"text\" id=\"bot-triggers\" placeholder=\"build my store, make me a store\" /></div>\n      <div class=\"field\"><label>Allowed tools (comma-separated tool names — blank = all tools)</label><input type=\"text\" id=\"bot-tools\" placeholder=\"web_fetch, http_request, qr_code\" /></div>\n      <div class=\"field\"><label>Workflow (numbered steps, one per line — reference a secret as &#123;&#123;secret:NAME&#125;&#125; — blank = bot uses best judgment)</label><textarea id=\"bot-workflow\" rows=\"4\" placeholder=\"1. http_request to https://api.example.com with header Authorization: Bearer &#123;&#123;secret:my_key&#125;&#125;&#10;2. ...&#10;3. ...\"></textarea></div>\n      <div class=\"row\">\n        <div class=\"field\" style=\"flex:1\"><label>Run every N minutes (blank = trigger/manual only)</label><input type=\"text\" id=\"bot-schedule\" placeholder=\"1440\" /></div>\n      </div>\n      <button onclick=\"createBot()\">Create bot</button>\n    </div>\n    <div id=\"bots-list\"></div>\n  </div>\n\n  <div id=\"view-secrets\">\n    <div class=\"hint\">Keys you paste here never pass through chat or the model's context. Reference them in a bot's workflow or a Tools-tab http_request as <code>&#123;&#123;secret:NAME&#125;&#125;</code> — the real value is substituted server-side right before the request goes out.</div>\n    <div class=\"newsecret\">\n      <div class=\"field\"><label>Name</label><input type=\"text\" id=\"secret-name\" placeholder=\"shopify_api_key\" /></div>\n      <div class=\"field\"><label>Value</label><input type=\"password\" id=\"secret-value\" placeholder=\"paste the key/token\" /></div>\n      <button onclick=\"createSecret()\">Save secret</button>\n    </div>\n    <div id=\"secrets-list\"></div>\n  </div>\n</main>\n</div>\n\n<script>\nlet KEY = localStorage.getItem('xl_key') || '';\nlet TOOLS = [];\n\nasync function api(path, opts) {\n  opts = opts || {};\n  opts.headers = Object.assign({ 'content-type': 'application/json', 'authorization': 'Bearer ' + KEY }, opts.headers || {});\n  const res = await fetch('/xlightning/api' + path, opts);\n  if (res.status === 401) { showGate('Session expired — enter key again'); throw new Error('unauthorized'); }\n  return res.json();\n}\n\nfunction showGate(msg) {\n  document.getElementById('gate').style.display = 'flex';\n  document.getElementById('app').style.display = 'none';\n  document.getElementById('gate-err').textContent = msg || '';\n}\n\nasync function login() {\n  KEY = document.getElementById('key').value.trim();\n  const res = await fetch('/xlightning/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: KEY }) });\n  if (res.ok) {\n    localStorage.setItem('xl_key', KEY);\n    document.getElementById('gate').style.display = 'none';\n    document.getElementById('app').style.display = 'block';\n    loadMessages();\n    loadTools();\n    loadBots();\n  } else {\n    document.getElementById('gate-err').textContent = 'Wrong key';\n  }\n}\n\nfunction showView(v) {\n  document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.view === v); });\n  document.getElementById('view-chat').classList.toggle('active', v === 'chat');\n  document.getElementById('view-tools').classList.toggle('active', v === 'tools');\n  document.getElementById('view-bots').classList.toggle('active', v === 'bots');\n  document.getElementById('view-secrets').classList.toggle('active', v === 'secrets');\n  if (v === 'bots') loadBots();\n  if (v === 'tools' && !TOOLS.length) loadTools();\n  if (v === 'secrets') loadSecrets();\n}\n\nfunction escapeHtml(s) {\n  return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });\n}\n\nfunction renderMessages(msgs) {\n  const el = document.getElementById('messages');\n  el.innerHTML = msgs.map(function (m) {\n    const cls = m.role === 'user' ? 'user' : m.role === 'tool' ? 'tool' : 'assistant';\n    return '<div class=\"msg ' + cls + '\">' + escapeHtml(m.content) + '</div>';\n  }).join('');\n  el.scrollTop = el.scrollHeight;\n}\n\nasync function loadMessages() {\n  const msgs = await api('/messages');\n  renderMessages(msgs);\n}\n\nasync function send() {\n  const box = document.getElementById('input');\n  const text = box.value.trim();\n  if (!text) return;\n  box.value = '';\n  box.disabled = true;\n  const msgs = await api('/messages');\n  msgs.push({ role: 'user', content: text });\n  renderMessages(msgs);\n  try {\n    const res = await api('/chat', { method: 'POST', body: JSON.stringify({ message: text }) });\n    renderMessages(res.messages);\n  } finally {\n    box.disabled = false;\n    box.focus();\n  }\n}\n\ndocument.getElementById('input').addEventListener('keydown', function (e) {\n  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }\n});\ndocument.getElementById('key').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });\n\nasync function loadTools() {\n  TOOLS = await api('/tools');\n  renderTools();\n}\n\nfunction renderTools() {\n  const q = (document.getElementById('tools-search').value || '').toLowerCase();\n  const el = document.getElementById('tools-grid');\n  const filtered = TOOLS.filter(function (t) { return t.name.toLowerCase().indexOf(q) >= 0 || t.desc.toLowerCase().indexOf(q) >= 0; });\n  el.innerHTML = filtered.map(function (t) {\n    const fields = t.args.map(function (a) {\n      return '<div class=\"field\"><label>' + a.n + '</label><input type=\"' + (a.t === 'number' ? 'number' : 'text') + '\" id=\"arg-' + t.name + '-' + a.n + '\" placeholder=\"' + escapeHtml(a.p || '') + '\" /></div>';\n    }).join('');\n    return '<div class=\"toolcard\">' +\n      '<h3>' + t.name + '</h3>' +\n      '<div class=\"desc\">' + escapeHtml(t.desc) + '</div>' +\n      fields +\n      '<button onclick=\"runToolCard(\\'' + t.name + '\\')\">Run</button>' +\n      '<div class=\"out\" id=\"out-' + t.name + '\" style=\"display:none\"></div>' +\n    '</div>';\n  }).join('') || '<div class=\"muted\">No tools match.</div>';\n}\n\nasync function runToolCard(name) {\n  const spec = TOOLS.find(function (t) { return t.name === name; });\n  const args = {};\n  spec.args.forEach(function (a) {\n    const val = document.getElementById('arg-' + name + '-' + a.n).value;\n    args[a.n] = a.t === 'number' ? Number(val) : val;\n  });\n  const out = document.getElementById('out-' + name);\n  out.style.display = 'block';\n  out.textContent = 'Running…';\n  try {\n    const res = await api('/tools/' + name + '/run', { method: 'POST', body: JSON.stringify({ args: args }) });\n    out.textContent = JSON.stringify(res, null, 2);\n  } catch (e) {\n    out.textContent = 'Error: ' + e.message;\n  }\n}\n\nasync function loadBots() {\n  const bots = await api('/bots');\n  const el = document.getElementById('bots-list');\n  el.innerHTML = bots.map(function (b) {\n    const triggers = b.trigger_phrases ? JSON.parse(b.trigger_phrases) : [];\n    const allowed = b.allowed_tools && b.allowed_tools !== 'all' ? JSON.parse(b.allowed_tools).join(', ') : 'all tools';\n    const badge = triggers.length ? '<span class=\"badge\">Bot Runner</span>' : '<span class=\"badge manual\">Manual/Scheduled</span>';\n    return '<div class=\"botcard\">' +\n      '<h3>' + escapeHtml(b.name) + ' ' + badge + '</h3>' +\n      '<div class=\"goal\">' + escapeHtml(b.goal || b.instructions || '') + '</div>' +\n      '<div class=\"meta\">' +\n        (triggers.length ? 'Triggers: ' + triggers.map(escapeHtml).join(', ') + '<br>' : '') +\n        'Allowed tools: ' + escapeHtml(allowed) + '<br>' +\n        (b.schedule_minutes ? 'Runs every ' + b.schedule_minutes + ' min' : 'No schedule') +\n        ' · last run: ' + (b.last_run || 'never') +\n      '</div>' +\n      (b.workflow ? '<div class=\"workflow\">' + escapeHtml(b.workflow) + '</div>' : '') +\n      '<div class=\"row\"><button onclick=\"runBotNow(' + b.id + ')\">Run now</button><button class=\"ghost\" onclick=\"deleteBot(' + b.id + ')\">Delete</button></div>' +\n      '<div class=\"runs\" id=\"runs-' + b.id + '\">Loading runs…</div>' +\n    '</div>';\n  }).join('') || '<div class=\"muted\">No bots yet. Create one above, or ask the chat to make one with create_bot.</div>';\n  bots.forEach(function (b) { loadRuns(b.id); });\n}\n\nasync function loadRuns(id) {\n  const runs = await api('/bots/' + id + '/runs');\n  const el = document.getElementById('runs-' + id);\n  if (!el) return;\n  el.textContent = runs.length\n    ? runs.map(function (r) { return '[' + r.created_at + '] ' + (r.error ? 'ERROR: ' + r.error : r.output); }).join('\\n\\n')\n    : 'No runs yet.';\n}\n\nasync function createBot() {\n  const name = document.getElementById('bot-name').value.trim();\n  const goal = document.getElementById('bot-goal').value.trim();\n  const triggersRaw = document.getElementById('bot-triggers').value.trim();\n  const toolsRaw = document.getElementById('bot-tools').value.trim();\n  const workflow = document.getElementById('bot-workflow').value.trim();\n  const scheduleRaw = document.getElementById('bot-schedule').value.trim();\n  if (!name || !goal) return;\n  await api('/bots', {\n    method: 'POST',\n    body: JSON.stringify({\n      name: name,\n      goal: goal,\n      trigger_phrases: triggersRaw ? triggersRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [],\n      allowed_tools: toolsRaw ? toolsRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : 'all',\n      workflow: workflow || null,\n      schedule_minutes: scheduleRaw ? parseInt(scheduleRaw, 10) : null,\n    }),\n  });\n  document.getElementById('bot-name').value = '';\n  document.getElementById('bot-goal').value = '';\n  document.getElementById('bot-triggers').value = '';\n  document.getElementById('bot-tools').value = '';\n  document.getElementById('bot-workflow').value = '';\n  document.getElementById('bot-schedule').value = '';\n  loadBots();\n}\n\nasync function runBotNow(id) { await api('/bots/' + id + '/run', { method: 'POST' }); loadBots(); }\nasync function deleteBot(id) { await api('/bots/' + id, { method: 'DELETE' }); loadBots(); }\n\nasync function loadSecrets() {\n  const secrets = await api('/secrets');\n  const el = document.getElementById('secrets-list');\n  el.innerHTML = secrets.map(function (s) {\n    return '<div class=\"secretcard\"><h3><code>&#123;&#123;secret:' + escapeHtml(s.name) + '&#125;&#125;</code><button class=\"danger\" onclick=\"deleteSecret(\\'' + s.name + '\\')\">Delete</button></h3><div class=\"meta\">saved ' + s.created_at + '</div></div>';\n  }).join('') || '<div class=\"muted\">No secrets saved yet.</div>';\n}\n\nasync function createSecret() {\n  const name = document.getElementById('secret-name').value.trim();\n  const value = document.getElementById('secret-value').value;\n  if (!name || !value) return;\n  await api('/secrets', { method: 'POST', body: JSON.stringify({ name: name, value: value }) });\n  document.getElementById('secret-name').value = '';\n  document.getElementById('secret-value').value = '';\n  loadSecrets();\n}\n\nasync function deleteSecret(name) { await api('/secrets/' + encodeURIComponent(name), { method: 'DELETE' }); loadSecrets(); }\n\nif (KEY) { login(); }\n</script>\n</body>\n</html>";

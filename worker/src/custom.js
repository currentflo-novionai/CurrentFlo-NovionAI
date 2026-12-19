import { countLimit as __countLimit } from "./entitlements.js";
import { one as __one } from "./db.js";
import { pickAuto } from "./agent.js";
import { TOOLBOX_DEF } from "./toolbox.js";
// Custom tools the user builds (by hand or with the AI), then deploys into chat.
// Kinds:
//   http     - call any public API. Templates: {{args.x}}, {{secrets.NAME}}, filters |url |json
//   prompt   - a reusable AI skill: a prompt template run by GPT-OSS
//   workflow - several steps (http / prompt / any other tool) chained; {{steps.ID.output}} passes results along
//   code     - JavaScript run in a sandboxed Dynamic Worker (only when the Worker has a LOADER binding; paid plan)
import { json, err, body, uid, now, parse, clip, slug, seal, unseal, safeUrl, pick } from "./util.js";
import { all, one, run } from "./db.js";
import { complete, firstJson } from "./llm.js";

export async function loadSecrets(env, userId) {
  const rows = await all(env, "SELECT name, value FROM secrets WHERE user_id = ?", userId);
  const out = {};
  for (const r of rows) { const v = await unseal(env, r.value); if (v != null) out[r.name] = v; }
  return out;
}

function render(tpl, ctx) {
  if (tpl == null) return tpl;
  if (typeof tpl === "object") {
    if (Array.isArray(tpl)) return tpl.map((x) => render(x, ctx));
    const o = {};
    for (const k of Object.keys(tpl)) o[k] = render(tpl[k], ctx);
    return o;
  }
  const s = String(tpl);
  // A string that is exactly one placeholder keeps the value's type (number, object...).
  const whole = s.match(/^\{\{\s*([^}|]+?)\s*(?:\|\s*(\w+))?\s*\}\}$/);
  if (whole && !whole[2]) { const v = pick(ctx, whole[1]); return v === undefined ? "" : v; }
  return s.replace(/\{\{\s*([^}|]+?)\s*(?:\|\s*(\w+))?\s*\}\}/g, (_, path, filter) => {
    let v = pick(ctx, path);
    if (v === undefined || v === null) v = "";
    if (filter === "json" || (typeof v === "object" && filter !== "url")) v = JSON.stringify(v);
    v = String(v);
    if (filter === "url") v = encodeURIComponent(v);
    return v;
  });
}

async function runHttp(env, step, ctx) {
  const url = safeUrl(render(step.url, ctx));
  for (const [k, v] of Object.entries(render(step.query || {}, ctx))) if (v !== "" && v != null) url.searchParams.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  const headers = Object.assign({ "user-agent": "Novion/2.0", accept: "application/json, text/plain, */*" }, render(step.headers || {}, ctx));
  const method = String(step.method || "GET").toUpperCase();
  const init = { method, headers };
  if (step.body != null && method !== "GET" && method !== "HEAD") {
    const b = render(step.body, ctx);
    if (typeof b === "string") init.body = b;
    else { init.body = JSON.stringify(b); if (!Object.keys(headers).some((h) => h.toLowerCase() === "content-type")) headers["content-type"] = "application/json"; }
  }
  const res = await fetch(url.toString(), init);
  const ct = res.headers.get("content-type") || "";
  let data = ct.includes("json") ? await res.json().catch(() => null) : await res.text();
  if (!res.ok) throw new Error("HTTP " + res.status + " from " + url.hostname + ": " + clip(typeof data === "string" ? data : JSON.stringify(data), 400));
  if (step.extract) data = pick(data, step.extract);
  if (typeof data === "string" && /<html|<!doctype/i.test(data.slice(0, 300))) data = data.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return data;
}

async function runPrompt(env, step, ctx) {
  const p = render(step.prompt, ctx);
  return complete(env, ctx.userId, step.system || "You are a precise helper inside Novion. Do exactly what the instruction asks and return only the result.", typeof p === "string" ? p : JSON.stringify(p), { model: step.model || null, effort: step.effort || "low", max_tokens: 4000 });
}

async function runCode(env, tool, args, secrets) {
  if (!env.LOADER) throw new Error("Code tools need Cloudflare's Workers Paid plan (Dynamic Workers). Use an http, prompt or workflow tool instead.");
  const code = tool.spec.code;
  const w = env.LOADER.get(tool.id + ":" + (tool.updated || 0), async () => ({ compatibilityDate: "2026-10-19", mainModule: "main.js", modules: { "main.js": code } }));
  const r = await w.getEntrypoint().fetch(new Request("http://tool/run", { method: "POST", body: JSON.stringify({ args, secrets }) }));
  const t = await r.text();
  return parse(t, t);
}

// ctx.callTool(name, args) lets workflow steps use built-in tools, connectors, or other custom tools.
export async function runCustomTool(env, user, tool, args, ctxExtra) {
  const spec = typeof tool.spec === "string" ? parse(tool.spec, {}) : (tool.spec || {});
  const t = Object.assign({}, tool, { spec });
  const secrets = await loadSecrets(env, user.id);
  const ctx = { args: args || {}, secrets, steps: {}, user: { name: user.name || "" }, now: new Date().toISOString(), userId: user.id };
  let out;
  if (t.kind === "http") out = await runHttp(env, spec, ctx);
  else if (t.kind === "prompt") out = await runPrompt(env, spec, ctx);
  else if (t.kind === "code") out = await runCode(env, t, ctx.args, secrets);
  else if (t.kind === "workflow") {
    const steps = Array.isArray(spec.steps) ? spec.steps.slice(0, 8) : [];
    let last;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const id = s.id || ("s" + (i + 1));
      if (s.when && !render(s.when, ctx)) continue;
      if (s.type === "http") last = await runHttp(env, s, ctx);
      else if (s.type === "prompt") last = await runPrompt(env, s, ctx);
      else if (s.type === "tool") {
        if (!ctxExtra || !ctxExtra.callTool) throw new Error("Tool steps can only run inside chat.");
        if (s.tool === tool.name) throw new Error("A tool cannot call itself.");
        last = await ctxExtra.callTool(s.tool, render(s.args || {}, ctx));
      } else throw new Error("Unknown step type: " + s.type);
      ctx.steps[id] = { output: last };
    }
    out = spec.output ? render(spec.output, ctx) : last;
  } else throw new Error("Unknown tool kind: " + t.kind);
  await run(env, "UPDATE tools SET runs = runs + 1 WHERE id = ?", tool.id).catch(() => {});
  return out;
}

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------
const RESERVED = new Set(["web_search", "web_fetch", "generate_image", "create_artifact", "update_artifact", "remember", "forget_memory", "build_tool"]);
export function normalizeTool(t, env) {
  const name = slug(t.name, 48);
  if (!name || !/^[a-z]/.test(name)) throw new Error("The tool needs a name that starts with a letter.");
  if (RESERVED.has(name) || name.startsWith("c_")) throw new Error("That name is taken by a built-in tool.");
  const kind = String(t.kind || "");
  if (!["http", "prompt", "workflow", "code"].includes(kind)) throw new Error("Kind must be http, prompt, workflow or code.");
  if (kind === "code" && !(env && env.LOADER)) throw new Error("Code tools need the Workers Paid plan. Use http, prompt or workflow.");
  const spec = t.spec && typeof t.spec === "object" ? t.spec : {};
  if (kind === "http" && !spec.url) throw new Error("An http tool needs spec.url.");
  if (kind === "prompt" && !spec.prompt) throw new Error("A prompt tool needs spec.prompt.");
  if (kind === "workflow" && !(Array.isArray(spec.steps) && spec.steps.length)) throw new Error("A workflow needs spec.steps.");
  if (kind === "code" && !/export\s+default/.test(String(spec.code || ""))) throw new Error("A code tool needs spec.code with an export default { fetch } handler.");
  let params = t.parameters || t.params || { type: "object", properties: {} };
  if (typeof params === "string") params = parse(params, { type: "object", properties: {} });
  if (params.type !== "object") params = { type: "object", properties: params.properties || {}, required: params.required || [] };
  if (!params.properties) params.properties = {};
  return { name, description: String(t.description || name).slice(0, 600), kind, spec, parameters: params };
}

// ---------------------------------------------------------------------------------------------
// AI tool builder
// ---------------------------------------------------------------------------------------------
const BUILDER = [
  "You design tools for Novion, an AI assistant. A tool is JSON the assistant can call with arguments.",
  "Return ONLY one JSON object, no prose, with this shape:",
  "{\"name\": \"snake_case_name\", \"description\": \"What it does and when the assistant should use it\", \"kind\": \"http\" | \"prompt\" | \"workflow\", \"parameters\": {JSON Schema object for the arguments}, \"spec\": {...}, \"needs_secrets\": [\"NAME\"], \"test_args\": {example arguments}}",
  "",
  "Kinds and spec:",
  "- http: {\"method\": \"GET\", \"url\": \"https://api.example.com/v1/items/{{args.id|url}}\", \"query\": {\"q\": \"{{args.query}}\"}, \"headers\": {\"Authorization\": \"Bearer {{secrets.EXAMPLE_KEY}}\"}, \"body\": {..} or a string, \"extract\": \"data.items\"}",
  "- prompt: {\"prompt\": \"Instruction using {{args.text}}\", \"system\": \"optional\"} — for reusable writing/analysis skills that need no outside data.",
  "- workflow: {\"steps\": [{\"id\": \"s1\", \"type\": \"http\", ...http fields}, {\"id\": \"s2\", \"type\": \"prompt\", \"prompt\": \"Summarize {{steps.s1.output}}\"}, {\"id\": \"s3\", \"type\": \"tool\", \"tool\": \"web_search\", \"args\": {\"query\": \"{{args.topic}}\"}}], \"output\": \"{{steps.s2.output}}\"}",
  "Templates: {{args.x}} arguments, {{secrets.NAME}} the user's saved secrets, {{steps.ID.output}} earlier step results. Filters: |url to URL-encode, |json to embed JSON.",
  "Rules: only public https APIs; never put a real key in the JSON — reference {{secrets.NAME}} and list it in needs_secrets (UPPER_SNAKE_CASE).",
  "Prefer well-known free APIs that need no key when they fit (for example open-meteo.com for weather, api.coinbase.com/v2/prices/BTC-USD/spot for crypto prices, en.wikipedia.org/api/rest_v1 for summaries, api.frankfurter.app for currency).",
  "Built-in tools a workflow can call: web_search {query}, web_fetch {url}, generate_image {prompt}. Connector tools are named c_<connector>__<tool>.",
  "Use extract to keep only the useful part of a large response. Give every parameter a clear description. Mark required ones in \"required\".",
  "Speed: prefer ONE http call with extract. Never add a prompt step just to rename or reshape JSON (the assistant can read raw JSON); use prompt steps only when the tool's job is writing or analysis. Avoid DEMO_KEY style shared keys (they are rate-limited); if a key is needed, list it in needs_secrets.",
].join("\n");

const KNOWN_APIS = "Verified free APIs that answer Novion's servers (no key): open-meteo.com (forecast, geocoding-api, air-quality-api), api.zippopotam.us/us/ZIP, vpic.nhtsa.dot.gov/api (VIN), api.nhtsa.gov/recalls, restcountries.com/v3.1, openlibrary.org/search.json, themealdb.com/api/json/v1/1, world.openfoodfacts.org/api/v2/product, earthquake.usgs.gov/earthquakes/feed, api.weather.gov (send a user-agent), export.arxiv.org/api/query, hacker-news.firebaseio.com/v0, open.er-api.com/v6/latest, api.frankfurter.app, api.coinbase.com/v2/prices, geocoding.geo.census.gov, nominatim.openstreetmap.org, archive.org/wayback/available, rdap.org/domain, api.fda.gov, en.wikipedia.org/api/rest_v1, ipwho.is, is.gd, cloudflare-dns.com/dns-query, api.github.com, registry.npmjs.org, pypi.org/pypi, date.nager.at. BLOCKED from Novion's servers (don't call directly): reddit.com, ebay.com pages, datamuse, stackexchange; for those use a workflow step with web_search or ask for an API key.";
export async function buildWithAI(env, user, request, existing) {
  const boxNames = ((TOOLBOX_DEF.parameters.properties.tool || {}).enum || []).join(", ");
  const auto = await pickAuto(env, user.id, new Set()).catch(() => null);
  const secrets = await all(env, "SELECT name FROM secrets WHERE user_id = ?", user.id);
  const others = await all(env, "SELECT name, description FROM tools WHERE user_id = ? AND enabled = 1 LIMIT 40", user.id);
  let prompt = "The user wants this tool:\n" + request + "\n\nSecrets the user has saved: " + (secrets.map((s) => s.name).join(", ") || "none") +
    "\nTheir other custom tools: " + (others.map((o) => o.name + (o.description ? " (" + String(o.description).slice(0, 60) + ")" : "")).join(", ") || "none") +
    "\nNovion's toolbox already has: " + boxNames + ". If one of those (or one of their custom tools) already does exactly this, return {\"reuse\": \"<name>\"} instead of a new tool.\n" + KNOWN_APIS +
    "\nPick test_args that are realistic so the live test returns real data (e.g. a real city, ticker, ZIP or VIN).";
  if (existing) prompt = "Here is the current tool:\n" + JSON.stringify({ name: existing.name, description: existing.description, kind: existing.kind, parameters: parse(existing.params, {}), spec: parse(existing.spec, {}) }) + "\n\nChange it as the user asks:\n" + request + "\n\nSecrets saved: " + (secrets.map((s) => s.name).join(", ") || "none");
  // Draft, then test it for real; if the test fails, show the model the error and let it repair the tool.
  let lastErr = "", best = null, lastJson = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const fix = lastErr ? "\n\nYour last attempt" + (lastJson ? ":\n" + JSON.stringify(lastJson).slice(0, 4000) + "\n" : " ") + "failed: " + lastErr + "\nFix it (check the URL, query parameters, extract path and argument names) and return corrected JSON only." : "";
    const text = await complete(env, user.id, BUILDER + (env.LOADER ? "\n- code: {\"code\": \"export default { async fetch(req) { const { args, secrets } = await req.json(); return Response.json(result); } }\"} — only when http/prompt/workflow cannot do it." : ""), prompt + fix, { effort: "medium", max_tokens: 6000, model: auto || undefined });
    const j = firstJson(text);
    if (!j) { lastErr = "the answer was not a JSON object"; continue; }
    if (j.reuse && !existing) throw new Error("No new tool needed: '" + j.reuse + "' already does this. Call it directly (toolbox tools: toolbox with {tool: '" + j.reuse + "'}).");
    lastJson = j;
    let t;
    try {
      t = normalizeTool(j, env);
      t.needs_secrets = Array.isArray(j.needs_secrets) ? j.needs_secrets.filter((s) => /^[A-Z][A-Z0-9_]{1,40}$/.test(s)) : [];
      t.test_args = j.test_args && typeof j.test_args === "object" ? j.test_args : {};
      t.missing_secrets = t.needs_secrets.filter((s) => !secrets.some((x) => x.name === s));
    } catch (e) { lastErr = e.message; continue; }
    best = t;
    const testable = !t.missing_secrets.length && !(t.kind === "workflow" && (t.spec.steps || []).some((s) => s.type === "tool"));
    if (!testable) { t.test = { skipped: true, reason: t.missing_secrets.length ? "Needs secrets: " + t.missing_secrets.join(", ") : "Uses other tools; test it in chat" }; return t; }
    try {
      const out = await Promise.race([runCustomTool(env, user, Object.assign({ id: "draft" }, t), t.test_args, null), new Promise((_, rej) => setTimeout(() => rej(new Error("timed out after 30s")), 30000))]);
      const preview = typeof out === "string" ? out : JSON.stringify(out);
      if (out == null || preview === "" || preview === "null" || preview === "{}" || preview === "[]") throw new Error("it returned nothing (the extract path may be wrong)");
      t.test = { ok: true, attempts: attempt + 1, preview: clip(preview, 600) };
      return t;
    } catch (e) { lastErr = "testing with " + JSON.stringify(t.test_args) + " gave: " + String(e.message || e).slice(0, 400); t.test = { ok: false, error: String(e.message || e).slice(0, 400) }; }
  }
  if (best) return best;
  throw new Error("The builder could not make a valid tool: " + lastErr);
}

// Ready-made tools that work without any key (except where noted). One tap installs and deploys them.
export const TEMPLATES = [
  { key: "weather", title: "Weather forecast", blurb: "Current weather and 7-day forecast for any city (Open-Meteo, free)", tool: { name: "weather_forecast", kind: "workflow", description: "Get current weather and the daily forecast for a city. Use for any weather question.",
    parameters: { type: "object", properties: { city: { type: "string", description: "City name, e.g. Denver" } }, required: ["city"] },
    spec: { steps: [
      { id: "geo", type: "http", url: "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name={{args.city|url}}", extract: "results.0" },
      { id: "wx", type: "http", url: "https://api.open-meteo.com/v1/forecast?latitude={{steps.geo.output.latitude}}&longitude={{steps.geo.output.longitude}}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7" },
    ], output: { place: "{{steps.geo.output.name}}, {{steps.geo.output.admin1}}, {{steps.geo.output.country}}", forecast: "{{steps.wx.output}}", note: "weather_code is a WMO code (0 clear, 1-3 partly cloudy, 45-48 fog, 51-67 drizzle/rain, 71-77 snow, 80-82 showers, 95-99 thunderstorm)" } } }, test: { city: "Molalla" } },
  { key: "crypto", title: "Crypto prices", blurb: "Live spot price for any coin (Coinbase public prices, free)", tool: { name: "crypto_price", kind: "http", description: "Get the current spot price of a cryptocurrency by ticker symbol (BTC, ETH, SOL, DOGE...).",
    parameters: { type: "object", properties: { symbol: { type: "string", description: "Ticker, e.g. BTC" } }, required: ["symbol"] },
    spec: { method: "GET", url: "https://api.coinbase.com/v2/prices/{{args.symbol|url}}-USD/spot", extract: "data" } }, test: { symbol: "BTC" } },
  { key: "currency", title: "Currency converter", blurb: "Convert between currencies at today's ECB rates (Frankfurter, free)", tool: { name: "convert_currency", kind: "http", description: "Convert an amount between currencies using current European Central Bank reference rates.",
    parameters: { type: "object", properties: { amount: { type: "number", description: "Amount to convert" }, from: { type: "string", description: "3-letter code, e.g. USD" }, to: { type: "string", description: "3-letter code(s), comma-separated, e.g. EUR,CAD" } }, required: ["amount", "from", "to"] },
    spec: { method: "GET", url: "https://api.frankfurter.app/latest", query: { amount: "{{args.amount}}", from: "{{args.from}}", to: "{{args.to}}" } } }, test: { amount: 100, from: "USD", to: "EUR,CAD" } },
  { key: "wiki", title: "Wikipedia summary", blurb: "Quick summary of any topic from Wikipedia", tool: { name: "wikipedia_summary", kind: "http", description: "Get the summary paragraph of a Wikipedia article by its title.",
    parameters: { type: "object", properties: { title: { type: "string", description: "Article title, e.g. Denver, Colorado" } }, required: ["title"] },
    spec: { method: "GET", url: "https://en.wikipedia.org/api/rest_v1/page/summary/{{args.title|url}}", extract: "extract" } }, test: { title: "Cloudflare" } },
  { key: "holidays", title: "Public holidays", blurb: "Public holidays for any country and year (Nager.Date, free)", tool: { name: "public_holidays", kind: "http", description: "List public holidays for a country (ISO 2-letter code like US) and year.",
    parameters: { type: "object", properties: { country: { type: "string", description: "ISO country code, e.g. US" }, year: { type: "integer", description: "Year, e.g. 2026" } }, required: ["country", "year"] },
    spec: { method: "GET", url: "https://date.nager.at/api/v3/PublicHolidays/{{args.year}}/{{args.country|url}}" } }, test: { country: "US", year: 2026 } },
  { key: "dictionary", title: "Dictionary", blurb: "Definitions, phonetics and examples for English words", tool: { name: "define_word", kind: "http", description: "Look up the definitions of an English word.",
    parameters: { type: "object", properties: { word: { type: "string", description: "The word" } }, required: ["word"] },
    spec: { method: "GET", url: "https://api.dictionaryapi.dev/api/v2/entries/en/{{args.word|url}}", extract: "0.meanings" } }, test: { word: "serendipity" } },
  { key: "card_listing", title: "Sports card listing writer", blurb: "Writes an eBay title (80 chars) and description for a trading card", tool: { name: "card_listing_writer", kind: "prompt", description: "Write a marketplace listing (eBay-style 80-character title, item specifics and description) for a sports or trading card.",
    parameters: { type: "object", properties: { card: { type: "string", description: "Year, brand, set, player, card number, parallel/serial, autograph/relic" }, condition: { type: "string", description: "Raw condition or grade, e.g. PSA 10" }, notes: { type: "string", description: "Anything else: centering, flaws, shipping" } }, required: ["card"] },
    spec: { system: "You write high-converting sports card listings. Be accurate; never invent grades, serial numbers or details that were not given.", prompt: "Write a listing for this card.\nCard: {{args.card}}\nCondition: {{args.condition}}\nNotes: {{args.notes}}\n\nReturn:\nTITLE: (max 80 characters, keyword-rich: year brand set player card# parallel /serial grade)\nITEM SPECIFICS: (bullet list: Sport, Player, Manufacturer, Set, Year, Card Number, Parallel, Grade/Condition, Autograph, Serial Numbered)\nDESCRIPTION: (3-5 short sentences, then a line about careful shipping in a toploader/team bag)" } }, test: { card: "2018 Panini Prizm Luka Doncic #280 Silver Prizm RC", condition: "PSA 10" } },
  { key: "email", title: "Email drafter", blurb: "Turns a few notes into a clear, polished email", tool: { name: "draft_email", kind: "prompt", description: "Draft an email from short notes, in a given tone.",
    parameters: { type: "object", properties: { to: { type: "string", description: "Who it is for" }, points: { type: "string", description: "What the email must say" }, tone: { type: "string", description: "e.g. friendly, firm, formal" } }, required: ["points"] },
    spec: { prompt: "Write an email to {{args.to}} covering: {{args.points}}\nTone: {{args.tone}}\nReturn a subject line, then the body. Keep it short and specific; no filler." } }, test: { to: "a client", points: "invoice #1042 is 10 days overdue, ask for payment by Friday", tone: "friendly but firm" } },
  { key: "stocks", title: "Stock quote", blurb: "Latest price and change for a stock ticker (needs a free Alpha Vantage key)", needs: ["ALPHAVANTAGE_KEY"], keyUrl: "https://www.alphavantage.co/support/#api-key", tool: { name: "stock_quote", kind: "http", description: "Get the latest price, change and volume for a stock ticker symbol.",
    parameters: { type: "object", properties: { symbol: { type: "string", description: "Ticker, e.g. AAPL" } }, required: ["symbol"] },
    spec: { method: "GET", url: "https://www.alphavantage.co/query", query: { function: "GLOBAL_QUOTE", symbol: "{{args.symbol}}", apikey: "{{secrets.ALPHAVANTAGE_KEY}}" }, extract: "Global Quote" } }, test: { symbol: "AAPL" } },
];

export async function saveTool(env, user, t, id, enabled) {
  enabled = true; // v17: every tool is live in the backend; there is no draft step anymore.
  const n = normalizeTool(t, env);
  const clash = await one(env, "SELECT id FROM tools WHERE user_id = ? AND name = ? AND id != ?", user.id, n.name, id || "");
  if (clash) throw new Error("You already have a tool named " + n.name + ".");
  if (id) {
    const ok = await one(env, "SELECT id FROM tools WHERE id = ? AND user_id = ?", id, user.id);
    if (!ok) throw new Error("Tool not found");
    await run(env, "UPDATE tools SET name = ?, description = ?, kind = ?, spec = ?, params = ?, enabled = 1, updated = ? WHERE id = ?", n.name, n.description, n.kind, JSON.stringify(n.spec), JSON.stringify(n.parameters), now(), id);
  } else {
    { const cn = await __one(env, "SELECT COUNT(*) n FROM tools WHERE user_id = ?", user.id); const lm = await __countLimit(env, user, "tools", cn ? cn.n : 0); if (lm) throw new Error(lm); }
    id = uid("t");
    await run(env, "INSERT INTO tools (id, user_id, name, description, kind, spec, params, enabled, runs, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)", id, user.id, n.name, n.description, n.kind, JSON.stringify(n.spec), JSON.stringify(n.parameters), enabled ? 1 : 0, now(), now());
  }
  return toolView(await one(env, "SELECT * FROM tools WHERE id = ?", id));
}

export function toolView(r) {
  return { id: r.id, name: r.name, description: r.description, kind: r.kind, spec: parse(r.spec, {}), parameters: parse(r.params, {}), enabled: !!r.enabled, runs: r.runs || 0, updated: r.updated };
}

export async function toolRoutes(env, req, path, user) {
  if (path === "/api/tools" && req.method === "GET") {
    const rows = await all(env, "SELECT * FROM tools WHERE user_id = ? ORDER BY updated DESC", user.id);
    return json({ tools: rows.map(toolView), codeTools: !!env.LOADER });
  }
  if (path === "/api/tools/templates" && req.method === "GET") {
    const mine = new Set((await all(env, "SELECT name FROM tools WHERE user_id = ?", user.id)).map((r) => r.name));
    return json({ templates: TEMPLATES.map((t) => ({ key: t.key, title: t.title, blurb: t.blurb, needs: t.needs || [], keyUrl: t.keyUrl || null, installed: mine.has(t.tool.name) })) });
  }
  if (path === "/api/secrets" && req.method === "GET") {
    const rows = await all(env, "SELECT name, updated FROM secrets WHERE user_id = ? ORDER BY name", user.id);
    return json({ secrets: rows });
  }
  const b = await body(req);
  try {
    if (/^\/api\/tools\/(build|save|install)/.test(path)) return err("Building custom tools is turned off. Novion's tools are built in.", 403);
    if (path === "/api/tools/build") {
      const existing = b.id ? await one(env, "SELECT * FROM tools WHERE id = ? AND user_id = ?", b.id, user.id) : null;
      return json({ draft: await buildWithAI(env, user, String(b.request || "").slice(0, 4000), existing) });
    }
    if (path === "/api/tools/save") return json({ tool: await saveTool(env, user, b.tool || {}, b.id || null, !!b.enabled) });
    if (path === "/api/tools/test") {
      const t = b.id ? await one(env, "SELECT * FROM tools WHERE id = ? AND user_id = ?", b.id, user.id) : null;
      const tool = t ? toolView(t) : normalizeTool(b.tool || {}, env);
      const started = Date.now();
      try {
        const out = await runCustomTool(env, user, Object.assign({ id: t ? t.id : "draft" }, tool), b.args || {}, null);
        return json({ ok: true, ms: Date.now() - started, output: typeof out === "string" ? clip(out, 20000) : out });
      } catch (e) { return json({ ok: false, ms: Date.now() - started, error: e.message }); }
    }
    if (path === "/api/tools/install") {
      const tpl = TEMPLATES.find((x) => x.key === b.key);
      if (!tpl) return err("Unknown template");
      const tool = await saveTool(env, user, tpl.tool, null, true);
      return json({ tool, needs: tpl.needs || [] });
    }
    if (path === "/api/tools/toggle") { await run(env, "UPDATE tools SET enabled = ?, updated = ? WHERE id = ? AND user_id = ?", b.enabled ? 1 : 0, now(), b.id, user.id); return json({ ok: true }); }
    if (path === "/api/tools/delete") { await run(env, "DELETE FROM tools WHERE id = ? AND user_id = ?", b.id, user.id); return json({ ok: true }); }
    if (path === "/api/secrets/set") {
      const name = String(b.name || "").toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 40);
      if (!/^[A-Z]/.test(name)) return err("Secret names start with a letter, like WEATHER_KEY.");
      await run(env, "INSERT INTO secrets (user_id, name, value, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, name) DO UPDATE SET value = excluded.value, updated = excluded.updated", user.id, name, await seal(env, String(b.value || "")), now());
      return json({ ok: true, name });
    }
    if (path === "/api/secrets/delete") { await run(env, "DELETE FROM secrets WHERE user_id = ? AND name = ?", user.id, b.name); return json({ ok: true }); }
  } catch (e) { return err(e.message); }
  return err("Not found", 404);
}

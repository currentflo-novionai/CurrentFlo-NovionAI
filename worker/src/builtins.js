import { runProject, readArtifact, applyLint } from "./projects.js";
import { checkAnyCode } from "./codeplus.js";
import { KIT_APP, APP_DATA_DEF, appDataTool } from "./appkit.js";
import { runSubAgents, SPAWN_DEF } from "./agents.js";
import { runCode, exportPdf, useSkill, saveSkill, saveFile } from "./studio.js";
import { writeFiles, editFiles, readMany, searchProject, projectFiles } from "./projkit.js";
import { BUILD_DEF34, IMPORT_DEF34, buildApp34, githubImport34, skipCheck34, remind34 } from "./real34.js";
import { saveMemory, searchMemories, searchChats } from "./brain.js";
import { appleEvents, appleAddEvent } from "./apple.js";
import { phoneContext, queuePhoneAction } from "./phone.js";
// Tools every chat has: web search and fetch, images, artifacts, memory, and building new tools.
import { uid, now, clip, safeUrl, b64, unseal, fitHtml } from "./util.js";
import { all, one, run } from "./db.js";
import { recordCodeError } from "./codelessons.js";
import { buildWithAI, saveTool, loadSecrets } from "./custom.js";
import { apiCall, catalog as apiCatalog } from "./apitools.js";
import { DIRECTORY } from "./mcp.js";
import { TOOLBOX_DEF, runToolbox } from "./toolbox.js";
import { EVOLVE_DEFS, capabilityReview, scheduleTask, autoDeployable } from "./evolve.js";
import { requestPurchase, investPortfolio, requestTrade } from "./wallet.js";

const S = (d) => ({ type: "string", description: d });
export const BUILTINS = [
  { name: "web_search", group: "web", description: "Search the web for current information. Returns titles, URLs and snippets. Follow up with web_fetch to read a page.", parameters: { type: "object", properties: { query: S("Search query, a few words") }, required: ["query"] } },
  { name: "browse", group: "web", description: "Open a page in a real Chrome browser (runs JavaScript), optionally click, type, press keys or scroll, then read its text and links (and a screenshot if asked). Use it when web_fetch fails or returns little, for search boxes, filters and 'load more' buttons. Each call costs browser time (about 10 minutes a day on the free plan), so prefer web_search/web_fetch first. Never types passwords or card numbers; doesn't get around captchas or blocks.", parameters: { type: "object", properties: { url: S("https URL to open"), actions: { type: "array", description: "Optional steps in order, each one of: {click: 'button text or CSS selector'}, {type: {selector: 'field', text: '...'}}, {press: 'Enter'}, {scroll: true}, {wait: ms}", items: { type: "object" } }, screenshot: { type: "boolean", description: "Also return a screenshot" } }, required: ["url"] } },
  { name: "web_fetch", group: "web", description: "Read a public web page or API URL and return its main text (or JSON).", parameters: { type: "object", properties: { url: S("Full https URL") }, required: ["url"] } },
  { name: "generate_image", group: "image", description: "Create an image from a text description. The image is shown to the user automatically.", parameters: { type: "object", properties: { prompt: S("Detailed visual description"), }, required: ["prompt"] } },
  { name: "create_artifact", group: "artifact", description: "Create a standalone piece of content the user will keep, edit or reuse: a document, code file, HTML page or app, SVG, or Mermaid diagram. It opens in a side panel. Use for anything over about 15 lines or meant to be saved; keep short answers in chat.", parameters: { type: "object", properties: { title: S("Short title"), type: { type: "string", enum: ["markdown", "html", "react", "code", "svg", "mermaid"], description: "html = full self-contained page (inline CSS/JS); react = one React component with a default export, styled with Tailwind classes, that runs live (it may import only from react, lucide-react and recharts); code = source file; markdown = document" }, language: S("For code: language like python, javascript"), content: S("The full content") }, required: ["title", "type", "content"] } },
  { name: "update_artifact", group: "artifact", description: "Change an artifact from this chat. Prefer targeted edits: edits is a list of {old_str, new_str} exact replacements copied from the current code (a real array, not a string; each old_str must appear exactly once; include a few surrounding lines to make it unique). Send the complete content only for a full rewrite. artifact_id defaults to the newest artifact in this chat.", parameters: { type: "object", properties: { artifact_id: S("ID from Artifacts in this chat"), edits: { type: "array", description: "Exact replacements, applied in order", items: { type: "object", properties: { old_str: S("Exact current text to replace"), new_str: S("New text") }, required: ["old_str", "new_str"] } }, content: S("Complete new content (only for a full rewrite)"), title: S("Optional new title"), file: S("Title or path of the file to change, e.g. app/storage.py (instead of artifact_id)") }, required: [] } },
  { name: "remember", group: "memory", description: "Save a durable fact about the user for future conversations (preferences, people, projects). Use when the user asks you to remember something or corrects a fact; similar facts are merged, so a correction replaces the old version. Never for passwords, numbers of cards/accounts/IDs or health details.", parameters: { type: "object", properties: { content: S("One concise fact") }, required: ["content"] } },
  { name: "forget_memory", group: "memory", description: "Delete a saved memory by id when the user asks you to forget it.", parameters: { type: "object", properties: { memory_id: S("Memory id") }, required: ["memory_id"] } },
  TOOLBOX_DEF,
  ...EVOLVE_DEFS,
  { name: "connect_app", group: "connectors", description: "Offer the user a one-tap button to connect an app (Notion, GitHub, Linear, Stripe, Zapier, Apollo, HubSpot and others) when they need data or actions from an app that is not connected yet.", parameters: { type: "object", properties: { app: S("App name, for example Notion") }, required: ["app"] } },
  { name: "request_purchase", group: "wallet", description: "Ask the user to approve buying something with the card in their Wallet. First find the exact item, the real total price (with shipping/tax if known) and the https product or checkout link. The user approves every purchase and finishes checkout; you never see card details. Checks their per-purchase and monthly limits.", parameters: { type: "object", properties: { item: S("Exact item, size/qty"), merchant: S("Store"), url: S("https product or checkout link"), amount: { type: "number", description: "Total in USD" }, reason: S("One line: why this is the right pick") }, required: ["item", "amount", "url"] } },
  { name: "investing_portfolio", group: "wallet", description: "Read the user's Alpaca investing account: practice or live, value, cash, buying power, today's change and positions with gains.", parameters: { type: "object", properties: {} } },
  { name: "request_trade", group: "wallet", description: "Propose a stock/ETF/crypto market order in the user's Alpaca account. The user must approve each trade before it's placed. Research first (price, why), check investing_portfolio, and keep within their per-trade limit. Buys need amount_usd.", parameters: { type: "object", properties: { symbol: S("Ticker, e.g. VOO, AAPL, BTC/USD"), side: { type: "string", enum: ["buy", "sell"] }, amount_usd: { type: "number", description: "Dollars to buy or sell (fractional shares)" }, qty: { type: "number", description: "Shares (sells only, instead of amount_usd)" }, reason: S("One or two lines: why, and the main risk") }, required: ["symbol", "side"] } },
  { name: "api_request", group: "api", description: "Read from any service's REST API using the user's saved keys (GET only). Put the key in auth_secret (the saved secret's NAME, never the key itself). Call api_catalog first for the service's base URL, endpoints and auth style.", parameters: { type: "object", properties: { url: S("Full https URL"), auth_secret: S("Name of the saved secret to send, e.g. OPENAI_API_KEY"), auth_style: S("bearer (default), basic, x-api-key, header:NAME or query:NAME"), auth_user: S("For basic auth: the username, or {{secrets.NAME}}"), query: { type: "object", description: "Query string fields" }, headers: { type: "object", description: "Extra headers; may use {{secrets.NAME}}" } }, required: ["url"] } },
  { name: "api_write", group: "api", description: "Change something through a service's REST API (POST, PUT, PATCH, DELETE). The user approves each call before it runs. Same key rules as api_request.", parameters: { type: "object", properties: { label: S("One line saying what this does, shown to the user"), method: S("POST, PUT, PATCH or DELETE"), url: S("Full https URL"), body: { type: "object", description: "JSON body" }, form: { type: "object", description: "Form-encoded body (Stripe, Twilio)" }, auth_secret: S("Name of the saved secret to send"), auth_style: S("bearer (default), basic, x-api-key, header:NAME or query:NAME"), auth_user: S("For basic auth: the username, or {{secrets.NAME}}"), query: { type: "object" }, headers: { type: "object" } }, required: ["method", "url"] } },
  { name: "api_catalog", group: "api", description: "How to call a service's API: base URL, auth, key endpoints and the secret name to save its key under. Services: OpenAI, Anthropic, Gemini, Groq, OpenRouter, Hugging Face, eBay, Shopify, Meta (Facebook/Instagram), X, TikTok, YouTube, QuickBooks, Stripe, Twilio, Mailchimp, GitHub, Cloudflare, PriceCharting, and 40 more (Vercel, Netlify, Supabase, GitLab, Jira, Linear, Notion, Airtable, Slack, Discord, Telegram, SendGrid, Resend, HubSpot, Square, Shippo, PSA certs, Sentry, FRED, Finnhub and others). Leave service empty to list them.", parameters: { type: "object", properties: { service: S("Service name, or empty to list all") } } },
];

// Search sources, best first: Tavily or Brave (Worker secret or the user's own Secrets), then DuckDuckGo Lite, then Wikipedia.
const WS = new Map();
async function webSearch(env, user, q) {
  const k = user.id + "|" + String(q).trim().toLowerCase(); const h = WS.get(k);
  if (h && Date.now() - h.t < 300000) return h.v;
  const v = await webSearchRaw(env, user, q);
  WS.set(k, { t: Date.now(), v: v }); if (WS.size > 60) WS.delete(WS.keys().next().value);
  return v;
}
// ---- v17: real web results from a headless browser when the free search sources come up empty.
let BROWSER_SEARCH_OFF_UNTIL = 0;
const BR_MISS = new Map();
function bingTarget(href) {
  try {
    const u = new URL(href);
    if (/(^|\.)bing\.com$/.test(u.hostname) && u.searchParams.get("u")) {
      const v = u.searchParams.get("u");
      if (/^a1/.test(v)) { const s = v.slice(2).replace(/-/g, "+").replace(/_/g, "/"); return atob(s + "===".slice((s.length + 3) % 4)); }
    }
  } catch (e) {}
  return href;
}
async function browserSearch(env, q) {
  if (!env.BROWSER || Date.now() < BROWSER_SEARCH_OFF_UNTIL) return [];
  const mk = String(q).trim().toLowerCase();
  if ((BR_MISS.get(mk) || 0) > Date.now() - 60000) return [];
  let b;
  try { b = await openBrowser(env); }
  catch (e) { BROWSER_SEARCH_OFF_UNTIL = Date.now() + 30 * 60000; return []; }
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const at = await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const sid = at.sessionId;
    const ev = (expr) => b.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid, 8000).then((r) => (r && r.result ? r.result.value : undefined));
    await b.send("Page.navigate", { url: "https://www.bing.com/search?setlang=en-US&cc=US&q=" + encodeURIComponent(q) }, sid, 15000);
    const grab = "Array.prototype.slice.call(document.querySelectorAll('li.b_algo')).slice(0,8).map(function(li){var a=li.querySelector('h2 a');var p=li.querySelector('.b_caption p, p.b_lineclamp2, p.b_lineclamp3, p.b_lineclamp4, .b_snippet, p');return a&&a.href?{title:(a.textContent||'').replace(/\\s+/g,' ').trim(),url:a.href,snippet:p?(p.textContent||'').replace(/\\s+/g,' ').trim():''}:null}).filter(Boolean)";
    const end = Date.now() + 9000;
    let res = [];
    while (Date.now() < end) {
      res = (await ev(grab).catch(() => [])) || [];
      if (res.length) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    // Search engines sometimes serve off-topic results to cloud servers: keep only results that mention the query's key words.
    const toks = mk.split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(the|and|for|with|price|prices|value|sold|how|what|best|from|about|that|this|are|was|new|top)$/.test(w));
    const need = toks.length >= 4 ? 2 : 1;
    let out = res.map((o) => ({ title: clip(o.title, 200), url: bingTarget(o.url), snippet: clip(o.snippet, 400) })).filter((o) => /^https?:/.test(o.url) && !/(^|\.)bing\.com\//.test(o.url.replace(/^https?:\/\//, "")));
    out = out.filter((o) => { const tt = (o.title + " " + o.snippet + " " + o.url).toLowerCase(); return toks.filter((w) => tt.indexOf(w) >= 0).length >= need; });
    if (out.length < 2) { BR_MISS.set(mk, Date.now()); if (BR_MISS.size > 100) BR_MISS.delete(BR_MISS.keys().next().value); return []; }
    return out;
  } catch (e) {
    if (/429|limit|quota/i.test(String(e && e.message))) BROWSER_SEARCH_OFF_UNTIL = Date.now() + 30 * 60000;
    return [];
  } finally { try { await b.close(); } catch (e) {} }
}

async function webSearchRaw(env, user, q) {
  const mine = await loadSecrets(env, user.id).catch(() => ({}));
  const tavily = mine.TAVILY_API_KEY || env.TAVILY_API_KEY, brave = mine.BRAVE_API_KEY || env.BRAVE_API_KEY;
  const strip = (s) => String(s || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  const errors = [];
  if (tavily) {
    try {
      const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + tavily }, body: JSON.stringify({ query: q, max_results: 8, api_key: tavily }) });
      const j = await r.json();
      if (Array.isArray(j.results) && j.results.length) return j.results.slice(0, 8).map((x) => ({ title: x.title, url: x.url, snippet: clip(x.content || "", 400) }));
      errors.push("Tavily: " + (j.detail || j.error || r.status));
    } catch (e) { errors.push("Tavily: " + e.message); }
  }
  if (brave) {
    try {
      const r = await fetch("https://api.search.brave.com/res/v1/web/search?count=8&q=" + encodeURIComponent(q), { headers: { accept: "application/json", "x-subscription-token": brave } });
      const j = await r.json();
      const res = ((j.web && j.web.results) || []).slice(0, 8).map((x) => ({ title: x.title, url: x.url, snippet: strip(x.description) }));
      if (res.length) return res;
      errors.push("Brave: HTTP " + r.status);
    } catch (e) { errors.push("Brave: " + e.message); }
  }
  // Ollama web search (uses the user's Ollama Cloud key when they have one).
  try {
    const row = await one(env, "SELECT secret FROM providers WHERE user_id = ? AND provider = 'ollama'", user.id);
    const ok = row && row.secret ? await unseal(env, row.secret) : null;
    if (ok) {
      const r = await fetch("https://ollama.com/api/web_search", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + ok }, body: JSON.stringify({ query: q, max_results: 8 }) });
      const j = r.ok ? await r.json() : null;
      const res = ((j && j.results) || []).slice(0, 8).map((x) => ({ title: x.title, url: x.url, snippet: clip(strip(x.content || ""), 400) }));
      if (res.length) return res;
      errors.push("Ollama search: HTTP " + r.status);
    }
  } catch (e) { errors.push("Ollama search: " + e.message); }
  // Bing RSS: free, no key, works from Cloudflare. Its ranking is loose, so keep only results that match the query.
  try {
    const bing = async (qq) => {
      const r = await fetch("https://www.bing.com/search?format=rss&count=15&setlang=en-US&cc=US&q=" + encodeURIComponent(qq), { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", accept: "application/rss+xml, text/xml" } });
      const x = await r.text(); const res = [];
      for (const it of x.split("<item>").slice(1)) {
        const g = (t) => { const m = it.match(new RegExp("<" + t + ">([\\s\\S]*?)</" + t + ">")); return m ? strip(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")) : ""; };
        const url = g("link"); if (url && /^https?:/.test(url)) res.push({ title: g("title"), url, snippet: g("description") });
      }
      return res;
    };
    const STOPW = /^(the|and|for|with|price|prices|current|currently|how|what|whats|best|near|from|about|into|that|this|are|was|much|worth|value|find|get|show|tell|today|now|latest|new)$/;
    const toks = String(q).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOPW.test(w));
    const score = (o) => { const t = (o.title + " " + o.snippet + " " + o.url).toLowerCase(); return toks.filter((w) => t.includes(w)).length; };
    const need = toks.length >= 3 ? Math.ceil(toks.length * 0.5) : 1;
    const seen = new Set(); const pool = [];
    const add = (arr) => { for (const o of arr) { if (seen.has(o.url)) continue; seen.add(o.url); pool.push(o); } };
    add(await bing(q));
    let good = pool.filter((o) => score(o) >= need);
    if (good.length < 3 && toks.length >= 3) {
      const key = toks.filter((w) => !/^\d+$/.test(w)).sort((a, b) => b.length - a.length).slice(0, 2);
      add(await bing(key.map((w) => "\"" + w + "\"").join(" ") + " " + toks.filter((w) => key.indexOf(w) < 0).join(" ")));
      good = pool.filter((o) => score(o) >= need);
    }
    if (good.length) {
      // v17: a result set from one site, or one that only matches through its URL, is usually junk: try the real browser search first.
      const hosts = new Set(good.map((o) => { try { return new URL(o.url).hostname.replace(/^www\./, ""); } catch (e) { return o.url; } }));
      const strong = good.filter((o) => { const tt = (o.title + " " + o.snippet).toLowerCase(); return toks.filter((w) => tt.includes(w)).length >= need; });
      if (hosts.size >= 2 && strong.length >= 2) return good.sort((a, b) => score(b) - score(a)).slice(0, 8);
      const br = await browserSearch(env, q).catch(() => []);
      if (br.length) return br;
      return good.sort((a, b) => score(b) - score(a)).slice(0, 8);
    }
    const loose = pool.filter((o) => score(o) >= Math.min(2, need)).sort((a, b) => score(b) - score(a));
    if (loose.length >= 2) { const br = await browserSearch(env, q).catch(() => []); if (br.length) return br; return loose.slice(0, 8).map((o) => Object.assign({}, o, { note: "Loose match: check each result is really about the question before using it." })); }
    errors.push("Bing: no relevant results");
  } catch (e) { errors.push("Bing: " + e.message); }
  try {
    const r = await fetch("https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent(q), { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", accept: "text/html" } });
    const html = await r.text();
    const out = [];
    const re = /<a[^>]+href="([^"]+)"[^>]*class=['"]result-link['"][^>]*>([\s\S]*?)<\/a>[\s\S]*?class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/g;
    let m;
    while ((m = re.exec(html)) && out.length < 8) {
      let url = m[1]; const u = url.match(/uddg=([^&]+)/); if (u) url = decodeURIComponent(u[1]);
      if (url.startsWith("//")) url = "https:" + url;
      if (/duckduckgo\.com/.test(url)) continue;
      out.push({ title: strip(m[2]), url, snippet: strip(m[3]) });
    }
    if (out.length) return out;
    errors.push("DuckDuckGo: blocked (HTTP " + r.status + ")");
  } catch (e) { errors.push("DuckDuckGo: " + e.message); }
  try { const br = await browserSearch(env, q); if (br.length) return br; errors.push("Browser search: no results"); } catch (e) { errors.push("Browser search: " + e.message); }
  const w = await fetch("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=6&srsearch=" + encodeURIComponent(q), { headers: { "user-agent": "Novion/2.0" } }).then((r) => r.json()).catch(() => null);
  const hits = (w && w.query && w.query.search) || [];
  if (hits.length) return hits.map((h) => ({ title: h.title + " (Wikipedia)", url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(h.title.replace(/ /g, "_")), snippet: strip(h.snippet), note: "General web search is unavailable; these are Wikipedia results. Add a free TAVILY_API_KEY in Settings → Secrets for full web search." }));
  throw new Error("Web search is unavailable (" + errors.join("; ") + "). Add a free TAVILY_API_KEY in Settings → Secrets.");
}

const ROBOTS = new Map();
async function robotsAllowed(u) {
  let rules = ROBOTS.get(u.origin);
  if (!rules) {
    rules = [];
    try {
      const r = await Promise.race([fetch(u.origin + "/robots.txt", { headers: { "user-agent": "Novion/2.0" } }), new Promise((_, j) => setTimeout(() => j(new Error("slow")), 2500))]);
      if (r.ok && /text\/plain/i.test(r.headers.get("content-type") || "text/plain")) {
        const txt = (await r.text()).slice(0, 200000);
        let applies = false, agentRun = false;
        for (const raw of txt.split(/\r?\n/)) {
          const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
          const i = line.indexOf(":"); if (i < 0) continue;
          const k = line.slice(0, i).trim().toLowerCase(), val = line.slice(i + 1).trim();
          if (k === "user-agent") { if (!agentRun) applies = false; agentRun = true; if (val === "*" || /novion/i.test(val)) applies = true; }
          else { agentRun = false; if (applies && (k === "disallow" || k === "allow") && val) rules.push({ allow: k === "allow", path: val }); }
        }
      }
    } catch (e) { /* no robots.txt or too slow: allowed */ }
    if (ROBOTS.size > 300) ROBOTS.clear();
    ROBOTS.set(u.origin, rules);
  }
  const p = u.pathname + u.search;
  let best = null;
  for (const r of rules) {
    let pat = r.path; const anchored = pat.endsWith("$"); if (anchored) pat = pat.slice(0, -1);
    const re = new RegExp("^" + pat.split("*").map((s) => s.replace(/[.+?^(){}|[\]\\$]/g, "\\$&")).join(".*") + (anchored ? "$" : ""));
    if (re.test(p) && (!best || pat.length > best.len || (pat.length === best.len && r.allow))) best = { len: pat.length, allow: r.allow };
  }
  return !best || best.allow;
}

// ---- browse: a real headless Chrome (Cloudflare Browser Run) driven over the DevTools protocol.
// ---- Self-check: run a react/html artifact in a real headless browser, click its buttons, collect errors.
const PREVIEW_COLLECT = "<scr" + "ipt>(function(){window.__errs=[];function P(m){try{m=String(m);if(/tailwind|favicon|DevTools/i.test(m))return;if(window.__errs.indexOf(m)<0)window.__errs.push(m.slice(0,300));}catch(x){}}window.addEventListener('error',function(e){P((e.message||'Error')+(e.lineno?' (line '+e.lineno+')':''));});window.addEventListener('unhandledrejection',function(e){var r=e.reason;P('Unhandled promise rejection: '+((r&&r.message)||r));});var ce=console.error;console.error=function(){P('console.error: '+Array.prototype.map.call(arguments,function(a){return a&&a.message?a.message:String(a);}).join(' '));try{ce.apply(console,arguments);}catch(x){}};window.alert=function(){};window.confirm=function(){return true;};window.prompt=function(){return '';};var d={};var m={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},setItem:function(k,v){d[String(k)]=String(v);},removeItem:function(k){delete d[k];},clear:function(){d={};},key:function(i){return Object.keys(d)[i]||null;},get length(){return Object.keys(d).length;}};['localStorage','sessionStorage'].forEach(function(n){var ok=false;try{window[n].setItem('__t','1');window[n].removeItem('__t');ok=true;}catch(e){}if(!ok){try{Object.defineProperty(window,n,{value:m,configurable:true});}catch(e){}}});})();(" + KIT_APP.trim() + ")('check',{check:1});</scr" + "ipt>"; // v21: the same kit apps get when published, in its on-device mode
function previewReactDoc(src) {
  var code = String(src || "");
  var LIBS = { "react": "React", "react-dom": "ReactDOM", "react-dom/client": "ReactDOM", "lucide-react": "LucideReact", "recharts": "Recharts" };
  var name = null, m = code.match(/export\s+default\s+function\s+([A-Za-z_$][\w$]*)/) || code.match(/export\s+default\s+(?:class\s+)?([A-Za-z_$][\w$]*)\s*;?/);
  if (m) name = m[1];
  code = code.replace(/^[ \t]*import\s+([\s\S]+?)\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, function (all, spec, lib) {
    var G = LIBS[lib];
    if (!G) return "/* not available in preview: " + lib + " */";
    var out = [], named = spec.match(/\{([\s\S]*)\}/), star = spec.match(/\*\s+as\s+([A-Za-z_$][\w$]*)/);
    if (star) out.push("const " + star[1] + " = window." + G + ";");
    if (named) out.push("const { " + named[1].split(",").map(function (p) { p = p.trim(); if (!p) return ""; var a = p.split(/\s+as\s+/); return a.length > 1 ? a[0].trim() + ": " + a[1].trim() : p; }).filter(Boolean).join(", ") + " } = window." + G + " || {};");
    var def = spec.replace(/\{[\s\S]*\}/, "").replace(/\*\s+as\s+[A-Za-z_$][\w$]*/, "").replace(/,/g, " ").trim();
    if (def && def !== G) out.push("const " + def + " = window." + G + ";");
    return out.join(" ");
  });
  code = code.replace(/^[ \t]*import\s+['"][^'"]+['"];?[ \t]*$/gm, "");
  code = code.replace(/export\s+default\s+function/, "function").replace(/export\s+default\s+class/, "class").replace(/^[ \t]*export\s+default\s+[A-Za-z_$][\w$]*\s*;?[ \t]*$/m, "").replace(/^([ \t]*)export\s+(const|let|var|function|class)\s/gm, "$1$2 ");
  if (!name) { var f = code.match(/function\s+([A-Z][\w$]*)\s*\(/) || code.match(/(?:const|let|var)\s+([A-Z][\w$]*)\s*=/); name = f ? f[1] : "App"; }
  var needLucide = /window\.LucideReact/.test(code), needCharts = /window\.Recharts/.test(code);
  var S = function (u) { return "<scr" + "ipt" + (u.indexOf("unpkg.com") >= 0 ? " crossorigin=\"anonymous\"" : "") + " src=\"" + u + "\"></scr" + "ipt>"; };
  return "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" + PREVIEW_COLLECT +
    "<scr" + "ipt>window.addEventListener('error',function(e){var d=document.getElementById('err');if(d){d.style.display='block';d.textContent='Preview error: '+(e.message||e);}});</scr" + "ipt>" +
    S("https://cdn.tailwindcss.com") +
    S("https://unpkg.com/react@18.3.1/umd/react.production.min.js") +
    S("https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js") +
    "<scr" + "ipt>window.react = window.React;</scr" + "ipt>" +
    (needCharts ? S("https://unpkg.com/prop-types@15.8.1/prop-types.min.js") + S("https://unpkg.com/recharts@2.12.7/umd/Recharts.js") : "") +
    (needLucide ? S("https://unpkg.com/lucide-react@0.395.0/dist/umd/lucide-react.js") : "") +
    S("https://unpkg.com/@babel/standalone@7.25.6/babel.min.js") +
    "<style>body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}#err{display:none;margin:12px;padding:12px;border-radius:8px;background:#fee2e2;color:#991b1b;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap}</style></head><body><div id=\"err\"></div><div id=\"root\"></div>" +
    "<scr" + "ipt type=\"text/babel\" data-presets=\"env,react\">\nconst { useState, useEffect, useRef, useMemo, useCallback, useReducer, useContext, createContext, Fragment } = React;\n{\n" +
    code.replace(/<\/script/gi, "<\\/script") +
    "\n;ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(" + name + "));\n}\n</scr" + "ipt></body></html>";
}
function previewHtml(type, content) {
  if (type === "react") return previewReactDoc(content);
  const doc = String(content || "");
  return /<head[^>]*>/i.test(doc) ? doc.replace(/<head[^>]*>/i, (mm) => mm + PREVIEW_COLLECT) : PREVIEW_COLLECT + doc;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// v20: looks at the same page at phone width and names what doesn't fit: sideways scrolling, or a canvas, button or field cut off.
async function phoneFit20(b, sid, ev) {
  await b.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 760, deviceScaleFactor: 1, mobile: true }, sid);
  await pause(350);
  const js = "(function(){var d=document.documentElement,W=d.clientWidth,B=document.body,out=[],n=0;" +
    "function scrolls(e){for(var p=e.parentElement;p&&p!==B&&p!==d;p=p.parentElement){var o=getComputedStyle(p).overflowX;if((o==='auto'||o==='scroll')&&p.scrollWidth>p.clientWidth)return true;}return false;}" +
    "function nm(e){return e.tagName.toLowerCase()+(e.id?'#'+e.id:(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/)[0]:''));}" +
    "var hid=/hidden|clip/.test(getComputedStyle(d).overflowX)||(B&&/hidden|clip/.test(getComputedStyle(B).overflowX)),wide=d.scrollWidth>W+6;" +
    "var els=document.querySelectorAll(wide&&!hid?'body *':'canvas,button,input,select,textarea,video');" +
    "for(var i=0;i<els.length&&i<2500&&n<4;i++){var e=els[i],r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;var cs=getComputedStyle(e);if(cs.visibility==='hidden'||cs.position==='fixed'&&cs.opacity==='0')continue;if((r.right>W+6||r.left<-6&&/^(CANVAS|BUTTON|INPUT)$/.test(e.tagName))&&!scrolls(e)){out.push(nm(e)+' ('+Math.round(r.width)+'px wide, ends at '+Math.round(r.right)+'px)');n++;}}" +
    "var ed=[],ts=document.querySelectorAll('h1,h2,h3,p,li');for(var j=0;j<ts.length&&j<400&&ed.length<3;j++){var t=ts[j];if((t.textContent||'').trim().length<4)continue;var g=document.createRange();g.selectNodeContents(t);var q=g.getBoundingClientRect();if(q.width>40&&q.height>8&&q.left>=-2&&q.left<7&&q.right<=W+6&&!scrolls(t))ed.push(nm(t));}" +
    "if(ed.length)out.push('text touches the left edge of the screen ('+ed.join(', ')+'): give every section 20px side padding');" +
    "return out.join('; ');})()";
  const found = String((await ev(js).catch(() => "")) || "");
  await b.send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
  await pause(150);
  return found.slice(0, 400);
}
// v20.1: a game is really played for a few seconds (Start, then the pointer sweeps and keys are pressed), because most game bugs only show after Start.
const PLAY20 = "(function(){var c=document.querySelector('canvas');if(!c||/chart/i.test(c.id+' '+c.className))return 0;var vis=function(x){var r=x.getBoundingClientRect();return r.width>1&&r.height>1&&getComputedStyle(x).visibility!=='hidden';};" +
  "var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return vis(x)&&/start|play|begin|new game|tap to/i.test(x.textContent);})[0];if(b)b.click();" +
  "var n=0,t=setInterval(function(){if(++n>28){clearInterval(t);return;}var r=c.getBoundingClientRect(),o={clientX:r.left+r.width*(0.5+0.42*Math.sin(n/3)),clientY:r.top+r.height*0.85,bubbles:true,cancelable:true,pointerId:1,buttons:1};" +
  "try{if(n===1){c.dispatchEvent(new PointerEvent('pointerdown',o));c.dispatchEvent(new MouseEvent('mousedown',o));}c.dispatchEvent(new PointerEvent('pointermove',o));c.dispatchEvent(new MouseEvent('mousemove',o));if(n%7===0){var k={key:n%2?'ArrowLeft':' ',code:n%2?'ArrowLeft':'Space',bubbles:true};document.dispatchEvent(new KeyboardEvent('keydown',k));document.dispatchEvent(new KeyboardEvent('keyup',k));}}catch(e){}},120);return 1;})()";
const BLANK20 = "(function(){var c=document.querySelector('canvas');if(!c||c.width<2||c.height<2)return false;var g=c.getContext('2d');if(!g)return false;var s=document.createElement('canvas');s.width=120;s.height=120;var q=s.getContext('2d');q.fillStyle=getComputedStyle(c).backgroundColor||'#000';q.fillRect(0,0,120,120);q.drawImage(c,0,0,120,120);var d=q.getImageData(0,0,120,120).data,lo=[255,255,255],hi=[0,0,0];for(var i=0;i<d.length;i+=4)for(var k=0;k<3;k++){if(d[i+k]<lo[k])lo[k]=d[i+k];if(d[i+k]>hi[k])hi[k]=d[i+k];}return Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])<40;})()";
// v21: for apps two people use together. Opens a room (the kit's check mode adds a pretend friend) and sees whether anything is ever shared.
const JOIN21 = "(function(){if((window.__nvrooms||[]).length)return 1;var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){var r=x.getBoundingClientRect();return r.width>1&&r.height>1&&/create|start|new (room|game)|host|play|begin|open|join/i.test(x.textContent);})[0];if(b)b.click();return 1;})()";
async function checkArtifact(env, type, content) {
  if (!env.BROWSER || !/^(react|html)$/.test(type)) return null;
  const t0 = Date.now();
  const b = await openBrowser(env);
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const at = await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const sid = at.sessionId;
    await b.send("Page.enable", {}, sid).catch(() => {});
    await b.send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false }, sid).catch(() => {});
    await b.send("Page.navigate", { url: "data:text/html;charset=utf-8," + encodeURIComponent(previewHtml(type, content)) }, sid, 15000);
    const ev = (expr, ms) => b.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid, ms || 8000).then((r) => (r && r.result ? r.result.value : undefined));
    const b34 = type === "html" && String(content || "").indexOf("<!-- novion-build") >= 0; // v34: a built app is ready when its loader says so (its packages load from the CDN first)
    const end = Date.now() + (b34 ? 22000 : type === "react" ? 10000 : 4000);
    while (Date.now() < end) {
      const ok = await ev(b34 ? "!!(window.__nvBuild&&window.__nvBuild.status!=='loading')" : "document.readyState==='complete'&&(!document.getElementById('root')||document.getElementById('root').children.length>0||((window.__errs||[]).length>0))").catch(() => false);
      if (ok) break;
      await pause(400);
    }
    if (b34 && (await ev("window.__nvBuild?window.__nvBuild.status:'none'").catch(() => "")) === "loading") throw new Error("the app's packages were still loading after 20 seconds");
    await pause(700);
    const phone = await phoneFit20(b, sid, ev).catch(() => "");
    const r = JSON.parse((await ev("JSON.stringify({e:window.__errs||[],root:document.getElementById('root')?document.getElementById('root').children.length:-1,btn:document.querySelectorAll('button').length})")) || "{}");
    let clicked = 0;
    const isRoom = /\bnovion\s*\.\s*room\s*\(/.test(content);
    if (isRoom && !(r.e || []).length) { await ev(JOIN21).catch(() => 0); await pause(1300); r.e = JSON.parse((await ev("JSON.stringify(window.__errs||[])").catch(() => "")) || "[]"); }
    const played = !(r.e || []).length && (await ev(PLAY20).catch(() => 0));
    if (played) {
      await pause(3600);
      r.e = JSON.parse((await ev("JSON.stringify(window.__errs||[])")) || "[]");
      if (!r.e.length && (await ev(BLANK20).catch(() => false)) === true) r.e = ["The canvas is blank or nearly one color while the game is running, so the player can't see anything. Canvas can't read CSS variables: fillStyle = 'var(--x)' is ignored. Use real colors, and check that the game draws after Start."];
    }
    let live = "";
    if (isRoom) {
      const q = await ev("(function(){var q=window.__nvrooms||[];return q.length?(q.some(function(x){return x.n>0;})?'ok':'quiet'):'none';})()").catch(() => "");
      if (q === "quiet") live = "a second player joined, but room.set and room.send were never called, so nothing is shared. Shared state starts as {} (an empty object, never null), so the first player must set it up when it's missing: if (seat === 0 && players.length > 1 && !room.state.board) room.set({board, turn: 0})";
      if (!/\bnovion\s*\.\s*invite\s*\(/.test(content)) live += (live ? ". Also, " : "") + "there is no working way to invite anyone: a button must call novion.invite(code, 'Play me!'). The page runs in a frame, so links built from window.location don't work";
    }
    if (!(r.e || []).length && r.btn > 0) {
      clicked = (await ev("(function(){var b=Array.prototype.slice.call(document.querySelectorAll('button')).slice(0,12);b.forEach(function(x){try{x.click();}catch(e){window.__errs.push('Click error: '+e.message);}});return b.length;})()")) || 0;
      await pause(900);
      r.e = JSON.parse((await ev("JSON.stringify(window.__errs||[])")) || "[]");
    }
    if ((type === "react" || b34) && r.root === 0 && !(r.e || []).length) r.e = ["The app rendered nothing (blank screen): the component returned nothing or never mounted."];
    return { errors: (r.e || []).slice(0, 6), clicked, played: !!played, phone, live, ms: Date.now() - t0 };
  } finally { await b.close(); }
}
// v20: a 1200x630 JPEG of a page, game or app (base64), for link previews. Same sandbox and browser as the check above.
export async function shootArtifact(env, type, content) {
  const doc = type === "svg" ? "<!doctype html><body style=\"margin:0;display:grid;place-items:center;min-height:100vh;background:#fff\">" + String(content || "") + "</body>" : previewHtml(type, content);
  const b = await openBrowser(env);
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const sid = (await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true })).sessionId;
    await b.send("Page.enable", {}, sid).catch(() => {});
    await b.send("Emulation.setDeviceMetricsOverride", { width: 960, height: 504, deviceScaleFactor: 1.25, mobile: false }, sid).catch(() => {});
    await b.send("Page.navigate", { url: "data:text/html;charset=utf-8," + encodeURIComponent(doc) }, sid, 15000);
    const end = Date.now() + (type === "react" ? 10000 : String(doc).indexOf("<!-- novion-build") >= 0 ? 15000 : 4000); // v34: a built app loads its packages first
    while (Date.now() < end) {
      const r = await b.send("Runtime.evaluate", { expression: "document.readyState==='complete'&&(!document.getElementById('root')||document.getElementById('root').children.length>0)", returnByValue: true }, sid, 5000).catch(() => null);
      if (r && r.result && r.result.value) break;
      await pause(300);
    }
    await pause(1200);
    const s = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 80 }, sid, 15000);
    return s && s.data ? s.data : null;
  } finally { await b.close(); }
}
// v22: an app's icon, drawn once in the browser as a square PNG (phones need a picture, not an SVG).
export async function shootIcon(env, html) {
  const b = await openBrowser(env);
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const sid = (await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true })).sessionId;
    await b.send("Emulation.setDeviceMetricsOverride", { width: 512, height: 512, deviceScaleFactor: 1, mobile: false }, sid).catch(() => {});
    await b.send("Page.navigate", { url: "data:text/html;charset=utf-8," + encodeURIComponent(html) }, sid, 15000);
    await pause(700);
    const snap = async (size) => { const s = await b.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 512, height: 512, scale: size / 512 } }, sid, 15000); return s && s.data ? s.data : null; };
    return { i512: await snap(512), i192: await snap(192) };
  } finally { await b.close(); }
}
function unesc13(v) {
  const M = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", '"': '"', "'": "'", "\\": "\\", "/": "/" };
  return v.replace(/\\(u[0-9a-fA-F]{4}|[\s\S])/g, (all, c) => c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : (Object.prototype.hasOwnProperty.call(M, c) ? M[c] : all));
}
// v22: title, type and content out of a create_artifact call whose JSON doesn't parse (usually one unescaped quote in the page).
export function rawArt22(raw) {
  const s = String(raw || ""), out = {}, cm = /"content"\s*:\s*"/.exec(s);
  const head = cm ? s.slice(0, cm.index) : s, pick = (k, t) => { const m = new RegExp("\"" + k + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.){1,200})\"").exec(t); return m ? unesc13(m[1]) : null; };
  if (!cm) return out;
  let c = s.slice(cm.index + cm[0].length);
  const tail = /"\s*(,\s*"(title|type|language)"\s*:\s*"[^"]{0,200}"\s*)*\}?\s*$/.exec(c), after = tail ? tail[0] : "";
  if (tail) c = c.slice(0, tail.index);
  for (const k of ["title", "type", "language"]) { const v = pick(k, head) || pick(k, after); if (v) out[k] = v; }
  out.content = unesc13(c);
  return out;
}
function parseEdits13(raw) {
  // Models often send edits as a slightly broken JSON string. Recover complete old_str/new_str pairs, or nothing.
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") return [raw];
  const s = String(raw || "").trim();
  if (!s) return null;
  try { const p = JSON.parse(s); if (p && typeof p === "object") return Array.isArray(p) ? p : [p]; } catch (e) {}
  if (!/[\]}]$/.test(s)) return null;
  const marks = [...s.matchAll(/(?:^|[\[{,])\s*["']?(old_str|new_str)["']?\s*:\s*(?=["'])/g)];
  const out = [];
  let open = null;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i], seg = s.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : s.length);
    const last = seg.lastIndexOf(seg[0]);
    if (last < 1 || !/^[\s,}\]{]*$/.test(seg.slice(last + 1))) return null;
    let slashes = 0;
    while (seg[last - 1 - slashes] === "\\") slashes++;
    if (slashes % 2) return null;
    const val = unesc13(seg.slice(1, last));
    if (m[1] === "old_str") { if (open !== null) return null; open = val; }
    else { if (open === null) return null; out.push({ old_str: open, new_str: val }); open = null; }
  }
  return open === null && out.length ? out : null;
}
export function isStub21(type, before, next) {
  const was = String(before || "").length, n = String(next || "").trim();
  if (/[a-z]/i.test(n) && /^[\s{<(\[\x60*\/.-]*(full|complete|entire|whole|existing|current|same|unchanged|rest|previous|original)?[\s_-]*(content|file|code|html|page|as before|unchanged|here)?[\s}>)\]\x60*\/.-]*$/i.test(n)) return true;
  if (was < 1500 || n.length > was * 0.15) return false;
  return type === "html" ? !/<\/(html|body)>/i.test(n) : type === "react" ? !/export\s+default|return\s*\(/.test(n) : false;
}
function nearby13(content, oldStr) {
  const lines = String(oldStr || "").split("\n").map((x) => x.trim()).filter((x) => x.length >= 8).sort((a, b) => b.length - a.length);
  for (const l of lines) { const at = content.indexOf(l); if (at >= 0) return content.slice(Math.max(0, at - 500), at + 700); }
  return "";
}
// v14: code artifacts in Python or plain JavaScript get a quick syntax check, so the model fixes errors before the user sees them.
async function checkCodeArt(env, emit, lang, content, user, conv) {
  const L = String(lang || "").trim().toLowerCase();
  const src = String(content || "");
  const isPy = /^(py|python|python3)$/.test(L);
  const isJs = /^(js|javascript|mjs|cjs|node|nodejs)$/.test(L);
  // v18: a compiled-language file that belongs to a multi-file project only compiles together with its siblings.
  if (conv && conv.id && user && L && !isPy && !isJs && !/^(ts|typescript|rb|ruby|php|lua|sh|bash|shell|json)$/.test(L)) {
    const sib18 = await one(env, "SELECT COUNT(*) AS n FROM artifacts WHERE conv_id = ? AND user_id = ? AND lower(language) = ?", conv.id, user.id, L).catch(() => null);
    if (sib18 && sib18.n >= 2) return { code_check_skipped: "This file is part of a multi-file project, so it is compiled together with the others: run run_project to build and test it." };
  }
  // v15: compile / syntax check for 30+ languages on the compile services (codeplus.js): no browser minutes used.
  if (src.trim() && src.length <= 150000) {
    try { await emit({ type: "status", text: "Checking the code…" }); } catch (e) {}
    const fast = await checkAnyCode(L, src).catch(() => null);
    if (fast && fast.ok === false) {
      await recordCodeError(env, user && user.id, L || "code", String(fast.errors)).catch(() => {});
      return { code_errors: clip(String(fast.errors), 900), code_note: "Novion compiled this code (" + String(fast.via).trim() + ") and it has errors. Fix them now with update_artifact (targeted edits), then answer. Mention the fix in one line. Don't say it works until a check passes." };
    }
    if (fast && fast.ok === true) return { code_check: "Compile/syntax check passed (" + String(fast.via).trim() + "). If you haven't yet, run it with run_code (or toolbox run_tests) on sample inputs to prove the logic." };
    if (fast && fast.transient && !isPy && !isJs) return { code_check_skipped: "The compile check could not run right now (" + String(fast.skipped) + "), so this file is unchecked: prove it with run_code or run_project." };
  }
  if (!src.trim() || !env.BROWSER || !user || (!isPy && !isJs)) return {};
  if (src.length > (isPy ? 60000 : 150000)) return {};
  if (isJs && /^\s*(import|export)\s/m.test(src)) return {};
  if (isJs && /return\s*\(?\s*<[A-Za-z]/.test(src)) return {};
  try { await emit({ type: "status", text: "Checking the code…" }); } catch (e) {}
  const code = isPy
    ? "import ast\nsrc = " + JSON.stringify(src) + "\ntry:\n    ast.parse(src)\n    print('SYNTAX_OK')\nexcept SyntaxError as e:\n    print('SYNTAX_ERROR line ' + str(e.lineno) + ': ' + str(e.msg) + ((' -> ' + e.text.strip()) if e.text else ''))\n"
    : "const SRC = " + JSON.stringify(src) + ";\ntry { new Function(\"return async function () {\\n\" + SRC + \"\\n}\"); console.log(\"SYNTAX_OK\"); } catch (e) { console.log(\"SYNTAX_ERROR \" + e.message); }";
  const r = await Promise.race([runCode(env, user, conv, { language: isPy ? "python" : "javascript", code: code }), pause(isPy ? 45000 : 20000).then(() => null)]).catch((e) => ({ err: String((e && e.message) || e).slice(0, 200) }));
  if (!r || r.err || !r.output) return { code_check_skipped: "Syntax check didn't run" + (r && r.err ? " (" + r.err + ")" : " (timed out)") + "." };
  const out = String(r.output.stdout || "") + "\n" + String(r.output.error || "");
  const at = out.indexOf("SYNTAX_ERROR");
  if (at >= 0) await recordCodeError(env, user && user.id, isPy ? "python" : "javascript", out.slice(at, at + 400)).catch(() => {});
  if (at >= 0) return { code_errors: out.slice(at, at + 400).trim(), code_note: "Novion checked this code and it has a syntax error. Fix it now with update_artifact (targeted edits), then answer. Mention the fix in one line. Don't say it works until a check passes." };
  if (out.indexOf("SYNTAX_OK") >= 0) return { code_check: "Syntax check passed. If you haven't yet, run it with run_code on sample inputs to prove it works." };
  return {};
}
async function verifyArt(env, emit, type, content, lang, user, conv, title) {
  if (type === "code") { const s34 = skipCheck34(title, lang, content); if (s34) return { code_check_skipped: s34 }; return checkCodeArt(env, emit, lang, content, user, conv).catch(() => ({})); } // v34: JSX and TSX are checked by build_app
  const b34 = type === "html" && String(content || "").indexOf("<!-- novion-build") >= 0;
  if (!/^(react|html)$/.test(type) || !env.BROWSER) return {};
  try { await emit({ type: "status", text: "Testing it in a real browser…" }); } catch (e) {}
  let why = "timed out";
  const attempt = () => Promise.race([checkArtifact(env, type, content), pause(b34 ? 45000 : 25000).then(() => null)]).catch((e) => { why = String(e && e.message || e).slice(0, 200); return null; });
  let r = await attempt();
  if (!r && /429|rate limit/i.test(why)) { const ra = Number((why.match(/retryAfter=(\d+)/) || [])[1]) || 10; await pause(Math.min(ra, 15) * 1000 + 500); why = "timed out"; r = await attempt(); }
  if (!r) return { preview_skipped: "Browser check didn't run (" + why + ")." };
  if (r.errors.length && user) { for (const x of r.errors.slice(0, 2)) await recordCodeError(env, user.id, type, typeof x === "string" ? x : (x && (x.message || x.text)) || JSON.stringify(x)).catch(() => {}); }
  if (r.errors.length) return { preview_errors: r.errors, preview_note: "Novion ran this in a real browser and it threw the errors above. Find the cause and fix it now with update_artifact (targeted edits), then answer. In your reply, mention in one line what bug you found and fixed. Don't tell the user it works until a check passes." };
  return Object.assign({ preview_check: "Ran in a real browser: it loaded with no errors" + (r.played ? ", ran for a few seconds after Start without errors" : "") + (r.clicked ? " and " + r.clicked + " button(s) were clicked without errors" : "") + "." }, r.phone ? { phone_problem: "At phone width (390px) this doesn't look right: " + r.phone + ". Most people will open it on a phone, so fix it now with one update_artifact call (fluid widths, max-width: 100%, wrapping or smaller grids, canvas sized from the window), then answer." } : {}, r.live ? { live_problem: "Two people would get stuck: " + r.live + ". Fix it now with one update_artifact call, then answer." } : {});
}

export async function openBrowser(env) {
  if (!env.BROWSER) throw new Error("The browser isn't set up on this server.");
  let sessionId, ws;
  if (typeof env.BROWSER.launch === "function") {
    const c = await env.BROWSER.launch({ keepAlive: 60000 });
    sessionId = c.sessionId;
    ws = await c.webSocket.fetch("https://browser-binding.invalid", { headers: { Upgrade: "websocket" } });
  } else {
    const a = await env.BROWSER.fetch("https://fake.host/v1/acquire?keep_alive=60000");
    const j = await a.json();
    if (!j.sessionId) throw new Error("Couldn't start a browser: " + JSON.stringify(j).slice(0, 200));
    sessionId = j.sessionId;
    ws = await env.BROWSER.fetch("https://fake.host/v1/connectDevtools?browser_session=" + sessionId, { headers: { Upgrade: "websocket" } });
  }
  const socket = ws.webSocket;
  if (!socket) throw new Error("The browser didn't open a connection.");
  socket.accept();
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", (ev) => {
    let m; try { m = JSON.parse(typeof ev.data === "string" ? ev.data : new TextDecoder().decode(ev.data)); } catch (e) { return; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  });
  socket.addEventListener("close", () => { for (const p of pending.values()) p.reject(new Error("browser connection closed")); pending.clear(); });
  const send = (method, params, sid, ms) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const t = setTimeout(() => { pending.delete(id); reject(new Error(method + " timed out")); }, ms || 20000);
    pending.set(id, { resolve: (x) => { clearTimeout(t); resolve(x); }, reject: (e) => { clearTimeout(t); reject(e); } });
    const msg = { id, method, params: params || {} };
    if (sid) msg.sessionId = sid;
    socket.send(JSON.stringify(msg));
  });
  const close = async () => { try { socket.close(); } catch (e) {} try { if (env.BROWSER.closeSession) await env.BROWSER.closeSession(sessionId); } catch (e) {} };
  return { send, close };
}

async function browse(env, a) {
  const u = safeUrl(String(a.url || ""), true);
  if (!(await robotsAllowed(u))) throw new Error("This page is blocked by " + u.hostname + "'s robots.txt policy, so Novion won't open it. Use web_search snippets or the site's official API instead.");
  const actions = Array.isArray(a.actions) ? a.actions.slice(0, 12) : [];
  const b = await openBrowser(env).catch((e) => { throw new Error("Couldn't start the browser (" + e.message + "). The free plan allows about 10 minutes of browsing a day; it may be used up until 4pm Pacific."); });
  const notes = [];
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const at = await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const sid = at.sessionId;
    const ev = (expr, ms) => b.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid, ms).then((r) => r && r.result ? r.result.value : undefined);
    const settle = async (max) => { const end = Date.now() + (max || 12000); while (Date.now() < end) { const s = await ev("document.readyState").catch(() => ""); if (s === "complete") break; await new Promise((r) => setTimeout(r, 400)); } await new Promise((r) => setTimeout(r, 1200)); };
    await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sid).catch(() => {});
    await b.send("Page.navigate", { url: u.toString() }, sid, 25000);
    await settle(15000);
    const find = (q) => "(function(q){var el=null;try{el=document.querySelector(q)}catch(e){}if(!el){var L=document.querySelectorAll('a,button,input[type=submit],input[type=button],[role=button],label,summary,li,span');q=String(q).toLowerCase().trim();for(var i=0;i<L.length;i++){var x=L[i],t=(x.innerText||x.value||x.getAttribute('aria-label')||'').toLowerCase().trim();if(t===q){el=x;break}if(!el&&t&&t.indexOf(q)>=0&&t.length<q.length+40)el=x}}return el})(" + JSON.stringify(String(q)) + ")";
    for (const act of actions) {
      if (!act || typeof act !== "object") continue;
      if (act.click != null) {
        const ok = await ev("(function(){var el=" + find(act.click) + ";if(!el)return false;el.scrollIntoView({block:'center'});el.click();return true})()");
        notes.push(ok ? "clicked " + act.click : "couldn't find " + act.click);
        await settle(10000);
      } else if (act.type) {
        const sel = act.type.selector || act.type.field || "", text = String(act.type.text || "");
        const res = await ev("(function(){var el=" + find(sel) + "||document.querySelector('input[type=search],input[name=q],input[type=text],textarea');if(!el)return 'none';if((el.type||'').toLowerCase()==='password'||/card|cvv|cvc|ccnum|cc-number/i.test((el.name||'')+(el.id||'')+(el.autocomplete||'')))return 'refused';el.focus();if('value' in el)el.value='';return 'ok'})()");
        if (res === "ok") { await b.send("Input.insertText", { text }, sid); notes.push("typed into " + (sel || "the search box")); }
        else notes.push(res === "refused" ? "refused to type into a password or card field" : "couldn't find field " + sel);
      } else if (act.press) {
        const key = String(act.press);
        const code = key === "Enter" ? 13 : key === "Tab" ? 9 : key === "Escape" ? 27 : 0;
        for (const type of ["keyDown", "keyUp"]) await b.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, text: key === "Enter" && type === "keyDown" ? "\r" : undefined }, sid);
        notes.push("pressed " + key);
        await settle(10000);
      } else if (act.scroll) {
        await ev("window.scrollBy(0, document.documentElement.clientHeight * 0.9)"); await new Promise((r) => setTimeout(r, 800)); notes.push("scrolled");
      } else if (act.wait) {
        await new Promise((r) => setTimeout(r, Math.min(5000, Number(act.wait) || 1000)));
      }
    }
    const page = await ev("(function(){var a=[].slice.call(document.querySelectorAll('a[href]')).map(function(x){return [(x.innerText||'').trim().replace(/\\s+/g,' ').slice(0,80),x.href]}).filter(function(x){return x[0]&&/^https?:/.test(x[1])});var seen={},links=[];for(var i=0;i<a.length&&links.length<40;i++){if(!seen[a[i][1]]){seen[a[i][1]]=1;links.push({text:a[i][0],url:a[i][1]})}}return {title:document.title,url:location.href,text:(document.body?document.body.innerText:'').replace(/\\n{3,}/g,'\\n\\n').slice(0,12000),links:links,captcha:/captcha|are you a robot|verify you are human|access denied/i.test((document.body?document.body.innerText:'').slice(0,3000))}})()", 20000);
    let shot = null;
    if (a.screenshot) { const s = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 55 }, sid, 20000).catch(() => null); if (s && s.data) shot = "data:image/jpeg;base64," + s.data; }
    const out = Object.assign({}, page || {}, { steps: notes.length ? notes : undefined });
    if (out.captcha) out.note = "The site is showing a robot check or block. Novion doesn't get around those; use another source or ask the user to open it.";
    delete out.captcha;
    return { output: out, ui: shot ? { image: shot, sources: [{ title: out.title || u.hostname, url: out.url || u.toString() }] } : { sources: [{ title: out.title || u.hostname, url: out.url || u.toString() }] } };
  } finally { await b.close(); }
}

const WF = new Map();
async function webFetch(url) {
  const k = String(url); const h = WF.get(k);
  if (h && Date.now() - h.t < 300000) return h.v;
  const v = await webFetchRaw(url);
  WF.set(k, { t: Date.now(), v: v }); if (WF.size > 60) WF.delete(WF.keys().next().value);
  return v;
}
async function webFetchRaw(url) {
  const u = safeUrl(url, true);
  if (!(await robotsAllowed(u))) throw new Error("This page is blocked by " + u.hostname + "'s robots.txt policy, so Novion won't read it. Use web_search snippets or the site's official API instead.");
  const res = await fetch(u.toString(), { headers: { "user-agent": "Mozilla/5.0 (compatible; Novion/2.0)", accept: "text/html,application/json,text/plain;q=0.9,*/*;q=0.5" }, redirect: "follow" });
  const ct = res.headers.get("content-type") || "";
  if (!res.ok) throw new Error("HTTP " + res.status + " fetching " + u.hostname);
  if (ct.includes("json")) return { url: res.url, content: clip(JSON.stringify(await res.json()), 15000) };
  if (!ct.includes("html")) return { url: res.url, content: clip(await res.text(), 15000) };
  let title = "", text = "", skip = 0;
  const rw = new HTMLRewriter()
    .on("title", { text(t) { title += t.text; } })
    .on("script,style,noscript,svg,nav,footer,header,iframe,form", { element(e) { skip++; e.onEndTag(() => { skip--; }); } })
    .on("p,h1,h2,h3,h4,li,td,th,pre,blockquote,br,div", { element() { text += "\n"; } })
    .on("body", { text(t) { if (skip <= 0) text += t.text; } });
  await rw.transform(res).arrayBuffer();
  text = text.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  return { url: res.url, title: title.trim(), content: clip(text, 15000) };
}

async function generateImage(env, user, prompt) {
  let data = null, firstErr = null;
  try { const r = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt: String(prompt).slice(0, 2000), steps: 6 }); data = r && r.image; } catch (e) { firstErr = e; }
  if (!data) {
    // Free fallback (no key): Pollinations.
    const res = await fetch("https://image.pollinations.ai/prompt/" + encodeURIComponent(String(prompt).slice(0, 900)) + "?width=1024&height=1024&nologo=true&model=flux&seed=" + Math.floor(Math.random() * 1e6), { headers: { "user-agent": "Novion/2.0" } }).catch(() => null);
    if (res && res.ok && /^image\//.test(res.headers.get("content-type") || "")) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      data = btoa(bin);
    }
  }
  if (!data) throw new Error("Image generation is unavailable right now" + (firstErr ? " (" + String(firstErr.message || firstErr).slice(0, 120) + ")" : "") + ". Try again later.");
  const id = uid("img");
  await run(env, "INSERT INTO images (id, user_id, mime, data, prompt, created) VALUES (?, ?, 'image/jpeg', ?, ?, ?)", id, user.id, data, String(prompt).slice(0, 500), now());
  return { id, url: "/api/images/" + id };
}

// Executes a built-in. Returns { output (sent to the model), ui (extra info for the interface) }.
export async function runBuiltin(env, user, conv, name, a, emit) {
  if (name === "api_request") return { output: await apiCall(env, user, a || {}, {}) };
  if (name === "api_write") return { output: await apiCall(env, user, a || {}, { write: true }) };
  if (name === "app_data") return { output: await appDataTool(env, user, a || {}) };
  if (name === "community_find") return { output: await (await import("./community.js")).communityFind(env, user, a || {}) };
  if (name === "api_catalog") return { output: apiCatalog(a && a.service) };
  if (name === "spawn_agents") return runSubAgents(env, user, a || {}, function (q) { return webSearch(env, user, q); }, emit);
  if (name === "run_project") { try { await emit({ type: "status", text: "Running the project…" }); } catch (e) {} return runProject(env, user, conv, a || {}, { all: all, one: one, browser: () => openBrowser(env) }); }
  if (name === "read_artifact") { const ra18 = a || {}; if (ra18.search || ra18.query) return searchProject(env, user, conv, ra18, { all: all, one: one }); if (ra18.files != null || ra18.titles != null) return readMany(env, user, conv, ra18, { all: all, one: one }); return readArtifact(env, user, conv, ra18, { all: all, one: one }); }
  if (name === "write_files") { try { await emit({ type: "status", text: "Writing the files…" }); } catch (e) {} return remind34(env, user, conv, await writeFiles(env, user, conv, a || {}, { one: one, all: all, run: run, emit: emit, verify: async (type, content, language, title) => { const vc = await verifyArt(env, async () => {}, type, content, language, user, conv, title); applyLint(vc, language, title, content); return vc; } }), { one: one }); }
  if (name === "edit_files") return remind34(env, user, conv, await editFiles(env, user, conv, a || {}, { update: (args) => runBuiltin(env, user, conv, "update_artifact", args, emit) }), { one: one });
  // v34: real projects. build_app turns the chat's web project into one live app; github_import copies a public repository in.
  if (name === "build_app") return buildApp34(env, user, conv, a || {}, { all: all, one: one, run: run, emit: emit, create: (args) => runBuiltin(env, user, conv, "create_artifact", args, emit), update: (args) => runBuiltin(env, user, conv, "update_artifact", args, emit) });
  if (name === "github_import") return githubImport34(env, user, conv, a || {}, { all: all, one: one, run: run, emit: emit });
  if (name === "project_files") return projectFiles(env, user, conv, a || {}, { one: one, all: all, run: run, update: (args) => runBuiltin(env, user, conv, "update_artifact", args, emit), saveFile: (zipName, data) => saveFile(env, user, conv && conv.id, zipName, data, "application/zip", "output") });
  if (name === "run_code") return runCode(env, user, conv, a || {});
  if (name === "recall_memory") { const facts = await searchMemories(env, user, String((a && a.query) || "")); return { output: { facts, note: facts.length ? "" : "Nothing stored on that." } }; }
  if (name === "search_chats") return { output: await searchChats(env, user, String((a && a.query) || ""), conv && conv.id) };
  if (name === "export_pdf") return exportPdf(env, user, conv, a || {});
  if (name === "use_skill") return useSkill(env, user, a || {});
  if (name === "save_skill") return saveSkill(env, user, a || {});
  if (name === "apple_calendar") return { output: await appleEvents(env, user.id, a || {}) };
  if (name === "apple_add_event") { const r = await appleAddEvent(env, user.id, a || {}); return { output: r, ui: r.added ? { note: "Added to your Apple Calendar: " + r.title + " (" + r.when + ")" } : null }; }
  if (name === "phone_context") return { output: await phoneContext(env, user.id) };
  if (name === "phone_action") { const r = await queuePhoneAction(env, user.id, a || {}, "agent"); return { output: r, ui: r.queued ? { note: "Sent to your phone: " + (r.action.title || r.action.shortcut || r.action.type) } : null }; }
  if (name === "toolbox") return runToolbox(a || {});
  if (name === "request_purchase") return requestPurchase(env, user, conv && conv.id, a || {});
  if (name === "investing_portfolio") return investPortfolio(env, user);
  if (name === "request_trade") return requestTrade(env, user, conv && conv.id, a || {});
  if (name === "capability_review") return { output: await capabilityReview(env, user, String((a && a.focus) || "")) };
  if (name === "schedule_task") { const r = await scheduleTask(env, user, a || {}); return { output: r, ui: { note: "Scheduled: " + r.name + " — next run " + r.next_run } }; }
  if (name === "web_search") { const results = await webSearch(env, user, String(a.query || "")); return { output: results, ui: { sources: results } }; }
  if (name === "browse") return browse(env, a || {});
  if (name === "web_fetch") { const page = await webFetch(String(a.url || "")); return { output: page, ui: { sources: [{ title: page.title || page.url, url: page.url }] } }; }
  if (name === "generate_image") { const img = await generateImage(env, user, a.prompt || ""); return { output: { image_url: img.url, note: "The image is already shown to the user. Do not repeat the URL." }, ui: { image: img.url } }; }
  if (name === "create_artifact") {
    // v22: a call whose JSON was broken is read anyway; a call with nothing in it is refused. Either used to save a blank file and report success.
    if (a && a._raw != null && a.content == null) a = Object.assign({}, a, rawArt22(a._raw));
    if (!String((a && a.content) || "").trim()) throw new Error("Nothing was saved: the call had no content in it. Call create_artifact again with title, type and the complete content.");
    // v16: a file that already exists in this chat is updated (new version), never duplicated.
    {
      const t16 = String((a && a.title) || "").trim().slice(0, 120);
      const dup16 = t16 && conv && conv.id && a && a.content != null && String(a.content).trim() ? await one(env, "SELECT id, type FROM artifacts WHERE conv_id = ? AND user_id = ? AND title = ? ORDER BY updated DESC LIMIT 1", conv.id, user.id, t16).catch(() => null) : null;
      const want16 = ["markdown", "html", "react", "code", "svg", "mermaid"].includes(a && a.type) ? a.type : "markdown";
      if (dup16 && (dup16.type === want16 || /[\/.]/.test(t16))) {
        const r16 = await runBuiltin(env, user, conv, "update_artifact", { artifact_id: dup16.id, content: String(a.content) }, emit);
        if (r16 && r16.output && !r16.output.error) r16.output.note = "A file titled '" + t16 + "' already existed in this chat, so it was updated to version " + r16.output.version + " instead of creating a copy.";
        return r16;
      }
    }
    const id = uid("a");
    const rawContent = String(a.content || "");
    let type = ["markdown", "html", "react", "code", "svg", "mermaid"].includes(a.type) ? a.type : "markdown";
    if ((type === "code" || type === "markdown") && /^\s*(<!doctype html|<html[\s>])/i.test(rawContent)) type = "html";
    const art = { id, title: String(a.title || "Untitled").slice(0, 120), type, language: a.language || null, content: type === "html" ? fitHtml(a.content) : String(a.content || ""), version: 1 };
    await run(env, "INSERT INTO artifacts (id, user_id, conv_id, title, type, language, content, version, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)", id, user.id, conv.id, art.title, type, art.language, art.content, now(), now());
    await emit({ type: "artifact", artifact: art });
    const vc = await verifyArt(env, emit, type, art.content, art.language, user, conv, art.title);
    applyLint(vc, art.language, art.title, art.content);
    return { output: Object.assign({ artifact_id: id, note: "Shown to the user in the side panel. Briefly say what you made; do not paste the content again." }, vc), ui: { artifact: { id, title: art.title, type } } };
  }
  if (name === "update_artifact") {
    let cur = a.artifact_id ? await one(env, "SELECT * FROM artifacts WHERE id = ? AND user_id = ?", a.artifact_id, user.id) : null;
    { // v16: target a file by its title or path
      const want16 = String(a.file || a.path || a.title || "").trim();
      if (!cur && want16 && conv && conv.id) cur = await one(env, "SELECT * FROM artifacts WHERE conv_id = ? AND user_id = ? AND title = ? ORDER BY updated DESC LIMIT 1", conv.id, user.id, want16);
      if (!cur && (a.file || a.path)) throw new Error("No file titled '" + String(a.file || a.path) + "' in this chat. Call read_artifact with no arguments to list the files.");
    }
    if (!cur && conv && conv.id) cur = await one(env, "SELECT * FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated DESC LIMIT 1", conv.id, user.id);
    if (!cur) throw new Error("No artifact in this chat yet. Create one with create_artifact.");
    if (cur.type === "html" && cur.language === "build" && !a._b34) return { output: { error: "That is the built app, which build_app makes from the project's source files. Change the source files with edit_files (read_artifact with no arguments lists them), then call build_app to rebuild it." } };
    if (a._raw != null && a.edits == null && a.content == null) { const r22 = String(a._raw), at22 = r22.search(/"edits"\s*:/); if (at22 >= 0) { const s22 = r22.slice(r22.indexOf(":", at22) + 1).trim().replace(/\}\s*$/, ""); const e22 = parseEdits13(s22) || parseEdits13(s22.replace(/[^\]]*$/, "")); if (e22 && e22.length) a.edits = e22; } else { const c22 = rawArt22(r22); if (c22.content) a = Object.assign({}, a, { content: c22.content }); } }
    let edits = a.edits != null ? parseEdits13(a.edits) : null;
    if (a.edits != null && !edits && a.content == null) return { output: { error: "No changes saved: edits could not be read. Send edits as a real array like [{\"old_str\": \"...\", \"new_str\": \"...\"}], not a string, with both keys in every item." } };
    if (!Array.isArray(edits) && a.old_str != null) edits = [{ old_str: a.old_str, new_str: a.new_str }];
    let nextContent;
    if (Array.isArray(edits) && edits.length) {
      nextContent = String(cur.content || "");
      const failed = [];
      edits.forEach((e, i) => {
        let o = String((e && e.old_str) || ""); const n = e && e.new_str != null ? String(e.new_str) : "";
        if (!o) { failed.push("edit " + (i + 1) + ": old_str is empty"); return; }
        let cnt = nextContent.split(o).length - 1;
        // v31: old_str copied with line numbers from a numbered view still finds its place.
        if (cnt === 0 && /^\s*\d+(\t|: |\u2502 ?|\| )/.test(o)) { const o31 = o.split("\n").map((l) => l.replace(/^\s*\d+(\t|: |\u2502 ?|\| )/, "")).join("\n"); const c31 = nextContent.split(o31).length - 1; if (c31 >= 1) { o = o31; cnt = c31; } }
        // v31: replace_all changes every place old_str appears (renames), like Claude Code's Edit.
        if (cnt > 1 && e && (e.replace_all === true || e.replace_all === "true")) { nextContent = nextContent.split(o).join(n); return; }
        if (cnt === 0) {
          // Forgiving match: the same code with different spacing or indentation still counts if it matches one place.
          const toks = o.trim().split(/\s+/).map((w) => w.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&"));
          if (toks.length && toks.join("").length >= 6) {
            const re = new RegExp(toks.join("\\s+"), "g");
            const hits = nextContent.match(re) || [];
            if (hits.length === 1) { nextContent = nextContent.replace(re, () => n); return; }
            cnt = hits.length;
          }
        }
        if (cnt !== 1) { failed.push("edit " + (i + 1) + ": old_str found " + cnt + " times" + (cnt ? " (include more surrounding lines so it is unique)" : " (copy it exactly from the current code)")); return; }
        nextContent = nextContent.replace(o, () => n);
      });
      if (failed.length) { const near = edits.map((e) => nearby13(String(cur.content || ""), e && e.old_str)).find(Boolean); return { output: { error: "No changes saved. " + failed.join("; ") + ". Copy old_str exactly from the code as it is now (the copy in your instructions may be older than your latest edit).", current_code_nearby: near || String(cur.content || "").slice(0, 1200) } }; }
    } else if (a.content != null && String(a.content).trim()) nextContent = String(a.content);
    else throw new Error("Pass edits (old_str/new_str pairs) or the complete content.");
    // v21.3: models sometimes send a stand-in like {{full}} or a lone fragment as the "complete" file. Never let that replace a working page.
    if (!(Array.isArray(edits) && edits.length) && isStub21(cur.type, cur.content, nextContent)) return { output: { error: "No changes saved: that is not the complete file, only a placeholder or a fragment, and it would have wiped the working version. To change part of it, send edits: [{\"old_str\": \"exact current lines\", \"new_str\": \"new lines\"}]." } };
    a.content = cur.type === "html" ? fitHtml(nextContent) : nextContent;
    const title = a.title ? String(a.title).slice(0, 120) : cur.title;
    await run(env, "CREATE TABLE IF NOT EXISTS artifact_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, artifact_id TEXT, user_id TEXT, version INTEGER, content TEXT, created INTEGER)");
    await run(env, "INSERT INTO artifact_versions (artifact_id, user_id, version, content, created) VALUES (?, ?, ?, ?, ?)", cur.id, user.id, cur.version || 1, cur.content || "", now());
    await run(env, "UPDATE artifacts SET content = ?, title = ?, version = version + 1, updated = ? WHERE id = ?", String(a.content || ""), title, now(), cur.id);
    const art = { id: cur.id, title, type: cur.type, language: cur.language, content: String(a.content || ""), version: cur.version + 1 };
    await emit({ type: "artifact", artifact: art });
    const vc = await verifyArt(env, emit, cur.type, art.content, cur.language, user, conv, title);
    applyLint(vc, cur.language, title, art.content);
    return { output: Object.assign({ artifact_id: cur.id, version: art.version, size: art.content.length, changed: Array.isArray(edits) && edits.length ? edits.length + " edit(s)" : "full rewrite" }, vc), ui: { artifact: { id: cur.id, title, type: cur.type } } };
  }
  if (name === "remember") { const r = await saveMemory(env, user, a.content, { topic: a.topic, source: "tool" }); if (r.action === "skipped") return { output: { saved: false, reason: r.reason, memory_id: r.id } }; return { output: { saved: true, action: r.action, memory_id: r.id, replaced: r.previous }, ui: { memory: String(a.content || "") } }; }
  if (name === "forget_memory") {
    await run(env, "DELETE FROM memories WHERE id = ? AND user_id = ?", a.memory_id, user.id);
    return { output: { deleted: true } };
  }
  if (name === "connect_app") {
    const q = String(a.app || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const d = DIRECTORY.find((x) => x.key.replace(/[^a-z0-9]/g, "") === q || x.name.toLowerCase().replace(/[^a-z0-9]/g, "") === q) ||
      DIRECTORY.find((x) => q && (x.name.toLowerCase().replace(/[^a-z0-9]/g, "").includes(q) || q.includes(x.key.replace(/[^a-z0-9]/g, ""))));
    if (!d) return { output: { found: false, available: DIRECTORY.map((x) => x.name), note: "Not in the directory. Use api_catalog and api_request for its REST API, or ask for the app's MCP server URL to add as a custom connector." } };
    const have = await one(env, "SELECT id, status FROM connectors WHERE user_id = ? AND preset = ?", user.id, d.key);
    const connected = !!(have && have.status === "connected");
    return { output: { app: d.name, connected, note: connected ? "Already connected; its tools are available." : "A Connect button is showing in this chat. Ask the user to tap it; the job continues automatically once they connect." },
      ui: connected ? null : { connect: { key: d.key, name: d.name, desc: d.desc, auth: d.auth, url: d.url, urlHint: d.urlHint || null, tokenHint: d.tokenHint || null, clientHelp: d.clientHelp || null, keyUrl: d.keyUrl || null, existing: have ? have.id : null } } };
  }
  if (name === "build_tool") {
    const breq = String(a.request || "");
    const AMB = /^(shop|close|box|make|hive|moda|wonder|jam|hex|render|railway|gamma|neon|exa|wise|buffer|miro|linear|slack|notion|square|zoom|ramp|mercury|tally|softr|cloudflare.*)$/i;
    const want = DIRECTORY.find((d) => d.url && !AMB.test(d.name) && new RegExp("\\b" + d.name.replace(/[.*+?^()|[\]\\{}$]/g, "\\$&") + "\\b", "i").test(breq));
    if (want) {
      const have = await one(env, "SELECT status FROM connectors WHERE user_id = ? AND preset = ?", user.id, want.key);
      if (!have || have.status !== "connected") {
        const c = await runBuiltin(env, user, conv, "connect_app", { app: want.name }, emit);
        c.output = Object.assign({}, c.output, { status: "connect_instead", note: want.name + " has an official connector, so no tool was built. A Connect button is shown; ask the user to connect it and the job continues." });
        return c;
      }
    }
    const draft = await buildWithAI(env, user, breq, null);
    const auto = autoDeployable(draft);
    let tool;
    try { tool = await saveTool(env, user, draft, null, auto); }
    catch (e) { if (!/already have a tool named/i.test(String(e && e.message))) throw e; draft.name = String(draft.name || "tool") + "_" + Math.random().toString(36).slice(2, 6); tool = await saveTool(env, user, draft, null, auto); }
    return {
      output: { deployed: auto, tool_id: tool.id, name: tool.name, kind: tool.kind, description: tool.description, parameters: tool.parameters, missing_secrets: draft.missing_secrets, test: draft.test || null, status: auto ? "Built, tested and deployed. Call " + tool.name + " now." : "Saved as a draft" + (draft.missing_secrets && draft.missing_secrets.length ? " (needs " + draft.missing_secrets.join(", ") + " in Settings → Secrets)" : (draft.test && draft.test.ok === false ? " (its test failed)" : " (it writes data, so the user approves it)")) + ". The user can test and deploy it from the card shown in chat." },
      ui: { tool: { id: tool.id, name: tool.name, kind: tool.kind, description: tool.description, test_args: draft.test_args, missing_secrets: draft.missing_secrets, test: draft.test || null } },
    };
  }
  throw new Error("Unknown built-in tool " + name);
}

// Phone Link tools (see phone.js).
BUILTINS.push(
  { name: "phone_context", group: "phone", description: "What Novion knows about the user's day from their phone (Phone Link): today's events (places, wake/sleep, Focus, driving, app opens) and the routines learned from the last 30 days. Use it for questions about their day, schedule habits, or when planning automations.", parameters: { type: "object", properties: {} } },
  { name: "phone_action", group: "phone", description: "Send something to the user's phone through Phone Link. It runs the next time one of their Shortcuts automations checks in. type: notify (title, text), reminder (title, due), run_shortcut (shortcut = exact name of one of their Shortcuts, input), open_url (url), text_draft (to, text; the user confirms before it sends). Only for things the user asked for or clearly wants.", parameters: { type: "object", properties: { type: S("notify | reminder | run_shortcut | open_url | text_draft"), title: S("Short title"), text: S("Message or body"), due: S("For reminders, e.g. 'today 5pm'"), shortcut: S("Exact Shortcut name for run_shortcut"), input: S("Optional input for the Shortcut"), url: S("https:// or shortcuts:// URL"), to: S("Recipient name for a text draft") }, required: ["type"] } }
);

// Apple account tools (see apple.js).
BUILTINS.push(
  { name: "apple_calendar", group: "apple", description: "Read the user's iCloud (Apple) Calendar. Defaults to today plus the next 7 days in their time zone. Use for anything about their schedule, free time, or planning around their day.", parameters: { type: "object", properties: { start: S("Start, e.g. 2026-11-09 or 2026-11-09 13:00 (user's local time). Default: today"), days: { type: "number", description: "How many days to cover (1-31). Default 7" }, calendar: S("Optional calendar name to filter, e.g. Work") } } },
  { name: "apple_add_event", group: "apple", description: "Add an event to the user's iCloud (Apple) Calendar; it syncs to their iPhone, Mac and Apple Watch with an alert. Times are the user's local time.", parameters: { type: "object", properties: { title: S("Event title"), start: S("2026-11-09 17:00 (local) or 2026-11-09 for an all-day event"), end: S("Optional end, local time"), duration_min: { type: "number", description: "Length in minutes if no end (default 60)" }, location: S("Optional place"), notes: S("Optional notes"), calendar: S("Optional calendar name"), alert_min: { type: "number", description: "Minutes before to alert (default 15, -1 for none)" } }, required: ["title", "start"] } }
);

BUILTINS.push(SPAWN_DEF);
BUILTINS.push(APP_DATA_DEF);
// v25: loaded on first use, so this file does not depend on the Community module.
BUILTINS.push({ name: "community_find", group: "apps", description: "Search the projects people shared in the Novion Community and Explore (games, tools, business pages, AI apps). Returns names, makers, likes and links. Use it when the user wants inspiration, an example to start from, or something to remix; device_pull can then copy a remixable one onto their computer.", parameters: { type: "object", properties: { query: { type: "string", description: "A few words, or empty for the most popular." }, sort: { type: "string", enum: ["popular", "new", "remixed"] } } } });
// Studio tools (see studio.js).
BUILTINS.push(
  { name: "recall_memory", group: "memory", description: "Look up what you remember about the user on a topic (a person, project, preference) beyond the facts already shown.", parameters: { type: "object", properties: { query: S("Topic or keywords") }, required: ["query"] } },
  { name: "search_chats", group: "memory", description: "Search the user's earlier conversations. Use when they mention something from before (\"like last time\", \"that list we made\", \"what did we decide about X\") or when past context would clearly help.", parameters: { type: "object", properties: { query: S("Keywords to look for") }, required: ["query"] } },
  { name: "run_project", group: "code", description: "Run this chat's multi-file project for real. It loads every file you made with create_artifact whose title is a path (app/storage.py, tests/test_app.py, src/index.js, package.json) and runs your commands from the project root in a fresh sandbox: python -m pytest -q, python -m app.cli add 5 food, node --test, npm test, node src/main.js. The sandbox has Python (standard library plus pytest; a Python project that needs packages lists them in requirements.txt or pyproject.toml, or passes packages, and then runs in the Python package sandbox: real pytest, pip install, pure-Python packages from PyPI plus numpy, pandas, scipy, matplotlib, pydantic, flask and more, but no network, threads or subprocesses), Node.js (no npm packages), TypeScript (tsc, tsx), Go (go test ./...), Rust (cargo test), C and C++ (gcc, g++, make, cmake), Java (javac, java), Ruby, PHP, Lua, Perl, SQLite and bash: standard libraries only, no internet. Go projects run on the Go Playground (go test, go run, go build, go vet; no program arguments or stdin) and Rust crates on Compiler Explorer (cargo test, cargo run, cargo build; no dependencies). Returns each command's exit code, stdout and stderr. It always runs the saved files, so change a file with update_artifact before running again. Use it after writing or changing project files; fix what fails and run again.", parameters: { type: "object", properties: { language: S("python, node, typescript, go, rust, c, c++, java, ruby, php or bash; guessed from the files when left out"), commands: { type: "array", items: { type: "string" }, description: "Shell commands, run in order from the project root" }, stdin: S("Optional standard input given to each command"), packages: { type: "array", items: { type: "string" }, description: "Python only: extra packages to install for this run (requirements.txt and imports are picked up by themselves)" } }, required: ["commands"] } },
  { name: "read_artifact", group: "artifact", description: "Read a file or artifact from this chat exactly as it is now, by title or artifact_id, optionally a line range. Call it with no arguments to list every file. Use it before editing a file when you no longer have its exact text. Pass files to read several at once, or search to find where something is used across every file.", parameters: { type: "object", properties: { title: S("File title or path, e.g. app/storage.py"), artifact_id: S("Artifact ID"), from_line: { type: "number" }, to_line: { type: "number" }, files: { type: "array", items: { type: "string" }, description: "Several file paths to read in one call ([\"*\"] for all)" }, search: S("Text to find across every file in this chat: returns file, line number and the line"), regex: { type: "boolean", description: "Treat search as a regular expression" } }, required: [] } },
  { name: "write_files", group: "artifact", description: "Create or replace several project files in ONE call: files is [{path, content}] with paths like src/app.py or tests/test_app.py. Use it instead of one create_artifact per file whenever you write two or more files. Keep each call to 2 to 4 files (about 250 lines in total) and call it again for the rest: one giant call can be cut off. Each file is saved as its own artifact titled by its path (an existing path is replaced with a new version) and checked; the result lists every file with any errors.", parameters: { type: "object", properties: { files: { type: "array", description: "The files to write", items: { type: "object", properties: { path: S("Relative path, e.g. src/app.py"), content: S("The complete file content") }, required: ["path", "content"] } } }, required: ["files"] } },
  { name: "edit_files", group: "artifact", description: "Change one or more existing files in ONE call with exact text replacements: edits is [{file, old_str, new_str}]. Each old_str must be copied exactly from the current file and appear once in it (or set replace_all: true to change every place it appears, e.g. to rename a variable); several edits may target the same file and apply in order. Use {file, content} for a full rewrite. A file whose edit fails is left unchanged and reported, the others are saved.", parameters: { type: "object", properties: { edits: { type: "array", description: "The replacements", items: { type: "object", properties: { file: S("Path of the file, e.g. src/app.py"), old_str: S("Exact current text to replace"), new_str: S("New text"), replace_all: { type: "boolean", description: "Change every place old_str appears (renames)" }, content: S("Complete new content (full rewrite only, instead of old_str and new_str)") }, required: ["file"] } } }, required: ["edits"] } },
  { name: "project_files", group: "artifact", description: "Project housekeeping. action zip: give the user every file in this chat as one .zip download. action history {file}: list a file's saved versions. action restore {file, version}: bring back an earlier version (the latest earlier one when version is left out).", parameters: { type: "object", properties: { action: { type: "string", enum: ["zip", "history", "restore"] }, file: S("File path for history and restore"), version: { type: "number" }, name: S("Zip file name (optional)") }, required: ["action"] } },
  { name: "run_code", group: "code", description: "Run code and see the real output. Python (numpy, pandas, matplotlib, openpyxl, scipy and most pure-Python packages; charts and files) and JavaScript run in Novion's sandbox. Every other language compiles and runs too: c, c++, rust, go, java, c#, typescript, node, ruby, php, swift, kotlin, scala, haskell, lua, perl, r, bash, sql, elixir, erlang, ocaml, f#, d, nim, zig, crystal, julia, pascal, lisp, groovy, dart, fortran, cobol, ada, objective-c, vb, assembly, octave, prolog, clojure, basic and more: 60+ in all, toolbox code_languages lists them (stdout, stderr and compiler errors come back; pass stdin for input; no internet and no files kept). Test code you write with it before presenting it. Use it for data analysis, math beyond the calculator, charts, cleaning spreadsheets and making files. Pass the user's data in data (it becomes data.csv in the working folder, or DATA in JavaScript). Matplotlib figures are shown in chat automatically, so make every chart with matplotlib (plt) and never build native Excel charts with openpyxl (that API is easy to get wrong). Write the whole job in one run when you can. Every run starts in a fresh, empty sandbox: files from earlier runs are not on disk, so check a file in the same run that makes it, and reopen a saved file by passing its file_id in files. To hand the user a file, write it into the out/ folder in Python, e.g. df.to_excel('out/sales.xlsx', index=False) or df.to_csv('out/clean.csv'), or set OUT['name.csv'] = text in JavaScript; it becomes a download card. Word files: python-docx (import docx); PowerPoint: python-pptx (import pptx); both install automatically. To open a file the user uploaded, pass its file_id in files. Don't return file bytes or base64. Print what you need to see.", parameters: { type: "object", properties: { language: S("python (default), javascript, or any language above, e.g. c++, rust, go, java, c#, typescript, node, bash"), code: S("The complete program to run (for compiled languages include main)"), stdin: S("Optional standard input"), options: S("Optional compiler flags, e.g. -O2 -std=c++20"), extra_files: { type: "array", items: { type: "object", properties: { name: { type: "string" }, content: { type: "string" } } }, description: "Optional extra source files for compiled languages (headers, modules)" }, data: S("Optional data text (CSV, JSON...) to work on"), data_name: S("Optional file name for the data, default data.csv"), files: { type: "array", items: { type: "string" }, description: "file_id values of uploaded files to open (xlsx, docx, pdf, csv...). Each appears in the working folder under its own name, e.g. pd.read_excel('sales.xlsx')." } }, required: ["code"] } },
  { name: "export_pdf", group: "code", description: "Make a polished, downloadable PDF from markdown (or HTML): reports, proposals, one-pagers, invoices, plans. Use when the user wants something to send, print or keep.", parameters: { type: "object", properties: { title: S("Document title (also the file name)"), markdown: S("Full document in markdown with # headings, tables and lists"), html: S("Optional: full HTML body instead of markdown") }, required: ["title"] } },
  { name: "use_skill", group: "skills", description: "Load a saved skill (playbook) by name and follow its instructions. Call it first whenever the request matches a listed skill.", parameters: { type: "object", properties: { name: S("Skill name") }, required: ["name"] } },
  { name: "save_skill", group: "skills", description: "Save (or update) a reusable skill: a named playbook of steps for a kind of task, so next time it's done the same good way.", parameters: { type: "object", properties: { name: S("short-kebab-name"), description: S("One line: when to use it"), instructions: S("Numbered steps to follow") }, required: ["name", "description", "instructions"] } }
);
BUILTINS.push(BUILD_DEF34, IMPORT_DEF34); // v34

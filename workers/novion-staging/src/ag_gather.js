// Split out of agent.js. Behaviour unchanged.
import { parse, clip } from "./util.js";
import { all } from "./db.js";
import { BUILTINS } from "./builtins.js";
import { toolView } from "./custom.js";
import { mcpToolName } from "./mcp.js";
import { TASK_TOOLS, CORE_TOOLS } from "./tasks.js";
import { MAX_TOOLS } from "./ag_limits.js";

const APP_HINTS = {
  gmail: /\b(e-?mails?|inbox|mail|unread|reply|replies|draft|thread|sender|newsletter)\b/i, superhuman: /\b(e-?mails?|inbox|mail|reply|draft)\b/i, agentmail: /\b(e-?mails?|inbox|mail)\b/i, microsoft365: /\b(e-?mails?|inbox|outlook|calendar|meeting|onedrive|teams|excel|word doc)\b/i,
  gcal: /\b(calendar|meeting|meetings|event|events|schedule|appointment|free time|busy|availability|invite)\b/i,
  gdrive: /\b(drive|google docs?|google sheets?|slides|folder|my files?|document|spreadsheet)\b/i, dropbox: /\b(dropbox|folder|my files?)\b/i, box: /\b(box|folder|my files?)\b/i,
  notion: /\b(notion|notes?|wiki|page|pages|database|docs?)\b/i, airtable: /\b(airtable|base|table|records?)\b/i,
  github: /\b(repo|repos|repository|github|pull requests?|prs?|commits?|branch|branches|issues?|codebase|merge)\b/i, gitmcp: /\b(repo|repository|codebase)\b/i, deepwiki: /\b(repo|repos|repository|codebase|source code|github project|open.?source)\b/i, context7: /\b(docs|documentation|library|api reference|framework|sdk)\b/i, coingecko: /\b(crypto|coins?|bitcoin|btc|ethereum|eth|solana|token prices?)\b/i, vercel: /\b(deploy|deployment|vercel|preview url)\b/i, netlify: /\b(deploy|deployment|netlify)\b/i, supabase: /\b(database|supabase|table|rows?|sql)\b/i, neon: /\b(database|postgres|sql)\b/i, sentry: /\b(errors?|exceptions?|crash|sentry)\b/i,
  wix: /\b(site|website|web ?site|store|shop|blog|page|pages|products?|orders?|wix)\b/i, webflow: /\b(site|website|webflow|cms)\b/i, shop: /\b(store|shop|orders?|products?|inventory|customers?)\b/i, square: /\b(square|sales|orders?|payments?|inventory|customers?)\b/i,
  stripe: /\b(stripe|payments?|charges?|refunds?|customers?|subscriptions?|invoices?|payouts?|revenue)\b/i, paypal: /\b(paypal|payments?|invoices?|refunds?|transactions?)\b/i, intuit: /\b(quickbooks|invoices?|expenses?|bills?|accounting|books)\b/i, xero: /\b(xero|invoices?|expenses?|accounting)\b/i, ramp: /\b(expenses?|cards?|spend|receipts?)\b/i, mercury: /\b(bank|balance|transactions?|account)\b/i, plaid: /\b(bank|balance|transactions?)\b/i,
  currentflo: /\b(crm|contacts?|leads?|pipeline|follow.?ups?|callbacks?|appointments?|prospects?|currentflo|customers?)\b/i,
  hubspot: /\b(crm|contacts?|leads?|deals?|companies|pipeline)\b/i, salesforce: /\b(crm|contacts?|leads?|opportunit(y|ies)|accounts?)\b/i, pipedrive: /\b(crm|deals?|leads?|pipeline|contacts?)\b/i, attio: /\b(crm|contacts?|deals?)\b/i, close: /\b(crm|leads?|contacts?)\b/i, apollo: /\b(prospects?|leads?|contacts?|outreach|sequences?)\b/i,
  slack: /\b(slack|channel|channels|dm|dms|messages?|thread)\b/i, linear: /\b(issues?|tickets?|linear|sprint|backlog)\b/i, asana: /\b(tasks?|projects?|asana)\b/i, clickup: /\b(tasks?|clickup)\b/i, todoist: /\b(to-?dos?|tasks?|todoist)\b/i, monday: /\b(boards?|tasks?|items?)\b/i, atlassian: /\b(jira|confluence|tickets?|issues?)\b/i, trello: /\b(boards?|cards?)\b/i,
  canva: /\b(canva|design|graphic|flyer|poster)\b/i, figma: /\b(figma|design|frames?|mockup)\b/i, klaviyo: /\b(email campaign|klaviyo|subscribers?|flows?)\b/i, resend: /\b(send (an )?e-?mail|transactional)\b/i, buffer: /\b(social posts?|schedule (a )?post|buffer)\b/i,
  webull: /\b(webull|portfolio|positions?|stocks?|trades?)\b/i, docusign: /\b(sign|signature|envelope|docusign|contract)\b/i, calendly: /\b(calendly|booking|availability)\b/i
};

function slimSchema(s, depth) {
  if (!s || typeof s !== "object" || (depth || 0) > 6) return s;
  if (Array.isArray(s)) return s.map((x) => slimSchema(x, (depth || 0) + 1));
  const o = {};
  for (const k of Object.keys(s)) {
    const v = s[k];
    if (k === "description" && typeof v === "string") o[k] = v.length > 280 ? v.slice(0, 277) + "…" : v;
    else if (k === "examples" || k === "$schema" || k === "default" && typeof v === "object") continue;
    else o[k] = slimSchema(v, (depth || 0) + 1);
  }
  return o;
}

export function words(s) { return new Set(String(s || "").toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2)); }

export function score(tool, ws) { let n = 0; for (const w of words(tool.name + " " + (tool.description || "").slice(0, 300))) if (ws.has(w)) n++; return n; }

// Gathers every tool the model may call. Big connectors offer their core tools; the rest load on demand.

export async function gatherTools(env, user, settings, opts) {
  const off = new Set(settings.disabledBuiltins || []);
  if (!settings.web) { off.add("web_search"); off.add("web_fetch"); }
  if (!settings.memory) { off.add("remember"); off.add("forget_memory"); }
  const defs = [];
  const route = new Map();
  const extra = new Map(); // connector name (lowercase) -> defs not offered yet
  for (const b of BUILTINS) if (!off.has(b.name)) { defs.push(b); route.set(b.name, { type: "builtin", label: b.name }); }
  for (const t of TASK_TOOLS) { if (t.name === "update_task" && !opts.hasTasks) continue; defs.push(t); route.set(t.name, { type: "task", label: t.name === "update_task" ? "Plan" : t.name === "request_tool" ? "Request new tool" : "Load tools" }); }
  const custom = (await all(env, "SELECT * FROM tools WHERE user_id = ? AND enabled = 1 ORDER BY updated DESC LIMIT 30", user.id)).map(toolView);
  for (const t of custom) { defs.push({ name: t.name, description: "[custom tool] " + t.description, parameters: t.parameters }); route.set(t.name, { type: "custom", tool: t, label: t.name }); }
  const connRows = await all(env, "SELECT * FROM connectors WHERE user_id = ? AND enabled = 1 AND status = 'connected' ORDER BY updated DESC", user.id);
  const muted = new Set(opts.mutedConnectors || []);
  const names = [], presets = [], hidden = [], relevantApps = [];
  const ws = words(opts.focus || "");
  const seen = new Set();
  for (const c of connRows) {
    if (muted.has(c.id)) continue;
    const key = (c.preset || c.url || c.name).toLowerCase();
    if (seen.has(key)) continue; // the same app connected twice: use the newest connection
    seen.add(key);
    names.push(c.name);
    if (c.preset) presets.push(c.preset);
    const offTools = new Set(parse(c.disabled_tools, []));
    const tools = parse(c.tools, []).filter((t) => !offTools.has(t.name));
    const core = new Set(CORE_TOOLS[c.preset] || []);
    const named = !!opts.focus && (new RegExp("\\b" + c.name.replace(/[^\w]/g, "") + "\\b", "i").test(opts.focus) || (c.preset === "wix" && /\b(my|our|the) (site|website|store|shop)\b|\bsite ?id\b/i.test(opts.focus)));
    const hinted = !named && !!opts.focus && !!APP_HINTS[c.preset] && APP_HINTS[c.preset].test(opts.focus);
    const relevant = named || hinted;
    if (relevant) relevantApps.push(c.name);
    const ranked = tools.map((t) => ({ t, s: (core.has(t.name) ? 100 : 0) + score(t, ws) })).sort((a, b) => b.s - a.s);
    // Apps the request is about load their tools up front (named: up to 14, matched by topic: up to 10); others stay one load_tools away.
    const big = (opts.maxTools || MAX_TOOLS) > MAX_TOOLS;
    const limit = !relevant ? 0 : tools.length <= (named ? (big ? 30 : 12) : 8) ? tools.length : named ? Math.max(core.size + 3, big ? 30 : 14) : Math.max(Math.min(core.size, 8) + 2, big ? 16 : 10);
    const pool = [];
    ranked.forEach((x, i) => {
      const t = x.t;
      const nm = mcpToolName(c, t.name);
      if (route.has(nm)) return;
      const def = { name: nm, description: "[" + c.name + "] " + clip(t.description || t.name, 350), parameters: slimSchema(t.inputSchema || { type: "object", properties: {} }) };
      route.set(nm, { type: "mcp", conn: c, tool: t.name, schema: t.inputSchema || {}, label: c.name + " · " + t.name, readOnly: !!t.readOnly });
      if (i < limit && defs.length < (opts.maxTools || MAX_TOOLS)) defs.push(def);
      else { pool.push(def); hidden.push(c.name + "/" + t.name); }
    });
    extra.set(c.name.toLowerCase(), pool);
  }
  const cstats = custom.length ? new Map((await all(env, "SELECT name, SUM(ok) ok, COUNT(*) n, MAX(created) last FROM tool_runs WHERE user_id = ? AND created > ? GROUP BY name", user.id, Date.now() - 30 * 86400000).catch(() => [])).map((x) => [x.name, x])) : new Map();
  const customInfo = custom.map((t) => { const s = cstats.get(t.name); return t.name + " — " + clip(String(t.description || ""), 110) + (s && s.n ? " [" + s.ok + "/" + s.n + " runs ok" + (s.n >= 3 && s.ok / s.n < 0.5 ? "; UNRELIABLE: rebuild it with build_tool or use another way" : "") + "]" : " [not used yet]"); });
  return { defs, route, extra, info: { connectors: names, presets, relevantApps, hidden: hidden.slice(0, 40), custom: customInfo } };
}

// Past turns, compacted for the model.

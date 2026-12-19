// Split out of agent.js. Behaviour unchanged.
import { TOOLBOX_DEF } from "./toolbox.js";
import { now } from "./util.js";

export const TOOLBOX_NAMES = new Set(((TOOLBOX_DEF.parameters.properties.tool || {}).enum) || []);

// Tool discipline (Claude-style): a few targeted searches, read the best pages, then answer.
// Blocks near-duplicate searches, caps searches per request, never retries a page that already failed,
// and skips exact repeat calls. Guarded calls get a short note back instead of running.

const GUARD_STOP = new Set(["the", "a", "an", "of", "for", "to", "in", "on", "and", "or", "vs", "how", "much", "what", "is", "does", "do", "it", "price", "prices", "cost", "2023", "2024", "2025", "2026", "list", "current", "currently"]);

const SEARCH_CAP = 12;

export const TOOL_CAP = 200;   // tool calls per message

function guardWords(q) { return new Set(String(q || "").toLowerCase().replace(/site:\S+/g, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !GUARD_STOP.has(w))); }

function guardSim(a, b) { if (!a.size || !b.size) return 0; let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n); }

function guardQuery(c) { const a = c.args || {}; if (c.name === "web_search") return String(a.query || a.q || ""); if (c.name === "toolbox" && /^(search|web_search)$/.test(String(a.tool || ""))) { const x = a.args && typeof a.args === "object" ? a.args : a; return String(x.query || x.q || ""); } return null; }

function guardUrl(c) { const a = c.args || {}; return (c.name === "web_fetch" || c.name === "browse") ? c.name + ":" + String(a.url || "").replace(/[#?].*$/, "").replace(/\/$/, "") : null; }

export function toolGuard(state, c) {
  const r = toolGuard0(state, c);
  const g = state.tg = state.tg || { n: 0, qs: [], bad: {}, done: {} };
  g.fails = g.fails || {};
  if (!r && (g.fails[c.name] || 0) >= 3 && !/^task_|^note$/.test(c.name)) return "This tool has failed 3 times in a row. Don't call it again in this request. Change approach (a different tool or different inputs), or tell the user exactly what is blocked and what you need.";
  if (r) { g.blocked = (g.blocked || 0) + 1; if (g.blocked >= 6) return "You are repeating yourself. Stop calling tools and write the answer now from what you already have, saying plainly what could not be confirmed."; }
  return r;
}

function toolGuard0(state, c) {
  const g = state.tg = state.tg || { n: 0, qs: [], bad: {}, done: {} };
  const key = c.name + ":" + JSON.stringify(c.args || {});
  if (g.done[key]) return "You already ran this exact call and its result is above. Don't repeat it: use that result, take the next step, or answer.";
  const q = guardQuery(c);
  if (q != null) {
    const w = guardWords(q);
    const prev = g.qs.find((p) => guardSim(guardWords(p), w) >= 0.6);
    if (prev) return "You already searched almost the same thing (“" + prev + "”). Don't search again: open the 1-2 best result URLs with web_fetch, or answer with what you have.";
    const cap = /^(quort|herkim)$/.test(String(state.mode || "")) ? 25 : SEARCH_CAP;
    if (g.n >= cap) return "Search limit reached for this request (" + cap + " searches). Stop searching: read 1-2 of the best result pages with web_fetch, or write the answer now and say plainly what you couldn't confirm.";
    g.n++; g.qs.push(q.slice(0, 120));
  }
  const u = guardUrl(c);
  if (u && g.bad[u]) return c.name === "web_fetch" && !g.bad["browse:" + u.slice(10)] ? "web_fetch already failed on this page (" + g.bad[u] + "). Don't retry web_fetch: call browse on the same URL once (it uses a real browser and usually gets past bot blocks), or use another source." : "This page already failed to load with both web_fetch and browse (" + g.bad[u] + "). Don't retry it: use the search snippets or a different source.";
  return null;
}

export function toolNote(state, c, ok, resultText) {
  const g = state.tg = state.tg || { n: 0, qs: [], bad: {}, done: {} };
  g.fails = g.fails || {}; g.fails[c.name] = ok ? 0 : (g.fails[c.name] || 0) + 1; if (ok) g.blocked = Math.max(0, (g.blocked || 0) - 1);
  if (ok) g.done[c.name + ":" + JSON.stringify(c.args || {})] = 1;
  const u = guardUrl(c);
  if (u && !ok) g.bad[u] = String(resultText || "error").replace(/\s+/g, " ").slice(0, 80);
  const keys = Object.keys(g.done); if (keys.length > 200) delete g.done[keys[0]];
}


// Usage report: today's free-allowance use per provider, 7-day history, and Instant answers (zero AI calls).

export function genericFailureLesson(tool, errTxt) {
  const e = String(errTxt || ""), t = String(tool).slice(0, 40);
  if (/401|403|unauthori[sz]ed|forbidden|sign.?in|expired/i.test(e)) return { k: "fail:" + t + ":auth", text: t + " failed (auth). The connection needs the user to sign in again. Say so instead of retrying." };
  if (/429|rate.?limit|quota|too many/i.test(e)) return { k: "fail:" + t + ":limit", text: t + " hit a rate limit. Wait, batch fewer calls, or use another source." };
  if (/404|not found|no such|does not exist/i.test(e)) return { k: "fail:" + t + ":missing", text: t + " could not find the thing. Search or list first to get the right ID." };
  if (/timeout|timed out|deadline/i.test(e)) return { k: "fail:" + t + ":timeout", text: t + " timed out. Try a smaller request." };
  if (/invalid|required|schema|bad request/i.test(e)) return { k: "fail:" + t + ":args", text: t + " got wrong arguments. Re-read the tool's schema before calling it again." };
  return { k: null, text: null };
}

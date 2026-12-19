// Novion Instant: answers simple messages with ZERO model calls, so the free AI allowance goes to real work.
// Handles greetings/thanks, math, unit conversion, time/date, stock/crypto/weather lookups, dice/coins,
// and repeats of a question already answered recently (answer cache). Anything it isn't sure about
// returns null and the normal agent takes over. Turn off with settings.instant = false.
// House rule: no template literals.
import { runToolbox } from "./toolbox.js";
import { all, one } from "./db.js";

const CACHE_MS = 6 * 3600 * 1000;
const FRESH = /\b(today|now|current|currently|latest|live|price|weather|score|news|tonight|tomorrow|yesterday|this (week|month|year)|stock|crypto|bitcoin|time)\b/i;

function unwrap(r) { if (r && typeof r === "object" && "output" in r && "ui" in r) return r.output; return r && typeof r === "object" && r.tool && r.result !== undefined ? r.result : r; }
function fmt(n) { if (typeof n !== "number" || !isFinite(n)) return String(n); const a = Math.abs(n); if (a !== 0 && (a >= 1e15 || a < 1e-6)) return n.toExponential(6); return (Math.round(n * 1e10) / 1e10).toLocaleString("en-US", { maximumFractionDigits: 10 }); }
function money(n) { const v = Number(n); return isFinite(v) ? "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 6 : 2 }) : String(n); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

const COINS = { btc: "bitcoin", bitcoin: "bitcoin", eth: "ethereum", ethereum: "ethereum", sol: "solana", solana: "solana", doge: "dogecoin", dogecoin: "dogecoin", xrp: "ripple", ripple: "ripple", ada: "cardano", cardano: "cardano", ltc: "litecoin", litecoin: "litecoin", bnb: "binancecoin", avax: "avalanche-2", shib: "shiba-inu", matic: "matic-network" };

async function tb(tool, args) { return unwrap(await runToolbox({ tool: tool, args: args })); }
const UA = { "user-agent": "Mozilla/5.0 (compatible; NovionBot/1.0)", accept: "application/json" };
async function getJ(u) { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }
const TICK = { bitcoin: "BTC", ethereum: "ETH", solana: "SOL", dogecoin: "DOGE", ripple: "XRP", cardano: "ADA", litecoin: "LTC", binancecoin: "BNB", "avalanche-2": "AVAX", "shiba-inu": "SHIB", "matic-network": "POL" };
async function cryptoQuote(id) {
  try { const r = await tb("crypto_price", { coins: id }); const p = r && r.prices && r.prices[id]; if (p && p.usd != null) return { usd: p.usd, ch: p.usd_24h_change, src: "CoinGecko" }; } catch (e) { /* try Coinbase */ }
  const sym = TICK[id]; if (!sym) return null;
  const spot = await getJ("https://api.coinbase.com/v2/prices/" + sym + "-USD/spot");
  const usd = Number(spot && spot.data && spot.data.amount); if (!isFinite(usd)) return null;
  let ch = null; try { const st = await getJ("https://api.exchange.coinbase.com/products/" + sym + "-USD/stats"); const o = Number(st.open); if (o) ch = (usd - o) / o * 100; } catch (e) { /* no change data */ }
  return { usd: usd, ch: ch, src: "Coinbase" };
}
async function stockQuote(sym) {
  try { const r = await tb("stock_quote", { symbol: sym }); const q = r && r.quotes && r.quotes[0]; if (q && q.close && !/N\/D/i.test(q.close)) return { price: Number(q.close), prev: null, open: Number(q.open), low: q.low, high: q.high, when: (q.date || "") + " " + (q.time || ""), src: "stooq.com" }; } catch (e) { /* try Yahoo */ }
  const j = await getJ("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?interval=1d&range=1d");
  const m = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta; if (!m || m.regularMarketPrice == null) return null;
  return { price: m.regularMarketPrice, prev: m.chartPreviousClose || m.previousClose, low: m.regularMarketDayLow, high: m.regularMarketDayHigh, when: new Date((m.regularMarketTime || 0) * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET", name: m.longName || m.shortName, src: "Yahoo Finance" };
}

// Each rule: test(text) -> match or null; answer(match, ctx) -> markdown string or null.
const RULES = [
  { id: "greet", test: (t) => t.match(/^(hi|hey|hello|yo|sup|hiya|howdy|good (morning|afternoon|evening)|gm)( there)?( novion)?[!. ]*$/i),
    answer: (m, c) => { const g = /morning|gm/i.test(m[0]) ? "Good morning" : /afternoon/i.test(m[0]) ? "Good afternoon" : /evening/i.test(m[0]) ? "Good evening" : "Hey"; return g + (c.name ? " " + c.name : "") + "! What are we working on?"; } },
  { id: "thanks", test: (t) => t.match(/^(thanks|thank you|thx|ty|appreciate (it|you)|perfect|awesome|great|nice|cool|ok(ay)?|got it|sounds good)( so much| a lot)?( novion)?[!. ]*$/i),
    answer: () => pick(["Anytime. What's next?", "You got it. Anything else?", "Glad that helped. What's next on the list?"]) },
  { id: "time", test: (t) => t.match(/^(what('?s| is) |what )?(the )?(current )?time( is it)?( right now| now)?\??$/i),
    answer: (m, c) => { const s = new Date().toLocaleString("en-US", { timeZone: c.tz, hour: "numeric", minute: "2-digit", weekday: "long", month: "long", day: "numeric" }); return "It's **" + s + "** (" + c.tz + ")."; } },
  { id: "date", test: (t) => t.match(/^(what('?s| is) )?(today'?s date|the date( today)?|today|what day is it( today)?)\??$/i),
    answer: (m, c) => "Today is **" + new Date().toLocaleDateString("en-US", { timeZone: c.tz, weekday: "long", year: "numeric", month: "long", day: "numeric" }) + "**." },
  { id: "time_in", test: (t) => t.match(/^(what('?s| is) )?(the )?time in ([a-z_\/ ]+)\??$/i),
    answer: async (m) => { const place = m[4].trim(); let tz = /\//.test(place) ? place : null; if (!tz) { const g = await tb("geocode", { place: place }).catch(() => null); tz = g && (g.timezone || g.time_zone); } if (!tz) return null; const r = await tb("time_in", { timezone: tz }); return "It's **" + r.local + "** in " + place + " (" + tz + ")."; } },
  { id: "coin", test: (t) => t.match(/^(flip|toss) a coin[.!]?$/i), answer: () => "🪙 **" + pick(["Heads", "Tails"]) + "**" },
  { id: "dice", test: (t) => t.match(/^roll (a |an )?(\d+)?d?(\d+)?( dice| die)?[.!]?$/i),
    answer: (m) => { const n = Math.min(Number(m[2] && m[3] ? m[2] : 1) || 1, 20); const sides = Math.min(Number(m[3] || (m[2] && !m[3] ? m[2] : 6)) || 6, 1000); const rolls = []; for (let i = 0; i < n; i++) rolls.push(1 + Math.floor(Math.random() * sides)); return "🎲 " + rolls.join(", ") + (n > 1 ? " (total **" + rolls.reduce((a, b) => a + b, 0) + "**)" : "") + " on d" + sides; } },
  { id: "percent", test: (t) => t.match(/^(what('?s| is) )?([\d.,]+)\s*(%|percent) of \$?([\d.,]+)\??$/i),
    answer: (m) => { const p = Number(m[3].replace(/,/g, "")), v = Number(m[5].replace(/,/g, "")); return isFinite(p * v) ? m[3] + "% of " + m[5] + " = **" + fmt(p * v / 100) + "**" : null; } },
  { id: "math", test: (t) => { const s = t.replace(/^(what('?s| is)|calculate|calc|compute|solve)\s+/i, "").replace(/[=?]\s*$/, "").trim(); return !/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(s) && /^[\d\s+\-*/().^%,x×÷!]+$/.test(s) && /\d/.test(s) && /[+\-*/^%x×÷!]/.test(s.replace(/^-/, "")) ? [s, s] : null; },
    answer: async (m) => { const expr = m[0].replace(/(\d)\s*x\s*(\d)/gi, "$1*$2"); const r = await tb("calculate", { expression: expr }); const v = r && typeof r === "object" ? (r.result !== undefined ? r.result : r.value) : r; return v === undefined || v === null ? null : "`" + m[0] + "` = **" + fmt(Number(v)) + "**"; } },
  { id: "convert", test: (t) => t.match(/^(convert |how many )?(-?[\d.,]+)\s*°?\s*([a-z\/0-9]+)\s+(to|in|into)\s+°?([a-z\/0-9]+)\??$/i),
    answer: async (m) => { const v = Number(m[2].replace(/,/g, "")); const from = m[3], to = m[5]; if (/^[a-z]{3}$/i.test(from) && /^[a-z]{3}$/i.test(to) && from.toUpperCase() === from && to.toUpperCase() === to) { const r = await tb("currency", { amount: v, from: from, to: to }).catch(() => null); const val = r && (r.result || (r.rates && r.rates[to.toUpperCase()])); return val ? fmt(v) + " " + from.toUpperCase() + " = **" + fmt(Number(val)) + " " + to.toUpperCase() + "** (ECB daily rate)" : null; } const r = await tb("convert_units", { value: v, from: from, to: to }).catch(() => null); return r && r.result !== undefined ? fmt(v) + " " + from + " = **" + fmt(r.result) + " " + to + "**" : null; } },
  { id: "crypto", test: (t) => t.match(/^(what('?s| is) )?(the )?(price of |current price of )?(btc|bitcoin|eth|ethereum|sol|solana|doge|dogecoin|xrp|ripple|ada|cardano|ltc|litecoin|bnb|avax|shib|matic)( price| at| worth)?( now| today)?\??$/i),
    answer: async (m) => { const id = COINS[m[5].toLowerCase()]; const p = await cryptoQuote(id); if (!p) return null; return "**" + id.charAt(0).toUpperCase() + id.slice(1) + "**: " + money(p.usd) + (p.ch != null ? " (" + (p.ch >= 0 ? "▲ " : "▼ ") + Math.abs(p.ch).toFixed(2) + "% 24h)" : "") + "\n\n_Source: " + p.src + "_"; } },
  { id: "stock", test: (t) => t.match(/^(what('?s| is) )?(the )?(price of |stock price of |quote for )?\$?([A-Za-z]{1,5}(\.[A-Za-z]{1,2})?)( stock| shares)?( price| quote)( now| today)?\??$/i) || t.match(/^(price of|quote for|quote) \$?([A-Za-z]{1,5})\??$/i) || t.match(/^\$([A-Za-z]{1,5})\??$/),
    answer: async (m) => { const sym = (m[5] || m[2] || m[1]).replace(/^\$/, "").toUpperCase(); if (COINS[sym.toLowerCase()]) return null; const q = await stockQuote(sym); if (!q || !isFinite(q.price)) return null; const base = q.prev || q.open; const chg = base ? (q.price - base) / base * 100 : null; return "**" + sym + "**" + (q.name ? " (" + q.name + ")" : "") + ": " + money(q.price) + (chg != null ? " (" + (chg >= 0 ? "▲ " : "▼ ") + Math.abs(chg).toFixed(2) + "% " + (q.prev ? "vs prev close" : "since open") + ")" : "") + (q.low != null ? "\nDay range " + money(q.low) + " – " + money(q.high) : "") + " · " + q.when + "\n\n_Delayed quote from " + q.src + ", not for trading decisions._"; } },
  { id: "weather", test: (t) => t.match(/^(what('?s| is) )?(the )?weather( like)?( (in|for|at) ([a-z .,'-]+?))?( today| now| right now)?\??$/i),
    answer: async (m, c) => { const place = (m[7] || c.home || "").trim(); if (!place) return null; const r = await tb("weather", { location: place }); if (!r || !r.now) return null; const u = /F/.test(r.units) ? "°F" : "°C"; const lines = ["**" + r.place + "**: " + Math.round(r.now.temp) + u + ", " + r.now.conditions + " (feels like " + Math.round(r.now.feels_like) + u + ", wind " + Math.round(r.now.wind) + (/mph/.test(r.units) ? " mph" : " km/h") + ")"]; (r.forecast || []).slice(0, 3).forEach((d) => { lines.push("- " + new Date(d.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) + ": " + Math.round(d.high) + "/" + Math.round(d.low) + u + ", " + d.conditions + (d.rain_chance != null ? ", " + d.rain_chance + "% rain" : "")); }); lines.push("", "_Source: Open-Meteo_"); return lines.join("\n"); } },
  { id: "help", test: (t) => t.match(/^(what can you do|help|what are you|who are you)\??$/i),
    answer: () => "I'm **Novion**, your AI workspace. I can plan and run multi-step tasks, build and deploy custom tools, work in your connected Pipelines (Wix, Google, and more), scrape data into tables, run automations on a schedule, and remember what matters.\n\nModes: **Moldav** (auto), **Solus** (simple 1–2 task jobs), **Tiger** (fast tasks), **Gypsy** (chat & info), **Quort** (big projects), **Herkim** (scraping). Tell me what you want done." },
];

async function cached(env, user, convId, text) {
  const ask = text.trim();
  if (ask.length < 12 || FRESH.test(ask)) return null;
  const since = Date.now() - CACHE_MS;
  const convs = await all(env, "SELECT id FROM convs WHERE user_id = ? AND updated > ? AND id != ? ORDER BY updated DESC LIMIT 25", user.id, since, convId);
  for (const c of convs) {
    const u = await one(env, "SELECT id FROM msgs WHERE conv_id = ? AND role = 'user' AND lower(trim(json_extract(content, '$.text'))) = lower(?) ORDER BY id DESC LIMIT 1", c.id, ask);
    if (!u) continue;
    const first = await one(env, "SELECT id FROM msgs WHERE conv_id = ? AND id < ? LIMIT 1", c.id, u.id);
    if (first) continue; // only reuse answers to stand-alone first questions
    const a = await one(env, "SELECT content FROM msgs WHERE conv_id = ? AND id > ? AND role = 'assistant' ORDER BY id LIMIT 1", c.id, u.id);
    if (!a) continue;
    let p = null; try { p = JSON.parse(a.content); } catch (e) { p = null; }
    if (!p || p.pending || (p.tools && p.tools.length) || p.instant || p.paywall || /^novion:/.test(p.model || "") || !p.text || p.text.length < 40 || /I hit a problem|is used up for today|Something went wrong|daily free allocation/i.test(p.text)) continue;
    return p.text;
  }
  return null;
}

// Returns { text, rule } or null.
export async function instantReply(env, user, convId, text, settings, opts) {
  opts = opts || {};
  if (settings && settings.instant === false) return null;
  const t = String(text || "").trim().replace(/\s+/g, " ");
  if (!t || t.length > 160) return null;
  // Short acknowledgements in the middle of a work plan go to the agent (they may mean "go ahead").
  const ctx = { name: (settings && settings.name) || "", tz: (settings && settings.tz) || env.DEFAULT_TZ || "America/Los_Angeles", home: (settings && settings.home) || "" };
  for (const r of RULES) {
    if (opts.busy && (r.id === "thanks" || r.id === "greet")) continue;
    const m = r.test(t);
    if (!m) continue;
    try { const out = await r.answer(m, ctx); if (out) return { text: out, rule: r.id }; } catch (e) { /* fall through to the model */ }
    return null;
  }
  if (opts.allowCache !== false) {
    const c = await cached(env, user, convId, t).catch(() => null);
    if (c) return { text: c, rule: "cache" };
  }
  return null;
}

export function instantTitle(text) {
  const s = String(text || "").trim().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
  return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, 48) || "Quick answer";
}

// Novion toolbox: dozens of everyday tools behind ONE tool definition, so they cost almost nothing in prompt tokens.
// Every tool here is free and needs no API key.
import { clip } from "./util.js";
import { DEVKIT } from "./devkit.js";
import { CODEPLUS } from "./codeplus.js";
import { PROJECT_TOOLS } from "./projects.js";
import { DEV18_TOOLS } from "./polyglot.js";

const UA = { "user-agent": "Novion/2.0 (+https://novion.currentflo.com)", accept: "application/json, text/plain, */*" };
async function getJson(url, headers) {
  const r = await fetch(url, { headers: Object.assign({}, UA, headers || {}) });
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return r.json();
}
async function getText(url) {
  const r = await fetch(url, { headers: UA, redirect: "follow" });
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return { text: await r.text(), url: r.url, status: r.status };
}
const enc = encodeURIComponent;
const num = (x, d) => { const n = Number(x); return Number.isFinite(n) ? n : d; };
const strip = (s) => String(s || "").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

// ---- safe calculator (no eval) ----
function calculate(expr) {
  const src = String(expr || "").toLowerCase().replace(/\*\*/g, "^").replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, "");
  const toks = [];
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z_]+|[-+*/^%(),!])/gy;
  let m, i = 0;
  while (i < src.length) { re.lastIndex = i; m = re.exec(src); if (!m) { if (/\s/.test(src[i])) { i++; continue; } throw new Error("Can't read '" + src.slice(i, i + 8) + "'"); } toks.push(m[1]); i = re.lastIndex; }
  const F = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, log: Math.log10, log10: Math.log10, ln: Math.log, log2: Math.log2, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, exp: Math.exp, min: Math.min, max: Math.max, pow: Math.pow };
  const C = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };
  let p = 0;
  const peek = () => toks[p], next = () => toks[p++];
  const expect = (t) => { if (next() !== t) throw new Error("Expected '" + t + "'"); };
  function primary() {
    const t = next();
    if (t === undefined) throw new Error("Unexpected end");
    if (t === "(") { const v = add(); expect(")"); return v; }
    if (t === "-") return -power();
    if (t === "+") return power();
    if (/^[\d.]/.test(t)) return parseFloat(t);
    if (C[t] !== undefined) return C[t];
    if (F[t]) { expect("("); const args = [add()]; while (peek() === ",") { next(); args.push(add()); } expect(")"); return F[t](...args); }
    throw new Error("Unknown name '" + t + "'");
  }
  function postfix() { let v = primary(); while (peek() === "!" || peek() === "%") { const o = next(); if (o === "!") { let r = 1; for (let k = 2; k <= v; k++) r *= k; v = r; } else v = v / 100; } return v; }
  function power() { const b = postfix(); if (peek() === "^") { next(); return Math.pow(b, power()); } return b; }
  function mul() { let v = power(); while (peek() === "*" || peek() === "/") { const o = next(); const r = power(); v = o === "*" ? v * r : v / r; } return v; }
  function add() { let v = mul(); while (peek() === "+" || peek() === "-") { const o = next(); const r = mul(); v = o === "+" ? v + r : v - r; } return v; }
  const v = add();
  if (p < toks.length) throw new Error("Unexpected '" + toks[p] + "'");
  return { expression: expr, result: Math.round(v * 1e12) / 1e12 };
}

// ---- unit conversion ----
const UNITS = {
  length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, mile: 1609.344, miles: 1609.344, yd: 0.9144, ft: 0.3048, feet: 0.3048, foot: 0.3048, in: 0.0254, inch: 0.0254, inches: 0.0254, nmi: 1852 },
  mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, lbs: 0.45359237, oz: 0.028349523125, ton: 907.18474, tonne: 1000, st: 6.35029318 },
  volume: { l: 1, liter: 1, ml: 0.001, gal: 3.785411784, gallon: 3.785411784, qt: 0.946352946, pt: 0.473176473, cup: 0.2365882365, floz: 0.0295735295625, tbsp: 0.01478676478, tsp: 0.00492892159, m3: 1000 },
  speed: { "m/s": 1, kph: 0.277777778, "km/h": 0.277777778, mph: 0.44704, knot: 0.514444444, knots: 0.514444444 },
  data: { b: 1, byte: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776 },
  area: { m2: 1, km2: 1e6, ft2: 0.09290304, sqft: 0.09290304, acre: 4046.8564224, acres: 4046.8564224, hectare: 10000, ha: 10000, mi2: 2589988.110336 },
  time: { s: 1, sec: 1, min: 60, h: 3600, hr: 3600, hour: 3600, hours: 3600, day: 86400, days: 86400, week: 604800, weeks: 604800, year: 31557600, years: 31557600 },
};
function convertUnits(a) {
  const v = num(a.value, NaN), from = String(a.from || "").toLowerCase().trim(), to = String(a.to || "").toLowerCase().trim();
  if (!Number.isFinite(v)) throw new Error("value must be a number");
  const T = { c: "c", celsius: "c", f: "f", fahrenheit: "f", k: "k", kelvin: "k" };
  if (T[from] && T[to]) {
    const c = T[from] === "c" ? v : T[from] === "f" ? (v - 32) * 5 / 9 : v - 273.15;
    const r = T[to] === "c" ? c : T[to] === "f" ? c * 9 / 5 + 32 : c + 273.15;
    return { value: v, from, to, result: Math.round(r * 1e6) / 1e6 };
  }
  for (const [kind, t] of Object.entries(UNITS)) if (t[from] && t[to]) return { kind, value: v, from, to, result: Math.round((v * t[from] / t[to]) * 1e9) / 1e9 };
  throw new Error("Can't convert " + from + " to " + to);
}

// ---- dates and time zones ----
function timeIn(tz) {
  const now = new Date();
  try { return { timezone: tz, local: now.toLocaleString("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }), iso_utc: now.toISOString() }; }
  catch { throw new Error("Unknown time zone " + tz + " (use names like America/Los_Angeles)"); }
}
function dateMath(a) {
  const d1 = new Date(a.start || a.date || Date.now());
  if (isNaN(d1)) throw new Error("Bad start date");
  if (a.end) { const d2 = new Date(a.end); if (isNaN(d2)) throw new Error("Bad end date"); const ms = d2 - d1; return { start: d1.toISOString().slice(0, 10), end: d2.toISOString().slice(0, 10), days: Math.round(ms / 864e5), weeks: Math.round(ms / 6048e5 * 10) / 10, business_days: businessDays(d1, d2) }; }
  const out = new Date(d1.getTime() + num(a.days, 0) * 864e5);
  return { start: d1.toISOString().slice(0, 10), days_added: num(a.days, 0), result: out.toISOString().slice(0, 10), weekday: out.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }) };
}
function businessDays(a, b) { let n = 0; const s = new Date(Math.min(a, b)), e = new Date(Math.max(a, b)); for (let d = new Date(s); d < e; d.setUTCDate(d.getUTCDate() + 1)) { const w = d.getUTCDay(); if (w && w !== 6) n++; } return n; }

// ---- web data ----
async function geocode(place) {
  const j = await getJson("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + enc(String(place || "").split(",")[0].trim()));
  const g = j.results && j.results[0];
  if (!g) throw new Error("Place not found: " + place);
  return { name: g.name, region: g.admin1, country: g.country, lat: g.latitude, lon: g.longitude, timezone: g.timezone, population: g.population };
}
async function weather(a) {
  const g = await geocode(a.location || a.city || a.place);
  const us = /united states|usa/i.test(g.country || "") || a.units === "imperial";
  const j = await getJson("https://api.open-meteo.com/v1/forecast?latitude=" + g.lat + "&longitude=" + g.lon + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&forecast_days=4&timezone=auto" + (us ? "&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch" : ""));
  const W = { 0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 61: "light rain", 63: "rain", 65: "heavy rain", 71: "light snow", 73: "snow", 75: "heavy snow", 80: "rain showers", 81: "rain showers", 82: "violent showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail" };
  const d = j.daily || {};
  return { place: [g.name, g.region, g.country].filter(Boolean).join(", "), units: us ? "°F, mph" : "°C, km/h", now: j.current && { temp: j.current.temperature_2m, feels_like: j.current.apparent_temperature, humidity: j.current.relative_humidity_2m, wind: j.current.wind_speed_10m, conditions: W[j.current.weather_code] || "code " + j.current.weather_code },
    forecast: (d.time || []).map((t, i) => ({ date: t, high: d.temperature_2m_max[i], low: d.temperature_2m_min[i], rain_chance: d.precipitation_probability_max && d.precipitation_probability_max[i], conditions: W[d.weather_code[i]] || "", sunrise: d.sunrise && d.sunrise[i].slice(11), sunset: d.sunset && d.sunset[i].slice(11) })), source: "open-meteo.com" };
}
async function currency(a) {
  const from = String(a.from || "USD").toUpperCase(), to = String(a.to || "EUR").toUpperCase(), amt = num(a.amount, 1);
  const j = await getJson("https://api.frankfurter.app/latest?amount=" + amt + "&from=" + from + "&to=" + to);
  return { amount: amt, from, to, result: j.rates && j.rates[to], date: j.date, source: "frankfurter.app (ECB rates)" };
}
async function crypto(a) {
  const ids = String(a.coins || a.coin || "bitcoin").toLowerCase().split(/[,\s]+/).filter(Boolean).slice(0, 10).join(",");
  const vs = String(a.vs || "usd").toLowerCase();
  const j = await getJson("https://api.coingecko.com/api/v3/simple/price?ids=" + enc(ids) + "&vs_currencies=" + enc(vs) + "&include_24hr_change=true&include_market_cap=true");
  return { prices: j, note: "Use CoinGecko ids like bitcoin, ethereum, solana, dogecoin.", source: "coingecko.com" };
}
async function stock(a) {
  const syms = String(a.symbol || a.symbols || "").toLowerCase().split(/[,\s]+/).filter(Boolean).slice(0, 8);
  if (!syms.length) throw new Error("symbol required, e.g. AAPL");
  const q = syms.map((s) => (s.includes(".") ? s : s + ".us")).join("+");
  const { text } = await getText("https://stooq.com/q/l/?s=" + q + "&f=sd2t2ohlcv&h&e=csv");
  const rows = text.trim().split(/\r?\n/).map((l) => l.split(","));
  const head = rows.shift() || [];
  return { quotes: rows.map((r) => Object.fromEntries(head.map((h, i) => [h.toLowerCase(), r[i]]))), note: "Delayed quotes (not for trading decisions).", source: "stooq.com" };
}
async function wikipedia(q) {
  const s = await getJson("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=" + enc(q));
  const hit = s.query && s.query.search && s.query.search[0];
  if (!hit) throw new Error("No Wikipedia article for " + q);
  const j = await getJson("https://en.wikipedia.org/api/rest_v1/page/summary/" + enc(hit.title.replace(/ /g, "_")));
  return { title: j.title, summary: j.extract, url: j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page, other_matches: s.query.search.slice(1).map((x) => x.title) };
}
async function define(word) {
  const j = await getJson("https://api.dictionaryapi.dev/api/v2/entries/en/" + enc(String(word || "").trim()));
  const e = j[0] || {};
  return { word: e.word, phonetic: e.phonetic, meanings: (e.meanings || []).slice(0, 4).map((m) => ({ part: m.partOfSpeech, definitions: m.definitions.slice(0, 3).map((d) => d.definition), synonyms: (m.synonyms || []).slice(0, 6) })) };
}
async function holidays(a) {
  const y = num(a.year, new Date().getUTCFullYear()), c = String(a.country || "US").toUpperCase();
  const j = await getJson("https://date.nager.at/api/v3/PublicHolidays/" + y + "/" + c);
  return { country: c, year: y, holidays: j.map((h) => ({ date: h.date, name: h.localName === h.name ? h.name : h.name + " (" + h.localName + ")" })) };
}
async function dns(a) {
  const j = await getJson("https://cloudflare-dns.com/dns-query?name=" + enc(a.name || a.domain) + "&type=" + enc(a.type || "A"), { accept: "application/dns-json" });
  return { name: a.name || a.domain, type: a.type || "A", status: j.Status === 0 ? "ok" : "code " + j.Status, answers: (j.Answer || []).map((x) => ({ data: x.data, ttl: x.TTL })) };
}
async function github(a) {
  const repo = String(a.repo || "").replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
  if (repo.includes("/")) { const j = await getJson("https://api.github.com/repos/" + repo); return { repo: j.full_name, description: j.description, stars: j.stargazers_count, forks: j.forks_count, open_issues: j.open_issues_count, language: j.language, license: j.license && j.license.spdx_id, updated: j.pushed_at, url: j.html_url }; }
  const s = await getJson("https://api.github.com/search/repositories?per_page=5&q=" + enc(a.query || repo));
  return { results: (s.items || []).map((j) => ({ repo: j.full_name, stars: j.stargazers_count, description: clip(j.description || "", 160), url: j.html_url })) };
}
async function pkg(a, kind) {
  const n = String(a.name || "").trim();
  if (kind === "npm") { const j = await getJson("https://registry.npmjs.org/" + enc(n).replace("%40", "@")); const l = j["dist-tags"] && j["dist-tags"].latest; return { name: j.name, latest: l, description: j.description, license: j.license, homepage: j.homepage, updated: j.time && j.time[l] }; }
  const j = await getJson("https://pypi.org/pypi/" + enc(n) + "/json");
  return { name: j.info.name, latest: j.info.version, summary: j.info.summary, license: j.info.license, homepage: j.info.home_page || (j.info.project_urls && Object.values(j.info.project_urls)[0]), requires_python: j.info.requires_python };
}
const ESPN = { nfl: "football/nfl", ncaaf: "football/college-football", nba: "basketball/nba", wnba: "basketball/wnba", ncaab: "basketball/mens-college-basketball", mlb: "baseball/mlb", nhl: "hockey/nhl", mls: "soccer/usa.1", epl: "soccer/eng.1", laliga: "soccer/esp.1", ucl: "soccer/uefa.champions" };
async function scores(a) {
  const lg = String(a.league || "nfl").toLowerCase();
  if (!ESPN[lg]) throw new Error("Leagues: " + Object.keys(ESPN).join(", "));
  let j;
  try { j = await getJson("https://site.api.espn.com/apis/site/v2/sports/" + ESPN[lg] + "/scoreboard" + (a.date ? "?dates=" + String(a.date).replace(/-/g, "") : ""), { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36", accept: "application/json" }); }
  catch (e) { return scoresBackup(lg, a.date); }
  return { league: lg.toUpperCase(), games: (j.events || []).slice(0, 20).map((e) => { const c = e.competitions && e.competitions[0]; return { name: e.shortName, status: e.status && e.status.type && e.status.type.shortDetail, teams: c ? c.competitors.map((t) => (t.team && t.team.abbreviation) + " " + (t.score || "")).join(" vs ") : "" }; }), source: "ESPN" };
}
async function rss(url, limit) {
  const { text } = await getText(url);
  const items = [...text.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].slice(0, limit || 10).map((m) => {
    const x = m[0];
    const g = (t) => { const r = x.match(new RegExp("<" + t + "[^>]*>([\\s\\S]*?)</" + t + ">", "i")); return r ? strip(r[1].replace(/<!\[CDATA\[|\]\]>/g, "")) : ""; };
    const link = (x.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || g("link");
    return { title: g("title"), link, date: g("pubDate") || g("updated") || g("published"), source: g("source") };
  });
  return { feed: url, items };
}
async function seoAudit(url) {
  const { text, url: final, status } = await getText(url);
  const tag = (re) => (text.match(re) || [])[1] || "";
  const imgs = [...text.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const links = [...text.matchAll(/<a\b[^>]*href="([^"#]+)"/gi)].map((m) => m[1]);
  const words = strip(text).split(" ").filter(Boolean).length;
  const host = new URL(final).hostname;
  const issues = [];
  const title = strip(tag(/<title[^>]*>([\s\S]*?)<\/title>/i)), desc = tag(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i);
  const h1s = [...text.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => strip(m[1]));
  if (!title) issues.push("missing <title>"); else if (title.length > 60) issues.push("title over 60 characters");
  if (!desc) issues.push("missing meta description"); else if (desc.length > 160) issues.push("meta description over 160 characters");
  if (h1s.length !== 1) issues.push(h1s.length + " H1 headings (aim for exactly 1)");
  const noAlt = imgs.filter((i) => !/\balt=["'][^"']+/i.test(i)).length; if (noAlt) issues.push(noAlt + " images without alt text");
  if (!/<meta[^>]+name=["']viewport/i.test(text)) issues.push("no mobile viewport tag");
  if (!/property=["']og:title/i.test(text)) issues.push("no Open Graph tags (link previews)");
  if (words < 300) issues.push("thin content (" + words + " words)");
  return { url: final, status, title, meta_description: desc, h1: h1s.slice(0, 3), words, images: imgs.length, internal_links: links.filter((l) => l.startsWith("/") || l.includes(host)).length, external_links: links.filter((l) => /^https?:/.test(l) && !l.includes(host)).length, canonical: tag(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i), issues };
}
async function urlStatus(url) {
  const t0 = Date.now();
  const r = await fetch(url, { method: "GET", redirect: "manual", headers: UA });
  return { url, status: r.status, redirect_to: r.headers.get("location"), server: r.headers.get("server"), content_type: r.headers.get("content-type"), ms: Date.now() - t0 };
}
async function extractLinks(url) {
  const { text, url: final } = await getText(url);
  const seen = new Set(), out = [];
  for (const m of text.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    let href; try { href = new URL(m[1], final).toString(); } catch { continue; }
    if (seen.has(href)) continue; seen.add(href);
    out.push({ text: clip(strip(m[2]), 80), url: href });
    if (out.length >= 80) break;
  }
  return { page: final, links: out };
}

// ---- text and data ----
async function hash(a) {
  const algo = { sha1: "SHA-1", "sha-1": "SHA-1", sha256: "SHA-256", "sha-256": "SHA-256", sha384: "SHA-384", sha512: "SHA-512", "sha-512": "SHA-512" }[String(a.algorithm || "sha256").toLowerCase()];
  if (!algo) throw new Error("algorithm: sha1, sha256, sha384 or sha512");
  const d = await globalThis.crypto.subtle.digest(algo, new TextEncoder().encode(String(a.text || "")));
  return { algorithm: algo, hex: [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("") };
}
function b64(a) {
  const t = String(a.text || "");
  if (String(a.mode || "encode") === "decode") { const bin = atob(t.replace(/-/g, "+").replace(/_/g, "/")); return { decoded: new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))) }; }
  const bytes = new TextEncoder().encode(t); let s = ""; for (const x of bytes) s += String.fromCharCode(x);
  return { encoded: btoa(s) };
}
function password(a) {
  const len = Math.min(128, Math.max(6, num(a.length, 20)));
  const sets = "abcdefghijkmnopqrstuvwxyz" + "ABCDEFGHJKLMNPQRSTUVWXYZ" + "23456789" + (a.symbols === false ? "" : "!@#$%^&*-_=+?");
  const r = new Uint32Array(len); globalThis.crypto.getRandomValues(r);
  return { password: [...r].map((x) => sets[x % sets.length]).join(""), uuid: globalThis.crypto.randomUUID() };
}
function textStats(t) {
  t = String(t || "");
  const words = t.split(/\s+/).filter(Boolean).length, sentences = (t.match(/[.!?]+(\s|$)/g) || []).length || (words ? 1 : 0);
  return { characters: t.length, words, sentences, paragraphs: t.split(/\n\s*\n/).filter((x) => x.trim()).length, reading_minutes: Math.max(1, Math.round(words / 230)), avg_words_per_sentence: sentences ? Math.round(words / sentences * 10) / 10 : 0 };
}
function jsonQuery(a) {
  let data = a.json; if (typeof data === "string") data = JSON.parse(data);
  const path = String(a.path || "").replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  let cur = data;
  for (const k of path) { if (cur == null) break; cur = k === "*" && Array.isArray(cur) ? cur : Array.isArray(cur) && isNaN(k) ? cur.map((x) => x && x[k]) : cur[k]; }
  return { path: a.path, value: cur };
}
function csvParse(t) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === "\"" && t[i + 1] === "\"") { cell += "\""; i++; } else if (c === "\"") q = false; else cell += c; } else if (c === "\"") q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function csvJson(a) {
  if (a.csv) { const rows = csvParse(String(a.csv)); const head = rows.shift() || []; return { rows: rows.filter((r) => r.some((x) => x !== "")).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))) }; }
  let data = a.json; if (typeof data === "string") data = JSON.parse(data);
  if (!Array.isArray(data)) throw new Error("json must be an array of objects");
  const keys = [...new Set(data.flatMap((o) => Object.keys(o || {})))];
  const esc = (v) => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
  return { csv: [keys.join(",")].concat(data.map((o) => keys.map((k) => esc(o[k])).join(","))).join("\n") };
}
function regex(a) {
  const re = new RegExp(String(a.pattern || ""), String(a.flags || "g").replace(/[^dgimsuy]/g, "") || "g");
  const text = String(a.text || "");
  const matches = [...text.matchAll(re.global ? re : new RegExp(re.source, re.flags + "g"))].slice(0, 50).map((m) => ({ match: m[0], index: m.index, groups: m.slice(1) }));
  return { pattern: re.toString(), count: matches.length, matches, replaced: a.replace != null ? text.replace(re, String(a.replace)) : undefined };
}
function random(a) {
  if (Array.isArray(a.choices) && a.choices.length) { const r = new Uint32Array(1); globalThis.crypto.getRandomValues(r); return { pick: a.choices[r[0] % a.choices.length] }; }
  const lo = num(a.min, 1), hi = num(a.max, 100), n = Math.min(100, Math.max(1, num(a.count, 1)));
  const r = new Uint32Array(n); globalThis.crypto.getRandomValues(r);
  return { numbers: [...r].map((x) => lo + (x % (hi - lo + 1))) };
}
function slugify(t) { return { slug: String(t || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) }; }
function color(c) {
  c = String(c || "").trim();
  let r, g, b;
  const hex = c.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) { let h = hex[1]; if (h.length === 3) h = h.split("").map((x) => x + x).join(""); r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16); }
  else { const m = c.match(/(\d+)\D+(\d+)\D+(\d+)/); if (!m) throw new Error("Give a hex (#1a2b3c) or rgb(1,2,3) color"); [r, g, b] = [m[1], m[2], m[3]].map(Number); }
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let h = 0; if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  const lum = (x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  const L = 0.2126 * lum(R) + 0.7152 * lum(G) + 0.0722 * lum(B);
  return { hex: "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join(""), rgb: "rgb(" + r + ", " + g + ", " + b + ")", hsl: "hsl(" + Math.round((h * 60 + 360) % 360) + ", " + Math.round(s * 100) + "%, " + Math.round(l * 100) + "%)", contrast_on_white: Math.round((1.05 / (L + 0.05)) * 100) / 100, contrast_on_black: Math.round(((L + 0.05) / 0.05) * 100) / 100 };
}

// ---- money ----
function loan(a) {
  const P = num(a.principal, 0), yrs = num(a.years, 30), rate = num(a.rate, 0) / 100 / 12, n = Math.round(yrs * 12);
  const pmt = rate ? P * rate / (1 - Math.pow(1 + rate, -n)) : P / n;
  return { principal: P, annual_rate_pct: num(a.rate, 0), years: yrs, monthly_payment: Math.round(pmt * 100) / 100, total_paid: Math.round(pmt * n * 100) / 100, total_interest: Math.round((pmt * n - P) * 100) / 100 };
}
function compound(a) {
  const P = num(a.principal, 0), r = num(a.rate, 0) / 100, yrs = num(a.years, 10), k = num(a.per_year, 12), add = num(a.monthly_add, 0);
  let bal = P; const months = Math.round(yrs * 12);
  for (let m = 1; m <= months; m++) { bal += add; if (m % (12 / k) === 0 || k >= 12) bal *= Math.pow(1 + r / k, k >= 12 ? k / 12 : 1); }
  return { start: P, monthly_add: add, annual_rate_pct: num(a.rate, 0), years: yrs, end_balance: Math.round(bal * 100) / 100, contributed: Math.round((P + add * months) * 100) / 100, growth: Math.round((bal - P - add * months) * 100) / 100 };
}
function margin(a) {
  const price = num(a.price, 0), cost = num(a.cost, 0), shipping = num(a.shipping, 0), feePct = num(a.fee_pct, 13.25), fixed = num(a.fixed_fee, 0.4), tax = num(a.sales_tax_pct, 0);
  const fees = (price * (1 + tax / 100)) * feePct / 100 + fixed;
  const profit = price - cost - shipping - fees;
  return { sale_price: price, cost, shipping, marketplace_fees: Math.round(fees * 100) / 100, profit: Math.round(profit * 100) / 100, margin_pct: price ? Math.round(profit / price * 1000) / 10 : 0, roi_pct: cost ? Math.round(profit / cost * 1000) / 10 : null, breakeven_price: Math.round(((cost + shipping + fixed) / (1 - feePct / 100 * (1 + tax / 100))) * 100) / 100, note: "Default fees ≈ eBay most categories (13.25% + $0.40). Pass fee_pct / fixed_fee to change." };
}

// ---- the catalog ----
export const TOOLBOX = {
  calculate: { args: "expression", desc: "math, e.g. (1299*0.87)-40, sqrt(2), 5!", run: (a) => calculate(a.expression || a.expr || a.input) },
  convert_units: { args: "value, from, to", desc: "length, weight, volume, temp, speed, area, data, time", run: convertUnits },
  time_in: { args: "timezone", desc: "current time in an IANA zone like Asia/Tokyo", run: (a) => timeIn(a.timezone || a.tz || "UTC") },
  date_math: { args: "start, end | start, days", desc: "days between dates (incl. business days) or add days", run: dateMath },
  weather: { args: "location", desc: "current weather + 4-day forecast", run: weather },
  geocode: { args: "place", desc: "coordinates, region, time zone of a place", run: (a) => geocode(a.place || a.location) },
  currency: { args: "amount, from, to", desc: "exchange rates (ECB, daily)", run: currency },
  crypto_price: { args: "coins, vs", desc: "crypto prices + 24h change (CoinGecko ids)", run: crypto },
  stock_quote: { args: "symbol", desc: "delayed stock quotes, e.g. AAPL,TSLA", run: stock },
  sports_scores: { args: "league, date?", desc: "live/recent scores: nfl, nba, mlb, nhl, ncaaf, ncaab, wnba, mls, epl", run: scores },
  news: { args: "topic", desc: "latest headlines for a topic (Google News)", run: (a) => rss("https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q=" + enc(a.topic || a.query || "top stories"), num(a.limit, 10)) },
  rss_read: { args: "url", desc: "read any RSS/Atom feed", run: (a) => rss(String(a.url), num(a.limit, 15)) },
  wikipedia: { args: "query", desc: "Wikipedia summary + link", run: (a) => wikipedia(a.query || a.topic) },
  define_word: { args: "word", desc: "dictionary definitions + synonyms", run: (a) => define(a.word) },
  holidays: { args: "country, year?", desc: "public holidays (country code like US)", run: holidays },
  seo_audit: { args: "url", desc: "SEO check of a web page: title, meta, H1, alt text, issues", run: (a) => seoAudit(String(a.url)) },
  extract_links: { args: "url", desc: "all links on a page", run: (a) => extractLinks(String(a.url)) },
  url_status: { args: "url", desc: "HTTP status, redirect and response time of a URL", run: (a) => urlStatus(String(a.url)) },
  dns_lookup: { args: "name, type?", desc: "DNS records (A, AAAA, MX, TXT, CNAME, NS)", run: dns },
  github: { args: "repo | query", desc: "GitHub repo stats or repo search", run: github },
  npm_package: { args: "name", desc: "npm package info", run: (a) => pkg(a, "npm") },
  pypi_package: { args: "name", desc: "Python package info", run: (a) => pkg(a, "pypi") },
  qr_code: { args: "text", desc: "QR code image for a link or text", run: (a) => ({ image_url: "https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=" + enc(a.text || a.url || ""), text: a.text || a.url }) },
  loan_payment: { args: "principal, rate, years", desc: "monthly payment + total interest (rate in %)", run: loan },
  compound_interest: { args: "principal, rate, years, monthly_add?", desc: "savings / investment growth", run: compound },
  profit_margin: { args: "price, cost, shipping?, fee_pct?, fixed_fee?", desc: "resale profit after marketplace fees (eBay defaults)", run: margin },
  text_stats: { args: "text", desc: "word count, reading time, sentences", run: (a) => textStats(a.text) },
  hash_text: { args: "text, algorithm?", desc: "SHA-1/256/384/512 hash", run: hash },
  base64: { args: "text, mode", desc: "encode or decode base64", run: b64 },
  password: { args: "length?, symbols?", desc: "strong random password + UUID", run: password },
  json_query: { args: "json, path", desc: "pull a value out of JSON, e.g. items[0].name", run: jsonQuery },
  csv_json: { args: "csv | json", desc: "convert CSV to JSON rows or JSON array to CSV", run: csvJson },
  regex: { args: "pattern, text, flags?, replace?", desc: "test or replace with a regular expression", run: regex },
  random: { args: "min, max, count | choices", desc: "random numbers or pick from a list", run: random },
  slugify: { args: "text", desc: "URL-friendly slug", run: (a) => slugify(a.text) },
  color: { args: "color", desc: "hex/rgb/hsl conversion + contrast", run: (a) => color(a.color || a.hex) },
  cashapp_link: { args: "cashtag, amount?, note?", desc: "Cash App payment link + QR (opens Cash App with the amount filled in; the user confirms and sends it, Novion never moves money)", run: cashLink },
  short_url: { args: "url", desc: "shorten a link (is.gd)", run: async (a) => { const u = String(a.url || a.text || ""); if (!/^https?:\/\//i.test(u)) throw new Error("Give a full http(s) URL"); const j = await getJson("https://is.gd/create.php?format=json&url=" + enc(u)); if (!j.shorturl) throw new Error(j.errormessage || "Could not shorten"); return { short_url: j.shorturl, url: u }; } },
  ip_lookup: { args: "ip?", desc: "location, ISP and timezone for an IP address", run: async (a) => { const j = await getJson("https://ipwho.is/" + enc(String(a.ip || a.query || ""))); if (j.success === false) throw new Error(j.message || "Lookup failed"); return { ip: j.ip, city: j.city, region: j.region, country: j.country, isp: j.connection && j.connection.isp, org: j.connection && j.connection.org, timezone: j.timezone && j.timezone.id }; } },
  sunrise_sunset: { args: "place", desc: "today's sunrise, sunset and daylight for a place", run: async (a) => { const p = await place(a); const j = await getJson("https://api.open-meteo.com/v1/forecast?latitude=" + p.lat + "&longitude=" + p.lon + "&daily=sunrise,sunset,daylight_duration&timezone=auto&forecast_days=1"); return { place: p.name, sunrise: j.daily.sunrise[0], sunset: j.daily.sunset[0], daylight_hours: Math.round(j.daily.daylight_duration[0] / 360) / 10, timezone: j.timezone }; } },
  air_quality: { args: "place", desc: "current US AQI, PM2.5 and PM10", run: async (a) => { const p = await place(a); const j = await getJson("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + p.lat + "&longitude=" + p.lon + "&current=us_aqi,pm2_5,pm10"); const c = j.current || {}; const q = c.us_aqi; return { place: p.name, us_aqi: q, level: q == null ? "unknown" : q <= 50 ? "Good" : q <= 100 ? "Moderate" : q <= 150 ? "Unhealthy for sensitive groups" : q <= 200 ? "Unhealthy" : q <= 300 ? "Very unhealthy" : "Hazardous", pm2_5: c.pm2_5, pm10: c.pm10 }; } },
  domain_whois: { args: "domain", desc: "domain registrar, created/expiry dates, status (RDAP)", run: async (a) => { const d = String(a.domain || a.name || a.text || "").replace(/^https?:\/\//, "").split("/")[0].toLowerCase(); const j = await getJson("https://rdap.org/domain/" + enc(d), { accept: "application/rdap+json, application/json" }); const ev = {}; (j.events || []).forEach((e) => { ev[e.eventAction] = e.eventDate; }); const reg = (j.entities || []).find((e) => (e.roles || []).includes("registrar")); const rn = reg && reg.vcardArray && (reg.vcardArray[1] || []).find((x) => x[0] === "fn"); return { domain: d, registrar: rn ? rn[3] : undefined, created: ev.registration, expires: ev.expiration, updated: ev["last changed"], status: j.status, nameservers: (j.nameservers || []).map((n) => n.ldhName) }; } },
  email_check: { args: "email", desc: "check an email address's format and whether its domain accepts mail (MX)", run: async (a) => { const e = String(a.email || a.text || "").trim(); const ok = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e); if (!ok) return { email: e, valid_format: false, accepts_mail: false }; const dom = e.split("@")[1]; const j = await getJson("https://cloudflare-dns.com/dns-query?name=" + enc(dom) + "&type=MX", { accept: "application/dns-json" }); const mx = (j.Answer || []).filter((x) => x.type === 15).map((x) => String(x.data).split(" ").pop().replace(/\.$/, "")); return { email: e, valid_format: true, accepts_mail: mx.length > 0, mx: mx.slice(0, 5) }; } },
  percent_change: { args: "from, to", desc: "percent change, difference and ratio between two numbers", run: (a) => { const f = num(a.from, NaN), t = num(a.to, NaN); if (!Number.isFinite(f) || !Number.isFinite(t)) throw new Error("Give numbers 'from' and 'to'"); return { from: f, to: t, difference: Math.round((t - f) * 1e6) / 1e6, percent_change: f === 0 ? null : Math.round((t - f) / Math.abs(f) * 10000) / 100, ratio: f === 0 ? null : Math.round(t / f * 10000) / 10000 }; } },
  split_bill: { args: "total, people, tip_pct?, tax_pct?", desc: "split a bill with tip and tax", run: (a) => { const tot = num(a.total, 0), p = Math.max(1, Math.round(num(a.people, 1))), tax = tot * num(a.tax_pct, 0) / 100, tip = tot * num(a.tip_pct, 0) / 100, all = tot + tax + tip; const r2 = (x) => Math.round(x * 100) / 100; return { subtotal: r2(tot), tax: r2(tax), tip: r2(tip), total: r2(all), people: p, each: r2(all / p) }; } },
  base64: { args: "text, mode? (encode|decode)", desc: "Base64 encode or decode text", run: (a) => { const s = String(a.text || ""); if (String(a.mode || "encode").toLowerCase().startsWith("d")) { const b = atob(s.replace(/\s+/g, "")); return { text: new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0))) }; } let bin = ""; new TextEncoder().encode(s).forEach((x) => { bin += String.fromCharCode(x); }); return { base64: btoa(bin) }; } },
  zip_lookup: { args: "zip", desc: "US ZIP code to city, state and coordinates", run: async (a) => { const z = String(a.zip || a.code || a.text || "").trim().slice(0, 5); const j = await getJson("https://api.zippopotam.us/us/" + enc(z)); return { zip: j["post code"], places: (j.places || []).map((p) => ({ city: p["place name"], state: p["state abbreviation"], lat: p.latitude, lon: p.longitude })) }; } },
  vin_decode: { args: "vin", desc: "decode a vehicle VIN: make, model, year, trim, engine", run: async (a) => { const j = await getJson("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/" + enc(String(a.vin || a.text || "").trim()) + "?format=json"); const r = (j.Results || [])[0] || {}; return { make: r.Make, model: r.Model, year: r.ModelYear, trim: r.Trim, body: r.BodyClass, engine: [r.DisplacementL && r.DisplacementL + "L", r.EngineCylinders && r.EngineCylinders + " cyl", r.FuelTypePrimary].filter(Boolean).join(" "), drive: r.DriveType, built_in: r.PlantCountry, note: r.ErrorCode && r.ErrorCode !== "0" ? r.ErrorText : undefined }; } },
  vehicle_recalls: { args: "make, model, year", desc: "NHTSA safety recalls for a vehicle", run: async (a) => { const j = await getJson("https://api.nhtsa.gov/recalls/recallsByVehicle?make=" + enc(a.make || "") + "&model=" + enc(a.model || "") + "&modelYear=" + enc(a.year || a.modelYear || "")); return { count: j.Count, recalls: (j.results || []).slice(0, 8).map((x) => ({ campaign: x.NHTSACampaignNumber, date: x.ReportReceivedDate, component: x.Component, summary: clip(x.Summary || "", 240), remedy: clip(x.Remedy || "", 160) })) }; } },
  country_info: { args: "country", desc: "capital, population, currency, languages, timezones", run: async (a) => { const j = await getJson("https://restcountries.com/v3.1/name/" + enc(String(a.country || a.name || a.text || "")) + "?fields=name,capital,population,currencies,languages,region,subregion,timezones"); const c = j[0] || {}; return { name: c.name && c.name.common, official: c.name && c.name.official, capital: (c.capital || [])[0], population: c.population, region: c.region, subregion: c.subregion, currencies: Object.entries(c.currencies || {}).map(([k, x]) => k + " (" + x.name + ")"), languages: Object.values(c.languages || {}), timezones: c.timezones }; } },
  book_search: { args: "query", desc: "find books: title, author, year (Open Library)", run: async (a) => { const j = await getJson("https://openlibrary.org/search.json?limit=5&q=" + enc(String(a.query || a.title || a.text || ""))); return { books: (j.docs || []).slice(0, 5).map((d) => ({ title: d.title, author: (d.author_name || [])[0], year: d.first_publish_year, editions: d.edition_count, link: "https://openlibrary.org" + d.key })) }; } },
  recipe_search: { args: "query", desc: "recipes with ingredients and steps (TheMealDB)", run: async (a) => { const j = await getJson("https://www.themealdb.com/api/json/v1/1/search.php?s=" + enc(String(a.query || a.dish || a.text || ""))); return { recipes: (j.meals || []).slice(0, 3).map((m) => { const ing = []; for (let i = 1; i <= 20; i++) { const n = m["strIngredient" + i]; if (n && n.trim()) ing.push(((m["strMeasure" + i] || "").trim() + " " + n.trim()).trim()); } return { name: m.strMeal, category: m.strCategory, cuisine: m.strArea, ingredients: ing, steps: clip(m.strInstructions || "", 900), video: m.strYoutube || undefined }; }), note: j.meals ? undefined : "No recipes found; try a simpler dish name." }; } },
  barcode_product: { args: "barcode", desc: "food product info from a UPC/EAN barcode (Open Food Facts)", run: async (a) => { const j = await getJson("https://world.openfoodfacts.org/api/v2/product/" + enc(String(a.barcode || a.code || a.upc || "").trim()) + ".json"); const p = j.product; if (!p) throw new Error("Product not found"); return { name: p.product_name, brand: p.brands, quantity: p.quantity, nutri_score: p.nutriscore_grade, kcal_per_100g: p.nutriments && p.nutriments["energy-kcal_100g"], ingredients: clip(p.ingredients_text || "", 400), image: p.image_url }; } },
  earthquakes: { args: "near?", desc: "earthquakes M2.5+ in the last day (USGS), optionally filtered by place text", run: async (a) => { const j = await getJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"); const f = String(a.near || a.place || "").toLowerCase(); const list = (j.features || []).filter((x) => !f || String(x.properties.place || "").toLowerCase().includes(f)); return { count: list.length, quakes: list.slice(0, 10).map((x) => ({ mag: x.properties.mag, place: x.properties.place, time: new Date(x.properties.time).toISOString(), link: x.properties.url })) }; } },
  weather_alerts: { args: "place", desc: "active US National Weather Service alerts for a place", run: async (a) => { const p = await place(a); const j = await getJson("https://api.weather.gov/alerts/active?point=" + p.lat.toFixed(4) + "," + p.lon.toFixed(4), { accept: "application/geo+json" }); const al = (j.features || []).map((x) => ({ event: x.properties.event, severity: x.properties.severity, headline: x.properties.headline, ends: x.properties.ends })); return { place: p.name, active_alerts: al.length, alerts: al.slice(0, 6), note: al.length ? undefined : "No active alerts." }; } },
  arxiv_search: { args: "query", desc: "search research papers on arXiv", run: async (a) => { const r = await getText("https://export.arxiv.org/api/query?max_results=5&sortBy=relevance&search_query=all:" + enc(String(a.query || a.text || ""))); const tag = (s, t) => { const i = s.indexOf("<" + t + ">"); if (i < 0) return ""; const k = s.indexOf("</" + t + ">", i); return strip(s.slice(i + t.length + 2, k)); }; return { papers: r.text.split("<entry>").slice(1).map((e) => ({ title: tag(e, "title"), published: tag(e, "published").slice(0, 10), summary: clip(tag(e, "summary"), 300), link: tag(e, "id") })) }; } },
  hacker_news: { args: "count?", desc: "top Hacker News stories right now", run: async (a) => { const ids = (await getJson("https://hacker-news.firebaseio.com/v0/topstories.json")).slice(0, Math.min(10, Math.max(1, Math.round(num(a.count, 8))))); const items = await Promise.all(ids.map((id) => getJson("https://hacker-news.firebaseio.com/v0/item/" + id + ".json").catch(() => null))); return { stories: items.filter(Boolean).map((x) => ({ title: x.title, url: x.url, points: x.score, comments: x.descendants, discuss: "https://news.ycombinator.com/item?id=" + x.id })) }; } },
  address_lookup: { args: "address", desc: "check and geocode a US street address (US Census)", run: async (a) => { const j = await getJson("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" + enc(String(a.address || a.text || ""))); const m = ((j.result || {}).addressMatches || [])[0]; if (!m) return { found: false, note: "No match; check the street, city and state." }; return { found: true, matched: m.matchedAddress, lat: m.coordinates.y, lon: m.coordinates.x }; } },
  reverse_geocode: { args: "lat, lon", desc: "address for coordinates (OpenStreetMap)", run: async (a) => { const j = await getJson("https://nominatim.openstreetmap.org/reverse?format=json&lat=" + num(a.lat, 0) + "&lon=" + num(a.lon != null ? a.lon : a.lng, 0)); return { address: j.display_name, parts: j.address }; } },
  wayback: { args: "url", desc: "latest Wayback Machine snapshot of a page", run: async (a) => { const j = await getJson("https://archive.org/wayback/available?url=" + enc(String(a.url || a.text || ""))); const c = j.archived_snapshots && j.archived_snapshots.closest; return c ? { archived: true, snapshot: c.url, taken: c.timestamp } : { archived: false }; } },
  domain_available: { args: "domain", desc: "is a domain name free to register? (RDAP)", run: async (a) => { const d = String(a.domain || a.name || a.text || "").replace(/^https?:[/][/]/, "").split("/")[0].toLowerCase(); const r = await fetch("https://rdap.org/domain/" + enc(d), { headers: Object.assign({}, UA, { accept: "application/rdap+json" }) }); if (r.status === 404) return { domain: d, available: true, note: "Not registered: you can likely buy it at any registrar." }; if (!r.ok) throw new Error("RDAP HTTP " + r.status); const j = await r.json(); const ex = (j.events || []).find((e) => e.eventAction === "expiration"); return { domain: d, available: false, expires: ex && ex.eventDate }; } },
  food_recalls: { args: "query", desc: "FDA food recalls matching a product or brand", run: async (a) => { const qq = String(a.query || a.product || a.text || "").replace(/"/g, ""); const j = await getJson("https://api.fda.gov/food/enforcement.json?limit=5&sort=recall_initiation_date:desc&search=product_description:%22" + enc(qq) + "%22").catch((e) => { if (/404/.test(e.message)) return { results: [] }; throw e; }); return { count: (j.results || []).length, recalls: (j.results || []).map((x) => ({ product: clip(x.product_description || "", 160), reason: clip(x.reason_for_recall || "", 200), firm: x.recalling_firm, status: x.status, date: x.recall_initiation_date })) }; } },
  translate: { args: "text, to, from?", desc: "translate short text (MyMemory; 'to' like es, fr, de)", run: async (a) => { const j = await getJson("https://api.mymemory.translated.net/get?q=" + enc(clip(String(a.text || ""), 450)) + "&langpair=" + enc((a.from || "en") + "|" + (a.to || "es"))); if (j.responseStatus && j.responseStatus !== 200) throw new Error(j.responseDetails || "Translation service busy; try again shortly"); return { translation: j.responseData && j.responseData.translatedText, from: a.from || "en", to: a.to || "es" }; } },
  sales_tax: { args: "amount, rate_pct", desc: "tax and total for an amount", run: (a) => { const amt = num(a.amount, 0), r = num(a.rate_pct != null ? a.rate_pct : a.rate, 0); const t = Math.round(amt * r) / 100; return { amount: amt, rate_pct: r, tax: t, total: Math.round((amt + t) * 100) / 100 }; } },
  discount: { args: "price, pct", desc: "sale price after a percent discount", run: (a) => { const p = num(a.price, 0), d = num(a.pct != null ? a.pct : a.percent, 0); const off = Math.round(p * d) / 100; return { price: p, discount_pct: d, you_save: off, sale_price: Math.round((p - off) * 100) / 100 }; } },
  markup: { args: "cost, markup_pct? | price?", desc: "selling price from a markup, or markup and margin from cost and price", run: (a) => { const c = num(a.cost, 0); if (a.price != null) { const p = num(a.price, 0); return { cost: c, price: p, profit: Math.round((p - c) * 100) / 100, markup_pct: c ? Math.round((p - c) / c * 10000) / 100 : null, margin_pct: p ? Math.round((p - c) / p * 10000) / 100 : null }; } const m = num(a.markup_pct, 0); const p = c * (1 + m / 100); return { cost: c, markup_pct: m, price: Math.round(p * 100) / 100, margin_pct: p ? Math.round((p - c) / p * 10000) / 100 : null }; } },
  roi: { args: "cost, return", desc: "return on investment and multiple", run: (a) => { const c = num(a.cost, 0), r = num(a.return != null ? a.return : a.value, 0); return { cost: c, return: r, profit: Math.round((r - c) * 100) / 100, roi_pct: c ? Math.round((r - c) / c * 10000) / 100 : null, multiple: c ? Math.round(r / c * 100) / 100 : null }; } },
  break_even: { args: "fixed_costs, price, unit_cost", desc: "units and revenue needed to break even", run: (a) => { const f = num(a.fixed_costs != null ? a.fixed_costs : a.fixed, 0), p = num(a.price, 0), u = num(a.unit_cost, 0); if (p <= u) throw new Error("Price must be higher than unit cost"); const n = Math.ceil(f / (p - u)); return { units: n, revenue: Math.round(n * p * 100) / 100, profit_per_unit: Math.round((p - u) * 100) / 100 }; } },
  business_days: { args: "start, end", desc: "working days (Mon-Fri) between two dates", run: (a) => { const s = new Date(String(a.start || a.from)), e = new Date(String(a.end || a.to)); if (isNaN(s) || isNaN(e)) throw new Error("Give start and end dates (YYYY-MM-DD)"); let n = 0, d = new Date(Math.min(s, e)); const last = new Date(Math.max(s, e)); for (let i = 0; d <= last && i < 4000; i++) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) n++; d = new Date(d.getTime() + 86400000); } return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10), business_days: n }; } },
  invoice_total: { args: "items [{name, qty, price}], tax_pct?, discount_pct?, shipping?", desc: "invoice subtotal, discount, tax and total", run: (a) => { let items = a.items; if (typeof items === "string") { try { items = JSON.parse(items); } catch { items = []; } } items = Array.isArray(items) ? items : []; const r2 = (x) => Math.round(x * 100) / 100; const lines = items.map((x) => ({ name: x.name || x.item || "item", qty: num(x.qty || x.quantity, 1), price: num(x.price || x.rate, 0) })).map((x) => Object.assign(x, { line_total: r2(x.qty * x.price) })); const sub = lines.reduce((s, x) => s + x.line_total, 0); const disc = sub * num(a.discount_pct, 0) / 100; const tax = (sub - disc) * num(a.tax_pct, 0) / 100; const ship = num(a.shipping, 0); return { lines, subtotal: r2(sub), discount: r2(disc), tax: r2(tax), shipping: r2(ship), total: r2(sub - disc + tax + ship) }; } },
  moon_phase: { args: "date?", desc: "moon phase and illumination for a date", run: (a) => { const d = a.date ? new Date(String(a.date)) : new Date(); const syn = 29.530588853; const age = (((d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % syn + syn) % syn; const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"]; return { date: d.toISOString().slice(0, 10), phase: names[Math.floor((age / syn) * 8 + 0.5) % 8], age_days: Math.round(age * 10) / 10, illumination_pct: Math.round((1 - Math.cos(2 * Math.PI * age / syn)) / 2 * 100) }; } },
  stock_history: { args: "symbol, range? (1mo|3mo|6mo|1y|5y)", desc: "daily closes, change, high/low for a stock or ETF", run: async (a) => { const s = String(a.symbol || a.ticker || "").toUpperCase().trim(); const rg = /^(5d|1mo|3mo|6mo|1y|2y|5y|ytd)$/.test(a.range) ? a.range : "1mo"; const j = await getJson("https://query1.finance.yahoo.com/v8/finance/chart/" + enc(s) + "?range=" + rg + "&interval=1d"); const r = j.chart && j.chart.result && j.chart.result[0]; if (!r) throw new Error("No data for " + s); const ts = r.timestamp || [], cl = (r.indicators.quote[0].close || []); const pts = ts.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), cl[i]]).filter((p) => p[1] != null); const first = pts[0][1], last = pts[pts.length - 1][1]; const step = Math.max(1, Math.ceil(pts.length / 40)); return { symbol: s, range: rg, currency: r.meta.currency, last: Math.round(last * 100) / 100, change_pct: Math.round((last - first) / first * 10000) / 100, high: Math.round(Math.max.apply(null, pts.map((p) => p[1])) * 100) / 100, low: Math.round(Math.min.apply(null, pts.map((p) => p[1])) * 100) / 100, closes: pts.filter((p, i) => i % step === 0 || i === pts.length - 1).map((p) => p[0] + " " + Math.round(p[1] * 100) / 100) }; } },
  crypto_history: { args: "symbol, days?", desc: "daily crypto closes (Coinbase)", run: async (a) => { const s = String(a.symbol || a.coin || "BTC").toUpperCase().replace(/-?USD$/, ""); const days = Math.min(300, Math.max(2, Math.round(num(a.days, 30)))); const j = await getJson("https://api.exchange.coinbase.com/products/" + enc(s) + "-USD/candles?granularity=86400"); const rows = (Array.isArray(j) ? j : []).slice(0, days).reverse(); if (!rows.length) throw new Error("No data for " + s); const first = rows[0][4], last = rows[rows.length - 1][4]; const step = Math.max(1, Math.ceil(rows.length / 40)); return { symbol: s, days: rows.length, last, change_pct: Math.round((last - first) / first * 10000) / 100, high: Math.max.apply(null, rows.map((r) => r[2])), low: Math.min.apply(null, rows.map((r) => r[1])), closes: rows.filter((r, i) => i % step === 0 || i === rows.length - 1).map((r) => new Date(r[0] * 1000).toISOString().slice(0, 10) + " " + r[4]) }; } },
  fx_history: { args: "from, to, days?", desc: "currency exchange-rate history (ECB)", run: async (a) => { const d = Math.min(365, Math.max(2, Math.round(num(a.days, 30)))); const end = new Date(), start = new Date(Date.now() - d * 86400000); const f = String(a.from || "USD").toUpperCase(), t = String(a.to || "EUR").toUpperCase(); const j = await getJson("https://api.frankfurter.app/" + start.toISOString().slice(0, 10) + ".." + end.toISOString().slice(0, 10) + "?from=" + enc(f) + "&to=" + enc(t)); const pts = Object.entries(j.rates || {}).map(([k, v]) => [k, v[t]]); if (!pts.length) throw new Error("No rates"); return { from: f, to: t, first: pts[0], last: pts[pts.length - 1], change_pct: Math.round((pts[pts.length - 1][1] - pts[0][1]) / pts[0][1] * 10000) / 100, points: pts.filter((p, i) => i % Math.max(1, Math.ceil(pts.length / 30)) === 0).map((p) => p[0] + " " + p[1]) }; } },
  quote_of_day: { args: "", desc: "inspirational quote of the day", run: async () => { const j = await getJson("https://zenquotes.io/api/today"); return { quote: j[0] && j[0].q, author: j[0] && j[0].a }; } },
  credit_utilization: { args: "cards [{name, balance, limit}]", desc: "credit utilization per card and overall, pay-down targets", run: (a) => { let c = a.cards; if (typeof c === "string") { try { c = JSON.parse(c); } catch (e) { c = []; } } c = (Array.isArray(c) ? c : []).map((x) => ({ name: x.name || "card", balance: num(x.balance, 0), limit: num(x.limit, 0) })); if (!c.length) throw new Error("Give cards: [{name, balance, limit}]"); const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100; const tb = c.reduce((s, x) => s + x.balance, 0), tl = c.reduce((s, x) => s + x.limit, 0); const pct = tl ? tb / tl * 100 : 0; return { overall_pct: r1(pct), rating: pct < 10 ? "Excellent (under 10%)" : pct < 30 ? "Good (under 30%)" : pct < 50 ? "Fair: aim for under 30%" : "High: paying this down should help your score", total_balance: r2(tb), total_limit: r2(tl), pay_to_reach_30pct: r2(Math.max(0, tb - tl * 0.3)), pay_to_reach_10pct: r2(Math.max(0, tb - tl * 0.1)), cards: c.map((x) => ({ name: x.name, pct: x.limit ? r1(x.balance / x.limit * 100) : null, balance: x.balance, limit: x.limit })), tip: "Utilization is usually measured from the statement balance, so paying before the statement date lowers what gets reported." }; } },
  debt_payoff: { args: "debts [{name, balance, rate, min}], extra?, method? (avalanche|snowball)", desc: "debt payoff plan: months, total interest, payoff order", run: (a) => { let d = a.debts; if (typeof d === "string") { try { d = JSON.parse(d); } catch (e) { d = []; } } d = (Array.isArray(d) ? d : []).map((x) => ({ name: x.name || "debt", bal: num(x.balance, 0), apr: num(x.rate != null ? x.rate : x.apr, 0), min: num(x.min != null ? x.min : x.minimum, 0) })); if (!d.length) throw new Error("Give debts: [{name, balance, rate, min}]"); const extra = num(a.extra, 0), snow = String(a.method || "").toLowerCase() === "snowball"; let m = 0, interest = 0; const order = []; while (d.some((x) => x.bal > 0.005) && m < 600) { m++; d.forEach((x) => { if (x.bal > 0.005) { const i = x.bal * x.apr / 1200; x.bal += i; interest += i; } }); let pool = extra + d.filter((x) => x.bal <= 0.005).reduce((s, x) => s + x.min, 0); d.forEach((x) => { if (x.bal > 0.005) { const p = Math.min(x.min, x.bal); x.bal -= p; pool += x.min - p; } }); d.filter((x) => x.bal > 0.005).sort(snow ? (p, q) => p.bal - q.bal : (p, q) => q.apr - p.apr).forEach((x) => { if (pool > 0) { const p = Math.min(pool, x.bal); x.bal -= p; pool -= p; } }); d.forEach((x) => { if (x.bal <= 0.005 && !x.done) { x.done = m; order.push({ name: x.name, paid_off_in_months: m }); } }); } return { method: snow ? "snowball (smallest balance first)" : "avalanche (highest rate first)", months: m, years: Math.round(m / 12 * 10) / 10, total_interest: Math.round(interest * 100) / 100, order, note: m >= 600 ? "Minimum payments don't cover the interest: raise payments." : undefined }; } },
  savings_goal: { args: "target, months, rate_pct?, current?", desc: "monthly savings needed to hit a goal", run: (a) => { const tgt = num(a.target, 0), m = Math.max(1, Math.round(num(a.months, 12))), r = num(a.rate_pct, 0) / 1200, cur = num(a.current, 0); const fvCur = cur * Math.pow(1 + r, m); const need = Math.max(0, tgt - fvCur); const pmt = r ? need * r / (Math.pow(1 + r, m) - 1) : need / m; return { target: tgt, months: m, monthly: Math.round(pmt * 100) / 100, weekly: Math.round(pmt * 12 / 52 * 100) / 100, interest_earned: Math.round((tgt - cur - pmt * m) * 100) / 100 }; } },
  stripe_fees: { args: "amount, pct?, fixed?", desc: "Stripe fee, your net, and what to charge to net an amount", run: (a) => { const amt = num(a.amount, 0), p = num(a.pct, 2.9) / 100, f = num(a.fixed, 0.3); const fee = amt * p + f; return { amount: amt, fee: Math.round(fee * 100) / 100, net: Math.round((amt - fee) * 100) / 100, charge_to_net_amount: Math.round((amt + f) / (1 - p) * 100) / 100 }; } },
  paypal_fees: { args: "amount, pct?, fixed?", desc: "PayPal fee and net (defaults 3.49% + $0.49)", run: (a) => { const amt = num(a.amount, 0), p = num(a.pct, 3.49) / 100, f = num(a.fixed, 0.49); const fee = amt * p + f; return { amount: amt, fee: Math.round(fee * 100) / 100, net: Math.round((amt - fee) * 100) / 100, charge_to_net_amount: Math.round((amt + f) / (1 - p) * 100) / 100 }; } },
  card_grading_roi: { args: "raw_value, graded_value, grading_fee, shipping?, sell_fee_pct?, chance_pct?", desc: "is grading a card worth it? net raw vs graded", run: (a) => { const raw = num(a.raw_value, 0), gv = num(a.graded_value, 0), gf = num(a.grading_fee, 25), sh = num(a.shipping, 0), fee = num(a.sell_fee_pct, 13.25) / 100, ch = Math.min(100, Math.max(0, num(a.chance_pct, 100))) / 100; const r2 = (x) => Math.round(x * 100) / 100; const netRaw = raw * (1 - fee), netGraded = gv * (1 - fee) - gf - sh; const expected = ch * netGraded + (1 - ch) * (netRaw - gf - sh); return { sell_raw_net: r2(netRaw), sell_graded_net: r2(netGraded), expected_graded_net: r2(expected), gain_from_grading: r2(expected - netRaw), breakeven_graded_price: r2((netRaw + gf + sh) / (1 - fee)), verdict: expected - netRaw > Math.max(10, raw * 0.1) ? "Worth grading" : expected - netRaw > 0 ? "Marginal: only if you're confident in the grade" : "Not worth grading: sell raw" }; } },
  ebay_title: { args: "year, brand, set?, player, card_number?, parallel?, rookie?, grader?, grade?, serial?, extras?", desc: "80-character eBay title for a sports card", run: (a) => { const g = (k) => String(a[k] || "").trim(); const parts = [g("year"), g("brand"), g("set"), g("player"), g("card_number") ? "#" + g("card_number").replace(/^#/, "") : "", g("parallel"), a.rookie && String(a.rookie) !== "false" ? "RC" : "", g("serial") ? "/" + g("serial").replace(/^\//, "") : "", g("grader") && g("grade") ? g("grader").toUpperCase() + " " + g("grade") : "", g("extras")].filter(Boolean); let t = parts.join(" ").replace(/\s+/g, " "); while (t.length > 80 && parts.length > 4) { parts.pop(); t = parts.join(" "); } if (t.length > 80) t = t.slice(0, 80); return { title: t, length: t.length, tips: "Lead with year, brand and player; keep grader + grade and serial numbers in the title; skip filler words like L@@K or WOW." }; } },
  stats: { args: "numbers", desc: "count, sum, mean, median, mode, min, max, std dev", run: (a) => { let n = a.numbers || a.values || a.text; if (typeof n === "string") n = n.split(/[\s,;]+/); n = (Array.isArray(n) ? n : []).map(Number).filter((x) => Number.isFinite(x)); if (!n.length) throw new Error("Give numbers"); const s = n.slice().sort((p, q) => p - q), sum = n.reduce((p, q) => p + q, 0), mean = sum / n.length; const freq = {}; n.forEach((x) => { freq[x] = (freq[x] || 0) + 1; }); const mode = Object.entries(freq).sort((p, q) => q[1] - p[1])[0]; const r = (x) => Math.round(x * 10000) / 10000; return { count: n.length, sum: r(sum), mean: r(mean), median: r(s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2), mode: mode[1] > 1 ? Number(mode[0]) : null, min: s[0], max: s[s.length - 1], std_dev: r(Math.sqrt(n.reduce((p, x) => p + (x - mean) * (x - mean), 0) / n.length)) }; } },
  case_convert: { args: "text, to (upper|lower|title|sentence|snake|kebab|camel)", desc: "change text case", run: (a) => { const t = String(a.text || ""), to = String(a.to || "title").toLowerCase(); const words = t.toLowerCase().split(/[^a-z0-9]+/i).filter(Boolean); const out = to === "upper" ? t.toUpperCase() : to === "lower" ? t.toLowerCase() : to === "sentence" ? t.toLowerCase().replace(/(^\s*|[.!?]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase()) : to === "snake" ? words.join("_") : to === "kebab" ? words.join("-") : to === "camel" ? words.map((w, i) => i ? w[0].toUpperCase() + w.slice(1) : w).join("") : t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()); return { text: out }; } },
  word_freq: { args: "text, top?", desc: "most common words in a text", run: (a) => { const stop = new Set("the a an and or of to in for on with at by is are was were be it this that as from your you our we i".split(" ")); const f = {}; String(a.text || "").toLowerCase().match(/[a-z0-9']+/g)?.forEach((w) => { if (w.length > 2 && !stop.has(w)) f[w] = (f[w] || 0) + 1; }); return { top: Object.entries(f).sort((p, q) => q[1] - p[1]).slice(0, Math.min(50, num(a.top, 15))).map(([w, c]) => w + " " + c) }; } },
  distance: { args: "from, to", desc: "straight-line miles/km between two places, ZIPs or lat,lon", run: async (a) => { const [p, q] = await Promise.all([where(a.from), where(a.to)]); const R = 6371, rad = (x) => x * Math.PI / 180; const dLat = rad(q.lat - p.lat), dLon = rad(q.lon - p.lon); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(dLon / 2) ** 2; const km = 2 * R * Math.asin(Math.sqrt(h)); return { from: p.name, to: q.name, miles: Math.round(km * 0.621371 * 10) / 10, km: Math.round(km * 10) / 10, note: "Straight line; driving distance is usually 15-30% more." }; } },
  meeting_times: { args: "cities, start_hour?, end_hour?", desc: "hours that work for everyone across time zones", run: async (a) => { let cs = a.cities || a.places; if (typeof cs === "string") cs = cs.split(/[,;]+/); cs = (Array.isArray(cs) ? cs : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 6); if (cs.length < 2) throw new Error("Give at least two cities"); const st = num(a.start_hour, 9), en = num(a.end_hour, 17); const tz = await Promise.all(cs.map(async (c) => { const j = await getJson("https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + enc(c)); const r = j.results && j.results[0]; if (!r) throw new Error("Couldn't find " + c); return { city: r.name, tz: r.timezone }; })); const hourIn = (d, z) => Number(new Intl.DateTimeFormat("en-US", { timeZone: z, hour: "numeric", hourCycle: "h23" }).format(d)); const fmt = (d, z) => new Intl.DateTimeFormat("en-US", { timeZone: z, hour: "numeric", minute: "2-digit", weekday: "short" }).format(d); const base0 = new Date(); base0.setUTCMinutes(0, 0, 0); const slots = []; for (let i = 1; i <= 24; i++) { const d = new Date(base0.getTime() + i * 3600000); if (tz.every((x) => { const h = hourIn(d, x.tz); return h >= st && h < en; })) slots.push(tz.map((x) => x.city + " " + fmt(d, x.tz)).join(" | ")); } return { window: st + ":00-" + en + ":00 local", overlapping_hours: slots.length, slots: slots.slice(0, 10), note: slots.length ? undefined : "No shared hour inside that window; widen start_hour/end_hour." }; } },
  meta_tags: { args: "url", desc: "a page's title, description, social preview tags", run: async (a) => { const u = String(a.url || ""); if (!/^https?:\/\//i.test(u)) throw new Error("Give a full URL"); const r = await fetch(u, { headers: Object.assign({}, UA, { accept: "text/html" }), redirect: "follow" }); const html = (await r.text()).slice(0, 200000); const m = (re) => { const x = html.match(re); return x ? strip(x[1]).slice(0, 300) : undefined; }; const meta = (k) => m(new RegExp("<meta[^>]+(?:name|property)=[\"']" + k + "[\"'][^>]*content=[\"']([^\"']*)", "i")) || m(new RegExp("<meta[^>]+content=[\"']([^\"']*)[\"'][^>]*(?:name|property)=[\"']" + k + "[\"']", "i")); return { url: r.url, status: r.status, title: m(/<title[^>]*>([\s\S]*?)<\/title>/i), description: meta("description"), og_title: meta("og:title"), og_description: meta("og:description"), og_image: meta("og:image"), canonical: m(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)/i), h1: m(/<h1[^>]*>([\s\S]*?)<\/h1>/i) }; } },
  sitemap: { args: "url", desc: "list pages from a site's sitemap.xml", run: async (a) => { let u = String(a.url || a.domain || "").trim(); if (!/^https?:\/\//.test(u)) u = "https://" + u; const s = /sitemap/i.test(u) ? u : new URL(u).origin + "/sitemap.xml"; const r = await fetch(s, { headers: UA }); if (!r.ok) throw new Error("No sitemap at " + s + " (HTTP " + r.status + ")"); const rd = r.body.getReader(); let txt = "", n = 0; while (n < 300000) { const x = await rd.read(); if (x.done) break; n += x.value.length; txt += new TextDecoder().decode(x.value); } try { rd.cancel(); } catch (e) {} const locs = (txt.match(/<loc>([^<]+)<\/loc>/g) || []).map((x) => x.replace(/<\/?loc>/g, "")); return { sitemap: s, is_index: /<sitemapindex/i.test(txt), found: locs.length, urls: locs.slice(0, 60) }; } },
  unit_price: { args: "items [{name, price, qty}]", desc: "compare price per unit, cheapest first", run: (a) => { let it = a.items; if (typeof it === "string") { try { it = JSON.parse(it); } catch (e) { it = []; } } it = (Array.isArray(it) ? it : []).map((x) => ({ name: x.name || "item", price: num(x.price, 0), qty: num(x.qty || x.quantity || x.size, 1) })); return { ranked: it.map((x) => Object.assign(x, { per_unit: Math.round(x.price / (x.qty || 1) * 10000) / 10000 })).sort((p, q) => p.per_unit - q.per_unit) }; } },
  budget_503020: { args: "income", desc: "50/30/20 monthly budget split", run: (a) => { const i = num(a.income, 0); const r2 = (x) => Math.round(x * 100) / 100; return { income: i, needs_50: r2(i * 0.5), wants_30: r2(i * 0.3), savings_debt_20: r2(i * 0.2) }; } },
  countdown: { args: "date", desc: "time left until a date", run: (a) => { const d = new Date(String(a.date || "")); if (isNaN(d)) throw new Error("Give a date like 2026-12-25"); const ms = d - Date.now(); const ab = Math.abs(ms); return { date: d.toISOString().slice(0, 10), past: ms < 0, days: Math.floor(ab / 86400000), hours: Math.floor(ab % 86400000 / 3600000), weeks: Math.round(ab / 604800000 * 10) / 10 }; } },
  lorem: { args: "paragraphs?", desc: "placeholder text", run: (a) => { const p = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat."; return { text: Array.from({ length: Math.min(10, Math.max(1, Math.round(num(a.paragraphs, 2)))) }, () => p).join("\n\n") }; } },
  uuid: { args: "count?", desc: "random UUIDs", run: (a) => ({ uuids: Array.from({ length: Math.min(20, Math.max(1, Math.round(num(a.count, 1)))) }, () => crypto.randomUUID()) }) },
  directions: { args: "from, to, mode? (driving|walking|cycling)", desc: "route between places: miles, travel time, turn-by-turn", run: async (a) => {
    const [p, q] = await Promise.all([where(a.from), where(a.to)]);
    const m = String(a.mode || "");
    const prof = /walk|foot/i.test(m) ? "foot" : /bike|cycl/i.test(m) ? "bike" : "car";
    const j = await getJson("https://routing.openstreetmap.de/routed-" + prof + "/route/v1/driving/" + p.lon + "," + p.lat + ";" + q.lon + "," + q.lat + "?overview=false&steps=true");
    const r = j.routes && j.routes[0]; if (!r) throw new Error("No route found between those places");
    const steps = [];
    (r.legs || []).forEach((l) => (l.steps || []).forEach((s) => { const mv = s.maneuver || {}; const what = mv.type === "depart" ? "Start" : mv.type === "arrive" ? "Arrive" : (mv.modifier ? mv.type + " " + mv.modifier : mv.type); if (s.distance > 40 || mv.type === "arrive") steps.push(what.charAt(0).toUpperCase() + what.slice(1) + (s.name ? " onto " + s.name : "") + " (" + (s.distance / 1609.34).toFixed(1) + " mi)"); }));
    const mins = Math.round(r.duration / 60);
    return { from: p.name, to: q.name, from_coords: [p.lat, p.lon], to_coords: [q.lat, q.lon], mode: prof === "car" ? "driving" : prof === "foot" ? "walking" : "cycling", miles: Math.round(r.distance / 1609.34 * 10) / 10, time: mins >= 60 ? Math.floor(mins / 60) + " h " + (mins % 60) + " min" : mins + " min", steps: steps.slice(0, 25), map_url: "https://www.openstreetmap.org/directions?engine=fossgis_osrm_" + prof + "&route=" + p.lat + "%2C" + p.lon + "%3B" + q.lat + "%2C" + q.lon, note: "Estimate without live traffic." };
  } },
  nearby_places: { args: "what, near, radius_miles?", desc: "find nearby businesses/places (coffee, gas, card shops, pawn shops...) with address, phone, hours", run: async (a) => {
    const p = await where(a.near || a.location || a.place);
    const what = String(a.what || a.query || "").trim().toLowerCase();
    if (!what) throw new Error("Say what to look for, e.g. coffee");
    const R = Math.min(40000, Math.max(500, Math.round(num(a.radius_miles, 5) * 1609)));
    const MAP = { coffee: ["amenity", "cafe"], cafe: ["amenity", "cafe"], restaurant: ["amenity", "restaurant"], food: ["amenity", "restaurant"], "fast food": ["amenity", "fast_food"], bar: ["amenity", "bar"], pub: ["amenity", "pub"], gas: ["amenity", "fuel"], "gas station": ["amenity", "fuel"], fuel: ["amenity", "fuel"], pharmacy: ["amenity", "pharmacy"], hospital: ["amenity", "hospital"], bank: ["amenity", "bank"], atm: ["amenity", "atm"], "post office": ["amenity", "post_office"], parking: ["amenity", "parking"], library: ["amenity", "library"], gym: ["leisure", "fitness_centre"], park: ["leisure", "park"], hotel: ["tourism", "hotel"], motel: ["tourism", "motel"], grocery: ["shop", "supermarket"], supermarket: ["shop", "supermarket"], hardware: ["shop", "hardware"], "card shop": ["shop", "games"], "game store": ["shop", "games"], "hobby shop": ["shop", "model"], toys: ["shop", "toys"], pawn: ["shop", "pawnbroker"], "pawn shop": ["shop", "pawnbroker"], thrift: ["shop", "second_hand"], "thrift store": ["shop", "second_hand"], "auto parts": ["shop", "car_parts"], mechanic: ["shop", "car_repair"], "car wash": ["amenity", "car_wash"], "ev charging": ["amenity", "charging_station"], school: ["amenity", "school"], church: ["amenity", "place_of_worship"], "shipping": ["shop", "copyshop"], ups: ["amenity", "post_office"] };
    const tag = MAP[what] || MAP[what.replace(/s$/, "")];
    const safe = what.replace(/[^a-z0-9 &'-]/g, "").replace(/s$/, "");
    const around = "(around:" + R + "," + p.lat + "," + p.lon + ")";
    const qy = "[out:json][timeout:20];(" + (tag ? "nwr" + around + "[\"" + tag[0] + "\"=\"" + tag[1] + "\"];" : "") + "nwr" + around + "[\"name\"~\"" + safe + "\",i];);out center 40;";
    let r = null;
    for (const host of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]) {
      try { r = await fetch(host, { method: "POST", headers: Object.assign({}, UA, { "content-type": "application/x-www-form-urlencoded" }), body: "data=" + enc(qy) }); if (r.ok) break; } catch (e) { r = null; }
    }
    if (!r || !r.ok) throw new Error("Places search is busy right now; use web_search instead");
    const j = await r.json();
    const rad = (x) => x * Math.PI / 180;
    const items = (j.elements || []).filter((e) => e.tags && e.tags.name).map((e) => {
      const lat = e.lat != null ? e.lat : (e.center && e.center.lat), lon = e.lon != null ? e.lon : (e.center && e.center.lon);
      const dLat = rad(lat - p.lat), dLon = rad(lon - p.lon); const hh = Math.sin(dLat / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
      const t = e.tags;
      return { name: t.name, type: t.shop || t.amenity || t.leisure || t.tourism || "", address: [t["addr:housenumber"], t["addr:street"], t["addr:city"]].filter(Boolean).join(" ") || null, phone: t.phone || t["contact:phone"] || null, website: t.website || t["contact:website"] || null, hours: t.opening_hours || null, miles: Math.round(3958.8 * 2 * Math.asin(Math.sqrt(hh)) * 10) / 10, lat, lon };
    });
    const seen = new Set();
    const uniq = items.filter((x) => { const k = x.name + "|" + Math.round(x.miles * 10); if (seen.has(k)) return false; seen.add(k); return true; }).sort((x, y) => x.miles - y.miles).slice(0, 12);
    return { near: p.name, center: [p.lat, p.lon], looking_for: what, results: uniq, note: uniq.length ? "From OpenStreetMap; hours and listings can be out of date. To show these on a map, write a map block with their lat/lon." : "Nothing found in OpenStreetMap nearby; try web_search for a broader search." };
  } },
  synonyms: { args: "word", desc: "synonyms and related words", run: async (a) => { const w = String(a.word || a.text || "").trim(); const [syn, rel] = await Promise.all([getJson("https://api.datamuse.com/words?max=20&rel_syn=" + enc(w)), getJson("https://api.datamuse.com/words?max=15&ml=" + enc(w))]); return { word: w, synonyms: syn.map((x) => x.word), related: rel.map((x) => x.word).filter((x) => !syn.some((s) => s.word === x)) }; } },
  rhymes: { args: "word", desc: "words that rhyme (perfect and near)", run: async (a) => { const w = String(a.word || a.text || "").trim(); const [pr, nr] = await Promise.all([getJson("https://api.datamuse.com/words?max=30&rel_rhy=" + enc(w)), getJson("https://api.datamuse.com/words?max=15&rel_nry=" + enc(w))]); return { word: w, rhymes: pr.map((x) => x.word), near_rhymes: nr.map((x) => x.word) }; } },
  remote_jobs: { args: "search, limit?", desc: "remote job listings with company, pay and link", run: async (a) => { const j = await getJson("https://remotive.com/api/remote-jobs?limit=" + Math.min(15, Math.max(1, Math.round(num(a.limit, 8)))) + "&search=" + enc(a.search || a.query || "")); return { jobs: (j.jobs || []).slice(0, 15).map((x) => ({ title: x.title, company: x.company_name, type: x.job_type, location: x.candidate_required_location, salary: x.salary || null, posted: String(x.publication_date || "").slice(0, 10), url: x.url })) }; } },
  app_store_search: { args: "term, type? (app|podcast|music|movie|book)", desc: "search Apple's catalog: apps, podcasts, songs, movies, books with price and rating", run: async (a) => { const ty = String(a.type || "app").toLowerCase(); const media = { app: "software", apps: "software", podcast: "podcast", podcasts: "podcast", music: "music", song: "music", movie: "movie", book: "ebook", audiobook: "audiobook" }[ty] || "software"; const j = await getJson("https://itunes.apple.com/search?limit=8&country=US&media=" + media + "&term=" + enc(a.term || a.query || "")); return { results: (j.results || []).map((x) => ({ name: x.trackName || x.collectionName, by: x.artistName || x.sellerName, price: x.formattedPrice || (x.trackPrice != null ? "$" + x.trackPrice : null), rating: x.averageUserRating ? Math.round(x.averageUserRating * 10) / 10 : null, ratings: x.userRatingCount || null, genre: x.primaryGenreName, released: String(x.releaseDate || "").slice(0, 10), url: x.trackViewUrl || x.collectionViewUrl })) }; } },
  nutrition: { args: "food", desc: "nutrition facts per 100g for packaged foods", run: async (a) => { const j = await getJson("https://world.openfoodfacts.org/cgi/search.pl?json=1&page_size=6&fields=product_name,brands,nutriments,serving_size&search_terms=" + enc(a.food || a.query || "")); return { results: (j.products || []).filter((p) => p.product_name).slice(0, 5).map((p) => { const n = p.nutriments || {}; return { product: p.product_name, brand: p.brands || null, serving: p.serving_size || null, per_100g: { calories: n["energy-kcal_100g"], protein_g: n.proteins_100g, carbs_g: n.carbohydrates_100g, sugar_g: n.sugars_100g, fat_g: n.fat_100g, fiber_g: n.fiber_100g, sodium_mg: n.sodium_100g != null ? Math.round(n.sodium_100g * 1000) : null } }; }), source: "Open Food Facts" }; } },
  space_photo: { args: "date? (YYYY-MM-DD)", desc: "NASA astronomy picture of the day", run: async (a) => { const j = await getJson("https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY" + (a.date ? "&date=" + enc(a.date) : "")); return { title: j.title, date: j.date, explanation: clip(j.explanation || "", 900), image: j.url, hd: j.hdurl || null, credit: j.copyright || "NASA" }; } },
  reddit_search: { args: "query, subreddit?, sort? (relevance|new|top)", desc: "Reddit posts and discussion on a topic", run: async (a) => { const sub = String(a.subreddit || "").replace(/^r\//, "").replace(/[^A-Za-z0-9_]/g, ""); const url = "https://www.reddit.com/" + (sub ? "r/" + sub + "/" : "") + "search.json?limit=10&restrict_sr=" + (sub ? "1" : "0") + "&sort=" + (["new", "top", "relevance"].includes(a.sort) ? a.sort : "relevance") + "&q=" + enc(a.query || a.q || ""); let j; try { j = await getJson(url); } catch (e) { throw new Error("Reddit isn't answering right now (" + e.message + "). Use web_search with site:reddit.com instead."); } return { posts: ((j.data && j.data.children) || []).map((c) => c.data).map((p) => ({ title: p.title, subreddit: "r/" + p.subreddit, score: p.score, comments: p.num_comments, posted: new Date(p.created_utc * 1000).toISOString().slice(0, 10), text: clip(p.selftext || "", 300), url: "https://www.reddit.com" + p.permalink })) }; } },
  ebay_fees: { args: "sale_price, shipping_charged?, fee_rate_pct? (default 13.25), item_cost?, shipping_cost?", desc: "eBay final value fee, payout and profit for a sale", run: (a) => { const price = num(a.sale_price != null ? a.sale_price : a.price, 0), ship = num(a.shipping_charged, 0), rate = num(a.fee_rate_pct, 13.25) / 100; const total = price + ship; const perOrder = total > 10 ? 0.4 : 0.3; const fvf = Math.round((total * rate + perOrder) * 100) / 100; const payout = Math.round((total - fvf) * 100) / 100; const cost = num(a.item_cost, 0), sc = num(a.shipping_cost, 0); const out = { buyer_pays: Math.round(total * 100) / 100, final_value_fee: fvf, payout }; if (a.item_cost != null || a.shipping_cost != null) { out.profit = Math.round((payout - cost - sc) * 100) / 100; out.margin_pct = total ? Math.round(out.profit / total * 1000) / 10 : 0; } out.assumptions = "Fee = " + (rate * 100).toFixed(2) + "% of item + shipping, plus $" + perOrder.toFixed(2) + " per order. eBay's rates vary by category, price tier and seller level, so check its current fee page for exact numbers."; return out; } },
  jwt_decode: { args: "token", desc: "decode a JWT's header and payload (does not verify the signature)", run: (a) => { const t = String(a.token || a.jwt || a.text || "").trim().replace(/^Bearer\s+/i, ""); const p = t.split("."); if (p.length < 2) throw new Error("That doesn't look like a JWT"); const dec = (s) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return JSON.parse(decodeURIComponent(escape(atob(s)))); }; const h = dec(p[0]), pl = dec(p[1]); const out = { header: h, payload: pl, signature_present: !!p[2], note: "Decoded only. The signature is NOT verified." }; if (pl.iat) out.issued = new Date(pl.iat * 1000).toISOString(); if (pl.exp) { out.expires = new Date(pl.exp * 1000).toISOString(); out.expired = pl.exp * 1000 < Date.now(); } return out; } },
  diff_text: { args: "a, b", desc: "line diff between two texts (a = before, b = after)", run: (a) => { const A = String(a.a != null ? a.a : (a.before != null ? a.before : (a.old || ""))).split("\n"), B = String(a.b != null ? a.b : (a.after != null ? a.after : (a.new || ""))).split("\n"); if (A.length > 400 || B.length > 400) throw new Error("Each text can be at most 400 lines"); const n = A.length, m = B.length, L = []; for (let i = 0; i <= n; i++) L.push(new Array(m + 1).fill(0)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); const d = []; let i = 0, j = 0, add = 0, del = 0; while (i < n && j < m) { if (A[i] === B[j]) { i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { d.push("- " + A[i++]); del++; } else { d.push("+ " + B[j++]); add++; } } while (i < n) { d.push("- " + A[i++]); del++; } while (j < m) { d.push("+ " + B[j++]); add++; } return { added: add, removed: del, identical: add + del === 0, diff: d.slice(0, 200) }; } },
  timestamp: { args: "value (unix seconds/ms or a date; empty = now)", desc: "convert between unix time and readable dates", run: (a) => { const v = a.value != null ? a.value : (a.time || a.date || ""); let ms; if (v === "" || v == null) ms = Date.now(); else if (/^-?\d+(\.\d+)?$/.test(String(v).trim())) { const x = Number(v); ms = Math.abs(x) >= 1e11 ? x : x * 1000; } else ms = Date.parse(String(v)); if (!Number.isFinite(ms)) throw new Error("Couldn't read that as a time"); const d = new Date(ms); return { unix_seconds: Math.floor(ms / 1000), unix_ms: ms, iso_utc: d.toISOString(), pacific: d.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }) }; } },
  semver_compare: { args: "a, b", desc: "compare two semantic versions (1.2.3 vs 1.10.0-beta.1)", run: (a) => { const P = (s) => { const m = String(s || "").trim().replace(/^v/i, "").match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?/); if (!m) throw new Error("Not a version: " + s); return { n: [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)], pre: m[4] || "" }; }; const x = P(a.a || a.v1), y = P(a.b || a.v2); let c = 0; for (let i = 0; i < 3 && !c; i++) c = Math.sign(x.n[i] - y.n[i]); if (!c && x.pre !== y.pre) c = !x.pre ? 1 : !y.pre ? -1 : (x.pre < y.pre ? -1 : 1); return { a: a.a || a.v1, b: a.b || a.v2, result: c > 0 ? "a is newer" : c < 0 ? "b is newer" : "equal" }; } },
  http_status: { args: "code", desc: "what an HTTP status code means", run: (a) => { const T = { 200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 301: "Moved Permanently", 302: "Found (temporary redirect)", 304: "Not Modified", 307: "Temporary Redirect", 308: "Permanent Redirect", 400: "Bad Request: the request is malformed or has invalid arguments", 401: "Unauthorized: missing or invalid credentials", 403: "Forbidden: authenticated but not allowed", 404: "Not Found", 405: "Method Not Allowed", 408: "Request Timeout", 409: "Conflict", 410: "Gone", 413: "Payload Too Large", 415: "Unsupported Media Type", 418: "I'm a teapot", 422: "Unprocessable Content: the data failed validation", 429: "Too Many Requests: rate limited, retry later", 500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout" }; const c = String(a.code || a.status || "").trim(); return { code: c, meaning: T[c] || (/^1/.test(c) ? "Informational" : /^2/.test(c) ? "Success" : /^3/.test(c) ? "Redirect" : /^4/.test(c) ? "Client error" : /^5/.test(c) ? "Server error" : "Unknown code") }; } },
  number_base: { args: "value, from (default 10), to (optional)", desc: "convert a whole number between bases 2-36", run: (a) => { const from = num(a.from || a.from_base, 10), s = String(a.value != null ? a.value : (a.number || "")).trim().replace(/^0x/i, "").replace(/^0b/i, ""); const n = parseInt(s, from); if (!Number.isFinite(n) || !Number.isSafeInteger(n)) throw new Error("Not a valid whole number in base " + from); const to = a.to || a.to_base; if (to) return { value: n.toString(num(to, 10)), base: num(to, 10) }; return { decimal: n.toString(10), binary: n.toString(2), octal: n.toString(8), hex: n.toString(16) }; } },
  url_parse: { args: "url", desc: "split a URL into host, path, query parameters and hash", run: (a) => { const u = new URL(String(a.url || a.text || "").trim()); return { protocol: u.protocol, host: u.host, hostname: u.hostname, port: u.port || undefined, path: u.pathname, query: Object.fromEntries(u.searchParams), hash: u.hash || undefined }; } },
  stackoverflow: { args: "query", desc: "search Stack Overflow questions (title, score, link)", run: async (a) => { const j = await getJson("https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&pagesize=5&site=stackoverflow&q=" + enc(String(a.query || a.q || a.text || ""))); const un = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">"); return { results: (j.items || []).map((q) => ({ title: un(q.title), score: q.score, answered: !!q.is_answered, answers: q.answer_count, tags: q.tags, link: q.link })) }; } },
  mdn_search: { args: "query", desc: "search MDN web docs (JavaScript, HTML, CSS, web APIs)", run: async (a) => { const j = await getJson("https://developer.mozilla.org/api/v1/search?locale=en-US&q=" + enc(String(a.query || a.q || a.text || ""))); return { results: (j.documents || []).slice(0, 5).map((d) => ({ title: d.title, summary: clip(String(d.summary || ""), 220), url: "https://developer.mozilla.org" + d.mdn_url })) }; } },
  crates_package: { args: "name", desc: "Rust crate info from crates.io", run: async (a) => { const j = await getJson("https://crates.io/api/v1/crates/" + enc(String(a.name || "").trim())); const c = j.crate || {}; return { name: c.name, latest: c.max_stable_version || c.max_version, description: c.description, downloads: c.downloads, repository: c.repository, updated: c.updated_at }; } },
  go_package: { args: "name (module path, e.g. github.com/gin-gonic/gin)", desc: "latest version of a Go module", run: async (a) => { const n = String(a.name || a.module || "").trim(); const j = await getJson("https://proxy.golang.org/" + n.replace(/[A-Z]/g, (c) => "!" + c.toLowerCase()) + "/@latest"); return { module: n, latest: j.Version, time: j.Time, docs: "https://pkg.go.dev/" + n }; } },
  maven_package: { args: "name (artifact or group:artifact)", desc: "search Maven Central for Java/Kotlin libraries", run: async (a) => { const j = await getJson("https://search.maven.org/solrsearch/select?rows=5&wt=json&q=" + enc(String(a.name || a.query || "").trim())); return { results: ((j.response && j.response.docs) || []).map((d) => ({ id: d.id, latest: d.latestVersion, group: d.g, artifact: d.a })) }; } },
  cron_explain: { args: "expression (5 fields: min hour day month weekday)", desc: "explain a cron expression and list its next 5 run times (UTC)", run: (a) => { const ex = String(a.expression || a.cron || a.text || "").trim().replace(/\s+/g, " "); const f = ex.split(" "); if (f.length !== 5) throw new Error("A cron expression has 5 fields: minute hour day-of-month month day-of-week"); const R = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]], N = ["minute", "hour", "day of month", "month", "day of week"]; const parse = (s, lo, hi, dow) => { const set = new Set(); for (const part of s.split(",")) { const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/); if (!m) throw new Error("Can't read cron field: " + s); let a0 = lo, b0 = hi; if (m[1] !== "*") { const r = m[1].split("-"); a0 = Number(r[0]); b0 = r.length > 1 ? Number(r[1]) : (m[2] ? hi : a0); } const step = m[2] ? Number(m[2]) : 1; if (!step || a0 < lo || b0 > (dow ? 7 : hi)) throw new Error("Value out of range in cron field: " + s); for (let v = a0; v <= b0; v += step) set.add(dow && v === 7 ? 0 : v); } return set; }; const sets = f.map((s, i) => parse(s, R[i][0], R[i][1], i === 4)); const fields = {}; f.forEach((s, i) => { fields[N[i]] = s === "*" ? "every " + N[i] : s; }); const domAny = f[2] === "*", dowAny = f[4] === "*"; const runs = []; const t = new Date(); t.setUTCSeconds(0, 0); t.setUTCMinutes(t.getUTCMinutes() + 1); for (let k = 0; k < 527040 && runs.length < 5; k++, t.setUTCMinutes(t.getUTCMinutes() + 1)) { if (!sets[0].has(t.getUTCMinutes()) || !sets[1].has(t.getUTCHours()) || !sets[3].has(t.getUTCMonth() + 1)) continue; const dm = sets[2].has(t.getUTCDate()), dw = sets[4].has(t.getUTCDay()); const ok = domAny && dowAny ? true : domAny ? dw : dowAny ? dm : (dm || dw); if (ok) runs.push(t.toISOString()); } return { expression: ex, fields, next_runs_utc: runs }; } },
  npm_search: { args: "query", desc: "search npm for JavaScript packages", run: async (a) => { const j = await getJson("https://registry.npmjs.org/-/v1/search?size=5&text=" + enc(String(a.query || a.q || a.text || ""))); return { results: (j.objects || []).map((o) => ({ name: o.package.name, version: o.package.version, description: clip(String(o.package.description || ""), 160), npm: "https://www.npmjs.com/package/" + o.package.name })) }; } },
  docker_image: { args: "name (e.g. nginx or user/repo)", desc: "Docker Hub image info (pulls, description, last update)", run: async (a) => { const n = String(a.name || a.image || "").trim().split(":")[0]; const ns = n.indexOf("/") >= 0 ? n : "library/" + n; const j = await getJson("https://hub.docker.com/v2/repositories/" + ns + "/"); return { name: j.namespace + "/" + j.name, description: clip(String(j.description || ""), 240), pulls: j.pull_count, stars: j.star_count, last_updated: j.last_updated }; } },
  osv_check: { args: "name, version (optional), ecosystem (npm, PyPI, crates.io, Go, Maven; default npm)", desc: "known vulnerabilities for a package version (OSV database)", run: async (a) => { const E = { npm: "npm", pypi: "PyPI", pip: "PyPI", python: "PyPI", crates: "crates.io", "crates.io": "crates.io", cargo: "crates.io", rust: "crates.io", go: "Go", golang: "Go", maven: "Maven", java: "Maven" }; const eco = E[String(a.ecosystem || "npm").toLowerCase()] || String(a.ecosystem); const body = { package: { name: String(a.name || a.package || "").trim(), ecosystem: eco } }; if (a.version) body.version = String(a.version).replace(/^v/i, ""); const r = await fetch("https://api.osv.dev/v1/query", { method: "POST", headers: Object.assign({}, UA, { "content-type": "application/json" }), body: JSON.stringify(body) }); if (!r.ok) throw new Error("HTTP " + r.status + " from api.osv.dev"); const j = await r.json(); const v = j.vulns || []; return { package: body.package.name, ecosystem: eco, version: body.version || "any", vulnerabilities: v.length, top: v.slice(0, 8).map((x) => ({ id: x.id, summary: clip(String(x.summary || ""), 140), aliases: (x.aliases || []).slice(0, 3) })), note: v.length ? "Check each advisory for the fixed version." : "No known vulnerabilities in OSV for this input." }; } },
  cve_lookup: { args: "id (e.g. CVE-2024-3094)", desc: "details and severity for a CVE (NVD)", run: async (a) => { const id = String(a.id || a.cve || "").trim().toUpperCase(); const j = await getJson("https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=" + enc(id)); const c = j.vulnerabilities && j.vulnerabilities[0] && j.vulnerabilities[0].cve; if (!c) throw new Error("No CVE found for " + id); const d = (c.descriptions || []).find((x) => x.lang === "en") || {}; const m = c.metrics || {}; const cv = ((m.cvssMetricV31 || m.cvssMetricV40 || m.cvssMetricV30 || [])[0] || {}).cvssData || {}; return { id: c.id, published: c.published, description: clip(String(d.value || ""), 700), score: cv.baseScore, severity: cv.baseSeverity }; } },
  github_readme: { args: "repo (owner/name or URL)", desc: "a GitHub repository's README text", run: async (a) => { const m = String(a.repo || a.url || a.name || "").match(/(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[\/#?].*)?$/); if (!m) throw new Error("Give the repo as owner/name"); const r = await fetch("https://api.github.com/repos/" + m[1] + "/" + m[2] + "/readme", { headers: Object.assign({}, UA, { accept: "application/vnd.github.raw+json" }) }); if (!r.ok) throw new Error("HTTP " + r.status + " from api.github.com"); return { repo: m[1] + "/" + m[2], readme: clip(await r.text(), 6000) }; } },
  github_file: { args: "repo, path, ref (optional branch/tag)", desc: "read one file from a public GitHub repo", run: async (a) => { const m = String(a.repo || a.name || "").match(/(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?$/); if (!m || !a.path) throw new Error("Give repo (owner/name) and path"); const r = await fetch("https://api.github.com/repos/" + m[1] + "/" + m[2] + "/contents/" + String(a.path).replace(/^\/+/, "").split("/").map(enc).join("/") + (a.ref ? "?ref=" + enc(String(a.ref)) : ""), { headers: Object.assign({}, UA, { accept: "application/vnd.github.raw+json" }) }); if (!r.ok) throw new Error("HTTP " + r.status + " from api.github.com (check the path, or the repo may be private)"); const t = await r.text(); return { repo: m[1] + "/" + m[2], path: a.path, chars: t.length, content: clip(t, 8000), truncated: t.length > 8000 }; } },
  cf_docs: { args: "product (workers, d1, r2, kv, queues, durable-objects, workflows, workers-ai, agents, vectorize, hyperdrive, pages...), query; or page (a docs path like workers/runtime-apis/fetch)", desc: "search the official Cloudflare docs and return the best matching sections", run: async (a) => { const fetchTxt = async (u) => { const r = await fetch(u, { headers: Object.assign({}, UA, { accept: "text/markdown, text/plain, */*" }), redirect: "follow" }); if (!r.ok) throw new Error("HTTP " + r.status + " from developers.cloudflare.com"); return r.text(); }; if (a.page) { const pg = String(a.page).replace(/^https?:\/\/developers\.cloudflare\.com\//, "").replace(/^\/+|\/+$/g, "").replace(/\/index\.md$/, ""); const t = await fetchTxt("https://developers.cloudflare.com/" + pg + "/index.md"); return { page: pg, chars: t.length, content: clip(t, 8000), truncated: t.length > 8000 }; } const q = String(a.query || a.q || a.text || "").toLowerCase(); const terms = q.split(/[^a-z0-9_.-]+/).filter((w) => w.length > 2); if (!terms.length) throw new Error("Give a query"); const AL = { "durable objects": "durable-objects", "durable_objects": "durable-objects", do: "durable-objects", "workers ai": "workers-ai", ai: "workers-ai", "browser rendering": "browser-rendering", browser: "browser-rendering", worker: "workers", "workers kv": "kv", "pages": "pages", "r2 storage": "r2", queue: "queues", workflow: "workflows", agent: "agents", wrangler: "workers/wrangler" }; let prod = String(a.product || "workers").trim().toLowerCase(); prod = (AL[prod] || prod).replace(/^\/+|\/+$/g, ""); let txt; try { txt = await fetchTxt("https://developers.cloudflare.com/" + prod + "/llms-full.txt"); } catch (e) { if (prod === "browser-rendering") { prod = "browser-run"; txt = await fetchTxt("https://developers.cloudflare.com/browser-run/llms-full.txt"); } else throw e; } const secs = txt.split(/\n(?=#{1,3} )/); const scored = []; for (const s of secs) { const low = s.toLowerCase(); const head = low.slice(0, low.indexOf("\n") < 0 ? 80 : low.indexOf("\n")); let sc = 0; for (const w of terms) { let i = -1, n = 0; while ((i = low.indexOf(w, i + 1)) >= 0 && n < 8) n++; sc += n; if (head.indexOf(w) >= 0) sc += 6; } if (sc > 0) scored.push({ sc, s }); } scored.sort((x, y) => y.sc - x.sc); return { product: prod, source: "https://developers.cloudflare.com/" + prod + "/llms-full.txt", matches: scored.slice(0, 3).map((x) => clip(x.s.trim(), 1800)), note: scored.length ? undefined : "No section matched. Try other words, or pass page to read a specific docs page." }; } },
  wrangler_config: { args: "name, main (default src/index.js), d1, kv, r2, queues (comma lists), ai (true), cron, nodejs_compat (true), vars (object)", desc: "generate a wrangler.jsonc for a Worker with the bindings you list (fill in the real IDs)", run: (a) => { const list = (v) => (Array.isArray(v) ? v : String(v || "").split(",")).map((x) => String(x).trim()).filter(Boolean); const up = (s) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, ""); const name = String(a.name || "my-worker").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"); const c = { name, main: String(a.main || "src/index.js"), compatibility_date: new Date().toISOString().slice(0, 10) }; if (String(a.nodejs_compat) === "true" || a.nodejs_compat === true) c.compatibility_flags = ["nodejs_compat"]; const d1 = list(a.d1), kv = list(a.kv), r2 = list(a.r2), q = list(a.queues); if (d1.length) c.d1_databases = d1.map((n) => ({ binding: up(n) === "DB" ? "DB" : up(n), database_name: n, database_id: "<database-id>" })); if (kv.length) c.kv_namespaces = kv.map((n) => ({ binding: up(n), id: "<namespace-id>" })); if (r2.length) c.r2_buckets = r2.map((n) => ({ binding: up(n), bucket_name: n })); if (q.length) c.queues = { producers: q.map((n) => ({ binding: up(n), queue: n })), consumers: q.map((n) => ({ queue: n })) }; if (String(a.ai) === "true" || a.ai === true) c.ai = { binding: "AI" }; const cr = list(a.cron); if (cr.length) c.triggers = { crons: cr }; if (a.vars && typeof a.vars === "object") c.vars = a.vars; c.observability = { enabled: true }; return { file: "wrangler.jsonc", config: c, text: JSON.stringify(c, null, 2), next: ["Replace the <...> placeholders with real IDs (wrangler d1 create / kv namespace create), or have Novion look them up through the Cloudflare connector.", "Deploy with: npx wrangler deploy"] }; } },
};

TOOLBOX.stock_quote = { args: "symbol", desc: "live stock/ETF price and day change", run: async (a) => {
  const s = String(a.symbol || a.ticker || a.query || a.text || "").toUpperCase().replace(/[^A-Z0-9.^=-]/g, "");
  if (!s) throw new Error("Give a ticker symbol, e.g. AAPL");
  const j = await getJson("https://query1.finance.yahoo.com/v8/finance/chart/" + enc(s) + "?range=5d&interval=1d");
  const r = j.chart && j.chart.result && j.chart.result[0];
  if (!r) throw new Error("No quote for " + s);
  const m = r.meta, p = m.regularMarketPrice, pc = m.chartPreviousClose || m.previousClose;
  return { symbol: s, name: m.longName || m.shortName, price: p, currency: m.currency, prev_close: pc, change: pc ? Math.round((p - pc) * 100) / 100 : null, change_pct: pc ? Math.round((p - pc) / pc * 10000) / 100 : null, day_high: m.regularMarketDayHigh, day_low: m.regularMarketDayLow, exchange: m.fullExchangeName, as_of: new Date((m.regularMarketTime || 0) * 1000).toISOString() };
} };
async function where(s) {
  const t = String(s || "").trim();
  const ll = t.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (ll) return { lat: Number(ll[1]), lon: Number(ll[2]), name: t };
  if (/^\d{5}$/.test(t)) { const j = await getJson("https://api.zippopotam.us/us/" + t); const p = j.places && j.places[0]; if (!p) throw new Error("Unknown ZIP " + t); return { lat: Number(p.latitude), lon: Number(p.longitude), name: p["place name"] + ", " + p["state abbreviation"] + " " + t }; }
  return place({ place: t });
}
async function place(a) {
  const q = String(a.place || a.location || a.city || a.query || a.text || "").trim();
  if (!q) throw new Error("Give a place name");
  const j = await getJson("https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + enc(q.split(",")[0]));
  const r = j.results && j.results[0];
  if (!r) throw new Error("Couldn't find " + q);
  return { lat: r.latitude, lon: r.longitude, name: r.name + (r.admin1 ? ", " + r.admin1 : "") + (r.country_code ? ", " + r.country_code : "") };
}
function cashLink(a) {
  const tag = String(a.cashtag || a.tag || a.to || "").trim().replace(/^\$/, "");
  if (!/^[A-Za-z][A-Za-z0-9_]{0,19}$/.test(tag)) throw new Error("Give a valid $cashtag (letters/numbers, starts with a letter)");
  const amt = a.amount == null || a.amount === "" ? null : num(String(a.amount).replace(/[$,]/g, ""), NaN);
  if (amt !== null && !(amt > 0 && amt <= 10000)) throw new Error("Amount must be between 0.01 and 10,000");
  const link = "https://cash.app/$" + tag + (amt ? "/" + amt.toFixed(2) : "");
  return { link, cashtag: "$" + tag, amount: amt ? amt.toFixed(2) : undefined, note: a.note || undefined, qr_image: "https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=" + enc(link), how: "Open the link (or scan the QR) and Cash App opens with the payment filled in. Add the note there, then confirm. Novion can't send money itself, so nothing is paid until you confirm in Cash App." };
}

Object.assign(TOOLBOX, DEVKIT); // coding tools (devkit.js)
Object.assign(TOOLBOX, CODEPLUS); // v15: compile checks, test runner, docs and package lookups, format converters (codeplus.js)
Object.assign(TOOLBOX, PROJECT_TOOLS); Object.assign(TOOLBOX, DEV18_TOOLS); for (const k18 of Object.keys(DEV18_TOOLS)) TOOLBOX[k18].raw = true; for (const k16 of Object.keys(PROJECT_TOOLS)) TOOLBOX[k16].raw = true; for (const k15 of Object.keys(CODEPLUS)) TOOLBOX[k15].raw = true; // these take code and JSON as given: no argument rewriting

export const TOOLBOX_DEF = {
  name: "toolbox",
  group: "toolbox",
  description: "Free quick tools: call {tool, args}. Tools: " + Object.keys(TOOLBOX).join(", ") + ". Args use the obvious names, e.g. calculate {expression}, convert_units {value, from, to}, weather {location}, currency {amount, from, to}, stock_quote {symbol}, crypto_price {coins}, directions {from, to}, nearby_places {what, near}, ebay_fees {sale_price, shipping_charged, item_cost, shipping_cost}, news {topic}, define_word {word}, check_code {language, code}, run_tests {language, code, tests}, devdocs_search {doc, query}, diff_test {language, original, refactored, call_original, call_refactored, gen}. If an arg is wrong, the error lists the exact args: fix them and call again.",
  parameters: { type: "object", properties: { tool: { type: "string", enum: Object.keys(TOOLBOX) }, args: { type: "object", description: "Arguments for that tool" } }, required: ["tool"] },
};

export async function runToolbox(a) {
  let name = String(a.tool || a.name || "").trim();
  let t = TOOLBOX[name];
  if (!t && name) {
    const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
    const ALIAS = { route: "directions", drive: "directions", drivingtime: "directions", places: "nearby_places", nearby: "nearby_places", findplaces: "nearby_places", placesnearby: "nearby_places", synonym: "synonyms", thesaurus: "synonyms", rhyme: "rhymes", jobs: "remote_jobs", jobsearch: "remote_jobs", appsearch: "app_store_search", appstore: "app_store_search", podcasts: "app_store_search", reddit: "reddit_search", ebayfees: "ebay_fees", ebayfee: "ebay_fees", apod: "space_photo", nasa: "space_photo", weatherforecast: "weather", forecast: "weather", stockprice: "stock_quote", stock: "stock_quote", quote: "stock_quote", stockchart: "stock_history", math: "calculate", calculator: "calculate", calc: "calculate", convert: "convert_units", unitconvert: "convert_units", unitconversion: "convert_units", currencyconvert: "currency", exchangerate: "currency", forex: "currency", crypto: "crypto_price", cryptoprice: "crypto_price", bitcoin: "crypto_price", scores: "sports_scores", sports: "sports_scores", define: "define_word", dictionary: "define_word", qr: "qr_code", qrcode: "qr_code", whois: "domain_whois", shorten: "short_url", shortener: "short_url", timezone: "time_in", time: "time_in", localtime: "time_in", wiki: "wikipedia", ebayfees: "profit_margin", profit: "profit_margin", grading: "card_grading_roi", utilization: "credit_utilization", payoff: "debt_payoff", tax: "sales_tax", tip: "split_bill", vin: "vin_decode", zip: "zip_lookup", recipe: "recipe_search", book: "book_search", cashapp: "cashapp_link" };
    const n = norm(name);
    const k = ALIAS[n] || Object.keys(TOOLBOX).find((x) => norm(x) === n) || Object.keys(TOOLBOX).find((x) => n.length > 3 && (norm(x).includes(n) || n.includes(norm(x))));
    if (k) { name = k; t = TOOLBOX[k]; }
  }
  if (!t) throw new Error("No toolbox tool '" + name + "'. Tools: " + Object.keys(TOOLBOX).join(", "));
  let args = a.args;
  if (typeof args === "string") {
    const s = args.trim();
    try { args = JSON.parse(s); }
    catch {
      // Loose objects like {expression: 15% of 3840} or {symbol: NVDA, range: 1mo}
      const loose = {};
      if (/^\{[\s\S]*\}$/.test(s)) { const re = /([A-Za-z_]\w*)\s*[:=]\s*("([^"]*)"|'([^']*)'|[^,}]+)/g; let m; while ((m = re.exec(s))) loose[m[1]] = (m[3] != null ? m[3] : m[4] != null ? m[4] : m[2]).trim(); }
      args = Object.keys(loose).length ? loose : { text: s, query: s, expression: s, symbol: s };
    }
  }
  args = Object.assign({}, a, args || {}); delete args.tool; delete args.args;
  for (const [k, val] of Object.entries(t.raw ? {} : args)) { if (typeof val === "string" && /^\s*\{[^{}]*\}\s*$/.test(val) && !/^\s*\{\s*"/.test(val)) { const lo = {}; const re = /([A-Za-z_]\w*)\s*[:=]\s*("([^"]*)"|'([^']*)'|[^,}]+)/g; let mm; while ((mm = re.exec(val))) lo[mm[1]] = (mm[3] != null ? mm[3] : mm[4] != null ? mm[4] : mm[2]).trim(); if (Object.keys(lo).length) { delete args[k]; Object.assign(args, lo); continue; } }
    if (typeof val === "string" && /^\s*[\[{]/.test(val)) { try { const p = JSON.parse(val); if (p && typeof p === "object" && !Array.isArray(p) && k !== "text") { delete args[k]; Object.assign(args, p); } else args[k] = p; } catch (e) { const lo = {}; const re2 = /"([A-Za-z_]\w*)"\s*:\s*"([^"]*)"/g; let m2; while ((m2 = re2.exec(val))) lo[m2[1]] = m2[2]; if (Object.keys(lo).length) { delete args[k]; Object.assign(args, lo); } } } }
  if (!args.from) args.from = args.origin || args.start || args.source || args.from_place || args.start_location;
  if (!args.to) args.to = args.destination || args.dest || args.end || args.to_place || args.end_location;
  const loc = args.location || args.place || args.city || args.query || args.address || args.zip;
  if (loc) { if (!args.location) args.location = loc; if (!args.place) args.place = loc; if (!args.city) args.city = loc; }
  let out;
  try { out = await t.run(args); }
  catch (e) { throw new Error(String(e && e.message || e) + " (" + name + " takes: " + t.args + ")"); }
  const ui = name === "qr_code" ? { image: out.image_url } : name === "cashapp_link" ? { image: out.qr_image } : null;
  return { output: out, ui };
}

const SPORTSDB = { nfl: "NFL", nba: "NBA", wnba: "WNBA", mlb: "MLB", nhl: "NHL", mls: "American Major League Soccer", epl: "English Premier League", laliga: "Spanish La Liga", ucl: "UEFA Champions League", ncaaf: "NCAA Division I", ncaab: "NCAA Division I Basketball Mens" };
async function scoresBackup(lg, date) {
  const day = date ? String(date).slice(0, 10) : new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const j = await getJson("https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d=" + day + "&l=" + enc(SPORTSDB[lg] || lg.toUpperCase()));
  const ev = j.events || [];
  return { league: lg.toUpperCase(), date: day, games: ev.slice(0, 20).map((e) => ({ name: e.strEvent, status: e.strStatus || (e.intHomeScore != null ? "Final" : "Scheduled " + (e.strTime || "")), teams: e.strHomeTeam + " " + (e.intHomeScore != null ? e.intHomeScore : "") + " vs " + e.strAwayTeam + " " + (e.intAwayScore != null ? e.intAwayScore : "") })), note: ev.length ? undefined : "No games found for that day.", source: "TheSportsDB" };
}

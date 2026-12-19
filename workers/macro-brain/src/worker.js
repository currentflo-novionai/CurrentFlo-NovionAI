// Macro Brain — macro economics alert system + two-model debate brain
// Cloudflare Worker: D1 (DB), Workers AI (AI), secrets ADMIN_KEY + optional FRED_KEY. Cron: */5 * * * *

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const ATLAS_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const VEGA_MODEL = "@cf/mistralai/mistral-small-3.1-24b-instruct";
const FALLBACK_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";

const ASSETS = [
  { k: "GOLD", n: "Gold", s: "GC=F", th: 1.5 },
  { k: "SILVER", n: "Silver", s: "SI=F", th: 2.5 },
  { k: "BTC", n: "Bitcoin", s: "BTC-USD", th: 4, cg: "bitcoin" },
  { k: "ETH", n: "Ethereum", s: "ETH-USD", th: 5, cg: "ethereum" },
  { k: "SPX", n: "S&P 500", s: "^GSPC", th: 1.2 },
  { k: "DOW", n: "Dow Jones", s: "^DJI", th: 1.2 },
  { k: "NDX", n: "Nasdaq", s: "^IXIC", th: 1.5 },
  { k: "DXY", n: "Dollar Index", s: "DX-Y.NYB", th: 0.6 },
  { k: "NVDA", n: "NVIDIA", s: "NVDA", th: 3.5 },
  { k: "OIL", n: "Crude Oil", s: "CL=F", th: 3 },
  { k: "VIX", n: "VIX (fear)", s: "^VIX", th: 15 },
  { k: "US10Y", n: "10Y Yield", s: "^TNX", th: 2.5 }
];
const BRAIN_ASSETS = ["GOLD", "SILVER", "BTC", "SPX", "DOW", "DXY", "NVDA"];

const MACRO = [
  { k: "CPI", n: "CPI inflation YoY %", id: "CPIAUCSL", mode: "yoy", monthly: true },
  { k: "CORE_CPI", n: "Core CPI YoY %", id: "CPILFESL", mode: "yoy", monthly: true },
  { k: "UNRATE", n: "Unemployment rate %", id: "UNRATE", mode: "level", monthly: true },
  { k: "PAYROLLS", n: "Payrolls change (thousands)", id: "PAYEMS", mode: "diff", monthly: true },
  { k: "FEDFUNDS", n: "Fed funds rate %", id: "DFF", mode: "level" },
  { k: "US2Y", n: "2Y Treasury %", id: "DGS2", mode: "level" },
  { k: "US10Y", n: "10Y Treasury %", id: "DGS10", mode: "level" },
  { k: "CURVE", n: "10Y minus 2Y spread %", id: "T10Y2Y", mode: "level" },
  { k: "REAL10Y", n: "10Y real yield %", id: "DFII10", mode: "level" },
  { k: "HY_SPREAD", n: "High-yield credit spread %", id: "BAMLH0A0HYM2", mode: "level" },
  { k: "CLAIMS", n: "Initial jobless claims", id: "ICSA", mode: "level", weekly: true }
];

const FEEDS = [
  ["CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"],
  ["CNBC Economy", "https://www.cnbc.com/id/20910258/device/rss/rss.html"],
  ["MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories"],
  ["Yahoo Finance", "https://finance.yahoo.com/news/rssindex"],
  ["Google News", "https://news.google.com/rss/search?q=economy+OR+inflation+OR+%22federal+reserve%22+OR+stock+market+when:1d&hl=en-US&gl=US&ceid=US:en"],
  ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"],
  ["Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml"]
];

const KEYWORDS = [
  ["federal reserve", 3], ["fed", 3], ["fomc", 3], ["powell", 3], ["rate cut", 3], ["rate hike", 3], ["interest rate", 2],
  ["inflation", 3], ["cpi", 3], ["pce", 3], ["jobs", 2], ["payroll", 2], ["unemployment", 2], ["recession", 3], ["gdp", 2],
  ["tariff", 3], ["treasury", 2], ["yield", 2], ["bond", 1], ["dollar", 2], ["gold", 2], ["silver", 2], ["bitcoin", 2],
  ["crypto", 1], ["nvidia", 2], ["s&p", 2], ["dow", 2], ["nasdaq", 2], ["stocks", 1], ["oil", 2], ["opec", 2], ["china", 1],
  ["earnings", 1], ["default", 2], ["debt", 1], ["bank", 1], ["ai", 1], ["war", 2], ["sanction", 2], ["shutdown", 2]
].map(function (p) { return [new RegExp("\\b" + p[0].replace(/[.*+?^()|[\]\\]/g, "\\$&") + "\\b", "i"), p[1]]; });
const HIGH_IMPACT = /(rate cut|rate hike|emergency|fomc|\bcpi\b|jobs report|payrolls|recession|default|crash|plunge|tumble|surge|soar|tariff|\bwar\b|bank failure|downgrade|record high|all-time high|selloff|sell-off)/i;

// ---------- helpers ----------
function json(o, status) {
  return new Response(JSON.stringify(o, null, 1), { status: status || 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
}
function round(x, d) { if (x == null || isNaN(x)) return null; const p = Math.pow(10, d == null ? 2 : d); return Math.round(x * p) / p; }
function isoDaysAgo(days) { return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10); }
function decode(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, function (a, n) { return String.fromCharCode(+n); });
}
function tag(block, name) {
  const m = block.match(new RegExp("<" + name + "[^>]*>([\\s\\S]*?)</" + name + ">"));
  if (!m) return "";
  return decode(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").trim());
}
function score(title) { let s = 0; for (const kw of KEYWORDS) if (kw[0].test(title)) s += kw[1]; return s; }

// ---------- data: markets ----------
async function yahoo(sym) {
  const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=1mo&interval=1d",
    { headers: { "User-Agent": UA, "Accept": "application/json" } });
  if (!r.ok) throw new Error("yahoo " + r.status);
  const j = await r.json();
  const res = j.chart.result[0];
  const closes = ((res.indicators.quote[0] || {}).close || []).filter(function (x) { return x != null; });
  const price = res.meta.regularMarketPrice;
  const prev = closes.length >= 2 ? closes[closes.length - 2] : res.meta.chartPreviousClose;
  return {
    price: round(price, 2),
    chg: round((price / prev - 1) * 100, 2),
    chg1m: closes.length ? round((price / closes[0] - 1) * 100, 2) : null,
    time: res.meta.regularMarketTime ? new Date(res.meta.regularMarketTime * 1000).toISOString() : null,
    src: "yahoo"
  };
}
async function coingecko() {
  const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true",
    { headers: { "User-Agent": UA, "Accept": "application/json" } });
  if (!r.ok) throw new Error("coingecko " + r.status);
  return r.json();
}
async function getMarkets() {
  const out = {};
  const results = await Promise.all(ASSETS.map(function (a) {
    return yahoo(a.s).then(function (q) { return [a, q]; }).catch(function (e) { return [a, { error: String(e.message || e) }]; });
  }));
  let cg = null;
  for (const pair of results) {
    const a = pair[0]; let q = pair[1];
    if (q.error && a.cg) {
      try {
        if (!cg) cg = await coingecko();
        const c = cg[a.cg];
        q = { price: round(c.usd, 2), chg: round(c.usd_24h_change, 2), chg1m: null, src: "coingecko" };
      } catch (e) { /* keep error */ }
    }
    out[a.k] = Object.assign({ name: a.n, th: a.th }, q);
  }
  return out;
}

// ---------- data: macro ----------
// Keyless: US Treasury daily yield curves + NY Fed effective fed funds rate.
// With a free FRED key (secret FRED_KEY): CPI, core CPI, unemployment, payrolls, jobless claims, HY spread.
async function treasuryCsv(type, year) {
  const url = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/" + year +
    "/all?type=" + type + "&field_tdr_date_value=" + year + "&page&_format=csv";
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error("treasury " + r.status);
  const lines = (await r.text()).trim().split("\n");
  const hdr = lines[0].split(",").map(function (s) { return s.replace(/"/g, "").trim().toLowerCase(); });
  return { hdr: hdr, rows: lines.slice(1).map(function (l) { return l.replace(/"/g, "").split(","); }) };
}
async function treasury(type, cols) {
  const y = new Date().getUTCFullYear();
  let t = await treasuryCsv(type, y);
  if (t.rows.length < 2) { const t2 = await treasuryCsv(type, y - 1); t = { hdr: t.hdr.length > 1 ? t.hdr : t2.hdr, rows: t.rows.concat(t2.rows) }; }
  const out = {};
  for (const name in cols) {
    const i = t.hdr.indexOf(cols[name]);
    if (i < 0) continue;
    const vals = t.rows.filter(function (r) { return r[i] && !isNaN(+r[i]); });
    if (vals.length < 2) continue;
    const d = vals[0][0].split("/");
    out[name] = { value: +vals[0][i], prev: +vals[1][i], date: d.length === 3 ? d[2] + "-" + d[0] + "-" + d[1] : vals[0][0] };
  }
  return out;
}
async function effr() {
  const r = await fetch("https://markets.newyorkfed.org/api/rates/unsecured/effr/last/2.json", { headers: { "User-Agent": UA, "Accept": "application/json" } });
  if (!r.ok) throw new Error("nyfed " + r.status);
  const j = await r.json();
  const x = j.refRates || [];
  return { value: x[0].percentRate, prev: x[1] ? x[1].percentRate : null, date: x[0].effectiveDate };
}
async function fred(id, since, key) {
  const r = await fetch("https://api.stlouisfed.org/fred/series/observations?series_id=" + id + "&observation_start=" + since + "&file_type=json&api_key=" + key, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error("fred " + r.status);
  const j = await r.json();
  return (j.observations || []).filter(function (o) { return o.value !== "." && !isNaN(+o.value); }).map(function (o) { return [o.date, +o.value]; });
}
async function getMacro(env) {
  const out = {};
  const keyless = await Promise.all([
    treasury("daily_treasury_yield_curve", { US2Y: "2 yr", US10Y: "10 yr", US3M: "3 mo", US30Y: "30 yr" }).catch(function (e) { return { _err: String(e.message || e) }; }),
    treasury("daily_treasury_real_yield_curve", { REAL10Y: "10 yr" }).catch(function (e) { return { _err: String(e.message || e) }; }),
    effr().catch(function (e) { return { error: String(e.message || e) }; })
  ]);
  const names = { US3M: "3M T-bill %", US2Y: "2Y Treasury %", US10Y: "10Y Treasury %", US30Y: "30Y Treasury %", REAL10Y: "10Y real yield (TIPS) %" };
  const t = Object.assign({}, keyless[0], keyless[1]);
  for (const k in names) out[k] = t[k] ? Object.assign({ name: names[k] }, t[k]) : { name: names[k], error: keyless[0]._err || keyless[1]._err || "missing" };
  if (t.US10Y && t.US2Y) out.CURVE = { name: "10Y minus 2Y spread %", value: round(t.US10Y.value - t.US2Y.value, 2), prev: round(t.US10Y.prev - t.US2Y.prev, 2), date: t.US10Y.date };
  out.FEDFUNDS = Object.assign({ name: "Effective fed funds rate %" }, keyless[2]);
  if (!env.FRED_KEY) {
    out._note = "Add a free FRED_KEY secret to unlock CPI, core CPI, unemployment, payrolls, jobless claims and credit spreads.";
    return out;
  }
  await Promise.all(MACRO.filter(function (m) { return m.monthly || m.weekly || m.k === "HY_SPREAD"; }).map(async function (m) {
    try {
      const rows = await fred(m.id, isoDaysAgo(m.monthly ? 480 : m.weekly ? 60 : 21), env.FRED_KEY);
      const n = rows.length;
      let value, prev;
      if (m.mode === "yoy") {
        value = (rows[n - 1][1] / rows[n - 13][1] - 1) * 100;
        prev = (rows[n - 2][1] / rows[n - 14][1] - 1) * 100;
      } else if (m.mode === "diff") {
        value = rows[n - 1][1] - rows[n - 2][1];
        prev = rows[n - 2][1] - rows[n - 3][1];
      } else {
        value = rows[n - 1][1]; prev = rows[n - 2][1];
      }
      out[m.k] = { name: m.n, value: round(value, 2), prev: round(prev, 2), date: rows[n - 1][0], monthly: !!m.monthly };
    } catch (e) {
      out[m.k] = { name: m.n, error: String(e.message || e) };
    }
  }));
  return out;
}

// ---------- data: news ----------
async function getNews() {
  const all = [];
  await Promise.all(FEEDS.map(async function (f) {
    try {
      const r = await fetch(f[1], { headers: { "User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml" } });
      if (!r.ok) return;
      const xml = await r.text();
      const re = /<item[\s\S]*?<\/item>/g; let m; let c = 0;
      while ((m = re.exec(xml)) && c < 20) {
        const b = m[0]; const title = tag(b, "title");
        if (!title) continue;
        c++;
        all.push({ source: f[0], title: title.slice(0, 300), link: tag(b, "link").slice(0, 500), published: tag(b, "pubDate") || tag(b, "dc:date"), score: score(title) });
      }
    } catch (e) { /* skip feed */ }
  }));
  return all;
}
async function saveNews(env, items, ts) {
  if (!items.length) return [];
  const stmts = items.map(function (n) {
    return env.DB.prepare("INSERT OR IGNORE INTO news (ts, source, title, link, published) VALUES (?, ?, ?, ?, ?)").bind(ts, n.source, n.title, n.link, n.published || "");
  });
  const res = await env.DB.batch(stmts);
  return items.filter(function (n, i) { return res[i] && res[i].meta && res[i].meta.changes > 0; });
}
async function topHeadlines(env) {
  const r = await env.DB.prepare("SELECT source, title, ts FROM news WHERE ts >= ? ORDER BY id DESC LIMIT 200").bind(new Date(Date.now() - 36 * 3600000).toISOString()).all();
  const rows = (r.results || []).map(function (n) { return Object.assign(n, { score: score(n.title) }); });
  rows.sort(function (a, b) { return b.score - a.score; });
  return rows.slice(0, 25);
}

// ---------- alerts ----------
async function priceAlerts(env, markets, alerts) {
  const today = new Date().toISOString().slice(0, 10);
  const r = await env.DB.prepare("SELECT source FROM alerts WHERE ts >= ? AND (source LIKE 'price:%' OR source LIKE 'vix:%')").bind(today).all();
  const seen = new Set((r.results || []).map(function (x) { return x.source; }));
  for (const k in markets) {
    const q = markets[k];
    if (q.chg == null) continue;
    const a = Math.abs(q.chg);
    if (a >= q.th) {
      const tier = a >= q.th * 2 ? 2 : 1;
      const dir = q.chg > 0 ? "up" : "down";
      const src = "price:" + k + ":" + dir + ":" + tier;
      if (!seen.has(src)) {
        alerts.push({ level: tier === 2 ? "high" : "medium", asset: k, source: src,
          message: q.name + " " + (q.chg > 0 ? "+" : "") + q.chg + "% today (now " + q.price + ")" + (tier === 2 ? " — big move" : "") });
      }
    }
  }
  const vix = markets.VIX;
  if (vix && vix.price >= 25 && !seen.has("vix:25")) {
    alerts.push({ level: vix.price >= 30 ? "high" : "medium", asset: "VIX", source: "vix:25", message: "VIX at " + vix.price + " — fear elevated, risk-off conditions" });
  }
}
function macroAlerts(macro, prevMacro, alerts) {
  if (!prevMacro) return;
  for (const k in macro) {
    const m = macro[k], p = prevMacro[k];
    if (!m || m.error || !p || p.error) continue;
    if (m.monthly && m.date !== p.date) {
      alerts.push({ level: "high", asset: k, source: "macro:" + k, message: "New " + m.name + " print: " + m.value + " (prior " + m.prev + ")" });
    }
    if (k === "CURVE" && p.value != null && (m.value < 0) !== (p.value < 0)) {
      alerts.push({ level: "high", asset: "CURVE", source: "macro:curve", message: m.value < 0 ? "Yield curve just INVERTED (10Y-2Y " + m.value + "%)" : "Yield curve just un-inverted (10Y-2Y " + m.value + "%)" });
    }
  }
}
function newsAlerts(newNews, alerts) {
  const hot = newNews.filter(function (n) { return HIGH_IMPACT.test(n.title) && n.score >= 3 || (n.source === "Federal Reserve" && /fomc|statement|rate|minutes/i.test(n.title)); });
  hot.sort(function (a, b) { return b.score - a.score; });
  for (const n of hot.slice(0, 5)) {
    alerts.push({ level: n.source === "Federal Reserve" ? "high" : "medium", asset: "NEWS", source: "news:" + n.source, message: n.title + " (" + n.source + ")" });
  }
}
async function saveAlerts(env, alerts, ts) {
  if (!alerts.length) return;
  await env.DB.batch(alerts.map(function (a) {
    return env.DB.prepare("INSERT INTO alerts (ts, level, asset, message, source) VALUES (?, ?, ?, ?, ?)").bind(ts, a.level, a.asset, String(a.message).slice(0, 500), a.source || "");
  }));
}

// ---------- the debate brain ----------
function aiText(r) {
  if (!r) return "";
  if (typeof r === "string") return r;
  if (typeof r.response === "string") return r.response;
  if (r.response && typeof r.response === "object") return JSON.stringify(r.response);
  if (r.choices && r.choices[0]) return r.choices[0].message.content || "";
  return JSON.stringify(r);
}
async function ask(env, model, system, user, maxTokens, temp) {
  const body = { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: maxTokens, temperature: temp == null ? 0.7 : temp };
  try {
    const t = aiText(await env.AI.run(model, body)).trim();
    if (t) return { text: t, model: model };
    throw new Error("empty");
  } catch (e) {
    const t = aiText(await env.AI.run(FALLBACK_MODEL, body)).trim();
    return { text: t, model: FALLBACK_MODEL };
  }
}
function briefing(markets, macro, heads, last, record) {
  const L = [];
  L.push("DATE: " + new Date().toUTCString());
  L.push("", "MARKETS (price | day % | 1-month %):");
  for (const k in markets) { const q = markets[k]; if (q.price != null) L.push("- " + q.name + ": " + q.price + " | " + q.chg + "% | " + (q.chg1m == null ? "n/a" : q.chg1m + "%")); }
  L.push("", "MACRO INDICATORS (latest | prior | as of):");
  for (const k in macro) { const m = macro[k]; if (m.value != null) L.push("- " + m.name + ": " + m.value + " | " + m.prev + " | " + m.date); }
  L.push("", "TOP MAINSTREAM HEADLINES (last 36h):");
  heads.forEach(function (h, i) { L.push((i + 1) + ". [" + h.source + "] " + h.title); });
  if (record && record.length) {
    L.push("", "BRAIN TRACK RECORD (calls graded 24h later, last 30 days):");
    record.forEach(function (r) { L.push("- " + r.asset + ": " + r.hits + "/" + r.n + " right (" + Math.round(100 * r.hits / r.n) + "%), avg move after call " + round(r.avg_ret, 2) + "%"); });
  }
  if (last) { L.push("", "YOUR PREVIOUS SESSION VERDICT (" + last.ts + "): " + (last.summary || "") + " Regime: " + last.regime + " (" + last.regime_score + ")"); }
  return L.join("\n");
}
const RULES = " Use only the data and headlines in the briefing and cite specific numbers and headlines. You are working WITH your partner toward one shared, data-backed conclusion: build on good points, correct mistakes plainly, and never argue for the sake of it. No disclaimers, no markdown headers.";
const ATLAS_SYS = "You are ATLAS, a macro strategist. You lead the analysis: you read the big picture (growth, liquidity, earnings, policy) and draft the conclusion." + RULES;
const VEGA_SYS = "You are VEGA, a macro analyst who partners with ATLAS. You check the analysis for gaps and risks (inflation, real yields, the dollar, credit, geopolitics), fill them in, and help finalize one shared conclusion." + RULES;
const TURNS = [
  ["ATLAS", "Start the analysis. Identify the 2-3 macro forces that matter most right now and give your first read on Gold, Silver, Bitcoin, S&P 500, Dow, Dollar Index and NVIDIA. Under 170 words."],
  ["VEGA", "Review ATLAS's read. Say what you agree with, correct anything the data does not support, and add what is missing. Under 170 words."],
  ["ATLAS", "Combine both views into a draft joint conclusion: the overall market regime and a one-line call per asset. Under 160 words."],
  ["VEGA", "Finalize the joint conclusion. Confirm or adjust each call, then state the agreed bottom line and the one risk you both will watch this week. Under 150 words."]
];
function extractJson(t) {
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
}
async function runDebate(env, markets, macro, ts) {
  const heads = await topHeadlines(env);
  const lastRow = await env.DB.prepare("SELECT ts, verdict FROM debates ORDER BY id DESC LIMIT 1").first();
  let last = null;
  if (lastRow) { try { last = Object.assign({ ts: lastRow.ts }, JSON.parse(lastRow.verdict)); } catch (e) { } }
  const record = await trackRecord(env);
  const brief = briefing(markets, macro, heads, last, record);
  const transcript = [];
  for (const turn of TURNS) {
    const who = turn[0];
    const sofar = transcript.map(function (t) { return t.who + ": " + t.text; }).join("\n\n");
    const user = brief + "\n\nDISCUSSION SO FAR:\n" + (sofar || "(you speak first)") + "\n\nYOUR TURN (" + who + "): " + turn[1];
    const r = await ask(env, who === "ATLAS" ? ATLAS_MODEL : VEGA_MODEL, who === "ATLAS" ? ATLAS_SYS : VEGA_SYS, user, 380);
    transcript.push({ who: who, model: r.model, text: r.text });
  }
  const assetList = BRAIN_ASSETS.join(", ");
  const modSys = "You record the final shared conclusion that two macro analysts reached together. Stay faithful to what they agreed, check it against the data, and output ONLY a JSON object, no prose before or after.";
  const modUser = brief + "\n\nDISCUSSION TRANSCRIPT:\n" + transcript.map(function (t) { return t.who + ": " + t.text; }).join("\n\n") +
    "\n\nCalibrate each confidence using the BRAIN TRACK RECORD if present (lower it where the hit rate is poor). Return JSON with exactly these keys: " +
    "{\"regime\": \"risk-on\" | \"risk-off\" | \"neutral\", \"regime_score\": integer -100 (max risk-off) to 100 (max risk-on), " +
    "\"summary\": \"2-3 sentence shared conclusion\", \"agreement\": \"full\" | \"partial\", \"open_questions\": [\"points still uncertain, if any\"], \"key_drivers\": [\"short phrases\"], " +
    "\"assets\": {one entry for each of " + assetList + ": {\"bias\": \"bullish\" | \"bearish\" | \"neutral\", \"confidence\": 0-100, \"why\": \"one sentence\"}}, " +
    "\"alerts\": [{\"level\": \"high\" | \"medium\", \"asset\": \"KEY\", \"message\": \"actionable alert\"}] (0-3 items, only if truly important), " +
    "\"watch\": [\"upcoming events or levels to watch\"]}";
  const mod = await ask(env, ATLAS_MODEL, modSys, modUser, 1100, 0.2);
  let verdict = extractJson(mod.text);
  if (!verdict) verdict = { regime: "neutral", regime_score: 0, summary: mod.text.slice(0, 600), assets: {}, alerts: [], watch: [], parse_error: true };
  verdict.headlines_used = heads.length;
  await env.DB.prepare("INSERT INTO debates (ts, transcript, verdict) VALUES (?, ?, ?)").bind(ts, JSON.stringify(transcript), JSON.stringify(verdict)).run();
  const due = new Date(Date.parse(ts) + 24 * 3600000).toISOString();
  const callStmts = [];
  for (const k in (verdict.assets || {})) {
    const cv = verdict.assets[k], cq = markets[k];
    if (cv && cv.bias && cq && cq.price != null) callStmts.push(env.DB.prepare("INSERT INTO calls (debate_ts, asset, bias, confidence, price_at, due_ts) VALUES (?, ?, ?, ?, ?, ?)").bind(ts, k, String(cv.bias), +cv.confidence || 0, cq.price, due));
  }
  if (callStmts.length) await env.DB.batch(callStmts);

  const alerts = [];
  (verdict.alerts || []).slice(0, 3).forEach(function (a) {
    if (a && a.message) alerts.push({ level: a.level === "high" ? "high" : "medium", asset: a.asset || "BRAIN", source: "brain", message: "Brain: " + a.message });
  });
  const prevAssets = (last && last.assets) || {};
  for (const k in (verdict.assets || {})) {
    const v = verdict.assets[k], p = prevAssets[k];
    if (v && v.bias && v.bias !== "neutral" && v.confidence >= 70 && (!p || p.bias !== v.bias)) {
      alerts.push({ level: "medium", asset: k, source: "brain:flip", message: "Brain turned " + v.bias.toUpperCase() + " on " + k + " (" + v.confidence + "% confidence): " + (v.why || "") });
    }
  }
  return { transcript: transcript, verdict: verdict, alerts: alerts };
}

// ---------- scoreboard: grade each brain call 24h later ----------
async function gradeCalls(env, markets) {
  const r = await env.DB.prepare("SELECT id, asset, bias, price_at FROM calls WHERE graded = 0 AND due_ts <= ? LIMIT 100").bind(new Date().toISOString()).all();
  const stmts = [];
  for (const c of (r.results || [])) {
    const q = markets[c.asset];
    if (!q || q.price == null || !c.price_at) continue;
    const ret = (q.price / c.price_at - 1) * 100;
    if (Math.abs(ret) < 0.01 && c.asset !== "BTC" && c.asset !== "ETH") continue; // market closed, grade on the next real move
    const ok = c.bias === "bullish" ? ret > 0 : c.bias === "bearish" ? ret < 0 : Math.abs(ret) < (q.th || 1);
    stmts.push(env.DB.prepare("UPDATE calls SET graded = 1, price_after = ?, ret = ?, correct = ? WHERE id = ?").bind(q.price, round(ret, 3), ok ? 1 : 0, c.id));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return stmts.length;
}
async function trackRecord(env) {
  const r = await env.DB.prepare("SELECT asset, COUNT(*) AS n, SUM(correct) AS hits, AVG(ret) AS avg_ret FROM calls WHERE graded = 1 AND debate_ts >= ? GROUP BY asset ORDER BY asset").bind(new Date(Date.now() - 30 * 86400000).toISOString()).all();
  return r.results || [];
}

// ---------- notifications: ntfy push (free) + Twilio SMS if its secrets exist ----------
async function notify(env, title, body, priority) {
  const jobs = [];
  if (env.NTFY_TOPIC) {
    const h = { "Title": title, "Priority": priority || "default", "Tags": "chart_with_upwards_trend" };
    if (env.PUBLIC_URL) h["Click"] = env.PUBLIC_URL;
    jobs.push(fetch("https://ntfy.sh/" + env.NTFY_TOPIC, { method: "POST", headers: h, body: body.slice(0, 3800) }));
  }
  if (env.TWILIO_SID && env.TWILIO_TOKEN && env.TWILIO_FROM && env.ALERT_TO) {
    jobs.push(fetch("https://api.twilio.com/2010-04-01/Accounts/" + env.TWILIO_SID + "/Messages.json", { method: "POST",
      headers: { "Authorization": "Basic " + btoa(env.TWILIO_SID + ":" + env.TWILIO_TOKEN), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: env.ALERT_TO, From: env.TWILIO_FROM, Body: (title + "\n" + body).slice(0, 1500) }) }));
  }
  await Promise.all(jobs.map(function (p) { return p.catch(function () { }); }));
}
function verdictText(v) {
  const L = [(v.regime || "").toUpperCase() + " (score " + v.regime_score + ")", v.summary || ""];
  for (const k in (v.assets || {})) L.push(k + ": " + v.assets[k].bias + " " + v.assets[k].confidence + "%");
  if (v.watch && v.watch.length) L.push("Watch: " + v.watch.join(", "));
  return L.join("\n");
}

// ---------- ask the brain ----------
async function askBrain(env, q) {
  const s = await getState(env);
  const heads = await topHeadlines(env);
  const v = s.debate ? s.debate.verdict : null;
  const last = v ? Object.assign({ ts: s.debate.ts }, v) : null;
  const brief = briefing(s.markets, s.macro, heads.slice(0, 15), last, s.record);
  const sys = "You are MACRO BRAIN, an economics and markets analyst. Answer the question using the live briefing (markets, macro indicators, headlines, your latest joint conclusion and track record). Be direct and specific, cite numbers and headlines, give a clear view plus the key risk to it, under 220 words. This is analysis, not personal financial advice.";
  const r = await ask(env, ATLAS_MODEL, sys, brief + "\n\nQUESTION: " + q, 600, 0.4);
  return r.text;
}

// ---------- main cycle ----------
async function runCycle(env, opts) {
  const ts = new Date().toISOString();
  const data = await Promise.all([getMarkets(), getMacro(env), getNews()]);
  const markets = data[0], macro = data[1], news = data[2];
  const prevRow = await env.DB.prepare("SELECT data FROM snapshots WHERE kind = 'macro' ORDER BY id DESC LIMIT 1").first();
  const prevMacro = prevRow ? JSON.parse(prevRow.data) : null;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO snapshots (ts, kind, data) VALUES (?, 'markets', ?)").bind(ts, JSON.stringify(markets)),
    env.DB.prepare("INSERT INTO snapshots (ts, kind, data) VALUES (?, 'macro', ?)").bind(ts, JSON.stringify(macro)),
    env.DB.prepare("DELETE FROM snapshots WHERE ts < ?").bind(new Date(Date.now() - 14 * 86400000).toISOString()),
    env.DB.prepare("DELETE FROM news WHERE ts < ?").bind(new Date(Date.now() - 30 * 86400000).toISOString())
  ]);
  const newNews = await saveNews(env, news, ts);
  const graded = await gradeCalls(env, markets);
  const alerts = [];
  await priceAlerts(env, markets, alerts);
  macroAlerts(macro, prevMacro, alerts);
  newsAlerts(newNews, alerts);
  let debate = null;
  if (opts && opts.debate) {
    debate = await runDebate(env, markets, macro, ts);
    debate.alerts.forEach(function (a) { alerts.push(a); });
  }
  await saveAlerts(env, alerts, ts);
  const high = alerts.filter(function (a) { return a.level === "high"; });
  if (high.length) await notify(env, "Macro Brain: " + high.length + " high alert" + (high.length > 1 ? "s" : ""), high.map(function (a) { return "- " + a.message; }).join("\n"), "high");
  if (debate) await notify(env, "Macro Brain verdict", verdictText(debate.verdict), "default");
  return {
    ts: ts, graded: graded,
    markets_ok: Object.values(markets).filter(function (q) { return q.price != null; }).length + "/" + ASSETS.length,
    macro_ok: Object.values(macro).filter(function (m) { return m.value != null; }).length + "/" + MACRO.length,
    headlines_fetched: news.length, new_headlines: newNews.length, alerts: alerts,
    debate: debate ? { verdict: debate.verdict, models: debate.transcript.map(function (t) { return t.who + "=" + t.model; }) } : null,
    errors: { markets: Object.keys(markets).filter(function (k) { return markets[k].error; }).map(function (k) { return k + ": " + markets[k].error; }),
      macro: Object.keys(macro).filter(function (k) { return macro[k].error; }).map(function (k) { return k + ": " + macro[k].error; }) }
  };
}

async function getState(env) {
  const q = await env.DB.batch([
    env.DB.prepare("SELECT ts, data FROM snapshots WHERE kind = 'markets' ORDER BY id DESC LIMIT 1"),
    env.DB.prepare("SELECT ts, data FROM snapshots WHERE kind = 'macro' ORDER BY id DESC LIMIT 1"),
    env.DB.prepare("SELECT ts, source, title, link FROM news ORDER BY id DESC LIMIT 40"),
    env.DB.prepare("SELECT ts, level, asset, message FROM alerts ORDER BY id DESC LIMIT 40"),
    env.DB.prepare("SELECT ts, transcript, verdict FROM debates ORDER BY id DESC LIMIT 1")
  ]);
  const m = q[0].results[0], mc = q[1].results[0], d = q[4].results[0];
  const record = await trackRecord(env);
  return {
    updated: m ? m.ts : null,
    markets: m ? JSON.parse(m.data) : {},
    macro: mc ? JSON.parse(mc.data) : {},
    news: q[2].results, alerts: q[3].results, record: record,
    debate: d ? { ts: d.ts, transcript: JSON.parse(d.transcript), verdict: JSON.parse(d.verdict) } : null
  };
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    try {
      if (u.pathname === "/api/state") return json(await getState(env));
      if (u.pathname === "/api/brain") {
        const s = await getState(env);
        const v = s.debate ? s.debate.verdict : null;
        return json({ updated: s.updated, debated: s.debate ? s.debate.ts : null, regime: v && v.regime, regime_score: v && v.regime_score, summary: v && v.summary, assets: v && v.assets, watch: v && v.watch, markets: s.markets, alerts: s.alerts.slice(0, 10) });
      }
      if (u.pathname === "/api/debates") {
        const r = await env.DB.prepare("SELECT ts, verdict FROM debates ORDER BY id DESC LIMIT 20").all();
        return json(r.results.map(function (x) { return { ts: x.ts, verdict: JSON.parse(x.verdict) }; }));
      }
      if (u.pathname === "/api/ask") {
        const b = req.method === "POST" ? await req.json().catch(function () { return {}; }) : { key: u.searchParams.get("key"), q: u.searchParams.get("q") };
        if (!env.ADMIN_KEY || b.key !== env.ADMIN_KEY) return json({ error: "unauthorized" }, 401);
        const q = String(b.q || "").slice(0, 1000);
        if (!q) return json({ error: "empty question" }, 400);
        return json({ answer: await askBrain(env, q) });
      }
      if (u.pathname === "/api/run") {
        if (!env.ADMIN_KEY || u.searchParams.get("key") !== env.ADMIN_KEY) return json({ error: "unauthorized" }, 401);
        if (u.searchParams.get("queue") === "1") {
          await env.DB.prepare("INSERT INTO jobs (ts, status) VALUES (?, 'pending')").bind(new Date().toISOString()).run();
          return json({ queued: true, note: "Debate will run within 5 minutes." });
        }
        return json(await runCycle(env, { debate: u.searchParams.get("debate") === "1" }));
      }
      return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
    } catch (e) {
      return json({ error: String(e && e.stack || e) }, 500);
    }
  },
  async scheduled(event, env, ctx) {
    const d = new Date(event.scheduledTime);
    const h = d.getUTCHours(), mi = d.getUTCMinutes(), wd = d.getUTCDay();
    // Cron fires every 5 min. Debates: ~6:00 AM Pacific daily (pre-market), ~1:30 PM Pacific weekdays (after close),
    // or whenever a debate was queued through /api/run?debate=1&queue=1. Data refresh every 30 min.
    const slot = (h === 14 && mi < 5) || (h === 21 && mi >= 30 && mi < 35 && wd >= 1 && wd <= 5);
    const job = await env.DB.prepare("SELECT id FROM jobs WHERE status = 'pending' ORDER BY id LIMIT 1").first();
    if (job) await env.DB.prepare("UPDATE jobs SET status = 'running' WHERE id = ?").bind(job.id).run();
    if (slot || job) {
      ctx.waitUntil(runCycle(env, { debate: true }).then(function () {
        if (job) return env.DB.prepare("UPDATE jobs SET status = 'done' WHERE id = ?").bind(job.id).run();
      }).catch(function (e) {
        if (job) return env.DB.prepare("UPDATE jobs SET status = ? WHERE id = ?").bind("error: " + String(e.message || e).slice(0, 200), job.id).run();
      }));
    } else if (mi % 30 < 5) {
      ctx.waitUntil(runCycle(env, { debate: false }));
    }
  }
};

const HTML = [
'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
'<title>Macro Brain</title><style>',
':root{--bg:#0c0c0e;--card:#16161a;--line:#26262c;--tx:#e8e6e1;--mut:#8b8a86;--gold:#d4a84b;--vega:#b39ddb;--up:#3fb950;--dn:#f85149}',
'*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.5 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;padding:16px;max-width:1100px;margin:auto}',
'header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}h1{margin:0;font-size:24px;color:var(--gold);letter-spacing:.5px}',
'h2{font-size:15px;text-transform:uppercase;letter-spacing:1px;color:var(--mut);margin:26px 0 10px}.sub{color:var(--mut);font-size:12px;text-transform:none;letter-spacing:0}',
'button{background:var(--gold);color:#111;border:0;border-radius:8px;padding:10px 14px;font-weight:600;cursor:pointer}button:disabled{opacity:.5}',
'.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}',
'.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}',
'.a .n{color:var(--mut);font-size:12px}.a .p{font-size:20px;font-weight:600}.up{color:var(--up)}.dn{color:var(--dn)}',
'.pill{display:inline-block;font-size:11px;padding:2px 8px;border-radius:99px;margin-top:6px;border:1px solid var(--line)}',
'.pill.bullish{color:var(--up);border-color:var(--up)}.pill.bearish{color:var(--dn);border-color:var(--dn)}.pill.neutral{color:var(--mut)}',
'.bar{height:10px;border-radius:99px;background:linear-gradient(90deg,var(--dn),#555 50%,var(--up));position:relative;margin:10px 0}',
'.bar i{position:absolute;top:-4px;width:4px;height:18px;background:#fff;border-radius:2px}',
'.row{padding:8px 0;border-bottom:1px solid var(--line)}.row:last-child{border:0}.t{color:var(--mut);font-size:12px}',
'.lv{font-size:11px;font-weight:700;margin-right:6px}.lv.high{color:var(--dn)}.lv.medium{color:var(--gold)}',
'.msg{padding:10px 12px;border-radius:10px;margin:10px 0;max-width:88%}.msg.ATLAS{background:#221d12;border-left:3px solid var(--gold)}.msg.VEGA{background:#1d1a24;border-left:3px solid var(--vega);margin-left:auto}',
'.who{font-weight:700;font-size:12px;margin-bottom:4px}.ATLAS .who{color:var(--gold)}.VEGA .who{color:var(--vega)}',
'table{width:100%;border-collapse:collapse}td{padding:7px 4px;border-bottom:1px solid var(--line)}td.v{text-align:right;font-weight:600}',
'a{color:var(--tx);text-decoration:none}a:hover{color:var(--gold)}',
'input{background:#0f0f12;color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:10px;font:inherit;min-width:0}',
'</style></head><body>',
'<header><div><h1>Macro Brain</h1><div class="sub" id="upd">Loading...</div></div><button id="run">Run analysis now</button></header>',
'<section id="regime" class="card">No session yet. The brain meets at about 6:00 AM and 1:30 PM Pacific.</section>',
'<h2>Ask the Brain</h2><div class="card"><div style="display:flex;gap:8px"><input id="q" style="flex:1" placeholder="e.g. What does a stronger dollar mean for gold this week?"><button id="askb">Ask</button></div><div id="ans" style="margin-top:10px;white-space:pre-wrap"></div></div>',
'<h2>Markets</h2><div id="markets" class="grid"></div>',
'<h2>Alerts</h2><div id="alerts" class="card"></div>',
'<h2>The discussion <span class="sub">ATLAS (Llama 3.3 70B) and VEGA (Mistral Small 24B) work to one conclusion</span></h2><div id="debate" class="card">Waiting for the first session.</div>',
'<h2>Macro indicators <span class="sub">US Treasury, NY Fed, FRED</span></h2><div id="macro" class="card"></div>',
'<h2>Scoreboard <span class="sub">brain calls graded 24h later, last 30 days</span></h2><div id="score" class="card"><span class=t>No graded calls yet. First grades land about 24h after a debate.</span></div>',
'<h2>Headlines</h2><div id="news" class="card"></div>',
'<script>',
'function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return "&#"+c.charCodeAt(0)+";"})}',
'function f(n,d){return n==null?"-":Number(n).toLocaleString(undefined,{maximumFractionDigits:d==null?2:d})}',
'function pct(n){if(n==null)return "<span class=t>-</span>";return "<span class="+(n>=0?"up":"dn")+">"+(n>=0?"+":"")+f(n)+"%</span>"}',
'function ago(ts){if(!ts)return "";var m=Math.round((Date.now()-new Date(ts))/60000);return m<60?m+"m ago":m<1440?Math.round(m/60)+"h ago":Math.round(m/1440)+"d ago"}',
'function render(s){',
' document.getElementById("upd").textContent="Data updated "+ago(s.updated)+(s.debate?" - last session "+ago(s.debate.ts):"");',
' var v=s.debate?s.debate.verdict:null,A=(v&&v.assets)||{};',
' if(v){var sc=Math.max(-100,Math.min(100,v.regime_score||0));',
'  document.getElementById("regime").innerHTML="<div style=\\"display:flex;justify-content:space-between\\"><b style=\\"font-size:18px\\">"+esc((v.regime||"").toUpperCase())+"</b><span class=t>score "+sc+(v.agreement?" - "+esc(v.agreement)+" agreement":"")+"</span></div><div class=bar><i style=\\"left:calc("+((sc+100)/2)+"% - 2px)\\"></i></div><div>"+esc(v.summary)+"</div>"+((v.key_drivers||[]).length?"<div class=t style=\\"margin-top:8px\\">Drivers: "+esc(v.key_drivers.join(" | "))+"</div>":"")+((v.watch||[]).length?"<div class=t>Watch: "+esc(v.watch.join(" | "))+"</div>":"")+((v.open_questions||[]).length?"<div class=t>Still uncertain: "+esc(v.open_questions.join(" | "))+"</div>":"");}',
' var h="";for(var k in s.markets){var q=s.markets[k],b=A[k];h+="<div class=\\"card a\\"><div class=n>"+esc(q.name)+"</div><div class=p>"+f(q.price)+"</div><div>"+pct(q.chg)+" <span class=t>1M</span> "+pct(q.chg1m)+"</div>"+(b?"<span class=\\"pill "+esc(b.bias)+"\\" title=\\""+esc(b.why)+"\\">"+esc(b.bias)+" "+f(b.confidence,0)+"%</span>":"")+"</div>"}',
' document.getElementById("markets").innerHTML=h;',
' document.getElementById("alerts").innerHTML=(s.alerts||[]).map(function(a){return "<div class=row><span class=\\"lv "+esc(a.level)+"\\">"+esc(a.level.toUpperCase())+"</span>"+esc(a.message)+" <span class=t>"+ago(a.ts)+"</span></div>"}).join("")||"<span class=t>No alerts yet.</span>";',
' if(s.debate)document.getElementById("debate").innerHTML=s.debate.transcript.map(function(t){return "<div class=\\"msg "+t.who+"\\"><div class=who>"+t.who+"</div>"+esc(t.text).replace(/\\n/g,"<br>")+"</div>"}).join("");',
' var m="<table>";for(var k2 in s.macro){var x=s.macro[k2];if(x.value==null)continue;m+="<tr><td>"+esc(x.name)+"<div class=t>prior "+f(x.prev)+" - "+esc(x.date)+"</div></td><td class=v>"+f(x.value)+"</td></tr>"}',
' document.getElementById("macro").innerHTML=m+"</table>"+(s.macro._note?"<div class=t style=\\"margin-top:8px\\">"+esc(s.macro._note)+"</div>":"");',
' document.getElementById("news").innerHTML=(s.news||[]).map(function(n){return "<div class=row><a href=\\""+esc(n.link)+"\\" target=_blank rel=noopener>"+esc(n.title)+"</a><div class=t>"+esc(n.source)+" - "+ago(n.ts)+"</div></div>"}).join("");',
' if(s.record&&s.record.length)document.getElementById("score").innerHTML="<table>"+s.record.map(function(r){var p=Math.round(100*r.hits/r.n);return "<tr><td>"+esc(r.asset)+"<div class=t>avg move after call "+f(r.avg_ret)+"%</div></td><td class=v><span class="+(p>=50?"up":"dn")+">"+r.hits+"/"+r.n+" ("+p+"%)</span></td></tr>"}).join("")+"</table>";',
'}',
'function load(){fetch("/api/state").then(function(r){return r.json()}).then(render).catch(function(e){document.getElementById("upd").textContent="Error: "+e})}',
'document.getElementById("run").onclick=function(){var k=localStorage.getItem("mbkey")||prompt("Admin key");if(!k)return;localStorage.setItem("mbkey",k);var b=this;b.disabled=true;b.textContent="Analyzing... (~1 min)";',
' fetch("/api/run?debate=1&key="+encodeURIComponent(k)).then(function(r){if(r.status==401){localStorage.removeItem("mbkey");alert("Wrong key")}return r.json()}).then(load).finally(function(){b.disabled=false;b.textContent="Run analysis now"})};',
'function key(){var k=localStorage.getItem("mbkey")||prompt("Admin key");if(k)localStorage.setItem("mbkey",k);return k}',
'document.getElementById("askb").onclick=function(){var q=document.getElementById("q").value.trim();if(!q)return;var k=key();if(!k)return;var a=document.getElementById("ans"),b=this;b.disabled=true;a.textContent="Thinking...";',
' fetch("/api/ask",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({key:k,q:q})}).then(function(r){if(r.status==401)localStorage.removeItem("mbkey");return r.json()}).then(function(j){a.textContent=j.answer||j.error||"No answer"}).catch(function(e){a.textContent="Error: "+e}).finally(function(){b.disabled=false})};',
'document.getElementById("q").onkeydown=function(e){if(e.key=="Enter")document.getElementById("askb").click()};',
'load();setInterval(load,60000);',
'</script></body></html>'
].join("\n");

// Novion Trader Alerts — texts you the top 3 Webull pre-market gainers and top 3 by volume at 6:25 AM PT.
// Separate worker from novion-trader, so the live bot is never touched.
//
// Secrets (set in Cloudflare): TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM (your Twilio number), ALERT_TO (your cell, +1...), ALERT_KEY (any passphrase for /run)
// Crons are UTC. Two are set so it fires at 6:25 PT in both PST and PDT; the code only sends when it is really 6:25 in Los Angeles.

const WEBULL_URLS = (rankType) => [
  `https://quotes-gw.webullfintech.com/api/wlas/ranking/topGainers?regionId=6&rankType=${rankType}&pageIndex=1&pageSize=30`,
  `https://quotes-gw.webullfintech.com/api/bgw/market/topGainers?regionId=6&rankType=${rankType}&pageIndex=1&pageSize=30`,
];
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36", Accept: "application/json" };

const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : null; };

async function getJSON(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(url.split("?")[0] + " " + r.status);
  return r.json();
}

function parseWebull(j) {
  const arr = Array.isArray(j) ? j : (j && (j.data || j.list)) || [];
  const out = [];
  for (const x of arr) {
    const t = (x && x.ticker) || x || {}, v = (x && x.values) || x || {};
    const sym = String(t.symbol || t.disSymbol || "").toUpperCase();
    if (!/^[A-Z]{1,5}$/.test(sym)) continue;
    let ratio = num(v.changeRatio ?? t.changeRatio);
    out.push({
      sym, name: String(t.name || t.disName || "").slice(0, 28),
      wbPct: ratio === null ? null : ratio * 100,
      wbPrice: num(v.price ?? v.close ?? t.close ?? t.price),
      wbVol: num(v.volume ?? t.volume),
    });
  }
  return out;
}

// Webull's pre-market gainers list (falls back to the regular day list, then Yahoo, so a text still goes out).
async function gainersList() {
  for (const rank of ["preMarket", "1d"]) {
    for (const u of WEBULL_URLS(rank)) {
      try {
        const rows = parseWebull(await getJSON(u));
        if (rows.length >= 3) return { src: rank === "preMarket" ? "Webull pre-market" : "Webull day gainers", rows };
      } catch (e) {}
    }
  }
  const j = await getJSON("https://query2.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=day_gainers&count=30");
  const q = (j.finance && j.finance.result && j.finance.result[0] && j.finance.result[0].quotes) || [];
  return { src: "Yahoo gainers (Webull unavailable)", rows: q.filter((x) => /^[A-Z]{1,5}$/.test(x.symbol || "")).map((x) => ({ sym: x.symbol, name: (x.shortName || "").slice(0, 28), wbPct: null, wbPrice: null, wbVol: null })) };
}

const etParts = (ms) => {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
};

// Real pre-market stats for one ticker from 1-minute bars (4:00-9:30 ET today).
async function premarketStats(sym) {
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1m&range=2d&includePrePost=true`);
  const r = j.chart && j.chart.result && j.chart.result[0];
  if (!r || !r.timestamp) return null;
  const q = r.indicators.quote[0], today = etParts(Date.now()).date;
  let prevClose = null, pmVol = 0, hi = null, lo = null, last = null, firstPm = null, n = 0;
  r.timestamp.forEach((ts, i) => {
    const e = etParts(ts * 1000), c = q.close[i];
    if (c == null) return;
    if (e.date < today && e.mins >= 570 && e.mins <= 960) prevClose = c;
    if (e.date === today && e.mins >= 240 && e.mins < 570) {
      n++; pmVol += q.volume[i] || 0; last = c; if (firstPm === null) firstPm = c;
      hi = hi === null ? q.high[i] : Math.max(hi, q.high[i]); lo = lo === null ? q.low[i] : Math.min(lo, q.low[i]);
    }
  });
  if (!n) return null;
  prevClose = prevClose ?? r.meta.chartPreviousClose ?? null;
  return { price: last, prevClose, pmVol, hi, lo, pct: prevClose ? (last / prevClose - 1) * 100 : null };
}

async function build() {
  const g = await gainersList();
  const pool = g.rows.slice(0, 20);
  const stats = await Promise.all(pool.map((r) => premarketStats(r.sym).catch(() => null)));
  const rows = pool.map((r, i) => {
    const s = stats[i];
    return {
      sym: r.sym, name: r.name,
      price: s ? s.price : r.wbPrice, pct: s && s.pct !== null ? s.pct : r.wbPct,
      vol: s ? s.pmVol : r.wbVol, hi: s && s.hi, lo: s && s.lo, prev: s && s.prevClose,
    };
  });
  return { src: g.src, byGain: rows.slice(0, 3), byVol: [...rows].filter((r) => r.vol).sort((a, b) => b.vol - a.vol).slice(0, 3), total: rows.length };
}

const px = (n) => (n === null || n === undefined ? "?" : "$" + (n < 1 ? n.toFixed(3) : n.toFixed(2)));
const pc = (n) => (n === null || n === undefined ? "?" : (n >= 0 ? "+" : "") + n.toFixed(1) + "%");
const vol = (n) => (!n ? "?" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(0) + "K" : String(Math.round(n)));

function line(r, i) {
  const range = r.lo != null && r.hi != null ? ` | PM range ${px(r.lo)}-${px(r.hi)}` : "";
  const prev = r.prev != null ? ` | Prev close ${px(r.prev)}` : "";
  return `${i + 1}) ${r.sym}${r.name ? " (" + r.name + ")" : ""}\n   ${px(r.price)} ${pc(r.pct)} | PM vol ${vol(r.vol)}${range}${prev}`;
}

export function format(d, when) {
  if (!d.byGain.length) return `Novion Trader ${when}: no pre-market movers found yet.`;
  return [
    `NOVION TRADER ${when} PT`,
    `TOP 3 PRE-MARKET GAINERS`,
    ...d.byGain.map(line),
    ``,
    `TOP 3 MOST VOLUME`,
    ...d.byVol.map(line),
    ``,
    `Source: ${d.src}. Not financial advice.`,
  ].join("\n");
}

async function sendSMS(env, body) {
  const need = ["TWILIO_SID", "TWILIO_TOKEN", "TWILIO_FROM", "ALERT_TO"].filter((k) => !env[k]);
  if (need.length) throw new Error("Missing secrets: " + need.join(", "));
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(env.TWILIO_SID + ":" + env.TWILIO_TOKEN), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: env.ALERT_TO, From: env.TWILIO_FROM, Body: body.slice(0, 1500) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Twilio " + r.status + ": " + (j.message || ""));
  return j.sid;
}

const laNow = () => {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { h: Number(p.hour), m: Number(p.minute), label: `${p.weekday} ${p.month} ${p.day} ${p.hour}:${p.minute}` };
};

export default {
  async scheduled(event, env, ctx) {
    const t = laNow();
    if (t.h !== 6 || t.m < 20 || t.m > 35) return; // the other DST cron fires an hour off; ignore it
    ctx.waitUntil((async () => {
      try { await sendSMS(env, format(await build(), t.label)); }
      catch (e) { try { await sendSMS(env, "Novion Trader alert failed: " + String(e.message).slice(0, 200)); } catch (_) {} }
    })());
  },
  // /run?key=ALERT_KEY            -> preview text (no SMS)
  // /run?key=ALERT_KEY&send=1     -> preview and send a real text now
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname !== "/run" || !env.ALERT_KEY || u.searchParams.get("key") !== env.ALERT_KEY) return new Response("Novion Trader Alerts", { status: 200 });
    try {
      const text = format(await build(), laNow().label);
      if (u.searchParams.get("send") === "1") await sendSMS(env, text);
      return new Response(text + (u.searchParams.get("send") === "1" ? "\n\n[sent]" : "\n\n[preview only]"), { headers: { "content-type": "text/plain" } });
    } catch (e) { return new Response("Error: " + e.message, { status: 500 }); }
  },
};

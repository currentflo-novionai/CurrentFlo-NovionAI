// novion-training-data: public, read-only. Fixed SELECTs only. No chat, memory, file or trade text is ever read out.
const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const N = v => Number(v || 0).toLocaleString("en-US");
const T = v => new Date(v).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " PT";
async function page(db) {
  const q = async s => (await db.prepare(s).all()).results;
  const [feeds, kinds, mem, refl, runs, alerts, views] = await Promise.all([
    q("SELECT project, COUNT(*) n, SUM(thought) s FROM events GROUP BY project ORDER BY n DESC"),
    q("SELECT kind, COUNT(*) n FROM events GROUP BY kind ORDER BY n DESC"),
    q("SELECT project, COUNT(*) n FROM memories WHERE active=1 GROUP BY project ORDER BY n DESC"),
    q("SELECT COUNT(*) n FROM reflections"),
    q("SELECT kind, detail, ts FROM runs WHERE ok=1 ORDER BY id DESC LIMIT 12"),
    q("SELECT text, ts FROM events WHERE source='macro_alerts' AND instr(text,' NEWS:')=0 ORDER BY id DESC LIMIT 8"),
    q("SELECT text, ts FROM events WHERE source='macro_debates' ORDER BY id DESC LIMIT 3"),
  ]);
  const total = feeds.reduce((a, r) => a + r.n, 0), studied = feeds.reduce((a, r) => a + (r.s || 0), 0), memories = mem.reduce((a, r) => a + r.n, 0);
  const max = Math.max(1, ...feeds.map(r => r.n));
  const H = Math.max(360, feeds.length * 36 + 30), mid = H / 2;
  const map = feeds.map((r, i) => { const y = 22 + i * (H - 44) / Math.max(1, feeds.length - 1); return '<path d="M190,' + y + 'C330,' + y + ' 330,' + mid + ' 470,' + mid + '" fill="none" stroke="#22d3ee" stroke-opacity=".35" stroke-width="' + (1 + 13 * Math.sqrt(r.n / max)) + '"/><text x="180" y="' + (y + 4) + '" text-anchor="end">' + E(r.project) + '</text>'; }).join("");
  const svg = '<svg viewBox="0 0 700 ' + H + '" role="img" aria-label="Projects feeding the brain">' + map + '<path d="M530,' + mid + 'H600" stroke="#34d399" stroke-width="4"/><circle cx="500" cy="' + mid + '" r="38" fill="#0b1416" stroke="#22d3ee" stroke-width="3"/><text x="500" y="' + (mid + 4) + '" text-anchor="middle">Brain</text><text x="610" y="' + (mid - 2) + '">' + N(memories) + '</text><text x="610" y="' + (mid + 14) + '">memories</text></svg>';
  const card = (a, b) => '<div class="card">' + a + '<b>' + b + '</b></div>';
  const rows = list => list.length ? list.map(x => '<div class="row">' + x + '</div>').join("") : '<div class="row">Nothing yet.</div>';
  const view = v => { const m = v.text.match(/"summary":"((?:[^"\\\\]|\\\\.)*)/), g = v.text.match(/"regime":"([^"]*)"/); return m ? E(T(v.ts)) + (g ? " · " + E(g[1]) : "") + "<br>" + E(m[1]) : null; };
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Novion Training Data: what the Novion brain is learning</title><meta name="description" content="What the Novion brain is collecting and how it learns: public totals and market data, with nothing personal and no API keys."><link rel="canonical" href="https://novion.currentflo.com/training-data"><meta property="og:title" content="Novion Training Data"><meta property="og:description" content="What the Novion brain is collecting and how it learns: public totals and market data, with nothing personal and no API keys."><meta property="og:image" content="https://novion.currentflo.com/assets/nv-og.png"><meta name="twitter:card" content="summary_large_image"><style>body{margin:0;background:#050808;color:#e6f4f4;font:16px/1.5 system-ui,sans-serif}main{max-width:880px;margin:auto;padding:24px 16px}a{color:#22d3ee}h1{margin:8px 0}h2{margin-top:36px;color:#22d3ee;font-size:19px}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.card{border:1px solid #17333a;border-radius:12px;padding:14px;background:#0b1416}.card b{display:block;font-size:26px}.row{border-bottom:1px solid #17333a;padding:8px 0;overflow-wrap:anywhere}svg{width:100%}svg text{fill:#e6f4f4;font-size:13px}.bar{height:8px;background:#22d3ee;border-radius:4px;min-width:2px}small{color:#8fb3b8}</style></head><body><main>'
    + '<a href="/">← Novion</a><h1>Training Data</h1><p>What the Novion brain is collecting and how it learns. This page shows totals and public market data only.</p>'
    + '<div style="margin:0 0 20px"><iframe src="https://currentflo.com/brain?view=display" title="Interactive 3D view of the Novion brain" style="display:block;width:100%;height:78vh;min-height:520px;border:1px solid rgba(46,230,255,.3);border-radius:20px;background:#02060b;box-shadow:0 0 60px rgba(46,230,255,.18)"></iframe></div>'
    + '<div class="g">' + card("Items collected", N(total)) + card("Items studied", N(studied)) + card("Memories formed", N(memories)) + card("Self-reviews", N(refl[0]?.n)) + '</div>'
    + '<h2>The brain map</h2>' + svg
    + '<h2>How it learns</h2><div class="g"><div class="card">1. Collect: every 10 minutes it copies new items and scrubs patterns that look like keys.</div><div class="card">2. Study: every 90 minutes it reads up to 40 items from one project.</div><div class="card">3. Remember: it writes short memories, each with a confidence score.</div><div class="card">4. Reflect: once a day it re-grades what it believes.</div></div>'
    + '<h2>Studied vs collected</h2>' + rows(feeds.map(r => E(r.project) + " <small>" + N(r.s) + " of " + N(r.n) + '</small><div class="bar" style="width:' + (100 * r.n / max) + '%"></div>'))
    + '<h2>Types of data</h2><div class="g">' + kinds.map(k => card(E(k.kind), N(k.n))).join("") + '</div>'
    + '<h2>Recent learning activity</h2>' + rows(runs.map(r => E(T(r.ts)) + " · " + E(r.kind) + " · " + E(r.detail)))
    + '<h2>Latest market alerts</h2>' + rows(alerts.map(a => E(T(a.ts)) + " · " + E(a.text)))
    + '<h2>Latest macro views (AI generated)</h2>' + rows(views.map(view).filter(Boolean))
    + '<p><small>Automated output, may be wrong. Not financial advice. Updates about every 10 minutes.</small></p></main></body></html>';
}
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.pathname.replace(/\/$/, "") !== "/training-data") return new Response("Not found", { status: 404 });
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const key = new Request(u.origin + "/training-data?v=display");
    let res = await caches.default.match(key);
    if (!res) {
      try { res = new Response(await page(env.BRAIN), { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "public, max-age=600", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-src https://currentflo.com", "x-content-type-options": "nosniff" } }); }
      catch (e) { return new Response("Temporarily unavailable", { status: 503 }); }
      ctx.waitUntil(caches.default.put(key, res.clone()));
    }
    return res;
  }
};

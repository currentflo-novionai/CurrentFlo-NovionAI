// INFINITY MODEL BRIDGE (v3: the ∞-gram switch now starts OFF; the brain's own instant recall does zero-token answers) — wraps the existing Infinity AI worker (infinity.js, unchanged).
// Connects the self-hosted Infinity PyTorch model (1B / 900B) to the shared D1 brain.
//   GET  /infinity/model            status (public)
//   POST /infinity/model/register   {url}  -> route generation to your GPU box (url:null to unplug)
//   GET  /infinity/train?limit=500  brain -> training texts for infinity.py
//   POST /infinity/learned          {samples:[{text,score}]} -> model's best outputs back into the brain
//   POST /infinity/generate         {prompt,max} -> local Infinity model, falls back to gpt-oss-120b
// Admin routes need header  x-admin-key: <ADMIN_KEY>
import app from "./infinity.js";
import { stem, chatPairs, skills, teach, logGap, fillGaps } from "./brain.js";

const FALLBACK = "@cf/openai/gpt-oss-120b";
const j = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const isAdmin = (req, env) => !!env.ADMIN_KEY && req.headers.get("x-admin-key") === env.ADMIN_KEY;

async function getUrl(env) {
  const r = await env.DB.prepare("SELECT value FROM meta WHERE key='local_model_url'").first();
  return r && r.value ? r.value : null;
}

function aiText(r) {
  if (!r) return "";
  if (typeof r.response === "string") return r.response;
  const msg = (r.output || []).find(o => o.type === "message");
  return msg?.content?.map(c => c.text || "").join("") || "";
}

// ---------------- Infinity ∞-gram model: runs ON the Worker, learns from the D1 brain, zero AI tokens ----------
// Word-level unbounded n-gram: retrieve the closest remembered question, then keep extending with the
// LONGEST context that appears anywhere in the brain. More memories = smarter. Rebuilt every 10 min.
let MODEL = null;
const words = s => String(s).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
const norm = w => w.toLowerCase().replace(/[^a-z0-9']/g, "");

async function infinityModel(env) {
  if (MODEL && Date.now() - MODEL.at < 600e3) return MODEL;
  const texts = [...await trainTexts(env, 400), ...await chatPairs(env).catch(() => [])];
  const toks = [], qs = [];
  for (const t of texts) {
    const w = words(t); let ans = -1;
    for (let i = 0; i < w.length; i++) if (w[i] === "Infinity:") { ans = toks.length + i + 1; break; }
    if (ans > 0) qs.push({ pos: ans, q: new Set(w.slice(1, ans - toks.length - 1).map(x => stem(norm(x)))) });
    toks.push(...w, "<END>");
    if (toks.length > 25000) break;
  }
  const idx = new Map();
  toks.forEach((w, i) => { const k = norm(w); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(i); });
  const df = new Map(); for (const q of qs) for (const w of q.q) df.set(w, (df.get(w) || 0) + 1);
  const idf = w => Math.log(1 + qs.length / (df.get(w) || qs.length));
  return (MODEL = { toks, idx, qs, idf, texts: texts.length, at: Date.now() });
}

function infinityGenerate(M, prompt, max = 90) {
  const pw = new Set(words(prompt).map(x => stem(norm(x))).filter(w => w.length > 2));
  let best = null, bs = 0;                                      // RECALL: closest remembered question
  for (const q of M.qs) { let s = 0; for (const w of pw) if (q.q.has(w)) s += M.idf(w); if (s > bs) { bs = s; best = q; } }
  if (!best || bs < 0.5) return { text: "", recall: bs };
  const out = [M.toks[best.pos]].filter(w => w !== "<END>");
  let at = best.pos;
  while (out.length < max) {                                     // EXTEND with the longest matching context
    let next = null;
    for (let k = Math.min(8, out.length); k >= 1 && !next; k--) {
      const ctx = out.slice(-k).map(norm), cand = [];
      for (const p of M.idx.get(ctx[k - 1]) || []) {
        let ok = true; for (let j = 1; j < k; j++) if (norm(M.toks[p - j] || "") !== ctx[k - 1 - j]) { ok = false; break; }
        if (ok && p + 1 < M.toks.length) cand.push(p + 1);
        if (cand.length > 40) break;
      }
      if (cand.length) { const c = cand.includes(at + 1) && Math.random() < 0.7 ? at + 1 : cand[Math.floor(Math.random() * cand.length)]; next = c; }
    }
    if (next == null || M.toks[next] === "<END>" || M.toks[next] === "User:") break;
    out.push(M.toks[next]); at = next;
  }
  return { text: out.join(" "), recall: bs };
}

async function infinityChat(env, prompt, polish) {
  const M = await infinityModel(env);
  const sk = skills(prompt) || await teach(env, prompt);
  if (sk && /^(Learned|Forgot)/.test(sk)) MODEL = null;
  const g = sk ? { text: sk, recall: 99 } : infinityGenerate(M, prompt);
  if (!sk && g.recall < 1) await logGap(env, prompt);
  const res = { draft: g.text || "(Infinity has no memory close to that yet — it learns as the brain grows.)",
                model: `Infinity ∞-gram (on-Worker, ${M.toks.length} tokens from ${M.texts} brain texts)`, recall: g.recall };
  if (polish) {
    const r = await env.AI.run(FALLBACK, { reasoning: { effort: "low" },
      input: `You are Infinity. Question: ${prompt}\nInfinity's own model drafted: "${res.draft}"\nGive the final answer, keeping anything correct from the draft. Be concise.` });
    res.answer = aiText(r); res.polished_by = FALLBACK;
  }
  try {                                                          // feed the AGI loop: it reflects on these later
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO chat(conv,role,content,created_at) VALUES('infinity-model','user',?,?)").bind(prompt, now),
      env.DB.prepare("INSERT INTO chat(conv,role,content,used,created_at) VALUES('infinity-model','assistant',?,'infinity-ngram',?)").bind(res.answer || res.draft, now + 1),
    ]);
  } catch (e) {}
  return res;
}

const PAGE = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Infinity Model</title>
<style>body{font:16px system-ui;max-width:720px;margin:auto;padding:12px;background:#0b0b10;color:#eee}#log div{margin:10px 0;padding:10px;border-radius:10px;background:#1a1a24;white-space:pre-wrap}
.u{background:#2a3a5a!important}small{color:#9a9}form{display:flex;gap:6px}input[type=text]{flex:1;padding:10px;border-radius:8px;border:0}button{padding:10px 14px;border-radius:8px;border:0;background:#6c5ce7;color:#fff}</style>
<h2>∞ Infinity Model</h2><small id=st>loading…</small><div id=log></div>
<form id=f><input type=text id=q placeholder="Ask Infinity…" autocomplete=off><button>Send</button></form>
<script>
const log=document.getElementById('log'),add=(t,c)=>{const d=document.createElement('div');d.className=c||'';d.textContent=t;log.appendChild(d);scrollTo(0,1e9);return d};
fetch('/infinity/model').then(r=>r.json()).then(d=>st.textContent='Model: Infinity ∞-gram on Cloudflare'+(d.local_model?' + your GPU model':'')+' · learns from every chat \u00b7 teach it: teach: question => answer');
f.onsubmit=async e=>{e.preventDefault();const q=document.getElementById('q').value.trim();if(!q)return;document.getElementById('q').value='';add(q,'u');const w=add('thinking…');
try{const d=await (await fetch('/infinity/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:q,polish:false})})).json();
w.textContent=(d.answer?d.answer+'\\n\\n':'')+'— Infinity model draft: '+d.draft+'\\n['+d.model+(d.polished_by?' → polished by '+d.polished_by:'')+']';}catch(x){w.textContent='error: '+x}}
</script>`;

// ---------------- main chat page integration ----------------
// Injects an "∞ Infinity model" switch into the original page. When ON, /v1/chat is answered by
// the Infinity model (draft) + gpt-oss-120b (polish), in the same conversation the page already uses.
const INJECT = `<style>#infsw{position:fixed;top:10px;right:10px;z-index:9999;padding:7px 12px;border-radius:999px;border:1px solid #6c5ce7;
font:600 13px system-ui;cursor:pointer;background:#6c5ce7;color:#fff}#infsw.off{background:transparent;color:#6c5ce7}</style>
<button id=infsw title="Answer with the Infinity model">∞ Infinity model: ON</button><script>(function(){
var k='infinity_model',on=localStorage.getItem(k)==='1',b=document.getElementById('infsw');
function paint(){b.textContent='∞ Infinity model: '+(on?'ON':'OFF');b.className=on?'':'off'}paint();
b.onclick=function(){on=!on;localStorage.setItem(k,on?'1':'0');paint()};
var f=window.fetch;window.fetch=function(u,o){if(on&&String(u)==='/v1/chat'&&o){o=Object.assign({},o);o.headers=Object.assign({},o.headers,{'x-infinity-model':'1'})}return f.call(this,u,o)};
})()</script>`;

async function infinityPageChat(env, b) {
  const msg = String(b.message || "").slice(0, 2000), conv = b.conversation_id || crypto.randomUUID();
  const M = await infinityModel(env);
  const sk = skills(msg) || await teach(env, msg);
  if (sk && /^(Learned|Forgot)/.test(sk)) MODEL = null;
  const g = sk ? { text: sk, recall: 99 } : infinityGenerate(M, msg);
  if (!sk && g.recall < 1) await logGap(env, msg);
  const answer = g.text || "I don't have a memory close to that yet. I learn as my brain grows. Turn the \u221e button OFF to ask the full brain.";
  const now = Date.now();
  try { await env.DB.batch([
    env.DB.prepare("INSERT INTO chat(conv,role,content,created_at) VALUES(?,?,?,?)").bind(conv, "user", msg, now),
    env.DB.prepare("INSERT INTO chat(conv,role,content,used,created_at) VALUES(?,?,?,?,?)").bind(conv, "assistant", answer, "infinity-model", now + 1)]); } catch (e) {}
  return { reply: answer + "\n\n---\n*\u221e Infinity model only (" + M.texts + " brain texts, no gpt-oss)*", conversation_id: conv, message_id: null };
}

async function generate(env, prompt, max = 256) {
  const url = await getUrl(env);
  if (url) {
    try {
      const r = await fetch(url.replace(/\/$/, "") + "/generate", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt, max }), signal: AbortSignal.timeout(25000),
      });
      if (r.ok) { const d = await r.json(); if (d.text) return { text: d.text, by: "infinity-model" }; }
    } catch (e) { /* GPU box offline -> fall back */ }
  }
  const r = await env.AI.run(FALLBACK, { input: prompt, reasoning: { effort: "low" } });
  return { text: aiText(r), by: FALLBACK };
}

async function trainTexts(env, limit) {
  const all = (sql) => env.DB.prepare(sql).bind(limit).all().then(r => r.results || []);
  const [mem, pairs, lessons, corpus] = await Promise.all([
    all("SELECT q,a FROM memories ORDER BY weight DESC LIMIT ?"),
    all("SELECT q,a FROM pairs ORDER BY weight DESC LIMIT ?"),
    all("SELECT text FROM lessons WHERE archived=0 ORDER BY weight DESC LIMIT ?"),
    all("SELECT text FROM corpus ORDER BY id DESC LIMIT ?"),
  ]);
  return [
    ...mem.map(r => `User: ${r.q}\nInfinity: ${r.a}`),
    ...pairs.map(r => `User: ${r.q}\nInfinity: ${r.a}`),
    ...lessons.map(r => `Lesson: ${r.text}`),
    ...corpus.map(r => r.text),
  ];
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    const p = u.pathname.replace(/\/+$/, "") || "/";
    if (p === "/infinity") return new Response(PAGE, { headers: { "content-type": "text/html;charset=utf-8" } });
    if (p === "/v1/chat" && req.method === "POST" && req.headers.get("x-infinity-model") === "1") {
      const b = await req.clone().json().catch(() => ({}));
      if (typeof b.message === "string" && b.message.trim() && !b.message.trim().startsWith(">")) {
        try { return j(await infinityPageChat(env, b)); } catch (e) { /* fall through to the original brain */ }
      }
    }
    if (p === "/" && req.method === "GET") {
      const res = await app.fetch(req, env, ctx);
      if (!(res.headers.get("content-type") || "").includes("text/html")) return res;
      return new HTMLRewriter().on("body", { element(el) { el.append(INJECT, { html: true }); } }).transform(res);
    }
    if (!p.startsWith("/infinity/")) return app.fetch(req, env, ctx);
    if (p === "/infinity/chat" && req.method === "POST") {
      const { prompt = "", polish = true } = await req.json().catch(() => ({}));
      if (!String(prompt).trim()) return j({ error: "empty prompt" }, 400);
      return j(await infinityChat(env, String(prompt).slice(0, 2000), false));
    }

    if (p === "/infinity/model" && req.method === "GET") {
      return j({ local_model: !!(await getUrl(env)), fallback: FALLBACK, sizes: ["tiny", "tiny-moe", "1b", "900b"] });
    }
    if (!isAdmin(req, env)) return j({ error: "admin key required (x-admin-key header)" }, 401);

    if (p === "/infinity/model/register" && req.method === "POST") {
      const { url } = await req.json();
      if (url && !/^https:\/\//.test(url)) return j({ error: "url must be https" }, 400);
      await env.DB.prepare("INSERT INTO meta(key,value) VALUES('local_model_url',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
        .bind(url || "").run();
      return j({ ok: true, local_model: !!url });
    }
    if (p === "/infinity/train" && req.method === "GET") {
      const limit = Math.min(+u.searchParams.get("limit") || 500, 2000);
      return j({ texts: await trainTexts(env, limit) });
    }
    if (p === "/infinity/learned" && req.method === "POST") {
      const { samples = [] } = await req.json();
      const now = Date.now();
      const rows = samples.slice(0, 20).filter(s => s && s.text);
      if (rows.length) await env.DB.batch(rows.map(s =>
        env.DB.prepare("INSERT INTO corpus(text,source,created_at) VALUES(?,?,?)")
          .bind(String(s.text).slice(0, 4000), `infinity-model:${(+s.score || 0).toFixed(3)}`, now)));
      return j({ ok: true, stored: rows.length });
    }
    if (p === "/infinity/generate" && req.method === "POST") {
      const { prompt = "", max = 256 } = await req.json();
      return j(await generate(env, String(prompt).slice(0, 8000), Math.min(+max || 256, 1024)));
    }
    return j({ error: "not found" }, 404);
  },

  async scheduled(ev, env, ctx) {
    if (app.scheduled) await app.scheduled(ev, env, ctx);
    ctx.waitUntil(fillGaps(env, FALLBACK, aiText).then(() => { MODEL = null; }).catch(() => {}));   // original AGI loop keeps running every 10 min
  },
};

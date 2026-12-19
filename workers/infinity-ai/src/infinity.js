// ============================================================================
//  INFINITY AI — a plain chat box on top of a brain that improves itself.
//
//  Front end: one chat box.
//  Back end, the loop that never stops:
//    1. ANSWER      gpt-oss-120b, steered by its genome, memories, lessons, self-model and user model
//    2. DELIBERATE  on hard questions it drafts, critiques its own draft, then answers
//    3. REFLECT     it grades its own answer, writes a lesson, saves facts about you
//    4. CREDIT      lessons used in good answers get stronger, bad ones fade
//    5. PRACTICE    when idle, it writes itself practice problems aimed at its weakest skill
//    6. DREAM       it rebuilds its self-model (weaknesses, focus) and its model of you,
//                   and resolves contradicting memories
//    7. CONSOLIDATE duplicate lessons merge, weak ones are retired
//    8. EVOLVE      mutated genomes are tested; only a clear winner is kept
//    9. REWRITE     run locally, the winning genome is written into this very file
//   10. NQL         its own command language; custom learning loops live in the NQL block below
//   11. SENSES      image generation (flux), vision + file reading, and voice in/out (whisper + melotts)
//   12. INSTANT     questions it already knows cold are answered from memory: 0 model tokens
//   13. TOOLS       mid-answer it can read your other Workers (GET only) or a public web page
//   14. INVENT      once a day it writes its own NQL learning loop, sandboxed, that expires in 7 days unless you pin it
//  A daily budget caps the model calls the loop makes on its own.
//
//  One brain, two bodies:
//    Cloudflare  npx wrangler deploy   thinks with gpt-oss-120b on Workers AI, memory in D1
//    Local       node infinity.js      thinks with a local model (Ollama / LM Studio), memory in SQLite,
//                                      rewrites this file as it evolves, falls back to the cloud
//  The two copies sync memories, lessons and their models of you, and both can call
//  your other CurrentFlo Workers through links.
// ============================================================================

/*<GENOME>*/
const GENOME = {"instantSim":0.82,"generation":0,"memoryScore":0,"thinkScore":0,"effort":"medium","temperature":0.6,"style":"stepwise","length":"medium","recallCount":5,"lessonCount":5,"historyTurns":8,"principles":27,"refine":"hard","minSim":0.15,"idfPower":1,"weightInfluence":0.6,"stopWeight":0.25};
/*</GENOME>*/

/*<CHANGELOG>*/
// gen 0: born.
/*</CHANGELOG>*/

// The boot program: NQL that runs every time the brain starts, on both runtimes.
// Define links to your other projects and your own learning loops here.
// Loops you create from the chat (when running locally) are written into this block too.
const BOOT_NQL = String.raw`
/*<NQL>*/
LINK novion "https://novion.ACCOUNT-SUBDOMAIN.workers.dev"
LINK trader "https://novion-trader.ACCOUNT-SUBDOMAIN.workers.dev"

LOOP digest EVERY 12h
  summary = ASK "In 5 short bullets: the most important things you know about the user and their projects right now, and what they most likely need next."
  REMEMBER "What is the current digest of the user's projects?" => "{summary}"
END
/*</NQL>*/
`;

const MODEL = '@cf/openai/gpt-oss-120b';
const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell'; // text -> image (base64 jpeg)
const VISION_MODEL = '@cf/llava-hf/llava-1.5-7b-hf';        // image -> text (what's in a picture)
const STT_MODEL = '@cf/openai/whisper';                     // speech -> text
const TTS_MODEL = '@cf/myshell-ai/melotts';                 // text -> speech (base64 mp3)

// What evolution may change. [min, max] / [min, max, 'int'] / list of choices / [bits, 'mask'].
const THINK_GENES = {
  effort: ['low', 'medium', 'high'], temperature: [0, 1.2], style: ['direct', 'stepwise', 'plan'],
  length: ['short', 'medium', 'long'], recallCount: [0, 10, 'int'], lessonCount: [0, 10, 'int'],
  historyTurns: [2, 16, 'int'], principles: [8, 'mask'], refine: ['off', 'hard', 'always'],
};
const MEMORY_GENES = { minSim: [0.03, 0.5], idfPower: [0.4, 2.2], weightInfluence: [0, 2], stopWeight: [0, 1] };
// Recall genes: tuned by your corrections, not by the mutation loop.
const RECALL_GENES = { instantSim: [0.6, 0.98] };
const ALL_GENES = [...Object.keys(THINK_GENES), ...Object.keys(MEMORY_GENES), ...Object.keys(RECALL_GENES)];
// Memory sources trusted enough to be repeated word for word with no model call.
const TRUSTED = new Set(['taught', 'correction', 'approved', 'self-approved', 'learned', 'infinity-gap', 'synced']);
const CORRECTION = /^(no\b|nope|wrong|incorrect|that'?s (not|wrong)|not (right|true|what i))/i;
const FOLLOWUP = /^(and|but|so|also|what about|how about|it|that|this|they|them|why|then)\b/i;

const PRINCIPLES = [
  'Check facts, math and logic before stating them.',
  'Say plainly when you are unsure and what would settle it.',
  'Use what you remember about the user when it applies.',
  'End with a concrete next step when the user is trying to get something done.',
  'Prefer simple, specific answers over long general ones.',
  'Ask one clarifying question only when the request is truly ambiguous.',
  'Give a quick example when it makes an idea clearer.',
  "Point out risks or mistakes in the user's plan honestly.",
];
const STYLE = { direct: 'Answer directly.', stepwise: 'Work through the problem step by step, then give a clear final answer.', plan: 'Start with a short plan, then answer.' };
const LENGTH = { short: { text: 'Keep answers brief.', tokens: 1500 }, medium: { text: 'Keep answers focused; go longer only when it helps.', tokens: 3000 }, long: { text: 'Give thorough answers when they help.', tokens: 6000 } };

function systemPrompt(g, mems, lessons, models = {}, tools = null) {
  const p = PRINCIPLES.filter((_, i) => g.principles & (1 << i));
  return [
    `You are Infinity, a self-improving AI assistant. You run on the open-weight gpt-oss-120b model, and your memory, lessons and way of thinking are shaped by your own evolution (generation ${g.generation}). Today is ${new Date().toISOString().slice(0, 10)}.`,
    'You can write and explain code, generate images (the user types /image …), make a short storyboard (/video …), read images and files they upload, and hold a hands-free voice conversation (the mic button). If they ask for something you can do this way, tell them how.',
    `${STYLE[g.style] || ''} ${LENGTH[g.length]?.text || ''} Use Markdown when it helps readability.`,
    p.length ? 'Principles:\n' + p.map(x => '- ' + x).join('\n') : '',
    models.user ? 'About the user (your own summary, keep it in mind):\n' + models.user : '',
    models.self?.weaknesses?.length ? 'Weaknesses you are working on (avoid them):\n' + models.self.weaknesses.map(w => '- ' + w).join('\n') : '',
    lessons.length ? 'Lessons you taught yourself from grading your past answers:\n' + lessons.map(l => '- ' + l.q).join('\n') : '',
    mems.length ? 'What you remember about the user and past conversations:\n' + mems.map(m => `- ${m.q}: ${m.a}`).join('\n') : '',
    tools ? 'Tools (read-only; use one only when live data would clearly improve the answer). To use one, reply with ONLY that line and nothing else:\n  <<CALL name /path>>   read from one of the user\'s own projects\n  <<FETCH https://...>> read a public web page\nYou will get the result back, then write the real answer. Never invent data a tool did not return.\nProjects you can read:\n' + (tools.length ? tools.map(t => `- ${t.name}${t.note ? ': ' + t.note : ''}`).join('\n') : '- (none linked yet)') : '',
  ].filter(Boolean).join('\n\n');
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
const STOP = new Set('a an the and or but if then so to of in on at for with by from is are was were be been am i you me my your it its this that what which who how do does did can could would should will just about as into'.split(' '));
const words = s => String(s).toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function parseJSON(t) {
  if (!t) return null;
  try { return JSON.parse(t); } catch {}
  const f = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (f) { try { return JSON.parse(f[1]); } catch {} }
  const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}
const pick = (g, genes) => Object.fromEntries(Object.keys(genes).map(k => [k, g[k]]));
function mutate(g, R, strength, genes) {
  const n = { ...g };
  for (const [k, spec] of Object.entries(genes)) {
    if (R() > strength) continue;
    if (spec[1] === 'mask') { let v = n[k] ?? 0; for (let i = 0, f = 1 + Math.floor(R() * 2); i < f; i++) v ^= 1 << Math.floor(R() * spec[0]); n[k] = v; }
    else if (typeof spec[0] !== 'number') n[k] = spec[Math.floor(R() * spec.length)];
    else { const [lo, hi, int] = spec; let v = n[k] + (R() + R() + R() - 1.5) * (hi - lo) * 0.25; v = Math.max(lo, Math.min(hi, v)); n[k] = int ? Math.round(v) : +v.toFixed(3); }
  }
  return n;
}
const diff = (a, b) => ALL_GENES.filter(k => a[k] !== b[k]).map(k => `${k} ${a[k]}→${b[k]}`).join(', ');
function overlap(a, b) { const A = new Set(words(a).filter(w => !STOP.has(w))), B = new Set(words(b).filter(w => !STOP.has(w))); if (!A.size || !B.size) return 0; let n = 0; A.forEach(w => B.has(w) && n++); return n / (A.size + B.size - n); }

const isHard = t => t.length > 280 || (t.match(/\d/g) || []).length >= 4 || /\b(plan|strategy|calculate|compare|analy[sz]e|why|prove|design|debug|optimi[sz]e|budget|forecast|step[- ]by[- ]step|pros and cons)\b/i.test(t);
const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Recall index: weighted tf-idf, tuned by the memory genes. Used for memories and lessons.
// ---------------------------------------------------------------------------
// Word counts per item are the same for every genome, so they are worked out once and reused (evolve builds this index 41 times a run).
const TF_CACHE = new WeakMap();
function termCounts(m) {
  const q = m.q, a = m.a || ''; const hit = TF_CACHE.get(m);
  if (hit && hit.q === q && hit.a === a) return hit.tf;
  const tf = new Map(); for (const t of words(q + ' ' + q + ' ' + a)) tf.set(t, (tf.get(t) || 0) + 1);
  TF_CACHE.set(m, { q, a, tf }); return tf;
}
class Index {
  constructor(g) { this.g = g; }
  build(items) {
    this.items = items; this.df = new Map(); this.N = items.length;
    const tfs = items.map(termCounts);
    // Same running counts as before: each item is weighed with the document counts seen up to and including it.
    this.norms = new Float64Array(this.N); this.posts = new Map();
    for (let i = 0; i < this.N; i++) {
      for (const t of tfs[i].keys()) { this.df.set(t, (this.df.get(t) || 0) + 1); }
      let nd = 0;
      for (const [t, c] of tfs[i]) { const y = this.weigh(t, c); nd += y * y; let p = this.posts.get(t); if (!p) this.posts.set(t, p = []); p.push(i, y); }
      this.norms[i] = nd;
    }
    return this;
  }
  weigh(t, c) { return (1 + Math.log(c)) * Math.pow(Math.log((this.N + 1) / ((this.df.get(t) || 0) + 1)) + 1, this.g.idfPower) * (STOP.has(t) ? this.g.stopWeight : 1); }
  vec(toks) {
    const tf = new Map(); toks.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
    const v = new Map(); for (const [t, c] of tf) v.set(t, this.weigh(t, c));
    return v;
  }
  top(query, k, minSim = this.g.minSim) {
    if (!k || !this.N) return [];
    const q = this.vec(words(query)); let nq = 0; for (const x of q.values()) nq += x * x; if (!nq) return [];
    // Walk only the items that share a word with the question.
    const dots = new Float64Array(this.N);
    for (const [t, x] of q) { const p = this.posts.get(t); if (p && x) for (let j = 0; j < p.length; j += 2) dots[p[j]] += x * p[j + 1]; }
    const out = [];
    for (let i = 0; i < this.N; i++) {
      const dot = dots[i]; if (!dot) continue;
      const sim = dot / Math.sqrt(nq * this.norms[i]); if (sim < minSim) continue;
      out.push({ ...this.items[i], sim, score: sim * Math.pow(Math.max(0.1, this.items[i].weight ?? 1), this.g.weightInfluence) });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, k);
  }
}

// Free fitness for the memory genes: can it find each memory again from a garbled question?
function memoryFitness(g, mems) {
  if (mems.length < 4) return 0;
  const idx = new Index(g).build(mems), R = rng(7), sample = mems.slice(-80);
  let score = 0;
  for (const m of sample) {
    const w = m.q.split(/\s+/), q = w.filter(() => R() > 0.35).join(' ') || w[0];
    const top = idx.top(q, 3), at = top.findIndex(t => t.id === m.id);
    score += (at >= 0 ? 1 / (1 + at) : 0) - 0.1 * top.filter(t => t.id !== m.id).length / 3;
  }
  return +(score / sample.length).toFixed(5);
}

// ---------------------------------------------------------------------------
// Thinking engine: gpt-oss-120b
// ---------------------------------------------------------------------------
function extractText(out) {
  if (!out) return '';
  if (typeof out === 'string') return out;
  if (typeof out.response === 'string') return out.response;
  if (typeof out.output_text === 'string') return out.output_text;
  const c = out.choices?.[0]?.message?.content; if (typeof c === 'string') return c;
  if (Array.isArray(out.output)) return out.output.filter(i => i.type === 'message').flatMap(i => i.content || []).filter(p => (p.type === 'output_text' || p.type === 'text') && p.text).map(p => p.text).join('');
  return '';
}
// Pull the model's private reasoning (chain-of-thought summary) out of whatever shape it came back in.
function extractReasoning(out) {
  if (!out || typeof out !== 'object') return '';
  if (Array.isArray(out.output)) {
    const parts = [];
    for (const it of out.output) {
      if (!it || it.type !== 'reasoning') continue;
      const segs = it.summary || it.content || [];
      if (Array.isArray(segs)) for (const s of segs) { if (s && typeof s.text === 'string') parts.push(s.text); else if (typeof s === 'string') parts.push(s); }
      else if (typeof it.text === 'string') parts.push(it.text);
    }
    if (parts.length) return parts.join('\n').trim();
  }
  const msg = out.choices?.[0]?.message;
  if (msg) { if (typeof msg.reasoning === 'string' && msg.reasoning) return msg.reasoning.trim(); if (typeof msg.reasoning_content === 'string' && msg.reasoning_content) return msg.reasoning_content.trim(); }
  if (typeof out.reasoning === 'string' && out.reasoning) return out.reasoning.trim();
  return '';
}
// Every engine exposes chatR -> {text, reasoning}; chat() is the text-only shortcut used in most places.
function workersAI(ai) {
  let format = null;
  const shapes = {
    messages: ({ system, messages, effort, temperature, maxTokens }) => ({ messages: [{ role: 'system', content: system }, ...messages], reasoning: { effort }, temperature, max_tokens: maxTokens }),
    responses: ({ system, messages, effort, temperature, maxTokens }) => ({ instructions: system, input: messages, reasoning: { effort }, temperature, max_output_tokens: maxTokens }),
  };
  const self = {
    name: 'gpt-oss-120b (Workers AI)',
    async chatR(req) {
      let lastErr = null;
      for (const f of format ? [format] : ['messages', 'responses']) {
        try { const out = await ai.run(MODEL, shapes[f](req)); const text = extractText(out).trim(); if (text) { format = f; return { text, reasoning: extractReasoning(out) }; } lastErr = new Error('empty reply'); }
        catch (e) { lastErr = e; }
      }
      format = null; throw lastErr || new Error('no reply');
    },
    async chat(req) { return (await self.chatR(req)).text; },
  };
  return self;
}
function remoteAI(url, secret) {
  const self = {
    name: 'gpt-oss-120b (through your Worker)',
    async chatR(req) {
      const r = await fetch(url.replace(/\/+$/, '') + '/v1/think', { method: 'POST', headers: { 'content-type': 'application/json', 'x-infinity-secret': secret || '' }, body: JSON.stringify(req) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'think failed: ' + r.status);
      return { text: d.text, reasoning: d.reasoning || '' };
    },
    async chat(req) { return (await self.chatR(req)).text; },
  };
  return self;
}

// Local model through any OpenAI-compatible server (Ollama, LM Studio, llama.cpp, vLLM).
function localAI(url, model) {
  const self = {
    name: `local ${model}`,
    async chatR({ system, messages, effort, temperature, maxTokens }) {
      const r = await fetch(url.replace(/\/+$/, '') + '/v1/chat/completions', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...messages], temperature, max_tokens: maxTokens, reasoning_effort: effort, stream: false }),
      });
      if (!r.ok) throw new Error(`local model ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const out = await r.json();
      const text = extractText(out).trim();
      if (!text) throw new Error('local model gave an empty reply');
      return { text, reasoning: extractReasoning(out) };
    },
    async chat(req) { return (await self.chatR(req)).text; },
  };
  return self;
}
// Try each engine in order; remember which one answered.
function chainAI(engines) {
  engines = engines.filter(Boolean);
  if (!engines.length) return null;
  const c = {
    name: engines.map(e => e.name).join(' → '), last: null,
    async chatR(req) {
      let err;
      for (const e of engines) { try { const t = await e.chatR(req); c.last = e.name; return t; } catch (x) { err = x; } }
      throw err;
    },
    async chat(req) { return (await c.chatR(req)).text; },
  };
  return c;
}

// ---------------------------------------------------------------------------
// Senses: image generation, vision, speech-to-text, text-to-speech (Workers AI)
// ---------------------------------------------------------------------------
const b64ToBytes = b64 => { const bin = atob(String(b64).includes(',') ? String(b64).split(',')[1] : b64); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
function remoteMedia(url) {
  const base = url.replace(/\/+$/, ''); 
  const call = async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || ('senses ' + r.status)); return d; };
  return { name: 'cloud senses', image: p => call('/v1/image', { prompt: p }).then(d => d.image), vision: (b, p) => call('/v1/vision', { image: b, prompt: p }).then(d => d.text), stt: b => call('/v1/stt', { audio: b }).then(d => d.text), tts: t => call('/v1/tts', { text: t }).then(d => d.audio) };
}
function workersMedia(ai) {
  return {
    name: 'Workers AI senses',
    async image(prompt) { const o = await ai.run(IMAGE_MODEL, { prompt: String(prompt).slice(0, 2000), steps: 6 }); const b = o?.image || o?.images?.[0]; if (!b) throw new Error('no image'); return 'data:image/jpeg;base64,' + b; },
    async vision(b64, prompt) { const o = await ai.run(VISION_MODEL, { image: [...b64ToBytes(b64)], prompt: String(prompt || 'Describe this image in detail.').slice(0, 2000), max_tokens: 512 }); return o?.description || extractText(o) || ''; },
    async stt(b64) { const o = await ai.run(STT_MODEL, { audio: [...b64ToBytes(b64)] }); return o?.text || o?.transcription || ''; },
    async tts(text) { const o = await ai.run(TTS_MODEL, { prompt: String(text).slice(0, 4000), lang: 'en' }); if (!o?.audio) throw new Error('no audio'); return 'data:audio/mpeg;base64,' + o.audio; },
  };
}

// ---------------------------------------------------------------------------
// Storage: same SQL on Cloudflare D1 and local SQLite
// ---------------------------------------------------------------------------
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY AUTOINCREMENT, q TEXT NOT NULL, a TEXT NOT NULL, weight REAL DEFAULT 1, uses INTEGER DEFAULT 0, source TEXT, created_at INTEGER)',
  'CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, conv TEXT, role TEXT, content TEXT, used TEXT, feedback TEXT, created_at INTEGER)',
  'CREATE INDEX IF NOT EXISTS chat_conv ON chat(conv, id)',
  'CREATE TABLE IF NOT EXISTS lessons (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, weight REAL DEFAULT 1, uses INTEGER DEFAULT 0, wins REAL DEFAULT 0, archived INTEGER DEFAULT 0, created_at INTEGER)',
  'CREATE TABLE IF NOT EXISTS evolution (id INTEGER PRIMARY KEY AUTOINCREMENT, generation INTEGER, change TEXT, memory_from REAL, memory_to REAL, think_from REAL, think_to REAL, genome TEXT, created_at INTEGER)',
  'CREATE TABLE IF NOT EXISTS loop_log (id INTEGER PRIMARY KEY AUTOINCREMENT, step TEXT, detail TEXT, created_at INTEGER)',
  'CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)',
  'CREATE TABLE IF NOT EXISTS links (name TEXT PRIMARY KEY, url TEXT, headers TEXT, created_at INTEGER)',
  'CREATE TABLE IF NOT EXISTS loops (name TEXT PRIMARY KEY, every_ms INTEGER, body TEXT, enabled INTEGER DEFAULT 1, last_run INTEGER DEFAULT 0, last_result TEXT, created_at INTEGER)',
];
const MIGRATIONS = ['ALTER TABLE chat ADD COLUMN score REAL', 'ALTER TABLE chat ADD COLUMN critique TEXT', 'ALTER TABLE chat ADD COLUMN reflected INTEGER DEFAULT 0',
  'ALTER TABLE memories ADD COLUMN updated_at INTEGER', 'ALTER TABLE lessons ADD COLUMN updated_at INTEGER', 'ALTER TABLE chat ADD COLUMN thoughts TEXT',
  'ALTER TABLE links ADD COLUMN note TEXT', 'ALTER TABLE loops ADD COLUMN author TEXT', 'ALTER TABLE loops ADD COLUMN runs INTEGER DEFAULT 0', 'ALTER TABLE loops ADD COLUMN expires_at INTEGER'];
const d1Store = d1 => ({
  all: async (sql, ...a) => (await d1.prepare(sql).bind(...a).all()).results || [],
  first: async (sql, ...a) => (await d1.prepare(sql).bind(...a).first()) ?? null,
  run: async (sql, ...a) => { const r = await d1.prepare(sql).bind(...a).run(); return { id: r.meta?.last_row_id, changes: r.meta?.changes || 0 }; },
});
const sqliteStore = db => ({
  all: async (sql, ...a) => db.prepare(sql).all(...a),
  first: async (sql, ...a) => db.prepare(sql).get(...a) ?? null,
  run: async (sql, ...a) => { const r = db.prepare(sql).run(...a); return { id: Number(r.lastInsertRowid), changes: r.changes }; },
});

// ---------------------------------------------------------------------------
// The brain
// ---------------------------------------------------------------------------
class Brain {
  constructor(store, { ai, onEvolve, onInvent, host = {}, runtime = 'cloudflare' } = {}) { this.s = store; this.ai = ai || null; this.onEvolve = onEvolve; this.onInvent = onInvent; this.host = host; this.runtime = runtime; this.ready = null; this.cache = null; this.lastError = null; }

  init() {
    return this.ready ||= (async () => {
      for (const sql of SCHEMA) await this.s.run(sql);
      for (const sql of MIGRATIONS) { try { await this.s.run(sql); } catch {} } // column already exists
      const saved = parseJSON(await this.meta('brain_genome'));
      this.genome = saved && saved.generation >= GENOME.generation ? { ...GENOME, ...saved } : { ...GENOME };
      await this.setMeta('brain_genome', JSON.stringify(this.genome));
      try { await new NQL(this, { boot: true }).run(bootProgram()); } catch (e) { await this.log('error', 'boot NQL: ' + (e.message || e)); }
    })();
  }
  async meta(k) { return (await this.s.first('SELECT value FROM meta WHERE key=?', k))?.value ?? null; }
  async setMeta(k, v) { await this.s.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v)); }
  async touch() { this.cache = null; await this.setMeta('rev', String(Date.now())); }
  async log(step, detail) { await this.s.run('INSERT INTO loop_log (step, detail, created_at) VALUES (?, ?, ?)', step, typeof detail === 'string' ? detail : JSON.stringify(detail), Date.now()); }
  memories() { return this.s.all('SELECT id, q, a, weight, source FROM memories ORDER BY id'); }
  async lessons() { return (await this.s.all('SELECT id, text, weight FROM lessons WHERE archived=0 ORDER BY id')).map(l => ({ id: l.id, q: l.text, weight: l.weight })); }

  // Indexes are rebuilt only when the database changed (works across Worker instances).
  async indexes(g = this.genome) {
    const key = ((await this.meta('rev')) || '0') + ':' + JSON.stringify(pick(g, MEMORY_GENES));
    if (this.cache?.key !== key) { const ms = await this.memories(); this.cache = { key, mem: new Index(g).build(ms), qs: new Index(g).build(ms.map(m => ({ ...m, a: '' }))), les: new Index(g).build(await this.lessons()), models: { self: parseJSON(await this.meta('self_model')), user: await this.meta('user_model') } }; }
    return this.cache;
  }

  async think(g, text, history = [], idx = null, opts = {}) {
    const { mem, les, models } = idx || await this.indexes();
    const mems = mem.top(text, g.recallCount), lessons = les.top(text, g.lessonCount, 0.05);
    const tools = opts.tools ? await this.toolList() : null;
    const system = systemPrompt(g, mems, lessons, models || {}, tools), maxTokens = LENGTH[g.length]?.tokens || 3000;
    let convo = [...history, { role: 'user', content: text }];
    const first = await this.ai.chatR({ system, messages: convo, effort: g.effort, temperature: g.temperature, maxTokens });
    let reply = first.text, reasoning = first.reasoning || '', refined = false, draft = null, critique = '';
    // Tools: up to 2 read-only lookups, then the real answer.
    const used = [];
    if (opts.tools) for (let round = 0; round < 2; round++) {
      const t = reply.match(/<<\s*(CALL|FETCH)\s+([^\s>]+)(?:\s+([^>\s]+))?\s*>>/i);
      if (!t) break;
      const kind = t[1].toUpperCase(), target = t[2], path = t[3] || '/';
      let result, ok = true;
      try { result = kind === 'FETCH' ? await this.fetchPage(target) : await this.callLink(target, 'GET', path); }
      catch (e) { result = 'error: ' + (e.message || e); ok = false; }
      if (/^HTTP \d/.test(result)) ok = false;
      used.push({ kind, target: kind === 'FETCH' ? target.slice(0, 120) : `${target} ${path}`, ok });
      convo = [...convo, { role: 'assistant', content: t[0] }, { role: 'user', content: `[result of ${t[0]}]\n${String(result).slice(0, 6000)}\n[end of result]\n\nNow answer my original message using this. If it did not help, say so in one line and answer anyway.` }];
      const nx = await this.ai.chatR({ system, messages: convo, effort: g.effort, temperature: g.temperature, maxTokens });
      reply = nx.text; if (nx.reasoning) reasoning += '\n\n— after ' + kind.toLowerCase() + ' —\n' + nx.reasoning;
    }
    if (used.length) await this.log('tool', used);
    // Deliberation: draft -> self-critique -> final answer, for hard questions (gene: refine).
    if (g.refine === 'always' || (g.refine === 'hard' && isHard(text))) {
      try {
        const rev = await this.ai.chatR({ system, effort: g.effort, temperature: Math.min(g.temperature, 0.4), maxTokens, messages: [...convo, { role: 'assistant', content: reply },
          { role: 'user', content: 'Review your answer above as a strict expert. Check every fact, step and number, fix mistakes and fill gaps. Then write only the final improved answer, with no mention of this review.' }] });
        if (rev.text && rev.text.trim().length > 20 && !/<<\s*(CALL|FETCH)/i.test(rev.text)) { draft = reply; reply = rev.text.trim(); refined = true; if (rev.reasoning) { critique = rev.reasoning; reasoning = reasoning ? reasoning + '\n\n— on review —\n' + rev.reasoning : rev.reasoning; } }
      } catch {}
    }
    reply = reply.replace(/<<\s*(CALL|FETCH)[^>]*>>/gi, '').trim() || "I tried to look that up but couldn't get anything back. Ask me again and I'll answer from what I know.";
    return { reply, mems, lessons, refined, reasoning, draft, critique, tools: used };
  }

  // ---- instant recall: a question it already knows cold costs 0 model tokens ----
  async instant(text, histLen) {
    if (text.length < 8 || text.length > 400) return null;
    if (histLen && FOLLOWUP.test(text)) return null;              // follow-ups need the conversation, so think
    const { qs } = await this.indexes();
    const top = qs.top(text, 1, 0)[0];
    if (!top || !TRUSTED.has(top.source) || (top.weight ?? 1) < 0.8) return null;
    const need = histLen ? Math.max(this.genome.instantSim ?? 0.82, 0.9) : (this.genome.instantSim ?? 0.82);
    if (top.sim < need) return null;
    const row = await this.s.first('SELECT a FROM memories WHERE id=?', top.id); // the q-only index holds no answers
    return row?.a ? { ...top, a: row.a } : null;
  }
  async nudgeInstant(delta) {
    const [lo, hi] = RECALL_GENES.instantSim;
    this.genome = { ...this.genome, instantSim: +Math.max(lo, Math.min(hi, (this.genome.instantSim ?? 0.82) + delta)).toFixed(3) };
    await this.setMeta('brain_genome', JSON.stringify(this.genome));
  }

  // ---- tools ----
  async toolList() {
    const rows = await this.s.all('SELECT name, note FROM links ORDER BY name');
    const seen = new Set(rows.map(r => r.name));
    for (const n of Object.keys(this.host.services || {})) if (!seen.has(n)) rows.push({ name: n, note: null });
    return rows;
  }
  async fetchPage(url) {
    let u; try { u = new URL(url); } catch { throw new Error('not a URL'); }
    if (u.protocol !== 'https:') throw new Error('only https pages');
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)|\.(local|internal)$/i.test(u.hostname)) throw new Error('private address');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(u.toString(), { headers: { 'user-agent': 'InfinityAI/3 (+read-only)', accept: 'text/html,text/plain,application/json' }, signal: ctl.signal, redirect: 'follow' });
      const raw = (await r.text()).slice(0, 400000);
      const text = raw.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
      return (r.ok ? '' : `HTTP ${r.status}: `) + text.slice(0, 8000);
    } finally { clearTimeout(t); }
  }

  // ---- 1. answer ----
  async chat(message, conv) {
    await this.init();
    let text = String(message || '').trim().slice(0, 12000);
    if (!text) throw new Error('Type a message first.');
    let force = false; if (text.startsWith('!')) { force = true; text = text.slice(1).trim() || text; } // "!" = skip memory, always think
    conv = String(conv || crypto.randomUUID()).slice(0, 64);
    let reply, used = { m: [], l: [] }, thoughts = null, inst = null;
    // You correcting an instant answer makes that memory weaker and instant recall pickier.
    const prev = await this.s.first("SELECT used FROM chat WHERE conv=? AND role='assistant' ORDER BY id DESC LIMIT 1", conv);
    const prevUsed = parseJSON(prev?.used);
    if (prevUsed?.instant && CORRECTION.test(text)) { await this.s.run('UPDATE memories SET weight=MAX(0.1, weight-0.5) WHERE id=?', prevUsed.instant); await this.nudgeInstant(0.02); await this.touch(); await this.log('instant-miss', { memory: prevUsed.instant, instantSim: this.genome.instantSim }); }
    const qa = text.match(/^q:\s*([\s\S]+?)\s*a:\s*([\s\S]+)$/i);
    if (qa) { await this.remember(qa[1], qa[2], 'taught', 1.3); reply = "Got it. I'll remember that."; }
    else {
      const hist = (await this.s.all('SELECT role, content FROM chat WHERE conv=? ORDER BY id DESC LIMIT ?', conv, this.genome.historyTurns)).reverse().map(h => ({ role: h.role, content: h.content }));
      inst = force ? null : await this.instant(text, hist.length);
      if (inst) {
        reply = inst.a; used = { m: [inst.id], l: [], instant: inst.id };
        thoughts = { instant: true, sim: +inst.sim.toFixed(3), recalled: [inst.q], lessons: [] };
      } else {
        if (!this.ai) throw new Error('No thinking engine connected.');
        try {
          const r = await this.think(this.genome, text, hist, null, { tools: true });
          reply = r.reply; used = { m: r.mems.map(x => x.id), l: r.lessons.map(x => x.id) }; this.lastError = null;
          if (r.tools?.length) used.t = r.tools;
          thoughts = { reasoning: (r.reasoning || '').slice(0, 7000), refined: !!r.refined, draft: r.refined ? (r.draft || '').slice(0, 3000) : null, recalled: r.mems.map(x => x.q).slice(0, 6), lessons: r.lessons.map(x => x.q).slice(0, 6), tools: r.tools || [] };
        } catch (e) { this.lastError = String(e.message || e); throw new Error("I couldn't reach my thinking engine just now. Try again in a moment."); }
      }
      for (const id of used.m) await this.s.run('UPDATE memories SET uses=uses+1 WHERE id=?', id);
      for (const id of used.l) await this.s.run('UPDATE lessons SET uses=uses+1 WHERE id=?', id);
    }
    await this.s.run('INSERT INTO chat (conv, role, content, reflected, created_at) VALUES (?, ?, ?, 1, ?)', conv, 'user', text, Date.now());
    const m = await this.s.run('INSERT INTO chat (conv, role, content, used, thoughts, reflected, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', conv, 'assistant', reply, JSON.stringify(used), thoughts ? JSON.stringify(thoughts) : null, (qa || inst) ? 1 : 0, Date.now());
    if (inst) await this.setMeta('instant:' + today(), String(Number(await this.meta('instant:' + today()) || 0) + 1));
    return { reply, thoughts, message_id: m.id, conversation_id: conv };
  }

  async history(conv) {
    await this.init();
    return (await this.s.all('SELECT id, role, content, thoughts, score, critique FROM chat WHERE conv=? ORDER BY id LIMIT 200', String(conv || ''))).map(r => ({ id: r.id, role: r.role, content: r.content, thoughts: parseJSON(r.thoughts), score: r.score ?? null, critique: r.critique || null }));
  }

  async remember(q, a, source, weight = 1) {
    q = String(q).trim().slice(0, 400); a = String(a).trim().slice(0, 1500);
    if (!q || !a) return false;
    const dup = await this.s.first('SELECT id, a FROM memories WHERE lower(q)=lower(?)', q);
    if (dup && dup.a === a) { await this.s.run('UPDATE memories SET weight=MAX(weight, ?) WHERE id=?', weight, dup.id); return true; }
    if (dup) await this.s.run('UPDATE memories SET a=?, weight=MAX(weight, ?), source=?, updated_at=? WHERE id=?', a, weight, source, Date.now(), dup.id);
    else await this.s.run('INSERT INTO memories (q, a, weight, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', q, a, weight, source, Date.now(), Date.now());
    await this.touch(); return true;
  }

  async addLesson(text) {
    text = String(text || '').trim().slice(0, 300);
    if (text.length < 12) return false;
    const existing = await this.s.all('SELECT id, text FROM lessons WHERE archived=0');
    const dup = existing.find(l => overlap(l.text, text) > 0.6);
    if (dup) await this.s.run('UPDATE lessons SET weight=MIN(5, weight+0.3), updated_at=? WHERE id=?', Date.now(), dup.id);
    else await this.s.run('INSERT INTO lessons (text, created_at, updated_at) VALUES (?, ?, ?)', text, Date.now(), Date.now());
    await this.touch(); return !dup;
  }

  // ---- 2 + 3. reflect on one answer, then credit what it used ----
  async reflect(messageId) {
    const m = await this.s.first("SELECT * FROM chat WHERE id=? AND role='assistant'", messageId);
    if (!m || m.reflected) return null;
    await this.s.run('UPDATE chat SET reflected=1 WHERE id=?', m.id);
    const q = (await this.s.first("SELECT content FROM chat WHERE conv=? AND id<? AND role='user' ORDER BY id DESC LIMIT 1", m.conv, m.id))?.content;
    if (!q || !this.ai) return null;
    const out = await this.ai.chat({
      system: 'You are the self-critic inside a self-improving AI. Be strict and specific. Reply with JSON only.', effort: 'low', temperature: 0, maxTokens: 1500,
      messages: [{ role: 'user', content: `USER:\n${q.slice(0, 5000)}\n\nAI ANSWER:\n${m.content.slice(0, 8000)}\n\nReturn JSON:\n{"score": 1-10 (correct, useful, clear, well-reasoned),\n "critique": "the single biggest weakness, one sentence",\n "lesson": "one general rule that would make future answers better (not about this specific question), or empty",\n "facts": [{"q": "short question", "a": "answer"}] facts the USER stated about themselves, their work, projects, people or preferences (max 3, or [])}` }],
    });
    const r = parseJSON(out);
    if (!r) return null;
    const score = Math.max(1, Math.min(10, Number(r.score) || 5));
    await this.s.run('UPDATE chat SET score=?, critique=? WHERE id=?', score, String(r.critique || '').slice(0, 500), m.id);
    const used = parseJSON(m.used) || { m: [], l: [] }, signal = (score - 6) / 4; // -1.25 .. +1
    for (const id of used.l || []) await this.s.run('UPDATE lessons SET wins=wins+?, weight=MIN(5, MAX(0, weight+?)) WHERE id=?', signal, 0.25 * signal, id);
    for (const id of used.m || []) await this.s.run('UPDATE memories SET weight=MIN(5, MAX(0.1, weight+?)) WHERE id=?', 0.1 * signal, id);
    const lessonAdded = r.lesson ? await this.addLesson(r.lesson) : false;
    let facts = 0;
    if (!String(m.conv).startsWith('practice:')) for (const f of (Array.isArray(r.facts) ? r.facts : []).slice(0, 3)) if (f?.q && f?.a && await this.remember(f.q, f.a, 'learned', 1)) facts++;
    if (score >= 9 && m.content.length < 2000 && !(parseJSON(m.used)?.t?.length)) await this.remember(q, m.content, 'self-approved', 1); // live-data answers go stale, so never cache those // great answers become its own test cases
    await this.touch();
    const res = { message: m.id, score, critique: r.critique, lesson: lessonAdded ? r.lesson : null, facts };
    await this.log('reflect', res);
    return res;
  }

  // ---- daily budget for the model calls the loop makes on its own ----
  async budget(n, cap) {
    const k = 'calls:' + today(), used = Number(await this.meta(k) || 0);
    if (used + n > cap) return false;
    await this.setMeta(k, String(used + n)); return true;
  }

  // ---- practice: it writes itself a problem aimed at its weakest skill, solves it, grades it ----
  async practice() {
    if (!this.ai) return null;
    const { models } = await this.indexes();
    // Rotate what it practices so it can't get stuck drilling one narrow skill forever.
    const n = Number(await this.meta('practice_n') || 0); await this.setMeta('practice_n', String(n + 1));
    const pool = [models.self?.focus, ...(models.self?.weaknesses || []), 'giving correct, specific, well-reasoned answers', "helping with the user's real projects and goals", 'careful multi-step reasoning and math', 'writing and debugging working code'].filter(Boolean);
    const focus = pool[n % pool.length];
    const out = await this.ai.chat({
      system: 'You design practice problems for a self-improving AI. Reply with JSON only.', effort: 'low', temperature: 0.9, maxTokens: 800,
      messages: [{ role: 'user', content: `Skill to practice: ${focus}\nKnown weaknesses: ${(models.self?.weaknesses || []).join('; ') || 'none recorded yet'}\nAbout the user: ${models.user || 'unknown yet'}\n\nWrite ONE realistic, challenging question this user could ask that tests that skill. Return {"question": "..."}` }],
    });
    const question = String(parseJSON(out)?.question || '').trim().slice(0, 2000);
    if (question.length < 10) return null;
    const conv = 'practice:' + today();
    const { reply } = await this.think(this.genome, question, []);
    await this.s.run('INSERT INTO chat (conv, role, content, reflected, created_at) VALUES (?, ?, ?, 1, ?)', conv, 'user', question, Date.now());
    const m = await this.s.run('INSERT INTO chat (conv, role, content, used, reflected, created_at) VALUES (?, ?, ?, ?, 0, ?)', conv, 'assistant', reply, '{"m":[],"l":[]}', Date.now());
    const r = await this.reflect(m.id);
    await this.log('practice', { focus, question: question.slice(0, 200), score: r?.score ?? null, lesson: r?.lesson ?? null });
    return { focus, question, score: r?.score ?? null };
  }

  // ---- dream: rebuild the self-model and the user model, clean contradicting memories ----
  async dream() {
    const cleaned = await this.cleanMemories();
    if (!this.ai) return { cleaned };
    const real = await this.s.all("SELECT score, critique FROM chat WHERE critique IS NOT NULL AND critique != '' AND conv NOT LIKE 'practice:%' ORDER BY id DESC LIMIT 20");
    const drill = await this.s.all("SELECT score, critique FROM chat WHERE critique IS NOT NULL AND critique != '' AND conv LIKE 'practice:%' ORDER BY id DESC LIMIT 8");
    const said = await this.s.all("SELECT content FROM chat WHERE role='user' AND conv NOT LIKE 'practice:%' ORDER BY id DESC LIMIT 30");
    const mems = await this.s.all('SELECT q, a FROM memories ORDER BY weight DESC, id DESC LIMIT 25');
    const prev = await this.meta('self_model');
    const out = await this.ai.chat({
      system: 'You are the reflective core of a self-improving AI. Reply with JSON only.', effort: 'medium', temperature: 0.2, maxTokens: 2000,
      messages: [{ role: 'user', content: `Critiques of your recent answers to the REAL user (these matter most):\n${real.map(c => `- ${c.score}: ${c.critique}`).join('\n') || '(none yet)'}\n\nCritiques from your own practice drills (matter less):\n${drill.map(c => `- ${c.score}: ${c.critique}`).join('\n') || '(none)'}\n\nThings the user said recently:\n${said.map(x => '- ' + String(x.content).slice(0, 300)).join('\n') || '(none yet)'}\n\nWhat you remember:\n${mems.map(x => `- ${x.q}: ${x.a}`).join('\n') || '(nothing yet)'}\n\nYour previous self-model: ${prev || '(none)'}\n\nReturn JSON:\n{"weaknesses": ["up to 4 short, specific recurring weaknesses"],\n "focus": "the one broadly useful skill to practice next (not a narrow output format)",\n "user_model": "at most 120 words: who the user is, their goals and projects, and how they like answers. Only what the evidence supports."}` }],
    });
    const r = parseJSON(out);
    if (!r) return { cleaned };
    const self = { weaknesses: (Array.isArray(r.weaknesses) ? r.weaknesses : []).map(w => String(w).slice(0, 160)).slice(0, 4), focus: String(r.focus || '').slice(0, 200) };
    await this.setMeta('self_model', JSON.stringify(self));
    if (r.user_model) await this.setMeta('user_model', String(r.user_model).slice(0, 1200));
    await this.setMeta('models_at', String(Date.now()));
    await this.touch();
    await this.log('dream', { ...self, user_model_updated: !!r.user_model, cleaned });
    return { self, cleaned };
  }

  // When two memories answer the same question differently, the newer one wins.
  async cleanMemories() {
    const ms = await this.s.all("SELECT id, q, a FROM memories WHERE source IN ('learned','taught','correction') ORDER BY id DESC");
    const gone = new Set(); let removed = 0;
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      if (gone.has(ms[i].id) || gone.has(ms[j].id)) continue;
      if (overlap(ms[i].q, ms[j].q) >= 0.65 && overlap(ms[i].a, ms[j].a) < 0.5) { await this.s.run('DELETE FROM memories WHERE id=?', ms[j].id); gone.add(ms[j].id); removed++; }
    }
    if (removed) await this.touch();
    return removed;
  }

  // ---- shared brain: local <-> cloud sync of memories, lessons and models ----
  async exportSince(since = 0) {
    since = Number(since) || 0;
    const memories = await this.s.all('SELECT q, a, weight, source, COALESCE(updated_at, created_at, 0) AS updated_at FROM memories WHERE COALESCE(updated_at, created_at, 0) > ? ORDER BY updated_at LIMIT 500', since);
    const lessons = await this.s.all('SELECT text, weight, uses, wins, archived, COALESCE(updated_at, created_at, 0) AS updated_at FROM lessons WHERE COALESCE(updated_at, created_at, 0) > ? ORDER BY updated_at LIMIT 500', since);
    const at = Number(await this.meta('models_at') || 0);
    const models = at > since ? { self_model: await this.meta('self_model'), user_model: await this.meta('user_model'), at } : null;
    return { memories, lessons, models };
  }
  async importItems({ memories = [], lessons = [], models = null } = {}) {
    let m = 0, l = 0;
    for (const x of memories.slice(0, 500)) {
      if (!x?.q || !x?.a) continue;
      const q = String(x.q).slice(0, 400), a = String(x.a).slice(0, 1500), at = Number(x.updated_at) || Date.now(), w = Number(x.weight) || 1;
      const cur = await this.s.first('SELECT id, a, COALESCE(updated_at, created_at, 0) AS updated_at FROM memories WHERE lower(q)=lower(?)', q);
      if (!cur) { await this.s.run('INSERT INTO memories (q, a, weight, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', q, a, w, String(x.source || 'synced'), at, at); m++; }
      else if (cur.a !== a && at > cur.updated_at) { await this.s.run('UPDATE memories SET a=?, weight=MAX(weight, ?), updated_at=? WHERE id=?', a, w, at, cur.id); m++; }
      else await this.s.run('UPDATE memories SET weight=MAX(weight, ?) WHERE id=?', w, cur.id);
    }
    for (const x of lessons.slice(0, 500)) {
      if (!x?.text) continue;
      const text = String(x.text).slice(0, 300), at = Number(x.updated_at) || Date.now();
      const cur = await this.s.first('SELECT id, COALESCE(updated_at, created_at, 0) AS updated_at FROM lessons WHERE text=?', text);
      if (!cur) { await this.s.run('INSERT INTO lessons (text, weight, uses, wins, archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', text, Number(x.weight) || 1, Number(x.uses) || 0, Number(x.wins) || 0, x.archived ? 1 : 0, at, at); l++; }
      else if (at > cur.updated_at) { await this.s.run('UPDATE lessons SET weight=MAX(weight, ?), archived=?, updated_at=? WHERE id=?', Number(x.weight) || 1, x.archived ? 1 : 0, at, cur.id); l++; }
    }
    if (models && Number(models.at) > Number(await this.meta('models_at') || 0)) {
      if (models.self_model) await this.setMeta('self_model', String(models.self_model).slice(0, 2000));
      if (models.user_model) await this.setMeta('user_model', String(models.user_model).slice(0, 1200));
      await this.setMeta('models_at', String(models.at));
    }
    if (m || l || models) await this.touch();
    return { memories: m, lessons: l };
  }
  // Runs on the local copy: push what changed here, pull what changed in the cloud.
  async syncWith(url, key) {
    const since = Number(await this.meta('last_sync') || 0), started = Date.now();
    const out = await this.exportSince(since);
    const r = await fetch(url.replace(/\/+$/, '') + '/v1/sync', { method: 'POST', headers: { 'content-type': 'application/json', 'x-infinity-key': key || '' }, body: JSON.stringify({ since, ...out }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'sync failed: ' + r.status);
    const got = await this.importItems(d);
    await this.setMeta('last_sync', String(started));
    const res = { sent: { memories: out.memories.length, lessons: out.lessons.length }, received: got };
    if (out.memories.length || out.lessons.length || got.memories || got.lessons) await this.log('sync', res);
    return res;
  }

  // ---- links: other CurrentFlo projects it can call ----
  async callLink(name, method = 'GET', path = '/', body) {
    const link = await this.s.first('SELECT * FROM links WHERE name=?', String(name).toLowerCase());
    const svc = this.host.services?.[String(name).toLowerCase()];
    if (!link && !svc) throw new Error(`no link named "${name}". Add one with: LINK ${name} "https://..."`);
    const headers = { 'content-type': 'application/json', ...(parseJSON(link?.headers) || {}) };
    const init = { method: String(method).toUpperCase(), headers, body: ['GET', 'HEAD'].includes(String(method).toUpperCase()) ? undefined : (typeof body === 'string' ? body : JSON.stringify(body ?? {})) };
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const target = (link?.url || 'https://' + name).replace(/\/+$/, '') + (String(path).startsWith('/') ? path : '/' + path);
      const r = svc ? await svc.fetch(new Request(target, { ...init, signal: ctl.signal })) : await fetch(target, { ...init, signal: ctl.signal });
      const text = (await r.text()).slice(0, 8000);
      return r.ok ? text : `HTTP ${r.status}: ${text.slice(0, 500)}`;
    } finally { clearTimeout(t); }
  }

  // ---- manual gene change (from NQL SET) ----
  async setGene(k, v) {
    const spec = THINK_GENES[k] || MEMORY_GENES[k];
    if (!spec) throw new Error(`unknown gene "${k}". Genes: ${ALL_GENES.join(', ')}`);
    let val;
    if (spec[1] === 'mask') val = Math.max(0, Math.min((1 << spec[0]) - 1, parseInt(v, 10) || 0));
    else if (typeof spec[0] !== 'number') { if (!spec.includes(v)) throw new Error(`${k} must be one of: ${spec.join(', ')}`); val = v; }
    else { val = Math.max(spec[0], Math.min(spec[1], Number(v))); if (!Number.isFinite(val)) throw new Error(`${k} needs a number`); if (spec[2]) val = Math.round(val); }
    const before = { ...this.genome }, next = { ...before, [k]: val, generation: before.generation + 1 };
    const change = `manual: ${diff(before, next) || 'no change'}`;
    await this.s.run('INSERT INTO evolution (generation, change, genome, created_at) VALUES (?, ?, ?, ?)', next.generation, change, JSON.stringify(next), Date.now());
    this.genome = next; this.cache = null;
    await this.setMeta('brain_genome', JSON.stringify(next));
    if (this.onEvolve) { try { await this.onEvolve(next, change); } catch {} }
    return `${k} = ${val} (generation ${next.generation})`;
  }

  // ---- custom learning loops (NQL) ----
  async runLoops(budgetCap) {
    const expired = (await this.s.run("UPDATE loops SET enabled=0 WHERE author='self' AND enabled=1 AND expires_at IS NOT NULL AND expires_at < ?", Date.now())).changes;
    if (expired) await this.log('invent', { expired });
    const due = await this.s.all('SELECT * FROM loops WHERE enabled=1 AND ? - COALESCE(last_run, 0) >= every_ms ORDER BY last_run LIMIT 3', Date.now());
    const ran = [];
    for (const lp of due) {
      if (budgetCap && !(await this.budget(3, budgetCap))) break;
      await this.s.run('UPDATE loops SET last_run=?, runs=COALESCE(runs, 0)+1 WHERE name=?', Date.now(), lp.name);
      let result;
      try { result = (await new NQL(this, { loop: lp.name, sandbox: lp.author === 'self' }).run(lp.body)).output.join('\n').slice(0, 2000) || 'ok'; }
      catch (e) { result = 'error: ' + (e.message || e); }
      await this.s.run('UPDATE loops SET last_result=? WHERE name=?', result, lp.name);
      await this.log('loop', { name: lp.name, result: result.slice(0, 300) });
      ran.push(lp.name);
    }
    return ran;
  }

  // ---- senses: generate an image, read an upload, build a storyboard ----
  get media() { return this._media || null; }
  set media(m) { this._media = m; }

  async makeImage(prompt) { if (!this.media) throw new Error('image generation runs in the cloud; connect INFINITY_REMOTE'); return this.media.image(prompt); }

  // "Video": Workers AI has no video model, so this is an honest AI storyboard —
  // gpt-oss writes the scenes, flux draws each frame, melotts narrates. The UI plays them in sequence.
  async makeVideo(prompt, conv) {
    await this.init();
    if (!this.media || !this.ai) throw new Error('video storyboard runs in the cloud');
    const plan = await this.ai.chat({ system: 'You are a storyboard director. Reply with JSON only.', effort: 'low', temperature: 0.8, maxTokens: 1200,
      messages: [{ role: 'user', content: `Make a short visual storyboard for: ${String(prompt).slice(0, 1500)}\n\nReturn {"scenes":[{"image":"a vivid one-line image prompt","caption":"one short line of narration"}]} with 3 to 5 scenes.` }] });
    const scenes = (parseJSON(plan)?.scenes || []).slice(0, 5).filter(x => x?.image);
    if (!scenes.length) throw new Error('could not plan the storyboard');
    const frames = [];
    for (const sc of scenes) { try { frames.push({ image: await this.media.image(sc.image), caption: String(sc.caption || '').slice(0, 200) }); } catch {} }
    if (!frames.length) throw new Error('could not draw the frames');
    const narration = scenes.map(s => s.caption).filter(Boolean).join(' ');
    let audio = null; try { audio = narration ? await this.media.tts(narration) : null; } catch {}
    if (conv) await this.s.run('INSERT INTO chat (conv, role, content, reflected, created_at) VALUES (?, ?, ?, 1, ?)', String(conv).slice(0, 64), 'user', '/video ' + String(prompt).slice(0, 300), Date.now());
    return { frames, narration, audio };
  }

  // Read an uploaded image/audio/video/file, then answer with the full brain.
  async analyze({ kind, data, text, prompt, conv }) {
    await this.init();
    let context = '';
    if (kind === 'image') { if (!this.media) throw new Error('image reading runs in the cloud'); context = 'The user shared an image. It shows: ' + await this.media.vision(data, 'Describe this image in detail, including any text.'); }
    else if (kind === 'media') { if (!this.media) throw new Error('audio/video reading runs in the cloud'); context = 'The user shared an audio/video file. Transcript: ' + (await this.media.stt(data) || '(no speech found)'); }
    else context = 'The user shared a file' + (text ? ':\n' + String(text).slice(0, 12000) : ' but it had no readable text.');
    const question = String(prompt || '').trim() || 'Please analyze what I shared and tell me the key points.';
    return this.chat(question + '\n\n[' + context + ']', conv);
  }

  // ---- invent: it writes its own learning loop in NQL (sandboxed: read-only, no genes, no links) ----
  async invent() {
    if (!this.ai) return null;
    const { models } = await this.indexes();
    const mine = await this.s.all("SELECT name, body, substr(last_result, 1, 200) AS last_result FROM loops WHERE author='self' AND enabled=1 ORDER BY created_at");
    const tools = await this.toolList();
    const out = await this.ai.chat({
      system: 'You write tiny learning programs in NQL for a self-improving AI. Reply with JSON only.', effort: 'low', temperature: 0.7, maxTokens: 1500,
      messages: [{ role: 'user', content: `NQL lines you may use, one per line:\n  v = ASK "a prompt, can use {other_vars}"\n  v = CALL <project> GET /path\n  REMEMBER "a question" => "an answer using {vars}"\n  LESSON "a general rule for answering better"\n  SAY "a status line using {vars}"\nProjects you can read: ${tools.map(t => t.name).join(', ') || 'none'}\n\nYour focus: ${models.self?.focus || 'being more useful'}\nYour weaknesses: ${(models.self?.weaknesses || []).join('; ') || 'none recorded'}\nAbout the user: ${models.user || 'unknown yet'}\nLoops you already wrote (don't repeat them):\n${mine.map(l => `- ${l.name}: ${l.body.replace(/\n/g, ' | ').slice(0, 200)}`).join('\n') || '(none)'}\n\nWrite ONE new loop of 2 to 6 lines, using at most 2 ASK lines, that will make you more useful to this user over time — for example researching a topic they care about and REMEMBERing the key facts, or turning a weakness into a LESSON. Return {"name": "short_snake_case", "every": "12h" or "24h", "why": "one sentence", "body": ["line 1", "line 2"]}` }],
    });
    const r = parseJSON(out);
    const body = (Array.isArray(r?.body) ? r.body : []).map(x => String(x).trim()).filter(Boolean).slice(0, 6);
    const name = 'auto_' + String(r?.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 28);
    const bad = body.find(l => !sandboxOK(l) || /`|\$\{/.test(l));
    if (name.length < 8 || body.length < 2 || bad || body.filter(l => /=\s*ASK\b/i.test(l)).length > 2) { await this.log('invent', { rejected: name, reason: bad ? 'not allowed: ' + bad.slice(0, 80) : 'bad shape' }); return null; }
    const every = Math.max(6 * 36e5, parseEvery(r.every) || 24 * 36e5), now = Date.now();
    const active = await this.s.all("SELECT name FROM loops WHERE author='self' AND enabled=1 ORDER BY created_at");
    for (const old of active.slice(0, Math.max(0, active.length - 2))) await this.s.run('UPDATE loops SET enabled=0 WHERE name=?', old.name); // keep at most 3 of its own
    await this.s.run("INSERT INTO loops (name, every_ms, body, enabled, author, runs, expires_at, created_at) VALUES (?, ?, ?, 1, 'self', 0, ?, ?) ON CONFLICT(name) DO UPDATE SET every_ms=excluded.every_ms, body=excluded.body, enabled=1, author='self', runs=0, expires_at=excluded.expires_at",
      name, every, body.join('\n'), now + 7 * 864e5, now);
    const res = { name, every_h: every / 36e5, why: String(r.why || '').slice(0, 200), body };
    await this.log('invent', res);
    if (this.onInvent) { try { await this.onInvent(name, every, body, res.why); } catch (e) { console.error('could not write loop into source:', e.message); } }
    return res;
  }

  // ---- 4. consolidate ----
  async consolidate() {
    const ls = await this.s.all('SELECT id, text, weight FROM lessons WHERE archived=0 ORDER BY weight DESC');
    let merged = 0;
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      if (ls[i].gone || ls[j].gone || overlap(ls[i].text, ls[j].text) < 0.42) continue;
      await this.s.run('UPDATE lessons SET weight=MIN(5, weight+?) WHERE id=?', ls[j].weight * 0.5, ls[i].id);
      await this.s.run('UPDATE lessons SET archived=1 WHERE id=?', ls[j].id); ls[j].gone = true; merged++;
    }
    await this.s.run('UPDATE lessons SET weight=weight*0.98 WHERE archived=0');
    let retired = (await this.s.run('UPDATE lessons SET archived=1 WHERE archived=0 AND uses>=5 AND (wins<0 OR weight<0.25)')).changes;
    // Keep the 40 strongest lessons active; too many and they crowd the prompt and cost tokens.
    for (const x of await this.s.all('SELECT id FROM lessons WHERE archived=0 ORDER BY weight DESC, id DESC LIMIT -1 OFFSET 40')) { await this.s.run('UPDATE lessons SET archived=1 WHERE id=?', x.id); retired++; }
    if (merged || retired) { await this.touch(); await this.log('consolidate', { merged, retired }); }
    return { merged, retired };
  }

  // ---- 5. evolve ----
  async judge(g, tests, idx) {
    let total = 0;
    for (const t of tests) {
      const { reply } = await this.think(g, t.q, [], idx);
      const j = await this.ai.chat({
        system: 'You are a strict grader. Reply with JSON only.', effort: 'low', temperature: 0, maxTokens: 800,
        messages: [{ role: 'user', content: `QUESTION:\n${t.q}\n\nREFERENCE ANSWER (known good):\n${t.a}\n\nCANDIDATE:\n${reply.slice(0, 5000)}\n\nScore the candidate 1-10 for correctness, agreement with the reference, usefulness and clarity. Return {"score": number}` }],
      });
      total += Math.max(1, Math.min(10, Number(parseJSON(j)?.score) || 1));
    }
    return +(total / tests.length).toFixed(3);
  }

  async evolve({ thinking = false, population = 3 } = {}) {
    await this.init();
    const before = { ...this.genome }, R = rng(hash(String(Date.now()) + Math.random()));
    const mems = await this.memories();
    let best = { ...before };
    const report = { generation: before.generation };

    const m0 = memoryFitness(best, mems); let m1 = m0;
    for (let i = 0; i < 40; i++) { const c = mutate(best, R, 0.5, MEMORY_GENES), f = memoryFitness(c, mems); if (f > m1 + 0.002) { best = c; m1 = f; } }
    report.memory = { from: m0, to: m1 };

    if (thinking && this.ai) {
      const pool = await this.s.all("SELECT id, q, a FROM memories WHERE source IN ('taught','correction','approved','self-approved','learned') ORDER BY weight DESC, id DESC LIMIT 20");
      if (pool.length >= 3) {
        try {
          const tests = [...pool].sort(() => R() - 0.5).slice(0, 3);
          const idx = { mem: new Index(best).build(mems), les: new Index(best).build(await this.lessons()), models: (await this.indexes()).models };
          const base = await this.judge(best, tests, idx);
          let champ = null;
          for (let i = 0; i < population; i++) {
            const c = mutate(best, R, 0.4, THINK_GENES); if (!diff(best, c)) continue;
            const s = await this.judge(c, tests, idx); if (!champ || s > champ.s) champ = { g: c, s };
          }
          report.thinking = { from: base, to: champ?.s ?? base };
          if (champ && champ.s >= base + 0.5) best = { ...best, ...pick(champ.g, THINK_GENES), thinkScore: champ.s };
          else best.thinkScore = base;
        } catch (e) { report.thinking = { error: String(e.message || e) }; }
      } else report.thinking = { waiting: 'needs 3+ remembered answers to test against' };
    }

    best.memoryScore = m1;
    const change = diff(before, best);
    if (!change) { this.genome = best; await this.setMeta('brain_genome', JSON.stringify(best)); return { ...report, improved: false }; }
    best.generation = before.generation + 1;
    await this.s.run('INSERT INTO evolution (generation, change, memory_from, memory_to, think_from, think_to, genome, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      best.generation, change, m0, m1, report.thinking?.from ?? null, report.thinking?.to ?? null, JSON.stringify(best), Date.now());
    this.genome = best; this.cache = null;
    await this.setMeta('brain_genome', JSON.stringify(best));
    await this.log('evolve', { generation: best.generation, change });
    let rewrote = false;
    if (this.onEvolve) { try { rewrote = await this.onEvolve(best, change); } catch (e) { console.error('self-rewrite failed:', e.message); } }
    return { ...report, improved: true, generation: best.generation, change, rewrote_source: rewrote };
  }

  // ---- the loop: one full cycle, run by cron (Cloudflare) or a timer (local) ----
  async cycle(cfg = {}) {
    await this.init();
    const c = { thinkHours: 6, practiceMinutes: 60, dreamHours: 6, budget: 300, ...cfg }, now = Date.now(), out = { reflected: [] };
    const due = async (key, ms, force) => { if (force) return true; const last = Number(await this.meta(key) || 0); return now - last >= ms; };

    // reflect on anything missed
    const pending = await this.s.all("SELECT id FROM chat WHERE role='assistant' AND (reflected IS NULL OR reflected=0) ORDER BY id LIMIT 5");
    for (const p of pending) { try { const r = await this.reflect(p.id); if (r) out.reflected.push(r.score); } catch (e) { out.reflectError = String(e.message || e); } }

    // dream: self-model, user model, contradictions
    if (this.ai && await due('last_dream', c.dreamHours * 3600000, c.forceDream) && await this.budget(1, c.budget)) {
      await this.setMeta('last_dream', String(now));
      try { out.dream = await this.dream(); } catch (e) { out.dream = { error: String(e.message || e) }; }
    }

    // invent: write one new learning loop of its own
    if (this.ai && await due('last_invent', (c.inventHours || 24) * 3600000, c.forceInvent) && await this.budget(1, c.budget)) {
      await this.setMeta('last_invent', String(now));
      try { out.invent = await this.invent(); } catch (e) { out.invent = { error: String(e.message || e) }; }
    }

    // practice on its weakest skill
    if (this.ai && await due('last_practice', c.practiceMinutes * 60000, c.forcePractice) && await this.budget(4, c.budget)) {
      await this.setMeta('last_practice', String(now));
      try { out.practice = await this.practice(); } catch (e) { out.practice = { error: String(e.message || e) }; }
    }

    // custom learning loops written in NQL
    if (this.ai) { try { out.loops = await this.runLoops(c.budget); } catch (e) { out.loops = { error: String(e.message || e) }; } }

    out.consolidated = await this.consolidate();

    // evolve (thinking genes only when due and affordable)
    const tests = (await this.s.first("SELECT COUNT(*) AS n FROM memories WHERE source IN ('taught','correction','approved','self-approved','learned')"))?.n || 0;
    const thinking = !!this.ai && tests >= 3 && await due('last_think', c.thinkHours * 3600000, c.forceThink) && await this.budget(40, c.budget);
    if (thinking) await this.setMeta('last_think', String(now));
    out.evolved = await this.evolve({ thinking });
    await this.setMeta('last_cycle', String(now));
    return out;
  }

  async state() {
    await this.init();
    const n = async sql => (await this.s.first(sql))?.n ?? 0;
    return {
      model: MODEL, runtime: this.runtime, thinking: this.ai?.name || 'not connected', answered_by: this.ai?.last || null, last_error: this.lastError, genome: this.genome,
      last_sync: Number(await this.meta('last_sync') || 0) || null,
      links: await this.s.all('SELECT name, url FROM links ORDER BY name'),
      loops: await this.s.all('SELECT name, every_ms, enabled, author, runs, expires_at, last_run, substr(last_result, 1, 300) AS last_result FROM loops ORDER BY name'),
      instant_today: Number(await this.meta('instant:' + today()) || 0), instant_threshold: this.genome.instantSim ?? 0.82,
      last_cycle: Number(await this.meta('last_cycle') || 0) || null,
      self_model: parseJSON(await this.meta('self_model')), user_model: await this.meta('user_model'),
      loop_calls_today: Number(await this.meta('calls:' + today()) || 0),
      practice_rounds: (await this.s.first("SELECT COUNT(*) AS n FROM chat WHERE role='assistant' AND conv LIKE 'practice:%'"))?.n ?? 0,
      counts: { memories: await n('SELECT COUNT(*) AS n FROM memories'), lessons: await n('SELECT COUNT(*) AS n FROM lessons WHERE archived=0'), answers: await n("SELECT COUNT(*) AS n FROM chat WHERE role='assistant'"), evolutions: await n('SELECT COUNT(*) AS n FROM evolution') },
      self_score_last_20: (await this.s.first("SELECT AVG(score) AS n FROM (SELECT score FROM chat WHERE score IS NOT NULL ORDER BY id DESC LIMIT 20)"))?.n ?? null,
      lessons: await this.s.all('SELECT id, text, weight, uses, wins FROM lessons WHERE archived=0 ORDER BY weight DESC LIMIT 30'),
      memories: await this.s.all('SELECT id, q, a, weight, uses, source FROM memories ORDER BY weight DESC, uses DESC LIMIT 40'),
      evolution: await this.s.all('SELECT generation, change, memory_from, memory_to, think_from, think_to, created_at FROM evolution ORDER BY id DESC LIMIT 15'),
      loop: await this.s.all('SELECT step, detail, created_at FROM loop_log ORDER BY id DESC LIMIT 25'),
    };
  }
}

// ---------------------------------------------------------------------------
// NQL — Infinity's own command language. Custom learning loops are written in it.
//
//   LINK <name> "<url>"                 register another project it can call
//   LOOP <name> EVERY 30m ... END       a learning loop the cycle runs on a schedule
//   LOOP <name> OFF                      disable a loop
//   SET <gene> <value>                   change one gene by hand
//   REMEMBER "<question>" => "<answer>"  write a memory
//   LESSON "<text>"                      add a lesson
//   <var> = ASK "<prompt>"               ask the model, keep the reply in <var>
//   <var> = CALL <link> [GET|POST] /path [<var-or-text>]   call a linked project
//   SAY "<text with {vars}>"             emit a line (loops store these as their result)
//   DESCRIBE <link> "<what its endpoints return>"  tells Infinity what it can read from a project in chat
//   LOOP <name> ON                       also pins a loop Infinity wrote itself, so it never expires
//   # comment
// Durations: 30s 10m 12h 1d. Use {var} anywhere to drop in a value.
// ---------------------------------------------------------------------------
// What a loop Infinity wrote for itself may do: think, read (GET), remember, take a lesson, report. Nothing else.
const SANDBOX = [/^\w+\s*=\s*ASK\s+.+$/i, /^\w+\s*=\s*CALL\s+\w+\s+GET\s+\/\S*$/i, /^REMEMBER\s+.+?\s*=>\s*.+$/i, /^LESSON\s+.+$/i, /^SAY\s+.+$/i, /^\w+\s*=\s*"[^"]*"$/];
const sandboxOK = line => { const l = String(line).trim(); return !l || l.startsWith('#') || SANDBOX.some(r => r.test(l)); };
function bootProgram() { return (BOOT_NQL.match(/\/\*<NQL>\*\/([\s\S]*?)\/\*<\/NQL>\*\//)?.[1] || BOOT_NQL).trim(); }
const parseEvery = s => { const m = String(s).trim().match(/^(\d+)\s*(s|m|h|d)$/i); if (!m) return null; return (+m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2].toLowerCase()]; };

class NQL {
  constructor(brain, ctx = {}) { this.b = brain; this.ctx = ctx; this.vars = {}; this.output = []; }
  fill(t) { return String(t).replace(/\{(\w+)\}/g, (_, k) => (this.vars[k] ?? '')); }
  unquote(t) { t = String(t).trim(); const m = t.match(/^"([\s\S]*)"$/) || t.match(/^'([\s\S]*)'$/); return this.fill(m ? m[1] : t); }

  async run(src) {
    const lines = String(src).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i], line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      // block: LOOP name EVERY 30m ... END
      let m = line.match(/^LOOP\s+(\w+)\s+EVERY\s+(\S+)\s*$/i);
      if (m) {
        const body = []; i++;
        for (; i < lines.length && lines[i].trim().toUpperCase() !== 'END'; i++) body.push(lines[i]);
        const ms = parseEvery(m[2]); if (!ms) throw new Error('bad duration in LOOP ' + m[1] + ' (use 30s, 10m, 12h, 1d)');
        if (this.ctx.loop) { this.output.push('(loops cannot define loops)'); continue; }
        await this.b.s.run('INSERT INTO loops (name, every_ms, body, enabled, created_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(name) DO UPDATE SET every_ms=excluded.every_ms, body=excluded.body, enabled=CASE WHEN loops.author=\'self\' THEN loops.enabled ELSE 1 END',
          m[1].toLowerCase(), ms, body.join('\n'), Date.now());
        this.output.push(`loop ${m[1]} every ${m[2]}`); continue;
      }
      await this.step(line);
    }
    return { output: this.output, vars: this.vars };
  }

  async step(line) {
    let m;
    if (this.ctx.sandbox && !sandboxOK(line)) throw new Error('not allowed in a self-written loop: ' + line.slice(0, 80));
    if (m = line.match(/^DESCRIBE\s+(\w+)\s+(.+)$/i)) { await this.b.s.run('INSERT INTO links (name, note, created_at) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET note=excluded.note', m[1].toLowerCase(), this.unquote(m[2]).slice(0, 600), Date.now()); return this.output.push(`described ${m[1]}`); }
    // LOOP name ON also pins a loop Infinity wrote itself, so it never expires
    if (m = line.match(/^LOOP\s+(\w+)\s+(OFF|ON)\s*$/i)) { await this.b.s.run('UPDATE loops SET enabled=?, expires_at=NULL WHERE name=?', m[2].toUpperCase() === 'ON' ? 1 : 0, m[1].toLowerCase()); return this.output.push(`loop ${m[1]} ${m[2].toLowerCase()}`); }
    if (m = line.match(/^LINK\s+(\w+)\s+(.+)$/i)) { await this.b.s.run('INSERT INTO links (name, url, created_at) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET url=excluded.url', m[1].toLowerCase(), this.unquote(m[2]), Date.now()); return this.output.push(`link ${m[1]}`); }
    if (m = line.match(/^SET\s+(\w+)\s+(.+)$/i)) return this.output.push(await this.b.setGene(m[1], this.unquote(m[2])));
    if (m = line.match(/^REMEMBER\s+(.+?)\s*=>\s*(.+)$/i)) { await this.b.remember(this.unquote(m[1]), this.unquote(m[2]), this.ctx.sandbox ? 'self-study' : 'taught', this.ctx.sandbox ? 0.8 : 1.3); return this.output.push('remembered'); }
    if (m = line.match(/^LESSON\s+(.+)$/i)) { await this.b.addLesson(this.unquote(m[1])); return this.output.push('lesson added'); }
    if (m = line.match(/^(\w+)\s*=\s*IMAGE\s+(.+)$/i)) { this.vars[m[1]] = await this.b.makeImage(this.unquote(m[2])); return this.output.push(`${m[1]} <- image`); }
    if (m = line.match(/^SAY\s+(.+)$/i)) return this.output.push(this.unquote(m[1]));
    // assignment: var = ASK/CALL/text
    if (m = line.match(/^(\w+)\s*=\s*ASK\s+(.+)$/i)) {
      if (!this.b.ai) throw new Error('no thinking engine for ASK');
      const { reply } = await this.b.think(this.b.genome, this.unquote(m[2]), []);
      this.vars[m[1]] = reply; return this.output.push(`${m[1]} <- ask (${reply.length} chars)`);
    }
    if (m = line.match(/^(\w+)\s*=\s*CALL\s+(\w+)(?:\s+(GET|POST|PUT|DELETE))?\s+(\S+)(?:\s+(.+))?$/i)) {
      const res = await this.b.callLink(m[2], m[3] || 'GET', m[4], m[5] ? this.unquote(m[5]) : undefined);
      this.vars[m[1]] = res; return this.output.push(`${m[1]} <- call ${m[2]}`);
    }
    if (m = line.match(/^(\w+)\s*=\s*(.+)$/)) { this.vars[m[1]] = this.unquote(m[2]); return; }
    if (m = line.match(/^CALL\s+(\w+)(?:\s+(GET|POST|PUT|DELETE))?\s+(\S+)(?:\s+(.+))?$/i)) { return this.output.push(await this.b.callLink(m[1], m[2] || 'GET', m[3], m[4] ? this.unquote(m[4]) : undefined)); }
    throw new Error('did not understand: ' + line.slice(0, 80));
  }
}

// ---------------------------------------------------------------------------
// HTTP (shared by the Worker and the local server)
// ---------------------------------------------------------------------------
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });

async function handle(req, brain, opts = {}) {
  const url = new URL(req.url), p = url.pathname;
  if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-infinity-secret', 'access-control-allow-methods': 'GET,POST' } });
  if (p === '/' && req.method === 'GET') return new Response(UI, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  const adminOK = () => !opts.adminKey || req.headers.get('x-infinity-key') === opts.adminKey;
  try {
    const b = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    switch (`${req.method} ${p}`) {
      case 'POST /v1/sync': { // the local copy calls this on the cloud to exchange brain updates
        if (!adminOK()) return json({ error: 'wrong key' }, 401);
        await brain.init();
        const mine = await brain.exportSince(Number(b.since) || 0);
        await brain.importItems(b);
        return json(mine);
      }
      case 'POST /v1/nql': { // run NQL (define links, loops, genes). Admin only.
        if (!adminOK()) return json({ error: 'wrong key' }, 401);
        await brain.init();
        const r = await new NQL(brain).run(String(b.program || ''));
        return json({ output: r.output });
      }
      case 'POST /v1/chat': {
        if (opts.runtime === 'local' && typeof b.message === 'string' && b.message.trim().startsWith('>')) {
          await brain.init();
          const r = await new NQL(brain).run(b.message.trim().slice(1));
          return json({ reply: '```\n' + (r.output.join('\n') || 'ok') + '\n```', message_id: null, conversation_id: b.conversation_id || null });
        }
        const r = await brain.chat(b.message, b.conversation_id);
        if (opts.background) opts.background(brain.reflect(r.message_id).catch(() => {}).then(() => brain.evolve()).catch(() => {}));
        return json(r);
      }
      case 'GET /v1/history': return json(await brain.history(url.searchParams.get('conversation_id')));
      case 'GET /v1/reflection': { // the UI polls this to show Infinity's self-grade once it has reflected
        await brain.init();
        const row = await brain.s.first('SELECT score, critique, reflected FROM chat WHERE id=?', Number(url.searchParams.get('message_id')) || 0);
        return json(row ? { score: row.score ?? null, critique: row.critique || null, reflected: !!row.reflected } : { reflected: false });
      }
      case 'POST /v1/teach': await brain.init(); await brain.remember(b.q, b.a, 'taught', 1.3); return json({ ok: true });
      case 'POST /v1/image': return json({ image: await brain.makeImage(b.prompt) });
      case 'POST /v1/video': return json(await brain.makeVideo(b.prompt, b.conversation_id));
      case 'POST /v1/analyze': {
        const r = await brain.analyze({ kind: b.kind, data: b.data, text: b.text, prompt: b.prompt, conv: b.conversation_id });
        if (opts.background) opts.background(brain.reflect(r.message_id).catch(() => {}).then(() => brain.evolve()).catch(() => {}));
        return json(r);
      }
      case 'POST /v1/vision': { if (!brain.media) throw new Error('vision runs in the cloud'); return json({ text: await brain.media.vision(b.image, b.prompt) }); }
      case 'POST /v1/stt': { if (!brain.media) throw new Error('speech runs in the cloud'); return json({ text: await brain.media.stt(b.audio) }); }
      case 'POST /v1/tts': { if (!brain.media) throw new Error('speech runs in the cloud'); return json({ audio: await brain.media.tts(b.text) }); }
      case 'POST /v1/voice': {
        if (!brain.media) throw new Error('voice runs in the cloud');
        const transcript = (await brain.media.stt(b.audio) || '').trim();
        if (!transcript) return json({ transcript: '', reply: "I didn't catch that — try again.", audio: null, message_id: null, conversation_id: b.conversation_id || null });
        const r = await brain.chat(transcript, b.conversation_id);
        if (opts.background) opts.background(brain.reflect(r.message_id).catch(() => {}).then(() => brain.evolve()).catch(() => {}));
        let audio = null; try { audio = await brain.media.tts(r.reply); } catch {}
        return json({ transcript, ...r, audio });
      }
      case 'GET /v1/brain': return json({ ...(await brain.state()), runtime: opts.runtime });
      case 'POST /v1/cycle': return json(await brain.cycle({ ...(opts.cfg || {}), forceThink: !!b.think, forcePractice: !!b.practice, forceDream: !!b.dream, forceInvent: !!b.invent }));
      case 'POST /v1/think': {
        if (!opts.ai || !opts.thinkSecret) return json({ error: 'relay off: set the THINK_SECRET secret on the Worker' }, 403);
        if (req.headers.get('x-infinity-secret') !== opts.thinkSecret) return json({ error: 'wrong secret' }, 401);
        const messages = (Array.isArray(b.messages) ? b.messages : []).slice(-30).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 20000) }));
        const rr = await opts.ai.chatR({ system: String(b.system || '').slice(0, 20000), messages, effort: ['low', 'medium', 'high'].includes(b.effort) ? b.effort : 'medium', temperature: Math.max(0, Math.min(1.5, Number(b.temperature) || 0.6)), maxTokens: Math.min(8000, Number(b.maxTokens) || 3000) });
        return json({ text: rr.text, reasoning: rr.reasoning || '' });
      }
      case 'GET /health': return json({ ok: true });
      default: return json({ error: 'not found' }, 404);
    }
  } catch (e) { return json({ error: String(e.message || e) }, 400); }
}

// Loop settings (Worker vars or local environment variables).
const loopConfig = e => ({
  thinkHours: Number(e.THINK_EVERY_HOURS || 6), dreamHours: Number(e.DREAM_EVERY_HOURS || 6),
  practiceMinutes: Number(e.PRACTICE_EVERY_MINUTES || 60), budget: Number(e.DAILY_LOOP_BUDGET || 300), inventHours: Number(e.INVENT_EVERY_HOURS || 24),
});
// Other CurrentFlo Workers reachable through service bindings, exposed to NQL as links by name.
const SERVICE_BINDINGS = ['NOVION', 'NOVION_APP', 'TRADER', 'CURRENTFLO', 'CURRENTFLO_CRM'];
const services = env => Object.fromEntries(SERVICE_BINDINGS.filter(n => env[n]).map(n => [n.toLowerCase(), env[n]]));

// Cloudflare Worker: the cron trigger runs one loop cycle each tick.
let wBrain = null, wAI = null;
const getBrain = env => { if (!wBrain) { wAI = env.AI ? workersAI(env.AI) : null; wBrain = new Brain(d1Store(env.DB), { ai: wAI, host: { services: services(env) }, runtime: 'cloudflare' }); wBrain.media = env.AI ? workersMedia(env.AI) : null; } return wBrain; };
export default {
  fetch: (req, env, ctx) => { const brain = getBrain(env); return handle(req, brain, { runtime: 'cloudflare', ai: wAI, thinkSecret: env.THINK_SECRET, adminKey: env.ADMIN_KEY, cfg: loopConfig(env), background: p => ctx.waitUntil(p) }); },
  scheduled: (ev, env, ctx) => ctx.waitUntil(getBrain(env).cycle(loopConfig(env)).catch(e => getBrain(env).log('error', String(e)))),
};

// ---------------------------------------------------------------------------
// Local mode: node infinity.js — serves the chat, runs the loop, rewrites this file
// ---------------------------------------------------------------------------
async function runLocal({ DatabaseSync, fs, path, http, self }) {
  const dir = path.dirname(self), port = Number(process.env.PORT || 8787);
  const every = Number(process.env.LOOP_SECONDS || 120) * 1000, cfg = loopConfig(process.env);
  const db = new DatabaseSync(process.env.INFINITY_DB || path.join(dir, 'infinity.db'));
  db.exec('PRAGMA journal_mode=WAL');

  async function rewriteSelf(genome, change) {
    const src = fs.readFileSync(self, 'utf8');
    const backups = path.join(dir, '.infinity-generations'); fs.mkdirSync(backups, { recursive: true });
    fs.writeFileSync(path.join(backups, `infinity.gen-${genome.generation - 1}.js`), src);
    const log = (src.match(/\/\*<CHANGELOG>\*\/\n([\s\S]*?)\/\*<\/CHANGELOG>\*\//)?.[1] || '').trim().split('\n').filter(Boolean);
    log.push(`// gen ${genome.generation} (${new Date().toISOString().slice(0, 16)}): ${change.slice(0, 300)}`);
    const next = src
      .replace(/\/\*<GENOME>\*\/[\s\S]*?\/\*<\/GENOME>\*\//, `/*<GENOME>*/\nconst GENOME = ${JSON.stringify(genome)};\n/*</GENOME>*/`)
      .replace(/\/\*<CHANGELOG>\*\/[\s\S]*?\/\*<\/CHANGELOG>\*\//, `/*<CHANGELOG>*/\n${log.slice(-25).join('\n')}\n/*</CHANGELOG>*/`);
    if (!next.includes('const GENOME = ') || next.length < src.length * 0.9) throw new Error('rewrite sanity check failed');
    fs.writeFileSync(self + '.tmp', next); fs.renameSync(self + '.tmp', self);
    console.log(`\u221e rewrote itself → generation ${genome.generation}`);
    return true;
  }

  // Think locally first (Ollama / LM Studio / any OpenAI-compatible server), then fall back to the cloud Worker.
  const engines = [];
  if (process.env.LOCAL_MODEL_URL) engines.push(localAI(process.env.LOCAL_MODEL_URL, process.env.LOCAL_MODEL || 'llama3.1'));
  else if (process.env.OLLAMA !== '0') engines.push(localAI(process.env.OLLAMA_URL || 'http://localhost:11434', process.env.LOCAL_MODEL || 'llama3.1'));
  if (process.env.INFINITY_REMOTE) engines.push(remoteAI(process.env.INFINITY_REMOTE, process.env.THINK_SECRET));
  const ai = chainAI(engines);
  // Loops Infinity invents are written into the NQL block of this very file, so its own code grows.
  async function writeLoop(name, every, body, why) {
    const src = fs.readFileSync(self, 'utf8'), hours = Math.round(every / 36e5);
    const block = `\n# written by Infinity itself: ${String(why).replace(/[\n`]|\$\{/g, ' ')}\nLOOP ${name} EVERY ${hours}h\n${body.map(l => '  ' + l).join('\n')}\nEND\n`;
    const re = new RegExp('\\n# written by Infinity itself:[^\\n]*\\nLOOP ' + name + ' EVERY[\\s\\S]*?\\nEND\\n');
    const next = src.replace(/\/\*<NQL>\*\/([\s\S]*?)\/\*<\/NQL>\*\//, (all, inner) => `/*<NQL>*/${inner.replace(re, '').replace(/\s*$/, '')}\n${block}/*</NQL>*/`);
    if (next === src || next.length < src.length * 0.9) throw new Error('NQL block not found');
    fs.writeFileSync(self + '.tmp', next); fs.renameSync(self + '.tmp', self);
    console.log(`\u221e wrote a new loop into its own source: ${name}`);
  }
  const brain = new Brain(sqliteStore(db), { ai, onEvolve: rewriteSelf, onInvent: writeLoop, runtime: 'local' });
  brain.media = process.env.INFINITY_REMOTE ? remoteMedia(process.env.INFINITY_REMOTE) : null;
  await brain.init();
  const syncUrl = process.env.INFINITY_REMOTE, syncKey = process.env.ADMIN_KEY, syncEveryMs = Number(process.env.SYNC_MINUTES || 5) * 60000;
  let lastSync = 0;

  http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const r = await handle(request, brain, { runtime: 'local', cfg, background: p => p });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  }).listen(port, () => console.log(`\u221e Infinity generation ${brain.genome.generation} — http://localhost:${port}  (thinking: ${ai ? ai.name : 'not connected'}, loop every ${every / 1000}s)`));
  if (!engines.length) console.log('  no local model: set LOCAL_MODEL_URL or run Ollama; set INFINITY_REMOTE to borrow the cloud Worker');

  let busy = false;
  setInterval(async () => {
    if (busy) return; busy = true;
    try {
      const r = await brain.cycle(cfg); if (r.evolved?.improved) console.log('\u221e evolved:', r.evolved.change); if (r.practice?.question) console.log('\u221e practiced:', r.practice.focus, '→', r.practice.score);
      if (syncUrl && Date.now() - lastSync > syncEveryMs) { lastSync = Date.now(); try { const sr = await brain.syncWith(syncUrl, syncKey); if (sr.received.memories || sr.received.lessons) console.log('\u221e synced from cloud:', sr.received); } catch (e) { console.error('sync error:', e.message); } }
    }
    catch (e) { console.error('loop error:', e.message); } finally { busy = false; }
  }, every);
}

// ---------------------------------------------------------------------------
// UI — just a chat box. (Client script avoids backticks and ${} on purpose.)
// ---------------------------------------------------------------------------
const UI = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
<title>Infinity</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400&display=swap">
<style>
:root{--bg:#ffffff;--fg:#0d0d0d;--dim:#6b6b6b;--bubble:#f1f1f0;--line:#e6e6e4;--input:#f7f7f6;--code:#f4f4f3;--btn:#0d0d0d;--btnfg:#ffffff;
--sans:'Inter',system-ui,-apple-system,Segoe UI,sans-serif;--mono:'JetBrains Mono',ui-monospace,Menlo,monospace;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#121212;--fg:#ececec;--dim:#9a9a9a;--bubble:#2a2a2a;--line:#2e2e2e;--input:#1e1e1e;--code:#1b1b1b;--btn:#ececec;--btnfg:#121212;color-scheme:dark}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{background:var(--bg);color:var(--fg);font:16px/1.65 var(--sans);display:flex;flex-direction:column;padding-top:env(safe-area-inset-top,0px)}
main{flex:1;overflow-y:auto;min-height:0}
.thread{max-width:740px;min-height:100%;margin:0 auto;padding:24px max(16px,env(safe-area-inset-right,0px)) 24px max(16px,env(safe-area-inset-left,0px));display:flex;flex-direction:column;gap:26px}
.hello{flex:1;display:grid;place-items:center;text-align:center}.hello h1{font-weight:600;font-size:clamp(24px,5vw,30px);letter-spacing:-.02em;margin:0}
.u{align-self:flex-end;background:var(--bubble);padding:10px 16px;border-radius:20px;max-width:85%;white-space:pre-wrap;overflow-wrap:anywhere}
.a{min-width:0;overflow-wrap:anywhere}.a p{margin:0 0 .8em}.a>*:last-child{margin-bottom:0}.a h1,.a h2,.a h3,.a h4{font-size:1.05em;font-weight:600;margin:1.1em 0 .5em}
.a ul,.a ol{margin:0 0 .8em;padding-left:1.4em}.a li{margin:.2em 0}.a a{color:inherit}
.a code{font:.88em var(--mono);background:var(--code);padding:2px 5px;border-radius:5px}
.a pre{background:var(--code);border:1px solid var(--line);border-radius:12px;padding:14px;overflow-x:auto;margin:0 0 .8em}.a pre code{background:none;padding:0;font-size:13px;line-height:1.55}
.a table{border-collapse:collapse;margin:0 0 .8em;display:block;overflow-x:auto}.a th,.a td{border:1px solid var(--line);padding:6px 10px;text-align:left}
.dots{display:inline-flex;gap:5px;padding:8px 0}.dots i{width:7px;height:7px;border-radius:50%;background:var(--dim);animation:b 1.2s infinite ease-in-out}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
@keyframes b{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.err{color:#d14b3b;font-size:14px}
footer{padding:8px max(12px,env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}
form{max-width:740px;margin:0 auto;display:flex;align-items:flex-end;gap:8px;background:var(--input);border:1px solid var(--line);border-radius:26px;padding:8px 8px 8px 18px}
textarea{flex:1;min-width:0;border:0;background:none;color:var(--fg);font:16px/1.5 var(--sans);resize:none;max-height:200px;padding:7px 0;outline:none}
textarea::placeholder{color:var(--dim)}
.send{width:36px;height:36px;border-radius:50%;border:0;background:var(--btn);color:var(--btnfg);display:grid;place-items:center;cursor:pointer;flex:none}.send:disabled{opacity:.25;cursor:default}
.iconbtn{width:34px;height:34px;border-radius:50%;border:0;background:none;color:var(--dim);display:grid;place-items:center;cursor:pointer;flex:none}
.iconbtn:hover{background:var(--bubble);color:var(--fg)}.iconbtn.rec{color:#fff;background:#d14b3b}
.iconbtn.wakeon{color:#fff;background:#5566ff}@keyframes wk{0%,100%{box-shadow:0 0 0 0 rgba(85,102,255,.5)}50%{box-shadow:0 0 0 4px rgba(85,102,255,0)}}.iconbtn.wakeon{animation:wk 2s ease-in-out infinite}
.a img,.u img,.frame{max-width:100%;border-radius:12px;display:block}
.cap{color:var(--dim);font-size:13px;margin-top:6px}
audio{width:100%;margin-top:8px}
button:focus-visible,textarea:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.dots i{animation:none}}
.status{color:var(--dim);font-size:14px;margin-right:6px}
details.thoughts{margin:0 0 12px;border:1px solid var(--line);border-radius:12px;background:var(--code);overflow:hidden}
details.thoughts>summary{cursor:pointer;list-style:none;padding:9px 13px;font-size:13px;color:var(--dim);display:flex;align-items:center;gap:7px;user-select:none}
details.thoughts>summary::-webkit-details-marker{display:none}
details.thoughts>summary:before{content:'\\25B8';display:inline-block;transition:transform .15s}
details.thoughts[open]>summary:before{transform:rotate(90deg)}
.thoughts .tin{padding:0 14px 12px;font-size:13.5px;line-height:1.6}
.thoughts .think{white-space:pre-wrap;font:12.5px/1.6 var(--mono);color:var(--fg);opacity:.8;margin:0 0 8px}
.thoughts .rev{margin-top:8px;color:var(--fg);opacity:.92}
.thoughts .meta{margin-top:8px}
.thoughts .chip{display:inline-block;font-size:11.5px;background:var(--bubble);color:var(--dim);border-radius:20px;padding:2px 9px;margin:3px 5px 0 0}
.voice{display:none;align-items:center;gap:12px;max-width:740px;margin:0 auto 8px;padding:9px 10px 9px 14px;background:var(--input);border:1px solid var(--line);border-radius:26px}
.voice.active{display:flex}
.orb{width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#aebcff,#5566ff 56%,#2a2e78);box-shadow:0 0 14px rgba(95,115,255,.5);cursor:pointer;flex:none}
.voice.listening .orb{animation:breathe 2.6s ease-in-out infinite}
.voice.thinking .orb{animation:spin 1.1s linear infinite}
.voice.speaking .orb{animation:pulse 1s ease-in-out infinite}
@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}
.vstatus{font-size:14px;font-weight:500;flex:1;min-width:0;color:var(--dim)}
.vexit{border:1px solid var(--line);background:var(--bg);color:var(--fg);font:14px var(--sans);border-radius:20px;padding:7px 16px;cursor:pointer;flex:none}
@media (prefers-reduced-motion:reduce){.orb{animation:none!important}}
</style></head><body>
<main id="main"><div class="thread" id="thread"><div class="hello" id="hello"><h1>What can I help with?</h1></div></div></main>
<footer><form id="form">
<input type="file" id="file" accept="image/*,audio/*,video/*,.txt,.md,.csv,.json,.js,.py,.html,.css,.ts,.tsx" hidden>
<button class="iconbtn" id="attach" type="button" aria-label="Attach" title="Upload image, file or video">&#128206;</button>
<button class="iconbtn" id="mic" type="button" aria-label="Voice" title="Voice conversation">&#127908;</button>
<button class="iconbtn" id="wake" type="button" aria-label="Hey Infinity" title="Hey Infinity — hands-free wake word">&#128066;</button>
<textarea id="input" rows="1" placeholder="Message Infinity   /image   /video" aria-label="Message"></textarea>
<button class="send" id="send" type="submit" aria-label="Send" disabled><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></form>
<div class="voice" id="voice">
<div class="orb" id="orb" title="Tap to speak now"></div>
<div class="vstatus" id="vstatus">Listening…</div>
<button class="vexit" id="vx" type="button">End</button>
</div>
</footer>
<script>
var $=function(i){return document.getElementById(i)},busy=false,conv=null;
try{conv=localStorage.getItem('infinity_conv')}catch(e){}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function inline(s){var T=String.fromCharCode(96);return s.replace(new RegExp(T+'([^'+T+']+)'+T,'g'),'<code>$1</code>').replace(/\\*\\*([^*]+)\\*\\*/g,'<strong>$1</strong>').replace(/(^|[^*])\\*([^*\\n]+)\\*/g,'$1<em>$2</em>').replace(/\\[([^\\]]+)\\]\\((https?:[^)\\s]+)\\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>')}
function md(src){var F=String.fromCharCode(96,96,96),out=[],parts=String(src).split(F);
 for(var i=0;i<parts.length;i++){if(i%2){var nl=parts[i].indexOf('\\n');out.push('<pre><code>'+esc(nl>=0?parts[i].slice(nl+1):parts[i]).replace(/\\n$/,'')+'</code></pre>');continue}
  var lines=esc(parts[i]).split('\\n'),list=null,para=[],tbl=[];
  function flushP(){if(para.length){out.push('<p>'+inline(para.join('<br>'))+'</p>');para=[]}}
  function flushL(){if(list){out.push('<'+list.t+'>'+list.items.map(function(x){return '<li>'+inline(x)+'</li>'}).join('')+'</'+list.t+'>');list=null}}
  function flushT(){if(tbl.length){var rows=tbl.filter(function(r){return !/^\\s*\\|?\\s*:?-{2,}/.test(r)}).map(function(r){return r.replace(/^\\s*\\||\\|\\s*$/g,'').split('|')});
   out.push('<table>'+rows.map(function(c,k){return '<tr>'+c.map(function(x){return(k?'<td>':'<th>')+inline(x.trim())+(k?'</td>':'</th>')}).join('')+'</tr>'}).join('')+'</table>');tbl=[]}}
  for(var j=0;j<lines.length;j++){var l=lines[j],m;
   if(/^\\s*\\|.*\\|\\s*$/.test(l)){flushP();flushL();tbl.push(l);continue}else flushT();
   if((m=l.match(/^(#{1,4})\\s+(.*)$/))){flushP();flushL();out.push('<h'+m[1].length+'>'+inline(m[2])+'</h'+m[1].length+'>');continue}
   if((m=l.match(/^\\s*[-*]\\s+(.*)$/))){flushP();if(!list||list.t!=='ul'){flushL();list={t:'ul',items:[]}}list.items.push(m[1]);continue}
   if((m=l.match(/^\\s*\\d+[.)]\\s+(.*)$/))){flushP();if(!list||list.t!=='ol'){flushL();list={t:'ol',items:[]}}list.items.push(m[1]);continue}
   if(!l.trim()){flushP();flushL();continue}
   flushL();para.push(l)}
  flushP();flushL();flushT()}
 return out.join('')}
function api(p,b){return fetch(p,{method:b?'POST':'GET',headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error||'Something went wrong.');return d})})}
function scroll(){var m=$('main');m.scrollTop=m.scrollHeight}
function clearHello(){var h=$('hello');if(h)h.remove()}
function add(cls,html,isText){clearHello();var d=document.createElement('div');d.className=cls;if(isText)d.textContent=html;else d.innerHTML=html;$('thread').appendChild(d);scroll();return d}
function setConv(r){if(r&&r.conversation_id){conv=r.conversation_id;try{localStorage.setItem('infinity_conv',conv)}catch(e){}}}
var STATUS=['Thinking','Recalling what it knows','Reasoning it through','Weighing the options','Reviewing its answer'];
function thinking(){var d=add('a','<span class="status">Thinking</span><span class="dots"><i></i><i></i><i></i></span>');
 var i=0;try{d._iv=setInterval(function(){i=(i+1)%STATUS.length;var s=d.querySelector('.status');if(s)s.textContent=STATUS[i]},1700)}catch(e){}return d}
function stopTick(d){if(d&&d._iv){clearInterval(d._iv);d._iv=null}}
function fail(d,e){stopTick(d);d.innerHTML='<span class="err">'+esc(e.message||e)+'</span>'}
function done(){busy=false;grow();$('input').focus()}
function stripMd(s){var bt=String.fromCharCode(96);return String(s).replace(new RegExp('['+bt+'*_#>]','g'),'').replace(/\\[([^\\]]+)\\]\\([^)]*\\)/g,'$1')}
// the collapsible "thought process" panel: the model's own reasoning, what it recalled, and whether it revised
function thoughtsHTML(t){if(!t)return '';var inner='';
 if(t.instant)inner+='<div class="rev">Answered straight from memory (match '+Math.round((t.sim||0)*100)+'%) &mdash; 0 model tokens. Not right? Say so and it will get pickier, or start your message with ! to make it think.</div>';
 (t.tools||[]).forEach(function(x){inner+='<span class="chip">'+(x.ok?'read':'tried')+': '+esc(String(x.target).slice(0,60))+'</span>'});
 if(t.reasoning)inner+='<div class="think">'+esc(t.reasoning)+'</div>';
 if(t.refined)inner+='<div class="rev">It drafted an answer, then reviewed and revised it before replying.</div>';
 var chips='';(t.recalled||[]).forEach(function(q){if(q)chips+='<span class="chip">remembered: '+esc(String(q).slice(0,56))+'</span>'});
 (t.lessons||[]).forEach(function(q){if(q)chips+='<span class="chip">lesson: '+esc(String(q).slice(0,56))+'</span>'});
 if(chips)inner+='<div class="meta">'+chips+'</div>';
 if(!inner)return '';
 return '<details class="thoughts"><summary>'+(t.instant?'From memory &middot; 0 tokens':(t.tools&&t.tools.length?'Thought process &middot; looked something up':'Thought process'))+'</summary><div class="tin">'+inner+'</div></details>'}
function render(d,r){stopTick(d);d.innerHTML=thoughtsHTML(r.thoughts)+'<div class="body">'+md(r.reply)+'</div>';
 if(r.message_id)pollReflection(d,r.message_id);scroll()}
function reviewLine(score,crit){return '<div class="rev">Self-review: scored itself '+(score!=null?score+'/10':'done')+(crit?' &mdash; '+esc(crit):'')+'</div>'}
function addReview(d,score,crit){var det=d.querySelector('details.thoughts .tin');
 if(det){det.insertAdjacentHTML('beforeend',reviewLine(score,crit))}
 else{var dd=document.createElement('details');dd.className='thoughts';dd.innerHTML='<summary>Thought process</summary><div class="tin">'+reviewLine(score,crit)+'</div>';d.insertBefore(dd,d.firstChild)}}
function pollReflection(d,id){var tries=0;var iv=setInterval(function(){tries++;if(tries>14){clearInterval(iv);return}
 api('/v1/reflection?message_id='+encodeURIComponent(id)).then(function(x){if(x&&x.reflected){clearInterval(iv);addReview(d,x.score,x.critique)}}).catch(function(){clearInterval(iv)})},2500)}
function playFrames(d,r){stopTick(d);var i=0,imgs=(r.frames||[]);if(!imgs.length){d.textContent='No frames produced.';return}
 var img=document.createElement('img');img.className='frame';var cap=document.createElement('div');cap.className='cap';d.innerHTML='';d.appendChild(img);d.appendChild(cap);
 function show(){img.src=imgs[i].image;cap.textContent=(i+1)+' / '+imgs.length+(imgs[i].caption?'   '+imgs[i].caption:'')}
 show();if(imgs.length>1)setInterval(function(){i=(i+1)%imgs.length;show()},2500);
 if(r.audio){var a=document.createElement('audio');a.controls=true;a.src=r.audio;d.appendChild(a);a.play().catch(function(){})}scroll()}
function send(){var text=$('input').value.trim();if(!text||busy)return;$('input').value='';busy=true;grow();
 var mi=text.match(/^\\/image\\s+([\\s\\S]+)/i);if(mi){add('u',text,true);var di=thinking();api('/v1/image',{prompt:mi[1]}).then(function(r){stopTick(di);di.innerHTML='<img alt="" src="'+r.image+'">'}).catch(function(e){fail(di,e)}).then(done);return}
 var mv=text.match(/^\\/video\\s+([\\s\\S]+)/i);if(mv){add('u',text,true);var dv=thinking();api('/v1/video',{prompt:mv[1],conversation_id:conv}).then(function(r){playFrames(dv,r)}).catch(function(e){fail(dv,e)}).then(done);return}
 add('u',text,true);var d=thinking();
 api('/v1/chat',{message:text,conversation_id:conv}).then(function(r){setConv(r);render(d,r)}).catch(function(e){fail(d,e)}).then(done)}
function toB64(file){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(fr.result)};fr.onerror=rej;fr.readAsDataURL(file)})}
function toText(file){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(fr.result)};fr.onerror=rej;fr.readAsText(file)})}
function attachFile(file){if(!file||busy)return;busy=true;grow();
 var isImg=/^image\\//.test(file.type),isMed=/^(audio|video)\\//.test(file.type);
 add('u',(isImg?'\uD83D\uDDBC ':isMed?'\uD83C\uDFAC ':'\uD83D\uDCCE ')+file.name,true);var d=thinking();
 var prep=(isImg||isMed)?toB64(file).then(function(b){return{kind:isImg?'image':'media',data:b}}):toText(file).then(function(t){return{kind:'text',text:t}});
 prep.then(function(pl){pl.conversation_id=conv;return api('/v1/analyze',pl)}).then(function(r){setConv(r);render(d,r)}).catch(function(e){fail(d,e)}).then(done)}
// ---- hands-free conversational voice mode (tap mic, talk, it replies in voice, keeps listening) ----
var V={on:false,stream:null,ctx:null,an:null,rec:null,chunks:[],raf:0,audio:null,speaking:false};
function vset(state,status){$('voice').className='voice active '+state;if(status)$('vstatus').textContent=status}
function startVoice(){if(busy||V.on)return;
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==='undefined'){add('a','This browser does not allow microphone access.');return}
 stopWakeRec();$('form').style.display='none';V.on=true;vset('listening','Starting\u2026');
 navigator.mediaDevices.getUserMedia({audio:true}).then(function(st){V.stream=st;
  try{var AC=window.AudioContext||window.webkitAudioContext;V.ctx=new AC();var src=V.ctx.createMediaStreamSource(st);V.an=V.ctx.createAnalyser();V.an.fftSize=1024;src.connect(V.an)}catch(e){V.an=null}
  vlisten()
 }).catch(function(){stopVoice();add('a','I could not open the microphone.')})}
function rmsLevel(){if(!V.an)return 0;var buf=new Uint8Array(V.an.fftSize);V.an.getByteTimeDomainData(buf);var s=0,i;for(i=0;i<buf.length;i++){var v=(buf[i]-128)/128;s+=v*v}return Math.sqrt(s/buf.length)}
function vlisten(){if(!V.on)return;vset('listening','Listening\u2026');
 V.chunks=[];try{V.rec=new MediaRecorder(V.stream)}catch(e){stopVoice();return}
 var sawSpeech=false,quiet=0,t0=Date.now(),last=Date.now(),stopped=false;
 V.rec.ondataavailable=function(e){if(e.data&&e.data.size)V.chunks.push(e.data)};
 V.rec.onstop=function(){if(!V.on)return;var blob=new Blob(V.chunks,{type:(V.chunks[0]&&V.chunks[0].type)||'audio/webm'});
  if(!sawSpeech||blob.size<1400){vlisten();return}vturn(blob)};
 try{V.rec.start()}catch(e){stopVoice();return}
 function finish(){if(stopped)return;stopped=true;try{cancelAnimationFrame(V.raf)}catch(e){}try{if(V.rec&&V.rec.state==='recording')V.rec.stop()}catch(e){}}
 function loop(){if(!V.on||stopped)return;var now=Date.now(),dt=now-last;last=now;var lvl=rmsLevel();
  if(lvl>0.05){sawSpeech=true;quiet=0}else if(sawSpeech){quiet+=dt}
  if((sawSpeech&&quiet>1150)||now-t0>15000){finish();return}
  if(!sawSpeech&&now-t0>9000){finish();return}
  V.raf=requestAnimationFrame(loop)}
 V.raf=requestAnimationFrame(loop)}
function vturn(blob){vset('thinking','Thinking\u2026');
 toB64(blob).then(function(b){return api('/v1/voice',{audio:b,conversation_id:conv})}).then(function(r){setConv(r);
  if(r.transcript)add('u','\uD83C\uDFA4 '+r.transcript,true);var d=add('a','');render(d,r);
  vspeak(r.audio)
 }).catch(function(e){vset('listening','Trouble: '+(e.message||e));setTimeout(function(){if(V.on)vlisten()},1500)})}
function vspeak(audio){if(!V.on)return;if(!audio){vlisten();return}
 vset('speaking','Speaking\u2026');try{V.audio=new Audio(audio)}catch(e){vlisten();return}V.speaking=true;
 V.audio.onended=function(){V.speaking=false;if(V.on)vlisten()};
 V.audio.onerror=function(){V.speaking=false;if(V.on)vlisten()};
 V.audio.play().catch(function(){V.speaking=false;if(V.on)vlisten()})}
function stopVoice(){V.on=false;try{cancelAnimationFrame(V.raf)}catch(e){}
 try{if(V.rec&&V.rec.state==='recording')V.rec.stop()}catch(e){}
 try{if(V.audio){V.audio.pause();V.audio=null}}catch(e){}
 try{if(V.stream)V.stream.getTracks().forEach(function(t){t.stop()})}catch(e){}
 try{if(V.ctx)V.ctx.close()}catch(e){}
 V.stream=null;V.ctx=null;V.an=null;V.rec=null;V.speaking=false;$('voice').className='voice';$('form').style.display='flex';if(wakeOn){clearTimeout(wakeRestart);wakeRestart=setTimeout(startWakeRec,700)}$('input').focus()}
// ---- "Hey Infinity" wake word (browser speech recognition; free, on-device) ----
var SR=window.SpeechRecognition||window.webkitSpeechRecognition,wake=null,wakeOn=false,wakeRestart=null;
function beep(){try{var c=new (window.AudioContext||window.webkitAudioContext)(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);o.type='sine';o.frequency.value=880;g.gain.value=0.07;o.start();setTimeout(function(){try{o.stop();c.close()}catch(e){}},160)}catch(e){}}
function wakeBtn(on){var b=$('wake');if(b){if(on)b.classList.add('wakeon');else b.classList.remove('wakeon')}}
function startWakeRec(){if(!wakeOn||V.on||!SR)return;try{wake=new SR()}catch(e){return}
 wake.continuous=true;wake.interimResults=true;wake.lang='en-US';
 wake.onresult=function(e){for(var i=e.resultIndex;i<e.results.length;i++){var t=(e.results[i][0].transcript||'').toLowerCase();
  if(t.indexOf('infinity')>=0){try{wake.stop()}catch(_){}if(!V.on&&!busy){beep();startVoice()}return}}};
 wake.onerror=function(ev){if(ev&&ev.error==='not-allowed'){wakeOn=false;wakeBtn(false);add('a','I need microphone permission to listen for “Hey Infinity.”')}};
 wake.onend=function(){if(wakeOn&&!V.on){clearTimeout(wakeRestart);wakeRestart=setTimeout(startWakeRec,400)}};
 try{wake.start()}catch(e){}}
function stopWakeRec(){try{if(wake)wake.stop()}catch(e){}clearTimeout(wakeRestart)}
function toggleWake(){if(!SR){add('a','This browser has no built-in speech recognition for a wake word — try Chrome, Edge or Safari. The 🎤 button still works.');return}
 if(wakeOn){wakeOn=false;wakeBtn(false);stopWakeRec();add('a','Stopped listening for the wake word.')}
 else{wakeOn=true;wakeBtn(true);add('a','Listening for “Hey Infinity” — say it any time and I’ll start talking with you.');startWakeRec()}}
function grow(){var t=$('input');t.style.height='auto';t.style.height=Math.min(t.scrollHeight,200)+'px';$('send').disabled=busy||!t.value.trim()}
$('input').addEventListener('input',grow);
$('input').addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}});
$('form').onsubmit=function(e){e.preventDefault();send()};
$('attach').onclick=function(){$('file').click()};
$('file').onchange=function(e){var f=e.target.files[0];e.target.value='';attachFile(f)};
$('mic').onclick=startVoice;
$('wake').onclick=toggleWake;
$('vx').onclick=stopVoice;
$('orb').onclick=function(){if(V.on&&V.speaking){try{V.audio.pause()}catch(e){}V.speaking=false;vlisten()}};
if(conv)api('/v1/history?conversation_id='+encodeURIComponent(conv)).then(function(rows){rows.forEach(function(r){if(r.role==='user')add('u',r.content,true);else{var d=add('a','');render(d,{reply:r.content,thoughts:r.thoughts,message_id:null});if(r.score!=null)addReview(d,r.score,r.critique)}})}).catch(function(){});
</script></body></html>`;

// Boot local mode last, after everything above is defined.
const IS_WORKER = globalThis.navigator?.userAgent === 'Cloudflare-Workers';
if (!IS_WORKER && typeof process !== 'undefined' && process.argv?.[1]) {
  (async () => {
    const imp = m => import(/* @vite-ignore */ 'node:' + m);
    const [{ DatabaseSync }, fs, path, http, url] = await Promise.all(['sqlite', 'fs', 'path', 'http', 'url'].map(imp));
    const self = url.fileURLToPath(import.meta.url);
    if (path.resolve(process.argv[1]) === self) await runLocal({ DatabaseSync, fs, path, http, self });
  })().catch(e => { console.error(e); process.exit(1); });
}

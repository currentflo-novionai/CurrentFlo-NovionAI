// CurrentFlo CRM — served at currentflo.com/crm (Cloudflare Worker + D1 + Workers AI)
let HTML = null;
async function page(env) {
  if (HTML) return HTML;
  const n = parseInt(await env.ASSETS.get('page:parts') || '0', 10);
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => env.ASSETS.get('page:' + i)));
  if (!n || parts.some(p => p == null)) return null;
  return (HTML = parts.join(''));
}
const COLLS = new Set(['leads','calls','forms','sequences','posts','campaigns','audiences','config']);
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
let ready = false;

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function ensure(env) {
  if (ready) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS crm_docs (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT DEFAULT (datetime('now')), PRIMARY KEY (coll, id))").run();
  ready = true;
}

function safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function extractJson(s) {
  if (s && typeof s === 'object') return s;
  s = String(s || '').trim().replace(/^\x60\x60\x60(?:json)?/i, '').replace(/\x60\x60\x60$/, '').trim();
  try { return JSON.parse(s); } catch (e) {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) {} }
  return null;
}

async function ai(env, messages, wantJson) {
  const msgs = messages.slice(-30).map(m => ({ role: ['system','assistant','user'].includes(m.role) ? m.role : 'user', content: String(m.content || '').slice(0, 20000) }));
  if (wantJson) msgs.unshift({ role: 'system', content: 'Respond with ONLY one valid JSON object. No prose, no code fences.' });
  const r = await env.AI.run(MODEL, { messages: msgs, max_tokens: 2048, temperature: 0.4 });
  const raw = r && (r.response ?? r.result?.response ?? '');
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
  return wantJson ? { text, value: extractJson(raw) } : { text };
}


async function syncSite(env) {
  if (!env.SITE_DB) return;
  const cur = await env.DB.prepare("SELECT data FROM crm_docs WHERE coll = 'config' AND id = 'sync'").first();
  const st = cur ? JSON.parse(cur.data) : {};
  let insLast = st.insLastId || 0, solLast = st.solarLastId || 0, dataLast = st.dataLastId || 0;
  const ins = (await env.SITE_DB.prepare("SELECT id, created_at, first_name, last_name, phone, email, city, state, zip, policy_type, face_amount, age, tobacco, best_time, consent, source FROM ins_leads WHERE id > ?1 ORDER BY id LIMIT 200").bind(insLast).all()).results;
  let sol = [];
  try { sol = (await env.SITE_DB.prepare("SELECT * FROM solar_leads WHERE id > ?1 ORDER BY id LIMIT 200").bind(solLast).all()).results; } catch (e) {}
  let dreq = [];
  try { dreq = (await env.SITE_DB.prepare("SELECT * FROM data_requests WHERE id > ?1 ORDER BY id LIMIT 200").bind(dataLast).all()).results; } catch (e) {}
  if (!ins.length && !sol.length && !dreq.length) return;
  const emails = [...ins, ...sol].map(r => String(r.email || '').toLowerCase()).filter(Boolean);
  const supp = new Set();
  if (emails.length) {
    const qs = emails.map((_, i) => '?' + (i + 1)).join(',');
    try { (await env.SITE_DB.prepare('SELECT lower(email) e FROM suppression WHERE lower(email) IN (' + qs + ')').bind(...emails).all()).results.forEach(x => supp.add(x.e)); } catch (e) {}
  }
  const iso = s => String(s || '').replace(' ', 'T') + 'Z';
  const answers = pairs => { const o = {}; pairs.forEach(([k, v]) => { if (v != null && v !== '') o[k] = String(v); }); return o; };
  const put = doc => env.DB.prepare("INSERT OR IGNORE INTO crm_docs (coll, id, data) VALUES ('leads', ?1, ?2)").bind(doc.id, JSON.stringify(doc));
  const stmts = [];
  for (const r of ins) {
    const at = iso(r.created_at);
    stmts.push(put({ id: 'ins-' + r.id, first: r.first_name || '', last: r.last_name || '', phone: r.phone || '', email: r.email || '', address: '', city: r.city || '', state: String(r.state || '').toUpperCase().slice(0, 2), birthday: '', interests: [], vertical: 'Life Insurance', source: 'Form', stage: 'New', notes: [{ t: at, text: 'Quote request from currentflo.com' + (r.source ? ' (' + r.source + ')' : '') }], consent: r.consent === 1, dnc: supp.has(String(r.email || '').toLowerCase()), createdAt: at, updatedAt: at, formAnswers: answers([['Policy type', r.policy_type], ['Coverage', r.face_amount], ['Age', r.age], ['Tobacco', r.tobacco], ['Best time', r.best_time], ['ZIP', r.zip], ['Source page', r.source]]), siteId: r.id }));
    insLast = Math.max(insLast, r.id);
  }
  for (const r of sol) {
    const at = iso(r.created_at);
    const interests = []; if (r.bill === '$200–300' || r.bill === '$300+') interests.push('high bills'); if (r.homeowner === 'Yes') interests.push('homeowner'); if (r.shade === 'Full sun') interests.push('full sun roof');
    stmts.push(put({ id: 'sol-' + r.id, first: r.first_name || '', last: r.last_name || '', phone: r.phone || '', email: r.email || '', address: r.address || '', city: r.city || '', state: String(r.state || 'OR').toUpperCase().slice(0, 2), birthday: '', interests, vertical: 'Solar', source: 'Form', stage: 'New', notes: [{ t: at, text: 'Solar savings review request from currentflo.com/solar' + (r.meet_pref ? ' · prefers ' + r.meet_pref : '') }], consent: r.consent === 1, dnc: supp.has(String(r.email || '').toLowerCase()), createdAt: at, updatedAt: at, formAnswers: answers([['Homeowner', r.homeowner], ['Monthly bill', r.bill], ['Utility', r.utility], ['Roof shade', r.shade], ['Meeting preference', r.meet_pref], ['ZIP', r.zip], ['Source page', r.source]]), siteId: r.id }));
    solLast = Math.max(solLast, r.id);
  }
  for (const r of dreq) {
    const at = iso(r.created_at); const parts = String(r.name || '').trim().split(/\s+/);
    stmts.push(put({ id: 'data-' + r.id, first: parts.shift() || '', last: parts.join(' '), phone: r.phone || '', email: r.email || '', address: '', city: '', state: '', birthday: '', interests: [r.industry, r.need].filter(Boolean).map(x => String(x).toLowerCase()), vertical: 'Data Clients', source: 'Form', stage: 'New', notes: [{ t: at, text: 'Data access request from ' + (r.company || 'unknown company') + (r.message ? ': ' + r.message : '') }], consent: r.consent === 1, dnc: false, createdAt: at, updatedAt: at, formAnswers: answers([['Company', r.company], ['Industry', r.industry], ['Needs', r.need], ['Markets', r.markets], ['Message', r.message], ['Source page', r.source]]), siteId: r.id }));
    dataLast = Math.max(dataLast, r.id);
  }
  stmts.push(env.DB.prepare("INSERT INTO crm_docs (coll, id, data) VALUES ('config', 'sync', ?1) ON CONFLICT(coll, id) DO UPDATE SET data = excluded.data").bind(JSON.stringify({ insLastId: insLast, solarLastId: solLast, dataLastId: dataLast, at: new Date().toISOString() })));
  await env.DB.batch(stmts);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === '/crm' || p === '/crm/') {
      const html = await page(env);
      if (!html) return new Response('CRM is updating, try again in a minute.', { status: 503 });
      return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' } });
    }
    if (p === '/crm/classic' || p === '/crm/classic/') { const r = await fetch(new Request(url.origin + '/crm', { headers: req.headers })); return new Response(r.body, { status: r.status, headers: r.headers }); }
    if (!p.startsWith('/crm/api/')) return Response.redirect(url.origin + '/crm', 302);

    if (!env.CRM_KEY || !safeEq(req.headers.get('x-crm-key') || '', env.CRM_KEY)) return json({ error: 'unauthorized' }, 401);
    await ensure(env);
    const rest = p.slice('/crm/api/'.length);
    const m = req.method;

    if (rest === 'ping') return json({ ok: true });

    if (rest === 'all' && m === 'GET') {
      try { await syncSite(env); } catch (e) { console.log('sync failed', String(e)); }
      const { results } = await env.DB.prepare('SELECT coll, id, data FROM crm_docs').all();
      const colls = {};
      for (const r of results) { (colls[r.coll] ||= []).push({ id: r.id, data: JSON.parse(r.data) }); }
      return json({ colls });
    }

    const dm = rest.match(/^doc\/([a-z]+)\/([A-Za-z0-9_.~:@+-]{1,120})$/);
    if (dm) {
      const [, coll, id] = dm;
      if (!COLLS.has(coll)) return json({ error: 'bad collection' }, 400);
      if (m === 'PUT') {
        const body = await req.text();
        if (body.length > 256 * 1024) return json({ error: 'too large' }, 413);
        let obj; try { obj = JSON.parse(body); } catch (e) { return json({ error: 'bad json' }, 400); }
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return json({ error: 'object required' }, 400);
        await env.DB.prepare("INSERT INTO crm_docs (coll, id, data, updated_at) VALUES (?1, ?2, ?3, datetime('now')) ON CONFLICT(coll, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").bind(coll, id, JSON.stringify(obj)).run();
        return json({ ok: true });
      }
      if (m === 'DELETE') {
        await env.DB.prepare('DELETE FROM crm_docs WHERE coll = ?1 AND id = ?2').bind(coll, id).run();
        return json({ ok: true });
      }
    }

    if (rest === 'ai' && m === 'POST') {
      if (!env.AI) return json({ error: 'AI not bound' }, 500);
      const b = await req.json().catch(() => ({}));
      if (!Array.isArray(b.messages) || !b.messages.length) return json({ error: 'messages required' }, 400);
      try { return json(await ai(env, b.messages, !!b.json)); }
      catch (e) { return json({ error: String(e && e.message || e) }, 502); }
    }

    return json({ error: 'not found' }, 404);
  }
};

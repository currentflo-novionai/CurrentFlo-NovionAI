import { CONNECTORS, runSync } from './connectors.js';
import { publishPost as publish } from './content.js';
import { seal, unseal, b64, unb64 } from './crypto.js';
import { he } from './auth.js';

export const uid = () => crypto.randomUUID();
export const log = (env, biz, conn, type, message) =>
  env.DB.prepare('INSERT INTO events (business_id, connection_id, type, message) VALUES (?,?,?,?)').bind(biz, conn, type, message).run();

// ---------- scoping and secrets ----------
const BLOCKED = new Set(['ADMIN_TOKEN', 'ENCRYPTION_KEY']);
export function scope(user, col) {
  col = col || 'business_id';
  if (user.admin && !user.id) return { sql: '', args: [] };
  return { sql: ' AND ' + col + ' IN (SELECT id FROM businesses WHERE owner_id=?)', args: [user.id] };
}
export async function getBiz(env, user, id) {
  const s = scope(user, 'id');
  const b = await env.DB.prepare('SELECT * FROM businesses WHERE id=?' + s.sql).bind(id, ...s.args).first();
  if (!b) throw he(404, 'business not found');
  return b;
}
export const noGuest = (user, what) => { if (user.guest) throw he(403, 'Sign up (free) to ' + (what || 'use this')); };

// Env for running a connector for one owner: their vault tokens, plus Worker-level secrets if the owner is an admin.
export async function envFor(env, ownerId) {
  const owner = ownerId ? await env.DB.prepare('SELECT role,is_guest FROM users WHERE id=?').bind(ownerId).first() : null;
  const out = { DB: env.DB, AI: env.AI };
  if (!ownerId || (owner && owner.role === 'admin')) for (const k of Object.keys(env)) if (typeof env[k] === 'string' && !BLOCKED.has(k)) out[k] = env[k];
  const rows = (await env.DB.prepare('SELECT name,value FROM vault WHERE owner_id=?').bind(ownerId || '_admin').all()).results;
  for (const r of rows) out[r.name] = await unseal(env, r.value);
  return out;
}
export const vaultOwner = (user) => user.id || '_admin';
export async function vaultList(env, user) {
  return (await env.DB.prepare('SELECT name,last4,updated_at FROM vault WHERE owner_id=? ORDER BY name').bind(vaultOwner(user)).all()).results;
}
export async function vaultSet(env, user, name, value) {
  noGuest(user, 'save tokens');
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(name) || BLOCKED.has(name)) throw he(400, 'Name must be UPPER_SNAKE_CASE');
  if (!value) throw he(400, 'value required');
  await env.DB.prepare('INSERT INTO vault (owner_id,name,value,last4) VALUES (?,?,?,?) ON CONFLICT(owner_id,name) DO UPDATE SET value=excluded.value,last4=excluded.last4,updated_at=datetime(\'now\')')
    .bind(vaultOwner(user), name, await seal(env, value), String(value).slice(-4)).run();
}
export const vaultDelete = (env, user, name) => env.DB.prepare('DELETE FROM vault WHERE owner_id=? AND name=?').bind(vaultOwner(user), name).run();

// ---------- businesses, tasks ----------
export async function listBusinesses(env, user) {
  const s = scope(user, 'b.id');
  return (await env.DB.prepare('SELECT b.*, (SELECT COUNT(*) FROM connections c WHERE c.business_id=b.id) connections, (SELECT COUNT(*) FROM records r WHERE r.business_id=b.id) records, (SELECT COUNT(*) FROM files f WHERE f.business_id=b.id) files, (SELECT COUNT(*) FROM tasks t WHERE t.business_id=b.id AND t.done=0) open_tasks FROM businesses b WHERE 1=1' + s.sql + ' ORDER BY b.name').bind(...s.args).all())
    .results.map((b) => ({ ...b, profile: JSON.parse(b.profile || '{}') }));
}
export async function createBusiness(env, user, b) {
  if (!b.name) throw he(400, 'name required');
  if (user.guest && (await env.DB.prepare('SELECT COUNT(*) n FROM businesses WHERE owner_id=?').bind(user.id).first()).n >= 3) throw he(403, 'Guests can create up to 3 businesses. Sign up for more.');
  const id = uid();
  const slug = b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + id.slice(0, 4);
  await env.DB.prepare('INSERT INTO businesses (id,name,slug,kind,owner_id,profile) VALUES (?,?,?,?,?,?)').bind(id, b.name, slug, b.kind || 'business', user.id, JSON.stringify(b.profile || {})).run();
  return { id };
}
export async function updateBusiness(env, user, id, b) {
  const cur = await getBiz(env, user, id);
  const profile = b.profile ? { ...JSON.parse(cur.profile || '{}'), ...b.profile } : JSON.parse(cur.profile || '{}');
  await env.DB.prepare('UPDATE businesses SET name=?, kind=?, profile=? WHERE id=?').bind(b.name || cur.name, b.kind || cur.kind, JSON.stringify(profile), id).run();
  return { ok: true };
}
export async function deleteBusiness(env, user, id) {
  await getBiz(env, user, id);
  const q = (sql) => env.DB.prepare(sql).bind(id).run();
  await q('DELETE FROM file_chunks WHERE file_id IN (SELECT id FROM files WHERE business_id=?)');
  for (const t of ['files', 'tasks', 'posts', 'ad_metrics', 'records', 'events', 'connections']) await q('DELETE FROM ' + t + ' WHERE business_id=?');
  await q('DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE business_id=?)');
  await q('DELETE FROM conversations WHERE business_id=?');
  await q('DELETE FROM memories WHERE business_id=?');
  await q('DELETE FROM businesses WHERE id=?');
  return { ok: true };
}
export async function businessOverview(env, user, id) {
  const b = await getBiz(env, user, id);
  const one = (sql) => env.DB.prepare(sql).bind(id).first();
  const [c, r, f, ad, p, ev, tasks] = await Promise.all([
    one('SELECT COUNT(*) n FROM connections WHERE business_id=?'), one('SELECT COUNT(*) n FROM records WHERE business_id=?'), one('SELECT COUNT(*) n FROM files WHERE business_id=?'),
    one("SELECT COALESCE(SUM(spend),0) s, COALESCE(SUM(revenue),0) r FROM ad_metrics WHERE business_id=? AND date >= date('now','-30 days')"),
    one("SELECT COUNT(*) n FROM posts WHERE business_id=? AND status IN ('draft','approved')"),
    env.DB.prepare('SELECT * FROM events WHERE business_id=? ORDER BY id DESC LIMIT 10').bind(id).all(),
    env.DB.prepare('SELECT * FROM tasks WHERE business_id=? ORDER BY done, created_at DESC LIMIT 50').bind(id).all(),
  ]);
  return { business: { ...b, profile: JSON.parse(b.profile || '{}') }, stats: { connections: c.n, records: r.n, files: f.n, ad_spend_30d: ad.s, ad_revenue_30d: ad.r, open_posts: p.n }, events: ev.results, tasks: tasks.results };
}
export async function listTasks(env, user, bizId) { await getBiz(env, user, bizId); return (await env.DB.prepare('SELECT * FROM tasks WHERE business_id=? ORDER BY done, created_at DESC').bind(bizId).all()).results; }
export async function createTask(env, user, bizId, text) {
  await getBiz(env, user, bizId);
  if (!text) throw he(400, 'text required');
  const id = uid(); await env.DB.prepare('INSERT INTO tasks (id,business_id,text) VALUES (?,?,?)').bind(id, bizId, text).run(); return { id };
}
export async function updateTask(env, user, id, done) { const s = scope(user); await env.DB.prepare('UPDATE tasks SET done=? WHERE id=?' + s.sql).bind(done ? 1 : 0, id, ...s.args).run(); return { ok: true }; }
export async function deleteTask(env, user, id) { const s = scope(user); await env.DB.prepare('DELETE FROM tasks WHERE id=?' + s.sql).bind(id, ...s.args).run(); return { ok: true }; }

// ---------- connections, records, ads ----------
async function batch(env, stmts) { for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50)); return stmts.length; }
export const upsertRecords = (env, conn, items) => batch(env, items.map((it) =>
  env.DB.prepare('INSERT INTO records (id,business_id,connection_id,kind,external_id,data) VALUES (?,?,?,?,?,?) ON CONFLICT (connection_id,kind,external_id) DO UPDATE SET data=excluded.data, updated_at=datetime(\'now\')')
    .bind(uid(), conn.business_id, conn.id, it.kind, it.external_id, JSON.stringify(it.data))));
export const upsertAds = (env, conn, rows) => batch(env, rows.map((r) =>
  env.DB.prepare('INSERT INTO ad_metrics (id,business_id,connection_id,platform,campaign_id,campaign_name,date,spend,impressions,clicks,conversions,revenue) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (connection_id,campaign_id,date) DO UPDATE SET campaign_name=excluded.campaign_name, spend=excluded.spend, impressions=excluded.impressions, clicks=excluded.clicks, conversions=excluded.conversions, revenue=excluded.revenue')
    .bind(uid(), conn.business_id, conn.id, r.platform || conn.connector.replace('_ads', ''), String(r.campaign_id), r.campaign_name || '', String(r.date).slice(0, 10), +r.spend || 0, +r.impressions || 0, +r.clicks || 0, +r.conversions || 0, +r.revenue || 0)));

export async function createConnection(env, user, b, origin) {
  const def = CONNECTORS[b.connector];
  if (!b.business_id || !def) throw he(400, 'business_id and a valid connector are required');
  await getBiz(env, user, b.business_id);
  if (b.connector !== 'webhook') noGuest(user, 'connect real apps');
  const id = uid(), config = { ...(b.config || {}), ingest_key: crypto.randomUUID().replace(/-/g, '') };
  await env.DB.prepare('INSERT INTO connections (id,business_id,connector,label,config) VALUES (?,?,?,?,?)').bind(id, b.business_id, b.connector, b.label || def.name, JSON.stringify(config)).run();
  return { id, ingest_url: origin + '/api/ingest/' + id, ingest_key: config.ingest_key };
}
export async function listConnections(env, user, bizId) {
  const s = scope(user);
  const rows = (await env.DB.prepare('SELECT * FROM connections WHERE 1=1' + s.sql + (bizId ? ' AND business_id=?' : '') + ' ORDER BY created_at DESC').bind(...s.args, ...(bizId ? [bizId] : [])).all()).results;
  return rows.map((c) => { const cfg = JSON.parse(c.config); delete cfg.ingest_key; return { ...c, config: cfg }; });
}
export async function getConnection(env, user, id) {
  const s = scope(user);
  const c = await env.DB.prepare('SELECT * FROM connections WHERE id=?' + s.sql).bind(id, ...s.args).first();
  if (!c) throw he(404, 'connection not found');
  return c;
}
export async function deleteConnection(env, user, id) { await getConnection(env, user, id); await env.DB.prepare('DELETE FROM connections WHERE id=?').bind(id).run(); return { ok: true }; }
export async function listRecords(env, user, { business, kind, limit }) {
  const s = scope(user);
  let sql = 'SELECT id,business_id,connection_id,kind,external_id,data,updated_at FROM records WHERE 1=1' + s.sql; const args = [...s.args];
  if (business) { sql += ' AND business_id=?'; args.push(business); }
  if (kind) { sql += ' AND kind=?'; args.push(kind); }
  sql += ' ORDER BY updated_at DESC LIMIT ?'; args.push(Math.min(+limit || 50, 200));
  return (await env.DB.prepare(sql).bind(...args).all()).results.map((r) => ({ ...r, data: JSON.parse(r.data) }));
}
export async function syncConnection(env, conn, tag) {
  const def = CONNECTORS[conn.connector];
  try {
    const biz = await env.DB.prepare('SELECT owner_id FROM businesses WHERE id=?').bind(conn.business_id).first();
    const rows = await runSync(await envFor(env, biz && biz.owner_id), conn);
    const n = def.ads ? await upsertAds(env, conn, rows) : await upsertRecords(env, conn, rows);
    await env.DB.prepare("UPDATE connections SET status='ok', last_sync_at=datetime('now') WHERE id=?").bind(conn.id).run();
    await log(env, conn.business_id, conn.id, 'sync', n + ' ' + (def.ads ? 'ad row' : 'record') + '(s) from ' + conn.label + (tag || ''));
    return { ok: true, synced: n };
  } catch (e) {
    await env.DB.prepare("UPDATE connections SET status='error' WHERE id=?").bind(conn.id).run();
    await log(env, conn.business_id, conn.id, 'error', e.message);
    return { ok: false, error: e.message };
  }
}
export async function adsSummary(env, user, { days, business } = {}) {
  days = Math.min(Math.max(+days || 30, 1), 365);
  const s = scope(user);
  const w = "WHERE date >= date('now', ?)" + s.sql + (business ? ' AND business_id = ?' : '');
  const args = ['-' + days + ' days', ...s.args, ...(business ? [business] : [])];
  const q = (sql) => env.DB.prepare(sql).bind(...args).all().then((r) => r.results);
  const agg = 'SUM(spend) spend, SUM(impressions) impressions, SUM(clicks) clicks, SUM(conversions) conversions, SUM(revenue) revenue';
  const [platforms, daily, campaigns] = await Promise.all([
    q('SELECT platform, ' + agg + ' FROM ad_metrics ' + w + ' GROUP BY platform ORDER BY spend DESC'),
    q('SELECT date, ' + agg + ' FROM ad_metrics ' + w + ' GROUP BY date ORDER BY date'),
    q('SELECT platform, campaign_name, ' + agg + ' FROM ad_metrics ' + w + ' GROUP BY platform, campaign_id ORDER BY spend DESC LIMIT 10'),
  ]);
  const derive = (r) => ({ ...r, ctr: r.impressions ? r.clicks / r.impressions : 0, cpc: r.clicks ? r.spend / r.clicks : 0, roas: r.spend ? r.revenue / r.spend : 0 });
  const total = derive(platforms.reduce((t, r) => { for (const k of ['spend', 'impressions', 'clicks', 'conversions', 'revenue']) t[k] += r[k] || 0; return t; }, { spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0 }));
  return { days, total, platforms: platforms.map(derive), daily, campaigns: campaigns.map(derive) };
}

// ---------- content ----------
export async function createPost(env, user, b) {
  if (!b.business_id || !b.body) throw he(400, 'business_id and body required');
  await getBiz(env, user, b.business_id);
  const id = uid();
  await env.DB.prepare('INSERT INTO posts (id,business_id,title,body,media_url,platforms,status,scheduled_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(id, b.business_id, b.title || '', b.body, b.media_url || null, JSON.stringify(b.platforms || []), b.approve ? 'approved' : 'draft', b.scheduled_at || null).run();
  return { id, status: b.approve ? 'approved' : 'draft' };
}
export async function listPosts(env, user, { status, business } = {}) {
  const s = scope(user);
  let sql = 'SELECT * FROM posts WHERE 1=1' + s.sql; const args = [...s.args];
  if (status) { sql += ' AND status=?'; args.push(status); }
  if (business) { sql += ' AND business_id=?'; args.push(business); }
  return (await env.DB.prepare(sql + ' ORDER BY created_at DESC LIMIT 100').bind(...args).all()).results.map((p) => ({ ...p, platforms: JSON.parse(p.platforms), results: JSON.parse(p.results || '{}') }));
}
export async function approvePost(env, user, id) { const s = scope(user); await env.DB.prepare("UPDATE posts SET status='approved' WHERE id=? AND status IN ('draft','failed')" + s.sql).bind(id, ...s.args).run(); return { ok: true }; }
export async function deletePost(env, user, id) { const s = scope(user); await env.DB.prepare('DELETE FROM posts WHERE id=?' + s.sql).bind(id, ...s.args).run(); return { ok: true }; }
export async function publishNow(env, user, id) {
  noGuest(user, 'publish to your accounts');
  const s = scope(user);
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id=?' + s.sql).bind(id, ...s.args).first();
  if (!post) throw he(404, 'post not found');
  if (post.status !== 'approved') throw he(400, 'post must be approved before publishing');
  const biz = await env.DB.prepare('SELECT owner_id FROM businesses WHERE id=?').bind(post.business_id).first();
  const conns = (await env.DB.prepare('SELECT * FROM connections WHERE business_id=?').bind(post.business_id).all()).results;
  const results = await publish(await envFor(env, biz && biz.owner_id), post, conns);
  const ok = Object.values(results).length > 0 && Object.values(results).every((r) => r.ok);
  await env.DB.prepare('UPDATE posts SET status=?, results=? WHERE id=?').bind(ok ? 'published' : 'failed', JSON.stringify(results), id).run();
  await log(env, post.business_id, null, ok ? 'publish' : 'error', 'post "' + (post.title || post.id) + '" -> ' + Object.entries(results).map(([k, v]) => k + ':' + (v.ok ? 'ok' : 'fail')).join(', '));
  return { status: ok ? 'published' : 'failed', results };
}
export async function publishDue(env) {
  const due = (await env.DB.prepare("SELECT p.id FROM posts p JOIN businesses b ON b.id=p.business_id JOIN users u ON u.id=b.owner_id WHERE p.status='approved' AND p.scheduled_at IS NOT NULL AND p.scheduled_at <= datetime('now') AND u.is_guest=0").all()).results;
  for (const p of due) { try { await publishNow(env, { id: null, admin: true }, p.id); } catch (e) { await log(env, null, null, 'error', 'scheduled publish: ' + e.message); } }
  return due.length;
}

// ---------- files (stored in D1 in chunks until R2 is enabled) ----------
const CHUNK = 256 * 1024;
export async function saveFile(env, user, bizId, name, type, buf) {
  await getBiz(env, user, bizId);
  const max = user.guest ? 2 * 1024 * 1024 : 10 * 1024 * 1024;
  if (buf.byteLength > max) throw he(413, 'File too large (limit ' + max / 1048576 + ' MB)');
  const id = uid(), bytes = new Uint8Array(buf);
  await env.DB.prepare('INSERT INTO files (id,business_id,name,type,size,key) VALUES (?,?,?,?,?,?)').bind(id, bizId, name.slice(0, 200), type || 'application/octet-stream', bytes.length, 'd1').run();
  for (let i = 0, n = 0; i < bytes.length || n === 0; i += CHUNK, n++)
    await env.DB.prepare('INSERT INTO file_chunks (file_id,idx,data) VALUES (?,?,?)').bind(id, n, b64(bytes.subarray(i, i + CHUNK))).run();
  return { id, name, size: bytes.length };
}
export async function listFiles(env, user, bizId) { await getBiz(env, user, bizId); return (await env.DB.prepare('SELECT id,name,type,size,created_at FROM files WHERE business_id=? ORDER BY created_at DESC').bind(bizId).all()).results; }
export async function readFileBytes(env, user, fid) {
  const s = scope(user);
  const f = await env.DB.prepare('SELECT * FROM files WHERE id=?' + s.sql).bind(fid, ...s.args).first();
  if (!f) throw he(404, 'file not found');
  const parts = (await env.DB.prepare('SELECT data FROM file_chunks WHERE file_id=? ORDER BY idx').bind(fid).all()).results.map((r) => unb64(r.data));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return { file: f, bytes: out };
}
export async function deleteFile(env, user, fid) {
  const s = scope(user);
  await env.DB.prepare('DELETE FROM file_chunks WHERE file_id IN (SELECT id FROM files WHERE id=?' + s.sql + ')').bind(fid, ...s.args).run();
  await env.DB.prepare('DELETE FROM files WHERE id=?' + s.sql).bind(fid, ...s.args).run();
  return { ok: true };
}

export async function cleanupGuests(env) {
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  const old = (await env.DB.prepare("SELECT id FROM users WHERE is_guest=1 AND created_at < datetime('now','-2 days')").all()).results;
  for (const u of old) {
    for (const b of (await env.DB.prepare('SELECT id FROM businesses WHERE owner_id=?').bind(u.id).all()).results) await deleteBusiness(env, { id: null, admin: true }, b.id);
    await env.DB.prepare('DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE owner_id=?)').bind(u.id).run();
    await env.DB.prepare('DELETE FROM conversations WHERE owner_id=?').bind(u.id).run();
    await env.DB.prepare('DELETE FROM memories WHERE owner_id=?').bind(u.id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run();
    await env.DB.prepare('DELETE FROM users WHERE id=?').bind(u.id).run();
  }
  await env.DB.prepare("DELETE FROM usage WHERE day < date('now','-3 days')").run();
}

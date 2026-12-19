import { UI } from './ui.js';
import { getUser, signup, login, guest, logout, he, bearer } from './auth.js';
import { CONNECTORS, connectorList } from './connectors.js';
import { CATALOG, TOKEN_SLOTS } from './catalog.js';
import { handleMcp } from './mcp.js';
import { runChat, providerList, generateDrafts } from './ai.js';
import * as core from './core.js';
import * as chat from './chat.js';

const J = (d, s) => new Response(JSON.stringify(d), { status: s || 200, headers: { 'content-type': 'application/json' } });
const routes = [];
const R = (method, re, fn, open) => routes.push({ method, re, fn, open });
const safeName = (s) => String(s || 'file').replace(/[^\w.\- ]+/g, '_').slice(0, 120);

// ---- open routes ----
R('GET', /^\/$/, () => new Response(UI, { headers: { 'content-type': 'text/html; charset=utf-8' } }), true);
R('POST', /^\/api\/auth\/signup$/, async (c) => J(await signup(c.env, await c.body(), await getUser(c.request, c.env))), true);
R('POST', /^\/api\/auth\/login$/, async (c) => J(await login(c.env, await c.body())), true);
R('POST', /^\/api\/auth\/guest$/, async (c) => J(await guest(c.env, c.request.headers.get('cf-connecting-ip') || 'x')), true);
R('POST', /^\/api\/ingest\/([\w-]+)$/, async (c) => {
  const conn = await c.env.DB.prepare('SELECT * FROM connections WHERE id=?').bind(c.m[1]).first();
  if (!conn) throw he(404, 'not found');
  const { safeEqual } = await import('./crypto.js');
  if (!safeEqual(bearer(c.request), JSON.parse(conn.config).ingest_key)) throw he(401, 'unauthorized');
  const body = await c.body();
  let n;
  if ((CONNECTORS[conn.connector] || {}).ads) n = await core.upsertAds(c.env, conn, body.rows || []);
  else {
    const kind = body.kind || 'item', rows = Array.isArray(body.records) ? body.records : [body.record !== undefined ? body.record : body];
    n = await core.upsertRecords(c.env, conn, rows.map((r) => ({ kind, external_id: String(r.id !== undefined ? r.id : r.external_id !== undefined ? r.external_id : core.uid()), data: r })));
  }
  await c.env.DB.prepare("UPDATE connections SET status='ok', last_sync_at=datetime('now') WHERE id=?").bind(conn.id).run();
  await core.log(c.env, conn.business_id, conn.id, 'ingest', n + ' row(s)');
  return J({ ok: true, ingested: n });
}, true);

// ---- account ----
R('GET', /^\/api\/auth\/me$/, (c) => J(c.user));
R('POST', /^\/api\/auth\/logout$/, async (c) => { await logout(c.request, c.env); return J({ ok: true }); });
R('GET', /^\/api\/catalog$/, () => J({ catalog: CATALOG, slots: TOKEN_SLOTS, connectors: connectorList() }));
R('GET', /^\/api\/vault$/, async (c) => J(await core.vaultList(c.env, c.user)));
R('PUT', /^\/api\/vault$/, async (c) => { const b = await c.body(); await core.vaultSet(c.env, c.user, String(b.name || ''), String(b.value || '')); return J({ ok: true }); });
R('DELETE', /^\/api\/vault\/([A-Z0-9_]+)$/, async (c) => J(await core.vaultDelete(c.env, c.user, c.m[1]).then(() => ({ ok: true }))));
R('GET', /^\/api\/ai\/providers$/, async (c) => J(await providerList(c.env, c.user)));
R('GET', /^\/api\/conversations$/, async (c) => J(await chat.listConvs(c.env, c.user, c.url.searchParams.get('business'))));
R('GET', /^\/api\/conversations\/([\w-]+)$/, async (c) => J(await chat.convWithMessages(c.env, c.user, c.m[1])));
R('PUT', /^\/api\/conversations\/([\w-]+)$/, async (c) => J(await chat.renameConv(c.env, c.user, c.m[1], (await c.body()).title)));
R('DELETE', /^\/api\/conversations\/([\w-]+)$/, async (c) => J(await chat.deleteConv(c.env, c.user, c.m[1])));
R('GET', /^\/api\/memory$/, async (c) => J(await chat.listMemory(c.env, c.user, c.url.searchParams.get('business'))));
R('POST', /^\/api\/memory$/, async (c) => { const b = await c.body(); return J(await chat.addMemory(c.env, c.user, b.text, b.business_id), 201); });
R('DELETE', /^\/api\/memory\/([\w-]+)$/, async (c) => J(await chat.deleteMemory(c.env, c.user, c.m[1])));
R('POST', /^\/api\/chat$/, async (c) => J(await runChat(c.env, c.user, await c.body())));

// ---- businesses ----
R('GET', /^\/api\/businesses$/, async (c) => J(await core.listBusinesses(c.env, c.user)));
R('POST', /^\/api\/businesses$/, async (c) => J(await core.createBusiness(c.env, c.user, await c.body()), 201));
R('GET', /^\/api\/businesses\/([\w-]+)\/overview$/, async (c) => J(await core.businessOverview(c.env, c.user, c.m[1])));
R('PUT', /^\/api\/businesses\/([\w-]+)$/, async (c) => J(await core.updateBusiness(c.env, c.user, c.m[1], await c.body())));
R('DELETE', /^\/api\/businesses\/([\w-]+)$/, async (c) => J(await core.deleteBusiness(c.env, c.user, c.m[1])));
R('GET', /^\/api\/businesses\/([\w-]+)\/tasks$/, async (c) => J(await core.listTasks(c.env, c.user, c.m[1])));
R('POST', /^\/api\/businesses\/([\w-]+)\/tasks$/, async (c) => J(await core.createTask(c.env, c.user, c.m[1], (await c.body()).text), 201));
R('PUT', /^\/api\/tasks\/([\w-]+)$/, async (c) => J(await core.updateTask(c.env, c.user, c.m[1], (await c.body()).done)));
R('DELETE', /^\/api\/tasks\/([\w-]+)$/, async (c) => J(await core.deleteTask(c.env, c.user, c.m[1])));

// ---- files ----
R('GET', /^\/api\/businesses\/([\w-]+)\/files$/, async (c) => J(await core.listFiles(c.env, c.user, c.m[1])));
R('PUT', /^\/api\/businesses\/([\w-]+)\/files$/, async (c) => J(await core.saveFile(c.env, c.user, c.m[1], safeName(c.url.searchParams.get('name')), c.request.headers.get('content-type'), await c.request.arrayBuffer()), 201));
R('GET', /^\/api\/files\/([\w-]+)$/, async (c) => {
  const { file, bytes } = await core.readFileBytes(c.env, c.user, c.m[1]);
  return new Response(bytes, { headers: { 'content-type': file.type || 'application/octet-stream', 'content-disposition': 'attachment; filename="' + safeName(file.name) + '"' } });
});
R('DELETE', /^\/api\/files\/([\w-]+)$/, async (c) => J(await core.deleteFile(c.env, c.user, c.m[1])));

// ---- connections, data, ads, content ----
R('GET', /^\/api\/connections$/, async (c) => J(await core.listConnections(c.env, c.user, c.url.searchParams.get('business'))));
R('POST', /^\/api\/connections$/, async (c) => J(await core.createConnection(c.env, c.user, await c.body(), c.url.origin), 201));
R('POST', /^\/api\/connections\/([\w-]+)\/sync$/, async (c) => { const r = await core.syncConnection(c.env, await core.getConnection(c.env, c.user, c.m[1])); return J(r, r.ok ? 200 : 502); });
R('DELETE', /^\/api\/connections\/([\w-]+)$/, async (c) => J(await core.deleteConnection(c.env, c.user, c.m[1])));
R('GET', /^\/api\/records$/, async (c) => J(await core.listRecords(c.env, c.user, { business: c.url.searchParams.get('business'), kind: c.url.searchParams.get('kind'), limit: c.url.searchParams.get('limit') })));
R('GET', /^\/api\/ads$/, async (c) => J(await core.adsSummary(c.env, c.user, { days: c.url.searchParams.get('days'), business: c.url.searchParams.get('business') })));
R('GET', /^\/api\/posts$/, async (c) => J(await core.listPosts(c.env, c.user, { status: c.url.searchParams.get('status'), business: c.url.searchParams.get('business') })));
R('POST', /^\/api\/posts$/, async (c) => J(await core.createPost(c.env, c.user, await c.body()), 201));
R('POST', /^\/api\/posts\/generate$/, async (c) => J(await generateDrafts(c.env, c.user, await c.body())));
R('POST', /^\/api\/posts\/([\w-]+)\/approve$/, async (c) => J(await core.approvePost(c.env, c.user, c.m[1])));
R('POST', /^\/api\/posts\/([\w-]+)\/publish$/, async (c) => J(await core.publishNow(c.env, c.user, c.m[1])));
R('DELETE', /^\/api\/posts\/([\w-]+)$/, async (c) => J(await core.deletePost(c.env, c.user, c.m[1])));
R('POST', /^\/mcp$/, async (c) => { if (!c.user.admin || c.user.guest) throw he(403, 'admin only'); return handleMcp(c.request, c.env, c.user); });

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname;
    try {
      for (const r of routes) {
        if (r.method !== request.method) continue;
        const m = path.match(r.re);
        if (!m) continue;
        const c = { request, env, url, m, body: () => request.json().catch(() => ({})), user: null };
        if (!r.open) { c.user = await getUser(request, env); if (!c.user) throw he(401, 'unauthorized'); }
        return await r.fn(c);
      }
      return J({ error: 'not found' }, 404);
    } catch (e) { return J({ error: e.message }, e.status || 500); }
  },
  async scheduled(_evt, env) {
    const conns = (await env.DB.prepare('SELECT c.* FROM connections c JOIN businesses b ON b.id=c.business_id LEFT JOIN users u ON u.id=b.owner_id WHERE COALESCE(u.is_guest,0)=0').all()).results;
    for (const c of conns) if (CONNECTORS[c.connector] && CONNECTORS[c.connector].pull && c.connector !== 'mcp') await core.syncConnection(env, c, ' (scheduled)');
    await core.publishDue(env);
    await core.cleanupGuests(env);
  },
};

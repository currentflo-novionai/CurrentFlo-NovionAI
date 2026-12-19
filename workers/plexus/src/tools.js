import * as core from './core.js';
import { mcpSession } from './mcp_client.js';
import { connectorList } from './connectors.js';
import { generateDrafts } from './ai.js';
import * as chat from './chat.js';

const obj = (properties, required) => ({ type: 'object', properties: properties || {}, required: required || [] });
const S = { type: 'string' };
const T = (name, description, schema, run, ai) => ({ name, description, schema, run, ai: ai !== false });
const mcpFor = async (ctx, id) => {
  const conn = await core.getConnection(ctx.env, ctx.user, id);
  if (conn.connector !== 'mcp') throw new Error('not an MCP connection');
  const biz = await ctx.env.DB.prepare('SELECT owner_id FROM businesses WHERE id=?').bind(conn.business_id).first();
  return mcpSession(await core.envFor(ctx.env, biz && biz.owner_id), JSON.parse(conn.config));
};

// ctx = { env, user }. ai:false tools are hidden from the AI assistant (human approval steps).
export const TOOLS = [
  T('list_businesses', 'List the businesses in this workspace.', obj(), (c) => core.listBusinesses(c.env, c.user)),
  T('create_business', 'Create a new business workspace.', obj({ name: S, kind: S }, ['name']), (c, a) => core.createBusiness(c.env, c.user, a)),
  T('business_overview', 'Stats, notes, tasks and recent activity for one business.', obj({ business_id: S }, ['business_id']), (c, a) => core.businessOverview(c.env, c.user, a.business_id)),
  T('update_business_notes', 'Replace the notes on a business profile.', obj({ business_id: S, notes: S }, ['business_id', 'notes']), (c, a) => core.updateBusiness(c.env, c.user, a.business_id, { profile: { notes: a.notes } })),
  T('list_tasks', 'List tasks for a business.', obj({ business_id: S }, ['business_id']), (c, a) => core.listTasks(c.env, c.user, a.business_id)),
  T('create_task', 'Add a task to a business.', obj({ business_id: S, text: S }, ['business_id', 'text']), (c, a) => core.createTask(c.env, c.user, a.business_id, a.text)),
  T('list_connectors', 'List connector types.', obj(), () => connectorList()),
  T('list_connections', 'List connected apps.', obj({ business_id: S }), (c, a) => core.listConnections(c.env, c.user, a.business_id)),
  T('sync_connection', 'Pull fresh data for a connection.', obj({ connection_id: S }, ['connection_id']), async (c, a) => core.syncConnection(c.env, await core.getConnection(c.env, c.user, a.connection_id))),
  T('query_records', 'Read synced records (orders, listings, posts, videos...).', obj({ business_id: S, kind: S, limit: { type: 'number' } }), (c, a) => core.listRecords(c.env, c.user, { business: a.business_id, kind: a.kind, limit: Math.min(a.limit || 25, 50) })),
  T('ads_summary', 'Combined ads performance across Meta, TikTok and X.', obj({ days: { type: 'number' }, business_id: S }), (c, a) => core.adsSummary(c.env, c.user, { days: a.days, business: a.business_id })),
  T('list_files', 'List uploaded files for a business.', obj({ business_id: S }, ['business_id']), (c, a) => core.listFiles(c.env, c.user, a.business_id)),
  T('read_file', 'Read a text file (first 20KB) uploaded to a business.', obj({ file_id: S }, ['file_id']), async (c, a) => {
    const { file, bytes } = await core.readFileBytes(c.env, c.user, a.file_id);
    return { name: file.name, type: file.type, size: file.size, text: new TextDecoder().decode(bytes.subarray(0, 20000)) };
  }),
  T('list_posts', 'List content posts.', obj({ status: S, business_id: S }), (c, a) => core.listPosts(c.env, c.user, { status: a.status, business: a.business_id })),
  T('draft_posts', 'Draft per-platform copy from a brief (not saved).', obj({ brief: S, platforms: { type: 'array', items: S }, tone: S }, ['brief', 'platforms']), (c, a) => generateDrafts(c.env, c.user, a)),
  T('create_post', 'Create a post as a DRAFT (the owner approves it). scheduled_at is UTC "YYYY-MM-DD HH:MM:SS".', obj({ business_id: S, title: S, body: S, media_url: S, platforms: { type: 'array', items: S }, scheduled_at: S }, ['business_id', 'body', 'platforms']), (c, a) => core.createPost(c.env, c.user, { ...a, approve: false })),
  T('approve_post', 'Approve a draft so the scheduler may publish it.', obj({ post_id: S }, ['post_id']), (c, a) => core.approvePost(c.env, c.user, a.post_id), false),
  T('publish_post', 'Publish an approved post now.', obj({ post_id: S }, ['post_id']), (c, a) => core.publishNow(c.env, c.user, a.post_id), false),
  T('mcp_tools', 'List the tools offered by a connected MCP server.', obj({ connection_id: S }, ['connection_id']), async (c, a) => (await (await mcpFor(c, a.connection_id)).list()).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))),
  T('mcp_call', 'Call a tool on a connected MCP server.', obj({ connection_id: S, tool: S, arguments: { type: 'object' } }, ['connection_id', 'tool']), async (c, a) => (await mcpFor(c, a.connection_id)).call(a.tool, a.arguments)),
];

const MIME = { html: 'text/html', htm: 'text/html', md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', json: 'application/json', js: 'text/javascript', css: 'text/css', xml: 'application/xml', svg: 'image/svg+xml' };
async function webFetch(url) {
  let u; try { u = new URL(url); } catch (e) { throw new Error('invalid url'); }
  if (u.protocol === 'http:') u.protocol = 'https:';
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /(^|\.)(local|internal|localhost)$/.test(h)) throw new Error('Only public https websites can be fetched');
  const res = await fetch(u.toString(), { headers: { 'user-agent': 'Plexus/0.4 (+https://plexus.currentflo.com)', accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5' }, redirect: 'follow' });
  const type = res.headers.get('content-type') || '';
  if (!/text|json|xml|html/i.test(type)) return { status: res.status, type, note: 'Not a text page, so the body was skipped.' };
  let text = (await res.text()).slice(0, 400000);
  if (/html/i.test(type)) text = text.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n');
  return { url: u.toString(), status: res.status, text: text.trim().slice(0, 12000) };
}
TOOLS.push(
  T('web_fetch', 'Fetch a public web page or API (https only) and return its text. Use it to read links the user gives you.', obj({ url: S }, ['url']), (c, a) => webFetch(a.url)),
  T('create_file', 'Save a text document into a business Files tab (html page, markdown doc, csv table, json, txt). Use it for anything the user will keep. Max 200KB.', obj({ business_id: S, name: S, content: S }, ['business_id', 'name', 'content']), async (c, a) => {
    const name = String(a.name || 'untitled.txt').replace(/[^\w.\- ]+/g, '_').slice(0, 120), ext = (name.split('.').pop() || 'txt').toLowerCase();
    const bytes = new TextEncoder().encode(String(a.content || '').slice(0, 200000));
    const r = await core.saveFile(c.env, c.user, a.business_id, name, MIME[ext] || 'text/plain', bytes.buffer);
    return { ...r, note: 'Saved to the Files tab.' };
  }),
  T('complete_task', 'Mark a task done (or not done).', obj({ task_id: S, done: { type: 'boolean' } }, ['task_id']), (c, a) => core.updateTask(c.env, c.user, a.task_id, a.done === false ? 0 : 1)),
  T('remember', 'Save a short lasting fact or preference about the user or a business (max 300 chars). Never secrets.', obj({ text: S, business_id: S }, ['text']), (c, a) => chat.addMemory(c.env, c.user, a.text, a.business_id)),
  T('forget', 'Delete a saved memory by its id.', obj({ id: S }, ['id']), (c, a) => chat.deleteMemory(c.env, c.user, a.id))
);

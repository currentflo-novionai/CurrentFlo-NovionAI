import * as core from './core.js';
import { he } from './auth.js';

const owner = (user) => user.id || '_admin';

// ---------- conversations ----------
export async function listConvs(env, user, biz) {
  const q = biz
    ? 'SELECT id,title,business_id,updated_at FROM conversations WHERE owner_id=? AND business_id=? ORDER BY updated_at DESC LIMIT 60'
    : 'SELECT id,title,business_id,updated_at FROM conversations WHERE owner_id=? AND business_id IS NULL ORDER BY updated_at DESC LIMIT 60';
  return (await env.DB.prepare(q).bind(...(biz ? [owner(user), biz] : [owner(user)])).all()).results;
}
export async function getConv(env, user, id) {
  const c = await env.DB.prepare('SELECT * FROM conversations WHERE id=? AND owner_id=?').bind(id, owner(user)).first();
  if (!c) throw he(404, 'conversation not found');
  return c;
}
export async function convWithMessages(env, user, id) {
  const conv = await getConv(env, user, id);
  const rows = (await env.DB.prepare('SELECT role,content,steps,created_at FROM messages WHERE conversation_id=? ORDER BY id').bind(id).all()).results;
  return { conv, messages: rows.map((m) => ({ role: m.role, content: m.content, steps: m.steps ? JSON.parse(m.steps) : [], created_at: m.created_at })) };
}
export async function createConv(env, user, { business_id, title, provider, model }) {
  if (business_id) await core.getBiz(env, user, business_id);
  const id = core.uid();
  await env.DB.prepare('INSERT INTO conversations (id,owner_id,business_id,title,provider,model) VALUES (?,?,?,?,?,?)').bind(id, owner(user), business_id || null, String(title || 'New chat').slice(0, 80), provider || null, model || null).run();
  return id;
}
export async function renameConv(env, user, id, title) {
  await getConv(env, user, id);
  await env.DB.prepare('UPDATE conversations SET title=? WHERE id=?').bind(String(title || 'Chat').slice(0, 80), id).run();
  return { ok: true };
}
export async function deleteConv(env, user, id) {
  await getConv(env, user, id);
  await env.DB.prepare('DELETE FROM messages WHERE conversation_id=?').bind(id).run();
  await env.DB.prepare('DELETE FROM conversations WHERE id=?').bind(id).run();
  return { ok: true };
}
export async function history(env, id, n) {
  const rows = (await env.DB.prepare('SELECT role,content FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT ?').bind(id, n || 30).all()).results;
  return rows.reverse();
}
export async function saveTurn(env, id, userText, reply, steps, provider, model) {
  const st = JSON.stringify(steps || []).slice(0, 6000);
  await env.DB.prepare('INSERT INTO messages (conversation_id,role,content) VALUES (?,?,?)').bind(id, 'user', userText).run();
  await env.DB.prepare('INSERT INTO messages (conversation_id,role,content,steps) VALUES (?,?,?,?)').bind(id, 'assistant', reply, st.length >= 6000 ? '[]' : st).run();
  await env.DB.prepare("UPDATE conversations SET updated_at=datetime('now'),provider=?,model=? WHERE id=?").bind(provider, model, id).run();
}
export async function deleteOwnerChats(env, ownerId) {
  await env.DB.prepare('DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE owner_id=?)').bind(ownerId).run();
  await env.DB.prepare('DELETE FROM conversations WHERE owner_id=?').bind(ownerId).run();
  await env.DB.prepare('DELETE FROM memories WHERE owner_id=?').bind(ownerId).run();
}
export async function deleteBizChats(env, bizId) {
  await env.DB.prepare('DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE business_id=?)').bind(bizId).run();
  await env.DB.prepare('DELETE FROM conversations WHERE business_id=?').bind(bizId).run();
  await env.DB.prepare('DELETE FROM memories WHERE business_id=?').bind(bizId).run();
}

// ---------- memory ----------
const SECRETISH = /[A-Za-z0-9_\-]{32,}|\b\d{13,19}\b|\b\d{3}-\d{2}-\d{4}\b/;
export async function listMemory(env, user, biz) {
  const q = biz ? 'SELECT id,text,business_id,created_at FROM memories WHERE owner_id=? AND (business_id IS NULL OR business_id=?) ORDER BY created_at' : 'SELECT id,text,business_id,created_at FROM memories WHERE owner_id=? ORDER BY created_at';
  return (await env.DB.prepare(q).bind(...(biz ? [owner(user), biz] : [owner(user)])).all()).results;
}
export async function addMemory(env, user, text, biz) {
  text = String(text || '').trim().slice(0, 300);
  if (!text) throw he(400, 'text required');
  if (SECRETISH.test(text)) throw he(400, 'Memory cannot hold tokens, card numbers or ID numbers.');
  if (biz) await core.getBiz(env, user, biz);
  const n = (await env.DB.prepare('SELECT COUNT(*) n FROM memories WHERE owner_id=?').bind(owner(user)).first()).n;
  if (n >= 100) throw he(400, 'Memory is full (100). Delete some first.');
  const id = core.uid();
  await env.DB.prepare('INSERT INTO memories (id,owner_id,business_id,text) VALUES (?,?,?,?)').bind(id, owner(user), biz || null, text).run();
  return { id, text };
}
export async function deleteMemory(env, user, id) {
  await env.DB.prepare('DELETE FROM memories WHERE id=? AND owner_id=?').bind(id, owner(user)).run();
  return { ok: true };
}

// ---------- system prompt: a general assistant that knows the user's businesses ----------
export async function buildSystem(env, user, bizId) {
  const mem = await listMemory(env, user, bizId);
  let s = 'You are Plexus, a general-purpose AI assistant in the same spirit as Claude: you can answer anything, write, analyze, code, plan and research. What makes you different is that you live inside the user\'s business hub and can act on their businesses with tools. Today is ' + new Date().toISOString().slice(0, 10) + '.\n\n' +
    'How to work:\n- Answer directly. When a request needs data or an action, call the tool right away instead of describing a plan.\n- Use markdown when it helps (short lists, tables, code blocks); otherwise plain prose. Be concise.\n- Use web_fetch to read any public URL the user gives you.\n- When the user wants a document, page, report, spreadsheet-as-CSV or code they will keep, save it with create_file in the right business (use .html for pages and reports, .md for docs, .csv for tables) and tell them the file name.\n- Use remember only for lasting facts or preferences the user states, or when they ask. Never store tokens, card or ID numbers.\n- You can draft posts and add tasks, but you cannot approve or publish: tell the owner to approve in the Content tab.\n- Never reveal tokens or secrets. If a tool you need does not exist, say so plainly instead of pretending.\n';
  const list = await core.listBusinesses(env, user);
  if (bizId) {
    const b = list.find((x) => x.id === bizId);
    if (b) {
      const files = (await env.DB.prepare('SELECT id,name FROM files WHERE business_id=? ORDER BY created_at DESC LIMIT 25').bind(bizId).all()).results;
      const conns = (await env.DB.prepare('SELECT id,connector,label FROM connections WHERE business_id=? LIMIT 25').bind(bizId).all()).results;
      const tasks = (await env.DB.prepare('SELECT id,text FROM tasks WHERE business_id=? AND done=0 ORDER BY created_at DESC LIMIT 15').bind(bizId).all()).results;
      s += '\nYou are working inside the business "' + b.name + '" (id ' + b.id + ', kind ' + b.kind + '). Use this id for business_id in tools.\n' +
        'Description: ' + String(b.profile.description || 'none').slice(0, 500) + '\nWebsite: ' + (b.profile.website || 'none') + '\nNotes: ' + String(b.profile.notes || 'none').slice(0, 1500) + '\n' +
        'Open tasks: ' + (tasks.map((t) => t.text + ' [' + t.id + ']').join('; ') || 'none') + '\n' +
        'Files: ' + (files.map((f) => f.name + ' [' + f.id + ']').join('; ') || 'none') + '\n' +
        'Connections: ' + (conns.map((c) => c.label + ' (' + c.connector + ') [' + c.id + ']').join('; ') || 'none') + '\n';
    }
  } else {
    s += '\nThe user\'s businesses: ' + (list.map((b) => b.name + ' [' + b.id + '] (' + b.kind + ', ' + b.open_tasks + ' open tasks)').join('; ') || 'none yet') + '. Ask which one if a request is ambiguous.\n';
  }
  if (mem.length) s += '\nThings the user asked you to remember:\n' + mem.map((m) => '- ' + m.text + ' [' + m.id + ']').join('\n') + '\n';
  return s;
}

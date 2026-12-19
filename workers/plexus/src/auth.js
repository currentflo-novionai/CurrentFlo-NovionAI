import { rand, sha, pbkdf, safeEqual } from './crypto.js';
export const he = (status, message) => Object.assign(new Error(message), { status });
export const bearer = (r) => (r.headers.get('authorization') || '').replace(/^Bearer /, '');

// Returns {id, email, role, admin, guest} or null. ADMIN_TOKEN = super admin (id null, sees everything).
export async function getUser(request, env) {
  const t = bearer(request);
  if (!t) return null;
  if (env.ADMIN_TOKEN && safeEqual(t, env.ADMIN_TOKEN)) return { id: null, email: 'admin-token', role: 'admin', admin: true, guest: false };
  const r = await env.DB.prepare("SELECT u.id,u.email,u.role,u.is_guest FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime('now')").bind(await sha(t)).first();
  return r ? { id: r.id, email: r.email, role: r.role, admin: r.role === 'admin', guest: !!r.is_guest } : null;
}
async function newSession(env, uid, days) {
  const t = 'ps_' + rand(24);
  await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,datetime('now',?))").bind(await sha(t), uid, '+' + days + ' days').run();
  return t;
}
export async function signup(env, b, cur) {
  const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw he(400, 'Enter a valid email');
  if (pw.length < 8) throw he(400, 'Password must be at least 8 characters');
  if (await env.DB.prepare('SELECT 1 x FROM users WHERE email=?').bind(email).first()) throw he(409, 'That email already has an account');
  const salt = rand(8), hash = await pbkdf(pw, salt);
  const first = (await env.DB.prepare('SELECT COUNT(*) n FROM users WHERE is_guest=0').first()).n === 0;
  const role = first ? 'admin' : 'member';
  let id;
  if (cur && cur.guest) {
    id = cur.id;
    await env.DB.prepare('UPDATE users SET email=?,pass_hash=?,salt=?,role=?,is_guest=0 WHERE id=?').bind(email, hash, salt, role, id).run();
  } else {
    id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO users (id,email,pass_hash,salt,role) VALUES (?,?,?,?,?)').bind(id, email, hash, salt, role).run();
  }
  if (first) await env.DB.prepare('UPDATE businesses SET owner_id=? WHERE owner_id IS NULL').bind(id).run();
  return { token: await newSession(env, id, 30), user: { id, email, role, guest: false } };
}
export async function login(env, b) {
  const email = String(b.email || '').trim().toLowerCase();
  const u = await env.DB.prepare('SELECT * FROM users WHERE email=? AND is_guest=0').bind(email).first();
  if (!u || !safeEqual(await pbkdf(String(b.password || ''), u.salt), u.pass_hash)) throw he(401, 'Wrong email or password');
  return { token: await newSession(env, u.id, 30), user: { id: u.id, email, role: u.role, guest: false } };
}
export async function guest(env, ip) {
  const key = 'gip:' + ip, day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare('SELECT n FROM usage WHERE user_id=? AND day=?').bind(key, day).first();
  if ((row ? row.n : 0) >= 10) throw he(429, 'Too many guest sessions from this network today. Please sign up instead.');
  await env.DB.prepare('INSERT INTO usage (user_id,day,n) VALUES (?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET n=n+1').bind(key, day).run();
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO users (id,email,role,is_guest) VALUES (?,?,'guest',1)").bind(id, 'guest-' + id.slice(0, 8) + '@guest.local').run();
  await env.DB.prepare('INSERT INTO businesses (id,name,slug,kind,owner_id) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), 'My first business', 'my-first-business-' + id.slice(0, 4), 'business', id).run();
  return { token: await newSession(env, id, 2), user: { id, email: 'Guest', role: 'guest', guest: true } };
}
export async function logout(request, env) {
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(bearer(request))).run();
}

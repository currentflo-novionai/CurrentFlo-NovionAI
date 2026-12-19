// CurrentFlo Team: staff login and team dashboard (team.currentflo.com)
// Bindings: DB (D1), FILES (R2), AI (Workers AI), ROOM (Durable Object)
import PAGE from "./index.html";
import APP from "./app.txt";
import CSS from "./style.txt";
import NOVION from "./novion.txt";
import { novionRoutes } from "./novion.js";
import { workRoutes } from "./work.js";
import { DurableObject } from "cloudflare:workers";

const RANK = { viewer: 0, developer: 1, admin: 2, owner: 3 };
const DAY = 864e5;
const SESSION_DAYS = 14;
const PART = 10 * 1024 * 1024;
const MAX_FILE = 2 * 1024 ** 3;
const MAX_TOTAL = 5 * 1024 ** 3; // keeps the bucket inside the free storage allowance
const MAX_CODE = 500000;
// Staff testing shares one daily AI allowance with the live Novion App, so the team gets its own smaller slice.
const DAILY_UNITS = 3000;
const BASES = {
  "@cf/ibm-granite/granite-4.0-h-micro": { label: "Granite 4 Micro (lightest)", units: 5 },
  "@cf/mistralai/mistral-small-3.1-24b-instruct": { label: "Mistral Small 3.1", units: 25 },
  "@cf/qwen/qwen2.5-coder-32b-instruct": { label: "Qwen 2.5 Coder (code)", units: 45 },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { label: "Llama 3.3 70B (strongest)", units: 95 },
};

class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m, s = 400) => { throw new Oops(s, m); };
const json = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", ...h } });

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const random = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function hashPass(pass, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 100000, salt: new TextEncoder().encode(salt) }, k, 256));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const text = (v, label, max, min = 1) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min) bad(min > 1 ? label + " needs at least " + min + " characters." : label + " is required.");
  if (s.length > max) bad(label + " can be at most " + max + " characters.");
  return s;
};
const optional = (v, label, max) => (v === undefined || v === null || v === "" ? "" : text(v, label, max));
const email = (v) => { const e = text(v, "Email", 200).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) bad("That email address doesn't look right."); return e; };
const password = (v) => { if (typeof v !== "string" || v.length < 10) bad("Use a password with at least 10 characters."); if (v.length > 200) bad("That password is too long."); return v; };
const filePath = (v) => {
  const p = text(v, "File name", 200).replace(/\\/g, "/").replace(/^\/+/, "");
  if (!p || p.split("/").some((x) => !x || x === "." || x === "..") || /[\x00-\x1f]/.test(p)) bad("That file name isn't allowed.");
  return p;
};

// ---------- database helpers ----------
const q = (c, sql, ...a) => c.env.DB.prepare(sql).bind(...a);
const all = async (c, sql, ...a) => (await q(c, sql, ...a).all()).results;
const one = (c, sql, ...a) => q(c, sql, ...a).first();
const run = async (c, sql, ...a) => (await q(c, sql, ...a).run()).meta;
const need = async (c, what, sql, ...a) => (await one(c, sql, ...a)) || bad(what + " wasn't found. It may have been deleted.", 404);
const unique = async (p, msg) => { try { return await p; } catch (e) { if (/UNIQUE/i.test(String(e))) bad(msg, 409); throw e; } };
const batches = async (c, list) => { for (let i = 0; i < list.length; i += 50) await c.env.DB.batch(list.slice(i, i + 50)); };

const room = (env) => env.ROOM.get(env.ROOM.idFromName("team"));
const tell = (c, msg) => c.ctx.waitUntil(room(c.env).fetch("https://room/send", { method: "POST", body: JSON.stringify(msg) }).catch(() => {}));
async function log(c, what, link) {
  await run(c, "INSERT INTO activity (user_id, text, link, at) VALUES (?,?,?,?)", c.user.id, what, link || null, Date.now());
  tell(c, { type: "activity" });
}

// ---------- sign in ----------
const COOKIE = "__Host-cfteam";
const setCookie = (t, age) => COOKIE + "=" + t + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + age;
async function who(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)__Host-cfteam=([a-f0-9]{64})/);
  if (!m) return null;
  const token = await sha(m[1]);
  const u = await env.DB.prepare("SELECT u.id, u.email, u.name, u.role, u.data, u.temp_until, u.title, u.dept, u.phone, u.bio, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND u.active = 1").bind(token, Date.now()).first();
  if (u) u.token = token;
  return u;
}
async function newSession(c, userId) {
  const t = random();
  await c.env.DB.batch([
    q(c, "DELETE FROM sessions WHERE expires_at < ?", Date.now()),
    q(c, "INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)", await sha(t), userId, Date.now() + SESSION_DAYS * DAY),
    q(c, "UPDATE users SET last_login = ? WHERE id = ?", Date.now(), userId),
  ]);
  return json({ ok: true }, 200, { "set-cookie": setCookie(t, SESSION_DAYS * 86400) });
}
async function limit(c, key, max) {
  const since = Date.now() - 15 * 60e3;
  // Count first-come: the insert and the count run together, so parallel guesses can't slip past.
  const r = await c.env.DB.batch([
    q(c, "DELETE FROM attempts WHERE at < ?", since),
    q(c, "INSERT INTO attempts (k, at) VALUES (?,?)", key, Date.now()),
    q(c, "SELECT COUNT(*) AS n FROM attempts WHERE k = ?", key),
  ]);
  if (r[2].results[0].n > max) bad("Too many tries. Wait 15 minutes, then try again.", 429);
}
const findInvite = async (c, token) => {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) bad("This link isn't valid. Ask for a new one.", 404);
  return (await one(c, "SELECT * FROM invites WHERE token = ? AND used_at IS NULL AND expires_at > ?", await sha(token), Date.now())) || bad("This link has expired or was already used. Ask for a new one.", 404);
};

// ---------- code ----------
const CURRENT = "SELECT s.id, s.path, s.body, s.at, s.user_id, u.name AS who FROM saves s JOIN users u ON u.id = s.user_id WHERE s.id IN (SELECT MAX(id) FROM saves WHERE branch_id = ? GROUP BY path) AND s.deleted = 0 ORDER BY s.path";
const branchOf = (c, id) => need(c, "That variation", "SELECT b.*, p.name AS project FROM branches b JOIN projects p ON p.id = b.project_id WHERE b.id = ?", id);
const mainGuard = (c, b) => { if (b.is_main && RANK[c.user.role] < 2) bad("Main is protected. Make a variation, then ask an admin to promote it.", 403); };

// ---------- models ----------
const words = (s) => (String(s).toLowerCase().match(/[a-z0-9]+/g) || []);
function match(expected, got) {
  const a = words(expected), b = words(got);
  if (!a.length || !b.length) return 0;
  const count = new Map(); for (const w of a) count.set(w, (count.get(w) || 0) + 1);
  let hit = 0; for (const w of b) { const n = count.get(w) || 0; if (n) { hit++; count.set(w, n - 1); } }
  return Math.round((200 * hit) / (a.length + b.length));
}
async function ask(c, version, history, hideExact) {
  const base = BASES[version.base] || bad("This version's base model is no longer available. Save a new version with another base.");
  const day = new Date().toISOString().slice(0, 10);
  const ok = await one(c, "INSERT INTO ai_usage (day, units) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET units = units + ?2 WHERE units + ?2 <= ?3 RETURNING units", day, base.units, DAILY_UNITS);
  if (!ok) bad("The team has used today's testing allowance. It resets at midnight UTC.", 429);
  const last = history[history.length - 1].content;
  const want = new Set(words(last));
  const picked = (await all(c, "SELECT q, a FROM examples WHERE version_id = ?", version.id))
    .filter((e) => !(hideExact && e.q === last))
    .map((e) => { const w = new Set(words(e.q)); let n = 0; for (const x of w) if (want.has(x)) n++; return { e, n: n / Math.sqrt(w.size || 1) }; })
    .filter((x) => x.n > 0).sort((x, y) => y.n - x.n).slice(0, 4).map((x) => x.e);
  let system = version.prompt || "You are a helpful assistant. Answer clearly and briefly.";
  if (picked.length) system += "\n\nFollow the style and facts of these approved answers when they apply:\n" + picked.map((e) => "Question: " + e.q.slice(0, 1500) + "\nAnswer: " + e.a.slice(0, 1500)).join("\n\n");
  let r;
  try { r = await c.env.AI.run(version.base, { messages: [{ role: "system", content: system }, ...history], max_tokens: 400, temperature: version.temperature }); }
  catch (e) { console.error("AI", e); bad("The model didn't answer. Try again in a minute.", 502); }
  let out = r && (r.response ?? r.choices?.[0]?.message?.content);
  if (out && typeof out !== "string") out = JSON.stringify(out);
  if (!out) bad("The model sent back an empty answer. Try again or pick another base.", 502);
  return { answer: out, examples: picked.length };
}
const versionOf = (c, id) => need(c, "That version", "SELECT * FROM versions WHERE id = ?", id);
function versionInput(b) {
  if (!BASES[b.base]) bad("Pick a base model from the list.");
  const t = Number(b.temperature ?? 0.3);
  if (!(t >= 0 && t <= 1)) bad("Creativity must be between 0 and 1.");
  return { base: b.base, prompt: optional(b.prompt, "Instructions", 8000), temperature: t, notes: optional(b.notes, "Notes", 500) };
}
async function addVersion(c, modelId, v) {
  if (v.weights_file) await need(c, "That weights file", "SELECT id FROM files WHERE id = ? AND ready = 1", v.weights_file);
  return one(c, "INSERT INTO versions (model_id, num, base, prompt, temperature, weights_file, notes, user_id, at) VALUES (?1, (SELECT COALESCE(MAX(num),0)+1 FROM versions WHERE model_id = ?1), ?2, ?3, ?4, ?5, ?6, ?7, ?8) RETURNING id, num",
    modelId, v.base, v.prompt, v.temperature, v.weights_file || null, v.notes, c.user.id, Date.now());
}
const runView = async (c, id) => {
  const r = await need(c, "That run", "SELECT r.*, m.name AS model, d.name AS dataset, v.num AS num, b.num AS before_num FROM runs r JOIN models m ON m.id = r.model_id LEFT JOIN datasets d ON d.id = r.dataset_id JOIN versions v ON v.id = r.version_id LEFT JOIN versions b ON b.id = r.before_id WHERE r.id = ?", id);
  r.items = await all(c, "SELECT id, version_id, q, expected, answer, score FROM run_items WHERE run_id = ? ORDER BY id", id);
  return r;
};

// ---------- routes: [method, path, minimum role, handler] ----------
const ID = "(\\d+)";
const routes = [
  // Overview
  ["GET", "/api/home", "viewer", async (c) => {
    const [n, activity, usage] = await Promise.all([
      one(c, "SELECT (SELECT COUNT(*) FROM users WHERE active=1) AS people, (SELECT COUNT(*) FROM projects) AS projects, (SELECT COUNT(*) FROM files WHERE ready=1) AS files, (SELECT COUNT(*) FROM models) AS models"),
      all(c, "SELECT a.id, a.text, a.link, a.at, u.name AS who FROM activity a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 40"),
      one(c, "SELECT units FROM ai_usage WHERE day = ?", new Date().toISOString().slice(0, 10)),
    ]);
    return { ...n, activity, testing: { used: usage ? usage.units : 0, limit: DAILY_UNITS } };
  }],
  ["POST", "/api/password", "viewer", async (c, b) => {
    await limit(c, "pw:" + c.user.id, 8);
    const u = await one(c, "SELECT pass, salt FROM users WHERE id = ?", c.user.id);
    if (!c.user.temp_until && !same(await hashPass(String(b.current || ""), u.salt), u.pass)) bad("Your current password isn't right.", 403);
    const salt = random(16), pass = await hashPass(password(b.next), salt);
    await c.env.DB.batch([q(c, "UPDATE users SET pass = ?, salt = ?, temp_until = 0 WHERE id = ?", pass, salt, c.user.id), q(c, "DELETE FROM sessions WHERE user_id = ? AND token <> ?", c.user.id, c.user.token)]);
    return { ok: true };
  }],

  // Team
  ["GET", "/api/team", "viewer", async (c) => ({
    people: await all(c, "SELECT id, name, email, role, active, data, temp_until, last_login, title, dept, phone, bio FROM users ORDER BY active DESC, name"),
    invites: RANK[c.user.role] >= 2 ? await all(c, "SELECT id, email, role, kind, expires_at FROM invites WHERE used_at IS NULL AND expires_at > ? ORDER BY id DESC", Date.now()) : [],
  })],
  // Sets up an account directly. The temporary password is shown once and must be changed at the first sign-in.
  ["POST", "/api/team/create", "admin", async (c, b) => {
    const e = email(b.email), name = text(b.name, "Name", 60), role = b.role;
    if (!(role in RANK) || role === "owner") bad("Pick a role.");
    if (role === "admin" && c.user.role !== "owner") bad("Only the owner can add admins.", 403);
    const abc = "abcdefghjkmnpqrstuvwxyz23456789", pick = () => { let x; do x = crypto.getRandomValues(new Uint8Array(1))[0]; while (x >= 248); return abc[x % 31]; };
    const pw = [0, 1, 2].map(() => Array.from({ length: 4 }, pick).join("")).join("-"), salt = random(16);
    await unique(run(c, "INSERT INTO users (email, name, role, pass, salt, data, temp_until, created_at) VALUES (?,?,?,?,?,?,?,?)", e, name, role, await hashPass(pw, salt), salt, b.data && c.user.role === "owner" ? 1 : 0, Date.now() + 7 * DAY, Date.now()), "That person already has an account.");
    await run(c, "DELETE FROM invites WHERE email = ? AND kind = 'invite'", e);
    await log(c, "set up an account for " + name, "team");
    return { password: pw };
  }],
  ["POST", "/api/team/invite", "admin", async (c, b) => {
    const e = email(b.email), role = b.role;
    if (!(role in RANK) || role === "owner") bad("Pick a role.");
    if (role === "admin" && c.user.role !== "owner") bad("Only the owner can add admins.", 403);
    if (await one(c, "SELECT id FROM users WHERE email = ?", e)) bad("That person already has an account.", 409);
    const t = random();
    await c.env.DB.batch([
      q(c, "DELETE FROM invites WHERE email = ? AND kind = 'invite'", e),
      q(c, "INSERT INTO invites (token, kind, email, role, created_by, expires_at) VALUES (?,?,?,?,?,?)", await sha(t), "invite", e, role, c.user.id, Date.now() + 7 * DAY),
    ]);
    await log(c, "invited a new " + role, "team");
    return { link: c.url.origin + "/join#" + t };
  }],
  ["DELETE", "/api/team/invite/" + ID, "admin", async (c, b, id) => {
    const i = await need(c, "That invite", "SELECT * FROM invites WHERE id = ?", id);
    if (c.user.role !== "owner" && RANK[i.role] >= 2) bad("Only the owner can cancel that invite.", 403);
    await run(c, "DELETE FROM invites WHERE id = ?", id); return { ok: true };
  }],
  ["PATCH", "/api/team/" + ID, "admin", async (c, b, id) => {
    const u = await need(c, "That person", "SELECT * FROM users WHERE id = ?", id);
    if (u.id === c.user.id) bad("You can't change your own access.");
    if (RANK[u.role] >= RANK[c.user.role]) bad("You can't change someone with the same or higher role.", 403);
    if (b.role !== undefined) {
      if (!(b.role in RANK) || RANK[b.role] >= RANK[c.user.role]) bad("You can't give that role.", 403);
      await run(c, "UPDATE users SET role = ? WHERE id = ?", b.role, id);
      await log(c, "changed " + u.name + "'s role to " + b.role, "team");
    }
    if (b.data !== undefined) {
      if (c.user.role !== "owner") bad("Only the owner can give access to Novion's data.", 403);
      await run(c, "UPDATE users SET data = ? WHERE id = ?", b.data ? 1 : 0, id);
      await log(c, (b.data ? "gave " : "removed ") + u.name + (b.data ? " access" : "'s access") + " to Novion's data", "team");
    }
    if (b.active !== undefined) {
      await run(c, "UPDATE users SET active = ? WHERE id = ?", b.active ? 1 : 0, id);
      if (!b.active) await run(c, "DELETE FROM invites WHERE user_id = ?", id);
      await log(c, (b.active ? "restored " : "removed ") + u.name + "'s access", "team");
    }
    if (b.active !== undefined && !b.active) await run(c, "DELETE FROM sessions WHERE user_id = ?", id);
    await room(c.env).fetch("https://room/kick", { method: "POST", body: JSON.stringify({ id: u.id }) });
    return { ok: true };
  }],
  ["POST", "/api/team/" + ID + "/reset", "admin", async (c, b, id) => {
    const u = await need(c, "That person", "SELECT * FROM users WHERE id = ? AND active = 1", id);
    if (RANK[u.role] >= RANK[c.user.role]) bad("You can't reset the password of someone with the same or higher role.", 403);
    const t = random();
    await c.env.DB.batch([
      q(c, "DELETE FROM invites WHERE user_id = ?", id),
      q(c, "INSERT INTO invites (token, kind, email, user_id, created_by, expires_at) VALUES (?,?,?,?,?,?)", await sha(t), "reset", u.email, id, c.user.id, Date.now() + DAY),
    ]);
    return { link: c.url.origin + "/join#" + t };
  }],

  // Chat
  ["GET", "/api/channels", "viewer", (c) => all(c, "SELECT c.id, c.name, (SELECT MAX(id) FROM messages WHERE channel_id = c.id) AS last FROM channels c ORDER BY c.id")],
  ["POST", "/api/channels", "developer", async (c, b) => {
    const name = text(b.name, "Channel name", 40).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!name) bad("Use letters or numbers in the channel name.");
    const r = await unique(run(c, "INSERT INTO channels (name, created_by, at) VALUES (?,?,?)", name, c.user.id, Date.now()), "There's already a channel with that name.");
    tell(c, { type: "channels" });
    return { id: r.last_row_id };
  }],
  ["GET", "/api/channels/" + ID, "viewer", async (c, b, id) => {
    const before = Number(c.url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
    return (await all(c, "SELECT m.id, m.channel_id, m.body, m.at, m.user_id, u.name AS who FROM messages m JOIN users u ON u.id = m.user_id WHERE m.channel_id = ? AND m.id < ? ORDER BY m.id DESC LIMIT 60", id, before)).reverse();
  }],
  ["POST", "/api/channels/" + ID, "viewer", async (c, b, id) => {
    await need(c, "That channel", "SELECT id FROM channels WHERE id = ?", id);
    const m = { channel_id: id, body: text(b.body, "Message", 8000), at: Date.now(), user_id: c.user.id, who: c.user.name };
    m.id = (await run(c, "INSERT INTO messages (channel_id, user_id, body, at) VALUES (?,?,?,?)", id, c.user.id, m.body, m.at)).last_row_id;
    tell(c, { type: "message", message: m });
    return m;
  }],
  ["DELETE", "/api/messages/" + ID, "viewer", async (c, b, id) => {
    const m = await need(c, "That message", "SELECT * FROM messages WHERE id = ?", id);
    if (m.user_id !== c.user.id && RANK[c.user.role] < 2) bad("You can only delete your own messages.", 403);
    await run(c, "DELETE FROM messages WHERE id = ?", id);
    tell(c, { type: "unmessage", id, channel_id: m.channel_id });
    return { ok: true };
  }],

  // Code
  ["GET", "/api/projects", "viewer", (c) => all(c, "SELECT p.id, p.name, p.about, p.at, (SELECT COUNT(*) FROM branches WHERE project_id = p.id) AS variations, (SELECT MAX(s.at) FROM saves s JOIN branches b ON b.id = s.branch_id WHERE b.project_id = p.id) AS saved FROM projects p ORDER BY COALESCE(saved, p.at) DESC")],
  ["POST", "/api/projects", "developer", async (c, b) => {
    const name = text(b.name, "Project name", 80), about = optional(b.about, "Description", 300);
    const r = await unique(run(c, "INSERT INTO projects (name, about, created_by, at) VALUES (?,?,?,?)", name, about, c.user.id, Date.now()), "There's already a project with that name.");
    await run(c, "INSERT INTO branches (project_id, name, is_main, created_by, at) VALUES (?,?,?,?,?)", r.last_row_id, "Main", 1, c.user.id, Date.now());
    await log(c, "started the project " + name, "code/" + r.last_row_id);
    return { id: r.last_row_id };
  }],
  ["GET", "/api/projects/" + ID, "viewer", async (c, b, id) => ({
    ...(await need(c, "That project", "SELECT id, name, about FROM projects WHERE id = ?", id)),
    branches: await all(c, "SELECT b.id, b.name, b.is_main, u.name AS who FROM branches b LEFT JOIN users u ON u.id = b.created_by WHERE b.project_id = ? ORDER BY b.is_main DESC, b.id", id),
  })],
  ["DELETE", "/api/projects/" + ID, "admin", async (c, b, id) => {
    const p = await need(c, "That project", "SELECT * FROM projects WHERE id = ?", id);
    await c.env.DB.batch([
      q(c, "DELETE FROM saves WHERE branch_id IN (SELECT id FROM branches WHERE project_id = ?)", id),
      q(c, "DELETE FROM branches WHERE project_id = ?", id), q(c, "DELETE FROM projects WHERE id = ?", id)]);
    await log(c, "deleted the project " + p.name, "code");
    return { ok: true };
  }],
  ["POST", "/api/branches/" + ID + "/copy", "developer", async (c, b, id) => {
    const from = await branchOf(c, id), name = text(b.name, "Variation name", 60), at = Date.now();
    const r = await unique(run(c, "INSERT INTO branches (project_id, name, created_by, at) VALUES (?,?,?,?)", from.project_id, name, c.user.id, at), "This project already has a variation with that name.");
    await run(c, "INSERT INTO saves (branch_id, path, body, note, user_id, at) SELECT ?, path, body, ?, ?, ? FROM saves WHERE id IN (SELECT MAX(id) FROM saves WHERE branch_id = ? GROUP BY path) AND deleted = 0", r.last_row_id, "Copied from " + from.name, c.user.id, at, id);
    await log(c, "made the variation " + name + " in " + from.project, "code/" + from.project_id + "/" + r.last_row_id);
    return { id: r.last_row_id };
  }],
  ["POST", "/api/branches/" + ID + "/promote", "admin", async (c, b, id) => {
    const from = await branchOf(c, id);
    if (from.is_main) bad("This is already Main.");
    const main = await need(c, "Main", "SELECT id FROM branches WHERE project_id = ? AND is_main = 1", from.project_id);
    const [a, m] = await Promise.all([all(c, CURRENT, id), all(c, CURRENT, main.id)]);
    const have = new Map(m.map((f) => [f.path, f.body])), keep = new Set(a.map((f) => f.path)), at = Date.now(), note = "Promoted from " + from.name, ops = [];
    const put = "INSERT INTO saves (branch_id, path, body, note, deleted, user_id, at) VALUES (?,?,?,?,?,?,?)";
    for (const f of a) if (have.get(f.path) !== f.body) ops.push(q(c, put, main.id, f.path, f.body, note, 0, c.user.id, at));
    for (const f of m) if (!keep.has(f.path)) ops.push(q(c, put, main.id, f.path, "", note, 1, c.user.id, at));
    if (!ops.length) bad("Main already matches this variation.");
    await c.env.DB.batch(ops);
    await log(c, "promoted " + from.name + " to Main in " + from.project, "code/" + from.project_id);
    return { changed: ops.length, main: main.id };
  }],
  ["DELETE", "/api/branches/" + ID, "developer", async (c, b, id) => {
    const br = await branchOf(c, id);
    if (br.is_main) bad("Main can't be deleted.");
    if (br.created_by !== c.user.id && RANK[c.user.role] < 2) bad("Only its creator or an admin can delete this variation.", 403);
    await c.env.DB.batch([q(c, "DELETE FROM saves WHERE branch_id = ?", id), q(c, "DELETE FROM branches WHERE id = ?", id)]);
    await log(c, "deleted the variation " + br.name + " in " + br.project, "code/" + br.project_id);
    return { ok: true };
  }],
  ["GET", "/api/branches/" + ID + "/files", "viewer", (c, b, id) => all(c, CURRENT, id)],
  ["GET", "/api/branches/" + ID + "/history", "viewer", (c, b, id) => all(c, "SELECT s.id, s.note, s.deleted, s.at, u.name AS who FROM saves s JOIN users u ON u.id = s.user_id WHERE s.branch_id = ? AND s.path = ? ORDER BY s.id DESC LIMIT 100", id, c.url.searchParams.get("path") || "")],
  ["GET", "/api/saves/" + ID, "viewer", (c, b, id) => need(c, "That save", "SELECT id, path, body, at FROM saves WHERE id = ?", id)],
  ["POST", "/api/branches/" + ID + "/save", "developer", async (c, b, id) => {
    const br = await branchOf(c, id); mainGuard(c, br);
    const path = filePath(b.path), body = b.deleted ? "" : b.body, note = optional(b.note, "Note", 200);
    if (typeof body !== "string") bad("There's nothing to save.");
    if (body.length > MAX_CODE) bad("That file is too big for the editor. Put it in Files instead.", 413);
    // Only save if nobody else saved this file since it was opened.
    const r = await one(c, "INSERT INTO saves (branch_id, path, body, note, deleted, user_id, at) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE COALESCE((SELECT CASE WHEN deleted = 1 THEN 0 ELSE id END FROM saves WHERE branch_id = ?1 AND path = ?2 ORDER BY id DESC LIMIT 1), 0) = ?8 RETURNING id, at",
      id, path, body, note, b.deleted ? 1 : 0, c.user.id, Date.now(), Number(b.base) || 0);
    if (!r) bad(b.base ? "Someone else saved this file while you were editing." : "There's already a file with that name.", 409);
    await log(c, (b.deleted ? "deleted " : "saved ") + path + " in " + br.project + " (" + br.name + ")", "code/" + br.project_id + "/" + id);
    tell(c, { type: "code", branch: id, path, by: c.user.id, who: c.user.name });
    return r;
  }],

  // Files
  ["GET", "/api/files", "viewer", async (c) => ({
    files: await all(c, "SELECT f.id, f.name, f.folder, f.size, f.type, f.at, f.user_id, u.name AS who FROM files f JOIN users u ON u.id = f.user_id WHERE f.ready = 1 ORDER BY f.id DESC LIMIT 1000"),
    used: (await one(c, "SELECT COALESCE(SUM(size),0) AS n FROM files")).n, limit: MAX_TOTAL,
  })],
  ["POST", "/api/files", "developer", async (c, b) => {
    const name = filePath(b.name).split("/").pop(), folder = optional(b.folder, "Folder", 60), size = Number(b.size);
    if (!Number.isInteger(size) || size < 1) bad(name + " is empty.");
    if (size > MAX_FILE) bad(name + " is over the 2 GB limit for one file.", 413);
    const key = "team/" + random(16);
    const row = await one(c, "INSERT INTO files (name, folder, size, type, r2key, user_id, at) SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE (SELECT COALESCE(SUM(size),0) FROM files) + ?3 <= ?8 RETURNING id", name, folder, size, String(b.type || "").slice(0, 100), key, c.user.id, Date.now(), MAX_TOTAL);
    if (!row) bad("The team's 5 GB of storage is full. Delete some files first.", 413);
    try {
      const up = await c.env.FILES.createMultipartUpload(key);
      await run(c, "UPDATE files SET upload_id = ? WHERE id = ?", up.uploadId, row.id);
    } catch (e) { await run(c, "DELETE FROM files WHERE id = ?", row.id); throw e; }
    return { id: row.id, part: PART };
  }],
  ["PUT", "/api/files/" + ID + "/part/" + ID, "developer", async (c, b, id, n) => {
    const f = await need(c, "That upload", "SELECT * FROM files WHERE id = ? AND ready = 0 AND user_id = ?", id, c.user.id);
    const size = Number(c.req.headers.get("content-length"));
    const parts = Math.ceil(f.size / PART);
    if (n < 1 || n > parts || size !== (n === parts ? f.size - PART * (parts - 1) : PART)) bad("That part of the upload has the wrong size.");
    const p = await c.env.FILES.resumeMultipartUpload(f.r2key, f.upload_id).uploadPart(n, c.req.body);
    return { partNumber: p.partNumber, etag: p.etag };
  }],
  ["POST", "/api/files/" + ID + "/finish", "developer", async (c, b, id) => {
    const f = await need(c, "That upload", "SELECT * FROM files WHERE id = ? AND ready = 0 AND user_id = ?", id, c.user.id);
    if (!Array.isArray(b.parts)) bad("The upload didn't finish.");
    const o = await c.env.FILES.resumeMultipartUpload(f.r2key, f.upload_id).complete(b.parts.map((p) => ({ partNumber: Number(p.partNumber), etag: String(p.etag) })));
    if (o.size !== f.size) { await c.env.FILES.delete(f.r2key); await run(c, "DELETE FROM files WHERE id = ?", id); bad("The upload arrived incomplete. Try again."); }
    await run(c, "UPDATE files SET ready = 1, upload_id = NULL WHERE id = ?", id);
    await log(c, "added the file " + f.name, "files");
    return { ok: true };
  }],
  ["GET", "/api/files/" + ID + "/download", "viewer", async (c, b, id) => {
    const f = await need(c, "That file", "SELECT * FROM files WHERE id = ? AND ready = 1", id);
    const o = await c.env.FILES.get(f.r2key);
    if (!o) bad("That file is missing from storage.", 404);
    return new Response(o.body, { headers: { "content-type": "application/octet-stream", "content-length": String(o.size), "content-disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(f.name).replace(/['()*]/g, escape), "x-content-type-options": "nosniff", "cache-control": "private, no-store" } });
  }],
  ["DELETE", "/api/files/" + ID, "developer", async (c, b, id) => {
    const f = await need(c, "That file", "SELECT * FROM files WHERE id = ?", id);
    if (f.user_id !== c.user.id && RANK[c.user.role] < 2) bad("Only the person who added this file or an admin can delete it.", 403);
    if (await one(c, "SELECT id FROM versions WHERE weights_file = ?", id)) bad("A model version uses this file as its weights, so it can't be deleted.", 409);
    if (f.ready) { await c.env.FILES.delete(f.r2key); await log(c, "deleted the file " + f.name, "files"); }
    else if (f.upload_id) await c.env.FILES.resumeMultipartUpload(f.r2key, f.upload_id).abort();
    await run(c, "DELETE FROM files WHERE id = ?", id);
    return { ok: true };
  }],

  // Models
  ["GET", "/api/models", "viewer", async (c) => ({
    bases: Object.entries(BASES).map(([id, b]) => ({ id, label: b.label })),
    models: await all(c, "SELECT m.id, m.name, m.about, v.num AS approved, (SELECT COUNT(*) FROM versions WHERE model_id = m.id) AS versions FROM models m LEFT JOIN versions v ON v.id = m.approved ORDER BY m.name"),
    datasets: await all(c, "SELECT d.id, d.name, (SELECT COUNT(*) FROM pairs WHERE dataset_id = d.id) AS pairs FROM datasets d ORDER BY d.name"),
  })],
  ["POST", "/api/models", "developer", async (c, b) => {
    const name = text(b.name, "Model name", 80), about = optional(b.about, "Description", 300), v = versionInput(b);
    const r = await unique(run(c, "INSERT INTO models (name, about, created_by, at) VALUES (?,?,?,?)", name, about, c.user.id, Date.now()), "There's already a model with that name.");
    await addVersion(c, r.last_row_id, { ...v, notes: "First version" });
    await log(c, "added the model " + name, "models/" + r.last_row_id);
    return { id: r.last_row_id };
  }],
  ["GET", "/api/models/" + ID, "viewer", async (c, b, id) => ({
    ...(await need(c, "That model", "SELECT * FROM models WHERE id = ?", id)),
    versions: await all(c, "SELECT v.*, u.name AS who, f.name AS weights, (SELECT COUNT(*) FROM examples WHERE version_id = v.id) AS examples FROM versions v JOIN users u ON u.id = v.user_id LEFT JOIN files f ON f.id = v.weights_file WHERE v.model_id = ? ORDER BY v.num DESC", id),
    runs: await all(c, "SELECT r.id, r.kind, r.finished, r.at, v.num, b.num AS before_num, d.name AS dataset, u.name AS who, (SELECT ROUND(AVG(score)) FROM run_items WHERE run_id = r.id AND version_id = r.version_id) AS score, (SELECT ROUND(AVG(score)) FROM run_items WHERE run_id = r.id AND version_id = r.before_id) AS before_score FROM runs r JOIN versions v ON v.id = r.version_id LEFT JOIN versions b ON b.id = r.before_id LEFT JOIN datasets d ON d.id = r.dataset_id JOIN users u ON u.id = r.user_id WHERE r.model_id = ? ORDER BY r.id DESC LIMIT 30", id),
  })],
  ["DELETE", "/api/models/" + ID, "admin", async (c, b, id) => {
    const m = await need(c, "That model", "SELECT * FROM models WHERE id = ?", id);
    await c.env.DB.batch([
      q(c, "DELETE FROM run_items WHERE run_id IN (SELECT id FROM runs WHERE model_id = ?)", id), q(c, "DELETE FROM runs WHERE model_id = ?", id),
      q(c, "DELETE FROM examples WHERE version_id IN (SELECT id FROM versions WHERE model_id = ?)", id), q(c, "DELETE FROM versions WHERE model_id = ?", id), q(c, "DELETE FROM models WHERE id = ?", id)]);
    await log(c, "deleted the model " + m.name, "models");
    return { ok: true };
  }],
  ["POST", "/api/models/" + ID + "/versions", "developer", async (c, b, id) => {
    const m = await need(c, "That model", "SELECT * FROM models WHERE id = ?", id);
    const v = await addVersion(c, id, { ...versionInput(b), weights_file: Number(b.weights_file) || null });
    if (b.from) await run(c, "INSERT INTO examples (version_id, q, a) SELECT ?, q, a FROM examples WHERE version_id = (SELECT id FROM versions WHERE id = ? AND model_id = ?)", v.id, Number(b.from), id);
    await log(c, "saved version " + v.num + " of " + m.name, "models/" + id);
    return v;
  }],
  ["POST", "/api/models/" + ID + "/approve", "admin", async (c, b, id) => {
    const m = await need(c, "That model", "SELECT * FROM models WHERE id = ?", id);
    const v = await need(c, "That version", "SELECT id, num FROM versions WHERE id = ? AND model_id = ?", Number(b.version), id);
    await run(c, "UPDATE models SET approved = ? WHERE id = ?", v.id, id);
    await log(c, "approved version " + v.num + " of " + m.name, "models/" + id);
    return { ok: true };
  }],
  ["POST", "/api/versions/" + ID + "/ask", "developer", async (c, b, id) => {
    const v = await versionOf(c, id);
    if (!Array.isArray(b.messages) || !b.messages.length) bad("Type a message first.");
    const history = b.messages.slice(-12).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: text(m.content, "Message", 6000) }));
    if (history[history.length - 1].role !== "user") bad("Type a message first.");
    return ask(c, v, history, false);
  }],

  // Training data
  ["POST", "/api/datasets", "developer", async (c, b) => {
    const name = text(b.name, "Name", 80);
    const r = await unique(run(c, "INSERT INTO datasets (name, created_by, at) VALUES (?,?,?)", name, c.user.id, Date.now()), "There's already training data with that name.");
    await log(c, "started the training data " + name, "models");
    return { id: r.last_row_id };
  }],
  ["GET", "/api/datasets/" + ID, "viewer", async (c, b, id) => ({
    ...(await need(c, "That training data", "SELECT id, name FROM datasets WHERE id = ?", id)),
    count: (await one(c, "SELECT COUNT(*) AS n FROM pairs WHERE dataset_id = ?", id)).n,
    pairs: await all(c, "SELECT id, q, a FROM pairs WHERE dataset_id = ? AND id < ? ORDER BY id DESC LIMIT 100", id, Number(c.url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER),
  })],
  ["GET", "/api/datasets/" + ID + "/download", "viewer", async (c, b, id) => {
    const d = await need(c, "That training data", "SELECT name FROM datasets WHERE id = ?", id), enc = new TextEncoder();
    let last = 0;
    const body = new ReadableStream({ async pull(out) {
      const rows = await all(c, "SELECT id, q, a FROM pairs WHERE dataset_id = ? AND id > ? ORDER BY id LIMIT 300", id, last);
      if (!rows.length) return out.close();
      last = rows[rows.length - 1].id;
      out.enqueue(enc.encode(rows.map((p) => JSON.stringify({ messages: [{ role: "user", content: p.q }, { role: "assistant", content: p.a }] }) + "\n").join("")));
    } });
    return new Response(body, { headers: { "content-type": "application/octet-stream", "content-disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(d.name + ".jsonl").replace(/['()*]/g, escape), "x-content-type-options": "nosniff", "cache-control": "private, no-store" } });
  }],
  ["PATCH", "/api/pairs/" + ID, "developer", async (c, b, id) => { await run(c, "UPDATE pairs SET q = ?, a = ? WHERE id = ?", text(b.q, "Question", 4000), text(b.a, "Answer", 4000), id); return { ok: true }; }],
  ["POST", "/api/datasets/" + ID + "/pairs", "developer", async (c, b, id) => {
    await need(c, "That training data", "SELECT id FROM datasets WHERE id = ?", id);
    if (!Array.isArray(b.pairs) || !b.pairs.length) bad("No question and answer pairs were found.");
    const n = (await one(c, "SELECT COUNT(*) AS n FROM pairs WHERE dataset_id = ?", id)).n;
    if (b.pairs.length > 1000) bad("Upload up to 1,000 pairs at a time.");
    if (n + b.pairs.length > 5000) bad("Training data can hold up to 5,000 pairs. This one has " + n + ".");
    const rows = b.pairs.map((p) => [text(p.q, "Question", 4000), text(p.a, "Answer", 4000)]);
    await batches(c, rows.map((r) => q(c, "INSERT INTO pairs (dataset_id, q, a) VALUES (?,?,?)", id, r[0], r[1])));
    return { added: rows.length };
  }],
  ["DELETE", "/api/pairs/" + ID, "developer", async (c, b, id) => { await run(c, "DELETE FROM pairs WHERE id = ?", id); return { ok: true }; }],
  ["DELETE", "/api/datasets/" + ID, "admin", async (c, b, id) => {
    await c.env.DB.batch([q(c, "DELETE FROM pairs WHERE dataset_id = ?", id), q(c, "DELETE FROM datasets WHERE id = ?", id)]);
    return { ok: true };
  }],

  // Training and test runs. Training teaches a new version with examples, then checks it on pairs it has not seen.
  ["POST", "/api/runs", "developer", async (c, b) => {
    const from = await versionOf(c, Number(b.version)), d = Number(b.dataset), train = b.kind === "train";
    const m = await one(c, "SELECT name FROM models WHERE id = ?", from.model_id);
    await need(c, "That training data", "SELECT id FROM datasets WHERE id = ?", d);
    const pairs = await all(c, "SELECT q, a FROM (SELECT id, q, a FROM pairs WHERE dataset_id = ? ORDER BY id DESC LIMIT 600) ORDER BY id", d);
    if (pairs.length < (train ? 5 : 1)) bad(train ? "Training needs at least 5 question and answer pairs." : "Add at least one question and answer pair first.");
    let target = from, held = pairs.slice(0, 10);
    if (train) {
      held = pairs.filter((_, i) => i % 5 === 0).slice(0, 6);
      const hide = new Set(held.map((p) => p.q));
      const old = await all(c, "SELECT q, a FROM examples WHERE version_id = ?", from.id);
      const teach = new Map(); for (const p of [...old, ...pairs]) if (!hide.has(p.q)) teach.set(p.q, p.a);
      const rows = [...teach].slice(-500);
      target = await addVersion(c, from.model_id, { ...from, notes: "Trained from version " + from.num + " on " + rows.length + " examples" });
      await batches(c, rows.map((r) => q(c, "INSERT INTO examples (version_id, q, a) VALUES (?,?,?)", target.id, r[0], r[1])));
    }
    const r = await run(c, "INSERT INTO runs (kind, model_id, version_id, before_id, dataset_id, user_id, at) VALUES (?,?,?,?,?,?,?)", train ? "train" : "test", from.model_id, target.id, train ? from.id : null, d, c.user.id, Date.now());
    const items = [];
    for (const p of held) for (const v of train ? [from.id, target.id] : [target.id]) items.push(q(c, "INSERT INTO run_items (run_id, version_id, q, expected) VALUES (?,?,?,?)", r.last_row_id, v, p.q, p.a));
    await batches(c, items);
    await log(c, (train ? "trained version " + target.num + " of " : "tested version " + target.num + " of ") + m.name, "models/" + from.model_id);
    return { id: r.last_row_id };
  }],
  ["GET", "/api/runs/" + ID, "viewer", (c, b, id) => runView(c, id)],
  ["POST", "/api/runs/" + ID + "/step", "developer", async (c, b, id) => {
    const now = Date.now();
    const it = await one(c, "UPDATE run_items SET claimed = ?1 WHERE id = (SELECT id FROM run_items WHERE run_id = ?2 AND score IS NULL AND claimed < ?3 ORDER BY id LIMIT 1) RETURNING *", now, id, now - 90000);
    if (it) {
      try {
        const r = await ask(c, await versionOf(c, it.version_id), [{ role: "user", content: it.q }], true);
        await run(c, "UPDATE run_items SET answer = ?, score = ? WHERE id = ?", r.answer, match(it.expected, r.answer), it.id);
      } catch (e) { await run(c, "UPDATE run_items SET claimed = 0 WHERE id = ?", it.id); throw e; }
    }
    const left = (await one(c, "SELECT COUNT(*) AS n FROM run_items WHERE run_id = ? AND score IS NULL", id)).n;
    if (!left) await run(c, "UPDATE runs SET finished = 1 WHERE id = ?", id);
    return { left, waiting: !it && left > 0 };
  }],

  ...novionRoutes({ bad, text, optional, log, need, batches }),
  ...workRoutes({ bad, text, optional, log, need, all, one, run, q, tell, RANK }),
].map(([m, p, role, fn]) => ({ m, re: new RegExp("^" + p + "$"), role, fn }));

async function openRoutes(c, path, body) {
  const ip = c.req.headers.get("cf-connecting-ip") || "local";
  if (path === "/api/login") {
    const e = email(body.email);
    await limit(c, "ip:" + ip, 30); await limit(c, "login:" + e, 8);
    const u = await one(c, "SELECT * FROM users WHERE email = ? AND active = 1", e);
    const h = await hashPass(String(body.password || "").slice(0, 200), u ? u.salt : "none");
    if (!u || !same(h, u.pass)) bad("That email and password don't match.", 401);
    if (u.temp_until && u.temp_until < Date.now()) bad("This temporary password has expired. Ask an admin for a reset link.", 403);
    await run(c, "DELETE FROM attempts WHERE k = ?", "login:" + e);
    return newSession(c, u.id);
  }
  if (path === "/api/join/check") {
    await limit(c, "join:" + ip, 30);
    const i = await findInvite(c, body.token);
    return json({ email: i.email, role: i.role, kind: i.kind });
  }
  if (path === "/api/join") {
    await limit(c, "join:" + ip, 30);
    const i = await findInvite(c, body.token), salt = random(16), pw = password(body.password);
    const name = i.kind === "invite" ? text(body.name, "Your name", 60) : "";
    const pass = await hashPass(pw, salt);
    // Claim the link first so it can only ever be used once.
    if (!(await run(c, "UPDATE invites SET used_at = ? WHERE id = ? AND used_at IS NULL", Date.now(), i.id)).changes) bad("This link was already used.", 409);
    let id = i.user_id;
    if (i.kind === "reset") {
      await c.env.DB.batch([q(c, "UPDATE users SET pass = ?, salt = ?, temp_until = 0 WHERE id = ?", pass, salt, id), q(c, "DELETE FROM sessions WHERE user_id = ?", id)]);
    } else {
      id = (await unique(run(c, "INSERT INTO users (email, name, role, pass, salt, created_at) VALUES (?,?,?,?,?,?)", i.email, name, i.role, pass, salt, Date.now()), "That person already has an account.")).last_row_id;
      c.user = { id }; await log(c, "joined the team", "team");
    }
    return newSession(c, id);
  }
  return null;
}

// Shows a saved HTML file on its own, with its linked CSS and JS files placed inside. The sandbox keeps it away from the dashboard.
async function preview(c, branch, path) {
  const files = new Map((await all(c, CURRENT, branch)).map((f) => [f.path, f.body]));
  if (!files.has(path)) return new Response("Save this file first, then open the preview.", { status: 404 });
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
  const get = (p) => files.get(dir + p.replace(/^\.\//, "")) ?? files.get(p.replace(/^\//, ""));
  const html = files.get(path)
    .replace(/<link\b[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (m, p) => { const b = get(p); return b === undefined ? m : "<style>" + b + "</style>"; })
    .replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (m, a, p, z) => { const b = get(p); return b === undefined ? m : "<script" + a + z + ">" + b.replace(/<\/script/gi, "<\\/script") + "</script>"; });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "sandbox allow-scripts; frame-ancestors 'self'", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}

const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow",
  "strict-transport-security": "max-age=31536000",
  "content-security-policy": "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://currentflo.com; connect-src 'self'; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

async function handle(req, env, ctx) {
  const url = new URL(req.url), path = url.pathname, c = { req, env, ctx, url, user: null };
  if (path === "/app.js") return new Response(APP, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" } });
  if (path === "/style.css") return new Response(CSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" } });
  if (path === "/novion.js") return new Response(NOVION, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" } });
  if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
  if (!path.startsWith("/api/") && !path.startsWith("/preview/")) {
    if (path !== "/" && path !== "/join") return Response.redirect(url.origin + "/", 302);
    return new Response(PAGE, { headers: PAGE_HEADERS });
  }
  const live = path === "/api/live";
  if ((req.method !== "GET" || live) && req.headers.get("origin") !== url.origin) bad("This request came from another site.", 403);
  let body = {};
  if (req.method !== "GET" && req.method !== "PUT") {
    const t = await req.text();
    if (t.length > 6e6) bad("That's too much to send at once.", 413);
    if (t) { try { body = JSON.parse(t); } catch { bad("The request couldn't be read."); } }
    if (!body || typeof body !== "object") bad("The request couldn't be read.");
  }
  if (req.method === "POST") { const r = await openRoutes(c, path, body); if (r) return r; }
  c.user = await who(req, env);
  if (path === "/api/me") return json(c.user ? { id: c.user.id, name: c.user.name, email: c.user.email, role: c.user.role, data: c.user.role === "owner" || !!c.user.data, temp: !!c.user.temp_until, title: c.user.title, dept: c.user.dept, phone: c.user.phone, bio: c.user.bio } : null);
  if (!c.user) bad("Sign in to continue.", 401);
  if (path === "/api/logout" && req.method === "POST") {
    await run(c, "DELETE FROM sessions WHERE token = ?", c.user.token);
    return json({ ok: true }, 200, { "set-cookie": setCookie("", 0) });
  }
  if (c.user.temp_until && path !== "/api/password") bad("Choose your own password first.", 403);
  if (live) {
    if (req.headers.get("upgrade") !== "websocket") bad("Expected a live connection.", 426);
    const h = new Headers(req.headers); h.set("x-user", JSON.stringify({ id: c.user.id, name: encodeURIComponent(c.user.name), until: c.user.expires_at })); h.delete("cookie");
    return room(env).fetch(new Request("https://room/join", { headers: h }));
  }
  const pv = path.match(/^\/preview\/(\d+)\/(.+)$/);
  if (pv && req.method === "GET") return preview(c, Number(pv[1]), decodeURIComponent(pv[2]));
  for (const r of routes) {
    const m = r.m === req.method && path.match(r.re);
    if (!m) continue;
    if (RANK[c.user.role] < RANK[r.role]) bad(r.role === "developer" ? "Your account is view-only." : "Only an admin can do that.", 403);
    const out = await r.fn(c, body, ...m.slice(1).map(Number));
    return out instanceof Response ? out : json(out);
  }
  bad("That page doesn't exist.", 404);
}

export default {
  async fetch(req, env, ctx) {
    try { return await handle(req, env, ctx); }
    catch (e) {
      if (e instanceof Oops) return json({ error: e.message }, e.status);
      console.error(e && e.stack || e);
      return json({ error: "Something went wrong on our side. Try again." }, 500);
    }
  },
};

// Live connection for chat, who's online and save notices. Messages themselves are stored in the database.
export class TeamRoom extends DurableObject {
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/join") {
      const pair = new WebSocketPair(), u = JSON.parse(req.headers.get("x-user"));
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].serializeAttachment({ id: u.id, name: decodeURIComponent(u.name), until: u.until });
      this.presence();
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    const b = await req.json();
    if (path === "/send") this.send(b);
    if (path === "/kick") { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.id === b.id) ws.close(4001, "access changed"); }
    return new Response("ok");
  }
  send(msg, skip) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === skip) continue;
      if (ws.deserializeAttachment()?.until < Date.now()) { ws.close(4001, "signed out"); continue; }
      try { ws.send(s); } catch {}
    }
  }
  presence(gone) {
    const people = new Map();
    for (const ws of this.ctx.getWebSockets()) { if (ws === gone || ws.readyState > 1) continue; const a = ws.deserializeAttachment(); if (a) people.set(a.id, a.name); }
    this.send({ type: "online", people: [...people].map(([id, name]) => ({ id, name })) }, gone);
  }
  webSocketMessage() {}
  webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code); } catch {} this.presence(ws); }
  webSocketError(ws) { this.presence(ws); }
}

// Devices: connect computers to Novion so Code mode can work in their folders (like Claude Code).
import { json, err, body, uid, now, clip } from "./util.js";
import { all, one, run } from "./db.js";

const TABLES = [
  "CREATE TABLE IF NOT EXISTS device_pairs (code_hash TEXT PRIMARY KEY, user_id TEXT, expires INTEGER)",
  "CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, os TEXT, token_hash TEXT, created INTEGER, last_seen INTEGER)",
];
let ready = false;
async function ensure(env) { if (ready) return; await env.DB.batch(TABLES.map((s) => env.DB.prepare(s))); ready = true; }
async function sha(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s))); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
const rand = (n, alpha) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((x) => alpha[x % alpha.length]).join(""); };
const hub = (env, userId) => env.DEVICE_HUB.get(env.DEVICE_HUB.idFromName(String(userId)));
const MAX_DEVICES = 10;

export class DeviceHub {
  constructor(state, env) {
    this.state = state; this.env = env; this.pending = new Map();
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/ws") {
      const id = req.headers.get("x-device");
      for (const w of this.state.getWebSockets(id)) { try { w.close(1000, "replaced by a newer connection"); } catch {} }
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1], [id]);
      pair[1].serializeAttachment({ id, name: req.headers.get("x-name") || "", connected: Date.now() });
      return new Response(null, { status: 101, webSocket: pair[0], headers: { "sec-websocket-protocol": "novion" } });
    }
    if (u.pathname === "/online") {
      return json(this.state.getWebSockets().map((w) => w.deserializeAttachment() || {}));
    }
    if (u.pathname === "/kick") {
      const { device } = await req.json();
      for (const w of this.state.getWebSockets(device)) { try { w.close(4401, "removed"); } catch {} }
      return json({ ok: true });
    }
    if (u.pathname === "/call") {
      const { device, op, args, timeout } = await req.json();
      const ws = this.state.getWebSockets(device)[0];
      if (!ws) return json({ ok: false, error: "That device is offline. Start novion-device.mjs on it." });
      const id = crypto.randomUUID();
      return new Promise((resolve) => {
        const t = setTimeout(() => { this.pending.delete(id); resolve(json({ ok: false, error: "The device didn't answer in time (it may be waiting for the owner to approve, or asleep)." })); }, Math.min(Number(timeout) || 180000, 650000));
        this.pending.set(id, { device, done: (r) => { clearTimeout(t); resolve(json(r)); } });
        try { ws.send(JSON.stringify({ id, op, args })); } catch (e) { clearTimeout(t); this.pending.delete(id); resolve(json({ ok: false, error: "Could not reach the device." })); }
      });
    }
    return new Response("not found", { status: 404 });
  }
  webSocketMessage(ws, msg) {
    let m; try { m = JSON.parse(String(msg)); } catch { return; }
    if (m.type === "hello") {
      const a = ws.deserializeAttachment() || {};
      ws.serializeAttachment(Object.assign(a, { name: String(m.name || a.name).slice(0, 60), os: String(m.os || "").slice(0, 40), version: String(m.version || "").slice(0, 12), roots: (m.roots || []).slice(0, 20).map((r) => String(r).slice(0, 200)), mode: ["ask", "auto", "readonly"].includes(m.mode) ? m.mode : "ask" }));
      return;
    }
    const p = m.id && this.pending.get(m.id);
    if (p) { this.pending.delete(m.id); p.done({ ok: !!m.ok, result: m.result, error: m.error }); }
  }
  webSocketClose(ws) { this.dropPending(ws); }
  webSocketError(ws) { this.dropPending(ws); }
  dropPending(ws) {
    const a = ws.deserializeAttachment() || {};
    for (const [id, p] of this.pending) if (p.device === a.id) { this.pending.delete(id); p.done({ ok: false, error: "The device disconnected before it answered." }); }
  }
}

export async function devicePublic(env, req, path) {
  if (path === "/api/devices/agent" && req.method === "GET") return new Response(AGENT_SRC, { headers: { "content-type": "text/javascript; charset=utf-8", "content-disposition": "attachment; filename=novion-device.mjs", "cache-control": "no-store" } });
  await ensure(env);
  if (path === "/api/devices/exchange" && req.method === "POST") {
    const b = await body(req);
    const code = String(b.code || "").trim().toUpperCase();
    const pr = code ? await one(env, "SELECT user_id, expires FROM device_pairs WHERE code_hash = ?", await sha(code)) : null;
    if (!pr || pr.expires < now()) return err("That code is wrong or expired. Make a new one in Settings → Computers.", 400);
    await run(env, "DELETE FROM device_pairs WHERE code_hash = ?", await sha(code));
    const n = await one(env, "SELECT COUNT(*) AS n FROM devices WHERE user_id = ?", pr.user_id);
    if (n && n.n >= MAX_DEVICES) return err("You can connect up to " + MAX_DEVICES + " devices. Remove one first.", 400);
    const id = uid("dv"), token = "nvd_" + rand(40, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
    await run(env, "INSERT INTO devices (id, user_id, name, os, token_hash, created, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)", id, pr.user_id, String(b.name || "Device").slice(0, 60), String(b.os || "").slice(0, 40), await sha(token), now(), now());
    return json({ device_id: id, token });
  }
  if (path === "/api/devices/connect") {
    if (req.headers.get("upgrade") !== "websocket") return err("WebSocket required.", 426);
    const token = String(req.headers.get("sec-websocket-protocol") || "").split(",").map((s) => s.trim()).find((s) => s.startsWith("nvd_"));
    const d = token ? await one(env, "SELECT id, user_id, name FROM devices WHERE token_hash = ?", await sha(token)) : null;
    if (!d) return new Response("unauthorized", { status: 401 });
    await run(env, "UPDATE devices SET last_seen = ? WHERE id = ?", now(), d.id);
    return hub(env, d.user_id).fetch("https://hub/ws", { headers: { upgrade: "websocket", "x-device": d.id, "x-name": d.name || "" } });
  }
  return null;
}

export async function deviceRoutes(env, req, path, user) {
  await ensure(env);
  const m = req.method;
  if (path === "/api/devices" && m === "GET") {
    const rows = await all(env, "SELECT id, name, os, created, last_seen FROM devices WHERE user_id = ? ORDER BY created", user.id);
    let live = []; try { live = await (await hub(env, user.id).fetch("https://hub/online")).json(); } catch {}
    const by = new Map(live.map((x) => [x.id, x]));
    return json({ devices: rows.map((r) => { const l = by.get(r.id); return Object.assign({}, r, { online: !!l, roots: (l && l.roots) || [], mode: (l && l.mode) || null, version: (l && l.version) || null }); }) });
  }
  if (path === "/api/devices/pair" && m === "POST") {
    const code = "NVN-" + rand(4, "0123456789") + "-" + rand(4, "ABCDEFGHJKLMNPQRSTUVWXYZ");
    await run(env, "DELETE FROM device_pairs WHERE expires < ?", now());
    await run(env, "INSERT INTO device_pairs (code_hash, user_id, expires) VALUES (?, ?, ?)", await sha(code), user.id, now() + 10 * 60000);
    return json({ code, expires_in: 600, command: "node novion-device.mjs pair " + code + " --url " + new URL(req.url).origin });
  }
  if (path === "/api/devices/rename" && m === "POST") {
    const b = await body(req);
    await run(env, "UPDATE devices SET name = ? WHERE id = ? AND user_id = ?", String(b.name || "").trim().slice(0, 60) || "Device", String(b.id || ""), user.id);
    return json({ ok: true });
  }
  if (path === "/api/devices/remove" && m === "POST") {
    const b = await body(req), id = String(b.id || "");
    await run(env, "DELETE FROM devices WHERE id = ? AND user_id = ?", id, user.id);
    await hub(env, user.id).fetch("https://hub/kick", { method: "POST", body: JSON.stringify({ device: id }) }).catch(() => {});
    return json({ ok: true });
  }
  return err("Not found", 404);
}

const D = { type: "string", description: "Device name or id. Optional when only one device is online." };
const P = { type: "string", description: "Path on the device. Relative paths start in the device's first shared folder." };
export const DEVICE_TOOLS = [
  { name: "device_list", description: "List the user's connected computers: name, OS, online status, shared folders and permission mode. Call this first when working on the user's computer.", parameters: { type: "object", properties: {} } },
  { name: "device_ls", description: "List a folder on the user's device.", parameters: { type: "object", properties: { device: D, path: P } } },
  { name: "device_read", description: "Read a text file on the device with line numbers (offset/limit for big files).", parameters: { type: "object", properties: { device: D, path: P, offset: { type: "integer" }, limit: { type: "integer" } }, required: ["path"] } },
  { name: "device_write", description: "Create or overwrite a file on the device. Prefer device_edit for changes to existing files. The owner may be asked to approve.", parameters: { type: "object", properties: { device: D, path: P, content: { type: "string" } }, required: ["path", "content"] } },
  { name: "device_edit", description: "Replace exact text in a file on the device. old_string must match exactly once (or set replace_all). Read the file first.", parameters: { type: "object", properties: { device: D, path: P, old_string: { type: "string" }, new_string: { type: "string" }, replace_all: { type: "boolean" } }, required: ["path", "old_string", "new_string"] } },
  { name: "device_glob", description: "Find files on the device by glob pattern, like **/*.ts or src/**/*.{js,jsx}.", parameters: { type: "object", properties: { device: D, pattern: { type: "string" }, path: P }, required: ["pattern"] } },
  { name: "device_grep", description: "Search file contents on the device with a regex. Optional glob filter, ignore_case and context lines.", parameters: { type: "object", properties: { device: D, pattern: { type: "string" }, path: P, glob: { type: "string" }, ignore_case: { type: "boolean" }, context: { type: "integer" } }, required: ["pattern"] } },
  { name: "device_bash", description: "Run a shell command on the device (build, test, git, install). Runs in a shared folder; the owner may be asked to approve. Default timeout 120s.", parameters: { type: "object", properties: { device: D, command: { type: "string" }, cwd: P, timeout_ms: { type: "integer" } }, required: ["command"] } },
];
export const DEVICE_PROMPT = "COMPUTERS: the user's own computers are connected. Call device_list first when a request is about their files or code. Work like Claude Code: explore with device_ls, device_glob and device_grep, read files before editing, change them with device_edit (device_write only for new files), and run builds and tests with device_bash, fixing failures until they pass. Only paths inside the device's shared folders work. The owner may approve each write or command on the device, so if a call is declined, don't retry it: say what you wanted to do and ask. With several devices, say which one you are using. Never touch secrets (.env, keys, ~/.ssh) unless the user asked.";

export async function deviceTools(env, user) {
  try { await ensure(env); const n = await one(env, "SELECT COUNT(*) AS n FROM devices WHERE user_id = ?", user.id); return n && n.n ? DEVICE_TOOLS : []; } catch (e) { return []; }
}

export async function runDeviceTool(env, user, name, args) {
  await ensure(env);
  args = args || {};
  const rows = await all(env, "SELECT id, name, os FROM devices WHERE user_id = ? ORDER BY created", user.id);
  let live = []; try { live = await (await hub(env, user.id).fetch("https://hub/online")).json(); } catch {}
  const on = new Map(live.map((x) => [x.id, x]));
  if (name === "device_list") {
    if (!rows.length) return "No devices are connected. Tell the user: Settings → Computers → Connect a computer, then run the commands it shows.";
    return rows.map((r) => { const l = on.get(r.id); return "- " + r.name + " (" + (r.os || "?") + ") " + (l ? "ONLINE · mode " + (l.mode || "ask") + " · shared: " + ((l.roots || []).join(", ") || "none") : "offline"); }).join("\n");
  }
  const op = name.replace(/^device_/, "");
  const q = String(args.device || "").toLowerCase();
  const online = rows.filter((r) => on.has(r.id));
  let d = q ? rows.find((r) => r.id === args.device || String(r.name).toLowerCase() === q) || rows.find((r) => String(r.name).toLowerCase().includes(q)) : online.length === 1 ? online[0] : null;
  if (!d) return q ? "No device named \"" + args.device + "\". Devices: " + (rows.map((r) => r.name).join(", ") || "none") : online.length ? "Several devices are online (" + online.map((r) => r.name).join(", ") + "). Pass device." : "No device is online. Ask the user to run: node novion-device.mjs start";
  const a = Object.assign({}, args); delete a.device;
  const r = await hub(env, user.id).fetch("https://hub/call", { method: "POST", body: JSON.stringify({ device: d.id, op, args: a, timeout: op === "bash" ? (Number(a.timeout_ms) || 120000) + 30000 : 180000 }) });
  const j = await r.json().catch(() => ({ ok: false, error: "Bad answer from the device." }));
  if (!j.ok) return "ERROR on " + d.name + ": " + j.error;
  await run(env, "UPDATE devices SET last_seen = ? WHERE id = ?", now(), d.id).catch(() => {});
  return clip(String(j.result ?? ""), 12000);
}

const AGENT_SRC = "#!/usr/bin/env node\n// Novion Device Agent: lets Novion (Code mode) work in folders on this computer, like Claude Code.\n// Needs Node 22+ (built-in WebSocket). No packages to install.\n//\n//   node novion-device.mjs pair NVN-XXXX-XXXX --url https://novion.currentflo.com --name \"MacBook\"\n//   node novion-device.mjs start            # connect and stay connected\n//   node novion-device.mjs add ~/projects   # allow another folder\n//   node novion-device.mjs mode ask|auto|readonly\n//   node novion-device.mjs status | roots | unpair\n//\n// Safety: Novion can only touch the folders you add. Reading is always allowed inside them.\n// Writing files and running commands follow the mode: ask (default, you approve each one here),\n// auto (no prompts), readonly (never).\nimport fs from \"node:fs\";\nimport fsp from \"node:fs/promises\";\nimport os from \"node:os\";\nimport path from \"node:path\";\nimport { spawn, spawnSync } from \"node:child_process\";\nimport readline from \"node:readline\";\nimport { pathToFileURL } from \"node:url\";\n\nconst VERSION = \"1.0.0\";\nconst HOME_DIR = process.env.NOVION_HOME || path.join(os.homedir(), \".novion\");\nconst CFG_FILE = path.join(HOME_DIR, \"device.json\");\nconst OUT_CAP = 30000;\nconst SKIP_DIRS = new Set([\"node_modules\", \".git\", \".next\", \"dist\", \"build\", \"__pycache__\", \".venv\", \"venv\", \"target\", \".cache\"]);\n\nexport function loadCfg() { try { return JSON.parse(fs.readFileSync(CFG_FILE, \"utf8\")); } catch { return {}; } }\nexport function saveCfg(c) { fs.mkdirSync(HOME_DIR, { recursive: true, mode: 0o700 }); fs.writeFileSync(CFG_FILE, JSON.stringify(c, null, 2), { mode: 0o600 }); }\n\nconst clip = (s, n = OUT_CAP) => { s = String(s ?? \"\"); return s.length > n ? s.slice(0, Math.floor(n * 0.6)) + \"\\n…[\" + (s.length - n) + \" chars cut]…\\n\" + s.slice(-Math.floor(n * 0.4)) : s; };\nconst expand = (p) => (p === \"~\" ? os.homedir() : String(p).startsWith(\"~/\") ? path.join(os.homedir(), String(p).slice(2)) : p);\n\n// ---- path safety -----------------------------------------------------------------------------\nfunction realOrParent(p) {\n  let cur = p; const tail = [];\n  for (;;) {\n    try { return path.join(fs.realpathSync(cur), ...tail.reverse()); }\n    catch { const up = path.dirname(cur); if (up === cur) return p; tail.push(path.basename(cur)); cur = up; }\n  }\n}\nexport function makeOps(cfg, ask) {\n  const roots = () => (cfg.roots || []).map((r) => realOrParent(path.resolve(expand(r))));\n  const inside = (p, r) => { const rel = path.relative(r, p); return rel === \"\" || (!rel.startsWith(\"..\") && !path.isAbsolute(rel)); };\n  function safe(p) {\n    const rs = roots();\n    if (!rs.length) throw new Error(\"No folders are shared on this device. Run: node novion-device.mjs add <folder>\");\n    const full = realOrParent(path.resolve(rs[0], p ? expand(String(p)) : \".\"));\n    if (inside(full, realOrParent(HOME_DIR))) throw new Error(\"That path is not available.\");\n    if (!rs.some((r) => inside(full, r))) throw new Error(\"Outside the shared folders. Shared: \" + rs.join(\", \"));\n    return full;\n  }\n  async function allow(kind, what) {\n    const mode = cfg.mode || \"ask\";\n    if (mode === \"readonly\") throw new Error(\"This device is read-only. The owner can change it with: node novion-device.mjs mode ask\");\n    if (mode === \"auto\") return;\n    if (!(await ask(kind, what))) throw new Error(\"The owner declined this \" + kind + \" on the device.\");\n  }\n  const isBinary = (buf) => buf.subarray(0, 4096).includes(0);\n\n  async function walk(dir, visit, depth = 0) {\n    let ents; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return true; }\n    for (const e of ents) {\n      const full = path.join(dir, e.name);\n      if (e.isDirectory()) { if (SKIP_DIRS.has(e.name) || depth > 12) continue; if ((await walk(full, visit, depth + 1)) === false) return false; }\n      else if (e.isFile() && (await visit(full)) === false) return false;\n    }\n    return true;\n  }\n  function globRe(g) {\n    let re = \"\", i = 0;\n    while (i < g.length) {\n      const c = g[i];\n      if (c === \"*\") { if (g[i + 1] === \"*\") { i += 2; if (g[i] === \"/\") { i++; re += \"(?:.*/)?\"; } else re += \".*\"; continue; } re += \"[^/]*\"; }\n      else if (c === \"?\") re += \"[^/]\";\n      else if (c === \"{\") { const j = g.indexOf(\"}\", i); if (j > 0) { re += \"(?:\" + g.slice(i + 1, j).split(\",\").map((x) => x.replace(/[.+^$()|[\\]\\\\]/g, \"\\\\$&\")).join(\"|\") + \")\"; i = j; } else re += \"\\\\{\"; }\n      else re += /[.+^$()|[\\]\\\\]/.test(c) ? \"\\\\\" + c : c;\n      i++;\n    }\n    return new RegExp(\"^\" + re + \"$\");\n  }\n\n  return {\n    async ls({ path: p }) {\n      const dir = safe(p);\n      const ents = await fsp.readdir(dir, { withFileTypes: true });\n      const rows = await Promise.all(ents.slice(0, 500).map(async (e) => { let size = \"\"; if (e.isFile()) { try { size = \" (\" + (await fsp.stat(path.join(dir, e.name))).size + \" bytes)\"; } catch {} } return (e.isDirectory() ? e.name + \"/\" : e.name) + size; }));\n      return dir + \"\\n\" + rows.sort().join(\"\\n\") + (ents.length > 500 ? \"\\n…\" + (ents.length - 500) + \" more\" : \"\");\n    },\n    async read({ path: p, offset = 1, limit = 2000 }) {\n      const f = safe(p); const st = await fsp.stat(f);\n      if (st.isDirectory()) throw new Error(\"That is a folder. Use device_ls.\");\n      if (st.size > 5_000_000) throw new Error(\"File is \" + st.size + \" bytes; too large to read whole. Use grep or read a smaller file.\");\n      const buf = await fsp.readFile(f);\n      if (isBinary(buf)) return \"[binary file, \" + st.size + \" bytes]\";\n      const lines = buf.toString(\"utf8\").split(\"\\n\");\n      const o = Math.max(1, Number(offset) || 1), l = Math.min(5000, Number(limit) || 2000);\n      const out = lines.slice(o - 1, o - 1 + l).map((t, i) => String(o + i).padStart(6) + \"\\t\" + (t.length > 2000 ? t.slice(0, 2000) + \"…\" : t)).join(\"\\n\");\n      return out + (o - 1 + l < lines.length ? \"\\n[…\" + (lines.length - (o - 1 + l)) + \" more lines; use offset \" + (o + l) + \"]\" : \"\");\n    },\n    async write({ path: p, content }) {\n      const f = safe(p); content = String(content ?? \"\");\n      if (content.length > 2_000_000) throw new Error(\"Content too large (2 MB max).\");\n      const existed = fs.existsSync(f);\n      await allow(\"write\", (existed ? \"overwrite \" : \"create \") + f + \" (\" + content.length + \" chars)\");\n      await fsp.mkdir(path.dirname(f), { recursive: true });\n      await fsp.writeFile(f, content);\n      return (existed ? \"Overwrote \" : \"Created \") + f + \" (\" + content.length + \" chars)\";\n    },\n    async edit({ path: p, old_string, new_string, replace_all }) {\n      const f = safe(p);\n      const src = await fsp.readFile(f, \"utf8\");\n      if (old_string == null || old_string === \"\") throw new Error(\"old_string is required.\");\n      if (old_string === new_string) throw new Error(\"old_string and new_string are the same.\");\n      const n = src.split(old_string).length - 1;\n      if (n === 0) throw new Error(\"old_string was not found. Read the file again and copy the text exactly.\");\n      if (n > 1 && !replace_all) throw new Error(\"old_string appears \" + n + \" times. Add surrounding lines to make it unique, or set replace_all.\");\n      await allow(\"edit\", f + \" (\" + (replace_all ? n : 1) + \" change\" + (n > 1 && replace_all ? \"s\" : \"\") + \")\");\n      await fsp.writeFile(f, replace_all ? src.split(old_string).join(String(new_string ?? \"\")) : src.replace(old_string, () => String(new_string ?? \"\")));\n      return \"Edited \" + f + \" (\" + (replace_all ? n : 1) + \" replacement\" + (replace_all && n > 1 ? \"s\" : \"\") + \")\";\n    },\n    async glob({ pattern, path: p }) {\n      const base = safe(p); const re = globRe(String(pattern || \"**/*\")); const hits = [];\n      await walk(base, (full) => { if (re.test(path.relative(base, full).split(path.sep).join(\"/\"))) hits.push(full); return hits.length < 500; });\n      return hits.length ? hits.join(\"\\n\") : \"No files match.\";\n    },\n    async grep({ pattern, path: p, glob, ignore_case, context = 0, max = 200 }) {\n      const base = safe(p); max = Math.min(500, Number(max) || 200);\n      const rg = spawnSync(\"rg\", [\"--version\"], { encoding: \"utf8\" });\n      if (rg.status === 0) {\n        const a = [\"-n\", \"--no-heading\", \"--max-count\", \"50\"]; if (ignore_case) a.push(\"-i\"); if (context) a.push(\"-C\", String(Math.min(5, +context))); if (glob) a.push(\"--glob\", String(glob));\n        a.push(\"-e\", String(pattern), \"--\", base);\n        const r = spawnSync(\"rg\", a, { encoding: \"utf8\", maxBuffer: 20_000_000, timeout: 30000 });\n        return r.stdout ? r.stdout.split(\"\\n\").slice(0, max).join(\"\\n\") : \"No matches.\";\n      }\n      let re; try { re = new RegExp(String(pattern), ignore_case ? \"i\" : \"\"); } catch (e) { throw new Error(\"Bad regex: \" + e.message); }\n      const gre = glob ? globRe(String(glob)) : null; const out = [];\n      await walk(base, async (full) => {\n        if (gre && !gre.test(path.basename(full)) && !gre.test(path.relative(base, full).split(path.sep).join(\"/\"))) return true;\n        let st; try { st = await fsp.stat(full); } catch { return true; } if (st.size > 1_000_000) return true;\n        const buf = await fsp.readFile(full).catch(() => null); if (!buf || isBinary(buf)) return true;\n        const lines = buf.toString(\"utf8\").split(\"\\n\");\n        for (let i = 0; i < lines.length && out.length < max; i++) if (re.test(lines[i])) out.push(full + \":\" + (i + 1) + \":\" + lines[i].slice(0, 300));\n        return out.length < max;\n      });\n      return out.length ? out.join(\"\\n\") : \"No matches.\";\n    },\n    async bash({ command, cwd, timeout_ms }) {\n      command = String(command || \"\"); if (!command.trim()) throw new Error(\"command is required.\");\n      if (/\\brm\\s+(-\\w*\\s+)*(\\/|~|\\$HOME)(\\s|$)|\\bmkfs\\b|:\\(\\)\\s*\\{|\\bdd\\b[^\\n]*\\bof=\\/dev\\//.test(command)) throw new Error(\"That command is blocked for safety.\");\n      const dir = safe(cwd);\n      await allow(\"command\", \"$ \" + command + \"\\n    in \" + dir);\n      const ms = Math.min(600000, Math.max(1000, Number(timeout_ms) || 120000));\n      const win = process.platform === \"win32\";\n      return await new Promise((resolve) => {\n        const ch = spawn(win ? \"cmd.exe\" : \"bash\", win ? [\"/c\", command] : [\"-lc\", command], { cwd: dir, detached: !win, env: process.env });\n        let so = \"\", se = \"\", done = false;\n        const kill = () => { try { win ? ch.kill() : process.kill(-ch.pid, \"SIGKILL\"); } catch {} };\n        const t = setTimeout(() => { if (!done) { se += \"\\n[timed out after \" + ms / 1000 + \"s]\"; kill(); } }, ms);\n        ch.stdout.on(\"data\", (d) => { if (so.length < 4e6) so += d; }); ch.stderr.on(\"data\", (d) => { if (se.length < 4e6) se += d; });\n        ch.on(\"close\", (code) => { done = true; clearTimeout(t); resolve(\"exit \" + code + \"\\n\" + clip(so) + (se ? \"\\n[stderr]\\n\" + clip(se, 8000) : \"\")); });\n        ch.on(\"error\", (e) => { done = true; clearTimeout(t); resolve(\"exit 127\\n\" + e.message); });\n      });\n    },\n  };\n}\n\n// ---- terminal approvals ----------------------------------------------------------------------\nfunction makeAsk(cfg) {\n  const always = new Set(); let chain = Promise.resolve();\n  return (kind, what) => {\n    if (always.has(kind)) return Promise.resolve(true);\n    if (!process.stdin.isTTY) return Promise.resolve(false);\n    const run = chain.then(() => new Promise((res) => {\n      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });\n      rl.question(\"\\nNovion wants to \" + kind + \":\\n  \" + what + \"\\nAllow? [y]es / [n]o / [a]lways for \" + kind + \"s this session: \", (a) => { rl.close(); a = a.trim().toLowerCase(); if (a === \"a\") always.add(kind); res(a === \"y\" || a === \"yes\" || a === \"a\"); });\n    }));\n    chain = run.catch(() => {}); return run;\n  };\n}\n\n// ---- commands --------------------------------------------------------------------------------\nfunction arg(name, argv) { const i = argv.indexOf(\"--\" + name); return i >= 0 ? argv[i + 1] : undefined; }\nasync function pair(argv) {\n  const code = argv[1]; const cfg = loadCfg(); const url = (arg(\"url\", argv) || cfg.url || \"\").replace(/\\/$/, \"\");\n  if (!code || !url) { console.log(\"Usage: node novion-device.mjs pair <CODE> --url https://your-novion-site [--name \\\"MacBook\\\"]\"); process.exit(1); }\n  const name = arg(\"name\", argv) || os.hostname();\n  const r = await fetch(url + \"/api/devices/exchange\", { method: \"POST\", headers: { \"content-type\": \"application/json\" }, body: JSON.stringify({ code, name, os: process.platform + \" \" + os.arch(), version: VERSION }) });\n  const j = await r.json().catch(() => ({}));\n  if (!r.ok || !j.token) { console.log(\"Pairing failed: \" + (j.error || r.status)); process.exit(1); }\n  cfg.url = url; cfg.device_id = j.device_id; cfg.token = j.token; cfg.name = name; cfg.mode = cfg.mode || \"ask\";\n  cfg.roots = cfg.roots && cfg.roots.length ? cfg.roots : [process.cwd()];\n  saveCfg(cfg);\n  console.log(\"Paired as \\\"\" + name + \"\\\". Shared folder: \" + cfg.roots.join(\", \") + \"\\nMode: \" + cfg.mode + \" (you approve writes and commands here).\\nNow run: node novion-device.mjs start\");\n}\nfunction start() {\n  const cfg = loadCfg();\n  if (!cfg.token) { console.log(\"Not paired yet. Run: node novion-device.mjs pair <CODE> --url <site>\"); process.exit(1); }\n  if (typeof WebSocket === \"undefined\") { console.log(\"Needs Node 22 or newer (this is \" + process.version + \").\"); process.exit(1); }\n  const ops = makeOps(cfg, makeAsk(cfg)); let delay = 1000;\n  const wsUrl = cfg.url.replace(/^http/, \"ws\") + \"/api/devices/connect\";\n  const connect = () => {\n    const live = loadCfg(); cfg.roots = live.roots; cfg.mode = live.mode; // pick up add/mode changes without restarting\n    const ws = new WebSocket(wsUrl, [\"novion\", cfg.token]); let ping;\n    ws.onopen = () => {\n      delay = 1000; console.log(\"[\" + new Date().toLocaleTimeString() + \"] connected to Novion as \\\"\" + cfg.name + \"\\\"\");\n      ws.send(JSON.stringify({ type: \"hello\", name: cfg.name, os: process.platform + \" \" + os.arch(), version: VERSION, roots: cfg.roots, mode: cfg.mode }));\n      ping = setInterval(() => { try { ws.send(\"ping\"); } catch {} }, 25000);\n    };\n    ws.onmessage = async (ev) => {\n      if (ev.data === \"pong\") return;\n      let m; try { m = JSON.parse(ev.data); } catch { return; }\n      if (!m.id || !ops[m.op]) { if (m.id) ws.send(JSON.stringify({ id: m.id, ok: false, error: \"Unknown operation \" + m.op })); return; }\n      const live2 = loadCfg(); cfg.roots = live2.roots; cfg.mode = live2.mode;\n      console.log(\"[\" + new Date().toLocaleTimeString() + \"] \" + m.op + \" \" + (m.args && (m.args.path || m.args.command || m.args.pattern) || \"\"));\n      try { ws.send(JSON.stringify({ id: m.id, ok: true, result: clip(await ops[m.op](m.args || {}), 60000) })); }\n      catch (e) { ws.send(JSON.stringify({ id: m.id, ok: false, error: String((e && e.message) || e) })); }\n    };\n    ws.onclose = (ev) => { clearInterval(ping); if (ev.code === 4401) { console.log(\"This device was removed in Novion. Pair again to reconnect.\"); process.exit(1); } console.log(\"disconnected; retrying in \" + Math.round(delay / 1000) + \"s\"); setTimeout(connect, delay); delay = Math.min(delay * 2, 30000); };\n    ws.onerror = () => {};\n  };\n  console.log(\"Novion device agent \" + VERSION + \"\\nShared: \" + (cfg.roots || []).join(\", \") + \"\\nMode: \" + (cfg.mode || \"ask\")); connect();\n}\nfunction main() {\n  const argv = process.argv.slice(2), cmd = argv[0], cfg = loadCfg();\n  if (cmd === \"pair\") return pair(argv).catch((e) => { console.log(\"Pairing failed: \" + e.message); process.exit(1); });\n  if (cmd === \"start\") return start();\n  if (cmd === \"add\") { const p = path.resolve(expand(argv[1] || process.cwd())); if (!fs.existsSync(p)) { console.log(\"No such folder: \" + p); process.exit(1); } cfg.roots = [...new Set([...(cfg.roots || []), p])]; saveCfg(cfg); return console.log(\"Shared: \" + cfg.roots.join(\", \")); }\n  if (cmd === \"remove\") { const p = path.resolve(expand(argv[1] || \"\")); cfg.roots = (cfg.roots || []).filter((r) => path.resolve(r) !== p); saveCfg(cfg); return console.log(\"Shared: \" + (cfg.roots.join(\", \") || \"(none)\")); }\n  if (cmd === \"roots\") return console.log((cfg.roots || []).join(\"\\n\") || \"(none)\");\n  if (cmd === \"mode\") { if (![\"ask\", \"auto\", \"readonly\"].includes(argv[1])) return console.log(\"Use: mode ask | auto | readonly\"); cfg.mode = argv[1]; saveCfg(cfg); return console.log(\"Mode: \" + cfg.mode); }\n  if (cmd === \"status\") return console.log(cfg.token ? \"Paired as \\\"\" + cfg.name + \"\\\" to \" + cfg.url + \"\\nShared: \" + (cfg.roots || []).join(\", \") + \"\\nMode: \" + cfg.mode : \"Not paired.\");\n  if (cmd === \"unpair\") { try { fs.unlinkSync(CFG_FILE); } catch {} return console.log(\"Unpaired. Also remove the device in Novion → Code → Devices.\"); }\n  console.log(\"Novion device agent \" + VERSION + \"\\nCommands: pair <CODE> --url <site> [--name N] | start | add <folder> | remove <folder> | roots | mode ask|auto|readonly | status | unpair\");\n}\nif (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();\n";

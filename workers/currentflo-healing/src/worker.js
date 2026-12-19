var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../_shared/docstore.ts
var DOCSTORE_SCHEMA = `
CREATE TABLE IF NOT EXISTS docs (
  path TEXT PRIMARY KEY,
  coll TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS docs_coll ON docs(coll);
CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  pw_hash TEXT NOT NULL,
  pw_salt TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
`;
var clean = /* @__PURE__ */ __name((p) => p.split("/").filter(Boolean).join("/"), "clean");
function autoId() {
  const c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const r = new Uint8Array(20);
  crypto.getRandomValues(r);
  return Array.from(r, (b) => c[b % c.length]).join("");
}
__name(autoId, "autoId");
function globMatch(pattern, path) {
  const p = pattern.split("/");
  const s = path.split("/");
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "**") return true;
    if (i >= s.length) return false;
    if (p[i] !== "*" && p[i] !== s[i]) return false;
  }
  return p.length === s.length;
}
__name(globMatch, "globMatch");
function allowed(ctx, kind, path) {
  if (ctx.server) return true;
  const segs = path.split("/");
  if (segs[0] === "users" && segs.length >= 2) {
    if (ctx.uid && segs[1] === ctx.uid) return true;
    if (kind === "read" && ctx.uid && segs.length <= 2) return true;
    if (kind === "read" && ctx.uid && segs.length === 1) return true;
  } else if (ctx.uid) {
    return true;
  }
  for (const r of ctx.publicRules || []) {
    if (!globMatch(r.pattern, path)) continue;
    if (r.ops.includes(kind)) return true;
    if (kind === "create" && r.ops.includes("write")) return true;
  }
  return false;
}
__name(allowed, "allowed");
function getField(obj, field) {
  if (field === "__name__") return obj.__id;
  return field.split(".").reduce((o, k) => o == null ? void 0 : o[k], obj);
}
__name(getField, "getField");
function cmpVal(v) {
  if (v && typeof v === "object" && typeof v.__ts === "number") return v.__ts;
  return v;
}
__name(cmpVal, "cmpVal");
function compare(a, b) {
  a = cmpVal(a);
  b = cmpVal(b);
  if (a === b) return 0;
  if (a === void 0 || a === null) return -1;
  if (b === void 0 || b === null) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) < String(b) ? -1 : 1;
}
__name(compare, "compare");
var eq = /* @__PURE__ */ __name((a, b) => JSON.stringify(cmpVal(a)) === JSON.stringify(cmpVal(b)), "eq");
function matches(data, c) {
  const v = getField(data, c.field);
  const t = c.value;
  switch (c.opStr) {
    case "==":
      return eq(v, t);
    case "!=":
      return v !== void 0 && !eq(v, t);
    case "<":
      return v !== void 0 && compare(v, t) < 0;
    case "<=":
      return v !== void 0 && compare(v, t) <= 0;
    case ">":
      return v !== void 0 && compare(v, t) > 0;
    case ">=":
      return v !== void 0 && compare(v, t) >= 0;
    case "in":
      return Array.isArray(t) && t.some((x) => eq(v, x));
    case "not-in":
      return Array.isArray(t) && v !== void 0 && !t.some((x) => eq(v, x));
    case "array-contains":
      return Array.isArray(v) && v.some((x) => eq(x, t));
    case "array-contains-any":
      return Array.isArray(v) && Array.isArray(t) && v.some((x) => t.some((y) => eq(x, y)));
    default:
      return false;
  }
}
__name(matches, "matches");
function setPath(obj, field, value) {
  const ks = field.split(".");
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) {
    if (typeof o[ks[i]] !== "object" || o[ks[i]] === null) o[ks[i]] = {};
    o = o[ks[i]];
  }
  o[ks[ks.length - 1]] = value;
}
__name(setPath, "setPath");
function delPath(obj, field) {
  const ks = field.split(".");
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) {
    if (typeof o?.[ks[i]] !== "object") return;
    o = o[ks[i]];
  }
  delete o[ks[ks.length - 1]];
}
__name(delPath, "delPath");
function applyWrite(existing, incoming, mode) {
  const now = Date.now();
  const resolve = /* @__PURE__ */ __name((cur, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      if (v.__fsop === "serverTimestamp") return { __ts: now };
      if (v.__fsop === "increment") return (typeof cur === "number" ? cur : 0) + v.n;
      if (v.__fsop === "arrayUnion") {
        const arr = Array.isArray(cur) ? [...cur] : [];
        for (const x of v.v) if (!arr.some((y) => eq(x, y))) arr.push(x);
        return arr;
      }
      if (v.__fsop === "arrayRemove") return (Array.isArray(cur) ? cur : []).filter((y) => !v.v.some((x) => eq(x, y)));
      if (v.__fsop === "delete") return void 0;
      if (typeof v.__ts === "number" || typeof v.__ref === "string") return v;
      if (mode === "replace") {
        const o = {};
        for (const k of Object.keys(v)) {
          const r = resolve(void 0, v[k]);
          if (r !== void 0) o[k] = r;
        }
        return o;
      }
      const base = cur && typeof cur === "object" && !Array.isArray(cur) ? { ...cur } : {};
      for (const k of Object.keys(v)) {
        const r = resolve(base[k], v[k]);
        if (r === void 0) delete base[k];
        else base[k] = r;
      }
      return base;
    }
    return v;
  }, "resolve");
  if (mode === "replace") return resolve(void 0, incoming);
  if (mode === "merge") return resolve(existing || {}, incoming);
  const out = existing ? JSON.parse(JSON.stringify(existing)) : {};
  for (const k of Object.keys(incoming)) {
    const r = resolve(getField(out, k), incoming[k]);
    if (r === void 0) delPath(out, k);
    else setPath(out, k, r);
  }
  return out;
}
__name(applyWrite, "applyWrite");
var schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = db.batch(DOCSTORE_SCHEMA.split(";").map((s) => s.trim()).filter(Boolean).map((s) => db.prepare(s))).catch((e) => {
      schemaReady = null;
      throw e;
    });
  }
  return schemaReady;
}
__name(ensureSchema, "ensureSchema");
var DbError = class extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
  status;
  static {
    __name(this, "DbError");
  }
};
async function runDbOp(db, op, ctx) {
  if (!db) throw new DbError(500, "D1 binding DB is missing");
  await ensureSchema(db);
  const path = clean(op.path || "");
  if (!path) throw new DbError(400, "Missing path");
  const segs = path.split("/");
  if (op.op === "query") {
    if (segs.length % 2 !== 1) throw new DbError(400, "Query path must be a collection");
    if (!allowed(ctx, "read", path) && !allowed(ctx, "read", path + "/x")) throw new DbError(403, "Not allowed");
    const { results } = await db.prepare("SELECT id, path, data FROM docs WHERE coll = ? LIMIT 10000").bind(path).all();
    let rows = (results || []).map((r) => ({ id: r.id, path: r.path, data: JSON.parse(r.data) }));
    const cs = op.constraints || [];
    for (const c of cs) if (c.type === "where") rows = rows.filter((r) => matches({ ...r.data, __id: r.id }, c));
    const orders = cs.filter((c) => c.type === "orderBy");
    if (orders.length) {
      rows.sort((a, b) => {
        for (const o of orders) {
          const d = compare(getField({ ...a.data, __id: a.id }, o.field), getField({ ...b.data, __id: b.id }, o.field));
          if (d) return o.dir === "desc" ? -d : d;
        }
        return 0;
      });
      rows = rows.filter((r) => orders.every((o) => getField({ ...r.data, __id: r.id }, o.field) !== void 0));
    }
    const lim = cs.find((c) => c.type === "limit");
    if (lim) rows = rows.slice(0, lim.n);
    return rows;
  }
  if (op.op === "add") {
    if (segs.length % 2 !== 1) throw new DbError(400, "add() needs a collection");
    const id2 = autoId();
    const full = `${path}/${id2}`;
    if (!allowed(ctx, "create", full)) throw new DbError(403, "Not allowed");
    const data2 = applyWrite(null, op.data || {}, "replace");
    const now2 = Date.now();
    await db.prepare("INSERT INTO docs (path, coll, id, data, created_at, updated_at) VALUES (?,?,?,?,?,?)").bind(full, path, id2, JSON.stringify(data2), now2, now2).run();
    return { path: full, id: id2 };
  }
  if (segs.length % 2 !== 0) throw new DbError(400, "Document path must have an even number of segments");
  const coll = segs.slice(0, -1).join("/");
  const id = segs[segs.length - 1];
  const row = await db.prepare("SELECT data FROM docs WHERE path = ?").bind(path).first();
  const existing = row ? JSON.parse(row.data) : null;
  if (op.op === "get") {
    if (!allowed(ctx, "read", path)) throw new DbError(403, "Not allowed");
    return { data: existing };
  }
  if (op.op === "delete") {
    if (!allowed(ctx, "write", path)) throw new DbError(403, "Not allowed");
    await db.prepare("DELETE FROM docs WHERE path = ?").bind(path).run();
    return { ok: true };
  }
  const kind = existing ? "write" : "create";
  if (!allowed(ctx, kind, path)) throw new DbError(403, "Not allowed");
  let data;
  if (op.op === "set") data = applyWrite(existing, op.data || {}, op.merge ? "merge" : "replace");
  else if (op.op === "update") {
    if (!existing) throw new DbError(404, `No document to update: ${path}`);
    data = applyWrite(existing, op.data || {}, "update");
  } else throw new DbError(400, "Unknown op");
  const now = Date.now();
  await db.prepare(
    `INSERT INTO docs (path, coll, id, data, created_at, updated_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT(path) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).bind(path, coll, id, JSON.stringify(data), now, now).run();
  return { ok: true };
}
__name(runDbOp, "runDbOp");

// ../_shared/genai-core.ts
var HarmCategory = new Proxy({}, { get: /* @__PURE__ */ __name((_t, k) => String(k), "get") });
var HarmBlockThreshold = new Proxy({}, { get: /* @__PURE__ */ __name((_t, k) => String(k), "get") });
var NOVION_BASE = "https://api.novion.currentflo.com/v1";
var MAX_CHARS = 55e3;
function toParts(x) {
  if (x == null) return [];
  if (typeof x === "string") return [{ text: x }];
  if (Array.isArray(x)) return x.flatMap(toParts);
  if (x.parts) return toParts(x.parts);
  return [x];
}
__name(toParts, "toParts");
function toContents(contents) {
  if (typeof contents === "string") return [{ role: "user", parts: [{ text: contents }] }];
  if (Array.isArray(contents)) {
    if (contents.length && contents.every((c) => c && typeof c === "object" && "role" in c && "parts" in c)) return contents;
    return [{ role: "user", parts: toParts(contents) }];
  }
  if (contents && contents.parts) return [{ role: contents.role || "user", parts: toParts(contents.parts) }];
  return [{ role: "user", parts: toParts(contents) }];
}
__name(toContents, "toContents");
function sysText(si) {
  if (!si) return "";
  if (typeof si === "string") return si;
  return toParts(si).map((p) => p.text || "").join("\n");
}
__name(sysText, "sysText");
function toJsonSchema(s) {
  if (!s || typeof s !== "object") return s;
  if (Array.isArray(s)) return s.map(toJsonSchema);
  const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === "type" && typeof v === "string") o.type = v.toLowerCase();
    else if (k === "propertyOrdering" || k === "nullable") continue;
    else o[k] = toJsonSchema(v);
  }
  if (s.nullable && o.type) o.type = [o.type, "null"];
  return o;
}
__name(toJsonSchema, "toJsonSchema");
function extractJson(text) {
  let t = (text || "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try {
    JSON.parse(t);
    return t;
  } catch {
  }
  const starts = [t.indexOf("{"), t.indexOf("[")].filter((i) => i >= 0);
  if (!starts.length) return t;
  const s = Math.min(...starts);
  const close = t[s] === "{" ? "}" : "]";
  for (let e = t.lastIndexOf(close); e > s; e = t.lastIndexOf(close, e - 1)) {
    const cand = t.slice(s, e + 1);
    try {
      JSON.parse(cand);
      return cand;
    } catch {
    }
  }
  return t;
}
__name(extractJson, "extractJson");
function buildMessages(req, withImages) {
  const cfg = req.config || {};
  let system = sysText(cfg.systemInstruction);
  const wantsJson = cfg.responseMimeType === "application/json" || !!cfg.responseSchema || !!cfg.responseJsonSchema;
  if (wantsJson) {
    const schema = cfg.responseJsonSchema || (cfg.responseSchema ? toJsonSchema(cfg.responseSchema) : null);
    system += `

Respond ONLY with valid JSON. No markdown fences, no commentary.` + (schema ? ` The JSON must match this JSON Schema:
${JSON.stringify(schema)}` : "");
  }
  const messages = [];
  if (system.trim()) messages.push({ role: "system", content: system.trim() });
  for (const c of toContents(req.contents)) {
    const role = c.role === "model" || c.role === "assistant" ? "assistant" : "user";
    const parts = c.parts || [];
    const texts = [];
    const images = [];
    for (const p of parts) {
      if (typeof p.text === "string") texts.push(p.text);
      else if (p.inlineData?.data && String(p.inlineData.mimeType || "").startsWith("image/")) {
        if (withImages) images.push({ type: "image_url", image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` } });
        else texts.push("[An image was attached but could not be analyzed.]");
      } else if (p.functionCall) texts.push(`[called ${p.functionCall.name}(${JSON.stringify(p.functionCall.args || {})})]`);
      else if (p.functionResponse) texts.push(`[result of ${p.functionResponse.name}: ${JSON.stringify(p.functionResponse.response || {})}]`);
    }
    if (images.length && role === "user") {
      messages.push({ role, content: [...texts.length ? [{ type: "text", text: texts.join("\n") }] : [], ...images] });
    } else if (texts.length) {
      messages.push({ role, content: texts.join("\n") });
    }
  }
  const size = /* @__PURE__ */ __name(() => messages.reduce((n, m) => n + (typeof m.content === "string" ? m.content.length : JSON.stringify(m.content).length), 0), "size");
  while (size() > MAX_CHARS && messages.length > 2) messages.splice(messages[0].role === "system" ? 1 : 0, 1);
  for (const m of messages) {
    if (typeof m.content === "string" && size() > MAX_CHARS) {
      const over = size() - MAX_CHARS;
      m.content = m.content.slice(0, Math.max(500, m.content.length - over - 100));
    }
  }
  if (!messages.some((m) => m.role === "user")) messages.push({ role: "user", content: "Continue." });
  return { messages, wantsJson };
}
__name(buildMessages, "buildMessages");
function buildTools(cfg) {
  const decls = (cfg?.tools || []).flatMap((t) => t.functionDeclarations || []);
  if (!decls.length) return void 0;
  return decls.map((d) => ({
    type: "function",
    function: { name: d.name, description: d.description || "", parameters: toJsonSchema(d.parameters || { type: "OBJECT", properties: {} }) }
  }));
}
__name(buildTools, "buildTools");
async function callNovion(apiKey, body) {
  const r = await fetch(`${NOVION_BASE}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await r.text();
  let j = {};
  try {
    j = JSON.parse(text);
  } catch {
  }
  if (!r.ok) {
    const err = new Error(`Novion ${r.status}: ${j?.error?.message || text.slice(0, 300)}`);
    err.status = r.status;
    throw err;
  }
  return j;
}
__name(callNovion, "callNovion");
async function resolveSecret(v) {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (typeof v.get === "function") {
    try {
      return await v.get() || "";
    } catch {
      return "";
    }
  }
  return "";
}
__name(resolveSecret, "resolveSecret");
async function novionGenerate(req, keyOrBinding) {
  const apiKey = await resolveSecret(keyOrBinding);
  if (!apiKey) throw new Error("NOVION_API_KEY is not configured on this Worker");
  const cfg = req.config || {};
  const tools = buildTools(cfg);
  const run = /* @__PURE__ */ __name(async (withImages, extra) => {
    const { messages, wantsJson } = buildMessages(req, withImages);
    if (extra) messages.push(...extra);
    const body = {
      model: "novion-auto",
      messages,
      max_tokens: Math.min(Number(cfg.maxOutputTokens) || 2048, 4096)
    };
    if (typeof cfg.temperature === "number") body.temperature = cfg.temperature;
    if (tools) body.tools = tools;
    return { j: await callNovion(apiKey, body), wantsJson, messages };
  }, "run");
  let res;
  try {
    res = await run(true);
  } catch (e) {
    if (e.status === 400) res = await run(false);
    else throw e;
  }
  const msg = res.j?.choices?.[0]?.message || {};
  let text = typeof msg.content === "string" ? msg.content : Array.isArray(msg.content) ? msg.content.map((c) => c.text || "").join("") : "";
  const functionCalls = msg.tool_calls?.length ? msg.tool_calls.map((tc) => {
    let args = {};
    try {
      args = JSON.parse(tc.function?.arguments || "{}");
    } catch {
    }
    return { id: tc.id, name: tc.function?.name, args };
  }) : void 0;
  if (res.wantsJson) {
    let cleaned = extractJson(text);
    let ok = true;
    try {
      JSON.parse(cleaned);
    } catch {
      ok = false;
    }
    if (!ok && !functionCalls) {
      try {
        const again = await run(false, [
          { role: "assistant", content: text.slice(0, 4e3) },
          { role: "user", content: "That was not valid JSON. Reply again with ONLY the JSON value, nothing else." }
        ]);
        const m2 = again.j?.choices?.[0]?.message?.content || "";
        cleaned = extractJson(m2);
      } catch {
      }
    }
    text = cleaned;
  }
  const parts = [];
  if (text) parts.push({ text });
  for (const fc of functionCalls || []) parts.push({ functionCall: fc });
  return {
    text,
    functionCalls,
    candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }],
    usageMetadata: res.j?.usage ? { promptTokenCount: res.j.usage.prompt_tokens, candidatesTokenCount: res.j.usage.completion_tokens, totalTokenCount: res.j.usage.total_tokens } : void 0
  };
}
__name(novionGenerate, "novionGenerate");

// ../_shared/worker-lib.ts
var COOKIE = "cf_session";
var SESSION_DAYS = 30;
var enc = new TextEncoder();
var json = /* @__PURE__ */ __name((data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } }), "json");
var b64 = /* @__PURE__ */ __name((buf) => btoa(String.fromCharCode(...new Uint8Array(buf))), "b64");
var randomToken = /* @__PURE__ */ __name((n = 32) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return b64(a).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
}, "randomToken");
async function sha256(s) {
  return b64(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
__name(sha256, "sha256");
async function hashPassword(pw, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 1e5 }, key, 256);
  return b64(bits);
}
__name(hashPassword, "hashPassword");
function timingSafeEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
__name(timingSafeEq, "timingSafeEq");
function getCookie(req, name) {
  const c = req.headers.get("cookie") || "";
  const m = c.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : null;
}
__name(getCookie, "getCookie");
var publicUser = /* @__PURE__ */ __name((u) => u && { uid: u.uid, email: u.email, displayName: u.display_name, photoURL: u.photo_url }, "publicUser");
async function currentUser(req, db) {
  const tok = getCookie(req, COOKIE);
  if (!tok || !db) return null;
  await ensureSchema(db);
  const row = await db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.uid = s.uid WHERE s.token_hash = ? AND s.expires_at > ?").bind(await sha256(tok), Date.now()).first();
  return row || null;
}
__name(currentUser, "currentUser");
async function startSession(db, uid, user) {
  const tok = randomToken();
  const exp = Date.now() + SESSION_DAYS * 864e5;
  await db.prepare("INSERT INTO sessions (token_hash, uid, expires_at) VALUES (?,?,?)").bind(await sha256(tok), uid, exp).run();
  return json({ user: publicUser(user) }, 200, {
    "set-cookie": `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`
  });
}
__name(startSession, "startSession");
function sameOrigin(req) {
  const o = req.headers.get("origin");
  if (!o) return true;
  try {
    return new URL(o).host === new URL(req.url).host;
  } catch {
    return false;
  }
}
__name(sameOrigin, "sameOrigin");
async function handleAuth(req, env, url, opts) {
  const db = env.DB;
  const p = url.pathname;
  if (p === "/__auth/login") return new Response(loginPage(opts.appName), { headers: { "content-type": "text/html; charset=utf-8" } });
  if (!db) return json({ error: "Accounts database is not configured" }, 500);
  await ensureSchema(db);
  if (p === "/__auth/api/me") return json({ user: publicUser(await currentUser(req, db)) });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
  if (p === "/__auth/api/logout") {
    const tok = getCookie(req, COOKIE);
    if (tok) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(tok)).run();
    return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }
  const body = await req.json().catch(() => ({}));
  if (p === "/__auth/api/profile") {
    const u = await currentUser(req, db);
    if (!u) return json({ error: "Not signed in" }, 401);
    const dn = body.displayName !== void 0 ? body.displayName : u.display_name;
    const ph = body.photoURL !== void 0 ? body.photoURL : u.photo_url;
    await db.prepare("UPDATE users SET display_name = ?, photo_url = ? WHERE uid = ?").bind(dn, ph, u.uid).run();
    return json({ user: publicUser({ ...u, display_name: dn, photo_url: ph }) });
  }
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address.", code: "auth/invalid-email" }, 400);
  if (p === "/__auth/api/signup") {
    if (password.length < 8) return json({ error: "Password must be at least 8 characters.", code: "auth/weak-password" }, 400);
    const exists = await db.prepare("SELECT uid FROM users WHERE email = ?").bind(email).first();
    if (exists) return json({ error: "An account with this email already exists. Sign in instead.", code: "auth/email-already-in-use" }, 409);
    const uid = randomToken(15);
    const salt = randomToken(16);
    const name = String(body.displayName || email.split("@")[0]).slice(0, 80);
    await db.prepare("INSERT INTO users (uid, email, display_name, photo_url, pw_hash, pw_salt, created_at) VALUES (?,?,?,?,?,?,?)").bind(uid, email, name, null, await hashPassword(password, salt), salt, Date.now()).run();
    return startSession(db, uid, { uid, email, display_name: name, photo_url: null });
  }
  if (p === "/__auth/api/login") {
    const u = await db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
    if (!u || !timingSafeEq(await hashPassword(password, u.pw_salt), u.pw_hash))
      return json({ error: "Wrong email or password.", code: "auth/invalid-credential" }, 401);
    return startSession(db, u.uid, u);
  }
  return json({ error: "Not found" }, 404);
}
__name(handleAuth, "handleAuth");
async function proxyGeminiLive(req, env, url) {
  const geminiKey = await resolveSecret(env.GEMINI_API_KEY);
  if (!geminiKey) return new Response("Voice is not configured (GEMINI_API_KEY missing).", { status: 503 });
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Expected websocket", { status: 426 });
  if (!sameOrigin(req)) return new Response("Bad origin", { status: 403 });
  const upstream = new URL("https://generativelanguage.googleapis.com" + url.pathname.replace(/^\/gemini/, ""));
  url.searchParams.forEach((v, k) => {
    if (k !== "key" && k !== "access_token") upstream.searchParams.set(k, v);
  });
  upstream.searchParams.set("key", geminiKey);
  const up = await fetch(upstream.toString(), { headers: { upgrade: "websocket" } });
  const upWs = up.webSocket;
  if (!upWs) return new Response("Upstream voice connection failed", { status: 502 });
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  upWs.accept();
  server.accept();
  server.addEventListener("message", (e) => {
    try {
      upWs.send(e.data);
    } catch {
    }
  });
  upWs.addEventListener("message", (e) => {
    try {
      server.send(e.data);
    } catch {
    }
  });
  const closeBoth = /* @__PURE__ */ __name((code, reason) => {
    try {
      server.close(code || 1e3, reason);
    } catch {
    }
    try {
      upWs.close(code || 1e3, reason);
    } catch {
    }
  }, "closeBoth");
  server.addEventListener("close", (e) => closeBoth(e.code, e.reason));
  upWs.addEventListener("close", (e) => closeBoth(e.code, e.reason));
  server.addEventListener("error", () => closeBoth(1011));
  upWs.addEventListener("error", () => closeBoth(1011));
  return new Response(null, { status: 101, webSocket: client });
}
__name(proxyGeminiLive, "proxyGeminiLive");
async function handleShared(req, env, opts) {
  const url = new URL(req.url);
  const p = url.pathname;
  try {
    if (p.startsWith("/__auth/")) return await handleAuth(req, env, url, opts);
    if (p === "/api/_db") {
      if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
      if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
      const op = await req.json();
      const u = await currentUser(req, env.DB);
      const result = await runDbOp(env.DB, op, { uid: u?.uid || null, publicRules: opts.publicRules });
      return json({ result });
    }
    if (p === "/api/_ai") {
      if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
      if (!sameOrigin(req)) return json({ error: "Bad origin" }, 403);
      const body = await req.json();
      const res = await novionGenerate(body, env.NOVION_API_KEY);
      return json(res);
    }
    if (opts.geminiProxy && p.startsWith("/gemini/")) return await proxyGeminiLive(req, env, url);
  } catch (e) {
    const status = e instanceof DbError ? e.status : e?.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    if (status >= 500) console.error("shared route error", p, e?.message || e);
    return json({ error: e?.message || "Server error" }, status);
  }
  return null;
}
__name(handleShared, "handleShared");
function loginPage(appName) {
  const esc = /* @__PURE__ */ __name((s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), "esc");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in \xB7 ${esc(appName)}</title>
<style>
:root{--bg:#0b1020;--card:#121a30;--line:#24304f;--text:#e8ecf6;--muted:#93a0bd;--accent:#4f8cff;--err:#ff6b6b}
@media (prefers-color-scheme: light){:root{--bg:#f4f6fb;--card:#fff;--line:#dfe4ef;--text:#111827;--muted:#5b6478;--accent:#2563eb;--err:#c62828}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:16px}
.card{width:100%;max-width:380px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:28px}
.brand{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}h1{margin:4px 0 20px;font-size:22px}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 6px}input{width:100%;padding:11px 12px;border-radius:9px;border:1px solid var(--line);background:transparent;color:var(--text);font:inherit}
input:focus{outline:2px solid var(--accent);border-color:transparent}button{width:100%;margin-top:18px;padding:11px;border:0;border-radius:9px;background:var(--accent);color:#fff;font:600 15px system-ui;cursor:pointer}
button:disabled{opacity:.6}.err{color:var(--err);font-size:13px;min-height:18px;margin-top:10px}.swap{margin-top:16px;text-align:center;font-size:13px;color:var(--muted)}.swap a{color:var(--accent);cursor:pointer}
</style></head><body><form class="card" id="f">
<div class="brand">CurrentFlo</div><h1 id="t">Sign in to ${esc(appName)}</h1>
<div id="nameRow" hidden><label for="n">Name</label><input id="n" autocomplete="name"></div>
<label for="e">Email</label><input id="e" type="email" autocomplete="email" required>
<label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required minlength="8">
<button id="b" type="submit">Sign in</button><div class="err" id="m" role="alert"></div>
<div class="swap" id="s">No account? <a id="sw">Create one</a></div></form>
<script>
let mode='login';const $=id=>document.getElementById(id);
$('sw').onclick=()=>{mode=mode==='login'?'signup':'login';const su=mode==='signup';$('t').textContent=(su?'Create your account for ':'Sign in to ')+${JSON.stringify(appName)};
$('b').textContent=su?'Create account':'Sign in';$('nameRow').hidden=!su;$('p').autocomplete=su?'new-password':'current-password';
$('s').firstChild.textContent=su?'Already have an account? ':'No account? ';$('sw').textContent=su?'Sign in':'Create one';$('m').textContent='';};
$('f').onsubmit=async ev=>{ev.preventDefault();$('b').disabled=true;$('m').textContent='';
try{const r=await fetch('/__auth/api/'+mode,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:$('e').value,password:$('p').value,displayName:$('n').value||undefined})});
const j=await r.json();if(!r.ok)throw new Error(j.error||'Something went wrong');
const q=new URLSearchParams(location.search);
if(window.opener&&q.get('popup')){window.opener.postMessage({type:'cf-auth',user:j.user},location.origin);window.close();}
else location.href=q.get('next')||'/';}catch(e){$('m').textContent=e.message;$('b').disabled=false;}};
<\/script></body></html>`;
}
__name(loginPage, "loginPage");

// worker.ts
var worker_default = {
  async fetch(request, env) {
    const shared = await handleShared(request, env, { appName: "Molalla Healing Center", geminiProxy: true });
    if (shared) return shared;
    return env.ASSETS.fetch(request);
  }
};
export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map

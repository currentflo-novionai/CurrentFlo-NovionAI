// Shared helpers: responses, ids, crypto (vault, HMAC, password hashing), safe URLs.
// House rule for this codebase: no template literals, so every file can be shipped verbatim.

export function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, headers || {}) });
}
export function err(message, status) { return json({ error: String(message) }, status || 400); }
export async function body(req) { try { return await req.json(); } catch { return {}; } }
export function uid(prefix) {
  const a = new Uint8Array(10); crypto.getRandomValues(a);
  return (prefix ? prefix + "_" : "") + Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 16);
}
export function now() { return Date.now(); }
export function parse(s, fallback) { if (s == null) return fallback; try { return JSON.parse(s); } catch { return fallback; } }
export function clip(s, n) { s = s == null ? "" : String(s); return s.length > n ? s.slice(0, n) + "\n…[truncated " + (s.length - n) + " chars]" : s; }
export function slug(s, n) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, n || 40); }

const enc = new TextEncoder();
const dec = new TextDecoder();
export function b64(bytes) { let s = ""; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(str) { const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
export function b64url(bytes) { return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export async function sha256(text) { return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))); }
export function randomToken(n) { const a = new Uint8Array(n || 32); crypto.getRandomValues(a); return b64url(a); }

function masterKey(env) {
  const k = env.VAULT_KEY || env.SESSION_SECRET;
  if (!k) throw new Error("This Worker needs a VAULT_KEY secret.");
  return k;
}
let aesCache = null;
async function aesKey(env) {
  if (aesCache) return aesCache;
  const raw = await sha256("novion-vault:" + masterKey(env));
  aesCache = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  return aesCache;
}
export async function seal(env, value) {
  if (value == null) return null;
  const iv = new Uint8Array(12); crypto.getRandomValues(iv);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), enc.encode(JSON.stringify(value)));
  return "v1." + b64(iv) + "." + b64(ct);
}
export async function unseal(env, sealed) {
  if (!sealed) return null;
  try {
    const p = String(sealed).split(".");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(p[1]) }, await aesKey(env), unb64(p[2]));
    return JSON.parse(dec.decode(pt));
  } catch { return null; }
}
let hmacCache = null;
export async function hmac(env, text) {
  if (!hmacCache) hmacCache = await crypto.subtle.importKey("raw", await sha256("novion-session:" + masterKey(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", hmacCache, enc.encode(text)));
}
export async function hashPassword(password, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 20000 }, key, 256);
  return b64(salt) + ":" + b64(bits);
}
export async function checkPassword(password, stored) {
  const salt = String(stored || "").split(":")[0];
  if (!salt) return false;
  const again = await hashPassword(password, salt);
  if (again.length !== stored.length) return false;
  let d = 0; for (let i = 0; i < again.length; i++) d |= again.charCodeAt(i) ^ stored.charCodeAt(i);
  return d === 0;
}

// Blocks requests to private networks, so user-built tools and connectors can only reach the public internet.
export function safeUrl(u, allowHttp) {
  let url;
  try { url = new URL(u); } catch { throw new Error("Not a valid URL: " + String(u).slice(0, 120)); }
  if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) throw new Error("Only https URLs are allowed.");
  const h = url.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "0.0.0.0" || h === "[::1]" ||
      /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h === "metadata.google.internal") throw new Error("That host is not reachable from Novion.");
  return url;
}

// Reads a value at a dotted path like "data.items.0.name".
export function pick(obj, path) {
  if (!path) return obj;
  let cur = obj;
  for (const k of String(path).split(".")) { if (cur == null) return undefined; cur = cur[k]; }
  return cur;
}

export function sse(writer) {
  const te = new TextEncoder();
  let closed = false;
  return {
    send(ev) { if (closed) return Promise.resolve(); return writer.write(te.encode("data: " + JSON.stringify(ev) + "\n\n")).catch(() => { closed = true; }); },
    close() { if (closed) return; closed = true; return writer.close().catch(() => {}); },
    get closed() { return closed; },
  };
}

// v20: every web page Novion saves is sized for phones. Models often leave out the viewport tag, and then a phone shows the page
// as a shrunken desktop. Adds only what is missing (viewport, charset) and never changes anything else.
export function fitHtml(src) {
  const s = String(src || "");
  if (!/<html[\s>]|<!doctype html|<body[\s>]|<head[\s>]/i.test(s)) return s;
  const top = s.slice(0, 20000);
  let add = "";
  if (!/<meta[^>]+charset/i.test(top)) add += "<meta charset=\"utf-8\">";
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(top)) add += "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">";
  if (!add) return s;
  if (/<head[^>]*>/i.test(s)) return s.replace(/<head[^>]*>/i, (m) => m + add);
  if (/<html[^>]*>/i.test(s)) return s.replace(/<html[^>]*>/i, (m) => m + "<head>" + add + "</head>");
  return /^\s*<!doctype html[^>]*>/i.test(s) ? s.replace(/^\s*<!doctype html[^>]*>/i, (m) => m + add) : add + s;
}
// A page called "neon_brick_breaker.html" is shown to visitors by the title inside it.
export function niceTitle(title, type, content) {
  const t = String(title || "").trim();
  if (t && !/^[\w.\/-]+\.(html?|jsx?|tsx?|svg)$/i.test(t)) return t;
  const m = type === "html" ? String(content || "").slice(0, 20000).match(/<title[^>]*>([^<]{2,80})<\/title>/i) : null;
  const inner = m ? m[1].replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim() : "";
  if (inner) return inner;
  const base = t.split("/").pop().replace(/\.\w+$/, "").replace(/[_-]+/g, " ").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "Untitled";
}

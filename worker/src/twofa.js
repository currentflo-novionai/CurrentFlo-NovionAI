// Two-step verification: authenticator-app codes (RFC 6238 TOTP) with one-use recovery codes, plus login lockouts.
// House rule: no template literals.
import { json, err, body, seal, unseal, sha256, b64url } from "./util.js";
import { one, run } from "./db.js";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32enc(u) { let bits = "", out = ""; for (const x of u) bits += x.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; }
function b32dec(s) { let bits = ""; for (const c of String(s).replace(/=+$/, "").toUpperCase()) { const v = B32.indexOf(c); if (v < 0) continue; bits += v.toString(2).padStart(5, "0"); } const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return new Uint8Array(o); }
async function totp(secret, t) {
  const k = await crypto.subtle.importKey("raw", b32dec(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const c = new DataView(new ArrayBuffer(8)); c.setUint32(0, Math.floor(t / 30000 / 4294967296)); c.setUint32(4, Math.floor(t / 30000) >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, c.buffer)), o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000).padStart(6, "0");
}
function teq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function totpOk(secret, code) { code = String(code || "").replace(/\s/g, ""); if (!/^\d{6}$/.test(code)) return false; const t = Date.now(); for (const d of [-30000, 0, 30000]) if (teq(await totp(secret, t + d), code)) return true; return false; }
const hashCode = async (c) => b64url(await sha256("rc|" + String(c).toUpperCase().replace(/[^A-Z0-9]/g, "")));
function newCode() { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const u = new Uint8Array(10); crypto.getRandomValues(u); let s = ""; for (const x of u) s += a[x % a.length]; return s.slice(0, 5) + "-" + s.slice(5); }
async function newRecovery() { const codes = [], hashes = []; for (let i = 0; i < 8; i++) { const c = newCode(); codes.push(c); hashes.push(await hashCode(c)); } return { codes: codes, hashes: hashes }; }

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS user_2fa (user_id TEXT PRIMARY KEY, secret TEXT, enabled INTEGER DEFAULT 0, recovery TEXT, created INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS login_fails (k TEXT, ts INTEGER)");
  ready = true;
}

// ---- login lockouts: 8 wrong tries per email or 30 per network in 15 minutes
const ipOf = (req) => req.headers.get("cf-connecting-ip") || "";
export async function loginBlocked(env, req, email) {
  await tables(env);
  const since = Date.now() - 900000;
  if (Math.random() < 0.05) await run(env, "DELETE FROM login_fails WHERE ts < ?", Date.now() - 86400000).catch(() => {});
  const a = await one(env, "SELECT COUNT(*) AS n FROM login_fails WHERE k = ? AND ts > ?", "e|" + email, since);
  const b = await one(env, "SELECT COUNT(*) AS n FROM login_fails WHERE k = ? AND ts > ?", "i|" + ipOf(req), since);
  return !!((a && a.n >= 8) || (b && b.n >= 30));
}
export async function loginFailed(env, req, email) { await tables(env); const t = Date.now(); await run(env, "INSERT INTO login_fails (k, ts) VALUES (?, ?)", "e|" + email, t); await run(env, "INSERT INTO login_fails (k, ts) VALUES (?, ?)", "i|" + ipOf(req), t); }
export async function loginCleared(env, email) { await run(env, "DELETE FROM login_fails WHERE k = ?", "e|" + email).catch(() => {}); }

// ---- second factor
export async function twoFactorOn(env, userId) { await tables(env); const r = await one(env, "SELECT enabled FROM user_2fa WHERE user_id = ?", userId); return !!(r && r.enabled); }
export async function checkSecondFactor(env, userId, code) {
  await tables(env);
  const r = await one(env, "SELECT secret, recovery FROM user_2fa WHERE user_id = ? AND enabled = 1", userId);
  if (!r) return true;
  const c = String(code || "").trim();
  if (!c) return false;
  if (/^\d{6}$/.test(c.replace(/\s/g, ""))) return totpOk(await unseal(env, r.secret), c);
  let list = []; try { list = JSON.parse(r.recovery || "[]"); } catch (e) {}
  const i = list.indexOf(await hashCode(c));
  if (i < 0) return false;
  list.splice(i, 1);
  await run(env, "UPDATE user_2fa SET recovery = ? WHERE user_id = ?", JSON.stringify(list), userId);
  return true;
}

export async function twoFactorRoutes(env, req, path, user) {
  if (!user || user.guest) return err("Create an account and sign in first.", 401);
  await tables(env);
  const row = await one(env, "SELECT secret, enabled, recovery FROM user_2fa WHERE user_id = ?", user.id);
  const left = () => { try { return JSON.parse((row && row.recovery) || "[]").length; } catch (e) { return 0; } };
  if (path === "/api/account/2fa" && req.method === "GET") return json({ enabled: !!(row && row.enabled), recovery_left: row && row.enabled ? left() : 0 });
  if (req.method !== "POST") return err("Use POST", 405);
  const b = await body(req);
  if (path === "/api/account/2fa/setup") {
    if (row && row.enabled) return err("Two-step verification is already on.", 400);
    const raw = new Uint8Array(20); crypto.getRandomValues(raw);
    const secret = b32enc(raw);
    await run(env, "INSERT INTO user_2fa (user_id, secret, enabled, recovery, created) VALUES (?, ?, 0, NULL, ?) ON CONFLICT(user_id) DO UPDATE SET secret = excluded.secret, enabled = 0, recovery = NULL, created = excluded.created", user.id, await seal(env, secret), Date.now());
    const label = encodeURIComponent("Novion:" + (user.email || user.id));
    return json({ secret: secret, uri: "otpauth://totp/" + label + "?secret=" + secret + "&issuer=Novion&algorithm=SHA1&digits=6&period=30" });
  }
  if (path === "/api/account/2fa/enable") {
    if (!row || !row.secret) return err("Start setup first.", 400);
    if (row.enabled) return err("Two-step verification is already on.", 400);
    if (!(await totpOk(await unseal(env, row.secret), b.code))) return err("That code didn't match. Check that your phone's clock is set automatically and try the newest code.", 400);
    const rc = await newRecovery();
    await run(env, "UPDATE user_2fa SET enabled = 1, recovery = ? WHERE user_id = ?", JSON.stringify(rc.hashes), user.id);
    return json({ ok: true, recovery: rc.codes });
  }
  if (!row || !row.enabled) return err("Two-step verification is off.", 400);
  if (!(await checkSecondFactor(env, user.id, b.code))) return err("Enter a current code from your authenticator app, or a recovery code.", 400);
  if (path === "/api/account/2fa/disable") { await run(env, "DELETE FROM user_2fa WHERE user_id = ?", user.id); return json({ ok: true }); }
  if (path === "/api/account/2fa/recovery") { const rc = await newRecovery(); await run(env, "UPDATE user_2fa SET recovery = ? WHERE user_id = ?", JSON.stringify(rc.hashes), user.id); return json({ ok: true, recovery: rc.codes }); }
  return err("Not found", 404);
}

// Owner only: clears two-step verification for an account that lost its phone and its recovery codes (after checking who they are).
export async function adminClear2fa(env, userId) { await tables(env); await run(env, "DELETE FROM user_2fa WHERE user_id = ?", userId); }

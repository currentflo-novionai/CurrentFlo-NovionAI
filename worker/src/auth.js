// Accounts: Google sign-in (Google-verified email), email + password, or a guest account kept in a long-lived cookie. Each user's data is keyed by user id.
import { json, err, body, uid, now, hmac, hashPassword, checkPassword, randomToken } from "./util.js";
import { one, run } from "./db.js";
import { forgotPassword, resetPassword } from "./reset.js";
import { startVerify } from "./verify.js";
import { loginBlocked, loginFailed, loginCleared, twoFactorOn, checkSecondFactor } from "./twofa.js";

// v14: caps on new accounts per network, so scripts can't mint endless guests or free accounts.
let mkReady = false;
async function makeLimited(env, req, kind, max) {
  if (!mkReady) { await run(env, "CREATE TABLE IF NOT EXISTS login_fails (k TEXT, ts INTEGER)"); mkReady = true; }
  const ip = req.headers.get("cf-connecting-ip") || "";
  if (!ip) return false;
  const r = await one(env, "SELECT COUNT(*) AS n FROM login_fails WHERE k = ? AND ts > ?", kind + "|" + ip, Date.now() - 86400000);
  return !!(r && r.n >= max);
}
async function makeCounted(env, req, kind) {
  const ip = req.headers.get("cf-connecting-ip") || "";
  if (ip) await run(env, "INSERT INTO login_fails (k, ts) VALUES (?, ?)", kind + "|" + ip, Date.now()).catch(() => {});
}

const COOKIE = "nv_s";
const GCOOKIE = "nv_g";
const YEAR = 365 * 24 * 3600;
const G_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const G_TOKEN = "https://oauth2.googleapis.com/token";
const G_USER = "https://openidconnect.googleapis.com/v1/userinfo";

function cookieOf(req, name) {
  const c = req.headers.get("cookie") || "";
  for (const part of c.split(";")) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim()); }
  return null;
}
async function makeCookie(env, userId) {
  const exp = Math.floor(Date.now() / 1000) + YEAR;
  const payload = userId + "." + exp;
  return COOKIE + "=" + encodeURIComponent(payload + "." + (await hmac(env, payload))) + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + YEAR;
}
export async function currentUser(env, req) {
  const v = cookieOf(req, COOKIE);
  if (!v) return null;
  const p = v.split(".");
  if (p.length !== 3) return null;
  if (Number(p[1]) < Date.now() / 1000) return null;
  if ((await hmac(env, p[0] + "." + p[1])) !== p[2]) return null;
  return one(env, "SELECT id, email, name, guest FROM users WHERE id = ? AND id NOT IN (SELECT user_id FROM blocked_users)", p[0]);
}
function pub(u) { return { id: u.id, email: u.email || null, name: u.name || "", guest: !!u.guest }; }

// ---- Google sign-in (OpenID Connect, authorization code flow)
function googleReady(env) { return !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET); }
function baseUrl(req) { return new URL(req.url).origin; }
function bounce(location, cookies) {
  const h = new Headers({ location });
  for (const c of cookies || []) h.append("set-cookie", c);
  return new Response(null, { status: 302, headers: h });
}
function clearG() { return GCOOKIE + "=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0"; }

// Sends the browser to Google. A guest who signs in with Google keeps their guest data (see googleCallback).
async function googleStart(env, req, user) {
  if (!googleReady(env)) return bounce("/?auth_error=" + encodeURIComponent("Google sign-in isn't set up yet."));
  const state = randomToken(24);
  const payload = state + "|" + (user && user.guest ? user.id : "");
  const cookie = GCOOKIE + "=" + encodeURIComponent(payload + "." + (await hmac(env, payload))) + "; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600";
  const url = new URL(G_AUTH);
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", baseUrl(req) + "/api/auth/google/callback");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return bounce(url.toString(), [cookie]);
}

async function googleCallback(env, req) {
  const fail = (msg) => bounce("/?auth_error=" + encodeURIComponent(msg), [clearG()]);
  if (!googleReady(env)) return fail("Google sign-in isn't set up yet.");
  const u = new URL(req.url);
  if (u.searchParams.get("error")) return fail("Google sign-in was cancelled.");
  const raw = cookieOf(req, GCOOKIE) || "";
  const dot = raw.lastIndexOf(".");
  if (dot < 0) return fail("Sign-in expired. Try again.");
  const payload = raw.slice(0, dot);
  if ((await hmac(env, payload)) !== raw.slice(dot + 1)) return fail("Sign-in expired. Try again.");
  const bar = payload.indexOf("|");
  const state = payload.slice(0, bar);
  const guestId = payload.slice(bar + 1);
  if (!state || state !== u.searchParams.get("state")) return fail("Sign-in check failed. Try again.");
  const code = u.searchParams.get("code");
  if (!code) return fail("Google didn't return a sign-in code.");
  const tr = await fetch(G_TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: baseUrl(req) + "/api/auth/google/callback", grant_type: "authorization_code" }) });
  const tj = await tr.json().catch(() => ({}));
  if (!tr.ok || !tj.access_token) return fail("Google sign-in failed. Try again.");
  const ur = await fetch(G_USER, { headers: { authorization: "Bearer " + tj.access_token } });
  const info = await ur.json().catch(() => ({}));
  if (!ur.ok || !info.email || info.email_verified !== true) return fail("Google didn't confirm that email address.");
  const email = String(info.email).trim().toLowerCase();
  const name = String(info.name || email.split("@")[0]).slice(0, 60);
  const existing = await one(env, "SELECT id FROM users WHERE email = ?", email);
  let id = existing ? existing.id : null;
  if (!id && guestId && (await one(env, "SELECT id FROM users WHERE id = ? AND guest = 1", guestId))) {
    id = guestId;
    await run(env, "UPDATE users SET email = ?, name = ?, guest = 0 WHERE id = ?", email, name, id);
  }
  if (!id) {
    id = uid("u");
    await run(env, "INSERT INTO users (id, email, name, pass, guest, created) VALUES (?, ?, ?, NULL, 0, ?)", id, email, name, now());
  }
  return bounce("/", [await makeCookie(env, id), clearG()]);
}

const SSO_HUB = "https://console.novion.currentflo.com/internal/acct";
async function hubAcct(env, payload) {
  if (!env.HUB_LINK_SECRET) return null;
  try {
    const r = await Promise.race([fetch(SSO_HUB, { method: "POST", headers: { "content-type": "application/json", "x-novion-link": env.HUB_LINK_SECRET }, body: JSON.stringify(payload) }), new Promise((_, rj) => setTimeout(() => rj(new Error("timeout")), 2500))]);
    return await r.json();
  } catch (e) { return null; }
}
export async function authRoutes(env, req, path, user) {
  if (path === "/api/auth/me") return json({ user: user ? pub(user) : null, google: googleReady(env) });
  if (path === "/api/auth/google" && req.method === "GET") return googleStart(env, req, user);
  if (path === "/api/auth/google/callback" && req.method === "GET") return googleCallback(env, req);
  // One-time login link for the self-test account only (used to screenshot the UI). Tokens are created
  // by hand in D1, expire within minutes and are deleted on first use.
  if (path === "/api/auth/selftest" && req.method === "GET") {
    const t = new URL(req.url).searchParams.get("t") || "";
    await run(env, "CREATE TABLE IF NOT EXISTS selftest_login (token TEXT PRIMARY KEY, expires INTEGER)").catch(() => {});
    const row = t.length >= 24 ? await one(env, "SELECT token FROM selftest_login WHERE token = ? AND expires > ?", t, Date.now()) : null;
    if (!row) return err("Not found", 404);
    await run(env, "DELETE FROM selftest_login WHERE token = ?", t);
    return new Response(null, { status: 302, headers: { location: "/", "set-cookie": await makeCookie(env, "u_selftest_free") } });
  }
  // One login across Novion App, Console, Trader and Drive: the shared nv_acct cookie (set by the hub) is checked here,
  // and a signed-in App account hands the hub a cookie so the other apps know you too.
  if (path === "/api/auth/sso" && req.method === "POST") {
    const raw = cookieOf(req, "nv_acct");
    let acct = null;
    if (raw) { const v = await hubAcct(env, { op: "verify", cookie: raw }); if (v && v.ok && v.uid) acct = v; }
    if (acct && (!user || user.guest)) {
      const row = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", acct.uid);
      if (row && !row.guest && !(await twoFactorOn(env, row.id))) return json({ changed: true, user: pub(row) }, 200, { "set-cookie": await makeCookie(env, row.id) });
    }
    if (!acct && user && !user.guest) {
      const m = await hubAcct(env, { op: "mint", uid: user.id });
      if (m && m.ok && m.cookie) return json({ minted: true }, 200, { "set-cookie": m.cookie });
    }
    return json({ ok: true });
  }
  if (req.method !== "POST") return err("Use POST", 405);
  const b = await body(req);
  if (path === "/api/auth/forgot") return forgotPassword(env, req, b);
  if (path === "/api/auth/reset") return resetPassword(env, b, async function (e, id) { return (await twoFactorOn(e, id)) ? COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" : makeCookie(e, id); });
  if (path === "/api/auth/guest") {
    if (user) return json({ user: pub(user) });
    if (await makeLimited(env, req, "g", 10)) return err("Too many new guest sessions from this network today. Create a free account or try again tomorrow.", 429);
    await makeCounted(env, req, "g");
    const id = uid("u");
    await run(env, "INSERT INTO users (id, name, guest, created) VALUES (?, ?, 1, ?)", id, "Guest", now());
    return json({ user: { id, name: "Guest", guest: true } }, 200, { "set-cookie": await makeCookie(env, id) });
  }
  if (path === "/api/auth/signup") {
    const email = String(b.email || "").trim().toLowerCase();
    const pass = String(b.password || "");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err("Enter a valid email.");
    if (pass.length < 8) return err("Use a password of at least 8 characters.");
    if (await makeLimited(env, req, "s", 6)) return err("Too many new accounts from this network today. Try again tomorrow, or sign in.", 429);
    if (await one(env, "SELECT id FROM users WHERE email = ?", email)) return err("That email already has an account. Sign in instead.");
    await makeCounted(env, req, "s");
    const hash = await hashPassword(pass);
    const name = String(b.name || email.split("@")[0]).slice(0, 60);
    // A guest who signs up keeps everything they made as a guest.
    if (user && user.guest) {
      await run(env, "UPDATE users SET email = ?, pass = ?, name = ?, guest = 0 WHERE id = ?", email, hash, name, user.id);
      await startVerify(env, { id: user.id, email }).catch(() => false);
      return json({ user: { id: user.id, email, name, guest: false } }, 200, { "set-cookie": await makeCookie(env, user.id) });
    }
    const id = uid("u");
    await run(env, "INSERT INTO users (id, email, name, pass, guest, created) VALUES (?, ?, ?, ?, 0, ?)", id, email, name, hash, now());
    await startVerify(env, { id, email }).catch(() => false);
    return json({ user: { id, email, name, guest: false } }, 200, { "set-cookie": await makeCookie(env, id) });
  }
  if (path === "/api/auth/login") {
    const email = String(b.email || "").trim().toLowerCase();
    if (await loginBlocked(env, req, email)) return err("Too many tries. Wait 15 minutes and try again, or reset your password.", 429);
    const u = await one(env, "SELECT * FROM users WHERE email = ?", email);
    if (!u || !u.pass || !(await checkPassword(String(b.password || ""), u.pass))) { await loginFailed(env, req, email); return err("Wrong email or password.", 401); }
    if (await twoFactorOn(env, u.id)) {
      if (!b.code) return json({ need_2fa: true });
      if (!(await checkSecondFactor(env, u.id, b.code))) { await loginFailed(env, req, email); return err("That code didn't work. Use the newest code from your authenticator app, or a recovery code.", 401); }
    }
    await loginCleared(env, email);
    return json({ user: pub(u) }, 200, { "set-cookie": await makeCookie(env, u.id) });
  }
  if (path === "/api/auth/logout") { const lh = new Headers({ "content-type": "application/json; charset=utf-8" }); lh.append("set-cookie", COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"); lh.append("set-cookie", "nv_acct=; Domain=currentflo.com; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"); return new Response(JSON.stringify({ ok: true }), { headers: lh }); }
  return err("Not found", 404);
}

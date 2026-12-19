// Email verification for new accounts. Accounts created before this shipped have no row and count as verified.
// Until verified, a new free account keeps the normal Free limits instead of early full access.
// House rule: no template literals.
import { randomToken, sha256, b64url } from "./util.js";
import { one, run } from "./db.js";

const FROM = "help@novionai.currentflo.com";
const SITE = "https://app.novionai.currentflo.com";
let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS email_verify (user_id TEXT PRIMARY KEY, token TEXT, expires INTEGER, sent INTEGER, sends INTEGER DEFAULT 0, verified INTEGER DEFAULT 0)");
  ready = true;
}
const digest = async (s) => b64url(await sha256(s));

export async function isUnverified(env, userId) {
  await tables(env);
  const r = await one(env, "SELECT verified FROM email_verify WHERE user_id = ?", userId).catch(() => null);
  return !!(r && !r.verified);
}

// Creates (or refreshes) the pending row and emails a link. Returns true when an email went out.
export async function startVerify(env, user) {
  if (!user || !user.id || !user.email) return false;
  await tables(env);
  const t = Date.now();
  const cur = await one(env, "SELECT * FROM email_verify WHERE user_id = ?", user.id);
  if (cur && cur.verified) return false;
  if (cur && cur.sent && t - cur.sent < 60000) return false;
  if (cur && cur.sends >= 6 && t - cur.sent < 86400000) return false;
  const token = randomToken(32), key = await digest(token);
  if (cur) await run(env, "UPDATE email_verify SET token = ?, expires = ?, sent = ?, sends = CASE WHEN ? - sent > 86400000 THEN 1 ELSE sends + 1 END WHERE user_id = ?", key, t + 172800000, t, t, user.id);
  else await run(env, "INSERT INTO email_verify (user_id, token, expires, sent, sends, verified) VALUES (?, ?, ?, ?, 1, 0)", user.id, key, t + 172800000, t);
  if (!env.EMAIL) return false;
  const link = SITE + "/verify?t=" + token;
  try {
    await env.EMAIL.send({
      from: { email: FROM, name: "Novion" },
      to: user.email,
      replyTo: FROM,
      subject: "Confirm your email for Novion",
      text: "Welcome to Novion.\n\nConfirm your email to unlock full access (the link works for 48 hours):\n" + link + "\n\nIf you didn't create a Novion account, ignore this email.",
      html: "<p>Welcome to Novion.</p><p><a href=\"" + link + "\">Confirm your email</a> to unlock full access. The link works for 48 hours.</p><p>If you didn't create a Novion account, ignore this email.</p>"
    });
    return true;
  } catch (e) {
    console.error("verify email failed", String((e && (e.code || e.message)) || e));
    return false;
  }
}

function pageOf(title, body) {
  const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + title + " · Novion</title><meta name=\"robots\" content=\"noindex\"><style>:root{--bg:#07080b;--panel:#111318;--text:#ececef;--muted:#9aa3a8;--accent:#2dd4bf}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--text);font:16px/1.6 ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:16px}.card{max-width:420px;width:100%;background:var(--panel);border:1px solid #1f242b;border-radius:16px;padding:28px;text-align:center}h1{font-size:22px;margin:0 0 8px}p{color:var(--muted);margin:0 0 20px}a.btn{display:inline-block;background:var(--accent);color:#04201c;font-weight:600;padding:10px 18px;border-radius:999px;text-decoration:none}</style></head><body><div class=\"card\"><h1>" + title + "</h1><p>" + body + "</p><a class=\"btn\" href=\"/\">Open Novion</a></div></body></html>";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// GET /verify?t=TOKEN confirms; GET /verify/resend (signed in) sends a fresh link.
export async function verifyPage(env, req, path, user) {
  await tables(env);
  if (path === "/verify/resend") {
    if (!user || user.guest || !user.email) return pageOf("Sign in first", "Sign in to Novion, then ask for a new confirmation link.");
    if (!(await isUnverified(env, user.id))) return pageOf("You're all set", "Your email is already confirmed.");
    const sent = await startVerify(env, user);
    return pageOf(sent ? "Check your inbox" : "Link already sent", sent ? "We sent a new confirmation link to " + String(user.email).replace(/[<>&\"]/g, "") + ". It works for 48 hours." : "A link went out in the last minute (or you've asked for many today). Check your inbox and spam folder, or try again later.");
  }
  const token = new URL(req.url).searchParams.get("t") || "";
  const bad = pageOf("Link expired", "This confirmation link has expired or was already used. Sign in and open /verify/resend for a new one.");
  if (token.length < 32 || token.length > 100) return bad;
  const row = await one(env, "UPDATE email_verify SET verified = 1, token = NULL WHERE token = ? AND expires > ? AND verified = 0 RETURNING user_id", await digest(token), Date.now());
  if (!row) return bad;
  return pageOf("Email confirmed", "Thanks! Full access is unlocked on your Novion account.");
}

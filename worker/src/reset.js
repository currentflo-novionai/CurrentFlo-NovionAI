// Forgot password: emails a one-time link that works for 30 minutes. Only a hash of the token is stored.
// House rule: no template literals.
import { json, err, randomToken, sha256, b64url, hashPassword } from "./util.js";
import { one, run } from "./db.js";

const FROM = "help@novionai.currentflo.com";
const SITE = "https://app.novionai.currentflo.com";
const SENT = "If that email has a Novion account, a reset link is on its way. It works for 30 minutes.";
let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS password_resets (token TEXT PRIMARY KEY, user_id TEXT, expires INTEGER, created INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS reset_hits (k TEXT, ts INTEGER)");
  ready = true;
}
const digest = async (s) => b64url(await sha256(s));

export async function forgotPassword(env, req, b) {
  const email = String(b.email || "").trim().toLowerCase();
  if (email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err("Enter a valid email.", 400);
  if (!env.EMAIL) return err("Password reset email isn't available right now.", 503);
  await tables(env);
  const t = Date.now(), hour = t - 3600000;
  const ip = await digest("reset|" + (req.headers.get("cf-connecting-ip") || ""));
  await run(env, "DELETE FROM reset_hits WHERE ts < ?", hour);
  const hits = await one(env, "SELECT COUNT(*) AS n FROM reset_hits WHERE k = ?", ip);
  if (hits && hits.n >= 8) return err("Too many requests. Try again in an hour.", 429);
  await run(env, "INSERT INTO reset_hits (k, ts) VALUES (?, ?)", ip, t);
  const u = await one(env, "SELECT id, email FROM users WHERE email = ? AND (guest IS NULL OR guest = 0)", email);
  if (!u) return json({ ok: true, message: SENT });
  const recent = await one(env, "SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ? AND created > ?", u.id, hour);
  if (recent && recent.n >= 3) return json({ ok: true, message: SENT });
  const token = randomToken(32), key = await digest(token);
  await run(env, "INSERT INTO password_resets (token, user_id, expires, created) VALUES (?, ?, ?, ?)", key, u.id, t + 1800000, t);
  const link = SITE + "/reset#" + token;
  try {
    await env.EMAIL.send({
      from: { email: FROM, name: "Novion" },
      to: u.email,
      replyTo: FROM,
      subject: "Reset your Novion password",
      text: "Someone asked to reset the password for your Novion account.\n\nChoose a new password here (the link works once, for 30 minutes):\n" + link + "\n\nIf this wasn't you, ignore this email. Your password has not changed.",
      html: "<p>Someone asked to reset the password for your Novion account.</p><p><a href=\"" + link + "\">Choose a new password</a> (the link works once, for 30 minutes).</p><p>If this wasn't you, ignore this email. Your password has not changed.</p>"
    });
  } catch (e) {
    console.error("reset email failed", String((e && (e.code || e.message)) || e));
    await run(env, "DELETE FROM password_resets WHERE token = ?", key);
  }
  return json({ ok: true, message: SENT });
}

export async function resetPassword(env, b, makeCookie) {
  const token = String(b.token || "");
  const pass = String(b.password || "");
  if (pass.length < 8) return err("Use a password of at least 8 characters.", 400);
  if (pass.length > 200) return err("That password is too long.", 400);
  await tables(env);
  const bad = "This reset link has expired or was already used. Ask for a new one.";
  if (token.length < 32 || token.length > 100) return err(bad, 400);
  const hash = await hashPassword(pass);
  const row = await one(env, "DELETE FROM password_resets WHERE token = ? AND expires > ? RETURNING user_id", await digest(token), Date.now());
  if (!row) return err(bad, 400);
  await run(env, "UPDATE users SET pass = ? WHERE id = ?", hash, row.user_id);
  await run(env, "DELETE FROM password_resets WHERE user_id = ?", row.user_id);
  return json({ ok: true }, 200, { "set-cookie": await makeCookie(env, row.user_id) });
}

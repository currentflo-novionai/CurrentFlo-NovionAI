// Account & management: profile details, saved addresses, billing contact, password, data export.
// Card numbers are never handled here: payment methods are managed on Stripe's own page (see /api/billing/portal).
import { json, err, body, uid, now, hashPassword, checkPassword } from "./util.js";
import { all, one, run } from "./db.js";

const TABLES = [
  "CREATE TABLE IF NOT EXISTS user_profile (user_id TEXT PRIMARY KEY, data TEXT, updated INTEGER)",
  "CREATE TABLE IF NOT EXISTS user_addresses (id TEXT PRIMARY KEY, user_id TEXT, kind TEXT, label TEXT, name TEXT, line1 TEXT, line2 TEXT, city TEXT, region TEXT, postal TEXT, country TEXT, phone TEXT, is_default INTEGER DEFAULT 0, created INTEGER)",
];
let ready = false;
async function ensure(env) { if (ready) return; await env.DB.batch(TABLES.map((s) => env.DB.prepare(s))); ready = true; }

const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const parse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
const KINDS = ["home", "work", "billing", "shipping", "other"];
const PROFILE_TEXT = { phone: 30, company: 80, job_title: 80, website: 200, bio: 400, language: 12, billing_name: 80, billing_email: 120 };

function validTz(tz) { if (!tz) return true; try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch (e) { return false; } }

function profileFrom(b) {
  const out = {};
  for (const k of Object.keys(PROFILE_TEXT)) out[k] = clean(b[k], PROFILE_TEXT[k]);
  if (out.phone && !/^[0-9+()\-.\s]{3,30}$/.test(out.phone)) return { error: "Phone numbers can only use digits, spaces and + ( ) - ." };
  if (out.website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(out.website)) return { error: "Website must start with http:// or https://." };
  if (out.language && !/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(out.language)) return { error: "Language should look like en or en-US." };
  if (out.billing_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.billing_email)) return { error: "Billing email doesn't look right." };
  out.timezone = clean(b.timezone, 60);
  if (!validTz(out.timezone)) return { error: "That time zone isn't recognized (try America/Los_Angeles)." };
  out.notify_product = b.notify_product !== false;
  out.notify_billing = b.notify_billing !== false;
  out.notify_marketing = b.notify_marketing === true;
  return { profile: out };
}

function addressFrom(b) {
  const a = { kind: KINDS.indexOf(b.kind) >= 0 ? b.kind : "home", label: clean(b.label, 40), name: clean(b.name, 80), line1: clean(b.line1, 120), line2: clean(b.line2, 120), city: clean(b.city, 80), region: clean(b.region, 60), postal: clean(b.postal, 20), country: clean(b.country, 60), phone: clean(b.phone, 30) };
  if (!a.line1) return { error: "Add the street address." };
  if (!a.city) return { error: "Add the city." };
  if (!a.country) return { error: "Add the country." };
  if (a.postal && !/^[A-Za-z0-9\- ]{2,20}$/.test(a.postal)) return { error: "The postal code can only use letters, digits, spaces and dashes." };
  if (a.phone && !/^[0-9+()\-.\s]{3,30}$/.test(a.phone)) return { error: "Phone numbers can only use digits, spaces and + ( ) - ." };
  return { address: a };
}

export async function accountRoutes(env, req, path, user) {
  await ensure(env);
  const m = req.method;
  const u = await one(env, "SELECT id, email, name, pass, guest, created, plan, plan_status, plan_until, stripe_customer FROM users WHERE id = ?", user.id);
  if (!u) return err("Not signed in.", 401);
  const isGuest = !!u.guest;
  const guestBlock = () => err("Create an account first (Settings → Account) so your details can be saved.", 403);

  if (path === "/api/account" && m === "GET") {
    const p = await one(env, "SELECT data, updated FROM user_profile WHERE user_id = ?", user.id);
    const addresses = await all(env, "SELECT id, kind, label, name, line1, line2, city, region, postal, country, phone, is_default FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, created ASC", user.id);
    return json({ guest: isGuest, email: u.email, name: u.name || "", created: u.created, has_password: !!u.pass, profile: parse(p && p.data, {}), addresses,
      billing: { plan: u.plan || "free", status: u.plan_status || "", until: u.plan_until || null, has_customer: !!u.stripe_customer } });
  }
  if (isGuest) return guestBlock();

  if (path === "/api/account/profile" && m === "POST") {
    const b = await body(req);
    const r = profileFrom(b);
    if (r.error) return err(r.error, 400);
    const name = clean(b.name, 80);
    await run(env, "UPDATE users SET name = ? WHERE id = ?", name, user.id);
    await run(env, "INSERT INTO user_profile (user_id, data, updated) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated", user.id, JSON.stringify(r.profile), now());
    return json({ ok: true });
  }
  if (path === "/api/account/address/save" && m === "POST") {
    const b = await body(req);
    const r = addressFrom(b);
    if (r.error) return err(r.error, 400);
    const a = r.address;
    const old = b.id ? await one(env, "SELECT id FROM user_addresses WHERE id = ? AND user_id = ?", String(b.id), user.id) : null;
    let id;
    if (old) {
      id = old.id;
      await run(env, "UPDATE user_addresses SET kind=?, label=?, name=?, line1=?, line2=?, city=?, region=?, postal=?, country=?, phone=? WHERE id = ? AND user_id = ?", a.kind, a.label, a.name, a.line1, a.line2, a.city, a.region, a.postal, a.country, a.phone, id, user.id);
    } else {
      const c = await one(env, "SELECT COUNT(*) AS n FROM user_addresses WHERE user_id = ?", user.id);
      if (c && c.n >= 10) return err("You can save up to 10 addresses. Delete one first.", 400);
      id = uid("ad");
      const first = await one(env, "SELECT COUNT(*) AS n FROM user_addresses WHERE user_id = ? AND kind = ?", user.id, a.kind);
      await run(env, "INSERT INTO user_addresses (id, user_id, kind, label, name, line1, line2, city, region, postal, country, phone, is_default, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, user.id, a.kind, a.label, a.name, a.line1, a.line2, a.city, a.region, a.postal, a.country, a.phone, first && first.n ? 0 : 1, now());
    }
    return json({ ok: true, id });
  }
  if (path === "/api/account/address/default" && m === "POST") {
    const b = await body(req);
    const a = await one(env, "SELECT id, kind FROM user_addresses WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!a) return err("Address not found.", 404);
    await run(env, "UPDATE user_addresses SET is_default = 0 WHERE user_id = ? AND kind = ?", user.id, a.kind);
    await run(env, "UPDATE user_addresses SET is_default = 1 WHERE id = ? AND user_id = ?", a.id, user.id);
    return json({ ok: true });
  }
  if (path === "/api/account/address/delete" && m === "POST") {
    const b = await body(req);
    const a = await one(env, "SELECT id, kind, is_default FROM user_addresses WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!a) return json({ ok: true });
    await run(env, "DELETE FROM user_addresses WHERE id = ? AND user_id = ?", a.id, user.id);
    if (a.is_default) {
      const next = await one(env, "SELECT id FROM user_addresses WHERE user_id = ? AND kind = ? ORDER BY created ASC LIMIT 1", user.id, a.kind);
      if (next) await run(env, "UPDATE user_addresses SET is_default = 1 WHERE id = ?", next.id);
    }
    return json({ ok: true });
  }
  if (path === "/api/account/password" && m === "POST") {
    const b = await body(req);
    const next = String(b.next || "");
    if (next.length < 8) return err("Use a new password of at least 8 characters.", 400);
    if (next.length > 200) return err("That password is too long.", 400);
    if (u.pass) {
      if (!(await checkPassword(String(b.current || ""), u.pass))) return err("Your current password isn't right.", 401);
      if (String(b.current) === next) return err("Pick a password different from the current one.", 400);
    }
    await run(env, "UPDATE users SET pass = ? WHERE id = ?", await hashPassword(next), user.id);
    return json({ ok: true, had_password: !!u.pass });
  }
  if (path === "/api/account/export" && m === "POST") {
    const p = await one(env, "SELECT data FROM user_profile WHERE user_id = ?", user.id);
    const addresses = await all(env, "SELECT kind, label, name, line1, line2, city, region, postal, country, phone, is_default FROM user_addresses WHERE user_id = ? ORDER BY created", user.id);
    const memories = await all(env, "SELECT content, created FROM memories WHERE user_id = ? ORDER BY created", user.id).catch(() => []);
    const convs = await all(env, "SELECT id, title, updated FROM convs WHERE user_id = ? ORDER BY updated DESC LIMIT 1000", user.id).catch(() => []);
    return json({ exported: new Date().toISOString(), account: { email: u.email, name: u.name || "", created: u.created, plan: u.plan || "free" }, profile: parse(p && p.data, {}), addresses, memories, conversations: convs });
  }
  if (path === "/api/account/email" && m === "POST") {
    const b = await body(req);
    if (!u.pass) return err("You sign in with Google, so your email follows that account.", 400);
    if (!(await checkPassword(String(b.password || ""), u.pass))) return err("Your password isn't right.", 403);
    const email = clean(b.email, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("That email doesn't look right.", 400);
    if (email === String(u.email || "").toLowerCase()) return err("That is already your email.", 400);
    const taken = await one(env, "SELECT id FROM users WHERE lower(email) = ? AND id != ?", email, user.id);
    if (taken) return err("That email is already used by another account.", 409);
    await run(env, "UPDATE users SET email = ? WHERE id = ?", email, user.id);
    return json({ ok: true, email });
  }
  if (path === "/api/account/delete" && m === "POST") {
    const b = await body(req);
    if (env.OWNER_ID && String(env.OWNER_ID) === String(user.id)) return err("This is the workspace owner account, so it can't be deleted here.", 403);
    if (String(b.confirm || "") !== "DELETE") return err("Type DELETE to confirm.", 400);
    if (u.pass) { if (!(await checkPassword(String(b.password || ""), u.pass))) return err("Your password isn't right.", 403); }
    else if (!u.email || String(b.email || "").trim().toLowerCase() !== String(u.email).toLowerCase()) return err("Type your account email to confirm.", 403);
    if (["active", "trialing", "past_due", "unpaid"].indexOf(String(u.plan_status || "")) >= 0) return err("You have an active paid plan. Cancel it under Payment methods > Manage cards & invoices first, then delete your account.", 409);
    const tabs = (await all(env, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")).map((t) => t.name).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
    const byConv = [], byUser = [];
    for (const t of tabs) {
      if (t === "users") continue;
      const cols = (await all(env, "SELECT name FROM pragma_table_info('" + t + "')")).map((c) => c.name);
      if (cols.indexOf("user_id") >= 0) byUser.push(t);
      else if (cols.indexOf("conv_id") >= 0 && t !== "convs") byConv.push(t);
    }
    const st = [];
    for (const t of byConv) st.push(env.DB.prepare("DELETE FROM " + t + " WHERE conv_id IN (SELECT id FROM convs WHERE user_id = ?)").bind(user.id));
    for (const t of byUser) st.push(env.DB.prepare("DELETE FROM " + t + " WHERE user_id = ?").bind(user.id));
    st.push(env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id));
    await env.DB.batch(st);
    return json({ ok: true, cleared: byUser.length + byConv.length });
  }
  return err("Not found", 404);
}

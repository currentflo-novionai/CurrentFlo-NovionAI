// Square billing for Novion (2026-12-16). Our own checkout page: the card goes into Square's secure field (Web Payments SDK)
// and is saved on file at Square, which then bills each month by itself. Novion never sees card numbers.
// Basic: 30 days free, then $9.99/month (card required; one trial per account and per card). Pro $29.99 and Premium $129.99 start paid.
// Needs: Worker secret SQUARE_TOKEN; billing_config sq_app_id and sq_plans {basic_trial, basic, pro, premium} (plan variation IDs).
// Paid plans open to everyone when billing_config square = live. House rule: no template literals.
import { json, err, body, now, seal, unseal } from "./util.js";
import { all, one, run } from "./db.js";

const SQ = "https://connect.squareup.com/v2", SQV = "2024-12-18", APP = "https://app.novionai.currentflo.com", DAY = 86400000;
export const SQ_PLANS = {
  basic: { name: "Basic", cents: 999, trial: 30, items: ["1 million tokens every 5 hours", "5 million tokens a week", "Deep research and long jobs: up to 3 hours of work on one message"] },
  pro: { name: "Pro", cents: 2999, items: ["5 million tokens every 5 hours", "25 million tokens a week (5x Basic)", "Wallet purchases, always with your approval"] },
  premium: { name: "Premium", cents: 12999, items: ["No 5-hour limit", "50 million tokens a week (10x Basic)", "Everything in Pro"] }
};
const KEYS = ["basic", "pro", "premium"];
const isOwner = function (env, user) { return !!user && user.id === (env.OWNER_ID || ""); };
const usd = function (c) { return "$" + (c / 100).toFixed(2); };
const esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
function fmt(ms) { try { return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" }); } catch (e) { return new Date(ms).toISOString().slice(0, 10); } }
let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS billing_config (k TEXT PRIMARY KEY, v TEXT)");
  await run(env, "CREATE TABLE IF NOT EXISTS billing_events (id TEXT PRIMARY KEY, type TEXT, created INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS sq_subs (user_id TEXT PRIMARY KEY, customer_id TEXT, card_id TEXT, sub_id TEXT, plan TEXT, status TEXT, trial_end INTEGER, cancel_on TEXT, trial_used INTEGER DEFAULT 0, created INTEGER, updated INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS sq_trials (fp TEXT PRIMARY KEY, user_id TEXT, created INTEGER)");
  ready = true;
}
async function cfg(env) { const rows = await all(env, "SELECT k, v FROM billing_config"); const c = {}; rows.forEach(function (r) { c[r.k] = r.v; }); return c; }
async function setCfg(env, k, v) { await run(env, "INSERT INTO billing_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v)); }
async function state(env) {
  await tables(env);
  const c = await cfg(env);
  let v = {}; try { v = JSON.parse(c.sq_plans || "{}"); } catch (e) {}
  const appId = c.sq_app_id || env.SQUARE_APP_ID || "";
  return { c: c, v: v, appId: appId, loc: c.sq_location || "LJQ06TY79AH43", ready: !!(env.SQUARE_TOKEN && appId && v.basic_trial && v.basic && v.pro && v.premium), open: c.square === "live" };
}
async function sq(env, method, path, payload) {
  const r = await fetch(SQ + path, { method: method, headers: { authorization: "Bearer " + env.SQUARE_TOKEN, "square-version": SQV, "content-type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined });
  const j = await r.json().catch(function () { return {}; });
  if (!r.ok) { const e = (j.errors && j.errors[0]) || {}; throw new Error(e.detail || e.code || ("Square HTTP " + r.status)); }
  return j;
}
async function ensureWebhook(env, c) {
  const url = APP + "/api/square/webhook";
  if (c.sq_sig && c.sq_hook_url === url) return;
  const list = await sq(env, "GET", "/webhooks/subscriptions");
  let s = (list.subscriptions || []).find(function (x) { return x.notification_url === url; });
  if (!s) s = (await sq(env, "POST", "/webhooks/subscriptions", { idempotency_key: crypto.randomUUID(), subscription: { name: "Novion billing", event_types: ["subscription.created", "subscription.updated", "invoice.payment_made", "invoice.scheduled_charge_failed"], notification_url: url, api_version: SQV } })).subscription;
  let k = s.signature_key;
  if (!k) k = (await sq(env, "POST", "/webhooks/subscriptions/" + s.id + "/signature-key", { idempotency_key: crypto.randomUUID() })).signature_key;
  await setCfg(env, "sq_sig", await seal(env, k));
  await setCfg(env, "sq_hook_url", url);
  c.sq_sig = "set"; c.sq_hook_url = url;
}
function planOfVariation(v, id) { if (id && (id === v.basic_trial || id === v.basic)) return "basic"; if (id && id === v.pro) return "pro"; if (id && id === v.premium) return "premium"; return null; }
async function applySq(env, s, st) {
  const row = await one(env, "SELECT * FROM sq_subs WHERE sub_id = ?", s.id);
  if (!row) return null;
  const plan = planOfVariation(st.v, s.plan_variation_id) || row.plan;
  const t = Date.now(), raw = String(s.status || "").toUpperCase();
  let status;
  if (raw === "ACTIVE" || raw === "PENDING") status = row.trial_end && t < row.trial_end ? "trialing" : (row.status === "past_due" ? "past_due" : "active");
  else status = raw.toLowerCase() || "canceled";
  const on = /^(active|trialing|past_due)$/.test(status);
  const until = s.charged_through_date ? Date.parse(s.charged_through_date + "T23:59:59-08:00") : (row.trial_end || t);
  await run(env, "UPDATE sq_subs SET plan = ?, status = ?, cancel_on = ?, updated = ? WHERE user_id = ?", plan, status, s.canceled_date || null, Date.now(), row.user_id);
  await run(env, "UPDATE users SET plan = ?, plan_status = ?, plan_until = ?, plan_interval = 'month' WHERE id = ?", on ? plan : "free", status, until, row.user_id);
  return { plan: plan, status: status, until: until, cancel_on: s.canceled_date || null };
}

export async function squareRoutes(env, req, path, user) {
  const st = await state(env);
  if (!st.ready) return err("Checkout isn't set up yet.", 400);
  if (!user || user.guest) return err("Create a Novion account first.", 400);
  if (req.method !== "POST") return err("Not found", 404);
  const b = await body(req);
  const row = await one(env, "SELECT * FROM sq_subs WHERE user_id = ?", user.id);
  try {
    if (path === "/api/billing/sq/subscribe") return await subscribe(env, user, b, row, st);
    if (!row || !row.sub_id) return err("You don't have a plan yet.", 400);
    if (path === "/api/billing/sq/cancel") {
      const s = (await sq(env, "POST", "/subscriptions/" + row.sub_id + "/cancel")).subscription;
      const r = await applySq(env, s, st);
      return json({ ok: true, until: r && r.cancel_on });
    }
    if (path === "/api/billing/sq/swap") {
      const plan = String(b.plan || "");
      if (!SQ_PLANS[plan]) return err("Pick a plan.", 400);
      if (plan === row.plan) return err("You're already on " + SQ_PLANS[plan].name + ".", 400);
      const s = (await sq(env, "POST", "/subscriptions/" + row.sub_id + "/swap-plan", { new_plan_variation_id: st.v[plan] })).subscription;
      await applySq(env, s, st);
      const a = (s.actions || []).find(function (x) { return x.type === "SWAP_PLAN"; });
      return json({ ok: true, effective: a ? a.effective_date : null });
    }
  } catch (e) { return err(e.message || "Square error", 400); }
  return err("Not found", 404);
}
async function subscribe(env, user, b, row, st) {
  if (!st.open && !isOwner(env, user)) return err("Paid plans open soon.", 400);
  const plan = String(b.plan || "");
  if (!SQ_PLANS[plan]) return err("Pick a plan.", 400);
  if (!b.source_id) return err("Enter your card details.", 400);
  if (b.agree !== true) return err("Please agree to the billing terms.", 400);
  if (row && /^(active|trialing|past_due)$/.test(row.status || "")) return err("You already have a plan. Use Manage billing to change it.", 400);
  await ensureWebhook(env, st.c);
  const u = (await one(env, "SELECT email, name FROM users WHERE id = ?", user.id)) || {};
  let cust = row && row.customer_id;
  if (!cust) cust = (await sq(env, "POST", "/customers", { idempotency_key: crypto.randomUUID(), email_address: u.email || undefined, reference_id: user.id, given_name: String(b.name || u.name || "").slice(0, 60) || undefined })).customer.id;
  const card = (await sq(env, "POST", "/cards", { idempotency_key: crypto.randomUUID(), source_id: String(b.source_id), verification_token: b.verification_token ? String(b.verification_token) : undefined, card: { customer_id: cust, cardholder_name: String(b.name || "").slice(0, 80) || undefined, reference_id: user.id } })).card;
  const fp = card.fingerprint || "";
  let trial = false;
  if (plan === "basic") { const usedCard = fp ? await one(env, "SELECT 1 AS x FROM sq_trials WHERE fp = ?", fp) : null; trial = !(row && row.trial_used) && !usedCard; }
  if (plan === "basic" && b.expect_trial === true && !trial) {
    await sq(env, "POST", "/cards/" + card.id + "/disable").catch(function () {});
    return json({ error: "This account or card already used the free trial. You can still subscribe to Basic for $9.99 a month.", code: "trial_used" }, 400);
  }
  const vid = plan === "basic" && trial ? st.v.basic_trial : st.v[plan];
  let s;
  try { s = (await sq(env, "POST", "/subscriptions", { idempotency_key: crypto.randomUUID(), location_id: st.loc, plan_variation_id: vid, customer_id: cust, card_id: card.id, timezone: "America/Los_Angeles", source: { name: "Novion" } })).subscription; }
  catch (e) { await sq(env, "POST", "/cards/" + card.id + "/disable").catch(function () {}); throw e; }
  const t = Date.now(), trialEnd = trial ? t + SQ_PLANS.basic.trial * DAY : null, status = trial ? "trialing" : "active";
  await run(env, "INSERT INTO sq_subs (user_id, customer_id, card_id, sub_id, plan, status, trial_end, cancel_on, trial_used, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET customer_id = excluded.customer_id, card_id = excluded.card_id, sub_id = excluded.sub_id, plan = excluded.plan, status = excluded.status, trial_end = excluded.trial_end, cancel_on = NULL, trial_used = MAX(sq_subs.trial_used, excluded.trial_used), updated = excluded.updated", user.id, cust, card.id, s.id, plan, status, trialEnd, trial ? 1 : 0, t, t);
  if (trial && fp) await run(env, "INSERT OR IGNORE INTO sq_trials (fp, user_id, created) VALUES (?, ?, ?)", fp, user.id, t);
  await run(env, "UPDATE users SET plan = ?, plan_status = ?, plan_until = ?, plan_interval = 'month' WHERE id = ?", plan, status, trialEnd || t + 31 * DAY, user.id);
  return json({ ok: true, plan: plan, trial: trial, first_charge: trialEnd ? fmt(trialEnd) : null });
}

export async function squareWebhook(env, req) {
  const st = await state(env);
  if (!st.c.sq_sig || !env.SQUARE_TOKEN) return new Response("not configured", { status: 400 });
  const raw = await req.text();
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(await unseal(env, st.c.sq_sig)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(st.c.sq_hook_url + raw)));
  let bin = ""; for (let i = 0; i < mac.length; i++) bin += String.fromCharCode(mac[i]);
  const want = btoa(bin), got = req.headers.get("x-square-hmacsha256-signature") || "";
  let diff = got.length ^ want.length;
  for (let i = 0; i < Math.min(got.length, want.length); i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  if (diff) return new Response("bad signature", { status: 401 });
  const ev = JSON.parse(raw), id = ev.event_id ? "sq_" + ev.event_id : "";
  if (id && await one(env, "SELECT id FROM billing_events WHERE id = ?", id)) return new Response("ok");
  if (id) await run(env, "INSERT INTO billing_events (id, type, created) VALUES (?, ?, ?)", id, String(ev.type || ""), now());
  const o = (ev.data && ev.data.object) || {};
  try {
    if (o.subscription) await applySq(env, o.subscription, st);
    else if (o.invoice && o.invoice.subscription_id) {
      const sid = o.invoice.subscription_id;
      if (ev.type === "invoice.scheduled_charge_failed") await run(env, "UPDATE sq_subs SET status = 'past_due' WHERE sub_id = ?", sid);
      if (ev.type === "invoice.payment_made") await run(env, "UPDATE sq_subs SET status = 'active' WHERE sub_id = ? AND status = 'past_due'", sid);
      await applySq(env, (await sq(env, "GET", "/subscriptions/" + sid)).subscription, st);
    }
  } catch (e) { if (id) await run(env, "DELETE FROM billing_events WHERE id = ?", id); return new Response("retry", { status: 500 }); }
  return new Response("ok");
}

// ---------- pages
const LOGO = '<svg viewBox="0 0 32 32" width="100%" height="100%"><defs><linearGradient id="nvg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a0a0a0"/></linearGradient></defs><circle cx="16" cy="16" r="10.5" fill="none" stroke="url(#nvg)" stroke-width="3" stroke-dasharray="52 14" stroke-linecap="round"/><circle cx="16" cy="16" r="3.4" fill="#e0e7ff"/></svg>';
const CSS = "body{margin:0;background:#0b0b0c;color:#ececef;font:15px/1.6 ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif;-webkit-font-smoothing:antialiased}*{box-sizing:border-box}a{color:#ececef}" +
  ".w{max-width:480px;margin:0 auto;padding:26px 18px 60px}.brand{display:flex;align-items:center;gap:10px;font-weight:650;font-size:17px;margin-bottom:22px;text-decoration:none}.brand span{display:inline-flex;width:28px;height:28px}" +
  ".tabs{display:flex;gap:8px;margin-bottom:18px}.tab{flex:1;text-align:center;padding:9px 6px;border:1px solid #26262b;border-radius:12px;color:#9a9aa3;text-decoration:none;font-weight:600}.tab small{display:block;font-weight:500;font-size:12px}.tab.on{border-color:#8ec5ff;color:#ececef;background:#151518}" +
  "h1{font-size:26px;margin:0 0 6px;font-weight:650;letter-spacing:-.3px}.m{color:#9a9aa3;margin:0 0 18px}" +
  ".sum{border:1px solid #26262b;border-radius:14px;background:#111113;padding:4px 14px;margin-bottom:18px}.sum div{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #1d1d22}.sum div:last-child{border:0}.sum b{font-weight:650}" +
  "ul.f{margin:0 0 18px;padding-left:18px;color:#cfcfd6}.l{display:block;font-size:13px;color:#9a9aa3;margin:0 0 6px}" +
  ".n{width:100%;background:#151518;border:1px solid #323238;border-radius:12px;color:#ececef;padding:12px 14px;font:inherit;margin-bottom:14px}#card{min-height:90px}" +
  ".agree{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;color:#cfcfd6;margin:8px 0 16px}.agree input{margin-top:3px;width:18px;height:18px;flex:none}" +
  ".btn{display:block;width:100%;text-align:center;background:#ececef;color:#0b0b0c;border:0;border-radius:999px;padding:14px;font-family:inherit;font-weight:600;font-size:16px;cursor:pointer;text-decoration:none}.btn:disabled{opacity:.4;cursor:default}.btn.g{background:none;color:#ececef;border:1px solid #323238;margin-top:10px}" +
  ".e{color:#fca5a5;font-size:14px;min-height:20px;margin:10px 0}.s{font-size:12.5px;color:#6b6b74;margin-top:16px;text-align:center}.s a{color:#9a9aa3}.box{border:1px solid #26262b;border-radius:16px;background:#111113;padding:22px}.ok{color:#6ee7b7}";
function shell(title, inner) {
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex\"><meta name=\"theme-color\" content=\"#0b0b0c\"><title>" + esc(title) + " | Novion</title><style>" + CSS + "</style></head><body><div class=\"w\"><a class=\"brand\" href=\"/\"><span>" + LOGO + "</span>Novion</a>" + inner +
    "<p class=\"s\">Payments are processed securely by Square. Novion never sees your full card number.<br><a href=\"/terms\">Terms</a> · <a href=\"/privacy\">Privacy</a> · <a href=\"mailto:help@novionai.currentflo.com\">help@novionai.currentflo.com</a><br>Novion by CurrentFlo · Operated by NK2 LLC</p></div></body></html>";
}
function page(html) { return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "referrer-policy": "strict-origin-when-cross-origin" } }); }

export async function checkoutPage(env, req, path, user) {
  const url = new URL(req.url), st = await state(env);
  const q = url.searchParams.get("plan"), plan = SQ_PLANS[q] ? q : "basic";
  if (!user || user.guest) return Response.redirect(APP + "/?signup=1&checkout=" + plan, 302);
  if (!st.ready || (!st.open && !isOwner(env, user))) return page(shell("Checkout", "<div class=\"box\"><h1>Paid plans open soon</h1><p class=\"m\">Your free account already works. Basic, Pro and Premium open soon.</p><a class=\"btn\" href=\"/\">Back to Novion</a></div>"));
  try { await ensureWebhook(env, st.c); } catch (e) {}
  let row = await one(env, "SELECT * FROM sq_subs WHERE user_id = ?", user.id);
  if (row && row.sub_id) { try { await applySq(env, (await sq(env, "GET", "/subscriptions/" + row.sub_id)).subscription, st); row = await one(env, "SELECT * FROM sq_subs WHERE user_id = ?", user.id); } catch (e) {} }
  const active = !!row && /^(active|trialing|past_due)$/.test(row.status || "");
  if (path === "/checkout/manage" || active) {
    const u = (await one(env, "SELECT plan_until FROM users WHERE id = ?", user.id)) || {};
    return page(managePage(row, active, u.plan_until));
  }
  const u = (await one(env, "SELECT email FROM users WHERE id = ?", user.id)) || {};
  return page(payPage(plan, plan === "basic" && !(row && row.trial_used), st, u.email || ""));
}
function payPage(plan, trial, st, email) {
  const p = SQ_PLANS[plan], price = usd(p.cents), first = fmt(Date.now() + 30 * DAY);
  const tabs = KEYS.map(function (k) { return "<a class=\"tab" + (k === plan ? " on" : "") + "\" href=\"/checkout?plan=" + k + "\">" + SQ_PLANS[k].name + "<small>" + usd(SQ_PLANS[k].cents) + "/mo</small></a>"; }).join("");
  const C = { appId: st.appId, loc: st.loc, plan: plan, trial: trial, price: price, first: first, name: p.name };
  return shell("Checkout", "<div class=\"tabs\">" + tabs + "</div><div id=\"pay\">" +
    "<h1 id=\"h\">" + (trial ? "Try Novion " + p.name + " free for 30 days" : "Subscribe to Novion " + p.name) + "</h1>" +
    "<p class=\"m\" id=\"hs\">" + (trial ? "Then " + price + " a month. Cancel any time before " + first + " and you pay nothing." : price + " a month. Cancel any time.") + "</p>" +
    "<div class=\"sum\" id=\"sum\">" + (trial ? "<div><span>Due today</span><b>$0.00</b></div><div><span>Starting " + first + "</span><b>" + price + "/month</b></div>" : "<div><span>Due today</span><b>" + price + "</b></div><div><span>Then</span><b>" + price + " every month</b></div>") + "</div>" +
    "<ul class=\"f\">" + p.items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
    "<label class=\"l\" for=\"nm\">Name on card</label><input class=\"n\" id=\"nm\" autocomplete=\"cc-name\" placeholder=\"Full name\">" +
    "<label class=\"l\">Card</label><div id=\"card\"></div>" +
    "<label class=\"agree\"><input type=\"checkbox\" id=\"ag\"><span id=\"agt\">" + (trial ? "I agree that after my free trial ends on " + first + ", Novion will charge " + price + " to this card every month until I cancel. I can cancel any time in Settings → Account → Manage billing, and if I cancel before " + first + " I won't be charged." : "I agree that Novion will charge " + price + " to this card today and every month after until I cancel. I can cancel any time in Settings → Account → Manage billing.") + "</span></label>" +
    "<button class=\"btn\" id=\"go\" disabled>" + (trial ? "Start free trial" : "Subscribe for " + price + "/month") + "</button><div class=\"e\" id=\"er\"></div>" +
    "<p class=\"m\" style=\"font-size:13px;margin:0\">Signed in as " + esc(email) + ". Your plan is linked to this account.</p></div>" +
    "<script>(" + payMain.toString() + ")(" + JSON.stringify(C).replace(/</g, "\\u003c") + ");</script>");
}
function payMain(C) {
  var go = document.getElementById("go"), er = document.getElementById("er"), ag = document.getElementById("ag"), nm = document.getElementById("nm"), expect = C.trial, payments = null, card = null;
  function fail(m) { er.textContent = m; go.disabled = false; go.textContent = expect ? "Start free trial" : "Subscribe for " + C.price + "/month"; }
  var s = document.createElement("script");
  s.src = "https://web.squarecdn.com/v1/square.js";
  s.onload = function () {
    try {
      payments = window.Square.payments(C.appId, C.loc);
      payments.card({ style: { input: { backgroundColor: "#151518", color: "#ececef", fontSize: "15px" }, "input::placeholder": { color: "#6b6b74" }, ".input-container": { borderColor: "#323238", borderRadius: "12px" }, ".input-container.is-focus": { borderColor: "#8ec5ff" }, ".message-text": { color: "#9a9aa3" }, ".message-icon": { color: "#9a9aa3" } } })
        .then(function (c) { card = c; return c.attach("#card"); }).then(function () { go.disabled = false; })
        .catch(function (e) { er.textContent = "The card form couldn't load. Refresh the page or try another browser."; });
    } catch (e) { er.textContent = "The card form couldn't load. Refresh the page or try another browser."; }
  };
  s.onerror = function () { er.textContent = "The card form couldn't load. Check your connection and refresh."; };
  document.head.appendChild(s);
  go.onclick = function () {
    er.textContent = "";
    if (!nm.value.trim()) { er.textContent = "Enter the name on your card."; return; }
    if (!ag.checked) { er.textContent = "Please check the box to agree to the billing terms."; return; }
    go.disabled = true; go.textContent = "Working…";
    var token = null, parts = nm.value.trim().split(/\s+/);
    card.tokenize().then(function (r) {
      if (r.status !== "OK") throw new Error((r.errors && r.errors[0] && r.errors[0].message) || "Check your card details.");
      token = r.token;
      if (!payments.verifyBuyer) return null;
      return payments.verifyBuyer(r.token, { intent: "STORE", billingContact: { givenName: parts[0] || "", familyName: parts.slice(1).join(" ") } }).then(function (v) { return v && v.token; }).catch(function () { return null; });
    }).then(function (vt) {
      return fetch("/api/billing/sq/subscribe", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: C.plan, source_id: token, verification_token: vt, name: nm.value.trim(), agree: true, expect_trial: expect }) });
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) {
      if (!x.ok) {
        if (x.j && x.j.code === "trial_used") {
          expect = false; ag.checked = false;
          document.getElementById("h").textContent = "Subscribe to Novion " + C.name;
          document.getElementById("hs").textContent = C.price + " a month. Cancel any time.";
          document.getElementById("sum").innerHTML = "<div><span>Due today</span><b>" + C.price + "</b></div><div><span>Then</span><b>" + C.price + " every month</b></div>";
          document.getElementById("agt").textContent = "I agree that Novion will charge " + C.price + " to this card today and every month after until I cancel. I can cancel any time in Settings → Account → Manage billing.";
        }
        fail((x.j && x.j.error) || "Something went wrong. Your card was not charged.");
        return;
      }
      document.getElementById("pay").innerHTML = "<div class=\"box\"><h1 class=\"ok\">You're on Novion " + C.name + "</h1><p class=\"m\">" + (x.j.trial ? "Your free trial is on. Your first charge of " + C.price + " is on " + x.j.first_charge + ". Cancel before then and you pay nothing." : "Your card was charged " + C.price + ". Your plan renews every month.") + "</p><a class=\"btn\" href=\"/\">Open Novion</a><a class=\"btn g\" href=\"/checkout/manage\">Manage billing</a></div>";
    }).catch(function (e) { fail(e && e.message ? e.message : "Something went wrong. Your card was not charged."); });
  };
}
function managePage(row, active, until) {
  if (!row || !active) return shell("Billing", "<div class=\"box\"><h1>No paid plan</h1><p class=\"m\">" + (row && row.status ? "Your last plan has ended." : "You're on the Free plan.") + "</p><a class=\"btn\" href=\"/checkout?plan=basic\">See plans</a><a class=\"btn g\" href=\"/\">Back to Novion</a></div>");
  const p = SQ_PLANS[row.plan] || SQ_PLANS.basic, price = usd(p.cents);
  let line;
  if (row.cancel_on) line = "Canceled. You keep " + p.name + " until " + fmt(Date.parse(row.cancel_on + "T12:00:00-08:00")) + " and won't be charged again.";
  else if (row.status === "trialing") line = "Free trial. Your first charge of " + price + " is on " + fmt(row.trial_end) + ". Cancel before then and you pay nothing.";
  else if (row.status === "past_due") line = "Your last payment didn't go through. Square will try again. To use a different card, email help@novionai.currentflo.com.";
  else line = price + " a month" + (until ? ". Next charge around " + fmt(until) : "") + ".";
  const others = KEYS.filter(function (k) { return k !== row.plan; }).map(function (k) { return "<button class=\"btn g\" data-swap=\"" + k + "\">Switch to " + SQ_PLANS[k].name + " (" + usd(SQ_PLANS[k].cents) + "/mo)</button>"; }).join("");
  return shell("Billing", "<div class=\"box\"><h1>Novion " + p.name + "</h1><p class=\"m\">" + esc(line) + "</p>" +
    (row.cancel_on ? "" : others + "<button class=\"btn g\" id=\"cx\" style=\"color:#fca5a5\">Cancel plan</button>") +
    "<div class=\"e\" id=\"er\"></div><a class=\"btn\" href=\"/\" style=\"margin-top:6px\">Back to Novion</a></div>" +
    "<script>(" + manageMain.toString() + ")(" + JSON.stringify({ trial: row.status === "trialing", end: row.trial_end ? fmt(row.trial_end) : "" }) + ");</script>");
}
function manageMain(C) {
  var er = document.getElementById("er");
  function post(u, b) { return fetch(u, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(b || {}) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong."); return j; }); }); }
  var cx = document.getElementById("cx");
  if (cx) cx.onclick = function () {
    if (!confirm(C.trial ? "Cancel your free trial? You keep access until " + C.end + " and won't be charged." : "Cancel your plan? You keep access until the end of the month you paid for.")) return;
    cx.disabled = true; post("/api/billing/sq/cancel").then(function () { location.reload(); }).catch(function (e) { cx.disabled = false; er.textContent = e.message; });
  };
  Array.prototype.forEach.call(document.querySelectorAll("[data-swap]"), function (b) {
    b.onclick = function () {
      if (!confirm("Switch plans? The new plan and price start at your next billing date.")) return;
      b.disabled = true; post("/api/billing/sq/swap", { plan: b.getAttribute("data-swap") }).then(function (j) { alert("Done. Your plan changes on " + (j.effective || "your next billing date") + "."); location.reload(); }).catch(function (e) { b.disabled = false; er.textContent = e.message; });
    };
  });
}

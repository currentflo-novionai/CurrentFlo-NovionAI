// Billing: monthly subscriptions through Stripe Checkout, the Stripe customer portal, and a signed webhook.
// Card details only ever go to Stripe. The owner pastes the Stripe secret key once in Settings → Account.
import { json, err, body, now, seal, unseal } from "./util.js";
import { all, one, run } from "./db.js";
import { squareRoutes } from "./square.js";

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS billing_config (k TEXT PRIMARY KEY, v TEXT)");
  await run(env, "CREATE TABLE IF NOT EXISTS billing_events (id TEXT PRIMARY KEY, type TEXT, created INTEGER)");
  ready = true;
}
const isOwner = (env, user) => !!user && user.id === (env.OWNER_ID || "");
async function cfg(env) { await tables(env); const rows = await all(env, "SELECT k, v FROM billing_config"); const c = {}; rows.forEach((r) => { c[r.k] = r.v; }); return c; }
async function setCfg(env, k, v) { await run(env, "INSERT INTO billing_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v)); }
async function secretKey(env) { const c = await cfg(env); return c.sk ? unseal(env, c.sk) : null; }

function formBody(obj, prefix, out) {
  out = out || new URLSearchParams();
  for (const [k, v] of Object.entries(obj || {})) {
    if (v == null) continue;
    const key = prefix ? prefix + "[" + k + "]" : k;
    if (Array.isArray(v)) v.forEach((x, i) => (x && typeof x === "object") ? formBody(x, key + "[" + i + "]", out) : out.append(key + "[]", String(x)));
    else if (typeof v === "object") formBody(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}
async function stripe(sk, method, path, params) {
  const r = await fetch("https://api.stripe.com/v1" + path + (method === "GET" && params ? "?" + formBody(params).toString() : ""), { method, headers: { authorization: "Bearer " + sk, "content-type": "application/x-www-form-urlencoded", "stripe-version": "2024-06-20" }, body: method === "GET" ? undefined : formBody(params).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Stripe: " + ((j.error && j.error.message) || ("HTTP " + r.status)));
  return j;
}
const PLAN_ORDER = ["basic", "pro", "premium"];
const DEFAULT_PLANS = { basic: { name: "Basic", cents: 999 }, pro: { name: "Pro", cents: 2999 }, premium: { name: "Premium", cents: 12999 } };
async function plansCfg(env) {
  const c = await cfg(env);
  let p = {}; try { p = JSON.parse(c.plans || "{}"); } catch (e) {}
  const out = {};
  for (const k of PLAN_ORDER) out[k] = Object.assign({}, DEFAULT_PLANS[k], p[k] || {});
  return { plans: out, products: (() => { try { return JSON.parse(c.products || "{}"); } catch (e) { return {}; } })(), c };
}
async function ensureProducts(env, sk) {
  const { plans, products } = await plansCfg(env);
  let changed = false;
  for (const k of PLAN_ORDER) {
    if (products[k]) continue;
    products[k] = (await stripe(sk, "POST", "/products", { name: "Novion " + plans[k].name, metadata: { plan: k } })).id;
    changed = true;
  }
  if (changed) await setCfg(env, "products", JSON.stringify(products));
  return products;
}
const isPaid = (u) => u && PLAN_ORDER.includes(u.plan) && /active|trialing|past_due/.test(u.plan_status || "");

export async function billingRoutes(env, req, path, user) {
  await tables(env);
  if (path.startsWith("/api/billing/sq/")) return squareRoutes(env, req, path, user);
  const origin = new URL(req.url).origin;
  if (path === "/api/billing" && req.method === "GET") {
    const { plans, c } = await plansCfg(env);
    const u = await one(env, "SELECT plan, plan_status, plan_until, stripe_customer FROM users WHERE id = ?", user.id);
    const cur = isPaid(u) ? u.plan : "free";
    return json({ configured: !!c.sk || c.square === "live", mode: isOwner(env, user) ? (c.mode || null) : undefined, is_owner: isOwner(env, user), plans: PLAN_ORDER.map((k) => ({ key: k, name: plans[k].name, price: plans[k].cents / 100 })), plan: cur, plan_name: cur === "free" ? "Free" : plans[cur].name, status: u && u.plan_status, until: u && u.plan_until, has_customer: !!(u && u.stripe_customer) });
  }
  const b = await body(req);
  if (path === "/api/billing/admin" && req.method === "POST") {
    if (!isOwner(env, user)) return err("Only the owner can set up billing.", 403);
    const { plans, c } = await plansCfg(env);
    if (b.prices && typeof b.prices === "object") {
      for (const k of PLAN_ORDER) if (b.prices[k] != null && b.prices[k] !== "") { const cents = Math.round(Number(String(b.prices[k]).replace(/[$,]/g, "")) * 100); if (!(cents >= 100 && cents <= 10000000)) return err("Prices must be between $1 and $100,000.", 400); plans[k].cents = cents; }
      await setCfg(env, "plans", JSON.stringify(plans));
    }
    if (b.secret_key) {
      const sk = String(b.secret_key).trim();
      if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/.test(sk)) return err("That doesn't look like a Stripe secret key (sk_test_… or sk_live_…).", 400);
      let acct; try { acct = await stripe(sk, "GET", "/account"); } catch (e) { return err("Stripe rejected that key: " + e.message, 400); }
      if (c.webhook_id && c.sk) { try { await stripe(await unseal(env, c.sk), "DELETE", "/webhook_endpoints/" + c.webhook_id); } catch (e) {} }
      const wh = await stripe(sk, "POST", "/webhook_endpoints", { url: origin + "/api/stripe/webhook", description: "Novion billing", enabled_events: ["checkout.session.completed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed"] });
      let portal = null;
      try { portal = (await stripe(sk, "POST", "/billing_portal/configurations", { business_profile: { headline: "Manage your Novion subscription" }, features: { customer_update: { enabled: true, allowed_updates: ["email", "address"] }, invoice_history: { enabled: true }, payment_method_update: { enabled: true }, subscription_cancel: { enabled: true, mode: "at_period_end" } } })).id; } catch (e) {}
      if ((c.mode || "") !== (/_live_/.test(sk) ? "live" : "test")) await setCfg(env, "products", "{}"); // test and live have separate products
      await setCfg(env, "sk", await seal(env, sk));
      await setCfg(env, "whsec", await seal(env, wh.secret));
      await setCfg(env, "webhook_id", wh.id);
      await setCfg(env, "mode", /_live_/.test(sk) ? "live" : "test");
      if (portal) await setCfg(env, "portal", portal);
      await ensureProducts(env, sk);
      return json({ ok: true, mode: /_live_/.test(sk) ? "live" : "test", account: (acct.settings && acct.settings.dashboard && acct.settings.dashboard.display_name) || acct.email || acct.id, charges_enabled: acct.charges_enabled });
    }
    return json({ ok: true });
  }
  const want = String(b.plan || "");
  if ((path === "/api/billing/checkout" || path === "/api/billing/change") && req.method === "POST") {
    if (!PLAN_ORDER.includes(want)) return err("Pick a plan.", 400);
    if (user.guest) return err("Create an account (sign up) before choosing a plan.", 400);
    if ((await cfg(env)).square === "live") {
      const cu = await one(env, "SELECT plan, plan_status FROM users WHERE id = ?", user.id);
      return json({ url: isPaid(cu) ? "/checkout/manage" : "/checkout?plan=" + want });
    }
    const sk = await secretKey(env); if (!sk) return err("Billing isn't set up yet.", 400);
    const { plans } = await plansCfg(env);
    const products = await ensureProducts(env, sk);
    const priceData = { currency: "usd", unit_amount: plans[want].cents, recurring: { interval: "month" }, product: products[want] };
    const u = await one(env, "SELECT email, name, plan, plan_status, stripe_customer, stripe_sub FROM users WHERE id = ?", user.id);
    if (isPaid(u) && u.stripe_sub) {
      if (u.plan === want) return err("You're already on " + plans[want].name + ".", 400);
      const sub = await stripe(sk, "GET", "/subscriptions/" + u.stripe_sub);
      const item = sub.items && sub.items.data && sub.items.data[0];
      if (!item) return err("Couldn't read your subscription. Use Manage billing.", 400);
      const updated = await stripe(sk, "POST", "/subscriptions/" + u.stripe_sub, { items: [{ id: item.id, price_data: priceData }], proration_behavior: "create_prorations", metadata: { user_id: user.id, plan: want }, cancel_at_period_end: "false" });
      await applySub(env, updated);
      return json({ ok: true, changed: true, plan: want });
    }
    let cust = u.stripe_customer;
    if (!cust) { cust = (await stripe(sk, "POST", "/customers", { email: u.email || undefined, name: u.name || undefined, metadata: { user_id: user.id } })).id; await run(env, "UPDATE users SET stripe_customer = ? WHERE id = ?", cust, user.id); }
    const s = await stripe(sk, "POST", "/checkout/sessions", { mode: "subscription", customer: cust, client_reference_id: user.id, metadata: { user_id: user.id, plan: want }, subscription_data: { metadata: { user_id: user.id, plan: want } }, allow_promotion_codes: "true",
      line_items: [{ quantity: 1, price_data: priceData }], success_url: origin + "/?billing=success", cancel_url: origin + "/?billing=cancel" });
    return json({ url: s.url });
  }
  if (path === "/api/billing/portal" && req.method === "POST") {
    if ((await cfg(env)).square === "live") return json({ url: "/checkout/manage" });
    const sk = await secretKey(env); if (!sk) return err("Billing isn't set up yet.", 400);
    const u = await one(env, "SELECT stripe_customer FROM users WHERE id = ?", user.id);
    if (!u || !u.stripe_customer) return err("No subscription yet.", 400);
    const { c } = await plansCfg(env);
    const s = await stripe(sk, "POST", "/billing_portal/sessions", { customer: u.stripe_customer, return_url: origin + "/", configuration: c.portal || undefined });
    return json({ url: s.url });
  }
  return err("Not found", 404);
}

async function verifySig(payload, header, secret) {
  const parts = String(header || "").split(",").map((p) => p.trim().split("="));
  const t = (parts.find((p) => p[0] === "t") || [])[1];
  const sigs = parts.filter((p) => p[0] === "v1").map((p) => p.slice(1).join("="));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(t + "." + payload)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === mac.length && [...s].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0);
}
async function applySub(env, sub) {
  const uid = (sub.metadata && sub.metadata.user_id) || ((await one(env, "SELECT id FROM users WHERE stripe_customer = ?", sub.customer)) || {}).id;
  if (!uid) return;
  const active = /active|trialing|past_due/.test(sub.status);
  let plan = sub.metadata && PLAN_ORDER.includes(sub.metadata.plan) ? sub.metadata.plan : null;
  if (!plan) {
    const { plans, products } = await plansCfg(env);
    const it = sub.items && sub.items.data && sub.items.data[0];
    const prod = it && it.price && it.price.product, amt = it && it.price && it.price.unit_amount;
    plan = PLAN_ORDER.find((k) => products[k] === prod) || PLAN_ORDER.find((k) => plans[k].cents === amt) || "pro";
  }
  await run(env, "UPDATE users SET plan = ?, plan_status = ?, plan_until = ?, plan_interval = 'month', stripe_sub = ?, stripe_customer = COALESCE(stripe_customer, ?) WHERE id = ?", active ? plan : "free", sub.status, (sub.current_period_end || 0) * 1000, sub.id, sub.customer, uid);
}
export async function stripeWebhook(env, req) {
  await tables(env);
  const c = await cfg(env);
  if (!c.whsec || !c.sk) return new Response("not configured", { status: 400 });
  const payload = await req.text();
  if (!(await verifySig(payload, req.headers.get("stripe-signature"), await unseal(env, c.whsec)))) return new Response("bad signature", { status: 400 });
  const ev = JSON.parse(payload);
  const seen = await one(env, "SELECT id FROM billing_events WHERE id = ?", ev.id);
  if (seen) return new Response("ok");
  await run(env, "INSERT INTO billing_events (id, type, created) VALUES (?, ?, ?)", ev.id, ev.type, now());
  const o = ev.data && ev.data.object || {};
  const sk = await unseal(env, c.sk);
  try {
    if (ev.type === "checkout.session.completed" && o.mode === "subscription" && o.subscription) {
      if (o.client_reference_id) await run(env, "UPDATE users SET stripe_customer = ? WHERE id = ?", o.customer, o.client_reference_id);
      await applySub(env, await stripe(sk, "GET", "/subscriptions/" + o.subscription));
    } else if (/^customer\.subscription\./.test(ev.type)) {
      await applySub(env, o);
    } else if ((ev.type === "invoice.paid" || ev.type === "invoice.payment_failed") && o.subscription) {
      await applySub(env, await stripe(sk, "GET", "/subscriptions/" + o.subscription));
    }
  } catch (e) { await run(env, "DELETE FROM billing_events WHERE id = ?", ev.id); return new Response("retry: " + e.message, { status: 500 }); }
  return new Response("ok");
}

// Plans and limits. Customers bring their own model keys; plans set daily message quotas and unlock features.
// Free · Basic $9.99 (30 days free, card required) · Pro $29.99 (5x Basic) · Premium $129.99 (10x Basic weekly, no 5-hour limit). tok5 = tokens per 5-hour window, tokw = tokens per week.
// Token limits apply once paid plans are open; before that the daily message counts (msgs) apply. Tokens on a user's own model key never count.
// null = unlimited. Instant answers (zero AI calls) never count toward the quota.
// House rule: no template literals.
import { isUnverified } from "./verify.js";
import { json, err, parse } from "./util.js";
import { one, run } from "./db.js";

export const PLAN_ORDER = ["free", "basic", "pro", "premium"];
export const PLAN_LIMITS = {
  free: { name: "Free", price: 0, msgs: 20, tok5: 100000, tokw: 500000, automations: 1, tools: 2, pipelines: 1, phone: false, apple: false, quort: false, herkim: false, research: false, background: false, wallet: false },
  basic: { name: "Basic", price: 9.99, msgs: 500, tok5: 1000000, tokw: 5000000, automations: 50, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: false },
  pro: { name: "Pro", price: 29.99, msgs: 2000, tok5: 5000000, tokw: 25000000, automations: null, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: true },
  premium: { name: "Premium", price: 129.99, msgs: 2000, tok5: null, tokw: 50000000, automations: null, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: true },
  owner: { name: "Owner", price: 0, msgs: null, tok5: null, tokw: null, automations: null, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: true }
};
export const FEATURE_NAMES = { phone: "Phone Link", apple: "Apple Calendar", quort: "Quort big projects", herkim: "Herkim scraping", research: "Deep research", background: "Background tasks", wallet: "Wallet purchases", automations: "automations", tools: "custom tools", pipelines: "Pipelines" };

// Early access: until payments open (billing_config square = live, or a LIVE Stripe key), signed-up free accounts get the top plan.
// Guests keep the normal free limits. This flips by itself: paymentsOpen() re-checks billing_config every minute.
export let FREE_FULL_ACCESS = true;
let PAY = { open: false, at: 0 };
export async function paymentsOpen(env) {
  if (Date.now() - PAY.at < 60000) return PAY.open;
  let open = PAY.open;
  try {
    const sk = await one(env, "SELECT 1 AS x FROM billing_config WHERE k = 'sk'");
    const md = await one(env, "SELECT v FROM billing_config WHERE k = 'mode'");
    const sq = await one(env, "SELECT 1 AS x FROM billing_config WHERE k = 'square' AND v = 'live'");
    open = !!sq || (!!sk && !!md && md.v === "live");
  } catch (e) {}
  PAY = { open: open, at: Date.now() };
  FREE_FULL_ACCESS = !open;
  return open;
}
export async function publicBilling(env) {
  const open = await paymentsOpen(env);
  return new Response(JSON.stringify({ open: open }), { headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } });
}
export function limitsFor(plan, user) {
  if (FREE_FULL_ACCESS && plan === "free" && user && !user.guest) return Object.assign({}, PLAN_LIMITS.premium, { name: PLAN_LIMITS.free.name, price: 0 });
  return PLAN_LIMITS[plan];
}

let ready = false;
async function table(env) { if (ready) return; await run(env, "CREATE TABLE IF NOT EXISTS plan_msgs (user_id TEXT, day TEXT, msgs INTEGER DEFAULT 0, PRIMARY KEY (user_id, day))"); ready = true; }
function dayIn(tz) { try { return new Date().toLocaleDateString("en-CA", { timeZone: tz || "America/Los_Angeles" }); } catch (e) { return new Date().toISOString().slice(0, 10); } }

export async function planOf(env, user) {
  await paymentsOpen(env);
  if (!user) return "free";
  if (env.OWNER_ID && user.id === env.OWNER_ID) return "owner";
  const u = await one(env, "SELECT plan, plan_status FROM users WHERE id = ?", user.id).catch(() => null);
  if (u && PLAN_LIMITS[u.plan] && u.plan !== "owner" && /active|trialing|past_due/.test(u.plan_status || "")) return u.plan;
  return "free";
}
// The cheapest plan that includes a feature.
export function planFor(feature, amount) {
  for (const k of PLAN_ORDER) { const v = PLAN_LIMITS[k][feature]; if (v === true || v === null || (typeof v === "number" && amount != null && v >= amount)) return k; }
  return "ultra";
}
async function tzOf(env, userId) { const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId).catch(() => null); return (parse(r && r.data, {}).tz) || env.DEFAULT_TZ || "America/Los_Angeles"; }

// ---- token limits: a 5-hour window that starts with the first message, and a 7-day window
const H5 = 5 * 3600000, D7 = 7 * 86400000;
let tokReady = false;
async function tokTable(env) { if (tokReady) return; await run(env, "CREATE TABLE IF NOT EXISTS token_use (user_id TEXT PRIMARY KEY, s_start INTEGER, s_tokens INTEGER DEFAULT 0, w_start INTEGER, w_tokens INTEGER DEFAULT 0)"); tokReady = true; }
export async function tokenUse(env, userId) {
  await tokTable(env);
  const t = Date.now(), r = await one(env, "SELECT * FROM token_use WHERE user_id = ?", userId).catch(() => null);
  const s = r && t - r.s_start < H5 ? r : null, w = r && t - r.w_start < D7 ? r : null;
  return { five: s ? s.s_tokens : 0, five_resets: s ? s.s_start + H5 : null, week: w ? w.w_tokens : 0, week_resets: w ? w.w_start + D7 : null };
}
function tokenLimitHit(u, lim, slack) {
  const k = slack || 1;
  if (lim.tokw != null && u.week >= lim.tokw * k) return "week";
  if (lim.tok5 != null && u.five >= lim.tok5 * k) return "five";
  return null;
}
function included(target) { const t = (target && target.inner) || target; return !!(t && t.uid && !t.own); }
// Adds one model call to the user's windows. Never throws.
export async function meterTokens(env, target, opts, r) {
  try {
    if (!included(target) || !r) return;
    let n = ((r.usage && r.usage.in) || 0) + ((r.usage && r.usage.out) || 0);
    if (!n) {
      let chars = String(r.text || "").length;
      for (const m of (opts && opts.messages) || []) { if (typeof m.content === "string") chars += m.content.length; else if (Array.isArray(m.content)) for (const p of m.content) if (p && typeof p.text === "string") chars += p.text.length; }
      n = Math.ceil(chars / 4);
    }
    if (!n) return;
    await tokTable(env);
    const t = Date.now(), uid = (target.inner || target).uid;
    await run(env, "INSERT INTO token_use (user_id, s_start, s_tokens, w_start, w_tokens) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET s_tokens = CASE WHEN excluded.s_start - s_start >= " + H5 + " THEN excluded.s_tokens ELSE s_tokens + excluded.s_tokens END, s_start = CASE WHEN excluded.s_start - s_start >= " + H5 + " THEN excluded.s_start ELSE s_start END, w_tokens = CASE WHEN excluded.w_start - w_start >= " + D7 + " THEN excluded.w_tokens ELSE w_tokens + excluded.w_tokens END, w_start = CASE WHEN excluded.w_start - w_start >= " + D7 + " THEN excluded.w_start ELSE w_start END", uid, t, n, t, n);
  } catch (e) {}
}
// Stops long jobs that run well past the plan. A reply already in progress gets 10% of room to finish.
export async function guardTokens(env, target) {
  if (!included(target)) return;
  let hit = null;
  try {
    if (!(await paymentsOpen(env))) return;
    const id = (target.inner || target).uid, lim = PLAN_LIMITS[await planOf(env, { id: id })];
    if (lim.tokw == null) return;
    hit = tokenLimitHit(await tokenUse(env, id), lim, 1.1);
  } catch (e) { return; }
  if (hit) throw new Error("You've reached your plan's " + (hit === "week" ? "weekly" : "5-hour") + " token limit. See Settings → Account for when it resets, or use a model on your own key.");
}

export async function entitlements(env, user) {
  await table(env);
  // v12: the independent reads run together.
  const [plan, tz, keys] = await Promise.all([planOf(env, user), tzOf(env, user.id), one(env, "SELECT COUNT(*) n FROM providers WHERE user_id = ? AND secret IS NOT NULL", user.id).catch(() => null)]);
  const unverified = !user.guest && plan === "free" && FREE_FULL_ACCESS ? await isUnverified(env, user.id).catch(() => false) : false;
  const limits = unverified ? Object.assign({}, PLAN_LIMITS.free) : limitsFor(plan, user);
  const day = dayIn(tz);
  const u = await one(env, "SELECT msgs FROM plan_msgs WHERE user_id = ? AND day = ?", user.id, day).catch(() => null);
  const used = u ? u.msgs : 0;
  const tokens = await tokenUse(env, user.id).catch(() => ({ five: 0, week: 0, five_resets: null, week_resets: null }));
  return { plan: plan, name: limits.name, limits: limits, tokens: tokens, tokens_on: PAY.open, tz: tz, used_today: used, left_today: limits.msgs == null ? null : Math.max(0, limits.msgs - used), has_keys: !!(keys && keys.n), guest: !!user.guest, unverified: unverified, day12: day };
}

// Called for every message that is about to use AI. Counts it, or says the day's quota is used up.
export async function checkMessage(env, user) {
  const ent = await entitlements(env, user);
  if (PAY.open) {
    const hit = ent.limits.tokw == null ? null : tokenLimitHit(ent.tokens, ent.limits);
    if (hit) return { ok: false, ent: ent, plan: ent.plan, reason: "tokens", hit: hit, limit: hit === "week" ? ent.limits.tokw : ent.limits.tok5, resets: hit === "week" ? ent.tokens.week_resets : ent.tokens.five_resets, need: PLAN_ORDER[PLAN_ORDER.indexOf(ent.plan) + 1] || null };
    await run(env, "INSERT INTO plan_msgs (user_id, day, msgs) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET msgs = msgs + 1", user.id, ent.day12);
    return { ok: true, ent: ent };
  }
  if (ent.limits.msgs != null && ent.used_today >= ent.limits.msgs) {
    const next = FREE_FULL_ACCESS && ent.plan === "free" && !user.guest ? null : PLAN_ORDER[PLAN_ORDER.indexOf(ent.plan) + 1];
    if (ent.unverified) return { ok: false, ent: ent, plan: ent.plan, limit: ent.limits.msgs, need: null, unverified: true };
    return { ok: false, ent: ent, plan: ent.plan, limit: ent.limits.msgs, need: next || null };
  }
  const day = ent.day12 || dayIn(await tzOf(env, user.id));
  await run(env, "INSERT INTO plan_msgs (user_id, day, msgs) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET msgs = msgs + 1", user.id, day);
  ent.used_today++;
  return { ok: true, ent: ent };
}
// Regenerating a reply isn't a new message, but it does use tokens.
export async function checkRegenerate(env, user) {
  if (!(await paymentsOpen(env))) return null;
  const ent = await entitlements(env, user), hit = ent.limits.tokw == null ? null : tokenLimitHit(ent.tokens, ent.limits);
  if (!hit) return null;
  return { ok: false, ent: ent, plan: ent.plan, reason: "tokens", hit: hit, limit: hit === "week" ? ent.limits.tokw : ent.limits.tok5, resets: hit === "week" ? ent.tokens.week_resets : ent.tokens.five_resets, need: PLAN_ORDER[PLAN_ORDER.indexOf(ent.plan) + 1] || null };
}
export function resetText(g) {
  if (!g || !g.resets) return "soon";
  try { return new Date(g.resets).toLocaleString("en-US", { timeZone: (g.ent && g.ent.tz) || "America/Los_Angeles", weekday: "short", hour: "numeric", minute: "2-digit" }); } catch (e) { return "soon"; }
}
export function quotaText(g) {
  if (g && g.reason === "tokens") return "You've used the **" + Number(g.limit).toLocaleString("en-US") + " tokens** your " + PLAN_LIMITS[g.plan].name + " plan includes " + (g.hit === "week" ? "each week" : "every 5 hours") + ". It resets **" + resetText(g) + "**." + (g.need ? " **" + PLAN_LIMITS[g.need].name + "** includes more." : "") + "\n\nInstant answers (math, conversions, time, weather, stock and crypto prices) still work, and so do models on your own key.";
  if (g && g.unverified) return "You've used today's **" + g.limit + " free messages**. Confirm your email to unlock full access: check your inbox for the link from Novion, or [send a new link](/verify/resend).";
  const L = PLAN_LIMITS;
  let t = "You've used all **" + g.limit + " messages** included in the " + L[g.plan].name + " plan today.";
  if (g.need) t += " **" + L[g.need].name + "**" + (PAY.open ? " includes " : " (coming soon) will include ") + L[g.need].msgs.toLocaleString() + " a day";
  t += (g.need ? ", or your" : " Your") + " messages reset at midnight.\n\nInstant answers (math, conversions, time, weather, stock and crypto prices) are free and still work.";
  return t;
}

// For routes: a 402 Response when the plan doesn't include a feature, otherwise null.
export async function requireFeature(env, user, feature) {
  const plan = await planOf(env, user);
  if (limitsFor(plan, user)[feature]) return null;
  const need = planFor(feature);
  return json({ error: FEATURE_NAMES[feature] + " is included in " + PLAN_LIMITS[need].name + " and up." + (PAY.open ? " Upgrade in Settings → Account → Plans." : " Paid plans are coming soon."), upgrade: need, feature: feature }, 402);
}
// For counted things (automations, tools, pipelines): an error message when adding one more goes over the plan.
export async function countLimit(env, user, kind, current) {
  const plan = await planOf(env, user), lim = limitsFor(plan, user)[kind];
  if (lim == null || current < lim) return null;
  const need = planFor(kind, current + 1);
  return "Your " + PLAN_LIMITS[plan].name + " plan includes " + lim + " " + FEATURE_NAMES[kind] + ". Upgrade to " + PLAN_LIMITS[need].name + " for more." + (PAY.open ? " Upgrade in Settings → Account → Plans." : " Paid plans are coming soon.");
}
export async function planRoutes(env, req, path, user) {
  if (path === "/api/plan" && req.method === "GET") return json(Object.assign(await entitlements(env, user), { plans: PLAN_ORDER.map((k) => Object.assign({ key: k }, PLAN_LIMITS[k])), features: FEATURE_NAMES, payments_open: PAY.open }));
  return err("Not found", 404);
}

// A message whose AI call failed before doing anything doesn't count.
export async function refundMessage(env, user) {
  const day = dayIn(await tzOf(env, user.id));
  await run(env, "UPDATE plan_msgs SET msgs = MAX(0, msgs - 1) WHERE user_id = ? AND day = ?", user.id, day).catch(() => null);
}

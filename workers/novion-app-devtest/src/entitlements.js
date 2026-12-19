// Plans and limits. Customers bring their own model keys; plans set daily message quotas and unlock features.
// Free 20 msgs/day · Basic $19.99 150/day + Phone & Apple · Pro $49.99 500/day + Quort, Herkim, Research, background tasks
// · Premium Plus $129.99 2,000/day + Wallet purchases, everything unlimited · the owner has no limits.
// null = unlimited. Instant answers (zero AI calls) never count toward the quota.
// House rule: no template literals.
import { json, err, parse } from "./util.js";
import { one, run } from "./db.js";

export const PLAN_ORDER = ["free", "basic", "pro", "premium_plus"];
export const PLAN_LIMITS = {
  free: { name: "Free", price: 0, msgs: 20, automations: 1, tools: 2, pipelines: 1, phone: false, apple: false, quort: false, herkim: false, research: false, background: false, wallet: false },
  basic: { name: "Basic", price: 19.99, msgs: 150, automations: 10, tools: 10, pipelines: 3, phone: true, apple: true, quort: false, herkim: false, research: false, background: false, wallet: false },
  pro: { name: "Pro", price: 49.99, msgs: 500, automations: 50, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: false },
  premium_plus: { name: "Premium Plus", price: 129.99, msgs: 2000, automations: null, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: true },
  owner: { name: "Owner", price: 0, msgs: null, automations: null, tools: null, pipelines: null, phone: true, apple: true, quort: true, herkim: true, research: true, background: true, wallet: true }
};
export const FEATURE_NAMES = { phone: "Phone Link", apple: "Apple Calendar", quort: "Quort big projects", herkim: "Herkim scraping", research: "Deep research", background: "Background tasks", wallet: "Wallet purchases", automations: "automations", tools: "custom tools", pipelines: "Pipelines" };

let ready = false;
async function table(env) { if (ready) return; await run(env, "CREATE TABLE IF NOT EXISTS plan_msgs (user_id TEXT, day TEXT, msgs INTEGER DEFAULT 0, PRIMARY KEY (user_id, day))"); ready = true; }
function dayIn(tz) { try { return new Date().toLocaleDateString("en-CA", { timeZone: tz || "America/Los_Angeles" }); } catch (e) { return new Date().toISOString().slice(0, 10); } }

export async function planOf(env, user) {
  if (!user) return "free";
  if (env.OWNER_ID && user.id === env.OWNER_ID) return "owner";
  const u = await one(env, "SELECT plan, plan_status FROM users WHERE id = ?", user.id).catch(() => null);
  if (u && PLAN_LIMITS[u.plan] && u.plan !== "owner" && /active|trialing|past_due/.test(u.plan_status || "")) return u.plan;
  return "free";
}
// The cheapest plan that includes a feature.
export function planFor(feature, amount) {
  for (const k of PLAN_ORDER) { const v = PLAN_LIMITS[k][feature]; if (v === true || v === null || (typeof v === "number" && amount != null && v >= amount)) return k; }
  return "premium_plus";
}
async function tzOf(env, userId) { const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId).catch(() => null); return (parse(r && r.data, {}).tz) || env.DEFAULT_TZ || "America/Los_Angeles"; }

export async function entitlements(env, user) {
  await table(env);
  // v12: the independent reads run together.
  const [plan, tz, keys] = await Promise.all([planOf(env, user), tzOf(env, user.id), one(env, "SELECT COUNT(*) n FROM providers WHERE user_id = ? AND secret IS NOT NULL", user.id).catch(() => null)]);
  const limits = PLAN_LIMITS[plan];
  const day = dayIn(tz);
  const u = await one(env, "SELECT msgs FROM plan_msgs WHERE user_id = ? AND day = ?", user.id, day).catch(() => null);
  const used = u ? u.msgs : 0;
  return { plan: plan, name: limits.name, limits: limits, used_today: used, left_today: limits.msgs == null ? null : Math.max(0, limits.msgs - used), has_keys: !!(keys && keys.n), guest: !!user.guest, day12: day };
}

// Called for every message that is about to use AI. Counts it, or says the day's quota is used up.
export async function checkMessage(env, user) {
  const ent = await entitlements(env, user);
  if (ent.limits.msgs != null && ent.used_today >= ent.limits.msgs) {
    const next = PLAN_ORDER[PLAN_ORDER.indexOf(ent.plan) + 1];
    return { ok: false, ent: ent, plan: ent.plan, limit: ent.limits.msgs, need: next || null };
  }
  const day = ent.day12 || dayIn(await tzOf(env, user.id));
  await run(env, "INSERT INTO plan_msgs (user_id, day, msgs) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET msgs = msgs + 1", user.id, day);
  ent.used_today++;
  return { ok: true, ent: ent };
}
export function quotaText(g) {
  const L = PLAN_LIMITS;
  let t = "You've used all **" + g.limit + " messages** included in the " + L[g.plan].name + " plan today.";
  if (g.need) t += " Upgrade to **" + L[g.need].name + "** ($" + L[g.need].price + "/month) for " + L[g.need].msgs.toLocaleString() + " a day";
  t += (g.need ? ", or your" : " Your") + " messages reset at midnight.\n\nInstant answers (math, conversions, time, weather, stock and crypto prices) are free and still work.";
  return t;
}

// For routes: a 402 Response when the plan doesn't include a feature, otherwise null.
export async function requireFeature(env, user, feature) {
  const plan = await planOf(env, user);
  if (PLAN_LIMITS[plan][feature]) return null;
  const need = planFor(feature);
  return json({ error: FEATURE_NAMES[feature] + " is included in " + PLAN_LIMITS[need].name + " and up. Upgrade in Settings → Account.", upgrade: need, feature: feature }, 402);
}
// For counted things (automations, tools, pipelines): an error message when adding one more goes over the plan.
export async function countLimit(env, user, kind, current) {
  const plan = await planOf(env, user), lim = PLAN_LIMITS[plan][kind];
  if (lim == null || current < lim) return null;
  const need = planFor(kind, current + 1);
  return "Your " + PLAN_LIMITS[plan].name + " plan includes " + lim + " " + FEATURE_NAMES[kind] + ". Upgrade to " + PLAN_LIMITS[need].name + " in Settings → Account for more.";
}
export async function planRoutes(env, req, path, user) {
  if (path === "/api/plan" && req.method === "GET") return json(Object.assign(await entitlements(env, user), { plans: PLAN_ORDER.map((k) => Object.assign({ key: k }, PLAN_LIMITS[k])), features: FEATURE_NAMES }));
  return err("Not found", 404);
}

// A message whose AI call failed before doing anything doesn't count.
export async function refundMessage(env, user) {
  const day = dayIn(await tzOf(env, user.id));
  await run(env, "UPDATE plan_msgs SET msgs = MAX(0, msgs - 1) WHERE user_id = ? AND day = ?", user.id, day).catch(() => null);
}

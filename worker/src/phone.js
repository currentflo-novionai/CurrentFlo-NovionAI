import { requireFeature } from "./entitlements.js";
// Phone Link: the user's phone (Apple Shortcuts personal automations on iPhone; MacroDroid/Tasker on Android)
// sends events like "arrived at Work" or "alarm stopped" to a private webhook. Novion keeps them, learns the
// user's routines from them (no AI calls), and queues actions for the phone to run: notifications, reminders,
// running one of the user's Shortcuts, opening a link, or a text draft the user confirms on the phone.
// Apple doesn't let any outside app read texts, calls or other apps' data; this only sees what the user sends.
// House rule: no template literals.
import { json, err, body, uid, now, parse, clip } from "./util.js";
import { all, one, run } from "./db.js";

let ready = false;
async function phoneTables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS phone_link (user_id TEXT PRIMARY KEY, token TEXT UNIQUE, enabled INTEGER DEFAULT 1, created INTEGER, last_seen INTEGER, device TEXT)");
  await run(env, "CREATE TABLE IF NOT EXISTS phone_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, kind TEXT, label TEXT, data TEXT, at INTEGER)");
  await run(env, "CREATE INDEX IF NOT EXISTS phone_events_user ON phone_events(user_id, at)");
  await run(env, "CREATE TABLE IF NOT EXISTS phone_actions (id TEXT PRIMARY KEY, user_id TEXT, action TEXT, status TEXT, created INTEGER, delivered INTEGER, source TEXT)");
  await run(env, "CREATE TABLE IF NOT EXISTS phone_habits (user_id TEXT PRIMARY KEY, data TEXT, updated INTEGER)");
  ready = true;
}
function newToken() { const b = new Uint8Array(24); crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""); }
async function userTz(env, userId) {
  const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId).catch(() => null);
  return (parse(r && r.data, {}).tz) || env.DEFAULT_TZ || "America/Los_Angeles";
}

// ---- event names people send, mapped to plain-English verbs
const KINDS = {
  arrive: ["Arrives at", "Arriving at"], leave: ["Leaves", "Leaving"], wake: ["Wakes up", "Waking up"], alarm: ["Alarm goes off", "Alarm"],
  sleep: ["Goes to sleep", "Going to sleep"], bedtime: ["Goes to bed", "Bedtime"], focus: ["Turns on", "Focus"], focus_off: ["Turns off", "Focus off"],
  drive_start: ["Starts driving", "Driving"], drive_end: ["Stops driving", "Parked"], carplay: ["Connects CarPlay", "CarPlay"],
  app: ["Opens", "Opened"], wifi: ["Joins Wi-Fi", "Wi-Fi"], charge: ["Plugs in to charge", "Charging"], battery: ["Battery low", "Battery"],
  workout: ["Works out", "Workout"], checkin: ["Checks in", "Check-in"], note: ["Notes", "Note"], music: ["Plays music", "Music"], email: ["Email", "Email"]
};
function cleanKind(k) { return String(k || "event").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "event"; }
function labelOf(d) { return clip(String(d.place || d.location || d.name || d.app || d.focus || d.wifi || d.label || d.title || "").replace(/\s+/g, " ").trim(), 60); }
function describe(kind, label) {
  const v = KINDS[kind];
  if (kind === "focus") return "Turns on " + (label || "a") + " Focus";
  if (kind === "focus_off") return "Turns off " + (label || "a") + " Focus";
  if (kind === "wifi") return "Joins " + (label ? label + " " : "") + "Wi-Fi";
  if (v) return v[0] + (label && !/^(wake|sleep|bedtime|drive_start|drive_end|charge|battery|workout|checkin|alarm)$/.test(kind) ? " " + label : label ? " (" + label + ")" : "");
  return kind.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) + (label ? ": " + label : "");
}

// ---- local time helpers
const FMT = new Map(), OFF = new Map();
function offsetMs(ms, tz) {
  const k = tz + "|" + Math.floor(ms / 3600000);
  if (OFF.has(k)) return OFF.get(k);
  if (!FMT.has(tz)) FMT.set(tz, new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }));
  const p = {}; for (const x of FMT.get(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  const off = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute) - Math.floor(ms / 60000) * 60000;
  if (OFF.size > 5000) OFF.clear();
  OFF.set(k, off);
  return off;
}
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function localParts(ms, tz) {
  const d = new Date(ms + offsetMs(ms, tz));
  return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), wd: WD[d.getUTCDay()] };
}
function clock(min) { min = Math.round(min); const h = Math.floor(min / 60) % 24, m = min % 60; return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM"); }
function median(a) { const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }

// ---- habits: routines found in the last 30 days of events (pure math, no model calls)
export async function computeHabits(env, userId) {
  await phoneTables(env);
  const tz = await userTz(env, userId);
  const since = Date.now() - 30 * 86400000;
  const ev = await all(env, "SELECT kind, label, at FROM phone_events WHERE user_id = ? AND at >= ? ORDER BY at DESC LIMIT 3000", userId, since);
  const daysSeen = { weekday: new Set(), weekend: new Set() };
  const groups = new Map();
  for (const e of ev) {
    if (e.kind === "test" || e.kind === "checkin") continue;
    const lp = localParts(e.at, tz), part = /Sat|Sun/.test(lp.wd) ? "weekend" : "weekday";
    daysSeen[part].add(lp.day);
    const key = e.kind + "|" + (e.label || "") + "|" + part;
    if (!groups.has(key)) groups.set(key, { kind: e.kind, label: e.label || "", part, first: new Map(), count: 0 });
    const g = groups.get(key); g.count++;
    if (!g.first.has(lp.day) || g.first.get(lp.day) > lp.min) g.first.set(lp.day, lp.min);
  }
  const habits = [], frequent = [];
  for (const g of groups.values()) {
    const mins = Array.from(g.first.values()), days = mins.length, of = daysSeen[g.part].size;
    if (days >= 3) {
      const m = median(mins), spread = median(mins.map((x) => Math.abs(x - m)));
      if (spread <= 50) habits.push({ kind: g.kind, label: g.label, part: g.part, at: Math.round(m), spread: Math.round(spread), days, of, text: describe(g.kind, g.label) + " around " + clock(m) + " on " + g.part + "s (" + days + " of " + of + " days)" });
    }
    const perDay = g.count / Math.max(1, days);
    if (days >= 3 && perDay >= 4) frequent.push({ kind: g.kind, label: g.label, part: g.part, perDay: Math.round(perDay), text: describe(g.kind, g.label) + " about " + Math.round(perDay) + " times a day on " + g.part + "s" });
  }
  habits.sort((a, b) => (b.days / Math.max(1, b.of)) - (a.days / Math.max(1, a.of)) || a.at - b.at);
  const data = { tz, events: ev.length, days: daysSeen.weekday.size + daysSeen.weekend.size, habits: habits.slice(0, 25), frequent: frequent.slice(0, 10), updated: Date.now() };
  await run(env, "INSERT INTO phone_habits (user_id, data, updated) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated", userId, JSON.stringify(data), Date.now());
  return data;
}
async function habitsFor(env, userId, fresh) {
  const r = await one(env, "SELECT data, updated FROM phone_habits WHERE user_id = ?", userId).catch(() => null);
  const d = r && parse(r.data, null);
  if (d && !fresh && d.events > 0 && Date.now() - r.updated < 30 * 60000) return d;
  return computeHabits(env, userId);
}

// ---- actions the phone runs
const ACTION_TYPES = { notify: 1, reminder: 1, run_shortcut: 1, open_url: 1, text_draft: 1 };
export async function queuePhoneAction(env, userId, a, source) {
  await phoneTables(env);
  const link = await one(env, "SELECT enabled FROM phone_link WHERE user_id = ?", userId);
  if (!link) return { error: "The user hasn't set up Phone Link yet (Settings → Phone). Tell them how instead." };
  if (!link.enabled) return { error: "Phone Link is paused by the user." };
  const type = String(a.type || "notify");
  if (!ACTION_TYPES[type]) return { error: "type must be one of: " + Object.keys(ACTION_TYPES).join(", ") };
  const act = { type: type, title: clip(String(a.title || a.text || ""), 140), text: clip(String(a.text || a.body || ""), 600) };
  if (type === "reminder") { act.due = String(a.due || ""); act.list = clip(String(a.list || ""), 40); }
  if (type === "run_shortcut") { act.shortcut = clip(String(a.shortcut || a.name || ""), 80); act.input = clip(String(a.input || ""), 400); if (!act.shortcut) return { error: "run_shortcut needs the exact name of one of the user's Shortcuts" }; }
  if (type === "open_url") { act.url = String(a.url || ""); if (!/^https?:\/\//.test(act.url) && !/^shortcuts:\/\//.test(act.url)) return { error: "open_url needs an https:// or shortcuts:// URL" }; }
  if (type === "text_draft") { act.to = clip(String(a.to || ""), 80); if (!act.text) return { error: "text_draft needs text" }; }
  const pending = await one(env, "SELECT COUNT(*) n FROM phone_actions WHERE user_id = ? AND status = 'queued'", userId);
  if (pending && pending.n >= 25) return { error: "25 actions are already waiting for the phone; it picks them up the next time a Shortcut checks in." };
  const id = uid("pa");
  act.id = id;
  await run(env, "INSERT INTO phone_actions (id, user_id, action, status, created, source) VALUES (?, ?, ?, 'queued', ?, ?)", id, userId, JSON.stringify(act), now(), source || "agent");
  return { queued: true, id: id, action: act, note: "The phone runs this the next time one of its Shortcuts checks in with Novion (any automation that calls the Phone Link)." };
}

// Agent tool: what Novion knows about the user's day from the phone.
export async function phoneContext(env, userId) {
  await phoneTables(env);
  const link = await one(env, "SELECT enabled, last_seen FROM phone_link WHERE user_id = ?", userId);
  if (!link) return { linked: false, note: "Phone Link isn't set up. The user can turn it on in Settings → Phone (Apple Shortcuts on iPhone, MacroDroid/Tasker on Android)." };
  const h = await habitsFor(env, userId, false);
  const tz = h.tz;
  const todayKey = localParts(Date.now(), tz).day;
  const recent = await all(env, "SELECT kind, label, data, at FROM phone_events WHERE user_id = ? AND at >= ? ORDER BY at DESC LIMIT 60", userId, Date.now() - 36 * 3600000);
  const today = recent.filter((e) => localParts(e.at, tz).day === todayKey).reverse().map((e) => clock(localParts(e.at, tz).min) + " " + describe(e.kind, e.label));
  return { linked: true, enabled: !!link.enabled, last_seen: link.last_seen ? new Date(link.last_seen).toISOString() : null, timezone: tz, today: today, habits: h.habits.map((x) => x.text), frequent: h.frequent.map((x) => x.text), days_of_data: h.days, note: "Only events the user's own automations send. Apple doesn't allow reading texts, calls or other apps." };
}
export async function phonePromptLine(env, userId) {
  await phoneTables(env);
  const link = await one(env, "SELECT enabled FROM phone_link WHERE user_id = ?", userId);
  if (!link) return "Phone Link isn't set up. If the user asks about their phone, daily routine or habits, say so and point them to Settings → Phone & Apple, where Apple Shortcuts automations send Novion their day.";
  if (!link.enabled) return "";
  const r = await one(env, "SELECT data FROM phone_habits WHERE user_id = ?", userId).catch(() => null);
  const h = parse(r && r.data, null);
  const top = h && h.habits ? h.habits.slice(0, 4).map((x) => x.text).join("; ") : "";
  return "Phone Link is on: the user's phone sends events (places, wake/sleep, Focus, driving, app opens) through their own Shortcuts automations. Use phone_context to see their day and routines, and phone_action to send their phone a notification, a reminder, run one of their Shortcuts by name, open a link, or a text draft they confirm before it sends. You can't read texts, calls or other app data (Apple doesn't allow it), so never claim to." + (top ? " Known routines: " + top + "." : "");
}

// ---- public webhook: POST/GET /hook/phone/<token>
export async function phoneHook(env, req, path) {
  await phoneTables(env);
  const token = path.split("/")[3] || "";
  if (!/^[a-f0-9]{48}$/.test(token)) return err("Not found", 404);
  const link = await one(env, "SELECT user_id, enabled FROM phone_link WHERE token = ?", token);
  if (!link) return err("Not found", 404);
  if (!link.enabled) return json({ ok: false, paused: true, say: "" });
  const url = new URL(req.url);
  let data = {};
  if (req.method === "POST") {
    const ct = req.headers.get("content-type") || "";
    const txt = clip(await req.text(), 8000);
    if (/json/.test(ct) || /^\s*[{[]/.test(txt)) data = parse(txt, {}) || {};
    else if (txt) { for (const [k, v] of new URLSearchParams(txt)) data[k] = v; }
  }
  for (const [k, v] of url.searchParams) if (!(k in data)) data[k] = v;
  const items = Array.isArray(data.events) ? data.events.slice(0, 50) : (data.kind || data.event || data.type ? [data] : []);
  const dayCount = await one(env, "SELECT COUNT(*) n FROM phone_events WHERE user_id = ? AND at >= ?", link.user_id, Date.now() - 86400000);
  let stored = 0;
  for (const it of items) {
    if (dayCount && dayCount.n + stored >= 3000) break;
    const kind = cleanKind(it.kind || it.event || it.type);
    const extra = {}; for (const k of Object.keys(it)) if (!/^(kind|event|type|token)$/.test(k)) extra[k] = clip(String(it[k]), 300);
    const at = it.at && !isNaN(Date.parse(it.at)) && Math.abs(Date.parse(it.at) - Date.now()) < 7 * 86400000 ? Date.parse(it.at) : Date.now();
    await run(env, "INSERT INTO phone_events (user_id, kind, label, data, at) VALUES (?, ?, ?, ?, ?)", link.user_id, kind, labelOf(it), clip(JSON.stringify(extra), 2000), at);
    stored++;
  }
  await run(env, "UPDATE phone_link SET last_seen = ?, device = COALESCE(?, device) WHERE user_id = ?", Date.now(), clip(String(data.device || req.headers.get("user-agent") || ""), 80) || null, link.user_id);
  if (stored) await habitsFor(env, link.user_id, false).catch(() => null);
  // hand back anything waiting for the phone
  const acts = await all(env, "SELECT id, action FROM phone_actions WHERE user_id = ? AND status = 'queued' ORDER BY created LIMIT 10", link.user_id);
  for (const a of acts) await run(env, "UPDATE phone_actions SET status = 'delivered', delivered = ? WHERE id = ?", Date.now(), a.id);
  const actions = acts.map((a) => parse(a.action, {}));
  const say = actions.filter((a) => a.type === "notify").map((a) => (a.title ? a.title + ": " : "") + a.text).join("\n");
  const first = actions[0] || {};
  return json({ ok: true, stored: stored, say: say, count: actions.length, actions: actions, type: first.type || "", title: first.title || "", text: first.text || "", shortcut: first.shortcut || "", url: first.url || "", to: first.to || "" });
}

// ---- signed-in routes
export async function phoneRoutes(env, req, path, user) {
  await phoneTables(env);
  const m = req.method;
  const base = new URL(req.url).origin;
  let link = await one(env, "SELECT * FROM phone_link WHERE user_id = ?", user.id);
  const view = async () => {
    link = await one(env, "SELECT * FROM phone_link WHERE user_id = ?", user.id);
    if (!link) return { linked: false };
    const h = await habitsFor(env, user.id, false);
    const ev = await all(env, "SELECT id, kind, label, data, at FROM phone_events WHERE user_id = ? ORDER BY at DESC LIMIT 30", user.id);
    const pend = await all(env, "SELECT id, action, created, status, delivered FROM phone_actions WHERE user_id = ? ORDER BY created DESC LIMIT 20", user.id);
    const tz = h.tz;
    return { linked: true, enabled: !!link.enabled, url: base + "/hook/phone/" + link.token, last_seen: link.last_seen, device: link.device, tz: tz,
      habits: h.habits, frequent: h.frequent, days: h.days, total: h.events,
      events: ev.map((e) => ({ id: e.id, text: describe(e.kind, e.label), kind: e.kind, at: e.at, when: clock(localParts(e.at, tz).min) + " · " + localParts(e.at, tz).day })),
      actions: pend.map((a) => Object.assign(parse(a.action, {}), { status: a.status, created: a.created, delivered: a.delivered })) };
  };
  if (path === "/api/phone" && m === "GET") return json(await view());
  if (m !== "POST") return err("Not found", 404);
  const b = await body(req);
  if (path === "/api/phone/setup") {
    if (!link) { const gate = await requireFeature(env, user, "phone"); if (gate) return gate; }
    if (!link) await run(env, "INSERT INTO phone_link (user_id, token, enabled, created) VALUES (?, ?, 1, ?)", user.id, newToken(), now());
    else await run(env, "UPDATE phone_link SET enabled = ? WHERE user_id = ?", b.enabled === false ? 0 : 1, user.id);
    return json(await view());
  }
  if (!link) return err("Turn on Phone Link first", 400);
  if (path === "/api/phone/rotate") { await run(env, "UPDATE phone_link SET token = ? WHERE user_id = ?", newToken(), user.id); return json(await view()); }
  if (path === "/api/phone/clear") {
    await env.DB.batch([env.DB.prepare("DELETE FROM phone_events WHERE user_id = ?").bind(user.id), env.DB.prepare("DELETE FROM phone_actions WHERE user_id = ?").bind(user.id), env.DB.prepare("DELETE FROM phone_habits WHERE user_id = ?").bind(user.id)]);
    return json(await view());
  }
  if (path === "/api/phone/cancel") { await run(env, "DELETE FROM phone_actions WHERE id = ? AND user_id = ? AND status = 'queued'", String(b.id || ""), user.id); return json(await view()); }
  if (path === "/api/phone/test") {
    await run(env, "INSERT INTO phone_events (user_id, kind, label, data, at) VALUES (?, 'test', 'Test from Novion', '{}', ?)", user.id, Date.now());
    await queuePhoneAction(env, user.id, { type: "notify", title: "Novion", text: "Phone Link works. Novion can now send things to your phone." }, "test");
    return json(await view());
  }
  if (path === "/api/phone/action") { const r = await queuePhoneAction(env, user.id, b, "user"); if (r.error) return err(r.error, 400); return json(await view()); }
  return err("Not found", 404);
}

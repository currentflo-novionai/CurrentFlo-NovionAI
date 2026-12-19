import { requireFeature } from "./entitlements.js";
// Apple account: iCloud Calendar over CalDAV, signed in with the user's Apple ID + an app-specific password
// (appleid.apple.com → Sign-In and Security → App-Specific Passwords). The password is encrypted with VAULT_KEY.
// Reads the user's schedule and adds events that sync to their iPhone, Mac and Apple Watch.
// (Upgraded iCloud Reminders no longer sync over CalDAV, so reminders go through Phone Link instead.)
// House rule: no template literals.
import { json, err, body, now, parse, clip, seal, unseal, uid } from "./util.js";
import { all, one, run } from "./db.js";

const ROOT = "https://caldav.icloud.com";
let ready = false;
async function appleTable(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS apple_link (user_id TEXT PRIMARY KEY, apple_id TEXT, secret TEXT, home TEXT, calendars TEXT, created INTEGER, last_ok INTEGER, error TEXT)");
  ready = true;
}
function basic(appleId, pass) { return "Basic " + btoa(unescape(encodeURIComponent(appleId + ":" + pass))); }
function xmlDecode(s) { return String(s || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#13;/g, "\r").replace(/&#10;/g, "\n").replace(/&amp;/g, "&"); }
function tagVal(xml, name) { const m = String(xml).match(new RegExp("<(?:[\\w-]+:)?" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?" + name + ">", "i")); return m ? m[1] : ""; }
function responses(xml) { return String(xml).match(/<(?:[\w-]+:)?response(?:\s[^>]*)?>[\s\S]*?<\/(?:[\w-]+:)?response>/gi) || []; }
function href(xml) { return xmlDecode(tagVal(xml, "href")).trim(); }

// CalDAV request that follows iCloud's partition redirects without dropping the method or body.
async function dav(method, url, auth, xmlBody, depth, extra) {
  let u = url;
  for (let hop = 0; hop < 4; hop++) {
    const headers = Object.assign({ authorization: auth, "user-agent": "Novion/1.0 (CalDAV)" }, extra || {});
    if (xmlBody != null && !headers["content-type"]) headers["content-type"] = "application/xml; charset=utf-8";
    if (depth != null) headers.depth = String(depth);
    const r = await fetch(u, { method: method, headers: headers, body: xmlBody == null ? undefined : xmlBody, redirect: "manual" });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { u = new URL(r.headers.get("location"), u).toString(); continue; }
    if (r.status === 401) throw new Error("Apple rejected the sign-in. Use your Apple ID email and an app-specific password (not your normal password).");
    if (r.status >= 400) throw new Error("iCloud returned HTTP " + r.status + " for " + method);
    return { text: await r.text(), url: u, status: r.status, etag: r.headers.get("etag") };
  }
  throw new Error("Too many redirects from iCloud");
}
const PROP_PRINCIPAL = "<?xml version=\"1.0\"?><d:propfind xmlns:d=\"DAV:\"><d:prop><d:current-user-principal/></d:prop></d:propfind>";
const PROP_HOME = "<?xml version=\"1.0\"?><d:propfind xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><c:calendar-home-set/></d:prop></d:propfind>";
const PROP_CALS = "<?xml version=\"1.0\"?><d:propfind xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\" xmlns:a=\"http://apple.com/ns/ical/\"><d:prop><d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><a:calendar-color/><d:current-user-privilege-set/></d:prop></d:propfind>";

export async function discover(appleId, pass) {
  const auth = basic(appleId, pass);
  const p = await dav("PROPFIND", ROOT + "/", auth, PROP_PRINCIPAL, 0);
  const principal = href(tagVal(p.text, "current-user-principal"));
  if (!principal) throw new Error("Couldn't find your iCloud calendar account.");
  const pr = await dav("PROPFIND", new URL(principal, p.url).toString(), auth, PROP_HOME, 0);
  const homeHref = href(tagVal(pr.text, "calendar-home-set"));
  if (!homeHref) throw new Error("Couldn't find your iCloud calendars.");
  const home = new URL(homeHref, pr.url).toString();
  const cl = await dav("PROPFIND", home, auth, PROP_CALS, 1);
  return { home: home, calendars: parseCalendars(cl.text, home) };
}
export function parseCalendars(xml, home) {
  const out = [];
  for (const r of responses(xml)) {
    const rt = tagVal(r, "resourcetype");
    if (!/calendar/i.test(rt) || /subscribed|inbox|outbox|notification/i.test(rt)) continue;
    const comps = (tagVal(r, "supported-calendar-component-set").match(/name="(\w+)"/g) || []).map((x) => x.slice(6, -1));
    if (comps.length && comps.indexOf("VEVENT") < 0) continue;
    const priv = tagVal(r, "current-user-privilege-set");
    out.push({ url: new URL(href(r), home).toString(), name: xmlDecode(tagVal(r, "displayname")).trim() || "Calendar", color: xmlDecode(tagVal(r, "calendar-color")).trim().slice(0, 7), writable: !priv || /write/i.test(priv) });
  }
  return out;
}

// ---- time helpers (user's time zone)
const FMT = new Map();
function offsetMs(ms, tz) {
  if (!FMT.has(tz)) FMT.set(tz, new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }));
  const p = {}; for (const x of FMT.get(tz).formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
// "2026-11-09 17:00" in tz -> UTC ms. Strings with Z or an offset are taken as-is.
export function localToUtc(s, tz) {
  s = String(s || "").trim();
  if (/[zZ]$|[+-]\d\d:?\d\d$/.test(s)) return Date.parse(s);
  const m = s.match(/^(\d{4})-?(\d\d)-?(\d\d)(?:[T ](\d\d):?(\d\d)(?::?(\d\d))?)?/);
  if (!m) return NaN;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  let t = asUtc - offsetMs(asUtc, tz);
  t = asUtc - offsetMs(t, tz);
  return t;
}
function icsUtc(ms) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
function fmtLocal(ms, tz, allDay) { return new Date(ms).toLocaleString("en-US", allDay ? { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" } : { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }

// ---- ICS
function unfold(ics) { return String(ics).replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, ""); }
function icsUnescape(v) { return String(v || "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1"); }
function icsEscape(v) { return String(v || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1"); }
function icsTime(line, tz) {
  // line like "DTSTART;TZID=America/Los_Angeles:20261109T170000" or "DTSTART:20261109T170000Z" or "DTSTART;VALUE=DATE:20261109"
  const i = line.indexOf(":"), params = line.slice(0, i), v = line.slice(i + 1).trim();
  if (/VALUE=DATE(?!-)/i.test(params) || /^\d{8}$/.test(v)) return { ms: Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)), allDay: true };
  const tzid = (params.match(/TZID=([^;:]+)/i) || [])[1];
  const iso = v.slice(0, 4) + "-" + v.slice(4, 6) + "-" + v.slice(6, 8) + "T" + v.slice(9, 11) + ":" + v.slice(11, 13) + ":" + (v.slice(13, 15) || "00");
  if (/Z$/.test(v)) return { ms: Date.parse(iso + "Z"), allDay: false };
  let zone = tzid ? tzid.replace(/^"|"$/g, "") : tz;
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); } catch (e) { zone = tz; }
  return { ms: localToUtc(iso, zone), allDay: false };
}
export function parseEvents(ics, tz) {
  const out = [];
  const text = unfold(ics);
  const blocks = text.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    const get = (k) => lines.find((l) => l.toUpperCase().indexOf(k + ":") === 0 || l.toUpperCase().indexOf(k + ";") === 0);
    const ds = get("DTSTART"); if (!ds) continue;
    const st = icsTime(ds, tz), de = get("DTEND");
    const en = de ? icsTime(de, tz) : { ms: st.ms + (st.allDay ? 86400000 : 3600000), allDay: st.allDay };
    const val = (k) => { const l = get(k); return l ? icsUnescape(l.slice(l.indexOf(":") + 1)) : ""; };
    if (/^CANCELLED$/i.test(val("STATUS"))) continue;
    out.push({ title: val("SUMMARY") || "(no title)", start: st.ms, end: en.ms, allDay: st.allDay, location: val("LOCATION"), notes: clip(val("DESCRIPTION"), 300), uid: val("UID") });
  }
  return out;
}

async function creds(env, userId) {
  await appleTable(env);
  const r = await one(env, "SELECT * FROM apple_link WHERE user_id = ?", userId);
  if (!r) return null;
  r.pass = await unseal(env, r.secret);
  r.cals = parse(r.calendars, []);
  return r;
}
async function userTz(env, userId) { const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId).catch(() => null); return (parse(r && r.data, {}).tz) || env.DEFAULT_TZ || "America/Los_Angeles"; }

export async function appleEvents(env, userId, a) {
  const c = await creds(env, userId);
  if (!c) return { connected: false, note: "The user hasn't connected their Apple ID yet (Settings → Phone → Apple account)." };
  const tz = await userTz(env, userId);
  const todayLocal = new Date(Date.now() + offsetMs(Date.now(), tz)).toISOString().slice(0, 10);
  const from = a && a.start ? localToUtc(a.start, tz) : localToUtc(todayLocal + " 00:00", tz);
  const days = Math.min(31, Math.max(1, Number(a && a.days) || 7));
  const to = a && a.end ? localToUtc(a.end, tz) : from + days * 86400000;
  if (!isFinite(from) || !isFinite(to)) return { error: "Use dates like 2026-11-09 or 2026-11-09 17:00" };
  const auth = basic(c.apple_id, c.pass);
  const q = "<?xml version=\"1.0\"?><c:calendar-query xmlns:d=\"DAV:\" xmlns:c=\"urn:ietf:params:xml:ns:caldav\"><d:prop><c:calendar-data><c:expand start=\"" + icsUtc(from) + "\" end=\"" + icsUtc(to) + "\"/></c:calendar-data></d:prop><c:filter><c:comp-filter name=\"VCALENDAR\"><c:comp-filter name=\"VEVENT\"><c:time-range start=\"" + icsUtc(from) + "\" end=\"" + icsUtc(to) + "\"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>";
  const want = a && a.calendar ? String(a.calendar).toLowerCase() : "";
  const events = [], errors = [];
  for (const cal of c.cals.filter((x) => !want || x.name.toLowerCase().indexOf(want) >= 0).slice(0, 12)) {
    try {
      const r = await dav("REPORT", cal.url, auth, q, 1);
      for (const resp of responses(r.text)) for (const ev of parseEvents(xmlDecode(tagVal(resp, "calendar-data")), tz)) if (ev.end > from && ev.start < to) { ev.calendar = cal.name; events.push(ev); }
    } catch (e) { errors.push(cal.name + ": " + e.message); if (/rejected the sign-in/.test(e.message)) break; }
  }
  events.sort((x, y) => x.start - y.start);
  await run(env, "UPDATE apple_link SET last_ok = ?, error = ? WHERE user_id = ?", errors.length ? c.last_ok : Date.now(), errors.length ? clip(errors.join("; "), 300) : null, userId);
  return { connected: true, timezone: tz, from: fmtLocal(from, tz), to: fmtLocal(to, tz), count: events.length,
    events: events.slice(0, 80).map((e) => ({ title: e.title, when: e.allDay ? fmtLocal(e.start, tz, true) + " (all day)" : fmtLocal(e.start, tz) + " – " + new Date(e.end).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }), start: new Date(e.start).toISOString(), end: new Date(e.end).toISOString(), location: e.location || undefined, calendar: e.calendar })),
    errors: errors.length ? errors : undefined };
}

export async function appleAddEvent(env, userId, a) {
  const c = await creds(env, userId);
  if (!c) return { error: "Apple ID isn't connected (Settings → Phone → Apple account)." };
  const tz = await userTz(env, userId);
  const title = clip(String(a.title || "").trim(), 200);
  if (!title) return { error: "title is required" };
  const allDay = !!a.all_day || /^\d{4}-\d\d-\d\d$/.test(String(a.start || "").trim());
  const start = localToUtc(a.start, tz);
  if (!isFinite(start)) return { error: "start must be like 2026-11-09 17:00 (your local time) or 2026-11-09 for all day" };
  const end = a.end ? localToUtc(a.end, tz) : start + (allDay ? 86400000 : Math.max(5, Number(a.duration_min) || 60) * 60000);
  const want = String(a.calendar || "").toLowerCase();
  const cal = c.cals.find((x) => x.writable && want && x.name.toLowerCase().indexOf(want) >= 0) || c.cals.find((x) => x.writable && /^(home|personal|calendar)$/i.test(x.name)) || c.cals.find((x) => x.writable);
  if (!cal) return { error: "No writable iCloud calendar found." };
  const id = uid("nv") + "@novion";
  const d8 = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CurrentFlo//Novion//EN", "BEGIN:VEVENT", "UID:" + id, "DTSTAMP:" + icsUtc(Date.now()),
    allDay ? "DTSTART;VALUE=DATE:" + d8(Date.parse(String(a.start).trim() + "T00:00:00Z")) : "DTSTART:" + icsUtc(start),
    allDay ? "DTEND;VALUE=DATE:" + d8(Date.parse(String(a.start).trim() + "T00:00:00Z") + 86400000) : "DTEND:" + icsUtc(end),
    "SUMMARY:" + icsEscape(title)];
  if (a.location) lines.push("LOCATION:" + icsEscape(clip(a.location, 200)));
  if (a.notes) lines.push("DESCRIPTION:" + icsEscape(clip(a.notes, 2000)));
  const alert = a.alert_min == null ? 15 : Number(a.alert_min);
  if (!allDay && alert >= 0) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEscape(title), "TRIGGER:-PT" + Math.round(alert) + "M", "END:VALARM");
  lines.push("END:VEVENT", "END:VCALENDAR");
  const url = cal.url.replace(/\/?$/, "/") + id.replace("@novion", "") + ".ics";
  await dav("PUT", url, basic(c.apple_id, c.pass), lines.join("\r\n") + "\r\n", null, { "content-type": "text/calendar; charset=utf-8", "if-none-match": "*" });
  return { added: true, calendar: cal.name, title: title, when: allDay ? fmtLocal(Date.parse(String(a.start).trim() + "T00:00:00Z"), tz, true) + " (all day)" : fmtLocal(start, tz) + " – " + new Date(end).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }), note: "It syncs to the user's iPhone, Mac and Apple Watch through iCloud." };
}

export async function applePromptLine(env, userId) {
  await appleTable(env);
  const r = await one(env, "SELECT apple_id FROM apple_link WHERE user_id = ?", userId);
  return r ? "The user's Apple ID is connected (iCloud Calendar): use apple_calendar to read their schedule and apple_add_event to put things on it (it syncs to their iPhone). For reminders use phone_action type reminder." : "The user hasn't connected their Apple ID. If they ask about their Apple or iCloud calendar, say it isn't connected yet and that they can connect it in Settings → Phone & Apple with their Apple ID and an app-specific password (takes about a minute).";
}

export async function appleRoutes(env, req, path, user) {
  await appleTable(env);
  const m = req.method;
  const view = async () => {
    const r = await one(env, "SELECT apple_id, calendars, created, last_ok, error FROM apple_link WHERE user_id = ?", user.id);
    return r ? { connected: true, apple_id: r.apple_id, calendars: parse(r.calendars, []).map((c) => ({ name: c.name, color: c.color, writable: c.writable })), last_ok: r.last_ok, error: r.error } : { connected: false };
  };
  if (path === "/api/apple" && m === "GET") return json(await view());
  if (path === "/api/apple/events" && m === "GET") return json(await appleEvents(env, user.id, { days: 7 }));
  if (m !== "POST") return err("Not found", 404);
  const b = await body(req);
  if (path === "/api/apple/connect") {
    { const gate = await requireFeature(env, user, "apple"); if (gate) return gate; }
    const appleId = String(b.apple_id || "").trim(), pass = String(b.app_password || "").replace(/\s+/g, "");
    if (!/^\S+@\S+\.\S+$/.test(appleId)) return err("Enter the email address of your Apple ID", 400);
    if (!/^[a-z]{4}-?[a-z]{4}-?[a-z]{4}-?[a-z]{4}$/i.test(pass)) return err("Use an app-specific password from appleid.apple.com (it looks like abcd-efgh-ijkl-mnop), not your normal Apple ID password.", 400);
    const p = pass.replace(/^(\w{4})-?(\w{4})-?(\w{4})-?(\w{4})$/, "$1-$2-$3-$4").toLowerCase();
    let d;
    try { d = await discover(appleId, p); } catch (e) { return err(e.message, 400); }
    await run(env, "INSERT INTO apple_link (user_id, apple_id, secret, home, calendars, created, last_ok) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET apple_id = excluded.apple_id, secret = excluded.secret, home = excluded.home, calendars = excluded.calendars, last_ok = excluded.last_ok, error = NULL",
      user.id, appleId, await seal(env, p), d.home, JSON.stringify(d.calendars), now(), now());
    return json(await view());
  }
  if (path === "/api/apple/refresh") {
    const c = await creds(env, user.id); if (!c) return err("Not connected", 400);
    try { const d = await discover(c.apple_id, c.pass); await run(env, "UPDATE apple_link SET home = ?, calendars = ?, last_ok = ?, error = NULL WHERE user_id = ?", d.home, JSON.stringify(d.calendars), now(), user.id); }
    catch (e) { await run(env, "UPDATE apple_link SET error = ? WHERE user_id = ?", clip(e.message, 300), user.id); }
    return json(await view());
  }
  if (path === "/api/apple/disconnect") { await run(env, "DELETE FROM apple_link WHERE user_id = ?", user.id); return json(await view()); }
  return err("Not found", 404);
}

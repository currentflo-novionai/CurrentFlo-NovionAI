import { countLimit } from "./entitlements.js";
// Scheduled automations: a saved prompt that Novion runs on a schedule (in the user's time zone)
// and saves as a new chat. A cron trigger runs every minute and picks up whatever is due.
import { json, err, body, uid, now, parse } from "./util.js";
import { all, one, run } from "./db.js";
import { runTurn } from "./agent.js";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MAX_PER_USER = 20;
const FALLBACK_TZ = "America/Los_Angeles";

export function validTz(tz) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } catch { return FALLBACK_TZ; }
}

// Offset of a time zone from UTC, in minutes, at instant t.
export function tzOffsetMin(tz, t) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = {};
  for (const x of f.formatToParts(new Date(t))) p[x.type] = x.value;
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(t / 1000) * 1000) / 60000);
}

function localDate(t, tz) {
  const d = new Date(t + tzOffsetMin(tz, t) * 60000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
}

// The next run strictly after from, for a schedule like { kind: "daily", time: "09:00" }.
export function nextRun(sched, tz, from) {
  if (sched.kind === "hourly") return (Math.floor(from / 3600000) + 1) * 3600000;
  const hh = Number(sched.time.slice(0, 2)), mm = Number(sched.time.slice(3, 5));
  const wantDay = sched.kind === "weekly" ? DAYS.indexOf(sched.day) : -1;
  const today = localDate(from, tz);
  for (let i = 0; i < 9; i++) {
    const base = Date.UTC(today.y, today.m, today.d + i, hh, mm);
    if (wantDay >= 0 && new Date(base).getUTCDay() !== wantDay) continue;
    let t = base - tzOffsetMin(tz, base) * 60000;
    t = base - tzOffsetMin(tz, t) * 60000;
    if (t > from) return t;
  }
  return from + 86400000;
}

export function normalizeSchedule(s) {
  const kind = s && ["hourly", "daily", "weekly"].includes(s.kind) ? s.kind : null;
  if (!kind) throw new Error("Pick Every hour, Every day or Every week.");
  if (kind === "hourly") return { kind };
  const time = String(s.time || "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Pick a time like 09:00.");
  if (kind === "daily") return { kind, time };
  const day = String(s.day || "");
  if (!DAYS.includes(day)) throw new Error("Pick a day of the week.");
  return { kind, time, day };
}

function view(r) {
  return {
    id: r.id, name: r.name, prompt: r.prompt, schedule: parse(r.schedule, {}), tz: r.tz,
    enabled: !!r.enabled, next_run: r.next_run || null, last_run: r.last_run || null,
    last_conv_id: r.last_conv_id || null, last_status: r.last_status || null,
  };
}

async function save(env, user, b) {
  const name = String(b.name || "").trim().slice(0, 80);
  const prompt = String(b.prompt || "").trim().slice(0, 2000);
  if (!name) throw new Error("Give the automation a name.");
  if (!prompt) throw new Error("Write the prompt Novion should run.");
  const schedule = normalizeSchedule(b.schedule);
  const tz = validTz(String(b.tz || ""));
  const enabled = b.enabled !== false;
  const next = enabled ? nextRun(schedule, tz, Date.now()) : null;
  if (b.id) {
    const cur = await one(env, "SELECT id FROM automations WHERE id = ? AND user_id = ?", b.id, user.id);
    if (!cur) throw new Error("Automation not found.");
    await run(env, "UPDATE automations SET name = ?, prompt = ?, schedule = ?, tz = ?, enabled = ?, next_run = ? WHERE id = ?", name, prompt, JSON.stringify(schedule), tz, enabled ? 1 : 0, next, b.id);
    return view(await one(env, "SELECT * FROM automations WHERE id = ?", b.id));
  }
  const count = (await one(env, "SELECT count(*) AS n FROM automations WHERE user_id = ?", user.id)).n;
  { const lm = await countLimit(env, user, "automations", count); if (lm) throw new Error(lm); }
  if (count >= MAX_PER_USER) throw new Error("You can have up to " + MAX_PER_USER + " automations. Delete one first.");
  const id = uid("au");
  await run(env, "INSERT INTO automations (id, user_id, name, prompt, schedule, tz, enabled, next_run, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", id, user.id, name, prompt, JSON.stringify(schedule), tz, enabled ? 1 : 0, next, now());
  return view(await one(env, "SELECT * FROM automations WHERE id = ?", id));
}

// Runs one automation as a normal chat turn. Captures the new chat id and any error.
export async function runAutomation(env, a, manual) {
  const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", a.user_id);
  if (!user) { await run(env, "DELETE FROM automations WHERE id = ?", a.id); return; }
  let convId = null, status = "ok";
  const out = {
    closed: false,
    send(ev) {
      if (ev.type === "conv") convId = ev.id;
      if (ev.type === "error") status = "error: " + String(ev.error).slice(0, 200);
      return Promise.resolve();
    },
    close() {},
  };
  try {
    await runTurn(env, user, { text: "[Scheduled: " + a.name + "] " + a.prompt, automation: true }, out);
  } catch (e) { status = "error: " + String(e && e.message || e).slice(0, 200); }
  const sched = parse(a.schedule, {});
  if (manual) {
    await run(env, "UPDATE automations SET last_run = ?, last_conv_id = ?, last_status = ? WHERE id = ?", Date.now(), convId, status, a.id);
  } else {
    const next = a.enabled ? nextRun(sched, a.tz, Date.now()) : null;
    await run(env, "UPDATE automations SET last_run = ?, last_conv_id = ?, last_status = ?, next_run = ? WHERE id = ?", Date.now(), convId, status, next, a.id);
  }
}

// Called by the cron trigger every minute. Claims due automations so a slow run is never started twice.
export async function runDue(env, ctx) {
  const due = await all(env, "SELECT * FROM automations WHERE enabled = 1 AND next_run IS NOT NULL AND next_run <= ? ORDER BY next_run LIMIT 3", Date.now());
  for (const a of due) {
    // Book the next run first, so a run that dies can never switch the automation off.
    const next = a.enabled ? nextRun(parse(a.schedule, {}), a.tz, Date.now() + 60000) : null;
    await run(env, "UPDATE automations SET next_run = ? WHERE id = ?", next, a.id);
    if (env.AGENT_WF) { try { await env.AGENT_WF.create({ id: "au-" + a.id + "-" + Date.now(), params: { automation_id: a.id } }); continue; } catch (e) { /* fall back to running it here */ } }
    ctx.waitUntil(runAutomation(env, a, false).catch(() => {}));
  }
  return due.length;
}

export async function automationRoutes(env, ctx, req, path, user) {
  if (path === "/api/automations" && req.method === "GET") {
    const rows = await all(env, "SELECT * FROM automations WHERE user_id = ? ORDER BY created DESC", user.id);
    return json({ automations: rows.map(view) });
  }
  const b = await body(req);
  try {
    if (path === "/api/automations/save") return json({ automation: await save(env, user, b) });
    const a = b.id ? await one(env, "SELECT * FROM automations WHERE id = ? AND user_id = ?", b.id, user.id) : null;
    if (path === "/api/automations/toggle") {
      if (!a) throw new Error("Automation not found.");
      const on = !!b.enabled;
      await run(env, "UPDATE automations SET enabled = ?, next_run = ? WHERE id = ?", on ? 1 : 0, on ? nextRun(parse(a.schedule, {}), a.tz, Date.now()) : null, a.id);
      return json({ ok: true });
    }
    if (path === "/api/automations/delete") { await run(env, "DELETE FROM automations WHERE id = ? AND user_id = ?", b.id, user.id); return json({ ok: true }); }
    if (path === "/api/automations/run") {
      if (!a) throw new Error("Automation not found.");
      ctx.waitUntil(runAutomation(env, a, true).catch(() => {}));
      return json({ ok: true, started: true });
    }
  } catch (e) { return err(e.message); }
  return err("Not found", 404);
}

// Novion's self-improvement loop. Observe (tool runs, failures, requests, connections) -> rank capability gaps ->
// propose / draft the most valuable new tool -> the user approves -> Novion gets more capable.
// It runs on demand (capability_review tool) and once a day in the background (one draft tool per day, never auto-deployed).
import { uid, now, parse, clip } from "./util.js";
import { all, one, run } from "./db.js";
import { buildWithAI, saveTool } from "./custom.js";
import { normalizeSchedule, nextRun, validTz } from "./automations.js";

export const EVOLVE_DEFS = [
  {
    name: "capability_review",
    group: "builder",
    description: "Review Novion's own abilities for this user: which tools are used, which fail, which tools were requested, which apps are connected, and a ranked list of the tools that would most increase autonomy (with what to build and how). Call it when a task needs something you can't do, or when the user asks what tools they need.",
    parameters: { type: "object", properties: { focus: { type: "string", description: "Optional goal to rank tools for, e.g. 'sports card business' or 'Wix sites'" } } },
  },
  {
    name: "schedule_task",
    group: "builder",
    description: "Create a recurring job Novion runs on its own (hourly, daily or weekly), e.g. 'every morning check eBay sold prices and email me'. The prompt is what Novion will do each time.",
    parameters: { type: "object", properties: { name: { type: "string" }, prompt: { type: "string", description: "Full instruction Novion runs each time" }, kind: { type: "string", enum: ["hourly", "daily", "weekly"] }, time: { type: "string", description: "HH:MM, 24h (daily/weekly)" }, day: { type: "string", enum: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] }, tz: { type: "string" } }, required: ["name", "prompt", "kind"] },
  },
];

// What full autonomy needs, and how Novion can get each piece.
const CORE = [
  { id: "browser", need: "Browser automation", why: "Lets Novion use any website that has no API: log in, click, fill forms, read pages, take screenshots.", how: "connect", connector: "cf-browser", score: 82 },
  { id: "schedule", need: "Recurring jobs", why: "Lets Novion work on its own on a schedule (daily reports, price checks, follow-ups) instead of only when you message it.", how: "builtin", tool: "schedule_task", score: 78 },
  { id: "email", need: "Email (send and read)", why: "Lets Novion send reports, follow up with leads and read replies.", how: "connect", connector: "gmail", score: 70 },
  { id: "calendar", need: "Calendar", why: "Lets Novion book, move and remind you of meetings.", how: "connect", connector: "gcal", score: 52 },
  { id: "files", need: "Cloud files", why: "Lets Novion save and read documents and spreadsheets you keep.", how: "connect", connector: "gdrive", score: 48 },
  { id: "payments", need: "Payments", why: "Lets Novion create invoices, payment links and check sales.", how: "connect", connector: "stripe", score: 46 },
  { id: "code", need: "Code execution sandbox", why: "Lets Novion run scripts to crunch data, test code and transform files.", how: "connect", connector: "cf-containers", score: 55 },
];

export async function capabilityReview(env, user, focus) {
  const since = now() - 30 * 864e5;
  const runs = await all(env, "SELECT name, kind, count(*) AS n, sum(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS fails, max(CASE WHEN ok = 0 THEN error END) AS last_error FROM tool_runs WHERE user_id = ? AND created > ? GROUP BY name ORDER BY n DESC LIMIT 30", user.id, since).catch(() => []);
  const conns = await all(env, "SELECT name, preset, status FROM connectors WHERE user_id = ?", user.id).catch(() => []);
  const custom = await all(env, "SELECT name, enabled, description FROM tools WHERE user_id = ?", user.id).catch(() => []);
  const autos = await one(env, "SELECT count(*) AS n FROM automations WHERE user_id = ? AND enabled = 1", user.id).catch(() => ({ n: 0 }));
  const states = await all(env, "SELECT data FROM work_state WHERE user_id = ? ORDER BY updated DESC LIMIT 20", user.id).catch(() => []);
  const mem = await all(env, "SELECT content FROM memories WHERE user_id = ? ORDER BY created DESC LIMIT 40", user.id).catch(() => []);
  const connected = new Set(conns.filter((c) => c.status === "connected").map((c) => c.preset || String(c.name).toLowerCase()));
  const have = new Set(custom.map((t) => t.name));

  const requests = [], blocked = [];
  for (const s of states) {
    const d = parse(s.data, {});
    for (const r of d.toolRequests || []) if (!have.has(r.name) && !requests.some((x) => x.name === r.name)) requests.push(r);
    for (const t of d.tasks || []) if (t.status === "blocked" || t.status === "failed") blocked.push({ task: t.title, note: t.note, goal: d.goal });
  }
  const context = (focus || "") + " " + mem.map((m) => m.content).join(" ") + " " + states.map((s) => parse(s.data, {}).goal || "").join(" ");

  const cands = [];
  for (const r of requests) cands.push({ type: "build", name: r.name, score: 92, why: "You (or Novion mid-task) asked for it: " + r.purpose, build_request: r.purpose + (r.how ? ". " + r.how : "") });
  for (const r of runs) {
    if (r.n >= 2 && r.fails / r.n >= 0.4) cands.push({ type: "fix", name: r.name, score: 60 + Math.min(20, r.fails * 4), why: r.name + " failed " + r.fails + " of " + r.n + " times" + (r.last_error ? " (last error: " + clip(r.last_error, 140) + ")" : "") + ". A dedicated custom tool or better arguments would make it reliable." });
  }
  for (const c of CORE) {
    if (c.how === "connect" && connected.has(c.connector)) continue;
    if (c.how === "builtin" && autos && autos.n > 0) continue;
    cands.push({ type: c.how, name: c.need, score: c.score, why: c.why, action: c.how === "connect" ? "Connect the " + c.connector + " connector (Settings → Pipelines)" : "Ask Novion to schedule a job (built in now: " + c.tool + ")" });
  }
  if (/card|ebay|sports card|psa|graded|collectible/i.test(context) && !have.has("ebay_sold_comps") && !requests.some((r) => /price|comp|ebay|sold/i.test(r.name + " " + r.purpose))) {
    cands.push({ type: "build", name: "ebay_sold_comps", score: 80, why: "Your card business needs real sold prices and listing data; no current tool can get them.", build_request: "Search eBay for sold/completed listings of a sports card (player, year, set, grade) using the eBay Browse API and return recent sale prices, dates, average and median. Needs an eBay developer app (EBAY_CLIENT_ID and EBAY_CLIENT_SECRET) using the client-credentials OAuth flow.", needs: "eBay developer keys (free at developer.ebay.com)" });
  }
  if (/wix|website|site/i.test(context)) {
    const wixFails = runs.filter((r) => /^Wix/.test(r.name) && r.fails).reduce((a, r) => a + r.fails, 0);
    if (wixFails >= 3) cands.push({ type: "fix", name: "Wix site workflow", score: 66, why: "Wix calls failed " + wixFails + " times in 30 days, mostly CallWixSiteAPI and template site creation. Novion should stick to StartDeployWebsite → UploadHeadlessWebsiteFiles and ExecuteWixAPI." });
  }
  cands.sort((a, b) => b.score - a.score);
  return {
    top_recommendations: cands.slice(0, 8),
    most_important_now: cands[0] || null,
    usage_30_days: runs.map((r) => ({ tool: r.name, uses: r.n, failures: r.fails })),
    pending_tool_requests: requests,
    blocked_tasks: blocked.slice(0, 8),
    connected_apps: [...connected],
    custom_tools: custom.map((t) => t.name + (t.enabled ? "" : " (draft)")),
    scheduled_jobs: (autos && autos.n) || 0,
    how_to_use: "Answer with the top 3 and why. For a 'build' item, offer build_tool with its build_request (the user deploys the draft). For 'connect', offer connect_app. For recurring needs, use schedule_task.",
  };
}

export async function scheduleTask(env, user, a) {
  const name = String(a.name || "").trim().slice(0, 80), prompt = String(a.prompt || "").trim().slice(0, 2000);
  if (!name || !prompt) throw new Error("name and prompt are required");
  const raw = String(a.kind || a.schedule || a.frequency || a.every || a.interval || "") + " " + String(a.time || "") + " " + String(a.day || "");
  const low = raw.toLowerCase();
  let kind = /hour/.test(low) ? "hourly" : /week|mon|tue|wed|thu|fri|sat|sun/.test(low) ? "weekly" : "daily";
  let time = String(a.time || "");
  const tm = low.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (!/^\d{1,2}:\d{2}$/.test(time) && tm && kind !== "hourly") { let hh = Number(tm[1]) % 24; if (tm[3] === "pm" && hh < 12) hh += 12; if (tm[3] === "am" && hh === 12) hh = 0; time = String(hh).padStart(2, "0") + ":" + (tm[2] || "00"); }
  if (!/^\d{1,2}:\d{2}$/.test(time)) time = /morning/.test(low) ? "08:00" : /evening|night/.test(low) ? "19:00" : "09:00";
  const dm = low.match(/\b(sun|mon|tue|wed|thu|fri|sat)/);
  const schedule = normalizeSchedule({ kind, time, day: dm ? dm[1] : String(a.day || "mon").slice(0, 3).toLowerCase() });
  const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", user.id);
  const tz = validTz(String(a.tz || parse(s && s.data, {}).tz || env.DEFAULT_TZ || "America/Los_Angeles"));
  const count = (await one(env, "SELECT count(*) AS n FROM automations WHERE user_id = ?", user.id)).n;
  if (count >= 20) throw new Error("You already have 20 scheduled jobs. Delete one in Settings → Automations first.");
  const id = uid("au"), next = nextRun(schedule, tz, Date.now());
  await run(env, "INSERT INTO automations (id, user_id, name, prompt, schedule, tz, enabled, next_run, created) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)", id, user.id, name, prompt, JSON.stringify(schedule), tz, next, now());
  return { scheduled: true, id, name, schedule, tz, next_run: new Date(next).toLocaleString("en-US", { timeZone: tz }), manage: "Settings → Automations" };
}

// Once a day per active user: run the review and draft the single most valuable buildable tool.
let evolveReady = false;
export async function evolveDue(env, ctx) {
  if (!evolveReady) { await run(env, "CREATE TABLE IF NOT EXISTS evolve_log (user_id TEXT, day TEXT, conv_id TEXT, PRIMARY KEY (user_id, day))"); evolveReady = true; }
  const day = new Date().toISOString().slice(0, 10);
  const u = await one(env, "SELECT c.user_id AS id FROM convs c WHERE c.updated > ? AND c.user_id NOT IN (SELECT user_id FROM evolve_log WHERE day = ?) AND c.title != 'Novion · Daily capability review' ORDER BY c.updated DESC LIMIT 1", now() - 2 * 864e5, day);
  if (!u) return 0;
  await run(env, "INSERT OR IGNORE INTO evolve_log (user_id, day) VALUES (?, ?)", u.id, day);
  const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", u.id);
  if (parse(s && s.data, {}).selfImprove === false) return 0;
  const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", u.id);
  if (!user || user.guest) return 0;
  ctx.waitUntil(dailyReview(env, user, day).catch((e) => console.log("evolve: " + (e && e.message))));
  return 1;
}

async function dailyReview(env, user, day) {
  const rev = await capabilityReview(env, user, "tools that help the user make money (sales, pricing, deals, sourcing, leads, listings, marketing, investing research), legal, honest and within website policies");
  const top = rev.top_recommendations;
  const lines = ["**Daily money review** — the tools that would help you make the most money right now (legal, honest and within each site's rules):", ""];
  top.slice(0, 5).forEach((c, i) => lines.push((i + 1) + ". **" + c.name + "** — " + c.why + (c.action ? " → " + c.action : "") + (c.needs ? " (needs: " + c.needs + ")" : "")));
  const tools = [];
  const pick = top.find((c) => c.type === "build" && c.build_request);
  if (pick) {
    try {
      const draft = await buildWithAI(env, user, pick.build_request, null);
      const auto = autoDeployable(draft);
      const t = await saveTool(env, user, draft, null, auto);
      lines.push("", auto ? "I built, tested and switched on **" + t.name + "** for #" + (top.indexOf(pick) + 1) + ". It's ready to use." : "I drafted **" + t.name + "** for #" + (top.indexOf(pick) + 1) + ". Test it below and tap **Deploy** when it looks right" + (draft.missing_secrets && draft.missing_secrets.length ? " (add " + draft.missing_secrets.join(", ") + " in Settings → Secrets first)" : "") + ".");
      tools.push({ id: "evolve_" + t.id, name: "build_tool", label: "Drafted tool · " + t.name, kind: "builtin", input: { request: pick.build_request }, ok: true, output: clip(JSON.stringify({ tool_id: t.id, name: t.name, description: t.description }), 2000), ui: { tool: { id: t.id, name: t.name, kind: t.kind, description: t.description, test_args: draft.test_args, missing_secrets: draft.missing_secrets, test: draft.test || null } } });
    } catch (e) { lines.push("", "_I tried to draft a tool for #" + (top.indexOf(pick) + 1) + " but it failed: " + clip(String(e.message || e), 160) + "_"); }
  }
  lines.push("", "Reply with a number and I'll set it up, or say \"build #2\".");
  let conv = await one(env, "SELECT id FROM convs WHERE user_id = ? AND title = 'Novion · Daily capability review'", user.id);
  if (!conv) { conv = { id: uid("cv") }; await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated) VALUES (?, ?, NULL, 'Novion · Daily capability review', 'auto', ?, ?)", conv.id, user.id, now(), now()); }
  await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: lines.join("\n"), tools, model: "auto", modelLabel: "Novion self-review" }), now());
  await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), conv.id);
  await run(env, "UPDATE evolve_log SET conv_id = ? WHERE user_id = ? AND day = ?", conv.id, user.id, day);
}

// Read-only tools (GET requests and AI prompts) that passed their live test are switched on automatically.
// Anything that writes (POST/PUT/DELETE), runs code or needs secrets the user hasn't added stays a draft for the user to approve.
export function isSafeTool(t) {
  const spec = (t && t.spec) || {};
  const safeHttp = (s) => !s.method || /^(GET|HEAD)$/i.test(String(s.method));
  if (t.kind === "prompt") return true;
  if (t.kind === "http") return safeHttp(spec);
  if (t.kind === "workflow") return (spec.steps || []).every((s) => s.type === "prompt" || (s.type === "http" && safeHttp(s)));
  return false;
}
export function autoDeployable(draft) {
  return !!(draft && draft.test && draft.test.ok && !(draft.missing_secrets || []).length && isSafeTool(draft));
}

// Novion v13 jobs: Tasks (one request split into 20-30 steps, worked through in order) and
// Project Autopilot (the council keeps improving a build, iteration after iteration, until the user stops it).
// Each step is a normal chat turn in the job's own chat, so it streams live when the chat is open; the cron
// trigger runs the next step when nobody is watching. House rule: no template literals.
import { json, err, body, uid, now, parse, clip } from "./util.js";
import { one, all, run } from "./db.js";
import { complete, firstJson } from "./llm.js";
import { requireFeature, checkMessage, quotaText } from "./entitlements.js";
import { stopWork, runTurn, makeTitle } from "./agent.js";

const LEASE_MS = 20 * 60000;   // a running step owns the job this long (covers hand-offs between requests)
const BUILD_GAP_MS = 15000;    // pause between autopilot iterations
const STEP_GAP_MS = 3000;      // pause between task steps
const MAX_FAILS = 3;           // failures in a row before a job pauses itself

let ready = false;
async function table(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, project_id TEXT, kind TEXT, goal TEXT, title TEXT, status TEXT, steps TEXT, cur INTEGER DEFAULT 0, iter INTEGER DEFAULT 0, note TEXT, fails INTEGER DEFAULT 0, lease_until INTEGER, next_run INTEGER, created INTEGER, updated INTEGER)");
  await run(env, "CREATE INDEX IF NOT EXISTS jobs_due ON jobs(status, next_run)");
  await run(env, "CREATE INDEX IF NOT EXISTS jobs_conv ON jobs(conv_id)");
  ready = true;
}

function view(j) {
  if (!j) return null;
  const steps = parse(j.steps, []);
  const t = Date.now();
  return {
    id: j.id, conv_id: j.conv_id, project_id: j.project_id, kind: j.kind, goal: j.goal, title: j.title, status: j.status,
    steps: steps, cur: j.cur || 0, iter: j.iter || 0, note: j.note || "", fails: j.fails || 0,
    busy: !!(j.lease_until && j.lease_until > t), next_run: j.next_run, updated: j.updated,
    done: steps.filter((s) => s.status === "done").length, total: steps.length
  };
}

const PLAN_SYS = "You turn one request into a checklist for an AI agent that has tools: web search and page fetching, a code runner (Python, JavaScript and more), artifacts for code, web pages, apps, games and documents (it can edit an artifact it made earlier), PDF export, and the user's connected apps. Write 20 to 30 subtasks, in the order to do them. Each subtask is one concrete action that produces something real (a researched list, a section of a page, a working function, a tested file, a fixed bug), small enough for a few tool calls, and builds on the earlier ones. No vague steps like 'plan', 'think about' or 'consider'. The last subtask is: Final review: check everything works, fix anything broken, and summarize the result with links. Reply with JSON only: {\"title\":\"2 to 5 word title\",\"steps\":[\"...\",\"...\"]}";

async function planSteps(env, user, goal) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const out = await complete(env, user.id, PLAN_SYS, "Request: " + clip(goal, 4000), { model: "@cf/openai/gpt-oss-120b", max_tokens: 4000, effort: "low" });
      const j = firstJson(out);
      const steps = (j && Array.isArray(j.steps) ? j.steps : []).map((s) => String(typeof s === "string" ? s : (s && (s.title || s.task)) || "").replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean).slice(0, 30);
      if (steps.length >= 5) return { title: String(j.title || "").slice(0, 60), steps: steps };
    } catch (e) { lastErr = e; }
  }
  throw new Error("Couldn't break that into steps" + (lastErr ? ": " + String(lastErr.message || lastErr).slice(0, 160) : "") + ". Try again in a moment.");
}

// ---- the prompt for the next step of a job ------------------------------------------------
function stepPrompt(j) {
  const steps = parse(j.steps, []);
  if (j.kind === "task") {
    const k = j.cur || 0, s = steps[k];
    if (!s) return null;
    const done = steps.slice(0, k).filter((x) => x.status === "done").slice(-6).map((x, i) => "- " + x.title + (x.result ? " → " + x.result : "")).join("\n");
    const text = "Step " + (k + 1) + " of " + steps.length + ": " + s.title + "\n\nOverall goal: " + clip(j.goal, 1500) + (done ? "\n\nDone so far:\n" + done : "") +
      "\n\nDo only this step now, with tools. Build on what earlier steps made: change existing artifacts with update_artifact instead of starting over. Don't ask questions; the user is away, so choose sensible defaults. End with one short line that starts with \"Done:\" saying what you produced.";
    return { text: text, meta: { kind: "task", k: k + 1, n: steps.length, label: "Step " + (k + 1) + " of " + steps.length, title: s.title }, fast: true, ensemble: false };
  }
  const n = (j.iter || 0) + 1;
  const text = "Autopilot iteration " + n + ". Keep building: " + clip(j.goal, 1500) + (j.note ? "\n\nYour note from the last iteration: " + clip(j.note, 400) : "") +
    "\n\nThe current version (if there is one yet) is the newest artifact shown above. If there is none, write the first complete, working version. Otherwise make the single most valuable improvement now: a missing feature, a bug fix, polish, content, speed or mobile layout. Follow any direction the user gave in this chat. Don't ask questions; the user is away.\n\nReply in exactly this shape:\nChanged: one short line\nNext: one short line\nthen the COMPLETE updated file in one fenced code block (html for web pages and games, otherwise the right language). Always the whole file, never a diff or a placeholder. Novion saves it as the new version.";
  return { text: text, meta: { kind: "build", k: n, label: "Iteration " + n, title: j.note ? "Next: " + clip(j.note, 120) : "" }, fast: false, ensemble: true };
}

// Called by the engine when a chat turn asks for the next job step. Claims the job so only one runner works on it.
export async function jobClaim(env, user, convId) {
  await table(env);
  const t = Date.now();
  const j = await one(env, "SELECT * FROM jobs WHERE conv_id = ? AND user_id = ? AND status = 'running'", convId, user.id);
  if (!j) return null;
  if (j.lease_until && j.lease_until > t) return null;
  if (j.next_run && j.next_run > t + 5000) return null;
  const p = stepPrompt(j);
  if (!p) { await run(env, "UPDATE jobs SET status = 'done', lease_until = NULL, updated = ? WHERE id = ?", t, j.id); return null; }
  const r = await run(env, "UPDATE jobs SET lease_until = ?, updated = ? WHERE id = ? AND (lease_until IS NULL OR lease_until < ?)", t + LEASE_MS, t, j.id, t);
  if (!r.meta || r.meta.changes !== 1) return null;
  if (j.kind === "task") {
    const steps = parse(j.steps, []);
    if (steps[j.cur || 0]) { steps[j.cur || 0].status = "doing"; await run(env, "UPDATE jobs SET steps = ? WHERE id = ?", JSON.stringify(steps), j.id); }
  }
  return p;
}

// Called by the engine when a job step's turn is finished (after any hand-offs).
export async function jobAfterTurn(env, user, convId, res) {
  await table(env);
  const j = await one(env, "SELECT * FROM jobs WHERE conv_id = ? AND user_id = ?", convId, user.id);
  if (!j) return;
  const t = Date.now(), text = String(res.text || "");
  if (j.status !== "running") { await run(env, "UPDATE jobs SET lease_until = NULL, updated = ? WHERE id = ?", t, j.id); return; }
  if (!res.ok) {
    const fails = (j.fails || 0) + 1;
    const note = clip(String(res.error || "the step failed"), 200);
    if (fails >= MAX_FAILS) await run(env, "UPDATE jobs SET status = 'paused', fails = ?, note = ?, lease_until = NULL, updated = ? WHERE id = ?", fails, "Paused after " + fails + " failed tries: " + note, t, j.id);
    else await run(env, "UPDATE jobs SET fails = ?, lease_until = NULL, next_run = ?, updated = ? WHERE id = ?", fails, t + 60000 * fails, t, j.id);
    return;
  }
  if (j.kind === "task") {
    const steps = parse(j.steps, []), k = j.cur || 0;
    const m = text.match(/(?:^|\n)\s*\**Done:?\**:?\s*(.+)/i);
    if (steps[k]) { steps[k].status = "done"; steps[k].result = clip((m ? m[1] : text.split("\n").filter((x) => x.trim()).pop() || "").replace(/[*_`]/g, "").trim(), 160); }
    const nk = k + 1, fin = nk >= steps.length;
    await run(env, "UPDATE jobs SET steps = ?, cur = ?, iter = ?, fails = 0, status = ?, lease_until = NULL, next_run = ?, updated = ? WHERE id = ?", JSON.stringify(steps), nk, (j.iter || 0) + 1, fin ? "done" : "running", t + STEP_GAP_MS, t, j.id);
  } else {
    const nx = text.match(/(?:^|\n)\s*\**Next:?\**:?\s*(.+)/i);
    await run(env, "UPDATE jobs SET iter = ?, fails = 0, note = ?, lease_until = NULL, next_run = ?, updated = ? WHERE id = ?", (j.iter || 0) + 1, nx ? clip(nx[1].replace(/[*_`]/g, "").trim(), 300) : "", t + BUILD_GAP_MS, t, j.id);
  }
  await run(env, "UPDATE convs SET updated = ? WHERE id = ?", t, convId).catch(() => {});
}

// Cron: run the next step of one job nobody is watching.
export async function jobsDue(env, ctx) {
  await table(env);
  const t = Date.now();
  const rows = await all(env, "SELECT id, user_id, conv_id FROM jobs WHERE status = 'running' AND (next_run IS NULL OR next_run <= ?) AND (lease_until IS NULL OR lease_until < ?) ORDER BY next_run LIMIT 2", t, t);
  let n = 0;
  for (const r of rows) {
    const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", r.user_id);
    if (!user) { await run(env, "UPDATE jobs SET status = 'stopped' WHERE id = ?", r.id); continue; }
    const out = { closed: false, send() { return Promise.resolve(); }, close() {} };
    ctx.waitUntil(runTurn(env, user, { conv_id: r.conv_id, job_step: true }, out).catch((e) => console.log("job: " + (e && e.message))));
    if (++n >= 1) break;
  }
  return n;
}

// ---- routes -----------------------------------------------------------------------------
export async function jobRoutes(env, req, path, user) {
  await table(env);
  const m = req.method;
  if (path === "/api/jobs" && m === "GET") {
    const u = new URL(req.url), pid = u.searchParams.get("project"), kind = u.searchParams.get("kind");
    let sql = "SELECT * FROM jobs WHERE user_id = ?", args = [user.id];
    if (pid) { sql += " AND project_id = ?"; args.push(pid); }
    if (kind) { sql += " AND kind = ?"; args.push(kind); }
    const rows = await all(env, sql + " ORDER BY updated DESC LIMIT 100", ...args);
    return json({ jobs: rows.map(view) });
  }
  if (path.startsWith("/api/jobs/conv/") && m === "GET") {
    const j = await one(env, "SELECT * FROM jobs WHERE conv_id = ? AND user_id = ?", path.slice(15), user.id);
    return json({ job: view(j) });
  }
  if (m !== "POST") return err("Not found", 404);
  const b = await body(req);
  if (path === "/api/jobs/start") {
    const kind = b.kind === "build" ? "build" : "task";
    const goal = String(b.text || "").trim().slice(0, 6000);
    if (!goal) return err("Describe what Novion should " + (kind === "build" ? "build" : "do"), 400);
    if (user.guest) return err("Create a free account first (Settings → Account): Tasks and Autopilot run while you're away.", 403);
    const gate = await requireFeature(env, user, "background");
    if (gate) return gate;
    const q = await checkMessage(env, user).catch(() => null);
    if (q && !q.ok) return err(quotaText(q).replace(/\*\*/g, ""), 402);
    let projectId = b.project_id ? String(b.project_id) : null;
    if (projectId) { const p = await one(env, "SELECT id FROM projects WHERE id = ? AND user_id = ?", projectId, user.id); if (!p) projectId = null; }
    let title = "", steps = [];
    if (kind === "task") { const pl = await planSteps(env, user, goal); title = pl.title; steps = pl.steps.map((s) => ({ title: s, status: "todo" })); }
    if (!title) title = (await makeTitle(env, user.id, goal).catch(() => null)) || goal.slice(0, 50);
    const convId = uid("cv"), id = uid("jb"), t = now();
    await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", convId, user.id, projectId, (kind === "build" ? "Autopilot: " : "") + title, "auto", t, t, kind);
    await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'user', ?, ?)", convId, JSON.stringify({ text: goal, attachments: [] }), t);
    const intro = kind === "task"
      ? "I split this into **" + steps.length + " steps** and I'm working through them in order. Follow along here, or close the app: I keep going either way.\n\n" + steps.map((s, i) => (i + 1) + ". " + s.title).join("\n")
      : "**Autopilot is on.** The council builds the first version, then keeps improving it one iteration at a time until you press **Stop**. Send a message here any time to steer it.";
    await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", convId, JSON.stringify({ text: intro, tools: [] }), t + 1);
    await run(env, "INSERT INTO jobs (id, user_id, conv_id, project_id, kind, goal, title, status, steps, cur, iter, note, fails, lease_until, next_run, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 'running', ?, 0, 0, '', 0, NULL, ?, ?, ?)", id, user.id, convId, projectId, kind, goal, title, JSON.stringify(steps), t, t, t);
    return json({ ok: true, conv_id: convId, job: view(await one(env, "SELECT * FROM jobs WHERE id = ?", id)) });
  }
  const j = await one(env, "SELECT * FROM jobs WHERE (id = ? OR conv_id = ?) AND user_id = ?", String(b.id || ""), String(b.conv_id || ""), user.id);
  if (!j) return err("Job not found", 404);
  if (path === "/api/jobs/stop") {
    await run(env, "UPDATE jobs SET status = 'stopped', updated = ? WHERE id = ?", now(), j.id);
    await stopWork(env, user, { conv_id: j.conv_id }).catch(() => null);
    await run(env, "UPDATE jobs SET lease_until = NULL WHERE id = ?", j.id);
    const steps = parse(j.steps, []); let ch = false; for (const s of steps) if (s.status === "doing") { s.status = "todo"; ch = true; }
    if (ch) await run(env, "UPDATE jobs SET steps = ? WHERE id = ?", JSON.stringify(steps), j.id);
    return json({ ok: true, job: view(await one(env, "SELECT * FROM jobs WHERE id = ?", j.id)) });
  }
  if (path === "/api/jobs/resume") {
    const gate = await requireFeature(env, user, "background");
    if (gate) return gate;
    const fin = j.kind === "task" && (j.cur || 0) >= parse(j.steps, []).length;
    if (fin) return err("This task is finished. Start a new one to keep going.", 400);
    await run(env, "DELETE FROM stop_flags WHERE conv_id = ?", j.conv_id).catch(() => {});
    await run(env, "UPDATE jobs SET status = 'running', fails = 0, lease_until = NULL, next_run = ?, updated = ? WHERE id = ?", now(), now(), j.id);
    return json({ ok: true, job: view(await one(env, "SELECT * FROM jobs WHERE id = ?", j.id)) });
  }
  if (path === "/api/jobs/delete") {
    await run(env, "UPDATE jobs SET status = 'stopped' WHERE id = ?", j.id);
    await stopWork(env, user, { conv_id: j.conv_id }).catch(() => null);
    await env.DB.batch([env.DB.prepare("DELETE FROM msgs WHERE conv_id = ?").bind(j.conv_id), env.DB.prepare("DELETE FROM convs WHERE id = ? AND user_id = ?").bind(j.conv_id, user.id), env.DB.prepare("DELETE FROM jobs WHERE id = ?").bind(j.id)]);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

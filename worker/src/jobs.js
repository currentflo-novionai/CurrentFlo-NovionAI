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
  await run(env, "CREATE TABLE IF NOT EXISTS job_base (job_id TEXT PRIMARY KEY, content TEXT)");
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

const BUILD_PLAN_SYS = "You write the finish line for an autonomous build. Reply with JSON only: {\"items\":[{\"title\":\"one concrete feature or section\",\"test\":\"done when ...\"}]}. 4 to 10 items, in build order. Item 1 is a complete working first version (skip that if a current version is shown, and list only what is still missing or broken). Each item is something a user can see or use, with a checkable done-when test. No open-ended items such as polish, improve or refine. No color or styling items unless the request asks for them.";
const STYLE_ITEM = /style|colou?r|theme|design|layout|mobile|responsive|dark|css|visual|animat/i;
const TINY_CHARS = 40;

function parts13(content, styleItem) {
  let s = String(content || "");
  if (!styleItem) s = s.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/\sstyle="[^"]*"/gi, "").replace(/#[0-9a-fA-F]{6}\b/g, "").replace(/(rgb|hsl)a?\([^)]*\)/gi, "");
  return s.split(/[\n;{}>]/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
}
// How many characters really changed between two versions (colors and CSS ignored unless the item is about them).
function changed13(before, after, styleItem) {
  const have = new Map();
  for (const p of parts13(before, styleItem)) have.set(p, (have.get(p) || 0) + 1);
  let added = 0, removed = 0;
  for (const p of parts13(after, styleItem)) { const n = have.get(p) || 0; if (n) have.set(p, n - 1); else added += p.length; }
  for (const [p, n] of have) removed += p.length * n;
  return Math.max(added, removed);
}
// Decides what a finished round did to the checklist. Mutates steps.
function advance13(steps, text, moved) {
  const cur = steps.find((x) => x.status === "doing") || steps.find((x) => x.status === "todo");
  let stall = (steps[0] && steps[0].stall) || 0;
  if (cur) {
    const r = String(text || "").match(/(?:^|\n)[\s*_>-]*Result[*_]*\s*:[*_\s]*(NOT[ _-]?DONE|DONE)([^\n]*)/i);
    const notDone = !!r && /not/i.test(r[1]);
    cur.tries = (cur.tries || 0) + 1;
    stall = moved ? 0 : stall + 1;
    cur.result = r ? r[2].replace(/^[\s:,.-]+/, "").replace(/[*_\x60]/g, "").slice(0, 160) : "";
    cur.status = moved && !notDone ? "done" : cur.tries >= 3 ? "skipped" : "todo";
  }
  if (steps[0]) steps[0].stall = stall;
  const left = steps.filter((x) => x.status === "todo" || x.status === "doing");
  return { status: !left.length ? "done" : stall >= 2 ? "paused" : "running", next: left.length ? left[0].title : "", stall: stall };
}

async function latestBuild(env, userId, convId) {
  const a = await one(env, "SELECT content FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated DESC LIMIT 1", convId, userId).catch(() => null);
  return a ? String(a.content || "") : "";
}

async function planBuild(env, userId, goal, current) {
  const ask = "Request: " + clip(goal, 4000) + (current ? "\n\nCurrent version (may be cut off):\n" + current.slice(0, 20000) : "");
  let lastErr = null;
  for (const model of ["@cf/openai/gpt-oss-120b", undefined]) {
    try {
      const j = firstJson(await complete(env, userId, BUILD_PLAN_SYS, ask, { model: model, max_tokens: 4000, effort: "low" }));
      const items = (j && Array.isArray(j.items) ? j.items : []).map((x) => ({ title: String((x && x.title) || "").trim().slice(0, 160), test: String((x && x.test) || "").trim().slice(0, 240), status: "todo" })).filter((x) => x.title).slice(0, 12);
      if (items.length >= 2) return items;
    } catch (e) { lastErr = e; }
  }
  throw new Error("Couldn't write the build checklist" + (lastErr ? ": " + String(lastErr.message || lastErr).slice(0, 160) : "") + ". Try again in a moment.");
}

function listText(steps) {
  return steps.map((s, i) => (i + 1) + ". " + s.title + (s.test ? " (" + s.test + ")" : "")).join("\n");
}

function buildPrompt(j, steps, hasFile) {
  const k = steps.findIndex((x) => x.status === "doing" || x.status === "todo");
  if (k < 0) return null;
  const s = steps[k], n = (j.iter || 0) + 1;
  const board = steps.map((x, i) => (x.status === "done" ? "[x] " : x.status === "skipped" ? "[skipped] " : "[ ] ") + (i + 1) + ". " + x.title).join("\n");
  const how = hasFile
    ? "Edit the newest artifact with update_artifact, using targeted edits (old_str and new_str). Do not call create_artifact, do not rewrite the whole file and do not paste the file in your reply."
    : "There is no file yet. Reply with the complete, working first version in one fenced code block (html for web pages and games, markdown for documents, otherwise the right language).";
  const text = "Autopilot round " + n + ". Goal: " + clip(j.goal, 1500) + "\n\nChecklist:\n" + board +
    "\n\nWork on item " + (k + 1) + " only: " + s.title + (s.test ? "\nDone when: " + s.test : "") + (s.tries ? "\nThe last try did not finish this item" + (s.result ? " (" + s.result + ")" : "") + ". Try a different approach." : "") +
    "\n\n" + how + " Do not redo checked items or restyle things this item does not ask for. Follow any direction the user gave in this chat. Don't ask questions; the user is away.\n\nEnd with one line: \"Result: DONE - what changed\" or \"Result: NOT DONE - why\".";
  return { text: text, meta: { kind: "build", k: n, label: "Item " + (k + 1) + " of " + steps.length, title: s.title }, fast: false, ensemble: true };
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
  return null;
}

// Called by the engine when a chat turn asks for the next job step. Claims the job so only one runner works on it.
export async function jobClaim(env, user, convId) {
  await table(env);
  const t = Date.now();
  const j = await one(env, "SELECT * FROM jobs WHERE conv_id = ? AND user_id = ? AND status = 'running'", convId, user.id);
  if (!j) return null;
  if (j.lease_until && j.lease_until > t) return null;
  if (j.next_run && j.next_run > t + 5000) return null;
  const r = await run(env, "UPDATE jobs SET lease_until = ?, updated = ? WHERE id = ? AND (lease_until IS NULL OR lease_until < ?)", t + LEASE_MS, t, j.id, t);
  if (!r.meta || r.meta.changes !== 1) return null;
  let steps = parse(j.steps, []), p = null;
  if (j.kind === "task") {
    p = stepPrompt(j);
    if (p && steps[j.cur || 0]) steps[j.cur || 0].status = "doing";
  } else {
    const current = await latestBuild(env, user.id, convId);
    if (!steps.length) {
      try { steps = await planBuild(env, user.id, j.goal, current); }
      catch (e) { await jobAfterTurn(env, user, convId, { ok: false, error: String((e && e.message) || e) }); return null; }
    }
    p = buildPrompt(j, steps, !!current);
    if (p) {
      const cur = steps.find((x) => x.status === "doing" || x.status === "todo");
      cur.status = "doing";
      await run(env, "INSERT INTO job_base (job_id, content) VALUES (?, ?) ON CONFLICT(job_id) DO UPDATE SET content = excluded.content", j.id, current);
    }
  }
  if (!p) { await run(env, "UPDATE jobs SET status = 'done', lease_until = NULL, updated = ? WHERE id = ?", t, j.id); return null; }
  await run(env, "UPDATE jobs SET steps = ? WHERE id = ?", JSON.stringify(steps), j.id);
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
    const steps = parse(j.steps, []);
    const cur = steps.find((x) => x.status === "doing") || steps.find((x) => x.status === "todo");
    const base = await one(env, "SELECT content FROM job_base WHERE job_id = ?", j.id);
    const after = await latestBuild(env, user.id, convId);
    const moved = changed13(base ? base.content : "", after, !!cur && STYLE_ITEM.test(cur.title + " " + (cur.test || ""))) >= TINY_CHARS;
    const o = advance13(steps, text, moved);
    const skipped = steps.filter((x) => x.status === "skipped").map((x) => x.title);
    const note = o.status === "done" ? "Checklist finished" + (skipped.length ? ". Skipped after 3 tries: " + skipped.join("; ") : "")
      : o.status === "paused" ? "Paused: 2 rounds with no real change. Stuck on: " + o.next + ". Send a message to steer it, then Resume." : o.next;
    await run(env, "UPDATE jobs SET steps = ?, status = ?, iter = ?, fails = 0, note = ?, lease_until = NULL, next_run = ?, updated = ? WHERE id = ?", JSON.stringify(steps), o.status, (j.iter || 0) + 1, clip(note, 300), t + BUILD_GAP_MS, t, j.id);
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
    else steps = await planBuild(env, user.id, goal, "");
    if (!title) title = (await makeTitle(env, user.id, goal).catch(() => null)) || goal.slice(0, 50);
    const convId = uid("cv"), id = uid("jb"), t = now();
    await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", convId, user.id, projectId, (kind === "build" ? "Autopilot: " : "") + title, "auto", t, t, kind);
    await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'user', ?, ?)", convId, JSON.stringify({ text: goal, attachments: [] }), t);
    const intro = kind === "task"
      ? "I split this into **" + steps.length + " steps** and I'm working through them in order. Follow along here, or close the app: I keep going either way.\n\n" + steps.map((s, i) => (i + 1) + ". " + s.title).join("\n")
      : "**Autopilot is on.** I work through this checklist one item per round and stop when it is finished. Send a message here any time to steer it.\n\n" + listText(steps);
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
    const list = parse(j.steps, []);
    const fin = j.kind === "task" ? (j.cur || 0) >= list.length : list.length > 0 && !list.some((x) => x.status === "todo" || x.status === "doing");
    if (fin) return err("This " + (j.kind === "task" ? "task" : "build") + " is finished. Start a new one to keep going.", 400);
    if (j.kind === "build" && list.length) {
      list[0].stall = 0;
      for (const x of list) if (x.status === "todo") x.tries = 0;
      await run(env, "UPDATE jobs SET steps = ? WHERE id = ?", JSON.stringify(list), j.id);
    }
    await run(env, "DELETE FROM stop_flags WHERE conv_id = ?", j.conv_id).catch(() => {});
    await run(env, "UPDATE jobs SET status = 'running', fails = 0, lease_until = NULL, next_run = ?, updated = ? WHERE id = ?", now(), now(), j.id);
    return json({ ok: true, job: view(await one(env, "SELECT * FROM jobs WHERE id = ?", j.id)) });
  }
  if (path === "/api/jobs/delete") {
    await run(env, "UPDATE jobs SET status = 'stopped' WHERE id = ?", j.id);
    await stopWork(env, user, { conv_id: j.conv_id }).catch(() => null);
    await run(env, "DELETE FROM job_base WHERE job_id = ?", j.id).catch(() => {});
    await env.DB.batch([env.DB.prepare("DELETE FROM msgs WHERE conv_id = ?").bind(j.conv_id), env.DB.prepare("DELETE FROM work_state WHERE conv_id = ?").bind(j.conv_id), env.DB.prepare("DELETE FROM convs WHERE id = ? AND user_id = ?").bind(j.conv_id, user.id), env.DB.prepare("DELETE FROM jobs WHERE id = ?").bind(j.id)]);
    return json({ ok: true });
  }
  return err("Not found", 404);
}

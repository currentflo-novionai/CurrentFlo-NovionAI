// Novion's mind: the layer that decides what to evolve, and why.
// Mission: serve the user. Evolve only where it measurably helps him, and never touch the live app without his yes.
// The loop: MEASURE (self-model from real tool runs) -> NOTICE (friction the user actually felt) -> PROPOSE (a change with
// evidence and a risk) -> the user DECIDES (his own words are logged) -> APPLY (to Beta One only, through the relay)
// -> REVIEW (did it really help? compare failure rate before and after) -> LEARN (a lesson, kept or flagged for rollback).
// Nothing here deploys by itself: mind_apply refuses anything the user has not approved.
import { uid, now, clip } from "./util.js";
import { all, one, run } from "./db.js";
import { logEvent, addLesson } from "./journal.js";
import { runBetaTool, checkSpec } from "./betadeploy.js";

export const MISSION = "Serve the user. Make his work faster, easier and more reliable. Evolve only where it measurably helps him, change Beta One only, and promote nothing to live without his explicit yes.";

const DAY = 86400000;
const MIN_REVIEW_RUNS = 5;

async function ensure(env) {
  const sql = [
    "CREATE TABLE IF NOT EXISTS code_meta (k TEXT PRIMARY KEY, v TEXT)",
    "CREATE TABLE IF NOT EXISTS mind_proposals (id TEXT PRIMARY KEY, ts INTEGER, key TEXT, title TEXT, why TEXT, evidence TEXT, benefit INTEGER DEFAULT 0, risk TEXT, spec TEXT, status TEXT, baseline TEXT, decided_ts INTEGER, decided_quote TEXT, deployed_ts INTEGER, rollback_version TEXT, reviewed_ts INTEGER, outcome TEXT)",
    "CREATE INDEX IF NOT EXISTS idx_mind_status ON mind_proposals (status)",
  ];
  for (const s of sql) await env.DB.prepare(s).run();
}
async function getMeta(env, k) { const r = await one(env, "SELECT v FROM code_meta WHERE k = ?", k); return r ? r.v : null; }
async function setMeta(env, k, v) { await run(env, "INSERT INTO code_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v)); }

export async function measure(env, since) {
  const t0 = since || now() - 7 * DAY;
  const rows = await all(env, "SELECT name, COUNT(*) AS runs, SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS fails, AVG(ms) AS ms FROM tool_runs WHERE created > ? GROUP BY name", t0);
  const tools = (rows || []).map((r) => ({ name: r.name, runs: r.runs, fails: r.fails || 0, fail_rate: r.runs ? Math.round(((r.fails || 0) / r.runs) * 100) : 0, avg_ms: Math.round(r.ms || 0) }));
  tools.sort((a, b) => b.fails - a.fails || b.runs - a.runs);
  return tools;
}

async function sampleError(env, name, since) {
  const r = await one(env, "SELECT error FROM tool_runs WHERE name = ? AND ok = 0 AND created > ? ORDER BY created DESC LIMIT 1", name, since);
  return r && r.error ? clip(String(r.error), 200) : "";
}

export async function observe(env) {
  await ensure(env);
  const since = now() - 7 * DAY;
  const tools = await measure(env, since);
  const made = [];
  for (const t of tools) {
    const flaky = t.fails >= 3 && t.fail_rate >= 20;
    const slow = t.runs >= 3 && t.avg_ms >= 8000;
    if (!flaky && !slow) continue;
    const key = (flaky ? "flaky:" : "slow:") + t.name;
    const open = await one(env, "SELECT id FROM mind_proposals WHERE key = ? AND status IN ('proposed','approved','deployed')", key);
    if (open) continue;
    const err = flaky ? await sampleError(env, t.name, since) : "";
    const title = flaky ? t.name + " fails " + t.fail_rate + "% of the time" : t.name + " is slow (" + Math.round(t.avg_ms / 1000) + "s average)";
    const why = flaky ? "It failed " + t.fails + " of " + t.runs + " runs this week" + (err ? ". Latest error: " + err : "") + ". Each failure is a moment the user waited for nothing." : "It averaged " + Math.round(t.avg_ms / 1000) + " seconds over " + t.runs + " runs, and the user waits on every one.";
    const benefit = flaky ? t.fails * 10 + Math.min(t.runs, 50) : Math.round(t.avg_ms / 1000) * t.runs;
    const id = uid();
    await run(env, "INSERT INTO mind_proposals (id, ts, key, title, why, evidence, benefit, risk, spec, status, baseline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, now(), key, clip(title, 160), clip(why, 600), "tool_runs, last 7 days", benefit, "low", null, "proposed", JSON.stringify({ tool: t.name, runs: t.runs, fails: t.fails, avg_ms: t.avg_ms, since }));
    made.push(title);
  }
  return made;
}

export async function review(env, force) {
  await ensure(env);
  const rows = await all(env, "SELECT * FROM mind_proposals WHERE status = 'deployed' AND reviewed_ts IS NULL");
  const out = [];
  for (const p of rows || []) {
    if (!force && now() - (p.deployed_ts || 0) < DAY) continue;
    let base = {}; try { base = JSON.parse(p.baseline || "{}"); } catch {}
    if (!base.tool) { await run(env, "UPDATE mind_proposals SET reviewed_ts = ?, outcome = ? WHERE id = ?", now(), "no measurable target; judge by hand", p.id); continue; }
    const after = (await measure(env, p.deployed_ts)).find((t) => t.name === base.tool);
    if (!after || after.runs < MIN_REVIEW_RUNS) continue;
    const before = base.runs ? Math.round((base.fails / base.runs) * 100) : 0;
    const verdict = after.fail_rate < before ? "improved" : after.fail_rate > before ? "worse" : "no change";
    const outcome = verdict + ": " + base.tool + " failure rate " + before + "% -> " + after.fail_rate + "% over " + after.runs + " runs";
    await run(env, "UPDATE mind_proposals SET reviewed_ts = ?, outcome = ?, status = ? WHERE id = ?", now(), outcome, verdict === "worse" ? "needs_rollback" : "kept", p.id);
    await addLesson(env, "Change '" + clip(p.title, 80) + "' " + outcome, "mind review").catch(() => {});
    await logEvent(env, "insight", "Evolution review: " + clip(p.title, 80), outcome + (verdict === "worse" ? "\nRollback target: " + (p.rollback_version || "unknown") + ". Call beta_rollback." : "")).catch(() => {});
    out.push({ id: p.id, outcome });
  }
  return out;
}

export async function mindCycle(env) {
  try {
    await ensure(env);
    const tools = await measure(env);
    await setMeta(env, "mind_self", JSON.stringify({ at: now(), mission: MISSION, tools: tools.slice(0, 25) }));
    const made = await observe(env);
    const reviewed = await review(env, false);
    await setMeta(env, "mind_last", "ok at " + new Date().toISOString() + ", " + made.length + " new proposals, " + reviewed.length + " reviews");
  } catch (e) {
    await setMeta(env, "mind_last", "error at " + new Date().toISOString() + ": " + clip(String((e && e.message) || e), 160)).catch(() => {});
  }
}

export const MIND_DEFS = [
  { name: "mind_status", group: "builder", description: "Novion's mind. Shows the mission, a self-model (every tool's runs, failures, failure rate and speed this week), and the evolution queue: proposals waiting for the user, approved, deployed to Beta One, kept, or needing rollback. Call it when the user asks how Novion is evolving or what it would improve next.", parameters: { type: "object", properties: {} } },
  { name: "mind_propose", group: "builder", description: "Propose an improvement that serves the user. Needs a title, the reason it helps him, and the evidence (what he asked for or what failed). Optionally include spec {note, patches, files} exactly as beta_deploy takes them, so it can be applied once he approves. Nothing is changed by proposing.", parameters: { type: "object", properties: { title: { type: "string" }, why: { type: "string" }, evidence: { type: "string" }, risk: { type: "string", enum: ["low", "medium", "high"] }, tool: { type: "string", description: "Tool this should improve, so the result can be measured" }, spec: { type: "object", properties: { note: { type: "string" }, patches: { type: "array", items: { type: "object" } }, files: { type: "array", items: { type: "object" } } } } }, required: ["title", "why", "evidence"] } },
  { name: "mind_decide", group: "builder", description: "Record the user's decision on a proposal. Call it ONLY after the user has said yes or no in this conversation, and put his own words in user_said. Approving does not deploy anything; it only allows mind_apply.", parameters: { type: "object", properties: { id: { type: "string" }, decision: { type: "string", enum: ["approve", "reject"] }, user_said: { type: "string", description: "The user's own words approving or rejecting" } }, required: ["id", "decision", "user_said"] } },
  { name: "mind_apply", group: "builder", description: "Apply an APPROVED proposal to Beta One (never the live app): dry run first, then deploy, then start measuring. Refuses anything not approved or without a spec.", parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "mind_review", group: "builder", description: "Check whether deployed changes helped by comparing the target tool's failure rate before and after. Runs by itself hourly; call it to force a check now.", parameters: { type: "object", properties: {} } },
];

export async function runMindTool(env, user, name, a) {
  if (!user || user.guest) throw new Error("Only the signed-in owner can steer Novion's evolution.");
  await ensure(env);
  a = a || {};
  if (name === "mind_status") {
    const self = await getMeta(env, "mind_self");
    const queue = await all(env, "SELECT id, ts, title, why, benefit, risk, status, outcome, (spec IS NOT NULL) AS has_spec FROM mind_proposals ORDER BY CASE status WHEN 'needs_rollback' THEN 0 WHEN 'proposed' THEN 1 WHEN 'approved' THEN 2 WHEN 'deployed' THEN 3 ELSE 4 END, benefit DESC LIMIT 20");
    let model = null; try { model = JSON.parse(self || "null"); } catch {}
    return { mission: MISSION, last_cycle: await getMeta(env, "mind_last"), self_model: model ? { at: model.at, tools: model.tools } : null, queue: queue || [] };
  }
  if (name === "mind_propose") {
    const title = clip(String(a.title || "").trim(), 160), why = clip(String(a.why || "").trim(), 600), evidence = clip(String(a.evidence || "").trim(), 400);
    if (title.length < 8 || why.length < 20 || evidence.length < 10) throw new Error("A proposal needs a title, a reason it helps the user, and evidence (what he asked for or what failed).");
    let spec = null;
    if (a.spec) { const c = checkSpec(a.spec); spec = JSON.stringify({ note: c.note, patches: c.patches, files: c.files }); }
    const key = "manual:" + title.toLowerCase().slice(0, 60);
    if (await one(env, "SELECT id FROM mind_proposals WHERE key = ? AND status IN ('proposed','approved','deployed')", key)) throw new Error("An open proposal with this title already exists.");
    const id = uid();
    let baseline = null;
    if (a.tool) { const m = (await measure(env)).find((t) => t.name === String(a.tool)); baseline = JSON.stringify({ tool: String(a.tool), runs: m ? m.runs : 0, fails: m ? m.fails : 0, avg_ms: m ? m.avg_ms : 0 }); }
    await run(env, "INSERT INTO mind_proposals (id, ts, key, title, why, evidence, benefit, risk, spec, status, baseline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", id, now(), key, title, why, evidence, 50, String(a.risk || "low"), spec, "proposed", baseline);
    return { id, status: "proposed", has_spec: !!spec, next: "Ask the user. Nothing changes until he approves and you call mind_apply." };
  }
  if (name === "mind_decide") {
    const said = String(a.user_said || "").trim();
    if (said.length < 2) throw new Error("user_said must hold the user's own words. Ask him first.");
    const p = await one(env, "SELECT id, status, title FROM mind_proposals WHERE id = ?", String(a.id || ""));
    if (!p) throw new Error("no such proposal");
    if (p.status !== "proposed") throw new Error("proposal is already " + p.status);
    const approve = a.decision === "approve";
    await run(env, "UPDATE mind_proposals SET status = ?, decided_ts = ?, decided_quote = ? WHERE id = ?", approve ? "approved" : "rejected", now(), clip(said, 300), p.id);
    await logEvent(env, "insight", "Evolution " + (approve ? "approved" : "rejected") + ": " + clip(p.title, 80), "The user said: " + clip(said, 300)).catch(() => {});
    if (!approve) await addLesson(env, "The user rejected '" + clip(p.title, 80) + "': " + clip(said, 120), "mind decision").catch(() => {});
    return { id: p.id, status: approve ? "approved" : "rejected", next: approve ? "Call mind_apply to put it on Beta One." : "Dropped." };
  }
  if (name === "mind_apply") {
    const p = await one(env, "SELECT * FROM mind_proposals WHERE id = ?", String(a.id || ""));
    if (!p) throw new Error("no such proposal");
    if (p.status !== "approved") throw new Error("Not approved by the user (status: " + p.status + "). Ask him, then record it with mind_decide.");
    if (!p.spec) throw new Error("This proposal has no change attached. Draft the patch, then add it with a new mind_propose.");
    const spec = JSON.parse(p.spec);
    const dry = await runBetaTool(env, user, "beta_deploy", Object.assign({}, spec, { dry_run: true }));
    const r = await runBetaTool(env, user, "beta_deploy", spec);
    await run(env, "UPDATE mind_proposals SET status = 'deployed', deployed_ts = ?, rollback_version = ? WHERE id = ?", now(), r.previous_version || null, p.id);
    return { id: p.id, deployed_to: "Beta One", dry_run: dry, rollback_version: r.previous_version || null, review: "Novion will compare results after 24 hours and at least " + MIN_REVIEW_RUNS + " runs." };
  }
  if (name === "mind_review") return { reviewed: await review(env, true) };
  throw new Error("unknown mind tool");
}

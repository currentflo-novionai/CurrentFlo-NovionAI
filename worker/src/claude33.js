// Novion v33: two more Claude Code habits.
// 1. Steering: a message sent while Novion is working is queued and read at its next step, so the user can redirect
//    a long job without stopping it.
// 2. Plan mode: Novion reads and researches, then shows a plan (present_plan) and waits for "Build it" before it changes
//    anything.
// House rule: no template literals.
import { all, one, run } from "./db.js";
import { now } from "./util.js";

// ---- 1. steering -------------------------------------------------------------------------------------------------------
const STEER33 = "CREATE TABLE IF NOT EXISTS steer33 (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT, user_id TEXT, text TEXT, created INTEGER, taken INTEGER DEFAULT 0)";
// POST /api/steer {conv_id, text}: { ok, id } while a reply is working, { late: true } when it has already finished.
export async function steerPost33(env, user, b) {
  const convId = String((b && b.conv_id) || "");
  const text = String((b && b.text) || "").trim().slice(0, 4000);
  if (!convId || !text) return { error: "Nothing to send." };
  const conv = await one(env, "SELECT id FROM convs WHERE id = ? AND user_id = ?", convId, user.id);
  if (!conv) return { error: "That chat wasn't found." };
  const last = await one(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1", convId);
  let c = {}; try { c = JSON.parse((last && last.content) || "{}"); } catch (e) {}
  if (!last || !c.pending) return { late: true };
  await run(env, STEER33);
  const r = await run(env, "INSERT INTO steer33 (conv_id, user_id, text, created, taken) VALUES (?, ?, ?, ?, 0)", convId, user.id, text, now());
  return { ok: true, id: r && r.meta ? r.meta.last_row_id : null };
}
// The engine takes queued messages at each step. Returns [{id, text}] and marks them taken.
export async function takeSteers33(env, convId, userId) {
  if (!convId) return [];
  const rows = await all(env, "SELECT id, text FROM steer33 WHERE conv_id = ? AND user_id = ? AND taken = 0 ORDER BY id LIMIT 5", convId, userId).catch(() => []);
  if (!rows.length) return [];
  for (const r of rows) await run(env, "UPDATE steer33 SET taken = 1 WHERE id = ?", r.id).catch(() => {});
  return rows.map((r) => ({ id: r.id, text: String(r.text || "") }));
}
export function steerMsg33(text) {
  return "(The user sent this while you were working. It is from the user: take it into account now, and change course if it asks you to.)\n" + text;
}

// ---- 2. plan mode -------------------------------------------------------------------------------------------------------
// Only tools that read or try things in a sandbox stay available while planning; nothing that changes files, apps or devices.
export const PLAN_KEEP33 = /^(read_artifact|web_search|web_fetch|search_chats|recall_memory|community_find|api_catalog|toolbox|run_code|run_project|use_skill|device_(read|read_many|tree|ls|list|glob|grep|outline|changes))$/;
export const PLAN_DEF33 = {
  name: "present_plan",
  description: "Plan mode only: show the user your plan and wait for approval. Call it once the plan is ready, after reading whatever you need. The user sees it with Build it and Change it buttons; nothing is built until they approve.",
  parameters: { type: "object", properties: {
    summary: { type: "string", description: "What you will build or change, in one or two sentences" },
    steps: { type: "array", items: { type: "string" }, description: "The steps in order, each a short line: which files you will create or change and how you will test it" },
    questions: { type: "array", items: { type: "string" }, description: "Optional: decisions the user should make before you start" }
  }, required: ["summary", "steps"] }
};
export const PLAN_NOTE33 = "## Plan mode\nThe user turned on Plan mode, so do not create or change any files yet. Read what you need (read_artifact, web_search), think the job through, then call present_plan with a short summary, the steps you will take (the files you will create or change, and how you will test them) and any questions. After present_plan, reply with one or two sentences and stop: the user approves the plan with Build it, or asks for changes.";
export function normPlan33(a) {
  const strs = (v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split("\n") : []).map((s) => String(typeof s === "object" && s ? (s.step || s.content || s.text || s.title || "") : s).replace(/^\s*(\d+[.)]|[-*])\s*/, "").replace(/\s+/g, " ").trim().slice(0, 300)).filter(Boolean);
  return { summary: String((a && (a.summary || a.goal || a.title)) || "").replace(/\s+/g, " ").trim().slice(0, 600), steps: strs(a && (a.steps || a.plan)).slice(0, 15), questions: strs(a && a.questions).slice(0, 5) };
}
export function planText33(p) {
  if (!p || !p.steps) return "";
  return "[Plan shown to the user for approval]\n" + (p.summary ? p.summary + "\n" : "") + p.steps.map((s, i) => (i + 1) + ". " + s).join("\n") + (p.questions && p.questions.length ? "\nOpen questions: " + p.questions.join(" ") : "") + "\n[If the user approves it, start by putting these steps in your todo_write list, then build it.]";
}

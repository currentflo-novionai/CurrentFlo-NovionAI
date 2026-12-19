// Novion v32: three Claude Code habits.
// 1. A live task list (todo_write): the model shows its plan as a checklist the user watches, and may not stop with open items.
// 2. Checkpoints: before a reply first changes a file, the chat's file versions are noted, so the user can undo (and redo)
//    everything that reply changed.
// 3. Project notes: NOVION.md (or CLAUDE.md / AGENTS.md) in a chat's files is read into every turn.
// House rule: no template literals.
import { all, one, run } from "./db.js";
import { now, clip } from "./util.js";

// ---- 1. task list -------------------------------------------------------------------------------------------------
export const TODO_DEF32 = {
  name: "todo_write",
  description: "Show and update a task list that the user watches live (like Claude Code's to-do list). Use it for work with 3 or more distinct steps: a project, a multi-part request, a long research or build job. Skip it for a quick answer. Send the WHOLE list every time: todos is [{content, status}] with status pending, in_progress or completed. Write it first, keep exactly one item in_progress while you work on it, mark each item completed as soon as it is done and checked (not all at the end), and add items you discover. Before you finish, every item must be completed, or removed if it turned out to be unnecessary.",
  parameters: { type: "object", properties: { todos: { type: "array", description: "The full list, in order", items: { type: "object", properties: { content: { type: "string", description: "The step in a few words, e.g. Write the CSV export" }, status: { type: "string", enum: ["pending", "in_progress", "completed"] } }, required: ["content", "status"] } } }, required: ["todos"] }
};
const ST32 = { completed: "completed", complete: "completed", done: "completed", finished: "completed", checked: "completed", in_progress: "in_progress", "in-progress": "in_progress", "in progress": "in_progress", doing: "in_progress", active: "in_progress", working: "in_progress", started: "in_progress" };
export function normTodos32(a) {
  let list = a && (a.todos != null ? a.todos : a.items != null ? a.items : a.tasks);
  if (typeof list === "string") { try { list = JSON.parse(list); } catch (e) { list = list.split("\n").map((s) => ({ content: s.replace(/^\s*[-*\d.)\]\[x ]+/i, ""), status: /^\s*[-*]?\s*\[x\]/i.test(s) ? "completed" : "pending" })); } }
  if (!Array.isArray(list)) list = [];
  const out = [];
  for (const x of list) {
    const it = typeof x === "string" ? { content: x } : (x || {});
    const content = String(it.content || it.task || it.title || it.text || it.step || it.activeForm || "").replace(/\s+/g, " ").trim().slice(0, 140);
    if (!content) continue;
    const st = ST32[String(it.status || "").trim().toLowerCase()] || "pending";
    out.push({ content: content, status: st });
    if (out.length >= 20) break;
  }
  // only one item may be in progress at a time: the first one wins
  let seen = false;
  for (const t of out) { if (t.status !== "in_progress") continue; if (seen) t.status = "pending"; seen = true; }
  return out;
}
export function todoResult32(list) {
  const done = list.filter((t) => t.status === "completed").length;
  const cur = list.find((t) => t.status === "in_progress");
  return { ok: true, done: done, total: list.length, working_on: cur ? cur.content : null, note: list.length ? "The user sees this list. Mark each item completed as soon as it is done; send the whole list each time." : "The task list is cleared." };
}
// The automatic check when the model tries to finish while its own list still has open items.
export function todoNudge32(list, text) {
  if (!Array.isArray(list) || !list.length) return "";
  const t = String(text || "").trim();
  if (t.length < 500 && /\?\s*$/.test(t)) return ""; // it is asking the user something
  const open = list.filter((x) => x.status !== "completed");
  if (!open.length) return "";
  return "Your task list still has unfinished items: " + open.map((x) => x.content).join("; ") + ". Do them now with your tools and mark each one completed with todo_write as you finish it. If an item turned out to be unnecessary, remove it from the list with todo_write and say why in your reply.";
}

// ---- 2. checkpoints ---------------------------------------------------------------------------------------------------
export const FILE_TOOLS32 = /^(write_files|edit_files|update_artifact|create_artifact|project_files|build_app|github_import)$/;
const TRASH32 = "CREATE TABLE IF NOT EXISTS artifact_trash32 (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, row TEXT, created INTEGER)";
const VERS32 = "CREATE TABLE IF NOT EXISTS artifact_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, artifact_id TEXT, user_id TEXT, version INTEGER, content TEXT, created INTEGER)";
export async function snapshot32(env, userId, convId) {
  const rows = await all(env, "SELECT id, version FROM artifacts WHERE conv_id = ? AND user_id = ? LIMIT 400", convId, userId);
  const files = {};
  for (const r of rows) files[r.id] = Number(r.version) || 1;
  return { at: Date.now(), files: files };
}
// Puts every file of the chat back to the versions in snap. Files that did not exist then go to a trash table
// (so a redo can bring them back); trashed files that existed then come back.
export async function restoreTo32(env, userId, convId, snap) {
  const want = (snap && snap.files) || {};
  await run(env, TRASH32);
  await run(env, VERS32);
  const done = { restored: [], removed: [], back: [], missing: [] };
  const trashed = await all(env, "SELECT id, row FROM artifact_trash32 WHERE conv_id = ? AND user_id = ?", convId, userId).catch(() => []);
  for (const t of trashed) {
    if (want[t.id] == null) continue;
    let r = null; try { r = JSON.parse(t.row); } catch (e) {}
    if (!r || !r.id) continue;
    await run(env, "INSERT OR REPLACE INTO artifacts (id, user_id, conv_id, title, type, language, content, version, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", r.id, userId, convId, r.title, r.type, r.language, r.content, r.version || 1, r.created || now(), now());
    await run(env, "DELETE FROM artifact_trash32 WHERE id = ? AND user_id = ?", t.id, userId);
    done.back.push(r.title);
  }
  const cur = await all(env, "SELECT id, user_id, conv_id, title, type, language, content, version, created, updated FROM artifacts WHERE conv_id = ? AND user_id = ? LIMIT 400", convId, userId);
  for (const a of cur) {
    const v = want[a.id];
    if (v == null) {
      await run(env, "INSERT OR REPLACE INTO artifact_trash32 (id, user_id, conv_id, row, created) VALUES (?, ?, ?, ?, ?)", a.id, userId, convId, JSON.stringify(a), now());
      await run(env, "DELETE FROM artifacts WHERE id = ? AND user_id = ?", a.id, userId);
      done.removed.push(a.title);
      continue;
    }
    if (Number(a.version) === Number(v)) continue;
    const old = await one(env, "SELECT content FROM artifact_versions WHERE artifact_id = ? AND user_id = ? AND version = ? ORDER BY id DESC LIMIT 1", a.id, userId, Number(v));
    if (!old) { done.missing.push(a.title); continue; }
    await run(env, "INSERT INTO artifact_versions (artifact_id, user_id, version, content, created) VALUES (?, ?, ?, ?, ?)", a.id, userId, Number(a.version) || 1, a.content || "", now());
    await run(env, "UPDATE artifacts SET content = ?, version = ?, updated = ? WHERE id = ? AND user_id = ?", old.content, (Number(a.version) || 1) + 1, now(), a.id, userId);
    done.restored.push(a.title);
  }
  return done;
}
// POST /api/msgs/undo {msg_id, action: "undo" | "redo"}
export async function undoMsg32(env, user, b) {
  const id = Number(b && b.msg_id) || 0;
  const act = String((b && b.action) || "undo") === "redo" ? "redo" : "undo";
  const row = await one(env, "SELECT m.id, m.conv_id, m.content FROM msgs m JOIN convs c ON c.id = m.conv_id WHERE m.id = ? AND c.user_id = ? AND m.role = 'assistant'", id, user.id);
  if (!row) return { error: "That reply wasn't found." };
  let c = {}; try { c = JSON.parse(row.content || "{}"); } catch (e) {}
  if (c.pending) return { error: "This reply is still working. Undo it once it has finished." };
  if (!c.ck32) return { error: "This reply has no saved file changes to undo." };
  if (act === "undo" && c.undone32) return { error: "These changes were already undone." };
  if (act === "redo" && !c.undone32) return { error: "There is nothing to redo." };
  const before = await snapshot32(env, user.id, row.conv_id);
  const res = await restoreTo32(env, user.id, row.conv_id, act === "undo" ? c.ck32 : c.undone32.redo);
  if (act === "undo") c.undone32 = { at: Date.now(), redo: before, restored: res.restored.length, removed: res.removed.length };
  else delete c.undone32;
  await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(c), id);
  return { ok: true, state: act === "undo" ? "undone" : "redone", restored: res.restored, removed: res.removed, brought_back: res.back, missing: res.missing };
}

// ---- 3. project notes -------------------------------------------------------------------------------------------------
const NOTE_FILES32 = ["NOVION.md", "CLAUDE.md", "AGENTS.md"];
export async function notesBlock32(env, userId, convId) {
  if (!convId) return "";
  const rows = await all(env, "SELECT title, content FROM artifacts WHERE conv_id = ? AND user_id = ? AND title IN ('NOVION.md', 'CLAUDE.md', 'AGENTS.md') ORDER BY updated DESC LIMIT 3", convId, userId).catch(() => []);
  if (!rows.length) return "";
  rows.sort((x, y) => NOTE_FILES32.indexOf(x.title) - NOTE_FILES32.indexOf(y.title));
  const r = rows[0];
  const body = String(r.content || "").trim();
  if (!body) return "";
  return "## Project notes (" + r.title + ")\nThe user's standing instructions for this project, from " + r.title + " in this chat's files. Follow them in every turn; when the user sets a new rule for the project, add it to this file with edit_files.\n" + clip(body, 6000);
}

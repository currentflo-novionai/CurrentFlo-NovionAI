// Ensemble brain: after the helper models in an ensemble reason about a request, a cheap model pulls out small reusable
// insights (techniques that worked, facts they established, mistakes they caught, preferences the user showed) and
// saves them. Later chats get the relevant ones in the system prompt, so the main model keeps learning from the others.
// House rule: no template literals.
import { complete, firstJson } from "./llm.js";
import { all, one, run } from "./db.js";

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS ens_brain (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, insight TEXT, tags TEXT, source TEXT, uses INTEGER DEFAULT 0, created INTEGER)");
  await run(env, "CREATE INDEX IF NOT EXISTS ens_brain_user ON ens_brain(user_id, id)");
  ready = true;
}
const STOP = new Set("the a an and or but to of in on for with is are was be it this that what how why can you i me my your do does just make about from when then than have has not will would should could into out use using get they them their there here also very more most some any all".split(" "));
function words(s) { return Array.from(new Set(String(s || "").toLowerCase().match(/[a-z0-9][a-z0-9+#.-]{2,}/g) || [])).filter(function (w) { return !STOP.has(w); }).slice(0, 40); }

const DISTILL = "You maintain the long-term brain of an AI assistant. Several helper AI models just worked on a user's request; their reasoning is below. Pull out at most 3 small, reusable insights worth remembering for future conversations: a technique or approach that worked, a fact they established that will stay true, a mistake one of them caught, or a preference the user showed. Skip anything that only matters for this one request, anything uncertain or contradicted between helpers, small talk, and private details (passwords, keys, account numbers, health, addresses). Each insight is one sentence under 30 words, written as general guidance. Reply with JSON only: {\"insights\":[{\"text\":\"...\",\"tags\":\"3-6 lowercase keywords\"}]} or {\"insights\":[]}.";

export async function learnFromEnsemble(env, user, ask, notes) {
  ask = String(ask || "").trim();
  if (ask.length < 25 || !notes) return 0;
  await tables(env);
  const out = await complete(env, user.id, DISTILL, "User's request:\n" + ask.slice(0, 3000) + "\n\nHelper reasoning:\n" + String(notes).slice(0, 14000), { max_tokens: 600, effort: "low" });
  const j = firstJson(out);
  const list = j && Array.isArray(j.insights) ? j.insights.slice(0, 3) : [];
  if (!list.length) return 0;
  const recent = await all(env, "SELECT insight FROM ens_brain WHERE user_id = ? ORDER BY id DESC LIMIT 300", user.id);
  let added = 0;
  for (const it of list) {
    const text = String((it && it.text) || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (text.length < 12) continue;
    const w = words(text);
    const dup = recent.some(function (r) { const rw = words(r.insight); const same = w.filter(function (x) { return rw.indexOf(x) >= 0; }).length; return same >= Math.max(3, Math.ceil(w.length * 0.6)); });
    if (dup) continue;
    await run(env, "INSERT INTO ens_brain (user_id, insight, tags, source, uses, created) VALUES (?, ?, ?, 'ensemble', 0, ?)", user.id, text, String((it && it.tags) || "").toLowerCase().slice(0, 120), Date.now());
    recent.unshift({ insight: text }); added++;
  }
  await run(env, "DELETE FROM ens_brain WHERE user_id = ? AND id NOT IN (SELECT id FROM ens_brain WHERE user_id = ? ORDER BY uses DESC, id DESC LIMIT 400)", user.id, user.id).catch(function () {});
  return added;
}

export async function brainNotes(env, user, ask) {
  await tables(env);
  const rows = await all(env, "SELECT id, insight, tags, uses FROM ens_brain WHERE user_id = ? ORDER BY id DESC LIMIT 400", user.id);
  if (!rows.length) return "";
  const w = words(ask);
  if (!w.length) return "";
  const scored = rows.map(function (r) {
    const hay = (r.insight + " " + (r.tags || "")).toLowerCase();
    let s = 0; for (const x of w) if (hay.indexOf(x) >= 0) s += 1;
    return { r: r, s: s + Math.min(r.uses || 0, 10) * 0.05 };
  }).filter(function (x) { return x.s >= 1; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 8);
  if (!scored.length) return "";
  const ids = scored.map(function (x) { return x.r.id; });
  await run(env, "UPDATE ens_brain SET uses = uses + 1 WHERE id IN (" + ids.map(function () { return "?"; }).join(",") + ")", ...ids).catch(function () {});
  return "\n\n## Lessons from your council of models\nDistilled from earlier helper-model reasoning on similar requests. Use them when they fit; ignore any that don't apply or that conflict with the user's current instructions.\n" + scored.map(function (x) { return "- " + x.r.insight; }).join("\n");
}

function res(o, s) { return new Response(JSON.stringify(o), { status: s || 200, headers: { "content-type": "application/json", "cache-control": "no-store" } }); }
export async function brainApi(env, req, path, user, m) {
  await tables(env);
  if (path === "/api/brain" && m === "GET") {
    const rows = await all(env, "SELECT id, insight, tags, uses, created FROM ens_brain WHERE user_id = ? ORDER BY id DESC LIMIT 400", user.id);
    return res({ insights: rows });
  }
  let b = {}; try { b = await req.json(); } catch (e) {}
  if (path === "/api/brain/delete" && m === "POST") { await run(env, "DELETE FROM ens_brain WHERE id = ? AND user_id = ?", Number(b.id) || 0, user.id); return res({ ok: true }); }
  if (path === "/api/brain/add" && m === "POST") {
    const text = String(b.text || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (text.length < 5) return res({ error: "Write the lesson first" }, 400);
    await run(env, "INSERT INTO ens_brain (user_id, insight, tags, source, uses, created) VALUES (?, ?, '', 'you', 0, ?)", user.id, text, Date.now());
    return res({ ok: true });
  }
  if (path === "/api/brain/clear" && m === "POST") { await run(env, "DELETE FROM ens_brain WHERE user_id = ?", user.id); return res({ ok: true }); }
  const n = await one(env, "SELECT COUNT(*) AS n FROM ens_brain WHERE user_id = ?", user.id);
  return res({ error: "Not found", count: n ? n.n : 0 }, 404);
}

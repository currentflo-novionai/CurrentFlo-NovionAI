// Learning journal for the self-study loop (codestudy.js).
// It keeps an in-depth, searchable record of what Novion notices while it watches how the engineer changes the code:
// one journal entry per code change and per engineer note, running habit counters, and lessons.
// The rules below work with no AI at all, so the journal keeps filling even when the daily AI allowance is used up;
// when the AI is back, entries marked ai_pending get a second, deeper reading.
// Access: the signed-in owner gets the study_* tools; the HTTP routes need the STUDY_KEY header. Nothing here edits or deploys code.
import { json, err, body, sha256, clip } from "./util.js";
import { all, one, run } from "./db.js";

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS code_meta (k TEXT PRIMARY KEY, v TEXT)",
  "CREATE TABLE IF NOT EXISTS code_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, note TEXT, studied INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS code_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, path TEXT, added INTEGER, removed INTEGER, excerpt TEXT, studied INTEGER DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS code_lessons (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, text TEXT, basis TEXT)",
  "CREATE TABLE IF NOT EXISTS code_journal (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, kind TEXT, path TEXT, title TEXT, body TEXT, tags TEXT, confidence REAL, source TEXT, ref TEXT, ai_pending INTEGER DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS code_journal_ts ON code_journal(ts)",
  "CREATE TABLE IF NOT EXISTS code_patterns (tag TEXT PRIMARY KEY, label TEXT, n INTEGER DEFAULT 0, first_ts INTEGER, last_ts INTEGER, example TEXT)",
];
let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  ready = true;
}
async function getMeta(env, k) { const r = await one(env, "SELECT v FROM code_meta WHERE k = ?", k); return r ? r.v : null; }
async function setMeta(env, k, v) { await run(env, "INSERT INTO code_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v)); }

// ---- What the rules look for. Each habit has a tag, a plain-English label and the lesson it teaches.
const HABITS = [
  { tag: "additive", label: "Adds new code without deleting existing lines", lesson: "Prefer additive patches: add new lines and modules instead of rewriting code that already works.", on: (c) => c.removed === 0 && c.added > 0 },
  { tag: "surgical", label: "Small targeted edit (fewer than 15 changed lines)", lesson: "Keep each patch small and targeted so one change is easy to verify and to undo.", on: (c) => c.added + c.removed > 0 && c.added + c.removed < 15 },
  { tag: "large-batch", label: "Large batch of changes (120+ changed lines)", lesson: "", on: (c) => c.added + c.removed >= 120 },
  { tag: "new-module", label: "Puts a feature in a brand-new module file", lesson: "Build a new feature in its own module file and wire it in with a small patch.", on: (c) => /\(new module\)/.test(c.excerpt || "") },
  { tag: "error-guard", label: "Wraps new calls so a failure cannot break the main flow", lesson: "Wrap new calls in try/catch or .catch so a failure in new code can never break the existing flow.", re: /(\.catch\(|\btry \{|\bcatch \()/ },
  { tag: "idempotent-schema", label: "Creates tables and indexes only if they do not exist", lesson: "Create tables and indexes with IF NOT EXISTS so a change is safe to run twice.", re: /CREATE (TABLE|INDEX) IF NOT EXISTS/ },
  { tag: "route", label: "Adds or changes an HTTP route", lesson: "Wire a new route with one guarded line in the main fetch handler and keep its logic in its own module.", re: /\bpath (===|!==)|path\.startsWith\(/ },
  { tag: "tool-def", label: "Defines or registers an AI tool", lesson: "Give every new tool a clear name, a one-line description and a typed parameters object, then register it in one place.", re: /\bname: "[a-z_]{3,}"/ },
  { tag: "import-wiring", label: "Changes module imports and their call sites", lesson: "Land the import and the call site in the same patch so module wiring never half-applies.", re: /^import / },
  { tag: "auth-guard", label: "Adds a key, sign-in or ownership check", lesson: "Put the key or sign-in check first in any new route and answer 404 when it fails.", re: /(sameKey|STUDY_KEY|x-study-key|currentUser|isOwner|\bunseal\(|Bearer )/ },
  { tag: "prompt-edit", label: "Edits instructions the AI reads", lesson: "Write prompt changes as short, specific bullet rules and say exactly when each applies.", re: /^"- |^'- |\bplaybook\b/i },
  { tag: "bounded-output", label: "Caps sizes, row counts or time", lesson: "Cap sizes, row counts and run time on anything new (slice, LIMIT, MAX constants, timeouts).", re: /(\.slice\(0, ?\d+\)|LIMIT \d+|\bMAX_[A-Z_]+|setTimeout|Promise\.race)/ },
  { tag: "bound-sql", label: "Uses bound parameters in SQL", lesson: "Pass SQL values as bound parameters (?), never by joining strings.", re: /(\.bind\(|run\(env, "[^"]*\?|one\(env, "[^"]*\?|all\(env, "[^"]*\?)/ },
  { tag: "ui-change", label: "Changes the front end", lesson: "", pathRe: /^client\// },
  { tag: "verify-step", label: "Adds a check, assert or test", lesson: "Add a check next to the change (assert, health route, test row) so success can be seen, not assumed.", re: /(\bassert\b|selftest|\bverify\b|health|console\.log\()/ },
];

function splitExcerpt(excerpt) {
  const add = [], rem = [];
  String(excerpt || "").split("\n").forEach((l) => {
    if (l.indexOf("+ ") === 0) add.push(l.slice(2));
    else if (l.indexOf("- ") === 0) rem.push(l.slice(2));
  });
  return { add, rem };
}

// Read one change with the rules. Returns tags, matched example lines and the in-depth write-up.
export function readChange(c) {
  const sp = splitExcerpt(c.excerpt);
  const tags = [], examples = {};
  HABITS.forEach((h) => {
    let hit = false, ex = "";
    if (h.on) hit = !!h.on(c);
    else if (h.pathRe) hit = h.pathRe.test(String(c.path || ""));
    else if (h.re) {
      const line = sp.add.find((l) => h.re.test(l.trim()));
      if (line) { hit = true; ex = line.trim().slice(0, 160); }
    }
    if (hit) { tags.push(h.tag); if (ex) examples[h.tag] = ex; }
  });
  const total = c.added + c.removed;
  const shape = c.removed === 0 ? "pure addition" : c.added === 0 ? "pure removal" : c.removed * 3 < c.added ? "mostly additive edit" : "in-place edit";
  const size = total < 15 ? "small" : total < 120 ? "medium" : "large";
  const labels = tags.map((t) => (HABITS.find((h) => h.tag === t) || {}).label).filter(Boolean);
  const lines = [];
  lines.push("What changed: " + c.path + " got " + c.added + " added and " + c.removed + " removed lines (" + size + " " + shape + ").");
  if (labels.length) lines.push("What it touches / how it was done:\n- " + labels.join("\n- "));
  const intent = [];
  if (tags.indexOf("new-module") >= 0) intent.push("a new capability was started in its own file");
  if (tags.indexOf("tool-def") >= 0) intent.push("Novion is being given a new tool");
  if (tags.indexOf("route") >= 0) intent.push("a new way to reach the app from outside is being opened");
  if (tags.indexOf("idempotent-schema") >= 0) intent.push("new stored data is being added safely");
  if (tags.indexOf("prompt-edit") >= 0) intent.push("how the AI behaves is being tuned");
  if (tags.indexOf("ui-change") >= 0) intent.push("what the user sees is changing");
  if (tags.indexOf("auth-guard") >= 0) intent.push("access is being restricted");
  if (intent.length) lines.push("Likely purpose (from the shape of the change): " + intent.join("; ") + ".");
  const sample = sp.add.filter((l) => l.trim().length > 12).slice(0, 6).map((l) => "  + " + l.trim().slice(0, 140));
  if (sample.length) lines.push("Sample of the new lines:\n" + sample.join("\n"));
  if (sp.rem.length) lines.push("Removed (first lines):\n" + sp.rem.slice(0, 3).map((l) => "  - " + l.trim().slice(0, 140)).join("\n"));
  lines.push("Reading method: rules (no AI). A deeper AI reading is added when the AI allowance is available.");
  return { tags, examples, title: c.path + ": +" + c.added + "/-" + c.removed + " (" + size + " " + shape + ")", body: lines.join("\n\n").slice(0, 3500) };
}

async function bumpPattern(env, tag, example, ts) {
  const h = HABITS.find((x) => x.tag === tag);
  await run(env, "INSERT INTO code_patterns (tag, label, n, first_ts, last_ts, example) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT(tag) DO UPDATE SET n = n + 1, last_ts = excluded.last_ts, example = CASE WHEN excluded.example != '' THEN excluded.example ELSE code_patterns.example END", tag, h ? h.label : tag, ts, ts, example || "");
}

async function addJournal(env, e) {
  await run(env, "INSERT INTO code_journal (ts, kind, path, title, body, tags, confidence, source, ref, ai_pending) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", e.ts || Date.now(), e.kind, e.path || "", String(e.title || "").slice(0, 200), String(e.body || "").slice(0, 4000), (e.tags || []).join(","), e.confidence == null ? 0.5 : e.confidence, e.source || "rules", e.ref || "", e.ai_pending ? 1 : 0);
}

// One line in the journal for a plain event (baseline saved, cycle summary, errors).
export async function logEvent(env, kind, title, text) {
  await ensure(env);
  await addJournal(env, { kind, title, body: text, source: "system", confidence: 1 });
}

// Called by the study loop for each batch. Writes journal entries and habit counters.
// Returns the lessons the rules can teach (used when the AI could not write any).
export async function logCycle(env, changes, notes, aiLessons, aiError) {
  await ensure(env);
  const ts = Date.now();
  const fromRules = [];
  for (const c of changes) {
    const r = readChange(c);
    await addJournal(env, { ts, kind: "change", path: c.path, title: r.title, body: r.body, tags: r.tags, confidence: 0.55, source: "rules", ref: "change:" + c.id, ai_pending: aiError ? 1 : 0 });
    for (const t of r.tags) await bumpPattern(env, t, r.examples[t] || "", ts);
  }
  for (const n of notes) {
    const text = String(n.note || "").trim();
    await addJournal(env, { ts, kind: "note", title: "Engineer note: " + text.slice(0, 80), body: text, tags: [], confidence: 0.9, source: "engineer", ref: "note:" + n.id });
    if (text.length > 15) fromRules.push(text.split(/(?<=[.!?])\s/)[0].slice(0, 240));
  }
  const pats = await all(env, "SELECT tag, n FROM code_patterns WHERE n >= 2");
  for (const p of pats) {
    const h = HABITS.find((x) => x.tag === p.tag);
    if (h && h.lesson) fromRules.push(h.lesson);
  }
  const have = new Set((await all(env, "SELECT text FROM code_lessons")).map((r) => r.text));
  const lessons = (aiLessons || []).concat(fromRules).filter((t, i, a) => t && !have.has(t) && a.indexOf(t) === i).slice(0, 6);
  const how = aiLessons && aiLessons.length ? "AI and rules" : "rules";
  await addJournal(env, {
    ts, kind: "cycle", title: "Study cycle: " + changes.length + " change(s), " + notes.length + " note(s), " + lessons.length + " new lesson(s) by " + how,
    body: "Studied " + changes.length + " code change(s) and " + notes.length + " engineer note(s).\n" + (lessons.length ? "New lessons:\n- " + lessons.join("\n- ") : "No new lessons (all already known).") + (aiError ? "\n\nAI was unavailable (" + aiError + "); lessons came from the rules and the entries above are queued for a deeper AI reading." : ""),
    source: "system", confidence: 1,
  });
  return { lessons, how };
}

// When the AI is back, give one queued entry a deeper reading (at most one per run, with a back-off after a failure).
export async function enrichPending(env) {
  await ensure(env);
  const after = Number(await getMeta(env, "ai_retry_after")) || 0;
  if (Date.now() < after || !env.AI) return 0;
  const row = await one(env, "SELECT id, path, title, body, ref FROM code_journal WHERE ai_pending = 1 AND kind = 'change' ORDER BY id LIMIT 1");
  if (!row) return 0;
  const ch = await one(env, "SELECT excerpt FROM code_changes WHERE id = ?", Number(String(row.ref || "").replace("change:", "")) || 0);
  const prompt = "You study how an engineer changes a Cloudflare Worker codebase. Explain in 3 to 5 sentences WHY this change was probably made, what habit or technique it shows, and one thing another coder could copy. Do not describe the product.\n\n" + row.title + "\n" + String((ch && ch.excerpt) || row.body).slice(0, 4500);
  try {
    const res = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "user", content: prompt }], max_tokens: 350 });
    const text = String((res && (res.response || res.result)) || "").trim();
    if (text.length < 40) throw new Error("empty AI reply");
    await run(env, "UPDATE code_journal SET body = ?, ai_pending = 0, source = 'rules+ai', confidence = 0.75 WHERE id = ?", (row.body + "\n\nDeeper reading (AI): " + text).slice(0, 4000), row.id);
    return 1;
  } catch (e) {
    await setMeta(env, "ai_retry_after", Date.now() + 30 * 60000);
    return 0;
  }
}

// ---- Reading the log (used by the HTTP routes and by Novion's study_* tools)
export async function studyDigest(env) {
  await ensure(env);
  const started = Number(await getMeta(env, "started")) || 0;
  const counts = await one(env, "SELECT (SELECT count(*) FROM code_journal) AS journal, (SELECT count(*) FROM code_changes) AS changes, (SELECT count(*) FROM code_notes) AS notes, (SELECT count(*) FROM code_lessons) AS lessons, (SELECT count(*) FROM code_journal WHERE ai_pending = 1) AS awaiting_ai_reading");
  const patterns = await all(env, "SELECT tag, label, n, last_ts, example FROM code_patterns ORDER BY n DESC, last_ts DESC LIMIT 12");
  const lessons = await all(env, "SELECT id, ts, text, basis FROM code_lessons ORDER BY id DESC LIMIT 12");
  const recent = await all(env, "SELECT id, ts, kind, path, title FROM code_journal ORDER BY id DESC LIMIT 8");
  return {
    status: await getMeta(env, "status"), baseline_done: (await getMeta(env, "baseline")) === "1",
    started, day: started ? Math.floor((Date.now() - started) / 86400000) : 0, learning_until: started ? started + 30 * 86400000 : 0,
    beta_relay: await getMeta(env, "beta_relay"),
    counts, top_habits: patterns, newest_lessons: lessons, recent_journal: recent,
  };
}
export async function readJournal(env, o) {
  await ensure(env);
  o = o || {};
  const where = [], args = [];
  if (o.kind) { where.push("kind = ?"); args.push(String(o.kind)); }
  if (o.path) { where.push("path = ?"); args.push(String(o.path)); }
  if (o.since) { where.push("ts >= ?"); args.push(Number(o.since) || 0); }
  if (o.q) { where.push("(title LIKE ? OR body LIKE ? OR tags LIKE ?)"); const q = "%" + String(o.q).slice(0, 80).replace(/[%_]/g, "") + "%"; args.push(q, q, q); }
  const limit = Math.max(1, Math.min(200, Number(o.limit) || 30));
  return all(env, "SELECT id, ts, kind, path, title, body, tags, confidence, source FROM code_journal" + (where.length ? " WHERE " + where.join(" AND ") : "") + " ORDER BY id DESC LIMIT " + limit, ...args);
}
export async function addNote(env, text) {
  await ensure(env);
  text = String(text || "").trim().slice(0, 1500);
  if (text.length < 5) throw new Error("note is too short");
  const r = await run(env, "INSERT INTO code_notes (ts, note, studied) VALUES (?, ?, 0)", Date.now(), text);
  return { id: r && r.meta ? r.meta.last_row_id : null };
}
export async function addLesson(env, text, basis) {
  await ensure(env);
  text = String(text || "").trim().slice(0, 300);
  if (text.length < 10) throw new Error("lesson is too short");
  if (await one(env, "SELECT id FROM code_lessons WHERE text = ?", text)) return { duplicate: true };
  await run(env, "INSERT INTO code_lessons (ts, text, basis) VALUES (?, ?, ?)", Date.now(), text, String(basis || "added by hand").slice(0, 200));
  await addJournal(env, { kind: "insight", title: "Lesson added: " + text.slice(0, 80), body: text, source: "engineer", confidence: 0.9 });
  return { added: true };
}
export async function removeLesson(env, id) {
  await ensure(env);
  const l = await one(env, "SELECT text FROM code_lessons WHERE id = ?", Number(id) || 0);
  if (!l) throw new Error("no such lesson");
  await run(env, "DELETE FROM code_lessons WHERE id = ?", Number(id));
  await addJournal(env, { kind: "insight", title: "Lesson removed: " + l.text.slice(0, 80), body: l.text, source: "engineer", confidence: 1 });
  return { removed: true };
}

// ---- Novion's tools (for the signed-in owner)
export const STUDY_DEFS = [
  { name: "study_digest", group: "builder", description: "Overview of what Novion has learned from watching the code being changed: study status, counts, the most repeated coding habits, newest lessons and the latest journal entries. Call it when asked what you have learned or how the study is going.", parameters: { type: "object", properties: {} } },
  { name: "study_journal", group: "builder", description: "Read the in-depth learning journal (one entry per code change, engineer note and study cycle). Filter by kind (change, note, cycle, insight), file path, text search q, or since (ms timestamp). Newest first.", parameters: { type: "object", properties: { kind: { type: "string", enum: ["change", "note", "cycle", "insight", "deploy"] }, path: { type: "string" }, q: { type: "string" }, since: { type: "number" }, limit: { type: "number", description: "1-50, default 15" } } } },
  { name: "study_lessons", group: "builder", description: "List the lessons learned about how the engineer works, with ids, newest first.", parameters: { type: "object", properties: { limit: { type: "number" } } } },
  { name: "study_log", group: "builder", description: "Write to the learning log. action 'note' records what the engineer did and why (it is studied on the next cycle); 'lesson' adds a lesson directly; 'remove_lesson' deletes a lesson by id.", parameters: { type: "object", properties: { action: { type: "string", enum: ["note", "lesson", "remove_lesson"] }, text: { type: "string" }, id: { type: "number" } }, required: ["action"] } },
  { name: "study_run", group: "builder", description: "Run a study cycle now instead of waiting for the next scheduled one: reads the target's current code, records changes and writes journal entries and lessons.", parameters: { type: "object", properties: {} } },
];
export async function runStudyTool(env, user, name, a, runNow) {
  if (!user || user.guest) throw new Error("The learning log is only open to the signed-in owner.");
  a = a || {};
  if (name === "study_digest") return studyDigest(env);
  if (name === "study_journal") {
    const rows = await readJournal(env, { kind: a.kind, path: a.path, q: a.q, since: a.since, limit: Math.min(50, Number(a.limit) || 15) });
    return { entries: rows.map((r) => Object.assign({}, r, { body: clip(r.body, 1800) })), count: rows.length };
  }
  if (name === "study_lessons") { await ensure(env); return { lessons: await all(env, "SELECT id, ts, text, basis FROM code_lessons ORDER BY id DESC LIMIT " + Math.max(1, Math.min(100, Number(a.limit) || 30))) }; }
  if (name === "study_log") {
    if (a.action === "note") return addNote(env, a.text);
    if (a.action === "lesson") return addLesson(env, a.text, "added by Novion");
    if (a.action === "remove_lesson") return removeLesson(env, a.id);
    throw new Error("action must be note, lesson or remove_lesson");
  }
  if (name === "study_run") { await runNow(); return studyDigest(env); }
  throw new Error("unknown study tool");
}

// ---- HTTP access for scripts and hooks. Same rule as the code feed: no STUDY_KEY header, no route (404).
async function sameKey(a, b) {
  const x = await sha256(String(a)), y = await sha256(String(b));
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
export async function studyApi(env, req, path, runNow) {
  const key = env.STUDY_KEY;
  if (!key || String(key).length < 24) return err("Not found", 404);
  const given = req.headers.get("x-study-key") || "";
  if (!given || !(await sameKey(given, key))) return err("Not found", 404);
  const url = new URL(req.url), q = url.searchParams, m = req.method;
  if (path === "/api/study/digest" && m === "GET") return json(await studyDigest(env));
  if (path === "/api/study/status" && m === "GET") return json({ status: await getMeta(env, "status"), started: Number(await getMeta(env, "started")) || 0, last_run: Number(await getMeta(env, "last_run")) || 0 });
  if (path === "/api/study/journal" && m === "GET") return json({ entries: await readJournal(env, { kind: q.get("kind"), path: q.get("path"), q: q.get("q"), since: q.get("since"), limit: q.get("limit") }) });
  if (path === "/api/study/lessons" && m === "GET") { await ensure(env); return json({ lessons: await all(env, "SELECT id, ts, text, basis FROM code_lessons ORDER BY id DESC LIMIT 200") }); }
  if (path === "/api/study/patterns" && m === "GET") { await ensure(env); return json({ habits: await all(env, "SELECT tag, label, n, first_ts, last_ts, example FROM code_patterns ORDER BY n DESC") }); }
  if (path === "/api/study/changes" && m === "GET") { await ensure(env); return json({ changes: await all(env, "SELECT id, ts, path, added, removed, studied, excerpt FROM code_changes ORDER BY id DESC LIMIT " + Math.max(1, Math.min(100, Number(q.get("limit")) || 20))) }); }
  if (m === "POST") {
    const b = await body(req);
    try {
      if (path === "/api/study/note") return json(await addNote(env, b.note));
      if (path === "/api/study/lesson") return json(await addLesson(env, b.text, b.basis));
      if (path === "/api/study/lesson/delete") return json(await removeLesson(env, b.id));
      if (path === "/api/study/run") { await runNow(); return json(await studyDigest(env)); }
    } catch (e) { return err(String((e && e.message) || e), 400); }
  }
  return err("Not found", 404);
}

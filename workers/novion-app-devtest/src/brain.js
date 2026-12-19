// Novion's memory brain: privacy-safe facts that merge instead of piling up, recall ranked by
// what the user is asking right now, automatic learning after real conversations, and search
// across the user's past chats.
import { all, one, run } from "./db.js";
import { complete, firstJson } from "./llm.js";

let ready = false;
async function brainTables(env) {
  if (ready) return;
  for (const col of ["topic TEXT", "updated INTEGER", "source TEXT", "uses INTEGER DEFAULT 0"]) {
    await run(env, "ALTER TABLE memories ADD COLUMN " + col).catch(() => {});
  }
  ready = true;
}

const STOP = new Set("the and for are but not you your with that this have has had was were will would could should about from into what when where which who why how can cant dont does did just like want need make get got its it's i'm im my me our we they them their there here then than also very more most some any all one two out off over under again been being okay ok yes no please thanks thank".split(" "));
function tokens(s) {
  const out = new Set();
  for (const w of String(s || "").toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").split(/\s+/)) {
    if (w.length < 3 || STOP.has(w)) continue;
    out.add(w.length > 5 ? w.slice(0, 6) : w);
  }
  return out;
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0; for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
}

const BLOCK = [
  /\b(?:\d[ -]?){13,19}\b/,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b(password|passcode|pin code|api key|secret key|private key|seed phrase|recovery phrase)\b/i,
  /\b(sk|pk|rk)[-_][A-Za-z0-9]{12,}/,
  /\b(routing number|account number|social security)\b/i,
  /\b(diagnos|depress|suicid|self-harm|therapy|medication|prescri|hiv|cancer|pregnan)/i
];
export function memoryBlocked(text) { return BLOCK.some((r) => r.test(String(text || ""))); }

const TOPICS = ["profile", "preference", "project", "people", "goal", "business", "other"];
function cleanTopic(t) { t = String(t || "").toLowerCase(); return TOPICS.includes(t) ? t : "other"; }

export async function saveMemory(env, user, content, opts) {
  opts = opts || {};
  await brainTables(env);
  const text = String(content || "").replace(/\s+/g, " ").trim().slice(0, 500);
  if (text.length < 4) return { action: "skipped", reason: "empty" };
  if (memoryBlocked(text)) return { action: "skipped", reason: "Novion never stores passwords, card or account numbers, IDs, keys or health details." };
  const rows = await all(env, "SELECT id, content FROM memories WHERE user_id = ? ORDER BY COALESCE(updated, created) DESC LIMIT 400", user.id);
  const tk = tokens(text);
  let best = null, bestScore = 0;
  for (const r of rows) { const s = jaccard(tk, tokens(r.content)); if (s > bestScore) { bestScore = s; best = r; } }
  const t = Date.now();
  if (best && bestScore >= 0.8) return { id: best.id, action: "skipped", reason: "already remembered" };
  if (best && bestScore >= 0.45) {
    await run(env, "UPDATE memories SET content = ?, updated = ?, topic = COALESCE(?, topic), source = COALESCE(source, ?) WHERE id = ? AND user_id = ?", text, t, opts.topic ? cleanTopic(opts.topic) : null, opts.source || "tool", best.id, user.id);
    return { id: best.id, action: "updated", previous: best.content };
  }
  const id = "m_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14);
  await run(env, "INSERT INTO memories (id, user_id, content, created, updated, topic, source) VALUES (?, ?, ?, ?, ?, ?, ?)", id, user.id, text, t, t, cleanTopic(opts.topic), opts.source || "tool");
  return { id, action: "saved" };
}

// ---- Semantic memory recall: embeddings (bge-base) blended with the keyword score. Falls back to keywords on any error.
let embReady = false;
function qEnc(v) { let s = ""; for (let i = 0; i < v.length; i++) s += String.fromCharCode((Math.max(-127, Math.min(127, Math.round(v[i] * 127)))) & 255); return btoa(s); }
function qDec(b) { const s = atob(b), o = new Int8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) << 24 >> 24; return o; }
function cosine(a, b) { let d = 0, na = 0, nb = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / (Math.sqrt(na * nb) || 1); }
async function memSimilarity(env, user, ask, rows) {
  const q = String(ask || "").trim();
  if (q.length < 8 || !env.AI) return null;
  if (!embReady) { await env.DB.prepare("CREATE TABLE IF NOT EXISTS mem_emb (id TEXT PRIMARY KEY, user_id TEXT, v TEXT)").run(); embReady = true; }
  const have = await all(env, "SELECT id, v FROM mem_emb WHERE user_id = ?", user.id);
  const vec = new Map(have.map(function (h) { return [h.id, qDec(h.v)]; }));
  const miss = rows.filter(function (r) { return !vec.has(String(r.id)); }).slice(0, 24);
  const texts = [q.slice(0, 500)].concat(miss.map(function (r) { return String(r.content || "").slice(0, 500); }));
  const e = (await env.AI.run("@cf/baai/bge-base-en-v1.5", { text: texts })).data;
  if (!e || !e[0]) return null;
  const qv = Int8Array.from(e[0], function (x) { return Math.max(-127, Math.min(127, Math.round(x * 127))); });
  for (let i = 0; i < miss.length; i++) {
    if (!e[i + 1]) continue;
    await run(env, "INSERT OR REPLACE INTO mem_emb (id, user_id, v) VALUES (?, ?, ?)", String(miss[i].id), user.id, qEnc(e[i + 1]));
    vec.set(String(miss[i].id), Int8Array.from(e[i + 1], function (x) { return Math.max(-127, Math.min(127, Math.round(x * 127))); }));
  }
  const out = new Map();
  rows.forEach(function (r) { const v = vec.get(String(r.id)); if (v) out.set(String(r.id), cosine(qv, v)); });
  return out;
}
export async function recallMemories(env, user, ask, limit) {
  await brainTables(env);
  limit = limit || 18;
  const rows = await all(env, "SELECT id, content, topic, created, updated FROM memories WHERE user_id = ? ORDER BY COALESCE(updated, created) DESC LIMIT 400", user.id);
  if (!rows.length) return [];
  const q = tokens(ask);
  const t = Date.now();
  let sim = null;
  if (rows.length > limit) { try { sim = await memSimilarity(env, user, ask, rows); } catch (e) { sim = null; } }
  const scored = rows.map((r, i) => {
    const mt = tokens(r.content);
    let hit = 0; for (const x of q) if (mt.has(x)) hit++;
    let s = hit * 4;
    if (r.topic === "profile" || r.topic === "preference") s += 3;
    const age = (t - (r.updated || r.created || t)) / 86400000;
    s += age < 7 ? 1.5 : age < 30 ? 0.7 : 0;
    s += Math.max(0, 1 - i / 40);
    if (sim && sim.has(String(r.id))) s += Math.max(0, sim.get(String(r.id)) - 0.45) * 24;
    return { r, s, hit };
  });
  scored.sort((a, b) => b.s - a.s);
  const picked = scored.slice(0, limit).map((x) => x.r);
  const ids = picked.map((r) => r.id);
  if (ids.length) await run(env, "UPDATE memories SET uses = COALESCE(uses, 0) + 1 WHERE user_id = ? AND id IN (" + ids.map(() => "?").join(",") + ")", user.id, ...ids).catch(() => {});
  return picked;
}

export function memoryPromptBlock(mems, total) {
  if (!mems.length) return "";
  return "What you know about the user (from memory; use a fact only when it changes your answer, never recite it, and never say \"based on my memory\"):\n" +
    mems.map((m) => "- [" + m.id + "] " + String(m.content).slice(0, 220)).join("\n") +
    (total > mems.length ? "\n(" + (total - mems.length) + " more memories are stored; call recall_memory with a topic to look further.)" : "") +
    "\nIf the user corrects a fact, call remember with the corrected fact (it replaces the old one). If they ask you to forget something, call forget_memory with its id.";
}

export async function memoryCount(env, user) {
  const r = await one(env, "SELECT count(*) n FROM memories WHERE user_id = ?", user.id).catch(() => null);
  return r ? r.n : 0;
}

export async function searchMemories(env, user, query) {
  const rows = await recallMemories(env, user, query, 12);
  const q = tokens(query);
  return rows.filter((r) => { const mt = tokens(r.content); for (const x of q) if (mt.has(x)) return true; return false; }).map((r) => ({ id: r.id, fact: r.content, topic: r.topic || "other" }));
}

const SELF = /\b(i|i'm|im|i am|i've|my|mine|me|we|we're|our|us)\b/i;
const CUE = /\b(remember|my name|call me|i work|i own|i run|i live|i'm based|i prefer|i like|i hate|i don't like|always|never|my (wife|husband|partner|son|daughter|brother|sister|mom|dad|boss|team|business|company|shop|store|goal|budget))\b/i;

export async function autoLearn(env, user, convId, userText, replyText) {
  const said = String(userText || "").replace(/<attachment[\s\S]*?<\/attachment>/g, "").trim();
  if (said.length < 20 || !SELF.test(said)) return [];
  await run(env, "CREATE TABLE IF NOT EXISTS brain_runs (user_id TEXT PRIMARY KEY, last INTEGER)").catch(() => {});
  if (!CUE.test(said)) {
    const last = await one(env, "SELECT last FROM brain_runs WHERE user_id = ?", user.id).catch(() => null);
    if (last && Date.now() - last.last < 600000) return [];
  }
  await run(env, "INSERT INTO brain_runs (user_id, last) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET last = excluded.last", user.id, Date.now()).catch(() => {});
  const known = await recallMemories(env, user, said, 25);
  const system = [
    "You maintain the long-term memory of an AI assistant. From the user's latest message, extract durable facts the USER STATED about themselves or their world that will still be true and useful in a month.",
    "Good: their name, role, business and what it sells, location, people in their life and how they relate, ongoing projects and goals, stable preferences for how answers should look.",
    "Never extract: anything the assistant said or suggested, one-off tasks or today's errands, guesses or inferences, passwords, keys, card/account/ID numbers, income or balances, health, religion, politics, sexuality, or anything about minors.",
    "Write each fact as one short third-person line, e.g. \"Runs NK2 Sports Cards, an eBay sports card business\". If a fact corrects one already known, write the corrected version.",
    "Answer with JSON only: {\"facts\":[{\"text\":\"...\",\"topic\":\"profile|preference|project|people|goal|business\"}]} with 0 to 3 facts. Most messages have none: return {\"facts\":[]}."
  ].join("\n");
  const prompt = "Already known:\n" + (known.length ? known.map((m) => "- " + m.content).join("\n") : "(nothing yet)") +
    "\n\nUser's latest message:\n" + said.slice(0, 3000) + "\n\nAssistant's reply (context only, do not extract from it):\n" + String(replyText || "").slice(0, 800);
  let text = "";
  try { text = await complete(env, user.id, system, prompt, { max_tokens: 500, effort: "low" }); } catch (e) { return []; }
  let j = null;
  try { j = firstJson(text); if (typeof j === "string") j = JSON.parse(j); } catch (e) { j = null; }
  const facts = j && Array.isArray(j.facts) ? j.facts.slice(0, 3) : [];
  const saved = [];
  for (const f of facts) {
    const r = await saveMemory(env, user, f && f.text, { topic: f && f.topic, source: "auto" }).catch(() => null);
    if (r && r.action !== "skipped") saved.push({ id: r.id, action: r.action, text: String(f.text).slice(0, 200) });
  }
  return saved;
}

export async function searchChats(env, user, query, currentConvId) {
  const words = [...tokens(query)].slice(0, 5);
  if (!words.length) return { results: [], note: "Give a few keywords to search for." };
  const like = words.map(() => "lower(m.content) LIKE ?").join(" OR ");
  const rows = await all(env,
    "SELECT m.conv_id, m.role, m.content, m.created, c.title FROM msgs m JOIN convs c ON c.id = m.conv_id WHERE c.user_id = ? AND (c.kind IS NULL OR c.kind <> 'incognito') AND m.conv_id != ? AND (" + like + ") ORDER BY m.created DESC LIMIT 120",
    user.id, currentConvId || "", ...words.map((w) => "%" + w + "%"));
  const byConv = new Map();
  for (const r of rows) {
    let text = r.content;
    try { const p = JSON.parse(r.content); text = typeof p === "string" ? p : String(p.text || ""); } catch (e) {}
    text = String(text).replace(/\s+/g, " ");
    const low = text.toLowerCase();
    let hits = 0, at = -1;
    for (const w of words) { const i = low.indexOf(w); if (i >= 0) { hits++; if (at < 0) at = i; } }
    if (!hits) continue;
    const cur = byConv.get(r.conv_id) || { conv_id: r.conv_id, title: r.title || "Chat", date: new Date(r.created || 0).toISOString().slice(0, 10), score: 0, snippets: [] };
    cur.score += hits;
    // Novion's own answers are kept whole (up to ~1,400 chars) so lists and tables survive; user lines get a window.
    if (cur.snippets.length < 2) cur.snippets.push(r.role === "user" ? "User: " + text.slice(Math.max(0, at - 120), at + 260) : "Novion: " + text.slice(0, 1400));
    byConv.set(r.conv_id, cur);
  }
  const results = [...byConv.values()].sort((a, b) => b.score - a.score).slice(0, 4).map((x) => ({ chat: x.title, date: x.date, chat_id: x.conv_id, excerpts: x.snippets }));
  return { results, note: results.length ? "Use these excerpts to answer; mention which chat it came from. Don't invent details beyond them." : "Nothing in past chats matched. Say so plainly." };
}

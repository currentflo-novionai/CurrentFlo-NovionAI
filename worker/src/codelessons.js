// Coding lessons: every syntax or browser error Novion's own code hits is logged per user (message pattern only, never the code),
// and the most frequent ones are fed back into the coding playbook so Novion stops repeating them. House rule: no template literals.
import { all, run } from "./db.js";

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS code_lessons (user_id TEXT, lang TEXT, pattern TEXT, n INTEGER DEFAULT 1, last INTEGER, PRIMARY KEY (user_id, lang, pattern))");
  ready = true;
}

// Strip anything that could carry the user's code or names: line numbers, quoted text, the echoed source line.
export function errorPattern(msg) {
  let m = String(msg || "").split("\n")[0];
  m = m.replace(/^SYNTAX_ERROR\s*/, "").replace(/\s*->.*$/, "");
  m = m.replace(/\bline \d+:?\s*/gi, "").replace(/\(line \d+\)/gi, "").replace(/:\d+(:\d+)?/g, "");
  const keep = (q) => (x) => /^.[^A-Za-z0-9]{1,3}.$/.test(x) ? x : q + "X" + q;
  m = m.replace(/'[^']{0,80}'/g, keep("'")).replace(/\"[^\"]{0,80}\"/g, keep('"')).replace(/`[^`]{0,80}`/g, keep("`"));
  m = m.replace(/\(detected at \)/g, "");
  m = m.replace(/https?:\/\/\S+/g, "URL").replace(/\s+/g, " ").trim();
  return m.slice(0, 140);
}

export async function recordCodeError(env, userId, lang, msg) {
  if (!userId) return;
  const p = errorPattern(msg);
  if (p.length < 6) return;
  await tables(env);
  await run(env, "INSERT INTO code_lessons (user_id, lang, pattern, n, last) VALUES (?, ?, ?, 1, ?) ON CONFLICT(user_id, lang, pattern) DO UPDATE SET n = n + 1, last = excluded.last", userId, String(lang || "code").toLowerCase().slice(0, 20), p, Date.now());
}

// A short prompt block of this user's recurring mistakes from the last 60 days, or "" when there are none.
export async function codeLessonsBlock(env, userId) {
  if (!userId) return "";
  await tables(env);
  const rows = await all(env, "SELECT lang, pattern, n FROM code_lessons WHERE user_id = ? AND last > ? ORDER BY n DESC, last DESC LIMIT 6", userId, Date.now() - 60 * 86400000).catch(() => []);
  if (!rows || !rows.length) return "";
  return "Lessons from your own past code errors for this user (check for these before delivering):\n" + rows.map((r) => "- " + r.lang + ": " + r.pattern + (r.n > 1 ? " (" + r.n + "x)" : "")).join("\n");
}

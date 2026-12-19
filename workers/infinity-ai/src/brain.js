// INFINITY BRAIN v2 — skills, teaching, learning from every chat, and a gap-filling loop.
export const stem = w => w.length > 4 ? w.replace(/(ing|ed|es|s|ly)$/, "") : w;

// ---------- learn from all conversations (distills the full brain's answers) ----------
export async function chatPairs(env, limit = 800) {
  const rows = (await env.DB.prepare("SELECT conv,role,content,used,score FROM chat ORDER BY id DESC LIMIT ?").bind(limit).all()).results || [];
  rows.reverse();
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const u = rows[i - 1], a = rows[i];
    if (u.role !== "user" || a.role !== "assistant" || u.conv !== a.conv) continue;
    if (/^infinity-(model|ngram)$/.test(a.used || "")) continue;      // never learn from its own drafts
    if (a.score != null && a.score < 5) continue;                       // skip answers it graded poorly
    out.push(`User: ${String(u.content).slice(0, 500)}\nInfinity: ${String(a.content).slice(0, 1500)}`);
  }
  return out;
}

// ---------- skills: exact answers with zero tokens ----------
function calc(src) {
  const t = src.replace(/\s+/g, "").replace(/x/gi, "*").match(/\d*\.?\d+|[-+*/^%()]/g);
  if (!t || t.join("") !== src.replace(/\s+/g, "").replace(/x/gi, "*")) return null;
  let i = 0;
  const peek = () => t[i], eat = () => t[i++];
  const prim = () => { const v = eat(); if (v === "(") { const r = expr(); eat(); return r; } if (v === "-") return -prim(); return parseFloat(v); };
  const pow = () => { let b = prim(); while (peek() === "^") { eat(); b = Math.pow(b, prim()); } return b; };
  const term = () => { let v = pow(); while ("*/%".includes(peek() || "~")) { const o = eat(), r = pow(); v = o === "*" ? v * r : o === "/" ? v / r : v % r; } return v; };
  const expr = () => { let v = term(); while ("+-".includes(peek() || "~")) { const o = eat(), r = term(); v = o === "+" ? v + r : v - r; } return v; };
  const v = expr();
  return i === t.length && isFinite(v) ? v : null;
}

export function skills(msg) {
  const m = msg.trim().replace(/[?=]+$/, "");
  const math = m.replace(/^(what(?:'s| is)|calculate|calc|compute)\s+/i, "");
  if (/\d/.test(math) && /^[\d\s.+\-*/x^%()]+$/i.test(math)) {
    const v = calc(math);
    if (v != null) return `${math.trim()} = ${+v.toFixed(10)}`;
  }
  const tz = { timeZone: "America/Los_Angeles" };
  if (/\b(what time|current time|time is it)\b/i.test(m)) return `It's ${new Date().toLocaleTimeString("en-US", tz)} Pacific time.`;
  if (/\b(what(?:'s| is) (the )?date|today's date|what day)\b/i.test(m)) return `Today is ${new Date().toLocaleDateString("en-US", { ...tz, weekday: "long", year: "numeric", month: "long", day: "numeric" })}.`;
  if (/^(brain|stats|\/brain)$/i.test(m)) return null; // handled by caller with live stats
  return null;
}

// ---------- teach it directly ----------
//   teach: question => answer        remember: a fact        forget: words in a memory
export async function teach(env, msg) {
  const now = Date.now(), m = msg.trim();
  let q, a;
  const t = m.match(/^teach:\s*(.+?)\s*(?:=>|->|=)\s*(.+)$/is);
  const r = m.match(/^remember:\s*(.+)$/is);
  const f = m.match(/^forget:\s*(.+)$/is);
  if (f) {
    const res = await env.DB.prepare("DELETE FROM memories WHERE source IN ('taught','infinity-gap') AND (q LIKE ? OR a LIKE ?)").bind(`%${f[1]}%`, `%${f[1]}%`).run();
    return `Forgot ${res.meta?.changes ?? 0} memory(s) matching "${f[1]}".`;
  }
  if (t) [q, a] = [t[1], t[2]];
  else if (r) [q, a] = [r[1].split(/\s+/).slice(0, 8).join(" "), r[1]];
  else return null;
  await env.DB.prepare("INSERT INTO memories(q,a,weight,uses,source,created_at,updated_at) VALUES(?,?,2,0,'taught',?,?)")
    .bind(q.slice(0, 500), a.slice(0, 2000), now, now).run();
  return `Learned it. Ask me "${q.slice(0, 60)}" anytime.`;
}

// ---------- gap loop: questions it couldn't answer get learned in the background ----------
export async function ensure(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS infinity_gaps (id INTEGER PRIMARY KEY AUTOINCREMENT, q TEXT UNIQUE, filled INTEGER DEFAULT 0, created_at INTEGER)").run();
}
export async function logGap(env, q) {
  try { await ensure(env); await env.DB.prepare("INSERT OR IGNORE INTO infinity_gaps(q,created_at) VALUES(?,?)").bind(q.slice(0, 500), Date.now()).run(); } catch (e) {}
}
export async function fillGaps(env, model, aiText, perDay = 12) {
  await ensure(env);
  const day = new Date().toISOString().slice(0, 10), key = "infinity_gap_" + day;
  const used = +((await env.DB.prepare("SELECT value FROM meta WHERE key=?").bind(key).first())?.value || 0);
  if (used >= perDay) return 0;
  const gaps = (await env.DB.prepare("SELECT id,q FROM infinity_gaps WHERE filled=0 ORDER BY id LIMIT ?").bind(Math.min(3, perDay - used)).all()).results || [];
  let n = 0;
  for (const g of gaps) {
    try {
      const r = await env.AI.run(model, { reasoning: { effort: "low" }, input: `Answer in 2-4 plain sentences, as Infinity (an AI brain built by Nathaniel): ${g.q}` });
      const a = aiText(r).trim();
      const now = Date.now();
      if (a) await env.DB.prepare("INSERT INTO memories(q,a,weight,uses,source,created_at,updated_at) VALUES(?,?,1,0,'infinity-gap',?,?)").bind(g.q, a.slice(0, 2000), now, now).run();
      await env.DB.prepare("UPDATE infinity_gaps SET filled=1 WHERE id=?").bind(g.id).run();
      n++;
    } catch (e) { break; }
  }
  await env.DB.prepare("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, String(used + n)).run();
  return n;
}

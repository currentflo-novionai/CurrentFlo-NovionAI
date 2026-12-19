// Split out of agent.js. Behaviour unchanged.
import { parse, clip } from "./util.js";
import { all, one } from "./db.js";
import { WORKING } from "./ag_limits.js";

export async function getSettings(env, userId) {
  const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId);
  return Object.assign({ name: "", instructions: "", model: "", memory: true, effort: "medium", tz: env.DEFAULT_TZ || "America/Los_Angeles", web: true, disabledBuiltins: [], fallback: true, ohsaq: false, askWrites: true, planner: true }, parse(r && r.data, {}));
}

export async function history(env, convId) {
  const rows = await all(env, "SELECT role, content FROM msgs WHERE conv_id = ? ORDER BY id DESC LIMIT 40", convId);
  rows.reverse();
  const out = [];
  let budget = 50000;
  for (let i = rows.length - 1; i >= 0; i--) {
    const c = parse(rows[i].content, {});
    let text = String(c.text || "").replace(WORKING, "").replace(/^_Working on it…_$/, "").replace(/^\[Tools used this turn:[^\n]*\]\n?/gm, "");
    if (rows[i].role === "user" && c.attachments && c.attachments.length) {
      for (const a of c.attachments) text += "\n\n<attachment name=\"" + a.name + "\"" + (a.file_id ? " file_id=\"" + a.file_id + "\"" : "") + ">\n" + clip(a.text || "", 20000) + "\n</attachment>" + (a.file_id ? "\n(For exact numbers or edits, open this file with run_code: files [\"" + a.file_id + "\"], name \"" + a.name + "\".)" : "");
    }
    if (rows[i].role === "assistant" && c.tools && c.tools.length) {
      const used = c.tools.filter((t) => t.kind !== "task").slice(-12);
      void used; // tool activity is shown to the model in the system prompt instead (a log inside replies gets imitated)
    }
    if (!text.trim()) continue; // skip empty turns so they don't confuse the model
    if (text.length > budget) text = clip(text, Math.max(500, budget));
    budget -= text.length;
    out.unshift({ role: rows[i].role === "assistant" ? "assistant" : "user", content: text });
    if (budget <= 0) break;
  }
  // Providers want alternating turns; merge repeats (e.g. several unanswered user messages).
  const merged = [];
  for (const m of out) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.content;
    else merged.push(Object.assign({}, m));
  }
  return merged;
}

// Turns an uploaded file into text the model can read (PDF, Office, images via Workers AI toMarkdown).

export function cleanSaved(t) { return String(t || "").replace(WORKING, "").replace(/^_Working on it…_\s*/, "").replace(/\n\n_…continuing in the background\._$/, "").replace(/\n*\*\*I hit a limit:\*\*[\s\S]*?this chat updates on its own\.\s*$/, ""); }

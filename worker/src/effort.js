// Novion 1.1.4 (v30, 2026-12-18): one prompt, five effort levels.
//
// The level the person picks next to the send button decides three things, and nothing else in the app does:
//   1. how hard the model thinks before it answers (its reasoning effort),
//   2. how long one message may keep working: from an instant answer on Low to about three hours on Extra High,
//   3. how carefully the result is checked before it is shown as final.
// Every level runs on Novion's own routing over the free models. A picked model, Claude and paid keys are never
// used for chat. Bots and Autopilot are gone: long work is one message at a higher level.
// House rule: no template literals.

// calls = model calls per request; slices = hand-offs to a fresh request for one message (codeSlices when it is
// writing or running code); mins = the longest one message may work; nudges = automatic "you are not finished"
// checks; review = times the result is reviewed against the request before it is final.
export const EFFORTS30 = {
  low: { id: "low", label: "Low", sub: "Instant answers", think: "low", calls: 6, slices: 1, codeSlices: 2, mins: 3, nudges: 1, review: 0, reviewNeedsTools: true, big: false },
  medium: { id: "medium", label: "Medium", sub: "Balanced, for everyday work", think: "auto", calls: 12, slices: 3, codeSlices: 12, mins: 20, nudges: 4, review: 0, reviewNeedsTools: true, big: false },
  high: { id: "high", label: "High", sub: "Thinks harder and checks its work", think: "high", calls: 12, slices: 30, codeSlices: 30, mins: 45, nudges: 5, review: 1, reviewNeedsTools: true, big: true },
  extra: { id: "extra", label: "Extra", sub: "Long jobs, up to 90 minutes", think: "high", calls: 12, slices: 70, codeSlices: 70, mins: 90, nudges: 6, review: 1, reviewNeedsTools: false, big: true },
  xhigh: { id: "xhigh", label: "Extra High", sub: "Deepest work, up to 3 hours", think: "high", calls: 12, slices: 150, codeSlices: 150, mins: 180, nudges: 8, review: 2, reviewNeedsTools: false, big: true }
};
export const EFFORT_ORDER30 = ["low", "medium", "high", "extra", "xhigh"];
export const EFFORT_DEFAULT30 = "medium";
// Guests (no account) can use Low, Medium and High. The two long levels need a free account, so one visitor
// cannot spend the free allowance everybody shares on a three-hour job.
export const GUEST_MAX30 = "high";

export function effortId30(raw) {
  const s = String(raw == null ? "" : raw).toLowerCase().replace(/[^a-z]/g, "");
  if (EFFORTS30[s]) return s;
  if (s === "extrahigh" || s === "xtrahigh" || s === "max" || s === "maximum" || s === "ultra") return "xhigh";
  if (s === "xtra" || s === "extended") return "extra";
  if (s === "med" || s === "normal" || s === "balanced") return "medium";
  if (s === "min" || s === "minimal" || s === "fast" || s === "instant") return "low";
  return "";
}

// The level for one message. Unknown or missing values mean Medium.
export function effortFor30(raw, user) {
  let id = effortId30(raw) || EFFORT_DEFAULT30;
  let clamped = "";
  if (user && user.guest && EFFORT_ORDER30.indexOf(id) > EFFORT_ORDER30.indexOf(GUEST_MAX30)) {
    clamped = EFFORTS30[id].label + " needs a free Novion account, so this message ran on " + EFFORTS30[GUEST_MAX30].label + ".";
    id = GUEST_MAX30;
  }
  return Object.assign({}, EFFORTS30[id], { clamped: clamped });
}

// What the app shows in the effort menu.
export function effortList30(user) {
  const guest = !!(user && user.guest), max = EFFORT_ORDER30.indexOf(GUEST_MAX30);
  return EFFORT_ORDER30.map((id, i) => ({ id: id, label: EFFORTS30[id].label, sub: EFFORTS30[id].sub, mins: EFFORTS30[id].mins, locked: guest && i > max }));
}

// How hard the model itself thinks. Medium keeps short everyday questions instant.
export function thinkFor30(e, quick) {
  if (!e || e.think === "auto") return quick ? "low" : "medium";
  return e.think;
}

const NOTES30 = {
  low: "## Effort: Low\nThe user picked Low: answer right away, in the fewest words that fully help. Use a tool only when the answer truly needs it. For something to build, make the simplest complete version in one go.",
  medium: "## Effort: Medium\nThe user picked Medium: think briefly, do the work, check it once, answer. For work with three or more distinct steps, show your plan with todo_write (a checklist the user watches) and mark each item completed as you finish it.",
  high: "## Effort: High\nThe user picked High, so take the time to do this properly (this overrides \"a few sentences\" above when the question deserves more). Think it through before you act, look things up when facts matter, build it fully, then test it and fix what the test shows before you answer. For work with three or more distinct steps, show your plan with todo_write (a checklist the user watches) and mark each item completed as you finish it.",
  extra: "## Effort: Extra\nThe user picked Extra: a long job, with up to about 90 minutes of work for this one message (this overrides \"a few sentences\" above). Split the job into parts, work through every part with your tools, test each part, then check the whole result against the request before you answer. Keep going on your own; do not stop to ask whether to continue. For work with three or more distinct steps, show your plan with todo_write (a checklist the user watches) and mark each item completed as you finish it.",
  xhigh: "## Effort: Extra High\nThe user picked Extra High, the deepest level: up to about 3 hours of work for this one message (this overrides \"a few sentences\" above). Work like an expert with a full afternoon: plan the parts, research thoroughly, build everything completely, test everything, then review and improve the result against the request more than once before you answer. Keep going on your own; do not stop to ask whether to continue. Do not pad either: when the result is right and checked, finish. Keep your plan as a todo_write checklist the user watches, and mark each item completed as you finish it."
};
export function effortNote30(e) {
  const n = NOTES30[e && e.id];
  return n ? "\n\n" + n : "";
}

export const REVIEW30 = "(Automatic check, not from the user.) Before you finish, review your work against the original request: is anything missing, wrong or unverified? Fix it with your tools and check again. Then write your final reply the way you normally would; it replaces your draft. Keep it short. Files you saved are already on the user's screen, so never paste their contents: name them by path. If the draft was already right, repeat it unchanged.";
// v31: the review for code, done the way a senior engineer reviews before handing work over.
export const REVIEW_CODE30 = "(Automatic check, not from the user.) Before you finish, review the code like a senior engineer: (1) every feature the user asked for exists and is wired up, including the entry point they asked for (do not add a feature, command line, screen, option or file the user did not ask for: the review checks the request, it does not grow it); (2) the tests cover edge cases (empty data, invalid input, errors that should be raised, boundaries) and the entry point, not only the happy path: add the missing tests now; (3) run the whole suite again (run_project, or device_check on a computer) and fix whatever fails. Then write ONE final reply, which replaces everything you wrote before (never repeat or continue an earlier summary): what you built, which files, the exact result of the last run and how to run it, in a few lines. The files are already on the user's screen: never paste their contents, name them by path.";
export function reviewFor30(tools) {
  const code = (tools || []).some((x) => /^(write_files|edit_files|run_project|run_code|create_artifact|update_artifact|device_(write|edit|multi_edit|bash|check))$/.test(String(x && x.name || "")) && !(x.name === "create_artifact" && /^(html|react|svg|mermaid|markdown|document)$/.test(String((x.input || {}).type || ""))));
  return code ? REVIEW_CODE30 : REVIEW30;
}

// Providers that cost money per call. They are never picked for chat and never used as a fallback.
export const PAID30 = ["anthropic", "meta", "openai", "deepseek", "xai", "together", "huggingface", "bedrock"];
export function isPaid30(provider) { return PAID30.indexOf(String(provider || "")) >= 0; }

// High and above start on the bigger free model of the same provider.
const BIG30 = {
  "@cf/openai/gpt-oss-20b": "@cf/openai/gpt-oss-120b",
  "groq:openai/gpt-oss-20b": "groq:openai/gpt-oss-120b",
  "ollama:gpt-oss:20b": "ollama:gpt-oss:120b",
  "ollama_local:gpt-oss:20b": "ollama_local:gpt-oss:20b",
  "openrouter:openai/gpt-oss-20b:free": "openrouter:openai/gpt-oss-120b:free"
};
export function bigFor30(model) { return BIG30[String(model || "")] || model; }

// A draft that the review turned into a much shorter note ("looks good") is put back, so the answer is never lost.
export function keepDraft30(draft, finalText, toolsNow) {
  if (!draft || !draft.text) return false;
  const f = String(finalText || "").trim();
  if (toolsNow > draft.tools) return !f;
  return f.length < Math.min(400, Math.floor(draft.text.trim().length * 0.4));
}

// Thoughts that a model wrote inline between <think> tags, so they can be shown as reasoning instead of being thrown away.
export function thinkOut30(text) {
  const t = String(text || ""), parts = [];
  t.replace(/<think>([\s\S]*?)<\/think>/gi, (m, a) => { if (String(a).trim()) parts.push(String(a).trim()); return ""; });
  if (!parts.length) { const i = t.search(/<\/think>/i); if (i > 0 && !/<think>/i.test(t.slice(0, i))) parts.push(t.slice(0, i).trim()); }
  return parts.join("\n\n");
}

// A message that works for hours collects hundreds of steps. Before it is saved, the oldest steps keep their short
// summary and lose their long inputs and outputs, so the saved message always fits in one database row.
function slimInput30(inp) {
  if (!inp || typeof inp !== "object" || Array.isArray(inp)) return inp;
  const o = {};
  for (const k of Object.keys(inp)) {
    const v = inp[k];
    if (typeof v === "string") o[k] = v.length > 300 ? v.slice(0, 200) + "… (" + v.length + " characters)" : v;
    else if (typeof v === "number" || typeof v === "boolean" || v == null) o[k] = v;
    else { let j = ""; try { j = JSON.stringify(v); } catch (e) { j = ""; } o[k] = j.length > 300 ? "(" + j.length + " characters)" : v; }
  }
  return o;
}
export function slimRecord30(record, limit) {
  try {
    const max = limit || 700000;
    if (record.reasoning && record.reasoning.length > 60000) record.reasoning = "…" + record.reasoning.slice(-50000);
    const tools = record.tools || [];
    const size = () => { let n = 0; for (const t of tools) { n += String(t.output || "").length; try { n += JSON.stringify(t.input || "").length; } catch (e) {} } return n; };
    // Keep the newest steps whole; if they alone are still too big, keep fewer.
    for (const keep of [30, 6, 0]) {
      if (size() < (keep === 30 ? max : 1400000)) break;
      if (tools.length <= keep) continue;
      for (let i = 0; i < tools.length - keep; i++) {
        const t = tools[i];
        if (t.slim30) continue;
        t.output = String(t.brief || t.output || "").slice(0, 400);
        t.input = slimInput30(t.input);
        t.slim30 = 1;
      }
    }
  } catch (e) {}
  return record;
}

// v31: a reply must not repeat a file that was saved in this message (the user already sees it as a card).
// A fenced block of 12 or more lines that is mostly the same lines as one of those files (as saved now, or as written)
// becomes one short line naming the file. When the person asked to see the code, nothing is changed.
function touched31(tools) {
  const paths = new Set(), ids = new Set(), written = [];
  for (const t of tools || []) {
    const i = (t && t.input) || {}, n = String(t && t.name || "");
    if (n === "write_files" && Array.isArray(i.files)) for (const f of i.files) { if (!f) continue; paths.add(String(f.path || f.title || "")); if (f.content) written.push({ path: String(f.path || f.title || "the file"), content: String(f.content) }); }
    else if (n === "edit_files" && Array.isArray(i.edits)) for (const e of i.edits) { if (e) paths.add(String(e.file || e.path || "")); }
    else if (n === "create_artifact") { paths.add(String(i.title || "")); if (i.content) written.push({ path: String(i.title || "the file"), content: String(i.content) }); }
    else if (n === "update_artifact") { if (i.title) paths.add(String(i.title)); if (i.artifact_id) ids.add(String(i.artifact_id)); }
    else if (n === "device_write" && i.content) written.push({ path: String(i.path || "the file"), content: String(i.content) });
  }
  paths.delete("");
  return { paths, ids, written };
}
export function dedupeCode30(text, tools, current, ask) {
  if (/\b(show|paste|print|display|give|send|see)\b[^.?!]{0,40}\b(code|file|files|source|script)\b/i.test(String(ask || ""))) return text;
  const T = touched31(tools);
  const files = T.written.slice();
  for (const r of current || []) if (r && r.content && (T.paths.has(String(r.title)) || T.ids.has(String(r.id)))) files.push({ path: String(r.title), content: String(r.content) });
  if (!files.length || String(text || "").indexOf("\x60\x60\x60") < 0) return text;
  const norm = (s) => String(s).split("\n").map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim());
  const sets = files.map((f) => ({ path: f.path, n: norm(f.content).length, set: new Set(norm(f.content).map((l) => l.trim())) }));
  return String(text).replace(/\x60\x60\x60[^\n]*\n([\s\S]*?)\n?\x60\x60\x60/g, (m, body) => {
    const L = norm(body);
    if (L.length < 12) return m;
    for (const f of sets) {
      const hit = L.filter((l) => f.set.has(l.trim())).length;
      if (hit >= L.length * 0.85 && L.length >= Math.min(12, f.n * 0.5)) return "_Saved as \x60" + f.path + "\x60._";
    }
    return m;
  });
}

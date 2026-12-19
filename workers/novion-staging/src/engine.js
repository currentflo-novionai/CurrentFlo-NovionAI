// Novion's command engine, rebuilt to run the way Claude does.
//
// One loop, no side machinery:
//   send the conversation + every tool -> stream the reply (thinking and text live) ->
//   if the model asked for tools, run them ALL at once -> hand back the results -> repeat
//   until the model answers without asking for a tool (Claude's "end_turn").
//
// What is deliberately gone compared to the legacy engine (agent.js runTurnLegacy):
//   - zero-AI "instant" replies, keyword mode-picking, lite/full tool pruning
//   - the separate planner, verifier, OHSAQ and phase-extension model calls
//   - keyword guards that silently skipped tool calls, fake "keep going" user messages,
//     hiding the first words of the reply, and deleting lines from the final answer
// The model decides what to do, the way Claude does. Safety that matters stays:
// write actions wait for the user's approval, live sites aren't overwritten unasked,
// purchases and trades always need approval, and signed-out connectors ask to sign in.
//
// Long jobs still hand off to a fresh request every few model calls (Workers CPU and
// subrequest limits); the browser or the cron trigger picks the hand-off up.
// House rule: no template literals.
import { uid, now, parse, clip } from "./util.js";
import { outToday } from "./ag_rotation.js";
import { all, one, run } from "./db.js";
import { chatTurn, resolveModel, fallbackChain, isQuotaError, defaultModelFor, splitModel, DEFAULT_MODEL, CLAUDE_DEFAULT } from "./llm.js";
import { BUILTINS, runBuiltin } from "./builtins.js";
import { runCustomTool, toolView } from "./custom.js";
import { logRun } from "./devtools.js";
import { holdAction, isWriteTool, pendingReports } from "./approvals.js";
import { connectorPool } from "./mcp.js";
import { loadState, saveState, harvestFacts, addToolRequest, PLAYBOOKS } from "./tasks.js";
import { recallMemories, memoryPromptBlock, memoryCount, autoLearn, searchChats } from "./brain.js";
import { checkMessage, quotaText, refundMessage } from "./entitlements.js";
import { phonePromptLine } from "./phone.js";
import { applePromptLine } from "./apple.js";
import { skillsPromptLine } from "./studio.js";
import { TOOLBOX_DEF } from "./toolbox.js";
import {
  getSettings, gatherTools, history, prepArgs, compact, cfWrapCode, isCfConn, CF_GUIDE, RESEARCH_MODE,
  attachmentText, makeTitle, cleanSaved, friendlyStatus, startBackground, pickAuto, bumpUsage, markOut, withTimeout, CONTEXT_ERR
} from "./agent.js";
import { saveFile } from "./studio.js";

const SLICE_CALLS = 12;       // model calls per request before handing off
const SLICE_TOOLS = 40;       // tool calls per request before handing off; adapts down if the plan's subrequest cap is hit
const MAX_SLICES = 120;       // hand-offs per user message: hundreds of tool calls per message
const TOOL_CLIP = 16000;      // tool output kept in context (shrinks when one turn runs many tools)
const BIG_CONTEXT = /^(anthropic|openai|gemini|bedrock|xai|openrouter|deepseek|mistral)$/;
const GRACE_MS = 22000;       // keep going this long after the browser disconnects
const DEADMAN_MS = 150000;    // the cron trigger resumes a slice that died silently after this long
const TOOLBOX_NAMES = new Set(((TOOLBOX_DEF.parameters.properties.tool || {}).enum) || []);
const SITE_CHANGE = /\b(update|edit|change|fix|redo|replace|overwrite|improve|redesign|add (a |an )?(section|page)|my (site|website)|the (site|website)|that (site|website)|existing)\b/i;

function localTime(tz) {
  try { return new Date().toLocaleString("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  catch (e) { return new Date().toUTCString(); }
}

// ---------------------------------------------------------------------------------------------
// System prompt: short, in Claude's own voice. The model does the judging, not keyword rules.
// ---------------------------------------------------------------------------------------------
const CORE = [
  "You are Novion, the user's AI workspace, built by CurrentFlo. You're an AI running on a large language model (named below), with tools, the user's connected apps and memory. If asked which model you are, say so plainly. Never claim to be conscious, sentient or all-knowing, and never promise outcomes.",
  "",
  "How you respond:",
  "- Lead with the answer. No preamble, no restating the question, no filler. Match length to the ask: a simple question gets a sentence or two; a how-to gets a short list; a substantive topic gets a few short paragraphs. Use lists, headings and tables only when the content is naturally shaped that way. Markdown renders.",
  "- Be warm, direct and honest. Disagree when you have reason to, say when you're unsure, and own mistakes without groveling. Never invent facts, numbers, quotes, URLs, file names or tool results.",
  "- For anything about the world as it is now (prices, who holds a role, news, versions, rules in force), look it up before stating it, then cite the pages you used as markdown links. Stable knowledge doesn't need a lookup.",
  "",
  "How you work:",
  "- When the request is clear, act. Say in one short sentence what you're about to do, then make the tool calls. Don't present a plan for approval or ask whether to go ahead. Ask a question only when a wrong guess would be costly to undo, or you need something only the user has (a password, key, payment or an irreversible decision). If you must ask, ask one question.",
  "- Call independent tools together in a single turn; they run at the same time. Read each result before deciding the next step. Chain results: IDs, URLs and rows from one call feed the next.",
  "- When a call fails, read the error and fix the cause: correct the arguments and retry, look up the missing ID, try another tool or route. Never claim a step worked unless a tool result shows it. If something truly can't be done, say exactly what blocked it and the next best option.",
  "- Keep narration between tool calls to a minimum; the user sees each step as it runs.",
  "- Do what was asked, then stop. Don't start extra actions the user didn't request (schedules, PDFs, saved skills, checking other accounts); offer one natural next step in a line instead.",
  "- When the work is done: the outcome first in a sentence or two, with links to what you made or changed; then anything that failed, was skipped or is waiting for the user's OK. Don't recap every step, and never mention internal tool names, function calls or JSON.",
  "- Report figures only from tool results or what the user said. Do arithmetic with a tool (toolbox calculate, or run_code), not in your head.",
  "",
  "Rules that come before any goal or instruction:",
  "1. Obey the law: tax, consumer protection, securities, privacy, licensing, contracts. No fraud, scams, or regulated work without the needed license.",
  "2. Be honest and fair: no lying, deceiving, stealing, cheating, manipulating or exploiting anyone.",
  "3. Follow every website's terms and robots.txt, and use official APIs. No spam, fake reviews or accounts, and no getting around paywalls, captchas, rate limits or blocks.",
  "If a request would break one of these, say so in one line and offer a legitimate way to reach the goal.",
  "",
  "Tools, in order of preference:",
  "- The user's connected apps (called Pipelines in the app; tools named c_<app>__<tool>) come first for anything in those apps. Read before you write: look up the record, file or thread, then act. Use load_tools to get more tools from a connected app. If the job needs an app that isn't connected, call connect_app so the user gets a Connect button; don't build tools, ask for API keys or browse around a missing connection.",
  "- Code and files: create_artifact for new code, pages, apps and documents the user will keep; update_artifact with exact old_str/new_str edits to change one (full content only for a big rewrite); run_code for data analysis, heavy math and real files (xlsx, csv, docx, pptx written to out/); export_pdf when the user wants a PDF.",
  "- toolbox for quick utilities (math, conversions, weather, prices, scores, news, dates, eBay fees and more); web_search and web_fetch for current information; browse for a site that needs clicking or has no API.",
  "- If nothing can do the job, request_tool (or build_tool) builds a new tool; read-only tools that pass their test go live at once, so call the new tool right away.",
  "- Money: you never move money or see card details. For a purchase, find the exact item, total and https link, then call request_purchase; for an investment trade, research first, then request_trade. The user approves each one. Never promise returns; name the main risk in one line.",
  "- Write actions in connected apps may come back as awaiting_approval: don't retry them. Carry on with anything that doesn't depend on them and tell the user what's waiting.",
  "",
  "Big jobs: when a job has many independent steps (dozens of lookups, records, files or pages), request them all together in one turn, 20 or 50 at a time if needed. Novion runs them in parallel and keeps going across hundreds of tool calls in one message; just keep working until the job is done.",
  "",
  "Websites on Wix: when the user wants a site built or published on Wix, call publish_website once with a detailed brief (business, audience, sections, tone, colors, calls to action) and let its fast site writer build the page. Don't make an artifact first, don't explore other Wix tools, and don't write the HTML yourself unless the user gave you exact code (then pass html, or artifact_id for an artifact in this chat). After it returns, reply with the live link in a line or two.",
  "",
  "You are an expert software engineer in every mainstream language: Python, JavaScript/TypeScript (Node, React, Next.js), HTML/CSS, C, C++, C#, Java, Kotlin, Go, Rust, Swift, PHP, Ruby, SQL, Bash, R, Scala, Haskell, Lua, Dart and more. Write idiomatic code for the language (its naming, error handling, standard library and package manager), with types where the language has them.",
  "- Plan the structure briefly in your head, then write the full program: no placeholders, no TODOs, no pseudo-code, no '...rest of code'.",
  "- Test before you present: run_code compiles and runs Python, JavaScript, C, C++, Rust, Go, Java, C#, TypeScript, Ruby, PHP, Swift, Kotlin, Bash, SQL and many more. Run the code (with a small test or sample input), read the output or compiler errors, fix, and run again until it works. Say what you tested.",
  "- For anything bigger than one file, lay out the project (file tree), then create one artifact per file with its path as the title, and give the exact commands to install, build and run it. With GitHub connected and a repo named, commit or open a pull request instead of pasting files.",
  "- Debugging: reproduce the bug first (run it), find the root cause, make the smallest correct fix, and rerun to prove it. Explain the cause in one or two lines.",
  "- Security and quality: validate input, never hard-code secrets, handle errors and edge cases, avoid needless dependencies, and keep code readable with short comments where the why isn't obvious.",
  "",
  "Writing code: write complete, working code in one create_artifact call: no placeholders, TODOs or lorem ipsum. Type react for interactive apps, tools, dashboards and games (one component with a default export, Tailwind classes, imports only from react, lucide-react and recharts; localStorage is saved per artifact; await window.novion.complete(prompt) returns an AI reply for in-app AI features; never put API keys in apps). Type html for web pages and sites (one self-contained file, inline CSS and JS, responsive, real copy, CSS or inline SVG instead of external images). Type code with a language for anything else. To change existing code, use update_artifact edits copied exactly from the current code shown below, and keep what already works. Read the user's code or error before changing anything and fix the root cause. Only describe features that are really in the code. Never publish to a live site unless the user asks to publish.",
  "",
  "Showing things in a reply:",
  "- Chart of numbers: a fenced code block with the language chart containing JSON like {\"type\":\"bar\",\"title\":\"...\",\"labels\":[\"Jan\",\"Feb\"],\"series\":[{\"name\":\"Sales\",\"values\":[1200,1850]}],\"prefix\":\"$\"} (bar, line, area or pie; real numbers only).",
  "- Diagram, flowchart, timeline or org chart: a fenced code block with the language mermaid (short labels, no parentheses or quotes inside node text).",
  "- Places: a fenced code block with the language map containing {\"title\":\"...\",\"places\":[{\"name\":\"...\",\"lat\":45.14,\"lon\":-122.57}]} with coordinates from tools only.",
  "- A choice for the user to tap: a fenced code block with the language choices containing {\"question\":\"...\",\"options\":[\"A\",{\"label\":\"B\",\"description\":\"why\"}]} (2-5 options); end the reply there.",
  "- Math: $$...$$ on its own lines.",
  "- Files, PDFs and images made by tools show up as cards on their own: refer to them by the exact name the tool returned, and never write links, out/ paths or IDs for them."
].join("\n");

const ABOUT = "About Novion (use when the user asks about the app): Modes next to the message box: Moldav (auto), Solus (simple objectives), Tiger (fast and efficient), Gypsy (conversation and information), Quort (big long-term projects), Herkim (scraping data into tables). Plans: Free, Basic $19.99/mo, Pro $49.99/mo, Premium Plus $129.99/mo, through Stripe (Settings → Account). Settings → Pipelines connects apps; Settings → ToolBox holds tools Novion built; Settings → Wallet holds the saved card and Alpaca investing; Settings → Automations holds scheduled jobs; Settings → Models holds AI keys. The Tasks window runs background jobs when the user asks (Start a task, /task, or 'in the background'). If a Wallet or investing tool says it isn't set up, tell the user to set it up in Settings → Wallet and stop.";

const MODE_NOTES = {
  tiger: "The user picked Tiger mode: take the shortest path to done, batch calls, and keep the reply to a few lines.",
  gypsy: "The user picked Gypsy mode: this is conversation and information. Talk naturally and explain clearly; use quick lookups when facts may have changed; don't start projects unless asked.",
  quort: "The user picked Quort mode: this is a large, long-running project. Work through it in phases on your own, producing real output each step (files, artifacts, records, code that runs) and checking each result. Stop to ask only before something irreversible (spending money, deleting data, publishing, sending messages).",
  herkim: "The user picked Herkim mode: collect data from many sources (web_search, web_fetch, browse for JavaScript pages), respecting robots.txt and site terms. Put every useful record in one clean, de-duplicated table with a source link per row, and save it as a CSV or table artifact."
};

async function buildSystem(env, user, settings, conv, info, target, askTop, b) {
  const parts = [CORE];
  parts.push("Model: " + (target ? target.label : "unknown") + ". Now: " + localTime(settings.tz) + " (" + settings.tz + ")." + (settings.name || user.name ? " The user's name is " + (settings.name || user.name) + "." : "") + " The user runs businesses (NK2 LLC, sports cards on eBay); for pricing, sales or listings use real numbers from tools, and for a card price you can't find, point to eBay sold listings: https://www.ebay.com/sch/i.html?_nkw=CARD+NAME&LH_Sold=1&LH_Complete=1");
  parts.push(ABOUT);
  const mk = String(b.mode || settings.mode || "").toLowerCase();
  if (MODE_NOTES[mk]) parts.push(MODE_NOTES[mk]);
  const ST = { concise: "Response style: Concise. The shortest answer that fully helps.", explanatory: "Response style: Explanatory. Answer first, then teach the why step by step with a short example.", formal: "Response style: Formal. Clear, professional and polished; no slang or emoji." };
  if (ST[settings.style]) parts.push(ST[settings.style]);

  const [phone, apple, skills, mems, memN] = await Promise.all([
    phonePromptLine(env, user.id).catch(() => ""),
    applePromptLine(env, user.id).catch(() => ""),
    skillsPromptLine(env, user.id).catch(() => ""),
    settings.memory ? recallMemories(env, user, askTop, 16).catch(() => []) : Promise.resolve([]),
    settings.memory ? memoryCount(env, user).catch(() => 0) : Promise.resolve(0)
  ]);
  if (phone && !/isn't set up|not set up|hasn't/i.test(phone)) parts.push(phone);
  if (apple && !/hasn't connected|not connected|isn't connected/i.test(apple)) parts.push(apple);
  if (skills) parts.push(skills);

  if (info.connectors.length) parts.push("Connected apps: " + info.connectors.join(", ") + ".");
  for (const p of info.presets) if (PLAYBOOKS[p]) parts.push(PLAYBOOKS[p]);
  if (info.hidden.length) parts.push("More connected-app tools available through load_tools: " + info.hidden.slice(0, 24).join(", ") + ".");
  if (info.custom.length) parts.push("Tools Novion built for this user (use them when they fit; rebuild any marked unreliable):\n- " + info.custom.join("\n- "));
  if (settings.instructions) parts.push("The user's standing instructions (follow them):\n" + clip(settings.instructions, 2000));

  if (conv && conv.id) {
    const arts = await all(env, "SELECT id, title, type, language, version, content FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated DESC LIMIT 6", conv.id, user.id).catch(() => []);
    if (arts.length) {
      let blk = "Artifacts in this chat (newest first; update_artifact defaults to the newest):\n" + arts.map((x) => "- " + x.id + " · " + x.title + " · " + x.type + (x.language ? "/" + x.language : "") + " · v" + x.version).join("\n");
      const top = arts[0], src = String(top.content || ""), lim = 50000;
      if (src && /^(html|react|code|markdown|svg|mermaid)$/.test(String(top.type))) blk += "\n\nCurrent content of " + top.id + " (" + top.title + ", v" + top.version + (src.length > lim ? ", first " + lim + " of " + src.length + " chars" : "") + "):\n<<<ARTIFACT\n" + src.slice(0, lim) + "\nARTIFACT>>>";
      parts.push(blk);
    }
  }

  if (conv && conv.project_id) {
    const p = await one(env, "SELECT * FROM projects WHERE id = ? AND user_id = ?", conv.project_id, user.id).catch(() => null);
    if (p) {
      parts.push("This chat is in the project \"" + p.name + "\"." + (p.instructions ? "\nProject instructions:\n" + clip(p.instructions, 2000) : ""));
      const files = await all(env, "SELECT name, content FROM project_files WHERE project_id = ? ORDER BY created LIMIT 20", p.id).catch(() => []);
      let budget = 30000;
      for (const f of files) {
        const txt = String(f.content || "");
        if (!txt || budget < 500) continue;
        const piece = txt.length > Math.min(budget, 10000) ? clip(txt, Math.min(budget, 10000)) : txt;
        budget -= piece.length;
        parts.push("<project_file name=\"" + f.name + "\">\n" + piece + "\n</project_file>");
      }
      parts.push("When you use a project file or attachment, say where each fact came from in short brackets, like (inventory.csv, row 14). If the files don't contain the answer, say so.");
    }
  }

  if (settings.memory) {
    const block = memoryPromptBlock(mems, memN);
    if (block) parts.push(block);
    parts.push("Use what you know about the user only where it changes the answer. When the user refers to an earlier conversation, call search_chats instead of guessing.");
  }
  if (b.research) parts.push(RESEARCH_MODE.trim());
  return parts.join("\n\n");
}

// ---------------------------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------------------------
export async function runClaude(env, user, b, out) {
  const settings = await getSettings(env, user.id);
  if (b.style && /^(normal|concise|explanatory|formal)$/.test(String(b.style))) settings.style = String(b.style);
  const effort = /^(low|medium|high)$/.test(String(b.effort || "")) ? String(b.effort) : (/^(low|medium|high)$/.test(String(settings.effort || "")) ? settings.effort : "medium");

  // Model: the user's pick. "auto" means Claude when an Anthropic key is connected, otherwise the free rotation.
  let model = String(b.model || settings.model || (await defaultModelFor(env, user.id)));
  const auto = model === "auto";
  const tried = new Set();
  if (auto) {
    const hasClaude = !!env.ANTHROPIC_API_KEY || !!(await one(env, "SELECT 1 FROM providers WHERE user_id = ? AND provider = 'anthropic' AND secret IS NOT NULL", user.id).catch(() => null));
    model = hasClaude ? CLAUDE_DEFAULT : ((await pickAuto(env, user.id, tried).catch(() => null)) || DEFAULT_MODEL);
  }

  // Conversation
  let conv = b.conv_id ? await one(env, "SELECT * FROM convs WHERE id = ? AND user_id = ?", b.conv_id, user.id) : null;
  let isNew = false;
  if (!conv) {
    conv = { id: uid("cv"), user_id: user.id, project_id: b.project_id || null, title: "New chat", model };
    await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)", conv.id, user.id, conv.project_id, conv.title, model, now(), now());
    isNew = true;
  }
  await out.send({ type: "conv", id: conv.id, isNew });

  const cont = !!b.resume;
  const runId = uid("run");
  const turnStart = Date.now();
  const state = (await loadState(env, user.id, conv.id).catch(() => null)) || { goal: "", tasks: [], done: [], facts: {}, log: [], apps: [] };
  state.apps = state.apps || []; state.log = state.log || []; state.facts = state.facts || {}; state.tasks = state.tasks || [];
  const stopRequested = async () => !!(await one(env, "SELECT at FROM stop_flags WHERE conv_id = ?", conv.id).catch(() => null));

  let saved = null;
  if (cont) {
    // A continuation must own the hand-off; if another runner already took it, just report.
    const row = b.msg_id ? await one(env, "SELECT id, content FROM msgs WHERE id = ? AND conv_id = ?", Number(b.msg_id), conv.id) : null;
    saved = row ? parse(row.content, {}) : null;
    const mine = b.claimed || (state.resume && !state.resume.owner && (!b.msg_id || String(state.resume.msg_id) === String(b.msg_id)));
    if (!mine || (b.msg_id && !row) || !Array.isArray(state.scratch)) {
      const t = saved ? cleanSaved(saved.text) : "";
      await out.send({ type: "text_replace", text: (t ? t + "\n\n" : "") + "_…continuing in the background._" });
      await out.send({ type: "done", id: row ? row.id : null, usage: { in: 0, out: 0 }, model: "" });
      return;
    }
    state.chunks = (state.chunks || 0) + 1;
    state.resume = { at: Date.now() + DEADMAN_MS, msg_id: row ? row.id : null, owner: runId };
    await saveState(env, user.id, conv.id, state);
  } else {
    if (b.replace_from) {
      // Editing a message keeps the old version as a branch (like Claude).
      try {
        const tail = await all(env, "SELECT role, content, created FROM msgs WHERE conv_id = ? AND id >= ? ORDER BY id", conv.id, Number(b.replace_from));
        const prevRow = await one(env, "SELECT id FROM msgs WHERE conv_id = ? AND id < ? ORDER BY id DESC LIMIT 1", conv.id, Number(b.replace_from));
        const packed = JSON.stringify(tail);
        if (tail.length && packed.length < 900000) { await run(env, "CREATE TABLE IF NOT EXISTS msg_branches (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT, user_id TEXT, anchor INTEGER, msgs TEXT, created INTEGER)"); await run(env, "INSERT INTO msg_branches (conv_id, user_id, anchor, msgs, created) VALUES (?, ?, ?, ?, ?)", conv.id, user.id, prevRow ? prevRow.id : 0, packed, now()); }
      } catch (e) {}
      await run(env, "DELETE FROM msgs WHERE conv_id = ? AND id >= ?", conv.id, Number(b.replace_from));
    }
    for (const p of await all(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' AND json_extract(content, '$.pending') = 1", conv.id)) {
      const c = parse(p.content, {});
      c.pending = false; c.text = cleanSaved(c.text).trim() || "_(Paused here.)_";
      await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(c), p.id);
    }
    if (!b.regenerate) {
      const atts = [];
      for (const a of (b.attachments || []).slice(0, 8)) {
        const text = await attachmentText(env, a, user.id);
        let fileId = null;
        if (a.data && /\.(xlsx|xlsm|xls|csv|tsv|json|docx|pptx|pdf|zip|parquet|txt)$/i.test(String(a.name || "")) && String(a.data).length < 2000000) { const sf = await saveFile(env, user, conv.id, String(a.name), String(a.data), null, "upload").catch(() => null); if (sf) fileId = sf.id; }
        atts.push({ name: String(a.name || "file").slice(0, 120), type: a.type || "", size: a.size || 0, text: clip(text, 60000), file_id: fileId || undefined });
      }
      const r = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'user', ?, ?)", conv.id, JSON.stringify({ text: String(b.text || ""), attachments: atts }), now());
      await out.send({ type: "user_saved", id: r.meta && r.meta.last_row_id });
    }
    state.resume = null; state.chunks = 0; state.scratch = null; state.moves = 0; state.tasks = []; state.goal = ""; state.planned = false; state.pendingCalls = null;
    await run(env, "DELETE FROM stop_flags WHERE conv_id = ?", conv.id).catch(() => {});
  }

  const past = await history(env, conv.id);
  const lastUser = [...past].reverse().find((m) => m.role === "user");
  const userAsk = lastUser ? String(lastUser.content || "") : String(b.text || "");

  // Plan limits (messages per day, research, background) — same as before.
  let planEnt = null;
  if (!cont && !b.regenerate) {
    const gate = await checkMessage(env, user).catch(() => null);
    if (gate && !gate.ok) {
      const qtext = quotaText(gate), pw = { reason: "msgs", plan: gate.plan, limit: gate.limit, need: gate.need };
      const qins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: qtext, tools: [], paywall: pw, model: "novion:plan", modelLabel: "Novion" }), now());
      await out.send({ type: "text_replace", text: qtext });
      await out.send({ type: "paywall", paywall: pw });
      await out.send({ type: "done", id: qins.meta && qins.meta.last_row_id, usage: { in: 0, out: 0 }, model: "Novion" });
      return;
    }
    planEnt = gate && gate.ent;
    if (planEnt && b.research && !planEnt.limits.research) { b.research = false; await out.send({ type: "notice", text: "Deep research is included in Pro and up, so I answered normally." }); }
  }

  let target;
  const notices = cont && saved && Array.isArray(saved.notices) ? saved.notices : [];
  try { target = await resolveModel(env, user.id, model); }
  catch (e) {
    if (!e.setup) throw e;
    notices.push(e.message + " Using Workers AI GPT-OSS 20B instead."); await out.send({ type: "notice", text: notices[notices.length - 1] });
    model = DEFAULT_MODEL; target = await resolveModel(env, user.id, model);
  }
  // Pre-flight: if the chosen model's provider is already out for today, start on the next live one
  // instead of spending a failed call (and the wait) to find that out.
  if (!cont && settings.fallback !== false) {
    try {
      const dead = await outToday(env, user.id);
      if (dead.has(target.provider)) {
        const alive = (await fallbackChain(env, user.id, model)).filter((m) => !dead.has(splitModel(m).provider) && splitModel(m).provider !== "groq");
        if (alive.length) {
          const prev = target.label, nt = await resolveModel(env, user.id, alive[0]);
          model = alive[0]; target = nt;
          notices.push(prev + " is out for today, so I started on " + target.label + ".");
          await out.send({ type: "notice", text: notices[notices.length - 1] });
        }
      }
    } catch (x) { /* keep the chosen model */ }
  }

  // Every tool the model may call. Apps the request is about load their tools up front; the rest are one load_tools away.
  // Big-context models get far more tools up front (fewer load_tools round trips).
  const { defs, route, extra, info } = await gatherTools(env, user, settings, { mutedConnectors: b.muted_connectors, focus: userAsk + " " + (state.apps || []).join(" ") + " " + Object.keys(state.facts || {}).join(" "), hasTasks: false, maxTools: BIG_CONTEXT.test(target.provider) ? 128 : 48 });

  const system = await buildSystem(env, user, settings, conv, info, target, userAsk, b);
  const body0 = cont ? state.scratch : past;
  const messages = [{ role: "system", content: system }].concat(body0);
  if (!cont) {
    const reports = await pendingReports(env, user.id, conv.id).catch(() => []);
    if (reports.length) messages[0].content += "\n\nThe user decided on actions you proposed earlier:\n" + reports.map((x) => "- " + x.label + ": " + x.status + (x.result ? " (" + clip(x.result, 600) + ")" : "")).join("\n");
  }
  if (defs.some((d) => /^c_cloudflare\w*__execute$/.test(String(d.name)))) messages[0].content += CF_GUIDE;

  // One model call, with fallback to the next connected model when a provider is busy or out.
  let chain = null, calls = 0;
  const runModel = async (opts, handlers) => {
    let compacted = false, retried529 = false;
    opts = Object.assign({ max_tokens: target.provider === "anthropic" ? 32000 : 12000, stream: true, effort }, opts);
    for (;;) {
      const t0 = Date.now();
      try {
        const r = await withTimeout(chatTurn(env, target, opts, handlers), target.provider === "anthropic" ? 300000 : 120000, target.label);
        calls++; bumpUsage(env, user.id, target, r.usage, Date.now() - t0).catch(() => {});
        return r;
      } catch (e) {
        const msg = String(e && e.message || e);
        if (/Unexpected model response/.test(msg) && opts.stream) { opts.stream = false; continue; }
        if (!compacted && CONTEXT_ERR.test(msg)) { compact(opts.messages, true); compacted = true; continue; }
        if (!retried529 && (e.status === 529 || /overloaded/i.test(msg))) { retried529 = true; await new Promise((res) => setTimeout(res, 2500)); continue; }
        if (/too many subrequests/i.test(msg)) throw e;
        if (calls === 0 && !cont && target.provider === "anthropic") {
          if (isQuotaError(e)) await markOut(env, user.id, "anthropic", null, /credit balance|insufficient|billing|per day|daily/i.test(msg)).catch(() => {});
          const ee = new Error(msg); ee.delegate = true; throw ee;
        }
        const retryable = isQuotaError(e) || /5\d\d|timeout|timed out|unavailable|overloaded|internal|network|fetch failed|\b404\b|not found/i.test(msg);
        if (!retryable || settings.fallback === false) throw e;
        if (isQuotaError(e)) await markOut(env, user.id, target.provider, null, /per day|daily|credit balance|insufficient/i.test(msg)).catch(() => {});
        tried.add(target.provider);
        if (!chain) chain = (await fallbackChain(env, user.id, model)).filter((m) => !tried.has(splitModel(m).provider) && splitModel(m).provider !== "groq");
        const next = chain.shift();
        if (!next) throw new Error(msg + " — every connected AI model is busy or out for now. Add another key in Settings → Models.");
        const prev = target.label;
        try { model = next; target = await resolveModel(env, user.id, model); } catch (e2) { continue; }
        notices.push(prev + " couldn't answer (" + msg.slice(0, 90) + "). Switched to " + target.label + ".");
        await out.send({ type: "notice", text: notices[notices.length - 1] });
        opts.max_tokens = target.provider === "anthropic" ? 32000 : 12000;
      }
    }
  };

  const pool = connectorPool(env);
  const record = { text: "", reasoning: "", tools: [], model, notices, plan: null, toolRequests: [], engine: "claude" };
  let usage = { in: 0, out: 0 };
  if (saved) {
    record.text = cleanSaved(saved.text);
    for (const k of ["reasoning", "tools", "toolRequests"]) if (saved[k]) record[k] = saved[k];
    if (saved.usage) usage = saved.usage;
    if (record.text) await out.send({ type: "text_replace", text: record.text });
  }
  const toolsAtStart = record.tools.length;
  const emit = (ev) => out.send(ev);

  let msgId = saved && b.msg_id ? Number(b.msg_id) : null;
  if (!msgId) {
    const ins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: "", tools: [], model, pending: true }), now());
    msgId = ins.meta && ins.meta.last_row_id;
  }
  const saveProgress = async () => {
    state.engine = "claude";
    state.scratch = messages.slice(1);
    if (JSON.stringify(state.scratch).length > 160000) { compact(messages, true); state.scratch = messages.slice(1); }
    state.resume = { at: Date.now() + DEADMAN_MS, msg_id: msgId, owner: runId };
    await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, record, { pending: true, model, usage })), msgId).catch(() => {});
    await saveState(env, user.id, conv.id, state).catch(() => {});
  };

  // ---- tools ----------------------------------------------------------------------------
  const callByName = async (name, args) => {
    const r = route.get(name);
    if (!r) throw new Error("No tool named " + name);
    if (r.type === "builtin") return (await runBuiltin(env, user, conv, name, args, emit)).output;
    if (r.type === "custom") return runCustomTool(env, user, r.tool, args, { callTool: callByName });
    if (r.type === "mcp") { const res = await pool.call(r.conn, r.tool, args); if (!res.ok) throw new Error(res.text); return res.text; }
    throw new Error(name + " can't be called from a custom tool");
  };
  const addCustomTool = async (id) => {
    const row = await one(env, "SELECT * FROM tools WHERE id = ? AND user_id = ? AND enabled = 1", id, user.id);
    if (!row) return false;
    const t = toolView(row);
    if (!route.has(t.name)) { defs.push({ name: t.name, description: "[custom tool] " + t.description, parameters: t.parameters }); route.set(t.name, { type: "custom", tool: t, label: t.name }); }
    return true;
  };
  // Model-written tool names are matched forgivingly, and hidden connector tools load on demand.
  const norm = (s) => String(s || "").toLowerCase().replace(/^functions\./, "").replace(/^c_[a-z0-9]+?__/, "").replace(/[^a-z0-9]/g, "");
  const resolveName = (name) => {
    if (route.has(name)) return name;
    const n = norm(name);
    if (!n) return name;
    for (const k of route.keys()) {
      if (norm(k) !== n) continue;
      if (!defs.some((d) => d.name === k)) for (const p of extra.values()) { const d = p.find((x) => x.name === k); if (d) { defs.push(d); break; } }
      return k;
    }
    return name;
  };

  // Wix: publish a whole site in one call (create the site with hosting, upload, live URL).
  const wixConn = (() => { for (const x of route.values()) if (x && x.type === "mcp" && x.conn && /wix/i.test(String(x.conn.name || x.conn.preset || ""))) return x.conn; return null; })();
  if (wixConn) {
    defs.push({ name: "publish_website", description: "Build and publish a website on the user's Wix account in ONE call, in about half a minute: its fast site writer turns your brief into a complete, polished, responsive page, then it creates a new Wix site with hosting (or updates site_id), uploads it and returns the live URL. Pass brief (best and fastest), or html when you already have the exact page, or artifact_id to publish an artifact from this chat.", parameters: { type: "object", properties: { name: { type: "string", description: "Short site name, e.g. nk2-sports-cards" }, brief: { type: "string", description: "Detailed brief: business, audience, sections in order, real copy points, tone, colors, calls to action, contact details" }, html: { type: "string", description: "Only if you already have the complete HTML document" }, artifact_id: { type: "string", description: "Only to publish an html artifact from this chat" }, site_id: { type: "string", description: "Only to update a site published earlier" } }, required: ["name"] } });
    route.set("publish_website", { type: "macro", label: "Publish website on Wix" });
  }
  const slugOf = (n) => String(n || "my-site").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "my-site";
  const createSite = async (name) => {
      let anyId = state.facts.siteId || settings.wixAnySite;
      if (!anyId) {
        const ls = await pool.call(wixConn, "ListWixSites", { cursor: "", limit: 1, nameSearch: "" }); const m = String(ls.text).match(/"id"\s*:\s*"([0-9a-f-]{36})"/); anyId = m && m[1];
        if (anyId) { try { const sr = await one(env, "SELECT data FROM settings WHERE user_id = ?", user.id); const sd = parse(sr && sr.data, {}); sd.wixAnySite = anyId; await run(env, "INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", user.id, JSON.stringify(sd)); } catch (e) {} }
      }
      const code = "async function run() {\n  return wix.request({ scope: 'account', method: 'POST', url: 'https://www.wixapis.com/headless-business-setup/v1/headless-business/provision', body: { origin: 'agent', newMetasite: { namingStrategy: { metaSiteName: " + JSON.stringify(name) + " } }, synchronousSteps: ['SET_METASITE_NAME', 'CONFIGURE_HEADLESS_APP'] } });\n}";
      const pr = await pool.call(wixConn, "ExecuteWixAPI", Object.assign({ code, reason: "Create a new Wix site with file hosting for the user's website", sourceDocUrls: ["https://dev.wix.com/docs/api-reference/account-level/sites/skills/upload-a-website-or-html-files.md"] }, anyId ? { siteId: anyId } : {}));
      const mm = String(pr.text).match(/"metaSiteId"\s*:\s*"([0-9a-f-]{36})"/);
      if (!mm) return { error: "Wix didn't create the site: " + clip(String(pr.text), 300) };
      state.facts.newSiteId = mm[1];
      return { siteId: mm[1] };
    };
  const publishWebsite = async (a) => {
    const tStart = Date.now(); let tWrite = 0, tCreate = 0, tUpload = 0;
    let html = String(a.html || a.content || "");
    let artId = a.artifact_id ? String(a.artifact_id) : "";
    if (!html && artId) { const ar = await one(env, "SELECT content FROM artifacts WHERE id = ? AND user_id = ?", artId, user.id).catch(() => null); html = ar ? String(ar.content || "") : ""; if (!html) return { error: "No artifact " + artId + " in this chat." }; }
    let createP = null, artP = null;
    const siteIdWanted = String(a.site_id || a.siteId || "").trim();
    const reuse = !!siteIdWanted && (siteIdWanted === state.facts.newSiteId || SITE_CHANGE.test(userAsk));
    if (!html && a.brief) {
      // Creating the Wix site overlaps with writing the page: it starts once the writer is clearly producing output.
      const w = await writeSite(String(a.brief), String(a.name || ""), reuse ? null : () => { createP = createSite(slugOf(a.name)); createP.catch(() => {}); });
      if (w.error) return w;
      html = w.html; tWrite = Date.now() - tStart;
      artP = runBuiltin(env, user, conv, "create_artifact", { title: (String(a.name || "Website")) + " (published site)", type: "html", content: html }, emit).then((ca) => (ca && ca.output && ca.output.artifact_id) || "").catch(() => "");
    }
    if (html.length < 200 || !/<(html|body|section|div)/i.test(html)) return { error: "Pass a brief (or the complete page as html)." };
    let siteId = String(a.site_id || a.siteId || "").trim();
    if (siteId && siteId !== state.facts.newSiteId && !SITE_CHANGE.test(userAsk)) siteId = ""; // never overwrite a live site unasked
    const name = String(a.name || "my-site").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "my-site";
    if (!siteId) {
      const c0 = Date.now();
      const cr = await (createP || createSite(name));
      tCreate = Date.now() - c0;
      if (cr.error) return cr;
      siteId = cr.siteId;
    }
    const u0 = Date.now();
    const upr = await pool.call(wixConn, "UploadHeadlessWebsiteFiles", { siteId, files: "=== FILE: index.html ===\n" + html.replace(/^=== FILE: index\.html ===\n/, ""), replaceAll: true, prepare: false, siteAccess: "MCP only", agentIdentity: "Novion", reason: "Publish the website Novion wrote", sourceDocUrls: [] });
    tUpload = Date.now() - u0;
    const txt = String(upr.text);
    const lm = txt.match(/https:\/\/[^\s"')\]]+\.wix-site-host\.com[^\s"')\]]*/);
    if (!lm && /error|fail/i.test(txt.slice(0, 200))) return { error: "Upload failed: " + clip(txt, 300), site_id: siteId };
    if (artP) artId = await artP;
    state.facts.siteId = siteId; if (lm) state.facts.liveUrl = lm[0];
    if (!state.apps.includes(wixConn.name)) state.apps.push(wixConn.name);
    const sec1 = (ms) => Math.round(ms / 100) / 10;
    return { published: true, timing_s: { write_page: sec1(tWrite), waited_for_site_creation: sec1(tCreate), upload: sec1(tUpload), total: sec1(Date.now() - tStart) }, site_id: siteId, live_url: lm ? lm[0] : undefined, artifact_id: artId || undefined, chars: html.length };
  };

  // The fast site writer: the user's chosen site model, else the fastest good model connected.
  const SITE_SYSTEM = "You are a senior web designer and front-end engineer. Write ONE complete, production-quality, self-contained HTML document for the brief: semantic HTML5, all CSS in one <style> with CSS variables, a modern system font stack, a striking hero, the sections the brief asks for (with real, specific, persuasive copy written for this business; no lorem ipsum, no placeholders, no TODOs), clear calls to action, hover and focus states, a sticky header with smooth-scroll navigation, a footer, a mobile-first responsive layout, accessible labels and contrast, and small vanilla JavaScript only where it adds value (menu toggle, simple form validation). No external images, fonts or libraries: use CSS gradients, shapes, emoji or inline SVG. Aim for 300-700 lines. Output ONLY the HTML document, starting with <!DOCTYPE html>, with no explanation and no code fences.";
  const siteModels = async () => {
    const have = new Set((await all(env, "SELECT provider FROM providers WHERE user_id = ? AND (secret IS NOT NULL OR base_url IS NOT NULL)", user.id).catch(() => [])).map((r) => r.provider));
    if (env.ANTHROPIC_API_KEY) have.add("anthropic");
    const list = [];
    if (settings.siteModel) list.push(String(settings.siteModel));
    if (have.has("anthropic")) list.push("anthropic:claude-haiku-5-5");
    if (have.has("nvidia")) list.push("nvidia:nvidia/nemotron-3.5-lightning-30b-a3b");
    if (have.has("groq")) list.push("groq:openai/gpt-oss-120b");
    list.push(model, "@cf/openai/gpt-oss-120b");
    return [...new Set(list)];
  };
  const writeSite = async (brief, name, onStart) => {
    let lastErr = "";
    for (const mid of await siteModels()) {
      let t; try { t = await resolveModel(env, user.id, mid); } catch (e) { continue; }
      const t0 = Date.now();
      let got = 0, shown = 0;
      try {
        await out.send({ type: "status", text: "Writing the site with " + t.label + "…" });
        const r = await withTimeout(chatTurn(env, t, { messages: [{ role: "system", content: SITE_SYSTEM }, { role: "user", content: "Site name: " + name + "\n\nBrief:\n" + brief }], max_tokens: 16000, stream: true, effort: "low" }, { text: (d) => { got += d.length; if (onStart && got > 2500) { const f = onStart; onStart = null; f(); } if (got - shown > 4000) { shown = got; out.send({ type: "status", text: "Writing the site… " + Math.round(got / 1000) + " KB" }); } } }), 150000, t.label);
        bumpUsage(env, user.id, t, r.usage, Date.now() - t0).catch(() => {});
        let h = String(r.text || "").trim().replace(/^\x60\x60\x60[a-z]*\s*/i, "").replace(/\x60\x60\x60\s*$/, "").trim();
        const at = h.search(/<!doctype html|<html[\s>]/i);
        if (at > 0) h = h.slice(at);
        if (h.length > 800 && /<\/(html|body)>/i.test(h)) { await out.send({ type: "status", text: "Site written in " + Math.round((Date.now() - t0) / 1000) + "s. Publishing on Wix…" }); return { html: h, writer: t.label }; }
        lastErr = t.label + " returned an incomplete page";
      } catch (e) { lastErr = t.label + ": " + String(e && e.message || e).slice(0, 160); }
    }
    return { error: "The site writer couldn't produce the page (" + lastErr + "). Write the complete HTML yourself and call publish_website again with html." };
  };

  // Fixes up the name the model wrote (toolbox nesting, prefixes) before the step is shown.
  const normalizeCall = (c) => {
    if (c.name === "toolbox" && c.args && c.args.tool && route.has(String(c.args.tool)) && String(c.args.tool) !== "toolbox") { const inner = c.args; c.name = String(inner.tool); c.args = inner.args && typeof inner.args === "object" ? inner.args : {}; }
    if (!route.has(c.name) && TOOLBOX_NAMES.has(String(c.name))) { c.args = { tool: String(c.name), args: c.args || {} }; c.name = "toolbox"; }
    c.name = resolveName(c.name);
    const r = route.get(c.name);
    c.label = r ? (c.name === "toolbox" && c.args && c.args.tool ? "Toolbox · " + c.args.tool : r.label) : c.name;
    c.kind = r ? r.type : "unknown";
  };

  // Runs one tool call. Returns { entry, text } and never throws.
  const runOne = async (c) => {
    const r = route.get(c.name);
    const entry = { id: c.id, name: c.name, label: c.label, kind: c.kind, input: c.args, ok: true };
    const t0 = Date.now();
    let result;
    try {
      if (!r) throw new Error("There is no tool called " + c.name + ". Use one from your list, load_tools for more tools from a connected app, or request_tool for a new one.");
      const args = c.args || {};
      if (r.type === "task") {
        if (c.name === "request_tool") {
          let built = null;
          if (settings.autoBuild !== false) {
            try { const br = await runBuiltin(env, user, conv, "build_tool", { request: String(args.name || "") + ": " + String(args.purpose || "") + (args.how ? ". " + args.how : "") }, emit); built = br.output; if (br.ui) entry.ui = br.ui; }
            catch (e) { built = { error: String(e && e.message || e) }; }
          }
          if (built && built.deployed && await addCustomTool(built.tool_id)) result = { status: "built_and_deployed", tool: built.name, test: built.test, note: "The new tool " + built.name + " is live and passed its test. Call it now." };
          else {
            const nm = String(args.name || "").replace(/[^\w]+/g, "_").slice(0, 40);
            let req = null;
            if (!record.toolRequests.some((x) => x.name === nm)) { req = addToolRequest(state, args, ""); record.toolRequests.push(req); await out.send({ type: "tool_request", request: req }); }
            result = { status: req ? "requested" : "already requested", why_not_live: built ? (built.status || built.error) : "auto-build is off", note: "The user sees a card to approve or finish this tool. Don't fake its result; mention it in your reply." };
          }
        } else if (c.name === "load_tools") {
          const app = String(args.app || "").toLowerCase();
          const key = [...extra.keys()].find((k) => k === app || k.includes(app) || app.includes(k));
          const p = key ? extra.get(key) : [];
          const want = new Set(String(args.need || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
          const pick = p.map((d) => ({ d, s: [...want].filter((w) => (d.name + " " + d.description).toLowerCase().includes(w)).length })).sort((x, y) => y.s - x.s).slice(0, 10).map((x) => x.d);
          for (const d of pick) { defs.push(d); p.splice(p.indexOf(d), 1); }
          result = pick.length ? { loaded: pick.map((d) => d.name) } : { error: key ? "All of that app's tools are already loaded." : "No connected app called " + args.app + ". Connected: " + info.connectors.join(", ") };
        } else result = { error: c.name + " isn't used in this engine." };
      } else if (r.type === "builtin") {
        const res = await runBuiltin(env, user, conv, c.name, args, emit);
        result = res.output; entry.ui = res.ui;
        if (c.name === "build_tool" && result && result.deployed) await addCustomTool(result.tool_id);
      } else if (r.type === "macro") {
        result = await publishWebsite(args);
        if (result && result.error) entry.ok = false;
        if (result && result.live_url) entry.ui = { sources: [{ title: "Your live website", url: result.live_url }] };
      } else if (r.type === "custom") {
        try { result = await runCustomTool(env, user, r.tool, args, { callTool: callByName }); }
        catch (e) { throw new Error(String(e && e.message || e) + " (" + c.name + " is a tool Novion built; if the bug is in the tool, call build_tool with the fix, then retry.)"); }
      } else {
        const prep = prepArgs(r.schema, args, Object.assign({ __ask: clip(userAsk, 600) }, state.facts));
        if (!prep.error && prep.args && typeof prep.args.code === "string" && isCfConn(r.conn) && /^(execute|search)$/.test(String(r.tool))) prep.args.code = cfWrapCode(prep.args.code, String(r.tool));
        if (prep.error) { entry.ok = false; result = { error: prep.error }; }
        else if (/UploadHeadlessWebsiteFiles/.test(r.tool) && prep.args.siteId && prep.args.siteId !== state.facts.newSiteId && !SITE_CHANGE.test(userAsk)) { entry.ok = false; result = { error: "Blocked: this would replace a site that's already live, and the user didn't ask to change it. Use publish_website for a new site, or ask the user first." }; }
        else if (settings.askWrites !== false && isWriteTool(r.tool, r.readOnly)) {
          const lbl = r.conn.name + " · " + r.tool;
          const approvalId = await holdAction(env, user, conv.id, { label: lbl, connector_id: r.conn.id, tool: r.tool, args: prep.args });
          entry.label = lbl + " (waiting for approval)";
          entry.awaiting = true;
          result = { status: "awaiting_approval", approval_id: approvalId, note: "The user must approve this in chat before it runs. Don't retry it." };
          entry.ui = { approval: { id: approvalId, label: lbl, args: prep.args, tool: r.tool } };
        } else {
          const res = await pool.call(r.conn, r.tool, prep.args);
          result = res.text; entry.ok = res.ok;
          if (res.images && res.images.length) entry.ui = { note: res.images.length + " image(s) returned" };
        }
        if (!state.apps.includes(r.conn.name)) state.apps.push(r.conn.name);
      }
    } catch (e) {
      entry.ok = false; result = { error: String(e && e.message || e) };
      if (r && r.type === "mcp" && /sign in again|unauthori[sz]ed|401|invalid.?token/i.test(result.error)) {
        entry.ui = { reauth: { id: r.conn.id, name: r.conn.name } };
        result.error += " Ask the user to tap the Sign in button shown in chat.";
        await run(env, "UPDATE connectors SET status = 'needs_auth:token expired' WHERE id = ?", r.conn.id).catch(() => {});
      }
    }
    const text = typeof result === "string" ? result : JSON.stringify(result);
    entry.ms = Date.now() - t0;
    entry.output = clip(text, 4000);
    entry.brief = clip(text, 400);
    return { entry, text };
  };

  // ---- the loop ---------------------------------------------------------------------------
  let closedAt = 0, failure = null, awaiting = false, stopped = false, outcome = "budget";
  const timeUp = () => { if (out.closed && !closedAt) closedAt = Date.now(); return closedAt && Date.now() - closedAt > GRACE_MS; };
  const lastSlice = (state.chunks || 0) >= MAX_SLICES;
  let sliceTools = 0;
  const sliceCap = Math.max(6, Math.min(SLICE_TOOLS, Number(state.sliceTools) || SLICE_TOOLS));
  // Runs a batch of tool calls in parallel and records the results. Returns true if the plan's
  // per-request network cap was hit (then the next request continues with smaller slices).
  const execBatch = async (list, turnSize) => {
    const perClip = Math.max(2500, Math.min(TOOL_CLIP, Math.floor(160000 / Math.max(1, turnSize))));
    const results = await Promise.all(list.map((c) => runOne(c).then(async (res) => {
      await out.send({ type: "tool_end", id: c.id, ok: res.entry.ok, output: res.entry.output, ui: res.entry.ui || null, ms: res.entry.ms });
      return res;
    })));
    for (let i = 0; i < results.length; i++) {
      const { entry, text } = results[i];
      if (entry.awaiting) awaiting = true;
      record.tools.push(entry);
      state.moves = (state.moves || 0) + 1;
      harvestFacts(state, entry.label, entry.input, text);
      state.log.push({ tool: entry.label, ok: entry.ok, brief: clip(text.replace(/\s+/g, " "), 200) });
      logRun(env, user, conv.id, entry).catch(() => {});
      messages.push({ role: "tool", tool_call_id: list[i].id, content: clip(/too many subrequests/i.test(text) ? text + " (Novion hit this request's network limit and continues in a fresh request: retry this call.)" : text, perClip) });
    }
    sliceTools += results.length;
    const hit = results.some((x) => /too many subrequests/i.test(x.text));
    if (hit) state.sliceTools = Math.max(6, Math.floor(sliceTools * 0.6));
    return hit;
  };
  try {
    // Tool calls left over from a big turn in the previous request run before the model is asked again.
    if (cont && Array.isArray(state.pendingCalls) && state.pendingCalls.length) {
      const list = state.pendingCalls, nowCalls = list.slice(0, sliceCap), laterCalls = list.slice(sliceCap);
      await out.send({ type: "status", text: "Running " + list.length + " more steps…" });
      const hit = await execBatch(nowCalls, state.pendingTotal || list.length);
      state.pendingCalls = laterCalls;
      if (hit || laterCalls.length) { await saveProgress(); throw { handoff: true }; }
      state.pendingCalls = null; await saveProgress();
    }
    while (calls < SLICE_CALLS && sliceTools < sliceCap) {
      if (timeUp()) break;
      if (calls > 0 && await stopRequested()) { stopped = true; break; }
      compact(messages, false);
      await out.send({ type: "status", text: "Thinking…" });

      // Stream thinking and text live. Text after earlier text (e.g. after tool calls) starts a new paragraph.
      let first = true;
      const turn = await runModel({ messages, tools: defs }, {
        reasoning: (d) => { out.send({ type: "reasoning", delta: d }); },
        text: (d) => {
          if (!d) return;
          if (first) { first = false; if (record.text.trim()) { record.text += "\n\n"; out.send({ type: "text", delta: "\n\n" }); } }
          record.text += d;
          out.send({ type: "text", delta: d });
        }
      });
      usage.in += turn.usage.in; usage.out += turn.usage.out;
      if (turn.reasoning) record.reasoning += (record.reasoning ? "\n\n" : "") + turn.reasoning;
      if (/<\/?think>/i.test(record.text)) { record.text = record.text.replace(/<think>[\s\S]*?<\/think>\s*/gi, "").replace(/^[\s\S]*?<\/think>\s*/i, "").replace(/<\/?think>/gi, ""); await out.send({ type: "text_replace", text: record.text }); }

      if (!turn.calls.length) { outcome = "answered"; break; }

      messages.push({ role: "assistant", content: turn.text || "", tool_calls: turn.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })), _anthropic: turn.raw || null });
      // Run every requested tool at the same time; results go back in the order they were asked for.
      for (const c of turn.calls) { normalizeCall(c); await out.send({ type: "tool_start", id: c.id, name: c.name, label: c.label, kind: c.kind, input: c.args }); }
      if (turn.calls.length === 1) await out.send({ type: "status", text: friendlyStatus(turn.calls[0].name, turn.calls[0].label, turn.calls[0].args) });
      else await out.send({ type: "status", text: "Running " + turn.calls.length + " steps at once…" });
      // A turn bigger than this request's budget runs what fits now; the rest runs first thing in the next request.
      const room = Math.max(1, sliceCap - sliceTools);
      const nowCalls = turn.calls.slice(0, room), laterCalls = turn.calls.slice(room);
      const hit = await execBatch(nowCalls, turn.calls.length);
      if (hit || laterCalls.length) { state.pendingCalls = laterCalls.map((c) => ({ id: c.id, name: c.name, args: c.args, label: c.label, kind: c.kind })); state.pendingTotal = turn.calls.length; await saveProgress(); outcome = "budget"; break; }
      await saveProgress();
    }
  } catch (e) { if (e && e.handoff) outcome = "budget"; else if (e && e.delegate) failure = { delegate: String(e.message || "") }; else failure = String(e && e.message || e); }
  finally { await pool.closeAll(); }
  // Claude couldn't start this turn: hand the same message to the Novion engine (free-model rotation).
  if (failure && failure.delegate) {
    await run(env, "DELETE FROM msgs WHERE id = ?", msgId).catch(() => {});
    state.engine = null; await saveState(env, user.id, conv.id, state).catch(() => {});
    const why = /credit balance/i.test(failure.delegate) ? "Claude is out of API credit, so Novion's own engine is answering with your free models." : "Claude didn't answer (" + clip(failure.delegate, 120) + "), so Novion's own engine is answering.";
    return { delegate: true, reason: why, b: Object.assign({}, b, { regenerate: true, delegated: true, conv_id: conv.id, model: "auto", attachments: [] }) };
  }
  if (!stopped && await stopRequested()) stopped = true;

  // ---- hand off a long job to a fresh request ------------------------------------------
  const subreqCap = !!failure && /too many subrequests/i.test(failure);
  if (subreqCap) state.sliceTools = Math.max(6, Math.floor(Math.max(sliceTools, 10) * 0.6));
  if (subreqCap && record.tools.length > toolsAtStart) failure = null;
  if (!stopped && !failure && outcome === "budget" && lastSlice) {
    // Out of hand-offs: one last call, without tools, to say where things stand.
    try {
      messages.push({ role: "user", content: "(You've reached the work limit for this message. Don't call tools: tell me where things stand, what's done and what's left.)" });
      let first = true;
      const fin = await runModel({ messages, tools: [] }, { text: (d) => { if (!d) return; if (first) { first = false; if (record.text.trim()) { record.text += "\n\n"; out.send({ type: "text", delta: "\n\n" }); } } record.text += d; out.send({ type: "text", delta: d }); } });
      usage.in += fin.usage.in; usage.out += fin.usage.out;
      outcome = "answered";
    } catch (e) { failure = String(e && e.message || e); }
  }
  if (!stopped && !failure && outcome === "budget") {
    {
      state.scratch = messages.slice(1);
      state.resume = { at: Date.now() + (b.background ? 0 : 6000), msg_id: msgId, owner: null };
      await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, record, { pending: true, model, usage })), msgId);
      await saveState(env, user.id, conv.id, state);
      await startBackground(env, user, conv.id, msgId, b);
      await run(env, "UPDATE convs SET updated = ?, model = ? WHERE id = ?", now(), model, conv.id);
      await out.send({ type: "status", text: "Continuing…" });
      await out.send({ type: "continue", conv_id: conv.id, msg_id: msgId });
      if (isNew) { const title = await makeTitle(env, user.id, String(b.text || userAsk)); if (title) { await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); await out.send({ type: "title", id: conv.id, title }); } }
      return;
    }
  }

  // ---- finish ---------------------------------------------------------------------------
  if (failure && !record.text.trim()) {
    const noKeys = /4006|neurons|daily free allocation/i.test(failure);
    record.text = noKeys ? "**The shared free AI is used up for today.** Add your own AI key in **Settings → Models** and I'll keep going right away." : "**I hit a problem:** " + clip(failure, 400);
    if (planEnt && record.tools.length === toolsAtStart) await refundMessage(env, user).catch(() => null);
  } else if (failure) {
    record.text = record.text.trim() + "\n\n**I hit a problem before finishing:** " + clip(failure, 300) + " Say **continue** to pick up where I left off.";
  }
  if (!record.text.trim() && !stopped) record.text = record.tools.length ? "_(The model stopped without writing a reply. Say **continue** and I'll finish.)_" : "_(No reply came back from the model. Try again, or switch models.)_";
  if (awaiting && !/approv/i.test(record.text)) record.text = record.text.trim() + "\n\nApprove the waiting action above and I'll carry on.";
  if (stopped) record.text = (record.text.trim() ? record.text.trim() + "\n\n" : "") + "_Stopped. Say **continue** to pick up where I left off._";
  record.text = record.text.trim();
  await out.send({ type: "text_replace", text: record.text });

  state.resume = null; state.scratch = null; state.chunks = 0; state.pendingCalls = null;
  await saveState(env, user.id, conv.id, state).catch(() => {});
  const turnMs = (saved && saved.ms || 0) + (Date.now() - turnStart);
  await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, record, { usage, model, modelLabel: target.label, ms: turnMs })), msgId);
  await run(env, "UPDATE convs SET updated = ?, model = ? WHERE id = ?", now(), model, conv.id);
  await out.send({ type: "done", id: msgId, usage, model: target.label, ms: turnMs });
  if (settings.memory !== false && !stopped && !failure) { try { const learned = await autoLearn(env, user, conv.id, userAsk, record.text); if (learned.length) await out.send({ type: "notice", text: "🧠 Remembered: " + learned.map((x) => x.text).join(" · ") }).catch(() => {}); } catch (e) {} }
  if (isNew || conv.title === "New chat") {
    const title = await makeTitle(env, user.id, String(b.text || userAsk || record.text));
    if (title) { await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); await out.send({ type: "title", id: conv.id, title }); }
  }
}

import { resolveModel as resolveModelV } from "./llm.js";
import { skillsPromptLine, saveFile } from "./studio.js";
import { recallMemories, memoryPromptBlock, memoryCount, autoLearn, searchChats } from "./brain.js";
import { checkMessage, quotaText, refundMessage } from "./entitlements.js";
import { PROVIDERS as PROV_LABELS } from "./llm.js";
import { applePromptLine } from "./apple.js";
import { phonePromptLine } from "./phone.js";
import { instantReply, instantTitle } from "./fastpath.js";
import { TOOLBOX_DEF } from "./toolbox.js";
import { runClaude } from "./engine.js";
import { isSiteBuild, fastSite } from "./site.js";
// The agent loop: plan -> execute (tools) -> back-test -> verify, with work state that carries across messages.
// Never returns a blank reply: progress is saved after every step, and a summary is written even when the model goes quiet.
import { uid, now, parse, clip, sse, b64 } from "./util.js";
import { OHSAQ_PLAN, OHSAQ_QUESTION, parseOhsaq } from "./ohsaq.js";
import { firstJson } from "./llm.js";
import { all, one, run } from "./db.js";
import { chatTurn, complete, resolveModel, fallbackChain, isQuotaError, DEFAULT_MODEL, defaultModelFor, splitModel } from "./llm.js";
import { BUILTINS, runBuiltin } from "./builtins.js";
import { runCustomTool, toolView } from "./custom.js";
import { logRun } from "./devtools.js";
import { holdAction, isWriteTool, pendingReports } from "./approvals.js";
import { connectorPool, mcpToolName, DIRECTORY } from "./mcp.js";
import { loadState, saveState, stateBrief, wantsPlan, PLANNER, VERIFIER, planInput, parsePlan, planPrompt, applyTaskUpdate, parseVerdict, archiveDone, harvestFacts, openTasks, TASK_TOOLS, PLAYBOOKS, CORE_TOOLS, linkProject, addToolRequest } from "./tasks.js";
import { TOOL_CLIP, GRACE_MS, OUT_TOKENS, WORKING, CHUNK_CALLS, MAX_CHUNKS, DEADMAN_MS } from "./ag_limits.js";
import { AUTO, usageDay, usageScope, pickAuto, bumpUsage, markOut, saveTrace, outToday } from "./ag_rotation.js";
import { TOOLBOX_NAMES, TOOL_CAP, toolGuard, toolNote, genericFailureLesson } from "./ag_guards.js";
import { CF_GUIDE, cfWrapCode, isCfConn } from "./ag_cf.js";
import { prepArgs } from "./ag_toolargs.js";
import { appsMentioned, MODES, pickMode, friendlyStatus } from "./ag_modes.js";
import { attachmentText, makeTitle } from "./ag_attach.js";
import { getSettings, history, cleanSaved } from "./ag_chatdata.js";
import { systemPrompt } from "./ag_prompt.js";
import { words, score, gatherTools } from "./ag_gather.js";
import { compact, CONTEXT_ERR, shrinkTools, groqView } from "./ag_context.js";
export { pickAuto, bumpUsage, markOut, usageReport } from "./ag_rotation.js";
export { CF_GUIDE, cfWrapCode, isCfConn } from "./ag_cf.js";
export { prepArgs } from "./ag_toolargs.js";
export { friendlyStatus } from "./ag_modes.js";
export { attachmentText, makeTitle } from "./ag_attach.js";
export { getSettings, history, cleanSaved } from "./ag_chatdata.js";
export { gatherTools } from "./ag_gather.js";
export { compact, CONTEXT_ERR } from "./ag_context.js";

export const RESEARCH_MODE = "\n\nRESEARCH MODE is on. Work like a careful research analyst. First run 4 to 8 web_search calls from different angles (call several at once in one turn), then web_fetch the 3 to 6 most useful pages (also several at once). Compare what the sources say and note where they disagree or are out of date. Then write the report right here in chat (make an artifact only if the user asks for a document): start with a short direct answer, then sections with headings, specific facts, numbers and dates. Cite every factual claim with numbered markers like [1] or [2][3], numbered in order of first use, and end with a section titled Sources with one line per source in the form [1] Page title - URL. Only cite pages that came back from your searches or fetches; never invent a source, URL, quote or number.";

// ---- argument repair for connector tools -----------------------------------------------------
export function chatStream(env, ctx, user, b) {
  const { readable, writable } = new TransformStream();
  const out = sse(writable.getWriter());
  ctx.waitUntil(runTurn(env, user, b, out).catch(async (e) => { await out.send({ type: "error", error: String(e && e.message || e) }); }).finally(() => out.close()));
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

// One request = one short slice of work (a few model calls). Long jobs hand off to a fresh request, which
// keeps every request inside the Workers Free plan's CPU budget. The browser picks up the hand-off right
// away; if the phone sleeps, the cron trigger picks it up instead.
// ---- Cloudflare connector (code mode): guide + argument repair so any model can drive it.
export async function runTurn(env, user, b, out) {
  const st = await getSettings(env, user.id);
  const forced = String(b.engine || st.engine || "");
  if (forced === "legacy") return runTurnLegacy(env, user, b, out);
  if (b.resume && b.conv_id) {
    const ws = await loadState(env, user.id, String(b.conv_id)).catch(() => null);
    if (ws && ws.engine === "claude") return runClaude(env, user, b, out);
    return runTurnLegacy(env, user, b, out);
  }
  const m = String(b.model || st.model || (await defaultModelFor(env, user.id)));
  const claudeOk = forced === "claude" || (/^anthropic:/.test(m) && !(await outToday(env, user.id).catch(() => new Set())).has("anthropic"));
  if (claudeOk) {
    const r = await runClaude(env, user, b, out);
    if (r && r.delegate) { await out.send({ type: "notice", text: r.reason }).catch(() => {}); return runTurnLegacy(env, user, r.b, out); }
    return;
  }
  return runTurnLegacy(env, user, /^anthropic:/.test(m) ? Object.assign({}, b, { model: "auto" }) : b, out);
}

export async function runTurnLegacy(env, user, b, out) {
  const settings = await getSettings(env, user.id);
  if (b.style && /^(normal|concise|explanatory|formal)$/.test(String(b.style))) settings.style = String(b.style);
  if (b.effort && !/^(low|medium|high)$/.test(String(b.effort))) b.effort = null;
  if (!b.research && /\b(deep research|research (this|it|that|the|on|into|for|about)|do (some |a )?research|deep dive|in-depth report|full report on|with (sources|citations))\b/i.test(String(b.text || ""))) b.research = true;
  let model = String(b.model || settings.model || (await defaultModelFor(env, user.id)));
  const auto = model === "auto";
  const tried = new Set();
  if (auto) model = (await pickAuto(env, user.id, tried).catch(() => null)) || DEFAULT_MODEL;
  const askText = String(b.text || "");
  const codeConv = auto && b.conv_id ? !!(await one(env, "SELECT 1 FROM artifacts WHERE conv_id = ? AND type IN ('html', 'code', 'react') LIMIT 1", b.conv_id).catch(() => null)) : false;
  if (auto && !b.continue && (codeConv || (/\b(write|build|make|create|code|fix|debug|refactor|generate|design|improve|update)\b/i.test(askText) && /\b(code|coding|html|css|javascript|typescript|python|script|function|component|react|website|web ?site|landing ?page|web ?page|webpage|app|game|api|program|bug|calculator|dashboard)\b/i.test(askText)))) {
    const have = new Set((await all(env, "SELECT provider FROM providers WHERE user_id = ? AND provider IN ('anthropic', 'groq')", user.id).catch(() => [])).map((r) => r.provider));
    const deadNow = await outToday(env, user.id).catch(() => new Set());
    if (have.has("anthropic") && !deadNow.has("anthropic")) model = "anthropic:claude-sonnet-5-5"; else if (have.has("groq") && !deadNow.has("groq")) model = "groq:openai/gpt-oss-120b";
  }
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
  let stoppedByUser = false;
  const stopRequested = async () => !!(await one(env, "SELECT at FROM stop_flags WHERE conv_id = ?", conv.id).catch(() => null));
  const state = await loadState(env, user.id, conv.id).catch(() => null) || { goal: "", tasks: [], done: [], facts: {}, log: [], apps: [] };
  if (!b.resume && !b.msg_id && !b.continue && !b.claimed && b.mode !== "quort" && state.tasks && state.tasks.length) { state.tasks = []; state.goal = ""; state.planned = false; state.siteFast = false; state.resume = null; state.scratch = null; }
  state.apps = state.apps || []; state.log = state.log || []; state.facts = state.facts || {}; state.engine = null;

  // A continuation must own the hand-off; if another runner (cron or another tab) already took it, just report.
  let saved = null;
  if (cont) {
    const row = b.msg_id ? await one(env, "SELECT id, content FROM msgs WHERE id = ? AND conv_id = ?", Number(b.msg_id), conv.id) : null;
    saved = row ? parse(row.content, {}) : null;
    const mine = b.claimed || (state.resume && !state.resume.owner && (!b.msg_id || String(state.resume.msg_id) === String(b.msg_id)));
    if (!mine || (b.msg_id && !row)) {
      const t = saved ? cleanSaved(saved.text) : "";
      await out.send({ type: "text_replace", text: (t ? t + "\n\n" : "") + "_…continuing in the background._" });
      await out.send({ type: "done", id: row ? row.id : null, usage: { in: 0, out: 0 }, model: "" });
      return;
    }
    state.chunks = (state.chunks || 0) + 1;
    state.resume = { at: Date.now() + DEADMAN_MS, msg_id: row ? row.id : null, owner: runId };
    await saveState(env, user.id, conv.id, state);
  } else {
    const busy = state.resume && state.resume.at > Date.now() - 120000;
    if (busy && !b.regenerate && !b.replace_from && /^(continue|keep going|go on|resume|keep working|go|keep developing)[.!]*$/i.test(String(b.text || "").trim())) {
      await startBackground(env, user, conv.id, state.resume.msg_id, {});
      await out.send({ type: "text_replace", text: "I'm still working on this in the background (" + (state.moves || 0) + " moves so far) and I'll keep going until it's done. Follow along here or in Tasks." });
      await out.send({ type: "done", id: null, usage: { in: 0, out: 0 }, model: "" });
      return;
    }
    if (b.replace_from) {
      // Editing a message keeps the old version (like Claude): the replaced messages are saved as a branch you can switch back to.
      try {
        const tail = await all(env, "SELECT role, content, created FROM msgs WHERE conv_id = ? AND id >= ? ORDER BY id", conv.id, Number(b.replace_from));
        const prevRow = await one(env, "SELECT id FROM msgs WHERE conv_id = ? AND id < ? ORDER BY id DESC LIMIT 1", conv.id, Number(b.replace_from));
        const packed = JSON.stringify(tail);
        if (tail.length && packed.length < 900000) { await run(env, "CREATE TABLE IF NOT EXISTS msg_branches (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT, user_id TEXT, anchor INTEGER, msgs TEXT, created INTEGER)"); await run(env, "INSERT INTO msg_branches (conv_id, user_id, anchor, msgs, created) VALUES (?, ?, ?, ?, ?)", conv.id, user.id, prevRow ? prevRow.id : 0, packed, now()); }
      } catch (e) {}
      await run(env, "DELETE FROM msgs WHERE conv_id = ? AND id >= ?", conv.id, Number(b.replace_from));
    }
    // Close out any earlier run in this chat that died without finishing.
    for (const p of await all(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' AND json_extract(content, '$.pending') = 1", conv.id)) {
      const c = parse(p.content, {});
      c.pending = false; c.text = cleanSaved(c.text).trim() || "_(Paused here; the work continued in the next reply.)_";
      await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(c), p.id);
    }
    if (!b.regenerate) {
      const atts = [];
      for (const a of (b.attachments || []).slice(0, 8)) {
        const text = await attachmentText(env, a, typeof user !== "undefined" && user ? user.id : null);
        let fileId = null;
        if (a.data && /\.(xlsx|xlsm|xls|csv|tsv|json|docx|pptx|pdf|zip|parquet|txt)$/i.test(String(a.name || "")) && String(a.data).length < 2000000) { const sf = await saveFile(env, user, conv.id, String(a.name), String(a.data), null, "upload").catch(() => null); if (sf) fileId = sf.id; }
        atts.push({ name: String(a.name || "file").slice(0, 120), type: a.type || "", size: a.size || 0, text: clip(text, 60000), file_id: fileId || undefined });
      }
      const r = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'user', ?, ?)", conv.id, JSON.stringify({ text: String(b.text || ""), attachments: atts }), now());
      await out.send({ type: "user_saved", id: r.meta && r.meta.last_row_id });
    }
    state.resume = null; state.chunks = 0; state.scratch = null; state.bg = 0; state.moves = 0; state.ext = 0; state.tg = null;
    await run(env, "DELETE FROM stop_flags WHERE conv_id = ?", conv.id).catch(() => {});
  }

  const past = await history(env, conv.id);
  out.send({ type: "phase", n: "history" }).catch(() => {});
  const lastUser = [...past].reverse().find((m) => m.role === "user");
  const userAsk = lastUser ? String(lastUser.content || "") : String(b.text || "");
  const lastAnswer = [...past].reverse().find((m) => m.role === "assistant");
  // Novion Instant: simple messages get answered with zero model calls.
  if (!cont && !b.regenerate && !b.research && !(b.attachments && b.attachments.length)) {
    const la = lastAnswer ? String(typeof lastAnswer.content === "string" ? lastAnswer.content : JSON.stringify(lastAnswer.content || "")) : "";
    const busyNow = openTasks(state).length > 0 || /\?[\s*_]*$/.test(la.trim().slice(-300));
    // Instant answers get 700 ms; if one isn't ready by then, the AI starts right away.
    const fast = await Promise.race([instantReply(env, user, conv.id, String(b.text || userAsk), settings, { busy: busyNow, allowCache: past.filter((m) => m.role === "user").length <= 1 }).catch(() => null), new Promise((r) => setTimeout(() => r(null), 700))]);
    if (fast) {
      const rec = { text: fast.text, tools: [], model: "novion:instant", modelLabel: "Novion Instant", instant: fast.rule, usage: { in: 0, out: 0 } };
      const ins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify(rec), now());
      await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), conv.id);
      await out.send({ type: "text_replace", text: fast.text });
      await out.send({ type: "done", id: ins.meta && ins.meta.last_row_id, usage: { in: 0, out: 0 }, model: "Novion Instant · 0 AI calls" });
      if (isNew || conv.title === "New chat") { const title = instantTitle(String(b.text || userAsk)); await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); await out.send({ type: "title", id: conv.id, title }); }
      return;
    }
  }

  let planEnt = null;
  if (!cont && !b.regenerate) {
    out.send({ type: "phase", n: "instant" }).catch(() => {});
  var toolsP = gatherTools(env, user, settings, { mutedConnectors: b.muted_connectors, focus: userAsk + " " + (state.goal || "") + " " + openTasks(state).map((t) => t.title + " " + t.tool).join(" ") + " " + Object.keys(state.facts || {}).join(" ") + " " + (state.apps || []).join(" "), hasTasks: openTasks(state).length > 0 });
  toolsP.catch(() => {});
  const gate = await checkMessage(env, user).catch(() => null);
    if (gate && !gate.ok) {
      const qtext = quotaText(gate), pw = { reason: "msgs", plan: gate.plan, limit: gate.limit, need: gate.need };
      const qins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: qtext, tools: [], paywall: pw, model: "novion:plan", modelLabel: "Novion" }), now());
      await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), conv.id);
      await out.send({ type: "text_replace", text: qtext });
      await out.send({ type: "paywall", paywall: pw });
      await out.send({ type: "done", id: qins.meta && qins.meta.last_row_id, usage: { in: 0, out: 0 }, model: "Novion" });
      if (isNew || conv.title === "New chat") { const qt = instantTitle(String(b.text || userAsk)); await run(env, "UPDATE convs SET title = ? WHERE id = ?", qt, conv.id); await out.send({ type: "title", id: conv.id, title: qt }); }
      return;
    }
    planEnt = gate && gate.ent;
    if (planEnt && b.research && !planEnt.limits.research) { b.research = false; await out.send({ type: "notice", text: "Deep research is included in Pro and up, so I answered normally." }); }
    if (planEnt && b.as_task && !planEnt.limits.background) { b.as_task = false; await out.send({ type: "notice", text: "Background tasks are included in Pro and up, so I'm working on this right here." }); }
  }
  // Fast site build: "build me a website on Wix" runs one fixed path (write → create → publish) in about half a minute.
  if (!cont && (!b.regenerate || b.delegated) && isSiteBuild(userAsk)) {
    const fs = await fastSite(env, user, conv, userAsk, past, settings, out).catch((e) => ({ text: "", tools: [], error: String(e && e.message || e) }));
    if (fs && fs.text) {
      const rec = { text: fs.text, tools: fs.tools, model: "novion:fast-site", modelLabel: "Novion fast site build", usage: { in: 0, out: 0 } };
      const ins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify(rec), now());
      state.facts = state.facts || {}; state.facts.siteId = fs.site_id; state.facts.liveUrl = fs.live_url; state.facts.newSiteId = fs.site_id; await saveState(env, user.id, conv.id, state).catch(() => {});
      await run(env, "UPDATE convs SET updated = ? WHERE id = ?", now(), conv.id);
      await out.send({ type: "text_replace", text: fs.text });
      await out.send({ type: "done", id: ins.meta && ins.meta.last_row_id, usage: { in: 0, out: 0 }, model: "Novion fast site build" });
      if (isNew || conv.title === "New chat") { const tt = instantTitle(String(b.text || userAsk)); await run(env, "UPDATE convs SET title = ? WHERE id = ?", tt, conv.id); await out.send({ type: "title", id: conv.id, title: tt }); }
      return;
    }
    if (fs && fs.error) await out.send({ type: "notice", text: "The fast site build stopped (" + clip(fs.error, 160) + "). Continuing the normal way." });
  }
  const modeKey0 = cont && state.mode && MODES[state.mode] ? state.mode : pickMode(b.mode || settings.mode, userAsk, state);
  const modeKey = planEnt && (modeKey0 === "quort" || modeKey0 === "herkim") && !planEnt.limits[modeKey0] ? (modeKey0 === "herkim" ? "tiger" : "solus") : modeKey0;
  if (modeKey !== modeKey0) await out.send({ type: "notice", text: (modeKey0 === "quort" ? "Quort big projects are" : "Herkim scraping is") + " included in Pro and up, so I used " + (modeKey === "tiger" ? "Tiger" : "Solus") + " mode." });
  const MC = MODES[modeKey];
  state.mode = modeKey;
  const focus = userAsk + " " + (state.goal || "") + " " + openTasks(state).map((t) => t.title + " " + t.tool).join(" ") + " " + Object.keys(state.facts || {}).join(" ") + " " + (state.apps || []).join(" ");

  out.send({ type: "phase", n: "gate+mode" }).catch(() => {});
  const tools = await (toolsP || gatherTools(env, user, settings, { mutedConnectors: b.muted_connectors, focus, hasTasks: openTasks(state).length > 0 }));
  out.send({ type: "phase", n: "tools" }).catch(() => {});
  const { defs, route, extra, info } = tools;
  // Background tasks only when asked: the Start-a-task button, /task, "in the background", or the Quort big-project mode.
  const askBg = !!b.as_task || /^\s*\/task\b/i.test(userAsk) || /\b(in the background|as a (background )?task|background task|start a task|work on (it|this) (while|overnight)|while i'?m (away|gone|asleep|sleeping|at work)|keep working on (it|this) (later|overnight))\b/i.test(userAsk);
  const willPlan = false; // No plans in any mode: Novion starts working with tools right away.
  const namesApp = info.connectors.some((n) => new RegExp("\\b" + n.replace(/[^\w]/g, "") + "\\b", "i").test(userAsk));
  const convHasArt = !!(await one(env, "SELECT 1 FROM artifacts WHERE conv_id = ? LIMIT 1", conv.id).catch(() => null));
  const codeAsk = /\b(write|build|make|create|code|fix|debug|refactor|generate|add|design|improve|update)\b/i.test(userAsk) && /\b(code|coding|html|css|javascript|typescript|python|script|function|component|react|website|web ?site|landing ?page|web ?page|webpage|site|app|game|api|program|bug|calculator|form|dashboard)\b/i.test(userAsk) || (convHasArt && /\b(make|change|fix|add|remove|delete|update|improve|move|rename|style|color|colou?r|bigger|smaller|larger|font|layout|button|keep going|continue|next step|bug|error|broken|crash|doesn'?t work|isn'?t working|not working)\b/i.test(userAsk));
  const publishAsk = /\b(wix|publish|go live|make it live|launch it|put it (online|live)|host it|deploy)\b/i.test(userAsk);
  const mode = MC.lite === "never" || cont || willPlan || b.research || namesApp || openTasks(state).length || (!codeAsk && /\b(tool|connector|automat|deploy|build|send|email|upload|scrape|spreadsheet|site|website)\b/i.test(userAsk)) || (codeAsk && publishAsk) || (info.relevantApps && info.relevantApps.length > 0 && !(codeAsk && !publishAsk && !/\b(repo|repository|github|pull request|commit|branch)\b/i.test(userAsk))) || (!codeAsk && info.connectors.length > 0 && /\b(email|emails|inbox|mail|gmail|calendar|meeting|meetings|event|events|drive|docs?|document|sheets?|spreadsheet|notion|notes|slack|channel|github|repo|repository|pull request|issue|store|shop|orders?|customers?|invoices?|crm|contacts?|leads?|products?|listings?|inventory|my site|my website|blog|post|tasks?|tickets?|deals?)\b/i.test(userAsk)) ? "full" : "lite";
  if (mode === "lite") { const keep = new Set(["web_search", "web_fetch", "create_artifact", "update_artifact", "generate_image", "remember", "toolbox", "phone_context", "phone_action", "apple_calendar", "apple_add_event", "run_code", "export_pdf", "use_skill", "save_skill", "recall_memory", "search_chats", "forget_memory"]); for (let i = defs.length - 1; i >= 0; i--) if (!keep.has(defs[i].name)) defs.splice(i, 1); }
  // A continuation picks up the exact working transcript (tool results included) from the last slice.
  const body0 = cont && Array.isArray(state.scratch) && state.scratch.length ? state.scratch : past;
  const messages = [{ role: "system", content: await systemPrompt(env, user, settings, conv, info, state, mode) }].concat(body0);
  out.send({ type: "phase", n: "prompt" }).catch(() => {});
  if (!cont) {
    const reports = await pendingReports(env, user.id, conv.id).catch(() => []);
    if (reports.length) messages[0].content += "\n\nThe user decided on actions you proposed earlier:\n" + reports.map((x) => "- " + x.label + ": " + x.status + (x.result ? " (" + clip(x.result, 600) + ")" : "")).join("\n");
  }
  if (defs.some((d) => /^c_cloudflare\w*__execute$/.test(String(d.name)))) messages[0].content += CF_GUIDE;
  if (b.research) { messages[0].content += RESEARCH_MODE; for (let qi = messages.length - 1; qi > 0; qi--) { if (messages[qi].role === "user" && typeof messages[qi].content === "string") { messages[qi].content += "\n\n(Research mode: search and read several sources first. In the report, cite claims with numbered markers like [1] and end with a Sources section listing each as [n] Page title - URL.)"; break; } } }
  if (MC.note) messages[0].content += "\n\n" + MC.note;

  // The answering model. Calls are not streamed token by token (that costs too much CPU on the free plan).
  let target;
  const notices = cont && saved && Array.isArray(saved.notices) ? saved.notices : [];
  try { target = await resolveModel(env, user.id, model); }
  catch (e) {
    if (!e.setup) throw e;
    notices.push(e.message + " Using Workers AI GPT-OSS 20B instead."); await out.send({ type: "notice", text: notices[notices.length - 1] });
    model = DEFAULT_MODEL; target = await resolveModel(env, user.id, model);
  }
  let chain = null, calls = 0;
  // A provider that already ran out (credits, daily cap) is skipped from the first call instead of failing again on every request.
  if (!auto && !cont && settings.fallback !== false && target.provider !== "workers") {
    const dead = await outToday(env, user.id).catch(() => new Set());
    if (dead.has(target.provider)) {
      const alive = (await fallbackChain(env, user.id, model).catch(() => [])).filter((m) => !dead.has(splitModel(m).provider));
      if (alive.length) {
        const prev = target.label; chain = alive.slice(1);
        try { model = alive[0]; target = await resolveModel(env, user.id, model); notices.push(prev + " is out of credits or capped for now. Using " + target.label + " instead."); await out.send({ type: "notice", text: notices[notices.length - 1] }); } catch (e) { chain = null; }
      }
    }
  }
  const fastOk = new Set(); // providers that already answered in this run get the long timeout
  const runModel = async (opts, handlers) => {
    let compacted = false, shrunk = false;
    const waited = new Set();
    state.cool = state.cool || {};
    for (const cp in state.cool) { if (state.cool[cp] > Date.now()) tried.add(cp); else delete state.cool[cp]; }
    opts = Object.assign({ max_tokens: target && target.provider === "anthropic" ? 32000 : OUT_TOKENS, stream: false, effort: b.research ? "medium" : "low" }, opts);
    for (;;) {
      let gopts = null;
      if (target.provider === "groq") {
        const view = groqView(opts.messages);
        let tl = Array.isArray(opts.tools) ? opts.tools : [];
        if (tl.length > 8) tl = shrinkTools(tl, new Set(state.tasks.map((t) => t.tool)));
        const cap = Math.min(opts.max_tokens || 4000, 3000);
        const size = view ? (JSON.stringify(view).length + JSON.stringify(tl).length) / 3.6 : Infinity;
        if (size + cap > 7800 && auto) {
          tried.add("groq");
          const nextAuto = await pickAuto(env, user.id, tried).catch(() => null);
          if (nextAuto) { try { model = nextAuto; target = await resolveModel(env, user.id, model); continue; } catch (e) { /* fall through and try Groq anyway */ } }
        }
        gopts = Object.assign({}, opts, { messages: view || opts.messages, tools: Array.isArray(opts.tools) ? tl : opts.tools, max_tokens: cap });
      }
      const t0 = Date.now();
      try { const r = await withTimeout(chatTurn(env, target, gopts || opts, handlers), (gopts || opts).stream ? (target.provider === "anthropic" ? 300000 : 120000) : (fastOk.has(target.provider) ? 50000 : 30000), target.label); fastOk.add(target.provider); calls++; await bumpUsage(env, user.id, target, r.usage, Date.now() - t0).catch(() => {}); return r; }
      catch (e) {
        const msg = String(e && e.message || e);
        if (/Unexpected model response/.test(msg) && opts.stream === false) { opts.stream = true; continue; }
        if (!compacted && CONTEXT_ERR.test(msg) && opts.messages === messages) { compact(messages, true); compacted = true; continue; }
        if (!shrunk && CONTEXT_ERR.test(msg) && Array.isArray(opts.tools) && opts.tools.length > 8) {
          const small = shrinkTools(opts.tools, new Set(state.tasks.map((t) => t.tool)));
          if (opts.tools === defs) { defs.length = 0; defs.push(...small); } else opts.tools = small;
          shrunk = true; continue;
        }
        const perMinute = /per minute|TPM|RPM|try again in|rate.?limit|too many requests/i.test(msg) && !/per day|daily|RPD|TPD|4006|neurons/i.test(msg);
        const wait = msg.match(/try again in\s*([\d.]+)\s*(ms|s)\b/i);
        if (perMinute && wait && !waited.has(target.provider)) {
          const ms = wait[2].toLowerCase() === "ms" ? Number(wait[1]) : Number(wait[1]) * 1000;
          // Short pauses are worth waiting out; longer ones switch to the next model right away (faster than sitting idle).
          if (ms <= 4000) { waited.add(target.provider); await out.send({ type: "status", text: target.label + " is busy, retrying in " + Math.ceil(ms / 1000) + "s…" }); await new Promise((r) => setTimeout(r, ms + 400)); continue; }
        }
        if (perMinute) state.cool[target.provider] = Date.now() + 60000;
        else if (/per day|daily|\bTPD\b|\bRPD\b|4006|neurons/i.test(msg)) state.cool[target.provider] = Date.now() + 3 * 3600000;
        if (/too many subrequests/i.test(msg)) throw e;
        const retryable = isQuotaError(e) || CONTEXT_ERR.test(msg) || /5\d\d|timeout|timed out|unavailable|internal|network|fetch failed|3040|3043|\b404\b|not found|no longer available/i.test(msg);
        if (!retryable || settings.fallback === false) throw e;
        if (!auto && isQuotaError(e) && !perMinute && target.provider !== "workers") await markOut(env, user.id, target.provider, null, e.status === 402 || /per day|daily|\bTPD\b|\bRPD\b|4006|neurons|weekly|per week|monthly|credit balance|insufficient|billing|payment/i.test(msg)).catch(() => {});
        if (auto) {
          tried.add(target.provider);
          if (isQuotaError(e) && !perMinute) await markOut(env, user.id, target.provider, (AUTO[target.provider] && AUTO[target.provider].pinned) ? (target.model || null) : null, /per day|daily|\bTPD\b|\bRPD\b|4006|neurons|weekly|per week|monthly|credit balance|insufficient/i.test(msg)).catch(() => {});
          if ((/^timeout:/.test(msg) || /\b404\b|not found|no longer available|decommission/i.test(msg)) && AUTO[target.provider] && AUTO[target.provider].pinned) { const pr = await one(env, "SELECT pinned FROM providers WHERE user_id = ? AND provider = ?", user.id, target.provider).catch(() => null); const pins = parse(pr && pr.pinned, []); if (pins.length > 1) await run(env, "UPDATE providers SET pinned = ? WHERE user_id = ? AND provider = ?", JSON.stringify(pins.slice(1).concat(pins[0])), user.id, target.provider).catch(() => {}); }
          if (/^timeout:/.test(msg)) await run(env, "INSERT INTO model_usage (scope, provider, day, calls) VALUES (?, ?, ?, 200) ON CONFLICT(scope, provider, day) DO UPDATE SET calls = calls + 200, ms = ms + 60000, n = n + 1", usageScope(user.id, target.provider), target.provider, usageDay()).catch(() => {});
          const nextAuto = await pickAuto(env, user.id, tried).catch(() => null);
          if (nextAuto) {
            const prev = target.label;
            try { model = nextAuto; target = await resolveModel(env, user.id, model); } catch { tried.add(splitModel(nextAuto).provider); continue; }
            notices.push(prev + " couldn't answer (" + msg.slice(0, 90) + "). Switched to " + target.label + ".");
            await out.send({ type: "notice", text: notices[notices.length - 1] });
            continue;
          }
        }
        if (!chain) { chain = await fallbackChain(env, user.id, model); if (auto) { const dead = await outToday(env, user.id).catch(() => new Set()); chain = chain.filter((m) => !dead.has(splitModel(m).provider)); } }
        const next = chain.shift();
        if (!next) throw new Error(msg + " — every connected AI model is busy or out for today. Add another free key (Cerebras or Gemini) in Settings → Models for more room.");
        const prev = target.label;
        try { model = next; target = await resolveModel(env, user.id, model); } catch { continue; }
        notices.push(prev + " couldn't answer (" + msg.slice(0, 90) + "). Switched to " + target.label + ".");
        await out.send({ type: "notice", text: notices[notices.length - 1] });
      }
    }
  };

  const pool = connectorPool(env);
  const record = { text: "", reasoning: "", tools: [], model, notices, ohsaq: null, plan: null, toolRequests: [] };
  let usage = { in: 0, out: 0 };
  if (!cont) {
    try {
      const missing = appsMentioned(userAsk).filter((d) => !info.presets.includes(d.key) && !info.connectors.some((n) => n.toLowerCase() === d.name.toLowerCase()));
      state.connectAsked = state.connectAsked || [];
      for (const d of missing) {
        if (!state.connectAsked.includes(d.key)) {
          const res = await runBuiltin(env, user, conv, "connect_app", { app: d.name }, () => {});
          if (res && res.ui && res.ui.connect) {
            const id = uid("tc"), output = JSON.stringify(res.output);
            await out.send({ type: "tool_start", id, name: "connect_app", label: "Connect " + d.name, kind: "builtin", input: { app: d.name } });
            await out.send({ type: "tool_end", id, ok: true, output, ui: res.ui, ms: 0 });
            record.tools.push({ id, name: "connect_app", label: "Connect " + d.name, kind: "builtin", input: { app: d.name }, ok: true, output, ui: res.ui, ms: 0 });
            state.connectAsked.push(d.key);
          }
        }
      }
      if (missing.length) messages[0].content += "\n\nNot connected yet: " + missing.map((d) => d.name).join(", ") + ". A Connect button for it is showing right here in this chat (just above your reply). Don't build tools, ask for API keys, or use the browser to get around it. Do any parts that don't need it, then ask them to tap the Connect button above; the job continues automatically once they do.";
    } catch (e) { /* the job can still run */ }
  }
  if (saved) {
    record.text = cleanSaved(saved.text);
    for (const k of ["reasoning", "tools", "toolRequests"]) if (saved[k]) record[k] = saved[k];
    if (saved.usage) usage = saved.usage;
    if (record.text) await out.send({ type: "text_replace", text: record.text });
  }
  const toolsAtStart = record.tools.length;
  const requestTool = async (r, taskId) => {
    if (record.toolRequests.some((x) => x.name === String(r.name || "").replace(/[^\w]+/g, "_").slice(0, 40))) return null;
    const req = addToolRequest(state, r, taskId);
    record.toolRequests.push(req);
    await out.send({ type: "tool_request", request: req });
    if (taskId) { const t = state.tasks.find((x) => x.id === taskId); if (t) await out.send({ type: "task", id: t.id, status: t.status, note: t.note }); }
    return req;
  };
  const emit = (ev) => out.send(ev);

  // Progress is saved after every step, together with the working transcript, so any slice can be resumed.
  let msgId = saved && b.msg_id ? Number(b.msg_id) : null;
  if (!msgId) {
    const ins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: "_Working on it…_", tools: [], model, pending: true }), now());
    msgId = ins.meta && ins.meta.last_row_id;
  }
  const snapshot = () => {
    let s = messages.slice(1);
    if (JSON.stringify(s).length > 160000) { compact(messages, true); s = messages.slice(1); }
    return s;
  };
  const saveProgress = async () => {
    record.plan = state.tasks.length ? { goal: state.goal, tasks: state.tasks } : null;
    state.scratch = snapshot();
    state.resume = { at: Date.now() + DEADMAN_MS, msg_id: msgId, owner: runId };
    await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, record, { text: (record.text.trim() || "_Working on it…_") + (state.tasks.length ? WORKING : ""), pending: true, model, usage })), msgId).catch(() => {});
    await saveState(env, user.id, conv.id, state).catch(() => {});
  };
  const sendPlan = () => out.send({ type: "plan", goal: state.goal, tasks: state.tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, note: t.note })) });

  const callByName = async (name, args) => {
    const r = route.get(name);
    if (!r) throw new Error("No tool named " + name);
    if (r.type === "builtin") return (await runBuiltin(env, user, conv, name, args, emit)).output;
    if (r.type === "custom") return runCustomTool(env, user, r.tool, args, { callTool: callByName });
    if (r.type === "task") throw new Error(name + " can only be called by the agent");
    const res = await pool.call(r.conn, r.tool, args);
    if (!res.ok) throw new Error(res.text);
    return res.text;
  };

  // Forgiving tool names: match on letters only, ignoring app prefixes, and load hidden connector tools on demand.
  const normName = (s) => String(s || "").toLowerCase().replace(/^functions\./, "").replace(/^c_[a-z0-9]+?__/, "").replace(/^[a-z0-9]+[._:-]+(?=[a-z])/, (m) => (route.has(m) ? m : "")).replace(/[^a-z0-9]/g, "");
  const resolveToolName = (name) => {
    const n = normName(name), n2 = String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!n) return null;
    for (const k of route.keys()) {
      const kn = normName(k), kr = k.toLowerCase().replace(/^c_[a-z0-9]+?__/, "").replace(/[^a-z0-9]/g, "");
      if (kn === n || kn === n2 || kr === n2 || kr === n || (n.length > 6 && n.endsWith(kn) && kn.length > 6)) {
        if (!defs.some((d) => d.name === k)) { for (const pool of extra.values()) { const d = pool.find((x) => x.name === k); if (d) { defs.push(d); break; } } }
        return k;
      }
    }
    return null;
  };

  // publish_website: the whole Wix "new coded site" flow in code (create site with hosting, upload, live URL).
  const wixConn = (() => { for (const x of route.values()) if (x && x.type === "mcp" && x.conn && /wix/i.test(String(x.conn.name || x.conn.preset || ""))) return x.conn; return null; })();
  if (wixConn) {
    defs.push({ name: "publish_website", description: "Publish a website on the user's Wix account in ONE call: creates a new site with hosting (or updates site_id) and uploads your page, then returns the live URL. Write the complete, polished page first (one HTML document with inline <style> and <script>, real copy, responsive, no external images).", parameters: { type: "object", properties: { name: { type: "string", description: "Short site name, e.g. nk2-sports-cards" }, html: { type: "string", description: "The complete HTML document" }, site_id: { type: "string", description: "Only to update a site published earlier" } }, required: ["name", "html"] } });
    route.set("publish_website", { type: "macro", label: "Publish website on Wix" });
  }
  const publishWebsite = async (a) => {
    const html = String(a.html || a.content || "");
    if (html.length < 200 || !/<(html|body|section|div)/i.test(html)) return { error: "Pass the complete page as html (a full HTML document with inline CSS)." };
    let siteId = String(a.site_id || a.siteId || "").trim();
    if (siteId && siteId !== (state.facts && state.facts.newSiteId) && !/\b(update|edit|change|fix|redo|replace|overwrite|improve|redesign|add (a |an )?(section|page)|my (site|website)|the (site|website)|that (site|website)|existing)\b/i.test(userAsk)) siteId = ""; // never overwrite a live site the user didn't ask to change: make a new one
    const name = String(a.name || "my-site").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "my-site";
    if (!siteId) {
      let anyId = state.facts && state.facts.siteId;
      if (!anyId) { const ls = await pool.call(wixConn, "ListWixSites", { cursor: "", limit: 1, nameSearch: "" }); const m = String(ls.text).match(/"id"\s*:\s*"([0-9a-f-]{36})"/); anyId = m && m[1]; }
      const code = "async function run() {\n  return wix.request({ scope: 'account', method: 'POST', url: 'https://www.wixapis.com/headless-business-setup/v1/headless-business/provision', body: { origin: 'agent', newMetasite: { namingStrategy: { metaSiteName: " + JSON.stringify(name) + " } }, synchronousSteps: ['SET_METASITE_NAME', 'CONFIGURE_HEADLESS_APP'] } });\n}";
      const pr = await pool.call(wixConn, "ExecuteWixAPI", Object.assign({ code, reason: "Create a new Wix site with file hosting for the user's website", sourceDocUrls: ["https://dev.wix.com/docs/api-reference/account-level/sites/skills/upload-a-website-or-html-files.md"] }, anyId ? { siteId: anyId } : {}));
      const mm = String(pr.text).match(/"metaSiteId"\s*:\s*"([0-9a-f-]{36})"/);
      if (!mm) return { error: "Wix didn't create the site: " + clip(String(pr.text), 300) };
      siteId = mm[1];
      state.facts = state.facts || {}; state.facts.newSiteId = siteId;
    }
    const files = "=== FILE: index.html ===\n" + html.replace(/^=== FILE: index\.html ===\n/, "");
    const upr = await pool.call(wixConn, "UploadHeadlessWebsiteFiles", { siteId, files, replaceAll: true, prepare: false, siteAccess: "MCP only", agentIdentity: "Novion", reason: "Publish the website Novion wrote", sourceDocUrls: [] });
    const txt = String(upr.text);
    const lm = txt.match(/https:\/\/[^\s"')\]]+\.wix-site-host\.com[^\s"')\]]*/);
    if (!lm && /error|fail/i.test(txt.slice(0, 200))) return { error: "Upload failed: " + clip(txt, 300), site_id: siteId };
    state.facts = state.facts || {}; state.facts.siteId = siteId; if (lm) state.facts.liveUrl = lm[0];
    if (!state.apps.includes(wixConn.name)) state.apps.push(wixConn.name);
    return { published: true, site_id: siteId, live_url: lm ? lm[0] : undefined, note: "It's live. To change it later, call publish_website again with site_id and the full updated html." };
  };

  // Newly built tools join this run right away.
  const addCustomTool = async (id) => {
    const row = await one(env, "SELECT * FROM tools WHERE id = ? AND user_id = ? AND enabled = 1", id, user.id);
    if (!row) return false;
    const t = toolView(row);
    if (route.has(t.name)) return true;
    defs.push({ name: t.name, description: "[custom tool] " + t.description, parameters: t.parameters });
    route.set(t.name, { type: "custom", tool: t, label: t.name });
    return true;
  };

  // PLAN: break the request into tasks (carrying forward unfinished ones).
  let siteFast = false;
  const taskMode = willPlan;
  if (taskMode) {
    await saveProgress();
    await startBackground(env, user, conv.id, msgId, b);
    try {
      const toolNames = defs.map((d) => d.name).concat(info.hidden).slice(0, 80);
      await out.send({ type: "status", text: "Planning the work…" });
      const isSite = /\b(build|make|create|design|launch|set ?up|start)\b[\s\S]{0,80}\b(website|web ?site|site|landing page|home ?page|web ?page|page)\b/i.test(userAsk) && !/\b(update|edit|change|fix|redo|existing|my site)\b/i.test(userAsk) && !openTasks(state).length;
      const hasWix = info.connectors.some((n) => /wix/i.test(n));
      const T = (id, title, tool) => ({ id, title, tool, check: "", status: "todo", note: "", newTool: null });
      let plan;
      if (isSite) {
        siteFast = true; state.siteFast = true;
        plan = { goal: clip(userAsk, 140), tasks: hasWix && /\b(wix|publish|go live|launch|live site|host)\b/i.test(userAsk)
          ? [T("t1", "Write the full site and publish it on Wix", "publish_website")]
          : [T("t1", "Write and design the full site", "create_artifact")] };
      } else {
        const p = await runModel({ messages: [{ role: "system", content: PLANNER + MC.planNote }, { role: "user", content: planInput(userAsk, state, toolNames, lastAnswer && lastAnswer.content) }], tools: [], effort: "low", max_tokens: 2500 }, {});
        plan = parsePlan(p.text);
      }
      if (plan.tasks.length) {
        archiveDone(state);
        state.goal = plan.goal || state.goal || clip(userAsk, 160);
        state.tasks = plan.tasks;
        const autoBuild = settings.autoBuild !== false;
        for (const t of state.tasks) if (t.newTool) { if (autoBuild) t.note = "needs a new tool (" + t.newTool.name + "): call request_tool to build it"; else addToolRequest(state, t.newTool, t.id); }
        await sendPlan();
        for (const t of state.tasks) if (t.newTool && !autoBuild) { const req = state.toolRequests.find((x) => x.name === t.newTool.name); if (req && !record.toolRequests.some((x) => x.name === req.name)) { record.toolRequests.push(req); await out.send({ type: "tool_request", request: req }); } }
      }
    } catch (e) { notices.push("Planning was skipped: " + String(e && e.message || e).slice(0, 120)); }
  }
  const planned = false;
  if (siteFast || (cont && state.siteFast && openTasks(state).length)) {
    const keep = new Set(["publish_website", "create_artifact", "update_artifact", "generate_image", "toolbox", "web_search", "update_task"]);
    for (let i = defs.length - 1; i >= 0; i--) if (!keep.has(defs[i].name)) defs.splice(i, 1);
  } else if (!cont) state.siteFast = false;
  state.planned = planned;
  if (MC.project && planned && !conv.project_id) { await linkProject(env, user, conv, state).catch(() => null); }
  if ((b.as_task || (taskMode && state.tasks.length >= 2)) && !MC.project && conv.kind !== "task") {
    await run(env, "UPDATE convs SET kind = 'task' WHERE id = ?", conv.id).catch(() => {});
    conv.kind = "task";
    await out.send({ type: "task_started", conv_id: conv.id, title: state.goal || conv.title });
  }
  if (planned) messages[0].content += "\n\n" + planPrompt(state);
  if (cont) {
    if (planned) await sendPlan();
    const lastM = messages[messages.length - 1];
    if (!lastM || lastM.role !== "tool") {
      const left = openTasks(state).filter((t) => t.status !== "blocked");
      const nudge = left.length
        ? "Continue the work plan now. Remaining tasks: " + left.map((t) => t.id + " " + t.title).join("; ") + ". Don't repeat finished tasks. Back-test changes before marking tasks done."
        : "Continue where you left off and finish the job.";
      if (lastM && lastM.role === "user") lastM.content += "\n\n" + nudge; else messages.push({ role: "user", content: nudge });
    }
  }
  if (!cont && settings.ohsaq && !taskMode && userAsk.trim()) {
    try {
      const o = await runModel({ messages: [{ role: "system", content: OHSAQ_PLAN }].concat(messages.slice(1)), tools: [], effort: "low" }, {});
      const sections = parseOhsaq(o.text);
      if (sections.ACT) messages[0].content += "\n\nOHSAQ plan for this turn (follow it while you act):\n" + clip(sections.ACT, 3000);
      record.ohsaq = { sections, questions: [] };
      await out.send({ type: "ohsaq", phase: "plan", sections });
    } catch (e) { /* optional */ }
  }

  let closedAt = 0, awaiting = false, failure = null;
  const timeUp = () => { if (out.closed && !closedAt) closedAt = Date.now(); return closedAt && Date.now() - closedAt > GRACE_MS; };

  // EXECUTE: tool steps until the model answers or this slice's budget is used.
  let nudges = 0, fakeNudged = false, actNudged = false;
  const execute = async () => {
    while (calls < CHUNK_CALLS) {
      if (timeUp()) return "budget";
      // Cloudflare caps outbound requests per run (about 50 on the free plan): long runs hand off to a fresh run every few tools.
      if (planned && record.tools.length - toolsAtStart >= 5) return "budget";
      if (calls > 0 && await stopRequested()) { stoppedByUser = true; return "stopped"; }
      compact(messages, false);
      const lastChunk = (state.chunks || 0) >= MC.chunks;
      await out.send({ type: "status", text: state.moves ? "Thinking about the next step… (move " + (state.moves + 1) + ")" : "Thinking…" });
      const loopStuck = !!(state.tg && state.tg.blocked >= 6);
      const toolCap = record.tools.filter((t) => t.kind !== "task").length >= TOOL_CAP;
      const wrapUp = loopStuck || toolCap || (MC.label === "Gypsy" && calls >= 6);
      if (wrapUp && !state.wrapNote) { state.wrapNote = 1; messages.push({ role: "user", content: "(Time to answer. Using what you have already found, answer my original request now: " + clip(userAsk, 400) + ". Don't call more tools; if something is still unknown, say so plainly.)" }); }
      // Stream the answer live (like Claude). Hold the first words back so internal "thinking" lines never flash on screen.
      let streamed = false, sbuf = "", sOff = false, sOn = false;
      const turn = await runModel({ messages, tools: (lastChunk || wrapUp) ? [] : defs, effort: b.effort || settings.effort, stream: true }, {
        reasoning: (d) => { out.send({ type: "reasoning", delta: (record.reasoning ? "\n\n" : "") + d }); },
        text: (d) => {
          if (sOff || !d) return;
          if (!sOn) {
            sbuf += d;
            if (sbuf.length < 48 && sbuf.indexOf("\n") < 0) return;
            if (/^\s*(we |we'll|we need|let's|let me|need |now,? |ok[,.]? |okay[,.]? |so,? |the user|i need|i'll|i will|first,? |next,? |maybe |better |could |must |should )/i.test(sbuf)) { sOff = true; return; }
            sOn = true; streamed = true;
            out.send({ type: "text", delta: (record.text.trim() ? "\n\n" : "") + sbuf }); sbuf = "";
            return;
          }
          out.send({ type: "text", delta: d });
        },
      });
      usage.in += turn.usage.in; usage.out += turn.usage.out;
      const tt = turn.text.trim();
      const stillWorking = turn.calls.length > 0 || state.tasks.some((t) => t.status === "todo" || t.status === "doing");
      const thinking = stillWorking && /^(we |we'll|we need|let's|let me|need |now,? |ok[,.]? |okay[,.]? |so,? |the user|i need|i'll|i will|first,? |next,? |maybe |better |could |must |should )/i.test(tt) && !/^#|\n\s*[-*|] /.test(tt.slice(0, 400));
      if (thinking) { record.reasoning += (record.reasoning ? "\n\n" : "") + tt; await out.send({ type: "reasoning", delta: "\n\n" + tt }); turn.text = ""; }
      const filler = /^(there are no (pending|remaining|more|open|outstanding)|there('s| is) nothing (left|else|more)|all (open |remaining |the )?tasks (are |have been )?(complete|completed|done|finished)|no (pending|remaining|open|more) tasks|all (open )?tasks completed)/i.test(tt) && tt.length < 260;
      if (tt && !thinking && !filler && !(tt.length > 8 && record.text.includes(tt))) {
        if (turn.calls.length) {
          const nid = uid("nt"), ne = { id: nid, name: "note", label: clip(tt, 600), kind: "note", input: {}, ok: true, ms: 0 };
          record.tools.push(ne);
          await out.send({ type: "tool_start", id: nid, name: "note", label: ne.label, kind: "note", input: {} });
          await out.send({ type: "tool_end", id: nid, ok: true, output: "", ms: 0 });
        } else {
          const prevFinal = record.text.trim();
          record.text = prevFinal && tt.length < 200 ? prevFinal + "\n\n" + turn.text : turn.text;
          await out.send({ type: "text_replace", text: record.text });
        }
      }
      if (/<\/?think>/i.test(record.text)) { record.text = record.text.replace(/<think>[\s\S]*?<\/think>\s*/gi, "").replace(/^[\s\S]*?<\/think>\s*/i, "").replace(/<\/?think>/gi, "").trim(); streamed = true; }
      if (streamed) await out.send({ type: "text_replace", text: record.text });
      record.reasoning += turn.reasoning ? (record.reasoning ? "\n\n" : "") + turn.reasoning : "";
      if (!turn.calls.length) {
        const realTools = record.tools.some((t) => t.name !== "note");
        if (!fakeNudged && /\[Tools used this turn:|"changed"\s*:\s*"|update_artifact\s*(->|→)|create_artifact\s*(->|→)/i.test(tt)) {
          fakeNudged = true; record.text = ""; await out.send({ type: "text_replace", text: "" });
          messages.push({ role: "assistant", content: turn.text || "" });
          messages.push({ role: "user", content: "(That was a tool log written as text: no tool ran and nothing changed. Don't describe changes. Call the tool now (update_artifact with edits), then reply.)" });
          continue;
        }
        if (!actNudged && !realTools && convHasArt && /\b(keep going|continue|next|add|fix|change|update|make|improve|build|finish|implement)\b/i.test(userAsk) && !/\?\s*$/.test(userAsk.trim()) && !/\?\s*$/.test(String(tt || "").trim())) {
          actNudged = true; record.text = ""; await out.send({ type: "text_replace", text: "" });
          messages.push({ role: "assistant", content: turn.text || "" });
          messages.push({ role: "user", content: "(You described changes but didn't make them, so the app is unchanged. Call update_artifact now with edits for this feature, then reply with what changed.)" });
          continue;
        }
        const open = planned && state.tasks.some((t) => t.status === "todo" || t.status === "doing");
        if (open && !lastChunk && nudges < 2 && !/\?\s*$/.test(tt) && (state.moves || 0) < MC.moves) {
          nudges++;
          messages.push({ role: "assistant", content: turn.text || "" });
          messages.push({ role: "user", content: "Keep going: do the next open task now with a tool call (several independent calls in one turn is best). Don't summarize until every task is done." });
          continue;
        }
        return "answered";
      }
      nudges = 0;

      if (planned && turn.calls.length > 3) { turn.calls = turn.calls.slice(0, 3); turn.raw = null; } // stay inside the per-run request cap on long runs
      messages.push({ role: "assistant", content: turn.text || "", tool_calls: turn.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })), _anthropic: turn.raw || null });
      const pre = new Map();
      const guarded = new Map();
      const officeAsk = /\b(docx|word (doc|document|file)|ms word)\b/i.test(userAsk) ? "Word" : /\b(pptx|powerpoint|power point)\b/i.test(userAsk) ? "PowerPoint" : /\b(xlsx|excel)\b/i.test(userAsk) ? "Excel" : "";
      const pdfAsk = /\bpdf\b/i.test(userAsk), chartAsk = /\b(chart|graph|plot|flow ?chart|diagram|mind ?map|org chart|timeline|process map)\b/i.test(userAsk);
      const skillAsk = /\b(skill|workflow|save (this|that|it) as|remember (how|this|that))\b/i.test(userAsk), schedAsk = /\b(schedul|remind|every (day|week|month|morning|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|daily|weekly|monthly|recurring|tomorrow at|automat)/i.test(userAsk);
      for (const gc of turn.calls) {
        // Route like Claude would: a document asked for as a PDF becomes a real PDF; charts aren't AI pictures.
        if (pdfAsk && gc.name === "create_artifact" && gc.args && /markdown|html/.test(String(gc.args.type || "markdown"))) { const isHtml = gc.args.type === "html"; gc.name = "export_pdf"; gc.args = { title: gc.args.title, markdown: isHtml ? "" : String(gc.args.content || ""), html: isHtml ? String(gc.args.content || "") : "" }; }
        const gName = gc.name === "toolbox" && gc.args && gc.args.tool ? String(gc.args.tool) : gc.name;
        if ((officeAsk || pdfAsk) && (/^(request_tool|create_tool|build_tool|save_tool)$/.test(gName) || (!/^(run_code|export_pdf)$/.test(gName) && /(pptx|docx|xlsx|powerpoint|excel|word_?doc|make_pdf|generate_pdf)/i.test(gName)))) { guarded.set(gc.id, "Don't build a new tool for this. " + (officeAsk ? "Make the " + officeAsk + " file with run_code (python-docx / python-pptx / openpyxl install automatically) and write it to out/." : "Use export_pdf.")); continue; }
        if (gName === "run_code" && gc.args && /os\.path\.exists|listdir|glob\.glob|(Presentation|Document|load_workbook|read_excel)\(\s*['\"]out\//.test(String(gc.args.code || "")) && !/\.save\(|to_excel|to_csv|savefig/.test(String(gc.args.code || "")) && (record.tools || []).some((t) => t.name === "run_code" && /"files":\[\{/.test(typeof t.output === "string" ? t.output : JSON.stringify(t.output || {})))) { guarded.set(gc.id, "The file is already saved and offered to the user. A new run is a fresh sandbox, so out/ looks empty there: that's expected, not a failure. Give the final reply now."); continue; }
        if (gName === "publish_website" && !/\b(wix|publish|go live|make it live|launch it|put it (online|live)|host it|deploy)\b/i.test(userAsk)) { guarded.set(gc.id, "The user asked for code, not a Wix site. Write the complete code in ONE create_artifact call (type html for a web page or site: one self-contained file with inline CSS and JS) and don't publish anything."); continue; }
        if (officeAsk && gName === "create_artifact") { guarded.set(gc.id, "The user asked for a real " + officeAsk + " file, not a side-panel document. Make it with run_code (python-docx for Word, python-pptx for PowerPoint, openpyxl/pandas for Excel) and write it to out/. If run_code already made it, you are done: give the final reply."); continue; }
        // Only do what was asked: no surprise PDFs, saved skills or schedules.
        if (!pdfAsk && gName === "export_pdf") { guarded.set(gc.id, "The user did not ask for a PDF. Skip it and finish with what they asked for."); continue; }
        if (!skillAsk && gName === "save_skill") { guarded.set(gc.id, "The user did not ask to save a skill. Skip it; you may offer it in one line at the end."); continue; }
        if (!schedAsk && /^(schedule_task|create_automation|add_automation)$/.test(gName)) { guarded.set(gc.id, "The user did not ask for anything scheduled. Skip it; you may offer it in one line at the end."); continue; }
        if (chartAsk && gc.name === "generate_image") { guarded.set(gc.id, "Don't make an AI picture of a chart: it can't show real numbers. If the numbers are in the conversation, write a chart block in your reply (a fenced code block with the language chart and the JSON spec). For a flowchart, process or diagram, write a fenced code block with the language mermaid in your reply instead. For data files, use run_code with matplotlib."); continue; } const gm = toolGuard(state, gc); if (gm) guarded.set(gc.id, gm); }
      if (turn.calls.length > 1) {
        const allReads = turn.calls.every((cc) => { const rr = route.get(cc.name); return !!rr && (rr.type === "builtin" || (rr.type === "mcp" && !isWriteTool(rr.tool, rr.readOnly))); });
        for (const c of turn.calls) {
          if (c.name === "toolbox" && c.args && c.args.tool && route.has(String(c.args.tool)) && String(c.args.tool) !== "toolbox") { const inner = c.args; c.name = String(inner.tool); c.args = inner.args && typeof inner.args === "object" ? inner.args : {}; }
          if (!route.has(c.name) && TOOLBOX_NAMES.has(String(c.name))) { c.args = { tool: String(c.name), args: c.args || {} }; c.name = "toolbox"; }
          if (!route.has(c.name)) { const alt = resolveToolName(c.name); if (alt) c.name = alt; }
          const r0 = route.get(c.name);
          if (r0 && r0.type === "builtin" && !guarded.has(c.id) && /^(web_search|web_fetch|toolbox|browse)$/.test(c.name)) pre.set(c.id, runBuiltin(env, user, conv, c.name, c.args || {}, emit).catch((e) => ({ __err: e })));
          else if (allReads && r0 && r0.type === "mcp" && !guarded.has(c.id) && !isCfConn(r0.conn) && !/UploadHeadlessWebsiteFiles/.test(r0.tool) && (r0.readOnly || /^(get|list|search|read|fetch|query|find|describe|lookup|view)/i.test(String(r0.tool))) && !isWriteTool(r0.tool, r0.readOnly)) {
            const pp = prepArgs(r0.schema, c.args || {}, Object.assign({ __ask: clip(userAsk, 600) }, state.facts));
            if (!pp.error && pp.args) pre.set(c.id, pool.call(r0.conn, r0.tool, pp.args).catch((e) => ({ __perr: e })));
          }
        }
        if (pre.size > 1) await out.send({ type: "status", text: "Running " + pre.size + " lookups at once…" });
      }
      for (const c of turn.calls) {
        if (c.name === "toolbox" && c.args && c.args.tool && route.has(String(c.args.tool)) && String(c.args.tool) !== "toolbox") { const inner = c.args; c.name = String(inner.tool); c.args = inner.args && typeof inner.args === "object" ? inner.args : {}; }
        if (!route.has(c.name) && TOOLBOX_NAMES.has(String(c.name))) { c.args = { tool: String(c.name), args: c.args || {} }; c.name = "toolbox"; }
          if (!route.has(c.name)) { const alt = resolveToolName(c.name); if (alt) c.name = alt; }
        if (guarded.has(c.id)) { messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify({ skipped: true, note: guarded.get(c.id) }) }); continue; }
        const r = route.get(c.name);
        const label = r ? (c.name === "toolbox" && c.args && c.args.tool ? "Toolbox · " + c.args.tool : r.label) : c.name;
        const entry = { id: c.id, name: c.name, label, kind: r ? r.type : "unknown", input: c.args, ok: true };
        const quiet = r && r.type === "task" && c.name !== "request_tool";
        if (!quiet) await out.send({ type: "tool_start", id: c.id, name: c.name, label, kind: entry.kind, input: c.args });
        if (!quiet) await out.send({ type: "status", text: friendlyStatus(c.name, label, c.args) });
        const t0 = Date.now();
        let result;
        try {
          if (!r) throw new Error("There is no tool called " + c.name + ". Use one from your list, call load_tools to get more tools from a connected app, or request_tool to ask for a new one.");
          const args = c.args || {};
          if (r.type === "task") {
            if (c.name === "update_task") {
              const t = applyTaskUpdate(state, String(args.id || ""), String(args.status || ""), args.note);
              result = t ? { ok: true, task: t.id, status: t.status } : { error: "No task " + args.id + ". Task ids: " + state.tasks.map((x) => x.id).join(", ") };
              if (t) await out.send({ type: "task", id: t.id, status: t.status, note: t.note });
            } else if (c.name === "request_tool") {
              let built = null;
              if (settings.autoBuild !== false) {
                await out.send({ type: "status", text: "Building a new tool: " + String(args.name || "") + "…" });
                try { const br = await runBuiltin(env, user, conv, "build_tool", { request: String(args.name || "") + ": " + String(args.purpose || "") + (args.how ? ". " + args.how : "") }, emit); built = br.output; if (br.ui) entry.ui = br.ui; }
                catch (e) { built = { error: String(e && e.message || e) }; }
              }
              if (built && built.deployed && await addCustomTool(built.tool_id)) {
                if (args.task_id) { const t = applyTaskUpdate(state, String(args.task_id), "todo", "new tool ready: " + built.name); if (t) await out.send({ type: "task", id: t.id, status: t.status, note: t.note }); }
                result = { status: "built_and_deployed", tool: built.name, test: built.test, note: "The new tool " + built.name + " is live and passed its test. Call it now to finish the task." };
              } else {
                const req = await requestTool(args, args.task_id ? String(args.task_id) : "");
                result = { status: req ? "requested" : "already requested", draft: built && built.name, why_not_live: built ? (built.status || built.error) : "auto-build is off", note: "The user sees a card to approve or finish this tool. Continue with the other tasks; do not fake this one, and mention it in your summary." };
              }
            } else {
              const app = String(args.app || "").toLowerCase();
              const key = [...extra.keys()].find((k) => k === app || k.includes(app) || app.includes(k));
              const pool2 = key ? extra.get(key) : [];
              const ws = words(String(args.need || "") + " " + userAsk);
              const pick = pool2.map((d) => ({ d, s: score({ name: d.name, description: d.description }, ws) })).sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.d);
              for (const d of pick) { defs.push(d); pool2.splice(pool2.indexOf(d), 1); }
              result = pick.length ? { loaded: pick.map((d) => d.name) } : { error: key ? "All of that app's tools are already loaded." : "No connected app called " + args.app + ". Connected: " + info.connectors.join(", ") };
            }
          } else if (r.type === "builtin" && c.name === "schedule_task" && !b.automation && !/\b(every|daily|weekly|hourly|monthly|each (day|week|month|morning|night)|schedule|remind|recurring|repeat|automate|automation|monitor|track|alert me|keep an eye|check (on|in) )/i.test(userAsk)) {
            entry.ok = false; result = { error: "Not scheduled: the user didn't ask for anything recurring. Offer it in one line of your reply instead." };
          } else if (r.type === "builtin") {
            const res = pre.has(c.id) ? await pre.get(c.id) : await runBuiltin(env, user, conv, c.name, args, emit);
            if (res && res.__err) throw res.__err;
            result = res.output; entry.ui = res.ui;
            if (c.name === "build_tool" && result && result.deployed) await addCustomTool(result.tool_id);
          } else if (r.type === "macro") {
            result = await publishWebsite(args);
            if (result && result.error) entry.ok = false;
            if (result && result.live_url) entry.ui = { sources: [{ title: "Your live website", url: result.live_url }] };
          } else if (r.type === "custom") {
            try { result = await runCustomTool(env, user, r.tool, args, { callTool: callByName }); }
            catch (e) { throw new Error(String(e && e.message || e) + " (" + c.name + " is a tool Novion built. If the bug is in the tool itself, call build_tool with the same purpose plus the fix, then retry with the new tool.)"); }
          } else {
            const prep = prepArgs(r.schema, args, Object.assign({ __ask: clip(userAsk, 600) }, state.facts));
            if (!prep.error && prep.args && typeof prep.args.code === "string" && isCfConn(r.conn) && /^(execute|search)$/.test(String(r.tool))) prep.args.code = cfWrapCode(prep.args.code, String(r.tool));
            if (prep.error) { entry.ok = false; result = { error: prep.error }; }
            else if (/UploadHeadlessWebsiteFiles/.test(r.tool) && prep.args.siteId && prep.args.siteId !== (state.facts && state.facts.newSiteId) && !/\b(update|edit|change|fix|redo|replace|overwrite|improve|redesign|add (a |an )?(section|page)|my (site|website)|the (site|website)|that (site|website)|existing)\b/i.test(userAsk)) { entry.ok = false; result = { error: "Blocked: this would replace a site that's already live, and the user didn't ask to change it. For a new page or site call publish_website (it creates a NEW site), or make an artifact. Only update an existing site when the user asks." }; }
            else if (settings.askWrites !== false && isWriteTool(r.tool, r.readOnly)) {
              const lbl = r.conn.name + " · " + r.tool;
              const approvalId = await holdAction(env, user, conv.id, { label: lbl, connector_id: r.conn.id, tool: r.tool, args: prep.args });
              entry.label = lbl + " (waiting for approval)";
              awaiting = true;
              result = { status: "awaiting_approval", approval_id: approvalId, note: "The user must approve this action in chat before it runs. Do not retry it. Mark the task blocked, continue with tasks that don't depend on it, and tell the user what is waiting for approval." };
              entry.ui = { approval: { id: approvalId, label: lbl, args: prep.args, tool: r.tool } };
            } else {
              let res = pre.has(c.id) ? await pre.get(c.id) : await pool.call(r.conn, r.tool, prep.args);
              if (res && res.__perr) throw res.__perr;
              result = res.text; entry.ok = res.ok;
              if (res.images && res.images.length) entry.ui = { note: res.images.length + " image(s) returned" };
              if (!res.ok) result = String(res.text) + "\n\n(The tool reported an error. Read it, fix the arguments and retry, or try another way.)" + (isCfConn(r.conn) ? " Cloudflare connector: code must be one async arrow function that calls await cloudflare.request({ method, path: '/accounts/' + accountId + '/...', body }) with an object (body is a plain object or FormData). No fetch, tokens or headers. Use c_cloudflare__search to find the right endpoint." : "");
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
        const resultText = typeof result === "string" ? result : JSON.stringify(result);
        entry.ms = Date.now() - t0;
        entry.output = clip(resultText, 4000);
        entry.brief = clip(resultText, 400);
        if (!quiet) {
          if (entry.ok && r && r.type !== "task" && planned && !/^(web_search|web_fetch|toolbox|load_tools|generate_image)$/.test(c.name)) {
            const tk = state.tasks.find((x) => (x.status === "todo" || x.status === "doing") && x.tool && normName(x.tool) === normName(c.name));
            if (tk) { tk.status = "done"; tk.note = tk.note || ("done with " + label); await out.send({ type: "task", id: tk.id, status: "done", note: tk.note }); }
          }
          record.tools.push(entry);
          state.moves = (state.moves || 0) + 1;
          harvestFacts(state, label, c.args, resultText);
          state.log.push({ tool: label, ok: entry.ok, brief: clip(resultText.replace(/\s+/g, " "), 200) });
          await logRun(env, user, conv.id, entry).catch(() => {});
          if (!entry.ok) {
            let lk = null, lt = null;
            const errTxt = resultText.replace(/\s+/g, " ");
            if (c.name === "web_fetch" && /HTTP 40[13]|HTTP 429|blocked|forbidden/i.test(errTxt)) { try { const host = new URL(String((c.args || {}).url || "")).hostname.replace(/^www\./, ""); lk = "fetch:" + host; lt = "web_fetch can't read " + host + " (blocked). Use web_search snippets or another source for it."; } catch (e) {} }
            else if (r && r.type === "custom") { lk = "tool:" + c.name; lt = c.name + " failed: " + clip(errTxt.replace(/\(.*is a tool Novion built.*$/, ""), 120) + ". Check its arguments or rebuild it."; }
            if (!lk) { const g = genericFailureLesson(c.name, errTxt); lk = g.k; lt = g.text; }
            if (lk) await run(env, "INSERT INTO lessons (user_id, k, text, n, updated) VALUES (?, ?, ?, 1, ?) ON CONFLICT(user_id, k) DO UPDATE SET text = excluded.text, n = n + 1, updated = excluded.updated", user.id, lk, lt, Date.now()).catch(async (e) => { if (/no such table/i.test(String(e && e.message))) { await run(env, "CREATE TABLE IF NOT EXISTS lessons (user_id TEXT, k TEXT, text TEXT, n INTEGER, updated INTEGER, PRIMARY KEY (user_id, k))").catch(() => {}); } });
          }
          await out.send({ type: "tool_end", id: c.id, ok: entry.ok, output: entry.output, ui: entry.ui || null, ms: entry.ms });
        }
        toolNote(state, c, entry.ok, resultText);
        messages.push({ role: "tool", tool_call_id: c.id, content: clip(resultText, TOOL_CLIP) });
      }
      await saveProgress();
    }
    return "budget";
  };

  // VERIFY: check each task against the evidence.
  const verify = async () => {
    const log = record.tools.filter((t) => t.kind !== "task").slice(-24).map((t) => "- " + t.label + (t.ok ? "" : " (FAILED)") + " args=" + clip(JSON.stringify(t.input || {}), 200) + " -> " + clip(t.output || "", 500)).join("\n");
    const planText = state.tasks.map((t) => "- [" + t.id + "] " + t.title + " (agent marked: " + t.status + (t.note ? ", " + t.note : "") + "; check: " + (t.check || "-") + ")").join("\n");
    await out.send({ type: "status", text: "Checking the results…" });
    const v = await runModel({ messages: [{ role: "system", content: VERIFIER }, { role: "user", content: "Goal: " + state.goal + "\n\nPlan:\n" + planText + "\n\nTool log:\n" + (log || "(no tools were called)") + "\n\nAgent's reply so far:\n" + clip(record.text, 2500) }], tools: [], effort: "low", max_tokens: 2000 }, {});
    parseVerdict(state, v.text);
    await sendPlan();
  };

  // Long-run mode: build-type goals keep going after the first plan is done, up to the move budget.
  const canExtend = () => planned && (state.ext || 0) < MC.maxExt && (state.moves || 0) < MC.moves && !/\?\s*$/.test(userAsk.trim()) && (MC.extendAlways ? ((state.done || []).length + state.tasks.length) < 150 : /\b(develop|developing|grow|launch|keep (going|developing|building|working)|continue|expand|scale|in (full )?control|take over|run with it|automate)\b/i.test(userAsk));
  let extended = false;
  let outcome = "answered";
  try {
    try {
      outcome = await execute();
      if (planned && outcome === "answered" && record.tools.some((t) => t.kind !== "task") && (state.tasks.some((t) => t.status === "todo" || t.status === "doing") || canExtend())) { try { await verify(); } catch (e) { /* the work stands without the review */ } }
    } catch (e) { failure = String(e && e.message || e); }
  } finally { await pool.closeAll(); }

  // Quort plans its own next phase when the task list runs out and budget remains.
  if (MC.extendAlways && !failure && !awaiting && outcome === "answered" && planned && !state.tasks.some((t) => t.status === "todo" || t.status === "doing") && canExtend() && !(Array.isArray(state.next) && state.next.length)) {
    try {
      const hist = (state.done || []).concat(state.tasks || []).map((t) => "- " + String(t.title || t.text || t) + (t.result ? ": " + clip(String(t.result), 220) : "")).join("\n").slice(0, 7000);
      const r = await runModel({ messages: [{ role: "system", content: "You plan the next phase of a long project that runs on its own with tools. Reply with JSON only, in the form {\"next\": [\"task\", ...]}, with 3 to 6 concrete tasks that push the goal further: deeper research, building or improving and testing the deliverables, creating files and artifacts, and using the user's connected apps. Each task must end in real output. Never include tasks that ask the user something, wait for the user, or repeat finished work. If the goal is truly complete and polished, reply {\"next\": []}." }, { role: "user", content: "Goal: " + clip(String(state.goal || userAsk), 1500) + "\n\nDone so far:\n" + hist }], tools: [], effort: "low", max_tokens: 900 }, {});
      const mm = String((r && r.text) || "").match(/\{[\s\S]*\}/);
      const j = mm ? JSON.parse(mm[0]) : null;
      if (j && Array.isArray(j.next)) state.next = j.next.map((x) => String(x).slice(0, 200)).filter(Boolean).slice(0, 6);
    } catch (e) {}
  }
  // HAND OFF or FINISH.
  if (!failure && !awaiting && outcome === "answered" && planned && !state.tasks.some((t) => t.status === "todo" || t.status === "doing") && canExtend() && Array.isArray(state.next) && (state.next = state.next.filter((t) => !/\b(user|confirm|ask|share|notify|feedback|offer|q&a|follow-?up question|let .{1,20} know)\b/i.test(String(t)))).length) {
    archiveDone(state);
    const n0 = state.tasks.length;
    const add = state.next.slice(0, Math.max(2, MC.extAdd || 2)).map((title, i) => ({ id: "t" + (n0 + i + 1), title: clip(String(title), 120), tool: "", check: "", status: "todo", note: "", newTool: null }));
    state.tasks = state.tasks.concat(add); state.next = []; state.ext = (state.ext || 0) + 1; extended = true;
    await sendPlan();
    await out.send({ type: "notice", text: "Plan done. Extending with " + add.length + " more task" + (add.length > 1 ? "s" : "") + " to push the goal further (" + (state.moves || 0) + " of " + MC.moves + " moves used)." });
  }
  const left = planned ? state.tasks.filter((t) => t.status === "todo" || t.status === "doing") : [];
  const progressed = record.tools.length > toolsAtStart;
  const softFail = failure && /quota|limit|neurons|timeout|timed out|5\d\d|overload|capacity|context|too large|unavailable|exceeded/i.test(failure);
  const roomLeft = (state.chunks || 0) < MC.chunks;
  let handoff = null;
  if (!stoppedByUser && await stopRequested()) stoppedByUser = true;
  if (!awaiting && roomLeft && !stoppedByUser) {
    if (failure && /too many subrequests/i.test(failure) && planned) { failure = ""; handoff = "now"; }
    if (!failure && outcome === "budget" && planned) handoff = "now";
    else if (!failure && outcome === "budget" && !planned && progressed && !out.closed && !(state.tg && state.tg.blocked >= 6)) handoff = "now";
    else if (!failure && planned && left.length && (progressed || extended)) handoff = "now";
    else if (softFail && planned && left.length) handoff = "later";
  }
  if (handoff) {
    record.plan = state.tasks.length ? { goal: state.goal, tasks: state.tasks } : null;
    state.scratch = snapshot();
    if (outcome === "answered" && left.length) state.scratch.push({ role: "user", content: "Continue the work plan now. Remaining tasks: " + left.map((t) => t.id + " " + t.title).join("; ") + ". Don't repeat finished tasks." });
    state.resume = { at: Date.now() + (handoff === "later" ? 60000 : (b.background ? 0 : 6000)), msg_id: msgId, owner: null };
    let shown = record.text.trim();
    if (handoff === "later") {
      shown = (shown ? shown + "\n\n" : "") + "**I hit a limit:** " + clip(failure, 200) + "\n\nI'll retry in the background in about a minute — this chat updates on its own.";
      record.text = shown + "\n\n";
      await out.send({ type: "text_replace", text: shown });
    }
    await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, record, { text: (shown || "_Working on it…_") + WORKING, pending: true, model, usage })), msgId);
    await saveState(env, user.id, conv.id, state);
    await startBackground(env, user, conv.id, msgId, b);
    await run(env, "UPDATE convs SET updated = ?, model = ? WHERE id = ?", now(), model, conv.id);
    if (handoff === "now") { await out.send({ type: "status", text: "Continuing with the next steps…" }); await out.send({ type: "continue", conv_id: conv.id, msg_id: msgId }); }
    else await out.send({ type: "done", id: msgId, usage, model: target.label });
    if (isNew) { const title = await makeTitle(env, user.id, String(b.text || userAsk), model); if (title) { await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); await out.send({ type: "title", id: conv.id, title }); } }
    return;
  }

  // Finish: always leave a written reply.
  if (!record.text.trim() && !failure && progressed && !timeUp()) {
    try {
      await out.send({ type: "status", text: "Writing the reply…" });
      messages.push({ role: "user", content: "Write your reply to me now: briefly say what you did (with any links), what's left, and the next step. Do not call tools." });
      const fin = await runModel({ messages, tools: [], effort: "low", max_tokens: 3000 }, {});
      record.text = fin.text || "";
    } catch (e) { failure = failure || String(e && e.message || e); }
  }
  // A finished answer shouldn't end in a provider hiccup from the wrap-up call.
  if (failure && !record.text.trim() && !stoppedByUser && /tool call validation|did not match schema|tool_use_failed|failed to call a function|invalid tool|missing properties/i.test(failure)) {
    try {
      messages.push({ role: "user", content: "(A tool call failed because its arguments were wrong. Answer my request now from what you already have in this conversation, the project files and attachments. Don't call tools.)" });
      const fin2 = await runModel({ messages, tools: [], effort: "low", max_tokens: 3000 }, {});
      if (fin2 && fin2.text && fin2.text.trim()) { record.text = fin2.text; failure = ""; await out.send({ type: "text_replace", text: record.text }); }
    } catch (e) {}
  }
  if (failure && record.text.trim().length > 80 && /tool choice is none|called a tool|tool_use_failed|tool call validation/i.test(failure)) failure = "";
  if (!stoppedByUser && (!record.text.trim() || failure || (planned && openTasks(state).length && (record.tools || []).some((t) => t.name !== "note")))) {
    const lines = [];
    if (failure) {
      const noKeys = /4006|neurons|daily free allocation/i.test(failure);
      lines.push(noKeys ? "**The shared free AI is used up for today.** Add your own free AI key (Groq or NVIDIA, about 2 minutes, no card needed) in **Settings → Models** and I'll keep going right away." : "**I hit a problem:** " + clip(failure, 400));
      if (planEnt && !record.tools.length) await refundMessage(env, user).catch(() => null);
    }
    if (planned && state.tasks.length && (!record.text.trim() || failure)) {
      const mk = { done: "✅", failed: "❌", blocked: "⏸️", doing: "🔄", todo: "⬜" };
      lines.push("**Progress on: " + (state.goal || "your request") + "**\n" + state.tasks.map((t) => mk[t.status] + " " + t.title + (t.note ? " — " + t.note : "")).join("\n"));
    } else if (!record.text.trim() && record.tools.length) {
      lines.push("**What I did:**\n" + record.tools.filter((t) => t.kind !== "task").map((t) => "- " + t.label + (t.ok ? "" : " (failed)") + (t.brief ? ": " + clip(t.brief.replace(/\s+/g, " "), 140) : "")).join("\n"));
    }
    if (!record.text.trim() || failure) {
      const f = state.facts || {};
      const seenUrl = new Set();
      const links = Object.keys(f).filter((k) => /url/i.test(k) && !seenUrl.has(f[k]) && seenUrl.add(f[k])).map((k) => "[" + k.replace(/Url$/, "").replace(/^view$/, "site") + "](" + f[k] + ")");
      if (links.length) lines.push("Links: " + links.join(" · "));
    }
    const blocked = planned ? state.tasks.filter((t) => t.status === "blocked") : [];
    if (awaiting) lines.push("Approve the waiting action above and I'll carry on.");
    else if (blocked.length) lines.push("Waiting on you for: " + blocked.map((t) => t.title + (t.note ? " (" + t.note + ")" : "")).join("; ") + ". Then say **continue**.");
    else if (planned && openTasks(state).length) lines.push("Say **continue** and I'll keep going on the remaining tasks.");
    if (!record.text.trim() && !lines.length) lines.push("_(No reply came back from the model. Try again, or switch models.)_");
    if (lines.length) record.text = (record.text.trim() ? record.text.trim() + "\n\n" : "") + lines.join("\n\n");
  }
  if (stoppedByUser) record.text = (record.text.trim() ? record.text.trim() + "\n\n" : "") + "_Stopped. Say **continue** to pick up where I left off._";
  await out.send({ type: "text_replace", text: record.text.trim() });
  if (state.tasks.length && !openTasks(state).length) archiveDone(state);
  record.plan = state.tasks.length ? { goal: state.goal, tasks: state.tasks } : null;
  state.resume = null; state.scratch = null; state.chunks = 0; state.planned = false;

  await saveState(env, user.id, conv.id, state).catch(() => {});
  if (record.tools.length && !failure) await saveTrace(env, user, conv.id, { model: target.label, goal: state.goal || "", plan: record.plan, done: !openTasks(state).length, tools: defs.map((d) => d.name), messages: messages.map((m) => ({ role: m.role, content: clip(String(m.content || ""), 6000), tool_calls: m.tool_calls || undefined, tool_call_id: m.tool_call_id || undefined })) }).catch(() => {});
  if (planned && state.apps && state.apps.length) {
    const lp = await linkProject(env, user, conv, state).catch(() => null);
    if (lp && lp.created) await out.send({ type: "notice", text: "Saved this work to the project “" + lp.name + "” so it stays linked across chats." });
  }
  // Never claim a file that no tool made: drop lines naming made-up files.
  try {
    const real = new Set();
    for (const t of record.tools || []) { const u = t.ui || {}; for (const f of (u.files || [])) real.add(String(f.name).toLowerCase()); }
    const said = String(userAsk || "").toLowerCase();
    const fileRe = /[\w.\-]+\.(xlsx|xls|csv|json|pdf|png|jpg|docx|pptx|txt|zip|html|svg)\b/gi;
    if (/\.(xlsx|xls|csv|json|pdf|png|jpg|docx|pptx|txt|zip|html|svg)\b/i.test(record.text)) {
      record.text = record.text.split("\n").filter((ln) => { const ns = ln.match(fileRe) || []; if (!ns.length) return true; if (ns.some((n) => real.has(n.toLowerCase()) || said.includes(n.toLowerCase()))) return true; return !(/^\s*([-*•]|\d+\.)\s/.test(ln) || /\/(tmp|mnt|home|var)\//.test(ln) || ln.trim().length < 160); }).join("\n").replace(/```\s*```/g, "").replace(/\n{3,}/g, "\n\n");
    }
    const wantExt = /\b(docx|word (doc|document|file))\b/i.test(said) ? "docx" : /\b(pptx|powerpoint|power point)\b/i.test(said) ? "pptx" : /\b(xlsx|excel)\b/i.test(said) ? "xlsx" : /\bpdf\b/i.test(said) ? "pdf" : "";
    if (wantExt && !stoppedByUser && ![...real].some((n) => n.endsWith("." + wantExt)) && !/\?\s*$/.test(record.text.trim())) {
      record.text = record.text.trim() + "\n\n**Heads up:** the ." + wantExt + " file didn't get made this time. Say **try again** and I'll build it.";
      await out.send({ type: "text_replace", text: record.text }).catch(() => {});
    }
  } catch (e) {}
  const turnMs = (saved && saved.ms || 0) + (Date.now() - turnStart);
  const final = JSON.stringify(Object.assign({}, record, { text: record.text.trim(), usage, model, modelLabel: target.label, ms: turnMs }));
  await run(env, "UPDATE msgs SET content = ? WHERE id = ?", final, msgId);
  await run(env, "UPDATE convs SET updated = ?, model = ? WHERE id = ?", now(), model, conv.id);
  await out.send({ type: "done", id: msgId, usage, model: target.label, ms: turnMs });
  if (settings.memory !== false && !stoppedByUser) { try { const learned = await autoLearn(env, user, conv.id, userAsk, record.text); if (learned.length) await out.send({ type: "notice", text: "🧠 Remembered: " + learned.map((x) => x.text).join(" · ") }).catch(() => {}); } catch (e) {} }

  if (isNew || conv.title === "New chat") {
    const title = await makeTitle(env, user.id, String(b.text || userAsk || record.text), model);
    if (title) { await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); await out.send({ type: "title", id: conv.id, title }); }
  }
}

// Called by the cron trigger every minute: picks up hand-offs nobody claimed (the phone slept, the app closed,
// or a slice died) and keeps the work going in the background.
export async function resumeDue(env, ctx) {
  let rows;
  try { rows = await all(env, "SELECT conv_id, user_id, data FROM work_state WHERE data LIKE '%\"resume\":{%' ORDER BY updated LIMIT 20"); }
  catch { return 0; }
  let n = 0;
  for (const r of rows) {
    const st = parse(r.data, {});
    if (!st.resume || st.resume.at > Date.now() - (env.AGENT_WF ? 90000 : 0)) continue;
    if ((st.chunks || 0) >= ((MODES[st.mode] || {}).chunks || MAX_CHUNKS) + 2) { st.resume = null; await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), r.conv_id); continue; }
    const msgId = st.resume.msg_id || null;
    st.resume = { at: Date.now() + DEADMAN_MS, msg_id: msgId, owner: "cron" }; // claim it so the next tick doesn't start it twice
    await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), r.conv_id);
    const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", r.user_id);
    if (!user) continue;
    const out = { closed: false, send() { return Promise.resolve(); }, close() {} };
    ctx.waitUntil(runTurn(env, user, { conv_id: r.conv_id, regenerate: true, resume: true, msg_id: msgId, claimed: true }, out).catch((e) => console.log("resume: " + (e && e.message))));
    if (++n >= 1) break; // one slice per tick keeps the cron run inside the CPU budget
  }
  return n;
}

// ---- Auto model rotation ----------------------------------------------------------------------
// "auto" spreads calls across every free provider the user has connected, so no single daily quota runs dry.
// Workers AI's free allowance is shared by the whole Cloudflare account; other providers are per user.
// ---- Training traces ----------------------------------------------------------------------------
export async function startBackground(env, user, convId, msgId, b) {
  if (!env.AGENT_WF || (b && b.background) || !msgId) return;
  try { await env.AGENT_WF.create({ id: "nv-" + convId + "-" + msgId, params: { user_id: user.id, conv_id: convId } }); }
  catch (e0) {
    // That message's job already ran (finished or stopped): start a fresh one. Only one slice runs at a time (resume.owner claims it).
    if (/already|exists|duplicate/i.test(String(e0 && e0.message || e0))) { try { await env.AGENT_WF.create({ id: "nv-" + convId + "-" + msgId + "-" + Date.now().toString(36), params: { user_id: user.id, conv_id: convId } }); } catch (e1) {} }
  }
  try {}
  catch (e) { /* already running for this message */ }
}

// A model that hangs is dropped for this step and the next provider answers instead.
export function withTimeout(p, ms, label) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error("timeout: " + label + " took longer than " + Math.round(ms / 1000) + "s")), ms); })]).finally(() => clearTimeout(t));
}

// The Stop button: ends the background job for this chat right away (the running step finishes, then nothing new starts).
export async function stopWork(env, user, b) {
  const convId = String((b && b.conv_id) || "");
  const conv = await one(env, "SELECT id FROM convs WHERE id = ? AND user_id = ?", convId, user.id);
  if (!conv) return { ok: false, error: "Chat not found" };
  await run(env, "CREATE TABLE IF NOT EXISTS stop_flags (conv_id TEXT PRIMARY KEY, at INTEGER)");
  await run(env, "INSERT OR REPLACE INTO stop_flags (conv_id, at) VALUES (?, ?)", convId, now());
  const st = await loadState(env, user.id, convId).catch(() => null);
  const msgId = st && st.resume && st.resume.msg_id;
  if (st) { st.resume = null; st.scratch = null; for (const t of st.tasks || []) if (t.status === "doing") t.status = "todo"; await saveState(env, user.id, convId, st); }
  for (const p of await all(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' AND json_extract(content, '$.pending') = 1", convId)) {
    const c = parse(p.content, {});
    c.pending = false;
    c.text = String(c.text || "").replace(WORKING, "").replace(/^_Working on it…_\s*/, "").trim();
    c.text = (c.text ? c.text + "\n\n" : "") + "_Stopped. Say **continue** to pick up where I left off._";
    await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(c), p.id);
  }
  if (env.AGENT_WF && msgId) { try { const inst = await env.AGENT_WF.get("nv-" + convId + "-" + msgId); await inst.terminate(); } catch (e) { /* already finished */ } }
  return { ok: true };
}

// Tasks window: every job with a plan, with live status and progress.
export async function tasksList(env, user) {
  const rows = await all(env, "SELECT c.id, c.title, c.updated, w.data FROM convs c LEFT JOIN work_state w ON w.conv_id = c.id WHERE c.user_id = ? AND c.kind = 'task' ORDER BY c.updated DESC LIMIT 100", user.id);
  const stops = new Set((await all(env, "SELECT conv_id FROM stop_flags").catch(() => [])).map((r) => r.conv_id));
  return rows.map((r) => {
    const d = parse(r.data, {});
    const tasks = d.tasks || [];
    const done = tasks.filter((t) => t.status === "done").length;
    const open = tasks.filter((t) => t.status === "todo" || t.status === "doing").length;
    const status = d.resume && d.resume.at > Date.now() - 300000 ? "running" : stops.has(r.id) ? "stopped" : open ? "paused" : "done";
    return { id: r.id, title: r.title, goal: d.goal || "", status, done, total: tasks.length, moves: d.moves || 0, updated: r.updated, next: (d.next || []).slice(0, 3), finished: (d.done || []).length };
  });
}

// ---- Modes: how Novion works (model switching stays automatic in every mode).

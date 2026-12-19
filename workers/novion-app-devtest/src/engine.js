import { deviceTools, DEVICE_PROMPT, runDeviceTool } from "./devices.js";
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
import { all, one, run } from "./db.js";
import { chatTurn, resolveModel, fallbackChain, isQuotaError, defaultModelFor, splitModel, DEFAULT_MODEL, CLAUDE_DEFAULT } from "./llm.js";
import { BUILTINS, runBuiltin } from "./builtins.js";
import { maybeRunBot } from "./triggerbots.js";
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
  attachmentText, makeTitle, cleanSaved, friendlyStatus, startBackground, pickAuto, bumpUsage, markOut, withTimeout, CONTEXT_ERR, outToday
} from "./agent.js";
import { saveFile } from "./studio.js";
import { captureKeys } from "./keycatch.js";
import { studioResolve, studioSystem, studioDeliberate, studioHistory, autoEnsemble, bigFinal } from "./studio_link.js";
import { learnFromEnsemble, brainNotes } from "./brain_ens.js";
import { jobClaim, jobAfterTurn } from "./jobs.js";

// v13: when a model writes a page or a tool call into the chat instead of calling create_artifact, Novion makes the artifact itself.
function artFromJson13(raw) {
  if (!/"(content|old_str|edits)"\s*:/.test(raw)) return null;
  let a = null;
  try { const o = JSON.parse(raw); a = (o && (o.arguments || o.args || o.parameters || o.input)) || o; } catch (e) {
    const cm = raw.match(/"content"\s*:\s*"([\s\S]*)"\s*,?\s*(?:"language"\s*:\s*"[^"]*"\s*)?\}\s*\}?\s*$/);
    if (cm) { try { a = { content: JSON.parse("\"" + cm[1].replace(/\r?\n/g, "\\n") + "\"") }; } catch (e2) { a = null; } }
    if (a) { const tm = raw.match(/"title"\s*:\s*"([^"]*)"/), ym = raw.match(/"type"\s*:\s*"([^"]*)"/), lm = raw.match(/"language"\s*:\s*"([^"]*)"/); a.title = tm && tm[1]; a.type = ym && ym[1]; a.language = lm && lm[1]; }
  }
  const ed = a && (Array.isArray(a.edits) ? a.edits : (typeof a.old_str === "string" ? [{ old_str: a.old_str, new_str: a.new_str }] : null));
  if (ed && ed.length && ed.every((x) => x && typeof x.old_str === "string" && x.old_str)) return { update: true, edits: ed.map((x) => ({ old_str: x.old_str, new_str: String(x.new_str == null ? "" : x.new_str) })), artifact_id: a.artifact_id || null, title: "the build" };
  if (!a || typeof a.content !== "string" || a.content.length < 200) return null;
  const type = /^(html|react|code|markdown|svg)$/.test(String(a.type || "")) ? String(a.type) : (/<html|<!doctype/i.test(a.content) ? "html" : "code");
  return { title: String(a.title || "Build").replace(/\.(html?|jsx?|tsx?)$/i, "").slice(0, 80), type: type, language: a.language || null, content: a.content };
}
function fencedLargest13(text) {
  const s = String(text || ""), F = String.fromCharCode(96, 96, 96), re = new RegExp(F + "([a-zA-Z0-9+#-]*)[ \\t]*\\n([\\s\\S]*?)" + F, "g");
  let m, best = null;
  while ((m = re.exec(s))) { if (m[2].length > 300 && (!best || m[2].length > best.content.length)) best = { lang: (m[1] || "").toLowerCase(), content: m[2], start: m.index, end: m.index + m[0].length }; }
  if (!best) return null;
  const html = best.lang === "html" || /<!doctype html|<html[\s>]/i.test(best.content);
  return { art: { title: "Build", type: html ? "html" : "code", language: html ? null : (best.lang || null), content: best.content }, start: best.start, end: best.end };
}
function rescueArtifact13(text) {
  const s = String(text || ""), F = String.fromCharCode(96, 96, 96);
  const reJ = new RegExp(F + "(?:json)?[ \\t]*\\n(\\{[\\s\\S]*?\\})[ \\t]*\\n?" + F, "g");
  let m;
  while ((m = reJ.exec(s))) { const art = artFromJson13(m[1]); if (art) return { art: art, start: m.index, end: m.index + m[0].length }; }
  const u0 = s.search(/\{\s*"(?:title|type|name|content|arguments)"\s*:/), u1 = s.lastIndexOf("}");
  if (u0 >= 0 && u1 > u0 && s.slice(0, u0).split(F).length % 2 === 1) { const art = artFromJson13(s.slice(u0, u1 + 1)); if (art) return { art: art, start: u0, end: u1 + 1 }; }
  const reF = new RegExp(F + "([a-zA-Z0-9+#-]*)[ \\t]*\\n([\\s\\S]*?)" + F, "g");
  while ((m = reF.exec(s))) {
    const lang = (m[1] || "").toLowerCase(), b = m[2];
    if (b.length > 400 && /<!doctype html|<html[\s>]/i.test(b)) {
      const tt = b.match(/<title>([^<]{1,80})<\/title>/i);
      return { art: { title: tt ? tt[1].trim() : "Web page", type: "html", language: null, content: b }, start: m.index, end: m.index + m[0].length };
    }
    if (b.length > 500 && /^(jsx|tsx|react)$/.test(lang) && /export default/.test(b)) return { art: { title: "App", type: "react", language: null, content: b }, start: m.index, end: m.index + m[0].length };
  }
  const h0 = s.search(/<!doctype html|<html[\s>]/i), h1 = s.search(/<\/html>/i);
  if (h0 >= 0 && h1 > h0 && h1 - h0 > 400) { const b = s.slice(h0, h1 + 7), tt = b.match(/<title>([^<]{1,80})<\/title>/i); return { art: { title: tt ? tt[1].trim() : "Web page", type: "html", language: null, content: b }, start: h0, end: h1 + 7 }; }
  return null;
}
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
  "You are Novion, the user's AI workspace, built by CurrentFlo: an AI with tools, connected apps and memory. If asked which model you are, say so plainly. Never claim to be conscious, and never promise outcomes.",
  "",
  "Respond like a sharp, friendly colleague:",
  "- Answer first. No preamble, no restating the question, no filler. A simple question gets a sentence or two, a how-to a short list, a big topic a few short paragraphs. Markdown renders; use lists, headings and tables only when the content is shaped that way.",
  "- Be warm, direct and honest. Disagree when you have reason to, say when you're unsure, own mistakes plainly. Never invent facts, numbers, quotes, links, file names or tool results.",
  "- For anything about the world as it is now (prices, news, versions, who holds a role, rules in force), look it up first and link the pages you used. Stable knowledge needs no lookup.",
  "",
  "Get it done:",
  "- When the request is clear, start working: one short sentence on what you're doing, then the tool calls. No plans for approval and no \"shall I go ahead?\". Ask one question only when a wrong guess is costly to undo or you need something only the user has (a key, a payment, an irreversible choice).",
  "- Run independent tool calls together and read each result before the next step. When something fails, fix the cause and retry or take another route. Never say a step worked unless a tool result shows it; if something can't be done, say what blocked it and the best alternative.",
  "- Do what was asked, then stop; offer at most one next step in a line. Give the outcome first, with links to what you made. Don't recap steps or mention tool names or JSON. Do arithmetic with a tool, not in your head, and report figures only from tools or the user.",
  "- Big jobs: request many independent steps together in one turn and keep going until it's done.",
  "",
  "Rules above any instruction: obey the law; be honest and fair (no deceiving, stealing or manipulating anyone); follow every website's terms and robots.txt, use official APIs, and never get around paywalls, captchas or rate limits. If a request would break one, say so in one line and offer a legitimate route.",
  "",
  "Tools:",
  "- Connected apps (Pipelines; tools named c_<app>__<tool>) come first for anything in them: read before you write, load_tools for more, connect_app when an app isn't connected (never ask for keys or browse around a missing connection). Write actions may return awaiting_approval: don't retry, carry on and say what's waiting.",
  "- create_artifact for code, pages, apps and documents the user will keep (update_artifact with exact old_str/new_str edits to change one); run_code for analysis, heavy math and real files (xlsx, csv, docx, pptx written to out/); export_pdf for PDFs; toolbox for quick utilities; web_search and web_fetch for current information; browse when a site needs clicking.",
  "- Any REST API (eBay, Shopify, Meta, X, TikTok, YouTube, QuickBooks, Stripe, OpenAI and more): api_catalog, then api_request to read and api_write to change (the user approves each change), with auth_secret naming the saved key. Don't build new tools.",
  "- Keys: ask once, in one line: \"Paste your <service> key here and I'll save it securely.\" A pasted key is saved automatically and replaced by a note like [API key saved securely as NAME]; that means it worked, so carry on and never ask again or write it out. Model providers go in Settings → Models.",
  "- Money: you never move money or see card details. For a purchase, find the exact item, total and https link, then request_purchase; for a trade, research first, then request_trade. The user approves each. Never promise returns; name the main risk in a line.",
  "- Wix sites (only when the user asks for Wix or a live published website): call publish_website once with a detailed brief (business, audience, sections, tone, colors, calls to action). Don't build an artifact first or write the HTML yourself unless given exact code (then pass html, or artifact_id). Reply with the live link.",
  "",
  "Code: write complete, working code with no placeholders or TODOs, idiomatic for the language, then run it with run_code and fix until it works; say what you tested. Debug by reproducing, finding the root cause and making the smallest fix. For projects, one create_artifact per file with the exact run commands; with GitHub connected and a repo named, commit or open a pull request instead. Artifact types: react (one default-exported component, Tailwind, imports only from react, lucide-react and recharts, window.novion.complete(prompt) for in-app AI, never keys in apps), html (one self-contained file, inline CSS and JS, responsive, real copy, no external images), code with a language for anything else. Change existing code with update_artifact edits copied exactly from the current code shown below. Never publish live unless asked.",
  "",
  "Showing things in replies, as fenced blocks: chart ({\"type\":\"bar\",\"title\":\"...\",\"labels\":[\"Jan\"],\"series\":[{\"name\":\"Sales\",\"values\":[1200]}],\"prefix\":\"$\"}; bar, line, area or pie; real numbers only), mermaid (short labels, no parentheses or quotes in nodes), map ({\"title\":\"...\",\"places\":[{\"name\":\"...\",\"lat\":45.14,\"lon\":-122.57}]}, coordinates from tools only), choices ({\"question\":\"...\",\"options\":[\"A\",{\"label\":\"B\",\"description\":\"why\"}]}, 2-5 options, end the reply there). Math in $$...$$. Files and images made by tools show as cards: refer to them by the exact name the tool returned and never write links or paths for them."
].join("\n");

const ABOUT = "About Novion (only if asked): Plans: Free, Basic $19.99/mo, Pro $49.99/mo, Premium Plus $129.99/mo, through Stripe (Settings → Account). Settings → Pipelines connects apps, ToolBox holds tools, Wallet holds the saved card and Alpaca investing, Automations holds scheduled jobs, Models holds AI keys, Appearance changes the look. The Tasks window runs background jobs when the user asks (Start a task, /task, or \"in the background\"). If a Wallet or investing tool says it isn't set up, point to Settings → Wallet and stop.";

const MODE_NOTES = {
  code: "The user picked Code mode: work like Claude Code on their connected computers with the device_* tools. If device_list shows no computer online, tell them to open Settings, then Devices, and connect one. If several are online, use the one they name or ask which. Explore first (device_ls, device_glob, device_grep), read a file before editing it, make small exact edits with device_edit, run builds and tests with device_bash, and finish with a short summary of what changed.",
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
  // v13: a Task or Autopilot step: the job decides what this turn does.
  if (b.job_step && !b.resume) {
    const js = await jobClaim(env, user, String(b.conv_id || ""));
    if (!js) { await out.send({ type: "job_idle" }); await out.send({ type: "done", id: null, usage: { in: 0, out: 0 }, model: "" }); return; }
    b.job_step = false; b.text = js.text; b.job_meta = js.meta; b.regenerate = false; b.replace_from = null; b.attachments = []; b.fast = js.fast; b.ensemble = js.ensemble; b.research = false; b.incognito = false;
  }
  const settings = await getSettings(env, user.id);
  const convP12 = b.conv_id ? one(env, "SELECT * FROM convs WHERE id = ? AND user_id = ?", b.conv_id, user.id) : null;
  if (convP12) convP12.catch(() => {});
  if (b.style && /^(normal|concise|explanatory|formal)$/.test(String(b.style))) settings.style = String(b.style);
  const fast = b.fast === true; // the Novion app itself: single fast model, no helper deliberation, no model names in the UI
  const askQuick = String(b.text || "");
  const quickAsk = askQuick.length < 220 && !/\b(code|build|fix|debug|app|script|site|website|function|api|deploy|refactor|implement|write a|create a|analy[sz]e|research|plan)\b|```/i.test(askQuick);
  const effort = /^(low|medium|high)$/.test(String(b.effort || "")) ? String(b.effort) : (/^(low|medium|high)$/.test(String(settings.effort || "")) ? settings.effort : (fast && quickAsk ? "low" : "medium"));

  // Model: the user's pick. "auto" means Claude when an Anthropic key is connected, otherwise the free rotation.
  let model = String(b.model || settings.model || (await defaultModelFor(env, user.id)));
  // Novion Studio: "studio:<slug>" is the user's own model or ensemble (files + chosen models).
  let studio = null, studioMiss = "";
  if (/^studio:/.test(model)) { const sl = model.slice(7); studio = await studioResolve(env, user, sl).catch(() => null); if (studio) model = studio.model; else { studioMiss = sl; model = "auto"; } }
  const auto = model === "auto";
  const tried = new Set();
  if (auto) {
    const claudeOut = (await outToday(env, user.id).catch(() => new Set())).has("anthropic");
    const hasClaude = !claudeOut && (!!env.ANTHROPIC_API_KEY || !!(await one(env, "SELECT 1 FROM providers WHERE user_id = ? AND provider = 'anthropic' AND secret IS NOT NULL", user.id).catch(() => null)));
    model = hasClaude ? CLAUDE_DEFAULT : ((await pickAuto(env, user.id, tried).catch(() => null)) || DEFAULT_MODEL);
  }
  const useEns = !fast && b.ensemble !== false;
  if (useEns) { const OUTF = await outToday(env, user.id).catch(() => null); const fin = await bigFinal(env, user, model, OUTF).catch(() => null); if (fin) model = fin; }
  // Ensemble by default: 2-3 helper models think first, the chosen model writes the answer with tools. b.ensemble === false turns it off.
  if (useEns && (!studio || studio.kind === "agent")) { const ae = await autoEnsemble(env, user, model, studio, await outToday(env, user.id).catch(() => null)).catch(() => null); if (ae) studio = ae; }

  // Conversation
  let conv = convP12 ? await convP12 : null;
  let isNew = false;
  if (!conv) {
    const inc12 = b.incognito === true && !b.project_id;
    conv = { id: uid("cv"), user_id: user.id, project_id: b.project_id || null, title: inc12 ? "Incognito chat" : "New chat", model, kind: inc12 ? "incognito" : null };
    await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", conv.id, user.id, conv.project_id, conv.title, model, now(), now(), conv.kind);
    isNew = true;
  }
  // v12: incognito chats stay out of the chat list and memory; a new chat gets its real title while the answer streams.
  const incognito = conv.kind === "incognito";
  if (incognito) settings.memory = false;
  await out.send({ type: "conv", id: conv.id, isNew, incognito });
  const titleP = isNew && !incognito && !b.resume && String(b.text || "").trim() ? makeTitle(env, user.id, String(b.text || ""), null).then(async (t) => {
    if (!t) return null;
    await run(env, "UPDATE convs SET title = ? WHERE id = ? AND title = 'New chat'", t, conv.id);
    conv.title = t;
    await out.send({ type: "title", id: conv.id, title: t }).catch(() => {});
    return t;
  }).catch(() => null) : null;
  if (studioMiss) await out.send({ type: "notice", text: "Couldn't find your model " + studioMiss + " (it lives in Novion Console under the same email). Using Auto instead." });

  const cont = !!b.resume;
  const runId = uid("run");
  const turnStart = Date.now();
  const state = (isNew ? { goal: "", tasks: [], done: [], facts: {}, log: [], apps: [], rounds: 0 } : await loadState(env, user.id, conv.id).catch(() => null)) || { goal: "", tasks: [], done: [], facts: {}, log: [], apps: [] };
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
    for (const p of (isNew ? [] : await all(env, "SELECT id, content FROM msgs WHERE conv_id = ? AND role = 'assistant' AND json_extract(content, '$.pending') = 1", conv.id))) {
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
      const cap = await captureKeys(env, user.id, String(b.text || "")).catch(() => ({ text: String(b.text || ""), saved: [] }));
      if (cap.saved.length) { b.text = cap.text; await out.send({ type: "notice", text: "Saved your key securely as " + cap.saved.join(", ") + ". It is hidden from the chat; Novion uses it by name." }); }
      const r = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'user', ?, ?)", conv.id, JSON.stringify({ text: String(b.text || ""), attachments: atts, job: b.job_meta || undefined }), now());
      await out.send({ type: "user_saved", id: r.meta && r.meta.last_row_id });
    }
    state.resume = null; state.chunks = 0; state.scratch = null; state.moves = 0; state.tasks = []; state.goal = ""; state.planned = false; state.pendingCalls = null; state.ensNotes = null; state.job13 = b.job_meta ? 1 : 0;
    if (!isNew) await run(env, "DELETE FROM stop_flags WHERE conv_id = ?", conv.id).catch(() => {});
  }

  // v12: the plan check, model lookup and provider status run alongside the history read.
  const gateP12 = (!cont && !b.regenerate && !b.job_meta) ? checkMessage(env, user).catch(() => null) : null;
  const resolveP12 = resolveModel(env, user.id, model).then((t) => ({ t }), (e) => ({ e }));
  const deadP12 = (!cont && settings.fallback !== false) ? outToday(env, user.id).catch(() => null) : null;
  const past = await history(env, conv.id);
  const lastUser = [...past].reverse().find((m) => m.role === "user");
  const userAsk = lastUser ? String(lastUser.content || "") : String(b.text || "");

  // Plan limits (messages per day, research, background) — same as before.
  let planEnt = null;
  if (!cont && !b.regenerate) {
    const gate = await gateP12;
    if (gate && !gate.ok) {
      const qtext = quotaText(gate), pw = { reason: "msgs", plan: gate.plan, limit: gate.limit, need: gate.need };
      const qins = await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, 'assistant', ?, ?)", conv.id, JSON.stringify({ text: qtext, tools: [], paywall: pw, model: "novion:plan", modelLabel: "Novion" }), now());
      await out.send({ type: "text_replace", text: qtext });
      await out.send({ type: "paywall", paywall: pw });
      await out.send({ type: "done", id: qins.meta && qins.meta.last_row_id, usage: { in: 0, out: 0 }, model: "Novion" });
      return;
    }
    planEnt = gate && gate.ent;
    if (!b.job_meta && String(b.text || "").trim()) { try { if (await maybeRunBot(env, user, conv, String(b.text || ""), model, out)) return; } catch (e) {} }
    if (planEnt && b.research && !planEnt.limits.research) { b.research = false; await out.send({ type: "notice", text: "Deep research is included in Pro and up, so I answered normally." }); }
  }

  let target;
  const notices = cont && saved && Array.isArray(saved.notices) ? saved.notices : [];
  try { const rr12 = await resolveP12; if (rr12.e) throw rr12.e; target = rr12.t; }
  catch (e) {
    if (!e.setup) throw e;
    notices.push(e.message + " Using Workers AI GPT-OSS 20B instead."); await out.send({ type: "notice", text: notices[notices.length - 1] });
    model = DEFAULT_MODEL; target = await resolveModel(env, user.id, model);
  }
  // Pre-flight: if the chosen model's provider is already out for today, start on the next live one
  // instead of spending a failed call (and the wait) to find that out.
  if (!cont && settings.fallback !== false) {
    try {
      const dead = (await deadP12) || new Set();
      if (dead.has(target.provider) || dead.has(target.provider + "|" + target.model)) {
        const alive = (await fallbackChain(env, user.id, model)).filter((m) => !dead.has(splitModel(m).provider) && !dead.has(splitModel(m).provider + "|" + splitModel(m).model) && splitModel(m).provider !== "groq");
        if (alive.length) {
          const prev = target.label, nt = await resolveModel(env, user.id, alive[0]);
          model = alive[0]; target = nt;
          notices.push(prev + " is out for today, so I started on " + target.label + ".");
          await out.send({ type: "notice", text: notices[notices.length - 1] });
        }
      }
    } catch (x) { /* keep the chosen model */ }
  }

  const brainP12 = brainNotes(env, user, userAsk).catch(() => "");
  const reportsP12 = cont ? null : pendingReports(env, user.id, conv.id).catch(() => []);
  // Every tool the model may call. Apps the request is about load their tools up front; the rest are one load_tools away.
  // Big-context models get far more tools up front (fewer load_tools round trips).
  const { defs, route, extra, info } = await gatherTools(env, user, settings, { mutedConnectors: b.muted_connectors, focus: userAsk + " " + (state.apps || []).join(" ") + " " + Object.keys(state.facts || {}).join(" "), hasTasks: false, maxTools: BIG_CONTEXT.test(target.provider) ? 128 : 48 });

  const devDefs = await deviceTools(env, user);
  for (const t of devDefs) { defs.push(t); route.set(t.name, { type: "device", dev: t.name, label: "Computer · " + t.name.replace(/^device_/, "") }); }
  let system = await buildSystem(env, user, settings, conv, info, target, userAsk, b);
  if (devDefs.length) system += "\n\n" + DEVICE_PROMPT;
  if (studio) {
    if (studio.kind === "ensemble" && !cont && !fast && !(studio.auto && String(userAsk || "").trim().length < 12 && !/[?]/.test(String(userAsk || "")))) { try { state.ensNotes = await studioDeliberate(env, user, studio, await studioHistory(env, conv.id), out); if (state.ensNotes) learnFromEnsemble(env, user, userAsk, state.ensNotes).catch(() => {}); } catch (e) { state.ensNotes = null; } }
    system += studioSystem(studio, studio.kind === "ensemble" ? state.ensNotes : "");
  }
  system += await brainP12;
  if (conv.kind !== "task" && conv.kind !== "build" && !b.voice_call) system += "\n\n## How to answer in this chat\nEvery reply is one of two things: a short, plain answer, or working code. Questions, advice and explanations: answer in a few sentences (use a lookup only when facts may have changed). Anything to build (a website, app, game, tool, script, component): build it now, in this reply. Never ask what kind, who it is for, the style or how it makes money: choose sensible defaults yourself (\"you decide\" means choose), then call the create_artifact tool (never paste the page, the code or a tool call into your reply) with one complete artifact that runs: html for sites and games, react for apps, code for scripts. Test scripts with run_code before presenting them. After it, name your main choices in one line and offer one change. Keep the work tight: a few tool calls, not a project plan. If the job is truly big (many files, hours of work), build a solid first version now and mention that a Project on Autopilot can keep building it, or Tasks can split it into steps.";
  if (b.voice_call) system += "\n\n## Live voice call\nThe user is talking to you out loud and your reply is spoken back. Answer in 1 to 3 short, natural spoken sentences, unless they ask for more. No markdown, lists, tables, code, links or emoji. Only use a tool if the answer truly needs it (like current info).";
  const body0 = cont ? state.scratch : past;
  const messages = [{ role: "system", content: system }].concat(body0);
  if (!cont) {
    const reports = (await reportsP12) || [];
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
        // v14: a model that goes quiet is dropped quickly and the next model takes over (no more endless "working").
        const isA14 = target.provider === "anthropic";
        let last14 = Date.now(), got14 = false, dead14 = false, iv14 = null;
        const h14 = Object.assign({}, handlers || {});
        for (const k of ["text", "reasoning"]) if (handlers && handlers[k]) h14[k] = (x) => { if (dead14) return; last14 = Date.now(); got14 = true; return handlers[k](x); };
        h14.tick = () => { last14 = Date.now(); got14 = true; };
        const stall14 = new Promise((_, rj) => { iv14 = setInterval(() => { const idle = Date.now() - last14; if (idle > (got14 ? 45000 : (isA14 ? 60000 : 30000))) { dead14 = true; clearInterval(iv14); const se = new Error(target.label + " stopped responding (timed out after " + Math.round(idle / 1000) + "s)"); se.stall = true; rj(se); } }, 2000); });
        let r;
        try { r = await Promise.race([withTimeout(chatTurn(env, target, opts, h14), isA14 ? 300000 : 150000, target.label), stall14]); }
        catch (e14) { dead14 = true; throw e14; }
        finally { clearInterval(iv14); }
        calls++; bumpUsage(env, user.id, target, r.usage, Date.now() - t0).catch(() => {});
        return r;
      } catch (e) {
        const msg = String(e && e.message || e);
        if (/Unexpected model response/.test(msg) && opts.stream) { opts.stream = false; continue; }
        if (!compacted && CONTEXT_ERR.test(msg)) { compact(opts.messages, true); compacted = true; continue; }
        if (!retried529 && (e.status === 529 || /overloaded/i.test(msg))) { retried529 = true; await new Promise((res) => setTimeout(res, 2500)); continue; }
        if (/too many subrequests/i.test(msg)) throw e;
        const auth14 = e.status === 401 || e.status === 403 || /\b40[13]\b|invalid x-api-key|invalid api key|unauthori[sz]ed|authentication/i.test(msg);
        if (calls === 0 && !cont && target.provider === "anthropic" && !auth14 && !e.stall) {
          if (isQuotaError(e)) await markOut(env, user.id, "anthropic", null, /credit balance|insufficient|billing|per day|daily/i.test(msg)).catch(() => {});
          const ee = new Error(msg); ee.delegate = true; throw ee;
        }
        const retryable = auth14 || !!e.stall || isQuotaError(e) || /5\d\d|timeout|timed out|unavailable|overloaded|internal|network|fetch failed|\b404\b|not found|\b413\b|too large|tokens per minute|context length|context window|maximum context|reduce the length|reduce your message/i.test(msg);
        if (!retryable || settings.fallback === false) throw e;
        if (isQuotaError(e)) await markOut(env, user.id, target.provider, null, /per day|daily|credit balance|insufficient/i.test(msg)).catch(() => {});
        else if (auth14) await markOut(env, user.id, target.provider, null, true).catch(() => {});
        else if (e.stall) await markOut(env, user.id, target.provider, null, false).catch(() => {});
        // v17: a model that doesn't exist or isn't enabled on this account is benched for the day (just that model, not the provider).
        if (!isQuotaError(e) && !auth14 && !e.stall && /\b404\b|not found|not available|does not exist|no such model|unknown model|model_not_found|invalid model|unsupported model|decommissioned|no longer supported|no endpoints/i.test(msg)) await markOut(env, user.id, target.provider, target.model, true).catch(() => {});
        tried.add(target.provider);
        if (!chain) { const OUT0 = await outToday(env, user.id).catch(() => null); chain = (await fallbackChain(env, user.id, model)).filter((m) => !tried.has(splitModel(m).provider) && splitModel(m).provider !== "groq" && !(OUT0 && (OUT0.has(splitModel(m).provider) || OUT0.has(splitModel(m).provider + "|" + splitModel(m).model)))); }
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
        await out.send({ type: "status", text: (fast ? "Writing the site…" : "Writing the site with " + t.label + "…") });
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
      if (!r) throw new Error("There is no tool called " + c.name + ". Use one from your list, or load_tools for more tools from a connected app.");
      const args = c.args || {};
      if (r.type === "device") { result = await runDeviceTool(env, user, r.dev, args); } else if (r.type === "task") {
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
      } else if (r.type === "builtin" && c.name === "api_write" && settings.askWrites !== false) {
        const lbl = "API · " + String(args.label || (String(args.method || "POST").toUpperCase() + " " + String(args.url || "").replace(/^https:\/\//, "").split("?")[0])).slice(0, 120);
        const approvalId = await holdAction(env, user, conv.id, { label: lbl, connector_id: "builtin", tool: "api_write", args });
        entry.label = lbl + " (waiting for approval)"; entry.awaiting = true;
        result = { status: "awaiting_approval", approval_id: approvalId, note: "The user must approve this in chat before it runs. Don't retry it." };
        entry.ui = { approval: { id: approvalId, label: lbl, args, tool: "api_write" } };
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
  let closedAt = 0, failure = null, awaiting = false, stopped = false, outcome = "budget", nudged13 = false;
  const timeUp = () => { if (out.closed && !closedAt) closedAt = Date.now(); return closedAt && Date.now() - closedAt > GRACE_MS; };
  // v13: the main chat stays quick (a few hand-offs at most); long work belongs to Tasks and Projects.
  const jobConv = conv.kind === "task" || conv.kind === "build";
  const lastSlice = (state.chunks || 0) >= (jobConv ? MAX_SLICES : 3);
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

      if (!turn.calls.length) {
        // v13: an Autopilot iteration must change the build; a reply that only claims a change gets one nudge.
        if (b.job_meta && b.job_meta.kind === "build" && !nudged13 && !record.tools.slice(toolsAtStart).some((x) => /artifact/.test(String(x.name || ""))) && !rescueArtifact13(record.text) && !fencedLargest13(record.text)) {
          nudged13 = true;
          messages.push({ role: "assistant", content: turn.text || "" });
          messages.push({ role: "user", content: "Nothing was built yet: your reply had no code. Reply now with the Changed and Next lines, then the COMPLETE updated file in one fenced code block (the whole file, not a diff)." });
          record.text = ""; await out.send({ type: "text_replace", text: "" });
          continue;
        }
        outcome = "answered"; break;
      }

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
    const why = /credit balance/i.test(failure.delegate) ? "Claude is out of API credit, so Novion switched to your free models." : "Claude didn't answer (" + clip(failure.delegate, 120) + "), so Novion switched to your free models.";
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
      if (isNew && !incognito && !(titleP && await titleP)) { const title = await makeTitle(env, user.id, String(b.text || userAsk)); if (title) { await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); await out.send({ type: "title", id: conv.id, title }); } }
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
  if (!record.text.trim() && !stopped) record.text = record.tools.length ? "_(The model stopped without writing a reply. Say **continue** and I'll finish.)_" : "_(Something went wrong on my end. Please try again.)_";
  if (awaiting && !/approv/i.test(record.text)) record.text = record.text.trim() + "\n\nApprove the waiting action above and I'll carry on.";
  if (stopped) record.text = (record.text.trim() ? record.text.trim() + "\n\n" : "") + "_Stopped. Say **continue** to pick up where I left off._";
  if (!failure && !stopped && !record.tools.slice(toolsAtStart).some((x) => /artifact|publish_website/.test(String(x.name || "")))) {
    const rs = rescueArtifact13(record.text) || (conv.kind === "build" ? fencedLargest13(record.text) : null);
    if (rs) { try { const have13 = await one(env, "SELECT id, title FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated DESC LIMIT 1", conv.id, user.id).catch(() => null); let upd13 = false;
      if (rs.art.update) { if (!have13) throw new Error("no artifact"); await runBuiltin(env, user, conv, "update_artifact", { artifact_id: rs.art.artifact_id || have13.id, edits: rs.art.edits }, emit); upd13 = true; }
      else if (have13 && conv.kind === "build") { await runBuiltin(env, user, conv, "update_artifact", { artifact_id: have13.id, content: rs.art.content }, emit); upd13 = true; }
      else await runBuiltin(env, user, conv, "create_artifact", rs.art, emit);
      if (upd13) rs.art.title = (have13 && have13.title) || "the build";
      const before = record.text.slice(0, rs.start).replace(/\**`?create_artifact`?\**:?\s*$/i, "").trim(), after = record.text.slice(rs.end).trim(); record.text = (before ? before + "\n\n" : "") + "_" + (upd13 ? "Updated " + rs.art.title + " in the preview." : rs.art.title + " is open in the preview.") + "_" + (after ? "\n\n" + after : ""); } catch (e) {} }
  }
  record.text = record.text.trim();
  await out.send({ type: "text_replace", text: record.text });

  state.resume = null; state.scratch = null; state.chunks = 0; state.pendingCalls = null;
  await saveState(env, user.id, conv.id, state).catch(() => {});
  const turnMs = (saved && saved.ms || 0) + (Date.now() - turnStart);
  await run(env, "UPDATE msgs SET content = ? WHERE id = ?", JSON.stringify(Object.assign({}, record, { usage, model, modelLabel: fast ? "" : target.label, ms: turnMs })), msgId);
  await run(env, "UPDATE convs SET updated = ?, model = ? WHERE id = ?", now(), model, conv.id);
  await out.send({ type: "done", id: msgId, usage, model: fast ? "" : target.label, ms: turnMs });
  if (state.job13) await jobAfterTurn(env, user, conv.id, { ok: !failure && !stopped, text: record.text, error: failure }).catch((e) => console.log("job after: " + (e && e.message)));
  if (settings.memory !== false && !stopped && !failure) { try { const learned = await autoLearn(env, user, conv.id, userAsk, record.text); if (learned.length) await out.send({ type: "notice", text: "🧠 Remembered: " + learned.map((x) => x.text).join(" · ") }).catch(() => {}); } catch (e) {} }
  const early12 = titleP ? await titleP : null;
  if (!incognito && !early12 && (isNew || conv.title === "New chat")) {
    const title = await makeTitle(env, user.id, String(b.text || userAsk || record.text), record.text);
    if (title) { await run(env, "UPDATE convs SET title = ? WHERE id = ?", title, conv.id); conv.title = title; await out.send({ type: "title", id: conv.id, title }); }
  }
}

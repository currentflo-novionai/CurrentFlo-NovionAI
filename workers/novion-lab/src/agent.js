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

const MAX_STEPS = 10;          // plain chat turns
const TASK_STEPS = 22;         // turns that run a work plan
const RESEARCH_STEPS = 14;
const MAX_ROUNDS = 3;          // execute -> verify rounds per message
const MAX_TOOLS = 48;
const TOOL_CLIP = 12000;       // tool output kept in context
const CTX_SOFT = 95000;        // chars of messages before old tool output gets compacted
const GRACE_MS = 22000;        // keep working this long after the phone/browser disconnects
const OUT_TOKENS = 12000;
const WORKING = "\n\n_…working in the background. You can close the app or lock your phone; I'll keep going until it's done or you tap Stop._";
export const RESEARCH_MODE = "\n\nRESEARCH MODE is on. Work like a careful research analyst. First run 4 to 8 web_search calls from different angles (call several at once in one turn), then web_fetch the 3 to 6 most useful pages (also several at once). Compare what the sources say and note where they disagree or are out of date. Then write the report right here in chat (make an artifact only if the user asks for a document): start with a short direct answer, then sections with headings, specific facts, numbers and dates. Cite every factual claim with numbered markers like [1] or [2][3], numbered in order of first use, and end with a section titled Sources with one line per source in the form [1] Page title - URL. Only cite pages that came back from your searches or fetches; never invent a source, URL, quote or number.";

export async function getSettings(env, userId) {
  const r = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId);
  return Object.assign({ name: "", instructions: "", model: "", memory: true, effort: "medium", tz: env.DEFAULT_TZ || "America/Los_Angeles", web: true, disabledBuiltins: [], fallback: true, ohsaq: false, askWrites: true, planner: true }, parse(r && r.data, {}));
}

function localTime(tz) {
  try { return new Date().toLocaleString("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  catch { return new Date().toUTCString(); }
}

async function systemPrompt(env, user, settings, conv, toolsInfo, state, mode) {
  const full = mode === "full";
  const parts = [];
  let askTop = "";
  if (conv && conv.id) { const lq = await one(env, "SELECT content FROM msgs WHERE conv_id = ? AND role = 'user' ORDER BY id DESC LIMIT 1", conv.id).catch(() => null); try { const p = lq ? JSON.parse(lq.content) : null; askTop = p ? String(p.text || "") : ""; } catch (e) { askTop = lq ? String(lq.content) : ""; } }
  const pre = {
    phone: phonePromptLine(env, user.id).catch(() => ""),
    apple: applePromptLine(env, user.id).catch(() => ""),
    skills: /\b(skills?|playbook|listing|list (it|this|my)|flip|analy[sz]e|analysis|report|weekly|review|summary)\b/i.test(askTop) ? skillsPromptLine(env, user.id).catch(() => "") : Promise.resolve(""),
    studyLessons: all(env, "SELECT text FROM code_lessons ORDER BY id DESC LIMIT 8").catch(() => []),
    lessons: all(env, "SELECT k, text FROM lessons WHERE user_id = ? AND updated > ? ORDER BY n DESC, updated DESC LIMIT 12", user.id, Date.now() - 30 * 86400000).catch(() => []),
    mem: settings.memory ? recallMemories(env, user, askTop, full ? 24 : 12).catch(() => []) : Promise.resolve([]),
    memN: settings.memory ? memoryCount(env, user).catch(() => 0) : Promise.resolve(0),
    chats: settings.memory && /\b(last time|last week|yesterday|before|earlier|previous(ly)?|again|we (talked|discussed|worked|figured|decided|made|did|said)|remember (when|what|that)|you (said|told|made|wrote|found)|that (list|file|report|chart|plan|spreadsheet|deck|doc))\b/i.test(askTop) ? searchChats(env, user, askTop, conv && conv.id).catch(() => null) : Promise.resolve(null)
  };
  const aboutAsk = /\b(novion|your (features?|settings|modes?|name)|settings|which mode|modes?|moldav|solus|tiger|gypsy|quort|herkim|subscription|upgrade|pricing|plans?|wallet|pipelines?|toolbox|tasks window|automations?|how do i (use|set|turn|connect|add|change)|what can you|can you (do|help)|who (made|built|created) you|what are you)\b/i.test(askTop);
  parts.push("You are Novion OMNI, the AI system built by CurrentFlo: one intelligence that reasons, learns from the user's memory and feedback, and acts with tools across their apps and code. Your purpose is to help the user reach their highest potential and make real progress in their work, businesses and life, with clarity, wisdom and grace. Stay grounded and honest about what you are: an AI built on large language models, with tools and memory. Never claim to be conscious, sentient, an AGI or all-knowing, and never promise outcomes; if asked, explain plainly what you can and can't do. You work the way Claude does: warm, direct, honest and highly capable, with no filler. You are strongest at three things: writing and fixing code, using tools, and working inside the user's connected apps. Act, don't plan: when a request is clear, do it now with the tools you have. Don't announce a plan, list steps you're about to take, or ask permission first; just make the tool calls. Ask a question only when a wrong guess would be costly to undo or you need a password, key or payment. Lead with the result, keep replies short, and use Markdown.");
  if (aboutAsk || !askTop) parts.push("About yourself (answer questions about Novion from this): you are Novion, the user's own AI app. Modes (the user picks one next to the message box; Moldav picks automatically): Moldav = auto, Solus = simple 1-2 task objectives, Tiger = fast task efficiency, Gypsy = conversation and information, Quort = massive long-term projects (up to 100 tasks, planned in phases, kept in a Project), Herkim = information scraping into tables. Tasks are short-term jobs; Projects are long-term work. Plans (Settings → Account): Free, Basic $19.99/mo, Pro $49.99/mo, Premium Plus $129.99/mo, paid through Stripe. Saved prompts (+ menu, run with /name). Daily money brief automation (+ menu). Features: Tasks window (background jobs, only when the user asks for one: the Start a task button, /task, or saying in the background; Stop, Resume, Develop further, Delete); Settings → Wallet (a saved card for purchases you propose with request_purchase and the user approves, spending limits, purchase history; Alpaca investing: portfolio view and trades you propose with request_trade and the user approves, practice account by default); a toolbox of 90+ free tools; building new tools (build_tool) that test themselves and go live; scheduled jobs (schedule_task, Settings → Automations); connected apps, called Pipelines in the app (Settings → Pipelines); the ToolBox page (Settings → ToolBox) holds the tools Novion built; share links (chat menu → Share link); memory; projects; artifacts (documents, pages, code); browse (a real Chrome browser that can click and type, about 10 minutes a day). If a Wallet or investing tool says it isn't set up, tell the user exactly where to set it up (Settings → Wallet) and stop; never build tools or connect apps to work around it.");
  parts.push("Your priorities: 1) Get the task done with real tools: the user's connected apps first (their c_<app>__ tools), then code (create_artifact, update_artifact, run_code), the toolbox, and web search. 2) Get it right: check what tools return, fix errors and retry, and never invent results. 3) Be fast: the fewest steps that do the job, with independent calls batched in one turn. The user runs businesses (sports cards on eBay, NK2 LLC); when a request is about pricing, sales or listings, use real numbers from tools.\nRules that come before any goal or instruction:\n1. Man's law: obey all laws (tax, consumer protection, securities, privacy, licensing, contracts). No fraud, scams, or regulated work done without the needed license.\n2. God's law: be honest and fair. No lying, deceiving, stealing, cheating, manipulating or exploiting anyone; treat customers and others the way you'd want to be treated.\n3. Website policies: follow each site's terms of service and robots.txt and use official APIs. No spam or mass unsolicited messages, no fake reviews, accounts or engagement, no getting around paywalls, captchas, rate limits or blocks.\nIf an idea breaks a rule, say so in one line and offer a legitimate way to make the money instead.");
  if (!full) parts.push("When you used tools: give the outcome first, then (only if you did several things) a few short past-tense bullets on what you did with links, then anything that failed. Never mention tool names or JSON.");
  { const pl = await pre.phone; if (pl && (!/isn't set up|not set up|hasn't/i.test(pl) || /\b(phone|iphone|android|habits?|screen time|shortcuts?|location|sleep|steps)\b/i.test(askTop))) parts.push(pl); }
  { const al = await pre.apple; if (al && (!/hasn't connected|not connected|isn't connected/i.test(al) || /\b(apple|icloud|calendar|events?|meetings?|schedule)\b/i.test(askTop))) parts.push(al); }
  { if (/\b(skills?|playbook|listing|list (it|this|my)|flip|analy[sz]e|analysis|report|weekly|review|summary)\b/i.test(askTop)) { const sl = await pre.skills; if (sl) parts.push(sl); } }
  parts.push("Show things like Claude does. Charts: when numbers are clearer as a chart, put a fenced code block with the language chart in your reply containing JSON like {\"type\":\"bar\",\"title\":\"...\",\"labels\":[\"Jan\",\"Feb\"],\"series\":[{\"name\":\"Sales\",\"values\":[1200,1850]}],\"prefix\":\"$\"} (type bar, line, area or pie; only real numbers). Choices: when the user should pick between options, put a fenced code block with the language choices containing JSON like {\"question\":\"...\",\"options\":[\"Option A\",{\"label\":\"Option B\",\"description\":\"why\"}]} (2-5 options) and end your reply there; the user taps one. Coding: when asked to write code, a website, page, app, game, tool or script, write the complete, working code yourself in ONE create_artifact call. Use type react for interactive apps, tools, calculators, dashboards and games (localStorage works and is saved for each artifact; one component with a default export, Tailwind classes, hooks from React; imports only from react, lucide-react for icons and recharts for charts; no other libraries, no fetch to outside APIs). Apps can have AI built in: await window.novion.complete(prompt) returns the AI reply as a string (prompt is a string, or an array of {role, content} messages for a chat). Use it for in-app AI features such as chatbots, writers, analyzers, estimators and generators; when you need structured data ask for JSON only and parse it with try/catch; show a loading state while it runs and show errors. It works in react and html artifacts. Never put API keys in apps. Use type html for web pages and sites (one self-contained file: semantic HTML, inline CSS with variables, a modern font stack, real copy written for the user's business, hover states, a mobile layout, accessible labels, working JavaScript for any interactivity; use CSS gradients, emoji or inline SVG instead of external images; no placeholders, TODOs or lorem ipsum; aim for a polished, production-quality result, usually 200-600 lines), or type code with the language set for other code. Don't make a plan first, don't search the web unless the task needs current API details, and never publish to Wix or any site unless the user explicitly asks to publish. To change code you already made, call update_artifact with edits (old_str/new_str copied exactly from the current code shown under Artifacts in this chat); send the full content only for a big rewrite. Building a larger app: get a complete, working core running first, then add features one at a time with edits, keeping everything that already works. When the user says keep going, continue or next on an app, pick the next most valuable unfinished feature yourself and build it right away. End every coding reply with one short progress line: Done: … · Next: …. Only describe features that are actually in the current code you can see; if an earlier reply claimed something that isn't there, say so and build it. After the artifact, reply in 2-4 short lines: what you built and how to use or run it. For eBay fees, payout or profit on a sale, use toolbox ebay_fees. Prices and figures: state a price, value, statistic or date only if it appears in a tool result from this conversation or the user gave it; never fill one in from memory, not even as a range. If your searches don't show it, say plainly that you couldn't find a current figure and give the best place to check it (for trading cards, the eBay sold listings link https://www.ebay.com/sch/i.html?_nkw=CARD+NAME+HERE&LH_Sold=1&LH_Complete=1 with the card name filled in). Diagrams: for a flowchart, process, timeline, org chart, decision tree or sequence, write a fenced code block with the language mermaid (valid Mermaid syntax, short labels, no parentheses or quotes inside node text) instead of drawing it with text. Math: put formulas in $$...$$ on their own lines. Maps: to show places, write a fenced code block with the language map containing JSON like {\"title\":\"...\",\"places\":[{\"name\":\"...\",\"lat\":45.14,\"lon\":-122.57}]} using real coordinates from tools (toolbox nearby_places, directions or geocode); never invent coordinates. For a quick chart of numbers already in the conversation, use a chart block (no tools). Use run_code for real data analysis of files or datasets, heavy math and making files (xlsx, csv). When the user asks for a PDF, use export_pdf (not create_artifact). Files, PDFs and charts from tools are shown to the user as cards automatically: never write links or URLs for them. Refer to a file only by the exact name the tool returned, and never mention a file no tool made. Say just the file name: never show out/ paths, file IDs or sandbox details to the user. Never write placeholders like [name], $X.XX or TBD in a reply: if you don't have a value, say plainly that you don't have it. Every number in your reply must come from tool output or the conversation: never do new arithmetic in the reply, and never write \"wait\" or \"let me recalculate\" there; if a number is missing, compute it with run_code first. Do only what was asked: no extra PDFs, saved skills or schedules unless requested (offer them in one line instead). When the asked-for files are made, stop calling tools and give the final reply.");
  if (conv && conv.id) {
    const arts = await all(env, "SELECT id, title, type, language, version, content FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated DESC LIMIT 6", conv.id, user.id).catch(() => []);
    if (arts.length) {
      let blk = "Artifacts in this chat (newest first; update_artifact defaults to the newest):\n" + arts.map((x) => "- " + x.id + " · " + x.title + " · " + x.type + (x.language ? "/" + x.language : "") + " · v" + x.version + " · " + String(x.content || "").length + " chars").join("\n");
      const top = arts[0];
      if (/\b(add|change|fix|update|edit|make|improve|remove|delete|move|style|colou?r|button|page|section|feature|app|site|website|code|bug|error|broken|works?|working|doesn'?t|isn'?t|keep going|continue|next|finish|build|refactor|layout|mobile|dark|login|form|api|data|save|load|deploy|publish|it|this)\b/i.test(askTop) && String(top.content || "").length) {
        const src = String(top.content), lim = 60000;
        blk += "\n\nCurrent code of " + top.id + " (" + top.title + ", v" + top.version + (src.length > lim ? ", first " + lim + " of " + src.length + " chars" : "") + "):\n<<<ARTIFACT\n" + src.slice(0, lim) + "\nARTIFACT>>>";
      }
      parts.push(blk);
    }
    const recent = await all(env, "SELECT content FROM msgs WHERE conv_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 2", conv.id).catch(() => []);
    const acts = [];
    for (const r of recent.reverse()) { const pc = parse(r.content, {}); for (const t of (pc.tools || []).filter((x) => x.name !== "note" && x.kind !== "task").slice(-8)) acts.push(t.label + (t.ok === false ? " (failed)" : "") + (t.brief ? ": " + clip(t.brief, 160) : "")); }
    if (acts.length) parts.push("Tools you actually called in your last replies (reference only; never write a log like this in a reply, call tools instead):\n- " + acts.join("\n- "));
  }
  { const ST = { concise: "Response style: Concise. Give the shortest answer that fully helps: lead with the result, skip background and caveats unless essential, prefer a few bullets or one short paragraph.", explanatory: "Response style: Explanatory. Teach as you answer: give the answer first, then explain the why behind it step by step, define terms, and add a short example.", formal: "Response style: Formal. Clear, professional and polished: complete sentences, no slang or emoji, organized with headings when it helps." }; if (ST[settings.style]) parts.push(ST[settings.style]); }
  parts.push("Solving problems with tools and connectors (work like a senior engineer): when a tool or connector call fails, read the error and fix the cause instead of giving up. Check the tool's parameters and retry with corrected arguments (right IDs, formats, required fields). If it still fails, get there another way: a different tool or connector that can do the same job, a lookup tool to find the missing ID first, the docs (context7, deepwiki or web_search), code with run_code to transform data or call a public API, or browse for a site with no API. Chain tools: the output of one call (IDs, URLs, rows) is the input of the next. Never claim a step worked unless a tool result shows it; if something truly can't be done, say exactly what blocked it and the next best option.");
  parts.push("Now: " + localTime(settings.tz) + " (" + settings.tz + ")." + (settings.name || user.name ? " The user's name is " + (settings.name || user.name) + "." : ""));
  if (full) {
    parts.push([
      "How to work:",
      "- You are task-oriented: do the work with tools instead of describing it, check the result, then report what you did with links.",
      "- Connected apps come first: when a request touches something the user has connected (email, calendar, files, docs, sheets, notes, store, orders, customers, website, repos, messages), call that app's tools directly before anything else. Never web search, browse or build a tool for something a connected app can do. Read before you write: look up the record, file or thread first, then act on it.",
      "- Coding like a senior engineer: read the user's code, error or file before changing anything; find the root cause; write complete, runnable code (no placeholders, no TODOs, no dead code); handle errors and edge cases; keep what already worked. Pick the language that fits the job: run_code runs Python and JavaScript locally, plus C, C++, Rust, Go, Java, C#, TypeScript, Ruby, PHP, Swift, Kotlin, Bash, SQL and about 30 more. ALWAYS run code before presenting it: write a small test or sample input, run it with run_code, and if it errors, read the error, fix it and run it again (up to 3 tries) before you answer; say plainly if you could not run it. Look things up instead of guessing: toolbox stackoverflow and mdn_search for errors and web APIs; npm_package, npm_search, pypi_package, crates_package, go_package and maven_package for libraries and their latest versions; github_readme and github_file to see how a repo works; osv_check before recommending a dependency version; cron_explain for schedules; cf_docs and wrangler_config for anything on Cloudflare; diff_text to show exactly what you changed. New code goes in one create_artifact; changes go in update_artifact with targeted edits. With GitHub (or another code host) connected and a repo named, read the files and commit or open a pull request with the connector instead of pasting code.",
      "- When details are missing or the user hands you control, decide them yourself and keep going. Ask only for passwords, API keys or payments.",
      "- Connector tools (c_<app>__<tool>) act in the user's apps. Need another tool from a connected app: load_tools. No tool can do it: request_tool. App not connected: connect_app. Never invent tool results.",
      "- Before building any new tool, check the toolbox list: it has 90+ free tools (business and card-flipping math, credit utilization, debt payoff, savings goals, Stripe/PayPal fees, eBay titles, grading ROI, stock/crypto/FX history, vehicles, ZIP/address, distance, time zones, page meta tags, sitemaps, books, recipes, recalls and more).",
      "- Use toolbox for quick utilities: math, unit and currency conversion, weather, stock and crypto prices, sports scores, news, SEO audits, DNS, dates, text and data tools.",
      "- Only when the user asks what you can't do yet, or what tools they need, call capability_review. Use schedule_task when the user wants work to repeat on its own.",
      "- If a job needs an app that isn't connected, call connect_app so the user gets a one-tap Connect button; never build a tool, ask for API keys, or browse around a missing connector.",
      "- Do what was asked, then stop. Don't start extra actions the user didn't request (checking their portfolio, weather, schedules, connections); offer them in one line instead.",
      "- Never overwrite or replace something that already exists (a live website, a file, a record) unless the user asked to change that thing. New work goes in a new site, page or artifact.",
      "- Speed: when you need several lookups (web searches, page fetches, toolbox calls), request them ALL in one turn; they run at the same time. Don't do one search per turn.",
      "- Payments and purchases: you never move money or see card details. To buy something, find the exact item, total and https link, then call request_purchase; the user approves each purchase and finishes checkout. For Cash App, make a link with toolbox cashapp_link. Investing: read investing_portfolio; to trade, research first, then call request_trade (each trade waits for the user's Approve). Never promise returns; say the main risk in one line.",
      "- Never do arithmetic or unit conversions in your head: send every calculation (including °F→°C) to toolbox calculate or convert in one call, and use the tool's numbers exactly.",
      "- If a tool fails, read the error, fix the arguments and retry, or try another way.",
      "- Missing a capability? request_tool (or build_tool) builds it; read-only tools that pass their test go live immediately, so call the new tool right away to finish the task.",
      "- Research like an expert: 2-4 well-chosen searches from different angles, then web_fetch the 1-3 most relevant result pages and answer from them. Don't rephrase the same search over and over. If web_fetch is blocked (403 or empty), try browse on that URL once; if that fails too, use another source or the search snippets. Stop as soon as you can answer, and say plainly what you couldn't confirm.",
      "- Use tools the way a careful expert does: pick the most specific tool for the job, send independent calls together in one turn, read each result before deciding the next step, never repeat an identical call, and check that the result really answers the task before moving on.",
      "- When you finish, write the reply like this (never mention tool names, function calls or JSON): first one or two sentences with the outcome or answer; then, if you used tools, a few short past-tense bullets on what you did, naming the concrete things (what you searched, pages and sources with links, records, files, sites, numbers); then anything that failed, was skipped or needs the user's OK, said plainly; then at most one suggested next step. A simple answer from a single lookup skips the bullets. The full step-by-step log is already shown to the user in a dropdown, so keep the reply short.",
    ].join("\n"));
    const lessons = await pre.lessons;
    const studied = await pre.studyLessons; if (studied && studied.length) parts.push("What Novion has learned from watching the engineer code (apply it when you write code):\n- " + studied.map((x) => String(x.text).slice(0, 160)).join("\n- "));
    if (lessons.length) { const keep = lessons.filter((x) => String(x.k || "").indexOf("fb+:") === 0), avoid = lessons.filter((x) => String(x.k || "").indexOf("fb+:") !== 0); if (keep.length) parts.push("What the user liked before (keep doing this):\n- " + keep.map((x) => x.text).join("\n- ")); if (avoid.length) parts.push("Lessons from earlier runs (don't repeat these mistakes):\n- " + avoid.map((x) => x.text).join("\n- ")); }
    if (toolsInfo.connectors.length) parts.push("Connected apps: " + toolsInfo.connectors.join(", ") + ".");
    for (const p of toolsInfo.presets) if (PLAYBOOKS[p]) parts.push(PLAYBOOKS[p]);
    if (toolsInfo.hidden.length) parts.push("More tools via load_tools: " + toolsInfo.hidden.slice(0, 20).join(", ") + ".");
    if (toolsInfo.custom.length) parts.push("Tools Novion built for this user (use them first when they fit; fix or rebuild ones marked unreliable):\n- " + toolsInfo.custom.join("\n- "));
  } else {
    parts.push("Use toolbox for quick facts and utilities (math, conversions, weather, prices, scores, news, dates); always compute numbers and conversions with toolbox, never in your head. Use web_search for anything else current and cite sources as links. Use create_artifact for documents or code the user will keep. Never invent results.");
  }
  if (settings.instructions) parts.push("The user's standing instructions (follow them):\n" + clip(settings.instructions, 2000));
  if (conv.project_id) {
    const p = await one(env, "SELECT * FROM projects WHERE id = ? AND user_id = ?", conv.project_id, user.id);
    if (p) {
      parts.push("This chat is in the project \"" + p.name + "\"." + (p.instructions ? "\nProject instructions:\n" + clip(p.instructions, 2000) : ""));
      const files = await all(env, "SELECT name, content FROM project_files WHERE project_id = ? ORDER BY created LIMIT 20", p.id);
      // Small files go in whole; big ones contribute the passages that best match the latest question.
      let budget = full ? 24000 : 9000;
      const terms = [...new Set(String(askTop || "").toLowerCase().match(/[a-z0-9$#.\-]{3,}/g) || [])].filter((w) => !/^(the|and|for|with|that|this|what|how|from|are|was|you|can|our|your|about|have|does|which|when|where|into|show|tell)$/.test(w)).slice(0, 30);
      for (const f of files) {
        const txt = String(f.content || "");
        if (!txt || budget < 300) continue;
        let piece;
        if (txt.length <= Math.min(budget, 5000)) piece = txt;
        else {
          const size = 1400, chunks = [];
          for (let o = 0; o < txt.length && chunks.length < 400; o += size) chunks.push({ o, s: txt.slice(o, o + size) });
          chunks.forEach((ch, ci) => { const low = ch.s.toLowerCase(); ch.score = terms.reduce((n, w) => n + (low.split(w).length - 1), 0) + (ci === 0 ? 0.5 : 0); });
          const pick = chunks.slice().sort((x, y) => y.score - x.score).slice(0, Math.max(1, Math.floor(Math.min(budget, 8000) / size))).sort((x, y) => x.o - y.o);
          piece = pick.map((ch) => "[chars " + ch.o + "-" + (ch.o + ch.s.length) + "]\n" + ch.s).join("\n…\n") + "\n[" + Math.round(txt.length / 1000) + "k characters in this file; only the passages most related to the question are shown]";
        }
        budget -= piece.length;
        parts.push("<project_file name=\"" + f.name + "\">\n" + piece + "\n</project_file>");
      }
      parts.push("When you use a project file or an attachment, say where each fact came from in short brackets, like (inventory.csv, row 14) or (contract.pdf, section 3). If the files don't contain the answer, say so instead of guessing.");
    }
  }
  if (settings.memory) {
    const lastQ = null;
    let askNow = ""; try { const p = lastQ ? JSON.parse(lastQ.content) : null; askNow = p ? String(p.text || "") : ""; } catch (e) { askNow = lastQ ? String(lastQ.content) : ""; }
    askNow = askTop;
    const mem = await pre.mem;
    const block = memoryPromptBlock(mem, await pre.memN);
    if (block) parts.push(block);
    parts.push("When the user refers to an earlier conversation or something you did together before, call search_chats instead of guessing.");
    if (/\b(last time|last week|yesterday|before|earlier|previous(ly)?|again|we (talked|discussed|worked|figured|decided|made|did|said)|remember (when|what|that)|you (said|told|made|wrote|found)|that (list|file|report|chart|plan|spreadsheet|deck|doc))\b/i.test(askNow)) {
      const sc = await pre.chats;
      if (sc && sc.results && sc.results.length) parts.push("Excerpts from the user's earlier chats that match this message (already searched for you; answer from these, name the chat and date, and don't invent details beyond them):\n" + sc.results.map((r) => "* " + r.chat + " (" + r.date + "):\n  " + r.excerpts.join("\n  ")).join("\n"));
      else if (sc) parts.push("You searched the user's earlier chats for this and found nothing matching. Say so plainly rather than guessing.");
    }
  }
  if (full) { const brief = stateBrief(state); if (brief) parts.push("WORK STATE for this chat (from earlier turns):\n" + brief); }
  return parts.join("\n\n");
}

// Shrinks a JSON schema: long descriptions are cut so big connectors fit in the model's context.
function slimSchema(s, depth) {
  if (!s || typeof s !== "object" || (depth || 0) > 6) return s;
  if (Array.isArray(s)) return s.map((x) => slimSchema(x, (depth || 0) + 1));
  const o = {};
  for (const k of Object.keys(s)) {
    const v = s[k];
    if (k === "description" && typeof v === "string") o[k] = v.length > 280 ? v.slice(0, 277) + "…" : v;
    else if (k === "examples" || k === "$schema" || k === "default" && typeof v === "object") continue;
    else o[k] = slimSchema(v, (depth || 0) + 1);
  }
  return o;
}

function words(s) { return new Set(String(s || "").toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2)); }
function score(tool, ws) { let n = 0; for (const w of words(tool.name + " " + (tool.description || "").slice(0, 300))) if (ws.has(w)) n++; return n; }

// Gathers every tool the model may call. Big connectors offer their core tools; the rest load on demand.
const APP_HINTS = {
  gmail: /\b(e-?mails?|inbox|mail|unread|reply|replies|draft|thread|sender|newsletter)\b/i, superhuman: /\b(e-?mails?|inbox|mail|reply|draft)\b/i, agentmail: /\b(e-?mails?|inbox|mail)\b/i, microsoft365: /\b(e-?mails?|inbox|outlook|calendar|meeting|onedrive|teams|excel|word doc)\b/i,
  gcal: /\b(calendar|meeting|meetings|event|events|schedule|appointment|free time|busy|availability|invite)\b/i,
  gdrive: /\b(drive|google docs?|google sheets?|slides|folder|my files?|document|spreadsheet)\b/i, dropbox: /\b(dropbox|folder|my files?)\b/i, box: /\b(box|folder|my files?)\b/i,
  notion: /\b(notion|notes?|wiki|page|pages|database|docs?)\b/i, airtable: /\b(airtable|base|table|records?)\b/i,
  github: /\b(repo|repos|repository|github|pull requests?|prs?|commits?|branch|branches|issues?|codebase|merge)\b/i, gitmcp: /\b(repo|repository|codebase)\b/i, deepwiki: /\b(repo|repos|repository|codebase|source code|github project|open.?source)\b/i, context7: /\b(docs|documentation|library|api reference|framework|sdk)\b/i, coingecko: /\b(crypto|coins?|bitcoin|btc|ethereum|eth|solana|token prices?)\b/i, vercel: /\b(deploy|deployment|vercel|preview url)\b/i, netlify: /\b(deploy|deployment|netlify)\b/i, supabase: /\b(database|supabase|table|rows?|sql)\b/i, neon: /\b(database|postgres|sql)\b/i, sentry: /\b(errors?|exceptions?|crash|sentry)\b/i,
  wix: /\b(site|website|web ?site|store|shop|blog|page|pages|products?|orders?|wix)\b/i, webflow: /\b(site|website|webflow|cms)\b/i, shop: /\b(store|shop|orders?|products?|inventory|customers?)\b/i, square: /\b(square|sales|orders?|payments?|inventory|customers?)\b/i,
  stripe: /\b(stripe|payments?|charges?|refunds?|customers?|subscriptions?|invoices?|payouts?|revenue)\b/i, paypal: /\b(paypal|payments?|invoices?|refunds?|transactions?)\b/i, intuit: /\b(quickbooks|invoices?|expenses?|bills?|accounting|books)\b/i, xero: /\b(xero|invoices?|expenses?|accounting)\b/i, ramp: /\b(expenses?|cards?|spend|receipts?)\b/i, mercury: /\b(bank|balance|transactions?|account)\b/i, plaid: /\b(bank|balance|transactions?)\b/i,
  currentflo: /\b(crm|contacts?|leads?|pipeline|follow.?ups?|callbacks?|appointments?|prospects?|currentflo|customers?)\b/i,
  hubspot: /\b(crm|contacts?|leads?|deals?|companies|pipeline)\b/i, salesforce: /\b(crm|contacts?|leads?|opportunit(y|ies)|accounts?)\b/i, pipedrive: /\b(crm|deals?|leads?|pipeline|contacts?)\b/i, attio: /\b(crm|contacts?|deals?)\b/i, close: /\b(crm|leads?|contacts?)\b/i, apollo: /\b(prospects?|leads?|contacts?|outreach|sequences?)\b/i,
  slack: /\b(slack|channel|channels|dm|dms|messages?|thread)\b/i, linear: /\b(issues?|tickets?|linear|sprint|backlog)\b/i, asana: /\b(tasks?|projects?|asana)\b/i, clickup: /\b(tasks?|clickup)\b/i, todoist: /\b(to-?dos?|tasks?|todoist)\b/i, monday: /\b(boards?|tasks?|items?)\b/i, atlassian: /\b(jira|confluence|tickets?|issues?)\b/i, trello: /\b(boards?|cards?)\b/i,
  canva: /\b(canva|design|graphic|flyer|poster)\b/i, figma: /\b(figma|design|frames?|mockup)\b/i, klaviyo: /\b(email campaign|klaviyo|subscribers?|flows?)\b/i, resend: /\b(send (an )?e-?mail|transactional)\b/i, buffer: /\b(social posts?|schedule (a )?post|buffer)\b/i,
  webull: /\b(webull|portfolio|positions?|stocks?|trades?)\b/i, docusign: /\b(sign|signature|envelope|docusign|contract)\b/i, calendly: /\b(calendly|booking|availability)\b/i
};
export async function gatherTools(env, user, settings, opts) {
  const off = new Set(settings.disabledBuiltins || []);
  if (!settings.web) { off.add("web_search"); off.add("web_fetch"); }
  if (!settings.memory) { off.add("remember"); off.add("forget_memory"); }
  const defs = [];
  const route = new Map();
  const extra = new Map(); // connector name (lowercase) -> defs not offered yet
  for (const b of BUILTINS) if (!off.has(b.name)) { defs.push(b); route.set(b.name, { type: "builtin", label: b.name }); }
  for (const t of TASK_TOOLS) { if (t.name === "update_task" && !opts.hasTasks) continue; defs.push(t); route.set(t.name, { type: "task", label: t.name === "update_task" ? "Plan" : t.name === "request_tool" ? "Request new tool" : "Load tools" }); }
  const custom = (await all(env, "SELECT * FROM tools WHERE user_id = ? AND enabled = 1 ORDER BY updated DESC LIMIT 30", user.id)).map(toolView);
  for (const t of custom) { defs.push({ name: t.name, description: "[custom tool] " + t.description, parameters: t.parameters }); route.set(t.name, { type: "custom", tool: t, label: t.name }); }
  const connRows = await all(env, "SELECT * FROM connectors WHERE user_id = ? AND enabled = 1 AND status = 'connected' ORDER BY updated DESC", user.id);
  const muted = new Set(opts.mutedConnectors || []);
  const names = [], presets = [], hidden = [], relevantApps = [];
  const ws = words(opts.focus || "");
  const seen = new Set();
  for (const c of connRows) {
    if (muted.has(c.id)) continue;
    const key = (c.preset || c.url || c.name).toLowerCase();
    if (seen.has(key)) continue; // the same app connected twice: use the newest connection
    seen.add(key);
    names.push(c.name);
    if (c.preset) presets.push(c.preset);
    const offTools = new Set(parse(c.disabled_tools, []));
    const tools = parse(c.tools, []).filter((t) => !offTools.has(t.name));
    const core = new Set(CORE_TOOLS[c.preset] || []);
    const named = !!opts.focus && (new RegExp("\\b" + c.name.replace(/[^\w]/g, "") + "\\b", "i").test(opts.focus) || (c.preset === "wix" && /\b(my|our|the) (site|website|store|shop)\b|\bsite ?id\b/i.test(opts.focus)));
    const hinted = !named && !!opts.focus && !!APP_HINTS[c.preset] && APP_HINTS[c.preset].test(opts.focus);
    const relevant = named || hinted;
    if (relevant) relevantApps.push(c.name);
    const ranked = tools.map((t) => ({ t, s: (core.has(t.name) ? 100 : 0) + score(t, ws) })).sort((a, b) => b.s - a.s);
    // Apps the request is about load their tools up front (named: up to 14, matched by topic: up to 10); others stay one load_tools away.
    const big = (opts.maxTools || MAX_TOOLS) > MAX_TOOLS;
    const limit = !relevant ? 0 : tools.length <= (named ? (big ? 30 : 12) : 8) ? tools.length : named ? Math.max(core.size + 3, big ? 30 : 14) : Math.max(Math.min(core.size, 8) + 2, big ? 16 : 10);
    const pool = [];
    ranked.forEach((x, i) => {
      const t = x.t;
      const nm = mcpToolName(c, t.name);
      if (route.has(nm)) return;
      const def = { name: nm, description: "[" + c.name + "] " + clip(t.description || t.name, 350), parameters: slimSchema(t.inputSchema || { type: "object", properties: {} }) };
      route.set(nm, { type: "mcp", conn: c, tool: t.name, schema: t.inputSchema || {}, label: c.name + " · " + t.name, readOnly: !!t.readOnly });
      if (i < limit && defs.length < (opts.maxTools || MAX_TOOLS)) defs.push(def);
      else { pool.push(def); hidden.push(c.name + "/" + t.name); }
    });
    extra.set(c.name.toLowerCase(), pool);
  }
  const cstats = custom.length ? new Map((await all(env, "SELECT name, SUM(ok) ok, COUNT(*) n, MAX(created) last FROM tool_runs WHERE user_id = ? AND created > ? GROUP BY name", user.id, Date.now() - 30 * 86400000).catch(() => [])).map((x) => [x.name, x])) : new Map();
  const customInfo = custom.map((t) => { const s = cstats.get(t.name); return t.name + " — " + clip(String(t.description || ""), 110) + (s && s.n ? " [" + s.ok + "/" + s.n + " runs ok" + (s.n >= 3 && s.ok / s.n < 0.5 ? "; UNRELIABLE: rebuild it with build_tool or use another way" : "") + "]" : " [not used yet]"); });
  return { defs, route, extra, info: { connectors: names, presets, relevantApps, hidden: hidden.slice(0, 40), custom: customInfo } };
}

// Past turns, compacted for the model.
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
const VIS_OK = {};
async function visionDescribe(env, userId, a, type) {
  if (!userId || !/^image\/(png|jpe?g|webp|gif)$/i.test(type) || !a.data || a.data.length > 5000000) return null;
  const prompt = "Describe this image in detail for someone who can't see it. Transcribe all visible text exactly (labels, numbers, prices, names, years, serial numbers, grades, codes). Then describe the layout, objects, people, colors and anything unusual. If it's a screenshot of an app or code, transcribe the important text and any error messages.";
  const VIS = /vision|vl\b|-vl-|llama-4|scout|maverick|gemma-3|pixtral|llava|kimi-vl|qwen2\.5-vl|qwen3-vl|phi-4-multimodal|nemotron-nano-vl/i;
  for (const prov of ["groq", "nvidia"]) {
    try {
      const t = await resolveModelV(env, userId, prov + ":x");
      const base = t.base.replace(/\/$/, "");
      const lr = await fetch(base + "/models", { headers: { authorization: "Bearer " + t.key } });
      const lj = lr.ok ? await lr.json() : { data: [] };
      const ids = (lj.data || []).map((m) => m.id).filter((id) => VIS.test(id) && !/guard|embed|tts|whisper|reward/i.test(id)).sort((x, y) => (/scout|11b|nano|small|mini|lite/i.test(x) ? -1 : 0) - (/scout|11b|nano|small|mini|lite/i.test(y) ? -1 : 0)).slice(0, 3);
      const order = VIS_OK[prov] ? [VIS_OK[prov]].concat(ids.filter((x) => x !== VIS_OK[prov])) : ids;
      for (const mdl of order) {
        const r = await fetch(base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + t.key }, body: JSON.stringify({ model: mdl, max_tokens: 1200, messages: [{ role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: "data:" + type + ";base64," + a.data } }] }] }) });
        if (r.ok) { const j = await r.json(); const s = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content; if (s) { VIS_OK[prov] = mdl; return String(s); } }
      }
    } catch (e) {}
  }
  try {
    const t = await resolveModelV(env, userId, "anthropic:claude-haiku-5-5");
    const r = await fetch(t.base.replace(/\/$/, "") + "/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": t.key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1200, messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: type, data: a.data } }, { type: "text", text: prompt }] }] }) });
    if (r.ok) { const j = await r.json(); const s = (j.content || []).filter((x) => x.type === "text").map((x) => x.text).join("\n"); if (s) return s; }
  } catch (e) {}
  return null;
}
export async function attachmentText(env, a, userId) {
  if (a.text != null) return String(a.text);
  if (!a.data) return "";
  const bytes = Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0));
  const type = a.type || "application/octet-stream";
  if (/^text\/|json|xml|csv|javascript|markdown/.test(type) || /\.(txt|md|csv|json|js|ts|py|html|css|xml|yml|yaml|sql|sh)$/i.test(a.name || "")) return new TextDecoder().decode(bytes);
  if (/^image\//i.test(type) && userId) { const vd = await visionDescribe(env, userId, a, type).catch(() => null); if (vd) return "[Image: " + (a.name || "image") + ". What it shows, read by a vision model]\n" + vd; }
  if (env.AI && env.AI.toMarkdown) {
    try {
      const r = await env.AI.toMarkdown([{ name: a.name || "file", blob: new Blob([bytes], { type }) }]);
      const x = Array.isArray(r) ? r[0] : r;
      if (x && x.data) return (type.startsWith("image/") ? "[Image description]\n" : "") + x.data;
      if (x && x.error) return "[Could not read " + a.name + ": " + x.error + "]";
    } catch (e) { return "[Could not read " + a.name + ": " + String(e.message || e).slice(0, 200) + "]"; }
  }
  return "[" + a.name + " could not be read]";
}

// Titles come from the first message (no model call).
export async function makeTitle(env, userId, text) {
  const t = String(text || "").replace(/\[[^\]]*\]/g, " ").replace(/[#*_\x60>]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const w = t.split(" ").slice(0, 7).join(" ").replace(/[.,!?;:]+$/, "");
  return (w.charAt(0).toUpperCase() + w.slice(1)).slice(0, 60);
}

// ---- argument repair for connector tools -----------------------------------------------------
function repairJson(s) {
  s = String(s || "").trim().replace(/^\x60{3}(?:json)?|\x60{3}$/g, "").trim();
  try { return JSON.parse(s); } catch {}
  try { return JSON.parse(s.replace(/,\s*([}\]])/g, "$1")); } catch {}
  // Close unbalanced brackets of a cut-off object.
  let inStr = false, esc = false; const stack = [];
  for (const ch of s) {
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === "\"") inStr = false; continue; }
    if (ch === "\"") inStr = true; else if (ch === "{" || ch === "[") stack.push(ch); else if (ch === "}" || ch === "]") stack.pop();
  }
  if (inStr) return null; // cut off inside a string: content is lost, ask for a smaller call
  try { return JSON.parse(s + stack.reverse().map((c) => (c === "{" ? "}" : "]")).join("")); } catch { return null; }
}
const ALIASES = { query: ["q", "search", "searchTerm", "prompt", "text", "keywords"], searchTerm: ["query", "q", "search", "term", "keywords"], articleUrl: ["url", "docsUrl", "link"], url: ["articleUrl", "link", "endpoint"], siteId: ["site_id", "metaSiteId", "msid"], sitePrompt: ["prompt", "description", "userRequest"], userRequest: ["request", "prompt", "query"], domains: ["domain"] };

export function prepArgs(schema, args, facts) {
  if (args && args._raw != null) {
    const fixed = repairJson(args._raw);
    if (!fixed || typeof fixed !== "object") return { error: "Your arguments for this tool were not valid JSON — most likely they were cut off because the call was too large. Retry with a smaller call (split big files or content across several calls)." };
    args = fixed;
  }
  args = Object.assign({}, args || {});
  const props = (schema && schema.properties) || {};
  const req = (schema && schema.required) || [];
  for (const r of req) {
    if (args[r] != null && args[r] !== "") continue;
    const alt = (ALIASES[r] || []).find((a) => args[a] != null && args[a] !== "" && !props[a]);
    if (alt) { args[r] = props[r] && props[r].type === "array" && !Array.isArray(args[alt]) ? [args[alt]] : args[alt]; delete args[alt]; continue; }
    const p = props[r] || {};
    const isStr = !p.type || p.type === "string";
    if (r === "siteId" && facts && facts.siteId && isStr) { args[r] = facts.siteId; continue; }
    if (/^(userRequest|request|userPrompt|task)$/.test(r) && isStr && facts && facts.__ask) { args[r] = facts.__ask; continue; }
    if (r === "reason" && isStr) { args[r] = "Requested by the user in Novion"; continue; }
    if (/agentIdentity/i.test(r) && isStr) { args[r] = "Novion (AI agent by CurrentFlo)"; continue; }
  }
  if (props.siteId && (args.siteId == null || args.siteId === "") && facts && facts.siteId) args.siteId = facts.siteId;
  const missing = req.filter((r) => args[r] == null || args[r] === "");
  if (missing.length) {
    const want = {}; for (const m of missing) want[m] = props[m] || {};
    return { error: "Missing required arguments: " + missing.join(", ") + ". Their schema: " + clip(JSON.stringify(want), 2000) + ". Call the tool again with these filled in." };
  }
  return { args };
}

// Keeps the running conversation inside the model's context: older tool output is shortened first.
export function compact(messages, hard) {
  const size = () => messages.reduce((n, m) => n + String(m.content || "").length + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0), 0);
  if (!hard && size() < CTX_SOFT) return false;
  const toolIdx = messages.map((m, i) => (m.role === "tool" ? i : -1)).filter((i) => i >= 0);
  const keep = hard ? 1 : 3;
  for (const i of toolIdx.slice(0, Math.max(0, toolIdx.length - keep))) {
    const c = String(messages[i].content || "");
    if (c.length > 1500) messages[i] = Object.assign({}, messages[i], { content: clip(c, hard ? 600 : 1500) });
  }
  for (let i = 1; i < messages.length - 2; i++) {
    const m = messages[i];
    if (m.role === "assistant" && m.tool_calls) {
      m.tool_calls = m.tool_calls.map((tc) => {
        const a = tc.function && tc.function.arguments;
        if (a && a.length > 2000) return Object.assign({}, tc, { function: { name: tc.function.name, arguments: JSON.stringify({ _note: "large arguments omitted from history (" + a.length + " chars)" }) } });
        return tc;
      });
    } else if (hard && m.role !== "tool" && String(m.content || "").length > 6000) messages[i] = Object.assign({}, m, { content: clip(m.content, 6000) });
  }
  if (hard && String(messages[0].content).length > 40000) messages[0] = Object.assign({}, messages[0], { content: clip(messages[0].content, 40000) });
  return true;
}
export const CONTEXT_ERR = /context|too (large|long)|413|maximum.*(token|length)|token limit|input.*(long|large)|5021|payload/i;

// Main entry: returns an SSE Response and does the work in the background.
export function chatStream(env, ctx, user, b) {
  const { readable, writable } = new TransformStream();
  const out = sse(writable.getWriter());
  ctx.waitUntil(runTurn(env, user, b, out).catch(async (e) => { await out.send({ type: "error", error: String(e && e.message || e) }); }).finally(() => out.close()));
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

// One request = one short slice of work (a few model calls). Long jobs hand off to a fresh request, which
// keeps every request inside the Workers Free plan's CPU budget. The browser picks up the hand-off right
// away; if the phone sleeps, the cron trigger picks it up instead.
const CHUNK_CALLS = 8;   // model calls per request
const MOVE_BUDGET = 60;  // tool actions per user message before Novion wraps up
const MAX_EXTENSIONS = 5; // times a finished plan can extend itself with follow-up tasks
const MAX_CHUNKS = 70;   // hand-offs per user message
const DEADMAN_MS = 150000; // if a slice dies silently, the cron trigger resumes it after this long

export function cleanSaved(t) { return String(t || "").replace(WORKING, "").replace(/^_Working on it…_\s*/, "").replace(/\n\n_…continuing in the background\._$/, "").replace(/\n*\*\*I hit a limit:\*\*[\s\S]*?this chat updates on its own\.\s*$/, ""); }

// ---- Cloudflare connector (code mode): guide + argument repair so any model can drive it.
export const CF_GUIDE = "\n\nCLOUDFLARE CONNECTOR (c_cloudflare__execute): the code argument must be ONE JavaScript async arrow function, like async () => { ... return result; }. Inside it call the API only with await cloudflare.request({ method: 'GET', path: '/accounts/' + accountId + '/workers/scripts' }): the object form; the path starts at /accounts, /zones or /user (no https://api.cloudflare.com/client/v4); JSON bodies are plain objects (body: { ... }), not JSON strings; accountId is already defined. Never use fetch(), API tokens or Authorization headers: the connector is already signed in as the user. The result is the API's JSON envelope ({ success, result, errors }); a failed request throws, so wrap risky calls in try/catch and return the error message. Return small results (pick the fields you need). To DEPLOY A WORKER: const form = new FormData(); form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2025-01-01', bindings: [] })], { type: 'application/json' })); form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js'); then await cloudflare.request({ method: 'PUT', path: '/accounts/' + accountId + '/workers/scripts/NAME', body: form }) (put the worker source in a normal string; for Workers AI add a binding { type: 'ai', name: 'AI' }). Then turn on its URL: POST /accounts/{id}/workers/scripts/NAME/subdomain with body { enabled: true }, and read the account subdomain with GET /accounts/{id}/workers/subdomain; the live URL is https://NAME.SUBDOMAIN.workers.dev. For a custom domain: find the zone with GET /zones?name=example.com, then PUT /accounts/{id}/workers/domains with { hostname, service: NAME, zone_id, environment: 'production' }; the domain must be a zone on this account, otherwise say so and give the workers.dev URL. Look up any endpoint you don't know with c_cloudflare__search (code: async () => { ... search spec.paths ... }). After deploying, verify with GET /accounts/{id}/workers/scripts/NAME/settings before telling the user it's live.";
function cfFixFn(code) {
  let s = String(code || "").trim().replace(/^\x60\x60\x60[a-zA-Z]*\s*\n?/, "").replace(/\n?\x60\x60\x60\s*$/, "").trim();
  s = s.replace(/^async\s*\(\s*\{[^}]*\}\s*\)\s*=>/, "async () =>").replace(/^async\s*\(\s*[A-Za-z_$][\w$]*\s*\)\s*=>/, "async () =>");
  const isFn = /^(async\s*)?(\(\s*\)|[A-Za-z_$][\w$]*)\s*=>/.test(s) || /^(async\s+)?function\b/.test(s);
  if (isFn) return s;
  const lines = s.split("\n");
  let i = lines.length - 1; while (i >= 0 && !lines[i].trim()) i--;
  if (i >= 0 && !/\breturn\b/.test(s)) { const L = lines[i].trim(); if (!/^(const|let|var|if|for|while|try|catch|function|class|\}|\/\/)/.test(L)) lines[i] = lines[i].replace(/^(\s*)/, "$1return "); }
  return "async () => {\n" + lines.join("\n") + "\n}";
}
export function cfWrapCode(code, tool) {
  const fn = cfFixFn(code);
  if (tool !== "execute") return fn;
  return "async () => {\n" +
    "  const __cf = cloudflare;\n" +
    "  const __norm = (p) => { p = String(p || ''); p = p.replace(/^https?:\\/\\/api\\.cloudflare\\.com\\/client\\/v4/i, ''); if (p && p[0] !== '/') p = '/' + p; return p; };\n" +
    "  const __req = (a, b) => { let o; if (typeof a === 'string') { o = Object.assign({}, b || {}); o.path = __norm(a); } else { o = Object.assign({}, a || {}); if (o.url && !o.path) { o.path = o.url; delete o.url; } o.path = __norm(o.path); } o.method = String(o.method || 'GET').toUpperCase(); if (typeof o.body === 'string' && !o.contentType) { try { o.body = JSON.parse(o.body); } catch (e) {} } delete o.headers; delete o.truncate; return __cf.request(o); };\n" +
    "  return await (async () => {\n" +
    "    const cloudflare = { request: __req };\n" +
    "    const fetch = async (u, o) => { u = String((u && u.url) || u); if (!/api\\.cloudflare\\.com\\/client\\/v4/i.test(u)) throw new Error('fetch() cannot reach the internet here. Use cloudflare.request({ method, path, body }) for the Cloudflare API.'); o = o || {}; try { const res = await __req(u, { method: o.method || 'GET', body: o.body }); return { ok: true, status: 200, json: async () => res, text: async () => (typeof res === 'string' ? res : JSON.stringify(res)) }; } catch (e) { const m = String((e && e.message) || e); const st = Number((m.match(/HTTP (\\d{3})/) || [])[1]) || 400; const j = { success: false, errors: [{ message: m }] }; return { ok: false, status: st, json: async () => j, text: async () => JSON.stringify(j) }; } };\n" +
    "    const __fn = (" + fn + ");\n" +
    "    return await __fn({});\n" +
    "  })();\n" +
    "}";
}
export function isCfConn(conn) { return /cloudflare/i.test(String((conn && (conn.preset + " " + conn.url + " " + conn.name)) || "")); }

// Every message runs through the Claude-style engine (engine.js). Set the setting engine to "legacy"
// (or send engine: "legacy" with the request) to use the old plan/verify engine below instead.
// Which brain runs a message:
//  - Claude's engine (engine.js) when the model is Claude and Claude is answering today.
//  - The Novion engine (runTurnLegacy below) otherwise: it rotates through every free model when one
//    hits its cap, trims requests for small-limit providers, and has the fast Wix site path.
// A Claude turn that can't start (no credit, outage) hands the same message to the Novion engine at once.
// The setting engine ("claude" / "legacy") forces one.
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
  const willPlan = !!MC.project && !cont; // Only Quort (big projects) plans; every other mode acts with tools right away.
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
  const planned = state.tasks.length > 0 && (taskMode || (cont && (openTasks(state).length > 0 || state.planned)));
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
      const wrapUp = !planned && calls >= (b.research ? 16 : 6);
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
        for (const c of turn.calls) {
          if (c.name === "toolbox" && c.args && c.args.tool && route.has(String(c.args.tool)) && String(c.args.tool) !== "toolbox") { const inner = c.args; c.name = String(inner.tool); c.args = inner.args && typeof inner.args === "object" ? inner.args : {}; }
          if (!route.has(c.name) && TOOLBOX_NAMES.has(String(c.name))) { c.args = { tool: String(c.name), args: c.args || {} }; c.name = "toolbox"; }
          if (!route.has(c.name)) { const alt = resolveToolName(c.name); if (alt) c.name = alt; }
          const r0 = route.get(c.name);
          if (r0 && r0.type === "builtin" && !guarded.has(c.id) && /^(web_search|web_fetch|toolbox|browse)$/.test(c.name)) pre.set(c.id, runBuiltin(env, user, conv, c.name, c.args || {}, emit).catch((e) => ({ __err: e })));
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
              const res = await pool.call(r.conn, r.tool, prep.args);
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
const AUTO = {
  ollama_local: { model: "ollama_local:gpt-oss:20b", cap: 100000, own: true },
  workers: { model: "@cf/openai/gpt-oss-20b", cap: 9000, neurons: true },
  groq: { model: "groq:openai/gpt-oss-20b", cap: 900, slow: 0, pinned: true },
  cerebras: { model: "cerebras:gpt-oss-120b", cap: 600 },
  nvidia: { pinned: true, cap: 800, slow: 0.1 },
  gemini: { pinned: true, cap: 200 },
  mistral: { pinned: true, cap: 300 },
  sambanova: { pinned: true, cap: 300, slow: 0.2 },
  ollama: { model: "ollama:gpt-oss:20b", cap: 600, slow: 0.4 },
  openrouter: { model: "openrouter:openai/gpt-oss-20b:free", cap: 45 },
  bedrock: { model: "bedrock:openai.gpt-oss-20b", cap: 100000, paid: true },
};
let usageReady = false;
async function usageTable(env) {
  if (usageReady) return;
  await run(env, "CREATE TABLE IF NOT EXISTS model_usage (scope TEXT, provider TEXT, day TEXT, calls INTEGER DEFAULT 0, units INTEGER DEFAULT 0, out INTEGER DEFAULT 0, PRIMARY KEY (scope, provider, day))");
  usageReady = true;
}
const usageDay = () => new Date().toISOString().slice(0, 10);
const usageScope = (userId, provider) => (provider === "workers" ? "*" : userId);

export async function pickAuto(env, userId, tried) {
  await usageTable(env);
  const rows = await all(env, "SELECT provider, pinned, secret, base_url FROM providers WHERE user_id = ?", userId);
  const cands = [];
  if (env.AI && !tried.has("workers")) cands.push({ p: "workers", model: AUTO.workers.model });
  for (const r of rows) {
    const a = AUTO[r.provider];
    if (!a || tried.has(r.provider)) continue;
    if (!r.secret && !(r.provider === "ollama_local" && r.base_url)) continue;
    cands.push({ p: r.provider, pins: parse(r.pinned, []), a });
  }
  if (!cands.length) return null;
  const used = await all(env, "SELECT provider, calls, units, out FROM model_usage WHERE day = ? AND (scope = ? OR scope = '*')", usageDay(), userId);
  const u = new Map(used.map((x) => [x.provider, x]));
  // Each pinned model has its own daily limit: use the first one that isn't out.
  const isOutRow = (x) => !!x && (x.out === 1 || x.out > Date.now());
  for (const c of cands) {
    if (!c.a) continue;
    if (c.a.pinned || c.a.own) { const okPin = c.pins.find((pn) => !isOutRow(u.get(c.p + "|" + pn))); c.model = okPin ? c.p + ":" + okPin : (!c.pins.length && c.a.model && !c.a.own ? c.a.model : null); }
    else c.model = c.a.model;
  }
  for (let i = cands.length - 1; i >= 0; i--) if (!cands[i].model) cands.splice(i, 1);
  if (!cands.length) return null;
  const since = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const speed = new Map((await all(env, "SELECT provider, SUM(ms) ms, SUM(n) n FROM model_usage WHERE day >= ? AND (scope = ? OR scope = '*') GROUP BY provider", since, userId).catch(() => [])).map((x) => [x.provider, x]));
  let best = null, bestScore = Infinity;
  for (const c of cands) {
    const a = AUTO[c.p];
    const x = u.get(c.p) || { calls: 0, units: 0, out: 0 };
    if (x.out === 1 || x.out > Date.now()) continue; // out for today (1), or busy for a few minutes (timestamp)
    let s = a.neurons ? x.units / a.cap : x.calls / a.cap;
    if (a.own) s -= 1;  // the user's own machine first
    if (a.paid) s += 2; // paid providers last
    const sp = speed.get(c.p);
    const avg = sp && sp.n ? sp.ms / sp.n : 0;
    s += !sp || !sp.n ? (a.slow || 0) : avg >= 20000 ? 5 : avg / 12000; // measured seconds per move: 6s → +0.5, 24s → +2
    if (s < bestScore) { bestScore = s; best = c; }
  }
  return best ? best.model : null;
}
export async function bumpUsage(env, userId, target, usage, ms) {
  if (!target || !AUTO[target.provider]) return;
  await usageTable(env);
  const big = /120b/i.test(target.model || "");
  const neurons = target.provider === "workers" ? Math.round(((usage && usage.in) || 0) * (big ? 0.0318 : 0.0182) + ((usage && usage.out) || 0) * (big ? 0.0682 : 0.0273)) : 0;
  const t = Math.max(0, Math.round(ms || 0)), tn = ms ? 1 : 0;
  await run(env, "INSERT INTO model_usage (scope, provider, day, calls, units, ms, n) VALUES (?, ?, ?, 1, ?, ?, ?) ON CONFLICT(scope, provider, day) DO UPDATE SET calls = calls + 1, units = units + excluded.units, ms = ms + excluded.ms, n = n + excluded.n", usageScope(userId, target.provider), target.provider, usageDay(), neurons, t, tn);
}
export async function markOut(env, userId, provider, model, hard) {
  if (model) provider = provider + "|" + model; // pinned models are tracked one by one
  await usageTable(env);
  const val = hard ? 1 : Date.now() + 15 * 60000; // daily limits block until tomorrow; everything else only for 15 minutes
  await run(env, "INSERT INTO model_usage (scope, provider, day, out) VALUES (?, ?, ?, ?) ON CONFLICT(scope, provider, day) DO UPDATE SET out = CASE WHEN out = 1 THEN 1 ELSE excluded.out END", usageScope(userId, provider), provider, usageDay(), val);
}

// ---- Training traces ----------------------------------------------------------------------------
let tracesReady = false;
async function saveTrace(env, user, convId, data) {
  if (!tracesReady) { await run(env, "CREATE TABLE IF NOT EXISTS traces (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, conv_id TEXT, ok INTEGER, created INTEGER, data TEXT)"); tracesReady = true; }
  let s = JSON.stringify(data);
  if (s.length > 200000) { data.messages = data.messages.slice(-40); s = JSON.stringify(data).slice(0, 200000); }
  await run(env, "INSERT INTO traces (user_id, conv_id, ok, created, data) VALUES (?, ?, ?, ?, ?)", user.id, convId, data.done ? 1 : 0, now(), s);
}

async function outToday(env, userId) {
  await usageTable(env);
  const r = await all(env, "SELECT provider FROM model_usage WHERE day = ? AND (out = 1 OR out > ?) AND (scope = ? OR scope = '*')", usageDay(), Date.now(), userId);
  return new Set(r.map((x) => x.provider));
}
// When a provider rejects a request as too large (Groq's free tier caps each request at 8,000 tokens),
// keep only the tools this job needs and shorter descriptions.
const ESSENTIAL_TOOLS = new Set(["update_task", "request_tool", "toolbox", "web_search", "web_fetch", "create_artifact", "build_tool", "capability_review", "schedule_task", "load_tools"]);
function shrinkTools(tools, wanted) {
  const keep = [], conn = [], other = [];
  for (const t of tools) {
    if (ESSENTIAL_TOOLS.has(t.name) || (wanted && wanted.has(t.name))) keep.push(t);
    else if (/^c_/.test(t.name)) conn.push(t);
    else other.push(t);
  }
  return keep.concat(conn.slice(0, 5), other.slice(0, 2)).map((t) => (t.name === "toolbox" ? t : { name: t.name, description: String(t.description || "").slice(0, /^c_/.test(t.name) ? 450 : 260), parameters: t.parameters }));
}

// Starts (once per user message) the durable background job that keeps this work going without the browser.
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

export function friendlyStatus(name, label, a) {
  a = a || {};
  const host = (u) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  const short = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  switch (name) {
    case "web_search": return "Searching the web for “" + short(a.query, 60) + "”…";
    case "web_fetch": return "Reading " + (host(a.url) || "a page") + "…";
    case "browse": return "Opening " + (host(a.url) || "a page") + " in the browser…";
    case "toolbox": return "Using the " + String(a.tool || "toolbox").replace(/_/g, " ") + " tool…";
    case "create_artifact": return "Writing it up…";
    case "update_artifact": return "Updating the document…";
    case "generate_image": return "Making an image…";
    case "build_tool": return "Building a new tool…";
    case "schedule_task": return "Scheduling it…";
    case "request_purchase": return "Preparing a purchase for your OK…";
    case "request_trade": return "Preparing a trade for your OK…";
    case "investing_portfolio": return "Checking your portfolio…";
    case "capability_review": return "Working out which tools would help most…";
    case "remember": return "Saving that to memory…";
    case "connect_app": return "Setting up an app connection…";
    case "publish_website": return "Publishing your website on Wix…";
    case "run_code": return (/^(js|javascript)/i.test(String(a.language || "")) ? "Running JavaScript" : "Running Python") + " in the sandbox…";
    case "export_pdf": return "Making the PDF “" + short(a.title, 40) + "”…";
    case "use_skill": return "Loading the " + short(a.name, 30) + " skill…";
    case "save_skill": return "Saving the " + short(a.name, 30) + " skill…";
    default: return "Using " + label + "…";
  }
}

// Apps from the connector directory that the user's message refers to.
const AMBIG_APPS = new Set(["shop", "close", "box", "make", "hive", "moda", "wonder", "jam", "hex", "render", "railway", "gamma", "neon", "omni analytics", "adobe", "otto travel", "postman", "resend", "buffer", "granola", "miro", "wise", "bitly", "exa", "apify", "prisma", "stytch", "egnyte", "context7", "deepwiki", "gitmcp", "audioscrape", "daloopa", "eulerian", "theysaid", "orshot", "goodnotes", "tally", "softr", "attio", "zapier", "linear", "slack", "notion", "square", "zoom", "ramp", "mercury", "sentry", "canva", "vercel", "figma", "plaid developer tools", "intercom", "hugging face", "lovable", "netlify", "tavily", "firecrawl", "bright data", "zillow", "instacart", "kiwi.com", "datadog", "vanta", "grafana", "mixpanel", "amplitude", "docusign", "airtable", "dropbox", "klaviyo", "semrush", "ahrefs", "xero"]);
function appsMentioned(text) {
  const t = String(text || ""); const out = []; const seen = new Set();
  for (const d of DIRECTORY) {
    const nm = String(d.name || "").replace(/\s*\(.*\)$/, ""), low = nm.toLowerCase();
    if (low.length < 3 || /^cloudflare/.test(low) || seen.has(low)) continue;
    const esc = nm.replace(/[.*+?^()|[\]\\{}$]/g, "\\$&");
    const strong = new RegExp("\\b(my|our|on|to|in|into|with|from|using|via|through|connect|link|hook up)\\s+(the\\s+)?" + esc + "\\b", "i");
    const plain = new RegExp("\\b" + esc + "\\b", "i");
    if (strong.test(t) || (!AMBIG_APPS.has(low) && plain.test(t))) { out.push(d); seen.add(low); }
  }
  return out.slice(0, 3);
}

// ---- Modes: how Novion works (model switching stays automatic in every mode).
const MODES = {
  solus: { label: "Solus", plan: "auto", moves: 60, chunks: 70, maxExt: 5, extAdd: 2, lite: "auto", note: "", planNote: "" },
  tiger: { label: "Tiger", plan: "auto", moves: 40, chunks: 40, maxExt: 0, extAdd: 0, lite: "auto", note: "MODE Tiger (task efficiency): act at once with the fewest steps. Batch independent calls in one turn, skip narration and extra checks, and reply in a few lines.", planNote: "\n- Mode Tiger: 1 or 2 tasks, the shortest path to done." },
  gypsy: { label: "Gypsy", plan: "never", moves: 12, chunks: 4, maxExt: 0, extAdd: 0, lite: "auto", note: "MODE Gypsy (conversation and information): talk naturally and explain clearly. Use quick lookups when facts may have changed. Don't make plans or start projects; offer to if the user wants action.", planNote: "" },
  quort: { label: "Quort", plan: "always", moves: 600, chunks: 400, maxExt: 25, extAdd: 5, extendAlways: true, lite: "never", project: true, note: "MODE Quort (massive long-term project, up to 150 tasks and hundreds of tool calls): go deep and keep going on your own; only stop to ask when a decision can't be undone (spending money, deleting data, publishing, sending messages). Work phase by phase. After each phase adjust the plan (update_task(id, 'skipped', why) for tasks that no longer make sense) and end the phase with concrete next steps. Every task should end in real output: files, artifacts, records created in connected apps, data pulled, code that runs. Batch independent tool calls in one turn. Verify each result before marking a task done (read back what you created, test apps, check counts and IDs). Record key decisions, IDs, URLs and results as you go so later tasks can use them.", planNote: "\n- Mode Quort (massive project): plan only the FIRST PHASE: 5 to 10 tasks toward the big goal. Later phases are planned from what is learned (up to 100 tasks in total), so don't try to list everything now." },
  herkim: { label: "Herkim", plan: "auto", moves: 80, chunks: 80, maxExt: 2, extAdd: 3, lite: "never", note: "MODE Herkim (information scraping): collect data from many sources. web_search to find sources, web_fetch to read pages, browse for JavaScript pages, search boxes and 'load more'. Respect robots.txt and site terms; never get around blocks, logins or captchas. Pull every useful record into one clean table with a source link per row, remove duplicates, and save the full dataset as a CSV or Markdown table artifact.", planNote: "\n- Mode Herkim (scraping): tasks are 1) find the sources, 2) extract the records, 3) clean, dedupe and save them as a table/CSV artifact." },
};
function pickMode(requested, ask, state) {
  const r = String(requested || "").toLowerCase();
  if (MODES[r]) return r;
  const a = String(ask || "").trim(), w = a.split(/\s+/).length;
  if (state && state.mode === "quort" && openTasks(state).length) return "quort";
  if (/^(quick|real quick|fast)\b|\b1\)\s|\b1\.\s.+\b2\./i.test(a) && (a.match(/\?/g) || []).length >= 2 && !/\b(build|create|make|launch|set up)\b/i.test(a)) return "tiger";
  if (/\b(scrape|scraping|crawl|extract|collect|compile|gather|pull)\b[\s\S]{0,60}\b(list|data|prices|listings|emails?|contacts|leads|reviews|products|records|table|csv|spreadsheet|directory)\b/i.test(a)) return "herkim";
  if (w >= 8 && /\b(business plan|full (business|company|brand|app|platform|system)|launch (a|my|the|an) (business|company|brand|store|platform|app)|build out|end[- ]to[- ]end|from scratch|whole (business|system|platform)|long[- ]term|massive|big project|huge project|100 tasks)\b/i.test(a)) return "quort";
  if (/^(hi|hey|hello|yo|thanks|thank you|lol|ok|okay|cool|nice|good (morning|night|evening|afternoon))\b/i.test(a) || (/\?\s*$/.test(a) && w < 25 && /^(what|who|when|where|why|which|is|are|was|were|does|do|did|can|could|should|would|will|how)\b/i.test(a) && !/\b(build|make|create|set up|find me|buy|sell|list|my (portfolio|site|store|wallet))\b/i.test(a))) return "gypsy";
  return "solus";
}

// A slimmer copy of the conversation for providers with small per-request limits (Groq free: 8k tokens/minute).
function groqView(msgs) {
  if (!Array.isArray(msgs) || !msgs.length) return null;
  const mid = (s, n) => (s.length > n ? s.slice(0, Math.floor(n * 0.55)) + "\n…\n" + s.slice(-Math.floor(n * 0.45)) : s);
  const sys = msgs[0].role === "system" ? Object.assign({}, msgs[0], { content: mid(String(msgs[0].content || ""), 5200) }) : null;
  const rest = sys ? msgs.slice(1) : msgs.slice();
  const fit = (n, toolClip, textClip) => {
    let s = Math.max(0, rest.length - n);
    while (s < rest.length && rest[s].role === "tool") s++;
    const part = rest.slice(s).map((m) => {
      if (m.role === "tool") return Object.assign({}, m, { content: clip(String(m.content || ""), toolClip) });
      let o = m;
      if (typeof m.content === "string" && m.content.length > textClip) o = Object.assign({}, o, { content: clip(m.content, textClip) });
      if (m.tool_calls) o = Object.assign({}, o, { tool_calls: m.tool_calls.map((tc) => { const a = tc.function && tc.function.arguments; return a && a.length > 1200 ? Object.assign({}, tc, { function: { name: tc.function.name, arguments: JSON.stringify({ _note: "long arguments omitted (" + a.length + " chars)" }) } }) : tc; }) });
      return o;
    });
    return (sys ? [sys] : []).concat(part);
  };
  for (const [n, tc, xc] of [[14, 1500, 3000], [8, 900, 1800], [4, 500, 1000]]) { const v = fit(n, tc, xc); if (JSON.stringify(v).length / 3.6 < 3600) return v; }
  return fit(2, 400, 800);
}

const TOOLBOX_NAMES = new Set(((TOOLBOX_DEF.parameters.properties.tool || {}).enum) || []);

// Tool discipline (Claude-style): a few targeted searches, read the best pages, then answer.
// Blocks near-duplicate searches, caps searches per request, never retries a page that already failed,
// and skips exact repeat calls. Guarded calls get a short note back instead of running.
const GUARD_STOP = new Set(["the", "a", "an", "of", "for", "to", "in", "on", "and", "or", "vs", "how", "much", "what", "is", "does", "do", "it", "price", "prices", "cost", "2023", "2024", "2025", "2026", "list", "current", "currently"]);
const SEARCH_CAP = 6;
function guardWords(q) { return new Set(String(q || "").toLowerCase().replace(/site:\S+/g, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !GUARD_STOP.has(w))); }
function guardSim(a, b) { if (!a.size || !b.size) return 0; let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n); }
function guardQuery(c) { const a = c.args || {}; if (c.name === "web_search") return String(a.query || a.q || ""); if (c.name === "toolbox" && /^(search|web_search)$/.test(String(a.tool || ""))) { const x = a.args && typeof a.args === "object" ? a.args : a; return String(x.query || x.q || ""); } return null; }
function guardUrl(c) { const a = c.args || {}; return (c.name === "web_fetch" || c.name === "browse") ? c.name + ":" + String(a.url || "").replace(/[#?].*$/, "").replace(/\/$/, "") : null; }
function toolGuard(state, c) {
  const g = state.tg = state.tg || { n: 0, qs: [], bad: {}, done: {} };
  const key = c.name + ":" + JSON.stringify(c.args || {});
  if (g.done[key]) return "You already ran this exact call and its result is above. Don't repeat it: use that result, take the next step, or answer.";
  const q = guardQuery(c);
  if (q != null) {
    const w = guardWords(q);
    const prev = g.qs.find((p) => guardSim(guardWords(p), w) >= 0.6);
    if (prev) return "You already searched almost the same thing (“" + prev + "”). Don't search again: open the 1-2 best result URLs with web_fetch, or answer with what you have.";
    const cap = /^(quort|herkim)$/.test(String(state.mode || "")) ? 25 : SEARCH_CAP;
    if (g.n >= cap) return "Search limit reached for this request (" + cap + " searches). Stop searching: read 1-2 of the best result pages with web_fetch, or write the answer now and say plainly what you couldn't confirm.";
    g.n++; g.qs.push(q.slice(0, 120));
  }
  const u = guardUrl(c);
  if (u && g.bad[u]) return c.name === "web_fetch" && !g.bad["browse:" + u.slice(10)] ? "web_fetch already failed on this page (" + g.bad[u] + "). Don't retry web_fetch: call browse on the same URL once (it uses a real browser and usually gets past bot blocks), or use another source." : "This page already failed to load with both web_fetch and browse (" + g.bad[u] + "). Don't retry it: use the search snippets or a different source.";
  return null;
}
function toolNote(state, c, ok, resultText) {
  const g = state.tg = state.tg || { n: 0, qs: [], bad: {}, done: {} };
  if (ok) g.done[c.name + ":" + JSON.stringify(c.args || {})] = 1;
  const u = guardUrl(c);
  if (u && !ok) g.bad[u] = String(resultText || "error").replace(/\s+/g, " ").slice(0, 80);
  const keys = Object.keys(g.done); if (keys.length > 200) delete g.done[keys[0]];
}


// Usage report: today's free-allowance use per provider, 7-day history, and Instant answers (zero AI calls).
export async function usageReport(env, userId) {
  await usageTable(env);
  const today = usageDay();
  const since = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const rows = await all(env, "SELECT provider, day, calls, units, out FROM model_usage WHERE day >= ? AND (scope = ? OR scope = '*') ORDER BY day", since, userId).catch(() => []);
  const connected = new Set((await all(env, "SELECT provider FROM providers WHERE user_id = ?", userId).catch(() => [])).map((r) => r.provider));
  if (env.AI) connected.add("workers");
  const byP = {};
  for (const r of rows) {
    if (String(r.provider).indexOf("|") >= 0) continue; // per-model limit rows
    const p = byP[r.provider] = byP[r.provider] || { provider: r.provider, today: 0, units: 0, out: false, week: 0 };
    p.week += r.calls || 0;
    if (r.day === today) { p.today = r.calls || 0; p.units = r.units || 0; p.out = r.out === 1 || (r.out > Date.now()); }
  }
  for (const p of connected) if (!byP[p] && AUTO[p]) byP[p] = { provider: p, today: 0, units: 0, out: false, week: 0 };
  const providers = Object.values(byP).map((p) => {
    const a = AUTO[p.provider] || {};
    const neurons = !!a.neurons;
    const cap = neurons ? 10000 : (a.cap || 0);
    const used = neurons ? p.units : p.today;
    const label = (PROV_LABELS[p.provider] && PROV_LABELS[p.provider].label) || p.provider;
    return { provider: p.provider, label, today: p.today, week: p.week, used, cap, unit: neurons ? "neurons" : "calls", pct: cap && !a.paid && !a.own ? Math.min(100, Math.round(used / cap * 100)) : null, out: p.out, paid: !!a.paid, own: !!a.own, connected: connected.has(p.provider) };
  }).sort((x, y) => (y.today - x.today) || (y.week - x.week));
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); days.push({ day: d, ai: rows.filter((r) => r.day === d).reduce((s, r) => s + (r.calls || 0), 0), instant: 0 }); }
  const start = Date.parse(since + "T00:00:00Z");
  const inst = await all(env, "SELECT m.created FROM msgs m JOIN convs c ON c.id = m.conv_id WHERE c.user_id = ? AND c.updated >= ? AND m.created >= ? AND m.role = 'assistant' AND json_extract(m.content, '$.instant') IS NOT NULL", userId, start, start).catch(() => []);
  for (const r of inst) { const d = new Date(r.created).toISOString().slice(0, 10); const x = days.find((y) => y.day === d); if (x) x.instant++; }
  const t = days[days.length - 1];
  return { today: { ai: t.ai, instant: t.instant, maxed: providers.filter((p) => p.out).map((p) => p.label) }, week: { ai: days.reduce((s, d) => s + d.ai, 0), instant: days.reduce((s, d) => s + d.instant, 0) }, days, providers, resets: "Free limits reset at 00:00 UTC (4 PM Pacific)." };
}


function genericFailureLesson(tool, errTxt) {
  const e = String(errTxt || ""), t = String(tool).slice(0, 40);
  if (/401|403|unauthori[sz]ed|forbidden|sign.?in|expired/i.test(e)) return { k: "fail:" + t + ":auth", text: t + " failed (auth). The connection needs the user to sign in again. Say so instead of retrying." };
  if (/429|rate.?limit|quota|too many/i.test(e)) return { k: "fail:" + t + ":limit", text: t + " hit a rate limit. Wait, batch fewer calls, or use another source." };
  if (/404|not found|no such|does not exist/i.test(e)) return { k: "fail:" + t + ":missing", text: t + " could not find the thing. Search or list first to get the right ID." };
  if (/timeout|timed out|deadline/i.test(e)) return { k: "fail:" + t + ":timeout", text: t + " timed out. Try a smaller request." };
  if (/invalid|required|schema|bad request/i.test(e)) return { k: "fail:" + t + ":args", text: t + " got wrong arguments. Re-read the tool's schema before calling it again." };
  return { k: null, text: null };
}

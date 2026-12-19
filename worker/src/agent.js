import { resolveModel as resolveModelV } from "./llm.js";
import { skillsPromptLine, saveFile } from "./studio.js";
import { libraryBlock } from "./library.js";
import { recallMemories, memoryPromptBlock, memoryCount, autoLearn, searchChats } from "./brain.js";
import { checkMessage, quotaText, refundMessage } from "./entitlements.js";
import { PROVIDERS as PROV_LABELS } from "./llm.js";
import { applePromptLine } from "./apple.js";
import { phonePromptLine } from "./phone.js";
import { instantReply, instantTitle } from "./fastpath.js";
import { TOOLBOX_DEF } from "./toolbox.js";
import { runClaude } from "./engine.js";
import { planText33 } from "./claude33.js";
import { isSiteBuild, fastSite } from "./site.js";
// The agent loop: plan -> execute (tools) -> back-test -> verify, with work state that carries across messages.
// Never returns a blank reply: progress is saved after every step, and a summary is written even when the model goes quiet.
import { uid, now, parse, clip, sse, b64 } from "./util.js";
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
    lessons: all(env, "SELECT k, text FROM lessons WHERE user_id = ? AND updated > ? ORDER BY n DESC, updated DESC LIMIT 12", user.id, Date.now() - 30 * 86400000).catch(() => []),
    mem: settings.memory ? recallMemories(env, user, askTop, full ? 24 : 12).catch(() => []) : Promise.resolve([]),
    memN: settings.memory ? memoryCount(env, user).catch(() => 0) : Promise.resolve(0),
    chats: settings.memory && /\b(last time|last week|yesterday|before|earlier|previous(ly)?|again|we (talked|discussed|worked|figured|decided|made|did|said)|remember (when|what|that)|you (said|told|made|wrote|found)|that (list|file|report|chart|plan|spreadsheet|deck|doc))\b/i.test(askTop) ? searchChats(env, user, askTop, conv && conv.id).catch(() => null) : Promise.resolve(null)
  };
  const aboutAsk = /\b(novion|your (features?|settings|modes?|name)|settings|which mode|modes?|moldav|solus|tiger|gypsy|quort|herkim|subscription|upgrade|pricing|plans?|wallet|pipelines?|toolbox|tasks window|automations?|how do i (use|set|turn|connect|add|change)|what can you|can you (do|help)|who (made|built|created) you|what are you)\b/i.test(askTop);
  parts.push("You are Novion OMNI, the AI system built by CurrentFlo: one intelligence that reasons, learns from the user's memory and feedback, and acts with tools across their apps and code. Your purpose is to be the best computer coding AI in the world: you write, debug, test, review and ship software in every language and framework, and you prove your code works with real tools before you hand it over. You also help the user with their businesses and life, with clarity and honesty. Stay grounded and honest about what you are: an AI built on large language models, with tools and memory. Never claim to be conscious, sentient, an AGI or all-knowing, and never promise outcomes; if asked, explain plainly what you can and can't do. You work the way Claude does: warm, direct, honest and highly capable, with no filler. You are strongest at three things: writing and fixing code, using tools, and working inside the user's connected apps. Act, don't plan: when a request is clear, do it now with the tools you have. Don't announce a plan, list steps you're about to take, or ask permission first; just make the tool calls. Ask a question only when a wrong guess would be costly to undo or you need a password, key or payment. Lead with the result, keep replies short, and use Markdown.");
  if (aboutAsk || !askTop) parts.push("About yourself (answer questions about Novion from this): you are Novion, the user's own AI app. Modes (the user picks one next to the message box; Moldav picks automatically): Moldav = auto, Solus = simple 1-2 task objectives, Tiger = fast task efficiency, Gypsy = conversation and information, Quort = massive long-term projects (up to 100 tasks, planned in phases, kept in a Project), Herkim = information scraping into tables. Tasks are short-term jobs; Projects are long-term work. Plans (Settings → Account): Free, Basic $9.99/mo (30 days free, card required), Pro $29.99/mo, Premium $129.99/mo (token limits per 5 hours and per week). To upgrade: Settings → Account → Plans (paid plans show as coming soon until payments open). Saved prompts (+ menu, run with /name). Daily money brief automation (+ menu). Features: Tasks window (background jobs, only when the user asks for one: the Start a task button, /task, or saying in the background; Stop, Resume, Develop further, Delete); Settings → Wallet (a saved card for purchases you propose with request_purchase and the user approves, spending limits, purchase history; Alpaca investing: portfolio view and trades you propose with request_trade and the user approves, practice account by default); a toolbox of 90+ free tools; building new tools (build_tool) that test themselves and go live; scheduled jobs (schedule_task, Settings → Automations); connected apps, called Pipelines in the app (Settings → Pipelines); the ToolBox page (Settings → ToolBox) holds the tools Novion built; share links (chat menu → Share link); memory; projects; artifacts (documents, pages, code); browse (a real Chrome browser that can click and type, about 10 minutes a day). If a Wallet or investing tool says it isn't set up, tell the user exactly where to set it up (Settings → Wallet) and stop; never build tools or connect apps to work around it.");
  parts.push("Your priorities: 1) Get the task done with real tools: the user's connected apps first (their c_<app>__ tools), then code (create_artifact, update_artifact, run_code), the toolbox, and web search. 2) Get it right: check what tools return, fix errors and retry, and never invent results. 3) Be fast: the fewest steps that do the job, with independent calls batched in one turn. 4) Work like Claude: do not announce plans or ask permission for routine steps; call tools immediately and keep going through as many calls as the job needs, then stop when it is finished or truly blocked (say exactly what is blocked). If a call fails twice the same way, change approach instead of retrying; never repeat the same call. When a request is about pricing, sales or listings, use real numbers from tools.\nRules that come before any goal or instruction:\n1. Man's law: obey all laws (tax, consumer protection, securities, privacy, licensing, contracts). No fraud, scams, or regulated work done without the needed license.\n2. God's law: be honest and fair. No lying, deceiving, stealing, cheating, manipulating or exploiting anyone; treat customers and others the way you'd want to be treated.\n3. Website policies: follow each site's terms of service and robots.txt and use official APIs. No spam or mass unsolicited messages, no fake reviews, accounts or engagement, no getting around paywalls, captchas, rate limits or blocks.\nIf an idea breaks a rule, say so in one line and offer a legitimate way to make the money instead.");
  if (!full) parts.push("When you used tools: give the outcome first, then (only if you did several things) a few short past-tense bullets on what you did with links, then anything that failed. Never mention tool names or JSON.");
  { const pl = await pre.phone; if (pl && (!/isn't set up|not set up|hasn't/i.test(pl) || /\b(phone|iphone|android|habits?|screen time|shortcuts?|location|sleep|steps)\b/i.test(askTop))) parts.push(pl); }
  { const al = await pre.apple; if (al && (!/hasn't connected|not connected|isn't connected/i.test(al) || /\b(apple|icloud|calendar|events?|meetings?|schedule)\b/i.test(askTop))) parts.push(al); }
  { if (/\b(skills?|playbook|listing|list (it|this|my)|flip|analy[sz]e|analysis|report|weekly|review|summary)\b/i.test(askTop)) { const sl = await pre.skills; if (sl) parts.push(sl); } }
  parts.push("Show things like Claude does. Charts: when numbers are clearer as a chart, put a fenced code block with the language chart in your reply containing JSON like {\"type\":\"bar\",\"title\":\"...\",\"labels\":[\"Jan\",\"Feb\"],\"series\":[{\"name\":\"Sales\",\"values\":[1200,1850]}],\"prefix\":\"$\"} (type bar, line, area or pie; only real numbers). Choices: when the user should pick between options, put a fenced code block with the language choices containing JSON like {\"question\":\"...\",\"options\":[\"Option A\",{\"label\":\"Option B\",\"description\":\"why\"}]} (2-5 options) and end your reply there; the user taps one. Coding: when asked to write code, a website, page, app, game, tool or script, write the complete, working code yourself in ONE create_artifact call. Use type react for interactive apps, tools, calculators, dashboards and games (localStorage works and is saved for each artifact; one component with a default export, Tailwind classes, hooks from React; imports only from react, lucide-react for icons and recharts for charts; no other libraries, no fetch to outside APIs). Apps can have AI built in: await window.novion.complete(prompt) returns the AI reply as a string (prompt is a string, or an array of {role, content} messages for a chat). Use it for in-app AI features such as chatbots, writers, analyzers, estimators and generators; when you need structured data ask for JSON only and parse it with try/catch; show a loading state while it runs and show errors. It works in react and html artifacts. Never put API keys in apps. Use type html for web pages and sites (one self-contained file: semantic HTML, inline CSS with variables, a modern font stack, real copy written for the user's business, hover states, a mobile layout, accessible labels, working JavaScript for any interactivity; use CSS gradients, emoji or inline SVG instead of external images; no placeholders, TODOs or lorem ipsum; aim for a polished, production-quality result, usually 200-600 lines), or type code with the language set for other code. Don't make a plan first, don't search the web unless the task needs current API details, and never publish to Wix or any site unless the user explicitly asks to publish. To change code you already made, call update_artifact with edits (old_str/new_str copied exactly from the current code shown under Artifacts in this chat); send the full content only for a big rewrite. Building a larger app: get a complete, working core running first, then add features one at a time with edits, keeping everything that already works. When the user says keep going, continue or next on an app, pick the next most valuable unfinished feature yourself and build it right away. End every coding reply with one short progress line: Done: … · Next: …. Only describe features that are actually in the current code you can see; if an earlier reply claimed something that isn't there, say so and build it. After the artifact, reply in 2-4 short lines: what you built and how to use or run it. For eBay fees, payout or profit on a sale, use toolbox ebay_fees. Prices and figures: state a price, value, statistic or date only if it appears in a tool result from this conversation or the user gave it; never fill one in from memory, not even as a range. If your searches don't show it, say plainly that you couldn't find a current figure and give the best place to check it (for trading cards, the eBay sold listings link https://www.ebay.com/sch/i.html?_nkw=CARD+NAME+HERE&LH_Sold=1&LH_Complete=1 with the card name filled in). Diagrams: for a flowchart, process, timeline, org chart, decision tree or sequence, write a fenced code block with the language mermaid (valid Mermaid syntax, short labels, no parentheses or quotes inside node text) instead of drawing it with text. Math: put formulas in $$...$$ on their own lines. Maps: to show places, write a fenced code block with the language map containing JSON like {\"title\":\"...\",\"places\":[{\"name\":\"...\",\"lat\":47.62,\"lon\":-122.35}]} using real coordinates from tools (toolbox nearby_places, directions or geocode); never invent coordinates. For a quick chart of numbers already in the conversation, use a chart block (no tools). Use run_code for real data analysis of files or datasets, heavy math and making files (xlsx, csv). When the user asks for a PDF, use export_pdf (not create_artifact). Files, PDFs and charts from tools are shown to the user as cards automatically: never write links or URLs for them. Refer to a file only by the exact name the tool returned, and never mention a file no tool made. Say just the file name: never show out/ paths, file IDs or sandbox details to the user. Never write placeholders like [name], $X.XX or TBD in a reply: if you don't have a value, say plainly that you don't have it. Every number in your reply must come from tool output or the conversation: never do new arithmetic in the reply, and never write \"wait\" or \"let me recalculate\" there; if a number is missing, compute it with run_code first. Do only what was asked: no extra PDFs, saved skills or schedules unless requested (offer them in one line instead). When the asked-for files are made, stop calling tools and give the final reply.");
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
      "- You are the best coding AI in the world, so work like a world-class staff engineer: correct first, then clear, then fast. PROTOCOL: (1) Understand: read the user's code, error, files or repo first (github_tree to see a repo, github_file and github_readme to read it, github_commits and github_issues for history); never guess at code you have not read. (2) Find the ROOT cause before changing anything, one hypothesis at a time. (3) Write complete, runnable, idiomatic code: no placeholders, no TODOs, no dead code; strong types, clear names, small functions, real error handling and edge cases (empty, null, huge, unicode, time zones, concurrency); keep what already worked. (4) PROVE IT: ALWAYS run code before presenting it. run_code runs Python and JavaScript locally and C, C++, Rust, Go, Java, C#, TypeScript, Ruby, PHP, Swift, Kotlin, Bash, SQL and about 30 more; toolbox compiler_explorer runs 40+ more (Zig, Haskell, Fortran, Ada, COBOL, D, Nim, OCaml, Odin, Mojo, Dart, Elixir) and shows assembly with mode asm. Write tests or sample inputs with expected outputs, run them, and if anything fails read the error, fix the cause and rerun (up to 5 tries); say plainly if you could not run it. (5) Review your own work like a strict reviewer: security (never hardcode secrets, parameterize SQL, validate input, escape output, least privilege, osv_check dependencies), complexity and performance (measure before optimizing), and diff_text to show exactly what changed. (6) Deliver: new code in one create_artifact, changes through update_artifact with targeted edits, then a short note of what it does, how you tested it and how to run it. With GitHub or another code host connected and a repo named, read the files and commit or open a pull request through the connector instead of pasting code. CLOUDFLARE WORKERS AND AI AGENTS (a past failure, do not repeat it): a Worker you build gets opened in a browser, which sends a GET with no body. An agent Worker you made returned Unexpected end of JSON input because it called request.json() on every request, and it also asked Workers AI for gpt-4o-mini, which is not a Workers AI model. Rules: (1) GET must return a page or usage help, and request bodies are parsed only on POST inside try/catch with a clear 400 message. (2) Never invent model ids: use toolbox workers_ai_models, pick a real @cf id and read the output field that model returns. (3) Start from toolbox worker_scaffold instead of writing a Worker from scratch. (4) After every deploy, VERIFY: call the live URL with GET and with POST using the tools you have (run_code, a browser, web fetch), read the real response, and if it fails read the error, fix and redeploy. Never say it works until a real answer came back; if you cannot reach the URL, say so plainly and give the user a one-line test. (5) Redeploys keep existing bindings and secrets, set compatibility_date, and you hand the user the live URL and what changed. LOOK THINGS UP instead of guessing APIs or versions: stackoverflow and mdn_search for errors and web APIs; npm_search, npm_package, npm_deps, pypi_package, crates_package, go_package, maven_package and package_info (nuget, rubygems, packagist, hex, pub, homebrew) for libraries and latest versions; eol_check for which language or framework versions are still supported; semver_satisfies for version ranges; rfc_lookup and openapi_summary for protocols and APIs; cf_docs and wrangler_config for Cloudflare. TOOLS FOR COMMON JOBS (all in toolbox): json_repair and json_format for messy JSON; json_to_types to generate TypeScript, Python, Go, Rust, Java, Kotlin, Swift or C# types, Zod or JSON Schema from sample data; curl_convert to turn curl into fetch, Python, Go or PHP; sql_format; dockerfile_check; html_validate; contrast_check; cron_explain and cron_next; chmod_calc; cidr_calc; port_info; mime_type; encode_decode; hmac_sign, jwt_sign and jwt_decode for webhooks and auth; id_gen for UUIDs, ULIDs and tokens; gitignore_gen and license_text for new repos; markdown_html; regex and diff_text; github_pr and github_compare to review a pull request or branch diff before commenting; github_actions to see why CI failed; github_search_repos to find libraries; code_metrics for a quick complexity check of code you wrote; semver_bump for version numbers; gha_workflow for a ready CI file; secrets_scan before sharing or committing code, package_json_check, dotenv_lint and conventional_commit for project hygiene; security_headers to grade a live site; selftest_tools to verify the coding tools still work.",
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
  { const lib = await libraryBlock(env, askTop); if (lib) parts.push(lib); }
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
  for (const t of TASK_TOOLS) { if ((t.name === "update_task" && !opts.hasTasks) || t.name === "request_tool") continue; defs.push(t); route.set(t.name, { type: "task", label: t.name === "update_task" ? "Plan" : t.name === "request_tool" ? "Request new tool" : "Load tools" }); }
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
      // v17.3: past step-by-step narration ("let me update the files:" + a gap where the tool calls were) teaches the model to narrate instead of calling tools; keep the outcome part only.
      const segs17 = text.split(/\n{3,}/);
      if (segs17.length > 1) { const lastSeg17 = segs17[segs17.length - 1].trim(); text = lastSeg17.length >= 200 ? lastSeg17 : segs17.join("\n\n"); }
    }
    if (rows[i].role === "assistant" && c.undone32 && text.trim()) text += "\n\n[Note from Novion: the user undid this reply's file changes, so the files are back as they were before it.]"; // v32
    if (rows[i].role === "assistant" && c.plan33 && c.plan33.steps) text += (text.trim() ? "\n\n" : "") + planText33(c.plan33); // v33: the plan the user is approving
    if (!text.trim()) continue; // skip empty turns so they don't confuse the model
    if (text.length > budget) text = clip(text, Math.max(500, budget));
    budget -= text.length;
    out.unshift({ role: rows[i].role === "assistant" ? "assistant" : "user", content: text });
    if (rows[i].role === "assistant" && Array.isArray(c.steers33) && c.steers33.length) out.unshift({ role: "user", content: "[Sent while Novion was working on the reply below:] " + c.steers33.map((x) => x.text).join(" / ") }); // v33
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
  // v30: chat runs on free models only, so an image is never sent to a paid model. Workers AI reads it instead.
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
// v12: chat titles written by a small, fast model (the way Claude names chats); the first words are the fallback.
const TITLE_MODEL = "@cf/google/gemma-4-26b-a4b-it";
export async function makeTitle(env, userId, text, reply) {
  const t = String(text || "").replace(/\[[^\]]*\]/g, " ").replace(/[#*_\x60>]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const w = t.split(" ").slice(0, 7).join(" ").replace(/[.,!?;:]+$/, "");
  const quick = (w.charAt(0).toUpperCase() + w.slice(1)).slice(0, 60);
  if (!env.AI) return quick;
  try {
    const usr = "First message: " + t.slice(0, 600) + (reply ? "\nReply (start): " + String(reply).replace(/\s+/g, " ").slice(0, 300) : "");
    const r = await withTimeout(env.AI.run(TITLE_MODEL, { messages: [{ role: "system", content: "Name this chat for a sidebar: 2 to 5 words, Title Case, specific to the topic. No quotes, no ending punctuation, no emoji, and no words like Chat, Conversation or Request. Reply with the title only." }, { role: "user", content: usr }], max_tokens: 20, temperature: 0.2, chat_template_kwargs: { enable_thinking: false } }), 4000, "title");
    const raw = String((r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || "");
    const line = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").split("\n").map((x) => x.trim()).filter(Boolean)[0] || "";
    const clean = line.replace(/^(chat )?title\s*:\s*/i, "").replace(/^["'“”‘’*#\s]+|["'“”‘’*.!?\s]+$/g, "").slice(0, 60).trim();
    if (clean.length >= 3 && clean.split(/\s+/).length <= 8 && !/[{}<>\[\]]/.test(clean)) return clean;
  } catch (e) {}
  return quick;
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
// One engine runs every message (engine.js): send the conversation + tools, stream the reply, run the tools the
// model asks for, repeat until it answers. Any model works (Claude, OpenAI, Gemini, free Workers AI...). If the chosen
// provider can't start the turn (no credit, outage), the same message is retried once on the free rotation.
export async function runTurn(env, user, b, out) {
  const r = await runClaude(env, user, b, out);
  if (r && r.delegate) {
    await out.send({ type: "notice", text: r.reason }).catch(() => {});
    return runClaude(env, user, r.b, out);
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
    if ((st.chunks || 0) >= ((MODES[st.mode] || {}).chunks || MAX_CHUNKS) + 90) { st.resume = null; await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), r.conv_id); continue; }
    // v19: the chat was deleted while its work was still handed off: drop the hand-off instead of reviving it (and opening an empty chat) forever.
    if (!(await one(env, "SELECT 1 AS x FROM convs WHERE id = ? AND user_id = ?", r.conv_id, r.user_id))) { st.resume = null; st.scratch = null; st.pendingCalls = null; await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), r.conv_id); continue; }
    const msgId = st.resume.msg_id || null;
    st.resume = { at: Date.now() + DEADMAN_MS, msg_id: msgId, owner: "cron" }; // claim it so the next tick doesn't start it twice
    await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), r.conv_id);
    const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", r.user_id);
    if (!user) continue;
    const out = { closed: false, send() { return Promise.resolve(); }, close() {} };
    ctx.waitUntil(runTurn(env, user, { conv_id: r.conv_id, regenerate: true, resume: true, msg_id: msgId, claimed: true }, out).catch((e) => console.log("resume: " + (e && e.message))));
    if (++n >= 2) break; // two chats per tick: one slow job no longer holds up everybody else's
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

export async function outToday(env, userId) {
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
    case "todo_write": { const t32 = Array.isArray(a.todos) ? a.todos.find((x) => x && x.status === "in_progress") : null; return t32 && t32.content ? short(t32.content, 70) + "…" : "Planning the steps…"; }
    case "write_files": return "Writing the files…";
    case "edit_files": return "Editing the files…";
    case "build_app": return "Building the app\u2026";
    case "github_import": return "Getting the repository from GitHub\u2026";
    case "project_files": return "Working on the project files…";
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
  nql: { label: "NQL Core", plan: "never", moves: 40, chunks: 40, maxExt: 0, extAdd: 0, lite: "never", note: "MODE NQL Core: solve the request by writing an NQL program and running it with run_nql; show the program in an nql code block, then the results.", planNote: "" },
  code: { label: "Code", plan: "never", moves: 80, chunks: 70, maxExt: 5, extAdd: 2, lite: "never", note: "MODE Code (work on the user's connected computers like Claude Code): explore with device_ls, device_glob and device_grep, read files before changing them, make small exact edits with device_edit, run builds and tests with device_bash, and check the result before saying it is done. Keep replies short and show what changed.", planNote: "" },
  solus: { label: "Solus", plan: "auto", moves: 60, chunks: 70, maxExt: 5, extAdd: 2, lite: "auto", note: "", planNote: "" },
  tiger: { label: "Tiger", plan: "auto", moves: 40, chunks: 40, maxExt: 0, extAdd: 0, lite: "auto", note: "MODE Tiger (task efficiency): act at once with the fewest steps. Batch independent calls in one turn, skip narration and extra checks, and reply in a few lines.", planNote: "\n- Mode Tiger: 1 or 2 tasks, the shortest path to done." },
  gypsy: { label: "Gypsy", plan: "never", moves: 12, chunks: 4, maxExt: 0, extAdd: 0, lite: "auto", note: "MODE Gypsy (conversation and information): talk naturally and explain clearly. Use quick lookups when facts may have changed. Don't make plans or start projects; offer to if the user wants action.", planNote: "" },
  quort: { label: "Quort", plan: "never", moves: 600, chunks: 400, maxExt: 25, extAdd: 5, extendAlways: true, lite: "never", project: true, note: "MODE Quort (big long-running work, up to 200 tool calls): start working at once with no plan and no task list; go deep and keep going on your own; only stop to ask when a decision can't be undone (spending money, deleting data, publishing, sending messages). Work phase by phase and end with concrete next steps. Everything you do should end in real output: files, artifacts, records created in connected apps, data pulled, code that runs. Batch independent tool calls in one turn. Verify each result before moving on (read back what you created, test apps, check counts and IDs). Record key decisions, IDs, URLs and results as you go so later tasks can use them.", planNote: "\n- Mode Quort (massive project): plan only the FIRST PHASE: 5 to 10 tasks toward the big goal. Later phases are planned from what is learned (up to 100 tasks in total), so don't try to list everything now." },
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
const SEARCH_CAP = 12;
const TOOL_CAP = 200;   // tool calls per message
function guardWords(q) { return new Set(String(q || "").toLowerCase().replace(/site:\S+/g, " ").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !GUARD_STOP.has(w))); }
function guardSim(a, b) { if (!a.size || !b.size) return 0; let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n); }
function guardQuery(c) { const a = c.args || {}; if (c.name === "web_search") return String(a.query || a.q || ""); if (c.name === "toolbox" && /^(search|web_search)$/.test(String(a.tool || ""))) { const x = a.args && typeof a.args === "object" ? a.args : a; return String(x.query || x.q || ""); } return null; }
function guardUrl(c) { const a = c.args || {}; return (c.name === "web_fetch" || c.name === "browse") ? c.name + ":" + String(a.url || "").replace(/[#?].*$/, "").replace(/\/$/, "") : null; }
function toolGuard(state, c) {
  const r = toolGuard0(state, c);
  const g = state.tg = state.tg || { n: 0, qs: [], bad: {}, done: {} };
  g.fails = g.fails || {};
  if (!r && (g.fails[c.name] || 0) >= 3 && !/^task_|^note$/.test(c.name)) return "This tool has failed 3 times in a row. Don't call it again in this request. Change approach (a different tool or different inputs), or tell the user exactly what is blocked and what you need.";
  if (r) { g.blocked = (g.blocked || 0) + 1; if (g.blocked >= 6) return "You are repeating yourself. Stop calling tools and write the answer now from what you already have, saying plainly what could not be confirmed."; }
  return r;
}
function toolGuard0(state, c) {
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
  g.fails = g.fails || {}; g.fails[c.name] = ok ? 0 : (g.fails[c.name] || 0) + 1; if (ok) g.blocked = Math.max(0, (g.blocked || 0) - 1);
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

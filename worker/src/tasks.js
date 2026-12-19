// Work plans for multi-step jobs: plan -> execute -> verify, with state that carries across messages.
// Each conversation keeps a work_state row: the goal, the task list, known facts (IDs, URLs) and a short action log,
// so "keep developing it" picks up exactly where the last turn stopped.
import { parse, clip, now } from "./util.js";
import { one, run } from "./db.js";
import { firstJson } from "./llm.js";

let ready = false;
export async function ensureWorkTable(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS work_state (conv_id TEXT PRIMARY KEY, user_id TEXT, data TEXT, updated INTEGER)");
  ready = true;
}

export function emptyState() { return { goal: "", tasks: [], done: [], facts: {}, log: [], apps: [], rounds: 0 }; }

export async function loadState(env, userId, convId) {
  await ensureWorkTable(env);
  const r = await one(env, "SELECT data FROM work_state WHERE conv_id = ? AND user_id = ?", convId, userId);
  return Object.assign(emptyState(), parse(r && r.data, {}));
}

export async function saveState(env, userId, convId, st) {
  await ensureWorkTable(env);
  st.log = (st.log || []).slice(-16);
  st.done = (st.done || []).slice(-30);
  await run(env, "INSERT INTO work_state (conv_id, user_id, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(conv_id) DO UPDATE SET data = excluded.data, updated = excluded.updated", convId, userId, JSON.stringify(st), now());
}

export function openTasks(st) { return (st.tasks || []).filter((t) => t.status !== "done"); }

// Text block the agent sees in its system prompt.
export function stateBrief(st) {
  const lines = [];
  if (st.goal) lines.push("Goal: " + st.goal);
  if (st.done && st.done.length) lines.push("Finished earlier: " + st.done.slice(-12).join("; "));
  const keys = Object.keys(st.facts || {});
  if (keys.length) lines.push("Known facts (reuse these, never ask the user for them again):\n" + keys.map((k) => "- " + k + ": " + st.facts[k]).join("\n"));
  if (st.log && st.log.length) lines.push("Recent actions:\n" + st.log.slice(-8).map((l) => "- " + (l.ok ? "ok " : "FAILED ") + l.tool + (l.brief ? " -> " + clip(l.brief, 160) : "")).join("\n"));
  return lines.join("\n");
}

const ACTION = /\b(build|create|make|develop|keep|continue|resume|carry on|go on|update|add|set ?up|deploy|design|launch|fix|improve|finish|publish|generate|write|edit|change|redo|next|expand|brand|upload|install|connect|migrate|import|organi[sz]e|clean|automate|find|research|plan|schedule|send|draft|analy[sz]e|compare|scrape|list|track|book|post|email|summari[sz]e|translate|calculate|convert|price|audit|review|optimi[sz]e|market|sell)\b/i;

export function wantsPlan(ask, st, appNames) {
  const a = String(ask || "").trim();
  if (!a) return false;
  const words = a.split(/\s+/).length;
  const namesApp = appNames.some((n) => new RegExp("\\b" + n.replace(/[^\w ]/g, "") + "\\b", "i").test(a));
  if (/^(continue|keep going|go on|next|carry on|resume|do it|yes|go|proceed|ok|okay)[.!]*$/i.test(a) && (openTasks(st).length || st.goal)) return true;
  if (ACTION.test(a) && (words >= 6 || namesApp || (!!st.goal && /\b(continue|keep|next|resume|go on|carry on)\b/i.test(a)))) return true;
  // Short or simple requests run directly, without a separate planning call.
  if (words < 14 || /^(hi|hey|hello|yo|thanks|thank you|lol|ok|okay|cool|nice)\b/i.test(a)) return false;
  if (/\?\s*$/.test(a) && words < 25 && /^(what|who|when|where|why|which|is|are|was|were|does|do|did|can|could|should|would|will|how (much|many|long|old|far))\b/i.test(a)) return false;
  return true;
}

export const PLANNER = [
  "You are the planning step of Novion, an AI agent that works with tools (web search, artifacts, and connected apps such as Wix).",
  "Break the user's request into a short ordered work plan that the agent will carry out right now with its tools.",
  "Novion's focus is code and tools: build working things, always within the law, honesty and fairness, and each website's terms. For open-ended requests, plan toward the most useful working result. Never plan spam, fake reviews/accounts, scraping that a site forbids, or anything deceptive.",
  "Rules:",
  "- Plan ONLY what the user asked for. Never add extra tasks they didn't ask for (no portfolio checks, weather, schedules, app connections, follow-up research). Several quick questions = one task per question, nothing more.",
  "- 1 to 3 tasks, usually 2: only the one or two MAIN things to get done right now. Each task is a big outcome that can take many tool calls (research, build, check). Never list small steps, never split research into one task per item, and never add a separate 'verify' or 'summarize' task; checking is part of each task.",
  "- Be thorough inside each task (complete content, polish, checks) while keeping the list short. Later steps come after these are done.",
  "- Research: one task per topic (e.g. 'Research PSA, BGS, SGC and CGC prices'), never separate search and fetch tasks; the agent runs independent lookups in parallel in one turn.",
  "- For each task, \"tool\" is the exact name of the listed tool that will do it (or empty for pure writing/thinking).",
  "- If NO listed tool can do a task (not web_search, web_fetch, create_artifact, generate_image, a connector tool or a custom tool), set \"tool\" to \"NEW: snake_case_name\" and add \"new_tool\": {\"purpose\": \"what it does\", \"how\": \"service/API, inputs, outputs\"}. If an app the user could connect would do it, plan a connect_app task instead.",
  "- If the user asks to build a new tool, the first task uses build_tool (read-only tools that pass their test go live automatically), then use it.",
  "- If the user asks what tools or capabilities Novion needs, plan one task with tool capability_review, then one task to recommend and set up the top items.",
  "- Order: gather context first (find the site/record, read its current state), then make the changes, then a final task that verifies the result with a read-only check.",
  "- If an earlier plan has unfinished tasks and the user says continue / keep going / keep developing, carry those forward first, then add the next most valuable improvements so the work keeps moving.",
  "- Use the known facts (IDs, URLs, names) instead of planning to ask for them.",
  "- Never plan a task that only asks the user questions. Decide missing details yourself (business idea, name, audience, copy, design, pricing, structure) and plan the real work. The only exception: a password, API key or payment the agent cannot get.",
  "- If the user says you are in control, take full ownership: pick the strongest option and build it.",
  "- If the message is just chat or a simple question, return {\"tasks\":[]}.",
  "Reply with JSON only, no prose: {\"goal\":\"one line\",\"tasks\":[{\"title\":\"imperative, under 12 words\",\"tool\":\"tool name, NEW: name, or empty\",\"check\":\"how we will know it worked\",\"new_tool\":{\"purpose\":\"only when tool is NEW\",\"how\":\"...\"}}]}",
].join("\n");

export const VERIFIER = [
  "You review an AI agent's work against its plan. You get the plan and the log of tool calls with their results.",
  "Decide each task's real status from the evidence only: done (a tool result shows it worked), failed (a tool errored and it was not fixed), blocked (waiting for the user's approval or input), or todo (not attempted).",
  "A task whose note says it needs a new tool stays blocked until that tool exists.",
  "Then list up to 4 concrete follow-up tasks that would move the user's goal forward the most next (things the agent can do with its tools, not questions for the user).",
  "Reply with JSON only: {\"tasks\":[{\"id\":\"t1\",\"status\":\"done|failed|blocked|todo\",\"note\":\"under 15 words\"}],\"next\":[\"short task title\"]}",
].join("\n");

export function planInput(ask, st, toolNames, lastAnswer) {
  const parts = ["User's message:\n" + clip(ask, 3000)];
  const brief = stateBrief(st);
  if (brief) parts.push("Work so far in this chat:\n" + brief);
  const open = openTasks(st);
  if (open.length) parts.push("Unfinished tasks from the last plan:\n" + open.map((t) => "- " + t.title + " (" + t.status + (t.note ? ": " + t.note : "") + ")").join("\n"));
  if (st.next && st.next.length) parts.push("Suggested next steps from last time: " + st.next.join("; "));
  if (lastAnswer) parts.push("Agent's last reply (excerpt):\n" + clip(lastAnswer, 1200));
  parts.push("Tools available: " + toolNames.join(", "));
  return parts.join("\n\n");
}

export function parsePlan(text) {
  const j = firstJson(text) || {};
  const tasks = (Array.isArray(j.tasks) ? j.tasks : []).slice(0, 10).map((t, i) => ({
    id: "t" + (i + 1),
    title: clip(String((t && (t.title || t.task)) || t || "").trim(), 120),
    tool: String((t && t.tool) || "").slice(0, 60),
    check: clip(String((t && (t.check || t.done_when)) || ""), 160),
    status: "todo", note: "",
    newTool: t && /^NEW[:\s]/i.test(String(t.tool || "")) ? { name: String(t.tool).replace(/^NEW[:\s]+/i, "").trim().replace(/[^\w]+/g, "_").slice(0, 40), purpose: clip(String((t.new_tool && t.new_tool.purpose) || t.title || ""), 300), how: clip(String((t.new_tool && t.new_tool.how) || ""), 300) } : null,
  })).filter((t) => t.title);
  return { goal: clip(String(j.goal || ""), 200), tasks };
}

export function planPrompt(st) {
  return [
    "WORK PLAN for this turn (you are executing it now):",
    (st.goal ? "Goal: " + st.goal + "\n" : "") + st.tasks.map((t) => "- [" + t.id + "] " + t.title + (t.check ? "  (check: " + t.check + ")" : "") + "  — " + t.status).join("\n"),
    "How to execute, like a careful engineer:",
    "1. Work in long, focused stretches like a senior engineer: go task after task without stopping to report. When tool calls don't depend on each other, make several in the same turn. A task ticks off by itself when its planned tool succeeds; call update_task only for failed/blocked tasks or tasks done another way, and always batch it with your next real tool call, never in a turn of its own. Keep narration to a line; write the full summary only when the whole plan is done.",
    "2. After any change (create, upload, update, deploy), back-test it: run a read-only check (fetch the page, read the record, get the site context) and look at the result before calling update_task(id, \"done\", note).",
    "3. If a tool fails, read the error, fix the arguments and retry once or twice with a different approach. If it still fails, update_task(id, \"failed\", reason) and move on to the next task.",
    "4. If an action is waiting for the user's approval, mark that task blocked and continue with tasks that do not depend on it.",
    "5. Reuse the known facts above. Never ask the user for an ID or URL you already have, and don't stop to ask questions: make the call yourself and note it.",
    "6. Large content (site code, long files): split it across several tool calls so no single call's arguments are huge.",
    "7. If a task needs a capability none of your tools have, call request_tool (name, purpose, how, task_id) instead of faking it or giving up, then keep going with the other tasks.",
    "8. Finish with a short summary: what was done (with links), what is left, and the next step you recommend.",
  ].join("\n");
}

export function applyTaskUpdate(st, id, status, note) {
  const t = (st.tasks || []).find((x) => x.id === id) || (st.tasks || []).find((x) => x.title.toLowerCase() === String(id).toLowerCase());
  if (!t) return null;
  if (["todo", "doing", "done", "failed", "blocked"].includes(status)) t.status = status;
  if (note) t.note = clip(String(note), 160);
  return t;
}

export function parseVerdict(st, text) {
  const j = firstJson(text) || {};
  for (const v of Array.isArray(j.tasks) ? j.tasks : []) if (v && v.id) applyTaskUpdate(st, String(v.id), String(v.status || ""), v.note);
  st.next = (Array.isArray(j.next) ? j.next : []).map((x) => clip(String(x), 120)).filter(Boolean).slice(0, 4);
}

// Moves finished tasks into the done list once a plan is wrapped up.
export function archiveDone(st) {
  for (const t of st.tasks || []) if (t.status === "done" && !st.done.includes(t.title)) st.done.push(t.title);
}

// Pulls IDs and links out of tool calls so later turns can reuse them.
const FACT_KEYS = /^(siteId|metaSiteId|msid|jobId|templateId|siteName|displayName|siteUrl|url|viewUrl|editorUrl|editUrl|previewUrl|dashboardUrl|publishedUrl|liveUrl|revisionId|headRevisionId|uploadId|domain|collectionId|productId|pageId|blogId|formId)$/;
const DOC_URL = /dev\.wix\.com\/docs|support\.wix\.com|wix\.com\/(mcp|docs)|static\.wixstatic\.com\/media.*\.(svg)$|schema\.org|w3\.org|googleapis\.com\/css|fonts\.g/i;

export function harvestFacts(st, toolLabel, args, text) {
  const facts = st.facts || (st.facts = {});
  const add = (k, v) => {
    if (v == null) return;
    v = String(v);
    if (!v || v.length > 300) return;
    if (/url/i.test(k) && (!/^https?:\/\//.test(v) || DOC_URL.test(v))) return;
    delete facts[k]; facts[k] = v;
  };
  if (args && typeof args === "object") for (const k of Object.keys(args)) if (FACT_KEYS.test(k) && typeof args[k] === "string" && !/url/i.test(k)) add(k, args[k]);
  const s = String(text || "");
  let j = null;
  if (/^\s*[\[{]/.test(s)) { try { j = JSON.parse(s); } catch { j = null; } }
  if (j) {
    const walk = (o, d) => {
      if (!o || typeof o !== "object" || d > 4) return;
      if (Array.isArray(o)) { o.slice(0, 3).forEach((x) => walk(x, d + 1)); return; }
      for (const k of Object.keys(o)) {
        const v = o[k];
        if ((typeof v === "string" || typeof v === "number") && FACT_KEYS.test(k)) add(k, v);
        else if (v && typeof v === "object") walk(v, d + 1);
      }
    };
    walk(j, 0);
  }
  const sid = s.match(/\b(?:meta)?site[_ ]?id\b["'\x60*\s:=]+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  if (sid) add("siteId", sid[1]);
  const urls = (s.match(/https?:\/\/[^\s"'\x60<>)\]]+/g) || []).filter((u) => !DOC_URL.test(u) && !/\.(png|jpe?g|gif|webp|css|js)(\?|$)/i.test(u));
  for (const u of urls.slice(0, 4)) {
    let key = "link";
    if (/editor|edit/i.test(u)) key = "editorUrl";
    else if (/dashboard|manage\.wix/i.test(u)) key = "dashboardUrl";
    else if (/wixsite\.com|wixstudio\.io|\.wix\.(site|com)\/|preview/i.test(u)) key = "siteUrl";
    else continue;
    add(key, u.replace(/[.,;]+$/, ""));
  }
  // Keep the newest 24 facts.
  const keys = Object.keys(facts);
  for (const k of keys.slice(0, Math.max(0, keys.length - 24))) delete facts[k];
}

export const TASK_TOOLS = [
  {
    name: "update_task",
    description: "Update a task in the current work plan. Call with status 'doing' when you start a task, and 'done' only after you checked the result. Use 'failed' or 'blocked' with a short note when it cannot be finished.",
    parameters: { type: "object", properties: { id: { type: "string", description: "Task id such as t1" }, status: { type: "string", enum: ["doing", "done", "failed", "blocked"] }, note: { type: "string", description: "Short result or reason" } }, required: ["id", "status"] },
  },
  {
    name: "request_tool",
    description: "Ask the user to approve building a new tool when none of your tools can do a task (a new API integration, scraper, calculator, workflow). The user gets a Build button. Never fake the result of a missing tool.",
    parameters: { type: "object", properties: { name: { type: "string", description: "snake_case tool name" }, purpose: { type: "string", description: "What the tool does" }, how: { type: "string", description: "Service or API to use, inputs and outputs" }, task_id: { type: "string", description: "Task in the plan that needs it" } }, required: ["name", "purpose"] },
  },
  {
    name: "load_tools",
    description: "Load more tools from a connected app when the tool you need is not in your list. Pass the app name and what you need to do.",
    parameters: { type: "object", properties: { app: { type: "string" }, need: { type: "string" } }, required: ["app"] },
  },
];

// Connector-specific guidance, keyed by directory preset.
export const PLAYBOOKS = {
  github: [
    "GitHub playbook (the user connected GitHub):",
    "- Find the repo: use owner/repo if given; otherwise get_me, then search_repositories with user:<login> and the name.",
    "- Read before you edit: get_file_contents for every file you'll change, plus the files around it (imports, config, tests). Use search_code to find where something lives. Match the repo's existing style.",
    "- Change code on a new branch: create_branch from the default branch named novion/<short-topic>, then push_files with ALL changed files in ONE commit (complete file contents, clear commit message).",
    "- Open a pull request with create_pull_request: a clear title, and a body with what changed, why, and how to test it. Reply with the PR link and a 2-3 line summary.",
    "- Never push to the default branch, merge, close or delete anything unless the user explicitly asks.",
    "- Questions about a codebase: search_code and get_file_contents, then answer with file paths and the relevant lines."
  ],
  wix: [
    "Wix playbook:",
    "- NEW WEBSITE: write the complete page, then call publish_website(name, html) once; it creates the site, hosts and publishes it, and returns the live URL. To edit it later call publish_website again with site_id. (Manual fallback only if publish_website is missing:)",
    "  1) ExecuteWixAPI with code: async function run() { return wix.request({ scope: 'account', method: 'POST', url: 'https://www.wixapis.com/headless-business-setup/v1/headless-business/provision', body: { origin: 'agent', newMetasite: { namingStrategy: { metaSiteName: 'short-site-name' } }, synchronousSteps: ['SET_METASITE_NAME', 'CONFIGURE_HEADLESS_APP'] } }); } (add reason; if it insists on a siteId, pass any siteId you know). The result's metaSiteId is the new siteId.",
    "  2) UploadHeadlessWebsiteFiles ONCE with siteId, replaceAll: true, prepare: false, siteAccess: 'MCP only', agentIdentity: 'Novion', reason, and files = '=== FILE: index.html ===' followed by the complete page: one polished, responsive file with inline <style> and <script>, real copy for this business, sections the user asked for, no external images (CSS gradients, shapes and emoji instead).",
    "  3) Reply with the live URL from the upload result. Never use SearchSiteTemplates or CreateSiteFromTemplate for coded sites (template sites have no file hosting), and don't search the web or Wix docs for this.",
    "- Call WixREADME once at the start of any Wix work in a conversation (it explains the other tools).",
    "- Existing site: get its siteId with ListWixSites (or reuse the siteId in Known facts), then GetSiteContext to see what is there before changing anything.",
    "- Coded site (landing page, single-page app, custom site): StartDeployWebsite returns the build guide; write the files, then UploadHeadlessWebsiteFiles. Keep each upload call modest; split big sites across several calls. Use the same siteId to update it later.",
    "- Business features (store, bookings, events, blog, menus, members): StartHeadlessBuild, then ExecuteWixAPI with methods found via SearchWixRESTDocumentation / ReadFullDocsArticle.",
    "- Content and data changes (products, posts, collections, settings): SearchWixRESTDocumentation -> ReadFullDocsArticle -> ExecuteWixAPI with siteId.",
    "- Images: UploadImageToWixSite (pass imageUrls of images you generated or found).",
    "- After every change, verify with GetSiteContext or a read query through ExecuteWixAPI, and give the user the site and editor links.",
  ].join("\n"),
  cloudflare: [
    "Cloudflare playbook (the user connected Cloudflare; work like a senior Cloudflare engineer):",
    "- Tools: search finds API endpoints by running JS over the OpenAPI spec (spec.paths); execute runs JS that calls cloudflare.request({method, path, query, body, contentType}) with accountId in scope; docs searches the documentation. Search first when you are not sure of a path or body, then execute. Code must be an async arrow function that returns a SMALL result (counts, names, ids, short excerpts), never whole scripts or big lists.",
    "- Look before you change: read the worker's settings (GET /accounts/{accountId}/workers/scripts/{name}/settings: bindings, compatibility date and flags), its versions, and its current code (GET /workers/scripts/{name} returns multipart with one part per module). For D1 read the schema (sqlite_master or PRAGMA table_info) before writing SQL. Never guess names, IDs or columns.",
    "- Edit existing code with exact-match patches: take the current module text, assert the anchor you replace appears exactly once (stop and report if it does not), replace it, and leave every other module byte-for-byte unchanged. Never rewrite a file from memory.",
    "- Deploy a worker: PUT /accounts/{accountId}/workers/scripts/{name} with FormData: a metadata part (JSON: main_module, compatibility_date, compatibility_flags, usage_model, bindings or keep_bindings) and one part per module with its filename. JS modules use type application/javascript+module; html, css and txt files imported as text use text/plain. A PUT replaces the whole script, so re-send EVERY module, not only the changed one. Secret values cannot be read back, so list their types in keep_bindings (for example secret_text) instead of re-declaring them.",
    "- Cron triggers, routes, custom domains and secrets are separate resources (/schedules, /routes or /domains, /secrets): a script PUT does not remove cron triggers, and secrets are set with PUT .../secrets. Never print a secret or put a key in code; read it from env.",
    "- After every deploy verify: re-read the settings (binding names unchanged), re-download the code and confirm your change is in it, hit the worker URL or a health route if there is one, then report what changed and how to roll back (the previous version id from GET .../versions). If a deploy fails, read errors[0].message, fix the cause and retry; look up unfamiliar error codes with the docs.",
    "- Workers code: ES modules with export default { async fetch(request, env, ctx) {...}, async scheduled(event, env, ctx) {...} }; use ctx.waitUntil for work after the response; use Web APIs (fetch, Request, Response, crypto.subtle, URL, streams); Node APIs need the nodejs_compat flag; set compatibility_date to a recent date. Return proper status codes, catch errors, and never leak stack traces to users.",
    "- Pick storage by job: D1 for relational data (prepared statements with .bind(), db.batch() for several writes, indexes on filtered columns, CREATE TABLE IF NOT EXISTS migrations), KV for read-heavy config and cache (eventually consistent), R2 for files and objects, Durable Objects for per-entity state, coordination and websockets, Queues for background jobs, Workflows for durable multi-step jobs with retries, Workers AI (env.AI.run) for models, Vectorize for embeddings, Hyperdrive for an existing Postgres or MySQL, Browser Rendering for headless Chrome.",
    "- Limits and prices change: for CPU time, memory, subrequests, sizes or request limits, check the docs (toolbox cf_docs, or the docs tool) instead of quoting numbers from memory. Keep subrequests per invocation low, cache what you can, and batch D1 and AI calls.",
    "- New project: give the user a wrangler.jsonc (toolbox wrangler_config builds one), the worker code, and the deploy command (npx wrangler deploy). Account-level change: use the API through execute. Questions about how something works: cf_docs {product, query} first, then answer with the exact snippet.",
  ].join("\n"),
};

// Tools always offered for big connectors (others load on demand or by relevance).
export const CORE_TOOLS = {
  currentflo: ["crm_summary", "search_contacts", "get_contact", "create_contact", "update_contact", "log_activity", "list_follow_ups", "lead_inbox", "import_lead"],
  github: ["get_me", "search_repositories", "get_file_contents", "search_code", "list_branches", "create_branch", "push_files", "create_or_update_file", "create_pull_request", "list_pull_requests", "pull_request_read", "list_commits", "list_issues", "issue_read", "create_issue", "add_issue_comment"],
  wix: ["WixREADME", "ListWixSites", "GetSiteContext", "SearchWixRESTDocumentation", "ReadFullDocsArticle", "ExecuteWixAPI", "StartDeployWebsite", "UploadHeadlessWebsiteFiles", "StartHeadlessBuild", "UploadImageToWixSite", "ManageWixSite"],
  cloudflare: ["search", "execute", "docs", "whoami"],
};

// Puts connector work into a project automatically (creating one the first time), keeps a work log file in it,
// and adds one memory line so other chats know about it.
export async function linkProject(env, user, conv, st) {
  const f = st.facts || {};
  let created = false, name = "", pid = conv.project_id;
  if (!pid) {
    name = String(f.displayName || f.siteName || st.goal || "Novion project").replace(/\s+/g, " ").trim().slice(0, 60);
    const ex = await one(env, "SELECT id FROM projects WHERE user_id = ? AND name = ?", user.id, name);
    if (ex) pid = ex.id;
    else {
      pid = "p_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14);
      await run(env, "INSERT INTO projects (id, user_id, name, description, instructions, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)", pid, user.id, name, ("Auto-created by Novion from " + (st.apps || []).join(", ") + " work.").slice(0, 500), "", now(), now());
      created = true;
      await run(env, "INSERT INTO memories (id, user_id, content, created) VALUES (?, ?, ?, ?)", "m_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14), user.id, ("Working on the project \"" + name + "\" in " + (st.apps || []).join(", ") + (f.siteUrl ? " (site: " + f.siteUrl + ")" : "") + ".").slice(0, 500), now()).catch(() => {});
    }
    await run(env, "UPDATE convs SET project_id = ? WHERE id = ? AND user_id = ?", pid, conv.id, user.id);
    conv.project_id = pid;
  } else {
    const p = await one(env, "SELECT name FROM projects WHERE id = ?", pid);
    name = p ? p.name : "";
  }
  const title = conv.title && conv.title !== "New chat" ? conv.title : name;
  const log = ["# Work log: " + title, "", "Updated " + new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", "", stateBrief(st), "", "## Current plan"]
    .concat((st.tasks || []).map((t) => "- [" + (t.status === "done" ? "x" : " ") + "] " + t.title + " (" + t.status + (t.note ? ": " + t.note : "") + ")"));
  if (st.next && st.next.length) log.push("", "## Suggested next", ...st.next.map((x) => "- " + x));
  const fid = "pf_" + conv.id;
  await run(env, "DELETE FROM project_files WHERE id = ?", fid);
  await run(env, "INSERT INTO project_files (id, project_id, user_id, name, content, created) VALUES (?, ?, ?, ?, ?, ?)", fid, pid, user.id, ("Work log - " + title).slice(0, 120), log.join("\n").slice(0, 15000), now());
  await run(env, "UPDATE projects SET updated = ? WHERE id = ?", now(), pid);
  return { id: pid, name, created };
}

// Records a request for a new tool (deduped by name) and blocks the task that needs it.
export function addToolRequest(st, r, taskId) {
  const name = String(r.name || "new_tool").replace(/[^\w]+/g, "_").slice(0, 40) || "new_tool";
  st.toolRequests = (st.toolRequests || []).filter((x) => x.name !== name).slice(-6);
  const req = { name, purpose: clip(String(r.purpose || ""), 300), how: clip(String(r.how || ""), 300), task: taskId || "" };
  st.toolRequests.push(req);
  if (taskId) applyTaskUpdate(st, taskId, "blocked", "needs new tool: " + name);
  return req;
}

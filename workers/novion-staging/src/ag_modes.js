// Split out of agent.js. Behaviour unchanged.
import { now } from "./util.js";
import { one } from "./db.js";
import { DIRECTORY } from "./mcp.js";
import { openTasks } from "./tasks.js";

const AMBIG_APPS = new Set(["shop", "close", "box", "make", "hive", "moda", "wonder", "jam", "hex", "render", "railway", "gamma", "neon", "omni analytics", "adobe", "otto travel", "postman", "resend", "buffer", "granola", "miro", "wise", "bitly", "exa", "apify", "prisma", "stytch", "egnyte", "context7", "deepwiki", "gitmcp", "audioscrape", "daloopa", "eulerian", "theysaid", "orshot", "goodnotes", "tally", "softr", "attio", "zapier", "linear", "slack", "notion", "square", "zoom", "ramp", "mercury", "sentry", "canva", "vercel", "figma", "plaid developer tools", "intercom", "hugging face", "lovable", "netlify", "tavily", "firecrawl", "bright data", "zillow", "instacart", "kiwi.com", "datadog", "vanta", "grafana", "mixpanel", "amplitude", "docusign", "airtable", "dropbox", "klaviyo", "semrush", "ahrefs", "xero"]);

export function appsMentioned(text) {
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

export const MODES = {
  solus: { label: "Solus", plan: "auto", moves: 60, chunks: 70, maxExt: 5, extAdd: 2, lite: "auto", note: "", planNote: "" },
  tiger: { label: "Tiger", plan: "auto", moves: 40, chunks: 40, maxExt: 0, extAdd: 0, lite: "auto", note: "MODE Tiger (task efficiency): act at once with the fewest steps. Batch independent calls in one turn, skip narration and extra checks, and reply in a few lines.", planNote: "\n- Mode Tiger: 1 or 2 tasks, the shortest path to done." },
  gypsy: { label: "Gypsy", plan: "never", moves: 12, chunks: 4, maxExt: 0, extAdd: 0, lite: "auto", note: "MODE Gypsy (conversation and information): talk naturally and explain clearly. Use quick lookups when facts may have changed. Don't make plans or start projects; offer to if the user wants action.", planNote: "" },
  quort: { label: "Quort", plan: "never", moves: 600, chunks: 400, maxExt: 25, extAdd: 5, extendAlways: true, lite: "never", project: true, note: "MODE Quort (big long-running work, up to 200 tool calls): start working at once with no plan and no task list; go deep and keep going on your own; only stop to ask when a decision can't be undone (spending money, deleting data, publishing, sending messages). Work phase by phase and end with concrete next steps. Everything you do should end in real output: files, artifacts, records created in connected apps, data pulled, code that runs. Batch independent tool calls in one turn. Verify each result before moving on (read back what you created, test apps, check counts and IDs). Record key decisions, IDs, URLs and results as you go so later tasks can use them.", planNote: "\n- Mode Quort (massive project): plan only the FIRST PHASE: 5 to 10 tasks toward the big goal. Later phases are planned from what is learned (up to 100 tasks in total), so don't try to list everything now." },
  herkim: { label: "Herkim", plan: "auto", moves: 80, chunks: 80, maxExt: 2, extAdd: 3, lite: "never", note: "MODE Herkim (information scraping): collect data from many sources. web_search to find sources, web_fetch to read pages, browse for JavaScript pages, search boxes and 'load more'. Respect robots.txt and site terms; never get around blocks, logins or captchas. Pull every useful record into one clean table with a source link per row, remove duplicates, and save the full dataset as a CSV or Markdown table artifact.", planNote: "\n- Mode Herkim (scraping): tasks are 1) find the sources, 2) extract the records, 3) clean, dedupe and save them as a table/CSV artifact." },
};

export function pickMode(requested, ask, state) {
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

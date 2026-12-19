// Split out of agent.js. Behaviour unchanged.
import { clip } from "./util.js";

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

// Sub-agents: the lead agent splits a big job into parts and each part runs at the same time on its own model
// (different free providers where possible), optionally researching the web first. House rule: no template literals.
import { complete, modelList } from "./llm.js";

const ORDER = ["groq", "gemini", "nvidia", "sambanova", "cerebras", "ollama", "github", "mistral", "openrouter", "deepseek", "xai", "together", "huggingface", "workers"];
const LIMIT_MS = 60000;

function timeout(ms) { return new Promise(function (_, rej) { setTimeout(function () { rej(new Error("took over " + Math.round(ms / 1000) + "s")); }, ms); }); }

export const SPAWN_DEF = {
  name: "spawn_agents", group: "agents",
  description: "Run sub-agents in parallel. Split a big job into 2-6 independent parts (research angles, sections of a document, files or functions of a program, options to compare, a code review or second opinion) and each part is done at the same time by its own AI model. Set research: true on a part to have that sub-agent search the web first. Returns every sub-agent's result for you to check, test (run_code) and combine into one answer. Use it for big multi-part jobs, not quick questions.",
  parameters: { type: "object", properties: {
    tasks: { type: "array", description: "The parts, 2 to 6", items: { type: "object", properties: {
      role: { type: "string", description: "Short role, e.g. 'Market researcher', 'Backend coder', 'Code reviewer'" },
      task: { type: "string", description: "Exactly what this sub-agent must produce, with everything it needs to know" },
      research: { type: "boolean", description: "Search the web before working" },
      query: { type: "string", description: "Optional web search query (defaults to the task)" } }, required: ["task"] } },
    context: { type: "string", description: "Background every sub-agent should see (the goal, constraints, code or data they share)" } }, required: ["tasks"] }
};

export async function runSubAgents(env, user, a, search, emit) {
  a = a || {};
  const tasks = (Array.isArray(a.tasks) ? a.tasks : []).map(function (x) { return typeof x === "string" ? { task: x } : (x || {}); }).filter(function (x) { return String(x.task || "").trim(); }).slice(0, 6);
  if (!tasks.length) return { output: { error: "Give tasks: a list of { role, task } (2 to 6 parts)." } };
  const list = await modelList(env, user.id).catch(function () { return []; });
  const picks = [];
  for (const p of ORDER) { const m = list.find(function (x) { return x.provider === p; }); if (m) picks.push(m.id); }
  for (const m of list) if (picks.length < 6 && picks.indexOf(m.id) < 0 && m.provider !== "anthropic") picks.push(m.id);
  const shared = String(a.context || "").slice(0, 12000);
  try { if (emit) await emit({ type: "status", text: "Running " + tasks.length + " sub-agents in parallel…" }); } catch (e) {}
  const one = async function (tk, i) {
    const role = String(tk.role || ("Sub-agent " + (i + 1))).slice(0, 80);
    const model = picks.length ? picks[i % picks.length] : undefined;
    const t0 = Date.now();
    let notes = "";
    if (tk.research && search) {
      try { const r = await Promise.race([search(String(tk.query || tk.task).slice(0, 200)), timeout(15000)]); notes = "\n\nWeb search results (cite what you use):\n" + JSON.stringify(r).slice(0, 7000); } catch (e) { notes = "\n\n(Web search failed: " + String(e && e.message || e).slice(0, 120) + ")"; }
    }
    const sys = "You are " + role + ", one of several sub-agents working in parallel on parts of a bigger job for a lead agent. Do only your part, thoroughly and concretely. If you write code, make it complete and runnable, with no placeholders. Say plainly when you're unsure; never invent facts, sources or results. Return just your work, no preamble.";
    const prompt = (shared ? "Shared context:\n" + shared + "\n\n" : "") + "Your task:\n" + String(tk.task).slice(0, 8000) + notes;
    const go = function (mid) { return Promise.race([complete(env, user.id, sys, prompt, { model: mid, max_tokens: 3000, effort: "low" }), timeout(LIMIT_MS)]); };
    let text = "", used = model, why = "";
    try { text = await go(model); } catch (e) { why = String(e && e.message || e); if (model) { try { used = "default"; text = await go(undefined); why = ""; } catch (e2) { why = String(e2 && e2.message || e2); } } }
    return text ? { role: role, model: used || "default", ok: true, seconds: Math.round((Date.now() - t0) / 1000), result: String(text).slice(0, 9000) }
      : { role: role, model: used || "default", ok: false, error: why.slice(0, 240) };
  };
  const results = await Promise.all(tasks.map(one));
  return { output: { results: results, note: "Sub-agents can be wrong: check their work (run code with run_code), fix conflicts, and combine it into one answer. Don't paste their outputs one by one." } };
}

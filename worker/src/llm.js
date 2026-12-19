// Model layer. Every provider speaks the OpenAI chat-completions format with streamed deltas and tool calls.
// Model ids are "provider:model" (for example groq:openai/gpt-oss-120b, ollama:gpt-oss:120b).
// Bare "@cf/..." ids are Cloudflare Workers AI (the AI binding, no key).
// Workers AI note: gpt-oss needs reasoning.effort and tool_choice "auto" or harmony tokens can leak into text.
import { meshRun } from "./meshrelay.js";
import { now, parse, seal, unseal, safeUrl, clip } from "./util.js";
import { all, one, run, perfLog } from "./db.js";
import { meterTokens, guardTokens } from "./entitlements.js";

// ---------------------------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------------------------
export const WORKERS_MODELS = [
  { id: "@cf/openai/gpt-oss-20b", label: "GPT-OSS 20B", note: "Novion's default: fast, light, good at tools", pin: true },
  { id: "@cf/openai/gpt-oss-120b", label: "GPT-OSS 120B", note: "Bigger brain for hard jobs (uses more of the free allowance)", pin: true },
  { id: "@cf/moonshotai/kimi-k2.6", label: "Kimi K2.6", note: "Strong agent and tool use", pin: true },
  { id: "@cf/moonshotai/kimi-k2.7-code", label: "Kimi K2.7 Code", note: "Coding" },
  { id: "@cf/zai-org/glm-5.3", label: "GLM-5.3", note: "1M context", pin: true },
  { id: "@cf/zai-org/glm-5.3-flash", label: "GLM-5.3 Flash", note: "Fast, 1M context" },
  { id: "@cf/deepseek-ai/deepseek-v4-pro-0813", label: "DeepSeek V4 Pro", note: "Deep reasoning (uses more of the free allowance)" },
  { id: "@cf/deepseek-ai/deepseek-v4.1-flash-1214", label: "DeepSeek V4.1 Flash", note: "Fast DeepSeek", pin: true },
  { id: "@cf/qwen/qwen3.8-27b", label: "Qwen 3.8 27B", note: "Alibaba" },
  { id: "@cf/nvidia/nemotron-3-120b-a12b", label: "Nemotron 3 120B", note: "NVIDIA" },
  { id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B", note: "Google open model" },
  { id: "@cf/meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout", note: "Meta open model", pin: true },
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B", note: "Meta" },
  { id: "@cf/mistralai/mistral-small-3.1-24b-instruct", label: "Mistral Small 3.1", note: "Mistral" },
  { id: "@cf/zai-org/glm-5.2", label: "GLM-5.2", note: "Zhipu" },
  { id: "@cf/zai-org/glm-4.7-flash", label: "GLM-4.7 Flash", note: "Very light" },
  { id: "@cf/deepseek-ai/deepseek-v4-flash-0731", label: "DeepSeek V4 Flash", note: "Fast DeepSeek (July)" },
  { id: "@cf/qwen/qwen3-30b-a3b-fp8", label: "Qwen3 30B", note: "Light Qwen" },
  { id: "@cf/ibm-granite/granite-4.0-h-micro", label: "Granite 4.0 Micro", note: "IBM, tiny" },
  { id: "@cf/thinkingmachines/inkling-2-small", label: "Inkling 2 Small", note: "Thinking Machines, 1M context, tools" },
  { id: "@cf/qwen/qwen2.5-coder-32b-instruct", label: "Qwen2.5 Coder 32B", note: "Coding specialist" },
  { id: "@cf/swiss-ai/apertus-v1.5-8b", label: "Apertus 1.5 8B", note: "Multilingual, 262K context, tools" },
  { id: "@cf/utter-project/eurollm-9b-it", label: "EuroLLM 9B", note: "European languages, tools" },
  { id: "@cf/aisingapore/gemma-sea-lion-v4-27b-it", label: "SEA-LION v4 27B", note: "Southeast Asian languages" },
  { id: "@cf/meta/llama-3.2-11b-vision-instruct", label: "Llama 3.2 11B Vision", note: "Reads images" },
  { id: "@cf/daily-co/phonellm-mini-alpha-2", label: "PhoneLLM Mini", note: "Tuned for voice agents, tools" },
];

export const PROVIDERS = {
  anthropic: { label: "Anthropic · Claude", base: "https://api.anthropic.com/v1", keyUrl: "https://platform.claude.com/", env: "ANTHROPIC_API_KEY", native: "anthropic", free: "Paid (your Anthropic API key). Novion's base model once connected", match: /^claude/i, recommended: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5", "claude-fable-5-1"], order: -1 },
  workers: { label: "Cloudflare Workers AI", builtin: true, free: "Free: 10,000 neurons a day, shared by all your Workers", order: 0 },
  meta: { label: "Meta · Muse Spark", base: "https://api.meta.ai/v1", keyUrl: "https://dev.meta.ai", env: "META_API_KEY", free: "$20 free credits for new accounts, then pay as you go", recommended: ["muse-spark-1.3", "muse-spark-1.1"], order: 1 },
  groq: { label: "Groq", base: "https://api.groq.com/openai/v1", keyUrl: "https://console.groq.com/keys", env: "GROQ_API_KEY", free: "Free, no card: about 1,000 requests a day per model", recommended: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"], skip: /whisper|guard|tts|orpheus|playai|distil/i, order: 2 },
  cerebras: { label: "Cerebras", base: "https://api.cerebras.ai/v1", keyUrl: "https://cloud.cerebras.ai", env: "CEREBRAS_API_KEY", free: "Free, no card: daily token limit", recommended: ["gpt-oss-120b"], order: 3 },
  openrouter: { label: "OpenRouter", base: "https://openrouter.ai/api/v1", keyUrl: "https://openrouter.ai/keys", env: "OPENROUTER_API_KEY", free: "Free models (ending in :free), about 20 requests a minute", recommended: ["openrouter/free", "openai/gpt-oss-120b:free", "openai/gpt-oss-20b:free"], freeOnly: true, order: 4 },
  ollama: { label: "Ollama Cloud", base: "https://ollama.com/v1", keyUrl: "https://ollama.com/settings/keys", env: "OLLAMA_API_KEY", free: "Free plan with light usage limits", recommended: ["gpt-oss:120b", "gpt-oss:20b", "qwen3-coder:480b", "deepseek-v3.1:671b", "kimi-k2.6"], order: 5 },
  ollama_local: { label: "Ollama on your computer", needsUrl: true, keyOptional: true, free: "Free: runs on your own hardware", urlHint: "https://your-tunnel.trycloudflare.com", order: 6,
    help: "Expose Ollama with a Cloudflare Tunnel, then paste the https URL: cloudflared tunnel --url http://localhost:11434 --http-host-header localhost:11434" },
  gemini: { label: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", keyUrl: "https://aistudio.google.com/apikey", env: "GEMINI_API_KEY", free: "Free tier with daily request limits", match: /gemini/i, skip: /embedding|imagen|tts|aqa|image|live|veo/i, recommendedMatch: /flash/i, order: 7 },
  openai: { label: "OpenAI", base: "https://api.openai.com/v1", keyUrl: "https://platform.openai.com/api-keys", env: "OPENAI_API_KEY", free: "Paid (your own OpenAI key)", match: /^(gpt-|o\d|chatgpt)/i, skip: /audio|realtime|transcribe|tts|image|search|instruct|embedding/i, recommendedMatch: /^gpt-5(\.\d)?(-mini)?$/i, order: 8 },
  mistral: { label: "Mistral", base: "https://api.mistral.ai/v1", keyUrl: "https://console.mistral.ai/api-keys", env: "MISTRAL_API_KEY", free: "Free mode: no card, rate-limited", recommended: ["mistral-large-latest", "mistral-medium-latest", "mistral-small-latest", "codestral-latest"], skip: /embed|moderation|ocr|transcri|voxtral|saba/i, order: 8.1 },
  nvidia: { label: "NVIDIA NIM", base: "https://integrate.api.nvidia.com/v1", keyUrl: "https://build.nvidia.com", env: "NVIDIA_API_KEY", free: "Free for NVIDIA Developer Program members (prototyping, about 40 requests a minute)", skip: /embed|rerank|retriev|guard|safety|clip|parse|ingest|reward|vila|neva|kosmos|deplot|paligemma|cosmos|riva|canary|parakeet/i, recommendedMatch: /gpt-oss-120b|nemotron-3|glm-5|kimi-k2|deepseek-v4|qwen3/i, order: 8.2 },
  sambanova: { label: "SambaNova", base: "https://api.sambanova.ai/v1", keyUrl: "https://cloud.sambanova.ai/apis", env: "SAMBANOVA_API_KEY", free: "Free tier with rate limits", skip: /whisper|guard|embed/i, recommendedMatch: /gpt-oss|deepseek|llama-4|qwen3/i, order: 8.3 },
  github: { label: "GitHub Models", base: "https://models.github.ai/inference", keyUrl: "https://github.com/settings/personal-access-tokens", env: "GITHUB_MODELS_TOKEN", free: "Free with any GitHub account (token with Models access), daily limits", recommended: ["openai/gpt-4.1-mini", "openai/gpt-4.1"], order: 8.35 },
  deepseek: { label: "DeepSeek", base: "https://api.deepseek.com/v1", keyUrl: "https://platform.deepseek.com/api_keys", env: "DEEPSEEK_API_KEY", free: "Paid (very low cost)", recommended: ["deepseek-chat", "deepseek-reasoner"], order: 8.4 },
  xai: { label: "xAI · Grok", base: "https://api.x.ai/v1", keyUrl: "https://console.x.ai", env: "XAI_API_KEY", free: "Paid (prepaid credits)", skip: /image|imagine|vision|video/i, recommendedMatch: /^grok-4/i, order: 8.5 },
  together: { label: "Together AI", base: "https://api.together.xyz/v1", keyUrl: "https://api.together.ai/settings/api-keys", env: "TOGETHER_API_KEY", free: "Paid (credits)", skip: /embed|rerank|image|flux|whisper|guard|audio|vision|tts|stable|sdxl/i, recommendedMatch: /gpt-oss-120b|kimi|deepseek-v|qwen3/i, chatOnly: true, order: 8.6 },
  huggingface: { label: "Hugging Face", base: "https://router.huggingface.co/v1", keyUrl: "https://huggingface.co/settings/tokens", env: "HF_TOKEN", free: "Small monthly credits on PRO; otherwise paid per use", recommendedMatch: /gpt-oss-120b|kimi|deepseek|qwen3|glm/i, order: 8.7 },
  bedrock: { label: "Amazon Bedrock (AWS)", base: "https://bedrock-mantle.us-east-1.api.aws/v1", keyUrl: "https://console.aws.amazon.com/bedrock/home#/api-keys", env: "BEDROCK_API_KEY", free: "Pay per use on your AWS account (gpt-oss-120b is about $0.15 / $0.60 per million tokens)", recommended: ["openai.gpt-oss-120b", "openai.gpt-oss-20b"], order: 2.5 },
  zai: { label: "Z.AI · GLM", base: "https://api.z.ai/api/paas/v4", keyUrl: "https://z.ai/manage-apikey/apikey-list", env: "ZAI_API_KEY", free: "Free, no card: GLM-4.7-Flash, GLM-4.5-Flash and GLM-4.6V-Flash (vision) cost $0; busy times may slow them down", match: /^glm-4\.(7|5|6v)-flash$/i, recommended: ["glm-4.7-flash", "glm-4.5-flash", "glm-4.6v-flash"], order: 3.5 },
  ovhcloud: { label: "OVHcloud AI Endpoints (EU)", base: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1", keyUrl: "https://www.ovhcloud.com/en/public-cloud/ai-endpoints/", env: "OVH_AI_ENDPOINTS_ACCESS_TOKEN", free: "Free with no account: type unused as the key for 2 requests a minute per model, or add a free OVHcloud token for more. EU-hosted, no training on prompts", skip: /embed|bge|whisper|rerank|tts|stable|diffusion/i, recommended: ["gpt-oss-120b", "gpt-oss-20b"], order: 3.6 },
  llmseven: { label: "LLM7.io", base: "https://api.llm7.io/v1", keyUrl: "https://token.llm7.io/", env: "LLM7_API_KEY", free: "Free, no card: 80+ models. Type unused as the key, or get a free token for higher limits. Community gateway, so keep private data out", skip: /voxtral|whisper|embed|tts/i, recommended: ["Qwen3.8-Flash", "codestral-latest"], order: 3.7 },
  cohere: { label: "Cohere", base: "https://api.cohere.ai/compatibility/v1", keyUrl: "https://dashboard.cohere.com/api-keys", env: "COHERE_API_KEY", free: "Free trial key, no card: 1,000 calls a month, for testing only", skip: /embed|rerank/i, recommended: ["command-a-03-2025"], recommendedMatch: /^command-a/i, order: 8.05 },
  airforce: { label: "Api.Airforce", base: "https://api.airforce/v1", keyUrl: "https://api.airforce", env: "AIRFORCE_API_KEY", free: "Free tier, no card: about 13 free models including GPT-OSS 120B and GLM-4.7 Flash, rate-limited for light use", recommended: ["gpt-oss-120b", "gpt-oss-20b", "glm-4.7-flash"], skip: /image|flux|tts|audio|music|video|whisper|embed/i, order: 3.8 },
  anyapi: { label: "AnyAPI", base: "https://api.anyapi.ai/v1", keyUrl: "https://anyapi.ai", env: "ANYAPI_API_KEY", free: "Free gateway, no card: open models such as GPT-OSS 120B, Qwen3 Coder and Llama 3.3 70B, 20 requests a minute and 200 a day", skip: /image|tts|audio|whisper|embed|rerank/i, recommendedMatch: /gpt-oss-120b|qwen3-coder|llama-3\.3-70b/i, order: 3.85 },
  unorouter: { label: "UnoRouter", base: "https://api.unorouter.com/v1", keyUrl: "https://unorouter.com/token", env: "UNOROUTER_API_KEY", free: "Free, no card: 190+ models ending in :free (DeepSeek V4, GLM, Qwen, Kimi and more), about 1 request a minute per model", freeOnly: true, recommendedMatch: /deepseek-v4|glm-5|qwen3|kimi/i, order: 3.9 },
  pollinations: { label: "Pollinations AI", base: "https://gen.pollinations.ai/v1", keyUrl: "https://enter.pollinations.ai", env: "POLLINATIONS_API_KEY", free: "Free, open source: type unused as the key for basic use, or get a free key for higher limits (resets hourly)", recommended: ["openai-large", "openai", "gemini", "mistral"], skip: /image|flux|gpt-image|seedream|kontext|video|wan|tts|audio/i, order: 3.95 },
  custom: { label: "Custom (OpenAI-compatible)", needsUrl: true, keyOptional: true, free: "Any server that speaks /v1/chat/completions (LM Studio, vLLM, LiteLLM…)", urlHint: "https://example.com/v1", order: 9 },
};

// Order used when a free limit is hit and Novion switches models.
const FALLBACKS = ["anthropic:claude-sonnet-5-5", "groq:openai/gpt-oss-20b", "bedrock:openai.gpt-oss-20b", "groq:openai/gpt-oss-120b", "cerebras:gpt-oss-120b", "zai:glm-4.7-flash", "ollama:gpt-oss:120b", "openrouter:openai/gpt-oss-120b:free", "mistral:*", "nvidia:*", "gemini:*", "@cf/openai/gpt-oss-20b"];
export const CLAUDE_DEFAULT = "anthropic:claude-sonnet-5-5";

export const DEFAULT_MODEL = "@cf/openai/gpt-oss-20b";
export const FAST_MODEL = "@cf/openai/gpt-oss-20b";

// Claude is the base model whenever an Anthropic key is available; otherwise Workers AI GPT-OSS.
export async function defaultModelFor(env, userId) {
  const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId);
  const m = parse(s && s.data, {}).model;
  if (m) return m;
  return (await hasProvider(env, userId, "anthropic")) ? CLAUDE_DEFAULT : DEFAULT_MODEL;
}

export function splitModel(id) {
  id = String(id || DEFAULT_MODEL);
  if (id.startsWith("@cf/")) return { provider: "workers", model: id };
  const i = id.indexOf(":");
  if (i < 0) return { provider: "workers", model: DEFAULT_MODEL };
  const p = id.slice(0, i);
  if (p === "workers") return { provider: "workers", model: id.slice(i + 1) };
  if (!PROVIDERS[p]) return { provider: "workers", model: DEFAULT_MODEL };
  return { provider: p, model: id.slice(i + 1) };
}

// ---------------------------------------------------------------------------------------------
// Per-user provider config (keys encrypted with VAULT_KEY)
// ---------------------------------------------------------------------------------------------
async function providerRow(env, userId, provider) {
  return one(env, "SELECT * FROM providers WHERE user_id = ? AND provider = ?", userId, provider);
}
function baseFor(cfg, row) {
  let b = (row && row.base_url) || cfg.base || "";
  b = b.replace(/\/+$/, "");
  if ((cfg === PROVIDERS.ollama_local) && !/\/v1$/.test(b)) b += "/v1";
  return b;
}

// Infinity Mesh (2026-12-14): when the user turns on Settings > General > Infinity Mesh, each model call goes to
// homebase's laptops first (through the relay in meshrelay.js) and falls back to the model it would have used.
const meshCache = new Map();
async function meshOn(env, userId) {
  if (!userId) return false;
  const c = meshCache.get(userId);
  if (c && Date.now() - c.at < 10000) return c.on;
  let on = false;
  try { const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId); on = parse(s && s.data, {}).mesh === true; } catch (e) { on = false; }
  // v16.1: while the Mesh is benched (it didn't answer), calls go straight to the chosen model instead of the generic fallback chain.
  if (on) { try { const mo = await one(env, "SELECT out FROM model_usage WHERE provider = 'mesh' AND scope = ? AND day = ?", userId, new Date().toISOString().slice(0, 10)); if (mo && (mo.out === 1 || mo.out > Date.now())) on = false; } catch (e) {} }
  meshCache.set(userId, { on, at: Date.now() });
  return on;
}
async function meshTurn(env, opts, on) {
  const messages = (opts.messages || []).map((m) => { const c = Object.assign({}, m); delete c._anthropic; return c; });
  const r = await meshRun(env, { messages, max_tokens: Math.min(opts.max_tokens || 800, 800), source: "Novion App", waitMs: 105000 });
  if (!r.ok || !String(r.text || "").trim()) return null;
  if (on && on.text) on.text(String(r.text));
  return { text: cleanText(String(r.text)), reasoning: "", calls: [], usage: { in: 0, out: r.tokens || 0 } };
}
export async function resolveModel(env, userId, id) {
  const t = await resolveModelBase(env, userId, id);
  if (t.provider !== "mesh" && await meshOn(env, userId)) return { provider: "mesh", model: "auto", id: "mesh:auto", label: "Infinity Mesh", inner: t };
  return t;
}
async function resolveModelBase(env, userId, id) {
  const { provider, model } = splitModel(id);
  if (provider === "workers") return { provider, model, id: model, label: labelFor(provider, model), uid: userId };
  const cfg = PROVIDERS[provider];
  const row = await providerRow(env, userId, provider);
  const key = (row && row.secret ? await unseal(env, row.secret) : null) || (cfg.env ? env[cfg.env] : null) || (provider === "meta" ? env.MODEL_API_KEY || env.MUSE_API_KEY : null) || null;
  const base = baseFor(cfg, row);
  if (!base) throw new Error(cfg.label + " needs a server URL. Add it in Settings → Models.");
  if (!key && !cfg.keyOptional) { const e = new Error(cfg.label + " is not connected yet. Add your key in Settings → Models."); e.setup = true; throw e; }
  return { provider, model, id: provider + ":" + model, base, key, label: labelFor(provider, model), uid: userId, own: !!(row && (row.secret || row.base_url)) };
}

export function labelFor(provider, model) {
  if (provider === "workers") { const w = WORKERS_MODELS.find((m) => m.id === model); return "Workers AI · " + (w ? w.label : model.split("/").pop()); }
  return (PROVIDERS[provider] ? PROVIDERS[provider].label : provider) + " · " + model;
}

async function hasProvider(env, userId, provider) {
  const cfg = PROVIDERS[provider];
  if (!cfg) return false;
  if (provider === "workers") return !!env.AI;
  if (cfg.env && env[cfg.env]) return true;
  const row = await providerRow(env, userId, provider);
  return !!(row && (row.secret || (cfg.keyOptional && row.base_url)));
}

// Models to try, in order, when the chosen one hits a quota or rate limit.
export async function fallbackChain(env, userId, currentId) {
  const cur = splitModel(currentId);
  const out = [];
  // Fast providers rate-limit each model separately: try the user's other fast models there first.
  if (cur.provider === "groq" || cur.provider === "cerebras") {
    const row = await providerRow(env, userId, cur.provider);
    const pins = parse(row && row.pinned, []).filter((m) => m !== cur.model && !/allam|guard|whisper|tts|-1b|-3b|7b/i.test(m));
    for (const m of pins.slice(0, 3)) out.push(cur.provider + ":" + m);
  }
  for (const f of FALLBACKS) {
    const s = splitModel(f.replace(":*", ":x"));
    if (s.provider === cur.provider) continue;
    if (!(await hasProvider(env, userId, s.provider))) continue;
    if (f.endsWith(":*")) {
      const row = await providerRow(env, userId, s.provider);
      const pins = parse(row && row.pinned, []);
      if (pins[0]) out.push(s.provider + ":" + pins[0]);
      continue;
    }
    out.push(f);
  }
  return out;
}

export function isQuotaError(e) {
  const m = String(e && e.message || e);
  return (e && (e.status === 429 || e.status === 402 || e.status === 529)) || /4006|neurons|quota|rate.?limit|too many requests|insufficient|credit balance|credits|exceeded|capacity|overloaded/i.test(m);
}

// ---------------------------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------------------------
function toolsFor(tools) {
  return (tools || []).map((t) => ({ type: "function", function: { name: t.name, description: String(t.description || t.name).slice(0, 1000), parameters: t.parameters || { type: "object", properties: {} } } }));
}
function cleanText(t) {
  if (t && /^\s*analysis\b/i.test(t)) { const af = t.search(/assistant\s*final/i); if (af >= 0) t = t.slice(af).replace(/^assistant\s*final\s*/i, ""); }
  if (!t || t.indexOf("<|") < 0) return t;
  const fin = t.lastIndexOf("<|channel|>final<|message|>");
  if (fin >= 0) t = t.slice(fin + 27);
  return t.replace(/<\|[a-z_]+\|>/g, "");
}
function usesEffort(target) {
  return /gpt-oss|muse|inkling|^o\d|gpt-5/i.test(target.model) || target.provider === "openrouter";
}

// Builds the provider request. OpenAI-style servers get content null next to tool_calls.
function providerMessages(target, messages) {
  return messages.map((m) => {
    if (m.role !== "assistant") return m;
    const c = Object.assign({}, m);
    delete c._anthropic;
    if (c.tool_calls && target.provider !== "workers") c.content = c.content || null;
    return c;
  });
}

// ---- Anthropic Messages API (native: adaptive thinking, effort, tool_use, prompt caching)
function anthId(id) { return String(id || "call").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64); }
function toAnthropic(messages) {
  const system = [];
  const out = [];
  for (const m of messages) {
    if (m.role === "system") { system.push(String(m.content || "")); continue; }
    if (m.role === "tool") {
      const block = { type: "tool_result", tool_use_id: anthId(m.tool_call_id), content: String(m.content == null ? "" : m.content) || "(empty)" };
      const last = out[out.length - 1];
      if (last && last.role === "user" && Array.isArray(last.content) && last.content.every((b) => b.type === "tool_result")) last.content.push(block);
      else out.push({ role: "user", content: [block] });
      continue;
    }
    if (m.role === "assistant") {
      if (Array.isArray(m._anthropic) && m._anthropic.length) { out.push({ role: "assistant", content: m._anthropic }); continue; }
      const blocks = [];
      if (m.content) blocks.push({ type: "text", text: String(m.content) });
      for (const tc of m.tool_calls || []) {
        let input = {}; try { input = typeof tc.function.arguments === "string" ? JSON.parse(tc.function.arguments || "{}") : (tc.function.arguments || {}); } catch {}
        blocks.push({ type: "tool_use", id: anthId(tc.id), name: tc.function.name, input });
      }
      if (!blocks.length) continue;
      const last = out[out.length - 1];
      if (last && last.role === "assistant") last.content = last.content.concat(blocks); else out.push({ role: "assistant", content: blocks });
      continue;
    }
    const text = String(m.content == null ? "" : m.content) || " ";
    const last = out[out.length - 1];
    if (last && last.role === "user" && typeof last.content === "string") last.content += "\n\n" + text;
    else out.push({ role: "user", content: text });
  }
  if (!out.length || out[0].role !== "user") out.unshift({ role: "user", content: "(conversation continues)" });
  return { system: system.join("\n\n"), messages: out };
}
function anthropicBody(target, opts) {
  const conv = toAnthropic(opts.messages);
  const body = { model: target.model, max_tokens: Math.max(opts.max_tokens || 16000, 2000), messages: conv.messages, stream: opts.stream !== false };
  if (conv.system) body.system = [{ type: "text", text: conv.system, cache_control: { type: "ephemeral" } }];
  const tl = (opts.tools || []).map((t) => ({ name: t.name, description: String(t.description || t.name).slice(0, 1000), input_schema: t.parameters && t.parameters.type === "object" ? t.parameters : { type: "object", properties: {} } }));
  if (tl.length && !opts.noTools) { tl[tl.length - 1].cache_control = { type: "ephemeral" }; body.tools = tl; body.tool_choice = { type: "auto" }; }
  body.thinking = { type: "adaptive" };
  body.output_config = { effort: opts.effort || "medium" };
  return body;
}
async function consumeAnthropic(res, on) {
  let text = "", reasoning = "";
  const usage = { in: 0, out: 0 };
  const blocks = [];
  const handle = (ev) => {
    if (ev.type === "error") { const e = new Error("Anthropic: " + ((ev.error && ev.error.message) || "stream error")); e.status = ev.error && ev.error.type === "overloaded_error" ? 529 : (ev.error && ev.error.type === "rate_limit_error" ? 429 : 500); throw e; }
    if (ev.type === "message_start" && ev.message && ev.message.usage) usage.in = (ev.message.usage.input_tokens || 0) + (ev.message.usage.cache_read_input_tokens || 0) + (ev.message.usage.cache_creation_input_tokens || 0);
    if (ev.type === "message_delta" && ev.usage) usage.out = ev.usage.output_tokens || usage.out;
    if (ev.type === "content_block_start") {
      const b = Object.assign({}, ev.content_block);
      if (b.type === "tool_use") { b.input = {}; b._json = ""; }
      if (b.type === "text") b.text = b.text || "";
      if (b.type === "thinking") { b.thinking = b.thinking || ""; b.signature = b.signature || ""; }
      blocks[ev.index] = b;
    }
    if (ev.type === "content_block_delta") {
      const b = blocks[ev.index]; const d = ev.delta || {};
      if (!b) return;
      if (d.type === "text_delta") { b.text += d.text; text += d.text; on && on.text && on.text(d.text); }
      else if (d.type === "thinking_delta") { b.thinking += d.thinking; reasoning += d.thinking; on && on.reasoning && on.reasoning(d.thinking); }
      else if (d.type === "signature_delta") b.signature = (b.signature || "") + d.signature;
      else if (d.type === "input_json_delta") { b._json += d.partial_json; if (on && on.toolDelta) on.toolDelta(ev.index, b.name, b._json); }
    }
    if (ev.type === "content_block_stop") {
      const b = blocks[ev.index];
      if (b && b.type === "tool_use") { try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = { _raw: b._json }; } delete b._json; }
    }
  };
  if (res && typeof res.getReader === "function") {
    const reader = res.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value; if (on && on.tick) on.tick();
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        let j; try { j = JSON.parse(line.slice(5).trim()); } catch { continue; }
        handle(j);
      }
    }
  } else if (res && Array.isArray(res.content)) {
    res.content.forEach((b, i) => { blocks[i] = b; if (b.type === "text") text += b.text; if (b.type === "thinking") reasoning += b.thinking || ""; });
    if (res.usage) { usage.in = res.usage.input_tokens || 0; usage.out = res.usage.output_tokens || 0; }
    if (text && on && on.text) on.text(text);
  } else throw new Error("Unexpected Anthropic response: " + JSON.stringify(res).slice(0, 200));
  const raw = blocks.filter(Boolean);
  const calls = raw.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input || {} }));
  return { text, reasoning, calls, usage, raw };
}

async function openStream(env, target, body) {
  if (target.provider === "workers") {
    if (!env.AI) throw new Error("This Worker needs a Workers AI binding named AI.");
    try { return await env.AI.run(target.model, body); }
    catch (e) { const err = new Error("Workers AI: " + String(e && e.message || e).slice(0, 300)); throw err; }
  }
  const headers = { "content-type": "application/json", accept: "text/event-stream, application/json" };
  if (target.provider === "anthropic") { headers["x-api-key"] = target.key; headers["anthropic-version"] = "2023-06-01"; }
  else if (target.key) headers.authorization = "Bearer " + target.key;
  if (target.provider === "openrouter") { headers["http-referer"] = "https://novion.currentflo.com"; headers["x-title"] = "Novion"; }
  const url = safeUrl(target.base + (target.provider === "anthropic" ? "/messages" : "/chat/completions")).toString();
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    let msg = t; try { const j = JSON.parse(t); msg = (j.error && (j.error.message || j.error)) || j.message || t; } catch {}
    const e = new Error(PROVIDERS[target.provider].label + " (" + res.status + "): " + String(typeof msg === "string" ? msg : JSON.stringify(msg)).slice(0, 300));
    e.status = res.status;
    throw e;
  }
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("json")) return await res.json();
  return res.body;
}

// v19: what a half-written tool call is writing right now: { file, lines, n, tail }. raw is the tool call's JSON so far.
const BODY_KEYS19 = /"(content|code|html|new_str|css|js|source)"\s*:\s*"/g;
const BODY_ESC19 = /\\"(content|code|html|new_str|css|js|source)\\"\s*:\s*(?:\\\\)?\\"/g; // some models send the file list as a JSON string
const run19 = (s, i) => { let n = 0; while (i - 1 - n >= 0 && s[i - 1 - n] === "\\") n++; return n; };
export function liveCode19(raw) {
  raw = String(raw || "");
  const scan = (re) => { re.lastIndex = 0; let m, at = -1, start = -1, n = 0; while ((m = re.exec(raw))) { at = m.index; start = m.index + m[0].length; n++; } return { at, start, n }; };
  let esc = false, k = scan(BODY_KEYS19);
  if (!k.n) { k = scan(BODY_ESC19); esc = true; }
  if (!k.n) return null;
  // The body ends at the first quote that isn't escaped (one level deeper for the string form).
  let end = raw.length;
  for (let q = raw.indexOf('"', k.start); q >= 0; q = raw.indexOf('"', q + 1)) { const s = run19(raw, q); if (s % 2 === 0) { end = q; break; } if (esc && s % 4 === 1) { end = q - 1; break; } }
  const un = (s) => { try { return JSON.parse('"' + s.replace(/\\(u[0-9a-fA-F]{0,3})?$/, "") + '"'); } catch (e) { return null; } };
  const open = (s) => (esc ? un(s) : s); // peel the outer layer first
  // A line break is \\n with an odd run of backslashes (two of every four in the string form); "\\\\n" in the code itself is not one.
  const body = raw.slice(k.start, end), from = body.length - 900;
  let lines = 1, cut = 0;
  for (let i = body.indexOf("\\n"); i >= 0; i = body.indexOf("\\n", i + 2)) { const s = run19(body, i + 1); if (esc ? s % 4 === 2 : s % 2 === 1) { lines++; if (from > 0 && !cut && i >= from) cut = i + 2; } }
  const tail = from > 0 ? (cut ? body.slice(cut) : "") : body;
  const t1 = open(tail), txt = t1 == null ? null : un(t1);
  const head = raw.slice(0, k.at);
  const names = esc ? /\\"(?:path|file_name|filename|title|name)\\"\s*:\s*\\"([^"\\]{1,120})/g : /"(?:path|file_name|filename|title|name)"\s*:\s*"([^"\\]{1,120})/g;
  let file = "", mm; while ((mm = names.exec(head))) file = mm[1];
  return { file: file.slice(0, 80), lines, n: k.n, tail: txt == null ? "" : String(txt).split("\n").slice(-6).map((l) => l.slice(0, 160)).join("\n") };
}
const BIG_BAD18 = new Set(); // models that refused a larger output limit
async function consume(res, on) {
  let text = "", reasoning = "", usage = {}, finish18 = "";
  const calls = [];
  const take = (d) => {
    if (!d) return;
    const r = d.reasoning_content || d.reasoning;
    if (typeof r === "string" && r) { reasoning += r; on && on.reasoning && on.reasoning(r); }
    if (typeof d.content === "string" && d.content) { text += d.content; on && on.text && on.text(d.content); }
    if (Array.isArray(d.tool_calls)) for (const tc of d.tool_calls) {
      const i = typeof tc.index === "number" ? tc.index : calls.length;
      if (!calls[i]) calls[i] = { id: "", name: "", args: "" };
      if (tc.id) calls[i].id = tc.id;
      if (tc.function && tc.function.name) calls[i].name += tc.function.name;
      if (tc.function && tc.function.arguments != null) calls[i].args += typeof tc.function.arguments === "string" ? tc.function.arguments : JSON.stringify(tc.function.arguments);
      if (on && on.toolDelta && calls[i].name) on.toolDelta(i, calls[i].name, calls[i].args);
    }
  };
  if (res && typeof res.getReader === "function") {
    const reader = res.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value; if (on && on.tick) on.tick();
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        let j; try { j = JSON.parse(data); } catch { continue; }
        if (j.error) { const e = new Error(String(j.error.message || JSON.stringify(j.error)).slice(0, 300)); e.status = j.error.code; throw e; }
        if (j.usage && (j.usage.completion_tokens || j.usage.prompt_tokens)) usage = j.usage;
        const ch = j.choices && j.choices[0];
        if (ch && ch.finish_reason) finish18 = String(ch.finish_reason);
        if (ch) take(ch.delta || ch.message);
        else if (typeof j.response === "string") take({ content: j.response });
      }
    }
  } else if (res && res.choices) {
    take(res.choices[0].message);
    finish18 = String(res.choices[0].finish_reason || "");
    usage = res.usage || {};
  } else if (res && typeof res.response === "string") {
    take({ content: res.response, tool_calls: res.tool_calls });
  } else {
    throw new Error("Unexpected model response: " + JSON.stringify(res).slice(0, 200));
  }
  const cut18 = finish18 === "length";
  const out = calls.filter((c) => c && c.name).map((c, i) => {
    let args = {};
    if (c.args) { try { args = JSON.parse(c.args); } catch { args = { _raw: c.args }; } }
    return { id: c.id || ("call_" + Date.now().toString(36) + i), name: c.name.replace(/<\|[\s\S]*$/, "").trim(), args };
  }).filter((c) => !(cut18 && c.args && c.args._raw != null)); // v18.3: a call cut off by the output limit is never run half-written
  return { text: cleanText(text), reasoning, calls: out, truncated: cut18, usage: { in: usage.prompt_tokens || 0, out: usage.completion_tokens || 0 } };
}

// Streams one model turn against a resolved target. Retries once without optional fields when a server rejects them.
export async function chatTurn(env, target, opts, on) {
  await guardTokens(env, target);
  const t0 = Date.now(); let okp = 1;
  try { const r = await chatTurnRaw(env, target, opts, on); await meterTokens(env, target, opts, r); return r; } catch (e) { okp = 0; throw e; }
  finally { perfLog(env, "model", String(target.provider) + ":" + String(target.model || ""), Date.now() - t0, okp); }
}
async function chatTurnRaw(env, target, opts, on) {
  if (target.provider === "mesh") {
    const r = await meshTurn(env, opts, on).catch(() => null);
    if (r) return r;
    return chatTurnRaw(env, target.inner, opts, on);
  }
  if (target.provider === "anthropic") {
    const ab = anthropicBody(target, opts);
    let res;
    try { res = await openStream(env, target, ab); }
    catch (e) {
      if (isQuotaError(e) || e.status !== 400) throw e;
      // Older Claude models: retry without adaptive thinking / effort.
      delete ab.thinking; delete ab.output_config;
      res = await openStream(env, target, ab);
    }
    return consumeAnthropic(res, on);
  }
  const body = { model: target.model, messages: providerMessages(target, opts.messages), max_tokens: opts.max_tokens || 8000, stream: opts.stream !== false };
  if (target.provider === "workers") delete body.model;
  if (body.max_tokens > 12000 && BIG_BAD18.has(String(target.model))) body.max_tokens = 12000;
  const tl = toolsFor(opts.tools);
  if (tl.length && !opts.noTools) { body.tools = tl; body.tool_choice = "auto"; }
  if (usesEffort(target)) {
    const eff = opts.effort || "medium";
    if (target.provider === "workers" || target.provider === "openrouter") body.reasoning = { effort: eff };
    else body.reasoning_effort = eff;
  }
  let res;
  try { res = await openStream(env, target, body); }
  catch (e) {
    if (isQuotaError(e) || !(e.status === 400 || e.status === 422 || target.provider === "workers")) throw e;
    // Second try: drop optional fields. If the model garbled a tool call, keep the tools and try again;
    // only drop tools when the server says it doesn't support them.
    delete body.reasoning; delete body.reasoning_effort;
    const em = String(e.message || "");
    try { await env.DB.prepare("INSERT INTO perf (kind, name, ms, ok, created) VALUES ('llm400', ?, ?, 0, ?)").bind((target.model + " | " + em).slice(0, 600), Number(e.status) || 0, Date.now()).run(); } catch (eLog) {}
    if (/max_tokens|max_completion_tokens|maximum.{0,40}tokens/i.test(em) && body.max_tokens > 12000) { BIG_BAD18.add(String(target.model)); body.max_tokens = 12000; }
    const genFail = /tool_use_failed|failed to call a function|tool choice is none|tool call validation|invalid tool call|parse.{0,20}tool/i.test(em);
    if (genFail && !body.tools) body.messages = body.messages.concat([{ role: "user", content: "(Answer now in plain text. Tools are not available for this reply, so do not call any.)" }]);
    else if (!genFail && /tool|function/i.test(em)) { delete body.tools; delete body.tool_choice; }
    try { res = await openStream(env, target, body); }
    catch (e2) {
      if (isQuotaError(e2) || !genFail) throw e2;
      delete body.tools; delete body.tool_choice;
      body.messages = body.messages.concat([{ role: "user", content: "(Tools are unavailable for this reply. Answer in plain text with what you know, and say plainly what you couldn't check.)" }]);
      res = await openStream(env, target, body);
    }
  }
  const r = await consume(res, on);
  // Some Workers AI models stream nothing useful when tools are attached; retry without streaming.
  if (!r.text && !r.calls.length && body.stream && target.provider === "workers") {
    body.stream = false;
    return consume(await openStream(env, target, body), on);
  }
  return r;
}

// One-shot completion for small jobs (titles, tool drafting, prompt tools). Falls back on quota errors.
const TOO_BIG = /\b413\b|too large|tokens per minute|context length|context window|maximum context|reduce the length|reduce your message/i;
export async function complete(env, userId, system, user, opts) {
  opts = opts || {};
  let id = opts.model;
  if (!id) id = await defaultModelFor(env, userId);
  const tries = [id].concat(await fallbackChain(env, userId, id));
  let last;
  for (const mid of tries) {
    try {
      const target = await resolveModel(env, userId, mid);
      const r = await chatTurn(env, target, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: opts.max_tokens || 4000, effort: opts.effort || "low", stream: false });
      return (r.text || "").trim();
    } catch (e) { last = e; if (!isQuotaError(e) && !e.setup && !TOO_BIG.test(String(e && e.message || e))) throw e; }
  }
  throw last;
}

export async function completeStream(env, userId, system, user, opts, onText) {
  opts = opts || {};
  let id = opts.model;
  if (!id) id = await defaultModelFor(env, userId);
  const tries = [id].concat(await fallbackChain(env, userId, id));
  let last;
  for (const mid of tries) {
    let sent = false;
    try {
      const target = await resolveModel(env, userId, mid);
      const r = await chatTurn(env, target, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: opts.max_tokens || 4000, effort: opts.effort || "low", stream: true }, { text: function (t) { sent = true; onText(t); } });
      return (r.text || "").trim();
    } catch (e) { last = e; if (sent || (!isQuotaError(e) && !e.setup && !TOO_BIG.test(String(e && e.message || e)))) throw e; }
  }
  throw last;
}

export function firstJson(text) {
  const s = String(text || "");
  const a = s.indexOf("{");
  if (a < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = a; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === "\"") inStr = false; continue; }
    if (c === "\"") inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) { try { return JSON.parse(s.slice(a, i + 1)); } catch { return null; } } }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Discovery + the list shown in the model picker
// ---------------------------------------------------------------------------------------------
async function discover(env, provider, base, key) {
  const cfg = PROVIDERS[provider];
  const headers = { accept: "application/json" };
  if (provider === "anthropic") { headers["x-api-key"] = key; headers["anthropic-version"] = "2023-06-01"; }
  else if (key) headers.authorization = "Bearer " + key;
  const r = await fetch(safeUrl(base + "/models" + (provider === "anthropic" ? "?limit=100" : "")).toString(), { headers });
  if (r.status === 401 || r.status === 403) throw new Error("That key was rejected by " + cfg.label + ".");
  if (!r.ok) {
    // Some servers do not list models. Accept the key and offer the recommended models instead.
    if (cfg.recommended && cfg.recommended.length && r.status !== 400) return cfg.recommended.map((id) => ({ id, name: "", tools: true, unverified: true }));
    throw new Error(cfg.label + " returned HTTP " + r.status + " when listing models.");
  }
  const j = await r.json();
  const list = Array.isArray(j) ? j : (j.data || j.models || []);
  const out = [];
  for (const m of list) {
    let id = String(m.id || m.name || m.model || "").replace(/^models\//, "");
    if (!id) continue;
    if (cfg.match && !cfg.match.test(id)) continue;
    if (cfg.chatOnly && m.type && m.type !== "chat") continue;
    if (cfg.skip && cfg.skip.test(id)) continue;
    if (cfg.freeOnly) {
      const p = m.pricing || {};
      const free = id === "openrouter/free" || /:free$/.test(id) || (String(p.prompt) === "0" && String(p.completion) === "0");
      if (!free) continue;
    }
    const tools = Array.isArray(m.supported_parameters) ? m.supported_parameters.includes("tools") : true;
    const nm = m.display_name || m.name;
    out.push({ id, name: nm && nm !== id ? String(nm).slice(0, 80) : "", tools, ctx: m.context_length || m.context_window || m.max_input_tokens || null });
  }
  if (provider === "openrouter" && !out.some((m) => m.id === "openrouter/free")) out.unshift({ id: "openrouter/free", name: "Free router (picks a free model)", tools: true });
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out.slice(0, 250);
}

function defaultPins(provider, models) {
  const cfg = PROVIDERS[provider];
  const ids = models.map((m) => m.id);
  let pins = (cfg.recommended || []).filter((r) => ids.includes(r));
  if (!pins.length && cfg.recommendedMatch) pins = ids.filter((i) => cfg.recommendedMatch.test(i)).slice(0, 4);
  if (!pins.length) pins = ids.slice(0, 3);
  return pins.slice(0, 6);
}

export async function modelList(env, userId) {
  // v12: one query for every provider (was one query per provider), run alongside the settings read.
  const [s, rows] = await Promise.all([
    one(env, "SELECT data FROM settings WHERE user_id = ?", userId),
    all(env, "SELECT provider, pinned, models, base_url, (secret IS NOT NULL AND secret <> '') AS has_secret FROM providers WHERE user_id = ?", userId)
  ]);
  const settings = parse(s && s.data, {});
  const wPins = Array.isArray(settings.workersPinned) ? settings.workersPinned : WORKERS_MODELS.filter((m) => m.pin).map((m) => m.id);
  const models = WORKERS_MODELS.filter((m) => wPins.includes(m.id)).map((m) => ({ id: m.id, label: m.label, provider: "workers", group: PROVIDERS.workers.label, note: m.note }));
  const byP = new Map(rows.map((r) => [r.provider, r]));
  for (const key of Object.keys(PROVIDERS).sort((a, b) => PROVIDERS[a].order - PROVIDERS[b].order)) {
    if (key === "workers") continue;
    const cfg = PROVIDERS[key];
    const row = byP.get(key);
    const serverKey = !!(cfg.env && env[cfg.env]);
    const connected = serverKey || !!(row && (row.has_secret || (cfg.keyOptional && row.base_url)));
    if (!connected) continue;
    const pins = parse(row && row.pinned, null) || (cfg.recommended || []).slice(0, 2);
    const known = parse(row && row.models, []);
    for (const p of pins) { const k = known.find((m) => m.id === p); models.push({ id: key + ":" + p, label: (k && k.name) || p, provider: key, group: cfg.label }); }
  }
  models.sort((a, b) => PROVIDERS[a.provider].order - PROVIDERS[b.provider].order);
  return models;
}

export async function providersView(env, userId) {
  const rows = await all(env, "SELECT * FROM providers WHERE user_id = ?", userId);
  const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId);
  const settings = parse(s && s.data, {});
  const out = [];
  for (const key of Object.keys(PROVIDERS).sort((a, b) => PROVIDERS[a].order - PROVIDERS[b].order)) {
    const cfg = PROVIDERS[key];
    const row = rows.find((r) => r.provider === key);
    const v = { key, label: cfg.label, free: cfg.free, keyUrl: cfg.keyUrl || null, needsUrl: !!cfg.needsUrl, keyOptional: !!cfg.keyOptional, urlHint: cfg.urlHint || null, help: cfg.help || null, builtin: !!cfg.builtin };
    if (key === "workers") {
      const pins = Array.isArray(settings.workersPinned) ? settings.workersPinned : WORKERS_MODELS.filter((m) => m.pin).map((m) => m.id);
      v.connected = !!env.AI; v.models = WORKERS_MODELS.map((m) => ({ id: m.id, name: m.label, note: m.note })); v.pinned = pins;
    } else {
      v.serverKey = !!(cfg.env && env[cfg.env]);
      v.hasKey = !!(row && row.secret);
      v.baseUrl = row && row.base_url || "";
      v.connected = v.serverKey || v.hasKey || (cfg.keyOptional && !!v.baseUrl);
      v.models = parse(row && row.models, []);
      v.pinned = parse(row && row.pinned, null) || (cfg.recommended || []).slice(0, 2);
      v.status = row && row.status || null;
    }
    out.push(v);
  }
  return out;
}

export async function saveProvider(env, userId, b) {
  const key = String(b.provider || "");
  const cfg = PROVIDERS[key];
  if (!cfg || cfg.builtin) throw new Error("Unknown provider.");
  const row = await providerRow(env, userId, key);
  let secret = row && row.secret;
  if (typeof b.key === "string" && b.key.trim()) secret = await seal(env, b.key.trim());
  let baseUrl = row && row.base_url || null;
  if (cfg.needsUrl && typeof b.base_url === "string") { baseUrl = b.base_url.trim().replace(/\/+$/, ""); safeUrl(baseUrl); }
  const base = baseFor(cfg, { base_url: baseUrl });
  if (!base) throw new Error("Add the server URL.");
  const plainKey = secret ? await unseal(env, secret) : (cfg.env ? env[cfg.env] : null);
  if (!plainKey && !cfg.keyOptional) throw new Error("Paste your " + cfg.label + " key.");
  const models = await discover(env, key, base, plainKey);
  if (!models.length) throw new Error(cfg.label + " returned no usable chat models for this key.");
  const prevPins = parse(row && row.pinned, null);
  const pins = (prevPins && prevPins.filter((p) => models.some((m) => m.id === p))) || [];
  const pinned = pins.length ? pins : defaultPins(key, models);
  await run(env, "INSERT INTO providers (user_id, provider, secret, base_url, models, pinned, status, updated) VALUES (?, ?, ?, ?, ?, ?, 'ok', ?) ON CONFLICT(user_id, provider) DO UPDATE SET secret = excluded.secret, base_url = excluded.base_url, models = excluded.models, pinned = excluded.pinned, status = 'ok', updated = excluded.updated",
    userId, key, secret || null, baseUrl, JSON.stringify(models), JSON.stringify(pinned), now());
  let madeDefault = false;
  if (key === "anthropic") {
    const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId);
    const d = parse(s && s.data, {});
    if (!d.model || d.model.startsWith("@cf/")) {
      d.model = "anthropic:" + (pinned.includes("claude-sonnet-5-5") ? "claude-sonnet-5-5" : pinned[0]);
      await run(env, "INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", userId, JSON.stringify(d));
      madeDefault = d.model;
    }
  }
  return { models: models.length, pinned, madeDefault };
}

export async function pinModels(env, userId, provider, ids) {
  ids = (Array.isArray(ids) ? ids : []).map(String).slice(0, 30);
  if (provider === "workers") {
    const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", userId);
    const d = parse(s && s.data, {});
    d.workersPinned = ids.filter((i) => WORKERS_MODELS.some((m) => m.id === i));
    await run(env, "INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", userId, JSON.stringify(d));
    return;
  }
  const row = await providerRow(env, userId, provider);
  if (!row) {
    const cfg = PROVIDERS[provider];
    if (!cfg || !(cfg.env && env[cfg.env])) throw new Error("Connect this provider first.");
    await run(env, "INSERT INTO providers (user_id, provider, pinned, updated) VALUES (?, ?, ?, ?)", userId, provider, JSON.stringify(ids), now());
    return;
  }
  await run(env, "UPDATE providers SET pinned = ?, updated = ? WHERE user_id = ? AND provider = ?", JSON.stringify(ids), now(), userId, provider);
}

export async function removeProvider(env, userId, provider) {
  await run(env, "DELETE FROM providers WHERE user_id = ? AND provider = ?", userId, provider);
}

export async function testModel(env, userId, id) {
  const target = await resolveModel(env, userId, id);
  const t0 = Date.now();
  const r = await chatTurn(env, target, { messages: [{ role: "user", content: "Reply with exactly: Novion online" }], max_tokens: 400, effort: "low", stream: false });
  return { ms: Date.now() - t0, text: clip(r.text || "(empty reply)", 300), label: target.label };
}

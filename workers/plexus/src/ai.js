import { TOOLS } from './tools.js';
import * as core from './core.js';
import { he } from './auth.js';
import { PUBLISH_LIMITS } from './content.js';
import * as chat from './chat.js';

const oai = (label, url, key, model, models) => ({ kind: 'openai', label, url, key, model, models });
// Models are suggestions only; the model box accepts any model id the provider supports.
export const PROVIDERS = {
  workers_ai: { kind: 'workers', label: 'Cloudflare Workers AI (free tier, no key)', key: null, model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', models: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'] },
  anthropic: { kind: 'anthropic', label: 'Anthropic (Claude)', key: 'ANTHROPIC_API_KEY', model: 'claude-sonnet-5-5', models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] },
  openai: oai('OpenAI', 'https://api.openai.com/v1/chat/completions', 'OPENAI_API_KEY', 'gpt-4o-mini', ['gpt-4o', 'gpt-4o-mini']),
  gemini: { kind: 'gemini', label: 'Google Gemini', key: 'GEMINI_API_KEY', model: 'gemini-2.0-flash', models: ['gemini-2.0-flash', 'gemini-1.5-pro'] },
  openrouter: oai('OpenRouter (hundreds of models)', 'https://openrouter.ai/api/v1/chat/completions', 'OPENROUTER_API_KEY', 'openrouter/auto', ['openrouter/auto']),
  groq: oai('Groq', 'https://api.groq.com/openai/v1/chat/completions', 'GROQ_API_KEY', 'llama-3.3-70b-versatile', ['llama-3.3-70b-versatile']),
  mistral: oai('Mistral', 'https://api.mistral.ai/v1/chat/completions', 'MISTRAL_API_KEY', 'mistral-small-latest', ['mistral-small-latest', 'mistral-large-latest']),
  xai: oai('xAI (Grok)', 'https://api.x.ai/v1/chat/completions', 'XAI_API_KEY', 'grok-3-mini', ['grok-3-mini']),
  deepseek: oai('DeepSeek', 'https://api.deepseek.com/chat/completions', 'DEEPSEEK_API_KEY', 'deepseek-chat', ['deepseek-chat']),
  together: oai('Together AI', 'https://api.together.xyz/v1/chat/completions', 'TOGETHER_API_KEY', 'meta-llama/Llama-3.3-70B-Instruct-Turbo', ['meta-llama/Llama-3.3-70B-Instruct-Turbo']),
};

export async function providerList(env, user) {
  const e = await core.envFor(env, user.id);
  return Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label, model: p.model, models: p.models, key: p.key, has_key: !p.key || !!e[p.key], tools: p.kind === 'openai' || p.kind === 'anthropic' }));
}

async function bumpQuota(env, user) {
  if (user.admin) return;
  const cap = user.guest ? 10 : 40, day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare('SELECT n FROM usage WHERE user_id=? AND day=?').bind(user.id, day).first();
  if (row && row.n >= cap) throw he(429, 'Daily free-AI limit reached (' + cap + '). Add your own API key under Tokens to keep going.');
  await env.DB.prepare('INSERT INTO usage (user_id,day,n) VALUES (?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET n=n+1').bind(user.id, day).run();
}
const short = (v) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > 12000 ? s.slice(0, 12000) + '...[truncated]' : s; };
async function exec(ctx, name, args) {
  const t = TOOLS.find((x) => x.name === name && x.ai !== false);
  if (!t) return { error: 'unknown tool' };
  try { return await t.run(ctx, args || {}); } catch (e) { return { error: e.message }; }
}
const aiTools = () => TOOLS.filter((t) => t.ai !== false);
const MAX_ROUNDS = 12;
const brief = (v) => { const t = JSON.stringify(v === undefined ? null : v); return t.length > 400 ? t.slice(0, 400) + '...' : JSON.parse(t); };

async function loopOpenAI(p, key, model, system, msgs, ctx, steps) {
  const tools = aiTools().map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } }));
  const messages = [{ role: 'system', content: system }, ...msgs];
  for (let i = 0; i < MAX_ROUNDS; i++) {
    const res = await fetch(p.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify({ model, messages, tools }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw he(502, (j.error && (j.error.message || j.error)) || 'Provider error ' + res.status);
    const m = j.choices[0].message;
    if (!m.tool_calls || !m.tool_calls.length) return m.content || '';
    messages.push({ role: 'assistant', content: m.content || null, tool_calls: m.tool_calls });
    for (const tc of m.tool_calls) {
      let args = {}; try { args = JSON.parse(tc.function.arguments || '{}'); } catch (e) { /* keep {} */ }
      const out = await exec(ctx, tc.function.name, args);
      steps.push({ tool: tc.function.name, args: brief(args), out: brief(out) });
      messages.push({ role: 'tool', tool_call_id: tc.id, content: short(out) });
    }
  }
  return 'Stopped after ' + MAX_ROUNDS + ' tool rounds. Ask me to continue.';
}
async function loopAnthropic(key, model, system, msgs, ctx, steps) {
  const tools = aiTools().map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
  const messages = msgs.slice();
  for (let i = 0; i < MAX_ROUNDS; i++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: 4096, system, messages, tools }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw he(502, (j.error && j.error.message) || 'Provider error ' + res.status);
    const uses = j.content.filter((b) => b.type === 'tool_use');
    if (!uses.length) return j.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    messages.push({ role: 'assistant', content: j.content });
    const results = [];
    for (const u of uses) { const out = await exec(ctx, u.name, u.input); steps.push({ tool: u.name, args: brief(u.input), out: brief(out) }); results.push({ type: 'tool_result', tool_use_id: u.id, content: short(out) }); }
    messages.push({ role: 'user', content: results });
  }
  return 'Stopped after ' + MAX_ROUNDS + ' tool rounds. Ask me to continue.';
}
async function callGemini(key, model, system, msgs) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: msgs.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content) }] })) }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw he(502, (j.error && j.error.message) || 'Provider error ' + res.status);
  return ((j.candidates || [])[0] || { content: { parts: [] } }).content.parts.map((p) => p.text || '').join('');
}

export async function runChat(env, user, b) {
  const p = PROVIDERS[b.provider || 'workers_ai'];
  if (!p) throw he(400, 'unknown provider');
  const model = b.model || p.model;
  const text = String(b.message || '').slice(0, 60000).trim();
  if (!text) throw he(400, 'message required');
  let convId = b.conversation_id, prior = [];
  if (convId) { const conv = await chat.getConv(env, user, convId); b.business_id = conv.business_id; prior = await chat.history(env, convId, 30); }
  else if (b.business_id) await core.getBiz(env, user, b.business_id);
  const msgs = prior.map((m) => ({ role: m.role, content: String(m.content).slice(0, 12000) })).concat([{ role: 'user', content: text }]);
  const system = await chat.buildSystem(env, user, b.business_id || null);
  let key = null;
  if (p.key) { key = (await core.envFor(env, user.id))[p.key]; if (!key) throw he(400, 'Add your ' + p.key + ' under Tokens first.'); }
  else await bumpQuota(env, user);
  const ctx = { env, user }, steps = [];
  let reply;
  if (p.kind === 'openai') reply = await loopOpenAI(p, key, model, system, msgs, ctx, steps);
  else if (p.kind === 'anthropic') reply = await loopAnthropic(key, model, system, msgs, ctx, steps);
  else if (p.kind === 'gemini') reply = await callGemini(key, model, system, msgs);
  else { const r = await env.AI.run(model, { messages: [{ role: 'system', content: system }, ...msgs], max_tokens: 1500 }); reply = r.response || ''; }
  reply = reply || '(no reply)';
  if (!convId) convId = await chat.createConv(env, user, { business_id: b.business_id, title: text.replace(/\s+/g, ' ').slice(0, 60), provider: b.provider || 'workers_ai', model });
  await chat.saveTurn(env, convId, text, reply, steps, b.provider || 'workers_ai', model);
  return { reply, steps, conversation_id: convId, provider: b.provider || 'workers_ai', model };
}

export async function generateDrafts(env, user, { brief, platforms, tone }) {
  if (!env.AI) throw new Error('No AI binding on this Worker');
  await bumpQuota(env, user);
  const prompt = 'Write one social post per platform from this brief. Tone: ' + (tone || 'friendly, direct') + '.\nLimits: ' + platforms.map((p) => p + ' max ' + PUBLISH_LIMITS[p] + ' chars').join('; ') + '.\nBrief: ' + brief + '\nReply with ONLY JSON like {"' + platforms[0] + '":"text"} covering: ' + platforms.join(', ') + '.';
  const r = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: [{ role: 'user', content: prompt }], max_tokens: 700 });
  const m = String(r.response || '').match(/\{[\s\S]*\}/);
  let parsed = {}; try { parsed = m ? JSON.parse(m[0]) : {}; } catch (e) { /* fall back to brief */ }
  return Object.fromEntries(platforms.map((p) => [p, String(parsed[p] || brief).slice(0, PUBLISH_LIMITS[p])]));
}

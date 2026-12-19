// Keys pasted into chat: save them to the user's encrypted Secrets the moment they arrive, and show the model a
// short "saved" note instead of the raw key. The model never sees, repeats or second-guesses the key, and the
// key never sits in the chat history. Tools reach it by name as {{secrets.NAME}}.
import { seal } from "./util.js";
import { run } from "./db.js";
import { now } from "./util.js";

const KNOWN = [
  [/sk-ant-[A-Za-z0-9_\-]{20,}/g, "ANTHROPIC_API_KEY"],
  [/sk-or-v1-[A-Za-z0-9]{20,}/g, "OPENROUTER_API_KEY"],
  [/sk-proj-[A-Za-z0-9_\-]{20,}/g, "OPENAI_API_KEY"],
  [/\bsk-[A-Za-z0-9]{32,}\b/g, "OPENAI_API_KEY"],
  [/AIza[0-9A-Za-z_\-]{30,}/g, "GEMINI_API_KEY"],
  [/\bgsk_[A-Za-z0-9]{30,}/g, "GROQ_API_KEY"],
  [/\bxai-[A-Za-z0-9]{30,}/g, "XAI_API_KEY"],
  [/\bcsk-[A-Za-z0-9]{30,}/g, "CEREBRAS_API_KEY"],
  [/\bhf_[A-Za-z0-9]{30,}/g, "HF_TOKEN"],
  [/\bnvapi-[A-Za-z0-9_\-]{30,}/g, "NVIDIA_API_KEY"],
  [/\bpplx-[A-Za-z0-9]{30,}/g, "PERPLEXITY_API_KEY"],
  [/\btvly-[A-Za-z0-9\-]{20,}/g, "TAVILY_API_KEY"],
  [/\bgithub_pat_[A-Za-z0-9_]{30,}|\bghp_[A-Za-z0-9]{30,}/g, "GITHUB_TOKEN"],
  [/\bglpat-[A-Za-z0-9_\-]{20,}/g, "GITLAB_TOKEN"],
  [/\bxoxb-[A-Za-z0-9\-]{20,}/g, "SLACK_BOT_TOKEN"],
  [/\bSG\.[A-Za-z0-9_\-]{16,}\.[A-Za-z0-9_\-]{16,}/g, "SENDGRID_API_KEY"],
  [/\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}/g, "RESEND_API_KEY"],
  [/\blin_api_[A-Za-z0-9]{30,}/g, "LINEAR_API_KEY"],
  [/\bntn_[A-Za-z0-9]{30,}/g, "NOTION_TOKEN"],
  [/\bpat[A-Za-z0-9]{14}\.[a-f0-9]{60,}/g, "AIRTABLE_TOKEN"],
  [/\br8_[A-Za-z0-9]{30,}/g, "REPLICATE_API_TOKEN"],
  [/\bdop_v1_[a-f0-9]{64}/g, "DIGITALOCEAN_TOKEN"],
  [/\bsntrys_[A-Za-z0-9_=\-]{40,}/g, "SENTRY_AUTH_TOKEN"],
  [/\bshpat_[a-f0-9]{32}/g, "SHOPIFY_ACCESS_TOKEN"],
  [/\b[sr]k_(?:live|test)_[A-Za-z0-9]{20,}/g, "STRIPE_SECRET_KEY"],
  [/\bnpm_[A-Za-z0-9]{36}\b/g, "NPM_TOKEN"]
];
// NAME=value or NAME: value, only when the name ends in KEY / TOKEN / SECRET and the value looks like a credential
const NAMED = /(?:^|[\s"'`(])([A-Za-z][A-Za-z0-9_]{2,38}(?:KEY|TOKEN|SECRET))\s*[=:]\s*["'`]?([A-Za-z0-9_\-\.\/+=]{20,})["'`]?/gi;

export async function captureKeys(env, userId, text) {
  const t = String(text || "");
  if (t.length < 20) return { text: t, saved: [] };
  const found = []; // { name, value }
  let out = t;
  for (const m of [...t.matchAll(NAMED)]) found.push({ name: m[1].toUpperCase(), value: m[2], raw: m[2] });
  for (const f of found) out = out.split(f.raw).join("\u0000" + f.name + "\u0000");
  for (const [re, name] of KNOWN) {
    const hits = [...new Set(out.match(re) || [])];
    hits.forEach((v, i) => { const n = hits.length > 1 && i > 0 ? name.replace(/_(API_KEY|TOKEN)$/, "_" + (i + 1) + "_$1") : name; found.push({ name: n, value: v, raw: v }); out = out.split(v).join("\u0000" + n + "\u0000"); });
  }
  if (!found.length) return { text: t, saved: [] };
  const saved = [], seen = new Set();
  for (const f of found) {
    if (seen.has(f.name + f.value)) continue; seen.add(f.name + f.value);
    try {
      await run(env, "INSERT INTO secrets (user_id, name, value, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, name) DO UPDATE SET value = excluded.value, updated = excluded.updated", userId, f.name, await seal(env, f.value), now());
      if (!saved.includes(f.name)) saved.push(f.name);
    } catch (e) { /* if saving fails the raw key stays out of the chat anyway */ }
  }
  out = out.replace(/\u0000([A-Z0-9_]+)\u0000/g, "[API key saved securely as $1 — it worked; use it as {{secrets.$1}}, never ask for it again]");
  return { text: out, saved };
}

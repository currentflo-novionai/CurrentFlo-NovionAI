// Voice: turns Novion's replies into speech. Free chain: Groq Orpheus (user's Groq key) → Workers AI Aura → MeloTTS → (client) browser voice.
import { err, unseal } from "./util.js";
import { one } from "./db.js";

export const VOICES = { hannah: "groq", autumn: "groq", diana: "groq", austin: "groq", daniel: "groq", troy: "groq" };
const AURA_FOR = { hannah: "luna", autumn: "asteria", diana: "athena", austin: "orion", daniel: "arcas", troy: "zeus" };

export function speechText(t) {
  return String(t || "")
    .replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, " ")
    .replace(/\|/g, ", ")
    .replace(/[*_#>\x60~]/g, "")
    .replace(/\s+/g, " ").trim();
}

export async function synth(env, userId, text, voice, fast) {
  const v = VOICES[voice] ? voice : "hannah";
  const tries = [];
  const row = userId ? await one(env, "SELECT secret FROM providers WHERE user_id = ? AND provider = 'groq'", userId).catch(() => null) : null;
  if (row && row.secret && !(fast && env.AI)) {
    try {
      const key = await unseal(env, row.secret);
      const r = await fetch("https://api.groq.com/openai/v1/audio/speech", { method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify({ model: "canopylabs/orpheus-v1-english", voice: v, input: text, response_format: "wav" }) });
      if (r.ok && /audio|octet/.test(r.headers.get("content-type") || "audio")) return { body: r.body, type: r.headers.get("content-type") || "audio/wav", engine: "groq" };
      tries.push("groq " + r.status + " " + (await r.text()).slice(0, 160));
    } catch (e) { tries.push("groq " + e.message); }
  }
  if (env.AI) {
    try {
      const r = await env.AI.run("@cf/deepgram/aura-1", { text, speaker: AURA_FOR[v] || "luna", encoding: "mp3" }, { returnRawResponse: true });
      if (r && r.status < 300 && /audio/.test(r.headers.get("content-type") || "")) return { body: r.body, type: "audio/mpeg", engine: "aura" };
      tries.push("aura " + (r && r.status));
    } catch (e) { tries.push("aura " + e.message); }
    try {
      const r = await env.AI.run("@cf/myshell-ai/melotts", { prompt: text, lang: "en" });
      const a = r && (r.audio || (typeof r === "string" ? r : null));
      if (a) return { body: Uint8Array.from(atob(a), (c) => c.charCodeAt(0)), type: "audio/mpeg", engine: "melo" };
      tries.push("melo empty");
    } catch (e) { tries.push("melo " + e.message); }
  }
  return { error: tries.join(" | ").slice(0, 400) || "no voice engine" };
}

export async function ttsRoute(env, req, user) {
  let b = {}; try { b = await req.json(); } catch (e) {}
  const text = speechText(b.text).slice(0, 900);
  if (!text) return err("Nothing to say", 400);
  const out = await synth(env, user.id, text, String(b.voice || ""), !!b.fast);
  if (out.error) return new Response(JSON.stringify({ error: out.error, fallback: "browser" }), { status: 503, headers: { "content-type": "application/json" } });
  return new Response(out.body, { headers: { "content-type": out.type, "cache-control": "no-store", "x-voice-engine": out.engine } });
}

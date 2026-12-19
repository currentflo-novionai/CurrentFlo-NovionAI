// Split out of agent.js. Behaviour unchanged.
import { resolveModel as resolveModelV } from "./llm.js";
import { all } from "./db.js";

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

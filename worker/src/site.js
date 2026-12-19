// Fast site builds: "build me a website on Wix" goes straight down one fixed path, with no model
// guesswork: the fastest working model writes the whole page, Novion creates a new Wix site with
// hosting, uploads the page and replies with the live link. This is the path that built sites in
// about 26 seconds; it never edits or overwrites a site that already exists.
// House rule: no template literals.
import { uid, now, parse, clip } from "./util.js";
import { all, one, run } from "./db.js";
import { chatTurn, resolveModel } from "./llm.js";
import { connectorPool } from "./mcp.js";
import { runBuiltin } from "./builtins.js";

const BUILD = /\b(build|make|create|design|launch|set ?up|start|spin up|generate|code)\b[\s\S]{0,80}\b(web ?site|site|landing ?page|home ?page|web ?page)\b/i;
const EDIT = /\b(update|edit|change|fix|redo|tweak|modify|existing|current one|add (a |an )?(page|section)|redesign|this site|that site|the same site)\b/i;
const LIVE = /\bwix\b|\b(publish|go live|get it (live|active|online|up)|make it (live|active)|launch|host|put it (online|live|up)|active|live)\b/i;

export function isSiteBuild(text) { const t = String(text || ""); return BUILD.test(t) && LIVE.test(t) && !EDIT.test(t); }

const SITE_SYSTEM = "You are a senior web designer and front-end engineer. Write ONE complete, production-quality, self-contained HTML document for the brief: semantic HTML5, all CSS in one <style> with CSS variables, a modern system font stack, a striking hero, the sections the brief calls for (with real, specific, persuasive copy written for this business; no lorem ipsum, no placeholders, no TODOs), clear calls to action, hover and focus states, a sticky header with smooth-scroll navigation, a footer, a mobile-first responsive layout, accessible labels and contrast, and small vanilla JavaScript only where it adds value (menu toggle, simple form validation). No external images, fonts or libraries: use CSS gradients, shapes, emoji or inline SVG. Aim for 300-600 lines. Output ONLY the HTML document, starting with <!DOCTYPE html>, with no explanation and no code fences.";

const STOP = new Set("build make create design launch set up start spin generate code a an the my our me for to on in of and with that this it get go put make new website web site sites landing page home webpage wix live active online publish host please can you i want need".split(" "));
function siteName(text) {
  const q = String(text || "").match(/["“']([^"”']{3,40})["”']/);
  const words = (q ? q[1] : String(text || "")).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)).slice(0, 3);
  const s = words.join("-").slice(0, 32);
  return (s ? s + "-site" : "novion-site").replace(/-+/g, "-");
}

async function deadToday(env, userId) {
  const day = new Date().toISOString().slice(0, 10);
  const r = await all(env, "SELECT provider FROM model_usage WHERE day = ? AND (out = 1 OR out > ?) AND (scope = ? OR scope = '*')", day, Date.now(), userId).catch(() => []);
  return new Set(r.map((x) => String(x.provider).split("|")[0]));
}
async function writerModels(env, user, settings) {
  const rows = await all(env, "SELECT provider FROM providers WHERE user_id = ? AND (secret IS NOT NULL OR base_url IS NOT NULL)", user.id).catch(() => []);
  const have = new Set(rows.map((r) => r.provider));
  if (env.ANTHROPIC_API_KEY) have.add("anthropic");
  const dead = await deadToday(env, user.id);
  const list = [];
  if (settings.siteModel) list.push(String(settings.siteModel));
  if (have.has("nvidia")) list.push("nvidia:nvidia/nemotron-3.5-lightning-30b-a3b");
  if (have.has("anthropic")) list.push("anthropic:claude-haiku-5-5");
  if (have.has("cerebras")) list.push("cerebras:gpt-oss-120b");
  if (have.has("ollama")) list.push("ollama:gpt-oss:120b");
  list.push("@cf/openai/gpt-oss-120b");
  return [...new Set(list)].filter((m) => { const p = m.startsWith("@cf/") ? "workers" : m.split(":")[0]; return !dead.has(p) && !/^(anthropic|meta|openai|deepseek|xai|together|huggingface|bedrock)$/.test(p); }); // v30: free models only
}

// Runs the whole build. Returns null when it can't apply (no Wix connected), else { text, tools }.
export async function fastSite(env, user, conv, ask, past, settings, out) {
  const conn = await one(env, "SELECT * FROM connectors WHERE user_id = ? AND preset = 'wix' AND enabled = 1 AND status = 'connected' AND tools IS NOT NULL ORDER BY updated DESC LIMIT 1", user.id).catch(() => null);
  if (!conn) return null;
  const t0 = Date.now();
  const tools = [];
  const step = async (label, fn) => {
    const id = uid("tc"), s0 = Date.now();
    await out.send({ type: "tool_start", id, name: "fast_site", label, kind: "builtin", input: {} });
    await out.send({ type: "status", text: label + "…" });
    let res, ok = true;
    try { res = await fn(); } catch (e) { ok = false; res = { error: String(e && e.message || e) }; }
    if (res && res.error) ok = false;
    const output = clip(typeof res === "string" ? res : JSON.stringify(res), 1500);
    const entry = { id, name: "fast_site", label, kind: "builtin", input: {}, ok, output, brief: clip(output, 300), ms: Date.now() - s0, ui: res && res.ui || null };
    tools.push(entry);
    await out.send({ type: "tool_end", id, ok, output, ui: entry.ui, ms: entry.ms });
    if (!ok) throw new Error(label + " failed: " + ((res && res.error) || "unknown error"));
    return res;
  };
  const name = siteName(ask);
  const context = past.slice(-6, -1).map((m) => (m.role === "user" ? "User: " : "Assistant: ") + clip(String(m.content || ""), 700)).join("\n");
  const brief = "Request: " + ask + (context ? "\n\nEarlier in this chat:\n" + context : "") + (env.OWNER_ID && user && user.id === env.OWNER_ID ? "\n\n" + (env.OWNER_BRIEF || "Use the owner's business details only if the request gives them.") : "\n\nUse only the business details given in the request. Never invent an owner, address, phone number or email.");
  const pool = connectorPool(env);
  try {
    // Start creating the Wix site as soon as the writer is clearly working, so provisioning overlaps with writing.
    let createdP = null;
    const makeSite = () => step("Create the Wix site", async () => {
      const sr = await one(env, "SELECT data FROM settings WHERE user_id = ?", user.id);
      const sd = parse(sr && sr.data, {});
      let anyId = sd.wixAnySite;
      if (!anyId) {
        const ls = await pool.call(conn, "ListWixSites", { cursor: "", limit: 1, nameSearch: "" });
        const m = String(ls.text).match(/"id"\s*:\s*"([0-9a-f-]{36})"/); anyId = m && m[1];
        if (anyId) { sd.wixAnySite = anyId; await run(env, "INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", user.id, JSON.stringify(sd)).catch(() => {}); }
      }
      const code = "async function run() {\n  return wix.request({ scope: 'account', method: 'POST', url: 'https://www.wixapis.com/headless-business-setup/v1/headless-business/provision', body: { origin: 'agent', newMetasite: { namingStrategy: { metaSiteName: " + JSON.stringify(name) + " } }, synchronousSteps: ['SET_METASITE_NAME', 'CONFIGURE_HEADLESS_APP'] } });\n}";
      const pr = await pool.call(conn, "ExecuteWixAPI", Object.assign({ code, reason: "Create a new Wix site with file hosting for the user's website", sourceDocUrls: ["https://dev.wix.com/docs/api-reference/account-level/sites/skills/upload-a-website-or-html-files.md"] }, anyId ? { siteId: anyId } : {}));
      const mm = String(pr.text).match(/"metaSiteId"\s*:\s*"([0-9a-f-]{36})"/);
      return mm ? { site_id: mm[1] } : { error: "Wix didn't create the site: " + clip(String(pr.text), 300) };
    });
    // 1) Write the page with the fastest working model.
    const written = await step("Write the website", async () => {
      let last = "no model available";
      for (const mid of await writerModels(env, user, settings)) {
        let t; try { t = await resolveModel(env, user.id, mid); } catch (e) { continue; }
        const w0 = Date.now(); let got = 0, shown = 0;
        try {
          await out.send({ type: "status", text: "Writing the site with " + t.label + "…" });
          const r = await chatTurn(env, t, { messages: [{ role: "system", content: SITE_SYSTEM }, { role: "user", content: "Site name: " + name + "\n\n" + brief }], max_tokens: 14000, stream: true, effort: "low" }, { text: (d) => { got += d.length; if (!createdP && got > 2500) { createdP = makeSite(); createdP.catch(() => {}); } if (got - shown > 5000) { shown = got; out.send({ type: "status", text: "Writing the site… " + Math.round(got / 1000) + " KB" }); } } });
          let h = String(r.text || "").trim().replace(/^\x60\x60\x60[a-z]*\s*/i, "").replace(/\x60\x60\x60\s*$/, "").trim();
          const at = h.search(/<!doctype html|<html[\s>]/i);
          if (at > 0) h = h.slice(at);
          if (h.length > 1500 && /<\/(html|body)>/i.test(h)) return { html: h, model: t.label, seconds: Math.round((Date.now() - w0) / 1000) };
          last = t.label + " returned an incomplete page";
        } catch (e) { last = t.label + ": " + String(e && e.message || e).slice(0, 160); }
      }
      return { error: last };
    });
    const artP = runBuiltin(env, user, conv, "create_artifact", { title: name + " (website)", type: "html", content: written.html }, (ev) => out.send(ev)).then((ca) => (ca && ca.output && ca.output.artifact_id) || null).catch(() => null);
    const created = await (createdP || makeSite());
    // 3) Upload and publish.
    const pub = await step("Publish on Wix", async () => {
      const upr = await pool.call(conn, "UploadHeadlessWebsiteFiles", { siteId: created.site_id, files: "=== FILE: index.html ===\n" + written.html, replaceAll: true, prepare: false, siteAccess: "MCP only", agentIdentity: "Novion", reason: "Publish the website Novion wrote", sourceDocUrls: [] });
      const txt = String(upr.text);
      const lm = txt.match(/https:\/\/[^\s"')\]]+\.wix-site-host\.com[^\s"')\]]*/);
      if (!lm) return { error: "Upload didn't return a live link: " + clip(txt, 300) };
      return { live_url: lm[0], ui: { sources: [{ title: "Your live website", url: lm[0] }] } };
    });
    const artId = await artP;
    const secs = Math.round((Date.now() - t0) / 1000);
    const text = "Your new site is live: **[" + name + "](" + pub.live_url + ")**\n\nBuilt and published in " + secs + " seconds (page written by " + written.model + ")." + (artId ? " The code is in the side panel if you want to look at it." : "") + "\n\nTell me what to change (sections, colors, wording) and I'll update it.";
    return { text, tools, live_url: pub.live_url, site_id: created.site_id, name };
  } catch (e) {
    return { text: "", tools, error: String(e && e.message || e) };
  } finally { await pool.closeAll().catch(() => {}); }
}

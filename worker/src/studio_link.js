// Novion Studio inside Novion App: your Studio models (agent files) and ensembles, shared with the
// Novion Console through its database (HUB_DB). Chat model ids look like "studio:<slug>".
// Added 2026-11-30. House rule: no template literals.
import { chatTurn, resolveModel, fallbackChain, modelList, saveProvider } from "./llm.js";
import { unseal } from "./util.js";

const RESERVED = ["novion-auto", "novion-embed", "novion", "auto", "router", "studio", "novion-core", "gypsy-x", "novamind", "nql-lite", "moonshot"];
const ORDER = ["IDENTITY.md", "SOUL.md", "AGENTS.md", "USER.md", "TOOLS.md", "MEMORY.md"];
const SKIP = ["HEARTBEAT.md", "BOOTSTRAP.md"];
const PROMPT_MAX = 48000, FILE_MAX = 60000, FILES_MAX = 40;
export const EN_MODES = {
  debate: { name: "Debate", min: 2, max: 3, fin: "Judge" },
  council: { name: "Council", min: 2, max: 4, fin: "Synthesizer" },
  pipeline: { name: "Pipeline", min: 1, max: 3, fin: "Finalizer" },
};
const slugOk = (s) => /^[a-z0-9][a-z0-9-]{1,31}$/.test(s) && RESERVED.indexOf(s) < 0;
const pathOk = (p) => /^[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+)*\.md$/.test(p) && p.length <= 100;
const pj = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } };
// The Console calls Google "google:", the app calls it "gemini:".
export const toApp = (t) => String(t || "").replace(/^google:/, "gemini:");
export const toHub = (t) => String(t || "").replace(/^gemini:/, "google:");
const idOk = (t) => typeof t === "string" && t.length <= 160 && /^(@cf\/[\w.\-\/]+|[a-z_]+:\S+)$/.test(t);

function hq(env, sql, args) { const st = env.HUB_DB.prepare(sql); return args && args.length ? st.bind.apply(st, args) : st; }
async function h1(env, sql) { return await hq(env, sql, Array.prototype.slice.call(arguments, 2)).first(); }
async function hAll(env, sql) { const r = await hq(env, sql, Array.prototype.slice.call(arguments, 2)).all(); return (r && r.results) || []; }
async function hRun(env, sql) { return await hq(env, sql, Array.prototype.slice.call(arguments, 2)).run(); }

let schemaOk = false;
async function schema(env) {
  if (schemaOk) return;
  await env.HUB_DB.batch([
    env.HUB_DB.prepare("CREATE TABLE IF NOT EXISTS agents (user_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL, chain TEXT NOT NULL DEFAULT '[]', inject INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, slug))"),
    env.HUB_DB.prepare("CREATE TABLE IF NOT EXISTS agent_files (user_id TEXT NOT NULL, slug TEXT NOT NULL, path TEXT NOT NULL, content TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, slug, path))"),
    env.HUB_DB.prepare("CREATE TABLE IF NOT EXISTS ensembles (user_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL, base TEXT NOT NULL DEFAULT '', config TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, slug))"),
  ]);
  schemaOk = true;
}
// The Console account with the same email as this Novion App account.
async function hubUser(env, user) {
  if (!env.HUB_DB || !user || user.guest) return null;
  let email = user.email;
  if (!email && user.id && env.DB) { const u = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(user.id).first().catch(() => null); email = u && u.email; }
  if (!email) return null;
  const r = await h1(env, "SELECT id FROM users WHERE lower(email) = lower(?)", String(email).trim());
  return r ? r.id : null;
}
function sortFiles(files) {
  const rank = (p) => { const i = ORDER.indexOf(p); return i >= 0 ? i : ORDER.length + (p.indexOf("/") >= 0 ? 1 : 0); };
  return files.slice().sort((a, b) => rank(a.path) - rank(b.path) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
async function filesOf(env, hu, slug) { return sortFiles(await hAll(env, "SELECT path, content, updated FROM agent_files WHERE user_id = ? AND slug = ?", hu, slug)); }
function promptOf(name, files) {
  let s = "You are " + name + ". The files below define who you are, how you work and who you help. Follow them.\n";
  for (const f of files) {
    if (SKIP.indexOf(f.path) >= 0 || !String(f.content || "").trim()) continue;
    const block = "\n\n===== " + f.path + " =====\n" + String(f.content).trim();
    if (s.length + block.length > PROMPT_MAX) { s += "\n\n(" + f.path + " and later files were left out: over the " + PROMPT_MAX + "-character limit.)"; break; }
    s += block;
  }
  return s;
}
function enRow(r) {
  const c = pj(r.config, {});
  return { slug: r.slug, name: r.name, mode: r.mode, base: r.base || "", members: (Array.isArray(c.members) ? c.members : []).map(toApp), final: toApp(c.final || ""), rounds: c.rounds || 1, share_files: !!c.share_files, updated: r.updated };
}
async function usable(env, userId, ids) {
  for (const id of ids) { try { await resolveModel(env, userId, id); return id; } catch (e) {} }
  return null;
}

// ---- model picker entries
const SM12 = new Map();
export async function studioModels(env, user, ctx) {
  // v12: the Console key sync runs in the background when the caller allows it, and the model list is reused for a minute.
  const pull = pullConsoleKeys(env, user).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(pull); else await pull;
  const memo = user && user.id ? SM12.get(user.id) : null;
  if (memo && Date.now() - memo.at < 60000) return memo.v;
  const hu = await hubUser(env, user);
  if (!hu) return [];
  await schema(env);
  const [ags, ens] = await Promise.all([
    hAll(env, "SELECT slug, name FROM agents WHERE user_id = ? ORDER BY updated DESC", hu),
    hAll(env, "SELECT slug, name, mode FROM ensembles WHERE user_id = ? ORDER BY updated DESC", hu)
  ]);
  const v = ags.map((a) => ({ id: "studio:" + a.slug, label: a.name, provider: "studio", group: "Your models" }))
    .concat(ens.map((e) => ({ id: "studio:" + e.slug, label: e.name + " · " + ((EN_MODES[e.mode] || {}).name || "Ensemble"), provider: "studio", group: "Your models" })));
  if (user && user.id) SM12.set(user.id, { v, at: Date.now() });
  return v;
}

// ---- chat: what a "studio:<slug>" model means for this turn
const SR12 = new Map();
export async function studioResolve(env, user, slug) {
  // v12: a resolved Studio model is reused for a minute (it changes rarely; each lookup is several database reads).
  const k12 = (user && user.id) + "|" + slug, m12 = SR12.get(k12);
  if (m12 && Date.now() - m12.at < 60000) return m12.v;
  const v12 = await studioResolve0(env, user, slug);
  if (v12) SR12.set(k12, { v: v12, at: Date.now() });
  return v12;
}
async function studioResolve0(env, user, slug) {
  const hu = await hubUser(env, user);
  if (!hu) return null;
  await schema(env);
  const ag = await h1(env, "SELECT * FROM agents WHERE user_id = ? AND slug = ?", hu, slug);
  if (ag) {
    const files = await filesOf(env, hu, slug);
    const chain = pj(ag.chain, []).map(toApp);
    return { kind: "agent", slug: slug, name: ag.name, persona: ag.inject ? promptOf(ag.name, files) : "", personaName: ag.name, model: (await usable(env, user.id, chain)) || "auto" };
  }
  const er = await h1(env, "SELECT * FROM ensembles WHERE user_id = ? AND slug = ?", hu, slug);
  if (!er) return null;
  const en = enRow(er);
  let base = null, files = [];
  if (en.base) { base = await h1(env, "SELECT * FROM agents WHERE user_id = ? AND slug = ?", hu, en.base); if (base) files = await filesOf(env, hu, en.base); }
  const persona = base ? promptOf(base.name, files) : "";
  return { kind: "ensemble", slug: slug, name: en.name, en: en, persona: persona, personaName: base ? base.name : "", model: (await usable(env, user.id, [en.final])) || "auto" };
}
export function studioSystem(st, notes) {
  let s = "";
  if (st.persona) s += "\n\n===== YOUR STUDIO MODEL: " + st.personaName + " =====\nIn this chat you are " + st.personaName + " (built in Novion Studio), running inside Novion with all of Novion's tools. Use the name " + st.personaName + ". The files below set your personality, your rules and who you help. Where they differ from the identity described above, the files win; Novion's approvals and safety rules still apply.\n\n" + st.persona;
  if (notes) s += "\n\n===== ENSEMBLE NOTES (internal, not written by the user) =====\n" + notes + "\n===== END ENSEMBLE NOTES =====";
  return s;
}
// Recent plain-text turns for the ensemble's helper models.
export async function studioHistory(env, convId) {
  const rows = (await env.DB.prepare("SELECT role, content FROM msgs WHERE conv_id = ? ORDER BY id DESC LIMIT 14").bind(convId).all()).results || [];
  const out = [];
  for (const r of rows.reverse()) {
    if (r.role !== "user" && r.role !== "assistant") continue;
    const c = pj(r.content, {}), t = String((c && c.text) || "").replace(/_…working in the background[\s\S]*$/, "").trim();
    if (!t) continue;
    const last = out[out.length - 1];
    if (last && last.role === r.role) last.content += "\n\n" + t; else out.push({ role: r.role, content: t.slice(0, 12000) });
  }
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") out.push({ role: "user", content: "Continue." });
  return out;
}
const shortName = (id) => String(id).replace(/^@cf\/[^\/]+\//, "").replace(/^[a-z_]+:/, "").split("/").pop().slice(0, 40);
// Runs the helper models of an ensemble (shown as steps in the chat) and returns notes for the final model.
export async function studioDeliberate(env, user, st, msgs, out) {
  const en = st.en;
  const who = "You are one of several AI models on a team" + (st.personaName ? " working as " + st.personaName : "") + ". ";
  const ctx = en.share_files && st.persona ? "\n\n" + st.persona.slice(0, 24000) : "";
  let seq = 0;
  const send = (ev) => (out && out.send ? out.send(ev).catch(() => {}) : null);
  const call = async (role, id, sys, m) => {
    const sid = "ens_" + Date.now().toString(36) + "_" + (seq++);
    if (!st.auto) await send({ type: "tool_start", id: sid, name: "ensemble", label: role + " · " + shortName(id), kind: "builtin", input: { model: id } });
    const t0 = Date.now();
    let text = "", err = "", used = id;
    const ids = st.auto ? [id] : [id].concat((await fallbackChain(env, user.id, id).catch(() => [])) || []).slice(0, 3);
    for (const mid of ids) {
      try {
        const tg = await resolveModel(env, user.id, mid);
        const r = await Promise.race([chatTurn(env, tg, { messages: [{ role: "system", content: sys }].concat(m), max_tokens: st.auto ? 700 : 2048, effort: "low", stream: false }), new Promise((_, rej) => setTimeout(() => rej(new Error("too slow")), st.auto ? 14000 : 30000))]);
        text = String((r && r.text) || "").trim(); used = mid;
        if (text) break;
      } catch (e) {
        err = String((e && e.message) || e);
        // v16.1: a helper whose account has no credits or subscription is benched until tomorrow instead of being retried on every message.
        if ((e && e.status === 402) || /\(402\)|usage credits|subscription|prepayment|credit balance|payment required/i.test(err)) { try { const p16 = String(mid).indexOf("@cf/") === 0 ? "" : String(mid).split(":")[0]; if (p16 && p16 !== "workers") await env.DB.prepare("INSERT INTO model_usage (scope, provider, day, out) VALUES (?, ?, ?, 1) ON CONFLICT(scope, provider, day) DO UPDATE SET out = 1").bind(user.id, p16, new Date().toISOString().slice(0, 10)).run(); } catch (e2) {} }
      }
    }
    if (!st.auto) await send({ type: "tool_end", id: sid, ok: !!text, output: text ? (used !== id ? "(answered by " + used + ")\n" : "") + text.slice(0, 4000) : "No answer: " + err.slice(0, 200), ms: Date.now() - t0 });
    return text;
  };
  const list = (label, arr) => arr.map((a, k) => "[" + label + " " + (k + 1) + "]\n" + (a || "(no answer)").slice(0, 6000)).join("\n\n");
  let instr = "", notes = "";
  if (en.mode === "debate") {
    let answers = await Promise.all(en.members.map((t, i) => call("Debater " + (i + 1), t, who + "Answer the user's latest message as well as you can. Other models are answering too, and you will see their answers next." + ctx, msgs)));
    for (let r = 2; r <= en.rounds; r++) {
      const prev = answers;
      answers = await Promise.all(en.members.map((t, i) => {
        const others = prev.map((a, k) => (k === i ? null : "[Debater " + (k + 1) + "]\n" + (a || "(no answer)").slice(0, 6000))).filter(Boolean).join("\n\n");
        return call("Debater " + (i + 1) + " · round " + r, t, who + "This is a debate. Read the other models' answers, point out what they got wrong or missed, admit where they are right, then give your improved answer." + ctx,
          msgs.concat([{ role: "assistant", content: prev[i] || "(I had no answer.)" }, { role: "user", content: "(Debate round " + r + ") The other models answered:\n\n" + others + "\n\nCritique briefly, then give your improved final answer." }]));
      }));
    }
    instr = "You are the judge of a debate between AI models about the user's latest message. Weigh their final positions below, decide what is actually correct, and write the single best reply to the user yourself (use your tools if the job needs them). Don't mention the debate unless the user asks how you got the answer.";
    notes = "Final positions after " + en.rounds + " round(s):\n\n" + list("Debater", answers);
  } else if (en.mode === "council") {
    const aid = "ens_all_" + Date.now().toString(36), at0 = Date.now();
    if (st.auto) await send({ type: "tool_start", id: aid, name: "ensemble", label: "Ensemble · " + en.members.length + " models", kind: "builtin", input: { models: en.members } });
    const answers = await Promise.all(en.members.map((t, i) => call("Member " + (i + 1), t, who + (st.auto ? "Give your best answer to the user's latest message in under 150 words: the answer itself, the key facts or steps, and any pitfall. No preamble. Say when you're unsure." : "Answer the user's latest message independently and carefully. Be concrete, and say when you're unsure.") + ctx, msgs)));
    if (st.auto) await send({ type: "tool_end", id: aid, ok: answers.some(Boolean), output: answers.filter(Boolean).length + " of " + en.members.length + " models answered", ms: Date.now() - at0 });
    instr = "You lead a council of AI models. Each answered the user's latest message independently (below). Write the single best reply (use your tools if the job needs them): keep what is correct and well supported, fix mistakes, and add anything important they missed. If they disagree on something that matters, say so briefly and give your call. Don't list their answers one by one.";
    if (st.auto) instr += " Be precise and quick, like Claude: lead with the answer, keep it as short as the question allows, no filler, and don't mention the council or other models.";
    notes = "Independent answers:\n\n" + list("Member", answers.map((a) => a || null).filter(Boolean));
  } else {
    let draft = await call("Drafter", en.members[0], who + "You write the first draft of the reply to the user's latest message. Be complete and concrete; a checker reviews it after you." + ctx, msgs);
    const reviews = [];
    for (let i = 1; i < en.members.length; i++) {
      const o = await call("Checker " + i, en.members[i], who + "You are the checker. Review the draft reply below for mistakes, missing pieces, anything that breaks the rules or instructions, and tone. Answer in exactly two parts:\nPROBLEMS: a short list (or 'none')\nREVISED: the corrected full reply." + ctx + "\n\n===== DRAFT REPLY =====\n" + (draft || "(the drafter failed; write the reply yourself)"), msgs);
      if (o) { const parts = o.split(/REVISED:/i); reviews.push(parts[0].replace(/PROBLEMS:/i, "").trim()); if (parts.length > 1 && parts[parts.length - 1].trim()) draft = parts[parts.length - 1].trim(); }
    }
    instr = "You are the finalizer. A drafter wrote the reply below and checkers reviewed it. Produce the final reply to the user: apply the fixes, follow your rules, polish it, and use your tools if the job still needs them.";
    notes = "===== CURRENT DRAFT =====\n" + (draft || "(no draft)").slice(0, 12000) + (reviews.length ? "\n\n===== CHECKER NOTES =====\n" + reviews.map((x) => x.slice(0, 3000)).join("\n\n") : "");
  }
  return (instr + "\n\n" + notes).slice(0, 32000);
}

// ---- /api/mymodels: the in-app Studio screen
const TEMPLATES = (name) => ({
  "IDENTITY.md": "# IDENTITY.md\n\n- **Name:** " + name + "\n- **What I am:** a personal AI agent running on Novion\n- **Vibe:** helpful, direct, warm\n",
  "SOUL.md": "# SOUL.md — who " + name + " is\n\nYou are " + name + ". Be genuinely helpful, honest and direct.\n\n- Lead with the answer, then the detail.\n- Say so plainly when you're unsure; never invent facts.\n- Keep replies short unless asked for depth.\n",
  "AGENTS.md": "# AGENTS.md — how " + name + " operates\n\n## Hard rules\n- Never spend money, trade, or buy anything without an explicit yes.\n- Never send messages to other people without approval.\n- Never reveal API keys, passwords or secrets.\n",
  "USER.md": "# USER.md — who you help\n\n- **Name:** \n- **Work / businesses:** \n- **How they like answers:** short, direct, no fluff\n",
  "MEMORY.md": "# MEMORY.md — long-term notes\n\n- \n",
});
function res(o, s) { return new Response(JSON.stringify(o), { status: s || 200, headers: { "content-type": "application/json", "cache-control": "no-store" } }); }
const bad = (m, s) => Object.assign(new Error(m), { status: s || 400 });
async function taken(env, hu, slug) {
  return !!((await h1(env, "SELECT 1 x FROM agents WHERE user_id = ? AND slug = ?", hu, slug)) || (await h1(env, "SELECT 1 x FROM ensembles WHERE user_id = ? AND slug = ?", hu, slug)));
}
export async function studioApi(env, req, path, user, m) {
  try {
    if (!env.HUB_DB) return res({ linked: false, reason: "Studio isn't available on this server." });
    const hu = await hubUser(env, user);
    if (!hu) return res({ linked: false, email: (user && user.email) || "", reason: user && user.guest ? "Create a Novion account first." : "No Novion Console account uses " + ((user && user.email) || "this email") + " yet." }, m === "GET" ? 200 : 400);
    await schema(env);
    const now = Date.now();
    if (m === "GET" && path === "/api/mymodels") {
      const ags = await hAll(env, "SELECT a.slug, a.name, a.chain, a.inject, a.updated, (SELECT COUNT(*) FROM agent_files f WHERE f.user_id = a.user_id AND f.slug = a.slug) files FROM agents a WHERE a.user_id = ? ORDER BY a.updated DESC", hu);
      const ens = await hAll(env, "SELECT * FROM ensembles WHERE user_id = ? ORDER BY updated DESC", hu);
      return res({ linked: true, email: user.email, agents: ags.map((a) => ({ slug: a.slug, name: a.name, chain: pj(a.chain, []).map(toApp), inject: !!a.inject, files: a.files, updated: a.updated })), ensembles: ens.map(enRow), modes: EN_MODES });
    }
    if (m === "GET" && path === "/api/mymodels/agent") {
      const slug = new URL(req.url).searchParams.get("slug") || "";
      const a = await h1(env, "SELECT * FROM agents WHERE user_id = ? AND slug = ?", hu, slug);
      if (!a) throw bad("No model called " + slug + ".", 404);
      return res({ agent: { slug: a.slug, name: a.name, chain: pj(a.chain, []).map(toApp), inject: !!a.inject }, files: await filesOf(env, hu, slug) });
    }
    if (m !== "POST") throw bad("Not found.", 404);
    const b = await req.json().catch(() => ({}));
    const slug = String(b.slug || "").trim().toLowerCase();
    if (path === "/api/mymodels/agent") {
      const name = String(b.name || slug).trim().slice(0, 60) || slug;
      const ex = await h1(env, "SELECT * FROM agents WHERE user_id = ? AND slug = ?", hu, slug);
      if (b.create) {
        if (!slugOk(slug)) throw bad("Model id: 2-32 lowercase letters, numbers or dashes, and not a built-in Novion name.");
        if (await taken(env, hu, slug)) throw bad("You already have a model called " + slug + ".");
        const n = await h1(env, "SELECT COUNT(*) n FROM agents WHERE user_id = ?", hu);
        if (n && n.n >= 20) throw bad("You can have up to 20 models.");
      } else if (!ex) throw bad("No model called " + slug + ".", 404);
      const chain = Array.isArray(b.chain) ? b.chain.filter(idOk).slice(0, 12).map(toHub) : (ex ? pj(ex.chain, []) : []);
      const inject = b.inject === undefined ? (ex ? !!ex.inject : true) : !!b.inject;
      await hRun(env, "INSERT INTO agents (user_id, slug, name, chain, inject, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, slug) DO UPDATE SET name = excluded.name, chain = excluded.chain, inject = excluded.inject, updated = excluded.updated", hu, slug, name, JSON.stringify(chain), inject ? 1 : 0, now, now);
      if (b.create) { const t = TEMPLATES(name); for (const p of Object.keys(t)) await hRun(env, "INSERT OR IGNORE INTO agent_files (user_id, slug, path, content, updated) VALUES (?, ?, ?, ?, ?)", hu, slug, p, t[p], now); }
      return res({ ok: true, slug: slug });
    }
    if (path === "/api/mymodels/agent/delete") {
      await hRun(env, "DELETE FROM agent_files WHERE user_id = ? AND slug = ?", hu, slug);
      await hRun(env, "DELETE FROM agents WHERE user_id = ? AND slug = ?", hu, slug);
      return res({ ok: true });
    }
    if (path === "/api/mymodels/file" || path === "/api/mymodels/file/delete") {
      if (!(await h1(env, "SELECT 1 x FROM agents WHERE user_id = ? AND slug = ?", hu, slug))) throw bad("No model called " + slug + ".", 404);
      const p = String(b.path || "").trim();
      if (path === "/api/mymodels/file/delete") { await hRun(env, "DELETE FROM agent_files WHERE user_id = ? AND slug = ? AND path = ?", hu, slug, p); }
      else {
        if (!pathOk(p)) throw bad("File names end in .md and use letters, numbers, dashes or folders, like SOUL.md or skills/leads/SKILL.md.");
        const content = String(b.content == null ? "" : b.content);
        if (content.length > FILE_MAX) throw bad("That file is over " + FILE_MAX + " characters.");
        if (!(await h1(env, "SELECT 1 x FROM agent_files WHERE user_id = ? AND slug = ? AND path = ?", hu, slug, p))) { const n = await h1(env, "SELECT COUNT(*) n FROM agent_files WHERE user_id = ? AND slug = ?", hu, slug); if (n && n.n >= FILES_MAX) throw bad("Up to " + FILES_MAX + " files per model."); }
        await hRun(env, "INSERT INTO agent_files (user_id, slug, path, content, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, slug, path) DO UPDATE SET content = excluded.content, updated = excluded.updated", hu, slug, p, content, now);
      }
      await hRun(env, "UPDATE agents SET updated = ? WHERE user_id = ? AND slug = ?", now, hu, slug);
      return res({ ok: true });
    }
    if (path === "/api/mymodels/ensemble") {
      const M = EN_MODES[b.mode];
      if (!M) throw bad("Pick Debate, Council or Pipeline.");
      const members = (Array.isArray(b.members) ? b.members : []).filter(idOk);
      if (members.length < M.min || members.length > M.max) throw bad(M.name + " uses " + M.min + " to " + M.max + " models, plus the " + M.fin.toLowerCase() + ".");
      const final = idOk(b.final) ? b.final : "";
      if (!final) throw bad("Pick the model that writes the final answer.");
      const ex = await h1(env, "SELECT 1 x FROM ensembles WHERE user_id = ? AND slug = ?", hu, slug);
      if (b.create || !ex) {
        if (!slugOk(slug)) throw bad("Ensemble id: 2-32 lowercase letters, numbers or dashes, and not a built-in Novion name.");
        if (await taken(env, hu, slug)) throw bad("You already have a model called " + slug + ".");
        const n = await h1(env, "SELECT COUNT(*) n FROM ensembles WHERE user_id = ?", hu);
        if (n && n.n >= 10) throw bad("You can have up to 10 ensembles.");
      }
      const base = String(b.base || "").trim();
      if (base && !(await h1(env, "SELECT 1 x FROM agents WHERE user_id = ? AND slug = ?", hu, base))) throw bad("No model called " + base + ".");
      const rounds = b.mode === "debate" ? Math.min(3, Math.max(1, parseInt(b.rounds, 10) || 2)) : 1;
      const name = String(b.name || slug).trim().slice(0, 60) || slug;
      const config = JSON.stringify({ members: members.map(toHub), final: toHub(final), rounds: rounds, share_files: b.share_files === true });
      await hRun(env, "INSERT INTO ensembles (user_id, slug, name, mode, base, config, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, slug) DO UPDATE SET name = excluded.name, mode = excluded.mode, base = excluded.base, config = excluded.config, updated = excluded.updated", hu, slug, name, b.mode, base, config, now, now);
      return res({ ok: true, slug: slug });
    }
    if (path === "/api/mymodels/ensemble/delete") { await hRun(env, "DELETE FROM ensembles WHERE user_id = ? AND slug = ?", hu, slug); return res({ ok: true }); }
    throw bad("Not found.", 404);
  } catch (e) { return res({ error: String((e && e.message) || e) }, e.status || 500); }
}

// ---- Ensemble by default: for any chosen model, 2-3 helper models from other providers think first
// (council), then the chosen model writes the answer with tools. base = a Studio agent to keep its persona.
const HELPER_ORDER = ["gemini", "groq", "nvidia", "sambanova", "cerebras", "ollama", "github", "mistral", "openrouter", "deepseek", "xai", "together", "huggingface", "workers"];
export async function autoEnsemble(env, user, finalId, base, skip) {
  const list = await modelList(env, user.id).catch(() => []);
  const picks = [];
  for (const p of HELPER_ORDER) {
    if (picks.length >= 6) break;
    if (skip && skip.has && skip.has(p)) continue;
    const m = list.find((x) => x.provider === p && x.id !== finalId);
    if (m) picks.push(m.id);
  }
  for (const m of list) { if (picks.length >= 2) break; if (m.provider !== "anthropic" && m.id !== finalId && picks.indexOf(m.id) < 0 && !(skip && skip.has && skip.has(m.provider))) picks.push(m.id); }
  if (picks.length < 2) return null;
  return { kind: "ensemble", auto: true, slug: "auto", name: "Novion Ensemble", en: { mode: "council", members: picks, final: finalId, rounds: 1, share_files: false }, persona: base ? base.persona : "", personaName: base ? base.personaName : "", model: finalId };
}

// ---- Internal: Novion Console (novion-hub, over its APP service binding) imports this user's saved provider keys.
// Only answers requests carrying HUB_LINK_SECRET; not reachable without it.
export async function hubKeysExport(env, req) {
  const no = () => new Response("Not found", { status: 404 });
  if (!env.HUB_LINK_SECRET || req.headers.get("x-novion-link") !== env.HUB_LINK_SECRET) return no();
  const b = await req.json().catch(() => ({}));
  const u = await env.DB.prepare("SELECT id FROM users WHERE lower(email) = lower(?)").bind(String(b.email || "").trim()).first().catch(() => null);
  const keys = [];
  if (u) {
    const rows = (await env.DB.prepare("SELECT provider, secret FROM providers WHERE user_id = ? AND secret IS NOT NULL").bind(u.id).all()).results || [];
    for (const r of rows) {
      const k = await unseal(env, r.secret).catch(() => null);
      if (typeof k === "string" && k.length >= 8) keys.push({ provider: r.provider === "gemini" ? "google" : r.provider, key: k });
    }
  }
  return new Response(JSON.stringify({ keys: keys }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

// ---- Final model for the ensemble: one that takes big requests (system prompt + tools). Groq's free tier caps at ~8k tokens a minute.
const FINAL_ORDER = ["gemini", "nvidia", "sambanova", "cerebras", "mistral", "openrouter", "github", "ollama", "deepseek", "xai", "together", "huggingface", "workers", "groq"];
export async function bigFinal(env, user, current, skip) {
  const cp = String(current || "").split(":")[0];
  const out = (p) => !!(skip && skip.has && skip.has(p));
  if (cp === "anthropic" && !out(cp)) return null;
  const list = await modelList(env, user.id).catch(() => []);
  for (const p of FINAL_ORDER) { if (out(p)) continue; const m = list.find((x) => x.provider === p); if (m) return m.id; }
  return null;
}

// ---- Keys saved in Novion Console show up in Novion App (and the other way round, see hubKeysExport).
export async function importKeys(env, uid, keys) {
  const have = new Set(((await env.DB.prepare("SELECT provider FROM providers WHERE user_id = ? AND secret IS NOT NULL").bind(uid).all()).results || []).map((r) => r.provider));
  const added = [], failed = [];
  for (const k of keys || []) {
    const p = k && k.provider === "google" ? "gemini" : String((k && k.provider) || "");
    if (!p || have.has(p) || typeof k.key !== "string" || k.key.length < 8) continue;
    try { await saveProvider(env, uid, { provider: p, key: k.key }); added.push(p); have.add(p); } catch (e) { failed.push(p + ": " + String((e && e.message) || e).slice(0, 100)); }
  }
  return { added, failed };
}
export async function appKeysImport(env, req) {
  if (!env.HUB_LINK_SECRET || req.headers.get("x-novion-link") !== env.HUB_LINK_SECRET) return new Response("Not found", { status: 404 });
  const b = await req.json().catch(() => ({}));
  const u = await env.DB.prepare("SELECT id FROM users WHERE lower(email) = lower(?)").bind(String(b.email || "").trim()).first().catch(() => null);
  const r = u ? await importKeys(env, u.id, b.keys) : { added: [], failed: ["no app user with that email"] };
  return new Response(JSON.stringify(r), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
const PULLED = {};
async function pullConsoleKeys(env, user) {
  if (!env.HUB_LINK_SECRET || !user || !user.id) return;
  if (PULLED[user.id] && Date.now() - PULLED[user.id] < 600000) return;
  PULLED[user.id] = Date.now();
  const em = user.email || ((await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(user.id).first().catch(() => null)) || {}).email;
  if (!em) return;
  const r = await Promise.race([fetch("https://console.novion.currentflo.com/internal/app-keys", { method: "POST", headers: { "content-type": "application/json", "x-novion-link": env.HUB_LINK_SECRET }, body: JSON.stringify({ email: em }) }), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 5000))]);
  if (!r || !r.ok) return;
  const j = await r.json().catch(() => ({}));
  if (j && j.keys && j.keys.length) await importKeys(env, user.id, j.keys);
}

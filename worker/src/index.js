import { webRoutes } from "./web.js";
import { meshRelay } from "./meshrelay.js";
import { twoFactorRoutes } from "./twofa.js";
// Novion 2 — full-stack AI workspace on Cloudflare Workers.
// Bindings: AI (Workers AI), DB (D1), VAULT_KEY (secret). Optional: BRAVE_API_KEY (search), LOADER (code tools, paid plan).
import { legalPage } from "./legal.js";
import { json, err, body, uid, now, parse, clip, unseal, seal, safeUrl } from "./util.js";
import { ensureSchema, all, one, run } from "./db.js";
import { currentUser, authRoutes } from "./auth.js";
import { verifyPage } from "./verify.js";
import { chatStream, getSettings, attachmentText, resumeDue, stopWork, tasksList } from "./agent.js";
import { evolveDue } from "./evolve.js";
import { phoneRoutes, phoneHook } from "./phone.js";
import { crmHook, crmConnectPage } from "./crm.js";
import { pwaAsset, pwaRoutes } from "./pwa.js";
import { appleRoutes } from "./apple.js";
import { usageReport } from "./agent.js";
import { planRoutes, publicBilling } from "./entitlements.js";
import { adminRoutes, adminPage } from "./admin.js";
import { studioRoutes } from "./studio.js";
import { selftestDue } from "./selftest.js";
import { accountRoutes } from "./account.js";
import { v1Routes, consoleRoutes, consolePage } from "./console.js";
export { AgentWorkflow } from "./bgagent.js";
import { devicePublic, deviceRoutes, deviceUser } from "./devices.js";
import { nqlRoutes } from "./nql.js";
export { DeviceHub } from "./devices.js";
import { connectorRoutes, oauthCallback } from "./mcp.js";
import { toolRoutes } from "./custom.js";
import { devRoutes } from "./devtools.js";
import { studyFeed } from "./study_feed.js";
import { betaRelay } from "./beta_relay.js";
import { approvalRoutes } from "./approvals.js";
import { walletRoutes, investRoutes } from "./wallet.js";
import { shareRoutes, sharePage } from "./share.js";
import { ttsRoute, synth } from "./voice.js";
const tgHook = async () => new Response("Telegram bots were removed", { status: 410 });
const botRoutes = async () => new Response(JSON.stringify({ error: "Telegram bots were removed" }), { status: 410, headers: { "content-type": "application/json" } });
import { brainApi } from "./brain_ens.js";
import { billingRoutes, stripeWebhook } from "./billing.js";
import { squareWebhook, checkoutPage } from "./square.js";
import { automationRoutes, runDue } from "./automations.js";
import { publishRoutes, publicPage, namedPage, publicExamples, remixRoute } from "./publish.js";
import { appExtra, explorePage, exploreMap, exploreAdmin } from "./explore.js";
import { communityRoutes } from "./community.js";
import { arcadePage, arcadeMine, ARCADE_HOST35, arcadeHost35 } from "./arcade.js";
import { kitRoute, appsRoutes, KIT_APP } from "./appkit.js";
import { BUILTINS } from "./builtins.js";
import { modelList, providersView, saveProvider, pinModels, removeProvider, testModel, defaultModelFor, complete, firstJson } from "./llm.js";
import { studioModels, studioApi, hubKeysExport, appKeysImport } from "./studio_link.js";
import HTML from "./client/index.html";
import CSS from "./client/styles.css";
import APP from "./client/app.txt";
import { demoPage } from "./demo.js";
import { toolsRoutes, toolsPing, indexNowFile, INDEXNOW_KEY } from "./tools.js";

const SECURITY = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "strict-transport-security": "max-age=31536000; includeSubDomains", "x-frame-options": "SAMEORIGIN", "permissions-policy": "camera=(self), microphone=(self), geolocation=(self)" };
// v12: a fingerprint of the app the browser has, so a cached copy knows when a newer one is live.
const BUILD12 = (APP.length + KIT_APP.length).toString(36) + "." + CSS.length.toString(36) + "." + HTML.length.toString(36);

function page() {
  const html = HTML.replace("/*__CSS__*/", () => CSS).replace("/*__APP__*/", () => "window.NV_BUILD = \"" + BUILD12 + "\";\n" + APP.replace("/*__KIT21__*/", () => KIT_APP));
  return new Response(html, { headers: Object.assign({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }, SECURITY) });
}

async function api(env, ctx, req, path, user) {
  const m = req.method;
  if (path === "/api/bootstrap") {
    // v12: every read runs at the same time (was one after another).
    const [settings, convs, projects, conns, wm, sm, dm] = await Promise.all([
      getSettings(env, user.id),
      all(env, "SELECT id, title, project_id, starred, updated, kind FROM convs WHERE user_id = ? AND (kind IS NULL OR kind <> 'incognito') ORDER BY updated DESC LIMIT 200", user.id),
      all(env, "SELECT id, name, description, updated FROM projects WHERE user_id = ? ORDER BY updated DESC", user.id),
      all(env, "SELECT id, name, enabled, status FROM connectors WHERE user_id = ?", user.id),
      modelList(env, user.id),
      studioModels(env, user, ctx).catch(() => []),
      defaultModelFor(env, user.id)
    ]);
    return json({ user: { id: user.id, name: user.name, email: user.email, guest: !!user.guest }, settings, convs, projects, models: wm.concat(sm), defaultModel: dm, builtins: BUILTINS.map((b) => ({ name: b.name, group: b.group, description: b.description })), connectors: conns, features: { search: env.BRAVE_API_KEY ? "brave" : "free", codeTools: !!env.LOADER }, build: BUILD12 });
  }
  if (path.indexOf("/api/mymodels") === 0) return studioApi(env, req, path, user, m);
  if (path.indexOf("/api/web/") === 0) return webRoutes(env, req, path, user);
  if (path.indexOf("/api/account/2fa") === 0) return twoFactorRoutes(env, req, path, user);
  if (path.indexOf("/api/account") === 0) return accountRoutes(env, req, path, user);
  if (path.indexOf("/api/devices") === 0) return deviceRoutes(env, req, path, user);
  if (path.indexOf("/api/nql/") === 0) return nqlRoutes(env, req, path, user);
  // v30 (1.1.4): Bots, Tasks and Autopilot are removed. Older copies of the app that still ask get empty lists and nothing can be started. Saved bots and builds stay in the database.
  if (path === "/api/triggerbots" || path.startsWith("/api/triggerbots/") || path === "/api/jobs" || path.startsWith("/api/jobs/")) return m === "GET" ? json({ bots: [], runs: [], jobs: [], job: null, removed: true }) : err("Bots, Tasks and Autopilot were removed in Novion 1.1.4. Pick a higher effort level next to the send button and send one message instead.", 410);
  if (path === "/api/tasks" && m === "GET") return json({ tasks: await tasksList(env, user) });
  if (path === "/api/chat/stop" && m === "POST") return json(await stopWork(env, user, await body(req)));
  if (path === "/api/chat" && m === "POST") return chatStream(env, ctx, user, await body(req));

  // Conversations
  if (path.startsWith("/api/convs/") && m === "GET") {
    const id = path.slice(11);
    const [c, mrows, arts] = await Promise.all([
      one(env, "SELECT * FROM convs WHERE id = ? AND user_id = ?", id, user.id),
      all(env, "SELECT id, role, content, created FROM msgs WHERE conv_id = ? ORDER BY id", id),
      all(env, "SELECT id, title, type, language, content, version FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY created", id, user.id)
    ]);
    if (!c) return err("Not found", 404);
    const msgs = mrows.map((x) => {
      const ct = parse(x.content, {});
      if (ct.attachments) ct.attachments = ct.attachments.map((a) => ({ name: a.name, type: a.type, size: a.size, chars: (a.text || "").length }));
      return { id: x.id, role: x.role, created: x.created, content: ct };
    });
    return json({ conv: c, msgs, artifacts: arts });
  }
  if (path === "/api/convs" && m === "GET") return json({ convs: await all(env, "SELECT id, title, project_id, starred, updated, kind FROM convs WHERE user_id = ? AND (kind IS NULL OR kind <> 'incognito') ORDER BY updated DESC LIMIT 300", user.id) });
  if (path === "/api/convs/search" && m === "POST") {
    const q = "%" + String((await body(req)).q || "").slice(0, 100) + "%";
    return json({ convs: await all(env, "SELECT DISTINCT c.id, c.title, c.updated FROM convs c LEFT JOIN msgs m ON m.conv_id = c.id WHERE c.user_id = ? AND (c.kind IS NULL OR c.kind <> 'incognito') AND (c.title LIKE ? OR m.content LIKE ?) ORDER BY c.updated DESC LIMIT 50", user.id, q, q) });
  }
  if (m === "POST" && path.startsWith("/api/convs/")) {
    const b = await body(req);
    const c = await one(env, "SELECT id FROM convs WHERE id = ? AND user_id = ?", b.id, user.id);
    if (!c) return err("Not found", 404);
    if (path === "/api/convs/rename") await run(env, "UPDATE convs SET title = ? WHERE id = ?", String(b.title || "Untitled").slice(0, 80), b.id);
    else if (path === "/api/convs/star") await run(env, "UPDATE convs SET starred = ? WHERE id = ?", b.starred ? 1 : 0, b.id);
    else if (path === "/api/convs/move") await run(env, "UPDATE convs SET project_id = ? WHERE id = ?", b.project_id || null, b.id);
    else if (path === "/api/convs/delete") await env.DB.batch([env.DB.prepare("DELETE FROM msgs WHERE conv_id = ?").bind(b.id), env.DB.prepare("DELETE FROM work_state WHERE conv_id = ?").bind(b.id), env.DB.prepare("DELETE FROM convs WHERE id = ?").bind(b.id)]);
    else return err("Not found", 404);
    return json({ ok: true });
  }

  // Settings
  if (path === "/api/settings" && m === "POST") {
    const b = await body(req);
    const cur = await getSettings(env, user.id);
    const keep = ["name", "instructions", "model", "memory", "effort", "tz", "web", "disabledBuiltins", "fallback", "ohsaq", "askWrites", "prompts", "instant", "home", "engine", "siteModel", "mesh"];
    for (const k of keep) if (k in b) cur[k] = b[k];
    cur.instructions = clip(cur.instructions || "", 8000);
    if (Array.isArray(cur.prompts)) cur.prompts = cur.prompts.slice(0, 40).map((p) => ({ name: String((p && p.name) || "").slice(0, 40), text: String((p && p.text) || "").slice(0, 4000) })).filter((p) => p.name && p.text); else delete cur.prompts;
    await run(env, "INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", user.id, JSON.stringify(cur));
    if (b.name) await run(env, "UPDATE users SET name = ? WHERE id = ?", String(b.name).slice(0, 60), user.id);
    return json({ settings: cur });
  }

  // Memory
  if (path === "/api/memories" && m === "GET") return json({ memories: await all(env, "SELECT id, content, created FROM memories WHERE user_id = ? ORDER BY created DESC", user.id) });
  if (path === "/api/memories/add" && m === "POST") { const b = await body(req); const id = uid("m"); await run(env, "INSERT INTO memories (id, user_id, content, created) VALUES (?, ?, ?, ?)", id, user.id, String(b.content || "").slice(0, 500), now()); return json({ id }); }
  if (path === "/api/memories/delete" && m === "POST") { const b = await body(req); await run(env, "DELETE FROM memories WHERE id = ? AND user_id = ?", b.id, user.id); return json({ ok: true }); }
  if (path === "/api/memories/clear" && m === "POST") { await run(env, "DELETE FROM memories WHERE user_id = ?", user.id); return json({ ok: true }); }

  // Projects
  if (path === "/api/projects" && m === "GET") return json({ projects: await all(env, "SELECT * FROM projects WHERE user_id = ? ORDER BY updated DESC", user.id) });
  if (path.startsWith("/api/projects/") && m === "GET") {
    const id = path.slice(14);
    const p = await one(env, "SELECT * FROM projects WHERE id = ? AND user_id = ?", id, user.id);
    if (!p) return err("Not found", 404);
    const files = await all(env, "SELECT id, name, length(content) AS size, created FROM project_files WHERE project_id = ? ORDER BY created", id);
    const convs = await all(env, "SELECT id, title, updated FROM convs WHERE project_id = ? AND user_id = ? ORDER BY updated DESC", id, user.id);
    return json({ project: p, files, convs });
  }
  if (path === "/api/projects/save" && m === "POST") {
    const b = await body(req);
    const name = String(b.name || "Untitled project").slice(0, 80);
    if (b.id) await run(env, "UPDATE projects SET name = ?, description = ?, instructions = ?, updated = ? WHERE id = ? AND user_id = ?", name, String(b.description || "").slice(0, 500), clip(b.instructions || "", 8000), now(), b.id, user.id);
    else { b.id = uid("p"); await run(env, "INSERT INTO projects (id, user_id, name, description, instructions, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)", b.id, user.id, name, String(b.description || "").slice(0, 500), clip(b.instructions || "", 8000), now(), now()); }
    return json({ id: b.id });
  }
  if (path === "/api/projects/delete" && m === "POST") {
    const b = await body(req);
    await env.DB.batch([env.DB.prepare("DELETE FROM projects WHERE id = ? AND user_id = ?").bind(b.id, user.id), env.DB.prepare("DELETE FROM project_files WHERE project_id = ? AND user_id = ?").bind(b.id, user.id), env.DB.prepare("UPDATE convs SET project_id = NULL WHERE project_id = ? AND user_id = ?").bind(b.id, user.id)]);
    return json({ ok: true });
  }
  if (path === "/api/projects/file" && m === "POST") {
    const b = await body(req);
    const p = await one(env, "SELECT id FROM projects WHERE id = ? AND user_id = ?", b.project_id, user.id);
    if (!p) return err("Not found", 404);
    const text = clip(await attachmentText(env, b, typeof user !== "undefined" && user ? user.id : null), 200000);
    const id = uid("f");
    await run(env, "INSERT INTO project_files (id, project_id, user_id, name, content, created) VALUES (?, ?, ?, ?, ?, ?)", id, p.id, user.id, String(b.name || "file").slice(0, 120), text, now());
    return json({ id, chars: text.length });
  }
  if (path === "/api/projects/file/delete" && m === "POST") { const b = await body(req); await run(env, "DELETE FROM project_files WHERE id = ? AND user_id = ?", b.id, user.id); return json({ ok: true }); }

  // Message branches (edited messages keep their old versions)
  { const bm = path.match(/^\/api\/convs\/([\w]+)\/branches$/);
    if (bm && m === "GET") {
      await run(env, "CREATE TABLE IF NOT EXISTS msg_branches (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT, user_id TEXT, anchor INTEGER, msgs TEXT, created INTEGER)");
      const rows = await all(env, "SELECT id, anchor, msgs, created FROM msg_branches WHERE conv_id = ? AND user_id = ? ORDER BY created", bm[1], user.id);
      return json({ branches: rows.map((r) => { let first = ""; try { const ms = JSON.parse(r.msgs); const u = ms.find((x) => x.role === "user"); const pc = u ? JSON.parse(u.content) : null; first = pc ? String(pc.text || "") : ""; } catch (e) {} return { id: r.id, anchor: r.anchor, created: r.created, preview: first.slice(0, 140) }; }) });
    } }
  if (path === "/api/branches/switch" && m === "POST") {
    const b = await body(req);
    await run(env, "CREATE TABLE IF NOT EXISTS msg_branches (id INTEGER PRIMARY KEY AUTOINCREMENT, conv_id TEXT, user_id TEXT, anchor INTEGER, msgs TEXT, created INTEGER)");
    const br = await one(env, "SELECT * FROM msg_branches WHERE id = ? AND user_id = ?", Number(b.id) || 0, user.id);
    if (!br) return err("That version is gone.", 404);
    const conv = await one(env, "SELECT id FROM convs WHERE id = ? AND user_id = ?", br.conv_id, user.id);
    if (!conv) return err("Chat not found", 404);
    const cur = await all(env, "SELECT role, content, created FROM msgs WHERE conv_id = ? AND id > ? ORDER BY id", br.conv_id, br.anchor);
    if (cur.length) await run(env, "INSERT INTO msg_branches (conv_id, user_id, anchor, msgs, created) VALUES (?, ?, ?, ?, ?)", br.conv_id, user.id, br.anchor, JSON.stringify(cur), now());
    await run(env, "DELETE FROM msgs WHERE conv_id = ? AND id > ?", br.conv_id, br.anchor);
    let ms = []; try { ms = JSON.parse(br.msgs) || []; } catch (e) {}
    for (const x of ms) await run(env, "INSERT INTO msgs (conv_id, role, content, created) VALUES (?, ?, ?, ?)", br.conv_id, x.role, x.content, x.created || now());
    await run(env, "DELETE FROM msg_branches WHERE id = ?", br.id);
    return json({ ok: true, conv_id: br.conv_id });
  }
  // AI inside artifacts: apps call window.novion.complete(), the parent page relays here.
  if (path === "/api/app-ai" && m === "POST") {
    const b = await body(req);
    await run(env, "CREATE TABLE IF NOT EXISTS app_ai (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, art_id TEXT, created INTEGER)");
    const hr = await one(env, "SELECT COUNT(*) AS n FROM app_ai WHERE user_id = ? AND created > ?", user.id, now() - 3600000);
    if (hr && hr.n >= 120) return err("This app has used its AI limit for the hour (120 calls). Try again later.", 429);
    let prompt = b.prompt, sys = "You are the AI built into an app the user made. Follow the app's request exactly and reply with only what it asks for (for example plain text, or JSON only when asked for JSON).";
    if (Array.isArray(prompt)) {
      const msgs = prompt.filter(x => x && x.content != null).slice(-40);
      const sm = msgs.filter(x => x.role === "system").map(x => String(x.content)).join("\n");
      if (sm) sys += "\n" + sm.slice(0, 4000);
      prompt = msgs.filter(x => x.role !== "system").map(x => (x.role === "assistant" ? "Assistant: " : "User: ") + String(typeof x.content === "string" ? x.content : JSON.stringify(x.content))).join("\n\n") + "\n\nAssistant:";
    }
    prompt = String(prompt || "").slice(0, 24000);
    if (!prompt.trim()) return err("Empty prompt", 400);
    await run(env, "INSERT INTO app_ai (user_id, art_id, created) VALUES (?, ?, ?)", user.id, String(b.art_id || "").slice(0, 40), now());
    try { let text = await complete(env, user.id, sys, prompt, { max_tokens: Math.min(4000, Number(b.max_tokens) || 2000) }); const fm = String(text).trim().match(/^\x60\x60\x60[a-zA-Z]*\s*\n([\s\S]*?)\n?\x60\x60\x60\s*$/); if (fm) text = fm[1]; return json({ text }); }
    catch (e) { return err("The AI couldn't answer: " + String(e && e.message || e).slice(0, 200), 502); }
  }
  // Artifacts
  // Network & tunnels: saved AWS / Google / Azure / device endpoints. The Worker reaches them over HTTPS only.
  if (path.indexOf("/api/network") === 0) {
    if (!globalThis.__nvNet) {
      await run(env, "CREATE TABLE IF NOT EXISTS net_links (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, provider TEXT, kind TEXT, endpoint TEXT, secret TEXT, region TEXT, notes TEXT, created INTEGER, last_test INTEGER, last_ok INTEGER, last_ms INTEGER, last_note TEXT, health_path TEXT)");
      await run(env, "ALTER TABLE net_links ADD COLUMN health_path TEXT").catch(() => {});
      globalThis.__nvNet = true;
    }
    const HTTPK = ["cloudflare-tunnel", "http-proxy", "tailscale-funnel", "ngrok"];
    const probe = async (l) => {
      const t0 = Date.now(), ac = new AbortController(), timer = setTimeout(() => ac.abort(), 8000);
      let ok = false, note = "";
      try {
        const token = l.secret ? await unseal(env, l.secret) : "";
        const target = l.endpoint + (l.health_path || "");
        safeUrl(target);
        const r = await fetch(target, { method: "GET", headers: token ? { authorization: "Bearer " + token } : {}, signal: ac.signal, redirect: "manual" });
        ok = r.status < 500;
        note = ok ? (r.status < 400 ? "Reachable" : r.status === 401 || r.status === 403 ? "Reachable, but it asked for sign-in (check the token)" : "Reachable (HTTP " + r.status + ")") : "The server answered with HTTP " + r.status;
      } catch (e) { note = ac.signal.aborted ? "No answer within 8 seconds" : "Couldn't connect: " + String(e && e.message || e).slice(0, 100); }
      clearTimeout(timer);
      const ms = Date.now() - t0;
      await run(env, "UPDATE net_links SET last_test = ?, last_ok = ?, last_ms = ?, last_note = ? WHERE id = ? AND user_id = ?", now(), ok ? 1 : 0, ms, note, l.id, user.id);
      return { id: l.id, ok, ms, note };
    };
    if (path === "/api/network" && m === "GET") {
      const rows = await all(env, "SELECT id, name, provider, kind, endpoint, region, notes, health_path, created, last_test, last_ok, last_ms, last_note, (secret IS NOT NULL AND secret != '') AS has_secret FROM net_links WHERE user_id = ? ORDER BY created DESC", user.id);
      const cp = await one(env, "SELECT base_url FROM providers WHERE user_id = ? AND provider = 'custom'", user.id).catch(() => null);
      return json({ links: rows, model_server: cp && cp.base_url ? cp.base_url : null });
    }
    if (path === "/api/network/save" && m === "POST") {
      const b = await body(req);
      const provider = ["aws", "gcp", "colab", "azure", "jetson", "custom"].indexOf(b.provider) >= 0 ? b.provider : "custom";
      const kind = ["cloudflare-tunnel", "http-proxy", "tailscale-funnel", "ngrok", "wireguard", "ssh"].indexOf(b.kind) >= 0 ? b.kind : "cloudflare-tunnel";
      const name = String(b.name || "").trim().slice(0, 60) || "Untitled connection";
      const endpoint = String(b.endpoint || "").trim().replace(/\/+$/, "").slice(0, 300);
      let hp = String(b.health_path || "").trim().slice(0, 100);
      if (hp && (hp[0] !== "/" || !/^[A-Za-z0-9\/_.\-?=&%]+$/.test(hp))) return err("The health path must start with / and use plain URL characters, for example /v1/models.", 400);
      if (HTTPK.indexOf(kind) >= 0) {
        if (!endpoint) return err("Add the https:// address of your tunnel or gateway.", 400);
        try { safeUrl(endpoint + hp); } catch (e) { return err("That address isn't allowed: " + String(e && e.message || e).slice(0, 120), 400); }
      } else hp = "";
      const old = b.id ? await one(env, "SELECT id, secret FROM net_links WHERE id = ? AND user_id = ?", String(b.id), user.id) : null;
      let secret = old ? old.secret : null;
      if (b.clear_secret === true) secret = null;
      if (typeof b.secret === "string" && b.secret.trim()) secret = await seal(env, b.secret.trim());
      if (old) await run(env, "UPDATE net_links SET name = ?, provider = ?, kind = ?, endpoint = ?, secret = ?, region = ?, notes = ?, health_path = ? WHERE id = ? AND user_id = ?", name, provider, kind, endpoint, secret, String(b.region || "").trim().slice(0, 60), String(b.notes || "").slice(0, 500), hp, old.id, user.id);
      else {
        const cnt = await one(env, "SELECT COUNT(*) AS n FROM net_links WHERE user_id = ?", user.id);
        if (cnt && cnt.n >= 20) return err("You can save up to 20 connections. Delete one first.", 400);
        await run(env, "INSERT INTO net_links (id, user_id, name, provider, kind, endpoint, secret, region, notes, created, health_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", uid("net"), user.id, name, provider, kind, endpoint, secret, String(b.region || "").trim().slice(0, 60), String(b.notes || "").slice(0, 500), now(), hp);
      }
      return json({ ok: true });
    }
    if (path === "/api/network/delete" && m === "POST") {
      const b = await body(req);
      await run(env, "DELETE FROM net_links WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
      return json({ ok: true });
    }
    if (path === "/api/network/test-all" && m === "POST") {
      const rows = await all(env, "SELECT * FROM net_links WHERE user_id = ? LIMIT 20", user.id);
      const res = await Promise.all(rows.filter((l) => HTTPK.indexOf(l.kind) >= 0).map((l) => probe(l)));
      return json({ results: res });
    }
    if (path === "/api/network/make-default" && m === "POST") {
      const b = await body(req);
      const model = String(b.model || "").trim();
      const row = await one(env, "SELECT models FROM providers WHERE user_id = ? AND provider = 'custom'", user.id);
      const ids = parse(row && row.models, []).map((x) => x && x.id);
      if (!model || ids.indexOf(model) < 0) return err("That model isn't on your model server. Press Use for models first.", 400);
      const s = await one(env, "SELECT data FROM settings WHERE user_id = ?", user.id);
      const d = parse(s && s.data, {});
      d.model = "custom:" + model;
      await run(env, "INSERT INTO settings (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data", user.id, JSON.stringify(d));
      return json({ ok: true, model: d.model });
    }
    if ((path === "/api/network/test" || path === "/api/network/use-models") && m === "POST") {
      const b = await body(req);
      const l = await one(env, "SELECT * FROM net_links WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
      if (!l) return err("Connection not found.", 404);
      if (HTTPK.indexOf(l.kind) < 0) return err("Novion can only reach HTTPS addresses. This type is for linking your own machines; use a Cloudflare Tunnel or HTTPS gateway on top of it to connect Novion.", 400);
      safeUrl(l.endpoint);
      if (path === "/api/network/use-models") {
        const token = l.secret ? await unseal(env, l.secret) : "";
        const base = /\/v1$/.test(l.endpoint) ? l.endpoint : l.endpoint + "/v1";
        try { const r = await saveProvider(env, user.id, { provider: "custom", base_url: base, key: token }); return json({ ok: true, models: r.models, pinned: r.pinned }); }
        catch (e) { return err("Couldn't use this server for models: " + String(e && e.message || e).slice(0, 200), 400); }
      }
      return json(await probe(l));
    }
    return err("Not found.", 404);
  }
  if (path === "/api/brain" && m === "GET") {
    if (!env.BRAIN) return err("The brain isn't connected.", 503);
    const q = async (s) => (await env.BRAIN.prepare(s).all()).results;
    const projects = await q("SELECT project, COUNT(*) n, SUM(thought) s FROM events GROUP BY project ORDER BY n DESC");
    const kinds = await q("SELECT kind, COUNT(*) n FROM events GROUP BY kind ORDER BY n DESC");
    const c = (await q("SELECT (SELECT COUNT(*) FROM memories WHERE active=1) m, (SELECT COUNT(*) FROM insights) i, (SELECT COUNT(*) FROM reflections) r"))[0];
    const runs = await q("SELECT kind, detail, ts FROM runs WHERE ok=1 ORDER BY id DESC LIMIT 8");
    const owner = !!env.OWNER_ID && user.id === env.OWNER_ID;
    const memories = owner ? await q("SELECT project, content, confidence FROM memories WHERE active=1 ORDER BY updated DESC LIMIT 15") : [];
    return json({ total: projects.reduce((a, x) => a + x.n, 0), studied: projects.reduce((a, x) => a + (x.s || 0), 0), memoryCount: c.m, insightCount: c.i, reviews: c.r, projects, kinds, runs, memories });
  }
  // What Novion has learned: list, and remove a lesson.
  if (path === "/api/lessons" && m === "GET") {
    const lessons = await all(env, "SELECT k, text, n, updated FROM lessons WHERE user_id = ? ORDER BY n DESC, updated DESC LIMIT 100", user.id).catch(() => []);
    const fb = await all(env, "SELECT rating, COUNT(*) AS c FROM feedback WHERE user_id = ? GROUP BY rating", user.id).catch(() => []);
    return json({ lessons, feedback: { up: ((fb.find((x) => x.rating > 0) || {}).c) || 0, down: ((fb.find((x) => x.rating < 0) || {}).c) || 0 } });
  }
  if (path === "/api/lessons/delete" && m === "POST") {
    const b = await body(req);
    await run(env, "DELETE FROM lessons WHERE user_id = ? AND k = ?", user.id, String(b.k || ""));
    return json({ ok: true });
  }
  if (path === "/api/steer" && m === "POST") { const r33 = await (await import("./claude33.js")).steerPost33(env, user, await body(req)); return r33.error ? err(r33.error, 400) : json(r33); } // v33: a message sent while Novion works
  if (path === "/api/msgs/undo" && m === "POST") { const r32 = await (await import("./claude32.js")).undoMsg32(env, user, await body(req)); return r32.error ? err(r32.error, 400) : json(r32); } // v32: undo / redo a reply's file changes
  if (path === "/api/feedback" && m === "POST") {
    const b = await body(req);
    await run(env, "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, msg_id INTEGER, rating INTEGER, note TEXT, created INTEGER)");
    await run(env, "DELETE FROM feedback WHERE user_id = ? AND msg_id = ?", user.id, Number(b.msg_id) || 0);
    await run(env, "INSERT INTO feedback (user_id, msg_id, rating, note, created) VALUES (?, ?, ?, ?, ?)", user.id, Number(b.msg_id) || 0, Number(b.rating) > 0 ? 1 : -1, String(b.note || "").slice(0, 1000), now());
    if (Number(b.rating) < 0 && String(b.note || "").trim()) await run(env, "INSERT INTO memories (id, user_id, content, created, topic, source) VALUES (?, ?, ?, ?, 'preference', 'feedback')", "m_" + crypto.randomUUID().replace(/-/g, "").slice(0, 14), user.id, ("Feedback on a past answer: " + String(b.note).trim()).slice(0, 400), now()).catch(() => {});
    try { await Promise.race([learnFromRating(env, user, Number(b.msg_id) || 0, Number(b.rating) > 0 ? 1 : -1, String(b.note || "").trim()), new Promise((r) => setTimeout(r, 9000))]); } catch (e) {}
    return json({ ok: true });
  }
  // Artifact version history
  { const vm = path.match(/^\/api\/artifacts\/([\w]+)\/versions(?:\/(\d+))?$/);
    if (vm && m === "GET") {
      const art = await one(env, "SELECT id FROM artifacts WHERE id = ? AND user_id = ?", vm[1], user.id);
      if (!art) return err("Not found", 404);
      await run(env, "CREATE TABLE IF NOT EXISTS artifact_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, artifact_id TEXT, user_id TEXT, version INTEGER, content TEXT, created INTEGER)");
      if (vm[2]) { const v = await one(env, "SELECT version, content, created FROM artifact_versions WHERE artifact_id = ? AND user_id = ? AND version = ?", vm[1], user.id, Number(vm[2])); return v ? json({ version: v }) : err("That version wasn't kept", 404); }
      return json({ versions: await all(env, "SELECT version, created, length(content) size FROM artifact_versions WHERE artifact_id = ? AND user_id = ? ORDER BY version DESC LIMIT 50", vm[1], user.id) });
    }
  }
  if (path === "/api/artifacts" && m === "GET") return json({ artifacts: await all(env, "SELECT id, conv_id, title, type, version, updated FROM artifacts WHERE user_id = ? ORDER BY updated DESC LIMIT 200", user.id) });
  if (path.startsWith("/api/artifacts/") && m === "GET") { const a = await one(env, "SELECT * FROM artifacts WHERE id = ? AND user_id = ?", path.slice(15), user.id); return a ? json({ artifact: a }) : err("Not found", 404); }
  if (path === "/api/artifacts/save" && m === "POST") { const b = await body(req); { const cur = await one(env, "SELECT id, version, content FROM artifacts WHERE id = ? AND user_id = ?", b.id, user.id); if (cur) { await run(env, "CREATE TABLE IF NOT EXISTS artifact_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, artifact_id TEXT, user_id TEXT, version INTEGER, content TEXT, created INTEGER)"); await run(env, "INSERT INTO artifact_versions (artifact_id, user_id, version, content, created) VALUES (?, ?, ?, ?, ?)", cur.id, user.id, cur.version || 1, cur.content || "", now()); } } await run(env, "UPDATE artifacts SET content = ?, version = version + 1, updated = ? WHERE id = ? AND user_id = ?", String(b.content || ""), now(), b.id, user.id); return json({ ok: true }); }

  // Images
  if (path.startsWith("/api/images/") && m === "GET") {
    const img = await one(env, "SELECT mime, data FROM images WHERE id = ? AND user_id = ?", path.slice(12), user.id);
    if (!img) return err("Not found", 404);
    const bin = Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0));
    return new Response(bin, { headers: { "content-type": img.mime, "cache-control": "private, max-age=31536000, immutable" } });
  }

  // Models and providers
  if (path === "/api/phone" || path.startsWith("/api/phone/")) return phoneRoutes(env, req, path, user);
  if (path.startsWith("/api/pwa/")) return pwaRoutes(env, req, path, user);
  if (path.startsWith("/api/console/")) return consoleRoutes(env, req, path, user);
  if (path === "/api/apple" || path.startsWith("/api/apple/")) return appleRoutes(env, req, path, user);
  if (path === "/api/plan") return planRoutes(env, req, path, user);
  if (path === "/api/files" || path.startsWith("/api/files/") || path === "/api/skills" || path.startsWith("/api/skills/")) return studioRoutes(env, req, path, user);
  if (path === "/api/usage" && m === "GET") return json(await usageReport(env, user.id));
  if (path === "/api/models" && m === "GET") return json({ models: (await modelList(env, user.id)).concat(await studioModels(env, user).catch(() => [])), providers: await providersView(env, user.id), defaultModel: await defaultModelFor(env, user.id) });
  if (m === "POST" && path.startsWith("/api/providers/")) {
    const b = await body(req);
    try {
      if (path === "/api/providers/save") { const r = await saveProvider(env, user.id, b); return json(Object.assign({ ok: true }, r)); }
      if (path === "/api/providers/pin") { await pinModels(env, user.id, String(b.provider || ""), b.ids); return json({ ok: true }); }
      if (path === "/api/providers/remove") { await removeProvider(env, user.id, String(b.provider || "")); return json({ ok: true }); }
      if (path === "/api/providers/test") return json(Object.assign({ ok: true }, await testModel(env, user.id, String(b.model || ""))));
    } catch (e) { return json({ ok: false, error: e.message }, 400); }
    return err("Not found", 404);
  }

  if (path.startsWith("/api/approvals")) return approvalRoutes(env, req, path, user);
  if (path.indexOf("/api/bots") === 0) return botRoutes(env, req, path, user, m);
  if (path.indexOf("/api/brain") === 0) return brainApi(env, req, path, user, m);
  if (path === "/api/tts" && m === "POST") return ttsRoute(env, req, user);
  if (path === "/api/transcribe" && m === "POST") {
    const b = await body(req);
    const b64 = String(b.audio || "");
    if (!b64 || b64.length > 14000000) return err("Recording is empty or too long (max about 90 seconds).", 400);
    const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const mime = String(b.mime || "audio/webm");
    const ext = /mp4|m4a|aac/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : /wav/.test(mime) ? "wav" : "webm";
    let text = "", why = "";
    const row = await one(env, "SELECT secret FROM providers WHERE user_id = ? AND provider = 'groq'", user.id).catch(() => null);
    if (row && row.secret) {
      try {
        const key = await unseal(env, row.secret);
        const fd = new FormData(); fd.append("model", "whisper-large-v3-turbo"); fd.append("response_format", "json"); fd.append("file", new Blob([bin], { type: mime }), "speech." + ext);
        const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { authorization: "Bearer " + key }, body: fd });
        const j = await r.json().catch(() => ({}));
        if (r.ok) text = String(j.text || ""); else why = (j.error && j.error.message) || ("HTTP " + r.status);
      } catch (e) { why = e.message; }
    }
    if (!text && env.AI) {
      try { const r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64 }); text = String((r && r.text) || ""); } catch (e) { why = why || e.message; }
    }
    if (!text && why) return err("Couldn't transcribe: " + why.slice(0, 160), 502);
    return json({ text: text.trim() });
  }
  if (path === "/api/publish" || path.startsWith("/api/publish/")) return publishRoutes(env, req, path, user, ctx);
  if (path === "/api/apps" || path.startsWith("/api/apps/")) return appsRoutes(env, req, path, user, new URL(req.url));
  if (path === "/api/remix" && m === "POST") return remixRoute(env, req, user);
  if (path.startsWith("/api/share")) return shareRoutes(env, req, path, user);
  if (path.startsWith("/api/billing")) return billingRoutes(env, req, path, user);
  if (path.startsWith("/api/wallet") || path.startsWith("/api/purchases")) return walletRoutes(env, req, path, user);
  if (path.startsWith("/api/invest") || path.startsWith("/api/trades")) return investRoutes(env, req, path, user);
  if (path.startsWith("/api/automations")) return automationRoutes(env, ctx, req, path, user);
  if (path.startsWith("/api/connectors")) return connectorRoutes(env, req, path, user);
  if (path === "/api/activity" || path === "/api/tools/export" || path === "/api/tools/import") return devRoutes(env, req, path, user);
  if (path.startsWith("/api/tools") || path.startsWith("/api/secrets")) return toolRoutes(env, req, path, user);
  return err("Not found", 404);
}

export default {
  async scheduled(event, env, ctx) {
    try { await ensureSchema(env); if (new Date().getUTCMinutes() % 15 === 7) await purgeIncognito(env).catch((e) => console.log("incognito: " + (e && e.message))); await runDue(env, ctx); await resumeDue(env, ctx); if (new Date().getUTCMinutes() % 5 === 2) await sweepStuck14(env).catch((e) => console.log("sweep: " + (e && e.message))); await evolveDue(env, ctx).catch((e) => console.log("evolve: " + (e && e.message))); await selftestDue(env, ctx).catch((e) => console.log("selftest: " + (e && e.message))); if (new Date().getUTCMinutes() % 10 === 4) await toolsPing(env).catch((e) => console.log("indexnow: " + (e && e.message))); } catch (e) { console.log("scheduled: " + (e && e.message)); }
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      // v35 (1.2.0): the Arcade has its own address. There it serves the Arcade and its games; everything else belongs to Novion App.
      if (url.hostname === ARCADE_HOST35) { const to35 = arcadeHost35(path, url.search); if (to35 === "page") { await ensureSchema(env); return await arcadePage(env, url); } if (to35 === "none") return json({ error: "Not found." }, 404); if (to35) return Response.redirect(to35, 302); }
      if (path.startsWith("/internal/mesh/")) return await meshRelay(env, req, url);
      if (path === "/internal/hub-keys" && req.method === "POST") return await hubKeysExport(env, req);
      if (path === "/internal/app-import" && req.method === "POST") return await appKeysImport(env, req);
      if (path.startsWith("/hook/phone/")) { await ensureSchema(env); return await phoneHook(env, req, path); }
      if (path.startsWith("/hook/crm/")) { await ensureSchema(env); return await crmHook(env, req, path); }
      if (path.startsWith("/hook/tg/") && req.method === "POST") { await ensureSchema(env); return await tgHook(env, req, path); }
      if (path === "/connect/currentflo") { await ensureSchema(env); return await crmConnectPage(env, req); }
      if (path === "/v1" || path.startsWith("/v1/")) { await ensureSchema(env); return await v1Routes(env, req, path); }
      if (path === "/console" && req.method === "GET") return consolePage();
      if (path === "/admin" && req.method === "GET") return adminPage();
      if (req.method === "GET" && !path.startsWith("/api/")) { const pa = await pwaAsset(env, path); if (pa) return pa; }
      if (!path.startsWith("/api/")) {
        if (path === "/favicon.ico") return new Response(null, { status: 204 });
        if (path === "/robots.txt") return new Response("User-agent: facebookexternalhit\nUser-agent: Facebot\nUser-agent: Twitterbot\nUser-agent: LinkedInBot\nUser-agent: Slackbot-LinkExpanding\nUser-agent: Slackbot\nUser-agent: Discordbot\nUser-agent: WhatsApp\nUser-agent: TelegramBot\nUser-agent: Pinterestbot\nAllow: /$\nAllow: /p/\nAllow: /a/\nAllow: /explore\nAllow: /arcade\nAllow: /pricing\nDisallow: /api/\nDisallow: /admin\nDisallow: /console\nDisallow: /s/\nDisallow: /v1\nDisallow: /hook/\nDisallow: /internal/\nDisallow: /verify\n\nUser-agent: *\nAllow: /$\nAllow: /tools\nAllow: /explore\nAllow: /arcade\nAllow: /community\nAllow: /a/\nAllow: /p/*.jpg\nAllow: /pricing\nAllow: /privacy\nAllow: /terms\nDisallow: /api/\nDisallow: /admin\nDisallow: /console\nDisallow: /s/\nDisallow: /p/\nDisallow: /v1\nDisallow: /hook/\nDisallow: /internal/\nDisallow: /verify\n\nSitemap: https://app.novionai.currentflo.com/sitemap.xml\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
        if (path === "/demo") return demoPage();
        if (path === "/healthz" && url.searchParams.get("db") === "1") { const t19 = []; for (let i = 0; i < 5; i++) { const a19 = Date.now(); await env.DB.prepare("SELECT 1 AS x").first(); t19.push(Date.now() - a19); } return new Response(JSON.stringify({ ok: true, service: "novion-app", db_ms: t19, build: BUILD12 }), { headers: { "content-type": "application/json", "cache-control": "no-store" } }); }
        if (path === "/healthz") return new Response(JSON.stringify({ ok: true, service: "novion-app", time: new Date().toISOString() }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
        if (path.startsWith("/s/")) { await ensureSchema(env); return sharePage(env, path.slice(3)); }
        const k21 = path.match(/^\/p\/([0-9a-f]{24})\/(kit|live)$/);
        if (k21) { await ensureSchema(env); return await kitRoute(env, req, url, k21[1], k21[2], ctx); }
        const x22 = path.match(/^\/p\/([0-9a-f]{24})\/(like|report|qr\.svg|app\.webmanifest|icon-(?:192|512)\.png)$/);
        if (x22) { await ensureSchema(env); return await appExtra(env, req, url, x22[1], x22[2], ctx); }
        if (path.startsWith("/p/")) { await ensureSchema(env); return publicPage(env, path.slice(3), url, ctx); }
        if (path.startsWith("/a/")) { await ensureSchema(env); return await namedPage(env, path.slice(3), url, ctx); }
        if (path === "/tools" || path.startsWith("/tools/")) { await ensureSchema(env); return await toolsRoutes(env, req, url, path, ctx); }
        if (path === "/" + INDEXNOW_KEY + ".txt") return indexNowFile();
        if (path === "/community" || path.startsWith("/community/")) { await ensureSchema(env); return await communityRoutes(env, req, url, path, await currentUser(env, req), ctx); }
        if (path === "/arcade" || path === "/arcade/") { await ensureSchema(env); return await arcadePage(env, url); }
        if (path === "/explore" || path.startsWith("/explore/")) { await ensureSchema(env); return await explorePage(env, url, path.slice(9)); }
        if (path === "/sitemap.xml") { await ensureSchema(env); return await exploreMap(env); }
        if (path === "/verify" || path === "/verify/resend") { await ensureSchema(env); return verifyPage(env, req, path, await currentUser(env, req).catch(() => null)); }
        if (path === "/checkout" || path === "/checkout/manage") { await ensureSchema(env); return checkoutPage(env, req, path, await currentUser(env, req).catch(() => null)); }
        const lp = legalPage(path); if (lp) return lp;
        return page();
      }
      await ensureSchema(env);
      if (path === "/api/devices/exchange" || path === "/api/devices/connect" || path === "/api/devices/agent" || path === "/api/devices/install.sh" || path === "/api/devices/install.ps1") { const dp = await devicePublic(env, req, path); if (dp) return dp; }
      if (path === "/api/study-feed") return studyFeed(env, req);
      if (path === "/api/beta-relay") return betaRelay(env, req);
      if (path === "/api/oauth/callback") return oauthCallback(env, req);
      if (path === "/api/stripe/webhook" && req.method === "POST") return stripeWebhook(env, req);
      if (path === "/api/square/webhook" && req.method === "POST") return squareWebhook(env, req);
      if (path === "/api/public/billing") return publicBilling(env);
      if (path === "/api/public/examples" && req.method === "GET") return await publicExamples(env);
      // Same-origin check on writes (blocks cross-site form posts).
      if (req.method !== "GET") {
        const o = req.headers.get("origin");
        if (o && o !== url.origin) return err("Cross-origin request blocked", 403);
      }
      const user = (await currentUser(env, req)) || (await deviceUser(env, req, path).catch(() => null));
      if (path.startsWith("/api/community/")) { await ensureSchema(env); return await communityRoutes(env, req, url, path, user, ctx); }
      if (path.startsWith("/api/auth/")) return authRoutes(env, req, path, user);
      if (!user) return err("Sign in first", 401);
      if (path === "/api/arcade/mine" && req.method === "GET") return await arcadeMine(env, user);
      if (path === "/api/admin/explore") return await exploreAdmin(env, req, path, user);
      if (path.startsWith("/api/admin/")) return await adminRoutes(env, req, path, user);
      return await api(env, ctx, req, path, user);
    } catch (e) {
      return err(String(e && e.message || e), 500);
    }
  },
};


// ---- v14: a main-chat reply that is still unfinished after 10 minutes is closed, so nothing spins forever.
async function sweepStuck14(env) {
  const cut = Date.now() - 10 * 60000;
  const rows = await all(env, "SELECT m.id, m.content FROM msgs m JOIN convs c ON c.id = m.conv_id WHERE m.role = 'assistant' AND json_extract(m.content, '$.pending') = 1 AND m.created < ? AND m.created > ? AND NOT EXISTS (SELECT 1 FROM work_state w WHERE w.conv_id = m.conv_id AND w.updated > ?) LIMIT 20", cut, cut - 7 * 86400000, cut - 5 * 60000); // v30: any chat can now work for hours, so a reply counts as stuck only when its work has not moved for 15 minutes
  for (const r of rows) {
    let c = {}; try { c = JSON.parse(r.content || "{}"); } catch (e) {}
    delete c.pending;
    const t = String(c.text || "").trim();
    c.text = t ? t + "\n\n_This reply was cut off. Say **continue** and I'll finish it._" : "_This reply didn't finish. Send your message again._";
    await run(env, "UPDATE msgs SET content = ? WHERE id = ? AND json_extract(content, '$.pending') = 1", JSON.stringify(c), r.id);
  }
}

// ---- v12: incognito chats are deleted within a day.
async function purgeIncognito(env) {
  const old = await all(env, "SELECT id FROM convs WHERE kind = 'incognito' AND updated < ? LIMIT 50", Date.now() - 20 * 3600000);
  for (const c of old) {
    for (const t of ["app_items", "app_counts", "app_days", "app_meta", "app_people", "app_homes", "app_names", "app_likes", "app_icons", "app_reports"]) await run(env, "DELETE FROM " + t + " WHERE app IN (SELECT id FROM artifacts WHERE conv_id = ?)", c.id).catch(() => {});
    for (const sql of ["DELETE FROM msgs WHERE conv_id = ?", "DELETE FROM artifacts WHERE conv_id = ?", "DELETE FROM work_state WHERE conv_id = ?", "DELETE FROM msg_branches WHERE conv_id = ?"]) await run(env, sql, c.id).catch(() => {});
    await run(env, "DELETE FROM convs WHERE id = ? AND kind = 'incognito'", c.id);
  }
}

// ---- Learn from ratings (thumbs up/down -> a short lesson the agent loads next time)
async function learnFromRating(env, user, msgId, rating, note) {
  const m = await one(env, "SELECT id, conv_id, content, created FROM msgs WHERE id = ? AND role = 'assistant'", msgId);
  if (!m) return;
  const conv = await one(env, "SELECT id FROM convs WHERE id = ? AND user_id = ?", m.conv_id, user.id);
  if (!conv) return;
  const ask = await one(env, "SELECT content FROM msgs WHERE conv_id = ? AND role = 'user' AND id < ? ORDER BY id DESC LIMIT 1", m.conv_id, m.id);
  const runs = await all(env, "SELECT name, ok, error FROM tool_runs WHERE user_id = ? AND conv_id = ? AND created BETWEEN ? AND ? ORDER BY id LIMIT 40", user.id, m.conv_id, Number(m.created) - 15 * 60000, Number(m.created) + 1000).catch(() => []);
  const tools = runs.map((r) => r.name + (r.ok ? "" : " (failed: " + clip(String(r.error || ""), 60) + ")")).join(", ");
  const good = rating > 0;
  const sys = "You write one short lesson for an AI agent from a user's rating of its answer. "
    + (good ? "The user liked the answer: say what to keep doing for this kind of request. " : "The user disliked the answer: say what to do differently for this kind of request. ")
    + "Use the user's note if there is one. Be specific and general enough to apply to similar requests (max 25 words, imperative voice). "
    + "Reply with JSON only: {\"key\":\"3-word-topic-slug\",\"lesson\":\"...\"}. If nothing useful can be learned, reply {\"key\":\"\",\"lesson\":\"\"}.";
  const usr = "Request: " + clip(String(ask && ask.content || ""), 600) + "\nTools used: " + (tools || "none") + "\nAnswer (start): " + clip(String(m.content || ""), 700) + "\nUser note: " + (note ? clip(note, 300) : "(none)");
  const out = await complete(env, user.id, sys, usr, { max_tokens: 200, effort: "low" });
  const j = firstJson(out);
  const key = j && String(j.key || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 40);
  const lesson = j && String(j.lesson || "").trim().slice(0, 240);
  if (key && lesson) {
    const k = (good ? "fb+:" : "fb-:") + key;
    await run(env, "INSERT INTO lessons (user_id, k, text, n, updated) VALUES (?, ?, ?, 1, ?) ON CONFLICT(user_id, k) DO UPDATE SET text = excluded.text, n = n + 1, updated = excluded.updated", user.id, k, lesson, now());
    await run(env, "DELETE FROM lessons WHERE user_id = ? AND k LIKE 'fb%' AND k NOT IN (SELECT k FROM lessons WHERE user_id = ? AND k LIKE 'fb%' ORDER BY n DESC, updated DESC LIMIT 60)", user.id, user.id);
  }
  if (good) { const st = await getSettings(env, user.id); if (st && st.learnSkills === true) await playbookFromRun(env, user, runs, ask && ask.content); }
}
async function playbookFromRun(env, user, runs, askText) {
  const okRuns = runs.filter((r) => r.ok);
  if (okRuns.length < 3) return;
  const sys = "Turn this successful tool sequence into a reusable playbook. Reply JSON only: {\"name\":\"short-kebab-name\",\"description\":\"one line: when to use it\",\"instructions\":\"numbered steps, max 8, generic (no one-off IDs)\"}. If it is too specific to reuse, reply {\"name\":\"\"}.";
  const out = await complete(env, user.id, sys, "Request: " + clip(String(askText || ""), 500) + "\nTools in order: " + okRuns.map((r) => r.name).join(" > "), { max_tokens: 500, effort: "low" });
  const j = firstJson(out);
  if (!j || !j.name || !j.instructions) return;
  const name = "auto-" + String(j.name).toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 40);
  const have = await one(env, "SELECT id FROM skills WHERE user_id = ? AND lower(name) = ?", user.id, name);
  if (have) return;
  await run(env, "INSERT INTO skills (id, user_id, name, description, body, uses, created, updated) VALUES (?, ?, ?, ?, ?, 0, ?, ?)", "sk_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12), user.id, name, String(j.description || "").slice(0, 200), String(j.instructions).slice(0, 2000), now(), now());
}

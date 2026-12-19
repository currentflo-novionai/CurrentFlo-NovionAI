import { DurableObject } from "cloudflare:workers";
import { PAGE, OPERATOR } from "./pages.js";

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
async function hashPw(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" }, k, 256));
}
const b64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

// ---- Senate stream helpers (Senate ISVP player addressing, committee: banking) ----
const COMM = "banking", STREAM_ID = "2036799", STREAM_NUM = "76446", AKAMAI = "https://banking-f.akamaihd.net";
const HDRS = { "user-agent": "Mozilla/5.0", referer: "https://www.senate.gov/" };
function etFile(offsetDays = 0) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "2-digit", day: "2-digit", year: "2-digit" })
    .formatToParts(new Date(Date.now() + offsetDays * 86400000)).map((x) => [x.type, x.value]));
  return `${COMM}${p.month}${p.day}${p.year}`;
}
const isvp = (f, arch) => `https://www.senate.gov/isvp/?comm=${COMM}&type=${arch ? "arch" : "live"}&stt=&filename=${f}&auto_play=true&wmode=transparent`;
const streamUrls = (f) => [
  `https://www-senate-gov-media-srs.akamaized.net/hls/live/${STREAM_ID}/${COMM}/${f}/master.m3u8`,
  `${AKAMAI}/i/${f}_1@${STREAM_NUM}/master.m3u8`,
  `https://www-senate-gov-msl3archive.akamaized.net/${COMM}/${f}_1/master.m3u8`,
];
const fmt = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const REASON_SYS = `You build reasoning-and-logic training examples from an auto-transcribed excerpt of a U.S. Senate hearing (may contain transcription errors). Produce 2 examples grounded ONLY in what was said in the excerpt. Reply with ONLY valid JSON: {"examples":[{"task": one of "argument_reconstruction"|"claim_evidence_check"|"fallacy_or_gap"|"inference"|"counterfactual", "question": string, "reasoning_steps": [3-6 short strings, each a logical step], "answer": string, "premises": [strings taken from the excerpt], "confidence": "high"|"medium"|"low"}]}. Do not invent quotes, numbers or facts not in the excerpt. If a claim is unsupported in the excerpt, say so instead of filling the gap. Stay neutral and do not pick a political winner.`;
const ARGS_SYS = `You are a neutral debate analyst. The user gives an auto-transcribed excerpt of a U.S. Senate hearing (it may contain transcription errors). Identify the main policy question being debated in this excerpt. Reply with ONLY valid JSON: {"topic": string, "side_a_label": string, "side_a": [3 strings], "side_b_label": string, "side_b": [3 strings]}. side_a and side_b are the strongest cases each side of that question would make, one sentence each, framed as what supporters or critics argue. Do not invent quotes, statistics or facts that are not in the excerpt. Do not give your own opinion or pick a winner.`;
async function getText(u) { const r = await fetch(u, { headers: HDRS }); return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : "" }; }
function parseMedia(text) {
  const seq = +(/#EXT-X-MEDIA-SEQUENCE:(\d+)/.exec(text) || [0, 0])[1];
  const segs = []; let dur = 0;
  for (const l of text.split(/\r?\n/)) {
    if (l.startsWith("#EXTINF:")) dur = parseFloat(l.slice(8)) || 0;
    else if (l && !l.startsWith("#")) { segs.push({ uri: l.trim(), dur }); dur = 0; }
  }
  return { seq, segs, end: text.includes("#EXT-X-ENDLIST") };
}
async function probe(f) {
  for (const u of streamUrls(f)) {
    try {
      const m = await getText(u);
      if (!m.ok || !m.text.startsWith("#EXTM3U")) continue;
      let mediaUrl = u, text = m.text;
      if (m.text.includes("#EXT-X-STREAM-INF")) {
        const ls = m.text.split(/\r?\n/); let best = null;
        for (let i = 0; i < ls.length; i++) if (ls[i].startsWith("#EXT-X-STREAM-INF")) {
          const bw = +(/BANDWIDTH=(\d+)/.exec(ls[i]) || [0, 1e12])[1]; const uri = ls.slice(i + 1).find((x) => x && !x.startsWith("#"));
          if (uri && (!best || bw < best.bw)) best = { bw, uri };
        }
        if (!best) continue;
        mediaUrl = new URL(best.uri, u).href;
        const mm = await getText(mediaUrl); if (!mm.ok) continue; text = mm.text;
      }
      return { mediaUrl, ...parseMedia(text) };
    } catch {}
  }
  return null;
}
// Extract the audio elementary stream (ADTS AAC) from an MPEG-TS segment.
export function tsAudio(buf) {
  const parts = []; let apid = -1, total = 0;
  for (let o = 0; o + 188 <= buf.length; o += 188) {
    if (buf[o] !== 0x47) continue;
    const pusi = buf[o + 1] & 0x40, pid = ((buf[o + 1] & 0x1f) << 8) | buf[o + 2], afc = (buf[o + 3] >> 4) & 3;
    let p = o + 4; if (afc & 2) p += 1 + buf[o + 4]; if (!(afc & 1) || p >= o + 188) continue;
    if (pusi && buf[p] === 0 && buf[p + 1] === 0 && buf[p + 2] === 1) {
      const sid = buf[p + 3];
      if (apid < 0 && sid >= 0xc0 && sid <= 0xdf) apid = pid;
      if (pid === apid) { p += 9 + buf[p + 8]; if (p < o + 188) { parts.push(buf.subarray(p, o + 188)); total += o + 188 - p; } }
      continue;
    }
    if (pid === apid) { parts.push(buf.subarray(p, o + 188)); total += o + 188 - p; }
  }
  const out = new Uint8Array(total); let i = 0; for (const x of parts) { out.set(x, i); i += x.length; } return out;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/") return new Response(PAGE, { headers: { "content-type": "text/html;charset=utf-8" } });
    if (url.pathname === "/operator") return new Response(OPERATOR, { headers: { "content-type": "text/html;charset=utf-8" } });
    if (url.pathname.startsWith("/api/") || url.pathname === "/ws") return env.HUB.get(env.HUB.idFromName("main")).fetch(req);
    return new Response("Not found", { status: 404 });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(env.HUB.get(env.HUB.idFromName("main")).fetch("https://hub/api/tick"));
  },
};

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.buf = []; this.bufDur = 0; this.lastText = "";
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, salt TEXT, hash TEXT);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, name TEXT);
      CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, name TEXT, text TEXT, ts INTEGER);
      CREATE TABLE IF NOT EXISTS cfg(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS train(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, file TEXT, prompt TEXT, completion TEXT);
      CREATE TABLE IF NOT EXISTS rtrain(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, file TEXT, prompt TEXT, completion TEXT);`);
  }
  cfg(k) { const r = [...this.sql.exec("SELECT v FROM cfg WHERE k=?", k)][0]; return r ? r.v : ""; }
  set(k, v) { this.sql.exec("INSERT OR REPLACE INTO cfg VALUES(?,?)", k, String(v)); }
  isAdmin(req) { return this.env.ADMIN_KEY && req.headers.get("x-admin-key") === this.env.ADMIN_KEY; }
  embedUrl() {
    if (this.cfg("embed")) return this.cfg("embed");
    const rp = this.cfg("replay");
    if (rp && (this.cfg("ended") === "1" || this.cfg("noLive") === "1")) return isvp(rp, true);
    return isvp(this.cfg("file") || etFile(0));
  }
  bcast(o) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets()) try { w.send(s); } catch {} }
  session(name) {
    const token = crypto.randomUUID() + crypto.randomUUID();
    this.sql.exec("INSERT INTO sessions VALUES(?,?)", token, name);
    return token;
  }
  add(kind, name, text) {
    const ts = Date.now();
    const id = [...this.sql.exec("INSERT INTO msgs(kind,name,text,ts) VALUES(?,?,?,?) RETURNING id", kind, name, text, ts)][0].id;
    const m = { id, kind, name, text, ts };
    this.bcast(m);
    return m;
  }
  async ensureAlarm() { if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 1000); }

  // ---- ingest: follow the Senate HLS stream (live, DVR window or archive), transcribe everything ----
  async tick() {
    const now = Date.now();
    const file = this.cfg("file"), done = this.cfg("done");
    const cands = [...new Set([file, etFile(0), etFile(1)].filter(Boolean))];
    let pick = null, sawEnded = false;
    for (const f of cands) {
      const pr = await probe(f);
      if (!pr) continue;
      if (pr.end && done === f) { if (f === file) sawEnded = true; continue; }
      pick = { f, pr }; break;
    }
    const lastSeg = +this.cfg("lastSegTs") || 0;
    if (!pick) {
      // No live/new hearing: replay the latest recorded stream (and transcribe it if we have no transcript yet).
      if (this.cfg("ended") === "1" || !this.cfg("file") || true) {
        const noText = [...this.sql.exec("SELECT COUNT(*) c FROM msgs WHERE kind='cap'")][0].c === 0;
        let rp = this.cfg("replay");
        if (!rp && now - (+this.cfg("scanTs") || 0) > 10 * 60000) {
          this.set("scanTs", now);
          for (let d = 0; d <= 21 && !rp; d++) { const f = etFile(-d); if (cands.includes(f) && d > 1) continue; const pr = await probe(f); if (pr && pr.end) { rp = f; this.set("replay", f); this.pendingReplay = pr; } }
        }
        if (rp) {
          if (this.cfg("noLive") !== "1") { this.set("noLive", 1); if (!this.cfg("embed")) this.bcast({ kind: "embed", embed: isvp(rp, true) }); }
          if (noText && this.cfg("done") !== rp) { const pr = this.pendingReplay || await probe(rp); this.pendingReplay = null; if (pr) pick = { f: rp, pr }; }
        }
      }
    }
    if (!pick) {
      const stale = file && lastSeg && now - lastSeg > 20 * 60000 && this.cfg("ended") !== "1";
      if ((sawEnded || stale) && this.cfg("ended") !== "1") await this.finish(file, "Stream ended");
      this.set("status", this.cfg("ended") === "1" ? `Replaying the latest hearing (${this.cfg("replay") || "none found"}). Watching for the next one (${this.cfg("file")}), checking every 30s.` : (this.cfg("replay") ? `No live hearing. Replaying the latest recording (${this.cfg("replay")}). Checking ${cands.join(", ")}.` : `No hearing stream yet. Checking ${cands.join(", ")}.`));
      return false;
    }
    if (pick.f === etFile(0) || pick.f === etFile(1)) this.set("noLive", 0);
    if (pick.f !== file || this.cfg("ended") === "1") {
      this.set("file", pick.f); this.set("lastSeq", -1); this.set("ended", 0); this.set("elapsed", 0);
      this.buf = []; this.bufDur = 0; this.chunkEl = 0; this.set("fromStart", 0);
      this.add("sys", "System", `Now transcribing ${pick.f}${pick.pr.end ? " (recording)" : " (live)"}`);
      if (!this.cfg("embed")) this.bcast({ kind: "embed", embed: isvp(pick.f, pick.pr.end) });
    }
    const { seq, segs } = pick.pr;
    let last = +this.cfg("lastSeq"); if (!Number.isFinite(last)) last = -1;
    if (seq + segs.length - 1 < last) last = -1;
    let todo = segs.map((x, i) => ({ ...x, n: seq + i })).filter((x) => x.n > last);
    if (last < 0) { if (segs.length > 12) this.set("fromStart", 1); else todo = todo.slice(-3); }
    const BATCH = 10, behind = todo.length > BATCH;
    for (const x of todo.slice(0, BATCH)) {
      try {
        const r = await fetch(new URL(x.uri, pick.pr.mediaUrl).href, { headers: HDRS });
        if (!r.ok) throw new Error("segment " + r.status);
        const raw = new Uint8Array(await r.arrayBuffer());
        const au = raw[0] === 0x47 ? tsAudio(raw) : raw;
        if (au.length) { if (!this.buf.length) this.chunkEl = +this.cfg("elapsed") || 0; this.buf.push(au); this.bufDur += x.dur || 6; }
        this.set("elapsed", (+this.cfg("elapsed") || 0) + (x.dur || 6));
        this.set("lastSeq", x.n); this.set("lastSegTs", Date.now());
        if (this.bufDur >= 24) await this.flush(false);
      } catch (e) { this.set("err", "segment: " + String(e).slice(0, 150)); break; }
    }
    this.set("status", `${pick.pr.end ? "Transcribing recording" : "Live"}: ${pick.f}${this.cfg("fromStart") === "1" ? ` (from the start, at ${fmt(+this.cfg("elapsed") || 0)})` : ""}`);
    if (pick.pr.end && !behind && +this.cfg("lastSeq") >= seq + segs.length - 1) {
      await this.flush(false); this.set("done", pick.f); await this.finish(pick.f, "Hearing finished");
      return false;
    }
    if (this.bufDur >= 10 && !behind && Date.now() - (+this.cfg("lastSegTs") || 0) < 15000) { /* keep buffering */ }
    await this.maybeArgs();
    await this.maybeReason();
    return behind;
  }
  async finish(f, why) {
    await this.flush(true);
    await this.maybeArgs(true);
    await this.maybeReason(true);
    const next = etFile(1);
    this.set("replay", f);
    this.set("ended", 1); this.set("file", next); this.set("lastSeq", -1);
    const n = [...this.sql.exec("SELECT COUNT(*) c FROM msgs WHERE kind='cap'")][0].c;
    this.add("sys", "System", `${why} (${f}). Full transcript: ${n} segments. Watching for the next hearing (${next}).`);
    if (!this.cfg("embed")) this.bcast({ kind: "embed", embed: isvp(f, true) });
  }
  async flush(drop) {
    if (!this.buf.length) return;
    const parts = this.buf; this.buf = []; this.bufDur = 0;
    if (drop && parts.length < 2) return;
    let n = 0; for (const p of parts) n += p.length;
    const all = new Uint8Array(n); let i = 0; for (const p of parts) { all.set(p, i); i += p.length; }
    try {
      const r = await this.env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64(all), language: "en" });
      const text = (r.text || "").trim();
      if (text.length < 3 || /^(thank you\.?|thanks for watching\.?|you\.?|\.+)$/i.test(text) || text === this.lastText) return;
      this.lastText = text; this.set("lastCapTs", Date.now()); this.set("err", "");
      this.add("cap", "Hearing", (this.cfg("fromStart") === "1" ? `[${fmt(this.chunkEl || 0)}] ` : "") + text.slice(0, 1500));
    } catch (e) { this.set("err", "transcribe: " + String(e).slice(0, 200)); }
  }
  // Both-sides analysis of the newest transcript, saved as training data.
  async maybeArgs(force) {
    const from = +this.cfg("argsFrom") || 0;
    const rows = [...this.sql.exec("SELECT id,text FROM msgs WHERE kind='cap' AND id>? ORDER BY id", from)];
    const chars = rows.reduce((n, r) => n + r.text.length, 0);
    if (!rows.length || chars < (force ? 800 : 2500)) return;
    let win = rows.map((r) => r.text).join(" ").replace(/\[\d+:\d\d:\d\d\]\s*/g, "");
    if (win.length > 9000) win = win.slice(-9000);
    this.set("argsFrom", rows[rows.length - 1].id);
    try {
      const r = await this.env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: ARGS_SYS }, { role: "user", content: win }], max_tokens: 800 });
      let t = (typeof r.response === "string" ? r.response : JSON.stringify(r.response || "")).trim();
      const a = t.indexOf("{"), b = t.lastIndexOf("}");
      const o = JSON.parse(t.slice(a, b + 1));
      if (!o.topic || !Array.isArray(o.side_a) || !Array.isArray(o.side_b)) throw new Error("bad shape");
      const clean = { topic: String(o.topic), side_a_label: String(o.side_a_label || "One side"), side_a: o.side_a.slice(0, 4).map(String), side_b_label: String(o.side_b_label || "Other side"), side_b: o.side_b.slice(0, 4).map(String) };
      const comp = JSON.stringify(clean);
      this.sql.exec("INSERT INTO train(ts,file,prompt,completion) VALUES(?,?,?,?)", Date.now(), this.cfg("file"), win, comp);
      this.set("args", comp);
      this.bcast({ kind: "args", ...clean, ts: Date.now() });
    } catch (e) { this.set("err", "arguments: " + String(e).slice(0, 160)); }
  }
  // Reasoning/logic training examples built from the hearing text.
  async maybeReason(force) {
    const from = +this.cfg("reasonFrom") || 0;
    const rows = [...this.sql.exec("SELECT id,text FROM msgs WHERE kind='cap' AND id>? ORDER BY id", from)];
    const chars = rows.reduce((n, r) => n + r.text.length, 0);
    if (!rows.length || chars < (force ? 800 : 3000)) return;
    let win = rows.map((r) => r.text).join(" ").replace(/\[\d+:\d\d:\d\d\]\s*/g, "");
    if (win.length > 9000) win = win.slice(-9000);
    this.set("reasonFrom", rows[rows.length - 1].id);
    try {
      const r = await this.env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: REASON_SYS }, { role: "user", content: win }], max_tokens: 1400 });
      const t = (typeof r.response === "string" ? r.response : JSON.stringify(r.response || "")).trim();
      const o = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      const ex = (o.examples || []).filter((e) => e && e.question && Array.isArray(e.reasoning_steps) && e.answer).slice(0, 3);
      if (!ex.length) throw new Error("bad shape");
      this.sql.exec("INSERT INTO rtrain(ts,file,prompt,completion) VALUES(?,?,?,?)", Date.now(), this.cfg("file"), win, JSON.stringify(ex));
    } catch (e) { this.set("err", "reasoning: " + String(e).slice(0, 160)); }
  }
  async alarm() {
    let behind = false;
    try { behind = await this.tick(); } catch (e) { this.set("err", "tick: " + String(e).slice(0, 200)); }
    const active = Date.now() - (+this.cfg("lastSegTs") || 0) < 120000;
    await this.ctx.storage.setAlarm(Date.now() + (behind ? 1500 : active ? 7000 : 30000));
  }

  async fetch(req) {
    await this.ensureAlarm();
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === "/ws") {
      const u = [...this.sql.exec("SELECT name FROM sessions WHERE token=?", url.searchParams.get("token") || "")][0];
      if (!u || req.headers.get("upgrade") !== "websocket") return new Response("unauthorized", { status: 401 });
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ name: u.name });
      const hist = [...this.sql.exec("SELECT * FROM (SELECT * FROM msgs WHERE kind='cap' ORDER BY id DESC LIMIT 300) UNION ALL SELECT * FROM (SELECT * FROM msgs WHERE kind!='cap' ORDER BY id DESC LIMIT 100) ORDER BY id")];
      let args = null; try { args = JSON.parse(this.cfg("args")); } catch {}
      server.send(JSON.stringify({ kind: "init", embed: this.embedUrl(), hist, args, online: this.ctx.getWebSockets().length }));
      return new Response(null, { status: 101, webSocket: client });
    }
    if (p === "/api/tick") return json({ ok: true });
    if (p === "/api/transcript") {
      const t = [...this.sql.exec("SELECT text FROM msgs WHERE kind='cap' ORDER BY id")].map((r) => r.text).join("\n");
      return new Response(t || "No transcript yet.", { headers: { "content-type": "text/plain;charset=utf-8", "content-disposition": "attachment; filename=hearing-transcript.txt" } });
    }
    if (p === "/api/training.jsonl") {
      if (!this.isAdmin(req)) return json({ error: "forbidden" }, 403);
      const kind = url.searchParams.get("kind") || "both-sides";
      let lines;
      if (kind === "transcript") lines = [...this.sql.exec("SELECT file,text FROM msgs m, (SELECT v file FROM cfg WHERE k='file') WHERE kind='cap' ORDER BY id")].map((r) => JSON.stringify({ text: r.text.replace(/^\[\d+:\d\d:\d\d\]\s*/, ""), source: "US Senate Banking Committee hearing, auto-transcribed" }));
      else if (kind === "reasoning") {
        lines = [];
        for (const r of this.sql.exec("SELECT * FROM rtrain ORDER BY id")) {
          let ex = []; try { ex = JSON.parse(r.completion); } catch {}
          for (const e of ex) lines.push(JSON.stringify({ messages: [{ role: "system", content: "Reason step by step from the given hearing excerpt. Separate premises, inference steps and conclusion; flag unsupported claims." }, { role: "user", content: `Excerpt:\n${r.prompt}\n\nTask (${e.task}): ${e.question}` }, { role: "assistant", content: `Premises:\n${(e.premises || []).map((x) => "- " + x).join("\n")}\n\nReasoning:\n${e.reasoning_steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n\nAnswer: ${e.answer}` }], meta: { source: "senate-hearing", file: r.file, ts: r.ts, task: e.task, confidence: e.confidence, synthetic_labels: true } }));
        }
      }
      else lines = [...this.sql.exec("SELECT * FROM train ORDER BY id")].map((r) => JSON.stringify({ messages: [{ role: "system", content: ARGS_SYS }, { role: "user", content: r.prompt }, { role: "assistant", content: r.completion }], meta: { source: "senate-hearing", file: r.file, ts: r.ts, synthetic_labels: true } }));
      return new Response(lines.join("\n") + "\n", { headers: { "content-type": "application/x-ndjson", "content-disposition": `attachment; filename=novion-${kind}.jsonl` } });
    }
    if (p === "/api/status") return json({ status: this.cfg("status") || "Starting…", file: this.cfg("file"), err: this.cfg("err"), lastSegTs: +this.cfg("lastSegTs") || 0, lastCapTs: +this.cfg("lastCapTs") || 0, ended: this.cfg("ended") === "1" });
    if (p === "/api/signup" || p === "/api/login") {
      const { name = "", password = "" } = await req.json().catch(() => ({}));
      if (!/^\w{3,20}$/.test(name) || password.length < 6) return json({ error: "Username 3-20 letters/numbers, password 6+ chars" }, 400);
      const row = [...this.sql.exec("SELECT * FROM users WHERE name=?", name)][0];
      if (p === "/api/signup") {
        if (row) return json({ error: "Username taken" }, 409);
        const salt = crypto.randomUUID();
        this.sql.exec("INSERT INTO users VALUES(?,?,?)", name, salt, await hashPw(password, salt));
        return json({ token: this.session(name), name });
      }
      if (!row || (await hashPw(password, row.salt)) !== row.hash) return json({ error: "Wrong username or password" }, 401);
      return json({ token: this.session(name), name });
    }
    if (p === "/api/config" && req.method === "POST") {
      if (!this.isAdmin(req)) return json({ error: "forbidden" }, 403);
      const { embed = "" } = await req.json();
      if (embed && !embed.startsWith("https://")) return json({ error: "https only" }, 400);
      this.set("embed", embed);
      this.bcast({ kind: "embed", embed: this.embedUrl() });
      return json({ ok: true });
    }
    if (p === "/api/stream" && req.method === "POST") {
      if (!this.isAdmin(req)) return json({ error: "forbidden" }, 403);
      const { file = "" } = await req.json();
      if (!/^banking\d{6}$/.test(file)) return json({ error: "file like banking120326" }, 400);
      this.set("file", file); this.set("lastSeq", -1); this.set("ended", 0);
      return json({ ok: true });
    }
    if (p === "/api/caption" && req.method === "POST") {
      if (!this.isAdmin(req)) return json({ error: "forbidden" }, 403);
      let text = "";
      if ((req.headers.get("content-type") || "").includes("json")) text = ((await req.json()).text || "").trim();
      else {
        const r = await this.env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: b64(await req.arrayBuffer()), language: "en" });
        text = (r.text || "").trim();
      }
      if (text.length < 2) return json({ ok: true, skipped: true });
      this.add("cap", "Hearing", text.slice(0, 1500));
      return json({ ok: true, text });
    }
    return new Response("Not found", { status: 404 });
  }
  async webSocketMessage(ws, data) {
    const a = ws.deserializeAttachment();
    let m; try { m = JSON.parse(data); } catch { return; }
    const text = String(m.text || "").trim().slice(0, 500);
    if (m.t === "chat" && text && a) this.add("chat", a.name, text);
  }
  async webSocketClose(ws) { ws.close(); }
}

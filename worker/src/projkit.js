// Novion ProjKit (v18): write and edit several project files in one call, read and search across the project,
// hand the whole project over as a zip, and bring back earlier versions of a file.
// House rule: no template literals.
import { uid, now, clip, b64 } from "./util.js";
import { safePath } from "./projects.js";

const EXT_LANG = { py: "python", js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript", go: "go", rs: "rust", c: "c", h: "c", cpp: "c++", cc: "c++", cxx: "c++", hpp: "c++", java: "java", rb: "ruby", php: "php", sh: "bash", bash: "bash", sql: "sql", json: "json", yaml: "yaml", yml: "yaml", toml: "toml", css: "css", scss: "scss", kt: "kotlin", swift: "swift", cs: "c#", lua: "lua", pl: "perl", hs: "haskell", zig: "zig", dart: "dart", scala: "scala", ex: "elixir", exs: "elixir", r: "r", jl: "julia", nim: "nim", xml: "xml", ini: "ini" };
export function fileKind(path, content) {
  const ext = (String(path).split("/").pop().split(".").pop() || "").toLowerCase();
  const src = String(content || "");
  let type = "code";
  if (ext === "md" || ext === "markdown") type = "markdown";
  else if ((ext === "html" || ext === "htm") && /^\s*(<!doctype html|<html[\s>])/i.test(src)) type = "html";
  else if (ext === "svg" && /<svg[\s>]/i.test(src)) type = "svg";
  return { type: type, language: type === "code" ? (EXT_LANG[ext] || null) : null };
}
// v19: the file list arrives as text that isn't quite JSON (a brace missing between two files, bare quotes inside the code, a Python
// docstring swallowing the opening quote). Every value still sits between the keys we know, so read it by its keys instead of failing:
// a rejected call makes the model write every file again. What is read this way is syntax-checked after saving like any other file.
const unesc19 = (t) => t.replace(/\\\$\{/g, "${").replace(/\\(u[0-9a-fA-F]{4}|[\s\S])/g, (m, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c === "r" ? "\r" : c === "b" ? "\b" : c === "f" ? "\f" : c === "\"" || c === "\\" || c === "/" ? c : c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : m));
function value19(raw) {
  raw = raw.replace(/^\s+/, "").replace(/([^\\])"\s*\}\s*\][\s\]}]*"\s*$/, "$1\"").replace(/[\s,\]}]*$/, (t, at) => (raw[at - 1] === "\"" ? "" : t));
  // extra fields after the text, like "title": "app.py"
  for (let i = 0; i < 3; i++) { const t = raw.replace(/,\s*\\?"(?:title|language|type|name|lang)\\?"\s*:\s*\\?"[^"\\\n]{0,200}\\?"$/, ""); if (t === raw) break; raw = t; }
  try { const v = JSON.parse(raw); if (typeof v === "string") return v; } catch (e) {}
  const T = /^(?:\\"\\"\\"|"""(?!"))/, E = /(?:\\"\\"\\"|""")$/;
  if (T.test(raw)) {
    const n = /^(?:\\?"){6}/.test(raw) ? 2 : (raw.match(/\\"\\"\\"|"""/g) || []).length; // six in a row: delimiters around a docstring
    if (!E.test(raw)) raw = raw.replace(/"$/, "");                             // a docstring with the opening quote missing
    else raw = n % 2 ? raw.replace(E, "") : raw.replace(T, "").replace(E, ""); // triple quotes used as the closing (or both) delimiters
  } else {
    raw = raw.replace(/^\\?"/, "");
    const m = raw.match(/(\\*)"$/); if (m) raw = raw.slice(0, m[1].length % 2 ? -2 : -1);
  }
  return unesc19(raw);
}
export function salvage19(s, inner) {
  s = String(s || "");
  const re = /[\[{,]\s*\\?"(path|file|filename|content|code|old_str|new_str)"\s*:\s*(?=\\?")/g, at = []; let m;
  // "{path, then content" is a new file even when some of its quotes are escaped. All of them escaped is just text inside a file.
  const hd = /[\[,]?\s*\{\s*\\?"(?:path|file|filename)\\?"\s*:\s*\\?"([^"\\\n]{1,200})\\?"(?=(\s*,\s*\\?"(?:content|code|old_str)\\?"\s*:))/g;
  while ((m = hd.exec(s))) if (/[^\\]"/.test(m[0] + m[2])) at.push({ k: "path", from: m.index, to: hd.lastIndex, v: m[1] });
  while ((m = re.exec(s))) { if (!at.some((h) => h.v != null && m.index >= h.from && m.index < h.to)) at.push({ k: m[1], from: m.index, to: re.lastIndex }); }
  at.sort((x, y) => x.from - y.from);
  const out = []; let cur = null;
  for (let i = 0; i < at.length; i++) {
    const a = at[i], k = a.k === "file" || a.k === "filename" ? "path" : a.k === "code" ? "content" : a.k;
    if (!cur || k in cur) { cur = {}; out.push(cur); }
    cur[k] = a.v != null ? a.v : value19(s.slice(a.to, i + 1 < at.length ? at[i + 1].from : s.length));
  }
  const good = out.filter((x) => x.path && x.path.length < 300 && x.path.indexOf("\n") < 0 && (x.content != null || x.old_str != null)).map((x) => Object.assign(x, { file: x.path }));
  return good.length || inner || !/\\"(path|file)\\"\s*:/.test(s) ? good : salvage19(unesc19(s), true); // a list inside a string: peel one layer and look again
}
// Weaker models often send the array as a string with a stray or missing bracket: read every complete item instead of failing.
function parseLoose(s) {
  s = String(s).trim();
  for (const t of [s, s.replace(/\}\s*$/, ""), s + "]", s + "}]", s.replace(/,\s*$/, "") + "]"]) { try { const v = JSON.parse(t); if (v && typeof v === "object") return v; } catch (e) {} }
  const sv = salvage19(s); if (sv.length) return sv;
  if (s[0] === "[") { let at = s.lastIndexOf("}"); for (let i = 0; i < 8 && at > 0; i++) { try { const v = JSON.parse(s.slice(0, at + 1) + "]"); if (Array.isArray(v)) return v; } catch (e) {} at = s.lastIndexOf("}", at - 1); } }
  return null;
}
function listOf(raw) {
  let v = raw;
  if (typeof v === "string") { v = parseLoose(v); if (!v) return []; }
  if (v && !Array.isArray(v) && Array.isArray(v.files)) v = v.files;
  if (v && !Array.isArray(v) && typeof v === "object") v = Object.keys(v).map((k) => (v[k] && typeof v[k] === "object" ? Object.assign({ path: k }, v[k]) : { path: k, content: v[k] }));
  return Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : [];
}
const VERSIONS = "CREATE TABLE IF NOT EXISTS artifact_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, artifact_id TEXT, user_id TEXT, version INTEGER, content TEXT, created INTEGER)";
// The newest artifact for every title in this chat.
async function latest(env, user, conv, q, cols) {
  const rows = conv && conv.id ? await q.all(env, "SELECT " + cols + " FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated ASC LIMIT 300", conv.id, user.id).catch(() => []) : [];
  const m = new Map();
  for (const r of rows) m.set(String(r.title || ""), r);
  return m;
}
function pick(m, want) {
  const w = String(want || "").trim();
  if (!w) return null;
  if (m.has(w)) return m.get(w);
  const lw = w.toLowerCase(), keys = Array.from(m.keys());
  const k = keys.find((x) => x.toLowerCase() === lw) || keys.find((x) => x.toLowerCase().endsWith("/" + lw)) || keys.find((x) => x.toLowerCase().indexOf(lw) >= 0);
  return k ? m.get(k) : null;
}

// write_files: create or replace several files; every file is saved first, then all are checked together.
export async function writeFiles(env, user, conv, a, h) {
  if (!conv || !conv.id) throw new Error("write_files needs a chat to save into.");
  const list = listOf(a.files != null ? a.files : a.file != null ? a.file : a._raw ? salvage19(a._raw) : null).slice(0, 24).map((f) => ({ path: String(f.path || f.file || f.title || f.name || "").trim(), content: f.content != null ? String(f.content) : f.code != null ? String(f.code) : f.text != null ? String(f.text) : null, language: f.language ? String(f.language) : null }));
  if (!list.length) return { output: { error: "No files saved: pass files as a real array like [{\"path\": \"src/app.py\", \"content\": \"...\"}]." }, ui: null };
  let total = 0; for (const f of list) total += (f.content || "").length;
  if (total > 600000) return { output: { error: "No files saved: that is too much for one call (" + Math.round(total / 1000) + " KB). Send at most 600 KB per call." }, ui: null };
  await h.run(env, VERSIONS).catch(() => {});
  const results = [], saved = [];
  for (const f of list) {
    const p = safePath(f.path);
    if (!p) { results.push({ path: f.path, saved: false, error: "not a usable relative path: use names like src/app.py" }); continue; }
    if (f.content == null || !f.content.trim()) { results.push({ path: p, saved: false, error: "content is empty" }); continue; }
    const kind = fileKind(p, f.content);
    const cur = await h.one(env, "SELECT id, type, language, content, version FROM artifacts WHERE conv_id = ? AND user_id = ? AND title = ? ORDER BY updated DESC LIMIT 1", conv.id, user.id, p);
    if (cur && String(cur.content || "") === f.content) { results.push({ path: p, artifact_id: cur.id, version: cur.version, saved: true, change: "unchanged" }); continue; }
    let entry, art;
    if (cur) {
      await h.run(env, "INSERT INTO artifact_versions (artifact_id, user_id, version, content, created) VALUES (?, ?, ?, ?, ?)", cur.id, user.id, cur.version || 1, cur.content || "", now());
      await h.run(env, "UPDATE artifacts SET content = ?, version = version + 1, updated = ? WHERE id = ?", f.content, now(), cur.id);
      entry = { path: p, artifact_id: cur.id, version: (cur.version || 1) + 1, saved: true, change: "updated" };
      art = { id: cur.id, title: p, type: cur.type, language: cur.language || f.language || kind.language, content: f.content, version: entry.version };
    } else {
      const id = uid("a"), language = f.language || kind.language;
      await h.run(env, "INSERT INTO artifacts (id, user_id, conv_id, title, type, language, content, version, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)", id, user.id, conv.id, p, kind.type, language, f.content, now(), now());
      entry = { path: p, artifact_id: id, version: 1, saved: true, change: "created" };
      art = { id: id, title: p, type: kind.type, language: language, content: f.content, version: 1 };
    }
    try { await h.emit({ type: "artifact", artifact: art }); } catch (e) {}
    results.push(entry); saved.push({ entry: entry, art: art });
  }
  for (let i = 0; i < saved.length; i += 4) {
    await Promise.all(saved.slice(i, i + 4).map(async (s) => {
      const vc = await h.verify(s.art.type, s.art.content, s.art.language, s.art.title).catch(() => ({}));
      if (vc && vc.code_errors) s.entry.code_errors = vc.code_errors;
      if (vc && vc.preview_errors) s.entry.preview_errors = vc.preview_errors;
      if (vc && (vc.code_check || vc.preview_check) && !s.entry.code_errors && !s.entry.preview_errors) s.entry.check = "passed";
    }));
  }
  const bad = results.filter((r) => r.code_errors || r.preview_errors).length, failed = results.filter((r) => !r.saved).length;
  const note = bad ? bad + " file(s) have errors (see code_errors): fix them with edit_files, then run the project." : failed ? failed + " file(s) were not saved (see error): send those again." : "Saved. Run the project with run_project to prove it works.";
  const first = saved[0] ? saved[0].art : null;
  return { output: { files: results, saved: results.filter((r) => r.saved).length, note: note }, ui: first ? { artifact: { id: first.id, title: first.title, type: first.type } } : null };
}

// edit_files: exact replacements across one or more files; each file is changed completely or not at all.
export async function editFiles(env, user, conv, a, h) {
  let v = a.edits != null ? a.edits : a.changes != null ? a.changes : a._raw ? salvage19(a._raw) : null;
  if (typeof v === "string") v = parseLoose(v);
  if (v && !Array.isArray(v) && Array.isArray(v.edits)) v = v.edits;
  if (!Array.isArray(v) || !v.length) return { output: { error: "No changes saved: pass edits as a real array like [{\"file\": \"src/app.py\", \"old_str\": \"...\", \"new_str\": \"...\"}]." }, ui: null };
  const groups = new Map();
  for (const e of v.slice(0, 80)) {
    if (!e || typeof e !== "object") continue;
    const f = String(e.file || e.path || e.title || a.file || "").trim();
    if (!f) continue;
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f).push(e);
  }
  if (!groups.size) return { output: { error: "No changes saved: every edit needs a file, like {\"file\": \"src/app.py\", \"old_str\": \"...\", \"new_str\": \"...\"}." }, ui: null };
  let ui = null;
  const results = await Promise.all(Array.from(groups.keys()).map(async (f) => {
    const es = groups.get(f);
    const whole = es.find((e) => e.content != null && String(e.content).trim() && e.old_str == null && e.old == null && e.new_str == null && e.new == null);
    // v21.3: an edit with new text but nothing to replace. Say exactly that, and show the place it most likely belongs.
    if (!whole) {
      const lost = es.findIndex((e) => !String(e.old_str != null ? e.old_str : e.old != null ? e.old : "").trim());
      if (lost >= 0) {
        const t = String(es[lost].new_str != null ? es[lost].new_str : es[lost].new || ""), row = await env.DB.prepare("SELECT content FROM artifacts WHERE conv_id = ? AND user_id = ? AND title = ? ORDER BY updated DESC LIMIT 1").bind((conv && conv.id) || "", user.id, f).first().catch(() => null), src = String((row && row.content) || "");
        const word = (t.match(/[\w$-]{5,}/g) || []).find((w) => { const n = src.split(w).length - 1; return n > 0 && n < 5; }), at = word ? src.indexOf(word) : -1;
        return { file: f, saved: false, error: "Edit " + (lost + 1) + " has no old_str, so there is nothing to replace. Add old_str: the exact current lines that new_str replaces, copied from the file. Leave content out.", current_code_nearby: at >= 0 ? src.slice(Math.max(0, at - 350), at + 650) : undefined };
      }
    }
    const args = whole ? { file: f, content: String(whole.content) } : { file: f, edits: es.map((e) => ({ old_str: e.old_str != null ? e.old_str : e.old, new_str: e.new_str != null ? e.new_str : e.new != null ? e.new : "", replace_all: e.replace_all === true || e.replace_all === "true" })) };
    try {
      const r = await h.update(args), o = (r && r.output) || {};
      if (o.error) return { file: f, saved: false, error: o.error, current_code_nearby: o.current_code_nearby ? clip(o.current_code_nearby, 900) : undefined };
      if (r && r.ui && !ui) ui = r.ui;
      const out = { file: f, saved: true, artifact_id: o.artifact_id, version: o.version, change: whole ? "rewritten" : es.length + " edit(s)" };
      if (o.code_errors) out.code_errors = o.code_errors;
      if (o.preview_errors) out.preview_errors = o.preview_errors;
      if (o.phone_problem) out.phone_problem = o.phone_problem;
      if (o.live_problem) out.live_problem = o.live_problem;
      return out;
    } catch (e) { return { file: f, saved: false, error: String((e && e.message) || e).slice(0, 300) }; }
  }));
  const failed = results.filter((r) => !r.saved).length, bad = results.filter((r) => r.code_errors || r.preview_errors).length;
  const note = failed ? failed + " file(s) were NOT changed (see error): copy old_str exactly from the current file (read_artifact) and send those edits again. The other files were changed." : bad ? bad + " file(s) now have errors (see code_errors): fix them, then run the project." : "All edits saved. Run the project with run_project to prove it still works.";
  return { output: { files: results, changed: results.filter((r) => r.saved).length, note: note }, ui: ui };
}

// read_artifact {files: [...]}: several files in one call, sharing one size budget.
export async function readMany(env, user, conv, a, q) {
  let want = a.files != null ? a.files : a.titles;
  if (typeof want === "string") { try { want = JSON.parse(want); } catch (e) { want = want.split(",").map((s) => s.trim()); } }
  if (!Array.isArray(want)) want = [];
  const m = await latest(env, user, conv, q, "id, title, type, language, version, content");
  let rows = [], missing = [];
  if (!want.length || want.some((w) => String(w).trim() === "*")) rows = Array.from(m.values()).filter((r) => safePath(r.title));
  else for (const w of want.slice(0, 30)) { const r = pick(m, w); if (r) { if (rows.indexOf(r) < 0) rows.push(r); } else missing.push(String(w)); }
  if (!rows.length) return { output: { files: [], missing: missing.length ? missing : undefined, available: Array.from(m.keys()).slice(0, 60), note: "None of those files exist in this chat: these are the files it has." }, ui: null };
  const each = Math.max(3000, Math.floor(70000 / rows.length));
  const files = rows.map((r) => { const c = String(r.content || ""); return { title: r.title, artifact_id: r.id, version: r.version, lines: c.split("\n").length, content: clip(c, each) }; });
  return { output: { files: files, missing: missing.length ? missing : undefined }, ui: null };
}

// read_artifact {search}: find text across every file in this chat.
export async function searchProject(env, user, conv, a, q) {
  const pat = String(a.search || a.query || "");
  if (!pat) throw new Error("search text is required");
  let re = null;
  if (a.regex || (/\w\|\w/.test(pat) && !/\|\|/.test(pat))) { try { re = new RegExp(pat, a.case_sensitive ? "" : "i"); } catch (e) { throw new Error("Not a valid regular expression: " + String(e.message)); } }
  const needle = a.case_sensitive ? pat : pat.toLowerCase();
  const m = await latest(env, user, conv, q, "id, title, content");
  const only = String(a.in || a.path || "").trim().toLowerCase().replace(/\*/g, "");
  const matches = []; let total = 0, hitFiles = 0, searched = 0;
  for (const r of m.values()) {
    const title = String(r.title || "");
    if (only && title.toLowerCase().indexOf(only) < 0) continue;
    searched++;
    const lines = String(r.content || "").split("\n"); let hit = false;
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i];
      if (!(re ? re.test(L) : (a.case_sensitive ? L : L.toLowerCase()).indexOf(needle) >= 0)) continue;
      total++; hit = true;
      if (matches.length < 80) matches.push({ file: title, line: i + 1, text: L.trim().slice(0, 220) });
    }
    if (hit) hitFiles++;
  }
  return { output: { search: pat, matches: matches, total: total, files_matched: hitFiles, files_searched: searched, note: total > matches.length ? "Showing the first " + matches.length + " of " + total + " matches: narrow the search." : total ? undefined : "No matches in this chat's files." }, ui: null };
}

// A zip archive with stored (uncompressed) entries: enough for source files and readable by every unzip tool.
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export function zipStore(files) {
  const te = new TextEncoder(); const parts = []; const central = []; let off = 0, count = 0;
  const d = new Date(); const dt = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(); const tm = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  for (const name of Object.keys(files)) {
    const nb = te.encode(name), data = te.encode(String(files[name])), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, tm, true); lh.setUint16(12, dt, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, tm, true); ch.setUint16(14, dt, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(38, 0x81A40000, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);
    off += 30 + nb.length + data.length; count++;
  }
  let csize = 0; for (const c of central) csize += c.length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(end.buffer)]); let total = 0; for (const p of all) total += p.length;
  const out = new Uint8Array(total); let at = 0; for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

// project_files: zip download, a file's version history, and restoring an earlier version.
export async function projectFiles(env, user, conv, a, h) {
  const action = String(a.action || "zip").toLowerCase();
  const m = await latest(env, user, conv, h, "id, title, type, version, content, updated");
  if (action === "zip" || action === "download" || action === "export") {
    const files = {};
    for (const r of m.values()) { const p = safePath(r.title); if (p && typeof r.content === "string") files[p] = r.content; }
    const names = Object.keys(files);
    if (!names.length) throw new Error("This chat has no project files to pack (files are artifacts titled with a path, like src/app.py).");
    const bytes = zipStore(files);
    if (bytes.length > 1400000) throw new Error("The project is too large to pack here (" + Math.round(bytes.length / 1024) + " KB; the limit is about 1.4 MB).");
    const name = (String(a.name || "project").replace(/\.zip$/i, "").replace(/[^\w.\-]+/g, "_").slice(0, 60) || "project") + ".zip";
    const f = await h.saveFile(name, b64(bytes));
    return { output: { zip: f.name, files: names.length, size_kb: Math.max(1, Math.round(bytes.length / 1024)), download: f.url, included: names.slice(0, 80), note: "The zip is already offered to the user as a download." }, ui: { files: [f] } };
  }
  const cur = pick(m, a.file || a.path || a.title);
  if (!cur) throw new Error("Say which file: {action: \"" + action + "\", file: \"src/app.py\"}. Files here: " + Array.from(m.keys()).slice(0, 40).join(", "));
  await h.run(env, VERSIONS).catch(() => {});
  if (action === "history" || action === "versions") {
    const vs = await h.all(env, "SELECT version, created, length(content) AS size FROM artifact_versions WHERE artifact_id = ? AND user_id = ? ORDER BY version DESC, id DESC LIMIT 40", cur.id, user.id).catch(() => []);
    return { output: { file: cur.title, current_version: cur.version, earlier_versions: vs.map((x) => ({ version: x.version, saved: new Date(x.created).toISOString(), size: x.size })), note: vs.length ? "Bring one back with {action: \"restore\", file, version}." : "This file has no earlier versions." }, ui: null };
  }
  if (action === "restore" || action === "revert" || action === "undo") {
    const row = a.version != null
      ? await h.one(env, "SELECT version, content FROM artifact_versions WHERE artifact_id = ? AND user_id = ? AND version = ? ORDER BY id DESC LIMIT 1", cur.id, user.id, Number(a.version))
      : await h.one(env, "SELECT version, content FROM artifact_versions WHERE artifact_id = ? AND user_id = ? AND length(content) > 0.15 * (SELECT MAX(length(content)) FROM artifact_versions WHERE artifact_id = ?) ORDER BY version DESC, id DESC LIMIT 1", cur.id, user.id, cur.id);
    if (!row) throw new Error(a.version != null ? "No saved version " + a.version + " of " + cur.title + ". Use {action: \"history\", file} to list them." : cur.title + " has no earlier version to restore.");
    if (String(row.content || "") === String(cur.content || "")) return { output: { file: cur.title, restored: false, note: "Version " + row.version + " is identical to the current file." }, ui: null };
    const r = await h.update({ artifact_id: cur.id, content: String(row.content || "") }), o = (r && r.output) || {};
    if (o.error) return { output: { file: cur.title, restored: false, error: o.error }, ui: null };
    return { output: { file: cur.title, restored: true, restored_from_version: row.version, version: o.version, code_errors: o.code_errors, note: "The file is back to how it was in version " + row.version + " (saved as a new version, so nothing is lost)." }, ui: r.ui || null };
  }
  throw new Error("project_files actions: zip, history, restore.");
}

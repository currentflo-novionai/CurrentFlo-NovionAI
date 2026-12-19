import { runElsewhere, javaFix } from "./codeplus.js";
// Novion Studio: code interpreter, files, PDF export and skills (Claude-style abilities).
// House rule: no template literals.
import { json, err, body, uid, now, clip } from "./util.js";
import { all, one, run } from "./db.js";
import { openBrowser } from "./builtins.js";

// run_code runs Python (Pyodide: numpy, pandas, matplotlib, openpyxl...) or JavaScript inside the headless Chrome
// that browse uses. Charts become images in chat; files the code writes to out/ become downloads.

let studioReady = false;
async function studioTables(env) {
  if (studioReady) return;
  await run(env, "CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, name TEXT, mime TEXT, size INTEGER, data TEXT, created INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS skills (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, description TEXT, body TEXT, uses INTEGER DEFAULT 0, created INTEGER, updated INTEGER)");
  studioReady = true;
}
const MIME = { csv: "text/csv", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", json: "application/json", txt: "text/plain", md: "text/markdown", html: "text/html", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", zip: "application/zip" };
function mimeOf(name) { const e = String(name).split(".").pop().toLowerCase(); return MIME[e] || "application/octet-stream"; }
let kindCol = false;
export async function saveFile(env, user, convId, name, b64, mime, kind) {
  await studioTables(env);
  if (!kindCol) { await run(env, "ALTER TABLE files ADD COLUMN kind TEXT").catch(() => {}); kindCol = true; }
  const size = Math.floor(b64.length * 3 / 4);
  if (size > 1500000) throw new Error(name + " is too big to keep (" + Math.round(size / 1024) + " KB; the limit is 1.5 MB).");
  const id = uid("f");
  const clean = String(name).replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
  // A new version of the same output file in the same chat replaces the old one (uploads are never replaced).
  if (convId && kind !== "upload") await run(env, "DELETE FROM files WHERE user_id = ? AND conv_id = ? AND name = ? AND (kind IS NULL OR kind != 'upload')", user.id, convId, clean).catch(() => {});
  await run(env, "INSERT INTO files (id, user_id, conv_id, name, mime, size, data, created, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", id, user.id, convId || null, clean, mime || mimeOf(clean), size, b64, now(), kind || null);
  return { id: id, name: clean, mime: mime || mimeOf(clean), size: size, url: "/api/files/" + id };
}
async function saveChart(env, user, b64) {
  const id = uid("img");
  await run(env, "INSERT INTO images (id, user_id, mime, data, prompt, created) VALUES (?, ?, 'image/png', ?, 'chart from run_code', ?)", id, user.id, b64, now());
  return "/api/images/" + id;
}

async function openBrowserRetry(env) {
  for (let i = 0; ; i++) {
    try { return await openBrowser(env); }
    catch (e) { const m = String(e && e.message || e); const wait = m.match(/retryAfter=(\d+)/); if (i >= 2 || !/429|rate limit/i.test(m)) throw e; await new Promise((r) => setTimeout(r, Math.min(25, wait ? Number(wait[1]) + 1 : 15) * 1000)); }
  }
}
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
function pyScript(code, data, dataName, mount) {
  return "(async () => {\n" +
    "const out = []; const t0 = Date.now();\n" +
    "const { loadPyodide } = await import(" + JSON.stringify(PYODIDE + "pyodide.mjs") + ");\n" +
    "const py = await loadPyodide({ indexURL: " + JSON.stringify(PYODIDE) + " });\n" +
    "py.setStdout({ batched: (s) => out.push(s) }); py.setStderr({ batched: (s) => out.push(s) });\n" +
    "py.FS.mkdirTree('/home/pyodide/out'); py.runPython('import os, warnings; os.chdir(\"/home/pyodide\"); warnings.filterwarnings(\"ignore\")');\n" +
    "const DATA = " + JSON.stringify(data || "") + "; if (DATA) py.FS.writeFile('/home/pyodide/' + " + JSON.stringify(dataName || "data.csv") + ", DATA);\n" +
    "const MOUNT = " + JSON.stringify(mount || []) + "; for (const m of MOUNT) { try { const s = atob(m.b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); py.FS.writeFile('/home/pyodide/' + m.name, u); } catch (e) {} }\n" +
    "const CODE = " + JSON.stringify(code) + ";\n" +
    "let result = null, error = null;\n" +
    "for (let attempt = 0; attempt < 3; attempt++) {\n" +
    "  try { await py.loadPackagesFromImports(CODE); if (/matplotlib/.test(CODE)) py.runPython(\"import matplotlib\\nmatplotlib.use('AGG')\"); const r = await py.runPythonAsync(CODE); result = r === undefined || r === null ? null : String(r).slice(0, 4000); error = null; break; }\n" +
    "  catch (e) { error = String(e && e.message || e); const m = error.match(/No module named '([\\w\\-]+)'/); if (!m || attempt === 2) break; await py.loadPackage('micropip'); const mp = py.pyimport('micropip'); try { await mp.install(({ docx: 'python-docx', pptx: 'python-pptx', sklearn: 'scikit-learn', PIL: 'pillow', yaml: 'pyyaml', bs4: 'beautifulsoup4', dateutil: 'python-dateutil', fpdf: 'fpdf2' })[m[1]] || m[1]); } catch (e2) { break; } }\n" +
    "}\n" +
    "let figs = []; try { figs = JSON.parse(py.runPython(\"import sys, io, base64, json\\n_f=[]\\nif 'matplotlib.pyplot' in sys.modules:\\n    import matplotlib.pyplot as _p\\n    for _n in _p.get_fignums()[:6]:\\n        _b=io.BytesIO(); _p.figure(_n).savefig(_b, format='png', dpi=110, bbox_inches='tight'); _f.append(base64.b64encode(_b.getvalue()).decode())\\n    _p.close('all')\\njson.dumps(_f)\")); } catch (e) {}\n" +
    "const files = []; try { for (const n of py.FS.readdir('/home/pyodide/out')) { if (n === '.' || n === '..') continue; const b = py.FS.readFile('/home/pyodide/out/' + n); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); files.push({ name: n, b64: btoa(s) }); if (files.length >= 6) break; } } catch (e) {}\n" +
    "let tables = []; if (!error) { try { tables = JSON.parse(py.runPython(" + JSON.stringify(TABLES_PY) + ")); } catch (e) {} }\n" +
    "if (!files.length && !error) { try { const extra = JSON.parse(py.runPython(" + JSON.stringify(SCAN_PY) + ")); for (const f of extra) files.push({ name: f[0], b64: f[1] }); } catch (e) {} }\n" +
    "return JSON.stringify({ stdout: out.join('\\n'), result, error, figs, files, tables, ms: Date.now() - t0 });\n" +
    "})()";
}
const TABLES_PY = [
  "import json as _j, sys as _s",
  "_t = []",
  "if 'pandas' in _s.modules:",
  "    _pd = _s.modules['pandas']",
  "    for _k, _v in list(globals().items()):",
  "        if _k.startswith('_') or len(_t) >= 3: continue",
  "        if isinstance(_v, _pd.DataFrame) and len(_v):",
  "            _t.append({'name': _k, 'rows': len(_v), 'table': _v.head(40).to_string(max_cols=14)[:3500]})",
  "_j.dumps(_t)"
].join("\n");
const SCAN_PY = [
  "import json as _j, base64 as _b, io as _io",
  "def _kind(v):",
  "    h = bytes(v[:4]); head = bytes(v[:3000])",
  "    if h[:2] == b'PK': return 'xlsx' if b'xl/' in head else 'docx' if b'word/' in head else 'pptx' if b'ppt/' in head else 'zip'",
  "    if h == b'%PDF': return 'pdf'",
  "    return None",
  "def _bytes(v):",
  "    if isinstance(v, (bytes, bytearray)): return bytes(v)",
  "    if isinstance(v, _io.BytesIO): return v.getvalue()",
  "    if type(v).__name__ == 'Workbook' and hasattr(v, 'save'):",
  "        _x = _io.BytesIO(); v.save(_x); return _x.getvalue()",
  "    if isinstance(v, str) and len(v) > 300 and (v.startswith('UEsDB') or v.startswith('JVBERi')):",
  "        try: return _b.b64decode(v)",
  "        except Exception: return None",
  "    return None",
  "_found = []; _seen = set()",
  "def _add(name, v):",
  "    d = _bytes(v)",
  "    if not d or len(d) < 200: return",
  "    k = _kind(d)",
  "    if not k or hash(d) in _seen: return",
  "    _seen.add(hash(d)); base = name.rsplit('.', 1)[0] if '.' in name else name",
  "    base = __import__('re').sub(r'_(b64|base64|bytes|buffer|buf|io|data)$', '', base) or 'file'",
  "    _found.append([base + '.' + k, _b.b64encode(d).decode()])",
  "for _k, _v in list(globals().items()):",
  "    if _k.startswith('_') or len(_found) >= 6: continue",
  "    if isinstance(_v, dict):",
  "        for _n, _x in list(_v.items())[:12]:",
  "            if isinstance(_n, str): _add(_n, _x)",
  "    else: _add(_k, _v)",
  "_j.dumps(_found[:6])"
].join("\n");
function jsScript(code, data) {
  return "(async () => {\n" +
    "const out = []; const t0 = Date.now(); const OUT = {}; const DATA = " + JSON.stringify(data || "") + ";\n" +
    "const log = (...a) => out.push(a.map((x) => typeof x === 'string' ? x : (() => { try { return JSON.stringify(x, null, 2); } catch (e) { return String(x); } })()).join(' '));\n" +
    "const console = { log, info: log, warn: log, error: log, table: (t) => log(t) };\n" +
    "let result = null, error = null;\n" +
    "try { const AF = Object.getPrototypeOf(async function () {}).constructor; const f = new AF('DATA', 'OUT', 'console', " + JSON.stringify(code) + "); const r = await f(DATA, OUT, console); result = r === undefined ? null : (typeof r === 'string' ? r : JSON.stringify(r, null, 2)).slice(0, 4000); }\n" +
    "catch (e) { error = String(e && e.stack || e); }\n" +
    "const files = Object.keys(OUT).slice(0, 6).map((n) => { const v = OUT[n]; const s = typeof v === 'string' ? v : JSON.stringify(v, null, 2); return { name: n, b64: btoa(unescape(encodeURIComponent(s))) }; });\n" +
    "return JSON.stringify({ stdout: out.join('\\n'), result, error, figs: [], files, ms: Date.now() - t0 });\n" +
    "})()";
}
// ---- Every other language (C, C++, Rust, Go, Java, C#, TypeScript, Ruby, PHP, Swift, Kotlin, Bash, SQL...)
// compiles and runs on Wandbox (wandbox.org), a free public compile-and-run service. Python and browser
// JavaScript stay in the local sandbox above (it has numpy, pandas, matplotlib and file output).
const LANG_ALIASES = { coffee: "coffeescript", coffeescript: "coffeescript", pony: "pony", cmake: "cmake", "c++": "c++", cpp: "c++", cxx: "c++", cc: "c++", c: "c", rust: "rust", rs: "rust", go: "go", golang: "go", java: "java", "c#": "c#", csharp: "c#", cs: "c#", typescript: "typescript", ts: "typescript", node: "javascript", nodejs: "javascript", ruby: "ruby", rb: "ruby", php: "php", swift: "swift", kotlin: "kotlin", kt: "kotlin", scala: "scala", haskell: "haskell", hs: "haskell", lua: "lua", perl: "perl", pl: "perl", r: "r", bash: "bash script", sh: "bash script", shell: "bash script", "bash script": "bash script", sql: "sql", sqlite: "sql", elixir: "elixir", erlang: "erlang", ocaml: "ocaml", "f#": "f#", fsharp: "f#", d: "d", nim: "nim", zig: "zig", crystal: "crystal", julia: "julia", pascal: "pascal", lisp: "lisp", "common lisp": "lisp", groovy: "groovy", dart: "dart", vim: "vim script", "python-server": "python", cpython: "python" };
let WB_LIST = null, WB_AT = 0;
async function wandboxCompiler(lang, want) {
  if (!WB_LIST || Date.now() - WB_AT > 6 * 3600000) {
    const r = await fetch("https://wandbox.org/api/list.json", { headers: { "user-agent": "Novion/2.0 (+https://app.novionai.currentflo.com)" } });
    if (!r.ok) throw new Error("The compile service (Wandbox) didn't answer (HTTP " + r.status + "). Try again in a minute.");
    WB_LIST = await r.json(); WB_AT = Date.now();
  }
  if (want) { const exact = WB_LIST.find((c) => c.name === want); if (exact) return exact; }
  const cands = WB_LIST.filter((c) => String(c.language || "").toLowerCase() === lang || (lang === "lisp" && /lisp/i.test(c.language)));
  if (!cands.length) return null;
  const score = (c) => (/head|dev|nightly|snapshot/i.test(c.name) ? 0 : 1);
  const ver = (c) => String(c.version || "").split(/[^0-9]+/).filter(Boolean).map(Number);
  cands.sort((x, y) => { const d = score(y) - score(x); if (d) return d; const a = ver(x), b = ver(y); for (let i = 0; i < Math.max(a.length, b.length); i++) { const k = (b[i] || 0) - (a[i] || 0); if (k) return k; } return 0; });
  if (lang === "c++") { const g = cands.find((c) => /^gcc/.test(c.name) && score(c)); if (g) return g; }
  return cands[0];
}
export function runLanguages() { return Object.keys(LANG_ALIASES); }
async function runCompiled(lang, a) {
  const comp = await wandboxCompiler(lang, a.compiler ? String(a.compiler) : "");
  if (!comp) throw new Error("No compiler for " + lang + " is available right now. Supported: " + [...new Set(Object.values(LANG_ALIASES))].join(", ") + ".");
  const body = { compiler: comp.name, code: String(a.code || ""), stdin: a.stdin == null ? "" : String(a.stdin).slice(0, 100000), save: false };
  if (a.options) body["compiler-option-raw"] = String(a.options).split(/\s+/).filter(Boolean).join("\n");
  if (lang === "c++" && !a.options) body["compiler-option-raw"] = "-std=c++2b\n-O2\n-Wall";
  if (Array.isArray(a.extra_files) && a.extra_files.length) body.codes = a.extra_files.slice(0, 20).map((f) => ({ file: String(f.name || "file.txt").slice(0, 80), code: String(f.content || "") }));
  const t0 = Date.now();
  const r = await fetch("https://wandbox.org/api/compile.json", { method: "POST", headers: { "content-type": "application/json", "user-agent": "Novion/2.0 (+https://app.novionai.currentflo.com)" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error("The compile service (Wandbox) returned HTTP " + r.status + ". Try again shortly.");
  const j = await r.json();
  const ok = String(j.status) === "0" && !j.signal;
  return { output: { language: lang, compiler: comp["display-name"] ? comp["display-name"] + " " + (comp.version || "") : comp.name, ok, exit_code: j.status != null ? Number(j.status) : null, signal: j.signal || undefined, stdout: clip(j.program_output || "", 8000), stderr: clip(j.program_error || "", 3000) || undefined, compiler_errors: clip((j.compiler_error || ""), 4000) || undefined, compiler_warnings: j.compiler_output ? clip(j.compiler_output, 2000) : undefined, seconds: Math.round((Date.now() - t0) / 100) / 10,
    note: "Compiled and run on Wandbox: a fresh sandbox with no internet and no files kept between runs." + (ok ? "" : " It failed: read compiler_errors/stderr, fix the code and run it again.") }, ui: null };
}

export async function runCode(env, user, conv, a) {
  const req = String(a.language || "python").trim().toLowerCase();
  if (!/^(py|python|python3|js|javascript)$/.test(req)) {
    const lang = LANG_ALIASES[req];
    if (!String(a.code || "").trim()) throw new Error("code is required");
    // v15: C# runs on current .NET first. Anything Wandbox has no compiler for (Kotlin, Dart, F#, Fortran, COBOL, Ada, Octave, Prolog,
    // assembly...) or can't take right now (rate limit, outage) goes to Compiler Explorer, then Judge0 (codeplus.js).
    const altFirst = /^(c#|csharp|cs|go|golang|rust|rs)$/.test(req); // v16: Go and Rust compile far faster on Compiler Explorer
    let wb16 = null;
    let firstErr = null;
    if (altFirst) { try { const r0 = await runElsewhere(req, a); if (r0) return r0; } catch (e) { firstErr = e; } }
    if (lang) { try { wb16 = await runCompiled(lang, lang === "java" ? Object.assign({}, a, { code: javaFix(a.code) }) : a); if (!/OCI runtime|failed to create new OS thread|Resource temporarily unavailable|cannot allocate memory/i.test(String((wb16.output && ((wb16.output.compiler_errors || "") + (wb16.output.stderr || ""))) || ""))) return wb16; } catch (e) { firstErr = firstErr || e; } }
    if (!altFirst) {
      let alt = null;
      try { alt = await runElsewhere(req, a); if (!alt && lang && lang !== req) alt = await runElsewhere(lang, a); } catch (e) { firstErr = firstErr || e; }
      if (alt) return alt;
    }
    if (wb16) return wb16;
    if (firstErr) throw firstErr;
    throw new Error("run_code can't run " + req + ". Call toolbox code_languages to see every language it runs.");
  }
  const lang = /^(js|javascript)$/i.test(req) ? "javascript" : "python";
  const code = String(a.code || "");
  if (!code.trim()) throw new Error("code is required");
  const data = a.data == null ? "" : String(a.data).slice(0, 400000);
  const mount = [];
  for (const fid of (Array.isArray(a.files) ? a.files : a.files ? [a.files] : []).slice(0, 6)) {
    const r = await one(env, "SELECT name, data FROM files WHERE id = ? AND user_id = ?", String(fid), user.id).catch(() => null);
    if (r) mount.push({ name: r.name, b64: r.data });
  }
  const b = await openBrowserRetry(env).catch((e) => { throw new Error("Couldn't start the code sandbox (" + e.message + "). The free plan allows about 10 minutes of browser time a day."); });
  let res;
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const at = await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const sid = at.sessionId;
    // run from the CDN's origin so Pyodide's files load without cross-origin trouble
    await b.send("Page.navigate", { url: PYODIDE + "pyodide.js" }, sid, 25000);
    await new Promise((r) => setTimeout(r, 900));
    const expr = lang === "python" ? pyScript(code, data, a.data_name, mount) : jsScript(code, data);
    const r = await b.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sid, lang === "python" ? 110000 : 40000);
    if (r && r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || "The code sandbox failed");
    res = JSON.parse(r && r.result ? r.result.value : "{}");
  } finally { await b.close(); }
  const images = [];
  for (const f of (res.figs || []).slice(0, 6)) images.push(await saveChart(env, user, f));
  const files = [];
  for (const f of (res.files || []).slice(0, 6)) { try { if (/\.png$/i.test(f.name) && images.length < 6 && f.b64.length < 1400000) { images.push(await saveChart(env, user, f.b64)); continue; } files.push(await saveFile(env, user, conv && conv.id, f.name, f.b64)); } catch (e) { res.stdout = (res.stdout || "") + "\n[" + e.message + "]"; } }
  return {
    output: { language: lang, ok: !res.error, stdout: clip(res.stdout || "", 8000), result: res.result, error: res.error ? clip(res.error, 3000) : undefined, tables: (res.tables || []).length ? res.tables : undefined, charts_shown: images.length, files: files.map((f) => ({ name: f.name, file_id: f.id, size_kb: Math.round(f.size / 1024), download: f.url })), seconds: Math.round((res.ms || 0) / 100) / 10,
      note: ((res.tables || []).length ? "The tables above are the real computed values: quote numbers only from them or from stdout. " : (!/\d/.test(res.stdout || "") && res.result == null ? "Nothing numeric was printed: do not state any computed figures in your reply (print them and rerun if they are needed). " : "")) + (images.length ? "The charts are already shown to the user. " : (/\bplt\.|matplotlib|chart/i.test(code) && !res.error ? "No chart was captured: draw it with matplotlib and leave the figure open (no plt.close(), not only savefig into a file), then run again. Never say a chart was made unless charts_shown is above 0. " : "")) + (files.length ? "The files are saved and offered as downloads; mention them by name. Done: don't run the code again (the next run is a fresh sandbox and won't see these files on disk). " : (/to_excel|xlsx|ExcelWriter|to_csv|\.save\(/.test(code) && !res.error ? "No file was saved for the user: write it into the out/ folder, e.g. df.to_excel('out/sales.xlsx', index=False). " : "")) + (res.error ? "Fix the error and run again." : "") },
    ui: images.length || files.length ? { images: images, files: files } : null
  };
}

export async function exportPdf(env, user, conv, a) {
  const title = clip(String(a.title || "Document").trim(), 120);
  const md = String(a.markdown || "");
  const html = String(a.html || "");
  if (!md && !html) throw new Error("Give markdown or html for the PDF");
  const css = "@page{size:Letter;margin:18mm 16mm}body{font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1d2433;font-size:11pt;line-height:1.55}h1{font-size:22pt;margin:0 0 4pt;color:#0b1533}h2{font-size:15pt;margin:18pt 0 6pt;color:#0b1533;border-bottom:1px solid #e3e7ef;padding-bottom:3pt}h3{font-size:12.5pt;margin:14pt 0 4pt}table{border-collapse:collapse;width:100%;margin:8pt 0;font-size:10pt}th,td{border:1px solid #dfe3eb;padding:5pt 7pt;text-align:left}th{background:#f3f5f9}code{background:#f3f5f9;padding:1pt 3pt;border-radius:3pt;font-size:9.5pt}pre{background:#f3f5f9;padding:8pt;border-radius:5pt;white-space:pre-wrap}blockquote{border-left:3pt solid #818cf8;margin:8pt 0;padding:2pt 10pt;color:#4b5565}.brand{display:flex;align-items:center;gap:8pt;color:#6b7280;font-size:9pt;margin-bottom:14pt}.brand b{color:#0b1533}a{color:#2f6fe4}";
  const b = await openBrowserRetry(env).catch((e) => { throw new Error("Couldn't start the PDF renderer (" + e.message + ")."); });
  let data;
  try {
    const t = await b.send("Target.createTarget", { url: "about:blank" });
    const at = await b.send("Target.attachToTarget", { targetId: t.targetId, flatten: true });
    const sid = at.sessionId;
    await b.send("Page.navigate", { url: "https://cdn.jsdelivr.net/npm/marked@12.0.2/package.json" }, sid, 20000);
    await new Promise((r) => setTimeout(r, 700));
    const build = "(async () => { let body = " + JSON.stringify(html) + "; if (!body) { const m = await import('https://cdn.jsdelivr.net/npm/marked@12.0.2/lib/marked.esm.js'); body = m.marked.parse(" + JSON.stringify(md) + "); }" +
      " document.open(); document.write('<!doctype html><html><head><meta charset=\"utf-8\"><title>' + " + JSON.stringify(title.replace(/</g, "")) + " + '</title><style>' + " + JSON.stringify(css) + " + '</style></head><body><div class=\"brand\"><b>Novion</b> · ' + new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) + '</div>' + body + '</body></html>'); document.close(); await new Promise((r) => setTimeout(r, 400)); return true; })()";
    const r = await b.send("Runtime.evaluate", { expression: build, awaitPromise: true, returnByValue: true }, sid, 30000);
    if (r && r.exceptionDetails) throw new Error("Couldn't lay out the PDF: " + (r.exceptionDetails.text || ""));
    const pdf = await b.send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true }, sid, 40000);
    data = pdf.data;
  } finally { await b.close(); }
  const f = await saveFile(env, user, conv && conv.id, title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + ".pdf", data, "application/pdf");
  return { output: { pdf: f.name, size_kb: Math.round(f.size / 1024), download: f.url, note: "The PDF is already offered to the user as a download." }, ui: { files: [f] } };
}

// ---- skills: saved playbooks Novion loads before doing a matching task
const BUILTIN_SKILLS = [
  { name: "ebay-listing", description: "Write eBay titles and descriptions for sports cards (and other items) that sell.", body: "1. Title (max 80 chars): Year, Brand/Set, Player, card # if known, parallel/insert, RC, grade + grader (PSA 10, BGS 9.5) or 'Raw', key words buyers search. No filler words.\n2. Check recent sold prices with web_search (eBay sold, 130point, card ladder) and suggest a price with Buy It Now and auction options; show the math for fees with toolbox ebay fees/profit_margin.\n3. Description: condition (corners, centering, surface, edges) honestly, shipping method (penny sleeve + top loader + team bag, bubble mailer, tracked), returns policy.\n4. Item specifics list (Sport, Player, Team, Manufacturer, Set, Year, Card Number, Graded, Grade, Professional Grader, Autographed, Parallel/Variety).\n5. Keep it honest: never claim a grade or condition that isn't confirmed." },
  { name: "card-flip-analysis", description: "Decide whether to buy, sell, hold or grade a sports card, with the numbers.", body: "1. Find recent sold comps for raw and each grade (PSA 9/10, BGS) with web_search; note dates and count.\n2. Grading math: fee + shipping + insurance vs value lift. Use toolbox card_grading_roi and break_even. Assume realistic gem rates (often 20-40% for modern) and show expected value, not best case.\n3. Flip math: buy price, fees (eBay ~13.25% + $0.30), shipping, profit and ROI with toolbox profit_margin/roi.\n4. Give a clear recommendation (buy/pass, sell/hold, grade/don't) with the one main risk.\n5. If useful, chart the comps with a chart block (a fenced code block with the language chart)." },
  { name: "data-analysis", description: "Analyze a spreadsheet or CSV and give charts, findings and a cleaned file.", body: "1. Pass the data to run_code (language python) in data; it lands in data.csv. Use pandas: df = pd.read_csv('data.csv').\n2. First print df.shape, df.head(), dtypes and missing values, then answer the actual question.\n3. Make 1-3 clear matplotlib charts (titles, labeled axes, readable fonts); they show in chat automatically.\n4. Save useful outputs to out/ (out/cleaned.xlsx with df.to_excel, out/summary.csv). They become downloads.\n5. Reply with the 3-5 key findings with numbers, then what to do about them." },
  { name: "business-report-pdf", description: "Turn research or numbers into a polished PDF report to share.", body: "1. Gather the facts first (search, calendar, phone, files). Never invent numbers.\n2. Write in markdown: # Title, a 3-sentence summary, ## sections with short paragraphs and tables, ## Next steps.\n3. Call export_pdf with the title and markdown. It becomes a download.\n4. In chat, give a 2-line summary and mention the PDF by name." },
  { name: "weekly-review", description: "Weekly review of the user's businesses: what happened, money, and the plan for next week.", body: "1. Pull the week: apple_calendar (last 7 days and next 7), phone_context routines, open Tasks and Projects, recent chats' outcomes.\n2. Sections: Wins, Money (sales, costs, anything owed), Problems, Next week's top 3 priorities for each of the user's businesses or projects (from memory and their Projects), Schedule conflicts.\n3. Offer to put the top priorities on the calendar (apple_add_event) or as phone reminders (phone_action)." }
];
async function userSkills(env, userId) { await studioTables(env); return all(env, "SELECT id, name, description, body, uses, updated FROM skills WHERE user_id = ? ORDER BY uses DESC, updated DESC LIMIT 50", userId); }
export async function skillsPromptLine(env, userId) {
  const mine = await userSkills(env, userId).catch(() => []);
  const names = new Set(mine.map((s) => s.name));
  const list = mine.map((s) => "- " + s.name + ": " + s.description).concat(BUILTIN_SKILLS.filter((s) => !names.has(s.name)).map((s) => "- " + s.name + ": " + s.description));
  return "Skills (saved playbooks). When a request matches one, call use_skill with its name first and follow it:\n" + list.slice(0, 30).join("\n") + "\nWhen you work out a reusable multi-step procedure the user will want again, offer to save it with save_skill.";
}
export async function useSkill(env, user, a) {
  const name = String(a.name || "").trim().toLowerCase();
  const mine = await one(env, "SELECT id, name, description, body FROM skills WHERE user_id = ? AND lower(name) = ?", user.id, name);
  if (mine) { await run(env, "UPDATE skills SET uses = uses + 1 WHERE id = ?", mine.id); return { output: { skill: mine.name, instructions: mine.body } }; }
  const b = BUILTIN_SKILLS.find((s) => s.name === name);
  if (b) return { output: { skill: b.name, instructions: b.body } };
  const all2 = (await userSkills(env, user.id)).map((s) => s.name).concat(BUILTIN_SKILLS.map((s) => s.name));
  return { output: { error: "No skill named " + name + ". Skills: " + all2.join(", ") } };
}
export async function saveSkill(env, user, a) {
  await studioTables(env);
  const name = String(a.name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
  const description = clip(String(a.description || "").trim(), 200), body = clip(String(a.instructions || a.body || "").trim(), 6000);
  if (!name || !description || !body) throw new Error("name, description and instructions are required");
  const cur = await one(env, "SELECT id FROM skills WHERE user_id = ? AND name = ?", user.id, name);
  if (cur) await run(env, "UPDATE skills SET description = ?, body = ?, updated = ? WHERE id = ?", description, body, now(), cur.id);
  else {
    const n = await one(env, "SELECT COUNT(*) n FROM skills WHERE user_id = ?", user.id);
    if (n && n.n >= 100) throw new Error("You have 100 skills; delete one first.");
    await run(env, "INSERT INTO skills (id, user_id, name, description, body, uses, created, updated) VALUES (?, ?, ?, ?, ?, 0, ?, ?)", uid("sk"), user.id, name, description, body, now(), now());
  }
  return { output: { saved: name, note: "Saved. The user can view and edit it in Settings → Skills." }, ui: { note: "Saved skill: " + name } };
}
export async function studioRoutes(env, req, path, user) {
  await studioTables(env);
  const m = req.method;
  if (path.startsWith("/api/files/") && m === "GET") {
    const f = await one(env, "SELECT name, mime, data FROM files WHERE id = ? AND user_id = ?", path.slice(11), user.id);
    if (!f) return err("Not found", 404);
    const bin = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
    const inline = /^(image\/|application\/pdf)/.test(f.mime) && new URL(req.url).searchParams.get("view") === "1";
    return new Response(bin, { headers: { "content-type": f.mime, "content-disposition": (inline ? "inline" : "attachment") + "; filename=\"" + f.name.replace(/"/g, "") + "\"", "cache-control": "private, max-age=86400" } });
  }
  if (path === "/api/files" && m === "GET") return json({ files: await all(env, "SELECT id, name, mime, size, conv_id, created FROM files WHERE user_id = ? ORDER BY created DESC LIMIT 100", user.id) });
  if (path === "/api/skills" && m === "GET") {
    const mine = await userSkills(env, user.id);
    const names = new Set(mine.map((s) => s.name));
    return json({ mine: mine, builtin: BUILTIN_SKILLS.filter((s) => !names.has(s.name)) });
  }
  if (path === "/api/skills/save" && m === "POST") { const b = await body(req); try { await saveSkill(env, user, b); } catch (e) { return err(e.message, 400); } return json({ ok: true }); }
  if (path === "/api/skills/delete" && m === "POST") { const b = await body(req); await run(env, "DELETE FROM skills WHERE id = ? AND user_id = ?", String(b.id || ""), user.id); return json({ ok: true }); }
  return err("Not found", 404);
}

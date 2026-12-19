// Novion CodePlus (Dec 2026): more languages for run_code, compile checks for every language, a test runner
// and 30 more developer tools. Plugs into the toolbox (toolbox {tool, args}). All free, no API keys.
// House rule: no template literals.
import { clip } from "./util.js";

const UA = { "user-agent": "Novion/2.0 (+https://novion.currentflo.com)", accept: "application/json, text/plain, */*" };
const BT = String.fromCharCode(96);
const FENCE = BT + BT + BT;
const enc = encodeURIComponent;
const S = (x) => (x == null ? "" : typeof x === "string" ? x : JSON.stringify(x));
const num = (x, d) => { const n = Number(x); return Number.isFinite(n) ? n : d; };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const ANSI = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*[A-Za-z]", "g");

async function req(url, init, ms) {
  const o = Object.assign({}, init || {});
  o.headers = Object.assign({}, UA, o.headers || {});
  o.signal = AbortSignal.timeout(ms || 20000);
  return fetch(url, o);
}
async function jget(url, headers, ms) {
  const r = await req(url, { headers: headers }, ms);
  if (r.status === 404) throw new Error("Not found on " + new URL(url).hostname);
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return r.json();
}
async function tget(url, headers, ms) {
  const r = await req(url, { headers: headers }, ms);
  if (r.status === 404) throw new Error("Not found on " + new URL(url).hostname);
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return r.text();
}
async function jpost(url, body, ms, headers) {
  const r = await req(url, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers || {}), body: JSON.stringify(body) }, ms);
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return r.json();
}
const verOf = (s) => String(s || "").split(/[^0-9]+/).filter(Boolean).slice(0, 3).map(Number);
const verCmp = (p, q) => { for (let i = 0; i < 3; i++) { const d = (q[i] || 0) - (p[i] || 0); if (d) return d; } return 0; };

// ------------------------------------------------------------------------------------------
// Runner 1: Wandbox
// ------------------------------------------------------------------------------------------
let WB = null, WB_AT = 0;
async function wbList() {
  if (!WB || Date.now() - WB_AT > 6 * 3600000) { WB = await jget("https://wandbox.org/api/list.json"); WB_AT = Date.now(); }
  return WB;
}
async function wbPick(lang) {
  const list = await wbList();
  let c = list.filter((x) => String(x.language || "").toLowerCase() === lang && !/head|dev|nightly|snapshot/i.test(x.name));
  if (lang === "python") c = c.filter((x) => /^cpython-3/.test(x.name));
  if (lang === "javascript") c = c.filter((x) => /^nodejs/.test(x.name));
  if (!c.length) return null;
  c.sort((x, y) => verCmp(verOf(x.version || x.name), verOf(y.version || y.name)));
  if (lang === "c" || lang === "c++") { const g = c.find((x) => /^gcc-\d/.test(x.name)); if (g) return g; }
  if (lang === "lisp") { const g = c.find((x) => /^sbcl/.test(x.name)); if (g) return g; }
  return c[0];
}
async function wbRun(lang, code, o) {
  o = o || {};
  const comp = await wbPick(lang);
  if (!comp) return null;
  const body = { compiler: comp.name, code: String(code), stdin: String(o.stdin || ""), save: false };
  if (o.options) body["compiler-option-raw"] = o.options;
  if (o.files) body.codes = o.files;
  let j;
  try { j = await jpost("https://wandbox.org/api/compile.json", body, o.ms || 45000); }
  catch (e) { if (!/HTTP 429/.test(String(e && e.message))) throw e; await pause(2500); j = await jpost("https://wandbox.org/api/compile.json", body, o.ms || 45000); }
  return { via: "Wandbox " + (comp["display-name"] || comp.name) + " " + (comp.version || ""), status: String(j.status), signal: j.signal || "", stdout: S(j.program_output), stderr: S(j.program_error), cerr: S(j.compiler_error), cout: S(j.compiler_output) };
}
// javac wants a public type in a file with the same name; the runners use one fixed file name.
export function javaFix(src) { return String(src).replace(/^(\s*)public\s+((?:final\s+|abstract\s+|sealed\s+|strictfp\s+)*(?:class|interface|enum|record)\s)/gm, "$1$2"); }

// Run one self-contained python or javascript script: Wandbox first, Judge0 when Wandbox is busy or down.
export const _dev = { skipWandbox: false };
export async function runScript(lang, script, ms) {
  let r = null, why = "";
  if (!_dev.skipWandbox) { try { r = await wbRun(lang, script, { ms: ms || 30000 }); } catch (e) { why = String((e && e.message) || e); } }
  // v17.2: when the first sandbox is too busy to even start the program, use the second one instead of reporting a failure.
  if (r && !String(r.stdout || "").trim() && /OCI runtime|Resource temporarily unavailable|crun:|cannot allocate memory/i.test(String(r.cerr || "") + String(r.stderr || ""))) { why = "the sandbox was busy"; r = null; }
  if (r) return r;
  try { r = await j0Run(lang, script, { ms: ms || 30000 }); } catch (e) { why = why || String((e && e.message) || e); }
  if (r) { r.fell = why || "the first sandbox did not answer"; return r; }
  throw new Error(why || "no runner is available");
}

// ------------------------------------------------------------------------------------------
// Runner 2: Compiler Explorer (godbolt.org)
// ------------------------------------------------------------------------------------------
const CE_ALIAS = { kotlin: "kotlin", kt: "kotlin", dart: "dart", "f#": "fsharp", fsharp: "fsharp", fortran: "fortran", f90: "fortran", f95: "fortran", ada: "ada", cobol: "cobol", "objective-c": "objc", objc: "objc", "objective-c++": "objc++", "objc++": "objc++", vb: "vb", "vb.net": "vb", vbnet: "vb", "visual basic": "vb", clojure: "clojure", clj: "clojure", racket: "racket", raku: "raku", perl6: "raku", gleam: "gleam", lean: "lean", lean4: "lean", koka: "koka", vala: "vala", odin: "odin", v: "v", vlang: "v", c3: "c3", hylo: "hylo", mojo: "mojo", carbon: "carbon", algol68: "algol68", algol: "algol68", modula2: "modula2", "modula-2": "modula2", solidity: "solidity", sol: "solidity", cuda: "cuda", ispc: "ispc", sway: "sway", vyper: "vyper", assembly: "assembly", asm: "assembly", nasm: "assembly", llvm: "llvm", "llvm ir": "llvm", cpp2: "cpp2_cppfront", cppfront: "cpp2_cppfront", numba: "numba", nix: "nix", pony: "pony", c: "c", "c++": "c++", cpp: "c++", rust: "rust", rs: "rust", go: "go", golang: "go", java: "java", "c#": "csharp", csharp: "csharp", cs: "csharp", swift: "swift", scala: "scala", haskell: "haskell", hs: "haskell", ocaml: "ocaml", zig: "zig", nim: "nim", d: "d", crystal: "crystal", pascal: "pascal", ruby: "ruby", rb: "ruby", erlang: "erlang", julia: "julia", lua: "lua", perl: "perl", pl: "perl", typescript: "typescript", ts: "typescript" };
let CE_LANGS = null;
const CE_PICK = {};
async function ceLangs() {
  if (!CE_LANGS) CE_LANGS = await jget("https://godbolt.org/api/languages", { accept: "application/json" });
  return CE_LANGS;
}
async function ceId(q) {
  if (CE_ALIAS[q]) return CE_ALIAS[q];
  const langs = await ceLangs();
  const m = langs.find((x) => x.id === q || String(x.name || "").toLowerCase() === q);
  return m ? m.id : null;
}
async function cePick(id) {
  if (CE_PICK[id] && Date.now() - CE_PICK[id].at < 6 * 3600000) return CE_PICK[id];
  const list = await jget("https://godbolt.org/api/compilers/" + enc(id) + "?fields=id,name,semver,supportsExecute", { accept: "application/json" });
  const BAD = /trunk|nightly|head|snapshot|experimental|assertions|beta|\bdev\b|-rc|wasm|risc|\barm|mips|sparc|power|avr|msp430|s390|loong|ppc|aarch|cross|sh-|vax|hexagon|android|mingw|msvc|djgpp|kvx|bpf|xtensa|m68k|c6x|tricore|esp32|nios|6502|z80/i;
  const best = (pool) => {
    if (!pool.length) return null;
    const clean = pool.filter((c) => !BAD.test(c.name + " " + c.id));
    const p = (clean.length ? clean : pool).slice();
    p.sort((x, y) => verCmp(verOf(x.semver || x.name), verOf(y.semver || y.name)));
    const pref = (id === "c++" || id === "c") ? p.find((c) => /^x86-64 gcc \d/.test(c.name)) : id === "rust" ? p.find((c) => /^rustc \d/.test(c.name)) : id === "go" ? p.find((c) => /^x86-64 gc \d/.test(c.name)) : null;
    return pref || p[0];
  };
  const r = { at: Date.now(), exec: best(list.filter((c) => c.supportsExecute)), any: best(list) };
  CE_PICK[id] = r;
  return r;
}
async function ceRun(id, code, o) {
  o = o || {};
  const pick = await cePick(id);
  const execute = o.execute !== false;
  const comp = execute ? pick.exec : (pick.exec || pick.any);
  if (!comp) return null;
  const body = { source: String(code), options: { userArguments: String(o.options || ""), executeParameters: { args: o.args || [], stdin: String(o.stdin || "") }, compilerOptions: { executorRequest: execute }, filters: { execute: false, binary: false, labels: true, directives: true, commentOnly: true, demangle: true, intel: true, libraryCode: false } }, lang: id, allowStoreCodeDebug: false };
  if (o.files && o.files.length) body.files = o.files;
  const j = await jpost("https://godbolt.org/api/compiler/" + enc(comp.id) + "/compile", body, o.ms || 45000, { accept: "application/json" });
  const lines = (x) => (Array.isArray(x) ? x.map((l) => l.text).join("\n").replace(ANSI, "") : "");
  if (execute) {
    const br = j.buildResult || {};
    const built = !br.code;
    return { via: "Compiler Explorer " + comp.name, built: built, ran: built && j.didExecute !== false, status: String(j.code), stdout: lines(j.stdout), stderr: lines(j.stderr), cerr: [lines(br.stderr), lines(br.stdout)].filter(Boolean).join("\n") };
  }
  return { via: "Compiler Explorer " + comp.name, built: j.code === 0, ran: false, status: String(j.code), stdout: "", stderr: "", cerr: [lines(j.stderr), lines(j.stdout)].filter(Boolean).join("\n") };
}

// ------------------------------------------------------------------------------------------
// Runner 3: Judge0 CE (ce.judge0.com)
// (v18) multi-file builds on Compiler Explorer, used for Rust crates: o.files is [{filename, contents}]
export async function ceProject(id, code, o) { return ceRun(id, code, o); }
// ------------------------------------------------------------------------------------------
const J0 = "https://ce.judge0.com";
const J0_RULES = [[/^(assembly|asm|nasm)$/, /^Assembly/], [/^(basic|freebasic|fbc)$/, /^Basic/], [/^(clojure|clj)$/, /^Clojure/], [/^cobol$/, /^COBOL/], [/^(common lisp|lisp|sbcl)$/, /^Common Lisp/], [/^dart$/, /^Dart/], [/^(f#|fsharp)$/, /^F#/], [/^(fortran|f90|f95)$/, /^Fortran/], [/^(kotlin|kt)$/, /^Kotlin/], [/^(objective-c|objc)$/, /^Objective-C/], [/^(octave|matlab)$/, /^Octave/], [/^prolog$/, /^Prolog/], [/^(vb|vb\.net|vbnet|visual basic)$/, /^Visual Basic/], [/^groovy$/, /^Groovy/], [/^(sql|sqlite)$/, /^SQL/], [/^(c#|csharp|cs)$/, /^C#/], [/^(c\+\+|cpp)$/, /^C\+\+ \(GCC/], [/^c$/, /^C \(GCC/], [/^(ts|typescript)$/, /^TypeScript/], [/^(js|javascript|node)$/, /^JavaScript/], [/^(py|python)$/, /^Python \(3/]];
let J0_LANGS = null, J0_AT = 0;
async function j0List() {
  if (!J0_LANGS || Date.now() - J0_AT > 6 * 3600000) { J0_LANGS = await jget(J0 + "/languages"); J0_AT = Date.now(); }
  return J0_LANGS;
}
const b64e = (s) => { const b = new TextEncoder().encode(String(s)); let o = ""; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); };
const b64d = (s) => { if (!s) return ""; try { const bin = atob(String(s).replace(/\s+/g, "")); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); } catch (e) { return String(s); } };
async function j0Pick(q) {
  const langs = await j0List();
  const rule = J0_RULES.find((r) => r[0].test(q));
  let c = rule ? langs.filter((x) => rule[1].test(x.name)) : langs.filter((x) => String(x.name).toLowerCase().indexOf(q + " (") === 0);
  if (!c.length) return null;
  c = c.slice().sort((x, y) => verCmp(verOf((String(x.name).match(/\(([^)]*)\)/) || [])[1]), verOf((String(y.name).match(/\(([^)]*)\)/) || [])[1])) || (y.id - x.id));
  return c[0];
}
async function j0Run(q, code, o) {
  o = o || {};
  const lang = await j0Pick(q);
  if (!lang) return null;
  const j = await jpost(J0 + "/submissions?base64_encoded=true&wait=true", { language_id: lang.id, source_code: b64e(code), stdin: b64e(o.stdin || "") }, o.ms || 45000);
  const st = j.status || {};
  return { via: "Judge0 " + lang.name, built: st.id !== 6, ran: st.id !== 6 && st.id !== 13, ok: st.id === 3, status: String(st.description || ""), stdout: b64d(j.stdout), stderr: [b64d(j.stderr), b64d(j.message)].filter(Boolean).join("\n"), cerr: b64d(j.compile_output) };
}

// Used by run_code when its own runner has no compiler for the language (or is down).
export async function runElsewhere(language, a) {
  a = a || {};
  const q = String(language || "").trim().toLowerCase();
  let code = String(a.code || "");
  if (!q || !code.trim()) return null;
  const stdin = a.stdin == null ? "" : String(a.stdin).slice(0, 100000);
  const t0 = Date.now();
  const errs = [];
  const viaCe = async () => {
    const id = await ceId(q);
    if (!id) return null;
    const r = await ceRun(id, id === "java" ? javaFix(code) : code, { stdin: stdin, options: a.options });
    if (!r || (r.built && !r.ran)) return null;
    r.ok = r.built && r.ran && r.status === "0";
    return r;
  };
  const viaJ0 = () => j0Run(q, code, { stdin: stdin });
  const order = /^(assembly|asm|nasm|basic|freebasic|fbc|octave|matlab|prolog|common lisp|clojure|clj)$/.test(q) ? [viaJ0, viaCe] : [viaCe, viaJ0];
  let res = null;
  for (const f of order) {
    try { res = await f(); } catch (e) { errs.push(String((e && e.message) || e).slice(0, 160)); }
    if (res) break;
  }
  if (!res) { if (errs.length) throw new Error("Couldn't run " + q + " right now (" + errs.join("; ") + ")."); return null; }
  return { output: { language: q, compiler: res.via, ok: !!res.ok, exit_code: /^-?\d+$/.test(res.status) ? Number(res.status) : undefined, status: /^-?\d+$/.test(res.status) ? undefined : res.status, stdout: clip(res.stdout || "", 8000), stderr: clip(res.stderr || "", 3000) || undefined, compiler_errors: res.built ? undefined : (clip(res.cerr || "", 4000) || "compile failed"), seconds: Math.round((Date.now() - t0) / 100) / 10,
    note: "Compiled and run in a fresh sandbox with no internet and no files kept between runs." + (res.ok ? "" : " It failed: read compiler_errors/stderr, fix the code and run it again.") }, ui: null };
}

async function codeLanguages() {
  const out = { sandbox: ["python (numpy, pandas, matplotlib, files)", "javascript"] };
  try { const l = await wbList(); out.compiled = [...new Set(l.map((x) => String(x.language).toLowerCase()))].sort(); } catch (e) { out.compiled_error = String(e.message); }
  try { const l = await j0List(); out.more = [...new Set(l.map((x) => String(x.name).replace(/\s*\(.*$/, "").toLowerCase()))].filter((x) => !/executable|plain text|multi-file/.test(x)).sort(); } catch (e) { out.more_error = String(e.message); }
  out.also = [...new Set(Object.keys(CE_ALIAS).map((k) => CE_ALIAS[k]))].sort();
  out.note = "run_code takes any of these names in language. check_code compiles without running; run_tests runs python or javascript test cases.";
  return out;
}

// ------------------------------------------------------------------------------------------
// Compile / syntax check for any language (no browser minutes used)
// ------------------------------------------------------------------------------------------
const PY_CHECK = ["import ast", "try:", "    ast.parse(src)", "    print('SYNTAX_OK')", "except SyntaxError as e:", "    print('SYNTAX_ERROR line ' + str(e.lineno) + ': ' + str(e.msg) + ((' -> ' + e.text.strip()) if e.text else ''))", ""].join("\n");
const JS_CHECK = ["const fs = require('fs'), vm = require('vm'), cp = require('child_process'), os = require('os'), path = require('path');",
  "const src = SRC0.replace(/^#!.*/, '');",
  "if (!/^\\s*(import|export)\\s/m.test(src)) {",
  "  try { new vm.Script('(async function () {\\n' + src + '\\n})', { filename: 'code.js' }); console.log('SYNTAX_OK'); }",
  "  catch (e) { const m = /code\\.js:(\\d+)/.exec(String(e.stack || '')); console.log('SYNTAX_ERROR ' + (m ? 'line ' + (Number(m[1]) - 1) + ': ' : '') + e.message); }",
  "} else {",
  "  try {",
  "    const f = path.join(os.tmpdir(), 'novion_check_' + process.pid + '.mjs'); fs.writeFileSync(f, src);",
  "    const r = cp.spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });",
  "    if (r.error) console.log('SYNTAX_SKIP ' + r.error.message);",
  "    else if (r.status === 0) console.log('SYNTAX_OK');",
  "    else console.log('SYNTAX_ERROR ' + String(r.stderr || '').split(f).join('code.mjs').split('\\n').filter(Boolean).slice(0, 5).join(' | '));",
  "  } catch (e) { console.log('SYNTAX_SKIP ' + e.message); }",
  "}", ""].join("\n");
const RB_CHECK = ["src = File.read('novion_src.txt')", "begin", "  RubyVM::InstructionSequence.compile(src)", "  puts 'SYNTAX_OK'", "rescue SyntaxError => e", "  puts 'SYNTAX_ERROR ' + e.message.lines.first(4).map(&:strip).join(' | ')", "end", ""].join("\n");
const PHP_CHECK = ["<?php", "$src = file_get_contents('novion_src.txt');", "try { token_get_all($src, TOKEN_PARSE); echo \"SYNTAX_OK\\n\"; }", "catch (ParseError $e) { echo 'SYNTAX_ERROR line ' . $e->getLine() . ': ' . $e->getMessage() . \"\\n\"; }", ""].join("\n");
const LUA_CHECK = ["local f, err = loadfile('novion_src.txt')", "if f then print('SYNTAX_OK') else print('SYNTAX_ERROR ' .. tostring(err)) end", ""].join("\n");
const SH_CHECK = ["if out=$(bash -n novion_src.txt 2>&1); then echo SYNTAX_OK; else echo \"SYNTAX_ERROR $out\"; fi", ""].join("\n");
const CHECK_LANG = { py: "python", python: "python", python3: "python", js: "javascript", javascript: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript", nodejs: "javascript", ts: "typescript", typescript: "typescript", rb: "ruby", ruby: "ruby", php: "php", lua: "lua", sh: "bash", bash: "bash", shell: "bash", json: "json", c: "c", "c++": "c++", cpp: "c++", cxx: "c++", cc: "c++", rust: "rust", rs: "rust", go: "go", golang: "go", java: "java", swift: "swift", haskell: "haskell", hs: "haskell", d: "d", nim: "nim", zig: "zig", crystal: "crystal", pascal: "pascal", ocaml: "ocaml", scala: "scala", "c#": "csharp", csharp: "csharp", cs: "csharp", kotlin: "kotlin", kt: "kotlin", dart: "dart", "f#": "fsharp", fsharp: "fsharp", fortran: "fortran", ada: "ada", cobol: "cobol", "objective-c": "objc", objc: "objc", vb: "vb" };
const WRAP = { python: PY_CHECK, javascript: JS_CHECK, ruby: RB_CHECK, php: PHP_CHECK, lua: LUA_CHECK, bash: SH_CHECK };
const WB_NAME = { bash: "bash script" };
const DEP_MISS = /No such file or directory|cannot find package|is not in std|no required module provides|unresolved import|can't find crate|use of undeclared crate or module|package [\w.]+ does not exist|No module named|Could not find module|unable to find module|no such module|CS0246|CS0234|Unresolved reference|Target of URI doesn't exist|library not found/i;
const NEEDS = "it needs packages or files the checker doesn't have";

async function checkCore(lang, src) {
  if (lang === "json") { try { JSON.parse(src); return { ok: true, via: "JSON parser" }; } catch (e) { return { ok: false, errors: String(e.message), via: "JSON parser" }; } }
  if (WRAP[lang]) {
    if (lang === "javascript" && /return\s*\(?\s*<[A-Za-z]/.test(src)) return { skipped: "it looks like JSX" };
    const body = lang === "php" && !/<\?(php|=)/i.test(src) ? "<?php\n" + src : src;
    const r = lang === "python" ? await runScript("python", "src = " + JSON.stringify(src) + "\n" + PY_CHECK, 22000) : lang === "javascript" ? await runScript("javascript", "const SRC0 = " + JSON.stringify(src) + ";\n" + JS_CHECK, 22000) : await wbRun(WB_NAME[lang] || lang, WRAP[lang], { files: [{ file: "novion_src.txt", code: body }], ms: 22000 });
    if (!r) return { skipped: "no checker is available" };
    const out = r.stdout + "\n" + r.stderr;
    const at = out.indexOf("SYNTAX_ERROR");
    if (at >= 0) return { ok: false, errors: out.slice(at + 13, at + 700).trim(), via: r.via };
    if (out.indexOf("SYNTAX_OK") >= 0) return { ok: true, via: r.via };
    return { skipped: "the checker gave no verdict (status " + r.status + (r.signal ? " " + r.signal : "") + ((out + r.cerr).trim() ? ": " + (out + r.cerr).trim().slice(0, 160) : "") + ")" };
  }
  if (lang === "typescript") {
    if (/return\s*\(?\s*<[A-Za-z]/.test(src)) return { skipped: "it looks like TSX" };
    const r = await wbRun("typescript", src, { ms: 25000 });
    if (!r) return { skipped: "no checker is available" };
    const errs = (r.cerr + "\n" + r.cout).split("\n").filter((l) => /error TS1\d{3}\b/.test(l));
    if (errs.length) return { ok: false, errors: errs.slice(0, 8).join("\n"), via: r.via };
    return { ok: true, via: r.via, note: "Syntax only: types were not checked against your packages." };
  }
  // Compiled languages: Compiler Explorer first (fast, current compilers), Wandbox as the backup.
  const code2 = lang === "java" ? javaFix(src) : src;
  let why = "";
  if (CE_ALIAS[lang]) {
    let r = null;
    try { r = await ceRun(CE_ALIAS[lang], code2, { execute: false, ms: 14000, options: lang === "c++" ? "-std=c++23" : "" }); } catch (e) { why = String((e && e.message) || e).slice(0, 120); }
    if (r) {
      if (r.built) return { ok: true, via: r.via };
      if (DEP_MISS.test(r.cerr)) return { skipped: NEEDS };
      return { ok: false, errors: r.cerr.trim().slice(0, 1500) || "compile failed", via: r.via };
    }
  }
  let w = null;
  try { w = await wbRun(lang, code2, { options: lang === "c++" ? "-std=c++2b\n-fsyntax-only" : lang === "c" ? "-fsyntax-only" : "", ms: 12000 }); } catch (e) { why = why || String((e && e.message) || e).slice(0, 120); }
  if (!w) return { skipped: why || "no compiler is available" };
  const txt = w.cerr;
  const bad = /\berror\b|\bfatal\b/i.test(txt) || (lang === "go" && /\.go:\d+:\d+:/.test(txt));
  if (!bad) return { ok: true, via: w.via };
  if (DEP_MISS.test(txt)) return { skipped: NEEDS };
  return { ok: false, errors: txt.trim().slice(0, 1500), via: w.via };
}
const SECRETISH = /(sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AIza[0-9A-Za-z_-]{30,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.|(api[_-]?key|secret|token|passwd|password)["']?\s*[:=]\s*["'][A-Za-z0-9_\-\/+=.]{20,}["'])/i;
// { ok: true, via } | { ok: false, errors, via } | { skipped: reason }
export async function checkAnyCode(language, code) {
  const lang = CHECK_LANG[String(language || "").trim().toLowerCase()];
  const src = String(code || "");
  if (!lang) return { skipped: "there is no checker for " + (language || "this language") };
  if (!src.trim()) return { skipped: "the code is empty" };
  if (src.length > 150000) return { skipped: "it is too large to check" };
  if (SECRETISH.test(src)) return { skipped: "it seems to contain a secret key, so it was not sent to a compile service" };
  // v16.2: a busy compile service gets one more try before the check is reported as skipped.
  const once16 = (ms) => Promise.race([checkCore(lang, src).catch((e) => ({ skipped: String((e && e.message) || e).slice(0, 160) })), pause(ms).then(() => ({ skipped: "the check timed out" }))]);
  const busy16 = (r) => !!(r && r.skipped && /HTTP [45]\d\d|timed out|timeout|aborted|no runner|didn't answer/i.test(r.skipped));
  let r16 = await once16(27000);
  if (busy16(r16)) { await pause(1500 + Math.floor(Math.random() * 1500)); r16 = await once16(18000); if (busy16(r16)) r16.transient = true; }
  return r16;
}
async function checkCodeTool(a) {
  const code = S(a.code || a.source || a.text);
  if (!code.trim()) throw new Error("code is required");
  const r = await checkAnyCode(a.language || a.lang, code);
  if (r.skipped) return { checked: false, reason: "Not checked: " + r.skipped + ".", languages: [...new Set(Object.keys(CHECK_LANG).map((k) => CHECK_LANG[k]))].join(", ") };
  if (r.ok) return { checked: true, ok: true, checker: r.via.trim(), note: r.note || "It compiles / parses. This does not prove the logic: run it with run_code or run_tests." };
  return { checked: true, ok: false, checker: r.via.trim(), errors: r.errors, note: "Fix these errors and check again." };
}

// ------------------------------------------------------------------------------------------
// run_tests: python or javascript test cases, run on a real interpreter
// ------------------------------------------------------------------------------------------
const PY_TESTS = ["g = {'__name__': 'novion_tests'}", "out = {'results': []}",
  "def same(got, exp):", "    try:", "        if got == exp:", "            return True", "        if isinstance(got, tuple) and isinstance(exp, list) and list(got) == exp:", "            return True", "        if isinstance(got, float) and isinstance(exp, (int, float)) and abs(got - exp) < 1e-9:", "            return True", "    except BaseException:", "        pass", "    return False",
  "try:", "    exec(compile(src, 'solution.py', 'exec'), g)", "except BaseException as e:", "    out['load_error'] = traceback.format_exc()[-1500:]", "    tests = []",
  "for t in tests:", "    r = {'call': t.get('call')}", "    try:", "        got = eval(t['call'], g)", "        r['got'] = repr(got)[:300]",
  "        if t.get('raises'):", "            r['pass'] = False", "            r['error'] = 'expected ' + str(t['raises']) + ' but nothing was raised'",
  "        elif 'expect' in t:", "            exp = t['expect']", "            expv = exp", "            if isinstance(exp, str):", "                try:", "                    expv = eval(exp, g)", "                except BaseException:", "                    expv = exp",
  "            r['pass'] = same(got, expv) or same(got, exp)", "            if not r['pass']:", "                r['expected'] = repr(expv)[:300]",
  "        else:", "            r['pass'] = True",
  "    except BaseException as e:", "        name = type(e).__name__", "        r['pass'] = bool(t.get('raises')) and name == str(t.get('raises'))", "        if not r['pass']:", "            r['error'] = name + ': ' + str(e)[:300]",
  "    out['results'].append(r)", "print('NOVION_TESTS ' + json.dumps(out))", ""].join("\n");
const JS_TESTS = ["const fs = require('fs'), vm = require('vm'), util = require('util');",
  "let src = SRC0.replace(/^#!.*/, '');",
  "src = src.replace(/^export\\s+default\\s+/gm, '').replace(/^export\\s+(?=(async\\s+)?(function|class|const|let|var)\\b)/gm, '');",
  "const tests = TESTS0;",
  "const sandbox = { console: console, require: require, setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval, Buffer: Buffer, URL: URL, TextEncoder: TextEncoder, TextDecoder: TextDecoder, module: { exports: {} }, process: { env: {}, argv: [], platform: process.platform } };",
  "sandbox.exports = sandbox.module.exports;",
  "const ctx = vm.createContext(sandbox);",
  "const show = (v) => { try { return util.inspect(v, { depth: 4, breakLength: 200 }).slice(0, 300); } catch (e) { return String(v); } };",
  "(async () => {",
  "  const out = { results: [] }; let ok = true;",
  "  try { vm.runInContext(src, ctx, { filename: 'solution.js', timeout: 8000 }); } catch (e) { ok = false; out.load_error = String((e && e.stack) || e).slice(0, 1500); }",
  "  for (const t of (ok ? tests : [])) {",
  "    const r = { call: t.call };",
  "    try {",
  "      let got = vm.runInContext(t.call, ctx, { timeout: 8000 });",
  "      if (got && typeof got.then === 'function') got = await got;",
  "      r.got = show(got);",
  "      if (t.raises) { r.pass = false; r.error = 'expected ' + t.raises + ' but nothing was thrown'; }",
  "      else if ('expect' in t) {",
  "        let expv, lit;",
  "        try { lit = vm.runInContext('(' + JSON.stringify(t.expect) + ')', ctx, { timeout: 2000 }); } catch (e) { lit = t.expect; }",
  "        expv = lit;",
  "        if (typeof t.expect === 'string') { try { expv = vm.runInContext('(' + t.expect + ')', ctx, { timeout: 2000 }); } catch (e) { expv = lit; } }",
  "        r.pass = util.isDeepStrictEqual(got, expv) || util.isDeepStrictEqual(got, lit) || (typeof got === 'number' && typeof expv === 'number' && Math.abs(got - expv) < 1e-9);",
  "        if (!r.pass) r.expected = show(expv);",
  "      } else r.pass = true;",
  "    } catch (e) {",
  "      const name = (e && e.name) || 'Error';",
  "      r.pass = !!t.raises && (name === t.raises || t.raises === 'Error');",
  "      if (!r.pass) r.error = name + ': ' + String((e && e.message) || e).slice(0, 300);",
  "    }",
  "    out.results.push(r);",
  "  }",
  "  console.log('NOVION_TESTS ' + JSON.stringify(out));",
  "})();", ""].join("\n");
const TESTS_HELP = "tests must be a list like [{\"call\": \"add(2, 3)\", \"expect\": 5}, {\"call\": \"parse('')\", \"raises\": \"ValueError\"}]";
async function runTests(a) {
  const L = String(a.language || a.lang || "python").trim().toLowerCase();
  const lang = /^(py|python|python3)$/.test(L) ? "python" : /^(js|javascript|node|nodejs|mjs)$/.test(L) ? "javascript" : "";
  if (!lang) throw new Error("run_tests runs python and javascript. For other languages put assertions in the program and use run_code.");
  const code = S(a.code || a.source);
  if (!code.trim()) throw new Error("code is required");
  let tests = a.tests || a.cases;
  if (typeof tests === "string") { try { tests = JSON.parse(tests); } catch (e) { throw new Error(TESTS_HELP); } }
  if (!Array.isArray(tests) || !tests.length) throw new Error(TESTS_HELP);
  tests = tests.slice(0, 40).map((t) => (typeof t === "string" ? { call: t } : t)).filter((t) => t && t.call);
  if (!tests.length) throw new Error(TESTS_HELP);
  const script = lang === "python" ? "import json, traceback\nsrc = " + JSON.stringify(code) + "\ntests = json.loads(" + JSON.stringify(JSON.stringify(tests)) + ")\n" + PY_TESTS : "const SRC0 = " + JSON.stringify(code) + ";\nconst TESTS0 = " + JSON.stringify(tests) + ";\n" + JS_TESTS;
  const r = await runScript(lang, script, 45000);
  if (!r) throw new Error("The test runner isn't available right now.");
  const at = r.stdout.lastIndexOf("NOVION_TESTS ");
  if (at < 0) return { ok: false, error: clip((r.stderr || r.stdout || "The run produced no result (it may have timed out or exited early).").trim(), 1500), printed: clip(r.stdout, 800) || undefined };
  const out = JSON.parse(r.stdout.slice(at + 13).split("\n")[0]);
  const res = out.results || [];
  const passed = res.filter((x) => x.pass).length;
  return { language: lang, runner: r.via.trim(), ok: !out.load_error && passed === res.length, passed: passed, failed: res.length - passed, total: res.length, load_error: out.load_error, results: res, printed: clip(r.stdout.slice(0, at).trim(), 800) || undefined,
    note: out.load_error ? "The code did not load: fix load_error first." : passed === res.length ? "All tests passed on a real interpreter (standard library only, no internet)." : "Some tests failed: read got vs expected, fix the cause and run again." };
}

// ------------------------------------------------------------------------------------------
// Docs and package lookups
// ------------------------------------------------------------------------------------------
let DD = null, DD_AT = 0;
const DD_IDX = {};
async function ddDocs() {
  if (!DD || Date.now() - DD_AT > 12 * 3600000) { DD = await jget("https://devdocs.io/docs.json", null, 25000); DD_AT = Date.now(); }
  return DD;
}
async function ddResolve(q) {
  q = String(q || "").trim().toLowerCase().replace(/\s+/g, "_");
  if (!q) return null;
  const docs = await ddDocs();
  const names = { js: "javascript", ts: "typescript", py: "python", golang: "go", node: "node", nodejs: "node", "c++": "cpp", "c#": "csharp", tailwind: "tailwindcss", postgres: "postgresql", k8s: "kubernetes", rb: "ruby", rs: "rust", sh: "bash" };
  q = names[q] || q;
  const base = (d) => String(d.slug).split("~")[0];
  const pool = docs.filter((d) => d.slug === q);
  if (pool.length) return pool[0];
  const fam = docs.filter((d) => base(d) === q || String(d.name || "").toLowerCase().replace(/\s+/g, "_") === q);
  if (fam.length) { fam.sort((x, y) => verCmp(verOf(x.version || x.release), verOf(y.version || y.release))); return fam[0]; }
  const loose = docs.filter((d) => base(d).indexOf(q) >= 0 || String(d.name || "").toLowerCase().indexOf(q.replace(/_/g, " ")) >= 0);
  if (loose.length) { loose.sort((x, y) => base(x).length - base(y).length || verCmp(verOf(x.version || x.release), verOf(y.version || y.release))); return loose[0]; }
  return null;
}
async function ddIndex(slug) {
  if (DD_IDX[slug]) return DD_IDX[slug];
  const j = await jget("https://documents.devdocs.io/" + slug + "/index.json", null, 25000);
  const keys = Object.keys(DD_IDX);
  if (keys.length >= 3) delete DD_IDX[keys[0]];
  DD_IDX[slug] = j.entries || [];
  return DD_IDX[slug];
}
async function devdocsSearch(a) {
  const want = a.doc || a.docs || a.language || a.framework || a.library;
  const query = String(a.query || a.q || a.name || "").trim();
  if (!want) {
    if (!query) throw new Error("Give doc (e.g. python, react, go, rust, postgresql) and query");
    const docs = await ddDocs(); const ql = query.toLowerCase();
    const hit = [...new Set(docs.filter((d) => String(d.name).toLowerCase().indexOf(ql) >= 0 || String(d.slug).indexOf(ql) >= 0).map((d) => String(d.slug).split("~")[0]))].slice(0, 30);
    return { docs: hit, note: hit.length ? "Call devdocs_search again with doc set to one of these and your query." : "No documentation set matches that name." };
  }
  const doc = await ddResolve(want);
  if (!doc) throw new Error("No documentation set named '" + want + "'. Try devdocs_search {query: '" + want + "'} to list matching sets.");
  const idx = await ddIndex(doc.slug);
  if (!query) return { doc: doc.slug, name: doc.name, version: doc.version || doc.release || undefined, entries: idx.length, sample: idx.slice(0, 15).map((e) => e.name), note: "Add query to search this documentation." };
  const terms = query.toLowerCase().split(/[\s]+/).filter(Boolean);
  const ql = query.toLowerCase();
  const scored = [];
  for (const e of idx) {
    const n = String(e.name).toLowerCase();
    let s = 0;
    if (n === ql) s = 100; else if (n.indexOf(ql) === 0) s = 80; else if (n.indexOf(ql) >= 0) s = 60; else if (terms.every((t) => n.indexOf(t) >= 0)) s = 40;
    if (s) scored.push({ s: s - Math.min(n.length, 60) / 10, e: e });
  }
  scored.sort((x, y) => y.s - x.s);
  return { doc: doc.slug, name: doc.name, version: doc.version || doc.release || undefined, matches: scored.slice(0, 12).map((x) => ({ name: x.e.name, path: x.e.path, type: x.e.type })), note: scored.length ? "Read one with devdocs_read {doc: '" + doc.slug + "', path}." : "No entry matched. Try a shorter query (one function, class or keyword name)." };
}
async function devdocsRead(a) {
  const want = a.doc || a.docs || a.language || a.framework || a.library;
  const path = String(a.path || "").trim();
  if (!want || !path) throw new Error("Give doc and path (take path from devdocs_search)");
  const doc = await ddResolve(want);
  if (!doc) throw new Error("No documentation set named '" + want + "'.");
  const parts = path.split("#");
  let html = await tget("https://documents.devdocs.io/" + doc.slug + "/" + parts[0].split("/").map(enc).join("/") + ".html", null, 25000);
  if (parts[1]) {
    const at = html.search(new RegExp("id=[\"']" + parts[1].replace(/[.*+?^$()|[\]\\{}]/g, "\\$&") + "[\"']"));
    if (at > 0) { const start = html.lastIndexOf("<", at); html = html.slice(start < 0 ? at : start, (start < 0 ? at : start) + 60000); }
  }
  return { doc: doc.slug, path: path, source: "https://devdocs.io/" + doc.slug + "/" + path, text: clip(htmlToMd(html), Math.min(num(a.max_chars, 9000), 20000)) };
}
async function tldr(a) {
  const cmd = String(a.command || a.cmd || a.name || "").trim().toLowerCase().replace(/\s+/g, "-");
  if (!cmd || !/^[a-z0-9][a-z0-9._+-]*$/.test(cmd)) throw new Error("Give command, e.g. tar, git-rebase, docker-compose");
  const plats = [String(a.platform || "").toLowerCase()].filter((p) => /^(common|linux|osx|windows|android|freebsd)$/.test(p)).concat(["common", "linux", "osx", "windows"]);
  for (const p of [...new Set(plats)]) {
    const r = await req("https://raw.githubusercontent.com/tldr-pages/tldr/main/pages/" + p + "/" + cmd + ".md");
    if (r.ok) return { command: cmd, platform: p, page: clip(await r.text(), 6000) };
  }
  throw new Error("No tldr page for '" + cmd + "'. Subcommands use a dash, e.g. git-rebase.");
}
async function cheatSheet(a) {
  const topic = String(a.topic || a.query || a.q || "").trim();
  if (!topic) throw new Error("Give topic, e.g. 'python/reverse a list', 'go/read file', 'bash/loop over files', or a command name");
  const path = topic.split("/").map((p) => enc(p.trim()).replace(/%20/g, "+")).join("/");
  const text = await tget("https://cheat.sh/" + path + "?T", { "user-agent": "curl/8.4.0", accept: "text/plain" }, 25000);
  return { topic: topic, text: clip(text, Math.min(num(a.max_chars, 5000), 12000)), source: "https://cheat.sh/" + path };
}
const DEPS_SYS = { npm: "npm", node: "npm", js: "npm", pypi: "pypi", pip: "pypi", python: "pypi", go: "go", golang: "go", maven: "maven", java: "maven", cargo: "cargo", rust: "cargo", crates: "cargo", nuget: "nuget", dotnet: "nuget", "c#": "nuget", rubygems: "rubygems", gem: "rubygems", ruby: "rubygems" };
async function depsInfo(a) {
  const sys = DEPS_SYS[String(a.system || a.ecosystem || a.registry || "npm").toLowerCase()];
  const name = String(a.name || a.package || "").trim();
  if (!sys || !name) throw new Error("Give system (npm, pypi, go, maven, cargo, nuget, rubygems) and name; maven names look like group:artifact");
  const p = await jget("https://api.deps.dev/v3/systems/" + sys + "/packages/" + enc(name));
  const vs = p.versions || [];
  if (!vs.length) throw new Error("No versions found for " + name);
  let v = String(a.version || "").trim();
  const def = vs.find((x) => x.isDefault) || vs[vs.length - 1];
  if (!v) v = def.versionKey.version;
  const d = await jget("https://api.deps.dev/v3/systems/" + sys + "/packages/" + enc(name) + "/versions/" + enc(v));
  const recent = vs.slice().sort((x, y) => String(y.publishedAt || "").localeCompare(String(x.publishedAt || ""))).slice(0, 8).map((x) => x.versionKey.version + (x.publishedAt ? " (" + String(x.publishedAt).slice(0, 10) + ")" : ""));
  return { system: sys, name: name, version: v, latest: def.versionKey.version, published: d.publishedAt ? String(d.publishedAt).slice(0, 10) : undefined, deprecated: d.isDeprecated ? (d.deprecatedReason || true) : undefined, licenses: d.licenses || [], advisories: (d.advisoryKeys || []).map((x) => x.id), advisory_note: (d.advisoryKeys || []).length ? "This version has known security advisories: look each id up at https://github.com/advisories/<id> and upgrade." : "No known advisories for this version.", links: (d.links || []).slice(0, 5).map((l) => l.label + ": " + l.url), versions_total: vs.length, recent_versions: recent };
}
async function rubygemsPackage(a) {
  const n = String(a.name || a.gem || a.package || "").trim(); if (!n) throw new Error("Give name");
  const j = await jget("https://rubygems.org/api/v1/gems/" + enc(n) + ".json");
  return { name: j.name, version: j.version, released: String(j.version_created_at || "").slice(0, 10), downloads: j.downloads, licenses: j.licenses, info: clip(j.info || "", 400), homepage: j.homepage_uri, source: j.source_code_uri, docs: j.documentation_uri, install: "gem install " + j.name, gemfile: "gem \"" + j.name + "\", \"~> " + String(j.version).split(".").slice(0, 2).join(".") + "\"" };
}
async function nugetPackage(a) {
  const n = String(a.name || a.package || a.id || "").trim(); if (!n) throw new Error("Give name");
  const j = await jget("https://azuresearch-usnc.nuget.org/query?q=" + enc("packageid:" + n) + "&take=1&prerelease=false");
  let d = (j.data || [])[0];
  if (!d) { const s = await jget("https://azuresearch-usnc.nuget.org/query?q=" + enc(n) + "&take=5&prerelease=false"); return { found: false, similar: (s.data || []).map((x) => x.id + " " + x.version) }; }
  return { id: d.id, version: d.version, description: clip(d.description || "", 400), authors: d.authors, downloads: d.totalDownloads, verified: d.verified, project: d.projectUrl, license: d.licenseUrl, tags: (d.tags || []).slice(0, 10), vulnerabilities: (d.vulnerabilities || []).length || 0, recent_versions: (d.versions || []).slice(-6).map((x) => x.version), install: "dotnet add package " + d.id + " --version " + d.version };
}
async function packagistPackage(a) {
  const n = String(a.name || a.package || "").trim().toLowerCase(); if (!/^[^/\s]+\/[^/\s]+$/.test(n)) throw new Error("Give name as vendor/package, e.g. laravel/framework");
  const j = await jget("https://repo.packagist.org/p2/" + n + ".json");
  const vs = (j.packages || {})[n] || [];
  const stable = vs.find((x) => !/dev|alpha|beta|rc/i.test(x.version)) || vs[0];
  if (!stable) throw new Error("No versions found for " + n);
  return { name: n, version: stable.version, released: String(stable.time || "").slice(0, 10), description: clip(stable.description || "", 400), license: stable.license, homepage: stable.homepage, requires: stable.require, recent_versions: vs.slice(0, 6).map((x) => x.version), install: "composer require " + n };
}
async function hexPackage(a) {
  const n = String(a.name || a.package || "").trim().toLowerCase(); if (!n) throw new Error("Give name");
  const j = await jget("https://hex.pm/api/packages/" + enc(n));
  const v = j.latest_stable_version || j.latest_version;
  return { name: j.name, version: v, description: clip((j.meta || {}).description || "", 400), licenses: (j.meta || {}).licenses, links: (j.meta || {}).links, downloads: j.downloads, docs: j.docs_html_url, retired: Object.keys(j.retirements || {}).length || undefined, recent_versions: (j.releases || []).slice(0, 6).map((r) => r.version), mix: "{:" + j.name + ", \"~> " + String(v).split(".").slice(0, 2).join(".") + "\"}" };
}
async function pubPackage(a) {
  const n = String(a.name || a.package || "").trim().toLowerCase(); if (!n) throw new Error("Give name");
  const j = await jget("https://pub.dev/api/packages/" + enc(n));
  const p = (j.latest || {}).pubspec || {};
  return { name: j.name, version: (j.latest || {}).version, published: String((j.latest || {}).published || "").slice(0, 10), description: clip(p.description || "", 400), homepage: p.homepage || p.repository, environment: p.environment, dependencies: p.dependencies, recent_versions: (j.versions || []).slice(-6).map((x) => x.version), install: "dart pub add " + j.name + "  (or: flutter pub add " + j.name + ")" };
}
async function brewFormula(a) {
  const n = String(a.name || a.formula || a.package || "").trim().toLowerCase(); if (!n) throw new Error("Give name");
  let j, cask = false;
  try { j = await jget("https://formulae.brew.sh/api/formula/" + enc(n) + ".json"); }
  catch (e) { j = await jget("https://formulae.brew.sh/api/cask/" + enc(n) + ".json"); cask = true; }
  if (cask) return { cask: j.token, name: (j.name || [])[0], version: j.version, desc: j.desc, homepage: j.homepage, install: "brew install --cask " + j.token };
  return { formula: j.name, version: (j.versions || {}).stable, desc: j.desc, license: j.license, homepage: j.homepage, dependencies: j.dependencies, build_dependencies: j.build_dependencies, deprecated: j.deprecated || undefined, install: "brew install " + j.name };
}
async function npmFiles(a) {
  const pkg = String(a.package || a.name || "").trim();
  if (!pkg || !/^(@[a-z0-9._~-]+\/)?[a-z0-9._~-]+$/i.test(pkg)) throw new Error("Give package (e.g. react or @types/node), optional version and path");
  const spec = String(a.version || "").trim();
  const res = await jget("https://data.jsdelivr.com/v1/packages/npm/" + pkg + "/resolved" + (spec ? "?specifier=" + enc(spec) : ""));
  const v = res.version;
  if (!v) throw new Error("No version of " + pkg + " matches " + (spec || "latest"));
  let path = String(a.path || a.file || "").trim();
  if (!path) {
    const j = await jget("https://data.jsdelivr.com/v1/packages/npm/" + pkg + "@" + v + "?structure=flat");
    const files = j.files || [];
    const f = String(a.filter || "").toLowerCase();
    const shown = (f ? files.filter((x) => String(x.name).toLowerCase().indexOf(f) >= 0) : files).slice(0, 150);
    return { package: pkg, version: v, files_total: files.length, entry: j.default, files: shown.map((x) => x.name + " (" + x.size + " B)"), note: "Read one with npm_files {package, version, path}. Type definitions end in .d.ts; package.json lists the entry points." };
  }
  if (path[0] !== "/") path = "/" + path;
  const text = await tget("https://cdn.jsdelivr.net/npm/" + pkg + "@" + v + path.split("/").map(enc).join("/"), null, 25000);
  const from = Math.max(1, Math.floor(num(a.from_line, 1)));
  const lines = text.split("\n");
  const body = from > 1 ? lines.slice(from - 1).join("\n") : text;
  return { package: pkg, version: v, path: path, lines: lines.length, from_line: from, content: clip(body, Math.min(num(a.max_chars, 12000), 30000)) };
}
async function npmDownloads(a) {
  const pkg = String(a.package || a.name || "").trim(); if (!pkg) throw new Error("Give package");
  const period = /^(last-day|last-week|last-month|last-year)$/.test(String(a.period || "")) ? a.period : "last-week";
  const j = await jget("https://api.npmjs.org/downloads/point/" + period + "/" + pkg);
  return { package: j.package, period: period, downloads: j.downloads, from: j.start, to: j.end };
}
async function pypiDownloads(a) {
  const pkg = String(a.package || a.name || "").trim().toLowerCase(); if (!pkg) throw new Error("Give package");
  const j = await jget("https://pypistats.org/api/packages/" + enc(pkg) + "/recent");
  return { package: j.package, last_day: (j.data || {}).last_day, last_week: (j.data || {}).last_week, last_month: (j.data || {}).last_month };
}
async function caniuse(a) {
  const f = String(a.feature || a.name || a.query || "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (!f) throw new Error("Give feature (a caniuse id such as css-grid, flexbox, webp, fetch, es6-module, css-has, css-container-queries, webgpu, view-transitions, dialog)");
  let j;
  try { j = await jget("https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/" + enc(f) + ".json"); }
  catch (e) { throw new Error("No caniuse feature with the id '" + f + "'. Ids are lowercase with dashes, e.g. css-grid, flexbox, webp, fetch, es6-module, css-has, css-container-queries, webgpu, view-transitions, dialog, css-nesting, async-functions."); }
  const since = {};
  const names = { chrome: "Chrome", edge: "Edge", firefox: "Firefox", safari: "Safari", ios_saf: "iOS Safari", and_chr: "Chrome Android", samsung: "Samsung Internet", opera: "Opera" };
  for (const b of Object.keys(names)) {
    const st = (j.stats || {})[b] || {};
    const vs = Object.keys(st).sort((x, y) => parseFloat(x) - parseFloat(y));
    const full = vs.find((v) => /^y/.test(st[v]));
    const part = vs.find((v) => /^a/.test(st[v]));
    since[names[b]] = full ? "since " + full + (part && parseFloat(part) < parseFloat(full) ? " (partial from " + part + ")" : "") : part ? "partial from " + part : "not supported";
  }
  return { feature: f, title: j.title, status: j.status, global_support_percent: j.usage_perc_y, partial_percent: j.usage_perc_a, support: since, notes: clip(j.notes || "", 500) || undefined, spec: j.spec, source: "https://caniuse.com/" + f };
}

// ------------------------------------------------------------------------------------------
// Pure tools (no network)
// ------------------------------------------------------------------------------------------
function yamlFlow(src) {
  let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  function atom(stop) {
    ws();
    if (src[i] === "\"" || src[i] === "'") {
      const q = src[i]; let j = i + 1;
      while (j < src.length) { if (q === "\"" && src[j] === "\\") { j += 2; continue; } if (src[j] === q) { if (q === "'" && src[j + 1] === "'") { j += 2; continue; } break; } j++; }
      const raw = src.slice(i, j + 1); i = j + 1; return yamlScalar(raw);
    }
    let j = i;
    while (j < src.length && src[j] !== "," && src[j] !== "]" && src[j] !== "}" && !(stop === ":" && src[j] === ":")) j++;
    const raw = src.slice(i, j); i = j; return yamlScalar(raw);
  }
  function val() {
    ws();
    if (src[i] === "[") {
      i++; const arr = [];
      for (;;) { ws(); if (i >= src.length) throw new Error("YAML: unclosed [ in " + src.slice(0, 40)); if (src[i] === "]") { i++; return arr; } arr.push(val()); ws(); if (src[i] === ",") i++; else if (src[i] !== "]") throw new Error("YAML: bad list near " + src.slice(i, i + 20)); }
    }
    if (src[i] === "{") {
      i++; const o = {};
      for (;;) { ws(); if (i >= src.length) throw new Error("YAML: unclosed { in " + src.slice(0, 40)); if (src[i] === "}") { i++; return o; } const k = String(atom(":")); ws(); if (src[i] === ":") { i++; o[k] = val(); } else o[k] = null; ws(); if (src[i] === ",") i++; else if (src[i] !== "}") throw new Error("YAML: bad mapping near " + src.slice(i, i + 20)); }
    }
    return atom("");
  }
  return val();
}
function yamlScalar(s) {
  s = String(s).trim();
  if (s === "" || s === "~" || /^(null|Null|NULL)$/.test(s)) return null;
  if (/^(true|True|TRUE)$/.test(s)) return true;
  if (/^(false|False|FALSE)$/.test(s)) return false;
  if (/^[-+]?(0|[1-9][\d_]*)$/.test(s)) return Number(s.replace(/_/g, ""));
  if (/^[-+]?(\d[\d_]*)?\.\d+([eE][-+]?\d+)?$/.test(s) || /^[-+]?\d+(\.\d*)?[eE][-+]?\d+$/.test(s)) return Number(s.replace(/_/g, ""));
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s, 16);
  if (s[0] === "\"") { try { return JSON.parse(s); } catch (e) { return s.replace(/^"|"$/g, ""); } }
  if (s[0] === "'") return s.replace(/^'|'$/g, "").replace(/''/g, "'");
  if (s[0] === "[" || s[0] === "{") return yamlFlow(s);
  return s;
}
function yamlDoc(text) {
  const L = text.split("\n");
  let p = 0;
  const indentOf = (s) => s.length - s.replace(/^ +/, "").length;
  const blank = (s) => /^\s*(#.*)?$/.test(s);
  const stripC = (s) => {
    let q = null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === "\\" && q === "\"") i++; else if (c === q) q = null; }
      else if ((c === "\"" || c === "'") && (i === 0 || /[\s:\[{,]/.test(s[i - 1]))) q = c;
      else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
    }
    return s;
  };
  const skip = () => { while (p < L.length && blank(L[p])) p++; };
  const isDash = (t) => t === "-" || t.indexOf("- ") === 0;
  const balanced = (s) => { let d = 0, q = null; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === "\\" && q === "\"") i++; else if (c === q) q = null; } else if (c === "\"" || c === "'") q = c; else if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") d--; } return d <= 0; };
  function splitKey(t) {
    if (t[0] === "[" || t[0] === "{") return null;
    if (t[0] === "\"" || t[0] === "'") {
      const q = t[0]; let j = 1;
      while (j < t.length && t[j] !== q) { if (q === "\"" && t[j] === "\\") j++; j++; }
      const rest = t.slice(j + 1); const m = /^\s*:(\s+|$)/.exec(rest);
      if (!m) return null;
      return [String(yamlScalar(t.slice(0, j + 1))), rest.slice(m[0].length)];
    }
    const m = /:(\s+|$)/.exec(t);
    if (!m) return null;
    return [t.slice(0, m.index).trim(), t.slice(m.index + m[0].length)];
  }
  function scalarBlock(h, ind) {
    const fold = h[0] === ">"; const chomp = h.indexOf("-") > 0 ? "-" : h.indexOf("+") > 0 ? "+" : "";
    const lines = []; let bi = -1;
    while (p < L.length) {
      const raw = L[p];
      if (raw.trim() === "") { lines.push(""); p++; continue; }
      const i2 = indentOf(raw);
      if (i2 <= ind) break;
      if (bi < 0) bi = i2;
      if (i2 < bi) break;
      lines.push(raw.slice(bi)); p++;
    }
    let tail = 0;
    while (lines.length && lines[lines.length - 1] === "") { lines.pop(); tail++; }
    let s = lines.join("\n");
    if (fold) s = s.replace(/([^\n])\n(?=[^\n])/g, "$1 ");
    if (chomp === "+") s += "\n".repeat(tail + 1); else if (chomp !== "-") s += "\n";
    return s;
  }
  function value(rest, ind) {
    rest = rest.replace(/^(![^\s]*|&[^\s]+)\s*/, "");
    if (rest === "") {
      skip();
      if (p < L.length) { const ni = indentOf(L[p]); const nt = stripC(L[p]).trim(); if (ni > ind) return block(ni); if (ni === ind && isDash(nt)) return seq(ind); }
      return null;
    }
    if (/^[|>][+-]?\d*$/.test(rest)) return scalarBlock(rest, ind);
    if (rest[0] === "[" || rest[0] === "{") { let s = rest; while (!balanced(s) && p < L.length) { s += " " + stripC(L[p]).trim(); p++; } return yamlFlow(s); }
    if (rest[0] === "\"" || rest[0] === "'") {
      const q = rest[0]; let s = rest;
      const closed = (x) => { let j = 1; while (j < x.length) { if (q === "\"" && x[j] === "\\") { j += 2; continue; } if (x[j] === q) { if (q === "'" && x[j + 1] === "'") { j += 2; continue; } return true; } j++; } return false; };
      while (!closed(s) && p < L.length) { s += " " + L[p].trim(); p++; }
      return yamlScalar(s);
    }
    let s = rest;
    for (;;) {
      let q = p;
      while (q < L.length && blank(L[q])) q++;
      if (q < L.length && indentOf(L[q]) > ind) { const nt = stripC(L[q]).trim(); if (splitKey(nt) || isDash(nt)) break; s += " " + nt; p = q + 1; } else break;
    }
    return yamlScalar(s);
  }
  function map(ind) {
    const o = {};
    for (;;) {
      skip();
      if (p >= L.length || indentOf(L[p]) !== ind) break;
      const t = stripC(L[p]).trim();
      if (isDash(t)) break;
      const kv = splitKey(t);
      if (!kv) break;
      p++;
      o[kv[0]] = value(kv[1].trim(), ind);
    }
    return o;
  }
  function seq(ind) {
    const arr = [];
    for (;;) {
      skip();
      if (p >= L.length || indentOf(L[p]) !== ind) break;
      const raw = stripC(L[p]);
      const t = raw.trim();
      if (!isDash(t)) break;
      const rest = t === "-" ? "" : t.slice(2).trim();
      if (rest === "") { p++; skip(); if (p < L.length && indentOf(L[p]) > ind) arr.push(block(indentOf(L[p]))); else arr.push(null); continue; }
      const col = ind + 1 + (raw.slice(ind + 1).length - raw.slice(ind + 1).replace(/^ +/, "").length);
      if (isDash(rest)) { L[p] = " ".repeat(col) + raw.slice(col); arr.push(seq(col)); continue; }
      if (!/^[|>]/.test(rest) && splitKey(rest)) { L[p] = " ".repeat(col) + raw.slice(col); arr.push(map(col)); continue; }
      p++;
      arr.push(value(rest, ind));
    }
    return arr;
  }
  function block(minIndent) {
    skip();
    if (p >= L.length) return null;
    const ind = indentOf(L[p]);
    if (ind < minIndent) return null;
    const t = stripC(L[p]).trim();
    if (isDash(t)) return seq(ind);
    if (splitKey(t)) return map(ind);
    p++;
    return value(t, ind - 1);
  }
  const v = block(0);
  skip();
  if (p < L.length) throw new Error("YAML: could not read line " + (p + 1) + ": " + L[p].trim().slice(0, 60));
  return v;
}
export function yamlParse(text) {
  const src = String(text).replace(/\r\n?/g, "\n").replace(/\t/g, "  ");
  const docs = src.split(/^---(?:[ \t].*)?$/m).map((d) => d.replace(/^\.\.\.\s*$/m, "")).filter((d) => d.split("\n").some((l) => !/^\s*(#.*)?$/.test(l)));
  const out = docs.map(yamlDoc);
  return out.length === 1 ? out[0] : out.length ? out : null;
}
function yamlStr(x) {
  if (typeof x !== "string") return String(x);
  if (x === "" || /^[\s\-?:,\[\]{}#&*!|>'"%@]/.test(x) || /^(true|false|null|yes|no|on|off|~)$/i.test(x) || /^[-+]?[\d.]/.test(x) || /: |\s#|\n|\s$|:$/.test(x)) return JSON.stringify(x);
  return x;
}
export function toYaml(v, ind) {
  ind = ind || 0;
  const pad = " ".repeat(ind);
  const big = (x) => x !== null && typeof x === "object" && Object.keys(x).length > 0;
  if (v === null || v === undefined) return "null";
  if (typeof v !== "object") return yamlStr(v);
  if (Array.isArray(v)) { if (!v.length) return "[]"; return v.map((x) => pad + "- " + (big(x) ? toYaml(x, ind + 2).replace(/^ +/, "") : toYaml(x, ind + 2))).join("\n"); }
  const ks = Object.keys(v);
  if (!ks.length) return "{}";
  return ks.map((k) => { const x = v[k]; const key = pad + yamlStr(String(k)) + ":"; return big(x) ? key + "\n" + toYaml(x, ind + 2) : key + " " + toYaml(x, ind + 2); }).join("\n");
}
function yamlJson(a) {
  if (a.json != null || String(a.to || "").toLowerCase() === "yaml") {
    let v = a.json != null ? a.json : a.text;
    if (typeof v === "string") { try { v = JSON.parse(v); } catch (e) { throw new Error("json is not valid JSON: " + e.message); } }
    return { yaml: toYaml(v, 0) };
  }
  const text = S(a.yaml || a.text);
  if (!text.trim()) throw new Error("Give yaml (YAML text to convert to JSON) or json (to convert to YAML)");
  const v = yamlParse(text);
  return { valid: true, json: v, note: "Anchors, aliases and merge keys (&, *, <<) are not expanded." };
}
function tomlPath(s) {
  const out = []; let b = "", q = null;
  for (const c of String(s)) { if (q) { if (c === q) q = null; else b += c; } else if (c === "\"" || c === "'") q = c; else if (c === ".") { out.push(b.trim()); b = ""; } else b += c; }
  out.push(b.trim());
  return out;
}
function tomlVal(src) {
  let i = 0;
  const ws = () => { for (;;) { while (i < src.length && /\s/.test(src[i])) i++; if (src[i] === "#") { while (i < src.length && src[i] !== "\n") i++; } else break; } };
  function val() {
    ws();
    const c = src[i];
    if (c === "\"") { let j = i + 1; while (j < src.length && src[j] !== "\"") { if (src[j] === "\\") j++; j++; } const raw = src.slice(i, j + 1); i = j + 1; try { return JSON.parse(raw); } catch (e) { return raw.slice(1, -1); } }
    if (c === "'") { const j = src.indexOf("'", i + 1); const s = src.slice(i + 1, j < 0 ? src.length : j); i = j < 0 ? src.length : j + 1; return s; }
    if (c === "[") { i++; const a = []; for (;;) { ws(); if (i >= src.length) return a; if (src[i] === "]") { i++; return a; } a.push(val()); ws(); if (src[i] === ",") i++; } }
    if (c === "{") {
      i++; const o = {};
      for (;;) {
        ws(); if (i >= src.length) return o; if (src[i] === "}") { i++; return o; }
        let j = i, q = null;
        while (j < src.length && (q || src[j] !== "=")) { if (q) { if (src[j] === q) q = null; } else if (src[j] === "\"" || src[j] === "'") q = src[j]; j++; }
        const ks = tomlPath(src.slice(i, j)); i = j + 1;
        const v = val(); let t = o;
        for (let k = 0; k < ks.length - 1; k++) { if (t[ks[k]] == null || typeof t[ks[k]] !== "object") t[ks[k]] = {}; t = t[ks[k]]; }
        t[ks[ks.length - 1]] = v;
        ws(); if (src[i] === ",") i++;
      }
    }
    let j = i;
    while (j < src.length && !/[,\]}\n#]/.test(src[j])) j++;
    const raw = src.slice(i, j).trim(); i = j;
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (/^[-+]?\d[\d_]*(\.\d[\d_]*)?([eE][-+]?\d+)?$/.test(raw) && !/^[-+]?0\d/.test(raw)) return Number(raw.replace(/_/g, ""));
    if (/^0x[0-9a-fA-F_]+$/.test(raw)) return parseInt(raw.slice(2).replace(/_/g, ""), 16);
    return raw;
  }
  return val();
}
export function tomlParse(text) {
  const root = {}; let cur = root;
  const L = String(text).replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  const descend = (obj, keys, arr) => {
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      if (k === keys.length - 1 && arr) { if (!Array.isArray(obj[key])) obj[key] = []; const n = {}; obj[key].push(n); return n; }
      if (obj[key] == null || typeof obj[key] !== "object") obj[key] = {};
      obj = Array.isArray(obj[key]) ? obj[key][obj[key].length - 1] : obj[key];
    }
    return obj;
  };
  const balanced = (s) => { let d = 0, q = null; for (let k = 0; k < s.length; k++) { const c = s[k]; if (q) { if (c === "\\" && q === "\"") k++; else if (c === q) q = null; } else if (c === "\"" || c === "'") q = c; else if (c === "#") { while (k < s.length && s[k] !== "\n") k++; } else if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") d--; } return d <= 0; };
  while (i < L.length) {
    const t = L[i++].trim();
    if (!t || t[0] === "#") continue;
    let m;
    if ((m = /^\[\[(.+?)\]\]\s*(#.*)?$/.exec(t))) { cur = descend(root, tomlPath(m[1]), true); continue; }
    if ((m = /^\[(.+?)\]\s*(#.*)?$/.exec(t))) { cur = descend(root, tomlPath(m[1]), false); continue; }
    let eq = -1, q = null;
    for (let k = 0; k < t.length; k++) { const c = t[k]; if (q) { if (c === q) q = null; } else if (c === "\"" || c === "'") q = c; else if (c === "=") { eq = k; break; } }
    if (eq < 0) throw new Error("TOML: can't read line " + i + ": " + t.slice(0, 60));
    const keys = tomlPath(t.slice(0, eq));
    let rhs = t.slice(eq + 1).trim();
    const tgt = descend(cur, keys.slice(0, -1), false);
    const last = keys[keys.length - 1];
    if (/^("""|''')/.test(rhs)) {
      const q3 = rhs.slice(0, 3); let body = rhs.slice(3);
      const e0 = body.indexOf(q3);
      if (e0 >= 0) body = body.slice(0, e0);
      else { const parts = body ? [body] : []; while (i < L.length) { const l2 = L[i++]; const e = l2.indexOf(q3); if (e >= 0) { parts.push(l2.slice(0, e)); break; } parts.push(l2); } body = parts.join("\n"); }
      tgt[last] = body; continue;
    }
    while ((rhs[0] === "[" || rhs[0] === "{") && !balanced(rhs) && i < L.length) rhs += "\n" + L[i++];
    tgt[last] = tomlVal(rhs);
  }
  return root;
}
function tomlJson(a) { const t = S(a.toml || a.text); if (!t.trim()) throw new Error("Give toml (TOML text)"); return { valid: true, json: tomlParse(t) }; }
const xmlDec = (s) => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#(\d+);/g, (x, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (x, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
export function xmlParse(text) {
  const src = String(text).replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s>\/!]+)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  const root = { children: [], attrs: {} }; const stack = [root]; let m, opened = 0;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] != null) top.text = (top.text || "") + m[1];
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else if (m[3]) {
      opened++;
      const node = { name: m[3], attrs: {}, children: [] };
      const ar = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let x;
      while ((x = ar.exec(m[4] || ""))) node.attrs[x[1]] = xmlDec(x[2] != null ? x[2] : x[3] != null ? x[3] : x[4] != null ? x[4] : "");
      top.children.push(node);
      if (!m[5]) stack.push(node);
    }
    else if (m[6] && m[6].trim()) top.text = (top.text || "") + xmlDec(m[6].trim());
  }
  if (!opened) throw new Error("No XML elements found");
  const conv = (n) => {
    const ks = Object.keys(n.attrs);
    if (!n.children.length && !ks.length) return n.text == null ? "" : n.text;
    const o = {};
    for (const k of ks) o["@" + k] = n.attrs[k];
    if (n.text) o["#text"] = n.text;
    for (const c of n.children) { const v = conv(c); if (o[c.name] === undefined) o[c.name] = v; else if (Array.isArray(o[c.name])) o[c.name].push(v); else o[c.name] = [o[c.name], v]; }
    return o;
  };
  const o = {};
  for (const c of root.children) { const v = conv(c); if (o[c.name] === undefined) o[c.name] = v; else if (Array.isArray(o[c.name])) o[c.name].push(v); else o[c.name] = [o[c.name], v]; }
  return { json: o, unclosed: stack.length - 1 };
}
function xmlJson(a) { const t = S(a.xml || a.text); if (!t.trim()) throw new Error("Give xml (XML text)"); const r = xmlParse(t); return { json: r.json, well_formed: r.unclosed === 0, note: r.unclosed ? r.unclosed + " element(s) were never closed." : "Attributes are @name, text beside attributes is #text, repeated tags become lists." }; }
function iniJson(a) {
  const t = S(a.ini || a.env || a.text); if (!t.trim()) throw new Error("Give text (.ini, .env or .properties contents)");
  const out = {}; let cur = out;
  for (const raw of t.replace(/\r\n?/g, "\n").split("\n")) {
    const l = raw.trim();
    if (!l || l[0] === "#" || l[0] === ";") continue;
    let m;
    if ((m = /^\[(.+)\]$/.exec(l))) { cur = out[m[1].trim()] = out[m[1].trim()] || {}; continue; }
    m = /^(?:export\s+)?([^=:]+?)\s*[=:]\s*(.*)$/.exec(l);
    if (!m) { cur[l] = true; continue; }
    let v = m[2].trim();
    if ((v[0] === "\"" && v[v.length - 1] === "\"") || (v[0] === "'" && v[v.length - 1] === "'")) v = v.slice(1, -1); else v = v.replace(/\s+[#;].*$/, "");
    cur[m[1].trim()] = v;
  }
  return { json: out };
}
export function htmlToMd(html) {
  let s = String(html || "");
  const stash = [];
  const untag = (x) => xmlDec(String(x).replace(/<[^>]+>/g, ""));
  s = s.replace(/<(script|style|noscript|svg|head|nav|footer|iframe)\b[\s\S]*?<\/\1>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (x, c) => { stash.push("\n\n" + FENCE + "\n" + untag(c).replace(/\s+$/, "") + "\n" + FENCE + "\n\n"); return "\u0001" + (stash.length - 1) + "\u0002"; });
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (x, c) => { stash.push(BT + untag(c) + BT); return "\u0001" + (stash.length - 1) + "\u0002"; });
  s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (x, n, c) => "\n\n" + "#".repeat(Number(n)) + " " + c.replace(/<[^>]+>/g, "").trim() + "\n\n");
  s = s.replace(/<a\s[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (x, h, c) => { const t = c.replace(/<[^>]+>/g, "").trim(); return t ? (/^(#|javascript:)/i.test(h) ? t : "[" + t + "](" + h + ")") : ""; });
  s = s.replace(/<(b|strong)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "**$3**").replace(/<(i|em)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "*$3*");
  s = s.replace(/<li[^>]*>/gi, "\n- ").replace(/<\/t[dh]>/gi, " | ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|section|article|ul|ol|table|tr|blockquote|dl|dd|dt|header|main)>/gi, "\n\n");
  s = xmlDec(s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " "));
  s = s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return s.replace(/\u0001(\d+)\u0002/g, (x, n) => stash[Number(n)]).replace(/\n{3,}/g, "\n\n").trim();
}
async function htmlToMarkdownTool(a) {
  let html = S(a.html || a.text);
  if (!html.trim() && a.url) { if (!/^https:\/\//i.test(String(a.url))) throw new Error("url must start with https://"); html = await tget(String(a.url), { accept: "text/html" }, 25000); }
  if (!html.trim()) throw new Error("Give html (or an https url)");
  return { markdown: clip(htmlToMd(html), Math.min(num(a.max_chars, 12000), 40000)) };
}
function codeOutline(a) {
  const code = S(a.code || a.text || a.source);
  if (!code.trim()) throw new Error("code is required");
  const lines = code.split("\n"); const symbols = []; const imports = []; let todos = 0;
  const KW = /^\s*(if|for|while|switch|return|else|catch|do|try|new|throw|case|delete|sizeof|using|typedef|await|yield|assert|print|echo|#|\/\/|\*)/;
  const R = [
    ["type", /^\s*(?:export\s+)?(?:default\s+)?(?:(?:abstract|final|public|private|protected|internal|sealed|static|data|open|pub|partial)\s+)*(class|interface|struct|enum|trait|protocol|record|object|module|namespace|impl|union)\s+([A-Za-z_][\w.:]*)/],
    ["function", /^\s*(?:export\s+)?(?:default\s+)?(?:pub(?:\([a-z]+\))?\s+)?(?:(?:async|static|private|public|protected|override|inline|suspend|unsafe|const|extern)\s+)*(def|fn|func|function\*?|fun|sub|proc|defp|defn)\s+(?:\([^)]*\)\s*)?([A-Za-z_$][\w$.:!?]*)/],
    ["function", /^\s*(?:export\s+)?(const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/],
    ["function", /^\s*(?:(?:public|private|protected|internal|static|final|virtual|override|async|inline|extern|constexpr|abstract|synchronized)\s+)*([A-Za-z_][\w<>\[\],.:*&]*)\s+[*&]?([A-Za-z_]\w*)\s*\([^;{}]*\)\s*(?:const\s*)?(?:noexcept\s*)?(?:throws\s+[\w., ]+)?\s*\{?\s*$/]
  ];
  for (let i = 0; i < lines.length && symbols.length < 400; i++) {
    const l = lines[i];
    if (/\b(TODO|FIXME|HACK|XXX)\b/.test(l)) todos++;
    if (/^\s*(import\s|from\s+\S+\s+import\s|#include\s|use\s+[\w:{]|using\s+[\w.]+;|require\s*\(|package\s+[\w.]+)/.test(l)) { if (imports.length < 60) imports.push(l.trim().slice(0, 120)); continue; }
    for (let k = 0; k < R.length; k++) {
      if (k === 3 && KW.test(l)) break;
      const m = R[k][1].exec(l);
      if (m) { symbols.push({ line: i + 1, kind: R[k][0] === "type" ? m[1] : "function", name: m[2], indent: l.length - l.replace(/^\s+/, "").length }); break; }
    }
  }
  return { lines: lines.length, symbols: symbols, imports: imports, todos: todos, note: "A regex outline: good for finding your way around a file, not a parser." };
}
function applyPatch(a) {
  const orig = S(a.original != null ? a.original : a.text != null ? a.text : a.code);
  const patch = S(a.patch || a.diff);
  if (!patch.trim()) throw new Error("Give original (the current text) and patch (a unified diff)");
  const src = orig.split("\n"); const out = []; let pos = 0, applied = 0; const failed = [];
  const pl = patch.replace(/\r\n?/g, "\n").split("\n"); let i = 0;
  while (i < pl.length) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(pl[i]);
    if (!m) { i++; continue; }
    i++;
    const hunk = [];
    while (i < pl.length && !/^@@ -\d/.test(pl[i]) && !/^(diff --git |index [0-9a-f]+\.\.)/.test(pl[i])) { hunk.push(pl[i]); i++; }
    while (hunk.length && hunk[hunk.length - 1] === "") hunk.pop();
    while (hunk.length && /^(--- |\+\+\+ )/.test(hunk[hunk.length - 1]) && i < pl.length) hunk.pop();
    const before = hunk.filter((l) => l[0] !== "+" && l[0] !== "\\").map((l) => l.slice(1));
    const after = hunk.filter((l) => l[0] !== "-" && l[0] !== "\\").map((l) => l.slice(1));
    const want = Number(m[1]) - 1; let at = -1;
    const matches = (k) => { if (k < 0 || k + before.length > src.length) return false; for (let j = 0; j < before.length; j++) if (src[k + j].trimEnd() !== before[j].trimEnd()) return false; return true; };
    if (!before.length) at = Math.min(Math.max(Number(m[1]) === 0 ? 0 : want + 1, pos), src.length);
    else { for (let d = 0; d <= src.length && at < 0; d++) { if (want + d >= pos && matches(want + d)) at = want + d; else if (d && want - d >= pos && matches(want - d)) at = want - d; } }
    if (at < 0) { failed.push("hunk at line " + m[1] + ": the lines it expects were not found"); continue; }
    for (let k = pos; k < at; k++) out.push(src[k]);
    for (const l of after) out.push(l);
    pos = at + before.length; applied++;
  }
  for (let k = pos; k < src.length; k++) out.push(src[k]);
  if (!applied && !failed.length) throw new Error("No hunks found: the patch must be a unified diff with @@ -a,b +c,d @@ headers");
  return { ok: !failed.length, applied: applied, failed: failed, result: out.join("\n") };
}
const parseMaybe = (v, name) => { if (typeof v !== "string") return v; try { return JSON.parse(v); } catch (e) { throw new Error(name + " is not valid JSON: " + e.message); } };
function jsonDiff(a) {
  const pick = (ks) => { for (const k of ks) if (a[k] !== undefined) return a[k]; return undefined; };
  const A = parseMaybe(pick(["a", "before", "left", "old"]), "a"), B = parseMaybe(pick(["b", "after", "right", "new"]), "b");
  if (A === undefined || B === undefined) throw new Error("Give a and b (two JSON values)");
  const out = [];
  const isO = (x) => x !== null && typeof x === "object";
  const walk = (x, y, path) => {
    if (out.length >= 200 || x === y) return;
    if (isO(x) && isO(y) && Array.isArray(x) === Array.isArray(y)) {
      if (Array.isArray(x)) { const n = Math.max(x.length, y.length); for (let i = 0; i < n; i++) { const p = path + "[" + i + "]"; if (i >= x.length) out.push({ path: p, change: "added", to: y[i] }); else if (i >= y.length) out.push({ path: p, change: "removed", from: x[i] }); else walk(x[i], y[i], p); } }
      else { for (const k of new Set(Object.keys(x).concat(Object.keys(y)))) { const p = path ? path + "." + k : k; if (!(k in y)) out.push({ path: p, change: "removed", from: x[k] }); else if (!(k in x)) out.push({ path: p, change: "added", to: y[k] }); else walk(x[k], y[k], p); } }
      return;
    }
    out.push({ path: path || "(root)", change: typeof x !== typeof y || isO(x) !== isO(y) || Array.isArray(x) !== Array.isArray(y) ? "type_changed" : "changed", from: x, to: y });
  };
  walk(A, B, "");
  return { equal: !out.length, differences: out.length, changes: out };
}
function schemaValidate(a) {
  const schema = parseMaybe(a.schema, "schema"); const data = parseMaybe(a.data !== undefined ? a.data : a.json, "data");
  if (!schema || typeof schema !== "object") throw new Error("Give schema (a JSON Schema) and data");
  const errors = [];
  const typeOf = (v) => v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v;
  const FMT = { email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, uri: /^[a-z][a-z0-9+.-]*:\S+$/i, url: /^https?:\/\/\S+$/i, date: /^\d{4}-\d{2}-\d{2}$/, "date-time": /^\d{4}-\d{2}-\d{2}[Tt ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?([Zz]|[+-]\d{2}:?\d{2})?$/, uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, ipv4: /^(\d{1,3}\.){3}\d{1,3}$/ };
  const deref = (s) => { let n = 0; while (s && typeof s === "object" && typeof s.$ref === "string" && s.$ref[0] === "#" && n++ < 20) { let t = schema; for (const part of s.$ref.slice(1).split("/").filter(Boolean)) t = t == null ? undefined : t[part.replace(/~1/g, "/").replace(/~0/g, "~")]; s = t; } return s; };
  const check = (v, s, path, sink) => {
    s = deref(s);
    if (s === true || s == null) return;
    if (s === false) { sink.push({ path: path, message: "no value is allowed here" }); return; }
    const t = typeOf(v);
    if (s.type !== undefined) { const ts = Array.isArray(s.type) ? s.type : [s.type]; if (!ts.some((x) => x === t || (x === "number" && t === "integer"))) { sink.push({ path: path, message: "expected " + ts.join(" or ") + " but got " + t }); return; } }
    if (s.const !== undefined && JSON.stringify(v) !== JSON.stringify(s.const)) sink.push({ path: path, message: "must equal " + JSON.stringify(s.const) });
    if (Array.isArray(s.enum) && !s.enum.some((x) => JSON.stringify(x) === JSON.stringify(v))) sink.push({ path: path, message: "must be one of " + JSON.stringify(s.enum).slice(0, 200) });
    if (t === "string") {
      if (s.minLength != null && v.length < s.minLength) sink.push({ path: path, message: "shorter than minLength " + s.minLength });
      if (s.maxLength != null && v.length > s.maxLength) sink.push({ path: path, message: "longer than maxLength " + s.maxLength });
      if (s.pattern) { let re = null; try { re = new RegExp(s.pattern); } catch (e) {} if (re && !re.test(v)) sink.push({ path: path, message: "does not match pattern " + s.pattern }); }
      if (s.format && FMT[s.format] && !FMT[s.format].test(v)) sink.push({ path: path, message: "is not a valid " + s.format });
    }
    if (t === "number" || t === "integer") {
      if (typeof s.minimum === "number" && v < s.minimum) sink.push({ path: path, message: "less than minimum " + s.minimum });
      if (typeof s.maximum === "number" && v > s.maximum) sink.push({ path: path, message: "greater than maximum " + s.maximum });
      if (typeof s.exclusiveMinimum === "number" && v <= s.exclusiveMinimum) sink.push({ path: path, message: "must be greater than " + s.exclusiveMinimum });
      if (typeof s.exclusiveMaximum === "number" && v >= s.exclusiveMaximum) sink.push({ path: path, message: "must be less than " + s.exclusiveMaximum });
      if (typeof s.multipleOf === "number" && s.multipleOf > 0 && Math.abs(v / s.multipleOf - Math.round(v / s.multipleOf)) > 1e-9) sink.push({ path: path, message: "not a multiple of " + s.multipleOf });
    }
    if (t === "array") {
      if (s.minItems != null && v.length < s.minItems) sink.push({ path: path, message: "fewer than minItems " + s.minItems });
      if (s.maxItems != null && v.length > s.maxItems) sink.push({ path: path, message: "more than maxItems " + s.maxItems });
      if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) sink.push({ path: path, message: "items are not unique" });
      const pre = Array.isArray(s.prefixItems) ? s.prefixItems : Array.isArray(s.items) ? s.items : null;
      for (let i = 0; i < v.length && sink.length < 100; i++) { if (pre && i < pre.length) check(v[i], pre[i], path + "[" + i + "]", sink); else if (s.items && !Array.isArray(s.items)) check(v[i], s.items, path + "[" + i + "]", sink); }
    }
    if (t === "object") {
      const props = s.properties || {};
      for (const k of (s.required || [])) if (!(k in v)) sink.push({ path: path ? path + "." + k : k, message: "is required" });
      for (const k of Object.keys(v)) {
        if (sink.length >= 100) break;
        const p = path ? path + "." + k : k;
        if (props[k] !== undefined) check(v[k], props[k], p, sink);
        else {
          let hit = false;
          for (const pk of Object.keys(s.patternProperties || {})) { let re = null; try { re = new RegExp(pk); } catch (e) {} if (re && re.test(k)) { hit = true; check(v[k], s.patternProperties[pk], p, sink); } }
          if (!hit) { if (s.additionalProperties === false) sink.push({ path: p, message: "is not allowed (additionalProperties is false)" }); else if (s.additionalProperties && typeof s.additionalProperties === "object") check(v[k], s.additionalProperties, p, sink); }
        }
      }
      if (s.minProperties != null && Object.keys(v).length < s.minProperties) sink.push({ path: path, message: "fewer than minProperties " + s.minProperties });
    }
    const passes = (sub) => { const tmp = []; check(v, sub, path, tmp); return !tmp.length; };
    if (Array.isArray(s.allOf)) for (const sub of s.allOf) check(v, sub, path, sink);
    if (Array.isArray(s.anyOf) && !s.anyOf.some(passes)) sink.push({ path: path, message: "matches none of the anyOf options" });
    if (Array.isArray(s.oneOf)) { const n = s.oneOf.filter(passes).length; if (n !== 1) sink.push({ path: path, message: "must match exactly one oneOf option but matches " + n }); }
    if (s.not !== undefined && passes(s.not)) sink.push({ path: path, message: "must not match the 'not' schema" });
    if (s.if !== undefined) { if (passes(s.if)) { if (s.then !== undefined) check(v, s.then, path, sink); } else if (s.else !== undefined) check(v, s.else, path, sink); }
  };
  check(data, schema, "", errors);
  return { valid: !errors.length, errors: errors.slice(0, 50).map((e) => ({ path: e.path || "(root)", message: e.message })), note: "Covers the common JSON Schema keywords; remote $ref and unevaluated* are not followed." };
}
function stackTrace(a) {
  const t = S(a.trace || a.text || a.error || a.stack);
  if (!t.trim()) throw new Error("Give trace (the stack trace or error output)");
  const lines = t.replace(/\r\n?/g, "\n").split("\n"); const frames = []; let m;
  for (let i = 0; i < lines.length && frames.length < 200; i++) {
    const l = lines[i];
    if ((m = /^\s*File "([^"]+)", line (\d+)(?:, in (.+))?/.exec(l))) { frames.push({ file: m[1], line: Number(m[2]), fn: (m[3] || "").trim(), code: (lines[i + 1] || "").trim().slice(0, 160) || undefined }); continue; }
    if ((m = /^\s*at (.+?) in (.+):line (\d+)/.exec(l))) { frames.push({ fn: m[1], file: m[2], line: Number(m[3]) }); continue; }
    if ((m = /^\s*at ([\w.$<>/]+)\(([\w.$-]+\.(?:java|kt|scala|groovy|clj)):(\d+)\)/.exec(l))) { frames.push({ fn: m[1], file: m[2], line: Number(m[3]) }); continue; }
    if ((m = /^\s*at (?:async )?(?:(.+?) \()?(.+?):(\d+):(\d+)\)?\s*$/.exec(l))) { frames.push({ fn: (m[1] || "").trim(), file: m[2], line: Number(m[3]), col: Number(m[4]) }); continue; }
    if ((m = /^\s+(\S+\.go):(\d+)/.exec(l))) { frames.push({ fn: (lines[i - 1] || "").trim().slice(0, 120), file: m[1], line: Number(m[2]) }); continue; }
    if ((m = /^\s*(?:from )?(\S+\.rb):(\d+):in .(.+?)'/.exec(l))) { frames.push({ fn: m[3], file: m[1], line: Number(m[2]) }); continue; }
    if ((m = /^#\d+\s+(.+?)\((\d+)\):\s*(.+)/.exec(l))) { frames.push({ fn: m[3], file: m[1], line: Number(m[2]) }); continue; }
    if ((m = /^\s*(?:-->|at)\s+(\S+\.(?:rs|zig|swift|c|cc|cpp|h|hpp)):(\d+)(?::(\d+))?/.exec(l))) { frames.push({ fn: "", file: m[1], line: Number(m[2]), col: m[3] ? Number(m[3]) : undefined }); continue; }
  }
  const ext = ((frames.map((f) => (/\.([A-Za-z0-9]+)$/.exec(f.file) || [])[1]).filter(Boolean))[0] || "").toLowerCase();
  const LANG = { py: "python", js: "javascript", mjs: "javascript", cjs: "javascript", ts: "typescript", tsx: "typescript", jsx: "javascript", java: "java", kt: "kotlin", scala: "scala", go: "go", rb: "ruby", php: "php", rs: "rust", cs: "c#", swift: "swift", cpp: "c++", cc: "c++", c: "c" };
  const language = LANG[ext] || (/Traceback \(most recent call last\)/.test(t) ? "python" : /^goroutine \d+|^panic:/m.test(t) ? "go" : /panicked at/.test(t) ? "rust" : "unknown");
  const nonEmpty = lines.map((x) => x.trim()).filter(Boolean);
  let error = "";
  if (language === "python") error = nonEmpty.slice().reverse().find((x) => /^[A-Za-z_][\w.]*(Error|Exception|Warning|Exit|Interrupt|Failure)\b|^[A-Za-z_][\w.]*: /.test(x)) || "";
  if (!error) error = nonEmpty.find((x) => /^(panic:|fatal error:|thread '.*' panicked|Unhandled exception|Exception in thread|Caused by:|Uncaught |Fatal error:|error(\[E\d+\])?:)/i.test(x)) || nonEmpty.find((x) => /\b\w*(Error|Exception)\b/.test(x)) || nonEmpty[0] || "";
  const causes = nonEmpty.filter((x) => /^Caused by:/.test(x)).slice(0, 4);
  const LIB = /node_modules|site-packages|dist-packages|\/lib\/python|<frozen|node:internal|\(internal|^internal\/|\/usr\/lib|\/usr\/local\/go|\.cargo\/registry|\/rustc\/|^java\.|^javax\.|^jdk\.|^sun\.|^kotlin\.|^scala\.|\/vendor\/|\/gems\/|System\.|Microsoft\.|runtime\//;
  const mine = frames.filter((f) => !LIB.test(f.file) && !LIB.test(f.fn || ""));
  const pool = mine.length ? mine : frames;
  const where = language === "python" ? pool[pool.length - 1] : pool[0];
  return { language: language, error: error.slice(0, 400), caused_by: causes.length ? causes : undefined, frames_total: frames.length, look_here: where || undefined, your_frames: (language === "python" ? mine.slice(-8) : mine.slice(0, 8)), note: where ? "Start at look_here: it is the frame in your own code closest to the failure. Read that line and the values reaching it." : "No file/line frames were recognised: read the error message itself." };
}
const UNI = { 0x9: "TAB", 0xd: "CARRIAGE RETURN", 0xa0: "NO-BREAK SPACE", 0xad: "SOFT HYPHEN", 0x200b: "ZERO WIDTH SPACE", 0x200c: "ZERO WIDTH NON-JOINER", 0x200d: "ZERO WIDTH JOINER", 0x200e: "LEFT-TO-RIGHT MARK", 0x200f: "RIGHT-TO-LEFT MARK", 0x202a: "LTR EMBEDDING", 0x202b: "RTL EMBEDDING", 0x202c: "POP DIRECTIONAL FORMATTING", 0x202d: "LTR OVERRIDE", 0x202e: "RTL OVERRIDE", 0x2060: "WORD JOINER", 0x2066: "LTR ISOLATE", 0x2067: "RTL ISOLATE", 0x2068: "FIRST STRONG ISOLATE", 0x2069: "POP DIRECTIONAL ISOLATE", 0xfeff: "BYTE ORDER MARK", 0x2018: "LEFT SINGLE QUOTE", 0x2019: "RIGHT SINGLE QUOTE", 0x201c: "LEFT DOUBLE QUOTE", 0x201d: "RIGHT DOUBLE QUOTE", 0x2013: "EN DASH", 0x2014: "EM DASH", 0x2026: "ELLIPSIS", 0x2028: "LINE SEPARATOR", 0x2029: "PARAGRAPH SEPARATOR", 0x3000: "IDEOGRAPHIC SPACE", 0x37e: "GREEK QUESTION MARK (looks like ;)" };
function unicodeInspect(a) {
  const t = S(a.text || a.code);
  if (!t) throw new Error("Give text");
  const found = {}; let nonAscii = 0, idx = 0, line = 1;
  for (const ch of t) {
    const cp = ch.codePointAt(0);
    if (cp > 127) nonAscii++;
    const name = UNI[cp] || ((cp < 32 && cp !== 10 && cp !== 9 && cp !== 13) ? "CONTROL CHARACTER" : (cp >= 0x2000 && cp <= 0x200a) ? "UNUSUAL SPACE" : null);
    if (name && !(cp === 9)) { const k = "U+" + cp.toString(16).toUpperCase().padStart(4, "0"); if (!found[k]) found[k] = { code: k, name: name, count: 0, first_line: line, first_index: idx }; found[k].count++; }
    if (cp === 10) line++;
    idx += ch.length;
  }
  const MAPC = { 0x2018: "'", 0x2019: "'", 0x201c: "\"", 0x201d: "\"", 0x2013: "-", 0x2014: "-", 0x2026: "...", 0xa0: " ", 0x3000: " ", 0x37e: ";" };
  let cleaned = "";
  for (const ch of t) { const cp = ch.codePointAt(0); if (MAPC[cp] !== undefined) cleaned += MAPC[cp]; else if ((cp >= 0x200b && cp <= 0x200f) || (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2060 && cp <= 0x2069) || cp === 0xfeff || cp === 0xad || cp === 0xd) continue; else if (cp >= 0x2000 && cp <= 0x200a) cleaned += " "; else cleaned += ch; }
  const list = Object.keys(found).map((k) => found[k]);
  return { length: t.length, bytes_utf8: new TextEncoder().encode(t).length, non_ascii: nonAscii, suspicious: list, cleaned: list.length ? clip(cleaned, 20000) : undefined, note: list.length ? "Invisible or look-alike characters like these often cause 'unexpected token' and 'invalid character' errors. cleaned has them removed or replaced with plain ASCII." : "No invisible or look-alike characters found." };
}
function globToRe(g) {
  let re = "", i = 0, depth = 0;
  while (i < g.length) {
    const c = g[i];
    if (c === "*") { if (g[i + 1] === "*") { if (g[i + 2] === "/") { re += "(?:.*/)?"; i += 3; continue; } re += ".*"; i += 2; continue; } re += "[^/]*"; }
    else if (c === "?") re += "[^/]";
    else if (c === "[") { const j = g.indexOf("]", i + 1); if (j < 0) re += "\\["; else { let cls = g.slice(i + 1, j); if (cls[0] === "!") cls = "^" + cls.slice(1); re += "[" + cls.replace(/\\/g, "\\\\") + "]"; i = j; } }
    else if (c === "{") { re += "(?:"; depth++; }
    else if (c === "}" && depth) { re += ")"; depth--; }
    else if (c === "," && depth) re += "|";
    else re += c.replace(/[.+^$()|\\]/g, "\\$&");
    i++;
  }
  return new RegExp("^" + re + "$");
}
function globMatch(a) {
  const pats = (Array.isArray(a.pattern || a.patterns) ? (a.pattern || a.patterns) : String(a.pattern || a.patterns || "").split(/\n/)).map((x) => String(x).trim()).filter(Boolean);
  let paths = a.paths || a.files;
  if (typeof paths === "string") paths = paths.split(/\n/);
  if (!pats.length || !Array.isArray(paths)) throw new Error("Give pattern (e.g. src/**/*.{ts,tsx}; a leading ! excludes) and paths (a list)");
  paths = paths.map((x) => String(x).trim().replace(/^\.\//, "")).filter(Boolean);
  const inc = pats.filter((x) => x[0] !== "!").map(globToRe), exc = pats.filter((x) => x[0] === "!").map((x) => globToRe(x.slice(1)));
  const hit = paths.filter((f) => (!inc.length || inc.some((r) => r.test(f))) && !exc.some((r) => r.test(f)));
  return { matched: hit.length, of: paths.length, matches: hit.slice(0, 500), not_matched: paths.filter((f) => hit.indexOf(f) < 0).slice(0, 100) };
}

export const CODEPLUS = {
  check_code: { args: "language, code", desc: "compile / syntax check WITHOUT running, in 30+ languages (python, javascript, typescript, c, c++, rust, go, java, c#, kotlin, swift, ruby, php, lua, bash, json and more); use before delivering code", run: checkCodeTool },
  run_tests: { args: "language (python|javascript), code, tests [{call, expect} | {call, raises}]", desc: "run test cases against code on a real interpreter and get pass/fail per case with got vs expected", run: runTests },
  code_languages: { args: "", desc: "every language run_code can run right now", run: async () => codeLanguages() },
  devdocs_search: { args: "doc (python, react, go, rust, postgresql, ...), query", desc: "search the official docs of 600+ languages, frameworks and tools (DevDocs)", run: devdocsSearch },
  devdocs_read: { args: "doc, path (from devdocs_search), max_chars?", desc: "read an official docs page as markdown", run: devdocsRead },
  tldr: { args: "command, platform?", desc: "practical examples for a command-line tool (tar, git-rebase, ffmpeg, docker-compose ...)", run: tldr },
  cheat_sheet: { args: "topic (e.g. 'python/reverse a list', 'go/read file')", desc: "short how-to code answers per language (cheat.sh)", run: cheatSheet },
  deps_info: { args: "system (npm|pypi|go|maven|cargo|nuget|rubygems), name, version?", desc: "latest version, licenses, known security advisories and recent releases of a package (deps.dev)", run: depsInfo },
  rubygems_package: { args: "name", desc: "Ruby gem: version, license, links, Gemfile line", run: rubygemsPackage },
  nuget_package: { args: "name", desc: ".NET package: version, downloads, vulnerabilities, install command", run: nugetPackage },
  packagist_package: { args: "name (vendor/package)", desc: "PHP Composer package: version, license, requirements", run: packagistPackage },
  hex_package: { args: "name", desc: "Elixir/Erlang package: version, docs, mix line", run: hexPackage },
  pub_package: { args: "name", desc: "Dart/Flutter package: version, SDK constraints, dependencies", run: pubPackage },
  brew_formula: { args: "name", desc: "Homebrew formula or cask: version, dependencies, install command", run: brewFormula },
  npm_files: { args: "package, version?, path?, filter?, from_line?", desc: "list the files inside any npm package, or read one (real source, package.json, .d.ts types)", run: npmFiles },
  npm_downloads: { args: "package, period? (last-day|last-week|last-month|last-year)", desc: "npm download counts (how widely used a package is)", run: npmDownloads },
  pypi_downloads: { args: "package", desc: "PyPI download counts", run: pypiDownloads },
  caniuse: { args: "feature (caniuse id, e.g. css-grid, webp, css-has)", desc: "browser support for a web platform feature, with the first supporting version per browser", run: caniuse },
  yaml_json: { args: "yaml (to JSON)  OR  json (to YAML)", desc: "validate and convert YAML <-> JSON (docker-compose, Kubernetes, GitHub Actions, OpenAPI)", run: async (a) => yamlJson(a) },
  toml_json: { args: "toml", desc: "validate and convert TOML to JSON (Cargo.toml, pyproject.toml, wrangler.toml)", run: async (a) => tomlJson(a) },
  xml_json: { args: "xml", desc: "convert XML to JSON and say whether it is well formed", run: async (a) => xmlJson(a) },
  ini_json: { args: "text", desc: "convert .ini, .env or .properties text to JSON", run: async (a) => iniJson(a) },
  html_to_markdown: { args: "html | url, max_chars?", desc: "turn HTML (or an https page) into clean markdown, code blocks kept", run: htmlToMarkdownTool },
  code_outline: { args: "code", desc: "outline a source file in any language: functions, classes and imports with line numbers", run: async (a) => codeOutline(a) },
  apply_patch: { args: "original, patch (unified diff)", desc: "apply a unified diff to text and return the result; reports hunks that did not apply", run: async (a) => applyPatch(a) },
  json_diff: { args: "a, b", desc: "structural diff of two JSON values: added, removed and changed paths", run: async (a) => jsonDiff(a) },
  json_schema_validate: { args: "schema, data", desc: "validate JSON against a JSON Schema and list every violation with its path", run: async (a) => schemaValidate(a) },
  stack_trace: { args: "trace", desc: "parse a stack trace (Python, JS/TS, Java, Kotlin, Go, Rust, Ruby, PHP, C#): the error, and the frame in your own code to look at first", run: async (a) => stackTrace(a) },
  unicode_inspect: { args: "text", desc: "find invisible and look-alike characters (zero-width spaces, smart quotes, BOM, bidi marks) that break code, and return a cleaned copy", run: async (a) => unicodeInspect(a) },
  glob_match: { args: "pattern, paths[]", desc: "test glob patterns (**, *, ?, {a,b}, [abc], leading ! to exclude) against a list of paths", run: async (a) => globMatch(a) },
};

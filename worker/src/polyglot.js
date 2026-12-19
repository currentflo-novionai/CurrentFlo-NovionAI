// Novion Polyglot (v18): Go and Rust projects, plus three developer tools for the toolbox.
// The Go and Rust toolchains start too slowly in the general sandbox, so Go modules run on the official Go Playground
// and Rust crates are built with rustc on Compiler Explorer. House rule: no template literals.
import { clip } from "./util.js";
import { ceProject, runScript } from "./codeplus.js";

const norm = (p) => { const out = []; for (const s of String(p).split("/")) { if (!s || s === ".") continue; if (s === "..") out.pop(); else out.push(s); } return out.join("/"); };
const dirOf = (p) => (p.indexOf("/") < 0 ? "" : p.slice(0, p.lastIndexOf("/")));
const baseOf = (p) => p.slice(p.lastIndexOf("/") + 1);
const under = (p, d) => !d || p === d || p.indexOf(d + "/") === 0;
const rel = (p, d) => (d ? p.slice(d.length + 1) : p);
const J = (x) => JSON.stringify(x);

// "cd api && go test ./... 2>&1 | tail -5 && go run ." -> the steps and the folder each one runs in
function steps(cmd) {
  let cwd = ""; const out = [];
  for (const part of String(cmd).split("&&")) {
    const s = part.replace(/\s2>&1/g, " ").replace(/\|\s*(tail|head|cat|tee)\b[^|&]*/g, " ").trim();
    if (!s) continue;
    const m = /^cd\s+(\S+)$/.exec(s);
    if (m) { cwd = norm(cwd + "/" + m[1].replace(/^["']|["']$/g, "")); continue; }
    out.push({ cwd: cwd, argv: s.split(/\s+/) });
  }
  return out;
}
function nearest(files, cwd, name) {
  let best = null;
  for (const n of Object.keys(files)) { if (baseOf(n) !== name) continue; const d = dirOf(n); if (under(cwd, d) && (best == null || d.length > best.length)) best = d; }
  return best == null ? cwd : best;
}
const finish = (cmd, t0, out, err, code) => ({ command: cmd, exit_code: code, ok: code === 0, stdout: clip(String(out).trim(), 5000) || undefined, stderr: clip(String(err).trim(), 2500) || undefined, seconds: Math.round((Date.now() - t0) / 100) / 10 });

// ------------------------------------------------------------------------------------------
// Go: the official Go Playground (multi-file modules as a txtar archive)
// ------------------------------------------------------------------------------------------
async function play(prog, sections) {
  let body = String(prog).replace(/\s*$/, "\n");
  for (const k of Object.keys(sections)) body += "-- " + k + " --\n" + String(sections[k]).replace(/\s*$/, "\n");
  const r = await fetch("https://go.dev/_/compile?backend=", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "Novion/2.0" }, body: new URLSearchParams({ version: "2", body: body, withVet: "true" }).toString(), signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error("the Go Playground answered HTTP " + r.status);
  const j = await r.json();
  const ev = Array.isArray(j.Events) ? j.Events : [];
  return { errors: String(j.Errors || ""), vet: String(j.VetErrors || ""), stdout: ev.filter((e) => e.Kind !== "stderr").map((e) => e.Message).join(""), stderr: ev.filter((e) => e.Kind === "stderr").map((e) => e.Message).join(""), status: Number(j.Status || 0), failed: Number(j.TestsFailed || 0) };
}
const pkgOf = (src) => { const m = /^[ \t]*package[ \t]+(\w+)/m.exec(String(src || "")); return m ? m[1] : ""; };
const asMain = (src) => String(src).replace(/^([ \t]*)package[ \t]+\w+/m, (x, sp) => sp + "package main");
const HAS_MAIN = /^func[ \t]+main[ \t]*\([ \t]*\)/m;
const noMain = (src) => String(src).replace(HAS_MAIN, "func novionOrigMain()");
function testNames(src) { const out = []; const re = /^func[ \t]+(Test(?:[A-Z_0-9]\w*)?)[ \t]*\([ \t]*\w+[ \t]+\*testing\.T[ \t]*\)/gm; let m; while ((m = re.exec(String(src)))) out.push(m[1]); return out; }
function goTree(files, root) {
  const t = {}; let size = 0;
  for (const n of Object.keys(files)) {
    if (!under(n, root)) continue;
    const r = rel(n, root);
    if (!r || r === n && root) continue;
    const keep = /\.go$/.test(r) || /(^|\/)go\.(mod|sum)$/.test(r) || (/\.(json|txt|csv|tmpl|html|sql|ya?ml|toml)$/.test(r) && String(files[n]).length < 6000 && /(^|\/)(testdata|templates|static|assets|data)\//.test(r));
    if (!keep) continue;
    t[r] = String(files[n]); size += t[r].length;
  }
  return { t: t, size: size };
}
const goMod = (t) => { const m = /^[ \t]*module[ \t]+(\S+)/m.exec(String(t["go.mod"] || "")); return m ? m[1] : "app"; };
const goFilesIn = (t, D) => Object.keys(t).filter((n) => /\.go$/.test(n) && dirOf(n) === D);
const withoutRootGo = (t) => { const o = {}; for (const n of Object.keys(t)) { if (/\.go$/.test(n) && dirOf(n) === "") continue; o[n] = t[n]; } return o; };
function testMain(names) {
  return "package main\n\nimport (\n\t\"os\"\n\t\"testing\"\n)\n\nfunc main() {\n\tos.Args = append(os.Args, \"-test.v\")\n\ttesting.Main(func(pat, str string) (bool, error) { return true, nil }, []testing.InternalTest{\n" + names.map((n) => "\t\t{Name: " + J(n) + ", F: " + n + "},\n").join("") + "\t}, nil, nil)\n}\n";
}
async function goTest(t, mod, dirs) {
  const lines = []; let fail = false;
  for (const D of dirs) {
    const imp = D ? mod + "/" + D : mod;
    const inD = goFilesIn(t, D), tests = inD.filter((n) => /_test\.go$/.test(n)), srcs = inD.filter((n) => !/_test\.go$/.test(n));
    if (!tests.length) { lines.push("?   \t" + imp + "\t[no test files]"); continue; }
    const pkg = srcs.length ? pkgOf(t[srcs[0]]) : pkgOf(t[tests[0]]).replace(/_test$/, "");
    const groups = [["internal", tests.filter((n) => pkgOf(t[n]) === pkg)], ["external", tests.filter((n) => pkgOf(t[n]) !== pkg)]];
    for (const g of groups) {
      const mode = g[0], set = g[1];
      if (!set.length) continue;
      const sec = withoutRootGo(t), names = [];
      if (mode === "internal") { if (D !== "") for (const n of inD) delete sec[n]; for (const n of srcs) sec[baseOf(n)] = noMain(asMain(t[n])); }
      else if (D === "") { lines.push("?   \t" + imp + "\t[tests in package " + pkg + "_test at the module root cannot run here: declare them in package " + pkg + "]"); continue; }
      else for (const n of set) delete sec[n];
      set.forEach((n, i) => { const c = asMain(t[n]); for (const x of testNames(c)) names.push(x); sec["nvt" + i + "_" + baseOf(n).replace(/_test\.go$/, ".go")] = c; });
      if (!names.length) { lines.push("?   \t" + imp + "\t[no Test functions found]"); continue; }
      const r = await play(testMain(names), sec);
      if (r.errors.trim()) { fail = true; lines.push(r.errors.trim()); lines.push("FAIL\t" + imp + " [build failed]"); continue; }
      const out = (r.stdout + r.stderr).trim();
      const bad = r.status !== 0 || r.failed > 0 || /^\s*--- FAIL|^FAIL\b/m.test(out);
      if (bad) fail = true;
      lines.push(out); lines.push((bad ? "FAIL" : "ok  ") + "\t" + imp);
    }
  }
  return { out: lines.join("\n"), fail: fail };
}
async function goRun(t, D) {
  const inD = goFilesIn(t, D).filter((n) => !/_test\.go$/.test(n));
  const mainFile = inD.find((n) => HAS_MAIN.test(t[n]));
  if (!mainFile || pkgOf(t[mainFile]) !== "main") return { out: "", err: "go run: no package main with func main() in " + (D || "the module root"), code: 1 };
  const sec = withoutRootGo(t);
  if (D !== "") for (const n of goFilesIn(t, D)) delete sec[n];
  for (const n of inD) if (n !== mainFile) sec[baseOf(n)] = t[n];
  const r = await play(t[mainFile], sec);
  if (r.errors.trim()) return { out: "", err: r.errors.trim(), code: 1 };
  return { out: r.stdout, err: r.stderr + (r.vet.trim() ? "\ngo vet: " + r.vet.trim() : ""), code: r.status };
}
async function goBuild(t, mod) {
  const dirs = Array.from(new Set(Object.keys(t).filter((n) => /\.go$/.test(n) && !/_test\.go$/.test(n)).map(dirOf)));
  const libs = dirs.filter((D) => D !== "" && pkgOf(t[goFilesIn(t, D).filter((n) => !/_test\.go$/.test(n))[0]]) !== "main");
  const skipped = dirs.filter((D) => D !== "" && libs.indexOf(D) < 0);
  const sec = withoutRootGo(t);
  for (const n of goFilesIn(t, "").filter((x) => !/_test\.go$/.test(x))) sec[n] = noMain(asMain(t[n]));
  const prog = "package main\n\n" + (libs.length ? "import (\n" + libs.map((D) => "\t_ " + J(mod + "/" + D) + "\n").join("") + ")\n\n" : "") + "func main() {}\n";
  const r = await play(prog, sec);
  const note = skipped.length ? "\n(not built here: the main packages in " + skipped.join(", ") + "; build them with go run ./" + skipped[0] + ")" : "";
  if (r.errors.trim()) return { out: "", err: r.errors.trim() + note, code: 1 };
  return { out: "build ok: " + (libs.length + (goFilesIn(t, "").length ? 1 : 0)) + " package(s)" + note, err: r.vet.trim() ? "go vet: " + r.vet.trim() : "", code: 0, vet: r.vet.trim() };
}
export async function runGoProject(files, cmds) {
  const results = [];
  for (const cmd of cmds) {
    const t0 = Date.now(); let out = "", err = "", code = 0;
    try {
      const list = steps(cmd);
      if (!list.length) { err = "nothing to run"; code = 1; }
      for (const st of list) {
        const a = st.argv;
        if (a[0] === "gofmt") { out += "gofmt is not available here; the code was not reformatted.\n"; continue; }
        if (a[0] !== "go") { err += a[0] + ": not available for Go projects here (they run on the Go Playground). Use go test, go run, go build or go vet.\n"; code = 127; break; }
        const root = nearest(files, st.cwd, "go.mod"), tree = goTree(files, root), t = tree.t;
        if (tree.size > 60000) throw new Error("the Go project is too large for the Go Playground (" + Math.round(tree.size / 1000) + " KB of source; the limit is about 60 KB)");
        if (!Object.keys(t).some((n) => /\.go$/.test(n))) throw new Error("no .go files found" + (root ? " under " + root : ""));
        if (!t["go.mod"]) t["go.mod"] = "module app\n\ngo 1.22\n";
        const mod = goMod(t), here = st.cwd === root ? "" : rel(st.cwd, root), sub = a[1];
        const args = []; for (let i = 2; i < a.length; i++) { if (a[i][0] === "-") { if (/^-(run|bench|timeout|count|cover\w*|o|tags|parallel)$/.test(a[i])) i++; continue; } args.push(a[i].replace(/^["']|["']$/g, "")); }
        if (sub === "test") {
          const all = Array.from(new Set(Object.keys(t).filter((n) => /_test\.go$/.test(n)).map(dirOf))).sort();
          let dirs = [];
          for (const p of (args.length ? args : ["."])) {
            const m = /^(.*?)\/?\.\.\.$/.exec(p);
            if (m) { const base = norm(here + "/" + m[1]); for (const d of all) if (under(d, base) || !base) dirs.push(d); }
            else dirs.push(norm(here + "/" + p));
          }
          dirs = Array.from(new Set(dirs)).slice(0, 8);
          if (!dirs.length) { out += "no test files\n"; continue; }
          const r = await goTest(t, mod, dirs);
          out += r.out + "\n"; if (r.fail) { code = 1; break; }
        } else if (sub === "run") {
          const target = (args[0] || ".").replace(/\/?\.\.\.$/, "");
          const D = /\.go$/.test(target) ? dirOf(norm(here + "/" + target)) : norm(here + "/" + target);
          const r = await goRun(t, D);
          out += r.out; err += r.err; if (args.length > 1) err += "\n(program arguments are not passed on the Go Playground)";
          if (r.code !== 0) { code = r.code; break; }
        } else if (sub === "build" || sub === "vet") {
          const r = await goBuild(t, mod);
          out += r.out + "\n"; err += r.err; if (r.code !== 0 || (sub === "vet" && r.vet)) { code = 1; break; }
        } else if (sub === "mod" || sub === "fmt" || sub === "version" || sub === "env") { out += "go " + a.slice(1).join(" ") + ": nothing to do here (standard library only, latest Go).\n"; }
        else { err += "go " + (sub || "") + ": not available here. Use go test, go run, go build or go vet (standard library only, no internet).\n"; code = 1; break; }
      }
    } catch (e) { err += String((e && e.message) || e); code = code || 1; }
    results.push(finish(cmd, t0, out, err, code));
  }
  return { ok: results.length > 0 && results.every((x) => x.ok), runner: "Go Playground (latest Go)", results: results };
}

// ------------------------------------------------------------------------------------------
// Rust: rustc on Compiler Explorer (a crate with modules under src/, no dependencies)
// ------------------------------------------------------------------------------------------
export async function runRustProject(files, cmds, stdin) {
  const results = []; let via = "";
  for (const cmd of cmds) {
    const t0 = Date.now(); let out = "", err = "", code = 0;
    try {
      const list = steps(cmd);
      if (!list.length) { err = "nothing to run"; code = 1; }
      for (const st of list) {
        const a = st.argv;
        if (a[0] !== "cargo") { err += a[0] + ": not available for Rust projects here (they are built with rustc on Compiler Explorer). Use cargo test, cargo run, cargo build or cargo check.\n"; code = 127; break; }
        const root = nearest(files, st.cwd, "Cargo.toml"), pre = root ? root + "/" : "";
        const toml = String(files[pre + "Cargo.toml"] || "");
        const edition = (/^[ \t]*edition[ \t]*=[ \t]*"(\d{4})"/m.exec(toml) || [])[1] || "2021";
        const crate = ((/^[ \t]*name[ \t]*=[ \t]*"([^"]+)"/m.exec(toml) || [])[1] || "app").replace(/-/g, "_");
        const depSec = (/^\[dependencies\][^\n]*\n([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(toml) || [])[1] || "";
        const deps = depSec.split("\n").map((l) => l.replace(/#.*/, "").trim()).filter((l) => /=/.test(l)).map((l) => l.split("=")[0].trim());
        if (deps.length) { err += "error: external crates are not available here (found: " + deps.join(", ") + "). Only the Rust standard library can be used.\n"; code = 101; break; }
        const src = pre + "src/", mainP = src + "main.rs", libP = src + "lib.rs";
        const extra = Object.keys(files).filter((n) => n.indexOf(src) === 0 && /\.rs$/.test(n) && n !== mainP && n !== libP).map((n) => ({ filename: n.slice(src.length), contents: String(files[n]) }));
        const sub = a[1];
        const usesLib = files[libP] != null && files[mainP] != null && new RegExp("\\b" + crate + "::").test(String(files[mainP]));
        const targets = [libP, mainP].filter((p) => files[p] != null);
        if (!targets.length) { err += "error: no src/main.rs or src/lib.rs found" + (root ? " under " + root : "") + "\n"; code = 101; break; }
        if (sub === "test" || sub === "build" || sub === "check") {
          const run = sub === "test";
          for (const p of targets) {
            if (p === mainP && usesLib) { out += "note: src/main.rs uses the " + crate + " library crate, which cannot be linked here; the library was " + (run ? "tested" : "checked") + " on its own.\n"; continue; }
            const r = await ceProject("rust", String(files[p]), { files: extra, options: "--edition " + edition + (run || p === libP ? " --test" : ""), execute: run, ms: 50000 });
            if (!r) throw new Error("no Rust compiler is available right now");
            via = r.via;
            if (!r.built) { err += r.cerr + "\n"; code = 101; break; }
            if (run) { out += r.stdout + "\n"; if (r.stderr) err += r.stderr + "\n"; if (Number(r.status) !== 0) { code = Number(r.status) || 101; break; } }
            else out += "checked " + p.slice(pre.length) + ": ok\n";
          }
          if (code === 0 && run && Object.keys(files).some((n) => n.indexOf(pre + "tests/") === 0 && /\.rs$/.test(n))) out += "note: integration tests in tests/ are not run here; the unit tests in src/ were.\n";
          if (code !== 0) break;
        } else if (sub === "run") {
          if (files[mainP] == null) { err += "error: a bin target must be available for cargo run (no src/main.rs)\n"; code = 101; break; }
          if (usesLib) { err += "error: src/main.rs uses the " + crate + " library crate, which cannot be linked here. Declare the modules in main.rs (mod name;) or run the library's tests with cargo test.\n"; code = 101; break; }
          const dd = a.indexOf("--");
          const r = await ceProject("rust", String(files[mainP]), { files: extra, options: "--edition " + edition, execute: true, stdin: stdin || "", args: dd >= 0 ? a.slice(dd + 1) : [], ms: 50000 });
          if (!r) throw new Error("no Rust compiler is available right now");
          via = r.via;
          if (!r.built) { err += r.cerr + "\n"; code = 101; break; }
          out += r.stdout + "\n"; if (r.stderr) err += r.stderr + "\n";
          if (Number(r.status) !== 0) { code = Number(r.status) || 1; break; }
        } else if (sub === "fmt" || sub === "clippy" || sub === "clean" || sub === "update") { out += "cargo " + sub + ": not available here; skipped.\n"; }
        else { err += "cargo " + (sub || "") + ": not available here. Use cargo test, cargo run, cargo build or cargo check.\n"; code = 1; break; }
      }
    } catch (e) { err += String((e && e.message) || e); code = code || 1; }
    results.push(finish(cmd, t0, out, err, code));
  }
  return { ok: results.length > 0 && results.every((x) => x.ok), runner: via || "Compiler Explorer rustc", results: results };
}

// ------------------------------------------------------------------------------------------
// Toolbox: benchmark, profile_code, deps_audit
// ------------------------------------------------------------------------------------------
const BENCH_PY = ["import json, timeit, statistics", "out = {}", "for name, code in CANDS.items():", "    try:", "        t = timeit.Timer(code, setup=SETUP)", "        n, _ = t.autorange()", "        times = [x / n for x in t.repeat(repeat=5, number=n)]", "        out[name] = {'loops': n, 'best_us': min(times) * 1e6, 'median_us': statistics.median(times) * 1e6}", "    except BaseException as e:", "        out[name] = {'error': type(e).__name__ + ': ' + str(e)[:300]}", "print('NOVION_BENCH ' + json.dumps(out))"].join("\n");
const BENCH_JS = ["const out = {};", "for (const name of Object.keys(CANDS)) {", "  try {", "    const fn = new Function(SETUP + '\\nreturn function () {\\n' + CANDS[name] + '\\n};')();", "    let n = 1, t = 0;", "    for (;;) { const s = process.hrtime.bigint(); for (let i = 0; i < n; i++) fn(); t = Number(process.hrtime.bigint() - s) / 1e3; if (t > 200000 || n >= 1e7) break; n *= 10; }", "    const times = [];", "    for (let r = 0; r < 5; r++) { const s = process.hrtime.bigint(); for (let i = 0; i < n; i++) fn(); times.push(Number(process.hrtime.bigint() - s) / 1e3 / n); }", "    times.sort((x, y) => x - y);", "    out[name] = { loops: n, best_us: times[0], median_us: times[2] };", "  } catch (e) { out[name] = { error: String(e).slice(0, 300) }; }", "}", "console.log('NOVION_BENCH ' + JSON.stringify(out));"].join("\n");
async function benchmark(a) {
  const L = String(a.language || a.lang || "python").toLowerCase();
  const lang = /^(js|javascript|node|nodejs)$/.test(L) ? "javascript" : /^(py|python|python3)$/.test(L) ? "python" : "";
  if (!lang) throw new Error("benchmark supports python and javascript");
  let c = a.candidates != null ? a.candidates : a.code;
  if (typeof c === "string") { try { c = JSON.parse(c); } catch (e) { c = { code: c }; } }
  if (Array.isArray(c)) { const o = {}; c.forEach((x, i) => { if (x && typeof x === "object") o[String(x.name || "v" + (i + 1))] = String(x.code || ""); else o["v" + (i + 1)] = String(x); }); c = o; }
  if (!c || typeof c !== "object" || !Object.keys(c).length) throw new Error("candidates is required: {\"name\": \"code to time\", ...}");
  const cands = {}; for (const k of Object.keys(c).slice(0, 6)) cands[k] = String(c[k]);
  const setup = String(a.setup || "");
  const script = lang === "python" ? "SETUP = " + J(setup || "pass") + "\nCANDS = " + J(cands) + "\n" + BENCH_PY : "const SETUP = " + J(setup) + ";\nconst CANDS = " + J(cands) + ";\n" + BENCH_JS;
  const r = await runScript(lang, script, 60000);
  const at = String(r.stdout || "").lastIndexOf("NOVION_BENCH ");
  if (at < 0) return { ok: false, error: clip(String(r.stderr || r.cerr || r.stdout || "the benchmark produced no result").trim(), 1200) };
  const j = JSON.parse(r.stdout.slice(at + 13).split("\n")[0]);
  const rows = Object.keys(j).map((k) => Object.assign({ name: k }, j[k])).sort((x, y) => (x.median_us == null ? 1e99 : x.median_us) - (y.median_us == null ? 1e99 : y.median_us));
  const best = rows[0] && rows[0].median_us != null ? rows[0] : null;
  const fmt = (us) => (us >= 1000 ? Math.round(us / 10) / 100 + " ms" : us >= 1 ? Math.round(us * 100) / 100 + " µs" : Math.round(us * 100000) / 100 + " ns");
  return { ok: true, runner: String(r.via || "").trim(), language: lang, results: rows.map((x) => (x.error ? { name: x.name, error: x.error } : { name: x.name, per_call: fmt(x.median_us), best: fmt(x.best_us), loops: x.loops, times_slower_than_fastest: best ? Math.round((x.median_us / best.median_us) * 100) / 100 : undefined })), fastest: best ? best.name : undefined, note: "Median of 5 rounds on a shared sandbox: differences under about 20% are noise. Time realistic input sizes." };
}
const PROF_PY = ["import cProfile, pstats, io, traceback", "pr = cProfile.Profile(); g = {'__name__': '__main__'}; err = ''", "try:", "    pr.enable()", "    exec(compile(SRC, 'prog.py', 'exec'), g)", "    pr.disable()", "except BaseException:", "    pr.disable(); err = traceback.format_exc()[-1200:]", "s = io.StringIO(); pstats.Stats(pr, stream=s).strip_dirs().sort_stats('cumulative').print_stats(18)", "print('NOVION_PROFILE'); print(s.getvalue()[-4000:])", "if err: print('NOVION_PROFILE_ERROR'); print(err)"].join("\n");
async function profileCode(a) {
  const code = String(a.code || a.source || "");
  if (!code.trim()) throw new Error("code is required (a Python program that does the slow work when run)");
  const r = await runScript("python", "SRC = " + J(code) + "\n" + PROF_PY, 60000);
  const so = String(r.stdout || ""), at = so.lastIndexOf("NOVION_PROFILE\n");
  if (at < 0) return { ok: false, error: clip(String(r.stderr || r.cerr || so || "the profile produced no result").trim(), 1200) };
  const eat = so.indexOf("NOVION_PROFILE_ERROR", at);
  return { ok: eat < 0, runner: String(r.via || "").trim(), program_output: clip(so.slice(0, at).trim(), 800) || undefined, profile: so.slice(at + 15, eat < 0 ? so.length : eat).trim(), error: eat < 0 ? undefined : so.slice(eat + 21).trim(), note: "Sorted by cumulative time: the rows near the top that are your own functions are where the time goes." };
}
function parseManifest(text, hint) {
  const src = String(text || ""), h = String(hint || "").toLowerCase(), out = [];
  const ver = (v) => { const m = /\d+(\.\d+){0,3}[\w.\-+]*/.exec(String(v || "")); return m ? m[0] : ""; };
  if (/package\.json|npm/.test(h) || /^\s*\{[\s\S]*"(dependencies|devDependencies)"/.test(src)) {
    let j = null; try { j = JSON.parse(src); } catch (e) {}
    if (j) for (const sec of ["dependencies", "devDependencies", "optionalDependencies"]) for (const k of Object.keys(j[sec] || {})) { const v = ver(j[sec][k]); if (v) out.push({ name: k, version: v, ecosystem: "npm" }); }
    return out;
  }
  if (/go\.mod|\bgo\b/.test(h) || /^\s*module\s+\S+/m.test(src)) { const re = /^[ \t]*(?:require[ \t]+)?([\w.\-]+\.[\w.\-]+\/[\w.\-\/]+)[ \t]+v(\d[\w.\-+]*)/gm; let m; while ((m = re.exec(src))) out.push({ name: m[1], version: m[2], ecosystem: "Go" }); return out; }
  if (/cargo|rust|crates/.test(h) || /^\s*\[(dependencies|package)\]/m.test(src)) {
    let on = false;
    for (const l of src.split("\n")) { const s = l.replace(/#.*/, "").trim(); if (/^\[/.test(s)) { on = /^\[(.*\.)?(dev-|build-)?dependencies\]$/.test(s); continue; } if (!on || !s) continue; const m = /^([\w\-]+)\s*=\s*(?:"([^"]+)"|\{[^}]*version\s*=\s*"([^"]+)")/.exec(s); if (m) { const v = ver(m[2] || m[3]); if (v) out.push({ name: m[1], version: v, ecosystem: "crates.io" }); } }
    return out;
  }
  for (const l of src.split("\n")) { const s = l.replace(/#.*/, "").trim(); const m = /^([A-Za-z0-9_.\-]+)(?:\[[^\]]*\])?\s*(?:==|>=|~=|<=)\s*([0-9][\w.\-+]*)/.exec(s); if (m) out.push({ name: m[1], version: m[2], ecosystem: "PyPI" }); }
  return out;
}
async function depsAudit(a) {
  const text = String(a.manifest || a.text || a.content || a.code || "");
  if (!text.trim()) throw new Error("manifest is required: paste the contents of package.json, requirements.txt, go.mod or Cargo.toml");
  const deps = parseManifest(text, a.file || a.ecosystem || a.type).slice(0, 120);
  if (!deps.length) return { checked: 0, note: "No pinned dependencies were found. Supported: package.json, requirements.txt (name==version), go.mod and Cargo.toml." };
  const r = await fetch("https://api.osv.dev/v1/querybatch", { method: "POST", headers: { "content-type": "application/json", "user-agent": "Novion/2.0" }, body: J({ queries: deps.map((d) => ({ package: { name: d.name, ecosystem: d.ecosystem }, version: d.version })) }), signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error("the OSV database answered HTTP " + r.status);
  const j = await r.json(), res = j.results || [], hit = [];
  deps.forEach((d, i) => { const v = (res[i] && res[i].vulns) || []; if (v.length) hit.push({ name: d.name, version: d.version, advisories: v.slice(0, 8).map((x) => x.id), more: v.length > 8 ? v.length - 8 : undefined }); });
  const ids = []; for (const h of hit) for (const id of h.advisories.slice(0, 2)) if (ids.length < 8 && ids.indexOf(id) < 0) ids.push(id);
  const details = {};
  await Promise.all(ids.map(async (id) => { try { const x = await (await fetch("https://api.osv.dev/v1/vulns/" + encodeURIComponent(id), { headers: { "user-agent": "Novion/2.0" }, signal: AbortSignal.timeout(12000) })).json(); const fixed = []; for (const af of (x.affected || [])) for (const rg of (af.ranges || [])) for (const ev of (rg.events || [])) if (ev.fixed && fixed.indexOf(ev.fixed) < 0) fixed.push(ev.fixed); details[id] = { summary: clip(String(x.summary || x.details || ""), 200), fixed_in: fixed.slice(0, 4) }; } catch (e) {} }));
  for (const h of hit) h.details = h.advisories.filter((id) => details[id]).map((id) => Object.assign({ id: id }, details[id]));
  return { ecosystem: deps[0].ecosystem, checked: deps.length, vulnerable: hit.length, findings: hit, note: hit.length ? "Upgrade each package to a fixed version (fixed_in), then run the project's tests." : "No known vulnerabilities for these versions in the OSV database.", source: "osv.dev" };
}
export const DEV18_TOOLS = {
  benchmark: { args: "language (python|javascript), candidates {name: code}, setup?", desc: "time two or more ways of doing the same thing and rank them (median per call)", run: benchmark },
  profile_code: { args: "code (python)", desc: "run a Python program under the profiler and show which functions take the time", run: profileCode },
  deps_audit: { args: "manifest (contents of package.json, requirements.txt, go.mod or Cargo.toml), file?", desc: "check every dependency in a manifest for known vulnerabilities at once (OSV database), with fixed versions", run: depsAudit },
};

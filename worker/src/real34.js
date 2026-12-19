// Novion v34 "Real Projects" (2026-12-18): three things that take Novion from single files to whole projects.
// 1. build_app: a chat's web project (many files: React, TypeScript, CSS, JSON, npm packages) becomes ONE live app.
//    The sources are packed into a single html artifact with a small loader that compiles them in the browser and loads
//    npm packages from the CDN, so the app runs in the preview, the real-browser check, Publish and the Community
//    exactly like any other page. Errors come back with the source file and line.
// 2. github_import: a public GitHub repository (or one folder of it) is copied into the chat as project files.
// 3. Project map: every turn sees each file's functions, classes and exports, not only file names.
// House rule: no template literals.
import { uid, now } from "./util.js";
import { safePath } from "./projects.js";
import { fileKind } from "./projkit.js";

export const BUILD_LANG34 = "build";
const CDN34 = "https://esm.sh/";
const S = (d) => ({ type: "string", description: d });
const J = (x) => JSON.stringify(x).replace(/</g, "\\u003c");

export const BUILD_DEF34 = {
  name: "build_app", group: "artifact",
  description: "Turn this chat's web project (many files) into one live app the user can open, share and publish. Write the source files first with write_files: package.json listing the dependencies, src/main.jsx or src/main.tsx as the entry, components, CSS files (plain CSS, CSS modules or Tailwind), JSON and SVG files, and optionally index.html. build_app packs them, loads every imported npm package from the CDN (React, TypeScript, react-router-dom, zustand, three, d3, framer-motion, chart.js and other browser packages: there is no npm install step), runs the app in a real browser and returns any errors with the source file and line. Works for React, Preact, TypeScript and plain multi-file sites. Call it again after every change to the source files, and never edit the built app itself. Not for Vue, Svelte, Next.js or server code.",
  parameters: { type: "object", properties: { title: S("The app's name in plain words, e.g. Trail Planner"), entry: S("The entry file, only if it is not src/main.* or named in index.html"), root: S("The folder that holds the web app when it is not the project root, e.g. web") } }
};
export const IMPORT_DEF34 = {
  name: "github_import", group: "artifact",
  description: "Copy a public GitHub repository (or one folder of it) into this chat as project files, so you can read, change, run, test and build it here. repo is owner/name or a github.com link; ref is a branch, tag or commit (default: the main branch); path limits the import to one folder. Text source files only, up to 80 files and 450 KB: binaries, lock files, node_modules and build output are skipped. Afterwards read the files you need, then run_project runs its tests and build_app shows a web app.",
  parameters: { type: "object", properties: { repo: S("owner/name or a github.com link"), ref: S("Branch, tag or commit (optional)"), path: S("Only this folder of the repository (optional), e.g. packages/web") }, required: ["repo"] }
};

export const WEB34 = ["Web projects (apps made of several files, TypeScript or npm packages):",
"- Lay it out like a real project: package.json (dependencies with versions), src/main.jsx that mounts the app (createRoot(document.getElementById('root')).render(<App />)), src/App.jsx, components under src/components, and CSS files imported from the code. TypeScript (.ts, .tsx) works the same way; index.html is optional. Write the files with write_files, 2 to 4 per call.",
"- Then call build_app. It loads the npm packages itself (never run npm install, npm run build or vite), runs the app in a real browser and reports errors with the file and line. Fix them with edit_files and call build_app again until it passes.",
"- After any later change to a source file, call build_app again: the user sees the built app, not the files. Never edit the built app itself.",
"- Imports: relative paths (./components/Card) or @/ for src, and any browser npm package by name (react-router-dom with HashRouter, zustand, three, d3, framer-motion, lucide-react, recharts, date-fns, chart.js). No Node-only packages (fs, express) and no server code: for saved data, forms, leaderboards and live rooms use window.novion. Pictures: import an .svg file, or draw with inline SVG and CSS.",
"- Styling: plain CSS files, CSS modules (Card.module.css) or Tailwind (list tailwindcss in package.json and use its classes). Design for a phone first, with a real type scale, spacing and control states.",
"- Here the project files plus build_app are the deliverable: ignore any instruction to deliver one self-contained html file. A small single-screen page or game is still best as one html artifact."].join("\n");

const WEB_ASK34 = /\b(typescript|tsx|jsx|vite|npm packages?|multi-?file|multiple files|several files|real (react |web )?project|react[- ]router|zustand|redux|three\.?js|framer[- ]motion|d3(\.js)?|chart\.js|gsap|leaflet|tanstack|github\.com\/[\w.-]+\/[\w.-]+|(from|import|clone) (my |a |the |this )?(github|repo))\b|\breact\b[^.?!\n]{0,80}\b(project|components|routing|router|pages|state management)\b/i;
export function webAsk34(s) { return WEB_ASK34.test(String(s || "")); }
// A chat is a web project when it holds a built app, a package.json or JSX / TSX source files.
export function webChat34(arts) { return (arts || []).some((x) => x && ((x.language === BUILD_LANG34 && x.type === "html") || /(^|\/)package\.json$|\.(jsx|tsx)$/i.test(String(x.title || "")))); }
export function isBuild34(x) { return !!(x && x.type === "html" && x.language === BUILD_LANG34); }

// JSX, TSX and other files that only make sense inside a web build are not sent to the single-file compile check
// (a plain JavaScript parser reports JSX as a syntax error): build_app checks them in a real browser instead.
export function skipCheck34(title, lang, content) {
  const t = String(title || ""), src = String(content || "");
  if (!/\.(jsx?|tsx?|mjs)$/i.test(t)) return "";
  const jsx = /\.(jsx|tsx)$/i.test(t) || (/<[A-Za-z][\w.]*(\s[^<>]*)?\/?>/.test(src) && /from\s+["'](react|preact)[\w\/-]*["']|React\./.test(src));
  const web = /^\s*import\s+["'][^"']+\.(css|svg)["']|import\.meta\.env|from\s+["'][^"']+\.(css|svg|json)(\?\w+)?["']/m.test(src);
  if (!jsx && !web) return "";
  return "This file is part of a web project, so it is checked when the app is built: call build_app (it compiles every file and runs the app in a real browser).";
}

// ---------------------------------------------------------------------------------------------------------------------
// The loader that runs inside the built page. Plain browser JavaScript; it is embedded with String(nvLoader34).
// ---------------------------------------------------------------------------------------------------------------------
function nvLoader34() {
  var B = window.__nvBuild = { status: "loading", errors: [] };
  var meta, files;
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  function gone() { var b = document.getElementById("nv-boot"); if (b && b.parentNode) b.parentNode.removeChild(b); }
  // The preview check ignores console messages that mention these words, so an error that names such a file is reworded.
  function say(t) { try { console.error(String(t).replace(/tailwind/gi, "tail-wind").replace(/favicon/gi, "fav-icon").replace(/devtools/gi, "dev-tools")); } catch (x) {} }
  function fail(where, e) {
    var msg = String((e && e.message) || e).slice(0, 500);
    var line = (where ? "Build error in " + where + ": " : "Build error: ") + msg;
    if (B.errors.indexOf(line) >= 0) return;
    B.status = "failed"; B.errors.push(line);
    say(line);
    gone();
    var d = document.getElementById("nv-err");
    if (!d) { d = document.createElement("pre"); d.id = "nv-err"; (document.body || document.documentElement).appendChild(d); }
    d.textContent = (d.textContent ? d.textContent + "\n\n" : "") + line;
  }
  try { meta = JSON.parse(document.getElementById("nv-meta").textContent); files = JSON.parse(document.getElementById("nv-files").textContent); } catch (e) { fail("", e); return; }

  function norm(p) { var out = []; String(p).split("/").forEach(function (s) { if (!s || s === ".") return; if (s === "..") out.pop(); else out.push(s); }); return out.join("/"); }
  function dirOf(p) { var i = p.lastIndexOf("/"); return i < 0 ? "" : p.slice(0, i); }
  function kind(p) { var m = /\.([a-z0-9]+)$/i.exec(p); return m ? m[1].toLowerCase() : ""; }
  var EXTS = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".json", ".css", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"];
  function find(p) { for (var i = 0; i < EXTS.length; i++) if (has(files, p + EXTS[i])) return p + EXTS[i]; return ""; }
  function resolve(spec, from) {
    var q = spec.indexOf("?"), query = q >= 0 ? spec.slice(q) : "";
    if (q >= 0) spec = spec.slice(0, q);
    var base = null;
    if (spec.charAt(0) === ".") base = norm(dirOf(from) + "/" + spec);
    else if (spec.charAt(0) === "/") base = norm(spec);
    else if (spec.indexOf("@/") === 0 || spec.indexOf("~/") === 0) base = norm((meta.src ? meta.src + "/" : "") + spec.slice(2));
    var hit = "";
    if (base != null) { hit = find(base); if (!hit && spec.charAt(0) === "/") hit = find("public/" + base); }
    else if (spec.charAt(0) !== "@" && spec.indexOf("/") > 0) hit = find(norm(spec));
    if (hit) return { file: hit, query: query };
    if (base != null) return { missing: spec };
    return { pkg: spec };
  }
  function pkgUrl(spec) {
    var parts = spec.split("/"), name = spec.charAt(0) === "@" ? parts.slice(0, 2).join("/") : parts[0], sub = spec.slice(name.length);
    var v = meta.deps[name] || "";
    var url = meta.cdn + name + (v ? "@" + v : "") + sub;
    if (meta.pin && !/^(react|react-dom|scheduler)$/.test(name) && !/\.css$/.test(spec)) url += "?deps=" + meta.pin;
    return url;
  }
  function whereOf(e) {
    var st = String((e && e.stack) || ""), re = /([\w@.\/-]+\.(?:jsx?|tsx?|mjs|cjs)):(\d+):\d+/g, m;
    while ((m = re.exec(st))) { var f = m[1].replace(/^.*?(?=src\/)/, ""); if (has(files, m[1])) return m[1] + " line " + m[2]; if (has(files, f)) return f + " line " + m[2]; }
    return (e && e.__nvFile) || "";
  }

  var META = { env: { MODE: "production", DEV: false, PROD: true, SSR: false, BASE_URL: "/" }, url: "", hot: undefined };
  if (!window.process) window.process = { env: { NODE_ENV: "production" } };
  if (!window.global) window.global = window;
  var code = {}, mods = {}, ext = {}, extList = [], cssDone = {};

  function need(spec, from, queue) {
    var r = resolve(spec, from);
    if (r.file) { if (queue) queue.push(r.file); return; }
    if (r.pkg && !has(ext, r.pkg)) { ext[r.pkg] = null; extList.push(r.pkg); }
  }
  function prep(path, transform, queue) {
    var k = kind(path);
    if (!/^(js|jsx|ts|tsx|mjs|cjs)$/.test(k) || has(code, path)) return;
    var t = ["imports"];
    if (k === "ts" || k === "tsx") t.unshift("typescript");
    if (k !== "ts") t.unshift("jsx");
    var o = { transforms: t, jsxRuntime: "automatic", production: true, filePath: path };
    if (meta.jsx) o.jsxImportSource = meta.jsx;
    var out = transform(String(files[path]).replace(/\bimport\.meta\b/g, "__nv_meta"), o).code;
    code[path] = out;
    var re = /\brequire\(\s*(["'])([^"'\n]+)\1\s*\)/g, m;
    while ((m = re.exec(out))) need(m[2], path, queue);
  }
  function cssText(path, depth) {
    var text = String(files[path]);
    if ((depth || 0) > 8) return text;
    return text.replace(/@import\s+(?:url\(\s*)?["'](\.{1,2}\/[^"']+)["']\s*\)?\s*;/g, function (all, rel) { var f = find(norm(dirOf(path) + "/" + rel)); return f ? cssText(f, (depth || 0) + 1) : all; });
  }
  function css(path) {
    if (cssDone[path]) return cssDone[path];
    var text = cssText(path, 0), map = {};
    if (/\.module\.css$/i.test(path)) {
      var h = 0; for (var i = 0; i < path.length; i++) h = (h * 31 + path.charCodeAt(i)) >>> 0;
      var tag = "_" + h.toString(36).slice(0, 5);
      text = text.replace(/(url\([^)]*\))|\.(-?[_a-zA-Z][\w-]*)/g, function (all, url, c) { if (url) return all; map[c] = c + tag; return "." + c + tag; });
    }
    var st = document.createElement("style");
    st.setAttribute("data-file", path);
    if (meta.tw && /@tailwind|@apply|@layer|@theme|@import\s+["']tailwindcss/.test(text)) {
      st.type = "text/tailwindcss";
      if (meta.tw === 3) text = text.replace(/@import\s+["']tailwindcss[^;]*;/g, "@tailwind base;\n@tailwind components;\n@tailwind utilities;");
    }
    st.textContent = text;
    document.head.appendChild(st);
    var ex = { __esModule: true, default: map };
    for (var c in map) ex[c] = map[c];
    return (cssDone[path] = ex);
  }
  function load(path) {
    if (mods[path]) return mods[path].exports;
    var k = kind(path), m = mods[path] = { exports: {} };
    if (k === "css") return (m.exports = css(path));
    if (k === "json") return (m.exports = JSON.parse(files[path]));
    if (!has(code, path)) return (m.exports = { __esModule: true, default: k === "svg" ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(files[path]) : String(files[path]) });
    try {
      var fn = (0, eval)("(function(require,module,exports,__nv_meta){" + code[path] + "\n})\n//# sourceURL=" + path);
      fn(function (spec) { return req(spec, path); }, m, m.exports, META);
    } catch (e) { if (e && typeof e === "object" && !e.__nvFile) { try { e.__nvFile = path; } catch (x) {} } delete mods[path]; throw e; }
    return m.exports;
  }
  function req(spec, from) {
    var r = resolve(spec, from);
    if (r.file) { if (r.query === "?raw") return { __esModule: true, default: String(files[r.file]) }; return load(r.file); }
    if (r.pkg) {
      if (/\.css$/.test(r.pkg)) return {};
      if (ext[r.pkg]) return ext[r.pkg];
      throw new Error("The package " + r.pkg + " is imported in " + from + " but could not be loaded.");
    }
    // A picture that is not in the project (pictures are not copied from GitHub) gets a plain placeholder instead of stopping the app.
    if (/\.(png|jpe?g|gif|webp|avif|ico|bmp)$/i.test(spec.replace(/[?#].*$/, ""))) return { __esModule: true, default: "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='320' height='240'><rect width='100%' height='100%' fill='#8a8f98' fill-opacity='.25'/></svg>") };
    var names = Object.keys(files).filter(function (f) { return /\.(jsx?|tsx?|css|json|svg)$/.test(f); }).slice(0, 40).join(", ");
    throw new Error("Cannot find the file " + spec + " imported in " + from + ". The project has: " + names);
  }
  function wrap(ns) { var o = { __esModule: true }; for (var k in ns) o[k] = ns[k]; return o; }

  window.addEventListener("error", function (e) {
    if (B.status === "loading" || !e || !e.error) return;
    var w = whereOf(e.error);
    if (w) say("Runtime error in " + w + ": " + String(e.message || e.error.message || "").slice(0, 300));
  });

  import(meta.cdn + "sucrase@3.35.0").then(function (Sx) {
    var transform = Sx.transform || (Sx.default && Sx.default.transform);
    if (typeof transform !== "function") throw new Error("The code compiler did not load.");
    var queue = meta.entries.slice(), seen = {};
    while (queue.length) {
      var p = queue.shift();
      if (seen[p]) continue;
      seen[p] = 1;
      try { prep(p, transform, queue); } catch (e) { fail(p + (e && e.loc ? " line " + e.loc.line : ""), e); return null; }
    }
    if (meta.mount) { need("react", "", null); need("react-dom/client", "", null); }
    return Promise.all(extList.map(function (s) {
      if (/\.css$/.test(s)) { var l = document.createElement("link"); l.rel = "stylesheet"; l.href = pkgUrl(s); document.head.appendChild(l); ext[s] = {}; return null; }
      return import(pkgUrl(s)).then(function (ns) { ext[s] = wrap(ns); }, function (e) {
        var er = new Error("The npm package " + s + " could not be loaded (" + String((e && e.message) || e).slice(0, 160) + "). Check its name and version in package.json, and that it works in a browser.");
        er.__nvFile = "package.json"; throw er;
      });
    })).then(function () { return true; });
  }).then(function (ok) {
    if (!ok) return;
    var last = null;
    for (var i = 0; i < meta.entries.length; i++) last = load(meta.entries[i]);
    if (meta.mount) {
      var R = ext["react"], D = ext["react-dom/client"], C = last && (last.default || last.App);
      if (!C) throw new Error(meta.entries[0] + " has no default export to show. Export the main component as default, or add src/main.jsx that renders it into #root.");
      var root = document.getElementById("root");
      if (!root) { root = document.createElement("div"); root.id = "root"; document.body.appendChild(root); }
      D.createRoot(root).render(R.createElement(C));
    }
    B.status = "ready";
    gone();
  }).catch(function (e) { fail(whereOf(e), e); });
}

// ---------------------------------------------------------------------------------------------------------------------
// build_app, server side: choose the files, the entry and the package versions, and write the page.
// ---------------------------------------------------------------------------------------------------------------------
const KEEP34 = /\.(jsx?|tsx?|mjs|cjs|css|json|svg|txt|md|glsl|csv)$/i;
const SKIP34 = /(^|\/)(node_modules|dist|build|coverage|__tests__|tests?|e2e|docs?|examples?|\.git)\/|\.(test|spec|stories)\.[a-z]+$|(^|\/)(vite|vitest|jest|postcss|eslint|prettier|babel|webpack|rollup|playwright)\.config\.[a-z]+$|(^|\/)(package-lock|tsconfig[\w.-]*|jsconfig|components|\.eslintrc[\w.-]*)\.json$|\.d\.ts$|(^|\/)(README|CHANGELOG|LICENSE|NOVION|CLAUDE|AGENTS)(\.md)?$/i;
const ENTRIES34 = ["src/main.tsx", "src/main.jsx", "src/main.ts", "src/main.js", "src/index.tsx", "src/index.jsx", "src/index.ts", "src/index.js", "main.tsx", "main.jsx", "main.ts", "main.js", "index.tsx", "index.jsx", "index.ts", "index.js"];
const MOUNTS34 = ["src/App.tsx", "src/App.jsx", "src/App.js", "App.tsx", "App.jsx", "App.js", "src/app.tsx", "src/app.jsx", "app.tsx", "app.jsx"];
const STYLE34 = "<style>#nv-boot{position:fixed;inset:0;display:grid;place-items:center;font:14px ui-sans-serif,system-ui,sans-serif;color:#8a8f98;pointer-events:none}#nv-err{position:fixed;inset:0;z-index:2147483000;margin:0;padding:20px;background:#170f12;color:#ffb3b3;font:13px/1.55 ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow:auto}</style>";

function ver34(v) {
  v = String(v == null ? "" : v).trim();
  if (!v || /^(workspace|file|link|git|github|http|npm):|^(latest|next|\*)$/i.test(v) || /\//.test(v)) return "";
  const m = /(\d+\.\d+\.\d+(?:-[\w.]+)?)/.exec(v);
  if (m) return m[1];
  const n = /(\d+(?:\.\d+)?)/.exec(v);
  return n ? n[1] : "";
}
const localRef = (u) => { u = String(u || "").trim(); return u && !/^(https?:)?\/\//i.test(u) && !/^(data|blob|mailto|tel|javascript):/i.test(u) && u[0] !== "#"; };
const attr34 = (tag, name) => { const m = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag); return m ? (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]) : ""; };
const norm34 = (p) => { const out = []; for (const s of String(p).split("/")) { if (!s || s === ".") continue; if (s === "..") out.pop(); else out.push(s); } return out.join("/"); };

// files: { path: content } for the web app (paths relative to its root). Returns { doc, entries, packages, ... } or { error }.
export function buildDoc34(files, opts) {
  opts = opts || {};
  const names = Object.keys(files);
  const bad = names.find((n) => /\.(vue|svelte|astro)$/i.test(n));
  if (bad) return { error: "build_app cannot build " + bad.split(".").pop() + " files. Write the app with React (or Preact, or plain JavaScript) and TypeScript if wanted: src/main.jsx, src/App.jsx and components." };
  let pkg = {};
  if (files["package.json"]) { try { pkg = JSON.parse(files["package.json"]) || {}; } catch (e) { return { error: "package.json is not valid JSON (" + String(e.message).slice(0, 120) + "). Fix it with edit_files and build again." }; } }
  const all = Object.assign({}, pkg.devDependencies || {}, pkg.dependencies || {});
  if (all.next) return { error: "This is a Next.js project, which needs a server. build_app builds browser apps: restructure it as a React app with src/main.jsx and react-router-dom (HashRouter) for pages." };
  const deps = {};
  for (const k of Object.keys(all)) { const v = ver34(all[k]); if (v) deps[k] = v; }
  const kept = {};
  let size = 0;
  for (const n of names) { if (!KEEP34.test(n) || (SKIP34.test(n) && !/(^|\/)tailwind\.config\.[a-z]+$/i.test(n))) continue; kept[n] = String(files[n]); size += kept[n].length; }
  if (size > 400000) return { error: "The web app's source is too large to build here (" + Math.round(size / 1000) + " KB; the limit is 400 KB). Remove unused files or large data files." };
  if (typeof files["index.html"] === "string") kept["index.html"] = files["index.html"]; // kept so a remix can rebuild the same page
  const codeNames = Object.keys(kept).filter((n) => /\.(jsx?|tsx?|mjs)$/i.test(n));
  const allCode = codeNames.map((n) => kept[n]).join("\n");
  const cssAll = Object.keys(kept).filter((n) => /\.css$/i.test(n)).map((n) => kept[n]).join("\n");

  // The page shell: the project's index.html when there is one.
  let html = typeof files["index.html"] === "string" && /<(html|body|head|div|script)\b/i.test(files["index.html"]) ? files["index.html"] : "";
  const title = String(opts.title || "App").replace(/[<>&]/g, "");
  const entries = [], warnings = [];
  const fileAt = (ref) => { const p = norm34(String(ref).replace(/[?#].*$/, "")); return files[p] != null ? p : files["public/" + p] != null ? "public/" + p : ""; };
  let localScripts = 0;
  if (html) {
    let inline = 0;
    html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (tag, at, body) => {
      const src = attr34("<s " + at + ">", "src"), type = attr34("<s " + at + ">", "type").toLowerCase();
      if (src) {
        if (!localRef(src)) return tag;
        const p = fileAt(src);
        if (!p) { warnings.push("index.html loads " + src + ", which is not in the project"); return ""; }
        localScripts++;
        if (type === "module" || /\.(jsx|tsx?|mjs)$/i.test(p)) { entries.push(p); return ""; }
        return "<script>" + String(files[p]).replace(/<\/script/gi, "<\\/script") + "\n</script>";
      }
      if (type === "module" && /\b(import|export)\b/.test(body)) { const p = "__inline" + (++inline) + ".js"; kept[p] = body; entries.push(p); localScripts++; return ""; }
      return tag;
    });
    html = html.replace(/<link\b[^>]*>/gi, (tag) => {
      if (!/\brel\s*=\s*["']?stylesheet/i.test(tag)) return /\brel\s*=\s*["']?(modulepreload|icon)/i.test(tag) && localRef(attr34(tag, "href")) ? "" : tag;
      const href = attr34(tag, "href");
      if (!localRef(href)) return tag;
      const p = fileAt(href);
      if (!p) { warnings.push("index.html links " + href + ", which is not in the project"); return ""; }
      return "<style data-file=\"" + p + "\">" + String(files[p]).replace(/<\/style/gi, "<\\/style") + "</style>";
    });
    html = html.replace(/(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']+\.svg)\2/gi, (all2, pre, q, ref) => { const p = localRef(ref) ? fileAt(ref) : ""; return p ? pre + q + "data:image/svg+xml;charset=utf-8," + encodeURIComponent(String(files[p])) + q : all2; });
  }
  for (const n of codeNames) {
    const reP = /(?:from\s+|import\s+|require\(\s*)["'](\.{1,2}\/[^"']+\.(?:png|jpe?g|gif|webp|avif|ico|bmp))["']/gi;
    let mp;
    while ((mp = reP.exec(kept[n])) && warnings.length < 6) { const p = norm34(n.replace(/[^\/]*$/, "") + mp[1]); if (files[p] == null) warnings.push(n + " imports the picture " + mp[1] + ", which is not in the project, so a gray placeholder is shown: draw it with inline SVG or CSS, or use an .svg file"); }
  }
  let mount = false;
  if (opts.entry) {

    const e = norm34(opts.entry);
    if (kept[e] == null) return { error: "The entry file " + e + " is not in the project. Files: " + codeNames.slice(0, 30).join(", ") };
    entries.length = 0; entries.push(e);
    mount = /export\s+default/.test(kept[e]) && !/createRoot|\.render\(|\.mount\(|hydrateRoot/.test(kept[e]);
  }
  if (!entries.length && !localScripts) { const e = ENTRIES34.find((n) => kept[n] != null); if (e) entries.push(e); }
  if (!entries.length && !localScripts) { const e = MOUNTS34.find((n) => kept[n] != null); if (e) { entries.push(e); mount = true; } }
  if (!entries.length && !html) return { error: "No entry file found. Add src/main.jsx (or src/main.tsx) that renders the app into #root, or an index.html, then call build_app again. Files in the project: " + (codeNames.slice(0, 30).join(", ") || "none") };

  // Packages: React is pinned to one version for the app and for every package that uses it.
  const usesReact = !!deps.react || /from\s+["']react(-dom)?(\/[\w-]+)?["']/.test(allCode) || (codeNames.some((n) => /\.(jsx|tsx)$/i.test(n)) && !deps.preact);
  let pin = "", jsx = "";
  if (usesReact) {
    let rv = deps.react || "18.3.1";
    if (!/^\d+\.\d+\.\d+/.test(rv)) rv = /^19/.test(rv) ? "19.0.0" : "18.3.1";
    deps.react = rv; deps["react-dom"] = rv;
    pin = "react@" + rv + ",react-dom@" + rv;
  } else if (deps.preact) jsx = "preact";
  let tw = 0;
  const twDep = all.tailwindcss || all["@tailwindcss/vite"] || all["@tailwindcss/postcss"];
  if (twDep) tw = /^[\^~>=\s]*4|^latest$/.test(String(twDep)) || all["@tailwindcss/vite"] ? 4 : 3;
  else if (/@import\s+["']tailwindcss/.test(cssAll)) tw = 4;
  else if (/@tailwind\b|@apply\b/.test(cssAll) || names.some((n) => /(^|\/)tailwind\.config\.[a-z]+$/i.test(n))) tw = 3;
  else if ((allCode.match(/\b(?:px|py|mt|mb|gap|p|m)-\d+\b|\bbg-[a-z]+-\d{2,3}\b|\btext-(?:xs|sm|lg|xl|[2-9]xl)\b/g) || []).length >= 6) tw = 3;
  if (/cdn\.tailwindcss\.com|@tailwindcss\/browser/.test(html)) tw = tw || 3;
  const twTag = !tw || /cdn\.tailwindcss\.com|@tailwindcss\/browser/.test(html) ? "" : tw === 4 ? "<script src=\"https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4\"></script>" : "<script src=\"https://cdn.tailwindcss.com\"></script>";

  const meta = { cdn: opts.cdn || CDN34, entries: entries, mount: mount, deps: deps, pin: pin, jsx: jsx, src: Object.keys(kept).some((n) => n.indexOf("src/") === 0) ? "src" : "", tw: tw };
  const head = "<!-- novion-build 34 -->" + twTag + STYLE34;
  const tail = entries.length
    ? "<div id=\"nv-boot\">Loading\u2026</div><script type=\"application/json\" id=\"nv-files\">" + J(kept) + "</script><script type=\"application/json\" id=\"nv-meta\">" + J(meta) + "</script><script>(" + String(nvLoader34) + ")();</script>"
    : "<script>window.__nvBuild={status:\"ready\",errors:[]};</script>";
  let doc;
  if (html) {
    doc = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : head + html;
    doc = /<\/body\s*>/i.test(doc) ? doc.replace(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i, () => tail + "</body>") : doc + tail;
    if (!/^\s*<!doctype/i.test(doc)) doc = "<!doctype html>" + doc;
  } else {
    doc = "<!doctype html><html lang=\"en\"><head>" + head + "<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>" + title + "</title></head><body><div id=\"root\"></div>" + tail + "</body></html>";
  }
  const imported = new Set();
  const reI = /(?:from\s+|import\s+|import\(\s*|require\(\s*)["']([^"'.\/@][^"']*|@[^"'\/]+\/[^"']+)["']/g;
  let m;
  while ((m = reI.exec(allCode))) { const parts = m[1].split("/"), nm = m[1][0] === "@" ? parts.slice(0, 2).join("/") : parts[0]; if (/^(@[\w.-]+\/)?[\w.-]+$/.test(nm) && !/^(src|components|lib|utils|hooks|pages|assets|styles|store|types)$/.test(nm)) imported.add(nm); }
  return { doc: doc, entries: entries, mount: mount, files: Object.keys(kept).length, kb: Math.round(size / 1000), packages: Array.from(imported).slice(0, 40).map((n) => n + (deps[n] ? "@" + deps[n] : "")), tailwind: tw || undefined, warnings: warnings.length ? warnings : undefined };
}

// The chat's project files: { path: content }, plus the built app's row when there is one.
async function projectOf34(env, user, conv, h) {
  const rows = await h.all(env, "SELECT id, title, type, language, content, updated FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated ASC LIMIT 200", conv.id, user.id);
  const files = {}; let prev = null;
  for (const r of rows) {
    if (isBuild34(r)) { prev = r; continue; }
    const p = safePath(r.title);
    if (p && typeof r.content === "string") files[p] = r.content;
  }
  return { files: files, prev: prev };
}
export async function buildApp34(env, user, conv, a, h) {
  if (!conv || !conv.id) throw new Error("build_app needs a chat that holds the project's files.");
  const pr = await projectOf34(env, user, conv, h);
  const names = Object.keys(pr.files);
  if (!names.length) return { output: { error: "There are no project files in this chat yet. Write them with write_files (package.json, src/main.jsx, src/App.jsx and so on), then call build_app." }, ui: null };
  let root = norm34(String((a && (a.root || a.dir || a.folder)) || ""));
  if (!root && !pr.files["index.html"] && !ENTRIES34.concat(MOUNTS34).some((n) => pr.files[n] != null)) {
    const dirs = Array.from(new Set(names.map((n) => (/^(.+?)\/(index\.html|src\/(main|index|App)\.[jt]sx?)$/.exec(n) || [])[1]).filter(Boolean))).sort((x, y) => x.length - y.length);
    if (dirs.length) root = dirs[0];
  }
  let files = pr.files;
  if (root) { files = {}; for (const n of names) if (n.indexOf(root + "/") === 0) files[n.slice(root.length + 1)] = pr.files[n]; if (!Object.keys(files).length) return { output: { error: "There are no files under " + root + "/ in this chat." }, ui: null }; }
  let name = String((a && a.title) || "").trim().slice(0, 80);
  if (!name && pr.prev) name = String(pr.prev.title || "");
  if (!name) { try { name = String(JSON.parse(files["package.json"] || "{}").name || "").replace(/^@[^\/]+\//, "").replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase()).trim(); } catch (e) {} }
  if (!name || safePath(name)) name = (name ? name.replace(/\.[A-Za-z0-9]+$/, "") + " " : "") + "App";
  const built = buildDoc34(files, { title: name, entry: a && a.entry });
  if (built.error) return { output: { built: false, error: built.error }, ui: null };
  try { await h.emit({ type: "status", text: "Building the app\u2026" }); } catch (e) {}
  const r = pr.prev
    ? await h.update({ artifact_id: pr.prev.id, content: built.doc, title: a && a.title ? name : undefined, _b34: true })
    : await h.create({ title: name, type: "html", language: BUILD_LANG34, content: built.doc });
  const o = (r && r.output) || {};
  if (o.error) return { output: { built: false, error: o.error }, ui: null };
  if (!pr.prev && o.artifact_id) await h.run(env, "UPDATE artifacts SET language = ? WHERE id = ? AND user_id = ? AND type = 'html'", BUILD_LANG34, o.artifact_id, user.id).catch(() => {});
  if (pr.prev) await h.run(env, "DELETE FROM artifact_versions WHERE artifact_id = ? AND id NOT IN (SELECT id FROM artifact_versions WHERE artifact_id = ? ORDER BY id DESC LIMIT 3)", pr.prev.id, pr.prev.id).catch(() => {});
  const out = { built: true, app: name, artifact_id: o.artifact_id, entry: built.entries.join(", ") || "index.html", files: built.files, source_kb: built.kb, packages: built.packages, tailwind: built.tailwind, warnings: built.warnings };
  for (const k of ["preview_check", "preview_errors", "preview_skipped", "phone_problem", "live_problem"]) if (o[k]) out[k] = o[k];
  out.note = out.preview_errors
    ? "The app was built, but it failed when it ran in a real browser. The errors name the source file and line. Fix the source files with edit_files, then call build_app again. Never edit the built app itself."
    : out.preview_skipped
      ? "The app was built and is shown to the user, but the browser check did not run this time, so say it was built and not yet verified."
      : out.preview_check
        ? "The app was built, ran in a real browser without errors and is shown to the user as a live app they can publish. After any change to the source files call build_app again. Never edit the built app itself."
        : "The app was built and is shown to the user as a live app. It was not run in a browser check this time, so do not say it was tested. After any change to the source files call build_app again.";
  return { output: out, ui: r && r.ui ? r.ui : null };
}
// After write_files / edit_files in a chat that has a built app: remind that the app must be rebuilt.
export async function remind34(env, user, conv, r, h) {
  try {
    if (!conv || !conv.id || !r || !r.output || r.output.error) return r;
    const b = await h.one(env, "SELECT id FROM artifacts WHERE conv_id = ? AND user_id = ? AND type = 'html' AND language = ? LIMIT 1", conv.id, user.id, BUILD_LANG34);
    if (b) r.output.note = String(r.output.note || "").replace(/ ?Run the project with run_project to prove it (still )?works\.?/, "") + " This chat has a built app: call build_app now so the app the user sees has these changes.";
  } catch (e) {}
  return r;
}
// Before a reply ends: source files changed after the last build.
export async function staleBuild34(env, userId, convId, all) {
  const rows = await all(env, "SELECT title, type, language, updated FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated DESC LIMIT 200", convId, userId);
  const b = rows.find(isBuild34);
  if (!b) return "";
  const newer = rows.filter((x) => !isBuild34(x) && Number(x.updated) > Number(b.updated) && KEEP34.test(String(x.title || "")) && !SKIP34.test(String(x.title || "")) && safePath(x.title));
  if (!newer.length) return "";
  return "You changed " + newer.slice(0, 4).map((x) => x.title).join(", ") + " after the app was last built, so the app the user sees is out of date. Call build_app now, fix anything it reports, then give your reply.";
}

// ---------------------------------------------------------------------------------------------------------------------
// Project map: what is inside each file, so the model knows the whole project without reading every file.
// ---------------------------------------------------------------------------------------------------------------------
const SYM34 = [
  [/\.(jsx?|tsx?|mjs|cjs)$/i, /^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*(\([^)\n]{0,70}\)?)|^(?:export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)|^export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)|^(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)|^const\s+([A-Z][\w$]*)\s*=\s*(?:\(|async\b|function\b|React\.|memo\(|forwardRef\()/gm],
  [/\.py$/i, /^(?:async\s+)?def\s+([A-Za-z_]\w*)\s*(\([^)\n]{0,70}\)?)|^class\s+([A-Za-z_]\w*)|^    (?:async\s+)?def\s+([A-Za-z]\w*)\s*\(/gm],
  [/\.go$/i, /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*(\([^)\n]{0,70}\)?)|^type\s+([A-Za-z_]\w*)\s+(?:struct|interface)/gm],
  [/\.rs$/i, /^\s*(?:pub(?:\([a-z]+\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)\s*(\([^)\n]{0,70}\)?)|^(?:pub(?:\([a-z]+\))?\s+)?(?:struct|enum|trait)\s+([A-Za-z_]\w*)/gm],
  [/\.(java|kt|cs|swift|php|rb|c|h|cpp|cc|hpp)$/i, /^\s*(?:(?:public|private|protected|internal|static|final|abstract|open|data|sealed)\s+)*(?:class|interface|enum|struct|record|object|module)\s+([A-Za-z_]\w*)|^\s*(?:(?:public|private|protected|static|override|suspend)\s+)*(?:def|fun|func|function)\s+([A-Za-z_]\w*[?!]?)\s*(\([^)\n]{0,70}\)?)?/gm]
];
export function symbols34(path, content) {
  const row = SYM34.find((x) => x[0].test(path));
  if (!row) return [];
  const re = new RegExp(row[1].source, "gm"), out = [], seen = new Set();
  let m, guard = 0;
  while ((m = re.exec(content)) && guard++ < 400) {
    if (m[0] === "") { re.lastIndex++; continue; }
    let name = "", args = "";
    for (let i = 1; i < m.length; i++) { if (m[i] == null) continue; if (m[i][0] === "(") args = m[i]; else if (!name) name = m[i]; }
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name + (args ? (/\)$/.test(args) ? args : args + "\u2026)") : ""));
    if (out.length >= 14) break;
  }
  return out;
}
// arts: rows with title, type, language, content (newest first). Returns "" when the chat is not a multi-file project.
export function projectMap34(arts, budget) {
  const rows = (arts || []).filter((x) => x && !isBuild34(x) && safePath(x.title) && typeof x.content === "string").sort((p, q) => String(p.title).localeCompare(String(q.title)));
  if (rows.filter((x) => SYM34.some((s) => s[0].test(x.title))).length < 2) return "";
  let left = budget || 6500;
  const lines = [];
  for (const x of rows) {
    const n = x.content ? x.content.split("\n").length - (/\n$/.test(x.content) ? 1 : 0) : 0;
    let line = "- " + x.title + " (" + n + " lines)";
    const syms = left > 600 ? symbols34(x.title, x.content.length > 200000 ? x.content.slice(0, 200000) : x.content) : [];
    if (syms.length) line += ": " + syms.join(", ");
    if (line.length > 420) line = line.slice(0, 419) + "\u2026";
    left -= line.length + 1;
    if (left < 0) { lines.push("- \u2026and " + (rows.length - lines.length) + " more files (read_artifact with no arguments lists them)"); break; }
    lines.push(line);
  }
  return "Project map (every file with what it defines; read a file with read_artifact before you change it, and import only names that exist here):\n" + lines.join("\n");
}

// ---------------------------------------------------------------------------------------------------------------------
// github_import: one request for the repository's tarball, unpacked here.
// ---------------------------------------------------------------------------------------------------------------------
const TEXT34 = /\.(js|jsx|ts|tsx|mjs|cjs|py|go|rs|java|kt|kts|swift|c|h|cpp|cc|cxx|hpp|cs|rb|php|lua|pl|sh|bash|zsh|sql|html?|css|scss|sass|less|json|ya?ml|toml|ini|cfg|conf|md|txt|svg|xml|vue|svelte|astro|graphql|gql|proto|gradle|ex|exs|erl|hs|scala|dart|zig|nim|r|jl|tf|env\.example|gitignore|dockerignore|editorconfig|csv)$/i;
const BARE34 = /(^|\/)(Makefile|Dockerfile|Procfile|Gemfile|Rakefile|Justfile|LICENSE|README)$/;
const DROP34 = /(^|\/)(node_modules|vendor|dist|build|out|target|coverage|__pycache__|\.git|\.next|\.nuxt|\.venv|venv|\.idea|\.vscode|bower_components|Pods)\/|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|Pipfile\.lock|composer\.lock|go\.sum|Gemfile\.lock)$|\.(min\.(js|css)|map|snap|lock)$/i;
export function parseRepo34(a) {
  let s = String((a && (a.repo || a.url || a.repository)) || "").trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  const parts = s.split("/").filter(Boolean);
  let owner = parts[0] || "", repo = String(parts[1] || "").replace(/\.git$/i, ""), ref = String((a && (a.ref || a.branch || a.tag)) || "").trim(), path = String((a && (a.path || a.folder || a.dir)) || "").trim();
  if ((parts[2] === "tree" || parts[2] === "blob") && parts[3]) { if (!ref) ref = parts[3]; if (!path && parts.length > 4) path = parts.slice(4).join("/"); }
  path = norm34(path);
  if (!/^[\w.-]{1,100}$/.test(owner) || !/^[\w.-]{1,100}$/.test(repo) || (ref && !/^[\w.\/-]{1,200}$/.test(ref)) || /\.\./.test(ref)) return null;
  return { owner: owner, repo: repo, ref: ref, path: path };
}
// bytes: the whole (uncompressed) tar. Returns [{ path, bytes }] for regular files, with pax and GNU long names handled.
export function untar34(bytes) {
  const out = [], dec = new TextDecoder();
  const str = (o, n) => { let e = o; const end = o + n; while (e < end && bytes[e] !== 0) e++; return dec.decode(bytes.subarray(o, e)); };
  let off = 0, longName = null;
  while (off + 512 <= bytes.length) {
    if (bytes[off] === 0) break;
    const size = parseInt(str(off + 124, 12).trim() || "0", 8) || 0, type = String.fromCharCode(bytes[off + 156] || 48);
    let name = str(off, 100);
    const prefix = str(off + 257, 5) === "ustar" ? str(off + 345, 155) : "";
    if (prefix) name = prefix + "/" + name;
    const start = off + 512, end = start + size;
    off = start + Math.ceil(size / 512) * 512;
    if (end > bytes.length) break;
    if (type === "L") { longName = str(start, size); continue; }
    if (type === "x") { const m = /(?:^|\n)\d+ path=([^\n]+)\n/.exec(dec.decode(bytes.subarray(start, end))); if (m) longName = m[1]; continue; }
    if (type === "g") continue;
    const full = longName || name; longName = null;
    if (type !== "0" && type !== "\u0000") continue;
    out.push({ path: full, bytes: bytes.subarray(start, end) });
  }
  return out;
}
function score34(p) {
  const depth = p.split("/").length - 1;
  let s = depth * 2;
  if (depth === 0 && /^(package\.json|pyproject\.toml|requirements\.txt|go\.mod|Cargo\.toml|Makefile|README(\.md)?|index\.html|tsconfig\.json|NOVION\.md|CLAUDE\.md|AGENTS\.md)$/i.test(p)) s -= 10;
  if (/^(src|lib|app|cmd|pkg|internal)\//.test(p)) s -= 2;
  if (/(^|\/)(tests?|__tests__|spec|e2e)\/|\.(test|spec)\.|_test\./i.test(p)) s += 4;
  if (/(^|\/)(docs?|examples?|samples?|fixtures|\.github)\//i.test(p) || (/\.md$/i.test(p) && depth > 0)) s += 6;
  return s;
}
// Chooses which of a repository's files to bring in. entries: [{ path, bytes }] with the archive's top folder still on.
export function pickFiles34(entries, sub) {
  const cand = []; let other = 0, big = 0;
  for (const e of entries) {
    let p = e.path.replace(/^[^\/]+\//, "");
    if (!p || /\/$/.test(p)) continue;
    if (sub) { if (p.indexOf(sub + "/") !== 0) continue; p = p.slice(sub.length + 1); }
    if (DROP34.test(p) || !(TEXT34.test(p) || BARE34.test(p)) || !safePath(p)) { other++; continue; }
    if (e.bytes.length > 100000) { big++; continue; }
    if (!e.bytes.length) continue;
    let bin = false; const lim = Math.min(e.bytes.length, 4000);
    for (let i = 0; i < lim; i++) if (e.bytes[i] === 0) { bin = true; break; }
    if (bin) { other++; continue; }
    cand.push({ path: p, bytes: e.bytes, s: score34(p) });
  }
  cand.sort((x, y) => x.s - y.s || (x.path < y.path ? -1 : 1));
  const picked = []; let total = 0, over = 0;
  const dec = new TextDecoder();
  for (const c of cand) {
    if (picked.length >= 80 || total + c.bytes.length > 450000) { over++; continue; }
    const text = dec.decode(c.bytes);
    if (!text.trim()) continue;
    picked.push({ path: c.path, content: text }); total += c.bytes.length;
  }
  picked.sort((x, y) => (x.path < y.path ? -1 : 1));
  return { files: picked, kb: Math.round(total / 1000), skipped_other: other, skipped_large: big, left_out: over };
}
async function saveMany34(env, user, conv, list, emit, h) {
  await h.run(env, "CREATE TABLE IF NOT EXISTS artifact_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, artifact_id TEXT, user_id TEXT, version INTEGER, content TEXT, created INTEGER)").catch(() => {});
  const have = new Map((await h.all(env, "SELECT id, title, type, language, version, content FROM artifacts WHERE conv_id = ? AND user_id = ? ORDER BY updated ASC LIMIT 400", conv.id, user.id)).map((r) => [r.title, r]));
  const stmts = [], arts = [];
  let t = now(), created = 0, updated = 0;
  for (const f of list) {
    const cur = have.get(f.path), kind = fileKind(f.path, f.content);
    t++;
    if (cur && String(cur.content || "") === f.content) continue;
    if (cur) {
      stmts.push({ w: String(cur.content || "").length + f.content.length, q: [env.DB.prepare("INSERT INTO artifact_versions (artifact_id, user_id, version, content, created) VALUES (?, ?, ?, ?, ?)").bind(cur.id, user.id, cur.version || 1, cur.content || "", t), env.DB.prepare("UPDATE artifacts SET content = ?, version = version + 1, updated = ? WHERE id = ?").bind(f.content, t, cur.id)] });
      arts.push({ id: cur.id, title: f.path, type: cur.type, language: cur.language || kind.language, content: f.content, version: (cur.version || 1) + 1 }); updated++;
    } else {
      const id = uid("a");
      stmts.push({ w: f.content.length, q: [env.DB.prepare("INSERT INTO artifacts (id, user_id, conv_id, title, type, language, content, version, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)").bind(id, user.id, conv.id, f.path, kind.type, kind.language, f.content, t, t)] });
      arts.push({ id: id, title: f.path, type: kind.type, language: kind.language, content: f.content, version: 1 }); created++;
    }
  }
  let batch = [], weight = 0;
  const flush = async () => { if (batch.length) { await env.DB.batch(batch); batch = []; weight = 0; } };
  for (const s of stmts) { if (batch.length && (weight + s.w > 300000 || batch.length + s.q.length > 40)) await flush(); for (const q of s.q) batch.push(q); weight += s.w; }
  await flush();
  for (const art of arts) { try { await emit({ type: "artifact", artifact: art }); } catch (e) {} }
  return { created: created, updated: updated, first: arts[0] || null };
}
export async function githubImport34(env, user, conv, a, h) {
  if (!conv || !conv.id) throw new Error("github_import needs a chat to put the files in.");
  const rp = parseRepo34(a);
  if (!rp) return { output: { error: "Give repo as owner/name or a github.com link, for example vitejs/vite or https://github.com/owner/name/tree/main/examples/app." }, ui: null };
  try { await h.emit({ type: "status", text: "Getting " + rp.owner + "/" + rp.repo + " from GitHub\u2026" }); } catch (e) {}
  const url = "https://codeload.github.com/" + rp.owner + "/" + rp.repo + "/tar.gz/" + (rp.ref ? rp.ref.split("/").map(encodeURIComponent).join("/") : "HEAD");
  const res = await fetch(url, { headers: { "user-agent": "Novion/2.0 (+https://novion.currentflo.com)" }, redirect: "follow", signal: AbortSignal.timeout(25000) });
  if (res.status === 404) return { output: { error: "GitHub has no public repository " + rp.owner + "/" + rp.repo + (rp.ref ? " at " + rp.ref : "") + ". Check the name and branch. A private repository cannot be imported this way: connect GitHub in Pipelines and read its files with the connector." }, ui: null };
  if (!res.ok || !res.body) return { output: { error: "GitHub answered " + res.status + " for that repository. Try again in a minute." }, ui: null };
  const CAP = 16000000, chunks = []; let n = 0, cut = false;
  const reader = res.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  for (;;) {
    const x = await reader.read();
    if (x.done) break;
    chunks.push(x.value); n += x.value.length;
    if (n > CAP) { cut = true; try { await reader.cancel(); } catch (e) {} break; }
  }
  const all = new Uint8Array(n); let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  const pick = pickFiles34(untar34(all), rp.path);
  if (!pick.files.length) return { output: { error: "No source files were found" + (rp.path ? " under " + rp.path : "") + " in " + rp.owner + "/" + rp.repo + (cut ? " within its first 16 MB" : "") + ". Check the path, or import a different folder." }, ui: null };
  const saved = await saveMany34(env, user, conv, pick.files, h.emit, h);
  const map = projectMap34(pick.files.map((f) => ({ title: f.path, type: "code", content: f.content })), 3500);
  const out = { imported: pick.files.length, repo: rp.owner + "/" + rp.repo, ref: rp.ref || "default branch", folder: rp.path || undefined, kb: pick.kb, new_files: saved.created, updated_files: saved.updated, files: map ? undefined : pick.files.map((f) => f.path), project_map: map || undefined };
  const notes = [];
  if (pick.left_out) notes.push(pick.left_out + " more source files did not fit (80 files and 450 KB at most): import one folder with path to get the part you need");
  if (pick.skipped_large) notes.push(pick.skipped_large + " files over 100 KB were skipped");
  if (cut) notes.push("the repository is large, so only its first 16 MB was read");
  out.note = "The files are in this chat now. Read the ones you need with read_artifact before changing them; run_project runs the tests, and build_app shows a web app." + (notes.length ? " Note: " + notes.join("; ") + "." : "");
  return { output: out, ui: saved.first ? { artifact: { id: saved.first.id, title: saved.first.title, type: saved.first.type } } : null };
}

// ---------------------------------------------------------------------------------------------------------------------
// The source files inside a built app: for Remix (the copy gets the files, not only the page) and for the Explore check.
// ---------------------------------------------------------------------------------------------------------------------
export function unpack34(doc) {
  const s = String(doc || "");
  if (s.indexOf("<!-- novion-build") < 0) return null;
  const m = /<script type="application\/json" id="nv-files">([\s\S]*?)<\/script>/.exec(s);
  if (!m) return null;
  let files;
  try { files = JSON.parse(m[1]); } catch (e) { return null; }
  const out = [];
  for (const p of Object.keys(files || {})) {
    if (/^__inline\d+\.js$/.test(p) || !safePath(p) || typeof files[p] !== "string") continue;
    const k = fileKind(p, files[p]);
    out.push({ path: p, content: files[p], type: k.type, language: k.language });
  }
  return out.length ? out : null;
}
export function sourceText34(doc) {
  const f = unpack34(doc);
  return f ? f.filter((x) => /\.(jsx?|tsx?|html?)$/i.test(x.path)).map((x) => "// " + x.path + "\n" + x.content).join("\n\n") : "";
}
// After a built app was copied into a new chat: add its source files there and mark the copy as a built app.
export async function remixSources34(env, user, convId, appId, doc, t) {
  const files = unpack34(doc);
  if (!files) return 0;
  let batch = [], weight = 0;
  for (const f of files) {
    if (batch.length && (weight + f.content.length > 300000 || batch.length >= 40)) { await env.DB.batch(batch); batch = []; weight = 0; }
    batch.push(env.DB.prepare("INSERT INTO artifacts (id, user_id, conv_id, title, type, language, content, version, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)").bind(uid("a"), user.id, convId, f.path, f.type, f.language, f.content, t, t));
    weight += f.content.length;
  }
  batch.push(env.DB.prepare("UPDATE artifacts SET language = ? WHERE id = ? AND user_id = ?").bind(BUILD_LANG34, appId, user.id));
  await env.DB.batch(batch);
  return files.length;
}

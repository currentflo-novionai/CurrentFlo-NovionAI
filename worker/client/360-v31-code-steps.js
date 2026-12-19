// ------------------------------------------------------------------ Novion v31 (2026-12-18): code steps shown the way Claude Code shows them.
// Writing a file shows the file with line numbers, an edit shows the diff (red and green lines, +added −removed), a run shows the
// command and its output like a terminal with a pass or fail mark, and a read shows what was read. The labels say what happened.
var CODE31 = /^(write_files|edit_files|run_project|read_artifact|project_files|run_code|create_artifact|update_artifact|device_write|device_edit|device_multi_edit|device_bash|device_read|device_read_many|device_check)$/;
function lines31(s) { s = String(s == null ? "" : s); if (s.slice(-1) === "\n") s = s.slice(0, -1); return s === "" ? [] : s.split("\n"); }
function plural31(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
function base31(p) { p = String(p || ""); return p.length <= 40 ? p : "…" + p.slice(-38); }
function uniq31(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
// Line diff (longest common subsequence) for an edit's old and new text; past 400 lines it just shows removed then added.
function diff31(a, b) {
  var A = lines31(a), B = lines31(b), n = A.length, m = B.length, out = [];
  if (n * m > 160000) { A.forEach(function (l) { out.push(["-", l]); }); B.forEach(function (l) { out.push(["+", l]); }); return out; }
  var T = [], i, j;
  for (i = 0; i <= n; i++) { T.push(new Array(m + 1).fill(0)); }
  for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) T[i][j] = A[i] === B[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  i = 0; j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { out.push([" ", A[i]]); i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) { out.push(["-", A[i]]); i++; } else { out.push(["+", B[j]]); j++; } }
  while (i < n) out.push(["-", A[i++]]);
  while (j < m) out.push(["+", B[j++]]);
  return out;
}
// The edits a tool call makes, as [{file, old, new, whole}] whatever tool made them.
function edits31(t) {
  var i = t.input || {}, n = t.name, out = [];
  var add = function (file, o, nw, whole) { out.push({ file: String(file || "file"), old: o == null ? "" : String(o), "new": nw == null ? "" : String(nw), whole: !!whole }); };
  if (n === "edit_files") (Array.isArray(i.edits) ? i.edits : []).forEach(function (e) { if (!e) return; var f = e.file || e.path || e.title; if (e.content != null && e.old_str == null) add(f, "", e.content, true); else add(f, e.old_str != null ? e.old_str : e.old, e.new_str != null ? e.new_str : e["new"]); });
  else if (n === "update_artifact") { var f = i.title || i.file || (S.artifacts && i.artifact_id && S.artifacts[i.artifact_id] && S.artifacts[i.artifact_id].title) || "the file"; if (Array.isArray(i.edits)) i.edits.forEach(function (e) { if (e) add(f, e.old_str, e.new_str); }); else if (i.old_str != null) add(f, i.old_str, i.new_str); else if (i.content != null) add(f, "", i.content, true); }
  else if (n === "device_edit") add(i.path, i.old_string, i.new_string);
  else if (n === "device_multi_edit") (Array.isArray(i.edits) ? i.edits : []).forEach(function (e) { if (!e) return; if (e.content != null && e.old_string == null) add(e.path, "", e.content, true); else add(e.path, e.old_string, e.new_string); });
  return out;
}
function writes31(t) {
  var i = t.input || {}, n = t.name;
  if (n === "write_files") return (Array.isArray(i.files) ? i.files : []).filter(Boolean).map(function (f) { return { file: String(f.path || f.title || "file"), content: String(f.content || "") }; });
  if (n === "device_write") return [{ file: String(i.path || "file"), content: String(i.content || "") }];
  if (n === "create_artifact" && i.content && !/^(html|react)$/.test(String(i.type || ""))) return [{ file: String(i.title || "file"), content: String(i.content) }];
  return [];
}
function counts31(t) {
  var a = 0, d = 0;
  edits31(t).forEach(function (e) { diff31(e.old, e["new"]).forEach(function (x) { if (x[0] === "+") a++; else if (x[0] === "-") d++; }); });
  return { a: a, d: d };
}
function cmds31(t) {
  var i = t.input || {};
  if (t.name === "run_project") return (Array.isArray(i.commands) ? i.commands : [i.commands]).filter(Boolean).map(String);
  if (t.name === "device_bash") return [String(i.command || "")];
  if (t.name === "device_check") return ["checks" + (i.only && i.only !== "all" ? " (" + i.only + ")" : "")];
  if (t.name === "run_code") return [String(i.language || "python")];
  return [];
}
// Labels in plain words, the way Claude Code reports each step.
var _stepInfo31 = stepInfo;
stepInfo = function (t) {
  var n = t.name || "", i = t.input || {};
  var R = function (ed, sub, group, ing) { return { ed: ed, ing: ing + "…", sub: sub || "", group: group, app: "" }; };
  if (n === "write_files") { var w = writes31(t), fl = w.map(function (x) { return x.file; }), ln = w.reduce(function (s, x) { return s + lines31(x.content).length; }, 0); return R(fl.length === 1 ? "Wrote " + base31(fl[0]) : "Wrote " + plural31(fl.length, "file"), plural31(ln, "line") + (fl.length > 1 ? " · " + fl.slice(0, 4).join(", ") + (fl.length > 4 ? "…" : "") : ""), "f31:write", fl.length === 1 ? "Writing " + base31(fl[0]) : "Writing " + plural31(fl.length, "file")); }
  if (n === "edit_files" || n === "update_artifact" || n === "device_edit" || n === "device_multi_edit") {
    var ef = uniq31(edits31(t).map(function (e) { return e.file; })), c = counts31(t);
    return R(ef.length === 1 ? "Edited " + base31(ef[0]) : "Edited " + plural31(ef.length || 1, "file"), "+" + c.a + " −" + c.d + (ef.length > 1 ? " · " + ef.slice(0, 4).join(", ") : ""), "f31:edit", ef.length === 1 ? "Editing " + base31(ef[0]) : "Editing " + plural31(ef.length || 1, "file"));
  }
  if (n === "run_project" || n === "device_bash") { var cs = cmds31(t), first = stepShort(cs[0] || "the project", 90); return R("Ran " + first + (cs.length > 1 ? " and " + plural31(cs.length - 1, "more command") : ""), n === "device_bash" && i.device ? "on " + stepShort(i.device, 30) : "", "f31:run", "Running " + first); }
  if (n === "device_check") return R("Ran the project's checks" + (i.only && i.only !== "all" ? " (" + i.only + ")" : ""), "", "f31:run", "Running the project's checks");
  if (n === "run_code") { var lg = String(i.language || "python"); lg = lg.charAt(0).toUpperCase() + lg.slice(1); return R("Ran " + lg, stepShort(String(i.code || "").split("\n").filter(function (l) { return l.trim() && !/^\s*(import|from|#include|using|package)\b/.test(l); })[0] || "", 70), "f31:run", "Running " + lg); }
  if (n === "read_artifact") {
    if (i.search || i.query) return R("Searched the files for “" + stepShort(i.search || i.query, 50) + "”", "", "f31:read", "Searching the files");
    var rf = Array.isArray(i.files) ? i.files : null;
    if (rf) return R(rf.length === 1 && rf[0] !== "*" ? "Read " + base31(rf[0]) : rf[0] === "*" ? "Read every file" : "Read " + plural31(rf.length, "file"), rf.length > 1 ? rf.slice(0, 5).join(", ") : "", "f31:read", "Reading");
    if (!i.title && !i.artifact_id) return R("Listed the project's files", "", "f31:read", "Listing the files");
    return R("Read " + base31(i.title || "the file"), i.from_line ? "lines " + i.from_line + "–" + (i.to_line || "end") : "", "f31:read", "Reading " + base31(i.title || "the file"));
  }
  if (n === "device_read") return R("Read " + base31(i.path), i.offset ? "from line " + i.offset : "", "f31:read", "Reading " + base31(i.path));
  if (n === "device_read_many") { var dp = Array.isArray(i.paths) ? i.paths : []; return R(dp.length === 1 ? "Read " + base31(dp[0]) : "Read " + plural31(dp.length, "file"), dp.slice(0, 5).join(", "), "f31:read", "Reading"); }
  if (n === "project_files") { var ac = String(i.action || ""); if (ac === "zip") return R("Packed the project as a .zip", "", "f31:zip", "Packing the project"); if (ac === "restore") return R("Restored " + base31(i.file) + (i.version ? " to version " + i.version : ""), "", "f31:edit", "Restoring " + base31(i.file)); return R("Checked the history of " + base31(i.file), "", "f31:read", "Checking the history"); }
  if (n === "device_write") { var dw = lines31(i.content).length; return R("Wrote " + base31(i.path), plural31(dw, "line"), "f31:write", "Writing " + base31(i.path)); }
  return _stepInfo31(t);
};
// v34: building a multi-file app and importing a repository, in plain words.
var _stepInfo34 = stepInfo;
stepInfo = function (t) {
  var n = t.name || "", i = t.input || {};
  if (n === "build_app") return { ed: "Built the app" + (i.title ? " \u201c" + stepShort(i.title, 40) + "\u201d" : ""), ing: "Building the app\u2026", sub: "", group: "build34", app: "" };
  if (n === "github_import") { var rp34 = stepShort(String(i.repo || "the repository").replace(/^https?:\/\/(www\.)?github\.com\//, ""), 50); return { ed: "Imported " + rp34 + " from GitHub", ing: "Getting " + rp34 + " from GitHub\u2026", sub: i.path ? "folder " + stepShort(i.path, 40) : "", group: "import34:" + rp34, app: "" }; }
  return _stepInfo34(t);
};
// One-line summaries for each kind of step ("Wrote 2 files and ran the tests").

var _stepGroups31 = stepGroups;
stepGroups = function (all) {
  var order = [], by = {};
  all.forEach(function (x) { var k = String(x.info.group || ""); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(x); });
  var out = [];
  order.forEach(function (k) {
    var G = by[k];
    if (k.indexOf("f31:") !== 0) { var o = _stepGroups31(G); if (o && o[0]) out.push(o[0]); return; }
    var bad = G.filter(function (x) { return x.done && !x.ok; }).length, files = [], long = "", short = "", subs = [];
    G.forEach(function (x) { var t = x.t || {}; (k === "f31:edit" ? edits31(t).map(function (e) { return e.file; }) : k === "f31:write" ? writes31(t).map(function (w) { return w.file; }) : []).forEach(function (f) { if (files.indexOf(f) < 0) files.push(f); }); });
    if (k === "f31:write") { long = files.length === 1 ? "Wrote " + files[0] : "Wrote " + plural31(files.length || G.length, "file"); subs = files.length > 1 ? files : []; short = files.length === 1 ? "wrote " + base31(files[0]) : "wrote " + plural31(files.length || G.length, "file"); }
    else if (k === "f31:edit") { var A = 0, D = 0; G.forEach(function (x) { var c = counts31(x.t || {}); A += c.a; D += c.d; }); long = (files.length === 1 ? "Edited " + files[0] : "Edited " + plural31(files.length || G.length, "file")) + " (+" + A + " −" + D + ")"; subs = files.length > 1 ? files : []; short = files.length === 1 ? "edited " + base31(files[0]) : "edited " + plural31(files.length || G.length, "file"); }
    else if (k === "f31:run") { var cs = []; G.forEach(function (x) { cmds31(x.t || {}).forEach(function (c) { cs.push(c); }); }); var tests = cs.some(function (c) { return /test|pytest|check|spec|cargo test|go test/i.test(c); }); long = "Ran " + plural31(cs.length || G.length, "command"); subs = uniq31(cs).slice(0, 6); short = tests ? (bad ? "ran the tests" : "ran the tests") : cs.length === 1 ? "ran " + stepShort(cs[0], 40) : "ran " + plural31(cs.length || G.length, "command"); }
    else if (k === "f31:read") { long = G.length === 1 ? G[0].info.ed : "Read the project (" + G.length + " steps)"; subs = G.length === 1 ? [] : G.map(function (x) { return x.info.ed; }).slice(0, 6); short = G.length === 1 ? G[0].info.ed.charAt(0).toLowerCase() + G[0].info.ed.slice(1) : "read the project"; }
    else { long = G[0].info.ed; short = long.charAt(0).toLowerCase() + long.slice(1); }
    out.push({ long: long, short: short, subs: subs.slice(0, 6), bad: bad, n: G.length });
  });
  return out;
};

// ---- the step bodies
function codeView31(text, from, max) {
  var L = lines31(text), shown = L.slice(0, max || 80), box = h("div", { class: "cv31" });
  shown.forEach(function (l, k) { box.appendChild(h("div", { class: "cl31" }, h("span", { class: "ln31", text: String((from || 1) + k) }), h("span", { class: "lt31", text: l || " " }))); });
  if (L.length > shown.length) box.appendChild(h("div", { class: "more31", text: "… " + plural31(L.length - shown.length, "more line") }));
  return box;
}
function diffView31(e) {
  var D = diff31(e.old, e["new"]), box = h("div", { class: "cv31 diff31" }), keep = [];
  // Show changed lines with up to 3 lines of context around them, like a unified diff.
  D.forEach(function (x, k) { if (x[0] !== " ") for (var q = Math.max(0, k - 3); q <= Math.min(D.length - 1, k + 3); q++) keep[q] = true; });
  var gap = false, shown = 0;
  D.forEach(function (x, k) {
    if (!keep[k] && !e.whole) { gap = true; return; }
    if (shown >= 160) return;
    if (gap && shown) box.appendChild(h("div", { class: "gap31", text: "⋯" }));
    gap = false; shown++;
    box.appendChild(h("div", { class: "cl31 " + (x[0] === "+" ? "add31" : x[0] === "-" ? "del31" : "") }, h("span", { class: "ln31", text: x[0] === " " ? "" : x[0] === "+" ? "+" : "−" }), h("span", { class: "lt31", text: x[1] || " " })));
  });
  if (D.length && shown >= 160) box.appendChild(h("div", { class: "more31", text: "… more changes" }));
  if (!D.length) box.appendChild(h("div", { class: "more31", text: "(no change)" }));
  return box;
}
function fileHead31(name, meta, cls) { return h("div", { class: "fh31" + (cls ? " " + cls : "") }, h("span", { class: "fn31", text: name }), meta ? h("span", { class: "fm31", text: meta }) : null); }
function termView31(cmd, res) {
  var box = h("div", { class: "term31" });
  box.appendChild(h("div", { class: "tc31" }, h("span", { class: "pr31", text: "$" }), h("span", { text: cmd })));
  if (res) {
    var o = String(res.stdout || "") + (res.stderr ? (res.stdout ? "\n" : "") + String(res.stderr) : "");
    if (o.trim()) box.appendChild(h("pre", { class: "to31", text: o.length > 6000 ? o.slice(0, 6000) + "\n…" : o }));
    var ok = res.ok !== false && (res.exit_code == null || res.exit_code === 0);
    box.appendChild(h("div", { class: "tx31 " + (ok ? "ok" : "bad"), text: ok ? "✓ exit 0" + (res.seconds ? " · " + res.seconds + "s" : "") : "✗ exit " + (res.exit_code == null ? "error" : res.exit_code) }));
  }
  return box;
}
function body31(t) {
  var b = h("div", { class: "cb31" }), n = t.name;
  if (/^(edit_files|update_artifact|device_edit|device_multi_edit)$/.test(n)) {
    var byFile = {}, order = [];
    edits31(t).forEach(function (e) { if (!byFile[e.file]) { byFile[e.file] = []; order.push(e.file); } byFile[e.file].push(e); });
    order.forEach(function (f) {
      var a = 0, d = 0; byFile[f].forEach(function (e) { diff31(e.old, e["new"]).forEach(function (x) { if (x[0] === "+") a++; else if (x[0] === "-") d++; }); });
      b.appendChild(fileHead31(f, "+" + a + " −" + d));
      byFile[f].forEach(function (e) { b.appendChild(diffView31(e)); });
    });
  } else if (/^(write_files|device_write|create_artifact)$/.test(n)) {
    writes31(t).forEach(function (w) { b.appendChild(fileHead31(w.file, plural31(lines31(w.content).length, "line"))); b.appendChild(codeView31(w.content, 1, 60)); });
  } else if (n === "run_project" || n === "device_bash" || n === "device_check") {
    b._cmds = cmds31(t); b._terms = b._cmds.map(function (c) { var x = termView31(c, null); b.appendChild(x); return x; });
  } else if (n === "run_code") {
    var i = t.input || {}; b.appendChild(fileHead31(String(i.language || "python"), plural31(lines31(i.code).length, "line"))); b.appendChild(codeView31(i.code, 1, 40)); b._out = h("div"); b.appendChild(b._out);
  } else if (n === "read_artifact" || n === "device_read" || n === "device_read_many" || n === "project_files") {
    b._read = h("div"); b.appendChild(b._read);
  }
  return b;
}
function fill31(s, output) {
  var t = s.t || {}, n = t.name, b = s.b31; if (!b) return;
  var o = null; try { o = JSON.parse(output); } catch (e) { o = null; }
  var errBox = function (msg) { b.appendChild(h("div", { class: "err31", text: msg })); };
  if (!o && output && (n === "run_project" || n === "read_artifact")) { b.appendChild(h("pre", { class: "to31", text: String(output) })); return; }
  if (n === "run_project" && o) {
    var rs = Array.isArray(o.results) ? o.results : [];
    if (rs.length) { b.innerHTML = ""; rs.forEach(function (r) { b.appendChild(termView31(r.command || "", r)); }); }
    else if (o.error) errBox(String(o.error));
    var outT = rs.map(function (r) { return String(r.stdout || "") + String(r.stderr || ""); }).join("\n"), m = /(\d+) passed/.exec(outT), f = /(\d+) failed/.exec(outT);
    if (m || f) s.sub31 = [f && f[1] !== "0" ? f[1] + " failed" : "", m ? m[1] + " passed" : ""].filter(Boolean).join(", ");
    else if (rs.length) s.sub31 = rs.every(function (r) { return r.exit_code === 0; }) ? "all commands succeeded" : "a command failed";
  } else if ((n === "device_bash" || n === "device_check") && b._terms) {
    var txt = output; if (o && typeof o === "object") txt = o.output || o.stdout || o.text || output;
    var code = null; var mm = /exit(?: code)?[: ]+(-?\d+)/i.exec(String(output)); if (mm) code = Number(mm[1]);
    b.innerHTML = ""; b.appendChild(termView31(b._cmds[0] || "", { stdout: String(txt || ""), exit_code: code == null ? (s.ok ? 0 : 1) : code, ok: s.ok }));
  } else if (n === "run_code" && b._out) {
    var so = o ? (o.stdout != null || o.stderr != null ? o : o.result || o) : { stdout: output };
    b._out.appendChild(termView31("run", { stdout: so.stdout || (typeof so === "string" ? so : ""), stderr: so.stderr || so.error || "", exit_code: so.exit_code != null ? so.exit_code : (so.error || so.ok === false ? 1 : 0), ok: !(so.error || so.ok === false) }));
  } else if ((n === "edit_files" || n === "write_files") && o && Array.isArray(o.files)) {
    o.files.forEach(function (r) { if (r && r.saved === false) errBox((r.file || r.path) + ": not saved. " + (r.error || "")); else if (r && (r.code_errors || r.preview_errors)) errBox((r.file || r.path) + ": " + String(JSON.stringify(r.code_errors || r.preview_errors)).slice(0, 500)); });
  } else if (n === "update_artifact" && o && o.error) errBox(String(o.error));
  else if (b._read) {
    if (n === "read_artifact" && o) {
      if (Array.isArray(o.files)) { s.sub31 = plural31(o.files.length, "file") + " · " + o.files.reduce(function (z, f) { return z + (f.lines || lines31(f.content).length); }, 0) + " lines"; o.files.slice(0, 6).forEach(function (f) { b._read.appendChild(fileHead31(f.title || "file", plural31(f.lines || lines31(f.content).length, "line"))); }); }
      else if (Array.isArray(o.matches)) { s.sub31 = o.matches.length + (o.matches.length === 1 ? " match" : " matches"); o.matches.slice(0, 12).forEach(function (x) { b._read.appendChild(h("div", { class: "cl31" }, h("span", { class: "ln31", text: String(x.line || "") }), h("span", { class: "lt31", text: (x.file || x.title || "") + ": " + String(x.text || x.line_text || "").trim() }))); }); }
      else if (o.content != null) { var LL = lines31(o.content).length; s.sub31 = "Read " + plural31(LL, "line"); b._read.appendChild(codeView31(o.content, o.from_line || 1, 30)); }
      else if (o.error) errBox(String(o.error));
    } else if (o && o.error) errBox(String(o.error));
  }
  if (s.sub31 && s.el) { var sb = s.el.querySelector(".lbl .sub"); if (!sb) { sb = h("span", { class: "sub" }); var lb = s.el.querySelector(".lbl"); if (lb) lb.appendChild(sb); } sb.textContent = s.sub31; }
}
var _addStep31 = addStep;
addStep = function (v, t) {
  _addStep31(v, t);
  try {
    var s = v.tools[t.id]; if (!s || !CODE31.test(t.name || "") || !s.el || s.el.tagName !== "DETAILS") return;
    s.el.classList.add("cstep31");
    var sm = s.el.querySelector("summary"), g = s.info && s.info.group, ic = g === "f31:run" ? "term" : g === "f31:read" ? "search" : "file";
    if (sm && sm.children[1] && P[ic]) sm.replaceChild(icon(ic), sm.children[1]);
    Array.prototype.slice.call(s.el.children).forEach(function (c) { if (c.tagName !== "SUMMARY") c.style.display = "none"; });
    s.b31 = body31(t); s.el.appendChild(s.b31);
    if (!s.b31.children.length && !s.b31._read && !s.b31._out && !s.b31._terms) { s.b31.remove(); s.b31 = null; Array.prototype.slice.call(s.el.children).forEach(function (c) { c.style.display = ""; }); s.el.classList.remove("cstep31"); }
  } catch (e) {}
};
var _finishStep31 = finishStep;
finishStep = function (v, id, ok, output, ui, msTaken) {
  _finishStep31(v, id, ok, output, ui, msTaken);
  try { var s = v.tools[id]; if (s && s.b31) fill31(s, output); } catch (e) {}
};

// ------------------------------------------------------------------ artifacts
function openArtifact(id) { S.artView = null;
  var a = S.artifacts[id];
  if (!a || a.content == null) { api("/api/artifacts/" + id).then(function (r) { S.artifacts[id] = r.artifact; openArtifact(id); }).catch(fail); return; }
  S.art = a; S.artTab = a.type === "code" ? "code" : "preview";
  el.shell.classList.add("art-open");
  renderArt();
}
function closeArt() { S.art = null; if (el.shell) el.shell.classList.remove("art-open"); }
function versionMenu(anchor, art) {
  api("/api/artifacts/" + art.id + "/versions").then(function (r) {
    var items = [{ header: "VERSIONS" }, { label: "Version " + art.version + " (latest)", right: !S.artView ? icon("check") : null, fn: function () { S.artView = null; renderArt(); } }];
    (r.versions || []).forEach(function (v) { items.push({ label: "Version " + v.version, sub: ago(v.created), right: S.artView && S.artView.version === v.version ? icon("check") : null, fn: function () { api("/api/artifacts/" + art.id + "/versions/" + v.version).then(function (x) { S.artView = { id: art.id, version: x.version.version, content: x.version.content }; renderArt(); }).catch(fail); } }); });
    if (!(r.versions || []).length) items.push({ label: "Earlier versions will show here after the next edit" });
    menu(anchor, items);
  }).catch(fail);
}
function renderArt() {
  var a0 = S.art; if (!a0) return;
  var a = S.artView && S.artView.id === a0.id ? Object.assign({}, a0, { content: S.artView.content, version: S.artView.version, viewingOld: true }) : a0;
  var tabs = h("div", { class: "tabs" }, h("button", { class: S.artTab === "preview" ? "on" : "", text: "Preview", onclick: function () { S.artTab = "preview"; renderArt(); } }), h("button", { class: S.artTab === "code" ? "on" : "", text: "Code", onclick: function () { S.artTab = "code"; renderArt(); } }));
  var ext = { html: "html", react: "jsx", svg: "svg", markdown: "md", mermaid: "mmd" }[a.type] || extFor(a.language);
  clear(el.art).appendChild(h("div", { class: "head" }, h("b", { text: a.title }), h("button", { class: "badge vbtn", title: "Version history", text: "v" + (a.version || 1) + (a0.version > 1 ? " ▾" : ""), onclick: function (e) { e.stopPropagation(); versionMenu(e.currentTarget, a0); } }), tabs,
    ib("copy", "Copy", function () { copy(a.content); }), ib("down", "Download", function () { download((a.title || "artifact").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + "." + ext, a.type === "html" && /\bnovion\s*\.\s*[a-z]/i.test(a.content) ? alone21(a.content) : a.content); }), ib("x", "Close", closeArt)));
  if (a.viewingOld) el.art.appendChild(h("div", { class: "artold" }, h("span", { text: "Viewing version " + a.version + " of " + a0.version }),
    h("button", { class: "btn small", text: "Restore this version", onclick: function () { var content = a.content; api("/api/artifacts/save", { id: a0.id, content: content }).then(function () { a0.content = content; a0.version = (a0.version || 1) + 1; S.artView = null; toast("Restored as version " + a0.version); renderArt(); }).catch(fail); } }),
    h("button", { class: "btn ghost small", text: "Back to latest", onclick: function () { S.artView = null; renderArt(); } })));
  var view = h("div", { class: "view" });
  if (S.artTab === "code") {
    var ta = h("textarea", { class: "src", spellcheck: "false", value: a.content });
    var saveBtn = h("button", { class: "btn small", text: "Save edits", style: "position:absolute;right:18px;bottom:18px", onclick: function () { a.content = ta.value; api("/api/artifacts/save", { id: a.id, content: a.content }).then(function () { a.version = (a.version || 1) + 1; toast("Saved"); renderArt(); }).catch(fail); } });
    view.style.position = "relative"; view.appendChild(ta); view.appendChild(saveBtn);
  } else if (a.type === "markdown") view.appendChild(h("div", { class: "md mdview", html: md(a.content) }));
  else if (a.type === "code") view.appendChild(h("div", { class: "md mdview", html: md(FENCE + (a.language || "") + "\n" + a.content + "\n" + FENCE) }));
  else {
    var doc = a.content;
    if (a.type === "react") doc = reactDoc(a.content, a0.id);
    if (a.type === "html" && /<html|<head/i.test(doc) && !/name\s*=\s*["']?viewport/i.test(doc)) doc = /<head[^>]*>/i.test(doc) ? doc.replace(/<head[^>]*>/i, function (mm) { return mm + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"; }) : doc;
    if (a.type === "html") doc = /<head[^>]*>/i.test(doc) ? doc.replace(/<head[^>]*>/i, function (mm) { return mm + storageShim(a0.id); }) : storageShim(a0.id) + doc;
    if (a.type === "svg") doc = "<!doctype html><body style=\"margin:0;display:grid;place-items:center;min-height:100vh;background:#fff\">" + a.content + "</body>";
    if (a.type === "mermaid") doc = "<!doctype html><body style=\"margin:0;padding:20px;background:#fff\"><pre class=\"mermaid\">" + esc(a.content) + "</pre><scr" + "ipt type=\"module\">import m from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';m.initialize({startOnLoad:true});</scr" + "ipt></body>";
    view.appendChild(h("iframe", { sandbox: "allow-scripts allow-forms allow-modals allow-popups allow-downloads", srcdoc: doc }));
  }
  el.art.appendChild(view);
}
// A downloaded page keeps working by itself: the kit goes inside it and saves on that device.
function alone21(src) { var s = "<scr" + "ipt>(" + String(novionKit21).trim() + ")(\"file\",{});</scr" + "ipt>", H = /<head[^>]*>/i; return H.test(src) ? src.replace(H, function (m) { return m + s; }) : s + src; }
function artError(msg) {
  if (!el.art || el.art.querySelector(".arterr")) return;
  var a = S.art; if (!a) return;
  var bar = h("div", { class: "arterr" }, h("span", { class: "msg", text: "This preview hit an error: " + msg }),
    h("button", { class: "btn small", text: "Fix it", onclick: function () { if (S.streaming) { toast("Wait for Novion to finish, then tap Fix it"); return; } bar.remove(); send("The \"" + (a.title || "artifact") + "\" preview shows this error:\n" + msg + "\nFind the cause in the current code and fix it with update_artifact. Keep everything else working.", []); } }),
    h("button", { class: "btn ghost small", text: "Dismiss", onclick: function () { bar.remove(); } }));
  var v = el.art.querySelector(".view"); if (v) el.art.insertBefore(bar, v); else el.art.appendChild(bar);
}
function storageShim(id) {
  // v21: window.novion (saved data, forms, leaderboards, rooms, AI) is written once in client/kit.txt and put here by the server.
  var init = "{}";
  try { init = localStorage.getItem("novion_art_" + id) || "{}"; } catch (e) {}
  return "<scr" + "ipt>(function(){var ID=" + JSON.stringify(String(id || "")) + ";var D={};try{D=JSON.parse(" + JSON.stringify(init).replace(/<\//g, "<\\/") + ")||{};}catch(e){}" +
    "function save(){try{parent.postMessage({type:'novion-art-storage',id:ID,data:D},'*');}catch(e){}}" +
    "var NR=0;function rep(m){if(NR++>2)return;try{parent.postMessage({type:'novion-art-error',id:ID,msg:String(m).slice(0,600)},'*');}catch(e){}}window.addEventListener('error',function(e){var m=e.message||'Error';if(m==='Script error.')m='A script or library failed to load or threw an error';rep(m+(e.lineno?' (line '+e.lineno+')':''));});window.addEventListener('unhandledrejection',function(e){var r=e.reason;rep('Unhandled promise rejection: '+((r&&r.message)||r));});" +
    "function mem(p){var d=p?D:{};return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},setItem:function(k,v){d[String(k)]=String(v);if(p)save();},removeItem:function(k){delete d[String(k)];if(p)save();},clear:function(){for(var k in d)delete d[k];if(p)save();},key:function(i){return Object.keys(d)[i]||null;},get length(){return Object.keys(d).length;}};}" +
    "['localStorage','sessionStorage'].forEach(function(n,i){var ok=false;try{window[n].setItem('__t','1');window[n].removeItem('__t');ok=true;}catch(e){}if(!ok){try{Object.defineProperty(window,n,{value:mem(i===0),configurable:true});}catch(e){}}});})();(" + String(novionKit21).trim() + ")(" + JSON.stringify(String(id || "")) + "," + JSON.stringify(typeof NVK21 === "undefined" ? {} : NVK21) + ");</scr" + "ipt>";
}
/*__KIT21__*/
function reactDoc(src, artId) {
  var code = String(src || "");
  var LIBS = { "react": "React", "react-dom": "ReactDOM", "react-dom/client": "ReactDOM", "lucide-react": "LucideReact", "recharts": "Recharts" };
  var name = null, m = code.match(/export\s+default\s+function\s+([A-Za-z_$][\w$]*)/) || code.match(/export\s+default\s+(?:class\s+)?([A-Za-z_$][\w$]*)\s*;?/);
  if (m) name = m[1];
  code = code.replace(/^[ \t]*import\s+([\s\S]+?)\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, function (all, spec, lib) {
    var G = LIBS[lib];
    if (!G) return "/* not available in preview: " + lib + " */";
    var out = [], named = spec.match(/\{([\s\S]*)\}/), star = spec.match(/\*\s+as\s+([A-Za-z_$][\w$]*)/);
    if (star) out.push("const " + star[1] + " = window." + G + ";");
    if (named) out.push("const { " + named[1].split(",").map(function (p) { p = p.trim(); if (!p) return ""; var a = p.split(/\s+as\s+/); return a.length > 1 ? a[0].trim() + ": " + a[1].trim() : p; }).filter(Boolean).join(", ") + " } = window." + G + " || {};");
    var def = spec.replace(/\{[\s\S]*\}/, "").replace(/\*\s+as\s+[A-Za-z_$][\w$]*/, "").replace(/,/g, " ").trim();
    if (def && def !== G) out.push("const " + def + " = window." + G + ";");
    return out.join(" ");
  });
  code = code.replace(/^[ \t]*import\s+['"][^'"]+['"];?[ \t]*$/gm, "");
  code = code.replace(/export\s+default\s+function/, "function").replace(/export\s+default\s+class/, "class").replace(/^[ \t]*export\s+default\s+[A-Za-z_$][\w$]*\s*;?[ \t]*$/m, "").replace(/^([ \t]*)export\s+(const|let|var|function|class)\s/gm, "$1$2 ");
  if (!name) { var f = code.match(/function\s+([A-Z][\w$]*)\s*\(/) || code.match(/(?:const|let|var)\s+([A-Z][\w$]*)\s*=/); name = f ? f[1] : "App"; }
  var needLucide = /window\.LucideReact/.test(code), needCharts = /window\.Recharts/.test(code);
  var S = function (u) { return "<scr" + "ipt" + (u.indexOf("unpkg.com") >= 0 ? " crossorigin=\"anonymous\"" : "") + " src=\"" + u + "\"></scr" + "ipt>"; };
  return "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" + storageShim(artId) +
    "<scr" + "ipt>window.addEventListener('error',function(e){var d=document.getElementById('err');if(d){d.style.display='block';d.textContent='Preview error: '+(e.message||e);}});</scr" + "ipt>" +
    S("https://cdn.tailwindcss.com") +
    S("https://unpkg.com/react@18.3.1/umd/react.production.min.js") +
    S("https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js") +
    "<scr" + "ipt>window.react = window.React;</scr" + "ipt>" +
    (needCharts ? S("https://unpkg.com/prop-types@15.8.1/prop-types.min.js") + S("https://unpkg.com/recharts@2.12.7/umd/Recharts.js") : "") +
    (needLucide ? S("https://unpkg.com/lucide-react@0.395.0/dist/umd/lucide-react.js") : "") +
    S("https://unpkg.com/@babel/standalone@7.25.6/babel.min.js") +
    "<style>body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}#err{display:none;margin:12px;padding:12px;border-radius:8px;background:#fee2e2;color:#991b1b;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap}</style></head><body><div id=\"err\"></div><div id=\"root\"></div>" +
    "<scr" + "ipt type=\"text/babel\" data-presets=\"env,react\">\nconst { useState, useEffect, useRef, useMemo, useCallback, useReducer, useContext, createContext, Fragment } = React;\n{\n" +
    code.replace(/<\/script/gi, "<\\/script") +
    "\n;ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(" + name + "));\n}\n</scr" + "ipt></body></html>";
}
function extFor(lang) { return ({ python: "py", javascript: "js", typescript: "ts", html: "html", css: "css", json: "json", bash: "sh", shell: "sh", sql: "sql", java: "java", go: "go", rust: "rs", ruby: "rb", php: "php", swift: "swift", kotlin: "kt", c: "c", cpp: "cpp", csharp: "cs", yaml: "yml" })[String(lang || "").toLowerCase()] || "txt"; }


// ------------------------------------------------------------------ helpers
var BT = String.fromCharCode(96), FENCE = BT + BT + BT;
function $(s, r) { return (r || document).querySelector(s); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
function h(tag, props) {
  var el = document.createElement(tag);
  props = props || {};
  for (var k in props) {
    var v = props[k];
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "text") el.textContent = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el, c) { if (c == null || c === false) return; if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; } el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }
function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); return el; }

var P = {
  thumbup: "M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z", thumbdown: "M17 14V2M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z",
  plus: "M12 5v14M5 12h14", menu: "M4 7h16M4 12h16M4 17h16", side: "M4 5h16v14H4zM9 5v14", x: "M6 6l12 12M18 6L6 18",
  send: "M12 19V5M5 12l7-7 7 7", stop: "M7 7h10v10H7z", copy: "M9 9h10v10H9zM5 15V5h10", check: "M5 12l5 5 9-10",
  retry: "M4 4v6h6M20 20v-6h-6M5.5 15a7 7 0 0011.9 2.5M18.5 9A7 7 0 006.6 6.5", edit: "M4 20h4L19 9l-4-4L4 16v4z",
  clip: "M21 11l-8.5 8.5a5 5 0 01-7-7L14 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L15 7", gear: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  plug: "M9 2v6M15 2v6M6 8h12v4a6 6 0 01-12 0zM12 18v4", tool: "M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z",
  key: "M15 7a4 4 0 11-3.9 5H8v3H5v-3H3v-3h8.1A4 4 0 0115 7z", brain: "M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a2 2 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0", folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  chat: "M4 5h16v11H8l-4 4z", search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4", globe: "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18",
  dots: "M5 12h.01M12 12h.01M19 12h.01", chev: "M9 6l6 6-6 6", file: "M14 3H6v18h12V7zM14 3v4h4", code: "M8 8l-4 4 4 4M16 8l4 4-4 4",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01", star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11", spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6",
  term: "M4 17l6-5-6-5M12 19h8", down: "M12 4v12M6 11l6 6 6-6M5 20h14", refresh: "M20 11a8 8 0 10-2.3 5.7M20 4v7h-7", book: "M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11",
};
function icon(name, cls) { return h("span", { html: "<svg class=\"svg " + (cls || "") + "\" viewBox=\"0 0 24 24\"><path d=\"" + P[name] + "\"/></svg>", style: "display:inline-flex" }); }
function logo(cls) { return h("span", { class: "logo " + (cls || ""), style: "display:inline-flex", html: "<svg viewBox=\"0 0 32 32\" width=\"100%\" height=\"100%\"><defs><linearGradient id=\"nvg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffffff\"/><stop offset=\"1\" stop-color=\"#a0a0a0\"/></linearGradient></defs><circle cx=\"16\" cy=\"16\" r=\"10.5\" fill=\"none\" stroke=\"url(#nvg)\" stroke-width=\"3\" stroke-dasharray=\"52 14\" stroke-linecap=\"round\"/><circle cx=\"16\" cy=\"16\" r=\"3.4\" fill=\"#e0e7ff\"/></svg>" }); }
function ib(name, title, fn, cls) { return h("button", { class: "iconbtn " + (cls || ""), title: title, "aria-label": title, onclick: fn }, icon(name)); }
function sw(on, fn) { var b = h("button", { class: "sw" + (on ? " on" : ""), role: "switch", "aria-checked": on ? "true" : "false" }); b.onclick = function (e) { e.stopPropagation(); var v = !b.classList.contains("on"); b.classList.toggle("on", v); fn(v, b); }; return b; }

function toast(msg, bad) { var t = h("div", { class: "toast" + (bad ? " bad" : ""), text: msg }); $("#toasts").appendChild(t); setTimeout(function () { t.remove(); }, bad ? 5000 : 2600); }
function api(path, data, method) {
  var o = { method: method || (data !== undefined ? "POST" : "GET"), headers: {} , credentials: "same-origin" };
  if (data !== undefined) { o.headers["content-type"] = "application/json"; o.body = JSON.stringify(data); }
  return fetch(path, o).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) { var e = new Error(j.error || ("HTTP " + r.status)); e.status = r.status; e.data = j; throw e; }
      return j;
    });
  });
}
function fail(e) { toast(e.message || String(e), true); }
function ago(t) { var s = (Date.now() - t) / 1000; if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + "m ago"; if (s < 86400) return Math.floor(s / 3600) + "h ago"; return Math.floor(s / 86400) + "d ago"; }
function readFile(f) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { var s = String(r.result); res({ name: f.name, type: f.type || "application/octet-stream", size: f.size, data: s.slice(s.indexOf(",") + 1) }); };
    r.onerror = rej; r.readAsDataURL(f);
  });
}
function pickFiles(multi, accept) {
  return new Promise(function (res) {
    var i = h("input", { type: "file", multiple: multi ? true : null, accept: accept || null, style: "display:none" });
    i.onchange = function () { res(Array.prototype.slice.call(i.files || [])); i.remove(); };
    document.body.appendChild(i); i.click();
  });
}
function copy(text, btn) { navigator.clipboard.writeText(text).then(function () { toast("Copied"); }); }
function download(name, text, type) { var a = h("a", { href: URL.createObjectURL(new Blob([text], { type: type || "text/plain" })), download: name }); document.body.appendChild(a); a.click(); a.remove(); }


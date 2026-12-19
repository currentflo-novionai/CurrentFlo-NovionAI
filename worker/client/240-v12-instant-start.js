// ------------------------------------------------------------------ Novion v12 (2026-12-03): instant start, instant chat switching, incognito chats
var V12 = { cache: {}, inflight: {}, want: null, t0: Date.now(), build: String(window.NV_BUILD || "") };
var SHELL12 = "novion-shell-v4";

// Research citations: [n] markers link to the matching line of the Sources list. (This used to sit outside the app and never ran.)
function citeLinks(html, src) {
  var map = {}, any = false, re = /^[ \t]*(?:[-*][ \t]*)?\[(\d{1,2})\][ \t]*(.*?)(https?:\/\/[^\s)>\]]+)/gm, m;
  while ((m = re.exec(String(src || "")))) { if (!map[m[1]]) { map[m[1]] = { url: m[3], title: m[2].replace(/[\[\]()*_]/g, "").replace(/\s*[-–—:|]\s*$/, "").trim() }; any = true; } }
  if (!any) return html;
  return html.replace(/\[(\d{1,2})\](?![^<]*<\/a>)/g, function (all, n) { var s = map[n]; if (!s) return all; return "<sup class=\"cite\"><a href=\"" + esc(s.url) + "\" target=\"_blank\" rel=\"noopener\" title=\"" + esc(s.title || s.url) + "\">" + n + "</a></sup>"; });
}
(function () { var md0 = md; md = function (s) { return citeLinks(md0.apply(this, arguments), s); }; })();

// Chats stay warm: hovering a chat fetches it, so opening it is instant; it refreshes quietly behind the scenes.
function convFetch12(id) {
  if (V12.inflight[id]) return V12.inflight[id];
  var p = api("/api/convs/" + id).then(function (r) { V12.cache[id] = { r: r, at: Date.now() }; delete V12.inflight[id]; return r; }, function (e) { delete V12.inflight[id]; throw e; });
  V12.inflight[id] = p;
  return p;
}
function prefetch12(id) {
  if (!id || V12.inflight[id] || (S.conv && S.conv.id === id)) return;
  var c = V12.cache[id];
  if (c && Date.now() - c.at < 20000) return;
  convFetch12(id).catch(function () {});
}
function pending12(r) {
  var lm = r && r.msgs && r.msgs[r.msgs.length - 1], lc = lm && lm.content;
  if (typeof lc === "string") { try { lc = JSON.parse(lc); } catch (e) { lc = {}; } }
  return !!(lc && lc.pending);
}
function sig12(r) {
  if (!r || !r.msgs) return "";
  var lm = r.msgs[r.msgs.length - 1];
  return r.msgs.length + "|" + (lm ? lm.id + "|" + JSON.stringify(lm.content || "").length : "") + "|" + (r.artifacts || []).length + "|" + (r.conv && r.conv.title);
}
openConv = function (id, noPush) {
  var same = !!(S.conv && S.conv.id === id);
  var keep = noPush && S.view === "chat" && same && S.pinned === false ? el.thread.scrollTop : null;
  stopStream();
  S.view = "chat"; closeSideMobile();
  S.incog12 = false;
  V12.want = id;
  var shown = "";
  function paint(r, keepTop) {
    if (V12.want !== id) return;
    S.conv = r.conv; S.msgs = r.msgs; S.artifacts = {};
    (r.artifacts || []).forEach(function (a) { S.artifacts[a.id] = a; });
    if (!noPush && location.pathname !== "/c/" + id) history.pushState(null, "", "/c/" + id);
    el.title.textContent = r.conv.title;
    renderSide(); renderThread(); if (keepTop === null) closeArt();
    if (keepTop !== null) el.thread.scrollTop = keepTop; else { S.pinned = true; scrollEnd(true); }
    jumpBtn(); paintIncog12();
    shown = sig12(r);
  }
  var c = V12.cache[id], age = c ? Date.now() - c.at : 1e9;
  if (c && !same && age < 120000 && !pending12(c.r)) paint(c.r, null);
  if (shown && age < 4000) return;
  var p = (!shown && V12.inflight[id]) ? V12.inflight[id] : (function () { delete V12.inflight[id]; return convFetch12(id); })();
  p.then(function (r) {
    if (V12.want !== id) return;
    if (!shown) paint(r, keep);
    else if (sig12(r) !== shown && !S.streaming) paint(r, S.pinned ? null : el.thread.scrollTop);
    if (pending12(r)) setTimeout(function () { if (!S.streaming && S.conv && S.conv.id === id && S.view === "chat" && document.visibilityState === "visible") openConv(id, true); }, 4000);
  }).catch(function (e) { if (V12.want !== id) return; if (!shown) { fail(e); newChat(); } });
};
var _convRow12 = convRow;
convRow = function (c) {
  var row = _convRow12(c);
  try {
    row.addEventListener("mouseenter", function () { prefetch12(c.id); });
    row.addEventListener("touchstart", function () { prefetch12(c.id); }, { passive: true });
  } catch (e) {}
  return row;
};

// Incognito chats: not in the chat list, no memory, deleted within a day.
P.ghost = "M5 21V10a7 7 0 0114 0v11l-2.33-2-2.34 2-2.33-2-2.33 2-2.34-2L5 21zM9.5 11h.01M14.5 11h.01";
function paintIncog12() {
  try {
    var home = S.view === "chat" && !S.conv && !S.streaming && !S.newProject;
    var btn = el.top && el.top.querySelector(".incog12");
    if (!btn && el.top) { btn = ib("ghost", "Incognito chat", function () { S.incog12 = !S.incog12; paintIncog12(); if (el.input) el.input.focus(); }, "incog12"); el.top.insertBefore(btn, el.top.lastElementChild); }
    if (btn) { btn.style.display = home ? "" : "none"; btn.classList.toggle("on", !!S.incog12); btn.title = S.incog12 ? "Leave incognito" : "Incognito chat"; btn.setAttribute("aria-pressed", S.incog12 ? "true" : "false"); }
    var hello = el.thread && el.thread.querySelector(".col.hello");
    if (!hello) return;
    var on = !!S.incog12 && home, hh = hello.querySelector("h1"), note = hello.querySelector(".incog-note"), tn = hh && hh.lastChild;
    hello.classList.toggle("incog", on);
    if (tn && tn.nodeType === 3) {
      if (on) { if (hh.getAttribute("data-greet") === null) hh.setAttribute("data-greet", tn.textContent); tn.textContent = "Incognito chat"; }
      else if (hh.getAttribute("data-greet") !== null) { tn.textContent = hh.getAttribute("data-greet"); hh.removeAttribute("data-greet"); }
    }
    if (on && !note && hh) hello.insertBefore(h("p", { class: "incog-note", text: "Not saved to your chat list or memory, and deleted within 24 hours." }), hh.nextSibling);
    if (!on && note) note.remove();
    if (el.input && home) el.input.placeholder = on ? "Ask anything. This chat won't be saved." : "How can I help you today?";
  } catch (e) {}
}
var _newChat12 = newChat;
newChat = function (noPush, projectId) {
  S.incog12 = false;
  _newChat12(noPush, projectId);
  paintIncog12();
};
var _send12 = send;
send = function (text, atts, opt) {
  if (S.conv) delete V12.cache[S.conv.id];
  var inc = !S.conv && !!S.incog12;
  var r = _send12(text, atts, opt);
  if (inc) { try { el.title.textContent = "Incognito chat"; } catch (e) {} }
  paintIncog12();
  return r;
};

// Start-up: one request instead of two, the open chat loads alongside it, and an updated app refreshes itself.
function checkBuild12(sv) {
  if (!V12.build || !sv || sv === V12.build) return;
  try { if (sessionStorage.getItem("nv_upd12") === sv) return; sessionStorage.setItem("nv_upd12", sv); } catch (e) { return; }
  var put = ("caches" in window) ? fetch("/", { cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.ok ? caches.open(SHELL12).then(function (c) { return c.put("/", r); }) : null; }) : Promise.resolve(null);
  put.catch(function () {}).then(function () {
    var idle = !S.streaming && !(el.input && el.input.value) && !document.querySelector(".overlay") && Date.now() - V12.t0 < 10000;
    if (idle) { location.reload(); return; }
    var t = h("div", { class: "toast undo" }, h("span", { text: "Novion was updated" }), h("button", { class: "ub", text: "Reload", onclick: function () { location.reload(); } }));
    $("#toasts").appendChild(t);
  });
}
boot = function () {
  var m = location.pathname.match(/^\/c\/([\w]+)/);
  if (m) prefetch12(m[1]);
  api("/api/bootstrap").then(function (b) {
    S.user = b.user; S.settings = b.settings; S.convs = b.convs; S.projects = b.projects; S.models = b.models; S.builtins = b.builtins; S.features = b.features; S.connectorsBrief = b.connectors; S.defaultModel = b.defaultModel;
    shell(); startTaskWatch();
    var q = new URLSearchParams(location.search);
    if (m) openConv(m[1]); else newChat();
    if (q.get("settings")) { history.replaceState(null, "", location.pathname); openSettings(q.get("settings")); }
    var sharedText = [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join("\n");
    var pre = q.get("prompt") || (sharedText ? "Here is something I shared from my phone:\n" + sharedText + "\n\n" : "");
    if (pre && !m) { history.replaceState(null, "", location.pathname); setTimeout(function () { if (el.input) { el.input.value = pre; el.input.focus(); grow(); } }, 80); }
    checkBuild12(b.build ? String(b.build) : "");
  }, function (e) {
    if (e && e.status === 401) return api("/api/auth/me").then(function (r) { authScreen(r.google); });
    throw e;
  }).catch(function (e) { root.textContent = "Could not load Novion: " + e.message; });
};


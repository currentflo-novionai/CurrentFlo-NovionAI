// ------------------------------------------------------------------ Novion Web
function webView() {
  stopStream(); S.view = "web"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  el.title.textContent = "Novion Web"; clear(el.dock);
  var W = S.web || (S.web = { hist: [], i: -1, page: null, shot: null, results: null });
  var addr = h("input", { class: "inp", placeholder: "Search the web or enter an address", value: W.page && W.page.url ? W.page.url : "" });
  var bk = h("button", { class: "btn ghost small", text: "\u2190", title: "Back" }), fw = h("button", { class: "btn ghost small", text: "\u2192", title: "Forward" }), rl = h("button", { class: "btn ghost small", text: "\u21bb", title: "Reload" });
  var status = h("div", { style: "font-size:13px;color:var(--muted);margin:8px 0" });
  var body = h("div");
  var busy = false;
  function looksLikeUrl(q) { return /^[a-z][a-z0-9+.-]*:\/\//i.test(q) || /^[^\s\/]+\.[a-z]{2,}(\/\S*)?$/i.test(q); }
  function open(url, actions, push) {
    if (busy) return; busy = true; status.textContent = actions && actions.length ? "Working on the page\u2026" : "Loading\u2026";
    api("/api/web/open", { url: url, actions: actions || [] }).then(function (r) {
      busy = false; W.page = r.page || {}; W.shot = r.shot; W.results = null;
      if (push) { W.hist = W.hist.slice(0, W.i + 1); W.hist.push(W.page.url || url); W.i = W.hist.length - 1; }
      addr.value = W.page.url || url; draw();
    }).catch(function (e) { busy = false; status.textContent = e.message; });
  }
  function search(q) {
    if (busy) return; busy = true; status.textContent = "Searching\u2026";
    api("/api/web/search", { q: q }).then(function (r) { busy = false; W.results = { q: q, list: r.results || [] }; W.page = null; W.shot = null; draw(); }).catch(function (e) { busy = false; status.textContent = e.message; });
  }
  function go() { var q = addr.value.trim(); if (!q) return; if (looksLikeUrl(q)) open(/^[a-z][a-z0-9+.-]*:\/\//i.test(q) ? q : "https://" + q, [], true); else search(q); }
  addr.onkeydown = function (e) { if (e.key === "Enter") go(); };
  bk.onclick = function () { if (W.i > 0) { W.i--; open(W.hist[W.i], [], false); } };
  fw.onclick = function () { if (W.i < W.hist.length - 1) { W.i++; open(W.hist[W.i], [], false); } };
  rl.onclick = function () { if (W.page && W.page.url) open(W.page.url, [], false); };
  function askAbout(q) {
    var p = W.page || {};
    var text = (q || "Summarize this page.") + "\n\nPage: " + (p.title || "") + " (" + (p.url || "") + ")\n\nPage text:\n" + String(p.text || "").slice(0, 6000);
    newChat(); setTimeout(function () { send(text, []); }, 250);
  }
  function draw() {
    clear(body); status.textContent = "";
    bk.disabled = W.i <= 0; fw.disabled = W.i >= W.hist.length - 1; rl.disabled = !(W.page && W.page.url);
    if (W.results) {
      body.appendChild(h("h3", { text: "Results for \u201c" + W.results.q + "\u201d", style: "margin:6px 0 10px" }));
      if (!W.results.list.length) body.appendChild(h("div", { class: "empty", text: "No results" }));
      W.results.list.forEach(function (x) { body.appendChild(h("div", { class: "item", style: "cursor:pointer", onclick: function () { open(x.url, [], true); } }, h("div", { class: "t" }, h("b", { text: x.title || x.url }), h("small", { text: x.url }), x.snippet ? h("div", { style: "font-size:13.5px;color:var(--muted);margin-top:4px", text: x.snippet }) : null))); });
      return;
    }
    if (!W.page) {
      body.appendChild(h("div", { class: "empty", style: "padding:40px 10px;text-align:center" }, h("div", { style: "font-size:34px", text: "\u25eb" }), h("p", { text: "Novion Web opens real pages in a cloud browser, so you can read, click, fill in search boxes and ask Novion about any page." }), h("small", { text: "Novion respects each site's robots.txt, never types into password or card fields, and won't get around robot checks." })));
      return;
    }
    var p = W.page;
    body.appendChild(h("h3", { text: p.title || p.url, style: "margin:4px 0 2px" }));
    body.appendChild(h("small", { text: p.url, style: "color:var(--muted);word-break:break-all" }));
    if (p.note) body.appendChild(h("div", { class: "notice", style: "margin-top:10px" }, h("span", { text: p.note })));
    if (p.steps && p.steps.length) body.appendChild(h("div", { style: "font-size:13px;color:var(--muted);margin-top:6px", text: "Did: " + p.steps.join(" \u00b7 ") }));
    var askIn = h("input", { class: "inp", placeholder: "Ask Novion about this page\u2026" });
    askIn.onkeydown = function (e) { if (e.key === "Enter") askAbout(askIn.value.trim()); };
    body.appendChild(h("div", { style: "display:flex;gap:8px;margin:12px 0" }, askIn, h("button", { class: "btn", text: "Ask", onclick: function () { askAbout(askIn.value.trim()); } })));
    if (W.shot) body.appendChild(h("img", { src: W.shot, alt: "Screenshot of " + (p.title || p.url), style: "width:100%;border:1px solid var(--line);border-radius:12px;display:block" }));
    var clickIn = h("input", { class: "inp", placeholder: "Click on\u2026 (button or link text)" });
    var typeF = h("input", { class: "inp", placeholder: "Field (optional, e.g. search)" }), typeT = h("input", { class: "inp", placeholder: "Text to type" });
    clickIn.onkeydown = function (e) { if (e.key === "Enter" && clickIn.value.trim()) open(p.url, [{ click: clickIn.value.trim() }], true); };
    typeT.onkeydown = function (e) { if (e.key === "Enter" && typeT.value) open(p.url, [{ type: { selector: typeF.value.trim(), text: typeT.value } }, { press: "Enter" }], true); };
    body.appendChild(h("div", { style: "display:grid;gap:8px;margin:12px 0" },
      h("div", { style: "display:flex;gap:8px" }, clickIn, h("button", { class: "btn ghost", text: "Click", onclick: function () { if (clickIn.value.trim()) open(p.url, [{ click: clickIn.value.trim() }], true); } })),
      h("div", { style: "display:flex;gap:8px" }, typeF, typeT, h("button", { class: "btn ghost", text: "Type + Enter", onclick: function () { if (typeT.value) open(p.url, [{ type: { selector: typeF.value.trim(), text: typeT.value } }, { press: "Enter" }], true); } })),
      h("div", null, h("button", { class: "btn ghost small", text: "Scroll down", onclick: function () { open(p.url, [{ scroll: true }], false); } }))));
    if (p.links && p.links.length) {
      body.appendChild(h("h4", { text: "Links on this page", style: "margin:16px 0 6px" }));
      var ll = h("div", { class: "list" });
      p.links.slice(0, 30).forEach(function (l) { ll.appendChild(h("div", { class: "item", style: "cursor:pointer;padding:8px 12px", onclick: function () { open(l.url, [], true); } }, h("div", { class: "t" }, h("b", { text: l.text, style: "font-size:14px" }), h("small", { text: l.url })))); });
      body.appendChild(ll);
    }
    if (p.text) { var d = h("details", { style: "margin-top:14px" }, h("summary", { text: "Page text" }), h("pre", { text: String(p.text).slice(0, 12000), style: "white-space:pre-wrap;font-size:13px" })); body.appendChild(d); }
  }
  clear(el.thread).appendChild(h("div", { class: "col", style: "padding-top:16px" },
    h("div", { style: "display:flex;gap:6px;align-items:center" }, bk, fw, rl, addr, h("button", { class: "btn", text: "Go", onclick: go })),
    status, body));
  draw(); if (!W.page && !W.results) addr.focus();
}
var _bootP = boot;
boot = function () { _bootP(); try { if (/[?&]plans=1/.test(location.search)) setTimeout(function () { try { showPlans(); } catch (e) {} }, 1200); } catch (e) {} };
// 2026-12-16: after sign-up from a plan button, continue to checkout.
var _bootCk = boot;
boot = function () { _bootCk(); try { var ck = location.search.match(/[?&]checkout=(basic|pro|premium)(?:&|$)/); if (ck) setTimeout(function () { try { if (S.user && !S.user.guest) location.href = "/checkout?plan=" + ck[1]; } catch (e) {} }, 900); } catch (e) {} };

// ---- Guest sign-up prompt (2026-12-15): after a guest's 3rd and 10th message, offer a free account that keeps their chats
var _sendG = send;
send = function (text, atts, opt) {
  var r = _sendG.apply(this, arguments);
  try {
    if (!(S.user && S.user.guest) || (opt && (opt.regenerate || opt.resume))) return r;
    var n = 0, done = "";
    try { n = (parseInt(localStorage.getItem("nv_gmsg") || "0", 10) || 0) + 1; localStorage.setItem("nv_gmsg", String(n)); done = localStorage.getItem("nv_gnudge") || ""; } catch (e) { n = (S.gmsg = (S.gmsg || 0) + 1); }
    var at = n === 3 ? "3" : n === 10 ? "10" : "";
    if (at && done.indexOf("|" + at) < 0) setTimeout(function () { guestNudge(at); }, 4000);
  } catch (e) {}
  return r;
};
function guestNudge(at) {
  try {
    if (!(S.user && S.user.guest) || document.getElementById("nv-gnudge")) return;
    try { localStorage.setItem("nv_gnudge", (localStorage.getItem("nv_gnudge") || "") + "|" + at); } catch (e) {}
    var ph = function (ev) { try { if (window.posthog) window.posthog.capture(ev, { at: at }); } catch (e) {} };
    var box = h("div", { id: "nv-gnudge", role: "dialog", "aria-label": "Create a free account", style: "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom));z-index:9999;width:min(460px,calc(100vw - 24px));background:#0d1117;color:#eef1f6;border:1px solid rgba(34,211,238,.45);border-radius:14px;padding:14px 16px;box-shadow:0 10px 40px rgba(0,0,0,.55);font-size:14px;line-height:1.45" });
    var close = function () { if (box.parentNode) box.parentNode.removeChild(box); };
    box.appendChild(h("div", { style: "font-weight:650;margin-bottom:4px", text: "Keep your chats" }));
    box.appendChild(h("div", { style: "color:#b7bdc9;margin-bottom:12px", text: "As a guest, your chats live only in this browser. Create a free account to keep everything you've made and use Novion on any device. Every feature is free during early access." }));
    var row = h("div", { style: "display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap" });
    row.appendChild(h("button", { class: "btn ghost", text: "Not now", onclick: function () { ph("guest_prompt_dismissed"); close(); } }));
    row.appendChild(h("button", { class: "btn", text: "Create free account", style: "background:linear-gradient(100deg,#8ec5ff,#22d3ee);color:#05080c;border:0;font-weight:650", onclick: function () { ph("guest_prompt_clicked"); close(); openSettings("account"); } }));
    box.appendChild(row);
    document.body.appendChild(box);
    ph("guest_prompt_shown");
  } catch (e) {}
}


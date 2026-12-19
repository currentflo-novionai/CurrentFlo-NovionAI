// ------------------------------------------------------------------ Novion v21 (2026-12-16): live apps with their own data: visitors, entries, export
function many21(n, one, more) { return Number(n || 0).toLocaleString() + " " + (Number(n) === 1 ? one : more); }
function day21(t) { var d = new Date(t), n = new Date(), y = new Date(Date.now() - 864e5), hm = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); return (d.toDateString() === n.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString([], { month: "short", day: "numeric", year: d.getFullYear() === n.getFullYear() ? undefined : "numeric" })) + ", " + hm; }
function listLabel21(s) { s = String(s || "").replace(/[_-]+/g, " ").trim(); return s.charAt(0).toUpperCase() + s.slice(1); }
// Cards at the top of Code: every published app, how many people came, and what's new.
function liveApps21(box) {
  api("/api/apps").then(function (r) {
    var apps = r.apps || []; if (!apps.length || !document.body.contains(box)) return;
    clear(box);
    box.appendChild(h("div", { class: "la-hd" }, h("h3", { class: "la-h", text: "Live apps" }), h("a", { href: "/explore", target: "_blank", rel: "noopener", text: "Explore what others made" }), h("a", { href: "/community", target: "_blank", rel: "noopener", text: "Community", style: "margin-left:14px" })));
    box.appendChild(h("div", { class: "la-row" }, apps.map(function (a) {
      return h("button", { class: "fd-card la-card", onclick: function () { appView21(a.app); } },
        a.image ? h("img", { src: a.image, alt: "", loading: "lazy", width: "240", height: "126" }) : h("span", { class: "fd-noimg" }, icon("globe")),
        h("b", { text: a.title }),
        h("small", { text: many21(a.week, "visitor", "visitors") + " this week" + (a.entries ? " · " + many21(a.entries, "entry", "entries") : "") }),
        a.fresh ? h("span", { class: "la-new", text: many21(a.fresh, "new entry", "new entries") }) : a.error ? h("span", { class: "la-new bad", text: "Needs a fix" }) : a.paused ? h("span", { class: "la-new off", text: "Paused" }) : null);
    })));
  }).catch(function () {});
}
function askAbout21(text) { newChat(); setTimeout(function () { if (!el.input) return; el.input.value = text; submit(); }, 60); }
function appView21(id, sel) {
  stopStream(); S.view = "appdata"; S.conv = null; closeArt(); renderSide(); closeSideMobile(); S.app21 = id;
  el.title.textContent = "Live app"; clear(el.dock);
  var wrap = h("div", { class: "col la", style: "padding:20px 20px 60px" }, h("div", { class: "empty", text: "Loading…" }));
  clear(el.thread).appendChild(wrap);
  api("/api/apps/" + encodeURIComponent(id)).then(function (r) {
    if (S.view !== "appdata" || S.app21 !== id) return;
    clear(wrap);
    var base = "/api/apps/" + encodeURIComponent(id), days = {}, week = 0, all = 0, today = 0, errs = 0, names = [];
    (r.days || []).forEach(function (d) { days[d.day] = d.people || 0; });
    for (var i = 13; i >= 0; i--) { var k = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), v = days[k] || 0; names.push([k, v]); all += v; if (i < 7) week += v; if (!i) today = v; }
    var top = Math.max.apply(null, names.map(function (x) { return x[1]; }).concat([1]));
    wrap.appendChild(h("button", { class: "btn ghost small", onclick: function () { codeView16(); } }, "All apps"));
    wrap.appendChild(h("h2", { class: "la-title", text: r.title }));
    wrap.appendChild(h("div", { class: "btnrow" },
      r.url ? h("a", { class: "btn small", href: r.url, target: "_blank", rel: "noopener", text: "Open" }) : null,
      r.url ? h("button", { class: "btn ghost small", text: "Share", onclick: function () { shareSheet22(id); } }) : h("span", { class: "la-mut", text: "Not published right now" }),
      r.conv_id ? h("button", { class: "btn ghost small", text: "Change it", onclick: function () { openConv(r.conv_id); if (window.innerWidth > 860) setTimeout(function () { openArtifact(id); }, 700); } }) : null));
    if (r.error) wrap.appendChild(h("div", { class: "la-err" }, h("span", { text: "A visitor hit an error: " + r.error }),
      h("button", { class: "btn small", text: "Fix it", onclick: function () { api(base + "/fixed", {}).catch(function () {}); openConv(r.conv_id); setTimeout(function () { if (el.input && !S.streaming) { el.input.value = "A visitor to the published \"" + r.title + "\" hit this error:\n" + r.error + "\nFind the cause in the current code and fix it with update_artifact. Keep everything else working."; submit(); } }, 900); } }),
      h("button", { class: "btn ghost small", text: "Dismiss", onclick: function (e) { api(base + "/fixed", {}).catch(fail); e.currentTarget.parentNode.remove(); } })));
    if (r.url) wrap.appendChild(h("button", { class: "la-shelf", onclick: function () { shareSheet22(id); } }, h("b", { text: r.listed ? "In Explore" + (r.likes ? " · " + many21(r.likes, "like", "likes") : "") : r.shelf === "held" || r.shelf === "down" ? "Off Explore" : "Let people find this app" }), h("small", { text: r.listed ? "People can find it in Novion's public gallery and on search engines." : r.reason || "Put it in Explore, Novion's public gallery. Only people with the link see it now." })));
    wrap.appendChild(h("div", { class: "la-stats" },
      h("div", null, h("b", { text: today.toLocaleString() }), h("small", { text: "visitors today" })),
      h("div", null, h("b", { text: week.toLocaleString() }), h("small", { text: "last 7 days" })),
      h("div", null, h("b", { text: (r.online || 0).toLocaleString() }), h("small", { text: "here now" }))));
    wrap.appendChild(h("div", { class: "la-bars", role: "img", "aria-label": "Visitors a day, last 14 days: " + names.map(function (x) { return x[1]; }).join(", ") }, names.map(function (x) { return h("span", { title: x[0] + ": " + many21(x[1], "visitor", "visitors") }, h("i", { style: "height:" + Math.max(3, Math.round(x[1] / top * 100)) + "%" })); })));
    wrap.appendChild(h("small", { class: "la-mut", text: "Visitors a day, last 14 days (UTC)" }));
    if (r.counts && r.counts.length) wrap.appendChild(h("div", { class: "la-counts" }, r.counts.slice(0, 12).map(function (c) { return h("span", null, listLabel21(c.name) + " ", h("b", { text: Number(c.n).toLocaleString() })); })));
    var lists = r.lists || [], body = h("div", { class: "la-body" });
    wrap.appendChild(h("h3", { class: "la-h", text: "Entries" }));
    if (!lists.length) { wrap.appendChild(h("div", { class: "empty", text: r.url ? "Nothing yet. Forms, scores and anything else visitors save in this app shows up here." : "Publish this app to start collecting entries." })); }
    else {
      var cur = lists.filter(function (l) { return sel && l.list === sel.list && l.priv === sel.priv; })[0] || lists[0];
      wrap.appendChild(h("div", { class: "btnrow" }, lists.map(function (l) { return h("button", { class: "pillbtn" + (l === cur ? " on" : ""), onclick: function () { appView21(id, l); } }, listLabel21(l.list) + " (" + l.n + ")" + (l.priv ? " · private" : "")); })));
      wrap.appendChild(body); entries21(body, base, r, cur);
    }
    if (S.user && S.user.guest && lists.length) wrap.appendChild(h("div", { class: "la-err ok" }, h("span", { text: "You're using Novion as a guest. Create a free account so you don't lose these entries." }), h("button", { class: "btn small", text: "Create account", onclick: function () { openSettings("account"); } })));
    function sw(label, sub, on, path) { var c = h("input", { type: "checkbox" }); c.checked = on; c.onchange = function () { c.disabled = true; api(base + "/" + path, { on: c.checked }).then(function () { c.disabled = false; toast("Saved"); }).catch(function (e) { c.disabled = false; c.checked = !c.checked; fail(e); }); }; return h("label", { class: "la-sw" }, h("span", null, h("b", { text: label }), h("small", { text: sub })), c); }
    wrap.appendChild(h("h3", { class: "la-h", text: "Settings" }));
    if (r.can_mail) wrap.appendChild(sw("Email me about new form entries", "At most one email an hour for this app.", r.notify, "notify"));
    wrap.appendChild(sw("Pause new entries", "People can still open the app, but nothing new is saved.", r.paused, "pause"));
  }).catch(function (e) { clear(wrap).appendChild(h("div", { class: "empty", text: e.message })); });
}
function entries21(box, base, r, l) {
  var q = "?list=" + encodeURIComponent(l.list) + "&priv=" + (l.priv ? 1 : 0), list = h("div", { class: "list" }), more = h("button", { class: "btn ghost small", text: "Show older", hidden: true }), last = 0;
  box.appendChild(h("div", { class: "btnrow la-tools" },
    h("a", { class: "btn ghost small", href: base + "/csv" + q, text: "Export for Excel" }),
    h("button", { class: "btn ghost small", text: "Ask Novion about these", onclick: function () { askAbout21("Look at the \"" + l.list + "\" entries in my app \"" + r.title + "\" and tell me what stands out."); } }),
    h("button", { class: "btn ghost small danger", text: "Delete all", onclick: function () { if (!confirm("Delete all " + l.n + " entries in " + listLabel21(l.list) + "? This can't be undone.")) return; api(base + "/clear", { list: l.list, priv: l.priv }).then(function () { toast("Deleted"); appView21(r.app); }).catch(fail); } })));
  box.appendChild(list); box.appendChild(more);
  function val(v) { return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); }
  function load() {
    more.disabled = true;
    api(base + "/entries" + q + (last ? "&before=" + last : "")).then(function (x) {
      var es = x.entries || [];
      es.forEach(function (e) {
        last = e.at;
        var card = h("div", { class: "item la-item" + (l.priv && e.at > r.seen ? " new" : "") }, h("div", { class: "la-top" }, h("small", { text: day21(e.at) + (l.priv && e.at > r.seen ? " · New" : "") }),
          h("button", { class: "btn ghost small danger", "aria-label": "Delete this entry", text: "Delete", onclick: function () { if (!confirm("Delete this entry? This can't be undone.")) return; api(base + "/delete", { id: e.id }).then(function () { card.remove(); }).catch(fail); } })),
          h("dl", null, Object.keys(e.data).map(function (k) { return h("div", null, h("dt", { text: listLabel21(k) }), h("dd", { text: val(e.data[k]) })); })));
        list.appendChild(card);
      });
      more.disabled = false; more.hidden = es.length < 100;
    }).catch(fail);
  }
  more.onclick = load; load();
}
// Home screen: form entries that came in since the app was last opened here.
var _runningNow15 = runningNow15;
runningNow15 = function () {
  _runningNow15();
  if (S.conv || S.view !== "chat") return;
  api("/api/apps").then(function (r) {
    if (S.conv || S.view !== "chat") return;
    var hello = el.thread && el.thread.querySelector(".col.hello"), fresh = (r.apps || []).filter(function (a) { return a.fresh; }).slice(0, 3); if (!hello || !fresh.length || hello.querySelector(".fresh21")) return;
    var row = h("div", { class: "running15 fresh21" }, h("span", { class: "rn-l", text: "New in your apps" }), fresh.map(function (a) { return h("button", { class: "rn-chip", onclick: function () { appView21(a.app); } }, h("span", { class: "dot ok" }), h("b", { text: a.title }), h("small", { text: many21(a.fresh, "new entry", "new entries") })); }));
    var h1 = hello.querySelector("h1"); hello.insertBefore(row, h1 ? h1.nextSibling : hello.firstChild);
  }).catch(function () {});
};
// The link in a "new entry" email.
function appLink21() {
  var id = new URLSearchParams(location.search).get("app");
  if (!/^[\w-]{3,60}$/.test(id || "") || !S.user) return;
  history.replaceState(null, "", "/"); appView21(id);
}

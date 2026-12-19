// ------------------------------------------------------------------ Novion v15 (2026-12-05): Publish builds to a live link; "Running now" on the home screen
var PUB15 = {}, PUBX20 = {};
function pubMenu15(anchor, a) {
  var url = PUB15[a.id];
  if (!url) {
    anchor.disabled = true;
    api("/api/publish", { artifact_id: a.id }).then(function (r) {
      anchor.disabled = false; PUB15[a.id] = r.url; PUBX20[a.id] = { remix: !!r.remix, remixes: 0, owner: false }; ph19("published", { type: a.type });
      paintPub15(); shareSheet22(a.id, true);
      api("/api/publish/" + encodeURIComponent(a.id)).then(function (x) { PUBX20[a.id] = x; }).catch(function () {});
    }).catch(function (e) { anchor.disabled = false; fail(e); });
    return;
  }
  var x20 = PUBX20[a.id] || {};
  menu(anchor, [{ header: "LIVE LINK" + (x20.remixes ? " · " + x20.remixes + (x20.remixes === 1 ? " REMIX" : " REMIXES") : "") }, { icon: "spark", label: "Share and name it", sub: url.replace(/^https?:\/\/[^\/]+/, "") + (x20.home && x20.home.state === "on" ? " · in Explore" : ""), fn: function () { shareSheet22(a.id); } },
    { icon: "globe", label: "Open live page", fn: function () { window.open(url, "_blank", "noopener"); } },
    { icon: "copy", label: "Copy link", fn: function () { copy(url); toast("Link copied"); } },
    { icon: "file", label: "Visitors and entries", sub: "Who came, and what they sent or saved", fn: function () { appView21(a.id); } },
    { icon: "code", label: "Copy code for your website", sub: "Shows this app inside another page", fn: function () { copy("<iframe src=\"" + embed22(a.id, url) + "\" title=\"" + esc(a.title || "App") + "\" style=\"width:100%;height:720px;border:0;border-radius:16px\" loading=\"lazy\"></iframe>"); toast("Code copied. Paste it into your site's HTML."); } },
    { icon: "spark", label: "Let people remix it", right: x20.remix ? icon("check") : null, fn: function () { api("/api/publish/remix", { artifact_id: a.id, on: !x20.remix }).then(function (r) { x20.remix = r.remix; PUBX20[a.id] = x20; toast(r.remix ? "Remix is on. People can copy it and change their copy." : "Remix is off. People can only open it."); }).catch(fail); } },
    x20.owner ? { icon: "spark", label: "Show on the front page", right: x20.featured ? icon("check") : null, fn: function () { api("/api/publish/feature", { artifact_id: a.id, on: !x20.featured }).then(function (r) { x20.featured = r.featured; if (r.featured) x20.remix = true; PUBX20[a.id] = x20; toast(r.featured ? "On the front page within 5 minutes." : "Off the front page within 5 minutes."); }).catch(fail); } } : null,
    { icon: "x", label: "Unpublish", fn: function () { api("/api/publish/off", { artifact_id: a.id }).then(function () { delete PUB15[a.id]; toast("Unpublished. The link no longer works."); paintPub15(); }).catch(fail); } }].filter(Boolean));
}
function paintPub15() {
  try {
    var a = S.art; if (!a || !el.art) return;
    var head = el.art.querySelector(".head"); if (!head) return;
    var old = head.querySelector(".pub15"); if (old) old.remove();
    if (["html", "react", "svg"].indexOf(a.type) < 0) return;
    var live = !!PUB15[a.id];
    var b = h("button", { class: "btn small pub15" + (live ? " live" : ""), title: live ? "Published: open, copy or unpublish" : "Publish to a public link that always shows the latest version", onclick: function (e) { e.stopPropagation(); pubMenu15(b, a); } }, icon("globe"), live ? "Live" : "Publish");
    var first = head.querySelector(".iconbtn");
    head.insertBefore(b, first || null);
  } catch (e) {}
}
var _renderArt15 = renderArt;
renderArt = function () {
  _renderArt15();
  var a = S.art; if (!a) return;
  paintPub15();
  if (["html", "react", "svg"].indexOf(a.type) >= 0 && !(a.id in PUB15)) {
    PUB15[a.id] = null;
    api("/api/publish/" + encodeURIComponent(a.id)).then(function (r) { PUB15[a.id] = r.url || null; PUBX20[a.id] = r; if (S.art && S.art.id === a.id) paintPub15(); }).catch(function () {});
  }
};

// Home screen: Tasks and Autopilot builds that are running now, one tap away.
function runningNow15() {
  if (S.conv || S.view !== "chat") return;
  api("/api/jobs").then(function (r) {
    if (S.conv || S.view !== "chat") return;
    var hello = el.thread && el.thread.querySelector(".col.hello"); if (!hello || hello.querySelector(".running15")) return;
    var live = (r.jobs || []).filter(function (j) { return j.status === "running" || j.status === "paused"; }).slice(0, 4);
    if (!live.length) return;
    var row = h("div", { class: "running15" }, h("span", { class: "rn-l", text: "Running now" }), live.map(function (j) {
      var n = (j.steps || []).length, meta = j.kind === "build" ? (j.iter || 0) + (j.iter === 1 ? " iteration" : " iterations") : Math.min(j.cur || 0, n) + "/" + n + " steps";
      return h("button", { class: "rn-chip", title: j.goal, onclick: function () { openConv(j.conv_id); } },
        h("span", { class: "dot " + (j.status === "running" ? "run" : "bad") }), h("b", { text: (j.kind === "build" ? "Autopilot · " : "Task · ") + (j.title || "Untitled") }), h("small", { text: meta }));
    }));
    var h1 = hello.querySelector("h1");
    hello.insertBefore(row, h1 ? h1.nextSibling : hello.firstChild);
  }).catch(function () {});
}
var _newChat15 = newChat;
newChat = function (noPush, projectId) { _newChat15(noPush, projectId); if (!projectId) setTimeout(runningNow15, 60); };


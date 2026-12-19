// ------------------------------------------------------------------ Novion 1.1.4 (v30, 2026-12-18): one prompt, five effort levels, visible reasoning.
// The box works the way Claude's does: type one message and pick how hard Novion should work on it. Low answers at once;
// Extra High may work for about three hours on the one message. The level is sent with every message and the server does the rest.
// Bots, Tasks and Autopilot are gone from the menus: long work is one message at a higher level.
P.eff30 = "M5 20v-5M10 20V11M15 20V7M20 20V3";
var EFFORTS30 = [["low", "Low", "Instant answers"], ["medium", "Medium", "Balanced, for everyday work"], ["high", "High", "Thinks harder and checks its work"], ["extra", "Extra", "Long jobs, up to 90 minutes"], ["xhigh", "Extra High", "Deepest work, up to 3 hours"]];
var E30 = { id: "", pills: [] };
function effortOk30(id) { for (var i = 0; i < EFFORTS30.length; i++) if (EFFORTS30[i][0] === id) return true; return false; }
function effortLabel30(id) { for (var i = 0; i < EFFORTS30.length; i++) if (EFFORTS30[i][0] === id) return EFFORTS30[i][1]; return "Medium"; }
// Without an account the two long levels are locked: one visitor cannot spend the free allowance everybody shares.
function effortLocked30(id) { return (!S.user || S.user.guest) && (id === "extra" || id === "xhigh"); }
function effortNow30() {
  if (!E30.id) {
    var s = ""; try { s = localStorage.getItem("novion_effort30") || ""; } catch (e) {}
    if (!effortOk30(s)) s = S.settings && effortOk30(S.settings.effort) ? S.settings.effort : "medium";
    E30.id = s;
  }
  return effortLocked30(E30.id) ? "high" : E30.id;
}
function dur30(ms) {
  var s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return s + "s";
  var m = Math.floor(s / 60);
  if (m < 60) return m + "m " + (s % 60) + "s";
  return Math.floor(m / 60) + "h " + (m % 60) + "m";
}
function paintEffort30() {
  var id = effortNow30(), lbl = effortLabel30(id);
  E30.pills = E30.pills.filter(function (b) { return document.body.contains(b) || !b.dataset.seen; });
  E30.pills.forEach(function (b) {
    b.dataset.seen = "1"; b.dataset.e = id;
    var l = b.querySelector(".eff30-l"); if (l) l.textContent = lbl;
    b.title = "Effort: " + lbl + ". Sets how hard Novion thinks and how long it may work on one message.";
    b.setAttribute("aria-label", "Effort: " + lbl);
  });
}
function setEffort30(id, quiet) {
  if (!effortOk30(id)) return;
  if (effortLocked30(id)) {
    toast(effortLabel30(id) + " needs a free Novion account. Low, Medium and High work without one.");
    if (S.user && S.user.guest) { try { openSettings("account"); } catch (e) {} }
    return;
  }
  E30.id = id;
  try { localStorage.setItem("novion_effort30", id); } catch (e) {}
  paintEffort30();
  if (quiet || !S.user) return;
  if (S.settings) S.settings.effort = id;
  api("/api/settings", { effort: id }).catch(function () {});
  try { ph19("effort_set", { effort: id }); } catch (e) {}
}
function effortMenu30(anchor) {
  var cur = effortNow30(), items = [{ header: "EFFORT" }];
  EFFORTS30.forEach(function (x) {
    items.push({ icon: "eff30", label: x[1], sub: x[2] + (effortLocked30(x[0]) ? " · free account" : ""), right: cur === x[0] ? icon("check") : null, fn: function () { setEffort30(x[0]); } });
  });
  menu(anchor, items, "up");
}
function effortPill30() {
  var b = h("button", { class: "pillbtn eff30", type: "button", "aria-haspopup": "menu" }, icon("eff30"), h("span", { class: "eff30-l" }), icon("chev", "chev"));
  b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); effortMenu30(b); };
  E30.pills.push(b); paintEffort30();
  return b;
}

// The effort picker sits next to Send, in the chat box and on the front door.
var _composer30 = composer;
composer = function () {
  var box = _composer30.apply(this, arguments);
  try { if (el.sendBtn && el.sendBtn.parentNode && !el.sendBtn.parentNode.querySelector(".eff30")) el.sendBtn.parentNode.insertBefore(effortPill30(), el.sendBtn); } catch (e) {}
  return box;
};
var _authScreen30 = authScreen;
authScreen = function (googleOn) {
  _authScreen30.apply(this, arguments);
  try { var go = root.querySelector(".front .fd-box .fd-go"); if (go && !go.parentNode.querySelector(".eff30")) go.parentNode.insertBefore(effortPill30(), go); } catch (e) {}
};
var _boot30 = boot;
boot = function () { E30.id = ""; return _boot30.apply(this, arguments); };

// ---- Reasoning, shown the way Claude shows it: one quiet line while Novion thinks ("Thinking… 8s" with the newest thought beside it),
// then "Thought for 12s". Click it to read the whole thought process.
setThinking = function (v, text, live) {
  if (!v.think) {
    v.thinkTx = h("div", { class: "tx" });
    v.thinkLbl = h("span", { class: "tl30" });
    v.thinkPrev = h("span", { class: "tp30" });
    v.think = h("details", { class: "think think30" }, h("summary", null, icon("chev", "chev"), h("span", { class: "dot30" }), v.thinkLbl, v.thinkPrev), v.thinkTx);
    v.extrasTop.insertBefore(v.think, v.extrasTop.firstChild);
    v.t30 = { ms: 0, since: 0, last: 0, iv: 0 };
    v.root.classList.add("has-think30");
  }
  v.thinkTx.textContent = text;
  if (!live) { v.think.classList.remove("live"); v.thinkLbl.textContent = "Thought process"; v.thinkPrev.textContent = ""; return; }
  var t = v.t30, n = Date.now();
  if (!t.since) t.since = n;
  t.last = n;
  v.think.classList.add("live");
  if (v.status && v.status.lastChild && v.status.lastChild.textContent === "Thinking…") v.status.classList.add("dup30"); // one "Thinking…" at a time
  var lines = String(text || "").split("\n"), last = "";
  for (var i = lines.length - 1; i >= 0 && !last; i--) last = lines[i].replace(/\s+/g, " ").trim();
  v.thinkPrev.textContent = last.length > 160 ? "…" + last.slice(-160) : last;
  if (!t.iv) t.iv = setInterval(function () { thinkTick30(v); }, 500);
  thinkTick30(v);
  if (v.think.open) v.thinkTx.scrollTop = v.thinkTx.scrollHeight;
};
function thinkTick30(v) {
  var t = v.t30; if (!t || !v.think) return;
  var n = Date.now();
  if (t.since && n - t.last > 1500) { t.ms += Math.max(0, t.last - t.since); t.since = 0; v.think.classList.remove("live"); v.thinkPrev.textContent = ""; if (v.status) v.status.classList.remove("dup30"); }
  if (t.since) { var run = t.ms + (n - t.since); v.thinkLbl.textContent = "Thinking…" + (run >= 3000 ? " " + dur30(run) : ""); }
  else v.thinkLbl.textContent = "Thought for " + dur30(t.ms);
}
var _setStatus30 = setStatus;
setStatus = function (v, text) {
  _setStatus30(v, text);
  try { v.status.classList.toggle("dup30", text === "Thinking…" && !!(v.t30 && v.t30.since)); } catch (e) {}
};
// Called when a reply has finished streaming.
function thinkDone30(v, am) {
  try {
    var t = v && v.t30;
    if (t) {
      if (t.iv) { clearInterval(t.iv); t.iv = 0; }
      if (t.since) { t.ms += Math.max(0, t.last - t.since); t.since = 0; }
      v.think.classList.remove("live"); v.thinkPrev.textContent = "";
      v.thinkLbl.textContent = "Thought for " + dur30(t.ms);
      if (am && am.content) am.content.thinkMs = t.ms;
    }
  } catch (e) {}
  try { if (v && v.e30iv) { clearInterval(v.e30iv); v.e30iv = 0; } } catch (e) {}
}
var _aiMsg30 = aiMsg;
aiMsg = function (m, isLast) {
  var w = _aiMsg30.apply(this, arguments);
  try { var c = (m && m.content) || {}, l = w.querySelector("details.think30 .tl30"); if (l && c.thinkMs) l.textContent = "Thought for " + dur30(c.thinkMs); } catch (e) {}
  return w;
};

// ---- How long the message has been working, next to the live status ("Thinking… · 4m 12s · Extra High").
function effortEvent30(v, am, ev) {
  try {
    if (am && am.content && effortOk30(ev.id)) am.content.effort = ev.id;
    var gone = Math.max(0, (Number(ev.now) || 0) - (Number(ev.started) || 0));
    v.e30 = { id: ev.id, label: ev.label || effortLabel30(ev.id), t0: Date.now() - gone };
    if (!v.e30iv) v.e30iv = setInterval(function () { workTick30(v); }, 1000);
  } catch (e) {}
}
function workTick30(v) {
  try {
    if (!v.e30 || !v.status || !v.status.parentNode) return;
    var s = v.status.querySelector(".lt30");
    if (!s) { s = h("span", { class: "lt30" }); v.status.insertBefore(s, v.status.lastChild); }
    var ms = Date.now() - v.e30.t0, big = v.e30.id === "high" || v.e30.id === "extra" || v.e30.id === "xhigh";
    s.textContent = ms >= 15000 ? dur30(ms) + (big ? " · " + v.e30.label : "") : "";
  } catch (e) {}
}
var _msgActions30 = msgActions;
msgActions = function (m, isLast) {
  var a = _msgActions30.apply(this, arguments);
  try { var c = (m && m.content) || {}; if (c.ms >= 60000) a.appendChild(h("span", { class: "worked30", text: "Worked for " + dur30(c.ms) + (effortOk30(c.effort) ? " · " + effortLabel30(c.effort) : "") })); } catch (e) {}
  return a;
};

// ---- Bots, Tasks and Autopilot are removed: no menu items, no phone tabs, no cards, no background polling.
var _renderSide30 = renderSide;
renderSide = function () {
  var r = _renderSide30.apply(this, arguments);
  try {
    Array.prototype.slice.call(el.side.querySelectorAll(".navitem")).forEach(function (n) {
      var t = String(n.textContent || "").trim();
      if (t === "Bots" || t === "Autopilot" || /^Tasks\b/.test(t)) n.remove();
    });
  } catch (e) {}
  return r;
};
var _shell30 = shell;
shell = function () {
  var r = _shell30.apply(this, arguments);
  try { if (el.tabs) Array.prototype.slice.call(el.tabs.children).forEach(function (b) { if (b.dataset.v === "bots" || b.dataset.v === "tasks" || b.dataset.v === "autopilot") b.remove(); }); } catch (e) {}
  return r;
};
botsView16 = function () { newChat(); };
autopilotView16 = function () { newChat(); };
tasksView = function () { newChat(); };
autopilotCard13 = function () { return h("div", { class: "autopilot13", hidden: true }); };
runningNow15 = function () {};
jobConv13 = function () { return null; };
startJob13 = function () { toast("Tasks and Autopilot were removed. Pick a higher effort level next to Send and send one message."); };
try { for (var i30 = SLASH.length - 1; i30 >= 0; i30--) if (SLASH[i30].cmd === "/task") SLASH.splice(i30, 1); delete SLASH_DESC["/task"]; } catch (e) {}
S.think = false; S.newTask = false;
try { localStorage.removeItem("novion_think"); } catch (e) {}

// The "+" menu: "Extended thinking" is gone, because the effort level does that job now.
var _plusMenu30 = plusMenu;
plusMenu = function (anchor) {
  var _m = menu;
  menu = function (a, items, dir) {
    menu = _m;
    var out = [];
    (items || []).forEach(function (it) {
      if (it && it.label && (it.label === "Extended thinking" || it.label === "Think harder")) return;
      if (it === "-" && (!out.length || out[out.length - 1] === "-")) return;
      out.push(it);
    });
    while (out.length && out[out.length - 1] === "-") out.pop();
    return _m(a, out, dir);
  };
  try { return _plusMenu30(anchor); } finally { menu = _m; }
};

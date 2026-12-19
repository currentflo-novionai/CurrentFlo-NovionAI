// ------------------------------------------------------------------ Novion v33 (2026-12-18): steer it while it works, Plan mode, more slash commands.
// Steering: while Novion works, the send button becomes "send" as soon as you type; the message is read at its next step.
var STEER33 = { q: [] };
function steerChip33(v, text, status) {
  var c = h("div", { class: "st33" }, h("span", { class: "st33-y", text: "You" }), h("span", { class: "st33-t", text: text }), h("span", { class: "st33-s", text: status || "" }));
  try { (v.extrasTop || v.root).appendChild(c); scrollEnd(); } catch (e) {}
  return c;
}
function steer33(text) {
  if (/^\//.test(text)) { toast("Slash commands work once Novion has finished. Type a plain message to change what it's doing."); return; }
  if (S.attach && S.attach.length) toast("Files can be added after Novion finishes. Sending your words now.");
  var v = S.streaming && S.streaming.v;
  el.input.value = ""; grow();
  if (!S.conv || !S.conv.id) { STEER33.q.push(text); toast("Novion will get this as your next message."); return; }
  var chip = v ? steerChip33(v, text, "Sending…") : null;
  var st = function (t) { if (chip) chip.querySelector(".st33-s").textContent = t; };
  api("/api/steer", { conv_id: S.conv.id, text: text }).then(function (r) {
    if (r && r.late) { STEER33.q.push(text); st("Novion had just finished, so this goes as your next message"); return; }
    if (chip) chip.dataset.id = String((r && r.id) || "");
    st("Novion will read this at its next step");
  }).catch(function (e) { if (chip) chip.remove(); el.input.value = text; grow(); fail(e); });
}
function steerEvent33(v, am, ev) {
  try {
    if (am && am.content) (am.content.steers33 = am.content.steers33 || []).push({ text: ev.text });
    var chips = v.root.querySelectorAll(".st33"), hit = null;
    for (var i = 0; i < chips.length; i++) { var c = chips[i]; if (!c.dataset.read && (c.dataset.id === String(ev.id) || c.querySelector(".st33-t").textContent === ev.text)) { hit = c; break; } }
    if (!hit) hit = steerChip33(v, ev.text, "");
    hit.dataset.read = "1"; hit.classList.add("read33"); hit.querySelector(".st33-s").textContent = "Novion read this";
  } catch (e) {}
}
var _setSendState33 = setSendState;
setSendState = function () {
  _setSendState33.apply(this, arguments);
  try {
    var typing = !!(el.input && el.input.value.trim());
    if (S.streaming && el.sendBtn) {
      clear(el.sendBtn).appendChild(icon(typing ? "send" : "stop"));
      el.sendBtn.classList.toggle("stop", !typing); el.sendBtn.classList.remove("idle");
      el.sendBtn.title = typing ? "Send this to Novion while it works" : "Stop";
    }
    if (el.input) { if (el.input.dataset.ph33 == null) el.input.dataset.ph33 = el.input.placeholder || ""; el.input.placeholder = S.streaming ? "Add to what Novion is doing…" : el.input.dataset.ph33; }
    if (!S.streaming && STEER33.q.length) { var t = STEER33.q.shift(); setTimeout(function () { if (!S.streaming) send(t, [], {}); else STEER33.q.unshift(t); }, 500); }
  } catch (e) {}
};
var _grow33 = grow;
grow = function () { var r = _grow33.apply(this, arguments); if (S.streaming) setSendState(); return r; };

// Plan mode: Novion reads and plans, shows the plan, and builds only after "Build it".
var PLAN33 = { on: false, once: false };
try { PLAN33.on = localStorage.getItem("novion_plan33") === "1"; } catch (e) {}
function setPlan33(on) { PLAN33.on = !!on; try { localStorage.setItem("novion_plan33", on ? "1" : ""); } catch (e) {} paintEffort30(); }
function plan33Payload(p, opt) { p.plan = !!((opt && opt.plan) || PLAN33.on || PLAN33.once) && !(opt && opt.noplan); PLAN33.once = false; }
var _paintEffort33 = paintEffort30;
paintEffort30 = function () {
  _paintEffort33.apply(this, arguments);
  try { E30.pills.forEach(function (b) { b.classList.toggle("plan33", PLAN33.on); var l = b.querySelector(".eff30-l"); if (l && PLAN33.on && !/ · Plan$/.test(l.textContent)) l.textContent += " · Plan"; if (PLAN33.on) b.title += " Plan mode is on: Novion shows a plan and waits for your OK before it builds."; }); } catch (e) {}
};
effortMenu30 = function (anchor) {
  var cur = effortNow30(), items = [{ header: "EFFORT" }];
  EFFORTS30.forEach(function (x) {
    items.push({ icon: "eff30", label: x[1], sub: x[2] + (effortLocked30(x[0]) ? " · free account" : ""), right: cur === x[0] ? icon("check") : null, fn: function () { setEffort30(x[0]); } });
  });
  items.push("-", { header: "MODE" }, { icon: "book", label: "Plan first", sub: "Novion shows a plan and waits for your OK before it changes anything", right: PLAN33.on ? icon("check") : null, fn: function () { setPlan33(!PLAN33.on); toast(PLAN33.on ? "Plan mode on: Novion will show a plan before it builds anything" : "Plan mode off"); } });
  menu(anchor, items, "up");
};
function planCard33(v, plan, canAct) {
  if (!v || !plan || !Array.isArray(plan.steps) || !plan.steps.length) return null;
  var ol = h("ol", { class: "pl33-s" });
  plan.steps.forEach(function (s) { ol.appendChild(h("li", { text: s })); });
  var qs = null;
  if (plan.questions && plan.questions.length) { var ul = h("ul"); plan.questions.forEach(function (q) { ul.appendChild(h("li", { text: q })); }); qs = h("div", { class: "pl33-q" }, h("b", { text: "Before I start" }), ul); }
  var acts = null;
  if (canAct) {
    var go = h("button", { class: "btn small pl33-go", text: "Build it" }), chg = h("button", { class: "btn ghost small pl33-ch", text: "Change it" });
    acts = h("div", { class: "pl33-a" }, go, chg);
    go.onclick = function () {
      if (S.streaming) { toast("Wait for Novion to finish, then tap Build it"); return; }
      setPlan33(false);
      acts.replaceWith(h("div", { class: "pl33-ok", text: "Approved" }));
      send("Approved. Build it as planned.", [], { noplan: true });
    };
    chg.onclick = function () { PLAN33.once = true; el.input.value = "Change the plan: "; grow(); el.input.focus(); };
  }
  var card = h("div", { class: "plan33" },
    h("div", { class: "pl33-h" }, h("span", { class: "pl33-i", html: "<svg viewBox=\"0 0 16 16\"><path d=\"M3 3.5h10M3 8h10M3 12.5h6\"/></svg>" }), h("span", { text: "Plan" }), h("span", { class: "pl33-n", text: plan.steps.length + (plan.steps.length === 1 ? " step" : " steps") })),
    plan.summary ? h("p", { class: "pl33-sum", text: plan.summary }) : null, ol, qs, acts);
  var old = v.root.querySelector(".plan33"); if (old) old.remove();
  if (v.body && v.body.parentNode) v.body.parentNode.insertBefore(card, v.body.nextSibling); else v.root.appendChild(card);
  return card;
}
function planEvent33(v, am, ev) { try { if (am && am.content) am.content.plan33 = ev.plan; planCard33(v, ev.plan, true); scrollEnd(); } catch (e) {} }
var _aiMsg33 = aiMsg;
aiMsg = function (m, isLast) {
  var w = _aiMsg33.apply(this, arguments);
  try {
    var c = (m && m.content) || {};
    if (Array.isArray(c.steers33) && c.steers33.length) {
      var et = w.children[1];
      c.steers33.forEach(function (x) { var ch = h("div", { class: "st33 read33" }, h("span", { class: "st33-y", text: "You" }), h("span", { class: "st33-t", text: x.text }), h("span", { class: "st33-s", text: "sent while Novion worked" })); if (et) et.appendChild(ch); });
    }
    if (c.plan33 && c.plan33.steps) {
      var last = S.msgs && S.msgs.length && S.msgs[S.msgs.length - 1] === m;
      planCard33({ root: w, body: w.querySelector(".body") }, c.plan33, !!(isLast || last) && !c.pending);
    }
  } catch (e) {}
  return w;
};

// More slash commands, the Claude Code way: /plan, /test, /review, /init, /explain, /undo, /effort, /new.
function undoLast33() {
  var list = (S.msgs || []).filter(function (x) { var c = x.content || {}; return x.role === "assistant" && x.id && c.ck32 && c.ch32 && !c.undone32 && !c.pending; });
  var m = list[list.length - 1];
  if (!m) { toast("There are no file changes to undo in this chat."); return; }
  api("/api/msgs/undo", { msg_id: m.id, action: "undo" }).then(function (r) { m.content.undone32 = { at: Date.now() }; toast(undoSum32(r, false)); closeArt(); if (S.conv) openConv(S.conv.id, true); }).catch(fail);
}
var EFF_WORDS33 = { low: "low", l: "low", medium: "medium", med: "medium", m: "medium", high: "high", h: "high", extra: "extra", x: "extra", xhigh: "xhigh", "extra high": "xhigh", "extra-high": "xhigh", extrahigh: "xhigh", max: "xhigh" };
SLASH.push(
  { cmd: "/plan", text: function (a) { PLAN33.once = true; return a || "Look at this project and plan the next step."; } },
  { cmd: "/test", text: function (a) { return "Run this project's tests. If anything fails, fix the code and run them again until they all pass, then tell me briefly what you changed." + (a ? " " + a : ""); } },
  { cmd: "/review", text: function (a) { return "Review the code in this chat like a senior engineer: look for bugs, missing edge cases, security problems and confusing code. Fix what matters, add tests for the bugs you find, run the tests, and give me a short list of what you changed." + (a ? " Focus on: " + a : ""); } },
  { cmd: "/init", text: function () { return "Read this chat's files and write NOVION.md: what the project is, how to run it and its tests, the main files, and the conventions the code follows. Keep it short."; } },
  { cmd: "/explain", text: function (a) { return a ? "Explain how " + a + " works in this project's code, pointing to the files." : "Explain how this project's code works: the main files, how they fit together, and how to run it. Keep it short."; } },
  { cmd: "/undo", text: function () { setTimeout(undoLast33, 0); return ""; } },
  { cmd: "/effort", text: function (a) { var k = EFF_WORDS33[String(a || "").trim().toLowerCase()]; if (k) { setEffort30(k); toast("Effort: " + effortLabel30(effortNow30())); } else toast("Use /effort low, medium, high, extra or max. Now: " + effortLabel30(effortNow30())); return ""; } },
  { cmd: "/new", text: function () { setTimeout(function () { newChat(); }, 0); return ""; } }
);
SLASH_DESC["/plan"] = "Plan first and wait for your OK";
SLASH_DESC["/test"] = "Run the tests and fix what fails";
SLASH_DESC["/review"] = "Review the code, fix bugs, add tests";
SLASH_DESC["/init"] = "Write NOVION.md with this project's rules";
SLASH_DESC["/explain"] = "Explain how the code works";
SLASH_DESC["/undo"] = "Undo the last reply's file changes";
SLASH_DESC["/effort"] = "Set effort: low, medium, high, extra, max";
SLASH_DESC["/new"] = "Start a new chat";
["/test", "/review", "/init", "/undo", "/new"].forEach(function (k) { SLASH_NOARG[k] = 1; });

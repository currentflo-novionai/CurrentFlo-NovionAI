// ------------------------------------------------------------------ Novion v32 (2026-12-18): Claude Code's task list and undo.
// The task list: when Novion works through a bigger job it shows its plan as a checklist (todo_write) that ticks off live.
// Undo: a reply that changed files gets "Undo changes", which puts every file back as it was before that reply (and Redo).
var TODO_ST32 = { completed: "completed", complete: "completed", done: "completed", in_progress: "in_progress", "in-progress": "in_progress", doing: "in_progress", active: "in_progress" };
function todosNorm32(a) {
  var list = a && (a.todos != null ? a.todos : a.items);
  if (typeof list === "string") { try { list = JSON.parse(list); } catch (e) { list = []; } }
  if (!Array.isArray(list)) return [];
  var out = [], seen = false;
  list.forEach(function (x) {
    if (out.length >= 20) return;
    var it = typeof x === "string" ? { content: x } : (x || {});
    var c = String(it.content || it.task || it.title || it.text || "").replace(/\s+/g, " ").trim().slice(0, 140);
    if (!c) return;
    var st = TODO_ST32[String(it.status || "").toLowerCase()] || "pending";
    if (st === "in_progress") { if (seen) st = "pending"; seen = true; }
    out.push({ content: c, status: st });
  });
  return out;
}
function todoCard32(v, list, live) {
  try {
    if (!v || !v.extrasTop || !Array.isArray(list)) return;
    if (!list.length) { if (v.todo32) { v.todo32.remove(); v.todo32 = null; } return; }
    var done = list.filter(function (t) { return t.status === "completed"; }).length, cur = list.filter(function (t) { return t.status === "in_progress"; })[0];
    var all = done === list.length;
    var ul = h("ul", { class: "tdl32" });
    list.forEach(function (t) {
      ul.appendChild(h("li", { class: "td32 " + t.status }, h("span", { class: "box32", html: t.status === "completed" ? "<svg viewBox=\"0 0 16 16\"><path d=\"M3.5 8.5l3 3 6-7\"/></svg>" : "" }), h("span", { class: "tx32", text: t.content })));
    });
    var meta = h("span", { class: "tdm32", text: done + " of " + list.length + " done" });
    var lbl = h("span", { class: "tdh32", text: all ? "Tasks done" : cur && live ? cur.content : "Tasks" });
    var d = h("details", { class: "todos32" + (all ? " all32" : "") }, h("summary", null, icon("chev", "chev"), h("span", { class: "tdi32", html: "<svg viewBox=\"0 0 16 16\"><path d=\"M2.5 4h2M2.5 8h2M2.5 12h2M6.5 4h7M6.5 8h7M6.5 12h7\"/></svg>" }), lbl, meta), ul);
    d.open = v.todo32 ? (all ? false : (v.todo32.dataset.user32 ? v.todo32.open : true)) : !all;
    if (v.todo32 && v.todo32.dataset.user32) d.dataset.user32 = "1";
    d.addEventListener("toggle", function () { d.dataset.user32 = "1"; });
    if (v.todo32 && v.todo32.parentNode) v.todo32.parentNode.replaceChild(d, v.todo32);
    else { var st = v.extrasTop.querySelector(":scope > details.steps"); if (st) v.extrasTop.insertBefore(d, st); else v.extrasTop.appendChild(d); }
    v.todo32 = d;
  } catch (e) {}
}
function todosEvent32(v, am, ev) {
  try { var list = todosNorm32({ todos: ev.todos }); if (am && am.content) am.content.todos = list; todoCard32(v, list, true); scrollEnd(); } catch (e) {}
}
var _addStep32 = addStep;
addStep = function (v, t) {
  if (t && t.name === "todo_write") { try { if (t.input) todoCard32(v, todosNorm32(t.input), true); } catch (e) {} return; }
  return _addStep32.apply(this, arguments);
};
var _stepInfo32 = stepInfo;
stepInfo = function (t) {
  if (t && t.name === "todo_write") return { ed: "Updated the task list", ing: "Updating the task list…", sub: "", group: "todo32", app: "" };
  return _stepInfo32.apply(this, arguments);
};
var _aiMsg32 = aiMsg;
aiMsg = function (m, isLast) {
  var w = _aiMsg32.apply(this, arguments);
  try {
    var c = (m && m.content) || {};
    if (Array.isArray(c.todos) && c.todos.length) {
      var v = { root: w, extrasTop: w.children[1] };
      var old = w.querySelector("details.todos32"); if (old) v.todo32 = old;
      todoCard32(v, todosNorm32({ todos: c.todos }), !!c.pending);
    }
  } catch (e) {}
  return w;
};

// ---- Undo / redo a reply's file changes
function undoSum32(r, redo) {
  var a = (r.restored || []).length, b = (r.removed || []).length, c = (r.brought_back || []).length;
  var parts = [];
  if (a) parts.push(a + (a === 1 ? " file put back" : " files put back"));
  if (b) parts.push(b + (b === 1 ? " new file removed" : " new files removed"));
  if (c) parts.push(c + (c === 1 ? " file brought back" : " files brought back"));
  return (redo ? "Redone" : "Undone") + (parts.length ? ": " + parts.join(", ") : ": nothing needed changing") + ((r.missing || []).length ? ". Couldn't find an older version of " + r.missing.join(", ") : "") + ".";
}
function undoBtn32(m) {
  var c = m.content || {}, undone = !!c.undone32;
  var wrap = h("span", { class: "undo32w" });
  if (undone) wrap.appendChild(h("span", { class: "undone32", text: "Changes undone" }));
  var label = undone ? "Redo changes" : "Undo changes";
  var b = h("button", { class: "undo32", title: undone ? "Put this reply's file changes back" : "Put every file back the way it was before this reply", text: label });
  var reset = function () { b.dataset.sure = ""; b.textContent = label; b.classList.remove("sure32"); };
  b.onclick = function () {
    if (b.disabled) return;
    if (b.dataset.sure !== "1") {
      b.dataset.sure = "1"; b.classList.add("sure32");
      b.textContent = undone ? "Tap again to redo" : "Tap again to undo this reply's file changes";
      setTimeout(function () { if (b.dataset.sure === "1") reset(); }, 5000);
      return;
    }
    b.disabled = true; b.textContent = undone ? "Redoing…" : "Undoing…";
    api("/api/msgs/undo", { msg_id: m.id, action: undone ? "redo" : "undo" }).then(function (r) {
      if (undone) delete c.undone32; else c.undone32 = { at: Date.now() };
      toast(undoSum32(r, undone));
      closeArt();
      if (S.conv) openConv(S.conv.id, true);
    }).catch(function (e) { b.disabled = false; reset(); fail(e); });
  };
  wrap.appendChild(b);
  return wrap;
}
var _msgActions32 = msgActions;
msgActions = function (m, isLast) {
  var a = _msgActions32.apply(this, arguments);
  try { var c = (m && m.content) || {}; if (m && m.id && c.ck32 && c.ch32 && !c.pending) a.appendChild(undoBtn32(m)); } catch (e) {}
  return a;
};

// ---------------------------------------------------------------- Tasks window
function tasksView() {
  stopStream(); S.view = "tasks"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  el.title.textContent = "Tasks"; clear(el.dock);
  var wrap = h("div", { class: "col", style: "padding:20px 20px 40px" }, h("div", { class: "empty", text: "Loading tasks…" }));
  clear(el.thread).appendChild(wrap);
  api("/api/tasks").then(function (r) {
    if (S.view !== "tasks") return;
    clear(wrap);
    wrap.appendChild(h("div", { class: "btnrow", style: "justify-content:space-between;align-items:flex-start" },
      h("div", null, h("h2", { text: "Tasks", style: "margin:0" }), h("p", { style: "color:var(--muted);margin:4px 0 0", text: "Jobs Novion works on in the background. Open one to follow it live or keep developing the idea." })),
      h("button", { class: "btn", onclick: function () { newChat(); S.newTask = true; if (el.input) { el.input.placeholder = "Describe the task: what should Novion build, research or run?"; el.input.focus(); } } }, icon("plus"), "New task")));
    var fin = r.tasks.filter(function (t) { return t.status === "done"; });
    if (fin.length) wrap.appendChild(h("div", { class: "btnrow", style: "margin-top:10px" }, h("button", { class: "btn ghost small danger", text: "Clear finished (" + fin.length + ")", onclick: function () { if (!confirm("Delete all " + fin.length + " finished tasks?")) return; delTasks(fin.map(function (t) { return t.id; })); } })));
    var list = h("div", { class: "tasklist" });
    if (!r.tasks.length) list.appendChild(h("div", { class: "empty", text: "No tasks yet. Ask Novion to build, research or set something up and it shows up here." }));
    var label = { running: "Running", done: "Done", paused: "Paused", stopped: "Stopped" };
    r.tasks.forEach(function (t) {
      var pct = t.total ? Math.round(t.done / t.total * 100) : 0;
      var actions = h("div", { class: "btnrow" },
        h("button", { class: "btn ghost small", text: "Open", onclick: function () { openConv(t.id); } }),
        h("button", { class: "btn small", text: t.status === "running" ? "Add to it" : "Develop further", onclick: function () { developTask(t); } }));
      if (t.status === "running") actions.appendChild(h("button", { class: "btn danger small", text: "Stop", onclick: function () { api("/api/chat/stop", { conv_id: t.id }).then(tasksView).catch(fail); } }));
      else if (t.status === "paused" || t.status === "stopped") actions.appendChild(h("button", { class: "btn ghost small", text: "Resume", onclick: function () { openConv(t.id); setTimeout(function () { send("continue", [], {}); }, 600); } }));
      if (t.status !== "running") actions.appendChild(h("button", { class: "btn ghost small danger", text: "Delete", onclick: function () { if (!confirm("Delete this task and its chat?")) return; delTasks([t.id]); } }));
      list.appendChild(h("div", { class: "taskcard st-" + t.status },
        h("div", { class: "tc-top" }, h("span", { class: "tc-chip" }, h("span", { class: "dot " + (t.status === "running" ? "run" : t.status === "done" ? "ok" : "bad") }), label[t.status] || t.status), h("small", { text: ago(t.updated) })),
        h("b", { class: "tc-title", text: t.title || "Untitled task" }),
        t.goal ? h("div", { class: "tc-goal", text: t.goal }) : null,
        h("div", { class: "tc-bar" }, h("span", { style: "width:" + pct + "%" })),
        h("div", { class: "tc-meta", text: t.done + " of " + t.total + " steps done · " + t.moves + " moves" + (t.finished ? " · " + t.finished + " finished overall" : "") }),
        t.next && t.next.length ? h("div", { class: "tc-next", text: "Next ideas: " + t.next.join(" · ") }) : null,
        actions));
    });
    wrap.appendChild(list);
    if (r.tasks.some(function (t) { return t.status === "running"; })) setTimeout(function () { if (S.view === "tasks" && document.visibilityState === "visible") tasksView(); }, 6000);
  }).catch(fail);
}
function delTasks(ids) {
  Promise.all(ids.map(function (id) { return api("/api/convs/delete", { id: id }); })).then(function () {
    S.convs = S.convs.filter(function (x) { return ids.indexOf(x.id) < 0; });
    toast(ids.length > 1 ? "Deleted " + ids.length + " tasks" : "Task deleted");
    tasksView();
  }).catch(fail);
}
function developTask(t) {
  openConv(t.id);
  setTimeout(function () {
    if (!el.input) return;
    el.input.value = t.status === "running" ? "Also: " : "Keep developing this. Build on the original idea: pick the most valuable next steps" + (t.next && t.next.length ? " (like " + t.next.slice(0, 2).join(" and ") + ")" : "") + " and do them.";
    el.input.focus();
    try { el.input.dispatchEvent(new Event("input")); } catch (e) {}
  }, 500);
}
function toolRequestCard(r) {
  var card = h("div", { class: "treq" },
    h("div", { class: "treq-h", text: "\uD83D\uDEE0\uFE0F New tool needed: " + r.name }),
    h("div", { class: "treq-p", text: r.purpose + (r.how ? " \u2014 " + r.how : "") }),
    h("div", { class: "btnrow" },
      h("button", { class: "btn small", text: "Build this tool", onclick: function () { if (S.streaming) return; card.parentNode && card.parentNode.removeChild(card); send("Build the new tool \"" + r.name + "\": " + r.purpose + (r.how ? ". " + r.how : "") + ". Then continue the plan.", [], {}); } }),
      h("button", { class: "btn ghost small", text: "Skip", onclick: function () { card.parentNode && card.parentNode.removeChild(card); } })));
  return card;
}
function renderPlan(v, p) {
  if (!p || !p.tasks || !p.tasks.length) return;
  if (v.planBox && v.planBox.parentNode) v.planBox.parentNode.removeChild(v.planBox);
  var mk = { todo: "\u25CB", doing: "\u25D0", done: "\u2713", failed: "\u2715", blocked: "\u23F8" };
  var done = p.tasks.filter(function (t) { return t.status === "done"; }).length;
  var rows = (p.goal ? [h("div", { class: "plan-goal", text: p.goal })] : []).concat(p.tasks.map(function (t) { return h("div", { class: "plan-t st-" + (t.status || "todo") }, h("span", { class: "plan-m", text: mk[t.status] || mk.todo }), h("span", { class: "plan-x", text: t.title + (t.note ? " \u2014 " + t.note : "") })); }));
  var box = h("details", { class: "think plan" }, h("summary", null, icon("chev", "chev"), h("span", { text: "Plan \u00B7 " + done + "/" + p.tasks.length + " done" })), h("div", { class: "tx plan-list" }, rows));
  box.open = done < p.tasks.length;
  v.planBox = box;
  v.extrasTop.insertBefore(box, v.extrasTop.firstChild);
}
function renderQuestions(v, qs) {
  if (!qs || !qs.length) return;
  v.extras.appendChild(h("div", { class: "oh-q" }, h("div", { class: "oh-qh", text: "Open questions (OHSAQ: Question)" }), h("ul", null, qs.map(function (q) { return h("li", { text: q }); }))));
}


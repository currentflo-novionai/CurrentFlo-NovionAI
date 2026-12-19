// ------------------------------------------------------------------ Novion v13 (2026-12-03): Projects Autopilot + Tasks (20-30 steps); main chat stays simple
P.stop13 = "M7 7h10v10H7z";
var J13 = { job: null, conv: null, seen: -1, sent: false, open: false, inflight: false };
function jobConv13() { return S.view === "chat" && S.conv && (S.conv.kind === "task" || S.conv.kind === "build") ? S.conv.id : null; }
function startJob13(kind, text, pid, btn) {
  text = String(text || "").trim();
  if (!text) { toast(kind === "build" ? "Describe what the council should build" : "Describe the task first", true); return; }
  if (btn) btn.disabled = true;
  toast(kind === "task" ? "Breaking it into steps…" : "Starting autopilot…");
  api("/api/jobs/start", { kind: kind, text: text, project_id: pid || null }).then(function (r) {
    S.convs.unshift({ id: r.conv_id, title: (r.job && (kind === "build" ? "Autopilot: " : "") + r.job.title) || "Task", kind: kind, project_id: pid || null, updated: Date.now() });
    J13.conv = null; openConv(r.conv_id);
  }).catch(function (e) { if (btn) btn.disabled = false; if (e.status === 402 && typeof showPlans === "function") showPlans(e.message); else fail(e); });
}
function jobAct13(path, j, then) { api(path, { id: j.id }).then(function (r) { if (r.job && J13.conv === j.conv_id) { J13.job = r.job; paintJobBar13(); } if (then) then(r); }).catch(fail); }
function paintJobBar13() {
  var old = document.querySelector(".jobbar13");
  var cid = jobConv13(), j = J13.job, col = el.dock && el.dock.querySelector(".col");
  if (!cid || !j || J13.conv !== cid || !col) { if (old) old.remove(); return; }
  var build = j.kind === "build", runn = j.status === "running";
  var label = build ? (runn ? "Autopilot running" : j.status === "paused" ? "Autopilot paused" : j.status === "done" ? "Autopilot finished" : "Autopilot stopped")
    : (j.status === "done" ? "Task finished" : runn ? "Task running" : j.status === "paused" ? "Task paused" : "Task stopped");
  var meta = build ? j.iter + (j.iter === 1 ? " iteration" : " iterations") : j.done + " of " + j.total + " steps";
  var act = runn ? h("button", { class: "btn ghost small danger", onclick: function () { jobAct13("/api/jobs/stop", j, function () { if (S.streaming) stopStream(true); }); } }, icon("stop13"), "Stop")
    : (j.status !== "done" ? h("button", { class: "btn small", text: "Resume", onclick: function () { jobAct13("/api/jobs/resume", j, function () { setTimeout(jobPoll13, 300); }); } }) : null);
  var pct = j.total ? Math.round(j.done / j.total * 100) : 0;
  var note = j.status === "paused" && j.note ? j.note : (build && j.note ? (j.status === "done" ? j.note : "Next: " + j.note) : (!build && runn && j.steps[j.cur] ? "Now: " + j.steps[j.cur].title : ""));
  var bar = h("div", { class: "jobbar13 st-" + j.status },
    h("div", { class: "jb-row" }, h("span", { class: "dot " + (runn ? "run" : j.status === "done" ? "ok" : "bad") }), h("b", { text: label }), h("span", { class: "jb-meta", text: " · " + meta }), h("div", { class: "spacer" }),
      !build ? h("button", { class: "btn ghost small", text: J13.open ? "Hide steps" : "Steps", onclick: function () { J13.open = !J13.open; paintJobBar13(); } }) : null, act),
    !build ? h("div", { class: "tc-bar" }, h("span", { style: "width:" + pct + "%" })) : null,
    note ? h("div", { class: "jb-note", text: note }) : null,
    !build && J13.open ? h("ol", { class: "jb-steps" }, j.steps.map(function (s) { return h("li", { class: "s-" + s.status }, h("span", { text: s.title }), s.result ? h("small", { text: s.result }) : null); })) : null);
  if (old) old.replaceWith(bar); else col.insertBefore(bar, col.firstChild);
}
function jobPoll13() {
  var cid = jobConv13();
  if (!cid) { if (J13.conv) { J13.conv = null; J13.job = null; } paintJobBar13(); return; }
  if (document.visibilityState !== "visible" || J13.inflight) return;
  J13.inflight = true;
  api("/api/jobs/conv/" + cid).then(function (r) {
    J13.inflight = false;
    if (jobConv13() !== cid) return;
    var j = r.job, first = J13.conv !== cid;
    J13.conv = cid; J13.job = j;
    if (first) { J13.seen = j ? j.iter : -1; J13.sent = false; }
    paintJobBar13();
    if (!j || S.streaming) return;
    if (J13.sent || j.iter !== J13.seen) { J13.sent = false; J13.seen = j.iter; openConv(cid, true); return; }
    if (j.status === "running" && !j.busy && (!j.next_run || j.next_run <= Date.now() + 4000)) { J13.sent = true; send("", [], { regenerate: true, job_step: true }); }
  }, function () { J13.inflight = false; });
}
setInterval(jobPoll13, 3000);
var _renderThread13 = renderThread;
renderThread = function () {
  _renderThread13();
  paintJobBar13();
  var cid = jobConv13();
  if (cid && J13.conv !== cid) setTimeout(jobPoll13, 150);
};
// A job step shows as a slim divider instead of a chat bubble.
var _userMsg13 = userMsg;
userMsg = function (m) {
  var c = m.content || {};
  if (c.job) return h("div", { class: "msg jobstep13" }, h("span", { class: "js-k", text: c.job.label || "Step" }), c.job.title ? h("span", { class: "js-t", text: c.job.title }) : null);
  return _userMsg13(m);
};
// "/task" in the main box starts a real task.
var _send13 = send;
send = function (text, atts, opt) {
  if (S.newTask && !S.conv && text && !(opt && opt.job_step)) { S.newTask = false; startJob13("task", text, S.newProject, null); return; }
  return _send13(text, atts, opt);
};

// ---- Tasks: one request, 20-30 steps
function jobCard13(j, onChange) {
  var runn = j.status === "running", pct = j.total ? Math.round(j.done / j.total * 100) : 0;
  var lbl = { running: "Running", done: "Done", paused: "Paused", stopped: "Stopped" }[j.status] || j.status;
  var acts = h("div", { class: "btnrow" }, h("button", { class: "btn ghost small", text: "Open", onclick: function () { openConv(j.conv_id); } }));
  if (runn) acts.appendChild(h("button", { class: "btn danger small", text: "Stop", onclick: function () { jobAct13("/api/jobs/stop", j, onChange); } }));
  else if (j.status !== "done") acts.appendChild(h("button", { class: "btn small", text: "Resume", onclick: function () { jobAct13("/api/jobs/resume", j, onChange); } }));
  if (!runn) acts.appendChild(h("button", { class: "btn ghost small danger", text: "Delete", onclick: function () { if (!confirm("Delete this and its chat?")) return; jobAct13("/api/jobs/delete", j, function () { S.convs = S.convs.filter(function (c) { return c.id !== j.conv_id; }); renderSide(); onChange(); }); } }));
  var build = j.kind === "build";
  var meta = build ? (j.total ? j.done + " of " + j.total + " items · " : "") + j.iter + " rounds" + (j.note ? (runn ? " · next: " : " · ") + j.note : "") : j.done + " of " + j.total + " steps" + (runn && j.steps[j.cur] ? " · now: " + j.steps[j.cur].title : "");
  return h("div", { class: "taskcard st-" + j.status },
    h("div", { class: "tc-top" }, h("span", { class: "tc-chip" }, h("span", { class: "dot " + (runn ? "run" : j.status === "done" ? "ok" : "bad") }), lbl), h("small", { text: ago(j.updated) })),
    h("b", { class: "tc-title", text: j.title || "Untitled" }),
    h("div", { class: "tc-goal", text: j.goal }),
    build ? null : h("div", { class: "tc-bar" }, h("span", { style: "width:" + pct + "%" })),
    h("div", { class: "tc-meta", text: meta }),
    acts);
}
tasksView = function () {
  stopStream(); S.view = "tasks"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  el.title.textContent = "Tasks"; clear(el.dock);
  var ta = h("textarea", { class: "ta", rows: "3", placeholder: "One big request. Example: Build a landing page for my bakery with an order form, then write 5 launch posts for it." });
  var go = h("button", { class: "btn", onclick: function () { startJob13("task", ta.value, null, go); } }, icon("spark"), "Break it down and start");
  ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go.click(); });
  var list = h("div", { class: "tasklist" }, h("div", { class: "empty", text: "Loading…" }));
  clear(el.thread).appendChild(h("div", { class: "col", style: "padding:20px 20px 40px" },
    h("h2", { text: "Tasks", style: "margin:0" }),
    h("p", { style: "color:var(--muted);margin:4px 0 14px", text: "Give Novion one big request. It splits it into 20–30 steps and works through them in order, even with the app closed." }),
    h("div", { class: "newjob13" }, ta, h("div", { class: "btnrow", style: "justify-content:flex-end;margin-top:8px" }, go)), list));
  function load() {
    api("/api/jobs?kind=task").then(function (r) {
      if (S.view !== "tasks") return;
      clear(list);
      if (!r.jobs.length) list.appendChild(h("div", { class: "empty", text: "No tasks yet." }));
      r.jobs.forEach(function (j) { list.appendChild(jobCard13(j, load)); });
      if (r.jobs.some(function (j) { return j.status === "running"; })) setTimeout(function () { if (S.view === "tasks" && document.visibilityState === "visible") load(); }, 6000);
    }).catch(fail);
  }
  load();
  setTimeout(function () { ta.focus(); }, 50);
};

// ---- Projects: Autopilot (the council keeps building until you press Stop)
var AP13 = [["globe", "Website", "A modern, responsive website for "], ["spark", "Game", "A polished browser game in one HTML file: "], ["code", "Web app", "A web app that "], ["tool", "Code", "A well-tested code library that "]];
function autopilotCard13(pid, jobs) {
  var ta = h("textarea", { class: "ta", rows: "2", placeholder: "What should the council build? e.g. A neon arcade space shooter with levels and a high-score table" });
  var go = h("button", { class: "btn", onclick: function () { startJob13("build", ta.value, pid, go); } }, icon("spark"), "Start autopilot");
  var chips = h("div", { class: "ap-chips" }, AP13.map(function (a) { return h("button", { class: "pillbtn", onclick: function () { ta.value = a[2]; ta.focus(); } }, icon(a[0]), h("span", { text: a[1] })); }));
  var list = h("div", { class: "tasklist", style: "margin-top:12px" });
  jobs.filter(function (j) { return j.kind === "build"; }).forEach(function (j) { list.appendChild(jobCard13(j, function () { projectView(pid); })); });
  return h("div", { class: "autopilot13" },
    h("div", { class: "ap-h" }, icon("spark"), h("b", { text: "Autopilot" })),
    h("p", { class: "ap-sub", text: "Websites, apps, games, code: the council writes a checklist, builds it one item at a time, and stops when it is done." }),
    chips, ta, h("div", { class: "btnrow", style: "justify-content:flex-end;margin-top:8px" }, go), list);
}
var _projectView13 = projectView;
projectView = function (id) {
  _projectView13(id);
  api("/api/jobs?project=" + encodeURIComponent(id)).then(function (r) {
    var tries = 0;
    (function ins() {
      if (S.view !== "project" || !S.project) { if (tries++ < 60) setTimeout(ins, 100); return; }
      var col = el.thread.querySelector(".col");
      if (!col || S.project.id !== id || col.querySelector(".autopilot13")) { if (!col && tries++ < 60) setTimeout(ins, 100); return; }
      col.insertBefore(autopilotCard13(id, r.jobs || []), col.children[1] || null);
    })();
  }).catch(function () {});
};


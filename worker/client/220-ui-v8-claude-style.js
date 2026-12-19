// ------------------------------------------------------------------ Novion UI v8 (2026-12-02): Claude-style
// One calm chat: no model/mode/ensemble pickers, no plan cards, no thought dumps, collapsed tool steps,
// one fast model answering (the server skips helper-model deliberation when fast:true is sent).
try { S.ensemble = false; localStorage.setItem("novion_ensemble", "0"); } catch (e) { S.ensemble = false; }
S.mode = "moldav";

function paintChips8() {
  if (!el.chips) return;
  clear(el.chips);
  var chip = function (label, off) { el.chips.appendChild(h("button", { class: "chip8", title: "Turn off", onclick: off }, label, h("span", { class: "x8", text: "×" }))); };
  if (S.research) chip("Research", function () { S.research = false; try { localStorage.setItem("novion_research", ""); } catch (e) {} if (el.input) el.input.placeholder = S.conv ? "Reply to Novion…" : "How can I help you today?"; paintChips8(); });
  if (S.think) chip("Extended thinking", function () { S.think = false; try { localStorage.setItem("novion_think", ""); } catch (e) {} paintChips8(); });
  if (S.settings && S.settings.web === false) chip("Web search off", function () { S.settings.web = true; api("/api/settings", { web: true }).catch(fail); paintChips8(); });
}

composer = function () {
  var ta = h("textarea", { rows: 1, placeholder: S.conv ? "Reply to Novion…" : "How can I help you today?", oninput: grow });
  ta.addEventListener("input", function () { slashPop(ta); });
  ta.addEventListener("blur", function () { setTimeout(slashHide, 120); setTimeout(function () { document.body.classList.remove("typing"); }, 120); });
  ta.addEventListener("focus", function () { if (isMobile()) document.body.classList.add("typing"); });
  ta.onkeydown = function (e) { if (slashKeys(e)) return; if (enterSends9(e)) { e.preventDefault(); submit(); } };
  ta.addEventListener("paste", function (e) { var f = Array.prototype.slice.call((e.clipboardData && e.clipboardData.files) || []); if (f.length) { e.preventDefault(); attachFiles(f); } });
  el.input = ta;
  el.atts = h("div", { class: "atts", style: "justify-content:flex-start" });
  renderAtts();
  el.chips = h("div", { class: "chips8" });
  el.sendBtn = h("button", { class: "send", title: "Send", onclick: function () { if (S.streaming && !el.input.value.trim()) stopStream(true); else submit(); } }, icon("send"));
  var plus = h("button", { class: "iconbtn plusb", title: "Add files, connectors and tools", onclick: function (e) { plusMenu(e.currentTarget); } }, icon("plus"));
  var row = h("div", { class: "row" }, plus, el.chips, h("div", { class: "grow" }));
  try { row.appendChild(micBtn()); } catch (e) {}
  try { row.appendChild(h("button", { class: "iconbtn call6b", title: "Voice conversation", onclick: function (e) { e.preventDefault(); callMode6(); } }, "📞")); } catch (e) {}
  row.appendChild(el.sendBtn);
  var box = h("div", { class: "composer" }, el.atts, ta, row);
  box.addEventListener("dragover", function (e) { e.preventDefault(); });
  box.addEventListener("drop", function (e) { e.preventDefault(); attachFiles(Array.prototype.slice.call(e.dataTransfer.files || [])); });
  paintChips8();
  setSendState();
  return box;
};

// "+" menu: same tools as before, minus the money brief; toggles repaint the chips; web search joins the list.
var _plusMenu8 = plusMenu;
plusMenu = function (anchor) {
  var _m = menu;
  menu = function (a, items, dir) {
    menu = _m;
    var out = [], skip = false;
    items.forEach(function (it) {
      if (skip) return;
      if (it && it.header === "AUTOMATIONS") { skip = true; return; }
      if (it && it.label === "Daily money brief") return;
      if (it && it.fn && (it.label === "Think harder" || it.label === "Research")) {
        var f = it.fn, isThink = it.label === "Think harder";
        it = { icon: it.icon, label: isThink ? "Extended thinking" : "Research", sub: it.sub, right: it.right, fn: function () { f.apply(this, arguments); paintChips8(); } };
        out.push(it);
        if (!isThink) out.push({ icon: "globe", label: "Web search", sub: "Look things up online", right: (S.settings && S.settings.web === false) ? null : icon("check"), fn: function () { S.settings.web = !(S.settings.web !== false); api("/api/settings", { web: S.settings.web }).catch(fail); paintChips8(); } });
        return;
      }
      out.push(it);
    });
    while (out.length && out[out.length - 1] === "-") out.pop();
    return _m(a, out, dir);
  };
  try { return _plusMenu8(anchor); } finally { menu = _m; }
};

// Home: a greeting and the box. Nothing else.
newChat = function (noPush, projectId) {
  stopStream();
  S.view = "chat"; S.conv = null; S.msgs = []; S.artifacts = {}; S.newProject = projectId || null;
  closeArt(); renderSide(); closeSideMobile();
  if (!noPush && location.pathname !== "/") history.pushState(null, "", "/");
  el.title.textContent = projectId ? ("New chat in " + ((S.projects.find(function (p) { return p.id === projectId; }) || {}).name || "project")) : "";
  var hr = new Date().getHours();
  var greet = hr < 5 ? "Good evening" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
  var first = (S.settings.name || S.user.name || "").split(" ")[0];
  clear(el.thread); clear(el.dock);
  var col = h("div", { class: "col hello" },
    h("h1", null, logo(), greet + (first && first !== "Guest" ? ", " + first : "")),
    composer(),
    h("div", { class: "starters" },
      starter("code", "Write code", "Write code that "),
      starter("tool", "Build a tool", "Build a tool that "),
      starter("globe", "Research", "/research "),
      starter("file", "Analyze a file", "Analyze the attached file and tell me what matters: "),
      starter("edit", "Write", "Help me write ")));
  el.thread.appendChild(col);
  setTimeout(function () { el.input && el.input.focus(); }, 30);
};

// Sidebar: new chat, a few places, then the chat list.
renderSide = function () {
  var s = clear(el.side);
  s.appendChild(h("div", { class: "brand" }, logo(), h("b", { text: "Novion" }), h("div", { class: "grow" }), ib("side", "Collapse", toggleSide)));
  s.appendChild(h("button", { class: "newchat", onclick: function () { newChat(); } }, h("span", { class: "plus" }, icon("plus")), "New chat"));
  var nTasks = S.convs.filter(function (c) { return c.kind === "task"; }).length;
  [["search", "Search", searchView, S.view === "search"],
   ["folder", "Projects", projectsView, S.view === "projects" || S.view === "project"],
   ["refresh", "Tasks" + (nTasks ? " (" + nTasks + ")" : ""), tasksView, S.view === "tasks"],
   ["tool", "ToolBox & Pipelines", function () { openSettings("tools"); }, false]
  ].forEach(function (n) { s.appendChild(h("button", { class: "navitem" + (n[3] ? " on" : ""), onclick: n[2] }, icon(n[0]), n[1])); });
  var list = h("div", { class: "convlist" });
  var starred = S.convs.filter(function (c) { return c.starred; });
  if (starred.length) { list.appendChild(h("div", { class: "sect", text: "Starred" })); starred.forEach(function (c) { list.appendChild(convRow(c)); }); }
  list.appendChild(h("div", { class: "sect", text: "Recents" }));
  var rec = S.convs.filter(function (c) { return !c.starred; });
  if (!rec.length) list.appendChild(h("div", { style: "padding:6px 12px;color:var(--dim);font-size:13px", text: "No chats yet" }));
  rec.forEach(function (c) { list.appendChild(convRow(c)); });
  s.appendChild(list);
  var nm = S.user.name || "You";
  s.appendChild(h("button", { class: "me", title: "Settings", onclick: settingsHome4 }, h("div", { class: "avatar", text: nm.slice(0, 1).toUpperCase() }), h("div", { class: "who" }, nm, h("small", { text: S.user.guest ? "Guest" : planLabel() })), icon("dots")));
  paintTabs3();
};

// No thought dumps, plan cards, loop cards or follow-up chips. Tool steps stay collapsed on one calm line.
setThinking = function () {};
renderOhsaq = function () {};
renderQuestions = function () {};
renderPlan = function () {};
followUps = function () { return null; };
var _ensureSteps8 = ensureSteps;
ensureSteps = function (v) {
  var had = !!v.steps;
  _ensureSteps8(v);
  if (!had && v.steps && UI9.steps) { try { v.steps.setAttribute("open", ""); } catch (e) {} }
  if (!had && v.steps) { try { Object.defineProperty(v.steps, "open", { configurable: true, get: function () { return this.hasAttribute("open"); }, set: function () {} }); } catch (e) {} }
};

// Phone tab bar: no Models tab.
var _shell8 = shell;
shell = function () {
  _shell8();
  try { if (el.tabs) { var mt = el.tabs.querySelector("button[data-v='studio']"); if (mt) mt.remove(); } } catch (e) {}
};


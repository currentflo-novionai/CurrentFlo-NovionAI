// ------------------------------------------------------------------ Novion UI v3 (2026-11-30)
// Blue app look, fewer menus (5 sidebar items, grouped settings, one model+mode picker),
// a phone tab bar, and "Your models": Studio models and ensembles shared with Novion Console.
// Every override falls back to the previous version if it throws.
var ST3 = null;
var NAV3 = [
  ["Account", [["account", "user", "Account"], ["usage", "refresh", "Usage & plan"], ["general", "gear", "General"]]],
  ["AI", [["models", "spark", "Models & keys"], ["memory", "brain", "Memory"], ["lessons", "brain", "Brain"], ["skills", "book", "Skills"]]],
  ["Build", [["tools", "tool", "ToolBox"], ["connectors", "plug", "Pipelines"], ["secrets", "key", "Secrets"]]],
  ["Automate", [["automations", "spark", "Automations"], ["activity", "book", "Activity"], ["wallet", "key", "Wallet"]]],
  ["Devices", [["phone", "globe", "Phone & Apple"], ["network", "plug", "Network & Tunnels"], ["computers", "tool", "Devices"]]]
];
var EN3 = {
  debate: { tag: "Experiment", name: "Debate", d: "Models answer, read each other's answers and argue. A judge writes the final answer.", min: 2, max: 3, role: function (i) { return "Debater " + (i + 1); }, fin: "Judge", suf: "debate" },
  council: { tag: "Research", name: "Council", d: "Every model answers at once. A synthesizer merges them and flags where they disagree.", min: 2, max: 4, role: function (i) { return "Member " + (i + 1); }, fin: "Synthesizer", suf: "council" },
  pipeline: { tag: "Business", name: "Pipeline", d: "One drafts, the next checks it against your rules, the last polishes it and uses tools.", min: 1, max: 3, role: function (i) { return i ? "Checker " + i : "Drafter"; }, fin: "Finalizer", suf: "team" }
};
function signOut3() { api("/api/auth/logout", {}).then(function () { location.href = "/"; }); }
function ext3(u) { window.open(u, "_blank"); }

// ---- sidebar: New chat + 5 places + chats
var _renderSide0 = renderSide;
renderSide = function () {
  try {
    var s = clear(el.side);
    s.appendChild(h("div", { class: "brand" }, logo(), h("b", { text: "Novion" }), h("div", { class: "grow" }), ib("side", "Collapse", toggleSide)));
    s.appendChild(h("button", { class: "newchat", onclick: function () { newChat(); } }, h("span", { class: "plus" }, icon("plus")), "New chat"));
    var nTasks = S.convs.filter(function (c) { return c.kind === "task"; }).length;
    [["search", "Search", searchView, S.view === "search"],
     ["folder", "Projects", projectsView, S.view === "projects" || S.view === "project"],
     ["refresh", "Tasks" + (nTasks ? " (" + nTasks + ")" : ""), tasksView, S.view === "tasks"],
     ["spark", "Your models", function () { studioView(); }, S.view === "studio"],
     ["tool", "Build: ToolBox & Pipelines", function () { openSettings("tools"); }, false]
    ].forEach(function (n) { s.appendChild(h("button", { class: "navitem" + (n[3] ? " on" : ""), onclick: n[2] }, icon(n[0]), n[1])); });
    var list = h("div", { class: "convlist" });
    var starred = S.convs.filter(function (c) { return c.starred; });
    if (starred.length) { list.appendChild(h("div", { class: "sect", style: "padding-left:12px", text: "Starred" })); starred.forEach(function (c) { list.appendChild(convRow(c)); }); }
    var tk = S.convs.filter(function (c) { return c.kind === "task" && !c.starred; }).slice(0, 6);
    if (tk.length) { list.appendChild(h("div", { class: "sect", style: "padding-left:12px", text: "Tasks" })); tk.forEach(function (c) { list.appendChild(convRow(c)); }); }
    list.appendChild(h("div", { class: "sect", style: "padding-left:12px", text: "Recents" }));
    var rec = S.convs.filter(function (c) { return !c.starred && c.kind !== "task"; });
    if (!rec.length) list.appendChild(h("div", { style: "padding:6px 12px;color:var(--dim);font-size:13px", text: "No chats yet" }));
    rec.forEach(function (c) { list.appendChild(convRow(c)); });
    s.appendChild(list);
    var nm = S.user.name || "You";
    s.appendChild(h("button", { class: "me", title: "Settings", onclick: function () { openSettings(S.user.guest ? "account" : "general"); } }, h("div", { class: "avatar", text: nm.slice(0, 1).toUpperCase() }), h("div", { class: "who" }, nm, h("small", { text: S.user.guest ? "Guest" : planLabel() })), icon("gear")));
    paintTabs3();
  } catch (e) { _renderSide0(); }
};
userMenu = function () { openSettings(S.user && S.user.guest ? "account" : "general"); };

// ---- settings: grouped, with Console, Trader and Sign out at the bottom
var _openSettings0 = openSettings;
openSettings = function (pane, arg) {
  try {
    closeMenu(); closeSideMobile();
    if (!$(".overlay.settings")) {
      var ov = h("div", { class: "overlay settings" });
      ov.onclick = function (e) { if (e.target === ov) closeSettings(); };
      el.nav = h("nav");
      el.pane = h("div", { class: "pane" });
      ov.appendChild(h("div", { class: "modal" }, el.nav, el.pane));
      document.body.appendChild(ov);
      document.addEventListener("keydown", escClose);
    }
    var fns = { general: paneGeneral, models: paneModels, usage: paneUsage, skills: paneSkills, phone: panePhone, network: paneNetwork, connectors: paneConnectors, tools: paneTools, automations: paneAutomations, activity: paneActivity, wallet: paneWallet, secrets: paneSecrets, memory: paneMemory, lessons: paneLessons, account: paneAccount };
    S.settingsPane = fns[pane] ? pane : "general";
    clear(el.nav).appendChild(h("h3", { text: "Settings" }));
    NAV3.forEach(function (g) {
      el.nav.appendChild(h("div", { class: "navgrp", text: g[0] }));
      g[1].forEach(function (p) { el.nav.appendChild(h("button", { class: S.settingsPane === p[0] ? "on" : "", onclick: function () { openSettings(p[0]); } }, icon(p[1]), p[2])); });
    });
    el.nav.appendChild(h("div", { class: "navgrp", text: "Novion" }));
    el.nav.appendChild(h("button", { onclick: function () { closeSettings(); studioView(); } }, icon("spark"), "Your models"));
    el.nav.appendChild(h("button", { onclick: function () { ext3("https://console.novion.currentflo.com"); } }, icon("key"), "Console ↗"));
    el.nav.appendChild(h("button", { onclick: function () { ext3("https://trader.novion.currentflo.com"); } }, icon("refresh"), "Trader ↗"));
    if (!(S.user && S.user.guest)) el.nav.appendChild(h("button", { class: "signout", onclick: signOut3 }, icon("logout"), "Sign out"));
    var on = el.nav.querySelector("button.on"); if (on && on.scrollIntoView && isMobile()) on.scrollIntoView({ inline: "center", block: "nearest" });
    fns[S.settingsPane](arg);
  } catch (e) { _openSettings0(pane, arg); }
};

// ---- one picker for model + mode
function curModel3() { var v = S.model || S.settings.model || S.defaultModel; var ids = S.models.map(function (m) { return m.id; }); return ids.indexOf(v) >= 0 ? v : (ids[0] || v || ""); }
function modelLabel3(id) { var m = S.models.find(function (x) { return x.id === id; }); return m ? m.label : (id === "auto" ? "Auto" : String(id || "Model").replace(/^[a-z_]+:/, "").split("/").pop()); }
function paintPickers3() {
  Array.prototype.forEach.call(document.querySelectorAll(".pillbtn.picker"), function (b) {
    var id = curModel3(), md = modeInfo(S.mode || "moldav");
    clear(b);
    b.appendChild(icon(/^studio:/.test(id) ? "spark" : md[3]));
    b.appendChild(h("span", { class: "pk-m", text: modelLabel3(id) }));
    b.appendChild(h("span", { class: "pk-d", text: " · " + md[1] }));
    b.appendChild(icon("chev", "chevdown"));
  });
}
function useModel3(id) {
  S.model = id;
  Array.prototype.forEach.call(document.querySelectorAll("select.modelsel:not(.modesel)"), function (s) { s.value = id; });
  paintPickers3();
}
function setMode3(k) {
  if (locked(k)) { showPlans("This mode is included in Pro and up."); return; }
  S.mode = k; try { localStorage.setItem("novion_mode", k); } catch (e) {}
  Array.prototype.forEach.call(document.querySelectorAll("select.modesel"), function (s) { s.value = k; });
  paintPickers3();
}
function pickerMenu3(anchor) {
  var cur = curModel3(), items = [], groups = {}, order = [];
  S.models.forEach(function (m) { if (!groups[m.group]) { groups[m.group] = []; order.push(m.group); } groups[m.group].push(m); });
  if (order.indexOf("Your models") > 0) { order.splice(order.indexOf("Your models"), 1); order.unshift("Your models"); }
  order.forEach(function (g) {
    items.push({ header: g });
    groups[g].forEach(function (m) { items.push({ icon: m.provider === "studio" ? "spark" : null, label: m.label, right: m.id === cur ? icon("check") : null, fn: function () { useModel3(m.id); } }); });
  });
  items.push({ icon: "plus", label: "More models and keys…", fn: function () { openSettings("models"); } });
  items.push({ icon: "spark", label: "Build your own model…", fn: function () { studioView(); } });
  items.push("-");
  items.push({ header: "Mode" });
  MODE_LIST.forEach(function (m) { items.push({ icon: m[3], label: m[1] + " · " + m[2] + (locked(m[0]) ? "  · Pro" : ""), sub: m[4], right: (S.mode || "moldav") === m[0] ? icon("check") : null, fn: function () { setMode3(m[0]); } }); });
  menu(anchor, items, "up");
}
var _composer0 = composer;
composer = function () {
  var box = _composer0();
  try {
    var row = box.querySelector(".row");
    Array.prototype.forEach.call(row.querySelectorAll("select.modelsel, .modechip"), function (x) { x.style.display = "none"; });
    var pk = h("button", { class: "pillbtn picker", title: "Model and mode", onclick: function (e) { e.stopPropagation(); pickerMenu3(pk); } });
    row.insertBefore(pk, el.sendBtn && el.sendBtn.parentNode === row ? el.sendBtn : null);
    paintPickers3();
    var ta = box.querySelector("textarea");
    if (ta) { ta.addEventListener("focus", function () { if (isMobile()) document.body.classList.add("typing"); }); ta.addEventListener("blur", function () { setTimeout(function () { document.body.classList.remove("typing"); }, 120); }); }
  } catch (e) {}
  return box;
};
var _refreshModels0 = refreshModels;
refreshModels = function () { return _refreshModels0().then(function (r) { paintPickers3(); return r; }); };

// ---- phone tab bar
function paintTabs3() {
  if (!el.tabs) return;
  var v = S.view;
  Array.prototype.forEach.call(el.tabs.children, function (b) { b.classList.toggle("on", b.dataset.v === v || (b.dataset.v === "chat" && (v === "chat" || !v))); });
}
var _shell0 = shell;
shell = function () {
  _shell0();
  try {
    var t = function (v, ic, label, fn) { var b = h("button", { onclick: fn }, icon(ic), h("span", { text: label })); b.dataset.v = v; return b; };
    el.tabs = h("nav", { class: "tabbar" },
      t("chat", "chat", "Chat", function () { if (S.view === "chat" && !S.conv) { if (el.input) el.input.focus(); } else newChat(); }),
      t("projects", "folder", "Projects", projectsView),
      t("tasks", "refresh", "Tasks", tasksView),
      t("studio", "spark", "Models", function () { studioView(); }),
      t("settings", "gear", "Settings", function () { openSettings(S.user && S.user.guest ? "account" : "general"); }));
    el.main.appendChild(el.tabs);
    paintTabs3();
  } catch (e) {}
};

// ---- Your models (Studio + ensembles)
function appModels3() { return S.models.filter(function (m) { return m.provider !== "studio"; }); }
function modelSelect3(value, extra) {
  var sel = h("select", { class: "inp" });
  if (extra) sel.appendChild(h("option", { value: extra[0], text: extra[1] }));
  var groups = {}, order = [];
  appModels3().forEach(function (m) { if (!groups[m.group]) { groups[m.group] = []; order.push(m.group); } groups[m.group].push(m); });
  order.forEach(function (g) { var og = h("optgroup", { label: g }); groups[g].forEach(function (m) { og.appendChild(h("option", { value: m.id, text: m.label })); }); sel.appendChild(og); });
  if (value && !Array.prototype.some.call(sel.options, function (o) { return o.value === value; })) sel.appendChild(h("option", { value: value, text: modelLabel3(value) + " (not connected here)" }));
  sel.value = value || (sel.options[0] && sel.options[0].value) || "";
  return sel;
}
function slug3(s) { return String(s || "").toLowerCase().replace(/\s*ai$/, "").trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32); }
function chatWith3(slug, name) { var id = "studio:" + slug; refreshModels().then(function () { useModel3(id); newChat(); toast("Chatting with " + name); }).catch(fail); }
function studioFrame3(title) {
  stopStream(); S.view = "studio"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  if (location.pathname !== "/") history.pushState(null, "", "/");
  el.title.textContent = title || "Your models"; clear(el.dock);
  var col = h("div", { class: "col studio3" });
  clear(el.thread).appendChild(col);
  return col;
}
function studioView() {
  var col = studioFrame3("Your models");
  col.appendChild(h("p", { class: "muted3", text: "Loading your models…" }));
  api("/api/mymodels").then(function (r) { ST3 = r; drawStudio3(col); }).catch(function (e) { clear(col).appendChild(h("p", { class: "muted3", text: e.message })); });
}
function drawStudio3(col) {
  clear(col);
  col.appendChild(h("h2", { text: "Your models" }));
  col.appendChild(h("p", { class: "muted3", text: "Build your own AI: a personality and rules written as files, running on any model you have, or a team of models that work on every message together. Pick one in the model picker to chat with it, tools and all." }));
  if (!ST3.linked) {
    col.appendChild(h("div", { class: "mcard" }, h("b", { text: "Connect Novion Studio" }), h("small", { text: (ST3.reason || "") + " Your models live in Novion Console. Sign in there with " + (ST3.email || "the same email") + " and they show up here automatically." }),
      h("div", { class: "acts" }, h("button", { class: "btn small", text: "Open Novion Console", onclick: function () { ext3("https://console.novion.currentflo.com/studio"); } }))));
    return;
  }
  col.appendChild(h("div", { class: "sect3", text: "Models" }));
  var g1 = h("div", { class: "grid3" });
  ST3.agents.forEach(function (a) {
    g1.appendChild(h("div", { class: "mcard" }, h("b", { text: a.name }), h("small", { text: a.slug + " · " + a.files + " files · " + (a.chain.length ? "runs on " + modelLabel3(a.chain[0]) : "Novion picks the model") }),
      h("div", { class: "acts" }, h("button", { class: "btn small", text: "Chat", onclick: function () { chatWith3(a.slug, a.name); } }), h("button", { class: "btn small ghost", text: "Edit files", onclick: function () { agentEditor3(a.slug); } }))));
  });
  g1.appendChild(h("div", { class: "mcard new", onclick: newAgent3 }, icon("plus"), h("span", { text: "New model" })));
  col.appendChild(g1);
  col.appendChild(h("div", { class: "sect3", text: "Ensembles: models working together" }));
  var g2 = h("div", { class: "grid3" });
  ST3.ensembles.forEach(function (e) {
    var M = EN3[e.mode] || EN3.council;
    g2.appendChild(h("div", { class: "mcard" }, h("b", { text: e.name }), h("small", { text: M.tag + " · " + M.name + " · " + (e.members.length + 1) + " models · " + calls3(e) + " calls a message" }),
      h("div", { class: "acts" }, h("button", { class: "btn small", text: "Chat", onclick: function () { chatWith3(e.slug, e.name); } }), h("button", { class: "btn small ghost", text: "Edit", onclick: function () { ensembleEditor3(e); } }))));
  });
  g2.appendChild(h("div", { class: "mcard new", onclick: function () { ensembleEditor3(null); } }, icon("plus"), h("span", { text: "New ensemble" })));
  col.appendChild(g2);
  col.appendChild(h("p", { class: "muted3", style: "margin-top:18px" }, "Same models as ", h("a", { href: "https://console.novion.currentflo.com/studio", target: "_blank", text: "Novion Studio" }), " in the Console, where you also get API keys and the OpenClaw sync command."));
}
function calls3(e) { return (e.mode === "debate" ? e.members.length * (+e.rounds || 1) : e.members.length) + 1; }
function newAgent3() {
  var name = prompt("Name your model (for example: Infinity AI)"); if (!name) return;
  var slug = slug3(name); if (slug.length < 2) slug = "my-model";
  api("/api/mymodels/agent", { slug: slug, name: name.trim(), create: true }).then(function () { refreshModels().catch(function () {}); agentEditor3(slug); }).catch(fail);
}
function agentEditor3(slug) {
  var col = studioFrame3("Edit model");
  col.appendChild(h("p", { class: "muted3", text: "Loading…" }));
  api("/api/mymodels/agent?slug=" + encodeURIComponent(slug)).then(function (r) {
    var A = r.agent, files = r.files, cur = files[0] ? files[0].path : null, dirty = {};
    clear(col);
    col.appendChild(h("button", { class: "btn small ghost", text: "← Your models", onclick: studioView }));
    col.appendChild(h("h2", { text: A.name }));
    col.appendChild(h("p", { class: "muted3", text: "Model id " + A.slug + ". Pick it in the model picker, or call it from the Novion API and OpenClaw." }));
    var runs = modelSelect3(A.chain[0] || "auto", ["auto", "Auto: Novion picks the best model"]);
    var inj = h("input", { type: "checkbox" }); inj.checked = A.inject;
    var save1 = h("button", { class: "btn small", text: "Save", onclick: function () { api("/api/mymodels/agent", { slug: A.slug, name: A.name, chain: runs.value === "auto" ? [] : [runs.value], inject: inj.checked }).then(function () { toast("Saved"); refreshModels().catch(function () {}); }).catch(fail); } });
    col.appendChild(h("div", { class: "mcard" }, h("label", { class: "lbl3", text: "Runs on" }), runs, h("label", { class: "chk3" }, inj, h("span", { text: "Use the files as its personality in every chat" })), h("div", { class: "acts" }, save1)));
    col.appendChild(h("div", { class: "sect3", text: "Agent files" }));
    var tabs = h("div", { class: "ftabs" }), name = h("code", { class: "fname3" }), ta = h("textarea", { class: "fed3", spellcheck: "false" });
    var text = function (p) { return p in dirty ? dirty[p] : ((files.find(function (f) { return f.path === p; }) || {}).content || ""); };
    var draw = function () {
      clear(tabs);
      files.forEach(function (f) { tabs.appendChild(h("button", { class: (f.path === cur ? "on" : "") + (f.path in dirty ? " dirty" : ""), text: f.path, onclick: function () { cur = f.path; draw(); } })); });
      name.textContent = cur || "No files yet"; ta.value = cur ? text(cur) : ""; ta.disabled = !cur;
    };
    ta.oninput = function () { if (!cur) return; dirty[cur] = ta.value; var b = tabs.querySelector("button.on"); if (b) b.classList.add("dirty"); };
    var saveF = function () {
      if (!cur || !(cur in dirty)) return;
      var p = cur, c = dirty[p];
      api("/api/mymodels/file", { slug: A.slug, path: p, content: c }).then(function () { var f = files.find(function (x) { return x.path === p; }); if (f) f.content = c; else files.push({ path: p, content: c }); delete dirty[p]; draw(); toast("Saved " + p); }).catch(fail);
    };
    ta.onkeydown = function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); saveF(); } };
    col.appendChild(tabs); col.appendChild(name); col.appendChild(ta);
    col.appendChild(h("div", { class: "acts3" },
      h("button", { class: "btn small", text: "Save file", onclick: saveF }),
      h("button", { class: "btn small ghost", text: "+ New file", onclick: function () { var p = prompt("File name, for example SKILLS.md or skills/leads/SKILL.md"); if (!p) return; p = p.trim(); if (!/\.md$/i.test(p)) p += ".md"; if (!files.some(function (f) { return f.path === p; })) files.push({ path: p, content: "" }); cur = p; dirty[p] = "# " + p + "\n\n"; draw(); ta.focus(); } }),
      h("div", { style: "flex:1" }),
      h("button", { class: "btn small danger", text: "Delete file", onclick: function () { if (!cur || !confirm("Delete " + cur + "?")) return; var p = cur; api("/api/mymodels/file/delete", { slug: A.slug, path: p }).then(function () { files = files.filter(function (f) { return f.path !== p; }); delete dirty[p]; cur = files[0] ? files[0].path : null; draw(); }).catch(fail); } })));
    col.appendChild(h("p", { class: "muted3", text: "HEARTBEAT.md and BOOTSTRAP.md stay in OpenClaw and are left out of chats. Ctrl+S saves." }));
    col.appendChild(h("div", { class: "acts3", style: "margin-top:18px" },
      h("button", { class: "btn small", text: "Chat with " + A.name, onclick: function () { chatWith3(A.slug, A.name); } }),
      h("div", { style: "flex:1" }),
      h("button", { class: "btn small danger", text: "Delete model", onclick: function () { if (!confirm("Delete " + A.name + " and all its files?")) return; api("/api/mymodels/agent/delete", { slug: A.slug }).then(function () { refreshModels().catch(function () {}); studioView(); }).catch(fail); } })));
    draw();
  }).catch(fail);
}
function ensDefaults3(mode) {
  var seen = {}, pool = [];
  appModels3().forEach(function (m) { if (!seen[m.provider]) { seen[m.provider] = 1; pool.push(m.id); } });
  appModels3().forEach(function (m) { if (pool.indexOf(m.id) < 0) pool.push(m.id); });
  if (!pool.length) pool = ["auto"];
  var n = mode === "council" ? 3 : 2, members = [];
  for (var i = 0; i < n; i++) members.push(pool[i % pool.length]);
  var claude = appModels3().find(function (m) { return m.provider === "anthropic"; });
  var gem = appModels3().find(function (m) { return m.provider === "gemini"; });
  return { members: members, final: (claude || gem || {}).id || pool[0], rounds: 2, share_files: mode === "pipeline" };
}
function ensembleEditor3(e0) {
  var isNew = !e0;
  var base0 = ST3.agents[0];
  var E = isNew ? Object.assign({ mode: "council", name: (base0 ? base0.name.replace(/\s*AI$/i, "") : "My") + " Council", slug: (base0 ? base0.slug : "my") + "-council", base: base0 ? base0.slug : "" }, ensDefaults3("council")) : JSON.parse(JSON.stringify(e0));
  var col = studioFrame3(isNew ? "New ensemble" : "Edit ensemble");
  var nameI = h("input", { class: "inp", value: E.name, maxlength: 60 }), slugI = h("input", { class: "inp", value: E.slug, maxlength: 32 });
  slugI.disabled = !isNew;
  var touched = false;
  slugI.oninput = function () { touched = true; };
  nameI.oninput = function () { if (isNew && !touched) slugI.value = slug3(nameI.value); };
  var baseS = h("select", { class: "inp" }, h("option", { value: "", text: "None: a plain assistant" }));
  ST3.agents.forEach(function (a) { baseS.appendChild(h("option", { value: a.slug, text: a.name })); });
  baseS.value = E.base || "";
  var share = h("input", { type: "checkbox" });
  var modes = h("div", { class: "presets3" }), roles = h("div"), cost = h("small", { class: "muted3" });
  var rounds = h("select", { class: "inp" }, h("option", { value: "1", text: "1: answer, then the judge decides" }), h("option", { value: "2", text: "2: answer, critique each other, judge" }), h("option", { value: "3", text: "3: two rounds of critique, then judge" }));
  var roundsBox = h("div", null, h("label", { class: "lbl3", text: "Debate rounds" }), rounds);
  var addB = h("button", { class: "btn small ghost", text: "+ Add a model" });
  var read = function () {
    var sels = roles.querySelectorAll("select");
    E.members = Array.prototype.slice.call(sels, 0, sels.length - 1).map(function (s) { return s.value; });
    E.final = sels.length ? sels[sels.length - 1].value : E.final;
    E.rounds = +rounds.value; E.share_files = share.checked; E.base = baseS.value;
  };
  var draw = function () {
    var M = EN3[E.mode];
    clear(modes);
    Object.keys(EN3).forEach(function (k) {
      var m = EN3[k];
      modes.appendChild(h("button", { class: "preset3" + (k === E.mode ? " on" : ""), onclick: function () {
        read(); if (k === E.mode) return;
        var old = EN3[E.mode]; E.mode = k;
        if (isNew) { if (slugI.value.slice(-old.suf.length - 1) === "-" + old.suf) slugI.value = slugI.value.slice(0, -old.suf.length) + m.suf; if (nameI.value.slice(-old.name.length - 1) === " " + old.name) nameI.value = nameI.value.slice(0, -old.name.length) + m.name; }
        var d = ensDefaults3(k);
        while (E.members.length > m.max) E.members.pop();
        while (E.members.length < m.min) E.members.push(d.members[E.members.length % d.members.length]);
        E.share_files = d.share_files; draw();
      } }, h("i", { text: m.tag }), h("b", { text: m.name }), m.d));
    });
    clear(roles);
    E.members.forEach(function (t, i) {
      var rm = E.members.length > M.min ? h("button", { class: "iconbtn", title: "Remove", onclick: function () { read(); E.members.splice(i, 1); draw(); } }, icon("x")) : h("span");
      var sel = modelSelect3(t); sel.onchange = function () { read(); paintCost(); };
      roles.appendChild(h("div", { class: "role3" }, h("b", { text: M.role(i) }), sel, rm));
    });
    var fsel = modelSelect3(E.final); fsel.onchange = function () { read(); paintCost(); };
    roles.appendChild(h("div", { class: "role3 fin" }, h("b", { text: M.fin + " (final answer, uses tools)" }), fsel, h("span")));
    addB.style.display = E.members.length >= M.max ? "none" : "";
    roundsBox.style.display = E.mode === "debate" ? "" : "none";
    rounds.value = String(E.rounds || 2); share.checked = !!E.share_files;
    paintCost();
  };
  var paintCost = function () { cost.textContent = calls3(E) + " model calls per message. Helper models answer first and show up as steps in the chat; the final model then replies with Novion's tools."; };
  addB.onclick = function () { read(); var d = ensDefaults3(E.mode); E.members.push(d.members[E.members.length % d.members.length] || d.final); draw(); };
  rounds.onchange = function () { read(); paintCost(); };
  var msg = h("div", { class: "muted3" });
  var saveB = h("button", { class: "btn", text: isNew ? "Create ensemble" : "Save", onclick: function () {
    read(); saveB.disabled = true;
    api("/api/mymodels/ensemble", { slug: slugI.value.trim().toLowerCase(), name: nameI.value.trim(), mode: E.mode, base: E.base, share_files: E.share_files, members: E.members, final: E.final, rounds: E.rounds, create: isNew })
      .then(function (r) { toast(isNew ? "Ensemble created" : "Saved"); return refreshModels().then(function () { return api("/api/mymodels"); }).then(function (x) { ST3 = x; var e = x.ensembles.find(function (y) { return y.slug === r.slug; }); if (isNew && e) ensembleEditor3(e); }); })
      .catch(function (er) { msg.textContent = er.message; msg.style.color = "var(--bad)"; })
      .then(function () { saveB.disabled = false; });
  } });
  col.appendChild(h("button", { class: "btn small ghost", text: "← Your models", onclick: studioView }));
  col.appendChild(h("h2", { text: isNew ? "New ensemble" : E.name }));
  col.appendChild(h("p", { class: "muted3", text: "Several models work on every message together, then one final model answers with all of Novion's tools. Mix free models with Claude: for example Gemini and Groq think it through, Claude writes the answer." }));
  col.appendChild(h("div", { class: "sect3", text: "1 · How they work together" }));
  col.appendChild(modes);
  col.appendChild(h("div", { class: "sect3", text: "2 · Name and personality" }));
  col.appendChild(h("div", { class: "mcard" },
    h("div", { class: "two3" }, h("div", null, h("label", { class: "lbl3", text: "Name" }), nameI), h("div", null, h("label", { class: "lbl3", text: "Model id" }), slugI)),
    h("label", { class: "lbl3", text: "Personality (agent files)" }), baseS,
    h("label", { class: "chk3" }, share, h("span", { text: "Give the files to every model (uses more free-tier tokens; turn on when every model must follow your rules)" }))));
  col.appendChild(h("div", { class: "sect3", text: "3 · Pick the models" }));
  col.appendChild(h("div", { class: "mcard" }, roles, h("div", { class: "acts3" }, addB), roundsBox, cost));
  col.appendChild(h("div", { class: "acts3", style: "margin-top:14px" }, saveB,
    isNew ? null : h("button", { class: "btn ghost", text: "Chat with it", onclick: function () { chatWith3(E.slug, E.name); } }),
    h("div", { style: "flex:1" }),
    isNew ? null : h("button", { class: "btn small danger", text: "Delete", onclick: function () { if (!confirm("Delete the ensemble " + E.name + "?")) return; api("/api/mymodels/ensemble/delete", { slug: E.slug }).then(function () { refreshModels().catch(function () {}); studioView(); }).catch(fail); } })));
  col.appendChild(msg);
  draw();
}


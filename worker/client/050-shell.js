// ------------------------------------------------------------------ shell
var el = {};
function shell() {
  el.side = h("aside", { class: "side" });
  el.thread = h("div", { class: "thread" });
  el.dock = h("div", { class: "dock" });
  el.title = h("div", { class: "title", onclick: renameConv });
  el.top = h("div", { class: "top" }, ib("menu", "Menu", toggleSide), el.title, h("div", { class: "spacer" }), ib("plus", "New chat", function () { newChat(); }));
  el.main = h("main", { class: "main" }, el.top, el.thread, el.dock);
  el.art = h("section", { class: "art" });
  el.shell = h("div", { class: "shell" }, el.side, h("div", { class: "scrim", onclick: toggleSide }), el.main, el.art);
  clear(root).appendChild(el.shell);
  window.addEventListener("message", function (e) { if (!e.data || e.data.type !== "novion-ai-req") return; var fr = document.querySelector(".art iframe"); if (!fr || e.source !== fr.contentWindow) return; var src = e.source, rid = e.data.rid; api("/api/app-ai", { prompt: e.data.prompt, art_id: e.data.id, max_tokens: e.data.max_tokens }).then(function (r) { src.postMessage({ type: "novion-ai-res", rid: rid, text: r.text || "" }, "*"); }).catch(function (er) { src.postMessage({ type: "novion-ai-res", rid: rid, error: er.message || "AI error" }, "*"); }); });
  window.addEventListener("message", function (e) { if (!e.data || e.data.type !== "novion-art-error") return; var fr = document.querySelector(".art iframe"); if (!fr || e.source !== fr.contentWindow || !S.art || S.artView || String(e.data.id) !== String(S.art.id)) return; artError(String(e.data.msg || "Unknown error")); });
  window.addEventListener("message", function (e) { if (!e.data || e.data.type !== "novion-art-storage" || !e.data.id) return; var fr = document.querySelector(".art iframe"); if (!fr || e.source !== fr.contentWindow) return; try { localStorage.setItem("novion_art_" + e.data.id, JSON.stringify(e.data.data || {}).slice(0, 2000000)); } catch (er) {} });
  uxInit();
  renderSide();
  el.thread.addEventListener("scroll", function () { S.pinned = el.thread.scrollHeight - el.thread.scrollTop - el.thread.clientHeight < 80; jumpBtn(); });
  window.addEventListener("popstate", function () { var m = location.pathname.match(/^\/c\/([\w]+)/); if (m) openConv(m[1], true); else newChat(true); });
  window.addEventListener("message", function (e) { if (e.origin === location.origin && e.data && e.data.type === "novion-oauth") { toast(e.data.ok ? "Pipeline connected" : ("Connection failed: " + e.data.msg), !e.data.ok); if (S.settingsPane === "connectors") paneConnectors(); } });
}
function isMobile() { return window.innerWidth <= 860; }
function toggleSide() { if (isMobile()) el.shell.classList.toggle("side-open"); else { S.sideCollapsed = !S.sideCollapsed; el.shell.classList.toggle("collapsed", S.sideCollapsed); } }
function closeSideMobile() { if (isMobile()) el.shell.classList.remove("side-open"); }

function renderSide() {
  var s = clear(el.side);
  s.appendChild(h("div", { class: "brand" }, logo(), h("b", { text: "Novion" }), h("div", { class: "grow" }), ib("side", "Collapse", toggleSide)));
  s.appendChild(h("button", { class: "newchat", onclick: function () { newChat(); } }, h("span", { class: "plus" }, icon("plus")), "New chat"));
  s.appendChild(h("button", { class: "navitem" + (S.view === "search" ? " on" : ""), onclick: searchView }, icon("search"), "Search chats"));
  s.appendChild(h("button", { class: "navitem" + (S.view === "projects" || S.view === "project" ? " on" : ""), onclick: projectsView }, icon("folder"), "Projects"));
  var nTasks = S.convs.filter(function (c) { return c.kind === "task"; }).length;
  s.appendChild(h("button", { class: "navitem" + (S.view === "tasks" ? " on" : ""), onclick: tasksView }, icon("refresh"), "Tasks" + (nTasks ? " (" + nTasks + ")" : "")));
  s.appendChild(h("button", { class: "navitem" + (S.view === "web" ? " on" : ""), onclick: webView }, icon("spark"), "Web"));
  s.appendChild(h("button", { class: "navitem", onclick: function () { openSettings("tools"); } }, icon("tool"), "ToolBox"));
  s.appendChild(h("button", { class: "navitem", onclick: function () { openSettings("connectors"); } }, icon("plug"), "Pipelines"));
  s.appendChild(h("button", { class: "navitem", onclick: function () { window.open("https://console.novion.currentflo.com", "_blank"); } }, icon("tool"), "Console"));
  s.appendChild(h("button", { class: "navitem", onclick: function () { window.open("https://trader.novion.currentflo.com", "_blank"); } }, icon("refresh"), "Trader"));
  var list = h("div", { class: "convlist" });
  var starred = S.convs.filter(function (c) { return c.starred; });
  if (starred.length) { list.appendChild(h("div", { class: "sect", style: "padding-left:12px", text: "Starred" })); starred.forEach(function (c) { list.appendChild(convRow(c)); }); }
  list.appendChild(h("div", { class: "sect", style: "padding-left:12px", text: "Recents" }));
  var tk = S.convs.filter(function (c) { return c.kind === "task" && !c.starred; }).slice(0, 6);
  if (tk.length) { list.appendChild(h("div", { class: "sect", style: "padding-left:12px", text: "Tasks" })); tk.forEach(function (c) { list.appendChild(convRow(c)); }); }
  var rec = S.convs.filter(function (c) { return !c.starred && c.kind !== "task"; });
  if (!rec.length) list.appendChild(h("div", { style: "padding:6px 12px;color:var(--dim);font-size:13px", text: "No chats yet" }));
  rec.forEach(function (c) { list.appendChild(convRow(c)); });
  s.appendChild(list);
  var nm = S.user.name || "You";
  s.appendChild(h("button", { class: "me", onclick: function (e) { userMenu(e.currentTarget); } }, h("div", { class: "avatar", text: nm.slice(0, 1).toUpperCase() }), h("div", { class: "who" }, nm, h("small", { text: S.user.guest ? "Guest" : planLabel() })), icon("dots")));
}
function convRow(c) {
  var row = h("div", { class: "conv" + (S.conv && S.conv.id === c.id ? " on" : ""), onclick: function () { openConv(c.id); } }, h("span", { text: c.title || "Untitled" }));
  row.appendChild(h("button", { class: "iconbtn more", title: "More", onclick: function (e) { e.stopPropagation(); convMenu(c, e.currentTarget); } }, icon("dots")));
  return row;
}
function convMenu(c, anchor) {
  menu(anchor, [
    { icon: "star", label: c.starred ? "Unstar" : "Star", fn: function () { api("/api/convs/star", { id: c.id, starred: !c.starred }).then(function () { c.starred = c.starred ? 0 : 1; renderSide(); }); } },
    { icon: "edit", label: "Rename", fn: function () { var t = prompt("Rename chat", c.title); if (t) api("/api/convs/rename", { id: c.id, title: t }).then(function () { c.title = t; renderSide(); if (S.conv && S.conv.id === c.id) el.title.textContent = t; }); } },
    { icon: "globe", label: "Share link", fn: function () { shareConv(c.id); } },
    { icon: "globe", label: "Stop sharing", fn: function () { api("/api/share/revoke", { conv_id: c.id }).then(function () { toast("Sharing turned off"); }).catch(fail); } },
    { icon: "folder", label: "Move to project", fn: function () { moveToProject(c); } },
    { icon: "down", label: "Export as Markdown", fn: function () { api("/api/convs/" + c.id).then(function (r) { exportChat(r.conv.title, r.msgs); }).catch(fail); } },
    "-",
    { icon: "trash", label: "Delete", danger: true, fn: function () { deleteWithUndo(c); return; api("/api/convs/delete", { id: c.id }).then(function () { S.convs = S.convs.filter(function (x) { return x.id !== c.id; }); if (S.conv && S.conv.id === c.id) newChat(); else renderSide(); }); } },
  ]);
}
function shareConv(id) {
  api("/api/share", { conv_id: id }).then(function (r) {
    var done = function () { toast("Link copied. Anyone with it can read this chat"); };
    if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) { navigator.share({ title: "Novion chat", url: r.url }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(r.url).then(done, function () { prompt("Copy this link", r.url); }); else prompt("Copy this link", r.url);
  }).catch(fail);
}
function moveToProject(c) {
  var items = [{ label: "No project", fn: function () { api("/api/convs/move", { id: c.id, project_id: null }).then(function () { toast("Moved"); }); } }];
  S.projects.forEach(function (p) { items.push({ icon: "folder", label: p.name, fn: function () { api("/api/convs/move", { id: c.id, project_id: p.id }).then(function () { c.project_id = p.id; toast("Moved to " + p.name); }); } }); });
  menu(document.activeElement || el.title, items);
}
function userMenu(anchor) {
  menu(anchor, [
    { icon: "gear", label: "Settings", fn: function () { openSettings("general"); } },
    { icon: "brain", label: "Memory", fn: function () { openSettings("memory"); } },
    { icon: "key", label: "Secrets", fn: function () { openSettings("secrets"); } },
    "-",
    S.user.guest ? { icon: "user", label: "Create account", sub: "Keep your guest data", fn: function () { openSettings("account"); } } : null,
    { icon: "logout", label: "Sign out", fn: function () { api("/api/auth/logout", {}).then(function () { location.href = "/"; }); } },
  ], "up");
}

var openMenu = null;
function menu(anchor, items, dir) {
  closeMenu();
  var m = h("div", { class: "menu" });
  items.forEach(function (it) {
    if (!it) return;
    if (it === "-") { m.appendChild(h("hr")); return; }
    if (it.header) { m.appendChild(h("div", { class: "mh", text: it.header })); return; }
    if (it.node) { m.appendChild(it.node); return; }
    m.appendChild(h("button", { class: "mi" + (it.danger ? " danger" : ""), onclick: function (e) { e.stopPropagation(); if (!it.keep) closeMenu(); it.fn && it.fn(); } }, it.icon ? icon(it.icon) : null, h("div", { style: "flex:1;min-width:0" }, it.label, it.sub ? h("small", { text: it.sub }) : null), it.right || null));
  });
  document.body.appendChild(m);
  var r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  var left = Math.min(Math.max(8, r.left), window.innerWidth - mw - 8);
  var top = (dir === "up" || r.bottom + mh > window.innerHeight - 8) ? Math.max(8, r.top - mh - 6) : r.bottom + 6;
  m.style.left = left + "px"; m.style.top = top + "px";
  openMenu = m;
  setTimeout(function () { document.addEventListener("click", closeMenuOutside); }, 0);
}
function closeMenuOutside(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; document.removeEventListener("click", closeMenuOutside); } }


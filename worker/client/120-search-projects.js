// ------------------------------------------------------------------ search + projects
function searchView() {
  stopStream(); S.view = "search"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  el.title.textContent = "Search";
  clear(el.dock);
  var res = h("div", { class: "list", style: "margin-top:14px" });
  var inp = h("input", { class: "inp", placeholder: "Search your chats…", oninput: function () { clearTimeout(inp._t); inp._t = setTimeout(go, 220); } });
  function go() {
    var q = inp.value.trim();
    clear(res);
    var list = q ? null : S.convs.slice(0, 40);
    (list ? Promise.resolve({ convs: list }) : api("/api/convs/search", { q: q })).then(function (r) {
      clear(res);
      if (!r.convs.length) res.appendChild(h("div", { class: "empty", text: "No chats found" }));
      r.convs.forEach(function (c) { res.appendChild(h("div", { class: "item", style: "cursor:pointer", onclick: function () { openConv(c.id); } }, h("div", { class: "row" }, icon("chat"), h("div", { class: "t" }, h("b", { text: c.title }), h("small", { text: ago(c.updated) }))))); });
    });
  }
  clear(el.thread).appendChild(h("div", { class: "col", style: "padding-top:20px" }, h("h2", { text: "Chats", style: "margin:0 0 14px" }), inp, res));
  go(); inp.focus();
}
function projectsView() {
  stopStream(); S.view = "projects"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  el.title.textContent = "Projects"; clear(el.dock);
  api("/api/projects").then(function (r) {
    S.projects = r.projects;
    var g = h("div", { class: "pgrid" });
    g.appendChild(h("div", { class: "pcard", style: "display:grid;place-items:center;border-style:dashed", onclick: function () { editProject(null); } }, h("div", { style: "text-align:center;color:var(--muted)" }, icon("plus"), h("div", { text: "New project" }))));
    r.projects.forEach(function (p) { g.appendChild(h("div", { class: "pcard", onclick: function () { projectView(p.id); } }, h("b", { text: p.name }), h("small", { text: p.description || "No description" }), h("div", { style: "margin-top:10px;font-size:12px;color:var(--dim)", text: "Updated " + ago(p.updated) }))); });
    clear(el.thread).appendChild(h("div", { class: "col", style: "padding:20px 20px 40px" }, h("h2", { text: "Projects", style: "margin:0" }), h("p", { style: "color:var(--muted);margin:4px 0 0", text: "Workspaces for your builds: one place for the chats and files of each thing you are making." }), g));
  }).catch(fail);
}
function editProject(p) {
  var name = h("input", { class: "inp", value: p ? p.name : "", placeholder: "e.g. Online store" });
  var desc = h("input", { class: "inp", value: p ? p.description : "", placeholder: "What is this project about?" });
  var ins = h("textarea", { class: "ta", value: p ? p.instructions || "" : "", placeholder: "Instructions Novion follows in every chat in this project" });
  modalSimple(p ? "Edit project" : "New project", [h("div", { class: "field" }, h("label", { text: "Name" }), name), h("div", { class: "field" }, h("label", { text: "Description" }), desc), h("div", { class: "field" }, h("label", { text: "Instructions" }), ins)], p ? "Save" : "Create", function (close) {
    api("/api/projects/save", { id: p && p.id, name: name.value, description: desc.value, instructions: ins.value }).then(function (r) { close(); projectView(r.id); }).catch(fail);
  });
}
function projectView(id) {
  S.view = "project"; renderSide();
  api("/api/projects/" + id).then(function (r) {
    var p = r.project; S.project = p;
    el.title.textContent = p.name; clear(el.dock);
    var files = h("div", { class: "list" });
    r.files.forEach(function (f) { files.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("file"), h("div", { class: "t" }, h("b", { text: f.name }), h("small", { text: Math.round(f.size / 1000) + "k chars" })), ib("trash", "Remove", function () { api("/api/projects/file/delete", { id: f.id }).then(function () { projectView(id); }); })))); });
    if (!r.files.length) files.appendChild(h("div", { class: "empty", text: "Add files Novion should know in this project" }));
    var chats = h("div", { class: "list" });
    r.convs.forEach(function (c) { chats.appendChild(h("div", { class: "item", style: "cursor:pointer", onclick: function () { openConv(c.id); } }, h("div", { class: "row" }, icon("chat"), h("div", { class: "t" }, h("b", { text: c.title }), h("small", { text: ago(c.updated) }))))); });
    if (!r.convs.length) chats.appendChild(h("div", { class: "empty", text: "No chats yet" }));
    clear(el.thread).appendChild(h("div", { class: "col", style: "padding:20px 20px 40px" },
      h("div", { class: "btnrow", style: "justify-content:space-between" }, h("div", null, h("h2", { text: p.name, style: "margin:0" }), h("p", { style: "color:var(--muted);margin:4px 0 0", text: p.description || "" })),
        h("div", { class: "btnrow" }, h("button", { class: "btn ghost small", text: "Edit", onclick: function () { editProject(p); } }), h("button", { class: "btn danger small", text: "Delete", onclick: function () { if (confirm("Delete this project? Chats are kept.")) api("/api/projects/delete", { id: p.id }).then(projectsView); } }))),
      h("div", { style: "margin:18px 0" }, h("button", { class: "btn", onclick: function () { newChat(false, p.id); } }, icon("plus"), "New chat in this project")),
      p.instructions ? h("div", { class: "item", style: "margin-bottom:18px" }, h("small", { style: "color:var(--dim)", text: "INSTRUCTIONS" }), h("div", { style: "white-space:pre-wrap;font-size:14px;margin-top:4px", text: p.instructions })) : null,
      h("div", { class: "split" },
        h("div", null, h("div", { class: "btnrow", style: "justify-content:space-between;margin-bottom:8px" }, h("b", { text: "Knowledge" }), h("button", { class: "btn ghost small", onclick: function () { pickFiles(true).then(function (fs) { Promise.all(fs.map(function (f) { return readFile(f).then(function (a) { a.project_id = p.id; return api("/api/projects/file", a); }); })).then(function () { toast("Added"); projectView(id); }).catch(fail); }); } }, icon("plus"), "Add files")), files),
        h("div", null, h("b", { text: "Chats", style: "display:block;margin-bottom:8px" }), chats))));
  }).catch(fail);
}


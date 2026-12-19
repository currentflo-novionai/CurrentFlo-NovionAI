// ------------------------------------------------------------------ composer
function composer() {
  var ta = h("textarea", { rows: 1, placeholder: S.conv ? "Reply to Novion…" : "Ask Novion to build, find or fix anything…", oninput: grow });
  ta.addEventListener("input", function () { slashPop(ta); }); ta.addEventListener("blur", function () { setTimeout(slashHide, 120); });
  ta.onkeydown = function (e) { if (slashKeys(e)) return; if (enterSends9(e)) { e.preventDefault(); submit(); } };
  ta.addEventListener("paste", function (e) { var f = Array.prototype.slice.call((e.clipboardData && e.clipboardData.files) || []); if (f.length) { e.preventDefault(); attachFiles(f); } });
  el.input = ta;
  el.atts = h("div", { class: "atts", style: "justify-content:flex-start" });
  renderAtts();
  var sel = h("select", { class: "modelsel", title: "Model", onchange: function () { if (sel.value === "__more") { sel.value = S.model || S.settings.model || ""; openSettings("models"); return; } S.model = sel.value; } });
  fillModelSelect(sel, S.model || S.settings.model || S.defaultModel, true);
  var msel = h("select", { class: "modelsel modesel", title: "Mode: how Novion works (models still switch automatically)", onchange: function () { S.mode = msel.value; try { localStorage.setItem("novion_mode", S.mode); } catch (e) {} toast(msel.options[msel.selectedIndex].title); } });
  [["moldav", "Moldav · Auto", "Picks the best mode for each message"], ["solus", "Solus · Simple", "1-2 task objectives, quick and focused"], ["tiger", "Tiger · Fast tasks", "Task efficiency: fewest steps, no extras"], ["gypsy", "Gypsy · Chat & info", "Conversation and information, no plans"], ["quort", "Quort · Big projects", "Massive projects up to 100 tasks, planned in phases, saved to a Project"], ["herkim", "Herkim · Scraping", "Collects data from many sources into tables and CSV"]].forEach(function (m) { msel.appendChild(h("option", { value: m[0], text: m[1], title: m[2] })); });
  if (!S.mode) { try { S.mode = localStorage.getItem("novion_mode") || "moldav"; } catch (e) { S.mode = "moldav"; } }
  msel.value = S.mode;
  el.sendBtn = h("button", { class: "send", title: "Send", onclick: function () { if (S.streaming && !el.input.value.trim()) stopStream(true); else submit(); } }, icon("send"));
  var webOn = S.settings.web !== false;
  var row = h("div", { class: "row" },
    h("button", { class: "iconbtn", title: "Add files, connectors and tools", onclick: function (e) { plusMenu(e.currentTarget); } }, icon("plus")),
    h("button", { class: "pillbtn" + (S.research ? " on" : ""), title: "Deep research: several searches and a saved report", onclick: function (e) { if (locked("research")) { showPlans("Deep research is included in Pro and up."); return; } S.research = !S.research; e.currentTarget.classList.toggle("on", S.research); } }, icon("book"), h("span", { class: "plbl", text: "Research" })),
    h("button", { class: "pillbtn" + (webOn ? " on" : ""), title: "Web search", onclick: function (e) { S.settings.web = !(S.settings.web !== false); e.currentTarget.classList.toggle("on", S.settings.web); api("/api/settings", { web: S.settings.web }).catch(fail); } }, icon("globe"), h("span", { class: "plbl", text: "Search" })),
    h("div", { class: "grow" }), modeChip(), sel, el.sendBtn);
  var box = h("div", { class: "composer" }, el.atts, ta, row);
  box.addEventListener("dragover", function (e) { e.preventDefault(); });
  box.addEventListener("drop", function (e) { e.preventDefault(); attachFiles(Array.prototype.slice.call(e.dataTransfer.files || [])); });
  setSendState();
  return box;
}
function fillModelSelect(sel, value, withMore) {
  clear(sel);
  var groups = {};
  S.models.forEach(function (m) { (groups[m.group] = groups[m.group] || []).push(m); });
  Object.keys(groups).forEach(function (g) {
    var og = h("optgroup", { label: g });
    groups[g].forEach(function (m) { og.appendChild(h("option", { value: m.id, text: m.label })); });
    sel.appendChild(og);
  });
  if (withMore) sel.appendChild(h("option", { value: "__more", text: "More models…" }));
  var ids = S.models.map(function (m) { return m.id; });
  sel.value = value && ids.indexOf(value) >= 0 ? value : (ids[0] || "");
}
function refreshModels() {
  return api("/api/models").then(function (r) {
    S.models = r.models; S.defaultModel = r.defaultModel;
    Array.prototype.forEach.call(document.querySelectorAll("select.modelsel"), function (s) { fillModelSelect(s, S.model || S.settings.model || S.defaultModel, true); });
    return r;
  });
}
function planLabel() { var p = S.plan || {}; var n = p.name || p.planName || (p.plan && typeof p.plan === "object" ? p.plan.name : p.plan) || ""; n = String(n || ""); if (!n) return S.user.email || ""; return n.charAt(0).toUpperCase() + n.slice(1).replace(/_/g, " ") + " plan"; }
function grow() { var t = el.input; if (el.sendBtn) el.sendBtn.classList.toggle("idle", !S.streaming && !t.value.trim() && !(S.attach && S.attach.length)); t.style.height = "auto"; t.style.height = Math.min(220, t.scrollHeight) + "px"; }
function setSendState() { if (!el.sendBtn) return; clear(el.sendBtn).appendChild(icon(S.streaming ? "stop" : "send")); el.sendBtn.classList.toggle("stop", !!S.streaming); el.sendBtn.classList.toggle("idle", !S.streaming && !(el.input && el.input.value.trim()) && !(S.attach && S.attach.length)); el.sendBtn.title = S.streaming ? "Stop" : "Send"; }
function renderAtts() { clear(el.atts); S.attach.forEach(function (a, i) { el.atts.appendChild(h("span", { class: "chip" }, icon(a.type && a.type.indexOf("image/") === 0 ? "image" : "file"), h("span", { text: a.name }), h("button", { text: "×", onclick: function () { S.attach.splice(i, 1); renderAtts(); } }))); }); el.atts.style.display = S.attach.length ? "flex" : "none"; }
function attachFiles(files) {
  files.slice(0, 8).forEach(function (f) {
    if (f.size > 8 * 1024 * 1024) { toast(f.name + " is over 8 MB", true); return; }
    readFile(f).then(function (a) { S.attach.push(a); renderAtts(); });
  });
}
function plusMenu(anchor) {
  var items = [{ icon: "clip", label: "Add files or photos", sub: "PDF, Word, Excel, images, code, text", fn: function () { pickFiles(true).then(attachFiles); } }, "-", { header: "CONNECTORS" }];
  var conns = (S.connectorsBrief || []).filter(function (c) { return c.enabled && c.status === "connected"; });
  if (!conns.length) items.push({ icon: "plug", label: "Connect an app", sub: "Notion, GitHub, Linear, Zapier…", fn: function () { openSettings("connectors"); } });
  conns.forEach(function (c) {
    var on = !S.muted[c.id];
    items.push({ node: h("div", { class: "mi" }, icon("plug"), h("div", { style: "flex:1" }, c.name), sw(on, function (v) { if (v) delete S.muted[c.id]; else S.muted[c.id] = 1; })) });
  });
  if (conns.length) items.push({ icon: "gear", label: "Manage connectors", fn: function () { openSettings("connectors"); } });
  items.push("-", { header: "TOOLS" }, { icon: "tool", label: "Your tools", sub: "Build, test and deploy custom tools", fn: function () { openSettings("tools"); } });
  items.push({ icon: "spark", label: "Build a tool with AI", fn: function () { el.input.value = "Build a tool that "; el.input.focus(); grow(); } });
  items.push("-", { icon: "spark", label: "Think harder", sub: "Slower, more careful reasoning for hard problems", right: S.think ? icon("check") : null, fn: function () { S.think = !S.think; try { localStorage.setItem("novion_think", S.think ? "1" : ""); } catch (e) {} toast(S.think ? "Think harder is on" : "Think harder is off"); } });
  items.push({ icon: "search", label: "Research", sub: "Searches many sources and cites them", right: S.research ? icon("check") : null, fn: function () { S.research = !S.research; try { localStorage.setItem("novion_research", S.research ? "1" : ""); } catch (e) {} if (el.input) el.input.placeholder = S.research ? "What should Novion research?" : "Ask Novion to build, find or fix anything…"; toast(S.research ? "Research is on" : "Research is off"); } });
  items.push("-", { header: "STYLE" });
  [["normal", "Normal", "Default responses"], ["concise", "Concise", "Shorter, more direct answers"], ["explanatory", "Explanatory", "Teaches the why, step by step"], ["formal", "Formal", "Clear and professional"]].forEach(function (st) {
    items.push({ icon: "spark", label: st[1], sub: st[2], right: (S.style || "normal") === st[0] ? icon("check") : null, fn: function () { S.style = st[0]; try { localStorage.setItem("novion_style", S.style); } catch (e) {} toast("Style: " + st[1]); } });
  });
  savedPromptItems(items);
  voiceMenuItems(items);
  items.push("-", { header: "AUTOMATIONS" }, { icon: "refresh", label: "Daily money brief", sub: "Every morning at 7: portfolio, card market, one money move", fn: addDailyBrief });
  menu(anchor, items, "up");
}
// Slash commands typed in the composer. They become normal messages; /export downloads the chat.
var SLASH = [
  { cmd: "/research", text: function (a) { return a; }, research: true },
  { cmd: "/image", text: function (a) { return "Create an image of " + a; } },
  { cmd: "/tool", text: function (a) { return "Build a tool that " + a; } },
  { cmd: "/remember", text: function (a) { return "Remember this about me: " + a; } },
  { cmd: "/export", text: null },
];
function slashCommand(raw) {
  var m = raw.match(/^\/(\w+)\s*([\s\S]*)$/);
  if (!m) return { text: raw };
  var c = SLASH.find(function (x) { return x.cmd === "/" + m[1].toLowerCase(); });
  if (!c) { var sp = (S.settings.prompts || []).find(function (p) { return promptSlug(p.name) === m[1].toLowerCase(); }); if (sp) return { text: sp.text + (m[2].trim() ? "\n\n" + m[2].trim() : "") }; return { text: raw }; }
  if (c.text === null) { exportChat(S.conv ? S.conv.title : "", S.msgs); return { text: "", skip: true }; }
  return { text: c.text(m[2].trim()), research: !!c.research };
}
function submit() {
  var raw = el.input.value.trim();
  stopSpeaking(); if (S.voice) unlockAudio();
  if (!raw && !S.attach.length) return;
  if (S.streaming) { if (raw) steer33(raw); return; }
  var cmd = slashCommand(raw);
  slashHide();
  if (cmd.skip || (!cmd.text && !S.attach.length)) { el.input.value = ""; grow(); return; }
  var atts = S.attach.slice(); S.attach = [];
  el.input.value = "";
  send(cmd.text, atts, { research: !!(cmd.research || S.research) });
}
// Writes a chat as Markdown. msgs use the same shape as the server returns: { role, content: { text, modelLabel } }.
function exportChat(title, msgs) {
  if (!msgs || !msgs.length) return toast("Nothing to export yet", true);
  var lines = ["# " + (title || "Novion chat"), ""];
  msgs.forEach(function (m) {
    var c = m.content || {};
    if (m.role === "user") lines.push("**You:** " + (c.text || ""), "");
    else lines.push("**Novion" + (c.modelLabel ? " (" + c.modelLabel + ")" : "") + ":**", "", c.text || "", "");
  });
  download((title || "novion-chat").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + ".md", lines.join("\n"), "text/markdown");
}


// ------------------------------------------------------------------ chat views
function newChat(noPush, projectId) {
  stopStream();
  S.view = "chat"; S.conv = null; S.msgs = []; S.artifacts = {}; S.newProject = projectId || null;
  closeArt(); renderSide(); closeSideMobile();
  if (!noPush && location.pathname !== "/") history.pushState(null, "", "/");
  el.title.textContent = projectId ? ("New chat in " + ((S.projects.find(function (p) { return p.id === projectId; }) || {}).name || "project")) : "";
  var hr = new Date().getHours();
  var greet = hr < 5 ? "Late night" : hr < 12 ? "Morning" : hr < 18 ? "Afternoon" : "Evening";
  var SUBS = ["What are we building today?", "What should we knock out first?", "Ready when you are.", "What can I get done for you?", "Code, tools, apps: where do we start?"];
  var first = (S.settings.name || S.user.name || "").split(" ")[0];
  clear(el.thread);
  clear(el.dock);
  var col = h("div", { class: "col hello" },
    h("h1", null, logo(), greet + (first && first !== "Guest" ? ", " + first : "")),
    h("p", { class: "hello-sub", text: SUBS[new Date().getDate() % SUBS.length] }),
    composer(),
    h("div", { class: "starters" },
      starter("spark", "Make me money", "Find me the best realistic way to make money this week with what I have: "),
      starter("refresh", "Find a flip", "Find underpriced items I could buy and resell for a profit, with the math: "),
      starter("globe", "Price my cards", "What are these sports cards selling for right now? "),
      starter("key", "My portfolio", "How is my investing portfolio doing?"),
      starter("tool", "Build a tool", "Build a tool that "),
      null,
      starter("book", "Deep research", "/research "),
      (isMobile() && !isStandalone() ? h("button", { class: "pillbtn", onclick: installApp }, icon("down"), "Install app") : null)
    ), homeTasks(), setupCard(), usageStrip());
  el.thread.appendChild(col);
  setTimeout(function () { el.input && el.input.focus(); }, 30);
}
function homeTasks() {
  var box = h("div", { class: "hometasks" });
  api("/api/tasks").then(function (r) {
    var live = r.tasks.filter(function (t) { return t.status === "running" || t.status === "paused"; }).slice(0, 3);
    if (!live.length || S.conv) return;
    box.appendChild(h("div", { class: "ht-h" }, h("span", { text: "Your tasks" }), h("a", { href: "#", text: "See all", onclick: function (e) { e.preventDefault(); tasksView(); } })));
    live.forEach(function (t) {
      var pct = t.total ? Math.round(t.done / t.total * 100) : 0;
      box.appendChild(h("button", { class: "ht-card st-" + t.status, onclick: function () { openConv(t.id); } },
        h("div", { class: "ht-top" }, h("b", { text: t.title || "Task" }), h("small", { text: t.status === "running" ? "Running" : "Paused" })),
        h("div", { class: "tc-bar" }, h("span", { style: "width:" + pct + "%" })),
        h("small", { text: t.done + " of " + t.total + " done · " + t.moves + " moves" })));
    });
  }).catch(function () {});
  return box;
}
function starter(ic, label, text) { return h("button", { class: "pillbtn", onclick: function () { el.input.value = text; el.input.focus(); grow(); } }, icon(ic), label); }

function openConv(id, noPush) {
  var keep = noPush && S.view === "chat" && S.conv && S.conv.id === id && S.pinned === false ? el.thread.scrollTop : null;
  stopStream();
  S.view = "chat"; closeSideMobile();
  api("/api/convs/" + id).then(function (r) {
    S.conv = r.conv; S.msgs = r.msgs; S.artifacts = {};
    r.artifacts.forEach(function (a) { S.artifacts[a.id] = a; });
    if (!noPush && location.pathname !== "/c/" + id) history.pushState(null, "", "/c/" + id);
    el.title.textContent = r.conv.title;
    renderSide(); renderThread(); if (keep === null) closeArt();
    if (keep !== null) el.thread.scrollTop = keep; else { S.pinned = true; scrollEnd(true); }
    jumpBtn();
    var lm = r.msgs[r.msgs.length - 1], lc = lm && lm.content;
    if (typeof lc === "string") { try { lc = JSON.parse(lc); } catch (e) { lc = {}; } }
    if (lc && lc.pending) setTimeout(function () { if (!S.streaming && S.conv && S.conv.id === id && S.view === "chat" && document.visibilityState === "visible") openConv(id, true); }, 4000);
  }).catch(function (e) { fail(e); newChat(); });
}
function renameConv() { if (!S.conv) return; var t = prompt("Rename chat", S.conv.title); if (!t) return; api("/api/convs/rename", { id: S.conv.id, title: t }).then(function () { S.conv.title = t; el.title.textContent = t; var c = S.convs.find(function (x) { return x.id === S.conv.id; }); if (c) c.title = t; renderSide(); }); }

function renderThread() {
  clear(el.thread); clear(el.dock);
  el.msgs = h("div", { class: "msgs col" });
  S.msgs.forEach(function (m, i) { el.msgs.appendChild(m.role === "user" ? userMsg(m) : aiMsg(m, i === S.msgs.length - 1)); });
  el.thread.appendChild(el.msgs);
  el.dock.appendChild(h("div", { class: "col" }, composer(), h("div", { class: "hint", text: "Novion can make mistakes. Double-check anything important." })));
}
function scrollEnd(force) { if (force || S.pinned !== false) el.thread.scrollTop = el.thread.scrollHeight; else jumpBtn(); }
function jumpBtn() {
  if (!S.jump) { S.jump = h("button", { class: "jumpbtn", onclick: function () { S.pinned = true; el.thread.scrollTo({ top: el.thread.scrollHeight, behavior: "smooth" }); jumpBtn(); } }, icon("down"), "Jump to latest"); document.body.appendChild(S.jump); }
  var far = el.thread.scrollHeight - el.thread.scrollTop - el.thread.clientHeight > 300;
  S.jump.classList.toggle("on", S.view === "chat" && S.pinned === false && far);
}

function userMsg(m) {
  var c = m.content || {};
  var w = h("div", { class: "msg user" });
  if (c.attachments && c.attachments.length) w.appendChild(h("div", { class: "atts" }, c.attachments.map(function (a) { return h("span", { class: "chip" }, icon("file"), h("span", { text: a.name })); })));
  w.appendChild(h("div", { class: "bubble", text: c.text || "" }));
  var acts = h("div", { class: "actions" }, ib("copy", "Copy", function () { copy(c.text || ""); }));
  if (!S.streaming && m.id) acts.appendChild(ib("edit", "Edit", function () { editMsg(m, w); }));
  var nav = branchNav(m); if (nav) acts.appendChild(nav);
  w.appendChild(acts);
  return w;
}
// Edited messages keep their old versions: "‹ 2/2" switches between them.
function convIdNow() { return S.conv && (S.conv.id || S.conv); }
function branchNav(m) {
  var cid = convIdNow(); if (!cid || !m.id) return null;
  if (S.brConv !== cid) { S.brConv = cid; S.branches = []; api("/api/convs/" + cid + "/branches").then(function (r) { if (convIdNow() !== cid) return; S.branches = (r && r.branches) || []; if (S.branches.length && !S.streaming) renderThread(); }).catch(function () {}); return null; }
  var i = S.msgs.indexOf(m), prev = i > 0 && S.msgs[i - 1] ? (S.msgs[i - 1].id || -1) : 0;
  if (prev < 0) return null;
  var list = (S.branches || []).filter(function (b) { return Number(b.anchor) === Number(prev); });
  if (!list.length) return null;
  var n = list.length + 1;
  return h("span", { class: "brnav" },
    h("button", { class: "bbtn", text: "‹", title: "Previous version: " + (list[list.length - 1].preview || ""), onclick: function () { if (S.streaming) return; api("/api/branches/switch", { id: list[list.length - 1].id }).then(function () { S.brConv = null; openConv(cid, true); }).catch(fail); } }),
    h("span", { class: "bcount", text: n + "/" + n }));
}
function editMsg(m, w) {
  var ta = h("textarea", { class: "ta", value: m.content.text || "" });
  var box = h("div", { style: "width:min(100%,640px)" }, ta, h("div", { class: "btnrow", style: "justify-content:flex-end;margin-top:8px" },
    h("button", { class: "btn ghost small", text: "Cancel", onclick: function () { renderThread(); } }),
    h("button", { class: "btn small", text: "Send", onclick: function () { var idx = S.msgs.indexOf(m); S.msgs = S.msgs.slice(0, idx); renderThread(); S.brConv = null; send(ta.value, [], { replace_from: m.id }); } })));
  w.replaceWith(h("div", { class: "msg user" }, box)); ta.focus();
}

function aiMsg(m, isLast) {
  var c = m.content || {};
  var w = h("div", { class: "msg ai" });
  var mark = h("div", { class: "mark" }, logo());
  w.appendChild(mark);
  var v = { root: w, mark: mark, think: null, steps: null, stepsList: null, body: h("div", { class: "body md" }), extras: h("div"), tools: {} };
  w.appendChild(v.extrasTop = h("div"));
  w.appendChild(v.body); w.appendChild(v.extras);
  if (c.reasoning) setThinking(v, c.reasoning, false);
  renderOhsaq(v, c.ohsaq);
  (c.toolRequests || []).forEach(function (r) { v.extras.appendChild(toolRequestCard(r)); });
  if (c.paywall) v.extras.appendChild(paywallCard(c.paywall));
  (c.tools || []).forEach(function (t) { addStep(v, t); finishStep(v, t.id, t.ok !== false, t.output, t.ui, t.ms); });
  if (!c.pending) closeSteps(v, c.ms);
  if (c.pending && isLast) {
    var n = (c.tools || []).length;
    mark.classList.add("live"); v.body.classList.add("cursor");
    if (v.steps) v.steps.open = true;
  }
  v.body.innerHTML = md(c.text || "");
  renderQuestions(v, c.ohsaq && c.ohsaq.questions);
  if (!S.streaming) { w.appendChild(msgActions(m, isLast)); if (isLast) { var fu = followUps(c); if (fu) w.appendChild(fu); } }
  return w;
}
function msgActions(m, isLast) {
  var c = m.content || {};
  var a = h("div", { class: "actions" }, ib("copy", "Copy", function () { copy(c.text || ""); }));
  if (m.id) {
    var up = ib("thumbup", "Good response", null), down = ib("thumbdown", "Bad response", null);
    up.classList.add("fb"); down.classList.add("fb");
    var rate = function (v, note) { api("/api/feedback", { msg_id: m.id, rating: v, note: note || "" }).then(function () { up.classList.toggle("on", v === 1); down.classList.toggle("on", v === -1); toast(v === 1 ? "Thanks for the feedback" : "Thanks. Novion will learn from this"); }).catch(fail); };
    up.onclick = function () { rate(1); };
    down.onclick = function () { var n = prompt("What went wrong? (optional)"); if (n === null) return; rate(-1, n); };
    a.appendChild(up); a.appendChild(down);
  }
  if (c.modelLabel) a.appendChild(h("span", { class: "modeltag", text: c.modelLabel }));
  if (isLast) a.appendChild(ib("retry", "Retry", function () { var idx = S.msgs.indexOf(m); var prevUser = S.msgs[idx - 1]; S.msgs = S.msgs.slice(0, idx); renderThread(); send(null, [], { regenerate: true, replace_from: m.id }); }));
  return a;
}
function setThinking(v, text, live) {
  if (!v.think) {
    v.thinkTx = h("div", { class: "tx" });
    v.thinkLbl = h("span");
    v.think = h("details", { class: "think" }, h("summary", null, icon("chev", "chev"), v.thinkLbl), v.thinkTx);
    v.extrasTop.insertBefore(v.think, v.extrasTop.firstChild);
  }
  v.thinkTx.textContent = text;
  v.thinkLbl.textContent = live ? "Thinking…" : "Thought process";
}
function ensureSteps(v) {
  if (v.steps) return;
  v.stepsLbl = h("span", { class: "slbl", text: "Working…" });
  v.stepsDot = h("span", { class: "dot run" });
  v.stepsMeta = h("span", { class: "smeta" });
  v.stepsSum = h("div", { class: "ssum" });
  v.stepsList = h("div", { class: "tl" });
  v.steps = h("details", { class: "steps" }, h("summary", null, icon("chev", "chev"), v.stepsDot, v.stepsLbl, v.stepsMeta), v.stepsSum, v.stepsList);
  v.extrasTop.appendChild(v.steps);
}
function kindIcon(k) { return k === "mcp" ? "plug" : k === "custom" ? "tool" : "spark"; }
function stepHost(u) { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
function stepShort(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
var PAST = { get: "Got", list: "Listed", create: "Created", update: "Updated", delete: "Deleted", remove: "Removed", search: "Searched", send: "Sent", add: "Added", query: "Queried", fetch: "Fetched", read: "Read", upload: "Uploaded", publish: "Published", run: "Ran", set: "Set", find: "Found", post: "Posted", draft: "Drafted", edit: "Edited", move: "Moved", copy: "Copied", schedule: "Scheduled", reply: "Replied to", archive: "Archived", check: "Checked", generate: "Generated", build: "Built", install: "Installed", export: "Exported", import: "Imported", sync: "Synced", enrich: "Enriched", match: "Matched", lookup: "Looked up", label: "Labeled", apply: "Applied", show: "Opened", describe: "Described", manage: "Managed", start: "Started", stop: "Stopped", complete: "Completed", approve: "Approved", forward: "Forwarded", trash: "Trashed", mark: "Marked" };
var ING = { Got: "Getting", Listed: "Listing", Created: "Creating", Updated: "Updating", Deleted: "Deleting", Removed: "Removing", Searched: "Searching", Sent: "Sending", Added: "Adding", Queried: "Querying", Fetched: "Fetching", Read: "Reading", Uploaded: "Uploading", Published: "Publishing", Ran: "Running", Set: "Setting", Found: "Finding", Posted: "Posting", Drafted: "Drafting", Edited: "Editing", Moved: "Moving", Copied: "Copying", Scheduled: "Scheduling", "Replied to": "Replying to", Archived: "Archiving", Checked: "Checking", Generated: "Generating", Built: "Building", Installed: "Installing", Exported: "Exporting", Imported: "Importing", Synced: "Syncing", Enriched: "Enriching", Matched: "Matching", "Looked up": "Looking up", Labeled: "Labeling", Applied: "Applying", Opened: "Opening", Described: "Describing", Managed: "Managing", Started: "Starting", Stopped: "Stopping", Completed: "Completing", Approved: "Approving", Forwarded: "Forwarding", Trashed: "Trashing", Marked: "Marking", Used: "Using", "Worked out": "Working out", "Worked in": "Working in", Pulled: "Pulling", Converted: "Converting", Made: "Making", Wrote: "Writing", Translated: "Translating", Prepared: "Preparing", Reviewed: "Reviewing", Browsed: "Browsing", Saved: "Saving", "Set up": "Setting up" };
var TB = { weather: ["Checked the weather", "weather"], stock_quote: ["Looked up stock prices", "symbol"], stock_history: ["Pulled stock price history", "symbol"], crypto_price: ["Checked crypto prices", "coins"], crypto_history: ["Pulled crypto price history", "coin"], calculate: ["Ran a calculation", "expression"], convert_units: ["Converted units", "value"], currency: ["Converted currency", "amount"], news: ["Pulled the latest news", "topic"], wikipedia: ["Looked it up on Wikipedia", "query"], sports_scores: ["Checked sports scores", "league"], time_in: ["Checked the time", "timezone"], seo_audit: ["Ran an SEO audit", "url"], profit_margin: ["Worked out the profit margin", ""], roi: ["Worked out the ROI", ""], break_even: ["Worked out the break-even point", ""], credit_utilization: ["Worked out credit utilization", ""], debt_payoff: ["Built a debt payoff plan", ""], ebay_title: ["Wrote an eBay title", ""], card_grading_roi: ["Worked out grading ROI", ""], geocode: ["Looked up a location", "place"], translate: ["Translated text", ""], qr_code: ["Made a QR code", ""], define_word: ["Looked up a definition", "word"], sales_tax: ["Worked out sales tax", ""] };
// One step -> { ed: past-tense line, ing: live line, sub: detail, group, app }
function stepInfo(t) {
  var i = t.input || {}, n = t.name || "", lbl = String(t.label || n);
  if (n === "note") return { ed: stepShort(lbl, 220), ing: "Thinking…", sub: "", group: "note", app: "", note: true };
  var toIng = function (e) { var w = e.split(" "), first = w[0], two = w.slice(0, 2).join(" "); return ING[two] ? ING[two] + e.slice(two.length) : ING[first] ? ING[first] + e.slice(first.length) : e; };
  var r = function (ed, sub, group, app, ing) { if (!ing) { if (app) { var rest = ed.slice(app.length + 2); var li = toIng(rest.charAt(0).toUpperCase() + rest.slice(1)); ing = app + ": " + li.charAt(0).toLowerCase() + li.slice(1); } else ing = toIng(ed); } return { ed: ed, ing: ing + "…", sub: sub || "", group: group || ed, app: app || "" }; };
  if (n === "web_search") return r("Searched the web", "“" + stepShort(i.query, 80) + "”", "search", "", "Searching the web for “" + stepShort(i.query, 60) + "”");
  if (n === "web_fetch") return r("Read " + (stepHost(i.url) || "a page"), stepShort(String(i.url || "").replace(/^https?:\/\//, ""), 90), "read");
  if (n === "browse") return r("Browsed " + (stepHost(i.url) || "a page"), stepShort(i.task || i.instruction || i.url, 90), "read");
  if (n === "toolbox") { var tb = TB[i.tool]; var a = i.args && typeof i.args === "object" ? i.args : i; var sub = tb && tb[1] && a[tb[1]] != null ? String(a[tb[1]]) : ""; return r(tb ? tb[0] : "Used the " + String(i.tool || "toolbox").replace(/_/g, " ") + " tool", stepShort(sub, 80), tb ? tb[0] : "tb:" + i.tool); }
  if (n === "create_artifact") return r("Created “" + stepShort(i.title || "a document", 50) + "”", i.type || "", "art:" + i.title);
  if (n === "update_artifact") return r("Updated “" + stepShort(i.title || "the document", 50) + "”", "", "artu:" + (i.id || i.title));
  if (n === "generate_image") return r("Created an image", stepShort(i.prompt, 80), "image");
  if (n === "remember") return r("Saved to memory", stepShort(i.content, 80), "memory");
  if (n === "build_tool" || n === "request_tool") return r("Built the “" + stepShort(i.name || i.title || "new", 40) + "” tool", stepShort(i.description || i.purpose, 80), "build:" + (i.name || ""));
  if (n === "schedule_task") return r("Scheduled “" + stepShort(i.name || i.title || i.prompt, 50) + "”", stepShort(i.schedule || i.when || i.cron, 60), "sched");
  if (n === "connect_app") return r("Set up the " + (i.app || "app") + " connection", "", "connect:" + i.app);
  if (n === "publish_website") return r("Published your website on Wix", "", "publish");
  if (n === "request_purchase") return r("Prepared a purchase for your approval", stepShort(i.item || i.description, 60), "purchase");
  if (n === "request_trade") return r("Prepared a trade for your approval", stepShort((i.side || "") + " " + (i.symbol || ""), 40), "trade");
  if (n === "run_code") return r(/^(js|javascript)/i.test(String(i.language || "")) ? "Ran JavaScript" : "Ran Python", stepShort(String(i.code || "").split("\n").filter(function (l) { return l.trim() && !/^\s*(import|from)\s/.test(l); })[0] || "", 70), "code");
  if (n === "export_pdf") return r("Made the PDF “" + stepShort(i.title, 50) + "”", "", "pdf");
  if (n === "use_skill") return r("Used the “" + stepShort(i.name, 40) + "” skill", "", "skill:" + i.name);
  if (n === "save_skill") return r("Saved the “" + stepShort(i.name, 40) + "” skill", stepShort(i.description, 60), "saveskill");
  if (n === "apple_calendar") return r("Checked your Apple Calendar", i.start ? stepShort(i.start + (i.days ? " · " + i.days + " days" : ""), 60) : "", "applecal");
  if (n === "apple_add_event") return r("Added “" + stepShort(i.title, 50) + "” to your Apple Calendar", stepShort(i.start, 40), "appleadd");
  if (n === "phone_context") return r("Checked your phone routines", "", "phonectx");
  if (n === "phone_action") return r("Sent “" + stepShort(i.title || i.shortcut || i.text || i.type, 50) + "” to your phone", i.type || "", "phoneact");
  if (n === "capability_review") return r("Reviewed which tools would help most", stepShort(i.focus, 60), "review");
  // v23: work on a connected computer reads like a terminal: the command itself, the file, the search.
  if (n.indexOf("device_") === 0) {
    var on = i.device ? "on " + stepShort(i.device, 30) : "", fp = String(i.path || "").replace(/[\\\/]+$/, ""), fn = fp && fp.length <= 34 ? fp : stepShort(fp.split(/[\\\/]/).pop() || "the folder", 60), wh = [fp !== fn && fp ? stepShort(fp, 80) : "", on].filter(Boolean).join(" · ");
    if (n === "device_bash") { var cm = stepShort(i.command, 140); return r("Ran " + cm, [i.cwd ? "in " + stepShort(i.cwd, 60) : "", on].filter(Boolean).join(" · "), "dev:bash", "", "Running " + cm); }
    if (n === "device_read") return r("Read " + fn, wh, "dev:read");
    if (n === "device_edit") return r("Edited " + fn, wh, "dev:edit");
    if (n === "device_write") return r("Wrote " + fn, wh, "dev:edit", "", "Writing " + fn);
    if (n === "device_ls") return r("Listed " + fn, wh, "dev:look");
    if (n === "device_glob") return r("Found files matching " + stepShort(i.pattern, 60), on, "dev:look");
    if (n === "device_grep") return r("Searched the files for “" + stepShort(i.pattern, 60) + "”", on, "dev:look");
    if (n === "device_list") return r("Checked which computers are online", "", "dev:list");
    if (n === "device_tree") return r("Mapped " + (fp ? fn : "the project"), wh, "dev:look");
    if (n === "device_outline") return r("Outlined " + fn, wh, "dev:look");
    if (n === "device_read_many") { var pl24 = (i.paths && i.paths.map ? i.paths : []).map(function (x) { return String(x).split(/[\\\/]/).pop(); }); return r("Read " + (pl24.length === 1 ? stepShort(pl24[0], 40) : pl24.length + " files"), [stepShort(pl24.slice(0, 5).join(", "), 90), on].filter(Boolean).join(" · "), "dev:readmany"); }
    if (n === "device_multi_edit") { var fs24 = []; (i.edits && i.edits.forEach ? i.edits : []).forEach(function (x) { var p = String((x && x.path) || "").split(/[\\\/]/).pop(); if (p && fs24.indexOf(p) < 0) fs24.push(p); }); var nm24 = fs24.length === 1 ? stepShort(fs24[0], 40) : fs24.length + " files"; return r("Edited " + nm24, [i.label ? stepShort(i.label, 80) : stepShort(fs24.slice(0, 5).join(", "), 90), on].filter(Boolean).join(" · "), "dev:multiedit", "", "Editing " + nm24); }
    if (n === "device_check") return r("Ran the project's checks" + (i.only && i.only !== "all" ? " (" + stepShort(i.only, 12) + ")" : ""), on, "dev:check", "", "Running the project's checks");
    if (n === "device_git") { var ga24 = stepShort(i.action || "status", 14).replace(/_/g, " "); return r("Git " + ga24 + (i.message ? ": " + stepShort(i.message, 60) : i.name ? " " + stepShort(i.name, 40) : ""), on, /^(add|commit|new branch|switch|init)$/.test(ga24) ? "dev:git:" + ga24 : "dev:look"); }
    if (n === "device_task") return r(i.action === "start" ? "Started " + stepShort(i.command, 100) : i.action === "stop" ? "Stopped " + stepShort(i.id || i.name || "the task", 40) : "Checked the background tasks", on, "dev:task:" + (i.action || "list"), "", i.action === "start" ? "Starting " + stepShort(i.command, 100) : "");
    if (n === "device_refactor") return r((i.dry_run ? "Looked for " : "Replaced ") + stepShort(i.find, 40) + (i.dry_run ? " across the project" : " with " + stepShort(i.replace, 40)), on, "dev:refactor");
    if (n === "device_changes") return r("Reviewed its own changes", on, "dev:look");
    if (n === "device_publish") return r("Brought " + (fp ? fn : "the page") + " into Novion as an app", on, "dev:publish", "", "Packing the page into one app");
    if (n === "device_pull") return r("Copied " + stepShort(i.app, 40) + " to this computer", on, "dev:pull");
    if (n === "device_undo") return r(i.list ? "Listed what can be undone" : "Undid " + (i.steps > 1 ? i.steps + " changes" : "the last change"), on, i.list ? "dev:look" : "dev:undo");
  }
  if (t.kind === "mcp" || lbl.indexOf(" · ") > 0) {
    var parts = lbl.split(" · "), app = parts[0], act = String(parts.slice(1).join(" ") || n).replace(new RegExp("^" + app.toLowerCase().replace(/[^a-z0-9]/g, "") + "[_\\-]+", "i"), "").replace(/[_\-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().trim();
    var ws = act.split(" "), pv = PAST[ws[0]];
    var phrase = pv ? pv + (ws.length > 1 ? " " + ws.slice(1).join(" ") : "") : "Used " + act;
    var sub2 = ""; Object.keys(i).some(function (k) { var x = i[k]; if (typeof x === "string" && x.length > 1 && !/token|key|secret|password/i.test(k)) { sub2 = k + ": " + stepShort(x, 70); return true; } return false; });
    return r(app + ": " + phrase.charAt(0).toLowerCase() + phrase.slice(1), sub2, "app:" + app, app);
  }
  if (t.kind === "custom") return r("Ran your “" + lbl + "” tool", "", "custom:" + lbl);
  return r("Used " + lbl.replace(/_/g, " "), "", "x:" + lbl);
}
function prettyLabel(t) { return stepInfo(t).ed; }
function addStep(v, t) {
  ensureSteps(v);
  var info = stepInfo(t);
  var dot = h("span", { class: "dot run" }), ms = h("span", { class: "ms" }), out = h("pre");
  if (info.note) { var nd = h("span", { class: "dot ok" }), nel = h("div", { class: "step note" }, h("span", { class: "tdot" }, nd), h("span", { class: "nt", text: info.ed })); v.stepsList.appendChild(nel); v.tools[t.id] = { dot: nd, ms: h("span"), out: h("pre"), t: t, info: info, el: nel, start: Date.now(), done: true, ok: true }; updateStepsLabel(v); return; }
  var ico = (t.name === "web_search" || t.name === "web_fetch" || t.name === "browse") ? "globe" : /^device_(bash|check|git|task)$/.test(t.name || "") ? "term" : /^device_(read|write|edit|read_many|multi_edit|undo|refactor|changes|publish|pull)$/.test(t.name || "") ? "file" : /^device_(ls|glob|grep|tree|outline)$/.test(t.name || "") ? "search" : kindIcon(t.kind);
  var d = h("details", { class: "step" }, h("summary", null, h("span", { class: "tdot" }, dot), icon(ico), h("span", { class: "lbl" }, h("span", { class: "ed", text: t.name === "device_bash" ? info.ed.slice(4) : info.ed }), info.sub ? h("span", { class: "sub", text: info.sub }) : null), ms),
    h("div", { class: "io", text: "Input" }), h("pre", { text: JSON.stringify(t.input || {}, null, 2) }), h("div", { class: "io", text: "Result" }), out);
  v.stepsList.appendChild(d);
  v.tools[t.id] = { dot: dot, ms: ms, out: out, t: t, info: info, el: d, start: Date.now() };
  updateStepsLabel(v);
}
function stepGroups(all) {
  var g = [], by = {};
  all.forEach(function (x) {
    var k = x.info.group;
    if (!by[k]) { by[k] = { key: k, items: [], info: x.info }; g.push(by[k]); }
    by[k].items.push(x);
  });
  return g.map(function (G) {
    var n = G.items.length, bad = G.items.filter(function (x) { return x.done && !x.ok; }).length;
    var subs = G.items.map(function (x) { return x.info.sub; }).filter(Boolean).filter(function (s, i, a) { return a.indexOf(s) === i; });
    var long, short;
    if (G.key === "search") { long = "Searched the web " + (n > 1 ? n + " times" : "") ; short = "searched the web"; }
    else if (G.key === "read") { var hosts = G.items.map(function (x) { return x.info.ed.replace(/^(Read|Browsed) /, ""); }).filter(function (s, i, a) { return a.indexOf(s) === i; }); long = "Read " + n + " page" + (n > 1 ? "s" : ""); subs = hosts; short = n > 1 ? "read " + n + " pages" : "read " + hosts[0]; }
    else if (G.key === "dev:bash") { long = "Ran " + n + " command" + (n > 1 ? "s" : "") + " on your computer"; subs = G.items.map(function (x) { return x.info.ed.slice(4); }).filter(function (s, i, a) { return a.indexOf(s) === i; }); short = "ran " + n + " command" + (n > 1 ? "s" : ""); }
    else if (G.key === "dev:read" || G.key === "dev:edit") { var fl = G.items.map(function (x) { return x.info.ed.replace(/^\S+ /, ""); }).filter(function (s, i, a) { return a.indexOf(s) === i; }), vb = G.key === "dev:read" ? "Read " : "Changed "; long = vb + fl.length + " file" + (fl.length > 1 ? "s" : ""); subs = fl; short = long.charAt(0).toLowerCase() + long.slice(1); }
    else if (G.key === "dev:look") { long = "Looked through your files"; subs = []; short = "looked through your files"; }
    else if (G.info.app) { long = n > 1 ? "Worked in " + G.info.app + " (" + n + " actions)" : G.info.ed; subs = n > 1 ? G.items.map(function (x) { return x.info.ed.replace(G.info.app + ": ", ""); }).filter(function (s, i, a) { return a.indexOf(s) === i; }) : subs; short = "used " + G.info.app; }
    else { long = G.info.ed + (n > 1 ? " (" + n + "×)" : ""); short = G.info.ed.charAt(0).toLowerCase() + G.info.ed.slice(1); }
    return { long: long.trim(), short: short, subs: subs.slice(0, 6), bad: bad, n: n };
  });
}
function joinNice(a) { if (a.length < 2) return a.join(""); return a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
function updateStepsLabel(v) {
  var all = Object.keys(v.tools).map(function (k) { return v.tools[k]; }).filter(function (x) { return !x.info.note; });
  if (!all.length) { v.stepsLbl.textContent = v.done ? "Notes" : "Thinking…"; v.stepsDot.className = "dot " + (v.done ? "ok" : "run"); return; }
  var running = all.filter(function (x) { return !x.done; }), bad = all.filter(function (x) { return x.done && !x.ok; }).length;
  var groups = stepGroups(all);
  var secs = v.totalMs ? v.totalMs / 1000 : all.reduce(function (s, x) { return s + (x.msTaken || 0); }, 0) / 1000;
  if (running.length && !v.done) {
    v.stepsLbl.textContent = running[running.length - 1].info.ing;
    v.stepsMeta.textContent = all.length > 1 ? (all.length - running.length) + " of " + all.length + " done" : "";
    v.stepsDot.className = "dot run";
  } else {
    var shorts = groups.map(function (x) { return x.short; });
    var head = joinNice(shorts.length > 3 ? shorts.slice(0, 3).concat(["more"]) : shorts);
    v.stepsLbl.textContent = head.charAt(0).toUpperCase() + head.slice(1);
    v.stepsMeta.textContent = all.length + " step" + (all.length === 1 ? "" : "s") + (secs >= 0.1 ? " · " + (secs < 60 ? secs.toFixed(1) + "s" : Math.round(secs / 60) + "m") : "") + (bad ? " · " + bad + " failed" : "");
    v.stepsDot.className = "dot " + (bad && bad === all.length ? "bad" : "ok");
  }
  clear(v.stepsSum);
  if (!running.length || v.done) {
    var ul = h("ul");
    groups.forEach(function (x) {
      ul.appendChild(h("li", null, h("span", { text: x.long }), x.subs.length ? h("span", { class: "sub", text: " — " + x.subs.join(", ") }) : null, x.bad ? h("span", { class: "bad", text: " (" + x.bad + " failed)" }) : null));
    });
    v.stepsSum.appendChild(h("div", { class: "io", text: "What I did" }));
    v.stepsSum.appendChild(ul);
    v.stepsSum.appendChild(h("div", { class: "io", text: "Steps" }));
  }
}
function finishStep(v, id, ok, output, ui, msTaken) {
  var s = v.tools[id]; if (!s) return;
  s.done = true; s.ok = ok; s.msTaken = msTaken || (Date.now() - s.start);
  s.dot.className = "dot " + (ok ? "ok" : "bad");
  if (!ok) s.el.classList.add("failed");
  s.ms.textContent = msTaken ? (msTaken / 1000).toFixed(1) + "s" : "";
  var txt = output; try { txt = JSON.stringify(JSON.parse(output), null, 2); } catch (e) {}
  s.out.textContent = txt || "";
  updateStepsLabel(v);
  if (ui) renderUi(v, ui);
}
function closeSteps(v, ms) {
  if (!v.steps) return;
  v.done = true; if (ms) v.totalMs = ms;
  Object.keys(v.tools).forEach(function (k) { var s = v.tools[k]; if (!s.done) { s.done = true; s.ok = true; s.dot.className = "dot ok"; } });
  v.steps.open = false;
  updateStepsLabel(v);
}
// ---- UX: mode chip, slash menu, follow-up chips, shortcuts, undo delete
var MODE_LIST = [
  ["moldav", "Moldav", "Auto", "spark", "Picks the best mode for each message"],
  ["solus", "Solus", "Simple", "check", "1-2 task objectives, quick and focused"],
  ["tiger", "Tiger", "Fast tasks", "send", "Task efficiency: fewest steps, no extras"],
  ["gypsy", "Gypsy", "Chat & info", "chat", "Conversation and information, no plans"],
  ["quort", "Quort", "Big projects", "folder", "Massive projects up to 100 tasks, planned in phases, saved to a Project"],
  ["herkim", "Herkim", "Scraping", "globe", "Collects data from many sources into tables and CSV"],
  ["nql", "NQL Core", "Code language", "code", "Novion writes and runs NQL programs: many steps in one go"]
];
function modeInfo(k) { return MODE_LIST.find(function (m) { return m[0] === k; }) || MODE_LIST[0]; }
function modeChip() {
  var lbl = h("span", { class: "plbl" }), ic = h("span");
  var b = h("button", { class: "pillbtn modechip", title: "Mode: how Novion works", onclick: function (e) {
    e.stopPropagation();
    var items = [{ header: "Mode" }];
    MODE_LIST.forEach(function (m) {
      items.push({ icon: m[3], label: m[1] + " · " + m[2] + (locked(m[0]) ? "  · Pro" : ""), sub: m[4], right: (S.mode || "moldav") === m[0] ? icon("check") : null, fn: function () { if (locked(m[0])) { showPlans(m[1] + " (" + m[2] + ") is included in Pro and up."); return; } S.mode = m[0]; try { localStorage.setItem("novion_mode", S.mode); } catch (er) {} paint(); toast(m[1] + ": " + m[4]); } });
    });
    menu(b, items, "up");
  } }, ic, lbl, icon("chev", "chevdown"));
  function paint() { var m = modeInfo(S.mode || "moldav"); clear(ic).appendChild(icon(m[3])); lbl.textContent = m[1]; }
  paint();
  return b;
}
var SLASH_DESC = { "/research": "Deep research with a saved report", "/image": "Create an image", "/tool": "Build a new tool", "/remember": "Save something to memory", "/export": "Download this chat as Markdown", "/task": "Run it as a background task", "/scrape": "Collect data into a table or CSV", "/help": "Shortcuts and tips" };
var SLASH_NOARG = { "/export": 1, "/help": 1 };
function slashExtras() {
  if (SLASH._x) return; SLASH._x = 1;
  SLASH.push({ cmd: "/task", text: function (a) { S.newTask = true; return a; } });
  SLASH.push({ cmd: "/scrape", text: function (a) { return "Scrape and collect this into a clean table (CSV artifact): " + a; } });
  SLASH.push({ cmd: "/help", text: function () { setTimeout(showShortcuts, 0); return ""; } });
}
var slashSt = { box: null, items: [], i: 0 };
function slashHide() { if (slashSt.box) { slashSt.box.remove(); slashSt.box = null; } slashSt.items = []; }
function slashPop(ta) {
  slashExtras();
  var m = ta.value.match(/^\/(\w*)$/);
  if (!m) return slashHide();
  var q = m[1].toLowerCase();
  var items = SLASH.map(function (x) { return { cmd: x.cmd, desc: SLASH_DESC[x.cmd] || "" }; });
  (S.settings.prompts || []).forEach(function (p) { items.push({ cmd: "/" + promptSlug(p.name), desc: "Saved prompt: " + p.name }); });
  items = items.filter(function (x) { return x.cmd.slice(1).indexOf(q) === 0; });
  if (!items.length) return slashHide();
  slashSt.items = items; slashSt.i = Math.min(slashSt.i, items.length - 1);
  var host = ta.closest(".composer");
  if (!slashSt.box) { slashSt.box = h("div", { class: "slashpop" }); host.appendChild(slashSt.box); }
  clear(slashSt.box);
  items.forEach(function (x, k) {
    slashSt.box.appendChild(h("button", { class: "sp-i" + (k === slashSt.i ? " on" : ""), onmousedown: function (e) { e.preventDefault(); slashSt.i = k; slashPick(ta); } }, h("b", { text: x.cmd }), h("span", { text: x.desc })));
  });
}
function slashPick(ta) {
  var x = slashSt.items[slashSt.i]; if (!x) return;
  slashHide();
  ta.value = x.cmd + " "; grow(); ta.focus();
  if (SLASH_NOARG[x.cmd]) { ta.value = x.cmd; submit(); }
}
function slashKeys(e) {
  if (!slashSt.box) return false;
  var n = slashSt.items.length;
  if (e.key === "ArrowDown") { slashSt.i = (slashSt.i + 1) % n; slashPop(e.target); }
  else if (e.key === "ArrowUp") { slashSt.i = (slashSt.i - 1 + n) % n; slashPop(e.target); }
  else if (e.key === "Enter" || e.key === "Tab") { slashPick(e.target); }
  else if (e.key === "Escape") { slashHide(); }
  else return false;
  e.preventDefault();
  return true;
}
function followUps(c) {
  var t = String(c.text || "");
  if (!t.trim() || c.pending || /\?\s*\**\s*$/.test(t.trim().slice(-200)) || /in the background/.test(t)) return null;
  var failed = (c.tools || []).some(function (x) { return x.ok === false && x.name !== "note"; });
  var chips = [];
  if (failed) chips.push(["retry", "Try another way", "Some steps didn't work. Try a different way to get what's missing, then update your answer."]);
  if (t.length > 700) chips.push(["edit", "Shorter", "Give me the short version: just the key points."]);
  chips.push(["spark", "Go deeper", "Go deeper on that, with more specifics and numbers."]);
  if (/\b(next step|i can|want me to|would you like|you could|i suggest|recommend)/i.test(t)) chips.push(["check", "Do it for me", "Go ahead and do that for me now."]);
  if (t.length > 400) chips.push(["file", "Save as doc", "Save that as a document I can keep."]);
  var box = h("div", { class: "followups" });
  chips.slice(0, 4).forEach(function (x) { box.appendChild(h("button", { class: "fu", onclick: function () { if (S.streaming) return; box.remove(); send(x[2], [], {}); } }, icon(x[0]), x[1])); });
  return box;
}
function clearFollowUps() { Array.prototype.forEach.call(document.querySelectorAll(".followups"), function (x) { x.remove(); }); }
function showShortcuts() {
  var mod = /Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘" : "Ctrl";
  var rows = [[mod + " K", "Search chats"], [mod + " Shift O", "New chat"], ["/", "Jump to the message box"], ["Esc", "Stop Novion while it's working"], ["Shift Enter", "New line in your message"], ["?", "Show this list"]];
  var cmds = SLASH.map(function (x) { return [x.cmd, SLASH_DESC[x.cmd] || ""]; });
  var body = h("div", { class: "kbd" },
    h("div", { class: "kh", text: "Keyboard" }), rows.map(function (r) { return h("div", { class: "kr" }, h("kbd", { text: r[0] }), h("span", { text: r[1] })); }),
    h("div", { class: "kh", text: "Type / in the message box" }), cmds.map(function (r) { return h("div", { class: "kr" }, h("kbd", { text: r[0] }), h("span", { text: r[1] })); }),
    h("div", { class: "kh", text: "Tips" }),
    h("div", { class: "kt", text: "Pick a mode next to the send button. Moldav picks for you. Tap the work dropdown on any reply to see exactly what Novion did, and open any step to see its raw result." }));
  modalSimple("Shortcuts & tips", body, "Got it", function (close) { close(); });
}
function globalKeys(e) {
  var tag = (e.target && e.target.tagName) || "", typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
  var mod = e.metaKey || e.ctrlKey;
  if (mod && !e.shiftKey && (e.key === "k" || e.key === "K")) { e.preventDefault(); searchView(); return; }
  if (mod && e.shiftKey && (e.key === "o" || e.key === "O")) { e.preventDefault(); newChat(); return; }
  if (e.key === "Escape" && S.streaming && !document.querySelector(".overlay")) { stopStream(true); return; }
  if (typing || mod || e.altKey) return;
  if (e.key === "/" && el.input) { e.preventDefault(); el.input.focus(); return; }
  if (e.key === "?") { e.preventDefault(); showShortcuts(); }
}
var pendingDel = {};
function flushDeletes() { Object.keys(pendingDel).forEach(function (id) { clearTimeout(pendingDel[id]); try { fetch("/api/convs/delete", { method: "POST", keepalive: true, credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: id }) }); } catch (e) {} }); pendingDel = {}; }
function deleteWithUndo(c) {
  var idx = S.convs.indexOf(c);
  S.convs = S.convs.filter(function (x) { return x.id !== c.id; });
  if (S.conv && S.conv.id === c.id) newChat(); else renderSide();
  var t = h("div", { class: "toast undo" }, h("span", { text: "Chat deleted" }), h("button", { class: "ub", text: "Undo", onclick: function () {
    clearTimeout(pendingDel[c.id]); delete pendingDel[c.id];
    S.convs.splice(Math.max(0, idx), 0, c); renderSide(); t.remove(); toast("Chat restored");
  } }));
  $("#toasts").appendChild(t);
  pendingDel[c.id] = setTimeout(function () { delete pendingDel[c.id]; t.remove(); api("/api/convs/delete", { id: c.id }).catch(fail); }, 5000);
}
function uxInit() {
  richInit();
  if (window._uxInit) return; window._uxInit = 1;
  studioClicks();
  loadPlan();
  pwaInit();
  document.addEventListener("keydown", globalKeys);
  window.addEventListener("pagehide", flushDeletes);
}

P.phone = "M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zM11 18h2";
// ---- Phone: install the app + Phone Link (Apple Shortcuts / Android automations) + learned routines
var PHONE_TRIGGERS = [
  ["Arrive", "When I arrive at a place (pick Work, Home, the gym…)", "{\"kind\": \"arrive\", \"place\": \"Work\"}"],
  ["Leave", "When I leave a place", "{\"kind\": \"leave\", \"place\": \"Work\"}"],
  ["Alarm", "When my alarm is stopped (your wake-up time)", "{\"kind\": \"wake\"}"],
  ["Sleep", "When Sleep Focus turns on", "{\"kind\": \"sleep\"}"],
  ["Focus", "When a Focus (Work, Driving…) turns on", "{\"kind\": \"focus\", \"name\": \"Work\"}"],
  ["CarPlay", "When CarPlay connects", "{\"kind\": \"drive_start\"}"],
  ["App", "When I open an app (eBay, Instagram…)", "{\"kind\": \"app\", \"app\": \"eBay\"}"],
  ["Charger", "When my iPhone connects to power", "{\"kind\": \"charge\"}"],
  ["Time of day", "Every day at a set time: a check-in that also picks up Novion's messages", "{\"kind\": \"checkin\"}"]
];
function isStandalone() { return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true; }
function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
function installApp() {
  if (S.installEvt) { var ev = S.installEvt; S.installEvt = null; ev.prompt(); ev.userChoice.then(function (c) { toast(c.outcome === "accepted" ? "Novion installed" : "Install canceled"); }); return; }
  var steps = isIOS()
    ? ["Open Novion in Safari (this link: " + location.origin + ").", "Tap the Share button (square with an arrow).", "Scroll down and tap “Add to Home Screen”, then “Add”.", "Open Novion from your home screen: it runs full-screen like an app."]
    : ["Open Novion in Chrome on your phone (" + location.origin + ").", "Tap the ⋮ menu, then “Install app” or “Add to Home screen”.", "Open Novion from your home screen or app drawer."];
  modalSimple("Install Novion on your phone", h("ol", { class: "psteps" }, steps.map(function (s) { return h("li", { text: s }); })), "Got it", function (close) { close(); });
}
function copyBtn(text, label) { return h("button", { class: "btn ghost small", onclick: function () { copy(text); toast("Copied"); } }, icon("copy"), label || "Copy"); }
function devCss16() {
  if (document.getElementById("dev16css")) return;
  var s = document.createElement("style"); s.id = "dev16css";
  s.textContent =
    ".dv-card{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:16px;margin:12px 0}" +
    ".dv-empty{text-align:center;padding:28px 16px}.dv-empty .dv-ic{width:44px;height:44px;border-radius:12px;display:inline-grid;place-items:center;background:var(--bg);border:1px solid var(--line);margin-bottom:10px}" +
    ".dv-empty h4,.dv-card h4{margin:0 0 4px;font-size:15px}.dv-sub{color:var(--muted);font-size:13px;line-height:1.5;margin:0}" +
    ".dv-code{font:600 22px/1.2 var(--mono);letter-spacing:.06em;margin:4px 0 2px}" +
    ".dv-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}" +
    ".dv-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;padding:2px;background:var(--bg)}.dv-seg button{border:0;background:none;color:var(--muted);font:inherit;font-size:13px;padding:6px 12px;border-radius:8px;cursor:pointer}.dv-seg button.on{background:var(--panel);color:var(--text,inherit);box-shadow:0 0 0 1px var(--line)}" +
    ".dv-step{display:flex;gap:12px;margin-top:16px}.dv-num{flex:none;width:22px;height:22px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;color:var(--muted)}.dv-step>div{flex:1;min-width:0}" +
    ".dv-cmd{position:relative;margin-top:8px;border:1px solid var(--line);border-radius:10px;background:var(--bg);padding:12px 84px 12px 12px;font:12.5px/1.55 var(--mono);white-space:pre-wrap;word-break:break-all}" +
    ".dv-cmd .dv-copy{position:absolute;top:8px;right:8px}" +
    ".dv-status{display:flex;align-items:center;gap:8px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}" +
    ".dv-dot{width:8px;height:8px;border-radius:50%;background:var(--dim,#666);flex:none}.dv-dot.on{background:var(--ok,#22c55e);box-shadow:0 0 0 3px rgba(110,231,183,.18)}.dv-dot.wait{background:var(--accent,#2dd4bf);animation:dvp 1.2s ease-in-out infinite}@keyframes dvp{50%{opacity:.35}}" +
    ".dv-dev{display:flex;gap:12px;align-items:flex-start}.dv-os{flex:none;width:36px;height:36px;border-radius:10px;border:1px solid var(--line);display:grid;place-items:center;font-size:11px;font-weight:600;color:var(--muted);background:var(--bg)}" +
    ".dv-pill{font-size:11.5px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}.dv-pill.on{color:var(--ok,#22c55e);border-color:var(--ok,#22c55e)}" +
    ".dv-meta{font-size:12.5px;color:var(--muted);margin-top:3px}.dv-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.dv-chip{font:12px var(--mono);padding:3px 8px;border-radius:8px;background:var(--bg);border:1px solid var(--line);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".dv-link{color:var(--accent,#2dd4bf);text-decoration:none}";
  document.head.appendChild(s);
}
function paneComputers() {
  devCss16();
  paneHead("Devices", "Link your computers so Novion can work in your folders. Novion App for desktop has this built in (menu, then Code on this computer); the novion command does it from a terminal.");
  var linkBox = h("div"), list = h("div");
  el.pane.appendChild(linkBox); el.pane.appendChild(list);
  var isWin = /Win/i.test(navigator.platform || navigator.userAgent || "");
  var osName = function (d) { var o = String(d.os || "").toLowerCase(); return o.indexOf("darwin") === 0 ? "macOS" : o.indexOf("win") === 0 ? "Windows" : o.indexOf("linux") === 0 ? "Linux" : (d.os || "Computer"); };
  var osTag = function (d) { var n = osName(d); return n === "macOS" ? "MAC" : n === "Windows" ? "WIN" : n === "Linux" ? "LNX" : "PC"; };
  var seen = function (d) { try { return d.online ? "Active now" : d.last_seen ? "Last seen " + ago(d.last_seen < 1e12 ? d.last_seen * 1000 : d.last_seen) : "Never connected"; } catch (e) { return ""; } };

  function startLink() {
    api("/api/devices/pair", {}).then(function (r) {
      var expires = Date.now() + (r.expires_in || 600) * 1000, plat = isWin ? "win" : "unix", done = false;
      var origin = location.origin;
      var cmdFor = function (p) { return p === "win" ? "& ([scriptblock]::Create((irm " + origin + "/api/devices/install.ps1))) " + r.code : "curl -fsSL " + origin + "/api/devices/install.sh | sh -s -- " + r.code; };
      var cmdEl = h("div", { class: "dv-cmd" }), timer = h("span", { class: "dv-sub" }), dot = h("span", { class: "dv-dot wait" }), stat = h("span", { text: "Waiting for your computer…" });
      var seg = h("div", { class: "dv-seg" });
      function paintCmd() {
        clear(cmdEl); var c = cmdFor(plat);
        cmdEl.appendChild(document.createTextNode(c));
        var cb = copyBtn(c); cb.classList.add("dv-copy"); cmdEl.appendChild(cb);
        clear(seg);
        [["unix", "macOS / Linux"], ["win", "Windows"]].forEach(function (o) { seg.appendChild(h("button", { class: plat === o[0] ? "on" : "", text: o[1], onclick: function () { plat = o[0]; paintCmd(); } })); });
      }
      clear(linkBox).appendChild(h("div", { class: "dv-card" },
        h("div", { class: "dv-row" }, h("div", null, h("h4", { text: "Link a computer" }), h("p", { class: "dv-sub", text: "Your one-time pairing code" })), h("button", { class: "btn ghost small", text: "Cancel", onclick: function () { done = true; clear(linkBox); paintEmpty(); } })),
        h("div", { class: "dv-row", style: "margin-top:8px" }, h("div", { class: "dv-code", text: r.code }), timer),
        h("div", { class: "dv-step" }, h("span", { class: "dv-num", text: "1" }), h("div", null,
          h("div", { class: "dv-row" }, h("b", { text: "Run this in a terminal on the computer", style: "font-size:14px" }), seg),
          cmdEl,
          h("p", { class: "dv-sub", style: "margin-top:8px" }, h("span", { text: "Requires Node.js 22 or newer. " }), h("a", { class: "dv-link", href: "https://nodejs.org", target: "_blank", rel: "noopener", text: "Get Node.js" })))),
        h("div", { class: "dv-step" }, h("span", { class: "dv-num", text: "2" }), h("div", null,
          h("b", { text: "Open a project folder and start Novion", style: "font-size:14px" }),
          h("div", { class: "dv-cmd", style: "padding-right:12px" }, document.createTextNode("novion")),
          h("p", { class: "dv-sub", style: "margin-top:8px", text: "Work with Novion in that folder like Claude Code. The chat also appears here in the app. To keep the computer available to the app without a terminal chat, run novion start." }))),
        h("div", { class: "dv-status" }, dot, stat)));
      paintCmd();
      var before = null;
      (function tick() {
        if (done || !document.body.contains(linkBox)) return;
        var left = Math.max(0, expires - Date.now());
        timer.textContent = left ? "Expires in " + Math.floor(left / 60000) + ":" + String(Math.floor(left / 1000) % 60).padStart(2, "0") : "Code expired";
        if (!left) { dot.className = "dv-dot"; stat.textContent = "This code expired. "; stat.appendChild(h("a", { class: "dv-link", href: "#", text: "Get a new code", onclick: function (e) { e.preventDefault(); startLink(); } })); return; }
        if (Math.floor(left / 1000) % 4 === 0) api("/api/devices").then(function (r2) {
          var ds = r2.devices || [];
          if (before === null) { before = ds.map(function (d) { return d.id; }); return; }
          var fresh = ds.filter(function (d) { return before.indexOf(d.id) < 0; })[0];
          if (fresh && !done) { done = true; dot.className = "dv-dot on"; stat.textContent = "Linked: " + fresh.name + ". You can close this."; timer.textContent = ""; toast(fresh.name + " is linked"); draw(); }
        }).catch(function () {});
        setTimeout(tick, 1000);
      })();
    }).catch(fail);
  }
  function paintEmpty(hasDevices) {
    if (linkBox.firstChild) return;
    if (hasDevices) { linkBox.appendChild(h("div", { class: "btnrow", style: "margin:4px 0 4px" }, h("button", { class: "btn small", onclick: startLink }, icon("plus"), "Link a computer"), h("button", { class: "btn ghost small", onclick: function () { draw(); } }, icon("refresh"), "Refresh"))); return; }
    linkBox.appendChild(h("div", { class: "dv-card dv-empty" },
      h("div", { class: "dv-ic" }, icon("tool")),
      h("h4", { text: "No computers linked" }),
      h("p", { class: "dv-sub", style: "max-width:420px;margin:0 auto 14px", text: "Link a Mac, Windows or Linux computer to let Novion read, edit and run code in the folders you choose. You approve every change unless you allow it." }),
      h("button", { class: "btn", onclick: startLink }, "Link a computer"),
      h("a", { class: "btn ghost", href: "https://downloads.novion.currentflo.com/", target: "_blank", rel: "noopener", style: "margin-left:8px;text-decoration:none" }, "Get the desktop app")));
  }
  function draw() {
    api("/api/devices").then(function (r) {
      try { refreshDev16(r); } catch (e) {}
      var ds = r.devices || [];
      clear(list);
      if (!linkBox.querySelector(".dv-cmd")) { clear(linkBox); paintEmpty(ds.length > 0); }
      if (!ds.length) return;
      var any = ds.some(function (d) { return d.online; });
      list.appendChild(h("div", { class: "dv-row", style: "margin:16px 0 4px" }, h("b", { text: ds.length + (ds.length === 1 ? " computer" : " computers"), style: "font-size:14px" }), any ? h("button", { class: "btn small", onclick: function () { closeSettings(); setMode3("code"); newChat(); } }, "Start a Code chat") : null));
      ds.forEach(function (d) {
        var roots = d.roots || [];
        list.appendChild(h("div", { class: "dv-card" },
          h("div", { class: "dv-dev" },
            h("div", { class: "dv-os", text: osTag(d) }),
            h("div", { style: "flex:1;min-width:0" },
              h("div", { class: "dv-row" }, h("b", { text: d.name, style: "font-size:14.5px" }), h("span", { class: "dv-pill" + (d.online ? " on" : ""), text: d.online ? "Online" : "Offline" })),
              h("div", { class: "dv-meta", text: osName(d) + " · " + seen(d) + (d.online ? " · " + (d.mode === "auto" ? "Auto-approve" : d.mode === "readonly" ? "Read-only" : "Asks before changes") : "") + (d.version ? " · v" + d.version : "") }),
              d.online ? (roots.length ? h("div", { class: "dv-chips" }, roots.map(function (x) { return h("span", { class: "dv-chip", text: x, title: x }); })) : h("div", { class: "dv-meta", text: "No folders shared yet. Run novion in a project folder to share it." })) : null,
              h("div", { class: "btnrow", style: "margin-top:12px" },
                h("button", { class: "btn ghost small", onclick: function () { var n = prompt("Rename this computer", d.name); if (n) api("/api/devices/rename", { id: d.id, name: n }).then(draw).catch(fail); } }, "Rename"),
                h("button", { class: "btn ghost small danger", onclick: function () { if (confirm("Unlink " + d.name + "? It will be disconnected and its access removed.")) api("/api/devices/remove", { id: d.id }).then(draw).catch(fail); } }, "Unlink"))))));
      });
    }).catch(fail);
  }
  draw();
}
function panePhone() {
  paneHead("Phone & Apple", "Put Novion on your home screen, connect your Apple account, and let your phone tell Novion about your day so it can learn your routines and help automate them.");
  var box = h("div", null, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(box);
  function draw(r) {
    clear(box);
    box.appendChild(h("div", { class: "item pcard" }, h("div", { class: "row" },
      h("div", { class: "pic" }, logo()),
      h("div", { class: "t" }, h("b", { text: isStandalone() ? "Novion is installed" : "Get the Novion app" }), h("small", { text: isStandalone() ? "You're using the installed app." : "Install it on iPhone or Android: it opens full-screen from your home screen, like any app." })),
      isStandalone() ? null : h("button", { class: "btn small", onclick: installApp }, icon("down"), "Install"))));
    box.appendChild(appleSection());
    box.appendChild(storeSection());
    if (!r.linked) {
      box.appendChild(h("div", { class: "item pcard" },
        h("div", { class: "t" }, h("b", { text: "Phone Link" }), h("small", { text: "Your phone sends Novion events like “arrived at Work” or “alarm stopped” using Apple Shortcuts (iPhone) or MacroDroid/Tasker (Android). Novion learns your routines and can send your phone notifications, reminders and Shortcut runs. Apple doesn't let any app read your texts, calls or other apps, so Novion only sees what you choose to send." })),
        h("div", { class: "btnrow" }, h("button", { class: "btn", onclick: function () { api("/api/phone/setup", {}).then(draw).catch(fail); } }, icon("plug"), "Turn on Phone Link"))));
      return;
    }
    var seen = r.last_seen ? ago(r.last_seen) : "never";
    box.appendChild(h("div", { class: "item pcard" },
      h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Phone Link" }), h("small", { text: (r.enabled ? "On" : "Paused") + " · last heard from your phone: " + seen + (r.total ? " · " + r.total + " events in 30 days" : "") })),
        sw(r.enabled, function (v) { api("/api/phone/setup", { enabled: v }).then(draw).catch(fail); })),
      h("div", { class: "io", text: "Your private link (treat it like a password)" }),
      h("div", { class: "plink" }, h("code", { text: r.url }), copyBtn(r.url)),
      h("div", { class: "btnrow" },
        h("button", { class: "btn ghost small", onclick: function () { api("/api/phone/test", {}).then(function (x) { draw(x); toast("Test sent: your phone shows it the next time a Shortcut checks in"); }).catch(fail); } }, icon("send"), "Send a test"),
        h("button", { class: "btn ghost small", onclick: function () { if (confirm("Make a new link? Your existing Shortcuts will stop working until you paste the new one.")) api("/api/phone/rotate", {}).then(draw).catch(fail); } }, icon("refresh"), "New link"),
        h("button", { class: "btn ghost small danger", onclick: function () { if (confirm("Delete all phone events, routines and queued actions?")) api("/api/phone/clear", {}).then(draw).catch(fail); } }, icon("trash"), "Delete phone data"))));
    var ios = h("details", { class: "pguide", open: !r.total }, h("summary", null, icon("chev", "chev"), "Set up on iPhone (Apple Shortcuts)"),
      h("ol", { class: "psteps" },
        h("li", null, "Open the ", h("b", { text: "Shortcuts" }), " app → ", h("b", { text: "Automation" }), " → ", h("b", { text: "+" }), " → pick a trigger from the list below."),
        h("li", null, "Choose ", h("b", { text: "Run Immediately" }), " (turn off “Notify When Run” if you like)."),
        h("li", null, "Add the action ", h("b", { text: "Get Contents of URL" }), ". Paste your private link. Tap ", h("b", { text: "Show More" }), ": Method ", h("b", { text: "POST" }), ", Request Body ", h("b", { text: "JSON" }), ", and add the fields shown for that trigger (for example kind = arrive, place = Work)."),
        h("li", null, "So Novion can talk back: add ", h("b", { text: "Get Dictionary Value" }), " (key ", h("code", { text: "say" }), ") → ", h("b", { text: "If" }), " it has any value → ", h("b", { text: "Show Notification" }), "."),
        h("li", null, "Optional, for reminders and Shortcut runs: add ", h("b", { text: "Get Dictionary Value" }), " (key ", h("code", { text: "type" }), "). ", h("b", { text: "If" }), " it is ", h("code", { text: "reminder" }), " → ", h("b", { text: "Add New Reminder" }), " with the ", h("code", { text: "title" }), " value. If it is ", h("code", { text: "run_shortcut" }), " → ", h("b", { text: "Run Shortcut" }), " using the ", h("code", { text: "shortcut" }), " value. If it is ", h("code", { text: "text_draft" }), " → ", h("b", { text: "Send Message" }), " with “Show When Run” on, so you approve every text.")),
      h("div", { class: "io", text: "Good triggers to start with" }),
      h("div", { class: "ptrig" }, PHONE_TRIGGERS.map(function (t) { return h("div", { class: "pt" }, h("div", null, h("b", { text: t[0] }), h("small", { text: t[1] })), h("code", { text: t[2] }), copyBtn(t[2], "")); })));
    var droid = h("details", { class: "pguide" }, h("summary", null, icon("chev", "chev"), "Set up on Android (MacroDroid or Tasker)"),
      h("ol", { class: "psteps" },
        h("li", null, "Install ", h("b", { text: "MacroDroid" }), " (free) from Google Play."),
        h("li", null, "Add a macro: pick a trigger (Location, Alarm Dismissed, App Launched, Bluetooth/Android Auto connected, Power Connected, Day/Time)."),
        h("li", null, "Action: ", h("b", { text: "HTTP Request" }), " → POST to your private link, content type application/json, body like ", h("code", { text: "{\"kind\": \"arrive\", \"place\": \"Work\"}" }), "."),
        h("li", null, "To show Novion's replies, save the response to a variable and add a ", h("b", { text: "Notification" }), " action with its ", h("code", { text: "say" }), " field.")));
    box.appendChild(ios); box.appendChild(droid);
    box.appendChild(h("div", { class: "io", text: "What Novion has learned about your day" }));
    var hl = h("div", { class: "list" });
    var all2 = (r.habits || []).concat(r.frequent || []);
    if (!all2.length) hl.appendChild(h("div", { class: "empty", text: r.total ? "Not enough data yet. Routines show up after the same thing happens on 3 or more days." : "Nothing yet. Set up a couple of automations and your routines appear here within a few days." }));
    all2.forEach(function (x) {
      hl.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: x.text })),
        h("button", { class: "btn ghost small", onclick: function () { closeSettings(); newChat(); send("Help me automate this routine with my iPhone and Novion: “" + x.text + "”. Suggest the most useful automation, tell me exactly how to set it up in Apple Shortcuts, and handle whatever you can from your side (reminders, notifications, prep work).", [], {}); } }, icon("spark"), "Automate"))));
    });
    box.appendChild(hl);
    if ((r.actions || []).length) {
      box.appendChild(h("div", { class: "io", text: "Sent to your phone" }));
      var al = h("div", { class: "list" });
      r.actions.forEach(function (a) {
        al.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: (a.title || a.shortcut || a.url || a.text || a.type) }), h("small", { text: a.type.replace(/_/g, " ") + " · " + (a.status === "queued" ? "waiting for your phone to check in" : "delivered " + ago(a.delivered)) })),
          a.status === "queued" ? h("button", { class: "btn ghost small", onclick: function () { api("/api/phone/cancel", { id: a.id }).then(draw).catch(fail); } }, "Cancel") : null)));
      });
      box.appendChild(al);
    }
    if ((r.events || []).length) {
      box.appendChild(h("div", { class: "io", text: "Recent events from your phone" }));
      box.appendChild(h("div", { class: "pev" }, r.events.slice(0, 15).map(function (e) { return h("div", null, h("span", { text: e.when }), h("b", { text: e.text })); })));
    }
  }
  api("/api/phone").then(draw).catch(function (e) { clear(box).appendChild(h("div", { class: "empty", text: "Couldn't load: " + e.message })); });
}
function drawAppIcon(size, maskable) {
  var c = document.createElement("canvas"); c.width = c.height = size;
  var x = c.getContext("2d"), s = size / 32 * (maskable ? 0.72 : 0.92), cx = size / 2;
  x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, size, size);
  var g = x.createLinearGradient(cx - 10.5 * s, cx - 10.5 * s, cx + 10.5 * s, cx + 10.5 * s);
  g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#a0a0a0");
  x.strokeStyle = g; x.lineWidth = 3 * s; x.lineCap = "round";
  x.beginPath(); x.arc(cx, cx, 10.5 * s, 0, 52 / 10.5); x.stroke();
  x.fillStyle = "#e0e7ff"; x.beginPath(); x.arc(cx, cx, 3.4 * s, 0, Math.PI * 2); x.fill();
  return c.toDataURL("image/png").split(",")[1];
}
function drawOgImage() {
  var W = 1200, H = 630, c = document.createElement("canvas"); c.width = W; c.height = H;
  var x = c.getContext("2d");
  var font = "'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', Poppins, Roboto, Helvetica, Arial, sans-serif";
  x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, W, H);
  var cx = W / 2, cy = 168;
  var glow = x.createRadialGradient(cx, cy, 6, cx, cy, 300); glow.addColorStop(0, "rgba(255,255,255,0.16)"); glow.addColorStop(0.6, "rgba(86,200,245,0.05)"); glow.addColorStop(1, "rgba(11,11,12,0)");
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  var s = 3.9;
  var g = x.createLinearGradient(cx - 10.5 * s, cy - 10.5 * s, cx + 10.5 * s, cy + 10.5 * s); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#a0a0a0");
  x.strokeStyle = g; x.lineWidth = 3 * s; x.lineCap = "round";
  x.beginPath(); x.arc(cx, cy, 10.5 * s, 0, 52 / 10.5); x.stroke();
  x.fillStyle = "#e0e7ff"; x.beginPath(); x.arc(cx, cy, 3.4 * s, 0, Math.PI * 2); x.fill();
  x.textAlign = "center"; x.textBaseline = "alphabetic";
  x.font = "600 92px " + font; x.fillStyle = "#ececef"; x.fillText("Novion", cx, 338);
  x.font = "400 34px " + font; x.fillStyle = "#9a9aa3";
  x.fillText("Your AI workspace — chat, connectors", cx, 404);
  x.fillText("and tools you build.", cx, 450);
  var dg = x.createLinearGradient(cx - 70, 0, cx + 70, 0); dg.addColorStop(0, "rgba(142,197,255,0)"); dg.addColorStop(0.5, "rgba(103,232,249,0.9)"); dg.addColorStop(1, "rgba(142,197,255,0)");
  x.strokeStyle = dg; x.lineWidth = 2; x.beginPath(); x.moveTo(cx - 70, 512); x.lineTo(cx + 70, 512); x.stroke();
  x.font = "500 23px " + font; x.fillStyle = "#67e8f9"; x.fillText("app.novionai.currentflo.com", cx, 556);
  return c.toDataURL("image/png").split(",")[1];
}
function ensureIcons() {
  api("/api/pwa/icons").then(function (r) {
    var need = ["180", "192", "512", "m512", "og4"].filter(function (k) { return r.have.indexOf(k) < 0; });
    if (!need.length) return;
    var icons = {};
    need.forEach(function (k) { icons[k] = k === "og4" ? drawOgImage() : k === "m512" ? drawAppIcon(512, true) : drawAppIcon(Number(k), false); });
    return api("/api/pwa/icons", { icons: icons });
  }).catch(function () {});
}
function pwaInit() {
  try { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(function () {}); } catch (e) {}
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); S.installEvt = e; });
  setTimeout(ensureIcons, 800);
}

// ---- Apple account (iCloud Calendar) + publishing to the App Store / Google Play
function appleSection() {
  var wrap = h("div", { class: "item pcard" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  function draw(a) {
    clear(wrap);
    if (!a.connected) {
      var id = h("input", { class: "inp", type: "email", placeholder: "Apple ID email", autocomplete: "username" });
      var pw = h("input", { class: "inp", type: "password", placeholder: "App-specific password (abcd-efgh-ijkl-mnop)", autocomplete: "off" });
      var go = h("button", { class: "btn", onclick: function () { go.disabled = true; go.textContent = "Connecting…"; api("/api/apple/connect", { apple_id: id.value, app_password: pw.value }).then(function (x) { toast("Apple ID connected"); draw(x); }).catch(function (e) { go.disabled = false; go.textContent = "Connect"; fail(e); }); } }, "Connect");
      wrap.appendChild(h("div", { class: "t" }, h("b", { text: "Apple account" }), h("small", { text: "Connect your Apple ID so Novion can read your iCloud Calendar and add events that sync to your iPhone, Mac and Apple Watch. Apple requires an app-specific password for this: your normal Apple password is never used, and you can revoke access anytime." })));
      wrap.appendChild(h("ol", { class: "psteps", style: "padding:6px 0 4px 20px" },
        h("li", null, "Open ", h("a", { href: "https://account.apple.com/account/manage", target: "_blank", rel: "noopener", text: "account.apple.com" }), " \u2192 ", h("b", { text: "Sign-In and Security" }), " \u2192 ", h("b", { text: "App-Specific Passwords" }), "."),
        h("li", null, "Create one named ", h("b", { text: "Novion" }), " and paste it below with your Apple ID email.")));
      wrap.appendChild(h("div", { class: "aform" }, id, pw, go));
      return;
    }
    var cals = (a.calendars || []).map(function (c) { return c.name; }).join(", ");
    wrap.appendChild(h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Apple account connected" }), h("small", { text: a.apple_id + " \u00b7 iCloud Calendar" + (cals ? ": " + cals : "") }))));
    if (a.error) wrap.appendChild(h("div", { class: "notice" }, icon("refresh"), h("span", { text: "Last sync problem: " + a.error })));
    var evBox = h("div", { class: "pev", style: "margin-top:10px" }, h("div", null, h("span", { text: "Loading your next 7 days…" })));
    wrap.appendChild(evBox);
    wrap.appendChild(h("div", { class: "btnrow" },
      h("button", { class: "btn ghost small", onclick: function () { api("/api/apple/refresh", {}).then(draw).catch(fail); } }, icon("refresh"), "Refresh calendars"),
      h("button", { class: "btn ghost small danger", onclick: function () { if (confirm("Disconnect your Apple ID from Novion? Also delete the app-specific password at account.apple.com.")) api("/api/apple/disconnect", {}).then(draw).catch(fail); } }, icon("x"), "Disconnect")));
    api("/api/apple/events").then(function (r) {
      clear(evBox);
      if (r.error || !r.events) { evBox.appendChild(h("div", null, h("span", { text: r.error || "Couldn't read your calendar." }))); return; }
      if (!r.events.length) evBox.appendChild(h("div", null, h("span", { text: "Nothing on your calendar in the next 7 days." })));
      r.events.slice(0, 8).forEach(function (e) { evBox.appendChild(h("div", null, h("span", { text: e.when }), h("b", { text: e.title + (e.location ? " \u00b7 " + e.location : "") }))); });
    }).catch(function (e) { clear(evBox).appendChild(h("div", null, h("span", { text: "Couldn't read your calendar: " + e.message }))); });
  }
  api("/api/apple").then(draw).catch(function (e) { clear(wrap).appendChild(h("div", { class: "empty", text: "Couldn't load: " + e.message })); });
  return wrap;
}
function storeSection() {
  var pkg = h("input", { class: "inp", placeholder: "Android package ID, e.g. com.currentflo.novion" });
  var fp = h("input", { class: "inp", placeholder: "SHA-256 fingerprint from assetlinks.json (AA:BB:CC:…)" });
  var save = h("button", { class: "btn small", onclick: function () { api("/api/pwa/android", { package: pkg.value, sha256: fp.value }).then(function () { toast("Saved: the Android app will open without a browser bar"); ready(); }).catch(fail); } }, "Save");
  api("/api/pwa/android").then(function (r) { if (r.package) pkg.value = r.package; if (r.sha256) fp.value = r.sha256; }).catch(function () {});
  var tid = h("input", { class: "inp", placeholder: "Apple Team ID (10 characters)" });
  var bid = h("input", { class: "inp", placeholder: "iOS bundle ID, e.g. com.currentflo.novion" });
  var saveIos = h("button", { class: "btn small", onclick: function () { api("/api/pwa/ios", { team: tid.value, bundle: bid.value }).then(function () { toast("Saved: iPhone links will open in the Novion app"); ready(); }).catch(fail); } }, "Save");
  api("/api/pwa/ios").then(function (r) { if (r.team) tid.value = r.team; if (r.bundle) bid.value = r.bundle; }).catch(function () {});
  var rd = h("div", { class: "kt", style: "padding:8px 14px;font-size:13px" });
  function ready() {
    api("/api/pwa/readiness").then(function (r) {
      clear(rd);
      rd.appendChild(h("b", { text: "Store readiness: " + r.done + " of " + r.total + (r.ready ? " \u00b7 ready to submit" : "") }));
      r.checks.forEach(function (c) { rd.appendChild(h("div", { style: "margin-top:4px;color:" + (c.ok ? "var(--ok,#3ad29f)" : "var(--muted)") , text: (c.ok ? "\u2713 " : "\u25cb ") + c.label })); });
    }).catch(function () {});
  }
  ready();
  return h("details", { class: "pguide" }, h("summary", null, icon("chev", "chev"), "Publish to Google Play and the App Store"),
    rd,
    h("div", { class: "io", text: "Google Play (Android) \u00b7 $25 one-time developer fee" }),
    h("ol", { class: "psteps" },
      h("li", null, "Go to ", h("a", { href: "https://www.pwabuilder.com/report?site=" + encodeURIComponent(location.origin), target: "_blank", rel: "noopener", text: "PWABuilder" }), " (free, made by Microsoft). It reads Novion's app manifest automatically."),
      h("li", null, "Tap ", h("b", { text: "Package for stores" }), " \u2192 ", h("b", { text: "Android" }), " \u2192 Google Play. Use a package ID like ", h("code", { text: "com.currentflo.novion" }), ". Download the zip: it has the .aab app file, your signing key (keep it safe forever) and assetlinks.json."),
      h("li", null, "Paste the package ID and the SHA-256 fingerprint from assetlinks.json below, then Save. This makes the Android app open full-screen with no browser bar."),
      h("li", null, "In the ", h("a", { href: "https://play.google.com/console", target: "_blank", rel: "noopener", text: "Google Play Console" }), ", create the app, upload the .aab, fill in the store listing and submit for review.")),
    h("div", { class: "aform" }, pkg, fp, save),
    h("div", { class: "io", text: "App Store (iPhone) \u00b7 $99/year Apple Developer Program \u00b7 needs a Mac" }),
    h("ol", { class: "psteps" },
      h("li", null, "Join the ", h("a", { href: "https://developer.apple.com/programs/enroll/", target: "_blank", rel: "noopener", text: "Apple Developer Program" }), " (you can enroll as a company with a D-U-N-S number, or as yourself)."),
      h("li", null, "In PWABuilder choose ", h("b", { text: "iOS" }), " and download the Xcode project."),
      h("li", null, "On a Mac with Xcode: open the project, pick your team under Signing, then ", h("b", { text: "Product \u2192 Archive \u2192 Distribute" }), " to App Store Connect, and submit for review."),
      h("li", null, "Heads-up: Apple rejects apps that are only a website in a wrapper (guideline 4.2). Point the reviewer to Phone Link, Apple Calendar, notifications and offline launch, which go beyond a plain website.")),
    h("div", { class: "aform" }, tid, bid, saveIos),
    h("div", { class: "kt", style: "padding:0 14px 12px;font-size:13px;color:var(--muted)", text: "Until then, the home-screen install above already works on both iPhone and Android, with no store or fees." }));
}
function paneUsage() {
  paneHead("Usage", "How much of your free AI allowance Novion has used, and how much Instant answers saved.");
  el.pane.appendChild(planQuotaBox());
  var box = h("div", null, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(box);
  api("/api/usage").then(function (r) {
    clear(box);
    var t = r.today, w = r.week;
    box.appendChild(h("div", { class: "ustats" },
      h("div", { class: "ust" }, h("b", { text: String(t.ai) }), h("small", { text: "AI calls today" })),
      h("div", { class: "ust good" }, h("b", { text: String(t.instant) }), h("small", { text: "Instant answers today (0 AI)" })),
      h("div", { class: "ust" }, h("b", { text: String(w.ai) }), h("small", { text: "AI calls, last 7 days" })),
      h("div", { class: "ust good" }, h("b", { text: String(w.instant) }), h("small", { text: "Instant answers, 7 days" }))));
    if (t.maxed.length) box.appendChild(h("div", { class: "notice" }, icon("refresh"), h("span", { text: "Maxed out today: " + t.maxed.join(", ") + ". Novion switches to your other models automatically." })));
    var max = Math.max.apply(null, r.days.map(function (d) { return d.ai + d.instant; }).concat([1]));
    var chart = h("div", { class: "uchart" });
    r.days.forEach(function (d) {
      var lbl = new Date(d.day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
      chart.appendChild(h("div", { class: "ucol", title: d.day + ": " + d.ai + " AI calls, " + d.instant + " instant" },
        h("div", { class: "ubar" }, h("span", { class: "ui", style: "height:" + (d.instant / max * 100) + "%" }), h("span", { class: "ua", style: "height:" + (d.ai / max * 100) + "%" })),
        h("small", { text: lbl })));
    });
    box.appendChild(h("div", { class: "io", text: "Last 7 days" }));
    box.appendChild(chart);
    box.appendChild(h("div", { class: "ulegend" }, h("span", { class: "lg a" }), "AI calls", h("span", { class: "lg i" }), "Instant answers"));
    box.appendChild(h("div", { class: "io", text: "Free allowance today" }));
    var list = h("div", { class: "list" });
    r.providers.forEach(function (p) {
      var meter = p.pct == null ? h("small", { text: p.own ? "Your own hardware: no limit" : p.paid ? "Paid: no free limit" : "" }) : h("div", { class: "umeter" + (p.out ? " out" : p.pct >= 80 ? " warn" : "") }, h("span", { style: "width:" + (p.out ? 100 : p.pct) + "%" }));
      list.appendChild(h("div", { class: "item" }, h("div", { class: "row" },
        h("div", { class: "t" }, h("b", { text: p.label }), h("small", { text: p.out ? "Maxed out for today" : (p.cap ? p.used.toLocaleString() + " of ~" + p.cap.toLocaleString() + " " + p.unit + " (" + (p.pct || 0) + "%)" : p.today + " calls today") + " · " + p.week + " calls this week" })),
        h("div", { style: "width:120px;flex:none" }, meter))));
    });
    if (!r.providers.length) list.appendChild(h("div", { class: "empty", text: "No AI calls yet." }));
    box.appendChild(list);
    box.appendChild(h("p", { class: "sub", style: "margin-top:12px", text: r.resets + " Limits are estimates; providers may count differently. Add more free keys in Models to spread the load." }));
  }).catch(function (e) { clear(box).appendChild(h("div", { class: "empty", text: "Couldn't load usage: " + e.message })); });
}
function usageStrip() {
  var box = h("div", { class: "ustrip" });
  api("/api/usage").then(function (r) {
    if (S.conv) return;
    var hot = r.providers.filter(function (p) { return p.pct != null && p.connected; })[0];
    var parts = [r.today.ai + " AI call" + (r.today.ai === 1 ? "" : "s") + " today"];
    if (r.today.instant) parts.push(r.today.instant + " answered instantly (free)");
    if (r.today.maxed.length) parts.push(r.today.maxed.length + " model" + (r.today.maxed.length === 1 ? "" : "s") + " maxed");
    else if (hot) parts.push(hot.label.split(" · ")[0] + " " + hot.pct + "% used");
    box.appendChild(h("button", { class: "ustrip-b", onclick: function () { openSettings("usage"); } }, h("span", { class: "dot " + (r.today.maxed.length ? "bad" : hot && hot.pct >= 80 ? "run" : "ok") }), h("span", { text: parts.join(" · ") })));
  }).catch(function () {});
  return box;
}

// ---- Plans: comparison, upgrade prompts, locked features, first-run key setup
function loadPlan() { return api("/api/plan").then(function (p) { S.plan = p; return p; }).catch(function () { return null; }); }
function locked(feature) { return !!(S.plan && S.plan.limits && S.plan.limits[feature] === false); }
function fmtLim(v) { return v == null ? "Unlimited" : v === true ? "✓" : v === false ? "—" : Number(v).toLocaleString(); }
function showPlans(reason) {
  var p = S.plan;
  if (!p) { loadPlan().then(function (x) { if (x) showPlans(reason); }); return; }
  var plans = p.plans.filter(function (x) { return x.key !== "owner"; });
  var rows = [["Tokens per 5 hours", "tok5"], ["Tokens per week", "tokw"], ["Automations", "automations"], ["Custom tools", "tools"], ["Pipelines (connected apps)", "pipelines"], ["Phone Link & Apple Calendar", "phone"], ["Quort big projects", "quort"], ["Herkim scraping", "herkim"], ["Deep research", "research"], ["Background tasks", "background"], ["Wallet purchases", "wallet"]];
  var table = h("table", { class: "ptable" },
    h("thead", null, h("tr", null, h("th", null), plans.map(function (x) { return h("th", { class: x.key === p.plan ? "cur" : "" }, h("b", { text: x.name }), h("small", { text: x.price ? "$" + x.price + "/mo" + (p.payments_open ? "" : " · soon") : "Free" })); }))),
    h("tbody", null, rows.map(function (r) { return h("tr", null, h("td", { text: r[0] }), plans.map(function (x) { return h("td", { class: (x.key === p.plan ? "cur " : "") + (x[r[1]] === false ? "no" : ""), text: fmtLim(x[r[1]]) }); })); })),
    h("tfoot", null, h("tr", null, h("td"), plans.map(function (x) {
      if (x.key === p.plan) return h("td", { class: "cur" }, h("span", { class: "ptag", text: "Current" }));
      if (x.key === "free" || p.plan === "owner") return h("td");
      if (p.plan === "free" && !p.payments_open) return h("td", null, h("small", { text: "Coming soon" }));
      var b = h("button", { class: "btn small", text: "Choose" });
      b.onclick = function () { b.disabled = true; api(p.plan === "free" ? "/api/billing/checkout" : "/api/billing/change", { plan: x.key }).then(function (r) { if (r && r.url) location.href = r.url; else { toast("Plan updated"); loadPlan(); document.querySelector(".overlay") && document.querySelector(".overlay").remove(); } }).catch(function (e) { b.disabled = false; fail(e); }); };
      return h("td", null, b);
    }))));
  var body = h("div", { class: "plans" },
    reason ? h("div", { class: "notice" }, icon("spark"), h("span", { text: reason })) : null,
    h("div", { class: "pscroll" }, table),
    h("p", { class: "sub", text: p.plan === "owner" ? "You're the owner, so nothing is limited for you. To accept payments, paste your Stripe secret key in Settings → Account; until then customers see “Billing isn't set up yet” when they choose a plan." : "Tokens are the text Novion's AI models read and write. Models you run on your own key (Settings → Models) and instant answers don't count. Token limits start when paid plans open." }));
  modalSimple(p.plan === "owner" ? "Novion plans (owner view)" : "Novion plans", body, "Close", function (close) { close(); });
}
function paywallCard(pw) {
  var need = pw && pw.need;
  return h("div", { class: "card paywall" }, h("div", { class: "ic" }, icon("spark")),
    h("div", { class: "t" }, h("b", { text: need ? "Upgrade for more" : "Usage limit reached" }), h("small", { text: pw && pw.reason === "msgs" ? "Your messages reset at midnight." : (pw && pw.text) || "" })),
    h("button", { class: "btn small", onclick: function () { showPlans(); } }, "See plans"));
}
function tokenMeters(box, p) {
  function when(t) { return t ? " · resets " + new Date(t).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : ""; }
  function bar(label, used, lim, resets) {
    var capped = p.tokens_on && lim != null, pct = capped ? Math.min(100, Math.round(used / lim * 100)) : 0;
    box.appendChild(h("div", { style: "margin-bottom:12px" }, h("div", { class: "t" }, h("b", { text: label }), h("small", { style: "display:block;margin-top:2px;color:var(--muted)", text: used.toLocaleString() + (capped ? " of " + lim.toLocaleString() : "") + " tokens" + when(resets) })),
      capped ? h("div", { class: "umeter" + (pct >= 100 ? " out" : pct >= 80 ? " warn" : ""), style: "margin-top:8px" }, h("span", { style: "width:" + pct + "%" })) : null));
  }
  if (p.tokens_on) box.appendChild(h("div", { class: "row", style: "margin-bottom:12px" }, h("div", { class: "t" }, h("b", { text: p.name + " plan" })), h("button", { class: "btn ghost small", onclick: function () { showPlans(); } }, p.plan === "owner" || p.plan === "premium" ? "Plans" : "Upgrade")));
  bar("This 5-hour window", p.tokens.five, p.limits.tok5, p.tokens.five_resets);
  bar("This week", p.tokens.week, p.limits.tokw, p.tokens.week_resets);
}
function planQuotaBox() {
  var box = h("div", { class: "item pquota" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  loadPlan().then(function (p) {
    clear(box); if (!p) return;
    if (p.tokens) tokenMeters(box, p);
    if (p.tokens_on) return;
    var lim = p.limits.msgs, pct = lim ? Math.min(100, Math.round(p.used_today / lim * 100)) : 0;
    box.appendChild(h("div", { class: "row" },
      h("div", { class: "t" }, h("b", { text: p.name + " plan" }), h("small", { text: lim == null ? p.used_today + " messages today · no limit" : p.used_today + " of " + lim + " messages used today · resets at midnight" })),
      h("button", { class: "btn ghost small", onclick: function () { showPlans(); } }, p.plan === "owner" || p.plan === "premium" ? "Plans" : "Upgrade")));
    if (lim != null) box.appendChild(h("div", { class: "umeter" + (pct >= 100 ? " out" : pct >= 80 ? " warn" : ""), style: "margin-top:10px" }, h("span", { style: "width:" + pct + "%" })));
  });
  return box;
}
function setupCard() {
  var box = h("div");
  loadPlan().then(function (p) {
    if (!p || p.has_keys || p.plan === "owner" || S.conv) return;
    try { if (localStorage.getItem("novion_setup_hide") === "1") return; } catch (e) {}
    box.appendChild(h("div", { class: "card setupcard" }, h("div", { class: "ic" }, icon("key")),
      h("div", { class: "t" }, h("b", { text: "Connect your AI (2 minutes, free)" }), h("small", { text: "Novion runs on AI models you connect. Add a free key from Groq or NVIDIA for fast answers and much higher daily limits. It's free and needs no card." })),
      h("div", { class: "btnrow", style: "margin:0" },
        h("button", { class: "btn small", onclick: function () { openSettings("models"); } }, "Add a free key"),
        h("button", { class: "btn ghost small", onclick: function () { try { localStorage.setItem("novion_setup_hide", "1"); } catch (e) {} box.remove(); } }, "Later"))));
  });
  return box;
}

// ---- Studio (client): inline charts, clickable choices, file downloads, Skills pane
var CHART_COLORS = ["#e5e5e5", "#a0a0a0", "#34d399", "#f0b35a", "#f472b6", "#a78bfa"];
function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
function fmtNum(v) { var a = Math.abs(v), t = function (x, d) { return x.toFixed(d).replace(/\.0+$/, ""); }; return a >= 1e6 ? t(v / 1e6, a >= 1e7 ? 0 : 1) + "M" : a >= 1e4 ? t(v / 1e3, 0) + "k" : a >= 1000 ? t(v / 1e3, 1) + "k" : String(Math.round(v * 100) / 100); }
function chartHtml(src) {
  var s; try { s = JSON.parse(src); } catch (e) { return "<div class=\"vchart vbad\">Chart data couldn't be read.</div>"; }
  s = normChart(s);
  var type = String(s.type || "bar").toLowerCase(), labels = (s.labels || []).map(String), series = (s.series || []).filter(function (x) { return x && Array.isArray(x.values); }).slice(0, 6);
  if (!series.length && Array.isArray(s.values)) series = [{ name: s.name || "", values: s.values }];
  if (!series.length) return "<div class=\"vchart vbad\">Chart has no data.</div>";
  var W = 640, H = 300, pre = s.prefix || "", suf = s.suffix || "";
  var title = s.title ? "<div class=\"vct\">" + esc(String(s.title)) + "</div>" : "";
  var legend = series.length > 1 || type === "pie" ? "<div class=\"vleg\">" + (type === "pie" ? labels : series.map(function (x) { return x.name || ""; })).map(function (n, i) { return "<span><i style=\"background:" + CHART_COLORS[i % 6] + "\"></i>" + esc(n) + "</span>"; }).join("") + "</div>" : "";
  var svg = "";
  if (type === "pie" || type === "donut") {
    var vals = series[0].values.map(Number), tot = vals.reduce(function (a, b) { return a + (b > 0 ? b : 0); }, 0) || 1, a0 = -Math.PI / 2, cx = 150, cy = 150, R = 120, r = 70;
    vals.forEach(function (v, i) {
      if (!(v > 0)) return;
      var a1 = a0 + v / tot * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
      var p = function (rad, ang) { return (cx + rad * Math.cos(ang)).toFixed(1) + " " + (cy + rad * Math.sin(ang)).toFixed(1); };
      if (v / tot > 0.9999) svg += "<circle cx=\"" + cx + "\" cy=\"" + cy + "\" r=\"" + ((R + r) / 2) + "\" fill=\"none\" stroke=\"" + CHART_COLORS[i % 6] + "\" stroke-width=\"" + (R - r) + "\"/>";
      else svg += "<path d=\"M " + p(R, a0) + " A " + R + " " + R + " 0 " + large + " 1 " + p(R, a1) + " L " + p(r, a1) + " A " + r + " " + r + " 0 " + large + " 0 " + p(r, a0) + " Z\" fill=\"" + CHART_COLORS[i % 6] + "\"><title>" + esc((labels[i] || "") + ": " + pre + v + suf + " (" + Math.round(v / tot * 100) + "%)") + "</title></path>";
      if (v / tot > 0.06) { var m = (a0 + a1) / 2; svg += "<text x=\"" + (cx + (R + r) / 2 * Math.cos(m)).toFixed(1) + "\" y=\"" + (cy + (R + r) / 2 * Math.sin(m) + 4).toFixed(1) + "\" text-anchor=\"middle\" class=\"vpl\">" + Math.round(v / tot * 100) + "%</text>"; }
      a0 = a1;
    });
    svg += "<text x=\"" + cx + "\" y=\"" + (cy + 6) + "\" text-anchor=\"middle\" class=\"vtot\">" + esc(pre + fmtNum(tot) + suf) + "</text>";
    return "<div class=\"vchart\">" + title + "<div class=\"vpie\"><svg viewBox=\"0 0 300 300\" role=\"img\">" + svg + "</svg>" + legend + "</div></div>";
  }
  var all = []; series.forEach(function (x) { x.values.forEach(function (v) { all.push(Number(v) || 0); }); });
  var mn0 = Math.min(0, Math.min.apply(null, all)), stp = niceMax((Math.max.apply(null, all.concat([0])) - mn0) / 4 || 1), mn = mn0 < 0 ? -Math.ceil(-mn0 / stp) * stp : 0, mx = mn + stp * 4 < Math.max.apply(null, all.concat([0])) ? mn + stp * 5 : mn + stp * 4, L = 56, Rm = 14, T = 14, B = 46, pw = W - L - Rm, ph = H - T - B, n = Math.max(labels.length, series[0].values.length);
  var y = function (v) { return T + ph - (v - mn) / (mx - mn || 1) * ph; };
  for (var gn = Math.round((mx - mn) / stp), g = 0; g <= gn; g++) { var gv = mn + stp * g, gy = y(gv).toFixed(1); svg += "<line x1=\"" + L + "\" x2=\"" + (W - Rm) + "\" y1=\"" + gy + "\" y2=\"" + gy + "\" class=\"vgrid\"/><text x=\"" + (L - 8) + "\" y=\"" + (Number(gy) + 4) + "\" text-anchor=\"end\" class=\"vax\">" + esc((gv < 0 ? "-" : "") + pre + fmtNum(Math.abs(gv)) + suf) + "</text>"; }
  var step = pw / n, every = Math.ceil(n / 12);
  for (var k = 0; k < n; k++) if (k % every === 0) svg += "<text x=\"" + (L + step * k + step / 2).toFixed(1) + "\" y=\"" + (H - B + 18) + "\" text-anchor=\"middle\" class=\"vax\">" + esc(String(labels[k] == null ? k + 1 : labels[k]).slice(0, 12)) + "</text>";
  if (type === "line" || type === "area") {
    series.forEach(function (x, si) {
      var pts = x.values.map(function (v, k) { return (L + step * k + step / 2).toFixed(1) + "," + y(Number(v) || 0).toFixed(1); });
      if (type === "area") svg += "<polygon points=\"" + (L + step / 2) + "," + y(Math.max(mn, 0)) + " " + pts.join(" ") + " " + (L + step * (x.values.length - 1) + step / 2) + "," + y(Math.max(mn, 0)) + "\" fill=\"" + CHART_COLORS[si % 6] + "\" opacity=\"0.15\"/>";
      svg += "<polyline points=\"" + pts.join(" ") + "\" fill=\"none\" stroke=\"" + CHART_COLORS[si % 6] + "\" stroke-width=\"2.5\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/>";
      if (x.values.length <= 40) x.values.forEach(function (v, k) { svg += "<circle cx=\"" + (L + step * k + step / 2).toFixed(1) + "\" cy=\"" + y(Number(v) || 0).toFixed(1) + "\" r=\"3.2\" fill=\"" + CHART_COLORS[si % 6] + "\"><title>" + esc((labels[k] || "") + " " + (x.name || "") + ": " + pre + v + suf) + "</title></circle>"; });
    });
  } else {
    var bw = Math.max(3, step * 0.72 / series.length);
    series.forEach(function (x, si) {
      x.values.forEach(function (v, k) {
        v = Number(v) || 0;
        var bx = L + step * k + (step - bw * series.length) / 2 + bw * si, y0 = y(Math.max(0, mn)), y1 = y(v);
        svg += "<rect x=\"" + bx.toFixed(1) + "\" y=\"" + Math.min(y0, y1).toFixed(1) + "\" width=\"" + (bw - 2).toFixed(1) + "\" height=\"" + Math.max(1, Math.abs(y1 - y0)).toFixed(1) + "\" rx=\"3\" fill=\"" + CHART_COLORS[si % 6] + "\"><title>" + esc((labels[k] || "") + " " + (x.name || "") + ": " + pre + v + suf) + "</title></rect>";
      });
    });
  }
  return "<div class=\"vchart\">" + title + "<svg viewBox=\"0 0 " + W + " " + H + "\" role=\"img\">" + svg + "</svg>" + legend + "</div>";
}
function normChart(s) {
  if (!s || typeof s !== "object") return {};
  if (s.data && Array.isArray(s.data.values) && s.encoding) {
    var en = s.encoding, xf = en.x && en.x.field, yf = en.y && en.y.field, th = en.theta && en.theta.field, cf = en.color && en.color.field;
    var mk = String(typeof s.mark === "string" ? s.mark : (s.mark && s.mark.type) || "bar");
    var vals = s.data.values;
    if (mk === "arc" && th) return { type: "pie", title: s.title || s.description, labels: vals.map(function (v) { return v[cf] || ""; }), series: [{ values: vals.map(function (v) { return Number(v[th]) || 0; }) }] };
    return { type: /line|area/.test(mk) ? (mk === "area" ? "area" : "line") : "bar", title: typeof s.title === "string" ? s.title : (s.title && s.title.text) || s.description, labels: vals.map(function (v) { return v[xf]; }), series: [{ name: (en.y && en.y.title) || yf || "", values: vals.map(function (v) { return Number(v[yf]) || 0; }) }], prefix: /usd|\$|sales|revenue|profit|price/i.test(String((en.y && en.y.title) || yf || "")) ? "$" : "" };
  }
  if (Array.isArray(s.data) && s.data.length && typeof s.data[0] === "object" && !s.series) {
    var keys = Object.keys(s.data[0]), lk = keys.find(function (k) { return typeof s.data[0][k] === "string"; }) || keys[0], vk = keys.filter(function (k) { return k !== lk && typeof s.data[0][k] === "number"; });
    return { type: s.type, title: s.title, prefix: s.prefix, suffix: s.suffix, labels: s.data.map(function (d) { return d[lk]; }), series: vk.slice(0, 6).map(function (k) { return { name: k, values: s.data.map(function (d) { return d[k]; }) }; }) };
  }
  if (!s.series && Array.isArray(s.values)) s.series = [{ name: s.name || "", values: s.values }];
  if (!s.series && Array.isArray(s.datasets)) s.series = s.datasets.map(function (d) { return { name: d.label || d.name || "", values: d.data || d.values || [] }; });
  return s;
}
function choicesHtml(src) {
  var s; try { s = JSON.parse(src); } catch (e) { return ""; }
  var opts = (s.options || []).slice(0, 6).map(function (o) { return typeof o === "string" ? { label: o, value: o } : { label: String(o.label || o.value || ""), value: String(o.value || o.label || ""), sub: o.description ? String(o.description) : "" }; });
  return "<div class=\"vchoices\">" + (s.question ? "<div class=\"vq\">" + esc(String(s.question)) + "</div>" : "") + opts.map(function (o) { return "<button data-choice=\"" + esc(o.value) + "\"><b>" + esc(o.label) + "</b>" + (o.sub ? "<small>" + esc(o.sub) + "</small>" : "") + "</button>"; }).join("") + "</div>";
}
function fileCard(f) {
  var ext = String(f.name).split(".").pop().toUpperCase().slice(0, 4);
  var canView = /^(image\/|application\/pdf)/.test(f.mime || "");
  return h("div", { class: "filecard" }, h("div", { class: "fx", text: ext }),
    h("div", { class: "t" }, h("b", { text: f.name }), h("small", { text: (f.size ? Math.max(1, Math.round(f.size / 1024)) + " KB" : "") + (f.mime ? " · " + ext : "") })),
    canView ? h("a", { class: "btn ghost small", href: f.url + "?view=1", target: "_blank", rel: "noopener", text: "Open" }) : null,
    h("a", { class: "btn small", href: f.url, download: f.name }, icon("down"), "Download"));
}
function studioClicks() {
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-choice]");
    if (!b || S.streaming) return;
    var box = b.closest(".vchoices"); if (box) { box.classList.add("picked"); b.classList.add("on"); }
    send(b.getAttribute("data-choice"), [], {});
  });
}
function paneSkills() {
  paneHead("Skills", "Saved playbooks Novion follows for recurring work, like Claude's skills. Novion loads the right one automatically; you can add your own or tell Novion “save this as a skill”.");
  var box = h("div", null, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(box);
  function editor(sk) {
    var name = h("input", { class: "inp", placeholder: "short-name, e.g. insurance-follow-up", value: sk ? sk.name : "" });
    var desc = h("input", { class: "inp", placeholder: "When to use it (one line)", value: sk ? sk.description : "" });
    var bodyEl = h("textarea", { class: "ta", style: "min-height:180px", placeholder: "1. First do this\n2. Then this\n3. Reply with...", value: sk ? sk.body : "" });
    modalSimple(sk ? "Edit skill" : "New skill", h("div", null, field("Name", name), field("Description", desc), field("Instructions", bodyEl)), "Save", function (close) {
      api("/api/skills/save", { name: name.value, description: desc.value, instructions: bodyEl.value }).then(function () { close(); toast("Skill saved"); paneSkills(); }).catch(fail);
    });
  }
  api("/api/skills").then(function (r) {
    clear(box);
    box.appendChild(h("div", { class: "btnrow", style: "margin-bottom:12px" }, h("button", { class: "btn small", onclick: function () { editor(null); } }, icon("plus"), "New skill")));
    var list = h("div", { class: "list" });
    r.mine.forEach(function (s) {
      list.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("book"), h("div", { class: "t" }, h("b", { text: s.name }), h("small", { text: s.description + (s.uses ? " · used " + s.uses + "×" : "") })),
        h("button", { class: "btn ghost small", onclick: function () { editor(s); } }, "Edit"),
        h("button", { class: "btn ghost small", onclick: function () { if (confirm("Delete the " + s.name + " skill?")) api("/api/skills/delete", { id: s.id }).then(paneSkills).catch(fail); } }, "Delete"))));
    });
    r.builtin.forEach(function (s) {
      list.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("spark"), h("div", { class: "t" }, h("b", { text: s.name + "  · built in" }), h("small", { text: s.description })),
        h("button", { class: "btn ghost small", onclick: function () { editor({ name: s.name, description: s.description, body: s.body }); } }, "Customize"))));
    });
    box.appendChild(list);
  }).catch(function (e) { clear(box).appendChild(h("div", { class: "empty", text: "Couldn't load skills: " + e.message })); });
}

function renderUi(v, ui) {
  if (ui.images && ui.images.length) v.extras.appendChild(h("div", { class: "genimgs" }, ui.images.map(function (u) { return h("img", { src: u, alt: "Chart", onclick: function () { window.open(u, "_blank"); } }); })));
  if (ui.files && ui.files.length) ui.files.forEach(function (f) { v.extras.appendChild(fileCard(f)); });
  if (ui.image) v.extras.appendChild(h("img", { class: "genimg", src: ui.image, alt: "Generated image", onclick: function () { window.open(ui.image, "_blank"); } }));
  if (ui.artifact) v.extras.appendChild(artCard(ui.artifact));
  if (ui.tool) v.extras.appendChild(toolDraftCard(ui.tool));
  if (ui.connect) v.extras.appendChild(connectCard(ui.connect));
  if (ui.approval) v.extras.appendChild(approvalCard(ui.approval));
  if (ui.purchase) v.extras.appendChild(purchaseCard(ui.purchase));
  if (ui.trade) v.extras.appendChild(tradeCard(ui.trade));
  if (ui.reauth) v.extras.appendChild(h("div", { class: "toolcard" }, h("h4", null, icon("plug"), ui.reauth.name + " needs you to sign in again"), h("p", { text: "Its sign-in expired or was revoked. Reconnect, then ask again." }),
    h("button", { class: "btn small", text: "Sign in to " + ui.reauth.name, onclick: function () { api("/api/connectors/auth", { id: ui.reauth.id }).then(function (r) { goAuth(r.authUrl); }).catch(fail); } })));
  if (ui.sources && ui.sources.length) {
    if (!v.sources) { v.sources = h("div", { class: "sources" }); v.root.insertBefore(v.sources, v.extras.nextSibling); }
    ui.sources.slice(0, 6).forEach(function (s) { if (s.url) v.sources.appendChild(h("a", { href: s.url, target: "_blank", rel: "noopener", title: s.title || s.url, text: (s.title || s.url).slice(0, 50) })); });
  }
}
function artCard(a) {
  var ic = a.type === "html" ? "globe" : a.type === "code" || a.type === "react" ? "code" : a.type === "svg" || a.type === "mermaid" ? "image" : "file";
  return h("div", { class: "card", onclick: function () { openArtifact(a.id); } }, h("div", { class: "ic" }, icon(ic)), h("div", { class: "t" }, h("b", { text: a.title }), h("small", { text: ({ html: "Web page", code: "Code", markdown: "Document", svg: "Image", mermaid: "Diagram" })[a.type] || a.type })), h("span", { class: "badge", text: "Open" }));
}
// A write action waiting for the user's OK. Approve runs it; Decline drops it.
function purchaseCard(p) {
  var status = h("span", { class: "badge warn", text: "Needs your OK" });
  var after = h("div", { style: "margin-top:10px" });
  var go = function (approve) {
    btns.forEach(function (b) { b.disabled = true; });
    api("/api/purchases/resolve", { id: p.id, approve: approve }).then(function (r) {
      var l = { approved: ["Approved", "ok"], declined: ["Declined", "bad"], expired: ["Expired", "bad"] }[r.status] || ["Pending", "warn"];
      status.textContent = l[0]; status.className = "badge " + l[1];
      btnRow.style.display = "none";
      if (r.status === "approved") showCheckout();
    }).catch(function (e) { fail(e); btns.forEach(function (b) { b.disabled = false; }); });
  };
  function showCheckout() {
    clear(after);
    var cardBox = h("div", { class: "out", style: "display:none;margin-top:8px;font-family:var(--mono);white-space:pre" });
    after.appendChild(h("div", { class: "btnrow" },
      p.url ? h("a", { class: "btn small", href: p.url, target: "_blank", rel: "noopener", text: "Open checkout" }) : null,
      h("button", { class: "btn ghost small", text: "Show card to copy", onclick: function () {
        api("/api/wallet/reveal", { purchase_id: p.id }).then(function (c) {
          cardBox.textContent = c.number.replace(/(\d{4})(?=\d)/g, "$1 ") + "\nExp " + c.exp + "   CVC " + c.cvc + (c.zip ? "   ZIP " + c.zip : "") + (c.holder ? "\n" + c.holder : "");
          cardBox.style.display = "block";
          setTimeout(function () { cardBox.textContent = ""; cardBox.style.display = "none"; }, 60000);
        }).catch(fail);
      } })));
    after.appendChild(cardBox);
    after.appendChild(h("small", { style: "color:var(--dim)", text: "Finish checkout on the store's page. Card details hide again after 60 seconds." }));
  }
  var btns = [h("button", { class: "btn small", text: "Approve $" + Number(p.amount).toFixed(2), onclick: function () { go(true); } }), h("button", { class: "btn ghost small", text: "Decline", onclick: function () { go(false); } })];
  var btnRow = h("div", { class: "btnrow", style: "margin-top:10px" }, btns);
  if (p.status === "approved") { status.textContent = "Approved"; status.className = "badge ok"; btnRow.style.display = "none"; setTimeout(showCheckout, 0); }
  return h("div", { class: "toolcard" }, h("h4", null, icon("key"), "Purchase: " + p.item, status),
    h("div", { style: "font-size:14px" }, h("b", { text: "$" + Number(p.amount).toFixed(2) }), p.merchant ? " at " + p.merchant : "", " · ", p.card || ""),
    p.reason ? h("div", { style: "color:var(--muted);font-size:13px;margin-top:4px", text: p.reason }) : null,
    p.url ? h("a", { href: p.url, target: "_blank", rel: "noopener", style: "font-size:12.5px;word-break:break-all", text: p.url }) : null,
    btnRow, after);
}
function tradeCard(t) {
  var status = h("span", { class: "badge warn", text: "Needs your OK" });
  var out = h("div", { class: "out", style: "display:none;margin-top:10px" });
  var what = (t.side === "buy" ? "Buy " : "Sell ") + (t.notional ? "$" + Number(t.notional).toFixed(2) + " of " : t.qty + " shares of ") + t.symbol;
  var go = function (approve) {
    btns.forEach(function (b) { b.disabled = true; });
    api("/api/trades/resolve", { id: t.id, approve: approve }).then(function (r) {
      var l = { placed: ["Order placed", "ok"], failed: ["Failed", "bad"], declined: ["Declined", "bad"], expired: ["Expired", "bad"] }[r.status] || ["Pending", "warn"];
      status.textContent = l[0]; status.className = "badge " + l[1]; row.style.display = "none";
      if (r.result) { out.style.display = "block"; out.textContent = r.result; }
    }).catch(function (e) { fail(e); btns.forEach(function (b) { b.disabled = false; }); });
  };
  var btns = [h("button", { class: "btn small" + (t.mode === "live" ? " danger" : ""), text: "Approve: " + what, onclick: function () { if (t.mode === "live" && !confirm("Place this REAL-money order? " + what)) return; go(true); } }), h("button", { class: "btn ghost small", text: "Decline", onclick: function () { go(false); } })];
  var row = h("div", { class: "btnrow", style: "margin-top:10px" }, btns);
  if (t.status && t.status !== "pending") { status.textContent = t.status; row.style.display = "none"; }
  return h("div", { class: "toolcard" }, h("h4", null, icon("spark"), what, h("span", { class: "badge " + (t.mode === "live" ? "bad" : "ok"), text: t.mode === "live" ? "LIVE money" : "Practice" }), status),
    t.reason ? h("div", { style: "color:var(--muted);font-size:13px", text: t.reason }) : null, row, out);
}
function investSection() {
  var sec = h("div", { style: "margin-top:28px" }, h("h3", { text: "Investing (Alpaca)", style: "margin:0 0 6px" }), h("div", { class: "empty", text: "Loading…" }));
  el.pane.appendChild(sec);
  api("/api/invest").then(function (r) {
    sec.removeChild(sec.lastChild);
    if (!r.connected) {
      sec.appendChild(h("p", { style: "color:var(--muted);margin:0 0 8px", html: md("Novion can research, show your portfolio and **propose** trades; each order is placed only after you tap Approve. Start with the free **practice (paper)** account: sign up at [alpaca.markets](https://alpaca.markets), open the Paper dashboard, generate API keys and paste them here.") }));
      var key = h("input", { class: "inp", placeholder: "API Key ID" }), secret = h("input", { class: "inp", type: "password", placeholder: "Secret Key" });
      var mode = h("select", { class: "inp" }, h("option", { value: "paper", text: "Practice (paper money)" }), h("option", { value: "live", text: "Live (real money)" }));
      sec.appendChild(h("div", { class: "split" }, field("API Key ID", key), field("Secret Key", secret)));
      sec.appendChild(field("Account", mode));
      sec.appendChild(h("button", { class: "btn", text: "Connect Alpaca", onclick: function () { if (mode.value === "live" && !confirm("Connect your LIVE account? Approved trades will use real money.")) return; api("/api/invest/keys", { key: key.value, secret: secret.value, mode: mode.value }).then(function () { toast("Alpaca connected"); paneWallet(); }).catch(fail); } }));
      return;
    }
    var p = r.portfolio;
    sec.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("spark"), h("div", { class: "t" }, h("b", { text: (r.mode === "live" ? "Live account" : "Practice account") + (p ? " · $" + p.equity.toLocaleString() : "") }), h("small", { text: p ? "Cash $" + p.cash.toLocaleString() + " · Buying power $" + p.buying_power.toLocaleString() + " · Today " + (p.day_change >= 0 ? "+" : "") + "$" + p.day_change : (r.error || "") })),
      ib("trash", "Disconnect", function () { if (confirm("Disconnect Alpaca from Novion?")) api("/api/invest/remove", {}).then(paneWallet).catch(fail); }))));
    if (p && p.positions.length) { var pl = h("div", { class: "list", style: "margin-top:8px" }); p.positions.forEach(function (x) { pl.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: x.symbol + " · $" + x.value.toLocaleString() }), h("small", { text: x.qty + " @ $" + x.avg_cost + " → $" + x.price + " · " + (x.gain >= 0 ? "+" : "") + "$" + x.gain + " (" + x.gain_pct + "%)" }))))); }); sec.appendChild(pl); }
    var per = h("input", { class: "inp", type: "number", min: "1", value: r.per_trade });
    sec.appendChild(h("div", { class: "split", style: "margin-top:10px" }, field("Max per trade ($)", per), h("div", { style: "display:flex;align-items:flex-end" }, h("button", { class: "btn ghost", text: "Save", onclick: function () { api("/api/invest/settings", { per_trade: per.value }).then(function () { toast("Saved"); }).catch(fail); } }))));
    if (r.trades.length) { var tl = h("div", { class: "list", style: "margin-top:12px" }); r.trades.forEach(function (t) { tl.appendChild(h("div", { class: "item" }, h("div", { class: "t" }, h("b", { text: t.side + " " + (t.notional ? "$" + t.notional : t.qty + " sh") + " " + t.symbol }), h("small", { text: (t.mode === "live" ? "LIVE" : "practice") + " · " + t.status + " · " + ago(t.created) + (t.result ? " · " + t.result : "") })))); }); sec.appendChild(tl); }
  }).catch(fail);
}
function paneWallet() {
  paneHead("Wallet", "Purchases and investing that Novion proposes and you approve. A card Novion can use for purchases you approve. It's encrypted on the server and the AI never sees it. Every purchase waits for your Approve tap, then you finish checkout.");
  el.pane.appendChild(h("div", { class: "notice" }, icon("key"), h("span", { text: "Safest: use a virtual card with its own spending cap (for example Privacy.com, or your bank's virtual card), not your main debit card." })));
  var box = h("div", { class: "list", style: "margin-top:14px" }, h("div", { class: "empty", text: "Loading…" }));
  el.pane.appendChild(box);
  api("/api/wallet").then(function (r) {
    clear(box);
    if (r.card) {
      box.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("key"), h("div", { class: "t" }, h("b", { text: r.card.brand + " •••• " + r.card.last4 }), h("small", { text: "Expires " + r.card.exp + (r.card.holder ? " · " + r.card.holder : "") })),
        ib("trash", "Remove card", function () { if (confirm("Remove this card from Novion?")) api("/api/wallet/remove", {}).then(paneWallet).catch(fail); }))));
    } else {
      var num = h("input", { class: "inp", inputmode: "numeric", autocomplete: "cc-number", placeholder: "Card number" });
      var exp = h("input", { class: "inp", autocomplete: "cc-exp", placeholder: "MM/YY" });
      var cvc = h("input", { class: "inp", type: "password", inputmode: "numeric", autocomplete: "cc-csc", placeholder: "CVC" });
      var holder = h("input", { class: "inp", autocomplete: "cc-name", placeholder: "Name on card" });
      var zip = h("input", { class: "inp", autocomplete: "postal-code", placeholder: "Billing ZIP" });
      box.appendChild(h("div", null, field("Card number", num), h("div", { class: "split" }, field("Expiry", exp), field("Security code", cvc)), h("div", { class: "split" }, field("Name on card", holder), field("Billing ZIP", zip)),
        h("button", { class: "btn", text: "Save card", onclick: function () { api("/api/wallet/card", { number: num.value, exp: exp.value, cvc: cvc.value, holder: holder.value, zip: zip.value }).then(function (x) { toast("Saved " + x.brand + " •••• " + x.last4); paneWallet(); }).catch(fail); } })));
    }
    var per = h("input", { class: "inp", type: "number", min: "1", value: r.per_limit });
    var mon = h("input", { class: "inp", type: "number", min: "1", value: r.month_limit });
    el.pane.appendChild(h("h3", { text: "Limits", style: "margin:22px 0 6px" }));
    el.pane.appendChild(h("p", { style: "color:var(--muted);margin:0 0 8px", text: "Spent this month (approved): $" + Number(r.spent_month).toFixed(2) + ". Novion can't even ask for more than these." }));
    el.pane.appendChild(h("div", { class: "split" }, field("Max per purchase ($)", per), field("Max per month ($)", mon)));
    el.pane.appendChild(h("button", { class: "btn ghost", text: "Save limits", onclick: function () { api("/api/wallet/limits", { per_limit: per.value, month_limit: mon.value }).then(function () { toast("Limits saved"); paneWallet(); }).catch(fail); } }));
    el.pane.appendChild(h("h3", { text: "Purchase history", style: "margin:22px 0 6px" }));
    var hist = h("div", { class: "list" });
    if (!r.purchases.length) hist.appendChild(h("div", { class: "empty", text: "No purchase requests yet. Ask Novion to find and buy something." }));
    r.purchases.forEach(function (p) { hist.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: p.item + " — $" + Number(p.amount).toFixed(2) }), h("small", { text: (p.merchant || "") + " · " + p.status + " · " + ago(p.created) })), p.url ? h("a", { class: "btn ghost small", href: p.url, target: "_blank", rel: "noopener", text: "Open" }) : null))); });
    el.pane.appendChild(hist);
    investSection();
  }).catch(fail);
}
function approvalCard(a) {
  var status = h("span", { class: "badge warn", text: "Waiting for your OK" });
  var out = h("div", { class: "out", style: "display:none;margin-top:10px" });
  var go = function (approve) {
    btns.forEach(function (b) { b.disabled = true; });
    api("/api/approvals/resolve", { id: a.id, approve: approve }).then(function (r) {
      var labels = { done: ["Done", "ok"], failed: ["Failed", "bad"], denied: ["Declined", "bad"] };
      var l = labels[r.status] || ["Pending", "warn"];
      status.textContent = l[0]; status.className = "badge " + l[1];
      if (r.result) { out.style.display = "block"; out.textContent = r.result; }
    }).catch(function (e) { fail(e); btns.forEach(function (b) { b.disabled = false; }); });
  };
  var btns = [h("button", { class: "btn small", text: "Approve", onclick: function () { go(true); } }), h("button", { class: "btn ghost small", text: "Decline", onclick: function () { go(false); } })];
  return h("div", { class: "toolcard" }, h("h4", null, icon("tool"), a.label, status),
    h("p", { text: "Novion wants to make this change in the app. Review it, then approve or decline." }),
    h("div", { class: "out", text: JSON.stringify(a.args || {}, null, 2) }), h("div", { class: "btnrow", style: "margin-top:10px" }, btns), out);
}
function afterConnect(name) {
  afterConnect.done = afterConnect.done || {};
  if (afterConnect.done[name]) return;
  afterConnect.done[name] = 1;
  refreshBrief();
  toast(name + " connected");
  if (S.conv && S.view === "chat" && !S.streaming) setTimeout(function () { if (!S.streaming) send("I connected " + name + ". Continue.", [], {}); }, 900);
}
function connectCard(c) {
  var status = h("span", { class: "badge", text: "Not connected" });
  var btn = h("button", { class: "btn small" }, icon("plug"), "Connect " + c.name);
  btn.onclick = function () {
    if (c.auth === "bearer" || !c.url) { connectPreset({ key: c.key, name: c.name, url: c.url, auth: c.auth, urlHint: c.urlHint, tokenHint: c.tokenHint }); return; }
    btn.disabled = true;
    var p = c.existing ? api("/api/connectors/auth", { id: c.existing }) : api("/api/connectors/add", { preset: c.key });
    p.then(function (r) {
      if (r.authUrl) { goAuth(r.authUrl); status.textContent = "Finish signing in…"; }
      else if (r.error) { toast(r.error, true); btn.disabled = false; }
      else { status.textContent = "Connected"; status.className = "badge ok"; afterConnect(c.name); }
    }).catch(function (e) { btn.disabled = false; connectFail(c.name, c)(e); });
  };
  window.addEventListener("message", function (e) { if (e.data && e.data.type === "novion-oauth" && e.data.ok) { status.textContent = "Connected"; status.className = "badge ok"; btn.disabled = true; afterConnect(c.name); } });
  return h("div", { class: "toolcard" }, h("h4", null, h("span", { class: "mono-ic", text: initials(c.name) }), c.name, status), h("p", { text: c.desc }), btn);
}
function secretInputs(names, onDone) {
  var box = h("div", { class: "secretbox" });
  names.forEach(function (n) {
    var inp = h("input", { class: "inp", type: "password", placeholder: n, autocomplete: "off" });
    var b = h("button", { class: "btn ghost small", text: "Save" });
    var row = h("div", { class: "btnrow", style: "margin-bottom:6px" }, h("code", { text: n, style: "font-size:12px;min-width:120px" }), h("div", { style: "flex:1;min-width:140px" }, inp), b);
    b.onclick = function () { if (!inp.value) return; api("/api/secrets/set", { name: n, value: inp.value }).then(function () { row.replaceWith(h("div", { class: "badge ok", style: "display:inline-block;margin:0 0 6px", text: n + " saved" })); names = names.filter(function (x) { return x !== n; }); if (!names.length && onDone) onDone(); }).catch(fail); };
    box.appendChild(row);
  });
  return box;
}
function toolDraftCard(t) {
  var status = h("span", { class: "badge", text: "Draft" });
  var out = h("div", { class: "out", style: "display:none;margin-top:10px" });
  var card = h("div", { class: "toolcard" },
    h("h4", null, icon("tool"), t.name, h("span", { class: "badge", text: t.kind }), status),
    h("p", { text: t.description }),
    t.test && t.test.ok ? h("div", { class: "out", style: "margin-bottom:10px", text: "✓ Tested" + (t.test.attempts > 1 ? " (auto-fixed in " + t.test.attempts + " tries)" : "") + "\n" + t.test.preview }) : null,
    t.test && t.test.ok === false ? h("div", { class: "out", style: "margin-bottom:10px;color:var(--bad)", text: "Test failed: " + t.test.error }) : null,
    t.missing_secrets && t.missing_secrets.length ? h("div", null, h("p", { style: "color:var(--warn);margin-bottom:6px", text: "Add the key" + (t.missing_secrets.length > 1 ? "s" : "") + " this tool needs (stored encrypted):" }), secretInputs(t.missing_secrets.slice(), function () { toast("Keys saved. Tap Test."); })) : null,
    h("div", { class: "btnrow" },
      h("button", { class: "btn small", text: "Deploy", onclick: function (e) { var b = e.currentTarget; api("/api/tools/toggle", { id: t.id, enabled: true }).then(function () { status.textContent = "Deployed"; status.className = "badge ok"; b.disabled = true; toast(t.name + " is live in chat"); }).catch(fail); } }),
      h("button", { class: "btn ghost small", text: "Test", onclick: function () { out.style.display = "block"; out.textContent = "Running…"; api("/api/tools/test", { id: t.id, args: t.test_args || {} }).then(function (r) { out.textContent = (r.ok ? "OK in " + r.ms + "ms\n" : "Failed: ") + (r.ok ? (typeof r.output === "string" ? r.output : JSON.stringify(r.output, null, 2)) : r.error); }).catch(fail); } }),
      h("button", { class: "btn ghost small", text: "Edit", onclick: function () { openSettings("tools", t.id); } })),
    out);
  return card;
}


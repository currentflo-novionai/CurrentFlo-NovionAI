// ------------------------------------------------------------------ Novion v16 (2026-12-06): Bots (simple command-format automations)
var BOT16_TEMPLATE = "BOT: my-bot\nTRIGGER: \"do my thing\", \"run my thing\"\nGOAL: What the bot should get done, in one or two sentences.\nALLOWED TOOLS: web_search, web_fetch, create_artifact, toolbox\nSCHEDULE: off\nWORKFLOW:\n1. First step (which tool to use)\n2. Second step\n3. Report back with links and results\n";
var BOT16_GALLERY = [
  ["Lead finder", "Finds local businesses and their contact info", "BOT: lead-finder\nTRIGGER: \"find me leads\", \"new leads\"\nGOAL: Find 10 businesses that match the command (type and town) and collect name, website, phone and email for each.\nALLOWED TOOLS: web_search, web_fetch, create_artifact\nSCHEDULE: off\nWORKFLOW:\n1. web_search for the business type and town in the command\n2. web_fetch the best results and their contact pages for phone and email\n3. create_artifact: a table of the 10 leads (name, website, phone, email, notes)\n4. Report the table link and the 3 strongest leads\n"],
  ["Research brief", "Researches any topic and writes a sourced brief", "BOT: research-brief\nTRIGGER: \"research brief\", \"brief me on\"\nGOAL: Research the topic in the command and write a one-page brief with sources.\nALLOWED TOOLS: web_search, web_fetch, create_artifact\nSCHEDULE: off\nWORKFLOW:\n1. web_search the topic from 2-3 angles\n2. web_fetch the 4-6 best sources\n3. create_artifact: a markdown brief (summary, key facts, numbers, open questions, sources)\n4. Report the 3 most important findings\n"],
  ["Site builder", "Builds a one-page website from a short description", "BOT: site-builder\nTRIGGER: \"build a site for\", \"make a website for\"\nGOAL: Build a polished, mobile-friendly one-page website for the business or idea in the command.\nALLOWED TOOLS: web_search, create_artifact, generate_image\nSCHEDULE: off\nWORKFLOW:\n1. web_search 2-3 similar sites for structure and wording ideas\n2. generate_image a hero image\n3. create_artifact type html: hero, services, about, reviews, contact\n4. Report what you built\n"],
  ["Price watch", "Checks prices every day and reports changes", "BOT: price-watch\nTRIGGER: \"check prices\"\nGOAL: Check the current price of the products or items in the command and report what changed.\nALLOWED TOOLS: web_search, web_fetch, toolbox\nSCHEDULE: daily\nWORKFLOW:\n1. web_search each item for current listings\n2. web_fetch the top listings to read the prices\n3. Report a short price table with the lowest price and where\n"],
  ["SEO audit", "Audits a website and lists fixes", "BOT: seo-audit\nTRIGGER: \"seo audit\", \"audit my site\"\nGOAL: Audit the website in the command for SEO and AI-search visibility and list the top fixes.\nALLOWED TOOLS: web_fetch, toolbox, create_artifact\nSCHEDULE: off\nWORKFLOW:\n1. web_fetch the home page and 2-3 key pages\n2. Check titles, descriptions, headings, speed hints, schema, robots and sitemap\n3. create_artifact: an audit report with a ranked fix list\n4. Report the 5 biggest fixes\n"],
  ["Daily news digest", "A morning digest on topics you care about", "BOT: news-digest\nTRIGGER: \"news digest\"\nGOAL: Give a short digest of today's most important news on the topics in the command (or AI, markets and sports cards if none are given).\nALLOWED TOOLS: web_search, web_fetch\nSCHEDULE: daily\nWORKFLOW:\n1. web_search today's news for each topic\n2. web_fetch the 1-2 best stories per topic\n3. Report 5-8 bullet points with a link each\n"],
  ["Social posts", "Writes a week of posts with images", "BOT: social-posts\nTRIGGER: \"write posts\", \"social posts for\"\nGOAL: Write 7 ready-to-post social media posts for the business or product in the command, with one image.\nALLOWED TOOLS: web_search, generate_image, create_artifact\nSCHEDULE: off\nWORKFLOW:\n1. web_search the business for tone and offers\n2. generate_image one on-brand image\n3. create_artifact: 7 posts (hook, body, hashtags) as markdown\n4. Report the best post\n"],
  ["Market check", "Quick quotes and moves for stocks or crypto", "BOT: market-check\nTRIGGER: \"market check\", \"check my stocks\"\nGOAL: Get current quotes and today's move for the tickers in the command and flag anything moving more than 3%.\nALLOWED TOOLS: toolbox, web_search\nSCHEDULE: off\nWORKFLOW:\n1. toolbox stock or crypto quote for each ticker\n2. web_search news for any ticker moving more than 3%\n3. Report a small table and one line on each big mover\n"]
];
function botCss16() {
  if (document.getElementById("bots16css")) return;
  var st = document.createElement("style"); st.id = "bots16css";
  st.textContent = ".b16-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:16px}" +
    ".b16-stat{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:10px 12px}.b16-stat b{display:block;font-size:22px;font-weight:600}.b16-stat small{color:var(--muted);font-size:12px}" +
    ".b16-cmd{border:1px solid var(--line2);background:var(--panel);border-radius:14px;padding:12px;margin-top:14px;display:flex;flex-direction:column;gap:8px}" +
    ".b16-cmd textarea{min-height:64px;resize:vertical}.b16-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
    ".b16-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-top:12px}" +
    ".b16-card{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px;min-width:0}" +
    ".b16-card.off{opacity:.6}.b16-top{display:flex;align-items:center;gap:8px}.b16-top b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px}" +
    ".b16-goal{color:var(--muted);font-size:13px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
    ".b16-chips{display:flex;gap:6px;flex-wrap:wrap}.b16-chip{font-size:11.5px;color:var(--muted);border:1px solid var(--line2);border-radius:999px;padding:2px 8px;white-space:nowrap}" +
    ".b16-chip.live{color:var(--ok);border-color:var(--ok)}.b16-chip.bad{color:var(--bad);border-color:var(--bad)}" +
    ".b16-steps{white-space:pre-wrap;font-size:12.5px;color:var(--muted);border-top:1px solid var(--line);padding-top:8px;display:none}" +
    ".b16-feed{margin-top:22px}.b16-feed .it{display:flex;gap:10px;align-items:center;padding:8px 4px;border-bottom:1px solid var(--line);cursor:pointer;font-size:13px}" +
    ".b16-feed .it .in{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted)}" +
    ".b16-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:10px}" +
    ".b16-tpl{border:1px dashed var(--line2);border-radius:12px;padding:12px;cursor:pointer;text-align:left}.b16-tpl:hover{border-color:var(--muted)}.b16-tpl small{display:block;color:var(--muted);margin-top:4px;font-size:12px}" +
    ".b16-prev{border:1px solid var(--line);border-radius:10px;padding:10px;font-size:12.5px;margin-top:8px;line-height:1.55}.b16-prev .w{color:var(--warn)}.b16-prev .ok{color:var(--ok)}" +
    ".b16-tools{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;max-height:120px;overflow:auto}.b16-tools button{font-size:11.5px;border:1px solid var(--line2);border-radius:999px;padding:2px 8px;color:var(--muted)}.b16-tools button.on{color:var(--text);border-color:var(--text)}" +
    "@media (max-width:640px){.b16-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.b16-kbd{display:none}}";
  document.head.appendChild(st);
}
function botsView16(filter) {
  stopStream(); S.view = "bots"; S.conv = null; closeArt(); renderSide(); closeSideMobile(); botCss16();
  if (filter) S.botFilter16 = filter; S.botFilter16 = S.botFilter16 || "all";
  el.title.textContent = "Bots"; clear(el.dock);
  var wrap = h("div", { class: "col", style: "padding:20px 20px 40px" }, h("div", { class: "empty", text: "Loading bots…" }));
  clear(el.thread).appendChild(wrap);
  Promise.all([api("/api/triggerbots"), api("/api/triggerbots/activity").catch(function () { return { runs: [] }; }), api("/api/approvals").catch(function () { return { approvals: [] }; })]).then(function (rs) {
    if (S.view !== "bots") return;
    var r = rs[0], feed = rs[1].runs || [];
    S.botTools16 = { tools: r.tools || [], toolbox: r.toolbox || [], apps: r.apps || [] };
    S.bots16 = r.bots;
    var st = r.stats || {};
    clear(wrap);
    wrap.appendChild(h("div", { class: "btnrow", style: "justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px" },
      h("div", null, h("h2", { text: "Bots", style: "margin:0" }), h("p", { style: "color:var(--muted);margin:4px 0 0", text: "Give a bot a command and it does the work with its tools. Run one, or thousands at once in the background." })),
      h("div", { class: "btnrow" },
        alertsBtn16(),
        h("button", { class: "btn ghost small", onclick: tasksView }, "Background tasks"),
        h("button", { class: "btn ghost small", onclick: function () { galleryBot16(); } }, "Templates"),
        h("button", { class: "btn", onclick: function () { editBot16(null); } }, icon("plus"), "New bot"))));
    wrap.appendChild(h("div", { class: "b16-stats" },
      h("div", { class: "b16-stat" }, h("b", { text: String(st.enabled || 0) + (st.bots && st.bots !== st.enabled ? " / " + st.bots : "") }), h("small", { text: "Bots on" })),
      h("div", { class: "b16-stat" }, h("b", { text: String((st.running || 0) + (st.queued || 0)), style: (st.running || st.queued) ? "color:var(--ok)" : "" }), h("small", { text: "Running now" })),
      h("div", { class: "b16-stat" }, h("b", { text: String(st.done_today || 0) }), h("small", { text: "Finished today" })),
      h("div", { class: "b16-stat" }, h("b", { text: String(st.errors_today || 0), style: st.errors_today ? "color:var(--bad)" : "" }), h("small", { text: "Errors today" }))));
    var pend = ((rs[2] && rs[2].approvals) || []).filter(function (a) { return a.status === "pending"; });
    if (pend.length) {
      var pb = h("div", { class: "b16-cmd", style: "border-color:var(--warn)" }, h("b", { text: pend.length + (pend.length === 1 ? " action is" : " actions are") + " waiting for your OK", style: "font-size:14px" }), h("small", { style: "color:var(--muted)", text: "Bots never change anything in your apps on their own. Approve or decline each one." }));
      pend.slice(0, 20).forEach(function (a) {
        var row = h("div", { class: "b16-row", style: "border-top:1px solid var(--line);padding-top:8px" }, h("span", { style: "flex:1;min-width:0;font-size:13px", text: a.label + " · " + ago(a.created) }));
        var res = function (ok) { api("/api/approvals/resolve", { id: a.id, approve: ok }).then(function (x) { toast(ok ? "Approved" + (x && x.status ? ": " + x.status : "") : "Declined"); botsView16(); }).catch(fail); };
        row.appendChild(h("button", { class: "btn small", onclick: function () { res(true); } }, "Approve"));
        row.appendChild(h("button", { class: "btn ghost small", onclick: function () { res(false); } }, "Decline"));
        pb.appendChild(row);
      });
      wrap.appendChild(pb);
    }
    if (!r.bots.length) {
      wrap.appendChild(h("div", { class: "b16-cmd", style: "margin-top:18px" }, h("b", { text: "Start with a template" }), h("small", { style: "color:var(--muted)", text: "Pick one to open it in the editor, change anything, and save. Or write your own with New bot." }), galleryGrid16()));
      return;
    }
    // Command bar: pick a bot, type the command (one per line = that many runs at once).
    var sel = h("select", { class: "inp", style: "max-width:220px" });
    r.bots.filter(function (b) { return b.enabled; }).forEach(function (b) { sel.appendChild(h("option", { value: b.id, text: b.name })); });
    if (S.botPick16) sel.value = S.botPick16;
    sel.onchange = function () { S.botPick16 = sel.value; };
    var ta = h("textarea", { class: "ta", placeholder: "Tell the bot what to do. One line = one run. Paste 500 lines and 500 copies run at the same time." });
    var post = h("input", { type: "checkbox" });
    var go = h("button", { class: "btn", onclick: function () {
      var lines = ta.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
      var bot = r.bots.filter(function (b) { return b.id === sel.value; })[0];
      if (!bot) { toast("Pick a bot first", true); return; }
      go.disabled = true;
      api("/api/triggerbots/run", { id: bot.id, inputs: lines.length ? lines : ["Run now."], post: post.checked }).then(function (x) { go.disabled = false; ta.value = ""; toast("Started " + x.started + (x.started === 1 ? " run" : " runs") + " of " + bot.name); runsBot16(bot); botsView16(); }).catch(function (e) { go.disabled = false; fail(e); });
    } }, icon("send"), "Run");
    ta.addEventListener("input", function () { var n = ta.value.split("\n").filter(function (s) { return s.trim(); }).length; go.lastChild.textContent = n > 1 ? "Run " + n + " at once" : "Run"; });
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go.click(); });
    if (r.bots.some(function (b) { return b.enabled; })) wrap.appendChild(h("div", { class: "b16-cmd" },
      h("div", { class: "b16-row" }, h("b", { text: "Command a bot", style: "font-size:14px" }), h("div", { class: "grow" }), sel), ta,
      h("div", { class: "b16-row" }, h("label", { style: "display:flex;gap:6px;align-items:center;font-size:12.5px;color:var(--muted)" }, post, "Also post reports in the bot's chat"), h("div", { class: "grow" }), h("small", { class: "b16-kbd", style: "color:var(--dim)", text: "Ctrl/⌘ + Enter" }), go)));
    // Search + filters
    var q = h("input", { class: "inp", placeholder: "Search bots", style: "max-width:240px" });
    if (S.botQuery16) q.value = S.botQuery16;
    var grid = h("div", { class: "b16-grid" });
    function pill(k, label) { return h("button", { class: "pillbtn", style: S.botFilter16 === k ? "color:var(--text);border-color:var(--text)" : "", onclick: function () { S.botFilter16 = k; botsView16(); } }, label); }
    function paint() {
      clear(grid);
      var term = String(q.value || "").toLowerCase(); S.botQuery16 = q.value;
      var list = r.bots.filter(function (b) {
        var cn = b.counts || {};
        if (S.botFilter16 === "on" && !b.enabled) return false;
        if (S.botFilter16 === "scheduled" && !b.schedule_minutes) return false;
        if (S.botFilter16 === "running" && !((cn.queued || 0) + (cn.running || 0))) return false;
        return !term || (b.name + " " + b.goal + " " + (b.triggers || []).join(" ")).toLowerCase().indexOf(term) >= 0;
      });
      if (!list.length) grid.appendChild(h("div", { class: "empty", text: "No bots match." }));
      list.forEach(function (b) { grid.appendChild(botCard16(b)); });
    }
    q.addEventListener("input", paint);
    wrap.appendChild(h("div", { class: "b16-row", style: "margin-top:18px" }, pill("all", "All " + r.bots.length), pill("on", "On"), pill("scheduled", "Scheduled"), pill("running", "Running"), h("div", { class: "grow" }), q));
    wrap.appendChild(grid);
    paint();
    // Recent activity across every bot
    if (feed.length) {
      var fl = h("div", { class: "b16-feed" }, h("b", { text: "Recent runs", style: "display:block;margin-bottom:6px" }));
      feed.forEach(function (x) {
        var dot = x.status === "done" ? "ok" : (x.status === "running" || x.status === "queued") ? "run" : "bad";
        fl.appendChild(h("div", { class: "it", onclick: function () { var bot = r.bots.filter(function (b) { return b.id === x.bot_id; })[0]; if (bot) runsBot16(bot); } },
          h("span", { class: "dot " + dot }), h("b", { text: x.bot_name || "bot", style: "white-space:nowrap" }), h("span", { class: "in", text: x.input || "" }), h("small", { style: "color:var(--dim);white-space:nowrap", text: x.status + " · " + ago(x.updated) })));
      });
      wrap.appendChild(fl);
    }
    var anyLive = (st.running || 0) + (st.queued || 0) > 0;
    clearTimeout(S.botTimer16);
    if (anyLive) S.botTimer16 = setTimeout(function () { if (S.view === "bots" && document.visibilityState === "visible" && !document.querySelector(".overlay") && document.activeElement !== ta && !ta.value) botsView16(); }, 8000);
  }).catch(fail);
}
function botCard16(b) {
  var cn = b.counts || {}, live = (cn.queued || 0) + (cn.running || 0);
  var steps = h("div", { class: "b16-steps", text: b.workflow || "" });
  var tools = b.allowed_tools === "all" ? "all tools" : (b.allowed_tools || []).length + " tools";
  var more = h("button", { class: "iconbtn", title: "More", onclick: function (e) {
    e.stopPropagation();
    menu(more, [
      { icon: "send", label: "Run in chat (live)", fn: function () { newChat(); setTimeout(function () { send("run " + b.name, [], {}); }, 300); } },
      { icon: "retry", label: "Run many…", fn: function () { batchBot16(b); } },
      b.conv_id ? { icon: "chat", label: "Open run log chat", fn: function () { openConv(b.conv_id); } } : null,
      "-",
      { icon: "edit", label: "Rename", fn: function () { renameBot16(b); } },
      { icon: "edit", label: "Edit", fn: function () { editBot16(b); } },
      { icon: "copy", label: "Duplicate", fn: function () { api("/api/triggerbots/duplicate", { id: b.id }).then(function () { toast("Duplicated " + b.name); botsView16(); }).catch(fail); } },
      { icon: b.enabled ? "stop" : "check", label: b.enabled ? "Turn off" : "Turn on", fn: function () { api("/api/triggerbots/toggle", { id: b.id, enabled: !b.enabled }).then(function () { botsView16(); }).catch(fail); } },
      "-",
      { icon: "trash", label: "Delete", danger: true, fn: function () { if (!confirm("Delete the bot " + b.name + "? Its running copies stop.")) return; api("/api/triggerbots/delete", { id: b.id }).then(function () { toast("Bot deleted"); botsView16(); }).catch(fail); } }
    ]);
  } }, icon("dots"));
  var chips = h("div", { class: "b16-chips" },
    live ? h("span", { class: "b16-chip live", text: live + " running" }) : null,
    cn.error ? h("span", { class: "b16-chip bad", text: cn.error + " errors" }) : null,
    h("span", { class: "b16-chip", text: tools }),
    b.schedule_minutes ? h("span", { class: "b16-chip", text: "every " + schedText16(b.schedule_minutes) }) : null,
    (b.triggers || []).slice(0, 2).map(function (t) { return h("span", { class: "b16-chip", text: "“" + t + "”" }); }),
    h("span", { class: "b16-chip", text: b.runs ? b.runs + (b.runs === 1 ? " run" : " runs") + (b.last_run ? " · " + ago(b.last_run) : "") : "never run" }));
  return h("div", { class: "b16-card" + (b.enabled ? "" : " off") },
    h("div", { class: "b16-top" }, h("span", { class: "dot " + (live ? "run" : b.enabled ? "ok" : "bad") }), h("b", { text: b.name, title: b.name }), more),
    h("div", { class: "b16-goal", text: b.goal, title: b.goal }),
    b.last_result ? h("div", { class: "b16-goal", style: "opacity:.85", text: "Last result: " + b.last_result, title: b.last_result }) : null,
    chips,
    h("div", { class: "btnrow", style: "margin-top:2px" },
      h("button", { class: "btn small", disabled: !b.enabled, onclick: function () { quickRun16(b); } }, "Run"),
      h("button", { class: "btn ghost small", onclick: function () { runsBot16(b); } }, "Results"),
      b.workflow ? h("button", { class: "btn ghost small", onclick: function (e) { var on = steps.style.display === "block"; steps.style.display = on ? "none" : "block"; e.currentTarget.textContent = on ? "Steps" : "Hide steps"; } }, "Steps") : null),
    steps);
}
function quickRun16(b) {
  var ta = h("textarea", { class: "ta", rows: "4", placeholder: "What should " + b.name + " do? (optional). One line = one run; several lines run at the same time." });
  modalSimple("Run " + b.name, [h("div", { class: "field" }, h("div", { style: "color:var(--muted);font-size:13px;margin-bottom:8px", text: b.goal }), ta)], "Run", function (close) {
    var lines = ta.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    api("/api/triggerbots/run", { id: b.id, inputs: lines.length ? lines : ["Run now."] }).then(function (x) { close(); toast("Started " + x.started + (x.started === 1 ? " run" : " runs")); runsBot16(b); botsView16(); }).catch(fail);
  });
  setTimeout(function () { ta.focus(); }, 50);
}
var TPL16 = [
  { name: "TikTok Shop top sellers", desc: "Ranks this week's best-selling products with prices, why they sell, and links.", prompt: "Find this week's top-selling TikTok Shop products overall. Use several sources (trend trackers, news, marketplace listings, creator posts), cross-check them, and rank the top 10 with price, estimated sales or growth, why each one sells, and a link. Save a Markdown report and a CSV of the table." },
  { name: "Competitor watch", desc: "Checks a competitor's site, pricing and news and tells you what changed.", prompt: "Research my competitors (ask me nothing: if none are named, pick the 3 closest to my business from what you know about me; if you know nothing about it, say so and ask me what it is). For each, check their site, pricing, promotions and recent news. Report what is new, what they do better, and 3 moves I should make. Save the report." },
  { name: "Daily news brief", desc: "A short morning brief on the topics you care about, with links.", prompt: "Write my daily brief: the 8 most important news stories from the last 24 hours across AI, technology, small business and the economy, plus the topics you know I follow. Two sentences each, with a source link, then a short 'what matters to me' section. Save it as a Markdown document." },
  { name: "Local lead finder", desc: "Finds businesses that need your service, with contact info, as a CSV.", prompt: "Find 25 local businesses near my home area (from my settings; ask me if it is not set) that could use AI automation or lead generation. For each: name, what they do, website, phone or email if public, and one personalized reason they are a fit. Save the list as a CSV and a short outreach message as a Markdown file." },
  { name: "Card market comps", desc: "Looks up recent sold prices for sports cards and suggests a price.", prompt: "Look up recent sold prices (eBay sold comps and other marketplaces) for the cards I name in my request. For each card give the median, high and low sold price, how many sales, and a suggested listing price. Save a table as CSV and a summary as Markdown." },
  { name: "Inbox summary", desc: "Summarizes your email and flags what needs a reply.", prompt: "Use my connected email app. Read the last 2 days of mail, group it into needs a reply, FYI, and ignore, and draft short replies for the top 5 that need one. Do not send anything. Save the summary and drafts as a Markdown document." },
  { name: "Code review", desc: "Reviews a project folder on your connected computer and lists fixes.", prompt: "Use my connected computer. Explore the project folder I name, read the main files, and review the code for bugs, security problems and quick wins. Save a prioritized review with file names and line references as a Markdown document." },
  { name: "Weekly business report", desc: "Pulls numbers from your connected apps into one report.", prompt: "Pull this week's numbers from every connected app that has them (sales, orders, leads, tasks, calendar). Write a one-page report: what happened, what changed versus last week, what needs attention, and 3 next steps. Save it as a Markdown document." },
  { name: "Price tracker", desc: "Checks a product page and reports price changes.", prompt: "Open the product pages I name in my request, record the current price and stock, compare with any earlier file in my Code section, and report changes. Save an updated CSV." },
  { name: "Heartbeat", schedule: "hourly", desc: "Checks in every hour and only speaks up when something needs you.", prompt: "Novion heartbeat: check in on my world. Look at my connected apps (mail, calendar, tasks, orders), the latest results of my other bots, and my Code section. Only if something needs my attention or has a deadline today, write a short alert saying what it is and what to do about it. If nothing does, reply with just: All quiet. Save anything notable to Code." },
  { name: "Morning briefing", schedule: "daily", desc: "Every morning: your day, the news that matters, and your top 3 priorities.", prompt: "Write my morning briefing for today: my calendar, important unread mail, the weather where I live, the top news in the topics I follow (or AI, small business and the economy if you don't know them), and the 3 most important things I should do today. Keep it to one page and save it as a Markdown document." },
  { name: "Project sentinel", schedule: "daily", desc: "Watches a project on your computer and reports what changed and what broke.", prompt: "Use my connected computer. Check the project folder I name: list what changed since the last sentinel report in my Code section, run the tests or build if there is a command for it, and flag errors, TODOs and risky changes. Save a short report." },
  { name: "Deep research", desc: "A sourced report on any topic, with a summary up top.", prompt: "Research the topic I name in my request in depth: use at least 6 sources, cross-check the key facts, and write a sourced report with a summary, key findings, open questions and next steps. Save the report." }
];
function galleryGrid16() {
  var g = h("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin-top:12px" });
  TPL16.forEach(function (t) {
    g.appendChild(h("button", { class: "b16-card", style: "text-align:left;cursor:pointer;color:inherit;font:inherit", onclick: function () { var o = document.querySelector(".overlay.b16g"); if (o) o.remove(); editBot16(null, { text: t.prompt, name: t.name, schedule: t.schedule }); } },
      h("div", { class: "b16-top" }, h("b", { text: t.name })),
      h("div", { class: "b16-goal", text: t.desc })));
  });
  return g;
}
function galleryBot16() {
  botCss16();
  var ov = h("div", { class: "overlay b16g" });
  ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  ov.appendChild(h("div", { class: "modal", style: "height:auto;max-width:760px;flex-direction:column" }, h("div", { class: "pane" },
    h("div", { class: "btnrow", style: "justify-content:space-between" }, h("h2", { text: "Bot templates", style: "margin:0" }), h("button", { class: "btn ghost small", text: "Close", onclick: function () { ov.remove(); } })),
    h("p", { style: "color:var(--muted);margin:6px 0 0", text: "Pick one, change anything you want, and save." }), galleryGrid16())));
  document.body.appendChild(ov);
}
function editBot16(b, preset) {
  var pt = preset ? (typeof preset === "string" ? preset : (preset.text || preset.source || "")) : "";
  var seed = "";
  if (b) seed = b.goal + (b.workflow ? "\n\nSteps:\n" + b.workflow : "") + (b.rules ? "\n\nRules:\n" + b.rules : "");
  else if (pt) seed = String(pt).split("\n").filter(function (l) { return !/^\s*(BOT|NAME|TRIGGER|TRIGGERS|ALLOWED TOOLS|TOOLS|SCHEDULE|EVERY)\s*:/i.test(l); }).join("\n").replace(/^\s*GOAL\s*:\s*/im, "").trim();
  var ta = h("textarea", { class: "ta", rows: "10", placeholder: "Tell the bot what to do, in plain words.\n\nExample: Find this week's top-selling TikTok Shop products and give me a ranked list with sources and prices.", style: "width:100%" });
  ta.value = seed;
  var nm = h("input", { class: "inp", placeholder: "Name (optional, Novion makes one up)", value: b ? b.name : (preset && preset.name) || "" });
  var opts = [["off", "Runs when I ask"], ["hourly", "Every hour"], ["daily", "Every day"]];
  var cur = !b || !b.schedule_minutes ? "off" : b.schedule_minutes === 60 ? "hourly" : b.schedule_minutes === 1440 ? "daily" : "keep";
  if (cur === "keep") opts.push(["keep", "Every " + schedText16(b.schedule_minutes)]);
  var sc = h("select", { class: "inp" }, opts.map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
  sc.value = (!b && preset && preset.schedule) ? preset.schedule : cur;
  var body = [
    ta,
    h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:10px" }, h("div", { style: "flex:1;min-width:160px" }, nm), h("div", { style: "min-width:160px" }, sc)),
    h("p", { style: "color:var(--muted);font-size:13px;margin:10px 0 0", text: "Every bot can use every Novion tool. It plans its steps, searches, opens pages, runs code and builds what it needs, then reports back." }),
    b ? null : h("div", { style: "margin-top:8px" }, h("button", { class: "btn ghost small", onclick: function () { var o = document.querySelector(".overlay:last-of-type"); if (o) o.remove(); galleryBot16(); } }, "Start from a template"))
  ];
  modalSimple(b ? "Edit " + b.name : "New bot", h("div", null, body), b ? "Save" : "Create bot", function (close) {
    var g = (ta.value || "").trim();
    if (!g) { toast("Tell the bot what to do"); return; }
    var sched = sc.value === "keep" ? "every " + schedText16(b.schedule_minutes) : sc.value;
    api("/api/triggerbots/save", { id: b && b.id, prompt: g, name: (nm.value || "").trim(), schedule: sched }).then(function (r) { close(); toast((b ? "Saved " : "Created ") + r.bot.name); botsView16(); }).catch(fail);
  });
  setTimeout(function () { try { ta.focus(); } catch (e) {} }, 60);
}
function editBotText16(b, preset) {
  botCss16();
  var ta = h("textarea", { class: "ta", rows: "13", spellcheck: "false", style: "font-family:var(--mono);font-size:13px;min-height:240px" });
  ta.value = preset || (b ? (b.source || ("BOT: " + b.name + "\nTRIGGER: " + b.triggers.map(function (t) { return "\"" + t + "\""; }).join(", ") + "\nGOAL: " + b.goal + "\nALLOWED TOOLS: " + (b.allowed_tools === "all" ? "all" : b.allowed_tools.join(", ")) + "\nSCHEDULE: " + (b.schedule_minutes ? "every " + b.schedule_minutes + " minutes" : "off") + "\nWORKFLOW:\n" + (b.workflow || ""))) : BOT16_TEMPLATE);
  var t16 = S.botTools16 || { tools: [], toolbox: [] };
  var prev = h("div", { class: "b16-prev", text: "Checking…" });
  var toolRow = h("div", { class: "b16-tools" });
  function curTools() { var m = ta.value.match(/^\s*(?:ALLOWED TOOLS|TOOLS)\s*:\s*(.*)$/im); return m ? m[1].split(",").map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean) : []; }
  function setTools(list) {
    var line = "ALLOWED TOOLS: " + list.join(", ");
    if (/^\s*(?:ALLOWED TOOLS|TOOLS)\s*:.*$/im.test(ta.value)) ta.value = ta.value.replace(/^\s*(?:ALLOWED TOOLS|TOOLS)\s*:.*$/im, line);
    else ta.value = ta.value.replace(/(^\s*GOAL\s*:.*$)/im, "$1\n" + line);
    check();
  }
  function paintTools() {
    clear(toolRow);
    var cur = curTools();
    t16.tools.concat(t16.apps || []).forEach(function (n) {
      var on = cur.indexOf(n) >= 0 || cur.indexOf("all") >= 0;
      toolRow.appendChild(h("button", { class: on ? "on" : "", title: on ? "Remove" : "Add to ALLOWED TOOLS", onclick: function () { var c = curTools().filter(function (x) { return x !== "all"; }); if (c.indexOf(n) >= 0) c = c.filter(function (x) { return x !== n; }); else c.push(n); setTools(c); } }, (on ? "✓ " : "+ ") + n));
    });
  }
  var timer = null;
  function check() {
    paintTools();
    clearTimeout(timer);
    timer = setTimeout(function () {
      api("/api/triggerbots/parse", { text: ta.value }).then(function (r) {
        clear(prev);
        if (r.error) { prev.appendChild(h("div", { class: "w", text: "⚠ " + r.error })); return; }
        var p = r.bot;
        prev.appendChild(h("div", null, h("b", { text: p.name }), h("span", { style: "color:var(--muted)", text: " · " + (p.triggers.length ? p.triggers.length + " trigger" + (p.triggers.length > 1 ? "s" : "") : "no triggers (run by name)") + " · " + (r.tools.length ? r.tools.length + " tools" : "no tools") + " · " + (p.schedule ? "runs every " + schedText16(p.schedule) : "no schedule") + (p.workflow ? " · " + p.workflow.split("\n").filter(function (s) { return s.trim(); }).length + " steps" : "") })));
        if (r.tools.length) prev.appendChild(h("div", { class: "ok", text: "Uses: " + r.tools.join(", ") }));
        (r.warnings || []).forEach(function (w) { prev.appendChild(h("div", { class: "w", text: "⚠ " + w })); });
      }).catch(function () {});
    }, 350);
  }
  ta.addEventListener("input", check);
  var idea = h("input", { class: "inp", placeholder: "Describe the bot in plain words, e.g. every morning find new plumbers in my town and list their phone numbers", style: "flex:1;min-width:200px" });
  var drafting = false;
  var draftBtn = h("button", { class: "btn small", onclick: function () {
    if (!idea.value.trim()) { idea.focus(); return; }
    if (drafting) return;
    drafting = true; draftBtn.textContent = "Writing…";
    api("/api/triggerbots/draft", { idea: idea.value }).then(function (r) { ta.value = r.text; check(); toast("Drafted. Check it over, then save."); }).catch(fail).then(function () { drafting = false; draftBtn.textContent = "Write it for me"; });
  } }, "Write it for me");
  idea.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); draftBtn.click(); } });
  var aiRow = h("div", { class: "b16-row", style: "margin-bottom:10px" }, idea, draftBtn);
  var body = [aiRow, h("div", { class: "field" }, ta, prev,
    h("div", { style: "font-size:12px;color:var(--dim);margin-top:10px", text: "Tap a tool to add or remove it. Lines: BOT, TRIGGER, GOAL, ALLOWED TOOLS, SCHEDULE (off, hourly, daily, every 30 minutes, 6h), WORKFLOW, RULES. ToolBox has " + t16.toolbox.length + " quick tools (calculator, quotes, weather, dates…) under \"toolbox\". Keys go in Settings → Secrets." }),
    toolRow)];
  if (!b && !preset) body.unshift(h("div", { style: "margin-bottom:10px" }, h("button", { class: "btn ghost small", onclick: function () { var o = document.querySelector(".overlay:last-of-type"); if (o) o.remove(); galleryBot16(); } }, "Start from a template instead")));
  modalSimple(b ? "Edit " + b.name : "New bot", body, b ? "Save" : "Create bot", function (close) {
    api("/api/triggerbots/save", { id: b && b.id, text: ta.value }).then(function (r) { close(); toast((b ? "Saved " : "Created ") + r.bot.name); botsView16(); }).catch(fail);
  });
  var md = ta.closest && ta.closest(".modal"); if (md) md.style.maxWidth = "720px";
  check();
}
function batchBot16(b) {
  var ta = h("textarea", { class: "ta", rows: "10", placeholder: "One command per line. Every line runs as its own copy of " + b.name + ", all at the same time.\n\nAustin TX plumbers\nDenver CO roofers\nBoise ID dentists" });
  var times = h("input", { class: "inp", type: "number", min: "1", max: "1000", value: "1", style: "max-width:110px" });
  var post = h("input", { type: "checkbox" });
  modalSimple("Run " + b.name + " many times", [
    h("div", { class: "field" }, h("label", { text: "Commands (one per line, up to 1000)" }), ta),
    h("div", { class: "field" }, h("label", { text: "Or repeat a single command this many times" }), times),
    h("label", { style: "display:flex;gap:8px;align-items:center;font-size:13px;color:var(--muted);margin-bottom:14px" }, post, "Also post each report in the bot's chat")
  ], "Start runs", function (close) {
    var lines = ta.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    api("/api/triggerbots/run", { id: b.id, inputs: lines, times: Number(times.value) || 1, post: post.checked }).then(function (r) { close(); toast("Started " + r.started + " runs of " + b.name); botsView16(); }).catch(fail);
  });
}
function runsBot16(b) {
  var ov = h("div", { class: "overlay" });
  function close() { ov.remove(); }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  var body = h("div", { class: "list", style: "max-height:60vh;overflow:auto;margin:12px 0" }, h("div", { class: "empty", text: "Loading…" }));
  var head = h("div", { class: "btnrow", style: "justify-content:space-between" }, h("h2", { text: b.name + " · results", style: "margin:0" }),
    h("div", { class: "btnrow" },
      h("button", { class: "btn ghost small", text: "Refresh", onclick: load }),
      h("a", { class: "btn ghost small", href: "/api/triggerbots/runs/export?bot=" + encodeURIComponent(b.id), text: "Download CSV" }),
      h("button", { class: "btn ghost small", text: "Copy all", onclick: function () { api("/api/triggerbots/runs?bot=" + encodeURIComponent(b.id)).then(function (r) { var ok = r.runs.filter(function (x) { return x.status === "done"; }); if (!ok.length) { toast("No finished results yet", true); return; } return navigator.clipboard.writeText(ok.map(function (x) { return "## " + x.input + "\n" + x.result; }).join("\n\n")).then(function () { toast("Copied " + ok.length + " results"); }); }).catch(fail); } }),
      h("button", { class: "btn ghost small", text: "Retry failed", onclick: function () { api("/api/triggerbots/runs/retry", { id: b.id }).then(function (r) { toast("Retrying " + r.started + (r.started === 1 ? " run" : " runs")); load(); }).catch(fail); } }),
      h("button", { class: "btn ghost small danger", text: "Stop running", onclick: function () { api("/api/triggerbots/runs/stop", { id: b.id }).then(function (r) { toast("Stopped " + r.stopped + " runs"); load(); }).catch(fail); } }),
      h("button", { class: "btn ghost small", text: "Clear finished", onclick: function () { api("/api/triggerbots/runs/clear", { id: b.id }).then(load).catch(fail); } }),
      h("button", { class: "btn ghost small", text: "Close", onclick: close })));
  ov.appendChild(h("div", { class: "modal", style: "height:auto;max-width:760px;flex-direction:column" }, h("div", { class: "pane" }, head, body)));
  document.body.appendChild(ov);
  var timer = null;
  function load() {
    api("/api/triggerbots/runs?bot=" + encodeURIComponent(b.id)).then(function (r) {
      clear(body);
      var c = { queued: 0, running: 0, done: 0, error: 0, stopped: 0 };
      r.runs.forEach(function (x) { c[x.status] = (c[x.status] || 0) + 1; });
      body.appendChild(h("div", { style: "font-size:13px;color:var(--muted);padding:4px 2px 10px", text: c.running + " running · " + c.queued + " queued · " + c.done + " done · " + c.error + " errors · " + c.stopped + " stopped (latest 200)" }));
      if (!r.runs.length) body.appendChild(h("div", { class: "empty", text: "No background runs yet. Use Run many, a schedule, or type \"run " + b.name + " on:\" in chat with one command per line." }));
      r.runs.forEach(function (x) {
        var res = h("div", { style: "font-size:13px;margin-top:6px;display:none", onclick: function (e) { e.stopPropagation(); } }, h("div", { style: "white-space:pre-wrap", text: x.result || "" }), traceView16(x.trace || []), followBox16(b, x, load));
        var dot = x.status === "done" ? "ok" : (x.status === "running" || x.status === "queued") ? "run" : "bad";
        body.appendChild(h("div", { class: "item", style: "cursor:pointer", onclick: function () { res.style.display = res.style.display === "none" ? "block" : "none"; } },
          h("div", { class: "row" }, h("span", { class: "dot " + dot }), h("div", { class: "t" }, h("b", { text: (x.parent ? "↳ " : "") + (String(x.input || "").slice(0, 120) || "Run") }), h("small", { text: x.status + (x.status === "running" ? " · turn " + x.turn : "") + " · " + ago(x.updated) + (x.used && x.used.length ? " · " + x.used.join(", ") : "") }))),
          res));
      });
      clearTimeout(timer);
      if ((c.running + c.queued) && document.body.contains(ov)) timer = setTimeout(load, 5000);
    }).catch(fail);
  }
  load();
}
// ---- Bot watcher: tells you when a bot finishes (toast, and a system notification when Novion is in the background) and refreshes the open chat when a bot posts there.
var BW16 = { seen: null, active: false };
function notifyBot16(x) {
  var ok = x.status === "done";
  var msg = (ok ? "✓ " : "⚠ ") + (x.bot_name || "Bot") + (ok ? " finished" : " hit an error");
  try { toast(msg, !ok); } catch (e) {}
  try { if (x.conv_id && S.view === "chat" && S.conv && S.conv.id === x.conv_id && !S.streaming) openConv(x.conv_id, true); } catch (e) {}
  try {
    if (document.visibilityState !== "visible" && window.Notification && Notification.permission === "granted") {
      var n = new Notification(msg, { body: x.snippet || x.input || "", icon: "/icon-192.png", tag: "bot-" + x.id });
      n.onclick = function () { try { window.focus(); if (x.conv_id) openConv(x.conv_id); else botsView16(); } catch (e) {} n.close(); };
    }
  } catch (e) {}
}
function botWatch16() {
  if (!S.user || S.user.guest) return Promise.resolve();
  return api("/api/triggerbots/activity").then(function (r) {
    var runs = r.runs || [], prev = BW16.seen, cur = {}, t = Date.now();
    runs.forEach(function (x) { cur[x.id] = x.status; });
    if (prev) runs.forEach(function (x) {
      var was = prev[x.id], fin = x.status === "done" || x.status === "error";
      if (fin && (was === "running" || was === "queued" || (was === undefined && x.updated && t - x.updated < 90000))) notifyBot16(x);
    });
    BW16.seen = cur;
    BW16.active = runs.some(function (x) { return x.status === "running" || x.status === "queued"; });
  }).catch(function () {});
}
function botLoop16() { botWatch16().then(function () { setTimeout(botLoop16, BW16.active ? 6000 : (document.visibilityState === "visible" ? 20000 : 45000)); }); }
setTimeout(botLoop16, 4000);
function alertsBtn16() {
  if (!window.Notification || Notification.permission !== "default") return null;
  var b = h("button", { class: "btn ghost small", onclick: function () { Notification.requestPermission().then(function (p) { toast(p === "granted" ? "Alerts are on: you'll get a notice when a bot finishes" : "Alerts are off"); b.remove(); }); } }, "Turn on alerts");
  return b;
}
function followBox16(b, x, reload) {
  if (!(x.status === "done" || x.status === "error" || x.status === "stopped")) return null;
  var ta = h("textarea", { class: "ta", rows: "2", placeholder: "Tell " + b.name + " what to do next…", style: "width:100%;margin-top:12px" });
  function go(mode) {
    api("/api/triggerbots/runs/continue", { id: x.id, text: ta.value, mode: mode }).then(function () { toast(mode === "new" ? b.name + " started the new task" : b.name + " is continuing"); reload(); }).catch(fail);
  }
  return h("div", null, ta, h("div", { class: "btnrow", style: "margin-top:6px" },
    h("button", { class: "btn small", onclick: function () { go("continue"); } }, "Continue"),
    h("button", { class: "btn ghost small", onclick: function () { go("new"); } }, "New task")));
}
function traceView16(tr) {
  if (!tr || !tr.length) return h("div");
  var box = h("div", { style: "margin-top:10px" }, h("div", { style: "font-size:12px;color:var(--muted);margin-bottom:4px", text: "Steps and code (" + tr.length + ")" }));
  tr.forEach(function (s, i) {
    box.appendChild(h("div", { style: "margin:6px 0" },
      h("b", { style: "font-size:12.5px", text: (i + 1) + ". " + s.tool + (s.err ? "  · error" : "") }),
      s.code ? h("pre", { style: "margin:4px 0;padding:8px 10px;background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:auto;font-size:12px;white-space:pre-wrap" }, h("code", { text: s.code })) : null,
      s.out ? h("div", { style: "font-size:12px;color:var(--muted);white-space:pre-wrap", text: "→ " + s.out }) : null));
  });
  return box;
}
function schedText16(m) { return m % 1440 === 0 ? (m === 1440 ? "day" : (m / 1440) + " days") : m % 60 === 0 ? (m === 60 ? "hour" : (m / 60) + " hours") : m + " minutes"; }

// ---- Code: everything Novion has written (apps, sites, code, documents) and the files it saved
var CODE16_ICON = { html: "globe", react: "code", svg: "spark", code: "code", markdown: "file", mermaid: "spark", text: "file" };
function codeView16(filter) {
  stopStream(); S.view = "code"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  S.codeFilter16 = filter || S.codeFilter16 || "all";
  el.title.textContent = "Code"; clear(el.dock);
  var wrap = h("div", { class: "col", style: "padding:20px 20px 40px" }, h("div", { class: "empty", text: "Loading…" }));
  clear(el.thread).appendChild(wrap);
  Promise.all([api("/api/artifacts").catch(function () { return { artifacts: [] }; }), api("/api/files").catch(function () { return { files: [] }; })]).then(function (rs) {
    if (S.view !== "code") return;
    var arts = rs[0].artifacts || [], files = (rs[1].files || []);
    var q = h("input", { class: "inp", placeholder: "Search code and files", style: "max-width:320px" });
    var list = h("div", { class: "list", style: "margin-top:12px" });
    function tabBtn(k, label) { return h("button", { class: "pillbtn" + (S.codeFilter16 === k ? " on" : ""), style: S.codeFilter16 === k ? "border-color:var(--accent,#2dd4bf);color:var(--accent,#2dd4bf)" : "", onclick: function () { codeView16(k); } }, label); }
    function paint() {
      clear(list);
      var term = String(q.value || "").toLowerCase();
      var rows = [];
      if (S.codeFilter16 !== "files") arts.forEach(function (a) { if (S.codeFilter16 === "apps" && ["html", "react", "svg"].indexOf(a.type) < 0) return; if (S.codeFilter16 === "code" && a.type !== "code") return; rows.push({ k: "a", t: a.updated || 0, x: a }); });
      if (S.codeFilter16 === "all" || S.codeFilter16 === "files") files.forEach(function (f) { rows.push({ k: "f", t: f.created || 0, x: f }); });
      rows.sort(function (p, n) { return n.t - p.t; });
      rows = rows.filter(function (r) { return !term || String(r.x.title || r.x.name || "").toLowerCase().indexOf(term) >= 0; });
      if (!rows.length) { list.appendChild(h("div", { class: "empty", text: term ? "Nothing matches." : "Nothing yet. Ask Novion to build a site, an app or some code, or start a bot, and it shows up here." })); return; }
      rows.slice(0, 300).forEach(function (r) {
        var x = r.x;
        if (r.k === "a") {
          list.appendChild(h("div", { class: "item", style: "cursor:pointer", onclick: function () { if (x.conv_id) { openConv(x.conv_id); setTimeout(function () { openArtifact(x.id); }, 700); } else openArtifact(x.id); } },
            h("div", { class: "row" }, icon(CODE16_ICON[x.type] || "code"), h("div", { class: "t" }, h("b", { text: x.title || "Untitled" }), h("small", { text: (x.type || "code").toUpperCase() + " · v" + (x.version || 1) + " · " + ago(x.updated) })))));
        } else {
          list.appendChild(h("div", { class: "item" },
            h("div", { class: "row" }, icon("file"), h("div", { class: "t" }, h("b", { text: x.name || "file" }), h("small", { text: (x.mime || "file") + (x.size ? " · " + (x.size > 1048576 ? (x.size / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(x.size / 1024)) + " KB") : "") + " · " + ago(x.created) })),
              h("a", { class: "btn ghost small", href: "/api/files/" + encodeURIComponent(x.id), target: "_blank", rel: "noopener", text: "Download" }),
              x.conv_id ? h("button", { class: "btn ghost small", text: "Chat", onclick: function () { openConv(x.conv_id); } }) : null)));
        }
      });
    }
    q.addEventListener("input", paint);
    clear(wrap);
    wrap.appendChild(h("div", { class: "btnrow", style: "justify-content:space-between;align-items:flex-start" },
      h("div", null, h("h2", { text: "Code", style: "margin:0" }), h("p", { style: "color:var(--muted);margin:4px 0 0", text: "Everything Novion has written for you: sites, apps, code and files. Tap one to open it next to its chat." })),
      h("button", { class: "btn ghost small", onclick: projectsView }, icon("folder"), "Workspaces")));
    var live21 = h("div", { class: "la" }); wrap.appendChild(live21); liveApps21(live21);
    wrap.appendChild(h("div", { class: "btnrow", style: "margin-top:14px;flex-wrap:wrap;gap:8px" }, tabBtn("all", "All (" + (arts.length + files.length) + ")"), tabBtn("apps", "Sites & apps"), tabBtn("code", "Code"), tabBtn("files", "Files (" + files.length + ")"), h("div", { class: "grow" }), q));
    wrap.appendChild(list);
    paint();
  }).catch(fail);
}

// ---- menu: Projects -> Code, Tasks -> Bots (sidebar and phone tab bar)
function swapNav16(btn, label, ic, fn, on) {
  var nb = h("button", { class: "navitem" + (on ? " on" : ""), onclick: fn }, icon(ic), label);
  btn.parentNode.replaceChild(nb, btn);
}
var _renderSide16 = renderSide;
renderSide = function () {
  _renderSide16();
  try {
    var codeOn = S.view === "code" || S.view === "appdata" || S.view === "projects" || S.view === "project", botsOn = S.view === "bots" || S.view === "tasks", gotBots = false;
    Array.prototype.slice.call(el.side.querySelectorAll(".navitem")).forEach(function (n) {
      var t = String(n.textContent || "").trim();
      if (/^Projects/.test(t)) swapNav16(n, "Code", "code", function () { codeView16(); }, codeOn);
      else if (/^Tasks/.test(t)) { swapNav16(n, "Bots", "spark", botsView16, botsOn); gotBots = true; }
    });
    if (!gotBots) { var nc = el.side.querySelector(".newchat"); var bb = h("button", { class: "navitem" + (botsOn ? " on" : ""), onclick: botsView16 }, icon("spark"), "Bots"); if (nc && nc.parentNode) nc.parentNode.insertBefore(bb, nc.nextSibling); }
  } catch (e) {}
};
var _shell16 = shell;
shell = function () {
  _shell16();
  try {
    if (!el.tabs) return;
    Array.prototype.slice.call(el.tabs.children).forEach(function (b) {
      var v = b.dataset.v, nb = null;
      if (v === "projects") { nb = h("button", { onclick: function () { codeView16(); } }, icon("code"), h("span", { text: "Code" })); nb.dataset.v = "code"; }
      else if (v === "tasks") { nb = h("button", { onclick: botsView16 }, icon("spark"), h("span", { text: "Bots" })); nb.dataset.v = "bots"; }
      if (nb) el.tabs.replaceChild(nb, b);
    });
  } catch (e) {}
};

// ---- Autopilot in the side menu: every autopilot build in one place, start a new one from here.
function autopilotView16() {
  stopStream(); S.view = "autopilot"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  el.title.textContent = "Autopilot"; clear(el.dock);
  var wrap = h("div", { class: "col", style: "padding:20px 20px 40px" }, h("div", { class: "empty", text: "Loading…" }));
  clear(el.thread).appendChild(wrap);
  clearTimeout(S.apTimer16);
  api("/api/jobs?kind=build").then(function (r) {
    if (S.view !== "autopilot") return;
    var jobs = (r.jobs || []).filter(function (j) { return j.kind === "build"; });
    var live = jobs.filter(function (j) { return j.status === "running"; }), rest = jobs.filter(function (j) { return j.status !== "running"; });
    clear(wrap);
    wrap.appendChild(h("div", { style: "margin-bottom:12px" }, h("h2", { text: "Autopilot", style: "margin:0" }),
      h("p", { style: "color:var(--muted);margin:4px 0 0", text: live.length ? live.length + " running now · " + jobs.length + " builds in total" : "Give the council something to build. It works through a checklist and stops when it is done." })));
    wrap.appendChild(autopilotCard13(null, []));
    function section(title, list) {
      if (!list.length) return;
      wrap.appendChild(h("div", { style: "font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin:20px 0 8px", text: title }));
      var box = h("div", { class: "tasklist" });
      list.forEach(function (j) { box.appendChild(jobCard13(j, autopilotView16)); });
      wrap.appendChild(box);
    }
    section("Running", live);
    section("Paused, stopped and finished", rest);
    if (live.length) S.apTimer16 = setTimeout(function () { if (S.view === "autopilot" && document.visibilityState === "visible" && !document.querySelector(".overlay") && !(document.activeElement && document.activeElement.tagName === "TEXTAREA")) autopilotView16(); }, 10000);
  }).catch(fail);
}
var _renderSide16b = renderSide;
renderSide = function () {
  _renderSide16b();
  try {
    if (el.side.querySelector(".nav-ap16")) return;
    var ab = h("button", { class: "navitem nav-ap16" + (S.view === "autopilot" ? " on" : ""), onclick: autopilotView16 }, icon("refresh"), "Autopilot");
    var items = Array.prototype.slice.call(el.side.querySelectorAll(".navitem"));
    var after = items.filter(function (n) { return String(n.textContent || "").trim() === "Bots"; })[0] || items[items.length - 1];
    if (after && after.parentNode) after.parentNode.insertBefore(ab, after.nextSibling);
  } catch (e) {}
};

// ---- v17: tools live in the backend (all on, no ToolBox page); the menu shows Pipelines
try { MAIN4 = MAIN4.filter(function (p) { return p[0] !== "tools"; }); MAIN4.forEach(function (p) { if (p[0] === "bots") p[2] = "Telegram bot"; }); } catch (e) {}
try { if (typeof NAV3 !== "undefined") NAV3.forEach(function (g) { g[1] = g[1].filter(function (p) { return p[0] !== "tools"; }); }); } catch (e) {}
var _renderSide17 = renderSide;
renderSide = function () {
  _renderSide17();
  try {
    Array.prototype.slice.call(el.side.querySelectorAll(".navitem")).forEach(function (n) {
      if (/ToolBox|Pipelines/.test(n.textContent || "")) { var nb = h("button", { class: "navitem" + (S.view === "settings" && S.settingsPane === "connectors" ? " on" : ""), onclick: function () { openSettings("connectors"); } }, icon("plug"), "Pipelines"); n.parentNode.replaceChild(nb, n); }
    });
  } catch (e) {}
};


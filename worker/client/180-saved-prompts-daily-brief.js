// ------------------------------------------------------------------ saved prompts + daily brief
function promptSlug(n) { return String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function savePrompts(list) { S.settings.prompts = list; return api("/api/settings", { prompts: list }); }
function savedPromptItems(items) {
  var list = S.settings.prompts || [];
  items.push("-", { header: "SAVED PROMPTS" });
  list.forEach(function (p, i) {
    items.push({ node: h("div", { class: "mi", onclick: function () { el.input.value = p.text; el.input.focus(); grow(); closeMenu(); } }, icon("chat"), h("div", { style: "flex:1" }, h("div", { text: p.name }), h("small", { style: "color:var(--dim)", text: "/" + promptSlug(p.name) })),
      h("button", { class: "iconbtn small", title: "Delete", text: "✕", onclick: function (e) { e.stopPropagation(); var l = list.slice(); l.splice(i, 1); savePrompts(l).then(function () { toast("Deleted"); closeMenu(); }).catch(fail); } })) });
  });
  items.push({ icon: "plus", label: el.input && el.input.value.trim() ? "Save this message as a prompt" : "Save a prompt", sub: "Run it later from here or with /name", fn: function () {
    var text = (el.input && el.input.value.trim()) || prompt("Prompt text");
    if (!text) return;
    var name = prompt("Name it (you can run it with /name)", text.split(/\s+/).slice(0, 3).join(" "));
    if (!name) return;
    var l = (S.settings.prompts || []).filter(function (p) { return promptSlug(p.name) !== promptSlug(name); }).concat([{ name: name.slice(0, 40), text: text }]);
    savePrompts(l).then(function () { toast("Saved: /" + promptSlug(name)); }).catch(fail);
  } });
}
function addDailyBrief() {
  api("/api/automations/save", { name: "Daily money brief", tz: S.settings.tz || Intl.DateTimeFormat().resolvedOptions().timeZone, schedule: { kind: "daily", time: "07:00" },
    prompt: "My morning money brief, short and skimmable with links: 1) my investing portfolio (use investing_portfolio; skip if it isn't connected), 2) market news and notable price moves this week for what I sell or collect, 3) one realistic money-making move I can do today, with the numbers, 4) anything due or worth my attention today." })
    .then(function () { toast("Daily money brief set for 7:00 every morning (Settings → Automations)"); }).catch(fail);
}


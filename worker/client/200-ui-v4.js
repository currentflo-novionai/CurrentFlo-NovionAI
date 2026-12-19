// ------------------------------------------------------------------ Novion UI v4 (2026-11-30)
// Simpler settings (7 main pages + "More"), a phone settings list with a back button instead of
// a sideways-scrolling tab row, a scrollable bottom-sheet model picker with collapsed groups,
// and safe-area spacing so nothing sits under the phone's status bar.
var MAIN4 = [["general", "gear", "General"], ["models", "spark", "Models & keys"], ["account", "user", "Account & plan"], ["memory", "brain", "Memory"], ["tools", "tool", "ToolBox"], ["connectors", "plug", "Pipelines"], ["automations", "refresh", "Automations"]];
var MORE4 = [["usage", "refresh", "Usage"], ["skills", "book", "Skills"], ["lessons", "brain", "Brain"], ["secrets", "key", "Secrets"], ["activity", "book", "Activity"], ["wallet", "key", "Wallet"], ["phone", "globe", "Phone & Apple"], ["network", "plug", "Network & Tunnels"]];
var EXP4 = {};
function label4(p) { var all = MAIN4.concat(MORE4); for (var i = 0; i < all.length; i++) if (all[i][0] === p) return all[i][2]; return "Settings"; }
function settingsHome4() { openSettings(isMobile() ? "home" : "general"); }
var _openSettings3 = openSettings;
openSettings = function (pane, arg) {
  try {
    closeMenu(); closeSideMobile();
    var mob = isMobile();
    var fns = { general: paneGeneral, models: paneModels, usage: paneUsage, skills: paneSkills, phone: panePhone, network: paneNetwork, connectors: paneConnectors, tools: paneTools, automations: paneAutomations, activity: paneActivity, wallet: paneWallet, secrets: paneSecrets, memory: paneMemory, lessons: paneLessons, account: paneAccount, devices: paneComputers };
    var home = mob && (!pane || pane === "home");
    if (!home && !fns[pane]) pane = "general";
    var ov = $(".overlay.settings");
    if (!ov) {
      ov = h("div", { class: "overlay settings" });
      ov.onclick = function (e) { if (e.target === ov) closeSettings(); };
      el.nav = h("nav");
      el.shead = h("div", { class: "shead4" });
      el.pane = h("div", { class: "pane" });
      ov.appendChild(h("div", { class: "modal m4" }, el.nav, el.shead, el.pane));
      document.body.appendChild(ov);
      document.addEventListener("keydown", escClose);
    }
    S.settingsPane = home ? null : pane;
    // desktop / tablet: short sidebar
    clear(el.nav).appendChild(h("h3", { text: "Settings" }));
    var nb = function (p) { return h("button", { class: S.settingsPane === p[0] ? "on" : "", onclick: function () { openSettings(p[0]); } }, icon(p[1]), p[2]); };
    MAIN4.forEach(function (p) { el.nav.appendChild(nb(p)); });
    var inMore = MORE4.some(function (p) { return p[0] === S.settingsPane; });
    var open = S.more4 || inMore;
    el.nav.appendChild(h("button", { class: "more4", onclick: function () { S.more4 = !open; openSettings(S.settingsPane || "general"); } }, icon("dots"), open ? "Less" : "More"));
    if (open) MORE4.forEach(function (p) { el.nav.appendChild(nb(p)); });
    el.nav.appendChild(h("div", { style: "flex:1" }));
    el.nav.appendChild(h("button", { onclick: function () { closeSettings(); studioView(); } }, icon("spark"), "Your models"));
    el.nav.appendChild(h("button", { onclick: function () { closeSettings(); webView(); } }, icon("search"), "Novion Web"));
    el.nav.appendChild(h("button", { onclick: function () { ext3("https://console.novion.currentflo.com"); } }, icon("key"), "Console ↗"));
    el.nav.appendChild(h("button", { onclick: function () { ext3("https://trader.novion.currentflo.com"); } }, icon("refresh"), "Trader ↗"));
    if (!(S.user && S.user.guest)) el.nav.appendChild(h("button", { class: "signout", onclick: signOut3 }, icon("logout"), "Sign out"));
    // phone: header with back
    clear(el.shead);
    if (home) {
      el.shead.appendChild(h("b", { text: "Settings" }));
      el.shead.appendChild(h("div", { style: "flex:1" }));
      el.shead.appendChild(ib("x", "Close", closeSettings));
      clear(el.pane);
      var row = function (p) { return h("button", { class: "row4", onclick: function () { openSettings(p[0]); } }, icon(p[1]), h("span", { text: p[2] }), icon("chev", "chev4")); };
      var grp = function (title, items) { var g = h("div", { class: "grp4" }); items.forEach(function (p) { g.appendChild(row(p)); }); return h("div", null, title ? h("div", { class: "gh4", text: title }) : null, g); };
      el.pane.appendChild(grp("", MAIN4));
      el.pane.appendChild(grp("More", MORE4));
      var links = h("div", { class: "grp4" },
        h("button", { class: "row4", onclick: function () { closeSettings(); studioView(); } }, icon("spark"), h("span", { text: "Your models" }), icon("chev", "chev4")),
        h("button", { class: "row4", onclick: function () { closeSettings(); webView(); } }, icon("search"), h("span", { text: "Novion Web" }), icon("chev", "chev4")),
        h("button", { class: "row4", onclick: function () { ext3("https://console.novion.currentflo.com"); } }, icon("key"), h("span", { text: "Novion Console ↗" })),
        h("button", { class: "row4", onclick: function () { ext3("https://trader.novion.currentflo.com"); } }, icon("refresh"), h("span", { text: "Novion Trader ↗" })));
      el.pane.appendChild(h("div", null, h("div", { class: "gh4", text: "Novion" }), links));
      if (!(S.user && S.user.guest)) el.pane.appendChild(h("div", { class: "grp4" }, h("button", { class: "row4 bad4", onclick: signOut3 }, icon("logout"), h("span", { text: "Sign out" }))));
      el.pane.scrollTop = 0;
      return;
    }
    el.shead.appendChild(h("button", { class: "back4", onclick: function () { openSettings("home"); } }, icon("chev", "flip4"), "Settings"));
    el.shead.appendChild(h("div", { style: "flex:1" }));
    el.shead.appendChild(ib("x", "Close", closeSettings));
    el.pane.scrollTop = 0;
    fns[pane](arg);
  } catch (e) { _openSettings3(pane === "home" ? "general" : pane, arg); }
};
userMenu = settingsHome4;
var _renderSide3 = renderSide;
renderSide = function () {
  _renderSide3();
  try {
    var me = el.side.querySelector(".me"); if (me) me.onclick = settingsHome4;
    Array.prototype.forEach.call(el.side.querySelectorAll(".navitem"), function (b) { if (/ToolBox/.test(b.textContent)) { b.lastChild.textContent = "ToolBox & Pipelines"; } });
  } catch (e) {}
};
var _shell3 = shell;
shell = function () {
  _shell3();
  try { if (el.tabs) Array.prototype.forEach.call(el.tabs.children, function (b) { if (b.dataset.v === "settings") b.onclick = settingsHome4; }); } catch (e) {}
};

// model picker: bottom sheet on phones, groups collapsed to 4, scrolls
function pickerMenu3(anchor) {
  var cur = curModel3(), items = [], groups = {}, order = [];
  S.models.forEach(function (m) { if (!groups[m.group]) { groups[m.group] = []; order.push(m.group); } groups[m.group].push(m); });
  if (order.indexOf("Your models") > 0) { order.splice(order.indexOf("Your models"), 1); order.unshift("Your models"); }
  order.forEach(function (g) {
    items.push({ header: g });
    var list = groups[g], hasCur = list.some(function (m) { return m.id === cur; });
    var show = EXP4[g] || g === "Your models" ? list : list.slice(0, 4);
    if (!EXP4[g] && hasCur && show.every(function (m) { return m.id !== cur; })) show = show.slice(0, 3).concat(list.filter(function (m) { return m.id === cur; }));
    show.forEach(function (m) { items.push({ icon: m.provider === "studio" ? "spark" : null, label: m.label, right: m.id === cur ? icon("check") : null, fn: function () { useModel3(m.id); } }); });
    if (show.length < list.length) items.push({ label: "Show all " + list.length, keep: true, fn: function () { EXP4[g] = 1; var sc = openMenu ? openMenu.scrollTop : 0; pickerMenu3(anchor); if (openMenu) openMenu.scrollTop = sc; } });
  });
  items.push("-");
  items.push({ header: "Mode" });
  MODE_LIST.forEach(function (m) { items.push({ icon: m[3], label: m[1] + (locked(m[0]) ? " · Pro" : ""), sub: m[2], right: (S.mode || "moldav") === m[0] ? icon("check") : null, fn: function () { setMode3(m[0]); } }); });
  items.push("-");
  items.push({ icon: "plus", label: "Add models and keys", fn: function () { openSettings("models"); } });
  items.push({ icon: "spark", label: "Build your own model", fn: function () { studioView(); } });
  menu(anchor, items, "up");
  if (openMenu && isMobile()) { openMenu.classList.add("sheet4"); openMenu.style.left = ""; openMenu.style.top = ""; }
}


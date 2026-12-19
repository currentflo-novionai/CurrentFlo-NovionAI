// ------------------------------------------------------------------ state
var S = { user: null, settings: {}, convs: [], projects: [], models: [], builtins: [], features: {}, conv: null, msgs: [], artifacts: {}, art: null, artTab: "preview", streaming: null, attach: [], muted: {}, view: "chat", project: null, sideCollapsed: false };
var root = $("#app");

function boot() {
  api("/api/auth/me").then(function (r) {
    if (!r.user) return authScreen(r.google);
    return api("/api/bootstrap").then(function (b) {
      S.user = b.user; S.settings = b.settings; S.convs = b.convs; S.projects = b.projects; S.models = b.models; S.builtins = b.builtins; S.features = b.features; S.connectorsBrief = b.connectors; S.defaultModel = b.defaultModel;
      shell(); startTaskWatch();
      var q = new URLSearchParams(location.search);
      var m = location.pathname.match(/^\/c\/([\w]+)/);
      if (m) openConv(m[1]); else newChat();
      if (q.get("settings")) { history.replaceState(null, "", location.pathname); openSettings(q.get("settings")); }
      var sharedText = [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join("\n");
      var pre = q.get("prompt") || (sharedText ? "Here is something I shared from my phone:\n" + sharedText + "\n\n" : "");
      if (pre && !m) { history.replaceState(null, "", location.pathname); setTimeout(function () { if (el.input) { el.input.value = pre; el.input.focus(); grow(); } }, 80); }
    });
  }).catch(function (e) { root.textContent = "Could not load Novion: " + e.message; });
}


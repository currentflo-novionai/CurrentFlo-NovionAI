// ------------------------------------------------------------------ Novion v27 (2026-12-18): the Arcade. Play games people made, or make one.
function arcadeView27() {
  stopStream(); S.view = "arcade"; S.conv = null; closeArt(); renderSide(); closeSideMobile();
  if (location.pathname !== "/") history.pushState(null, "", "/");
  el.title.textContent = "Arcade"; clear(el.dock); paintTabs3(); ph19("arcade_opened", {});
  clear(el.thread).appendChild(h("iframe", { class: "arc27", title: "Novion Arcade", src: "/arcade?embed=1", allow: "autoplay; fullscreen; clipboard-write; web-share" }));
}
window.addEventListener("message", function (e) {
  var f = document.querySelector("iframe.arc27"), d = e.data;
  if (!f || e.origin !== location.origin || e.source !== f.contentWindow || !d || d.novionArcade !== 1) return;
  if (d.act === "full") f.classList.toggle("full", !!d.on);
  else if (d.act === "make" && d.text) { ph19("arcade_make", {}); askAbout21(String(d.text).slice(0, 2500)); }
  else if (d.act === "app" && d.id) appView21(String(d.id));
});
var _renderSide27 = renderSide;
renderSide = function () {
  _renderSide27();
  try {
    var items = Array.prototype.slice.call(el.side.querySelectorAll(".navitem")), after = items.filter(function (n) { return String(n.textContent || "").trim() === "Code"; })[0] || items[items.length - 1];
    if (after && after.parentNode) after.parentNode.insertBefore(h("button", { class: "navitem" + (S.view === "arcade" ? " on" : ""), onclick: arcadeView27 }, icon("game"), "Arcade"), after.nextSibling);
  } catch (e) {}
};
var _shell27 = shell;
shell = function () {
  var r = _shell27.apply(this, arguments);
  try { if (el.tabs) { var b = h("button", { onclick: arcadeView27 }, icon("game"), h("span", { text: "Arcade" })); b.dataset.v = "arcade"; el.tabs.insertBefore(b, el.tabs.querySelector("button[data-v='settings']")); } } catch (e) {}
  return r;
};


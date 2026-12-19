// ------------------------------------------------------------------ Novion UI v9 (2026-12-02): turquoise on black + Appearance settings
var UI9 = { accent: "logo", bg: "black", font: "serif", size: "m", dense: false, cmd: false, steps: false };
try { var _u9 = JSON.parse(localStorage.getItem("novion_ui9") || "{}"); for (var _k9 in _u9) UI9[_k9] = _u9[_k9]; } catch (e) {}
var ACC9 = { logo: ["Logo blue to cyan", "#22d3ee", "rgba(34,211,238,.13)", "#031a20", "linear-gradient(135deg,#8ec5ff,#22d3ee)"], teal: ["Turquoise", "#2dd4bf", "rgba(45,212,191,.13)", "#021210"], mint: ["Mint", "#6ee7b7", "rgba(110,231,183,.13)", "#03150d"], sky: ["Sky", "#38bdf8", "rgba(56,189,248,.13)", "#031521"], violet: ["Violet", "#a78bfa", "rgba(167,139,250,.14)", "#12091f"], amber: ["Amber", "#fbbf24", "rgba(251,191,36,.13)", "#1c1203"], rose: ["Rose", "#fb7185", "rgba(251,113,133,.13)", "#1f060b"] };
var BG9 = { black: ["#000", "#000", "#0a1018", "#101827"], soft: ["#070b14", "#050810", "#0f1626", "#162036"] };
var SIZE9 = { s: "15.5px", m: "17px", l: "19px" };
var SERIF9 = 'ui-serif,"Iowan Old Style",Georgia,Cambria,"Times New Roman",serif';
var SANS9 = 'ui-sans-serif,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
function saveUI9() { try { localStorage.setItem("novion_ui9", JSON.stringify(UI9)); } catch (e) {} }
function applyUI9() {
  var r = document.documentElement.style, a = ACC9[UI9.accent] || ACC9.teal, b = BG9[UI9.bg] || BG9.black;
  r.setProperty("--accent", a[1]); r.setProperty("--accent2", a[1]); r.setProperty("--grad", a[4] || a[1]); r.setProperty("--accentbg", a[2]); r.setProperty("--onaccent", a[3]);
  r.setProperty("--bg", b[0]); r.setProperty("--bg2", b[1]); r.setProperty("--panel", b[2]); r.setProperty("--panel2", b[3]);
  r.setProperty("--serif", UI9.font === "sans" ? SANS9 : SERIF9);
  r.setProperty("--bodysz", SIZE9[UI9.size] || SIZE9.m);
  r.setProperty("--msgm", UI9.dense ? "16px" : "26px");
  try { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", b[0]); } catch (e) {}
}
applyUI9();
window.enterSends9 = function (e) {
  if (e.key !== "Enter" || e.isComposing || isMobile()) return false;
  return UI9.cmd ? !!(e.ctrlKey || e.metaKey) : !e.shiftKey;
};

function paneLook9() {
  paneHead("Appearance", "Make Novion look and feel the way you like. Saved on this device.");
  function set(k, v) { UI9[k] = v; saveUI9(); applyUI9(); }
  var sw1 = h("div", { class: "sw9row" });
  Object.keys(ACC9).forEach(function (k) {
    var b = h("button", { class: "sw9" + (UI9.accent === k ? " on" : ""), title: ACC9[k][0], style: "background:" + (ACC9[k][4] || ACC9[k][1]) });
    b.onclick = function () { set("accent", k); Array.prototype.forEach.call(sw1.children, function (x) { x.classList.remove("on"); }); b.classList.add("on"); };
    sw1.appendChild(b);
  });
  el.pane.appendChild(field("Accent color", sw1, "Matches the Novion logo by default."));
  function pick(vals, key, onset) {
    var s = h("select", { class: "sel" }, vals.map(function (x) { return h("option", { value: x[0], text: x[1] }); }));
    s.value = String(UI9[key]); s.onchange = function () { set(key, s.value); if (onset) onset(); }; return s;
  }
  el.pane.appendChild(h("div", { class: "split" },
    field("Background", pick([["black", "Pure black"], ["soft", "Soft black"]], "bg")),
    field("Reply font", pick([["serif", "Serif (like a book)"], ["sans", "Sans (clean)"]], "font"))));
  el.pane.appendChild(h("div", { class: "split" },
    field("Text size", pick([["s", "Small"], ["m", "Medium"], ["l", "Large"]], "size")),
    field("Message spacing", pick([["false", "Comfortable"], ["true", "Compact"]], "dense"))));
  var dsel = el.pane.querySelectorAll("select"); dsel[dsel.length - 1].onchange = function () { set("dense", this.value === "true"); };
  function row(title, sub, on, fn) { return h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: title }), h("small", { text: sub })), sw(on, fn))); }
  el.pane.appendChild(h("div", { class: "sect3", text: "Typing" }));
  el.pane.appendChild(row("Send with Ctrl/Cmd + Enter", "Enter adds a new line instead of sending (desktop)", !!UI9.cmd, function (v) { set("cmd", v); }));
  el.pane.appendChild(h("div", { class: "sect3", text: "Replies" }));
  el.pane.appendChild(row("Show tool steps open", "See each step Novion takes while it works, instead of one collapsed line (applies to new replies)", !!UI9.steps, function (v) { set("steps", v); }));
  el.pane.appendChild(h("button", { class: "btn", style: "margin-top:12px", text: "Reset to defaults", onclick: function () { UI9 = { accent: "logo", bg: "black", font: "serif", size: "m", dense: false, cmd: false, steps: false }; saveUI9(); applyUI9(); paneLook9(); toast("Appearance reset"); } }));
}
MAIN4.splice(1, 0, ["look9", "spark", "Appearance"]);
var _openSettings9 = openSettings;
openSettings = function (pane, arg) {
  if (pane !== "look9") return _openSettings9(pane, arg);
  _openSettings9("general");
  S.settingsPane = "look9";
  try { Array.prototype.forEach.call(el.nav.querySelectorAll("button"), function (b) { b.classList.toggle("on", (b.textContent || "").trim() === "Appearance"); }); } catch (e) {}
  try { if (el.shead) { var t = el.shead.querySelector("b,h3,span"); if (t) t.textContent = "Appearance"; } } catch (e) {}
  paneLook9();
};

try { if (!sessionStorage.getItem("nv_sso9")) setTimeout(function () { try { sessionStorage.setItem("nv_sso9", "1"); } catch (e) {} fetch("/api/auth/sso", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", "x-requested-with": "fetch" }, body: "{}" }).then(function (r) { return r.json(); }).then(function (j) { if (j && j.changed) location.reload(); }).catch(function () {}); }, 400); } catch (e) {}


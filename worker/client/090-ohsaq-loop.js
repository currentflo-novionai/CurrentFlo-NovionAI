// ------------------------------------------------------------------ OHSAQ loop
function renderOhsaq(v, oh) {
  if (!oh || !oh.sections) return;
  var s = oh.sections;
  var rows = [["Observe", s.OBSERVE], ["Hypothesize", s.HYPOTHESES], ["Synthesize", s.SYNTHESIS], ["Act", s.ACT]].filter(function (r) { return r[1]; });
  if (!rows.length) return;
  var box = h("details", { class: "think ohsaq" }, h("summary", null, icon("chev", "chev"), h("span", { text: "OHSAQ loop" })),
    h("div", { class: "tx" }, rows.map(function (r) { return h("div", { class: "oh-row" }, h("b", { text: r[0] }), h("div", { text: r[1].slice(0, 900) })); })));
  v.extrasTop.insertBefore(box, v.extrasTop.firstChild);
}
// v19: the file Novion is writing right now: its name, how many lines so far, and the newest ones. Gone as soon as the file is saved.
function liveCode19(v, ev) {
  if (!v.live19) {
    v.live19 = h("div", { class: "livecode", "aria-hidden": "true" }, h("div", { class: "lc-h" }, h("span", { class: "lc-f" }), h("span", { class: "lc-n" })), h("pre"));
    v.root.insertBefore(v.live19, v.body.nextSibling); v.root.classList.add("writing19");
  }
  var f = ev.file || "the code";
  v.live19.querySelector(".lc-f").textContent = f;
  v.live19.querySelector(".lc-n").textContent = (ev.n > 1 ? "file " + ev.n + " · " : "") + ev.lines + (ev.lines === 1 ? " line" : " lines");
  if (ev.tail) v.live19.querySelector("pre").textContent = ev.tail;
  setStatus(v, "Writing " + f + "…");
}
function liveEnd19(v) { if (v && v.live19) { if (v.live19.parentNode) v.live19.parentNode.removeChild(v.live19); v.live19 = null; v.root.classList.remove("writing19"); } }
function setStatus(v, text) {
  if (!v.status) { v.status = h("div", { class: "live-status" }, h("span", { class: "dot run" }), h("span", { class: "ls-t" })); v.root.insertBefore(v.status, v.body); }
  v.status.lastChild.textContent = text;
  scrollEnd();
}

// ------------------------------------------------------------------ Novion v20 (2026-12-16): real examples to play on the front door, and Remix
function examples20(box) {
  fetch("/api/public/examples").then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
    var list = (r && r.examples) || []; if (!list.length || !document.body.contains(box)) return;
    box.appendChild(h("h2", { text: "Made with Novion. Tap one to try it." }));
    box.appendChild(h("div", { class: "fd-row" }, list.map(function (x) {
      return h("button", { class: "fd-card", onclick: function () { viewer20(x, "front_door"); } },
        x.image ? h("img", { src: x.image, alt: "", loading: "lazy", width: "240", height: "126" }) : h("span", { class: "fd-noimg" }, icon("globe")),
        h("b", { text: x.title }), x.blurb ? h("small", { text: x.blurb }) : null);
    })));
    box.appendChild(h("a", { class: "fd-all", href: "/arcade", text: "Play in the Arcade" }));
    box.appendChild(h("a", { class: "fd-all fd-cm", href: "/explore", text: "See all apps" }));
    box.hidden = false;
  }).catch(function () {});
}
// Full-screen: the app running, and one box underneath to change it.
function viewer20(x, from) {
  ph19("example_opened", { title: x.title, from: from });
  var last = document.activeElement, busy = false, gone = false;
  var inp = h("input", { class: "v20-in", maxlength: "2000", placeholder: "What should change?", "aria-label": "What should change?", autocomplete: "off", value: x.change || null });
  var go = h("button", { class: "btn", text: "Remix it" }), errE = h("div", { class: "v20-err", role: "alert" });
  function close(viaBack) { if (gone) return; gone = true; document.removeEventListener("keydown", key); window.removeEventListener("popstate", back, true); box.remove(); if (!viaBack && history.state && history.state.v20) history.back(); if (last && last.focus) last.focus(); }
  function back(e) { e.stopImmediatePropagation(); close(true); }
  function key(e) { if (e.key === "Escape") close(); }
  function start() {
    if (busy) return; busy = true; go.disabled = true; go.textContent = "Copying…"; errE.textContent = "";
    var text = inp.value.trim();
    api("/api/auth/guest", {}).then(function () { return api("/api/remix", { token: x.token }); }).then(function (r) {
      ph19("remix_started", { title: x.title, from: from, with_change: !!text });
      gone = true; document.removeEventListener("keydown", key); window.removeEventListener("popstate", back, true); box.remove();
      history.replaceState(null, "", "/c/" + r.conv_id); boot(); remixReady20(r, text, 0);
    }).catch(function (e) { busy = false; go.disabled = false; go.textContent = "Remix it"; errE.textContent = e.message; });
  }
  go.onclick = start;
  inp.onkeydown = function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); start(); } };
  var box = h("div", { class: "v20", role: "dialog", "aria-modal": "true", "aria-label": x.title },
    h("div", { class: "v20-top" }, h("b", { text: x.title }), h("button", { class: "btn ghost small", text: "Close", onclick: function () { close(); } })),
    h("iframe", { class: "v20-f", title: x.title, src: "/p/" + x.token + "?embed=1" }),
    h("div", { class: "v20-bot" }, h("div", { class: "v20-row" }, inp, go), errE, h("p", { class: "v20-n" }, "Makes your own copy. Free, no account needed. By starting you agree to the ", h("a", { href: "/terms", target: "_blank", text: "Terms" }), " and ", h("a", { href: "/privacy", target: "_blank", text: "Privacy Policy" }), ".")));
  document.body.appendChild(box);
  try { history.pushState({ v20: 1 }, "", location.pathname); } catch (e) {}
  window.addEventListener("popstate", back, true); document.addEventListener("keydown", key);
}
// After a remix: wait for the copied chat, then send the change (or show the copy).
function remixReady20(r, text, n) {
  if (n > 150) return;
  if (S.user && S.conv && S.conv.id === r.conv_id && el.input && document.body.contains(el.input) && !S.streaming) {
    if (text) { el.input.value = text; submit(); } else if (S.artifacts[r.artifact_id] && window.innerWidth > 860) openArtifact(r.artifact_id); else if (window.innerWidth > 860) el.input.focus();
    return;
  }
  setTimeout(function () { remixReady20(r, text, n + 1); }, 120);
}
// A Remix link opened by someone who is already signed in (or who just signed in).
// v22: a link can bring the change along (/?remix=...&change=Use my prices). It is typed in for the visitor, never sent for them.
function change22(q) { return String(q.get("change") || "").replace(/\s+/g, " ").trim().slice(0, 300); }
function fill22(id, text, n) { if (!text || n > 150) return; if (S.conv && S.conv.id === id && el.input && document.body.contains(el.input) && !S.streaming) { el.input.value = text; el.input.dispatchEvent(new Event("input", { bubbles: true })); return; } setTimeout(function () { fill22(id, text, n + 1); }, 120); }
function remixLink20() {
  var rx = new URLSearchParams(location.search).get("remix"), ch22 = change22(new URLSearchParams(location.search));
  if (!/^[0-9a-f]{24}$/.test(rx || "") || !S.user) return;
  history.replaceState(null, "", "/");
  api("/api/remix", { token: rx }).then(function (r) { ph19("remix_started", { title: r.title, from: "link", with_change: false }); S.convs.unshift({ id: r.conv_id, title: "Remix: " + r.title, updated: Date.now() }); openConv(r.conv_id); fill22(r.conv_id, ch22, 0); }).catch(fail);
}
function firstSend19(n) {
  if (!S.first19 || n > 100) return;
  if (S.user && el.input && document.body.contains(el.input) && !S.streaming) { var t = S.first19; S.first19 = null; el.input.value = t; submit(); return; }
  setTimeout(function () { firstSend19(n + 1); }, 120);
}

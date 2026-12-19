// ------------------------------------------------------------------ Front door (v19, 2026-12-16)
// Signed out on the home address: one box, "What do you want to build?". Sending it opens a guest session and starts the work.
// People who have signed in on this browser before, sign-up links, and links to a chat go straight to the form.
var FRONT19 = [
  ["Make a game", "Build a Snake game with levels and a world leaderboard where players enter their initials."],
  ["Make a website", "Build a one-page website for a neighborhood coffee shop called Corner Cup, with a menu, opening hours and an order form that sends me each order."],
  ["Play with friends", "Build a two-player Connect Four I can play live with a friend by sending them a link."],
  ["Write a script", "Write a Python script that finds duplicate files in a folder by their contents, then test it."],
  ["Explain with a chart", "Explain how compound interest works, with a chart of $100 a month over 30 years at 5%."]
];
function ph19(ev, pr) { try { if (window.posthog) window.posthog.capture(ev, pr || {}); } catch (e) {} }
var _authF = authScreen;
authScreen = function (googleOn) {
  var q = new URLSearchParams(location.search), known = false;
  try { known = localStorage.getItem("nv_known") === "1"; } catch (e) {}
  var straight = known || q.get("signup") || q.get("auth_error") || q.get("signin") || q.get("checkout") || q.get("plans") || location.pathname !== "/";
  _authF(googleOn);
  if (straight) return;
  var form = root.querySelector(".auth"); if (!form) return;
  var box = h("textarea", { class: "fd-in", rows: "2", maxlength: "4000", placeholder: "A game, a website, a script, a question…", "aria-label": "What do you want to build?" });
  var errF = h("div", { class: "err", role: "alert" }), busy = false, via = "typed";
  var go = h("button", { class: "fd-go", title: "Start", "aria-label": "Start" }, icon("send"));
  function size() { box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight, 180) + "px"; go.disabled = busy || !box.value.trim(); }
  function start() {
    var text = box.value.trim(); if (!text || busy) return;
    busy = true; size(); errF.textContent = ""; go.classList.add("busy");
    api("/api/auth/guest", {}).then(function () { ph19("front_door_started", { via: via }); S.first19 = text; boot(); firstSend19(0); })
      .catch(function (e) { busy = false; go.classList.remove("busy"); size(); errF.textContent = e.message; });
  }
  function toForm(up) { front.remove(); root.appendChild(form); if (up) { var a = Array.prototype.slice.call(form.querySelectorAll("a")).filter(function (x) { return /Create an account/.test(x.textContent); })[0]; if (a) a.click(); } var em = form.querySelector('input[type="email"]'); if (em) em.focus(); }
  box.oninput = function () { via = "typed"; size(); };
  box.onkeydown = function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); start(); } };
  go.onclick = start;
  var exBox20 = h("section", { class: "fd-ex", hidden: true, "aria-label": "Made with Novion" });
  var front = h("div", { class: "front" },
    h("div", { class: "fd-top" }, h("div", { class: "fd-brand" }, logo(), h("b", { text: "Novion" })), h("div", { class: "fd-acct" },
      h("a", { class: "btn ghost small fd-x fd-c", href: "/community", text: "Community" }),
      h("a", { class: "btn ghost small fd-x", href: "/explore", text: "Explore" }),
      h("button", { class: "btn ghost small", text: "Sign in", onclick: function () { toForm(false); } }),
      h("button", { class: "btn small", text: "Sign up", onclick: function () { toForm(true); } }))),
    h("div", { class: "fd-mid" },
      h("h1", { text: "What do you want to build?" }),
      h("p", { class: "fd-sub", text: "Say it in plain words. Novion builds it, runs it and puts it online. Forms, leaderboards and multiplayer work from the start." }),
      h("div", { class: "fd-box" }, box, go),
      errF,
      h("div", { class: "fd-chips" }, FRONT19.map(function (c) { return h("button", { class: "pillbtn", text: c[0], onclick: function () { box.value = c[1]; via = "example"; size(); box.focus(); } }); })),
      h("p", { class: "fd-note", text: "Free to try, no account needed. Guest chats stay on this browser until you make an account." }),
      exBox20),
    h("div", { class: "fd-foot" }, h("span", null, "By starting you agree to the ", h("a", { href: "/terms", target: "_blank", text: "Terms" }), " and ", h("a", { href: "/privacy", target: "_blank", text: "Privacy Policy" }), "."), h("a", { href: "/pricing", text: "Pricing" })));
  form.remove(); // taken out, not hidden: two copies of the logo share one gradient, and a hidden one blanks the other
  root.appendChild(front);
  box.value = q.get("prompt") || ""; size();
  if (window.innerWidth > 860 && !q.get("remix")) box.focus();
  examples20(exBox20);
  var rx = q.get("remix");
  if (/^[0-9a-f]{24}$/.test(rx || "")) fetch("/p/" + rx + ".json").then(function (r) { return r.ok ? r.json() : null; }).then(function (a) {
    if (a) viewer20({ token: rx, title: a.title, change: change22(q) }, "link"); else errF.textContent = "That app isn't shared anymore. Start your own below.";
  }).catch(function () {});
};


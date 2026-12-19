// ------------------------------------------------------------------ auth
function authScreen(googleOn) {
  var mode = /[?&]signup=/.test(location.search) ? "signup" : "signin", errEl = h("div", { class: "err" });
  var email = h("input", { class: "inp", type: "email", placeholder: "Email", autocomplete: "email" });
  var pass = h("input", { class: "inp", type: "password", placeholder: "Password", autocomplete: mode === "signin" ? "current-password" : "new-password" });
  var go = h("button", { class: "btn", text: mode === "signin" ? "Sign in" : "Create account" });
  var authTag = h("p", { text: mode === "signin" ? "The orchestra you always needed." : "Create your free account. No card needed." });
  var gbtn = h("button", { class: "btn ghost", text: "Continue with Google", onclick: function () { location.href = "/api/auth/google"; } });
  var gor = h("div", { class: "or", text: "or" });
  if (!googleOn) { gbtn.style.display = "none"; gor.style.display = "none"; } // v19: no dead button while Google sign-in isn't set up
  var qerr = new URLSearchParams(location.search).get("auth_error");
  if (qerr) { errEl.textContent = qerr; history.replaceState(null, "", "/"); }
  var flip = h("a", { href: "#", text: mode === "signin" ? "New here? Create an account" : "Have an account? Sign in" });
  flip.onclick = function (e) { e.preventDefault(); mode = mode === "signin" ? "signup" : "signin"; go.textContent = mode === "signin" ? "Sign in" : "Create account"; flip.textContent = mode === "signin" ? "New here? Create an account" : "Have an account? Sign in"; authTag.textContent = mode === "signin" ? "The orchestra you always needed." : "Create your free account. No card needed."; };
  var code2 = null;
  function submit() { errEl.textContent = ""; go.disabled = true; var pl = { email: email.value, password: pass.value }; if (code2 && mode === "signin") pl.code = code2.value; api("/api/auth/" + (mode === "signin" ? "login" : "signup"), pl).then(function (r) { if (r && r.need_2fa) { go.disabled = false; if (!code2) { code2 = h("input", { class: "inp", placeholder: "6-digit code or recovery code", autocomplete: "one-time-code" }); code2.onkeydown = function (e) { if (e.key === "Enter") submit(); }; go.parentNode.insertBefore(code2, go); } errEl.textContent = "Enter the code from your authenticator app."; code2.focus(); return; } location.reload(); }).catch(function (e) { errEl.textContent = e.message; go.disabled = false; }); }
  go.onclick = submit; pass.onkeydown = function (e) { if (e.key === "Enter") submit(); };
  clear(root).appendChild(h("div", { class: "auth" }, h("div", { class: "box" },
    logo(), h("h1", { text: "Novion" }), authTag,
    gbtn, gor,
    email, pass, go, errEl, h("div", { style: "font-size:13px" }, flip),
    h("div", { class: "or", text: "or" }),
    h("button", { class: "btn ghost", text: "Continue as guest", onclick: function () { api("/api/auth/guest", {}).then(function () { location.reload(); }).catch(fail); } }),
    h("p", { style: "font-size:12px;margin-top:14px", text: "Guest data stays on this browser. Create an account any time from Settings to keep it." }),
    h("p", { style: "font-size:12px;margin-top:6px;color:var(--dim)" }, "By continuing you agree to the ", h("a", { href: "/terms", target: "_blank", text: "Terms" }), " and ", h("a", { href: "/privacy", target: "_blank", text: "Privacy Policy" }), "."),
    h("div", { style: "font-size:13px;margin-top:10px;display:flex;gap:16px;justify-content:center" }, h("a", { href: "/pricing", text: "Pricing" }), h("a", { href: "/privacy", text: "Privacy" }), h("a", { href: "/terms", text: "Terms" }))
  )));
}


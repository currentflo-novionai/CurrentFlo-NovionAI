// ------------------------------------------------------------------ Forgot password (2026-12-06)
function resetScreenR(token) {
  var msg = h("div", { class: "err" });
  var p1 = h("input", { class: "inp", type: "password", placeholder: "New password (8+ characters)", autocomplete: "new-password" });
  var p2 = h("input", { class: "inp", type: "password", placeholder: "Type it again", autocomplete: "new-password" });
  var go = h("button", { class: "btn", text: "Save new password" });
  function save() {
    if (p1.value !== p2.value) { msg.textContent = "The two passwords don't match."; return; }
    msg.textContent = ""; go.disabled = true;
    api("/api/auth/reset", { token: token, password: p1.value }).then(function () { location.replace("/"); }).catch(function (e) { msg.textContent = e.message; go.disabled = false; });
  }
  go.onclick = save; p2.onkeydown = function (e) { if (e.key === "Enter") save(); };
  clear(root).appendChild(h("div", { class: "auth" }, h("div", { class: "box" }, logo(), h("h1", { text: "New password" }), p1, p2, go, msg,
    h("div", { style: "font-size:13px" }, h("a", { href: "/", text: "Back to sign in" })))));
}
var _authScreenR = authScreen;
authScreen = function (googleOn) {
  _authScreenR(googleOn);
  var err0 = root.querySelector(".auth .err"), email = root.querySelector('.auth input[type="email"]');
  if (!err0 || !email) return;
  var note = h("div", { style: "font-size:13px" });
  var link = h("a", { href: "#", text: "Forgot password?" });
  var busy = false;
  link.onclick = function (e) {
    e.preventDefault();
    if (!email.value.trim()) { note.textContent = "Type your email above, then press Forgot password again."; email.focus(); return; }
    if (busy) return;
    busy = true; note.textContent = "Sending...";
    api("/api/auth/forgot", { email: email.value }).then(function (r) { note.textContent = r.message; busy = false; }).catch(function (x) { note.textContent = x.message; busy = false; });
  };
  var wrap = h("div", { style: "font-size:13px" }, link);
  err0.parentNode.insertBefore(wrap, err0);
  err0.parentNode.insertBefore(note, err0);
};
var _bootR = boot;
boot = function () {
  if (location.pathname === "/reset" && location.hash.length > 20) return resetScreenR(location.hash.slice(1));
  _bootR();
};

function drawQr(box, text) {
  function go() { try { box.setAttribute("style", "background:#fff;padding:10px;border-radius:12px;display:inline-block;margin:6px 0"); new QRCode(box, { text: text, width: 176, height: 176 }); } catch (e) {} }
  if (window.QRCode) return go();
  var s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"; s.onload = go; document.head.appendChild(s);
}
function twoFactorSection() {
  if (!S.user || S.user.guest) return;
  var sec = h("div", { style: "margin-top:26px" }, h("h3", { text: "Two-step verification", style: "margin:0 0 8px" }));
  el.pane.appendChild(sec);
  function reset() { while (sec.childNodes.length > 1) sec.removeChild(sec.lastChild); }
  function showCodes(list) {
    reset();
    sec.appendChild(h("p", { class: "sub", text: "Save these recovery codes somewhere safe. Each one works once if you lose your phone. They won't be shown again." }));
    sec.appendChild(h("pre", { text: list.join("\n"), style: "font-size:15px;line-height:1.7" }));
    sec.appendChild(h("button", { class: "btn", text: "Copy codes", onclick: function () { try { navigator.clipboard.writeText(list.join("\n")); toast("Copied"); } catch (e) {} } }));
    sec.appendChild(h("button", { class: "btn ghost", text: "Done", style: "margin-left:8px", onclick: draw }));
  }
  function setup(r) {
    reset();
    sec.appendChild(h("p", { class: "sub", text: "1. Scan this with your authenticator app (Google Authenticator, Authy, 1Password or Apple Passwords). On this phone, tap the link instead, or type the key." }));
    var qr = h("div"); sec.appendChild(qr); drawQr(qr, r.uri);
    sec.appendChild(h("p", null, h("a", { href: r.uri, text: "Open in my authenticator app" })));
    sec.appendChild(h("p", { style: "font-family:ui-monospace,monospace;word-break:break-all;font-size:14px", text: r.secret.replace(/(.{4})/g, "$1 ").trim() }));
    var c = h("input", { class: "inp", placeholder: "6-digit code", autocomplete: "one-time-code", inputmode: "numeric" });
    sec.appendChild(field("2. Enter the code it shows", c));
    sec.appendChild(h("button", { class: "btn", text: "Turn on", onclick: function () { api("/api/account/2fa/enable", { code: c.value }).then(function (x) { toast("Two-step verification is on"); showCodes(x.recovery); }).catch(fail); } }));
    sec.appendChild(h("button", { class: "btn ghost", text: "Cancel", style: "margin-left:8px", onclick: draw }));
  }
  function draw() {
    reset();
    api("/api/account/2fa").then(function (s) {
      if (s.enabled) {
        sec.appendChild(h("p", { class: "sub", text: "On. Signing in with your password also asks for a code from your authenticator app. Recovery codes left: " + s.recovery_left + "." }));
        var c = h("input", { class: "inp", placeholder: "Current code or a recovery code", autocomplete: "one-time-code" });
        sec.appendChild(field("Code", c));
        sec.appendChild(h("button", { class: "btn ghost", text: "New recovery codes", onclick: function () { api("/api/account/2fa/recovery", { code: c.value }).then(function (r) { showCodes(r.recovery); }).catch(fail); } }));
        sec.appendChild(h("button", { class: "btn ghost", text: "Turn off", style: "margin-left:8px", onclick: function () { if (!confirm("Turn off two-step verification?")) return; api("/api/account/2fa/disable", { code: c.value }).then(function () { toast("Two-step verification is off"); draw(); }).catch(fail); } }));
      } else {
        sec.appendChild(h("p", { class: "sub", text: "Add a second lock. After your password, Novion asks for a 6-digit code from an authenticator app on your phone." }));
        sec.appendChild(h("button", { class: "btn", text: "Set up two-step verification", onclick: function () { api("/api/account/2fa/setup", {}).then(setup).catch(fail); } }));
      }
    }).catch(function () {});
  }
  draw();
}

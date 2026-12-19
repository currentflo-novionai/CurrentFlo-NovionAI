// ------------------------------------------------------------------ modal helpers
function modalSimple(title, body, okText, onOk) {
  var ov = h("div", { class: "overlay" });
  function close() { ov.remove(); }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  ov.appendChild(h("div", { class: "modal", style: "height:auto;max-width:540px;flex-direction:column" }, h("div", { class: "pane" }, h("h2", { text: title, style: "margin-bottom:18px" }), body, h("div", { class: "btnrow", style: "justify-content:flex-end" }, h("button", { class: "btn ghost", text: "Cancel", onclick: close }), h("button", { class: "btn", text: okText, onclick: function () { onOk(close); } })))));
  document.body.appendChild(ov);
}


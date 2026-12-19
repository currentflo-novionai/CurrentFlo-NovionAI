// ------------------------------------------------------------------ Novion v22 (2026-12-16): every app gets a name, a link worth sharing and a place in Explore
function embed22(id, url) { var h0 = (PUBX20[id] || {}).home, m = h0 && h0.qr && h0.qr.match(/\/p\/([0-9a-f]{24})\//); return m ? location.origin + "/p/" + m[1] + "?embed=1" : url + "?embed=1"; }
function shareSheet22(id, fresh) {
  closeMenu();
  var last = document.activeElement, ov = h("div", { class: "overlay sh22" }), pane = h("div", { class: "pane" }, h("div", { class: "empty", text: "Loading…" }));
  function close() { document.removeEventListener("keydown", key); ov.remove(); if (last && last.focus) last.focus(); }
  function key(e) { if (e.key === "Escape") close(); }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  ov.appendChild(h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "Share" }, pane));
  document.body.appendChild(ov); document.addEventListener("keydown", key);
  api("/api/publish/" + encodeURIComponent(id)).then(function (r) { PUBX20[id] = r; if (!r.home || !r.url) throw new Error("Publish this app first."); PUB15[id] = r.url; paint(r.home); }).catch(function (e) { clear(pane).appendChild(h("div", { class: "empty", text: e.message })); });
  function paint(d) {
    var title = h("input", { class: "inp", id: "sh-n", maxlength: "60", value: d.title || (S.art && S.art.id === id ? S.art.title : "") }), slug = h("input", { id: "sh-s", maxlength: "40", value: d.slug, autocapitalize: "none", autocorrect: "off", spellcheck: "false" }),
      blurb = h("input", { class: "inp", id: "sh-b", maxlength: "110", value: d.blurb, placeholder: "What does it do, in one line?" }), maker = h("input", { class: "inp", id: "sh-m", maxlength: "40", value: d.maker, placeholder: "Your name or business (optional)" }),
      cat = h("select", { class: "inp", id: "sh-c" }, h("option", { value: "", text: "Pick one" }), d.cats.map(function (c) { return h("option", { value: c[0], text: c[1] }); })), list = h("input", { type: "checkbox" }), msg = h("div", { class: "err", role: "alert" }), save = h("button", { class: "btn", text: "Save" });
    if (!title.value) api("/api/artifacts/" + encodeURIComponent(id)).then(function (x) { if (!title.value && x.artifact) title.value = x.artifact.title; }).catch(function () {});
    cat.value = d.cat; list.checked = d.state === "on"; var more = h("div", { class: "sh-more", hidden: !list.checked });
    list.onchange = function () { more.hidden = !list.checked; save.textContent = list.checked && d.state !== "on" ? "Save and put in Explore" : "Save"; };
    function f(id0, label, x, hint) { return h("div", { class: "field" }, h("label", { for: id0, text: label }), x, hint ? h("small", { class: "la-mut", text: hint }) : null); }
    function go(url) { if (navigator.share && matchMedia("(pointer:coarse)").matches) navigator.share({ title: title.value, url: url }).catch(function () {}); else { copy(url); } }
    save.onclick = function () {
      save.disabled = true; msg.textContent = ""; var was = save.textContent; save.textContent = list.checked ? "Checking…" : "Saving…";
      api("/api/publish/home", { artifact_id: id, title: title.value, slug: slug.value, blurb: blurb.value, maker: maker.value, cat: cat.value, list: list.checked }).then(function (n) {
        if (list.checked && d.state !== "on") ph19("listed_in_explore", { cat: cat.value }); PUB15[id] = n.url; if (PUBX20[id]) PUBX20[id].home = n; toast(n.listed && d.state !== "on" ? (/^(games|friends)$/.test(cat.value) ? "It's in the Arcade" : "It's in Explore") : "Saved"); paint(n); if (S.view === "appdata" && S.app21 === id) appView21(id);
      }).catch(function (e) { save.disabled = false; save.textContent = was; msg.textContent = e.message; api("/api/publish/" + encodeURIComponent(id)).then(function (r) { if (r.home) { PUB15[id] = r.url; PUBX20[id] = r; d.slug = r.home.slug; } }).catch(function () {}); });
    };
    clear(pane);
    add(pane, [h("button", { class: "iconbtn x", title: "Close", "aria-label": "Close", onclick: close }, icon("x")), h("h2", { text: fresh ? "It's live" : "Share" }),
      h("div", { class: "sh-top" }, h("img", { src: d.qr, width: "112", height: "112", alt: "QR code that opens this app" }), h("div", null, h("a", { class: "sh-u", href: d.url, target: "_blank", rel: "noopener", text: d.url.replace(/^https?:\/\//, "") }),
        h("div", { class: "btnrow" }, h("button", { class: "btn small", text: navigator.share && matchMedia("(pointer:coarse)").matches ? "Share link" : "Copy link", onclick: function () { go(d.url); } }), h("a", { class: "btn ghost small", href: d.qr + "?save=1", text: "Save QR code" })))),
      h("p", { class: "la-mut", text: "The link always shows your latest version. Print the QR code for a table, a window or a flyer." }),
      f("sh-n", "Name", title), f("sh-s", "Address", h("div", { class: "sh-a" }, h("span", { text: "/a/" }), slug), "Old addresses keep working if you change it."),
      h("label", { class: "la-sw" }, h("span", null, h("b", { text: "Put it in Explore" }), h("small", { text: "Novion's public gallery. Anyone can find it there and on search engines. Games also go in the Arcade." })), list),
      d.reason && d.state !== "on" ? h("div", { class: "la-err" }, h("span", { text: d.reason })) : null, more, msg, h("div", { class: "btnrow sh-go" }, save)]);
    if (d.guest) { add(more, h("div", { class: "la-err ok" }, h("span", { text: "Explore needs a free account, so you can manage your listing later." }), h("button", { class: "btn small", text: "Create account", onclick: function () { close(); openSettings("account"); } }))); }
    add(more, [f("sh-b", "One line about it", blurb), f("sh-c", "Category", cat), f("sh-m", "Made by", maker)]);
    if (d.state === "on" && d.slug && !d.guest) { var cbox = h("div", { class: "sh-com" }); pane.insertBefore(cbox, msg); comm26(cbox, d); }
  }
}
// v26: a listed app's Community box in the Share window: maker name, maker's note and a link to its Community page.
function comm26(box, d) {
  add(box, h("small", { class: "la-mut", text: "Loading the Community\u2026" }));
  api("/api/community/sheet", { slug: d.slug }).then(function (c) {
    clear(box);
    var head = h("div", { class: "sh-ch" }, h("b", { text: "In the Community" }), h("a", { href: c.page, target: "_blank", rel: "noopener", text: c.comments ? c.comments + (c.comments === 1 ? " comment" : " comments") + " \u2192" : "Open its page \u2192" }));
    var note = h("textarea", { class: "inp", maxlength: "600", rows: "3", placeholder: "Maker's note: how you made it, or what to try first", "aria-label": "Maker's note", value: c.story || "" });
    var nm = h("small", { class: "la-mut", role: "status" }), ns = h("button", { class: "btn ghost small", text: "Save note" });
    ns.onclick = function () { ns.disabled = true; nm.textContent = ""; api("/api/community/story", { slug: d.slug, story: note.value }).then(function () { ns.disabled = false; nm.textContent = "Saved. It shows on the project's page."; }).catch(function (e) { ns.disabled = false; nm.textContent = e.message; }); };
    var who;
    if (c.handle) who = h("p", { class: "la-mut" }, "On your maker page: ", h("a", { href: "/community/by/" + c.handle, target: "_blank", rel: "noopener", text: "@" + c.handle }));
    else {
      var hd = h("input", { class: "inp", maxlength: "24", placeholder: "Maker name, like river-games", autocapitalize: "none", autocorrect: "off", spellcheck: "false", "aria-label": "Maker name" }), hm = h("small", { class: "la-mut", role: "alert" }), hb = h("button", { class: "btn small", text: "Make my page" });
      hb.onclick = function () { hb.disabled = true; hm.textContent = ""; api("/api/community/me", { handle: hd.value, name: d.maker || "" }).then(function () { ph19("maker_page_made", {}); comm26(clear(box), d); }).catch(function (e) { hb.disabled = false; hm.textContent = e.message; }); };
      who = h("div", null, h("p", { class: "la-mut", text: "Get a maker page, so your projects show up together and people can find more of your work." }), h("div", { class: "sh-row" }, hd, hb), hm);
    }
    add(box, [head, who, note, h("div", { class: "sh-row" }, ns, nm)]);
  }).catch(function () { clear(box); });
}
var _shellF = shell;
shell = function () { var r = _shellF.apply(this, arguments); try { if (S.user && !S.user.guest) localStorage.setItem("nv_known", "1"); } catch (e) {} document.title = "Novion"; setTimeout(function () { remixLink20(); appLink21(); }, 0); return r; };

P.game = "M7 7h10a5 5 0 015 5v1.5a3.5 3.5 0 01-6.3 2.1L15 15H9l-.7.6A3.5 3.5 0 012 13.5V12a5 5 0 015-5zM7 10v3M5.5 11.5h3M15.5 10.5h.01M17.8 12.5h.01";

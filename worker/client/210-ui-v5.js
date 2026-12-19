// ------------------------------------------------------------------ Novion UI v5 (2026-11-30)
// Ensemble by default: 2-3 helper models think first, the model you pick writes the answer.
try { S.ensemble = localStorage.getItem("novion_ensemble") !== "0"; } catch (e) { S.ensemble = true; }
function ensOn5() { return S.ensemble !== false && !/^studio:/.test(curModel3() || ""); }
function setEnsemble5(on) { S.ensemble = !!on; try { localStorage.setItem("novion_ensemble", on ? "1" : "0"); } catch (e) {} paintPickers3(); }
function paintPickers3() {
  Array.prototype.forEach.call(document.querySelectorAll(".pillbtn.picker"), function (b) {
    var id = curModel3(), md = modeInfo(S.mode || "moldav"), ens = ensOn5();
    clear(b);
    b.classList.toggle("ens5", ens || /^studio:/.test(id));
    b.appendChild(icon(ens || /^studio:/.test(id) ? "spark" : md[3]));
    if (ens) b.appendChild(h("span", { class: "pk-e", text: "Ensemble" }));
    b.appendChild(h("span", { class: "pk-m", text: (ens ? "· " : "") + modelLabel3(id) }));
    b.appendChild(h("span", { class: "pk-d", text: " · " + md[1] }));
    b.appendChild(icon("chev", "chevdown"));
  });
}
function pickerMenu3(anchor) {
  var cur = curModel3(), items = [], groups = {}, order = [], studio = /^studio:/.test(cur), on = S.ensemble !== false;
  var sw5 = h("span", { class: "sw5" + (on ? " on" : "") });
  items.push({ header: "How Novion answers" });
  items.push({ icon: "spark", label: on ? "Ensemble: on" : "Ensemble: off", sub: studio ? "Your own model is picked; it runs its own way." : on ? "2–3 models think it through first, then the model below writes the answer." : "One model answers alone. Faster, uses fewer free calls.", right: sw5, keep: true, fn: function () { setEnsemble5(!on); var sc = openMenu ? openMenu.scrollTop : 0; pickerMenu3(anchor); if (openMenu) openMenu.scrollTop = sc; } });
  items.push("-");
  S.models.forEach(function (m) { if (!groups[m.group]) { groups[m.group] = []; order.push(m.group); } groups[m.group].push(m); });
  if (order.indexOf("Your models") > 0) { order.splice(order.indexOf("Your models"), 1); order.unshift("Your models"); }
  order.forEach(function (g) {
    items.push({ header: g === "Your models" ? g : (on ? g + " · writes the answer" : g) });
    var list = groups[g], hasCur = list.some(function (m) { return m.id === cur; });
    var show = EXP4[g] || g === "Your models" ? list : list.slice(0, 4);
    if (!EXP4[g] && hasCur && show.every(function (m) { return m.id !== cur; })) show = show.slice(0, 3).concat(list.filter(function (m) { return m.id === cur; }));
    show.forEach(function (m) { items.push({ icon: m.provider === "studio" ? "spark" : null, label: m.label, right: m.id === cur ? icon("check") : null, fn: function () { useModel3(m.id); } }); });
    if (show.length < list.length) items.push({ label: "Show all " + list.length, keep: true, fn: function () { EXP4[g] = 1; var sc = openMenu ? openMenu.scrollTop : 0; pickerMenu3(anchor); if (openMenu) openMenu.scrollTop = sc; } });
  });
  items.push("-");
  items.push({ header: "Mode" });
  MODE_LIST.forEach(function (m) { items.push({ icon: m[3], label: m[1] + (locked(m[0]) ? " · Pro" : ""), sub: m[2], right: (S.mode || "moldav") === m[0] ? icon("check") : null, fn: function () { setMode3(m[0]); } }); });
  items.push("-");
  items.push({ icon: "plus", label: "Add models and keys", fn: function () { openSettings("models"); } });
  items.push({ icon: "spark", label: "Build your own model or ensemble", fn: function () { studioView(); } });
  menu(anchor, items, "up");
  if (openMenu && isMobile()) { openMenu.classList.add("sheet4"); openMenu.style.left = ""; openMenu.style.top = ""; }
}

// ---- ui6: hands-free voice calls with Novion, and the Bots settings pane (Telegram).
var CALL6 = null;
function callMode6() {
  if (CALL6) return;
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) { toast("Voice calls need a browser that can record the microphone", true); return; }
  try { unlockAudio(); } catch (e) {}
  var orb = h("div", { class: "orb6" }, h("div", { class: "core6" }));
  var st = h("div", { class: "st6", text: "Starting…" });
  var heard = h("div", { class: "heard6" });
  var muteB = h("button", { class: "cb6", text: "Mute" });
  var endB = h("button", { class: "cb6 end6", text: "End call" });
  var ov = h("div", { class: "call6 idle" },
    h("div", { class: "top6" }, h("b", { text: "Novion voice" }), h("small", { text: "Voice: " + voiceLabel() + " · tap the orb to interrupt or to send early" })),
    orb, st, heard, h("div", { class: "btns6" }, muteB, endB));
  document.body.appendChild(ov);
  var C = CALL6 = { on: true, muted: false, mr: null, vad: 0, poll: 0, prevVoice: S.voice, floor: 0.01, thresh: 0.03 };
  S.voice = true;
  var set = function (cls, text) { ov.className = "call6 " + cls; st.textContent = text; };
  var stopRec = function (discard) { if (C.mr) { C.mr._discard = !!discard; try { C.mr.stop(); } catch (e) {} } };
  var end = function () {
    if (!C.on) return;
    C.on = false; clearInterval(C.poll); clearInterval(C.vad); stopRec(true);
    try { stopSpeaking(); } catch (e) {}
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    try { C.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { C.ctx.close(); } catch (e) {}
    S.voice = C.prevVoice; ov.remove(); CALL6 = null;
  };
  C.end = end;
  endB.onclick = end;
  muteB.onclick = function () {
    C.muted = !C.muted; muteB.textContent = C.muted ? "Unmute" : "Mute"; muteB.classList.toggle("on", C.muted);
    if (C.muted) { stopRec(true); set("idle", "Muted"); } else if (!S.streaming) listen();
  };
  orb.onclick = function () {
    if (S.speaking || (window.speechSynthesis && speechSynthesis.speaking)) { clearInterval(C.poll); try { stopSpeaking(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} listen(); }
    else if (C.mr) stopRec(false);
  };
  function listen() {
    if (!C.on || C.muted) return;
    if (C.mr) return;
    set("listening", "Listening…");
    var chunks = [], spoke = false, quiet = 0, t0 = Date.now(), mt = "";
    ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].some(function (x) { try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x)) { mt = x; return true; } } catch (e) {} return false; });
    var mr;
    try { mr = mt ? new MediaRecorder(C.stream, { mimeType: mt }) : new MediaRecorder(C.stream); } catch (e) { set("idle", "Couldn't record the microphone"); return; }
    C.mr = mr;
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = function () {
      clearInterval(vad);
      if (C.mr === mr) C.mr = null;
      orb.style.transform = "";
      if (mr._discard || !C.on) return;
      var type = mr.mimeType || mt || "audio/webm";
      var blob = new Blob(chunks, { type: type });
      if (!spoke || blob.size < 1500) { listen(); return; }
      set("thinking", "Got it…");
      var fr = new FileReader();
      fr.onload = function () {
        api("/api/transcribe", { audio: String(fr.result).split(",")[1], mime: type }).then(function (r) {
          if (!C.on) return;
          var said = String((r && r.text) || "").trim();
          if (!said || /^(thanks for watching|thank you\.?|you|\.+)\W*$/i.test(said)) { listen(); return; }
          heard.textContent = "“" + said + "”";
          ask(said);
        }).catch(function () { if (C.on) { set("idle", "Didn't catch that, listening again…"); setTimeout(listen, 900); } });
      };
      fr.readAsDataURL(blob);
    };
    try { mr.start(250); } catch (e) { C.mr = null; set("idle", "Couldn't record the microphone"); return; }
    var buf = new Uint8Array(C.an.fftSize);
    var vad = C.vad = setInterval(function () {
      C.an.getByteTimeDomainData(buf);
      var s = 0; for (var i = 0; i < buf.length; i++) { var d = (buf[i] - 128) / 128; s += d * d; }
      var rms = Math.sqrt(s / buf.length), tn = Date.now();
      orb.style.transform = "scale(" + (1 + Math.min(rms * 5, 0.4)).toFixed(3) + ")";
      if (!spoke) { C.floor = C.floor * 0.94 + rms * 0.06; C.thresh = Math.max(0.018, Math.min(0.12, C.floor * 2.6)); }
      if (rms > C.thresh) { spoke = true; quiet = 0; }
      else if (spoke) { if (!quiet) quiet = tn; if (tn - quiet > 950) stopRec(false); }
      if (tn - t0 > 60000) stopRec(false);
      else if (!spoke && tn - t0 > 25000) { stopRec(true); setTimeout(listen, 50); }
    }, 60);
  }
  function ask(said) {
    set("thinking", "Thinking…");
    if (S.view !== "chat") { try { newChat(); } catch (e) {} }
    send(said, []);
    var endAt = 0, saw = false;
    clearInterval(C.poll);
    C.poll = setInterval(function () {
      if (!C.on) { clearInterval(C.poll); return; }
      if (S.streaming) return;
      if (!endAt) endAt = Date.now();
      var bs = !!(window.speechSynthesis && speechSynthesis.speaking);
      if (S.speaking || bs) { saw = true; set("speaking", "Speaking… tap the orb to interrupt"); return; }
      var gap = Date.now() - endAt;
      if (saw || (!S.speakToken && gap > 1200) || gap > 9000) { clearInterval(C.poll); listen(); }
    }, 200);
  }
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (stream) {
    if (!C.on) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
    try { localStorage.setItem("novion_mic_ok", "1"); } catch (e) {}
    C.stream = stream;
    var AC = window.AudioContext || window.webkitAudioContext;
    C.ctx = new AC(); try { C.ctx.resume(); } catch (e) {}
    C.an = C.ctx.createAnalyser(); C.an.fftSize = 1024;
    C.ctx.createMediaStreamSource(stream).connect(C.an);
    listen();
  }).catch(function (e) { end(); if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) { try { micHelp(); } catch (x) { toast("Allow the microphone to talk to Novion", true); } } else toast("Couldn't open the microphone", true); });
}
var _composer6 = composer;
composer = function () {
  var box = _composer6.apply(this, arguments);
  try {
    var mic = box.querySelector(".iconbtn.mic");
    var cb = h("button", { class: "iconbtn call6b", title: "Voice call: talk with Novion hands-free", onclick: function (e) { e.preventDefault(); callMode6(); } }, "📞");
    if (mic && mic.parentNode) mic.parentNode.insertBefore(cb, mic.nextSibling);
    else { var row = box.querySelector(".row"); if (row) row.insertBefore(cb, row.firstChild); }
  } catch (e) {}
  return box;
};
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && CALL6) CALL6.end(); });

// ---- Settings: Devices, and Code mode (appears in the mode picker while a computer is online).
try { if (!MAIN4.some(function (p) { return p[0] === "devices"; })) MAIN4.splice(3, 0, ["devices", "tool", "Devices"]); } catch (e) {}
function setCodeMode16(on) {
  var has = MODE_LIST.some(function (m) { return m[0] === "code"; });
  if (on && !has) MODE_LIST.push(["code", "Code", "Your computers", "tool", "Work in folders on your connected computers, like Claude Code"]);
  if (!on) {
    if (has) MODE_LIST = MODE_LIST.filter(function (m) { return m[0] !== "code"; });
    if (S.mode === "code") { S.mode = "moldav"; try { localStorage.setItem("novion_mode", "moldav"); } catch (e) {} }
  }
  if (on !== has) { try { paintPickers3(); } catch (e) {} }
}
function refreshDev16(r) {
  var done = function (x) { setCodeMode16(((x && x.devices) || []).some(function (d) { return d.online; })); };
  if (r && r.devices) return done(r);
  if (!S.user || S.user.guest) return;
  api("/api/devices").then(done).catch(function () {});
}
setTimeout(function () { refreshDev16(); }, 2500);
setInterval(function () { refreshDev16(); }, 30000);
function renameBot16(b) {
  var inp = h("input", { value: b.name, maxlength: "80", style: "width:100%;padding:10px 12px;border:1px solid var(--line);background:var(--panel);color:inherit;border-radius:10px;font:inherit" });
  modalSimple("Rename bot", h("div", null, inp), "Save", function (close) {
    var nm = (inp.value || "").trim();
    if (!nm) { toast("Give the bot a name"); return; }
    api("/api/triggerbots/rename", { id: b.id, name: nm }).then(function () { close(); toast("Renamed to " + nm); botsView16(); }).catch(fail);
  });
  setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 50);
}

// ---- ui7: Council brain (lessons Novion learned from the helper models in its ensembles), shown under Memory.
function brainBox7() {
  var box = h("div", { class: "item brain7" });
  var list = h("div", { class: "blist7" });
  var add = h("input", { class: "inp6", placeholder: "Teach it a lesson yourself, e.g. Always give prices in USD" });
  var load = function () {
    clear(list).appendChild(h("div", { class: "empty" }, h("span", { class: "spin" })));
    api("/api/brain").then(function (r) {
      clear(list);
      var xs = r.insights || [];
      if (!xs.length) { list.appendChild(h("small", { class: "dim7", text: "Nothing yet. Every time an ensemble works on something real, Novion saves the useful bits of the helpers' reasoning here." })); return; }
      xs.forEach(function (x) {
        list.appendChild(h("div", { class: "brow7" },
          h("span", { text: x.insight }),
          h("small", { class: "dim7", text: (x.uses ? "used " + x.uses + "×" : "new") }),
          ib("trash", "Forget this", function () { api("/api/brain/delete", { id: x.id }).then(load).catch(fail); })));
      });
    }).catch(function (e) { clear(list); fail(e); });
  };
  box.appendChild(h("b", { text: "Council brain" }));
  box.appendChild(h("small", { class: "dim7", text: "Lessons Novion picked up from the other models in its ensembles: approaches that worked, facts they found, mistakes they caught. It uses the relevant ones in later chats so it keeps getting sharper." }));
  box.appendChild(h("div", { class: "acts6" }, add,
    h("button", { class: "btn small", text: "Add", onclick: function () { var v = add.value.trim(); if (!v) return; api("/api/brain/add", { text: v }).then(function () { add.value = ""; toast("Saved to the council brain"); load(); }).catch(fail); } }),
    h("button", { class: "btn small ghost", text: "Clear all", onclick: function () { if (confirm("Forget every council lesson?")) api("/api/brain/clear", {}).then(load).catch(fail); } })));
  box.appendChild(list);
  load();
  return box;
}
var _paneMemory7 = paneMemory;
paneMemory = function () {
  var r = _paneMemory7.apply(this, arguments);
  try { el.pane.appendChild(brainBox7()); } catch (e) {}
  return r;
};


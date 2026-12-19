// ------------------------------------------------------------------ voice
function micHelp() {
  var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  toast(ios ? "Microphone is blocked. Tap aA in the address bar → Website Settings → Microphone → Allow (or iPhone Settings → Apps → Safari → Microphone)." : "Microphone is blocked. Click the lock icon in the address bar → Microphone → Allow, then try again.", true);
}
function askMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error("unsupported"));
  return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) { try { localStorage.setItem("novion_mic_ok", "1"); } catch (e) {} return s; });
}
function micBtn() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var b = h("button", { class: "iconbtn mic", title: "Talk to Novion", text: "🎤" });
  if (!SR && !(navigator.mediaDevices && window.MediaRecorder)) { b.style.display = "none"; return b; }
  var rec = null, mr = null, start = "";
  var stopAll = function () { b.classList.remove("on"); };
  b.onclick = function () {
    if (rec) { try { rec.stop(); } catch (e) {} return; }
    if (mr) { try { mr.stop(); } catch (e) {} return; }
    // Ask for the microphone first so the permission prompt always appears.
    askMic().then(function (stream) {
      start = el.input.value ? el.input.value.replace(/\s*$/, " ") : "";
      if (SR) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true; rec.continuous = false;
        rec.onresult = function (e) { var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; el.input.value = start + t; grow(); };
        rec.onend = function () { rec = null; stopAll(); el.input.focus(); };
        rec.onerror = function (e) { if (e.error === "not-allowed" || e.error === "service-not-allowed") micHelp(); };
        b.classList.add("on");
        try { rec.start(); } catch (e) { rec = null; stopAll(); }
        return;
      }
      // No speech recognition in this browser: record, then transcribe on the server.
      var chunks = [];
      try { mr = new MediaRecorder(stream); } catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); toast("Voice isn't supported in this browser", true); return; }
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var type = mr.mimeType || "audio/webm"; mr = null; stopAll();
        var blob = new Blob(chunks, { type: type });
        if (blob.size < 1200) return;
        el.input.placeholder = "Transcribing…";
        var fr = new FileReader();
        fr.onload = function () {
          api("/api/transcribe", { audio: String(fr.result).split(",")[1], mime: type }).then(function (r) { el.input.placeholder = "Reply to Novion…"; if (r.text) { el.input.value = start + r.text; grow(); el.input.focus(); } else toast("Didn't catch that, try again", true); }).catch(function (e) { el.input.placeholder = "Reply to Novion…"; fail(e); });
        };
        fr.readAsDataURL(blob);
      };
      mr.start();
      b.classList.add("on");
      toast("Listening… tap 🎤 again when you're done");
      setTimeout(function () { if (mr) try { mr.stop(); } catch (e) {} }, 90000);
    }).catch(function (e) { if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) micHelp(); else toast("Couldn't open the microphone" + (e && e.message ? ": " + e.message : ""), true); });
  };
  return b;
}
function micPrompt() {
  var ok = false; try { ok = localStorage.getItem("novion_mic_ok") === "1"; } catch (e) {}
  if (ok || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return h("span");
  var pill = h("button", { class: "pillbtn micprompt" }, "🎤 Talk to Novion: allow microphone");
  pill.onclick = function () { askMic().then(function (s) { s.getTracks().forEach(function (t) { t.stop(); }); toast("Microphone is on. Tap 🎤 by the message box to talk"); pill.remove(); }).catch(function (e) { if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) micHelp(); }); };
  if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: "microphone" }).then(function (p) { if (p.state === "granted") { try { localStorage.setItem("novion_mic_ok", "1"); } catch (e) {} pill.remove(); } }).catch(function () {});
  return pill;
}
function speakBtn(getText) {
  var b = h("button", { class: "iconbtn small speak", title: "Read aloud", text: "🔊" });
  b.onclick = function () { if (S.speaking) { stopSpeaking(); return; } unlockAudio(); speakText(getText()); };
  return b;
}

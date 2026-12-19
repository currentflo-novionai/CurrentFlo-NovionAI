// ------------------------------------------------------------------ voice chat (Novion speaks)
var VOICE_LIST = [["hannah", "Hannah"], ["autumn", "Autumn"], ["diana", "Diana"], ["austin", "Austin"], ["daniel", "Daniel"], ["troy", "Troy"]];
(function () { try { S.voice = false; S.voiceName = localStorage.getItem("novion_voice") || "hannah"; } catch (e) { S.voiceName = "hannah"; } })();
function voicePill() {
  var b = h("button", { class: "pillbtn" + (S.voice ? " on" : ""), title: "Voice chat: Novion speaks its replies out loud" }, "🔊", h("span", { class: "plbl", text: "Voice" }));
  b.onclick = function () {
    S.voice = !S.voice; b.classList.toggle("on", S.voice);
    try { localStorage.setItem("novion_voice_on", S.voice ? "1" : "0"); } catch (e) {}
    if (S.voice) { unlockAudio(); toast("Voice chat on: Novion will speak its replies (voice: " + voiceLabel() + ")"); } else { stopSpeaking(); toast("Voice chat off"); }
  };
  return b;
}
function voiceLabel() { var v = VOICE_LIST.find(function (x) { return x[0] === S.voiceName; }); return v ? v[1] : "Hannah"; }
function voiceMenuItems(items) {
  items.push("-", { header: "VOICE" });
  items.push({ icon: "spark", label: S.voice ? "Voice chat is on" : "Turn on voice chat", sub: "Novion speaks every reply", fn: function () { S.voice = !S.voice; try { localStorage.setItem("novion_voice_on", S.voice ? "1" : "0"); } catch (e) {} if (S.voice) unlockAudio(); else stopSpeaking(); renderThread && S.conv ? null : null; toast(S.voice ? "Voice chat on" : "Voice chat off"); var p = document.querySelector(".composer .pillbtn[title^='Voice chat']"); if (p) p.classList.toggle("on", S.voice); } });
  VOICE_LIST.forEach(function (v) { items.push({ icon: "chat", label: v[1] + (S.voiceName === v[0] ? "  ✓" : ""), fn: function () { S.voiceName = v[0]; try { localStorage.setItem("novion_voice", v[0]); } catch (e) {} unlockAudio(); speakText("Hi, I'm " + v[1] + ". This is how Novion sounds now."); } }); });
}
function silentWav() {
  var n = 800, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf);
  var w = function (o, s) { for (var i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, "data"); d.setUint32(40, n * 2, true);
  var bin = "", u = new Uint8Array(buf); for (var i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
  return "data:audio/wav;base64," + btoa(bin);
}
function voiceAudio() { if (!S.audioEl) { S.audioEl = new Audio(); S.audioEl.setAttribute("playsinline", ""); S.audioEl.preload = "auto"; } return S.audioEl; }
function unlockAudio() { if (S.audioUnlocked) return; var a = voiceAudio(); try { a.src = silentWav(); var p = a.play(); if (p && p.then) p.then(function () { S.audioUnlocked = true; }).catch(function () {}); } catch (e) {} }
function stopSpeaking() { S.speakToken = 0; S.speaking = false; try { if (S.audioEl) { S.audioEl.pause(); } } catch (e) {} try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
function speechParts(text) {
  var t = String(text || "").replace(new RegExp(FENCE + "[\\s\\S]*?" + FENCE, "g"), " ").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, " ").replace(/\|/g, ", ").replace(/[*_#>~]/g, "").split(BT).join("").replace(/\s+/g, " ").trim().slice(0, 5000);
  var parts = [], cur = "";
  (t.match(/[^.!?]+[.!?]*\s*/g) || [t]).forEach(function (s) { while (s.length > 190) { if (cur) { parts.push(cur); cur = ""; } var cut = s.lastIndexOf(" ", 190); if (cut < 60) cut = 190; parts.push(s.slice(0, cut)); s = s.slice(cut); } if ((cur + s).length > 190 && cur) { parts.push(cur); cur = ""; } cur += s; });
  if (cur.trim()) parts.push(cur);
  return parts.map(function (p) { return p.trim(); }).filter(Boolean);
}
function browserSpeak(text) {
  if (!window.speechSynthesis) return;
  var vs = speechSynthesis.getVoices() || [];
  var pick = vs.find(function (v) { return /en(-|_)US/i.test(v.lang) && /(Premium|Enhanced|Neural|Natural|Siri|Samantha|Ava|Google US English)/i.test(v.name); }) || vs.find(function (v) { return /^en/i.test(v.lang); });
  var u = new SpeechSynthesisUtterance(String(text).slice(0, 4000)); if (pick) u.voice = pick; u.rate = 1.03;
  u.onend = function () { S.speaking = false; };
  S.speaking = true; speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function speakText(text) {
  stopSpeaking();
  var parts = speechParts(text);
  if (!parts.length) return;
  var token = S.speakToken = Date.now(), a = voiceAudio(), i = 0;
  var get = function (p) { return fetch("/api/tts", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: p, voice: S.voiceName || "hannah", fast: !!CALL6 }) }).then(function (r) { if (!r.ok) throw new Error("tts " + r.status); return r.blob(); }); };
  var next = get(parts[0]);
  var play = function () {
    if (S.speakToken !== token) return;
    next.then(function (blob) {
      if (S.speakToken !== token) return;
      i++;
      if (i < parts.length) next = get(parts[i]);
      if (a.src && a.src.indexOf("blob:") === 0) { try { URL.revokeObjectURL(a.src); } catch (e) {} }
      a.src = URL.createObjectURL(blob);
      a.onended = function () { if (i < parts.length) play(); else S.speaking = false; };
      S.speaking = true;
      return a.play();
    }).catch(function () { if (S.speakToken === token) { S.speakToken = 0; browserSpeak(parts.slice(Math.max(0, i - (i ? 1 : 0))).join(" ")); } });
  };
  play();
}

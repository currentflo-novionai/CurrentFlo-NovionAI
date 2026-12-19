// ------------------------------------------------------------------ done alerts
function askNotify() { try { if (window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch (e) {} }
function beep() { try { var C = window.AudioContext || window.webkitAudioContext; if (!C) return; var c = new C(), o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = 880; g.gain.value = 0.06; o.connect(g); g.connect(c.destination); o.start(); o.frequency.setValueAtTime(1175, c.currentTime + 0.12); o.stop(c.currentTime + 0.28); } catch (e) {} }
function notifyDone(title, text) {
  var body = String(text || "").replace(/[*_#>|`]/g, "").replace(/\s+/g, " ").slice(0, 140) || "Finished.";
  S.unseen = (S.unseen || 0) + 1;
  if (!S.baseTitle) S.baseTitle = document.title.replace(/^\(\d+\) /, "");
  if (document.visibilityState !== "visible") document.title = "(" + S.unseen + ") " + S.baseTitle;
  beep();
  try { if (window.Notification && Notification.permission === "granted" && document.visibilityState !== "visible") { var n = new Notification("Done: " + title, { body: body, tag: "novion-done" }); n.onclick = function () { window.focus(); n.close(); }; return; } } catch (e) {}
  toast("Done: " + title);
}
document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && S.baseTitle) { S.unseen = 0; document.title = S.baseTitle; } });
function startTaskWatch() {
  if (S.taskWatch) return;
  S.taskWatch = setInterval(function () {
    if (S.streaming) return;
    api("/api/tasks").then(function (r) {
      var prev = S.taskStatus || {}, now = {};
      r.tasks.forEach(function (t) { now[t.id] = t.status; if (prev[t.id] === "running" && t.status !== "running") notifyDone(t.title || "Task", t.status === "done" ? "Task finished (" + t.done + " of " + t.total + " steps)." : "Task paused: open it to continue."); });
      S.taskStatus = now;
    }).catch(function () {});
  }, 45000);
}

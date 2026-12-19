// ------------------------------------------------------------------ streaming
// Offline outbox: a message typed without a connection is kept and sent when the phone is back online.
function outbox() { try { return JSON.parse(localStorage.getItem("nv_outbox") || "[]"); } catch (e) { return []; } }
function saveOutbox(a) { try { localStorage.setItem("nv_outbox", JSON.stringify(a.slice(-10))); } catch (e) {} }
function queueOffline(text) {
  var a = outbox(); a.push({ text: text, ts: Date.now() }); saveOutbox(a);
  if (el.input) el.input.value = "";
  toast("You're offline. I'll send this when you're back online (" + a.length + " waiting).");
}
function flushOutbox() {
  var a = outbox(); if (!a.length || navigator.onLine === false || S.streaming) return;
  var first = a.shift(); saveOutbox(a);
  toast("Back online. Sending your saved message.");
  send(first.text, [], {});
  if (a.length) setTimeout(function waitFlush() { if (S.streaming) return setTimeout(waitFlush, 2500); flushOutbox(); }, 2500);
}
window.addEventListener("online", function () { setTimeout(flushOutbox, 800); });
window.addEventListener("offline", function () { toast("You're offline. Messages you type will be sent when the connection returns.", true); });

function send(text, atts, opt) {
  opt = opt || {};
  if (navigator.onLine === false && !opt.regenerate && !(atts && atts.length)) { queueOffline(text); return; }
  clearFollowUps(); slashHide();
  if (!S.conv) { S.msgs = []; renderThread(); }
  if (!opt.regenerate) {
    var um = { role: "user", content: { text: text, attachments: atts.map(function (a) { return { name: a.name, type: a.type, size: a.size }; }) } };
    S.msgs.push(um);
    el.msgs.appendChild(userMsg(um));
  }
  var am = { role: "assistant", content: { text: "", tools: [] } };
  var v = null;
  var w = aiMsg(am, true);
  el.msgs.appendChild(w);
  v = w._v = viewOf(w);
  v.mark.classList.add("live");
  v.body.classList.add("cursor");
  S.pinned = true; scrollEnd(true);
  var ctl = new AbortController();
  S.streaming = { ctl: ctl, v: v };
  setSendState();
  var payload = { job_step: !!opt.job_step, incognito: !S.conv && !!S.incog12, conv_id: S.conv && S.conv.id, project_id: S.newProject || null, text: text, attachments: atts, fast: true, muted_connectors: Object.keys(S.muted), regenerate: !!opt.regenerate, replace_from: opt.replace_from || null, research: !!(opt.research || S.research), effort: effortNow30(), as_task: false, mode: S.mode || "moldav", ensemble: S.ensemble !== false && !CALL6, voice_call: !!CALL6, style: S.style || (function () { try { return localStorage.getItem("novion_style") || "normal"; } catch (e) { return "normal"; } })() };
  plan33Payload(payload, opt);
  S.newTask = false;
  var text2 = "", reasoning = "", raf = 0;
  function paint() { raf = 0; var tn = Date.now(); if (text2.length > 5000 && tn - (paint.t || 0) < 90) { raf = requestAnimationFrame(paint); return; } paint.t = tn; v.body.innerHTML = md(text2); scrollEnd(); }
  function schedule() { if (!raf) raf = requestAnimationFrame(paint); }
  var contNext = null, hops = 0, dropped = false;
  function go(pl) { contNext = null; return fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pl), signal: ctl.signal, credentials: "same-origin" }).then(function (res) {
    if (!res.ok) return res.json().then(function (j) { var er = new Error(j.error || ("HTTP " + res.status)); er.http = true; throw er; });
    var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) return;
        buf += dec.decode(r.value, { stream: true });
        var i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          var chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          if (chunk.indexOf("data: ") !== 0) continue;
          var ev; try { ev = JSON.parse(chunk.slice(6)); } catch (e) { continue; }
          onEvent(ev);
        }
        return pump();
      });
    }
    function onEvent(ev) {
      if (S.streaming) S.streaming.last = Date.now();
      if (ev.type === "conv") {
        if (!S.conv || S.conv.id !== ev.id) {
          S.conv = { id: ev.id, title: "New chat", project_id: S.newProject };
          if (ev.isNew && !ev.incognito) { S.convs.unshift({ id: ev.id, title: "New chat", project_id: S.newProject, updated: Date.now() }); renderSide(); }
          history.replaceState(null, "", "/c/" + ev.id);
          if (el.input) el.input.placeholder = "Reply to Novion…";
        }
      } else if (ev.type === "user_saved") { var lu = S.msgs.filter(function (m) { return m.role === "user"; }).pop(); if (lu) lu.id = ev.id; }
      else if (ev.type === "reasoning") { reasoning += ev.delta; setThinking(v, reasoning, true); }
      else if (ev.type === "text") { text2 += ev.delta; schedule(); }
      else if (ev.type === "text_replace") { text2 = ev.text; schedule(); }
      else if (ev.type === "tool_start") { liveEnd19(v); var t = { id: ev.id, name: ev.name, label: ev.label, kind: ev.kind, input: ev.input }; am.content.tools.push(t); addStep(v, t); if (v.steps && !v.stepsOpened) { v.steps.open = true; v.stepsOpened = true; } scrollEnd(); }
      else if (ev.type === "tool_end") { finishStep(v, ev.id, ev.ok, ev.output, ev.ui, ev.ms); if (ev.ui && (ev.ui.tool || ev.ui.memory)) refreshBrief(); scrollEnd(); }
      else if (ev.type === "artifact") { S.artifacts[ev.artifact.id] = ev.artifact; openArtifact(ev.artifact.id); }
      else if (ev.type === "title") { var c = S.convs.find(function (x) { return x.id === ev.id; }); if (c) c.title = ev.title; if (S.conv && S.conv.id === ev.id) { S.conv.title = ev.title; el.title.textContent = ev.title; } renderSide(); }
      else if (ev.type === "notice") { (am.content.notices = am.content.notices || []).push(ev.text); }
      else if (ev.type === "status") { setStatus(v, ev.text); }
      else if (ev.type === "effort") { effortEvent30(v, am, ev); }
      else if (ev.type === "todos") { todosEvent32(v, am, ev); }
      else if (ev.type === "steer33") { steerEvent33(v, am, ev); }
      else if (ev.type === "plan33") { planEvent33(v, am, ev); }
      else if (ev.type === "tool_live") { liveCode19(v, ev); }
      else if (ev.type === "task_started") { askNotify(); var tc = S.convs.find(function (x) { return x.id === ev.conv_id; }); if (tc) tc.kind = "task"; if (S.conv) S.conv.kind = "task"; renderSide(); v.extrasTop.insertBefore(h("div", { class: "notice" }, icon("refresh"), h("span", { text: "Started as a task: you can follow it, stop it or keep developing it from the Tasks window." })), v.extrasTop.firstChild); }
      else if (ev.type === "continue") { contNext = { conv_id: ev.conv_id, msg_id: ev.msg_id, resume: true, regenerate: true, model: payload.model, muted_connectors: payload.muted_connectors }; }
      else if (ev.type === "tool_request") { (am.content.toolRequests = am.content.toolRequests || []).push(ev.request); v.extras.appendChild(toolRequestCard(ev.request)); scrollEnd(); }
      else if (ev.type === "paywall") { am.content.paywall = ev.paywall; v.extras.appendChild(paywallCard(ev.paywall)); loadPlan(); }
      else if (ev.type === "done") { am.id = ev.id; am.content.modelLabel = ev.model; if (ev.ck32) { am.content.ck32 = 1; am.content.ch32 = 1; } if (ev.ms) am.content.ms = ev.ms; closeSteps(v, ev.ms); }
      else if (ev.type === "error") { text2 += (text2 ? "\n\n" : "") + "**Something went wrong:** " + ev.error; schedule(); }
    }
    return pump().then(function () {
      // The server finished one slice and handed off: run the next slice into the same reply.
      if (contNext && hops++ < 400 && !(S.streaming && S.streaming.stopped)) return go(contNext);
    });
  }); }
  go(payload).catch(function (e) {
    if (e.http) { text2 += (text2 ? "\n\n" : "") + "**Could not reach Novion:** " + e.message; }
    else if (e.name !== "AbortError" || (S.streaming && S.streaming.dropped)) dropped = true; // phone locked or connection dropped: the work keeps going on the server
  }).then(function () {
    am.content.text = text2; am.content.reasoning = reasoning;
    if (raf) cancelAnimationFrame(raf);
    v.body.innerHTML = md(text2 || (S.streaming && S.streaming.stopped ? "_Stopped._" : ""));
    v.body.classList.remove("cursor"); v.mark.classList.remove("live");
    thinkDone30(v, am);
    S.msgs.push(am);
    S.streaming = null; setSendState();
    if (S.voice && text2 && !(S.streaming && S.streaming.stopped) && !/^_?(Working on it|…working in the background)/.test(text2)) speakText(text2.replace(/_…working in the background[\s\S]*$/, ""));
    if (document.visibilityState !== "visible" && text2 && !/in the background/.test(text2)) notifyDone((S.conv && S.conv.title) || "Novion", text2);
    if (v.status && v.status.parentNode) v.status.parentNode.removeChild(v.status);
    liveEnd19(v);
    if (dropped && S.conv) (function (cid) { setTimeout(function () { if (!S.streaming && S.conv && S.conv.id === cid) openConv(cid, true); }, 1500); })(S.conv.id);
    if (/in the background/.test(text2) && S.conv) (function (cid, n) {
      function tick() { if (n-- <= 0) return; setTimeout(function () {
        if (S.streaming || !S.conv || S.conv.id !== cid) return;
        api("/api/convs/" + cid).then(function (r) { var last = r.msgs[r.msgs.length - 1]; var c = last && last.content; if (typeof c === "string") { try { c = JSON.parse(c); } catch (e) { c = {}; } }
          if (!(c && c.pending)) { notifyDone((S.conv && S.conv.title) || "Your task", (c && c.text) || ""); openConv(cid, true); } else tick(); }).catch(function () {});
      }, 30000); }
      tick();
    })(S.conv.id, 24);
    v.root.appendChild(msgActions(am, true));
    var fu2 = followUps(am.content); if (fu2) v.root.appendChild(fu2);
    var c = S.conv && S.convs.find(function (x) { return x.id === S.conv.id; });
    if (c) { c.updated = Date.now(); S.convs.sort(function (a, b) { return (b.starred - a.starred) || (b.updated - a.updated); }); }
  });
}
function viewOf(w) {
  // Rebuild view handles for a freshly rendered ai message.
  var v = { root: w, mark: w.querySelector(".mark"), extrasTop: w.children[1], body: w.querySelector(".body"), extras: w.children[3], tools: {} };
  var a = w.querySelector(".actions"); if (a) a.remove();
  return v;
}
function stopStream(byUser) {
  if (byUser && S.conv) api("/api/chat/stop", { conv_id: S.conv.id }).catch(function () {});
  if (S.streaming) { S.streaming.stopped = !!byUser; try { S.streaming.ctl.abort(); } catch (e) {} }
}
// Coming back to the app (phone unlocked, tab shown): pick the live view back up.
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "visible" || !S.conv || S.view !== "chat") return;
  if (S.streaming) { if (S.streaming.last && Date.now() - S.streaming.last > 15000) { S.streaming.dropped = true; try { S.streaming.ctl.abort(); } catch (e) {} } return; }
  openConv(S.conv.id, true);
});
function refreshBrief() { api("/api/bootstrap").then(function (b) { S.connectorsBrief = b.connectors; }).catch(function () {}); }


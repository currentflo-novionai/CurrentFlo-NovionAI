// ------------------------------------------------------------------ settings
var PANES = [["general", "gear", "General"], ["models", "spark", "Models"], ["usage", "refresh", "Usage"], ["skills", "book", "Skills"], ["phone", "phone", "Phone & Apple"], ["network", "plug", "Network & Tunnels"], ["computers", "tool", "Devices"], ["connectors", "plug", "Pipelines"], ["tools", "tool", "ToolBox"], ["automations", "spark", "Automations"], ["activity", "book", "Activity"], ["wallet", "key", "Wallet"], ["secrets", "key", "Secrets"], ["memory", "brain", "Memory"], ["lessons", "brain", "Brain"], ["account", "user", "Account"]];
function openSettings(pane, arg) {
  closeMenu(); closeSideMobile();
  if (!$(".overlay.settings")) {
    var ov = h("div", { class: "overlay settings" });
    ov.onclick = function (e) { if (e.target === ov) closeSettings(); };
    el.nav = h("nav");
    el.pane = h("div", { class: "pane" });
    ov.appendChild(h("div", { class: "modal" }, el.nav, el.pane));
    document.body.appendChild(ov);
    document.addEventListener("keydown", escClose);
  }
  S.settingsPane = pane || "general";
  clear(el.nav).appendChild(h("h3", { text: "Settings" }));
  PANES.forEach(function (p) { el.nav.appendChild(h("button", { class: S.settingsPane === p[0] ? "on" : "", onclick: function () { openSettings(p[0]); } }, icon(p[1]), p[2])); });
  ({ general: paneGeneral, models: paneModels, usage: paneUsage, skills: paneSkills, phone: panePhone, network: paneNetwork, connectors: paneConnectors, tools: paneTools, automations: paneAutomations, activity: paneActivity, wallet: paneWallet, secrets: paneSecrets, memory: paneMemory, lessons: paneLessons, account: paneAccount, computers: paneComputers })[S.settingsPane](arg);
}
function escClose(e) { if (e.key === "Escape") closeSettings(); }
function closeSettings() { var o = $(".overlay.settings"); if (o) o.remove(); S.settingsPane = null; document.removeEventListener("keydown", escClose); refreshBrief(); }
function paneHead(title, sub) { clear(el.pane); el.pane.appendChild(ib("x", "Close", closeSettings, "x")); el.pane.appendChild(h("h2", { text: title })); el.pane.appendChild(h("p", { class: "sub", text: sub })); }
function field(label, input, hint) { return h("div", { class: "field" }, h("label", { text: label }), input, hint ? h("div", { style: "font-size:12px;color:var(--dim);margin-top:5px", text: hint }) : null); }

// ---- Network & Tunnels: saved AWS / Google / Azure / device connections, tests, model server and setup guides.
function netGuide(p, k) {
  var where = p === "aws" ? "your EC2 instance" : p === "gcp" ? "your Compute Engine VM" : p === "azure" ? "your Azure VM" : p === "colab" ? "a Colab notebook cell (put ! in front of each command)" : p === "jetson" ? "your Jetson or home device" : "your server";
  var fw = p === "aws" ? "aws ec2 authorize-security-group-ingress --group-id <sg-id> --protocol udp --port 51820 --cidr <your-ip>/32" : p === "gcp" ? "gcloud compute firewall-rules create allow-wireguard --allow udp:51820 --source-ranges <your-ip>/32" : p === "azure" ? "az network nsg rule create --resource-group <rg> --nsg-name <nsg> --name allow-wireguard --priority 1000 --protocol Udp --destination-port-ranges 51820 --source-address-prefixes <your-ip>/32" : p === "jetson" ? "sudo ufw allow from <your-ip> to any port 51820 proto udp" : "# allow UDP 51820 from your IP in your firewall";
  var fw443 = p === "aws" ? "security group" : p === "gcp" ? "VPC firewall rule" : p === "azure" ? "network security group" : "firewall";
  var tokenNote = "# Anyone with the address can reach it, so make your server require a token and enter the same token below.";
  if (k === "cloudflare-tunnel") return [
    "# Run on " + where + ". This example shares a local model server on port 11434 (Ollama, vLLM or similar).",
    "# 1) Install cloudflared (see Cloudflare's docs for your system).",
    "# 2a) Quick test tunnel. You get a random https address that disappears when you stop it:",
    "cloudflared tunnel --url http://localhost:11434",
    "# 2b) Permanent tunnel: create one in Cloudflare Zero Trust under Networks > Tunnels, then run the install command it shows:",
    "sudo cloudflared service install <TUNNEL_TOKEN>",
    "# 3) Paste the https address into Address above and press Test.",
    p === "colab" ? "# Colab sessions end after a while, so a tunnel started there is temporary." : "# Keep it private: put a Cloudflare Access policy in front, or have your server check a token and enter the same token below."
  ].join("\n");
  if (k === "tailscale-funnel") return [
    "# Run on " + where + ". Tailscale Funnel gives a local service a public https address.",
    "# 1) Install Tailscale and sign in:",
    "sudo tailscale up",
    "# 2) In the Tailscale admin console, turn on HTTPS and allow Funnel for this device.",
    "# 3) Share the model server (port 11434 in this example):",
    "sudo tailscale funnel 11434",
    "# 4) Paste the https://<device>.<tailnet>.ts.net address into Address above and press Test.",
    tokenNote
  ].join("\n");
  if (k === "ngrok") return [
    "# Run on " + where + ".",
    "# 1) Install ngrok and add your auth token from the ngrok dashboard:",
    "ngrok config add-authtoken <NGROK_TOKEN>",
    "# 2) Share the model server (port 11434 in this example):",
    "ngrok http 11434",
    "# 3) Paste the https address it prints into Address above and press Test. Free addresses change each time you restart ngrok.",
    tokenNote
  ].join("\n");
  if (k === "http-proxy") return [
    "# Run on " + where + ". Put an HTTPS reverse proxy in front of your service, for example Caddy:",
    "<your-domain> {",
    "  reverse_proxy localhost:11434",
    "}",
    "# Open only port 443 in the " + fw443 + ", and make the proxy require a bearer token. Enter the same token below.",
    "# Then paste https://<your-domain> into Address and press Test."
  ].join("\n");
  if (k === "wireguard") return [
    "# A VPN links your own machines (for example your Jetson and a cloud VM). Novion runs in Cloudflare and cannot join a VPN itself,",
    "# so after linking your machines, expose the model server with a Cloudflare Tunnel or an HTTPS gateway and add that here.",
    "# On " + where + ":",
    "sudo apt install wireguard",
    "wg genkey | tee server.key | wg pubkey > server.pub",
    "# /etc/wireguard/wg0.conf",
    "[Interface]",
    "Address = 10.8.0.1/24",
    "ListenPort = 51820",
    "PrivateKey = <contents of server.key>",
    "[Peer]",
    "PublicKey = <public key of your other machine>",
    "AllowedIPs = 10.8.0.2/32",
    "# Open UDP 51820:",
    fw,
    "sudo wg-quick up wg0"
  ].join("\n");
  return [
    "# SSH tunnels link your own machines. Novion cannot open them itself, so use one to reach a model server, then share that server over HTTPS.",
    "# From your machine (for example the Jetson), let the cloud VM reach your local model server:",
    "ssh -N -R 11434:localhost:11434 <user>@<vm-address>",
    "# Or bring a cloud service to your machine:",
    "ssh -N -L 11434:localhost:11434 <user>@<vm-address>",
    p === "aws" ? "# AWS: add -i your-key.pem" : p === "gcp" ? "# Google Cloud: gcloud compute ssh <vm> -- -N -L 11434:localhost:11434" : p === "azure" ? "# Azure: az ssh vm --resource-group <rg> --name <vm>" : "# Use autossh to keep it alive."
  ].join("\n");
}
function paneNetwork() {
  paneHead("Network & Tunnels", "Connect Novion to your own servers on AWS, Google Cloud, Azure or a home device through a tunnel.");
  var box = h("div"); el.pane.appendChild(box);
  var NAMES = { aws: "AWS", gcp: "Google Cloud", colab: "Google Colab", azure: "Azure", jetson: "Jetson / home device", custom: "Other" };
  var KINDS = { "cloudflare-tunnel": "Cloudflare Tunnel", "tailscale-funnel": "Tailscale Funnel", ngrok: "ngrok", "http-proxy": "HTTPS gateway", wireguard: "WireGuard / VPN", ssh: "SSH tunnel" };
  var HTTPK = { "cloudflare-tunnel": 1, "tailscale-funnel": 1, ngrok: 1, "http-proxy": 1 };
  var picks = {}, editing = null;
  function fail(e) { toast(String((e && e.message) || "Something went wrong"), true); }
  function ago(ts) { if (!ts) return ""; var s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 60 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago"; }
  function draw() { api("/api/network").then(render).catch(fail); }
  function render(x) {
    try {
      clear(box);
      box.appendChild(h("div", { class: "item", style: "margin-bottom:14px" }, h("div", { class: "t" }, h("b", { text: "How this works" }), h("small", { text: "Novion runs in Cloudflare, so it connects to your server over HTTPS. Run a Cloudflare Tunnel, Tailscale Funnel, ngrok or an HTTPS gateway on your machine, add its address here, and press Test. Use for models makes it the server Novion chats with (one model server at a time). VPN and SSH tunnels link your own machines; they come with setup commands, but Novion reaches them through an HTTPS address." }))));
      if (x && x.model_server) box.appendChild(h("p", { class: "sub", text: "Current model server: " + x.model_server }));
      var links = (x && x.links) || [];
      var anyHttp = links.some(function (l) { return HTTPK[l.kind]; });
      if (anyHttp) box.appendChild(h("div", { class: "btnrow", style: "margin-bottom:10px" }, h("button", { class: "btn ghost small", text: "Test all", onclick: function () { api("/api/network/test-all", {}).then(function (r) { var bad = (r.results || []).filter(function (z) { return !z.ok; }).length; toast(bad ? bad + " connection(s) not reachable" : "All connections reachable", !!bad); draw(); }).catch(fail); } })));
      links.forEach(function (l) {
        var http = !!HTTPK[l.kind];
        var badge = !http ? h("span", { class: "badge", text: "Setup notes" }) : !l.last_test ? h("span", { class: "badge", text: "Not tested" }) : l.last_ok ? h("span", { class: "badge ok", text: "Reachable " + l.last_ms + " ms · " + ago(l.last_test) }) : h("span", { class: "badge bad", text: (l.last_note || "Not reachable") + " · " + ago(l.last_test) });
        var row = h("div", { class: "btnrow" });
        if (http) {
          row.appendChild(h("button", { class: "btn ghost small", text: "Test", onclick: function () { api("/api/network/test", { id: l.id }).then(function (r) { toast(r.note || (r.ok ? "Reachable" : "Not reachable"), !r.ok); draw(); }).catch(function (e) { fail(e); draw(); }); } }));
          row.appendChild(h("button", { class: "btn ghost small", text: "Use for models", onclick: function () { api("/api/network/use-models", { id: l.id }).then(function (r) { picks[l.id] = r.pinned || []; toast("Model server added (" + (r.models || 0) + " models)"); draw(); }).catch(fail); } }));
        }
        row.appendChild(h("button", { class: "btn ghost small", text: "Edit", onclick: function () { editing = l; render(x); box.scrollIntoView && box.lastChild && box.lastChild.scrollIntoView && box.lastChild.scrollIntoView(); } }));
        row.appendChild(h("button", { class: "btn ghost small danger", text: "Delete", onclick: function () { if (confirm("Delete this connection?")) api("/api/network/delete", { id: l.id }).then(function () { if (editing && editing.id === l.id) editing = null; draw(); }).catch(fail); } }));
        var card = h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: l.name }), h("small", { text: (NAMES[l.provider] || "Other") + " · " + (KINDS[l.kind] || l.kind) + (l.region ? " · " + l.region : "") + (l.endpoint ? " · " + l.endpoint + (l.health_path || "") : "") + (l.has_secret ? " · token saved" : "") })), badge), row);
        if (picks[l.id] && picks[l.id].length) {
          var sel = h("select", { class: "sel" }, picks[l.id].map(function (id) { return h("option", { value: id, text: id }); }));
          card.appendChild(h("div", { class: "btnrow", style: "margin-top:8px" }, sel, h("button", { class: "btn small", text: "Make default model", onclick: function () { api("/api/network/make-default", { model: sel.value }).then(function () { toast("Default model set to " + sel.value); }).catch(fail); } })));
        }
        box.appendChild(card);
      });
      if (!links.length) box.appendChild(h("p", { class: "sub", text: "No connections yet. Add one below." }));
      box.appendChild(h("h3", { text: editing ? "Edit connection" : "Add a connection", style: "margin:18px 0 8px" }));
      var e0 = editing || {};
      var prov = h("select", { class: "sel" }, [["aws", "AWS"], ["gcp", "Google Cloud"], ["colab", "Google Colab"], ["azure", "Azure"], ["jetson", "Jetson / home device"], ["custom", "Other"]].map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
      var kind = h("select", { class: "sel" }, [["cloudflare-tunnel", "Cloudflare Tunnel (https address)"], ["tailscale-funnel", "Tailscale Funnel (https address)"], ["ngrok", "ngrok (https address)"], ["http-proxy", "HTTPS gateway / reverse proxy"], ["wireguard", "WireGuard / VPN (setup notes)"], ["ssh", "SSH tunnel (setup notes)"]].map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
      prov.value = e0.provider || "aws"; kind.value = e0.kind || "cloudflare-tunnel";
      var name = h("input", { class: "inp", placeholder: "e.g. Jetson model server", value: e0.name || "" });
      var addr = h("input", { class: "inp", placeholder: "https://my-tunnel.example.com", value: e0.endpoint || "" });
      var hp = h("input", { class: "inp", placeholder: "/v1/models (optional path used by Test)", value: e0.health_path || "" });
      var tok = h("input", { class: "inp", type: "password", placeholder: e0.has_secret ? "Token saved. Type a new one to replace it" : "Optional token Novion sends as a Bearer token", autocomplete: "off" });
      var region = h("input", { class: "inp", placeholder: "e.g. us-west-2 or us-central1 (optional)", value: e0.region || "" });
      var guide = h("pre", { style: "white-space:pre-wrap;font-size:12px;background:var(--panel2,#11141b);border:1px solid var(--line,#262b36);border-radius:10px;padding:12px;margin:8px 0;overflow:auto" });
      function upd() { guide.textContent = netGuide(prov.value, kind.value); var http = !!HTTPK[kind.value]; addr.placeholder = http ? "https://my-tunnel.example.com" : "Optional: the machine's address, for your own notes"; }
      prov.onchange = upd; kind.onchange = upd; upd();
      box.appendChild(h("div", { class: "split" }, field("Provider", prov), field("Connection type", kind)));
      box.appendChild(h("div", { class: "split" }, field("Name", name), field("Region", region)));
      box.appendChild(h("div", { class: "split" }, field("Address", addr), field("Health path", hp, "Test calls address + this path")));
      box.appendChild(field("Token", tok, "Stored encrypted. Never shown again."));
      box.appendChild(h("div", { class: "field" }, h("label", { text: "Setup commands for this choice" }), guide));
      var btns = h("div", { class: "btnrow" }, h("button", { class: "btn", text: editing ? "Save changes" : "Save connection", onclick: function () {
        api("/api/network/save", { id: e0.id, provider: prov.value, kind: kind.value, name: name.value, endpoint: addr.value, health_path: hp.value, secret: tok.value, region: region.value }).then(function () { toast("Saved"); editing = null; draw(); }).catch(fail);
      } }));
      if (editing) btns.appendChild(h("button", { class: "btn ghost", text: "Cancel", onclick: function () { editing = null; render(x); } }));
      box.appendChild(btns);
    } catch (e) { box.appendChild(h("p", { class: "sub", text: "Couldn't show this screen: " + String((e && e.message) || e) })); }
  }
  draw();
}

function paneGeneral() {
  paneHead("General", "How Novion talks to you and thinks.");
  var st = S.settings;
  var name = h("input", { class: "inp", value: st.name || S.user.name || "" });
  var ins = h("textarea", { class: "ta", style: "min-height:140px", value: st.instructions || "", placeholder: "e.g. I run a small online store. Keep answers short. Use bullet points for plans." });
  var model = h("select", { class: "sel" }); fillModelSelect(model, st.model || S.defaultModel, false);
  var effort = h("select", { class: "sel" }, EFFORTS30.map(function (x) { return [x[0], x[1] + " — " + x[2]]; }).map(function (x) { return h("option", { value: x[0], text: x[1] }); })); effort.value = effortNow30();
  var tz = h("input", { class: "inp", value: st.tz || "America/Los_Angeles" });
  var home = h("input", { class: "inp", value: st.home || "", placeholder: "e.g. Portland, OR" }), inst = st.instant !== false;
  var mem = st.memory !== false, web = st.web !== false, fb = st.fallback !== false, oh = st.ohsaq === true, aw = st.askWrites !== false, ms = st.mesh === true;
  el.pane.appendChild(field("What should Novion call you?", name));
  el.pane.appendChild(field("Custom instructions", ins, "Applied to every chat."));
  el.pane.appendChild(field("Effort", effort, "How hard Novion works on each message, from instant answers to about 3 hours of work. You can also change it next to the send button."));
  el.pane.appendChild(h("div", { class: "split" }, field("Time zone", tz), field("Home city", home, "Used for \"what's the weather\"")));
  var siteSel = h("select", { class: "sel" }); fillModelSelect(siteSel, st.siteModel || "", false); siteSel.insertBefore(h("option", { value: "", text: "Automatic (fastest good model)" }), siteSel.firstChild); siteSel.value = st.siteModel || "";
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Instant answers" }), h("small", { text: "Greetings, math, conversions, time, prices and weather answered with zero AI calls, so your free limits last longer" })), sw(inst, function (v) { inst = v; }))));
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Memory" }), h("small", { text: "Let Novion remember facts about you across chats" })), sw(mem, function (v) { mem = v; }))));
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Auto-switch models" }), h("small", { text: "When a free limit runs out, continue on another connected model" })), sw(fb, function (v) { fb = v; }))));
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Infinity Mesh" }), h("small", { text: "Run Novion on your own laptops through mesh.currentflo.com. A free laptop answers first; when none is free or it is too slow, your normal models take over. Tools don't run on the laptops, so Mesh answers are text only." })), sw(ms, function (v) { ms = v; }))));
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Ask before changing things in apps" }), h("small", { text: "Create, update, send or delete actions wait for your OK in chat" })), sw(aw, function (v) { aw = v; }))));
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "OHSAQ loop" }), h("small", { text: "Observe, hypothesize and synthesize before acting, then list open questions after the answer. Uses extra model calls." })), sw(oh, function (v) { oh = v; }))));
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:18px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: "Web search" }), h("small", { text: "For full web results add a free TAVILY_API_KEY (tavily.com) in Settings → Secrets; without it Novion falls back to limited sources" })), sw(web, function (v) { web = v; }))));
  el.pane.appendChild(h("button", { class: "btn", text: "Save", onclick: function () {
    api("/api/settings", { name: name.value, instructions: ins.value, effort: effort.value, tz: tz.value, memory: mem, web: web, fallback: fb, ohsaq: oh, askWrites: aw, mesh: ms, instant: inst, home: home.value.trim(), siteModel: siteSel.value }).then(function (r) { S.settings = r.settings; setEffort30(r.settings.effort, true); S.user.name = name.value || S.user.name; S.model = null; renderSide(); refreshModels(); toast("Saved"); }).catch(fail);
  } }));
}

// ---- activity
function paneActivity() {
  paneHead("Activity", "Every tool and connector call Novion made, newest first. Open a row to see its chat.");
  var list = h("div", { class: "list" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(list);
  api("/api/activity").then(function (r) {
    clear(list);
    if (!r.runs.length) list.appendChild(h("div", { class: "empty", text: "Nothing yet. Tool and connector calls appear here as you chat." }));
    r.runs.forEach(function (x) {
      list.appendChild(h("div", { class: "item", style: x.conv_id ? "cursor:pointer" : null, onclick: x.conv_id ? function () { closeSettings(); openConv(x.conv_id); } : null },
        h("div", { class: "row" }, h("span", { class: "dot " + (x.ok ? "ok" : "bad") }), icon(kindIcon(x.kind)),
          h("div", { class: "t" }, h("b", { text: x.name }), h("small", { text: x.kind + " · " + (x.ms / 1000).toFixed(1) + "s · " + ago(x.created) + (x.error ? " · " + x.error : "") })))));
    });
  }).catch(fail);
}

// ---- automations
var DAY_NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
function schedText(s) {
  if (!s) return "";
  if (s.kind === "hourly") return "Every hour";
  if (s.kind === "daily") return "Every day at " + s.time;
  return "Every " + DAY_NAMES[s.day] + " at " + s.time;
}
function whenText(t) { if (!t) return "—"; return new Date(t).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
function paneAutomations() {
  paneHead("Automations", "Scheduled prompts. Novion runs each one on its schedule, in your time zone, and saves the result as a new chat you can open from here.");
  var name = h("input", { class: "inp", placeholder: "e.g. Morning card market check" });
  var prompt = h("textarea", { class: "ta", placeholder: "What should Novion do each time? e.g. Search recent sold listings for 2018 Prizm Luka Doncic PSA 10 and summarize the average price." });
  var kind = h("select", { class: "sel" }, h("option", { value: "daily", text: "Every day at" }), h("option", { value: "weekly", text: "Every week on" }), h("option", { value: "hourly", text: "Every hour" }));
  var time = h("input", { class: "inp", type: "time", value: "09:00" });
  var day = h("select", { class: "sel" }, ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map(function (d) { return h("option", { value: d, text: DAY_NAMES[d] }); }));
  function syncKind() { time.style.display = kind.value === "hourly" ? "none" : ""; day.style.display = kind.value === "weekly" ? "" : "none"; }
  kind.onchange = syncKind; syncKind();
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, field("Name", name), field("Prompt", prompt),
    h("div", { class: "split" }, field("Schedule", kind), field("When (" + (S.settings.tz || "your time zone") + ")", h("div", { class: "btnrow" }, time, day)))));
  el.pane.appendChild(h("button", { class: "btn", text: "Create automation", onclick: function () {
    var sched = { kind: kind.value, time: time.value || "09:00", day: day.value };
    api("/api/automations/save", { name: name.value, prompt: prompt.value, schedule: sched, tz: S.settings.tz || "America/Los_Angeles", enabled: true }).then(function () { toast("Automation scheduled"); paneAutomations(); }).catch(fail);
  } }));
  var list = h("div", { class: "list", style: "margin-top:18px" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(list);
  api("/api/automations").then(function (r) {
    clear(list);
    if (!r.automations.length) list.appendChild(h("div", { class: "empty", text: "No automations yet" }));
    r.automations.forEach(function (a) {
      var toggle = sw(a.enabled, function (v) { api("/api/automations/toggle", { id: a.id, enabled: v }).then(paneAutomations).catch(fail); });
      var last = a.last_conv_id ? h("a", { href: "#", text: "Open last result", onclick: function (e) { e.preventDefault(); closeSettings(); openConv(a.last_conv_id); } }) : h("span", { style: "color:var(--dim);font-size:13px", text: "No runs yet" });
      var status = a.last_status ? (a.last_status === "ok" ? h("span", { class: "badge ok", text: "Last run ok" }) : h("span", { class: "badge bad", text: "Last run failed", title: a.last_status })) : null;
      list.appendChild(h("div", { class: "item" },
        h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: a.name }), h("small", { text: schedText(a.schedule) + " · next: " + (a.enabled ? whenText(a.next_run) : "paused") })), toggle),
        h("div", { style: "font-size:12.5px;color:var(--muted);margin:8px 0 10px;white-space:pre-wrap", text: a.prompt }),
        h("div", { class: "btnrow" }, last, status,
          h("div", { style: "flex:1" }),
          h("button", { class: "btn ghost small", text: "Run now", onclick: function () { api("/api/automations/run", { id: a.id }).then(function () { toast("Running. The result will appear in a new chat."); }).catch(fail); } }),
          h("button", { class: "btn danger small", text: "Delete", onclick: function () { if (confirm("Delete " + a.name + "?")) api("/api/automations/delete", { id: a.id }).then(paneAutomations).catch(fail); } }))));
    });
  }).catch(fail);
}

// ---- models
function paneModels() {
  paneHead("Models & keys", "Novion always runs on free AI models and picks the model itself, so there is nothing to choose. Workers AI is built in. Add free keys from other providers (Groq, Cerebras, Gemini, NVIDIA and more) and Novion has more room to work: it switches between them when one runs out. Paid keys are not used for chat.");
  var box = h("div", { class: "list" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(box);
  refreshModels().then(function (r) {
    clear(box);
    r.providers.forEach(function (p) { box.appendChild(providerCard(p)); });
  }).catch(fail);
}
function providerCard(p) {
  var badge = p.builtin ? h("span", { class: "badge ok", text: "Built in" }) : p.connected ? h("span", { class: "badge ok", text: p.serverKey && !p.hasKey ? "Server key" : "Connected" }) : h("span", { class: "badge", text: "Not connected" });
  var card = h("div", { class: "item" });
  var open = p.builtin || p.connected;
  var body = h("div", { style: open ? "margin-top:10px" : "margin-top:10px;display:none" });
  card.appendChild(h("div", { class: "row", style: "cursor:pointer", onclick: function () { body.style.display = body.style.display === "none" ? "" : "none"; } },
    h("span", { class: "mono-ic", text: initials(p.label.replace("Meta · ", "")) }), h("div", { class: "t" }, h("b", { text: p.label }), h("small", { text: p.free })), badge));
  card.appendChild(body);
  if (!p.builtin) {
    var keyIn = h("input", { class: "inp", type: "password", placeholder: p.hasKey ? "Key saved — paste a new one to replace" : (p.keyOptional ? "API key (optional)" : "Paste your API key") , autocomplete: "off" });
    var urlIn = p.needsUrl ? h("input", { class: "inp", placeholder: p.urlHint || "https://…", value: p.baseUrl || "" }) : null;
    var go = h("button", { class: "btn small", text: p.connected ? "Update" : "Connect" });
    go.onclick = function () {
      go.disabled = true; go.textContent = "Checking…";
      api("/api/providers/save", { provider: p.key, key: keyIn.value, base_url: urlIn ? urlIn.value : undefined }).then(function (r) {
        toast(p.label + ": found " + r.models + " models" + (r.madeDefault ? ". Claude is now your default model." : "")); if (r.madeDefault) S.settings.model = r.madeDefault; paneModels();
      }).catch(function (e) { fail(e); go.disabled = false; go.textContent = p.connected ? "Update" : "Connect"; });
    };
    if (p.needsUrl) body.appendChild(field("Server URL", urlIn, p.help || null));
    body.appendChild(h("div", { class: "btnrow", style: "margin-bottom:10px" }, h("div", { style: "flex:1;min-width:200px" }, keyIn), go,
      p.keyUrl ? h("a", { class: "btn ghost small", href: p.keyUrl, target: "_blank", rel: "noopener", text: "Get a key" }) : null,
      p.hasKey || (p.needsUrl && p.baseUrl) ? h("button", { class: "btn danger small", text: "Remove", onclick: function () { if (confirm("Remove " + p.label + "?")) api("/api/providers/remove", { provider: p.key }).then(paneModels).catch(fail); } }) : null));
  }
  if ((p.builtin || p.connected) && p.models && p.models.length) {
    var pinned = (p.pinned || []).slice();
    var list = h("div", { class: "tl", style: "max-height:320px" });
    var filter = p.models.length > 12 ? h("input", { class: "inp", placeholder: "Filter " + p.models.length + " models…", style: "margin-bottom:6px" }) : null;
    function draw() {
      clear(list);
      var q = filter ? filter.value.toLowerCase() : "";
      var ms = p.models.slice().sort(function (a, b) { return (pinned.indexOf(b.id) >= 0) - (pinned.indexOf(a.id) >= 0); });
      ms.forEach(function (m) {
        if (q && (m.id + " " + (m.name || "")).toLowerCase().indexOf(q) < 0) return;
        var fullId = p.key === "workers" ? m.id : p.key + ":" + m.id;
        var test = h("button", { class: "badge", text: "Test", style: "cursor:pointer" });
        test.onclick = function () { test.textContent = "…"; api("/api/providers/test", { model: fullId }).then(function (r) { test.textContent = (r.ms / 1000).toFixed(1) + "s ✓"; test.className = "badge ok"; toast(r.label + ": " + r.text); }).catch(function (e) { test.textContent = "Failed"; test.className = "badge bad"; toast(e.message, true); }); };
        list.appendChild(h("div", { class: "r" }, h("span", { title: m.note || m.id, text: (m.name || m.id) + (m.note ? " — " + m.note : "") + (m.tools === false ? " (no tools)" : "") }), test,
          sw(pinned.indexOf(m.id) >= 0, function (v) {
            if (v && pinned.indexOf(m.id) < 0) pinned.push(m.id);
            if (!v) pinned = pinned.filter(function (x) { return x !== m.id; });
            api("/api/providers/pin", { provider: p.key, ids: pinned }).then(refreshModels).catch(fail);
          })));
      });
    }
    if (filter) { filter.oninput = draw; body.appendChild(filter); }
    body.appendChild(h("div", { style: "font-size:12px;color:var(--dim);margin-bottom:4px", text: "Switched on = shown in the model menu" }));
    body.appendChild(list);
    draw();
  }
  return card;
}

// ---- connectors
function initials(n) { return String(n || "?").replace(/[^A-Za-z0-9 ]/g, "").split(" ").map(function (x) { return x[0]; }).join("").slice(0, 2).toUpperCase(); }
function statusBadge(s) {
  s = String(s || "new");
  if (s === "connected") return h("span", { class: "badge ok", text: "Connected" });
  if (s.indexOf("needs_auth") === 0) return h("span", { class: "badge warn", text: "Sign in needed" });
  if (s.indexOf("error") === 0) return h("span", { class: "badge bad", text: "Error", title: s.slice(6) });
  return h("span", { class: "badge", text: "Not connected" });
}
// For apps without automatic sign-up (Google, HubSpot…): collect the user's own OAuth client once.
function clientModal(info, onDone) {
  var cid = h("input", { class: "inp", placeholder: "Client ID", autocomplete: "off" });
  var sec = h("input", { class: "inp", type: "password", placeholder: "Client secret", autocomplete: "off" });
  var redirect = info.redirect || (location.origin + "/api/oauth/callback");
  var body = [
    h("p", { class: "sub", text: info.help || "This app doesn't allow automatic sign-up, so it needs an OAuth client you create once on its developer site." }),
    field("Redirect URL to register", h("div", { class: "btnrow" }, h("code", { class: "out", style: "flex:1;margin:0;padding:8px 10px", text: redirect }), h("button", { class: "btn ghost small", text: "Copy", onclick: function () { copy(redirect); } }))),
    info.keyUrl ? h("p", { style: "margin:0 0 14px" }, h("a", { href: info.keyUrl, target: "_blank", rel: "noopener", text: "Open the developer console ↗" })) : null,
    field("Client ID", cid), field("Client secret", sec),
  ];
  modalSimple("Connect " + (info.name || "app"), body, "Continue to sign in", function (close) {
    if (!cid.value.trim()) return toast("Paste the client ID", true);
    api("/api/connectors/auth", { id: info.id, client_id: cid.value.trim(), client_secret: sec.value.trim() }).then(function (r) { close(); goAuth(r.authUrl); onDone && onDone(); }).catch(fail);
  });
}
function connectFail(name, dir) {
  return function (e) {
    if (e.data && e.data.needsClient && e.data.id) { clientModal({ id: e.data.id, name: name, redirect: e.data.redirect, help: dir && dir.clientHelp, keyUrl: dir && dir.keyUrl }, function () { if (S.settingsPane === "connectors") paneConnectors(); }); return; }
    fail(e);
  };
}
function goAuth(url) {
  var w = window.open(url, "novion_oauth", "width=520,height=720");
  if (!w) location.href = url;
}
function paneConnectors() {
  paneHead("Pipelines", "Pipelines connect Novion to your apps (through MCP servers). Once connected, Novion can search, read and act in them during chats.");
  var mine = h("div", { class: "list", style: "margin-bottom:24px" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(mine);
  var dir = h("div", { class: "grid" });
  var dq = h("input", { class: "inp", placeholder: "Search apps…", style: "margin-bottom:10px", oninput: function () { var q = dq.value.toLowerCase(); Array.prototype.forEach.call(dir.children, function (c) { c.style.display = c.textContent.toLowerCase().indexOf(q) >= 0 ? "" : "none"; }); } });
  el.pane.appendChild(h("h3", { text: "Add a pipeline", style: "margin:0 0 10px;font-size:15px" }));
  el.pane.appendChild(dq);
  el.pane.appendChild(dir);
  el.pane.appendChild(h("hr", { class: "sep" }));
  el.pane.appendChild(customConnectorForm());
  el.pane.appendChild(h("hr", { class: "sep" }));
  el.pane.appendChild(h("div", { class: "md", style: "font-size:13.5px;color:var(--muted)", html: md("**How connectors work.** Each connector is a remote MCP server. Novion opens a session (initialize, then tools/list), gives the server's tools to GPT-OSS, and runs tools/call when the model uses one. Servers that need sign-in use OAuth 2.1: Novion discovers the server's authorization server, registers itself automatically, sends you to sign in with PKCE, then stores the token encrypted and refreshes it. For services without automatic registration (like GitHub), paste a token instead. Novion only connects to public https servers.") }));
  api("/api/connectors").then(function (r) {
    S.connectorsBrief = r.connectors.map(function (c) { return { id: c.id, name: c.name, enabled: c.enabled, status: c.status }; });
    clear(mine);
    if (!r.connectors.length) mine.appendChild(h("div", { class: "empty", text: "No pipelines yet. Pick one below." }));
    r.connectors.forEach(function (c) { mine.appendChild(connectorItem(c)); });
    var have = {}; r.connectors.forEach(function (c) { if (c.preset) have[c.preset] = 1; });
    var order = r.categories || [];
    var lastCat = null;
    r.directory.slice().sort(function (a, b) { return (order.indexOf(a.cat) - order.indexOf(b.cat)) || ((a.url ? 0 : 1) - (b.url ? 0 : 1)) || a.name.localeCompare(b.name); }).forEach(function (d) {
      if (d.cat !== lastCat) { lastCat = d.cat; dir.appendChild(h("div", { class: "cat-h", style: "grid-column:1/-1;font-size:12px;color:var(--dim);font-weight:600;letter-spacing:.3px;margin-top:8px", text: d.cat.toUpperCase() })); }
      dir.appendChild(h("div", { class: "dir" }, h("div", { class: "nm" }, h("span", { class: "mono-ic", text: initials(d.name) }), d.name, h("span", { class: "badge " + (d.url ? "ok" : ""), style: "margin-left:auto;font-size:10.5px", text: !d.url ? "Needs URL" : d.auth === "bearer" ? "API key" : "Sign in" })), h("small", { text: d.desc }),
        h("button", { class: "btn ghost small", text: have[d.key] ? "Add another" : "Connect", onclick: function () { connectPreset(d); } })));
    });
  }).catch(fail);
}
function connectPreset(d) {
  if (d.auth === "bearer" || !d.url) {
    var url = h("input", { class: "inp", value: d.url || "", placeholder: d.urlHint || "https://…" });
    var tok = h("input", { class: "inp", type: "password", placeholder: d.tokenHint || "Token" });
    var body = [];
    if (!d.url) body.push(field("Server URL", url, "Copy this from " + d.name + "."));
    if (d.auth === "bearer") body.push(field(d.tokenHint || "Token", tok));
    modalSimple("Connect " + d.name, body, "Connect", function (close) { api("/api/connectors/add", { preset: d.key, url: url.value, token: tok.value }).then(function (r) { close(); if (r.error) toast(r.error, true); else toast(d.name + " connected"); paneConnectors(); }).catch(fail); });
    return;
  }
  api("/api/connectors/add", { preset: d.key }).then(function (r) {
    if (r.authUrl) goAuth(r.authUrl);
    else if (r.error) toast(r.error, true); else toast(d.name + " connected");
    if (S.settingsPane === "connectors") paneConnectors();
  }).catch(connectFail(d.name, d));
}
function connectorItem(c) {
  var tl = h("div", { class: "tl", style: "display:none" });
  c.tools.forEach(function (t) { tl.appendChild(h("div", { class: "r" }, h("span", { text: t.name, title: t.description }), t.readOnly ? h("span", { class: "badge", text: "read" }) : null, sw(t.enabled, function (v) { api("/api/connectors/tool", { id: c.id, tool: t.name, enabled: v }).catch(fail); }))); });
  var it = h("div", { class: "item" }, h("div", { class: "row" }, h("span", { class: "mono-ic", text: initials(c.name) }), h("div", { class: "t" }, h("b", { text: c.name }), h("small", { text: c.url })), statusBadge(c.status),
    sw(c.enabled, function (v) { api("/api/connectors/toggle", { id: c.id, enabled: v }).catch(fail); }),
    ib("dots", "More", function (e) {
      menu(e.currentTarget, [
        { icon: "tool", label: (tl.style.display === "none" ? "Show " : "Hide ") + c.tools.length + " tools", fn: function () { tl.style.display = tl.style.display === "none" ? "flex" : "none"; } },
        { icon: "refresh", label: "Refresh tools", fn: function () { api("/api/connectors/refresh", { id: c.id }).then(function (r) { if (r.error) toast(r.error, true); else toast("Found " + r.connector.tools.length + " tools"); paneConnectors(); }).catch(fail); } },
        c.auth === "oauth" ? { icon: "key", label: "Sign in again", fn: function () { api("/api/connectors/auth", { id: c.id }).then(function (r) { goAuth(r.authUrl); }).catch(connectFail(c.name, c)); } } : null,
        c.auth === "oauth" ? { icon: "key", label: "Use my own OAuth client", fn: function () { clientModal({ id: c.id, name: c.name, help: c.clientHelp, keyUrl: c.keyUrl }, paneConnectors); } } : null,
        { icon: "key", label: "Use a token instead", fn: function () { var t = prompt("Paste a bearer token / API key for " + c.name); if (t) api("/api/connectors/token", { id: c.id, token: t }).then(function (r) { if (r.error) toast(r.error, true); paneConnectors(); }).catch(fail); } },
        "-",
        { icon: "trash", label: "Remove", danger: true, fn: function () { if (confirm("Remove " + c.name + "?")) api("/api/connectors/delete", { id: c.id }).then(paneConnectors).catch(fail); } },
      ]);
    })), tl);
  if (String(c.status).indexOf("error") === 0) it.appendChild(h("div", { style: "font-size:12.5px;color:var(--bad);margin-top:8px", text: c.status.slice(6) }));
  if (String(c.status).indexOf("needs_auth") === 0 || (c.auth === "oauth" && !c.hasSecret)) it.appendChild(h("div", { class: "btnrow", style: "margin-top:10px" }, h("button", { class: "btn small", text: c.needsClient && !c.hasSecret ? "Set up sign-in for " + c.name : "Sign in to " + c.name, onclick: function () { if (c.needsClient && !c.hasSecret) { clientModal({ id: c.id, name: c.name, help: c.clientHelp, keyUrl: c.keyUrl }, paneConnectors); return; } api("/api/connectors/auth", { id: c.id }).then(function (r) { goAuth(r.authUrl); }).catch(connectFail(c.name, c)); } })));
  return it;
}
function customConnectorForm() {
  var name = h("input", { class: "inp", placeholder: "Name" });
  var url = h("input", { class: "inp", placeholder: "https://example.com/mcp" });
  var auth = h("select", { class: "sel" }, h("option", { value: "none", text: "No auth" }), h("option", { value: "oauth", text: "OAuth (sign in)" }), h("option", { value: "bearer", text: "Bearer token / API key" }));
  var tok = h("input", { class: "inp", type: "password", placeholder: "Token" });
  var cid = h("input", { class: "inp", placeholder: "OAuth client ID (only if the server has no automatic registration)" });
  var csec = h("input", { class: "inp", type: "password", placeholder: "OAuth client secret (optional)" });
  var transport = h("select", { class: "sel" }, h("option", { value: "auto", text: "Transport: auto-detect" }), h("option", { value: "http", text: "Streamable HTTP" }), h("option", { value: "sse", text: "HTTP + SSE (older)" }));
  var tokRow = field("Token", tok), oRow = h("div", null, field("Client ID", cid), field("Client secret", csec));
  function sync() { tokRow.style.display = auth.value === "bearer" ? "" : "none"; oRow.style.display = auth.value === "oauth" ? "" : "none"; }
  auth.onchange = sync; sync();
  return h("div", null, h("h3", { text: "Custom connector", style: "margin:0 0 4px;font-size:15px" }), h("p", { class: "sub", text: "Any remote MCP server URL: your own Worker, Zapier, a company server…" }),
    h("div", { class: "split" }, field("Name", name), field("Server URL", url)), h("div", { class: "split" }, field("Authentication", auth), field("Transport", transport)), tokRow, oRow,
    h("button", { class: "btn", text: "Add pipeline", onclick: function () { api("/api/connectors/add", { name: name.value, url: url.value, auth: auth.value, token: tok.value, client_id: cid.value, client_secret: csec.value, transport: transport.value }).then(function (r) { if (r.authUrl) goAuth(r.authUrl); else if (r.error) toast(r.error, true); else toast("Connected"); paneConnectors(); }).catch(connectFail(name.value || "app", null)); } }));
}

// ---- tools
function paneTools(editId) {
  paneHead("ToolBox", "Build custom tools with AI, test them, then deploy them so Novion can use them in any chat.");
  var req = h("textarea", { class: "ta", placeholder: "Describe a tool. e.g. \"Get the current price of any crypto in USD\" or \"Look up a sports card's recent eBay sold prices using my EBAY_TOKEN\" or \"Write a listing description for a trading card in my style\"" });
  var build = h("button", { class: "btn" }, icon("spark"), "Build with AI");
  var editor = h("div");
  build.onclick = function () {
    if (!req.value.trim()) return req.focus();
    build.disabled = true; clear(build).appendChild(h("span", { class: "spin" })); build.appendChild(document.createTextNode(" Designing…"));
    api("/api/tools/build", { request: req.value }).then(function (r) { toolEditor(editor, null, r.draft); }).catch(fail).then(function () { build.disabled = false; clear(build); build.appendChild(icon("spark")); build.appendChild(document.createTextNode("Build with AI")); });
  };
  el.pane.appendChild(h("div", { class: "item", style: "margin-bottom:16px" }, field("New tool", req), h("div", { class: "btnrow" }, build, h("button", { class: "btn ghost", text: "Write it by hand", onclick: function () { toolEditor(editor, null, { name: "my_tool", description: "", kind: "http", parameters: { type: "object", properties: { query: { type: "string", description: "What to look up" } }, required: ["query"] }, spec: { method: "GET", url: "https://api.example.com/search?q={{args.query|url}}" }, test_args: { query: "test" } }); } }))));
  el.pane.appendChild(editor);
  var gal = h("div", { class: "grid" });
  el.pane.appendChild(h("h3", { text: "Quick add", style: "margin:20px 0 4px;font-size:15px" }));
  el.pane.appendChild(h("p", { class: "sub", style: "margin-bottom:10px", text: "Ready-made tools. One tap installs and deploys them." }));
  el.pane.appendChild(gal);
  api("/api/tools/templates").then(function (r) {
    r.templates.forEach(function (tp) {
      var b = h("button", { class: "btn ghost small", text: tp.installed ? "Installed" : "Add" });
      if (tp.installed) b.disabled = true;
      b.onclick = function () { b.disabled = true; api("/api/tools/install", { key: tp.key }).then(function (x) { toast(tp.title + " is live in chat"); if (x.needs && x.needs.length) { toast("Add " + x.needs.join(", ") + " in Secrets to use it"); } paneTools(); }).catch(function (e) { fail(e); b.disabled = false; }); };
      gal.appendChild(h("div", { class: "dir" }, h("div", { class: "nm" }, icon("tool"), tp.title), h("small", { text: tp.blurb }), tp.needs.length ? h("a", { href: tp.keyUrl, target: "_blank", rel: "noopener", style: "font-size:12px", text: "Needs " + tp.needs.join(", ") + " (free key)" }) : null, b));
    });
  }).catch(function () {});
  var list = h("div", { class: "list" }, h("div", { class: "empty" }, h("span", { class: "spin" })));
  el.pane.appendChild(h("div", { class: "btnrow", style: "margin:16px 0 0" }, h("span", { style: "font-size:13px;color:var(--muted)", text: "Back up or share your tools" }),
    h("button", { class: "btn ghost small", text: "Export", onclick: exportTools }), h("button", { class: "btn ghost small", text: "Import", onclick: importTools })));
  el.pane.appendChild(h("h3", { text: "Your tools", style: "margin:20px 0 10px;font-size:15px" }));
  el.pane.appendChild(list);
  var bl = h("div", { class: "list" });
  el.pane.appendChild(h("h3", { text: "Built-in tools", style: "margin:24px 0 10px;font-size:15px" }));
  el.pane.appendChild(bl);
  var off = S.settings.disabledBuiltins || [];
  S.builtins.forEach(function (b) { bl.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("spark"), h("div", { class: "t" }, h("b", { text: b.name }), h("small", { text: b.description })), sw(off.indexOf(b.name) < 0, function (v) { var d = (S.settings.disabledBuiltins || []).filter(function (x) { return x !== b.name; }); if (!v) d.push(b.name); S.settings.disabledBuiltins = d; api("/api/settings", { disabledBuiltins: d }).catch(fail); })))); });
  api("/api/tools").then(function (r) {
    clear(list);
    if (!r.tools.length) list.appendChild(h("div", { class: "empty", text: "No custom tools yet. Describe one above, or ask Novion in chat: \"build a tool that…\"" }));
    r.tools.forEach(function (t) {
      var it = h("div", { class: "item" }, h("div", { class: "row" }, icon("tool"), h("div", { class: "t" }, h("b", { text: t.name }), h("small", { text: t.kind + " · " + t.runs + " runs · " + t.description })), h("span", { class: "badge" + (t.enabled ? " ok" : ""), text: t.enabled ? "Deployed" : "Draft" }),
        sw(t.enabled, function (v) { api("/api/tools/toggle", { id: t.id, enabled: v }).then(function () { toast(v ? t.name + " deployed" : t.name + " paused"); paneTools(); }).catch(fail); }),
        ib("edit", "Edit", function () { toolEditor(editor, t.id, t); editor.scrollIntoView({ behavior: "smooth" }); }),
        ib("trash", "Delete", function () { if (confirm("Delete " + t.name + "?")) api("/api/tools/delete", { id: t.id }).then(function () { paneTools(); }).catch(fail); })));
      list.appendChild(it);
      if (editId === t.id) { toolEditor(editor, t.id, t); }
    });
  }).catch(fail);
}
function toolEditor(box, id, t) {
  clear(box);
  var spec = { name: t.name, description: t.description, kind: t.kind, parameters: t.parameters || t.params, spec: t.spec };
  var ta = h("textarea", { class: "ta mono", style: "min-height:260px", spellcheck: "false", value: JSON.stringify(spec, null, 2) });
  var args = h("textarea", { class: "ta mono", style: "min-height:70px", spellcheck: "false", value: JSON.stringify(t.test_args || exampleArgs(spec.parameters), null, 2) });
  var out = h("div", { class: "out", text: t.test && t.test.ok ? "✓ Auto-tested" + (t.test.attempts > 1 ? " (fixed itself in " + t.test.attempts + " tries)" : "") + "\n" + t.test.preview : t.test && t.test.ok === false ? "✗ Auto-test failed: " + t.test.error + "\nEdit the JSON or use Refine, then Test." : t.test && t.test.skipped ? t.test.reason : "Run a test to see the output." });
  var refine = h("input", { class: "inp", placeholder: "Ask AI to change it, e.g. \"also return the 24h change\"" });
  function cur() { try { return JSON.parse(ta.value); } catch (e) { toast("The tool JSON is not valid: " + e.message, true); return null; } }
  function save(deploy) { var j = cur(); if (!j) return; api("/api/tools/save", { id: id, tool: j, enabled: deploy }).then(function (r) { id = r.tool.id; if (deploy && r.tool.enabled === false) return api("/api/tools/toggle", { id: id, enabled: true }); }).then(function () { toast(deploy ? "Deployed — Novion can use it now" : "Saved as draft"); paneTools(); }).catch(fail); }
  box.appendChild(h("div", { class: "item", style: "border-color:var(--line2)" },
    h("div", { class: "btnrow", style: "justify-content:space-between;margin-bottom:10px" }, h("b", { text: id ? "Edit tool" : "New tool draft" }), ib("x", "Close", function () { clear(box); })),
    t.missing_secrets && t.missing_secrets.length ? h("div", null, h("p", { style: "color:var(--warn);font-size:13px;margin:0 0 6px", text: "Add the keys this tool needs, then Test:" }), secretInputs(t.missing_secrets.slice())) : null,
    field("Tool definition (JSON)", ta, "kind: http | prompt | workflow" + (S.features.codeTools ? " | code" : "") + ". Templates: {{args.x}}, {{secrets.NAME}}, {{steps.ID.output}}, filters |url |json."),
    h("div", { class: "split" }, field("Test arguments", args), h("div", { class: "field" }, h("label", { text: "Output" }), out)),
    h("div", { class: "btnrow", style: "margin-bottom:12px" },
      h("button", { class: "btn ghost", text: "Test", onclick: function () { var j = cur(); if (!j) return; var a; try { a = JSON.parse(args.value || "{}"); } catch (e) { return toast("Test arguments are not valid JSON", true); } out.textContent = "Running…"; api("/api/tools/test", { tool: j, args: a }).then(function (r) { out.textContent = r.ok ? ("✓ " + r.ms + "ms\n" + (typeof r.output === "string" ? r.output : JSON.stringify(r.output, null, 2))) : ("✗ " + r.error); }).catch(function (e) { out.textContent = "✗ " + e.message; }); } }),
      h("button", { class: "btn ghost", text: "Save draft", onclick: function () { save(false); } }),
      h("button", { class: "btn", text: "Save & deploy", onclick: function () { save(true); } })),
    h("div", { class: "btnrow" }, h("div", { style: "flex:1;min-width:200px" }, refine), h("button", { class: "btn ghost", onclick: function (e) {
      var b = e.currentTarget; if (!refine.value.trim()) return;
      var j = cur(); if (!j) return;
      b.disabled = true;
      var p = id ? api("/api/tools/build", { id: id, request: refine.value }) : api("/api/tools/build", { request: "Start from this tool:\n" + JSON.stringify(j) + "\nChange: " + refine.value });
      p.then(function (r) { toolEditor(box, id, r.draft); }).catch(fail).then(function () { b.disabled = false; });
    } }, icon("spark"), "Refine"))));
}
// Export keeps definitions only. Secret values never leave the server.
function exportTools() {
  api("/api/tools/export").then(function (r) {
    download("novion-tools.json", JSON.stringify(r, null, 2), "application/json");
    if (r.secrets_needed.length) toast("Re-add these secrets after importing: " + r.secrets_needed.join(", "));
  }).catch(fail);
}
function importTools() {
  pickFiles(false, "application/json,.json").then(function (fs) {
    if (!fs[0]) return;
    var rd = new FileReader();
    rd.onload = function () {
      var data; try { data = JSON.parse(rd.result); } catch (e) { return toast("That file is not valid JSON", true); }
      api("/api/tools/import", { data: data }).then(function (r) {
        toast("Imported " + r.imported + " tool" + (r.imported === 1 ? "" : "s") + (r.skipped.length ? ", skipped " + r.skipped.length : "") + (r.secrets_needed.length ? ". Add: " + r.secrets_needed.join(", ") : ""));
        paneTools();
      }).catch(fail);
    };
    rd.readAsText(fs[0]);
  });
}
function exampleArgs(params) { var o = {}; var p = (params && params.properties) || {}; Object.keys(p).forEach(function (k) { o[k] = p[k].type === "number" || p[k].type === "integer" ? 1 : p[k].type === "boolean" ? true : ""; }); return o; }

// ---- secrets
function paneSecrets() {
  paneHead("Secrets", "API keys your custom tools use, encrypted on the server. Tools reference them as {{secrets.NAME}}; the AI never sees the values.");
  var name = h("input", { class: "inp", placeholder: "NAME_LIKE_THIS" });
  var val = h("input", { class: "inp", type: "password", placeholder: "Value" });
  el.pane.appendChild(h("div", { class: "split" }, field("Name", name), field("Value", val)));
  el.pane.appendChild(h("button", { class: "btn", text: "Save secret", onclick: function () { api("/api/secrets/set", { name: name.value, value: val.value }).then(function (r) { toast("Saved " + r.name); paneSecrets(); }).catch(fail); } }));
  var list = h("div", { class: "list", style: "margin-top:20px" });
  el.pane.appendChild(list);
  api("/api/secrets").then(function (r) {
    if (!r.secrets.length) list.appendChild(h("div", { class: "empty", text: "No secrets saved" }));
    r.secrets.forEach(function (s) { list.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("key"), h("div", { class: "t" }, h("b", { text: s.name, style: "font-family:var(--mono);font-size:13.5px" }), h("small", { text: "Updated " + ago(s.updated) })), ib("trash", "Delete", function () { if (confirm("Delete " + s.name + "?")) api("/api/secrets/delete", { name: s.name }).then(paneSecrets); })))); });
  }).catch(fail);
}

// ---- memory
function paneMemory() {
  paneHead("Memory", "Facts Novion keeps about you across chats. It adds these when you share something lasting; you can edit them any time.");
  var add = h("input", { class: "inp", placeholder: "Add something for Novion to remember" });
  el.pane.appendChild(h("div", { class: "btnrow", style: "margin-bottom:16px" }, h("div", { style: "flex:1;min-width:220px" }, add), h("button", { class: "btn", text: "Add", onclick: function () { if (add.value.trim()) api("/api/memories/add", { content: add.value }).then(paneMemory).catch(fail); } })));
  var list = h("div", { class: "list" });
  el.pane.appendChild(list);
  api("/api/memories").then(function (r) {
    if (!r.memories.length) list.appendChild(h("div", { class: "empty", text: "Nothing saved yet" }));
    r.memories.forEach(function (m) { list.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, h("div", { class: "t" }, h("div", { text: m.content, style: "font-size:14px" }), h("small", { text: ago(m.created) })), ib("trash", "Forget", function () { api("/api/memories/delete", { id: m.id }).then(paneMemory); })))); });
    if (r.memories.length) el.pane.appendChild(h("button", { class: "btn danger", style: "margin-top:16px", text: "Forget everything", onclick: function () { if (confirm("Delete all memories?")) api("/api/memories/clear", {}).then(paneMemory); } }));
  }).catch(fail);
}

// ---- Brain: training data stats, then lessons from failures and ratings.
function brainStats(top) {
  function num(v) { return Number(v || 0).toLocaleString(); }
  function head(t) { top.appendChild(h("h3", { text: t, style: "margin:18px 0 8px" })); }
  function line(a, b) { top.appendChild(h("div", { class: "item", style: "margin-bottom:6px" }, h("div", { text: a, style: "font-size:14px" }), h("small", { text: b }))); }
  api("/api/brain").then(function (x) {
    clear(top);
    var g = h("div", { style: "display:grid;grid-template-columns:1fr 1fr;gap:8px" });
    [["Items collected", x.total], ["Items studied", x.studied], ["Memories", x.memoryCount], ["Insights", x.insightCount], ["Self-reviews", x.reviews], ["Projects feeding it", x.projects.length]].forEach(function (p) {
      g.appendChild(h("div", { class: "item" }, h("small", { text: p[0] }), h("div", { text: num(p[1]), style: "font-size:22px;font-weight:600" })));
    });
    top.appendChild(g);
    head("By project");
    x.projects.forEach(function (p) { line(p.project, num(p.n) + " collected, " + num(p.s) + " studied"); });
    head("By data type");
    x.kinds.forEach(function (k) { line(k.kind, num(k.n) + " items"); });
    if (x.memories.length) {
      head("Latest memories");
      x.memories.forEach(function (m) { line(m.content, m.project + " · confidence " + Math.round(m.confidence * 100) + "%"); });
    }
    head("Recent learning activity");
    x.runs.forEach(function (r) { line(r.kind + ": " + r.detail, ago(r.ts)); });
  }).catch(function () { clear(top); top.appendChild(h("div", { class: "empty", text: "Brain stats are unavailable right now." })); });
}
function paneLessons() {
  paneHead("Brain", "The data Novion's brain has collected, what it has studied and what it has learned.");
  var top = h("div", {}, h("div", { class: "empty", text: "Loading brain stats..." })); el.pane.appendChild(top); brainStats(top);
  el.pane.appendChild(h("h3", { text: "Lessons from your use", style: "margin:24px 0 4px" }));
  el.pane.appendChild(h("p", { class: "sub", text: "From tool failures and your thumbs up or down. They steer later answers. Delete any that look wrong." }));
  var box = h("div"); el.pane.appendChild(box);
  function fail(e) { toast(String((e && e.message) || "Something went wrong"), true); }
  function kindOf(k) { return /^fail:/.test(k) ? "Tool trouble" : /^fb\+/.test(k) ? "You liked this" : /^fb-/.test(k) ? "You disliked this" : "Other"; }
  function draw() { api("/api/lessons").then(render).catch(fail); }
  function render(x) {
    clear(box);
    var fb = (x && x.feedback) || { up: 0, down: 0 };
    box.appendChild(h("p", { class: "sub", text: "Ratings so far: " + fb.up + " up, " + fb.down + " down. Rate an answer with the thumbs under it and Novion writes a lesson from it." }));
    var ls = (x && x.lessons) || [];
    if (!ls.length) { box.appendChild(h("div", { class: "empty", text: "Nothing learned yet" })); return; }
    ["Tool trouble", "You liked this", "You disliked this", "Other"].forEach(function (g) {
      var items = ls.filter(function (l) { return kindOf(l.k) === g; });
      if (!items.length) return;
      box.appendChild(h("h3", { text: g, style: "margin:16px 0 8px" }));
      items.forEach(function (l) {
        box.appendChild(h("div", { class: "item", style: "margin-bottom:8px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("div", { text: l.text, style: "font-size:14px" }), h("small", { text: "Seen " + (l.n || 1) + "x" + (l.updated ? " · " + ago(l.updated) : "") })), ib("trash", "Delete", function () { api("/api/lessons/delete", { k: l.k }).then(draw).catch(fail); }))));
      });
    });
  }
  draw();
}

// ---- account
// ---- Account & management: profile, addresses, payment methods, password, data export.
function accountSections(wrap) {
  var COUNTRY_HINT = "e.g. US";
  var editing = null, adding = false;
  function draw() { api("/api/account").then(render).catch(fail); }
  function sect(title, sub) { return h("div", { style: "margin-top:26px" }, h("h3", { text: title, style: "margin:0 0 4px" }), sub ? h("p", { class: "sub", text: sub, style: "margin:0 0 10px" }) : null); }
  function inp(val, ph, type) { return h("input", { class: "inp", value: val || "", placeholder: ph || "", type: type || "text" }); }
  function render(x) {
    clear(wrap);
    if (!x || x.guest) { wrap.appendChild(h("p", { class: "sub", text: "Create an account above to add personal details, addresses and billing." })); return; }
    var p = x.profile || {};
    // ---- Profile
    var s1 = sect("Personal details", "Used to fill in forms, invoices and purchases when you ask. Only you can see these.");
    var name = inp(x.name, "Full name"), phone = inp(p.phone, "+1 503 555 0100", "tel"), company = inp(p.company, "Company"), job = inp(p.job_title, "Job title");
    var web = inp(p.website, "https://"), tz = inp(p.timezone, (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return "America/Los_Angeles"; } })());
    var lang = inp(p.language, "en-US");
    var bio = h("textarea", { class: "ta", style: "min-height:70px", placeholder: "Anything you want Novion to know about you", value: p.bio || "" });
    var email = h("input", { class: "inp", value: x.email || "", disabled: true });
    var nProd = h("input", { type: "checkbox", checked: p.notify_product !== false }), nBill = h("input", { type: "checkbox", checked: p.notify_billing !== false }), nMkt = h("input", { type: "checkbox", checked: p.notify_marketing === true });
    var bName = inp(p.billing_name, "Name on invoices"), bEmail = inp(p.billing_email, "billing@example.com", "email");
    s1.appendChild(field("Email", email, "To change your email, contact support."));
    s1.appendChild(h("div", { class: "split" }, field("Name", name), field("Phone", phone)));
    s1.appendChild(h("div", { class: "split" }, field("Company", company), field("Job title", job)));
    s1.appendChild(h("div", { class: "split" }, field("Website", web), field("Language", lang)));
    s1.appendChild(field("Time zone", tz, "Used for schedules and reminders."));
    s1.appendChild(field("About you", bio));
    s1.appendChild(h("div", { class: "field" }, h("label", { text: "Email me about" }),
      h("label", { style: "display:flex;gap:8px;align-items:center;margin:6px 0" }, nProd, "Product updates and new features"),
      h("label", { style: "display:flex;gap:8px;align-items:center;margin:6px 0" }, nBill, "Billing and security notices"),
      h("label", { style: "display:flex;gap:8px;align-items:center;margin:6px 0" }, nMkt, "Tips and offers")));
    s1.appendChild(h("button", { class: "btn", text: "Save details", onclick: function () {
      api("/api/account/profile", { name: name.value, phone: phone.value, company: company.value, job_title: job.value, website: web.value, timezone: tz.value, language: lang.value, bio: bio.value, billing_name: bName.value, billing_email: bEmail.value, notify_product: nProd.checked, notify_billing: nBill.checked, notify_marketing: nMkt.checked }).then(function () { toast("Saved"); if (S.user) S.user.name = name.value; }).catch(fail);
    } }));
    wrap.appendChild(s1);
    // ---- Addresses
    var s2 = sect("Addresses", "Home, work, billing or shipping. Novion can use your default when you ask it to fill a form or place an order you approve.");
    (x.addresses || []).forEach(function (a) {
      var line = [a.line1, a.line2, a.city + (a.region ? ", " + a.region : "") + (a.postal ? " " + a.postal : ""), a.country].filter(Boolean).join(" · ");
      var row = h("div", { class: "btnrow" },
        a.is_default ? null : h("button", { class: "btn ghost small", text: "Make default", onclick: function () { api("/api/account/address/default", { id: a.id }).then(draw).catch(fail); } }),
        h("button", { class: "btn ghost small", text: "Edit", onclick: function () { editing = a; adding = true; render(x); } }),
        h("button", { class: "btn ghost small danger", text: "Delete", onclick: function () { if (confirm("Delete this address?")) api("/api/account/address/delete", { id: a.id }).then(function () { editing = null; adding = false; draw(); }).catch(fail); } }));
      s2.appendChild(h("div", { class: "item", style: "margin-bottom:10px" }, h("div", { class: "row" }, h("div", { class: "t" }, h("b", { text: (a.label || a.kind) + (a.name ? " — " + a.name : "") }), h("small", { text: line })), h("span", { class: "badge" + (a.is_default ? " ok" : ""), text: a.kind + (a.is_default ? " · default" : "") })), row));
    });
    if (!(x.addresses || []).length && !adding) s2.appendChild(h("p", { class: "sub", text: "No addresses yet." }));
    if (!adding) s2.appendChild(h("button", { class: "btn ghost", text: "Add an address", onclick: function () { editing = null; adding = true; render(x); } }));
    else {
      var e0 = editing || {};
      var kind = h("select", { class: "sel" }, ["home", "work", "billing", "shipping", "other"].map(function (k) { return h("option", { value: k, text: k.charAt(0).toUpperCase() + k.slice(1) }); }));
      kind.value = e0.kind || "home";
      var lab = inp(e0.label, "Label, e.g. Home"), an = inp(e0.name, "Name on the address"), l1 = inp(e0.line1, "Street address"), l2 = inp(e0.line2, "Apt, suite (optional)");
      var city = inp(e0.city, "City"), reg = inp(e0.region, "State / region"), zip = inp(e0.postal, "Postal code"), ctry = inp(e0.country, COUNTRY_HINT), aph = inp(e0.phone, "Phone for delivery (optional)", "tel");
      var box = h("div", { class: "item", style: "margin-top:10px" },
        h("b", { text: editing ? "Edit address" : "New address" }),
        h("div", { class: "split" }, field("Type", kind), field("Label", lab)),
        field("Name", an), field("Street", l1), field("Apartment / suite", l2),
        h("div", { class: "split" }, field("City", city), field("State / region", reg)),
        h("div", { class: "split" }, field("Postal code", zip), field("Country", ctry)),
        field("Phone", aph),
        h("div", { class: "btnrow" },
          h("button", { class: "btn", text: "Save address", onclick: function () { api("/api/account/address/save", { id: e0.id, kind: kind.value, label: lab.value, name: an.value, line1: l1.value, line2: l2.value, city: city.value, region: reg.value, postal: zip.value, country: ctry.value, phone: aph.value }).then(function () { toast("Address saved"); editing = null; adding = false; draw(); }).catch(fail); } }),
          h("button", { class: "btn ghost", text: "Cancel", onclick: function () { editing = null; adding = false; render(x); } })));
      s2.appendChild(box);
    }
    wrap.appendChild(s2);
    // ---- Payment methods & billing contact
    var b = x.billing || {};
    var s3 = sect("Payment methods", "Cards are added and removed on Stripe's secure page. Novion never sees or stores your card number.");
    s3.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("key"), h("div", { class: "t" }, h("b", { text: "Plan: " + (b.plan || "free") + (b.status ? " (" + b.status + ")" : "") }), h("small", { text: b.until ? "Renews " + new Date(b.until).toLocaleDateString() : "No paid plan yet" })),
      b.has_customer ? h("button", { class: "btn small", text: "Manage cards & invoices", onclick: function () { api("/api/billing/portal", {}).then(function (r) { location.href = r.url; }).catch(fail); } }) : h("button", { class: "btn small", text: "Choose a plan to add a card", onclick: function () { if (typeof showPlans === "function") showPlans(); } }))));
    s3.appendChild(h("div", { class: "split", style: "margin-top:10px" }, field("Billing name", bName), field("Billing email", bEmail, "Invoices are sent here. Press Save details above to keep changes.")));
    wrap.appendChild(s3);
    // ---- Security
    var s4 = sect("Security", x.has_password ? "Change your password." : "You sign in with Google. You can also set a password.");
    var cur = h("input", { class: "inp", type: "password", placeholder: "Current password", autocomplete: "current-password" });
    var nw = h("input", { class: "inp", type: "password", placeholder: "New password (8+ characters)", autocomplete: "new-password" });
    if (x.has_password) s4.appendChild(field("Current password", cur));
    s4.appendChild(field("New password", nw));
    s4.appendChild(h("button", { class: "btn", text: x.has_password ? "Change password" : "Set password", onclick: function () {
      api("/api/account/password", { current: cur.value, next: nw.value }).then(function () { toast("Password updated"); cur.value = ""; nw.value = ""; draw(); }).catch(fail);
    } }));
    wrap.appendChild(s4);
    // ---- Your data
    var s5 = sect("Your data", "Download a copy of your details, addresses, memories and chat list.");
    s5.appendChild(h("button", { class: "btn ghost", text: "Download my data", onclick: function () {
      api("/api/account/export", {}).then(function (d) {
        var blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
        var a = h("a", { href: URL.createObjectURL(blob), download: "novion-data.json" });
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        toast("Downloaded");
      }).catch(fail);
    } }));
    wrap.appendChild(s5);
    // ---- Sign-in email
    var s6 = sect("Sign-in email", x.has_password ? "Currently " + (x.email || "not set") + ". Changing it needs your password." : "You sign in with Google, so your email follows that account.");
    if (x.has_password) {
      var ne = h("input", { class: "inp", type: "email", placeholder: "New email", autocomplete: "email" });
      var npw = h("input", { class: "inp", type: "password", placeholder: "Your password", autocomplete: "current-password" });
      s6.appendChild(h("div", { class: "split" }, field("New email", ne), field("Password", npw)));
      s6.appendChild(h("button", { class: "btn", text: "Change email", onclick: function () {
        api("/api/account/email", { email: ne.value, password: npw.value }).then(function () { toast("Email updated"); draw(); }).catch(fail);
      } }));
    }
    wrap.appendChild(s6);
    // ---- Delete account
    var s7 = sect("Delete account", "This permanently removes your chats, memories, tools, addresses and settings. It can't be undone. Download your data first if you want a copy.");
    var dpw = h("input", { class: "inp", type: "password", placeholder: "Your password", autocomplete: "current-password" });
    var dem = h("input", { class: "inp", type: "email", placeholder: "Type your account email" });
    var dcf = h("input", { class: "inp", type: "text", placeholder: "Type DELETE" });
    s7.appendChild(x.has_password ? field("Password", dpw) : field("Account email", dem));
    s7.appendChild(field("Confirm", dcf));
    s7.appendChild(h("button", { class: "btn ghost", style: "color:#FF8A8A", text: "Delete my account", onclick: function () {
      if (!confirm("Delete your account and everything in it? This can't be undone.")) return;
      api("/api/account/delete", { confirm: dcf.value, password: dpw.value, email: dem.value }).then(function () { toast("Account deleted"); setTimeout(function () { location.href = "/"; }, 800); }).catch(fail);
    } }));
    wrap.appendChild(s7);
  }
  draw();
}
function paneAccount() {
  paneAccountBase();
  var wrap = h("div");
  var hr = el.pane.querySelector ? el.pane.querySelector("hr.sep") : null;
  if (hr) el.pane.insertBefore(wrap, hr); else el.pane.appendChild(wrap);
  accountSections(wrap);
  setTimeout(billingSection, 0);
  setTimeout(twoFactorSection, 0);
}
function billingSection() {
  var sec = h("div", { style: "margin-top:26px" }, h("h3", { text: "Plan", style: "margin:0 0 8px" }, h("a", { href: "#", text: "Compare plans", style: "font-size:13px;font-weight:400;margin-left:10px", onclick: function (e) { e.preventDefault(); showPlans(); } })), h("div", { class: "empty", text: "Loading…" }));
  el.pane.appendChild(sec);
  api("/api/billing").then(function (r) {
    sec.removeChild(sec.lastChild);
    var paid = r.plan !== "free";
    var money = function (n) { return "$" + Number(n).toFixed(Number(n) % 1 ? 2 : 0); };
    sec.appendChild(h("div", { class: "item" }, h("div", { class: "row" }, icon("spark"), h("div", { class: "t" },
      h("b", { text: paid ? "You're on Novion " + r.plan_name : "You're on the Free plan" }),
      h("small", { text: paid ? (r.status === "past_due" ? "Payment failed: update your card in Manage billing" : "Renews " + (r.until ? new Date(r.until).toLocaleDateString() : "monthly")) : (r.configured ? "Pick a plan below" : "Paid plans are coming soon") })),
      paid || r.has_customer ? h("button", { class: "btn ghost small", text: "Manage billing", onclick: function () { api("/api/billing/portal", {}).then(function (x) { location.href = x.url; }).catch(fail); } }) : null)));
    sec.appendChild(h("div", { style: "margin-top:10px" }, planQuotaBox()));
    if (r.configured) {
      var tag = { basic: "30 days free, then $9.99/month", pro: "5x the usage of Basic", premium: "10x the weekly usage of Basic" };
      var grid = h("div", { class: "plangrid" });
      r.plans.forEach(function (p) {
        var current = r.plan === p.key;
        var btn = h("button", { class: "btn small" + (current ? " ghost" : ""), text: current ? "Current plan" : paid ? "Switch to " + p.name : "Choose " + p.name });
        btn.disabled = current;
        btn.onclick = function () {
          if (paid) { btn.disabled = true; api("/api/billing/change", { plan: p.key }).then(function (x) { if (x && x.url) { location.href = x.url; return; } toast("Switched to " + p.name); paneAccount(); }).catch(function (e) { btn.disabled = false; fail(e); }); }
          else { btn.disabled = true; api("/api/billing/checkout", { plan: p.key }).then(function (x) { location.href = x.url; }).catch(function (e) { btn.disabled = false; fail(e); }); }
        };
        grid.appendChild(h("div", { class: "plancard" + (current ? " on" : "") + (p.key === "pro" ? " pop" : "") }, p.key === "pro" ? h("span", { class: "badge ok plan-pop", text: "Popular" }) : null, h("b", { text: p.name }), h("div", { class: "plan-price" }, h("span", { text: money(p.price) }), h("small", { text: " USD/month" })), h("small", { class: "plan-tag", text: tag[p.key] || "" }), btn));
      });
      sec.appendChild(grid);
    }
    if (!r.is_owner) return;
    var key = h("input", { class: "inp", type: "password", placeholder: r.configured ? "Saved (" + r.mode + " mode). Paste a new key to replace it" : "sk_test_… or sk_live_…" });
    var inputs = {};
    sec.appendChild(h("h3", { text: "Billing setup (owner only)", style: "margin:22px 0 6px" }));
    sec.appendChild(h("p", { style: "color:var(--muted);margin:0 0 8px", html: md("Paste your **Stripe secret key** (Stripe Dashboard → Developers → API keys). Start with a **test** key and Stripe's test card 4242 4242 4242 4242, then switch to your live key. Novion creates the products, webhook and billing portal in Stripe automatically.") }));
    sec.appendChild(field("Stripe secret key", key));
    var row = h("div", { class: "split" });
    r.plans.forEach(function (p) { inputs[p.key] = h("input", { class: "inp", type: "number", min: "1", step: "0.01", value: p.price }); row.appendChild(field(p.name + " ($/month)", inputs[p.key])); });
    sec.appendChild(row);
    sec.appendChild(h("button", { class: "btn", text: "Save billing setup", onclick: function () { var prices = {}; Object.keys(inputs).forEach(function (k) { prices[k] = inputs[k].value; }); api("/api/billing/admin", { secret_key: key.value || undefined, prices: prices }).then(function (x) { toast(x.mode ? "Stripe connected (" + x.mode + " mode)" + (x.charges_enabled === false ? ": finish activating your Stripe account to take live payments" : "") : "Saved"); paneAccount(); }).catch(fail); } }));
  }).catch(fail);
}
function paneAccountBase() {
  paneHead("Account", S.user.guest ? "You're using Novion as a guest. Create an account to keep your chats, tools and connectors and sign in anywhere." : "Signed in as " + S.user.email);
  if (S.user.guest) {
    var email = h("input", { class: "inp", type: "email", placeholder: "Email" });
    var pass = h("input", { class: "inp", type: "password", placeholder: "Password (8+ characters)" });
    el.pane.appendChild(field("Email", email)); el.pane.appendChild(field("Password", pass));
    var gb19 = h("button", { class: "btn ghost", style: "display:none", text: "Continue with Google", onclick: function () { location.href = "/api/auth/google"; } });
    el.pane.appendChild(gb19); api("/api/auth/me").then(function (r) { if (r.google) gb19.style.display = ""; }).catch(function () {});
    el.pane.appendChild(h("button", { class: "btn", text: "Create account", onclick: function () { api("/api/auth/signup", { email: email.value, password: pass.value }).then(function () { location.reload(); }).catch(fail); } }));
  }
  el.pane.appendChild(h("hr", { class: "sep" }));
  el.pane.appendChild(h("div", { class: "md", style: "font-size:13.5px;color:var(--muted)", html: md("**Engine:** your default model (Settings → Models) runs every chat, tool call and connector, with automatic switching when a free limit runs out.\n\n**Search:** " + (S.features.search === "brave" ? "Brave Search API" : "free DuckDuckGo results") + "\n\n**Code tools:** " + (S.features.codeTools ? "enabled" : "off (needs the Workers Paid plan for sandboxed code)")) }));
  el.pane.appendChild(h("button", { class: "btn ghost", style: "margin-top:16px", onclick: function () { api("/api/auth/logout", {}).then(function () { location.href = "/"; }); } }, icon("logout"), "Sign out"));
}


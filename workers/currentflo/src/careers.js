// CurrentFlo careers: /join application form and the owner-only /applications list. Added 2026-12-18.
const AREAS = ["Software and AI development", "Design", "Sales", "Marketing and social media", "Customer support", "Operations", "Something else"];
const HOURS = ["Full time", "Part time", "Contract or project work", "Flexible"];
const STATUSES = ["new", "reviewing", "interview", "accepted", "declined"];
const TABLE = "CREATE TABLE IF NOT EXISTS applications (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT DEFAULT (datetime('now')), name TEXT, email TEXT, phone TEXT, location TEXT, area TEXT, hours TEXT, link TEXT, experience TEXT, why TEXT, consent INTEGER, status TEXT DEFAULT 'new', notes TEXT DEFAULT '', ip_hash TEXT)";
const opts = a => a.map(x => "<option>" + x + "</option>").join("");
const json = (d, s) => new Response(JSON.stringify(d), { status: s || 200, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const CSS = "<style>.card:before{pointer-events:none}.jf.card:hover,.ap .card:hover{transform:none}.jf form,.ap .card>*{position:relative;z-index:1}.jf{max-width:720px;margin:0 auto;text-align:left}.jf .two{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}@media(max-width:640px){.jf .two{grid-template-columns:1fr}}.jf label{display:block;font-weight:700;font-size:15px;margin:0 0 18px}.jf label small{font-weight:500;color:var(--ink)}.jf input,.jf select,.jf textarea{display:block;width:100%;margin-top:6px;padding:13px 14px;border:1.5px solid #c3d0e6;border-radius:12px;background:#fff;color:var(--navy);font:500 16px/1.5 inherit;font-family:inherit}.jf textarea{min-height:120px;resize:vertical}.jf input:focus,.jf select:focus,.jf textarea:focus{outline:3px solid rgba(21,96,238,.25);border-color:var(--blue)}.jf label.ck{display:flex;gap:12px;align-items:flex-start;font-weight:500;color:var(--ink)}.jf label.ck input{width:20px;height:20px;margin:2px 0 0;flex:none}.jf button,.ap button{border:0;cursor:pointer;font-family:inherit}.jf button:disabled{opacity:.6}.jf .hp{position:absolute;left:-9999px}.msg{margin-top:16px;font-weight:600;color:#b42318}.ap{max-width:860px;margin:0 auto;text-align:left}.ap .card{margin-bottom:16px;padding:24px}.ap dl{margin:14px 0 0}.ap dt{font-size:13px;font-weight:700;color:var(--ink);margin-top:12px}.ap dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.ap a{color:var(--blue);text-decoration:underline}.ap select,.ap input,.ap textarea{font:500 16px inherit;font-family:inherit;padding:10px 12px;border:1.5px solid #c3d0e6;border-radius:10px;background:#fff;color:var(--navy);max-width:100%}.ap textarea{width:100%;min-height:70px;margin:10px 0}.ap .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:16px}</style>";

function shell(about, title, desc, main, extraHead) {
  const a = about.indexOf('<header class="page">'), f = about.indexOf("<footer>");
  return about.slice(0, a).replace("<title>About CurrentFlo</title>", "<title>" + title + "</title>").replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + desc + '">').replace("</head>", CSS + (extraHead || "") + "</head>") + main + about.slice(f);
}

function joinClient() {
  var f = document.getElementById("jf"), m = document.getElementById("jm"), b = document.getElementById("jb");
  f.addEventListener("submit", async function (e) {
    e.preventDefault(); m.textContent = "";
    var d = {}; new FormData(f).forEach(function (v, k) { d[k] = v; }); d.consent = f.elements.consent.checked;
    b.disabled = true; b.textContent = "Sending…";
    try {
      var r = await fetch("/api/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error || "Your application did not send. Please try again.");
      var box = document.getElementById("jbox"); box.innerHTML = "<h2 tabindex='-1'>Application sent</h2><p class='lead'>Thank you. We read every application and will use your email or phone if we want to talk.</p><a class='btn p' href='/'>Back to CurrentFlo</a>";
      box.querySelector("h2").focus(); box.scrollIntoView({ block: "center" });
    } catch (x) { m.textContent = x.message; b.disabled = false; b.textContent = "Send application"; }
  });
}

export function joinPage(about) {
  const main = '<header class="page"><div class="eyebrow">Opportunity</div><h1>Join <span class="g">our team.</span></h1><p class="sub">CurrentFlo is growing. If you want to help build Novion and the products around it, tell us who you are and what you do well.</p></header>' +
    '<section><div class="card jf" id="jbox"><form id="jf" class="ph-no-capture"><div class="two">' +
    '<label>Full name<input name="name" required maxlength="100" autocomplete="name"></label>' +
    '<label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>' +
    '<label>Phone <small>(optional)</small><input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>' +
    '<label>City and state<input name="location" required maxlength="120"></label>' +
    '<label>What would you like to do?<select name="area" required><option value="">Choose one</option>' + opts(AREAS) + '</select></label>' +
    '<label>Availability<select name="hours" required><option value="">Choose one</option>' + opts(HOURS) + '</select></label></div>' +
    '<label>Link to your work <small>(optional: GitHub, LinkedIn, portfolio or resume)</small><input name="link" maxlength="300" inputmode="url" placeholder="https://"></label>' +
    '<label>Your experience<textarea name="experience" required maxlength="3000"></textarea></label>' +
    '<label>Why CurrentFlo?<textarea name="why" required maxlength="3000"></textarea></label>' +
    '<div class="hp" aria-hidden="true"><label>Leave this empty<input name="company_website" tabindex="-1" autocomplete="off"></label></div>' +
    '<label class="ck"><input type="checkbox" name="consent" required><span>CurrentFlo may keep these details to review my application and contact me about it.</span></label>' +
    '<button class="btn p" id="jb" type="submit">Send application</button><p class="msg" id="jm" role="alert"></p></form></div></section>';
  return shell(about, "Join our team | CurrentFlo", "Apply to join the CurrentFlo team in Portland, Oregon.", main).replace("</body>", "<script>(" + joinClient + ")()</scr" + "ipt></body>");
}

function listClient() {
  var box = document.getElementById("ap"), key = "", tok = "";
  try { key = sessionStorage.getItem("cfk") || ""; tok = localStorage.getItem("cf_token") || ""; } catch (e) {}
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }
  async function call(body) {
    var h = { "content-type": "application/json" }; if (key) h["x-admin-key"] = key; else if (tok) h.authorization = "Bearer " + tok;
    var r = await fetch("/api/applications", { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var x = new Error(j.error || "Something went wrong. Try again."); x.status = r.status; throw x; }
    return j;
  }
  function login(msg) {
    box.replaceChildren(); var c = el("div", "card"); c.append(el("h3", "", "Owner sign-in"));
    var p = el("p"); p.append("Log in to the "); var a = el("a", "", "CurrentFlo CRM"); a.href = "/crm"; p.append(a, " with the owner account and come back here, or enter the admin key."); c.append(p);
    var f = el("form", "row"), i = el("input"); i.type = "password"; i.setAttribute("aria-label", "Admin key"); i.placeholder = "Admin key"; var b = el("button", "btn p", "Open");
    f.append(i, b); f.onsubmit = function (e) { e.preventDefault(); key = i.value.trim(); load(true); }; c.append(f); if (msg) c.append(el("p", "msg", msg)); box.append(c);
  }
  function card(x) {
    var c = el("article", "card"); c.append(el("h3", "", x.name), el("p", "", x.area + " · " + x.hours + " · " + x.location + " · " + new Date(x.created_at.replace(" ", "T") + "Z").toLocaleDateString()));
    var d = el("dl"); function add(k, v, href) { if (!v) return; d.append(el("dt", "", k)); var dd = el("dd"); if (href) { var a = el("a", "", v); a.href = href; a.rel = "noopener noreferrer"; dd.append(a); } else dd.textContent = v; d.append(dd); }
    add("Email", x.email, "mailto:" + x.email); add("Phone", x.phone, x.phone ? "tel:" + x.phone.replace(/[^0-9+]/g, "") : ""); add("Work", x.link, /^https?:[/][/]/i.test(x.link) ? x.link : ""); add("Experience", x.experience); add("Why CurrentFlo", x.why); c.append(d);
    var n = el("textarea"); n.value = x.notes || ""; n.setAttribute("aria-label", "Private notes"); n.placeholder = "Private notes"; c.append(n);
    var r = el("div", "row"), s = el("select"); s.setAttribute("aria-label", "Status"); ["new", "reviewing", "interview", "accepted", "declined"].forEach(function (v) { var o = el("option", "", v[0].toUpperCase() + v.slice(1)); o.value = v; o.selected = v === x.status; s.append(o); });
    var b = el("button", "btn p", "Save"), m = el("span"); m.setAttribute("role", "status"); b.onclick = async function () { b.disabled = true; m.textContent = ""; try { await call({ id: x.id, status: s.value, notes: n.value }); m.textContent = "Saved"; } catch (e) { m.textContent = e.message; } b.disabled = false; };
    r.append(s, b, m); c.append(r); return c;
  }
  async function load(tried) {
    try { var j = await call(); if (key) try { sessionStorage.setItem("cfk", key); } catch (e) {} box.replaceChildren(); if (!j.applications.length) box.append(el("p", "lead", "No applications yet. They will appear here when someone applies at currentflo.com/join.")); j.applications.forEach(function (x) { box.append(card(x)); }); }
    catch (e) { if (e.status === 401) { key = ""; try { sessionStorage.removeItem("cfk"); } catch (z) {} login(tried ? "That key did not work." : ""); } else { box.replaceChildren(el("p", "msg", e.message)); } }
  }
  load(false);
}

export function applicationsPage(about) {
  return shell(about, "Applications | CurrentFlo", "Team applications.", '<header class="page"><div class="eyebrow">Owner only</div><h1>Applications</h1></header><section><div class="ap ph-no-capture" id="ap"><p>Loading…</p></div></section>', '<meta name="robots" content="noindex">').replace("</body>", "<script>(" + listClient + ")()</scr" + "ipt></body>");
}

export async function careersApi(env, req, p, getAuth, sha256) {
  if (p === "/api/join" && req.method === "POST") {
    const b = await req.json().catch(() => ({})) || {};
    if (b.company_website) return json({ ok: true });
    const t = (k, n) => String(b[k] == null ? "" : b[k]).trim().slice(0, n);
    const v = { name: t("name", 100), email: t("email", 200), phone: t("phone", 30), location: t("location", 120), area: t("area", 60), hours: t("hours", 60), link: t("link", 300), experience: t("experience", 3000), why: t("why", 3000) };
    if (!v.name || !v.location || !v.experience || !v.why) return json({ error: "Please fill in your name, city, experience and why you want to join." }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) return json({ error: "Please enter a valid email." }, 400);
    if (!AREAS.includes(v.area) || !HOURS.includes(v.hours)) return json({ error: "Please choose what you would like to do and your availability." }, 400);
    if (b.consent !== true) return json({ error: "Please check the box so we can review your application." }, 400);
    if (v.link && !/^https?:\/\//i.test(v.link)) v.link = "https://" + v.link;
    await env.DB.prepare(TABLE).run();
    const ip = await sha256((env.ADMIN_KEY || "") + "|join|" + (req.headers.get("cf-connecting-ip") || ""));
    const c = await env.DB.prepare("SELECT COUNT(*) n FROM applications WHERE ip_hash=? AND created_at>datetime('now','-1 hour')").bind(ip).first();
    if (c.n >= 5) return json({ error: "Too many applications from this connection. Please try again in an hour." }, 429);
    await env.DB.prepare("INSERT INTO applications (name,email,phone,location,area,hours,link,experience,why,consent,ip_hash) VALUES (?,?,?,?,?,?,?,?,?,1,?)").bind(v.name, v.email, v.phone, v.location, v.area, v.hours, v.link, v.experience, v.why, ip).run();
    return json({ ok: true });
  }
  if (p === "/api/applications") {
    const A = await getAuth(req, env);
    if (!A || A.team_id !== 1 || A.role !== "owner" || A.is_guest || A.via_key) return json({ error: "Unauthorized" }, 401);
    await env.DB.prepare(TABLE).run();
    if (req.method === "POST") {
      const b = await req.json().catch(() => ({})) || {};
      if (!Number.isInteger(b.id) || !STATUSES.includes(b.status)) return json({ error: "Bad request" }, 400);
      await env.DB.prepare("UPDATE applications SET status=?, notes=? WHERE id=?").bind(b.status, String(b.notes || "").slice(0, 4000), b.id).run();
      return json({ ok: true });
    }
    const r = await env.DB.prepare("SELECT id,created_at,name,email,phone,location,area,hours,link,experience,why,status,notes FROM applications ORDER BY id DESC LIMIT 500").all();
    return json({ applications: r.results });
  }
  return null;
}

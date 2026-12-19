// Owner-only account manager at /admin. Every /api/admin route checks OWNER_ID on the server.
// House rule: no template literals.
import { json, err, body, now } from "./util.js";
import { all, one, run } from "./db.js";
import { adminClear2fa } from "./twofa.js";

const PLANS = ["free", "basic", "pro", "premium"];

export async function adminRoutes(env, req, path, user) {
  if (!env.OWNER_ID || user.id !== env.OWNER_ID) return err("Owner only.", 403);
  await run(env, "CREATE TABLE IF NOT EXISTS plan_msgs (user_id TEXT, day TEXT, msgs INTEGER DEFAULT 0, PRIMARY KEY (user_id, day))");
  await run(env, "CREATE TABLE IF NOT EXISTS user_2fa (user_id TEXT PRIMARY KEY, secret TEXT, enabled INTEGER DEFAULT 0, recovery TEXT, created INTEGER)");
  if (path === "/api/admin/users" && req.method === "GET") {
    const p = new URL(req.url).searchParams;
    const q = "%" + String(p.get("q") || "").slice(0, 80) + "%";
    const guests = p.get("guests") === "1" ? 1 : 0;
    const users = await all(env, "SELECT u.id, u.email, u.name, u.guest, u.created, u.plan, u.plan_status, u.stripe_sub IS NOT NULL AS paying, b.user_id IS NOT NULL AS suspended, (SELECT enabled FROM user_2fa f WHERE f.user_id = u.id) AS twofa, (SELECT SUM(msgs) FROM plan_msgs m WHERE m.user_id = u.id) AS total, (SELECT MAX(day) FROM plan_msgs m WHERE m.user_id = u.id) AS last_day, (SELECT msgs FROM plan_msgs m WHERE m.user_id = u.id ORDER BY day DESC LIMIT 1) AS last_msgs FROM users u LEFT JOIN blocked_users b ON b.user_id = u.id WHERE (u.guest = 0 OR ? = 1 OR u.guest IS NULL) AND (COALESCE(u.email, '') LIKE ? OR COALESCE(u.name, '') LIKE ?) ORDER BY u.created DESC LIMIT 500", guests, q, q);
    const counts = await one(env, "SELECT SUM(CASE WHEN guest = 1 THEN 0 ELSE 1 END) AS accounts, SUM(CASE WHEN guest = 1 THEN 1 ELSE 0 END) AS guests FROM users");
    return json({ users: users, counts: counts, owner: env.OWNER_ID });
  }
  if (req.method !== "POST") return err("Not found", 404);
  const b = await body(req);
  const t = await one(env, "SELECT id, stripe_sub FROM users WHERE id = ?", String(b.id || ""));
  if (!t) return err("No such account.", 404);
  if (t.id === env.OWNER_ID) return err("The owner account can't be changed here.", 400);
  if (path === "/api/admin/suspend") {
    if (b.on) {
      await run(env, "INSERT OR IGNORE INTO blocked_users (user_id, created) VALUES (?, ?)", t.id, now());
      await run(env, "UPDATE automations SET enabled = 0 WHERE user_id = ?", t.id);
    } else await run(env, "DELETE FROM blocked_users WHERE user_id = ?", t.id);
  } else if (path === "/api/admin/reset-usage") {
    await run(env, "DELETE FROM plan_msgs WHERE user_id = ? AND day = (SELECT MAX(day) FROM plan_msgs WHERE user_id = ?)", t.id, t.id);
  } else if (path === "/api/admin/plan") {
    const plan = String(b.plan || "");
    if (PLANS.indexOf(plan) < 0) return err("Pick a plan.", 400);
    if (t.stripe_sub) return err("This account pays through Stripe. Change it there.", 400);
    await run(env, "UPDATE users SET plan = ?, plan_status = ? WHERE id = ?", plan, plan === "free" ? "" : "active", t.id);
  } else if (path === "/api/admin/reset-2fa") {
    await adminClear2fa(env, t.id);
  } else return err("Not found", 404);
  return json({ ok: true });
}

function client() {
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function api(path, data) {
    return fetch(path, data ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : {}).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.status); return j; });
    });
  }
  function fail(e) { $("msg").textContent = e.message; }
  function act(path, data, ask) { if (ask && !confirm(ask)) return load(); api(path, data).then(load).catch(fail); }
  function button(label, fn) { var b = el("button", label); b.onclick = fn; return b; }
  function card(u, owner) {
    var c = el("div", null, "card"), who = u.email || (u.guest ? "Guest" : u.id);
    c.appendChild(el("b", who));
    c.appendChild(el("div", (u.name || "") + " · joined " + (u.created ? new Date(u.created < 1e12 ? u.created * 1000 : u.created).toLocaleDateString() : "?"), "dim"));
    c.appendChild(el("div", (u.total || 0) + " messages total" + (u.last_day ? " · " + u.last_msgs + " on " + u.last_day : ""), "dim"));
    if (u.id === owner) { c.appendChild(el("div", "Owner (you)", "dim")); return c; }
    if (u.suspended) c.appendChild(el("div", "SUSPENDED", "bad"));
    if (u.twofa) c.appendChild(el("div", "Two-step verification on", "dim"));
    var row = el("div", null, "row"), s = el("select");
    ["free", "basic", "pro", "premium"].forEach(function (p) { var o = el("option", p); o.value = p; s.appendChild(o); });
    s.value = u.plan || "free"; s.disabled = !!u.paying;
    s.onchange = function () { act("/api/admin/plan", { id: u.id, plan: s.value }, "Set " + who + " to " + s.value + "?"); };
    row.appendChild(s);
    row.appendChild(button("Reset usage", function () { act("/api/admin/reset-usage", { id: u.id }); }));
    row.appendChild(button(u.suspended ? "Restore" : "Suspend", function () { act("/api/admin/suspend", { id: u.id, on: !u.suspended }, u.suspended ? null : "Suspend " + who + "? Their automations are switched off too."); }));
    if (u.twofa) row.appendChild(button("Reset two-step", function () { act("/api/admin/reset-2fa", { id: u.id }, "Turn off two-step verification for " + who + "? Only do this after confirming who they are (for example, a reply from their account email)."); }));
    c.appendChild(row);
    return c;
  }
  function load() {
    api("/api/admin/users?q=" + encodeURIComponent($("q").value) + "&guests=" + ($("g").checked ? 1 : 0)).then(function (d) {
      $("msg").textContent = (d.counts.accounts || 0) + " accounts, " + (d.counts.guests || 0) + " guests";
      $("list").textContent = "";
      d.users.forEach(function (u) { $("list").appendChild(card(u, d.owner)); });
    }).catch(function (e) { $("list").textContent = ""; $("msg").textContent = e.message + " Sign in to Novion with the owner account, then reload."; });
  }
  function apps() {
    api("/api/admin/explore").then(function (d) {
      var box = $("apps"); box.textContent = "";
      $("am").textContent = d.apps.length ? d.apps.filter(function (a) { return a.reports; }).length + " reported, " + d.apps.filter(function (a) { return a.state === "on"; }).length + " in Explore" : "Nothing listed or reported yet.";
      d.apps.forEach(function (a) {
        var c = el("div", null, "card"), l = el("a", a.title); l.href = "/a/" + a.slug; l.target = "_blank"; l.rel = "noopener"; l.style.color = "#8ec5ff"; c.appendChild(l);
        c.appendChild(el("div", ({ on: "In Explore", held: "Held", down: "Off Explore", off: "Not listed" })[a.state || "off"] + " · " + (a.email || (a.guest ? "Guest" : "?")) + (a.reason ? " · " + a.reason : ""), "dim"));
        (a.notes || []).forEach(function (n) { c.appendChild(el("div", "Reported: " + (d.why[n.why] || n.why) + (n.note ? " (\u201c" + n.note + "\u201d)" : ""), "bad")); });
        var row = el("div", null, "row");
        function go(label, action, ask) { row.appendChild(button(label, function () { if (ask && !confirm(ask)) return; api("/api/admin/explore", { app: a.app, action: action }).then(apps).catch(fail); })); }
        if (a.reports) go("Dismiss reports", "clear");
        if (a.state === "on") go("Take off Explore", "hide"); else go("Put in Explore", "allow");
        go("Unpublish", "unpublish", "Take " + a.title + " offline? Its link stops working and its owner can't publish it again.");
        c.appendChild(row); box.appendChild(c);
      });
    }).catch(function () {});
  }
  $("q").oninput = load; $("g").onchange = load; load(); apps();
}

export function adminPage() {
  var css = "body{background:#0b0b0c;color:#ececef;font:15px system-ui;margin:0 auto;padding:16px;max-width:720px}input,select,button{background:#1c1c20;color:#ececef;border:1px solid #333;border-radius:8px;padding:9px;font:inherit}#q{width:100%;box-sizing:border-box;margin-bottom:8px}.card{border:1px solid #26262b;border-radius:12px;padding:12px;margin:10px 0;overflow-wrap:anywhere}.row{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.dim{color:#9a9aa3;font-size:13px}.bad{color:#f87171}";
  var html = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Novion Admin</title><style>" + css + "</style><h2>Novion Admin</h2><details><summary>Apps in Explore and reports</summary><p id=am class=dim></p><div id=apps></div></details><input id=q placeholder='Search email or name'><label><input type=checkbox id=g> Show guests</label><p id=msg class=dim></p><div id=list></div><script>(" + client.toString() + ")()</script>";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } });
}

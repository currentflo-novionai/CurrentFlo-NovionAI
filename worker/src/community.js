// Novion v25: the Community. Makers get a public page (/community/by/name), every listed project gets a page with a
// maker's note and comments (/community/p/name), and /community shows what is new, liked and remixed.
// Nothing about a person is public until they pick a maker name, and only what they type there is shown.
// House rule: no template literals.
import { json, err, body, now, uid, hmac } from "./util.js";
import { isUnverified } from "./verify.js";
import { all, one, run } from "./db.js";
import { rude22, homeTables } from "./appkit.js";
import { listed25, CSS25, ring25, heart25, nameProblem, SITE22 } from "./explore.js";

const HOUR = 3600000;
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const clean = (s, n) => String(s || "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
let ready = false, memo = { at: 0, by: new Map() };

async function tables(env) {
  if (ready) return;
  await homeTables(env);
  const ok = await one(env, "SELECT (SELECT COUNT(*) FROM makers WHERE user_id = '') + (SELECT COUNT(*) FROM app_comments WHERE id = '') + (SELECT COUNT(*) FROM comment_flags WHERE comment = '') + (SELECT COUNT(story) FROM app_homes WHERE app = '') + (SELECT COUNT(*) FROM notify_off WHERE user_id = '') + (SELECT COUNT(*) FROM comment_mail WHERE app = '') + (SELECT COUNT(picked) FROM app_homes WHERE app = '') AS n").then(() => true, () => false);
  if (!ok) {
    for (const s of [
      "CREATE TABLE IF NOT EXISTS makers (user_id TEXT PRIMARY KEY, handle TEXT UNIQUE, name TEXT, bio TEXT, link TEXT, created INTEGER, updated INTEGER, renamed INTEGER)",
      "CREATE TABLE IF NOT EXISTS app_comments (id TEXT PRIMARY KEY, app TEXT, user_id TEXT, body TEXT, created INTEGER, flags INTEGER DEFAULT 0, state TEXT DEFAULT 'on')",
      "CREATE INDEX IF NOT EXISTS app_comments_a ON app_comments(app, created)",
      "CREATE TABLE IF NOT EXISTS comment_flags (comment TEXT, user_id TEXT, PRIMARY KEY (comment, user_id))",
      "CREATE TABLE IF NOT EXISTS notify_off (user_id TEXT PRIMARY KEY, at INTEGER)",
      "CREATE TABLE IF NOT EXISTS comment_mail (app TEXT PRIMARY KEY, at INTEGER)",
    ]) await run(env, s);
    const col = await one(env, "SELECT COUNT(story) AS n FROM app_homes WHERE app = ''").then(() => true, () => false);
    if (!col) await run(env, "ALTER TABLE app_homes ADD COLUMN story TEXT");
    const pk = await one(env, "SELECT COUNT(picked) AS n FROM app_homes WHERE app = ''").then(() => true, () => false);
    if (!pk) await run(env, "ALTER TABLE app_homes ADD COLUMN picked INTEGER DEFAULT 0");
  }
  ready = true;
}
// What Explore knows about each listed project, plus its maker, remixes, note and comment count.
async function projects(env) {
  await tables(env);
  const rows = await listed25(env);
  if (now() - memo.at > 60000) {
    const x = await all(env, "SELECT h.slug, h.app, h.user_id AS uid, h.story, m.handle, m.name AS mname, COALESCE(p.remixes, 0) AS remixes, p.token, p.remix AS rmx, COALESCE(h.picked, 0) AS picked, (SELECT COUNT(*) FROM app_comments c WHERE c.app = h.app AND c.state = 'on') AS talk FROM app_homes h JOIN pubs p ON p.artifact_id = h.app AND p.revoked = 0 LEFT JOIN makers m ON m.user_id = h.user_id WHERE h.state = 'on'");
    memo = { at: now(), by: new Map(x.map((r) => [r.slug, r])) };
  }
  return rows.map((r) => Object.assign({ remixes: 0, talk: 0 }, r, memo.by.get(r.slug) || {}));
}
const who = (r) => (r.handle ? "@" + r.handle : r.maker || "");
const card = (r) => "<a class=\"c\" href=\"/community/p/" + r.slug + "\"><span class=\"pic\">" + (r.img ? "<img src=\"" + esc(r.img) + "\" alt=\"\" width=\"1200\" height=\"630\" loading=\"lazy\">" : "") + "</span><span class=\"tx\"><b>" + esc(r.title) + "</b><span>" + esc(r.blurb) + "</span><small>" + (who(r) ? "<i>by " + esc(who(r)) + "</i>" : "") + (r.likes ? "<i>" + heart25 + r.likes + "</i>" : "") + (r.remixes ? "<i>" + plural(r.remixes, "remix").replace("remixs", "remixes") + "</i>" : "") + (r.talk ? "<i>" + plural(r.talk, "comment") + "</i>" : "") + "</small></span></a>";
const CSS = "@media(max-width:480px){.top nav{gap:12px}.top nav a:first-child{display:none}}.top nav a:not(.go):hover{color:var(--t)}.pf{display:flex;gap:16px;align-items:center;padding-top:34px}.av{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#8ec5ff,#22d3ee);color:#031a20;font:700 30px 'Space Grotesk',system-ui,sans-serif;flex:none}.pf h1{font-size:clamp(28px,6vw,44px)}.pf p{margin:4px 0 0;color:var(--m)}.st{display:flex;gap:18px;flex-wrap:wrap;margin-top:16px;color:var(--m);font-size:14.5px}.st b{color:var(--t)}.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.chips a{display:flex;align-items:center;gap:8px;min-height:42px;padding:0 14px;border:1px solid var(--l);border-radius:999px;color:var(--m);font-size:14.5px}.chips a:hover{border-color:var(--a);color:var(--t)}.chips b{color:var(--t);font-weight:600}" +
  ".pj{display:grid;gap:22px;margin-top:30px}.pj img{display:block;width:100%;aspect-ratio:1200/630;object-fit:cover;border-radius:18px;border:1px solid var(--l);background:var(--p)}.pj h1{font-size:clamp(30px,6vw,46px);line-height:1.05}.by{color:var(--m);margin:8px 0 0}.by a{color:var(--a)}.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}.gh{display:inline-flex;align-items:center;min-height:42px;padding:0 18px;border:1px solid var(--l);border-radius:999px;color:var(--t);font:600 15px Inter,system-ui,sans-serif;background:none;cursor:pointer}.gh:hover{border-color:var(--a)}.note{margin-top:18px;padding:14px 16px;border:1px solid var(--l);border-radius:16px;background:var(--p);white-space:pre-wrap;overflow-wrap:anywhere}.note small{display:block;color:var(--m);margin-bottom:4px}" +
  ".cm{display:grid;gap:10px;margin-top:14px;max-width:720px}.cm>div{padding:12px 14px;border:1px solid var(--l);border-radius:14px;background:var(--p)}.cm .h{display:flex;gap:10px;align-items:baseline;color:var(--m);font-size:13.5px}.cm .h b{color:var(--t);font-size:14.5px}.cm .h a{color:var(--a)}.cm .h button{margin-left:auto;background:none;border:0;color:#7f97ad;font:13px Inter,system-ui,sans-serif;cursor:pointer;padding:4px 0 4px 8px}.cm p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.fm{display:grid;gap:12px;margin-top:14px;max-width:640px}.fm label{display:grid;gap:5px;color:var(--m);font-size:14px}.fm input,.fm textarea{width:100%;padding:12px 14px;border:1px solid var(--l);border-radius:12px;background:var(--p);color:var(--t);font:16px Inter,system-ui,sans-serif}.fm textarea{min-height:92px;resize:vertical}.fm .go{justify-self:start}.msg{color:var(--m);font-size:14.5px;min-height:22px}.msg.bad{color:#ff9d9d}.msg.ok{color:#5eead4}.steps{display:grid;gap:12px;margin-top:18px}.steps div{padding:14px 16px;border:1px solid var(--l);border-radius:16px;background:rgba(0,0,0,.25)}.steps b{display:block}.steps span{color:var(--m);font-size:15px}@media(min-width:760px){.pj{grid-template-columns:1.2fr 1fr;align-items:start}.steps{grid-template-columns:repeat(3,1fr)}}";
const POST = "function nvPost(p,d){return fetch('/api/community/'+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Try again.');return j})})}function nvSay(id,t,k){var e=document.getElementById(id);if(e){e.textContent=t;e.className='msg'+(k?' '+k:'')}}";

function shell(o) {
  const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><title>" + esc(o.title) + "</title><meta name=\"description\" content=\"" + esc(o.desc) + "\"><link rel=\"canonical\" href=\"" + SITE22 + o.path + "\">" + (o.hide ? "<meta name=\"robots\" content=\"noindex\">" : "") +
    "<meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"Novion\"><meta property=\"og:title\" content=\"" + esc(o.title) + "\"><meta property=\"og:description\" content=\"" + esc(o.desc) + "\"><meta property=\"og:url\" content=\"" + SITE22 + o.path + "\"><meta property=\"og:image\" content=\"" + SITE22 + esc(o.img || "/og-v4.png") + "\"><meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"theme-color\" content=\"#000000\"><link rel=\"icon\" href=\"/icon-192.png\"><style>" + CSS25 + CSS + "</style></head><body>" +
    "<header class=\"w top\"><a class=\"br\" href=\"/\">" + ring25 + "Novion</a><nav><a href=\"/explore\">Explore</a><a href=\"/community\">Community</a><a class=\"go\" href=\"/community/me\">Share yours</a></nav></header><main class=\"w\">" + o.main + "</main>" +
    "<footer><div class=\"w\"><span>\u00a9 2026 CurrentFlo</span><a href=\"/tools\">Free tools</a><a href=\"/explore\">Explore</a><a href=\"/community\">Community</a><a href=\"/terms\">Terms</a><a href=\"/privacy\">Privacy</a><a href=\"mailto:help@novionai.currentflo.com\">Help</a></div></footer>" + (o.js ? "<script>" + POST + o.js + "</script>" : "") + "</body></html>";
  return new Response(html, { status: o.status || 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": o.live ? "private, no-store" : "public, max-age=120", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" } });
}
const sec = (title, sub, list) => (list.length ? "<section><div class=\"sh\"><h2>" + title + "</h2></div><p class=\"sd\">" + sub + "</p><div class=\"gr\">" + list.map(card).join("") + "</div></section>" : "");

async function homePage(env) {
  const rows = await projects(env), mk = new Map();
  for (const r of rows) if (r.handle) { const m = mk.get(r.handle) || { handle: r.handle, name: r.mname, n: 0, likes: 0 }; m.n++; m.likes += r.likes; mk.set(r.handle, m); }
  const makers = [...mk.values()].sort((a, b) => b.likes * 2 + b.n - (a.likes * 2 + a.n)).slice(0, 16);
  const picks = rows.filter((r) => r.picked).sort((a, b) => b.picked - a.picked).slice(0, 6);
  const fresh = rows.slice().sort((a, b) => b.at - a.at).slice(0, 6), loved = rows.filter((r) => r.likes).sort((a, b) => b.likes - a.likes).slice(0, 6), mixed = rows.filter((r) => r.remixes).sort((a, b) => b.remixes - a.remixes).slice(0, 6), talked = rows.filter((r) => r.talk).sort((a, b) => b.talk - a.talk).slice(0, 3);
  const main = "<div class=\"hd\"><h1>Community</h1><p>Projects people built with Novion, and the people who built them. Open one, leave a note for its maker, then remix it into your own.</p><div class=\"row\"><a class=\"go\" href=\"/community/me\">Share your project</a><a class=\"gh\" href=\"/explore\">Browse everything</a></div></div>" +
    sec("Picked by Novion", "Projects worth trying first.", picks) + sec("New", "The latest projects people shared.", fresh) + sec("Most liked", "What visitors keep coming back to.", loved) + sec("Most remixed", "Projects other people built on.", mixed) + sec("People are talking about", "Projects with the most comments.", talked) +
    (makers.length ? "<section><div class=\"sh\"><h2>Makers</h2></div><p class=\"sd\">People sharing what they build.</p><div class=\"chips\">" + makers.map((m) => "<a href=\"/community/by/" + m.handle + "\"><b>" + esc(m.name || "@" + m.handle) + "</b>" + plural(m.n, "project") + "</a>").join("") + "</div></section>" : "") +
    (rows.length ? "" : "<p class=\"no\">Nothing is shared yet. Be the first.</p>") +
    "<div class=\"mk\"><h2>Share what you made</h2><p>Anything you build with Novion can go here, from a game to a tool you coded on your own computer.</p><div class=\"steps\"><div><b>1. Build it</b><span>Describe it in Novion, or build it in Code mode on your computer and say \u201cpublish this\u201d.</span></div><div><b>2. Publish and list it</b><span>Press Publish on your project, then choose List in Explore.</span></div><div><b>3. Pick your maker name</b><span>Your projects then show up together on your own page.</span></div></div><div class=\"row\"><a class=\"go\" href=\"/\">Start building</a><a class=\"gh\" href=\"/community/me\">Set your maker name</a></div></div>";
  return shell({ title: "Novion Community: projects people built and shared", desc: "See what people are building with Novion, meet the makers, leave a comment and remix any project into your own.", path: "/community", main, img: fresh[0] && fresh[0].img });
}
async function makerPage(env, handle) {
  await tables(env);
  const m = await one(env, "SELECT handle, name, bio, link, created FROM makers WHERE handle = ?", handle);
  if (!m) return shell({ title: "Maker not found", desc: "No maker has that name.", path: "/community", hide: true, status: 404, main: "<div class=\"hd\"><h1>No maker has that name</h1><p>See who is sharing in the <a href=\"/community\" style=\"color:var(--a)\">Community</a>.</p></div>" });
  const rows = (await projects(env)).filter((r) => r.handle === m.handle), likes = rows.reduce((a, r) => a + r.likes, 0), mixes = rows.reduce((a, r) => a + r.remixes, 0), name = m.name || "@" + m.handle;
  const main = "<div class=\"pf\"><div class=\"av\" aria-hidden=\"true\">" + esc(name.replace(/^@/, "").slice(0, 1).toUpperCase()) + "</div><div><h1>" + esc(name) + "</h1><p>@" + esc(m.handle) + "</p></div></div>" + (m.bio ? "<p class=\"sd\" style=\"margin-top:16px;font-size:16.5px;color:var(--t)\">" + esc(m.bio) + "</p>" : "") +
    "<div class=\"st\"><span><b>" + rows.length + "</b> " + (rows.length === 1 ? "project" : "projects") + "</span><span><b>" + likes + "</b> likes</span><span><b>" + mixes + "</b> remixes</span><span>Sharing since " + day(m.created) + "</span>" + (m.link ? "<a href=\"" + esc(m.link) + "\" rel=\"nofollow ugc noopener\" target=\"_blank\" style=\"color:var(--a)\">" + esc(m.link.replace(/^https:\/\//, "").replace(/\/$/, "").slice(0, 40)) + "</a>" : "") + "</div>" +
    (rows.length ? "<div class=\"gr\" style=\"margin-top:28px\">" + rows.map(card).join("") + "</div>" : "<p class=\"no\">No projects listed yet.</p>");
  return shell({ title: name + " on Novion", desc: (m.bio || name + " shares projects built with Novion.").slice(0, 160), path: "/community/by/" + m.handle, main, img: rows[0] && rows[0].img });
}
async function projectPage(env, url, slug, user) {
  const rows = await projects(env), r = rows.find((x) => x.slug === slug);
  if (!r) return Response.redirect(url.origin + "/community", 302);
  const me = user && !user.guest ? user : null, mine = !!me && me.id === r.uid, boss = !!me && !!env.OWNER_ID && me.id === env.OWNER_ID;
  const cs = await all(env, "SELECT c.id, c.user_id AS uid, c.body, c.created, m.handle, m.name AS mname FROM app_comments c LEFT JOIN makers m ON m.user_id = c.user_id WHERE c.app = ? AND c.state = 'on' ORDER BY c.created DESC LIMIT 80", r.app);
  const more = rows.filter((x) => x.slug !== slug && r.handle && x.handle === r.handle).slice(0, 3);
  // v27: where it came from, and what people built from it (a remix chat whose app was later listed).
  const parent = await one(env, "SELECT h.slug FROM artifacts a JOIN pub_remixes x ON x.conv_id = a.conv_id JOIN pubs p ON p.token = x.token JOIN app_homes h ON h.app = p.artifact_id AND h.state = 'on' WHERE a.id = ? AND h.app <> ?", r.app, r.app).catch(() => null);
  const kids = await all(env, "SELECT DISTINCT h.slug FROM pubs p JOIN pub_remixes x ON x.token = p.token JOIN artifacts a ON a.conv_id = x.conv_id JOIN app_homes h ON h.app = a.id AND h.state = 'on' WHERE p.artifact_id = ? AND p.revoked = 0 AND h.app <> ? LIMIT 12", r.app, r.app).catch(() => []);
  const from = parent ? rows.find((x) => x.slug === parent.slug) : null, mixes = kids.map((k) => rows.find((x) => x.slug === k.slug)).filter(Boolean);
  const item = (c) => "<div><div class=\"h\"><b>" + (c.handle ? "<a href=\"/community/by/" + c.handle + "\">" + esc(c.mname || "@" + c.handle) + "</a>" : "A Novion maker") + (c.uid === r.uid ? " \u00b7 maker" : "") + "</b><span>" + day(c.created) + "</span>" + (me ? (c.uid === me.id || mine || boss ? "<button data-del=\"" + c.id + "\">Delete</button>" : "<button data-flag=\"" + c.id + "\">Report</button>") : "") + "</div><p>" + esc(c.body) + "</p></div>";
  const main = "<div class=\"pj\"><div>" + (r.img ? "<a href=\"/a/" + r.slug + "\"><img src=\"" + esc(r.img) + "\" alt=\"" + esc(r.title) + "\" width=\"1200\" height=\"630\"></a>" : "") + "</div><div><h1>" + esc(r.title) + "</h1><p class=\"by\">" + (r.handle ? "by <a href=\"/community/by/" + r.handle + "\">" + esc(r.mname || "@" + r.handle) + "</a>" : r.maker ? "by " + esc(r.maker) : "Made with Novion") + "</p><p class=\"sd\" style=\"font-size:16.5px;margin-top:12px\">" + esc(r.blurb) + "</p>" +
    "<div class=\"st\"><span><b>" + r.likes + "</b> likes</span><span><b>" + r.remixes + "</b> remixes</span><span><b>" + cs.length + "</b> comments</span></div><div class=\"row\"><a class=\"go\" href=\"/a/" + r.slug + "\">Open it</a>" + (r.rmx && /^[0-9a-f]{24}$/.test(r.token || "") ? "<a class=\"gh\" href=\"/?remix=" + r.token + "\">Remix it</a>" : "") + "<button class=\"gh\" id=\"shr\" type=\"button\">Share</button></div><div class=\"msg\" id=\"shm\" role=\"status\"></div>" +
    (from ? "<p class=\"by\" style=\"margin-top:14px\">Remixed from <a href=\"/community/p/" + from.slug + "\">" + esc(from.title) + "</a>" + (who(from) ? " by " + esc(who(from)) : "") + "</p>" : "") +
    (r.story ? "<div class=\"note\"><small>From the maker</small>" + esc(r.story) + "</div>" : "") + "</div></div>" +
    (mine ? "<section><div class=\"sh\"><h2>Your maker's note</h2></div><p class=\"sd\">Say how you made it, or what to try first. It shows on this page.</p><div class=\"fm\"><textarea id=\"st\" maxlength=\"600\" aria-label=\"Maker's note\">" + esc(r.story || "") + "</textarea><button class=\"go\" id=\"sv\">Save note</button><div class=\"msg\" id=\"sm\"></div></div></section>" : "") +
    "<section><div class=\"sh\"><h2>Comments</h2></div>" + (me ? "<div class=\"fm\"><textarea id=\"cb\" maxlength=\"500\" placeholder=\"Say what you liked, or what you would add\" aria-label=\"Your comment\"></textarea><button class=\"go\" id=\"cp\">Post comment</button><div class=\"msg\" id=\"cmsg\"></div></div>" : "<div class=\"row\"><a class=\"gh\" href=\"/\">Sign in to Novion to comment</a></div>") +
    "<div class=\"cm\">" + (cs.length ? cs.map(item).join("") : "<p class=\"sd\">No comments yet." + (me ? " Be the first." : "") + "</p>") + "</div></section>" + sec("Remixes of this", "People built these on top of it.", mixes) + sec("More from this maker", "", more);
  const js = "var S=" + JSON.stringify(slug) + ";var shr=document.getElementById('shr');if(shr)shr.onclick=function(){var u=location.origin+'/community/p/'+S,t=document.title;if(navigator.share){navigator.share({title:t,url:u}).catch(function(){})}else if(navigator.clipboard){navigator.clipboard.writeText(u).then(function(){nvSay('shm','Link copied.','ok')},function(){nvSay('shm',u,'')})}else{nvSay('shm',u,'')}};var cp=document.getElementById('cp');if(cp)cp.onclick=function(){var v=document.getElementById('cb').value;cp.disabled=true;nvPost('comment',{slug:S,body:v}).then(function(){location.reload()},function(e){cp.disabled=false;nvSay('cmsg',e.message,'bad')})};var sv=document.getElementById('sv');if(sv)sv.onclick=function(){nvPost('story',{slug:S,story:document.getElementById('st').value}).then(function(){nvSay('sm','Saved.','ok')},function(e){nvSay('sm',e.message,'bad')})};document.addEventListener('click',function(e){var t=e.target,d=t.getAttribute&&t.getAttribute('data-del'),f=t.getAttribute&&t.getAttribute('data-flag');if(d){if(confirm('Delete this comment?'))nvPost('comment/delete',{id:d}).then(function(){location.reload()},function(x){alert(x.message)})}else if(f){nvPost('comment/flag',{id:f}).then(function(){t.textContent='Reported';t.disabled=true},function(x){alert(x.message)})}});";
  return shell({ title: r.title + (who(r) ? " by " + who(r) : "") + " \u00b7 Novion Community", desc: (r.blurb || "A project built with Novion.").slice(0, 160), path: "/community/p/" + slug, main, img: r.img, js, live: true });
}
async function mePage(env, user) {
  if (!user || user.guest) return shell({ title: "Share your project", desc: "Sign in to Novion to set your maker name.", path: "/community/me", hide: true, live: true, main: "<div class=\"hd\"><h1>Share what you made</h1><p>Sign in to Novion or make a free account first. Then come back here to pick your maker name.</p><div class=\"row\"><a class=\"go\" href=\"/\">Sign in to Novion</a><a class=\"gh\" href=\"/community\">Back to the Community</a></div></div>" });
  await tables(env);
  const m = (await one(env, "SELECT handle, name, bio, link FROM makers WHERE user_id = ?", user.id)) || {}, off = await one(env, "SELECT 1 AS x FROM notify_off WHERE user_id = ?", user.id);
  const mine = await all(env, "SELECT slug, title, state FROM app_homes WHERE user_id = ? AND slug IS NOT NULL ORDER BY listed_at DESC LIMIT 60", user.id).catch(() => []);
  const on = mine.filter((x) => x.state === "on");
  const f = (id, label, val, max, hint) => "<label>" + label + "<input id=\"" + id + "\" maxlength=\"" + max + "\" value=\"" + esc(val || "") + "\" placeholder=\"" + hint + "\" autocomplete=\"off\"></label>";
  const main = "<div class=\"hd\"><h1>Your maker page</h1><p>Pick the name people see next to your projects. Only what you type here is public: never your email or your chats.</p></div><div class=\"fm\">" +
    f("h", "Maker name (letters, numbers and dashes)", m.handle, 24, "river-games") + f("n", "Display name", m.name, 40, "River Games") + "<label>About you<textarea id=\"b\" maxlength=\"200\" placeholder=\"What you like to build\">" + esc(m.bio || "") + "</textarea></label>" + f("l", "Link (optional)", m.link, 200, "https://") +
    "<label style=\"display:flex;gap:10px;align-items:center;color:var(--t)\"><input type=\"checkbox\" id=\"em\" style=\"width:20px;height:20px;accent-color:#22d3ee\"" + (off ? "" : " checked") + ">Email me when someone comments on my projects</label>" +
    "<button class=\"go\" id=\"go\">Save</button><div class=\"msg\" id=\"msg\">" + (m.handle ? "Your page: <a style=\"color:var(--a)\" href=\"/community/by/" + m.handle + "\">/community/by/" + m.handle + "</a>" : "") + "</div></div>" +
    "<section><div class=\"sh\"><h2>Your shared projects</h2></div>" + (on.length ? "<div class=\"chips\">" + on.map((x) => "<a href=\"/community/p/" + x.slug + "\"><b>" + esc(x.title || x.slug) + "</b>add a note</a>").join("") + "</div>" : "<p class=\"sd\">None yet. Open a project in Novion, press Publish, then choose List in Explore. It appears here and in the Community once it is listed.</p>") + "</section>";
  const js = "var g=function(i){return document.getElementById(i)};g('go').onclick=function(){nvPost('me',{handle:g('h').value,name:g('n').value,bio:g('b').value,link:g('l').value}).then(function(j){var e=g('msg');e.className='msg ok';e.textContent='Saved. Your page: ';var a=document.createElement('a');a.href=j.url;a.textContent=j.url;a.style.color='var(--a)';e.appendChild(a)},function(e){nvSay('msg',e.message,'bad')})};g('em').onchange=function(){var on=g('em').checked;nvPost('notify',{on:on}).then(function(){nvSay('msg',on?'Comment emails are on.':'Comment emails are off.','ok')},function(e){nvSay('msg',e.message,'bad')})};";
  return shell({ title: "Your maker page", desc: "Set your maker name on Novion.", path: "/community/me", hide: true, live: true, main, js });
}

// ---- v26: comment emails to makers, a one-click stop link, the Share window's Community box and the owner's screen
const FROM = "help@novionai.currentflo.com";
const ago = (t) => { const s = Math.round((now() - t) / 1000); return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " days ago"; };
async function mailMaker(env, app, user, text) {
  if (!env.EMAIL || !app.uid) return;
  if (await one(env, "SELECT 1 AS x FROM notify_off WHERE user_id = ?", app.uid)) return;
  const last = await one(env, "SELECT at FROM comment_mail WHERE app = ?", app.app);
  if (last && now() - last.at < 24 * HOUR) return;
  const u = await one(env, "SELECT email, guest FROM users WHERE id = ?", app.uid);
  if (!u || u.guest || !/@/.test(u.email || "") || (await isUnverified(env, app.uid))) return;
  await run(env, "INSERT INTO comment_mail (app, at) VALUES (?, ?) ON CONFLICT(app) DO UPDATE SET at = excluded.at", app.app, now());
  const m = await one(env, "SELECT handle FROM makers WHERE user_id = ?", user.id), name = app.title || app.slug;
  const stop = SITE22 + "/community/stop?u=" + encodeURIComponent(app.uid) + "&t=" + (await hmac(env, "stop|" + app.uid));
  await env.EMAIL.send({ from: { email: FROM, name: "Novion" }, to: u.email, replyTo: FROM, subject: "New comment on " + name, text: (m ? "@" + m.handle : "A Novion maker") + " commented on " + name + " in the Novion Community:\n\n\u201c" + text + "\u201d\n\nRead it and reply: " + SITE22 + "/community/p/" + app.slug + "\n\nYou get at most one of these a day for each project. To stop them: " + stop + "\n" });
}
function stopPage(url) {
  const u = String(url.searchParams.get("u") || "").slice(0, 80), t = String(url.searchParams.get("t") || "").slice(0, 120);
  const main = "<div class=\"hd\"><h1>Comment emails</h1><p>Novion emails you when someone comments on a project you shared, at most once a day for each project.</p><div class=\"row\"><button class=\"go\" id=\"go\">Stop comment emails</button><a class=\"gh\" href=\"/community\">Back to the Community</a></div><div class=\"msg\" id=\"msg\" style=\"margin-top:14px\"></div></div>";
  const js = "document.getElementById('go').onclick=function(){var b=this;b.disabled=true;nvPost('stop',{u:" + JSON.stringify(u).replace(/</g, "\\u003c") + ",t:" + JSON.stringify(t).replace(/</g, "\\u003c") + "}).then(function(){b.hidden=true;nvSay('msg','Done. You will not get comment emails anymore. You can turn them back on from your maker page.','ok')},function(e){b.disabled=false;nvSay('msg',e.message,'bad')})};";
  return shell({ title: "Comment emails", desc: "Stop Novion comment emails.", path: "/community/stop", hide: true, live: true, main, js });
}
async function modPage(env, user) {
  const boss = !!user && !!env.OWNER_ID && user.id === env.OWNER_ID;
  if (!boss) return shell({ title: "Not found", desc: "", path: "/community", hide: true, status: 404, main: "<div class=\"hd\"><h1>Not found</h1><p><a href=\"/community\" style=\"color:var(--a)\">Back to the Community</a></p></div>" });
  await tables(env);
  const cq = "SELECT c.id, c.body, c.flags, c.created, h.slug, COALESCE(h.title, h.slug) AS title, m.handle FROM app_comments c LEFT JOIN app_homes h ON h.app = c.app LEFT JOIN makers m ON m.user_id = c.user_id WHERE c.state = ? ORDER BY c.created DESC LIMIT ?";
  const held = await all(env, cq, "held", 50), recent = await all(env, cq, "on", 40);
  const listed = await all(env, "SELECT slug, COALESCE(title, slug) AS title, COALESCE(picked, 0) AS picked, COALESCE(likes, 0) AS likes FROM app_homes WHERE state = 'on' ORDER BY picked DESC, likes DESC LIMIT 200");
  const makers = await all(env, "SELECT m.handle, m.name, m.created, (SELECT COUNT(*) FROM app_homes h WHERE h.user_id = m.user_id AND h.state = 'on') AS n FROM makers m ORDER BY m.created DESC LIMIT 100");
  const reported = await all(env, "SELECT h.app, h.slug, COALESCE(h.title, h.slug) AS title, h.state, COUNT(*) AS n, MAX(r.created) AS last, GROUP_CONCAT(DISTINCT r.why) AS whys FROM app_reports r JOIN app_homes h ON h.app = r.app WHERE r.done = 0 GROUP BY h.app ORDER BY last DESC LIMIT 40");
  const stat = await one(env, "SELECT (SELECT COUNT(*) FROM makers) AS makers, (SELECT COUNT(*) FROM app_comments WHERE state = 'on' AND created > ?) AS week, (SELECT COUNT(*) FROM app_homes WHERE state = 'on') AS listed", now() - 7 * 24 * HOUR);
  const btn = (a, v, label) => "<button class=\"gh\" data-a=\"" + a + "\" data-v=\"" + esc(v) + "\">" + label + "</button>";
  const cm = (c, held1) => "<div data-row><div class=\"h\"><b>" + (c.handle ? "@" + esc(c.handle) : "A Novion maker") + "</b><span>on <a href=\"/community/p/" + esc(c.slug) + "\">" + esc(c.title) + "</a> \u00b7 " + ago(c.created) + (held1 ? " \u00b7 " + plural(c.flags, "report") : "") + "</span></div><p>" + esc(c.body) + "</p><div class=\"row\" style=\"margin-top:10px\">" + (held1 ? btn("restore", c.id, "Put it back") : "") + btn("remove", c.id, "Remove") + "</div></div>";
  const part = (title, sub, inner) => "<section><div class=\"sh\"><h2>" + title + "</h2></div><p class=\"sd\">" + sub + "</p>" + inner + "</section>";
  const main = "<div class=\"hd\"><h1>Community moderation</h1><p>Only you can see this page.</p><div class=\"st\"><span><b>" + stat.listed + "</b> listed projects</span><span><b>" + stat.makers + "</b> makers</span><span><b>" + stat.week + "</b> comments this week</span></div></div>" +
    part("Held comments", "Three people reported each of these, so they are hidden until you decide.", held.length ? "<div class=\"cm\">" + held.map((c) => cm(c, true)).join("") + "</div>" : "<p class=\"sd\">Nothing waiting.</p>") +
    part("Reported projects", "Projects visitors reported from the bar under the app.", reported.length ? "<div class=\"cm\">" + reported.map((r) => "<div data-row><div class=\"h\"><b><a href=\"/community/p/" + esc(r.slug) + "\">" + esc(r.title) + "</a></b><span>" + plural(r.n, "report") + " \u00b7 " + esc(String(r.whys || "").replace(/,/g, ", ")) + " \u00b7 " + ago(r.last) + (r.state !== "on" ? " \u00b7 " + esc(r.state) : "") + "</span></div><div class=\"row\" style=\"margin-top:10px\">" + btn("clear", r.app, "Keep it, clear reports") + btn("hide", r.app, "Take off Explore") + "</div></div>").join("") + "</div>" : "<p class=\"sd\">No open reports.</p>") +
    part("Latest comments", "Newest first.", recent.length ? "<div class=\"cm\">" + recent.map((c) => cm(c, false)).join("") + "</div>" : "<p class=\"sd\">No comments yet.</p>") +
    part("Picks", "Picked projects show first in the Community, newest pick first.", listed.length ? "<div class=\"cm\">" + listed.map((p) => "<div><div class=\"h\"><b><a href=\"/community/p/" + esc(p.slug) + "\">" + esc(p.title) + "</a></b><span>" + plural(p.likes, "like") + "</span><button data-a=\"" + (p.picked ? "unpick" : "pick") + "\" data-v=\"" + esc(p.slug) + "\">" + (p.picked ? "Picked \u2713 (undo)" : "Pick") + "</button></div></div>").join("") + "</div>" : "<p class=\"sd\">Nothing listed yet.</p>") +
    part("Makers", "Removing a maker page takes away the name and page. Their projects stay listed.", makers.length ? "<div class=\"cm\">" + makers.map((m) => "<div data-row><div class=\"h\"><b><a href=\"/community/by/" + esc(m.handle) + "\">@" + esc(m.handle) + "</a></b><span>" + esc(m.name || "") + " \u00b7 " + plural(m.n, "project") + " \u00b7 since " + day(m.created) + "</span><button data-a=\"maker\" data-v=\"" + esc(m.handle) + "\">Remove page</button></div></div>").join("") + "</div>" : "<p class=\"sd\">No makers yet.</p>");
  const js = "document.addEventListener('click',function(e){var t=e.target,a=t.getAttribute&&t.getAttribute('data-a');if(!a)return;var v=t.getAttribute('data-v');if((a==='maker'||a==='hide')&&!confirm(a==='maker'?'Remove the maker page @'+v+'?':'Take this project off Explore?'))return;t.disabled=true;var p=a==='hide'||a==='clear'?fetch('/api/admin/explore',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({app:v,action:a})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Try again.');return j})}):nvPost('mod',a==='restore'?{comment:v,restore:true}:a==='remove'?{comment:v}:a==='pick'||a==='unpick'?{pick:v,on:a==='pick'}:{maker:v});p.then(function(){if(a==='pick'||a==='unpick'){t.disabled=false;t.setAttribute('data-a',a==='pick'?'unpick':'pick');t.textContent=a==='pick'?'Picked \u2713 (undo)':'Pick';return}var row=t.closest('[data-row]');if(row)row.remove()},function(x){t.disabled=false;alert(x.message)})});";
  return shell({ title: "Community moderation", desc: "", path: "/community/mod", hide: true, live: true, main, js });
}

async function api(env, req, url, path, user, ctx) {
  if (req.method !== "POST" || req.headers.get("origin") !== url.origin) return err("Cross-origin request blocked", 403);
  if (path === "/api/community/stop") { await tables(env); const b0 = await body(req), u0 = String(b0.u || "").slice(0, 80); if (!u0 || String(b0.t || "") !== (await hmac(env, "stop|" + u0))) return err("That link is not valid. Turn emails off from your maker page instead.", 403); await run(env, "INSERT OR IGNORE INTO notify_off (user_id, at) VALUES (?, ?)", u0, now()); return json({ ok: true }); }
  if (!user || user.guest) return err("Sign in to Novion first.", 401);
  await tables(env);
  const b = await body(req), boss = !!env.OWNER_ID && user.id === env.OWNER_ID;
  if (path === "/api/community/sheet") {
    const h = await one(env, "SELECT app, user_id, story, state FROM app_homes WHERE slug = ?", String(b.slug || ""));
    if (!h || h.user_id !== user.id) return err("Not found", 404);
    const m = await one(env, "SELECT handle, name FROM makers WHERE user_id = ?", user.id), c = await one(env, "SELECT COUNT(*) AS n FROM app_comments WHERE app = ? AND state = 'on'", h.app), off = await one(env, "SELECT 1 AS x FROM notify_off WHERE user_id = ?", user.id);
    return json({ handle: m ? m.handle : "", name: m ? m.name || "" : "", story: h.story || "", comments: c ? c.n : 0, page: "/community/p/" + String(b.slug), listed: h.state === "on", mail: !off });
  }
  if (path === "/api/community/notify") {
    if (b.on) await run(env, "DELETE FROM notify_off WHERE user_id = ?", user.id); else await run(env, "INSERT OR IGNORE INTO notify_off (user_id, at) VALUES (?, ?)", user.id, now());
    return json({ ok: true, on: !!b.on });
  }
  if (path === "/api/community/me") {
    const handle = String(b.handle || "").trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9](?:[a-z0-9-]{1,22}[a-z0-9])$/.test(handle)) return err("Use 3 to 24 letters, numbers and dashes for your maker name.");
    const bad = nameProblem(handle); if (bad) return err(bad.replace(/address/g, "maker name"));
    const name = clean(b.name, 40).replace(/\n/g, " "), bio = clean(b.bio, 200), link = String(b.link || "").trim().slice(0, 200);
    if (link && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"']*)?$/i.test(link)) return err("The link must start with https://");
    if (rude22(name + " " + bio)) return err("Please change the wording.");
    const taken = await one(env, "SELECT user_id FROM makers WHERE handle = ?", handle);
    if (taken && taken.user_id !== user.id) return err("That maker name is taken. Pick another.");
    const cur = await one(env, "SELECT handle, renamed FROM makers WHERE user_id = ?", user.id);
    if (cur && cur.handle !== handle && cur.renamed && now() - cur.renamed < 24 * HOUR) return err("You changed your maker name today. Try again tomorrow.");
    await run(env, "INSERT INTO makers (user_id, handle, name, bio, link, created, updated, renamed) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET handle = excluded.handle, name = excluded.name, bio = excluded.bio, link = excluded.link, updated = excluded.updated, renamed = excluded.renamed", user.id, handle, name, bio, link, now(), now(), cur && cur.handle !== handle ? now() : (cur && cur.renamed) || 0);
    memo.at = 0;
    return json({ ok: true, handle: handle, url: "/community/by/" + handle });
  }
  if (path === "/api/community/story") {
    const story = clean(b.story, 600);
    if (rude22(story)) return err("Please change the wording.");
    const r = await run(env, "UPDATE app_homes SET story = ? WHERE slug = ? AND user_id = ?", story, String(b.slug || ""), user.id);
    if (!r.meta.changes) return err("That project is not yours.", 403);
    memo.at = 0; return json({ ok: true });
  }
  if (path === "/api/community/comment") {
    const app = await one(env, "SELECT app, user_id AS uid, slug, title FROM app_homes WHERE slug = ? AND state = 'on'", String(b.slug || ""));
    if (!app) return err("That project is not listed.", 404);
    const text = clean(b.body, 500);
    if (text.length < 2) return err("Write a comment first.");
    if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|app|xyz|ru|cn)\b/i.test(text)) return err("Links are not allowed in comments.");
    if (rude22(text)) return err("Please keep it friendly and try again.");
    const n = await one(env, "SELECT COUNT(*) AS n, SUM(CASE WHEN app = ? AND body = ? THEN 1 ELSE 0 END) AS same FROM app_comments WHERE user_id = ? AND created > ?", app.app, text, user.id, now() - HOUR);
    if (n && n.same) return err("You already said that.");
    if (n && n.n >= 8) return err("That is a lot of comments. Wait a little and try again.", 429);
    await run(env, "INSERT INTO app_comments (id, app, user_id, body, created) VALUES (?, ?, ?, ?, ?)", uid("cm"), app.app, user.id, text, now());
    if (ctx && app.uid && app.uid !== user.id) ctx.waitUntil(mailMaker(env, app, user, text).catch((e) => console.log("comment mail: " + ((e && e.message) || e))));
    memo.at = 0; return json({ ok: true });
  }
  if (path === "/api/community/comment/delete") {
    const c = await one(env, "SELECT c.id, c.user_id AS uid, h.user_id AS owner FROM app_comments c LEFT JOIN app_homes h ON h.app = c.app WHERE c.id = ?", String(b.id || ""));
    if (!c) return err("Not found", 404);
    if (c.uid !== user.id && c.owner !== user.id && !boss) return err("That comment is not yours.", 403);
    await run(env, "UPDATE app_comments SET state = 'off' WHERE id = ?", c.id);
    memo.at = 0; return json({ ok: true });
  }
  if (path === "/api/community/comment/flag") {
    const c = await one(env, "SELECT id FROM app_comments WHERE id = ? AND state = 'on'", String(b.id || ""));
    if (!c) return err("Not found", 404);
    const r = await run(env, "INSERT OR IGNORE INTO comment_flags (comment, user_id) VALUES (?, ?)", c.id, user.id);
    if (r.meta.changes) await run(env, "UPDATE app_comments SET flags = flags + 1, state = CASE WHEN flags + 1 >= 3 THEN 'held' ELSE state END WHERE id = ?", c.id);
    memo.at = 0; return json({ ok: true });
  }
  if (path === "/api/community/mod" && boss) {
    if (b.maker) await run(env, "DELETE FROM makers WHERE handle = ?", String(b.maker));
    if (b.comment) await run(env, "UPDATE app_comments SET state = ? WHERE id = ?", b.restore ? "on" : "off", String(b.comment));
    if (b.pick) await run(env, "UPDATE app_homes SET picked = ? WHERE slug = ?", b.on ? now() : 0, String(b.pick));
    memo.at = 0;
    return json({ ok: true, held: await all(env, "SELECT id, app, body, flags, state FROM app_comments WHERE state = 'held' ORDER BY created DESC LIMIT 50") });
  }
  return err("Not found", 404);
}

export async function communityRoutes(env, req, url, path, user, ctx) {
  if (path.startsWith("/api/community/")) return api(env, req, url, path, user, ctx);
  if (req.method !== "GET" && req.method !== "HEAD") return err("Method not allowed", 405);
  if (path === "/community" || path === "/community/") return homePage(env);
  if (path === "/community/me") return mePage(env, user);
  if (path === "/community/mod") return modPage(env, user);
  if (path === "/community/stop") return stopPage(url);
  let m = /^\/community\/by\/@?([a-z0-9-]{3,24})\/?$/.exec(path); if (m) return makerPage(env, m[1]);
  m = /^\/community\/p\/([a-z0-9-]{3,40})\/?$/.exec(path); if (m) return projectPage(env, url, m[1], user);
  return Response.redirect(url.origin + "/community", 302);
}

// So Novion can point people at projects to open, learn from and remix.
export async function communityFind(env, user, a) {
  let rows = await projects(env);
  const ws = String((a && a.query) || "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (ws.length) rows = rows.filter((r) => { const t = (r.title + " " + r.blurb + " " + who(r) + " " + r.cat + " " + (r.story || "")).toLowerCase(); return ws.every((w) => t.includes(w)); });
  if (a && a.sort === "new") rows = rows.slice().sort((x, y) => y.at - x.at); else if (a && a.sort === "remixed") rows = rows.slice().sort((x, y) => y.remixes - x.remixes);
  if (!rows.length) return { found: 0, note: "Nothing shared matches that yet. Offer to build it." };
  return { found: rows.length, projects: rows.slice(0, 8).map((r) => ({ name: r.title, about: r.blurb, maker: who(r) || undefined, likes: r.likes, remixes: r.remixes, app: r.slug, open: SITE22 + "/a/" + r.slug, page: SITE22 + "/community/p/" + r.slug })) };
}

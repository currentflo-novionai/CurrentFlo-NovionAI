// Novion v27: the Arcade. One menu for games: play the ones people made, or make your own.
// A game is any listed app whose maker picked "Games" or "Play with friends", so the same checks, reports and takedowns apply.
// The page runs on its own at /arcade and inside the app (?embed=1). House rule: no template literals.
import { json, now, niceTitle } from "./util.js";
import { all } from "./db.js";
import { listed25, ring25, SITE22 } from "./explore.js";

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const safe = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export const isGame27 = (cat) => cat === "games" || cat === "friends";

// Novion 1.2.0 (v35): the Arcade is its own site, no longer a menu inside Novion App.
// It answers at its own address; the same page still opens at /arcade on the app's address for old links.
export const ARCADE_HOST35 = "arcade.novion.currentflo.com";
export const ARCADE_ORIGIN35 = "https://" + ARCADE_HOST35;
// What a request on the Arcade's address gets: "page" (the Arcade), "" (a game or picture, served as usual),
// "none" (not offered here), or the address in Novion App to send the visitor to.
export function arcadeHost35(path, search) {
  const q = new URLSearchParams(search || "");
  if (path === "/" || path === "/index.html" || path === "/arcade" || path === "/arcade/") return (path === "/" && (q.has("prompt") || q.has("remix") || q.has("app"))) ? SITE22 + "/" + (search || "") : "page";
  if (/^\/(p|a)\/[^/]/.test(path)) return "";
  if (/^\/(favicon\.ico|robots\.txt|healthz|og(-v\d|-image)?\.png|icon[\w.-]*\.png|apple-touch-icon[\w.-]*\.png)$/.test(path)) return "";
  if (path.startsWith("/api/") || path.startsWith("/internal/") || path.startsWith("/hook/") || path.startsWith("/v1") || path === "/sw.js" || path === "/manifest.webmanifest") return "none";
  return SITE22 + path + (search || "");
}
let memo = { at: 0, by: new Map() };

async function games(env) {
  const rows = (await listed25(env)).filter((r) => isGame27(r.cat));
  if (now() - memo.at > 60000) {
    const x = await all(env, "SELECT h.slug, h.color, COALESCE(p.remix, 0) AS remix FROM app_homes h JOIN pubs p ON p.artifact_id = h.app AND p.revoked = 0 WHERE h.state = 'on' AND h.cat IN ('games', 'friends')");
    memo = { at: now(), by: new Map(x.map((r) => [r.slug, r])) };
  }
  return rows.map((r) => {
    const m = memo.by.get(r.slug) || {}, color = /^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : "#4cc9f0";
    return { s: r.slug, t: r.token, n: r.title, d: r.blurb, by: r.maker, img: r.img, c: color, f: r.cat === "friends" ? 1 : 0, rx: m.remix ? 1 : 0, at: r.at, k: r.rank + (r.cat === "games" ? 6 : 0), l: r.likes };
  }).sort((a, b) => b.k - a.k);
}

// The signed-in maker's own games: published ones, in the Arcade or not yet.
export async function arcadeMine(env, user) {
  await listed25(env);
  const rows = await all(env, "SELECT a.id, a.type, COALESCE(h.title, a.title) AS title, substr(a.content, 1, 2000) AS head, h.cat, h.state, h.likes, p.token, s.version AS v FROM pubs p JOIN artifacts a ON a.id = p.artifact_id AND a.user_id = p.user_id LEFT JOIN app_homes h ON h.app = a.id LEFT JOIN pub_shots s ON s.token = p.token AND s.b64 IS NOT NULL WHERE p.user_id = ? AND p.revoked = 0 AND (h.cat IN ('games', 'friends') OR (COALESCE(h.cat, '') = '' AND instr(lower(a.title || substr(a.content, 1, 8000)), 'game') > 0)) ORDER BY a.updated DESC LIMIT 24", user.id);
  return json({ games: rows.map((r) => ({ id: r.id, n: niceTitle(r.title, r.type, r.head), on: r.state === "on" && isGame27(r.cat), l: r.likes || 0, img: r.v ? "/p/" + r.token + ".jpg?v=" + r.v : null })) });
}

// The look: an 8-bit title screen. Flat colors, square corners, stepped edges; every picture is drawn small and scaled up.
const CSS = ":root{--c:#4cc9f0;--ci:#14123a;--bg:#14123a;--p:#211d5c;--e:#6f68c9;--t:#fff4d6;--m:#beb8ee;--y:#ffd23f;--r:#e5484d;--k:#07061c;--x:max(18px,env(safe-area-inset-left));--h:'Press Start 2P',ui-monospace,Menlo,monospace}*{box-sizing:border-box}html{color-scheme:dark;-webkit-text-size-adjust:100%;background:var(--bg)}body{margin:0;background:var(--bg);color:var(--t);font:22px/1.2 VT323,ui-monospace,Menlo,monospace}#main{overflow-x:clip}a{color:inherit;text-decoration:none}button,input,textarea{font:inherit;color:inherit;border-radius:0}button{cursor:pointer}h1,h2{font-family:var(--h);font-weight:400;margin:0;text-wrap:balance}[hidden]{display:none!important}:focus-visible{outline:4px solid var(--y);outline-offset:4px}canvas{image-rendering:pixelated}" +
  ".w{max-width:1120px;margin:0 auto;padding:0 var(--x)}.sc{position:relative;overflow:hidden;background:#0c0a2a}.sc>canvas{position:absolute;inset:0;width:100%;height:100%}.sc .w{position:relative}.top{display:flex;align-items:center;gap:14px;padding-top:max(8px,env(safe-area-inset-top))}.br{display:flex;align-items:center;gap:9px;min-height:44px}.br svg{width:24px;height:24px}.top nav{margin-left:auto;display:flex;gap:20px}.top nav a{display:flex;align-items:center;min-height:44px}.top nav a:hover{color:var(--y)}" +
  ".hd{padding-top:22px;padding-bottom:58px}.hd h1{font-size:clamp(38px,11.4vw,72px);line-height:1.14;color:var(--y);text-shadow:4px 4px 0 var(--r),8px 8px 0 var(--k)}.hd h1 span{display:block}.sw{display:inline-grid;margin-top:22px}.sw button{position:relative;min-height:44px;padding:0 8px 0 32px;border:0;background:none;color:var(--t);font:14px/1 var(--h);text-align:left;text-shadow:3px 3px 0 var(--k)}.sw button:hover,.sw [aria-selected=true]{color:var(--y)}.sw [aria-selected=true]:before{content:'';position:absolute;left:4px;top:50%;width:4px;height:4px;margin-top:-10px;box-shadow:0 0 var(--y),0 4px var(--y),0 8px var(--y),0 12px var(--y),0 16px var(--y),4px 4px var(--y),4px 8px var(--y),4px 12px var(--y),8px 8px var(--y);animation:bl 1s steps(1) infinite}@keyframes bl{50%{opacity:0}}" +
  // a notched pixel edge: four shadows leave the corners out
  ".st{margin-top:26px}.scr{display:block;position:relative;width:calc(100% - 12px);margin:6px;padding:0;border:0;background:var(--k);aspect-ratio:1200/630;box-shadow:0 -6px 0 var(--c),0 6px 0 var(--c),-6px 0 0 var(--c),6px 0 0 var(--c),0 12px 0 var(--k)}.scr canvas{display:block;width:100%;height:100%}.scr:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(7,6,28,.2) 0 2px,transparent 2px 4px);pointer-events:none}.inf{padding-top:26px}.inf h2{font-size:clamp(18px,5.2vw,28px);line-height:1.35}.inf p{margin:8px 0 0;font-size:24px}.inf small{display:block;margin-top:4px;color:var(--m);font-size:20px}.ac{display:flex;gap:20px;margin:20px 4px 0}" +
  ".pb,.gh{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:48px;padding:4px 20px 0;border:0;background:var(--c);color:var(--ci);font:15px/1 var(--h);white-space:nowrap;box-shadow:0 -4px 0 var(--c),0 4px 0 var(--c),-4px 0 0 var(--c),4px 0 0 var(--c),inset 0 -4px 0 rgba(7,6,28,.35),0 9px 0 var(--k)}.ac .pb{flex:1 1 auto;max-width:300px}.pb svg{width:16px;height:16px;fill:currentColor}.pb.n{--c:var(--y);--ci:#14123a;margin:0 4px}.gh{--c:var(--t);--ci:#14123a;font-size:12px}.pb:hover,.gh:hover{filter:brightness(1.1)}.pb:active,.gh:active{transform:translateY(4px);box-shadow:0 -4px 0 var(--c),0 4px 0 var(--c),-4px 0 0 var(--c),4px 0 0 var(--c),0 5px 0 var(--k)}.pb:disabled{opacity:.45;cursor:default;filter:none}" +
  ".sel{display:flex;gap:18px;overflow-x:auto;margin:24px calc(var(--x)*-1) 0;padding:8px calc(var(--x) + 4px) 16px;scrollbar-width:none}.sel::-webkit-scrollbar{display:none}.sel button{flex:none;width:100px;height:54px;padding:0;border:0;background:var(--k);box-shadow:0 -4px 0 var(--e),0 4px 0 var(--e),-4px 0 0 var(--e),4px 0 0 var(--e)}.sel img,.sel canvas{display:block;width:100%;height:100%;object-fit:cover}.sel button:hover{box-shadow:0 -4px 0 var(--t),0 4px 0 var(--t),-4px 0 0 var(--t),4px 0 0 var(--t)}.sel [aria-pressed=true]{box-shadow:0 -4px 0 var(--y),0 4px 0 var(--y),-4px 0 0 var(--y),4px 0 0 var(--y);animation:hop .5s steps(2) infinite alternate}@keyframes hop{to{transform:translateY(-4px)}}" +
  "section{margin-top:40px}section>h2{font-size:18px;line-height:1.4;color:var(--y)}.fl,.ch{display:flex;flex-wrap:wrap;gap:14px;margin:18px 4px 0}.fl button,.ch button{min-height:40px;padding:0 13px;border:0;background:var(--p);color:var(--t);box-shadow:0 -4px 0 var(--p),0 4px 0 var(--p),-4px 0 0 var(--p),4px 0 0 var(--p)}.fl [aria-pressed=false]:hover,.ch [aria-pressed=false]:hover{color:var(--y)}.fl [aria-pressed=true],.ch [aria-pressed=true]{background:var(--t);color:#14123a;box-shadow:0 -4px 0 var(--t),0 4px 0 var(--t),-4px 0 0 var(--t),4px 0 0 var(--t)}.fl input{flex:1 1 190px;max-width:300px;min-width:0;min-height:40px;padding:0 14px;border:0;background:var(--k);box-shadow:0 -4px 0 var(--e),0 4px 0 var(--e),-4px 0 0 var(--e),4px 0 0 var(--e)}.fl input::placeholder,.mk textarea::placeholder{color:#9a94d6;opacity:1}" +
  ".gr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px 22px;margin:24px 4px 0}.c{display:block;min-width:0}.c .pic{display:block;aspect-ratio:1200/630;background:var(--k);box-shadow:0 -4px 0 var(--e),0 4px 0 var(--e),-4px 0 0 var(--e),4px 0 0 var(--e)}.c img,.c canvas{display:block;width:100%;height:100%;object-fit:cover}.c:hover .pic{box-shadow:0 -4px 0 var(--y),0 4px 0 var(--y),-4px 0 0 var(--y),4px 0 0 var(--y)}.c b{display:block;margin-top:13px;font-weight:400;font-size:24px;line-height:1.05}.c:hover b{color:var(--y)}.c span.d{display:block;margin-top:3px;color:var(--m);font-size:20px;line-height:1.1}.c.add .pic{display:grid;place-items:center;color:var(--y);background:var(--p)}.c.add svg{width:32px;height:32px;fill:currentColor}.no{margin-top:24px;color:var(--m)}" +
  ".mk{display:grid;gap:30px;margin-top:32px;max-width:720px}.mk h2{font-size:clamp(18px,5.2vw,26px);line-height:1.35}.mk textarea{display:block;width:calc(100% - 8px);min-height:112px;margin:20px 4px 0;padding:12px 14px;border:0;background:var(--k);font-size:24px;line-height:1.2;resize:vertical;box-shadow:0 -4px 0 var(--t),0 4px 0 var(--t),-4px 0 0 var(--t),4px 0 0 var(--t)}.mk textarea:focus{outline:0;box-shadow:0 -4px 0 var(--y),0 4px 0 var(--y),-4px 0 0 var(--y),4px 0 0 var(--y)}fieldset{border:0;margin:0;padding:0;min-width:0}legend{padding:0;font-size:24px;color:var(--y)}.mk .pb{justify-self:start;min-height:52px}.nt{margin:-8px 0 0;color:var(--m)}" +
  ".how{display:grid;gap:18px;margin:20px 0 0;padding:0;list-style:none;counter-reset:n;max-width:720px}.how li{display:grid;grid-template-columns:40px 1fr;counter-increment:n}.how li:before{content:counter(n);font:18px/1.4 var(--h);color:var(--r)}.how b{display:block;font-weight:400;font-size:25px}.how span{color:var(--m)}" +
  "footer{margin-top:56px;padding:16px 0 36px;background:#0c0a2a;color:var(--m)}footer .w{display:flex;flex-wrap:wrap;gap:0 20px}footer a,footer span{display:flex;align-items:center;min-height:44px}footer a:hover{color:var(--y)}" +
  ".pl{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;background:#000}.pl iframe{flex:1;width:100%;min-height:0;border:0;background:#000}.pt{flex:none;display:flex;align-items:center;gap:4px;padding:max(4px,env(safe-area-inset-top)) max(6px,env(safe-area-inset-right)) 4px max(4px,env(safe-area-inset-left));background:var(--p)}.pt b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}.pt button,.pt a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 10px;border:0;background:none;color:var(--y);white-space:nowrap}.pt button:hover,.pt a:hover{color:var(--t)}.pt svg{width:16px;height:16px;fill:currentColor}" +
  "body.em .top,body.em footer{display:none}body.em{padding-bottom:30px}" +
  "@media(min-width:820px){.hd{padding-top:30px;padding-bottom:76px}.sw button{font-size:18px;min-height:46px}.st{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:0 40px;align-items:center;margin-top:36px}.inf{padding-top:0}.sel{grid-column:1/-1;margin-left:0;margin-right:0;padding-left:4px;margin-top:28px}.sel button{width:120px;height:64px}.gr{grid-template-columns:repeat(4,minmax(0,1fr));gap:32px 28px}.ac{flex-wrap:wrap}section>h2{font-size:22px}}@media(max-width:380px){.gh{padding:4px 12px 0}.pb{padding:4px 14px 0}}@media(prefers-reduced-motion:reduce){*,*:before{animation:none!important}}";

// Runs in the visitor's browser. G: the games, EM: shown inside the Novion app.
function page27(G, EM) {
  var $ = function (id) { return document.getElementById(id); }, cur = 0, pick = { kind: "", who: "", look: "" }, open = null, last = null, mineAt = 0;
  function up(m) { if (EM) parent.postMessage(Object.assign({ novionArcade: 1 }, m), location.origin); }
  function ink(c) { var v = parseInt(c.slice(1), 16); return 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) > 125 ? "#14123a" : "#fff"; }
  function bySlug(s) { return G.filter(function (g) { return g.s === s; })[0]; }

  // ---- pictures drawn small, then scaled up
  var calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  function draw(cv, im, w) { cv.width = w; cv.height = Math.round(w * 0.525); var x = cv.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, cv.width, cv.height); }
  function shot(cv, url) { // a new game comes in as big blocks and sharpens
    cv.dataset.u = url || ""; if (!url) { cv.width = cv.width; return; }
    var im = new Image(); im.onload = function () { var s = calm ? [240] : [12, 24, 48, 96, 240], i = 0; (function f() { if (cv.dataset.u !== url) return; draw(cv, im, s[i]); if (++i < s.length) setTimeout(f, 80); })(); }; im.src = url;
  }
  Array.prototype.forEach.call(document.querySelectorAll("img[data-px]"), function (im) { function go() { if (!im.naturalWidth || !im.parentNode) return; var cv = document.createElement("canvas"); draw(cv, im, +im.dataset.px); im.parentNode.replaceChild(cv, im); } if (im.complete) go(); im.addEventListener("load", go); });
  // ---- the night over the arcade: Novion's ring as the moon, stars, hills and a floor of tiles
  function scene(tick) {
    var cv = $("sky"), W = Math.ceil(cv.clientWidth / 4), H = Math.ceil(cv.clientHeight / 4), x = cv.getContext("2d"), i, k; if (!W || !H) return; if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H;
    function px(c, a, b, w, h) { x.fillStyle = c; x.fillRect(a, b, w, h); }
    px("#0c0a2a", 0, 0, W, H); px("#14113f", 0, H * 0.4 | 0, W, H); px("#211b5e", 0, H * 0.66 | 0, W, H);
    for (i = 0; i < W * 0.32; i++) { k = (i * 7919 + 13) % 997; px((i + tick) % 5 ? "#8d86dd" : "#fff4d6", (i * 53 + k) % W, k % (H * 0.7 | 0), 1, 1); }
    var sm = W < 200, r = sm ? 10 : 13, mx = W - r - Math.max(6, W * 0.07 | 0), my = sm ? H * 0.63 | 0 : r + (H * 0.2 | 0), a, b, d;
    for (a = -r; a <= r; a++) for (b = -r; b <= r; b++) { d = Math.sqrt(a * a + b * b); if ((d <= r && d > r - 3.6 && !(a > 0 && b < 0 && a + b > -r * 0.35 && a < -b * 1.6)) || d < 3) px(d < 3 ? "#fff4d6" : a + b < 0 ? "#8ec5ff" : "#4cc9f0", mx + a, my + b, 1, 1); }
    function hills(c, base, amp, f, o) { for (i = 0; i < W; i++) { var y = base - Math.round((Math.abs(((i + o) % f) - f / 2) / (f / 2)) * -amp + amp); px(c, i, y, 1, H - y); } }
    hills("#3a2f8f", H - 9, 15, 58, 10); hills("#5a3fb0", H - 7, 8, 34, 25);
    px("#7a3b2e", 0, H - 6, W, 6); px("#2fa866", 0, H - 8, W, 3); px("#57d98a", 0, H - 8, W, 1); for (i = 0; i < W; i += 3) px("#2fa866", i, H - 5, 2, 1); for (i = 0; i < W; i += 8) { px("#a85a3c", i, H - 4, 7, 1); px("#a85a3c", (i + 4) % W, H - 2, 7, 1); }
  }
  var tick = 0; scene(0); window.addEventListener("resize", function () { scene(tick); }); if (!calm) setInterval(function () { if (!document.hidden && !open) scene(++tick); }, 700);

  // ---- choose a game
  var tiles = $("sel") ? Array.prototype.slice.call($("sel").children) : [];
  function stage(i, focus) {
    var g = G[i]; if (!g) return; cur = i;
    var st = $("st"); st.style.setProperty("--c", g.c); st.style.setProperty("--ci", ink(g.c));
    shot($("sim"), g.img);
    $("sn").textContent = g.n; $("sd").textContent = g.d; $("sb").textContent = (g.by ? "by " + g.by + " \u00b7 " : "") + (g.f ? "Play with friends" : "Play solo");
    $("srx").hidden = !g.rx; $("srx").href = "/?remix=" + g.t; $("scr").setAttribute("aria-label", "Play " + g.n);
    tiles.forEach(function (b, j) { b.setAttribute("aria-pressed", j === i ? "true" : "false"); b.tabIndex = j === i ? 0 : -1; });
    var t = tiles[i], box = $("sel"); if (t) { box.scrollTo({ left: t.offsetLeft - box.offsetLeft - (box.clientWidth - t.offsetWidth) / 2, behavior: "smooth" }); if (focus) t.focus({ preventScroll: true }); }
  }
  tiles.forEach(function (b, i) { b.onclick = function () { if (i === cur) play(G[i]); else stage(i); }; });
  if ($("sel")) $("sel").onkeydown = function (e) { var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); stage((cur + d + tiles.length) % tiles.length, true); } else if (e.key === "Enter") { e.preventDefault(); play(G[cur]); } };
  if ($("st")) { $("scr").onclick = $("spl").onclick = function () { play(G[cur]); }; stage(0); }

  // ---- play it right here
  function play(g, quiet) {
    if (!g || open) return; last = document.activeElement; open = g;
    $("pn").textContent = g.n; $("prx").hidden = !g.rx; $("prx").href = "/?remix=" + g.t;
    var f = document.createElement("iframe"); f.title = g.n; f.allow = "autoplay; fullscreen; clipboard-write"; f.src = "/p/" + g.t + "?embed=1"; f.onload = function () { f.focus(); };
    $("pl").appendChild(f); $("pl").hidden = false; document.body.style.overflow = "hidden"; $("main").inert = true; up({ act: "full", on: true });
    if (!quiet) history.pushState({ game: g.s }, "", EM ? location.href : "/arcade?play=" + g.s);
  }
  function stop() { if (!open) return; open = null; var f = $("pl").querySelector("iframe"); if (f) f.remove(); $("pl").hidden = true; $("main").inert = false; document.body.style.overflow = ""; up({ act: "full", on: false }); if (last && last.focus) last.focus(); }
  $("pbk").onclick = function () { if (history.state && history.state.game) history.back(); else { stop(); if (!EM) history.replaceState(null, "", "/arcade"); } };
  window.addEventListener("popstate", function () { stop(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && open) $("pbk").click(); });
  $("psh").onclick = function () { if (!open) return; var b = this, u = location.origin + "/a/" + open.s; if (navigator.share && matchMedia("(pointer:coarse)").matches) { navigator.share({ title: open.n, url: u }).catch(function () {}); return; } function ok() { b.textContent = "Link copied"; setTimeout(function () { b.textContent = "Share"; }, 1800); } if (navigator.clipboard) navigator.clipboard.writeText(u).then(ok, function () { window.prompt("Copy this link", u); }); else window.prompt("Copy this link", u); };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a.c[data-s]"); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { var g = bySlug(a.dataset.s); if (g) { e.preventDefault(); play(g); } }
    var m = e.target.closest && e.target.closest("[data-make]"); if (m) { e.preventDefault(); tab("make", true); }
  });

  // ---- filter the list
  var cards = Array.prototype.slice.call(document.querySelectorAll("#all a.c[data-s]")), filt = "all", q = $("q");
  function list() {
    var ws = q ? q.value.toLowerCase().trim().split(/\s+/) : [], n = 0, order = cards.slice();
    if (filt === "new") order.sort(function (a, b) { return bySlug(b.dataset.s).at - bySlug(a.dataset.s).at; });
    order.forEach(function (c) { var g = bySlug(c.dataset.s), t = (g.n + " " + g.d + " " + g.by).toLowerCase(), on = (filt === "all" || filt === "new" || (filt === "friends") === !!g.f) && ws.every(function (w) { return t.indexOf(w) >= 0; }); c.hidden = !on; if (on) n++; $("all").insertBefore(c, $("add")); });
    $("none").hidden = n > 0;
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-f]"), function (b) { b.onclick = function () { filt = b.dataset.f; Array.prototype.forEach.call(document.querySelectorAll("[data-f]"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); list(); }; });
  if (q) q.oninput = list;

  // ---- Play or Make
  function tab(v, focus) {
    var mk = v === "make"; $("play").hidden = mk; $("make").hidden = !mk;
    $("t-play").setAttribute("aria-selected", mk ? "false" : "true"); $("t-make").setAttribute("aria-selected", mk ? "true" : "false"); $("t-play").tabIndex = mk ? -1 : 0; $("t-make").tabIndex = mk ? 0 : -1;
    if (!EM) history.replaceState(history.state, "", mk ? "/arcade#make" : "/arcade");
    if (mk) { mine(); if (focus) { scrollTo(0, 0); if (matchMedia("(pointer:fine)").matches) $("idea").focus(); } }
  }
  $("t-play").onclick = function () { tab("play"); }; $("t-make").onclick = function () { tab("make", true); };
  $("sw").onkeydown = function (e) { if (/^Arrow/.test(e.key)) { e.preventDefault(); var v = $("make").hidden ? "make" : "play"; tab(v); $("t-" + v).focus(); } };

  // ---- make a game
  function ready() { $("mgo").disabled = !($("idea").value.trim() || pick.kind); }
  Array.prototype.forEach.call(document.querySelectorAll(".ch button"), function (b) { b.onclick = function () { var k = b.parentNode.dataset.k, on = b.getAttribute("aria-pressed") !== "true"; Array.prototype.forEach.call(b.parentNode.children, function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", on ? "true" : "false"); pick[k] = on ? b.dataset.v : ""; ready(); }; });
  $("idea").oninput = ready; ready();
  $("mk").onsubmit = function (e) {
    e.preventDefault(); var idea = $("idea").value.replace(/\s+/g, " ").trim(); if (!idea && !pick.kind) return;
    var t = "Build " + (pick.kind || "a browser game") + (idea ? ". The idea: " + idea + (/[.!?]$/.test(idea) ? "" : ".") : ".") + (pick.who ? " " + pick.who : "") + (pick.look ? " " + pick.look : "") + " It should work with touch on a phone and with a keyboard, with a start screen, sound that can be turned off, and a quick way to play again.";
    if (EM) up({ act: "make", text: t }); else location.href = "/?prompt=" + encodeURIComponent(t);
  };
  function mine() {
    if (Date.now() - mineAt < 5000) return; mineAt = Date.now();
    var known = EM; try { known = known || localStorage.getItem("nv_known") === "1"; } catch (e) {} if (!known) return;
    fetch("/api/arcade/mine").then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      var box = $("mine"), gr = box.querySelector(".gr"); if (!r || !r.games.length) { box.hidden = true; return; } gr.textContent = "";
      r.games.forEach(function (g) {
        var a = document.createElement("a"), p = document.createElement("span"), b = document.createElement("b"), d = document.createElement("span"); a.className = "c"; a.target = "_top"; a.href = "/?app=" + encodeURIComponent(g.id); p.className = "pic"; d.className = "d";
        if (g.img) { var i = document.createElement("img"); i.src = g.img; i.alt = ""; p.appendChild(i); } b.textContent = g.n; d.textContent = g.on ? "In the Arcade" + (g.l ? " \u00b7 " + g.l + (g.l === 1 ? " like" : " likes") : "") : "Not in the Arcade yet. Tap to add it.";
        a.appendChild(p); a.appendChild(b); a.appendChild(d); if (EM) a.onclick = function (e) { e.preventDefault(); up({ act: "app", id: g.id }); }; gr.appendChild(a);
      }); box.hidden = false;
    }).catch(function () {});
  }
  var s = new URLSearchParams(location.search).get("play"); if (location.hash === "#make") tab("make"); if (s && bySlug(s)) play(bySlug(s), true);
}

const KINDS = [["Action", "an action arcade game"], ["Puzzle", "a puzzle game"], ["Racing", "a racing game"], ["Platformer", "a platform jumping game"], ["Trivia", "a trivia game"], ["Cards and board", "a card or board game"], ["Story", "a story adventure game where choices matter"]];
const WHO = [["One player", "It is for one player."], ["World leaderboard", "It is for one player, with a world leaderboard where players enter their name."], ["Live with friends", "Friends play live together: one person starts a room and sends the link."]];
const LOOK = [["Pixel", "Make it look like an old-school 8-bit pixel art game."], ["Neon", "Make it look neon: dark background, glowing shapes."], ["Paper cutout", "Make it look like layered paper cutouts."], ["Cozy", "Make it look cozy, with soft colors and rounded shapes."], ["Spooky", "Make it look spooky but fine for families."]];
const chips = (k, name, xs) => "<fieldset><legend>" + name + "</legend><div class=\"ch\" data-k=\"" + k + "\">" + xs.map((x) => "<button type=\"button\" aria-pressed=\"false\" data-v=\"" + esc(x[1]) + "\">" + x[0] + "</button>").join("") + "</div></fieldset>";
const card = (g) => "<a class=\"c\" href=\"/a/" + g.s + "\" data-s=\"" + g.s + "\" style=\"--k:" + g.c + "\"><span class=\"pic\">" + (g.img ? "<img src=\"" + esc(g.img) + "\" alt=\"\" data-px=\"120\" width=\"1200\" height=\"630\" loading=\"lazy\">" : "") + "</span><b>" + esc(g.n) + "</b><span class=\"d\">" + esc(g.d) + "</span></a>";
const PLAY = "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 0h6v3h4v3h4v3h4v6h-4v3h-4v3H9v3H3z\"/></svg>";

export async function arcadePage(env, url) {
  const G = (await games(env)).slice(0, 240), em = url.searchParams.get("embed") === "1", top = G[0], home35 = url.hostname === ARCADE_HOST35 ? ARCADE_ORIGIN35 + "/" : SITE22 + "/arcade";
  const title = "Novion Arcade: play games people made, or make your own", desc = "Free browser games made by describing them to Novion. Play one on your phone or computer, send it to a friend, or make your own.";
  const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><title>" + title + "</title><meta name=\"description\" content=\"" + desc + "\"><link rel=\"canonical\" href=\"" + home35 + "\">" + (em ? "<meta name=\"robots\" content=\"noindex\">" : "") +
    "<meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"Novion\"><meta property=\"og:title\" content=\"" + title + "\"><meta property=\"og:description\" content=\"" + desc + "\"><meta property=\"og:url\" content=\"" + home35 + "\"><meta property=\"og:image\" content=\"" + SITE22 + esc(top && top.img ? top.img : "/og-v4.png") + "\"><meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"theme-color\" content=\"#0c0a2a\"><link rel=\"icon\" href=\"/icon-192.png\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&display=swap\">" +
    "<script type=\"application/ld+json\">" + safe({ "@context": "https://schema.org", "@type": "CollectionPage", name: "Novion Arcade", url: home35, mainEntity: { "@type": "ItemList", itemListElement: G.slice(0, 30).map((g, i) => ({ "@type": "ListItem", position: i + 1, url: SITE22 + "/a/" + g.s, name: g.n })) } }) + "</script><style>" + CSS + "</style></head><body" + (em ? " class=\"em\"" : "") + "><div id=\"main\">" +
    "<div class=\"sc\"><canvas id=\"sky\" aria-hidden=\"true\"></canvas><header class=\"w top\"><a class=\"br\" href=\"/\">" + ring25 + "Novion</a><nav><a href=\"/explore\">Explore</a><a href=\"/community\">Community</a></nav></header>" +
    "<div class=\"w hd\"><h1><span>Novion </span><span>Arcade</span></h1><div class=\"sw\" id=\"sw\" role=\"tablist\" aria-orientation=\"vertical\" aria-label=\"Arcade menu\"><button role=\"tab\" id=\"t-play\" aria-controls=\"play\" aria-selected=\"true\">Play a game</button><button role=\"tab\" id=\"t-make\" aria-controls=\"make\" aria-selected=\"false\" tabindex=\"-1\">Make a game</button></div></div></div><main class=\"w\">" +
    "<div id=\"play\" role=\"tabpanel\" aria-labelledby=\"t-play\">" +
    (top ? "<div class=\"st\" id=\"st\" style=\"--c:" + top.c + "\"><button class=\"scr\" id=\"scr\"><canvas id=\"sim\" width=\"240\" height=\"126\"></canvas></button><div class=\"inf\"><div aria-live=\"polite\"><h2 id=\"sn\">" + esc(top.n) + "</h2><p id=\"sd\">" + esc(top.d) + "</p><small id=\"sb\"></small></div><div class=\"ac\"><button class=\"pb\" id=\"spl\">" + PLAY + "Play</button><a class=\"gh\" id=\"srx\" target=\"_top\" href=\"/?remix=" + top.t + "\">Remix it</a></div></div>" +
      "<div class=\"sel\" id=\"sel\" role=\"group\" aria-label=\"Choose a game\">" + G.slice(0, 16).map((g) => "<button aria-pressed=\"false\" aria-label=\"" + esc(g.n) + "\" title=\"" + esc(g.n) + "\"><img src=\"" + (g.img ? esc(g.img) : "/p/" + g.t + "/icon-192.png") + "\" alt=\"\" data-px=\"60\"></button>").join("") + "</div></div>" : "") +
    "<section><h2>All games</h2><div class=\"fl\"><button data-f=\"all\" aria-pressed=\"true\">All</button><button data-f=\"solo\" aria-pressed=\"false\">Solo</button><button data-f=\"friends\" aria-pressed=\"false\">With friends</button><button data-f=\"new\" aria-pressed=\"false\">Newest</button><input id=\"q\" type=\"search\" placeholder=\"Search games\" aria-label=\"Search games\" maxlength=\"60\"></div><p class=\"no\" id=\"none\"" + (G.length ? " hidden" : "") + ">No game like that yet. You could make it.</p>" +
    "<div class=\"gr\" id=\"all\">" + G.map(card).join("") + "<a class=\"c add\" id=\"add\" href=\"#make\" data-make><span class=\"pic\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9 0h6v9h9v6h-9v9H9v-9H0V9h9z\"/></svg></span><b>Your game here</b><span class=\"d\">Describe it and Novion builds it.</span></a></div></section></div>" +
    "<div id=\"make\" role=\"tabpanel\" aria-labelledby=\"t-make\" hidden><form class=\"mk\" id=\"mk\"><div><h2><label for=\"idea\">What's your game?</label></h2><textarea id=\"idea\" maxlength=\"900\" placeholder=\"A raccoon steals snacks from a campsite before the flashlight finds him\"></textarea></div>" +
    chips("kind", "Kind of game", KINDS) + chips("who", "Who plays", WHO) + chips("look", "Look", LOOK) +
    "<button class=\"pb n\" id=\"mgo\">Make my game</button><p class=\"nt\">" + (em ? "Opens a new chat and starts building. Change anything by asking." : "Free to try, no account needed. You can read it over before you send it.") + "</p></form>" +
    "<section class=\"mine\" id=\"mine\" hidden><h2>Your games</h2><div class=\"gr\"></div></section>" +
    "<section><h2>Get it in the Arcade</h2><ol class=\"how\"><li><div><b>Make it</b><span>Novion builds the game in a chat. Play it and ask for changes until you like it.</span></div></li><li><div><b>Publish it</b><span>Press Publish on the game to get its own link.</span></div></li><li><div><b>List it</b><span>Turn on \u201cPut it in Explore\u201d and pick Games or Play with friends. After a quick safety check, it shows up here for everyone.</span></div></li></ol></section></div></main>" +
    "<footer><div class=\"w\"><span>\u00a9 2026 CurrentFlo</span><a href=\"/tools\">Free tools</a><a href=\"/explore\">Explore</a><a href=\"/community\">Community</a><a href=\"/terms\">Terms</a><a href=\"/privacy\">Privacy</a><a href=\"mailto:help@novionai.currentflo.com\">Help</a></div></footer></div>" +
    "<div class=\"pl\" id=\"pl\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"pn\" hidden><div class=\"pt\"><button id=\"pbk\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 0h-6v3h-4v3H7v3H3v6h4v3h4v3h4v3h6z\"/></svg>Arcade</button><b id=\"pn\"></b><button id=\"psh\">Share</button><a id=\"prx\" target=\"_top\" href=\"/\">Remix</a></div></div>" +
    "<script>(" + page27.toString() + ")(" + safe(G) + "," + (em ? "true" : "false") + ");</script></body></html>";
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin" } });
}

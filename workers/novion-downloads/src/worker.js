// novion-downloads: downloads.novion.currentflo.com
// Serves the Downloads page and builds each desktop app zip from the source files kept in KV.
// The zips hold only the public desktop client. No keys, no secrets, no server code.
// Every app in these zips opens on a sign-in page: a Novion account is needed before anything else loads.
const APPS = ["novion-app-desktop", "novion-trader-desktop", "novion-console-desktop", "novion-web-desktop"];
const HEAD = { "x-frame-options": "SAMEORIGIN", "referrer-policy": "strict-origin-when-cross-origin", "x-content-type-options": "nosniff", "permissions-policy": "camera=(), microphone=(), geolocation=()" };
const enc = new TextEncoder();

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// Plain (stored) zip writer. Files: [{ name, data: Uint8Array, exec }].
function zip(files, when) {
  const d = new Date(when);
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5), date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  const parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 0x031e, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true);
    ch.setUint16(28, name.length, true); ch.setUint32(38, ((f.exec ? 0o100755 : 0o100644) << 16) >>> 0, true); ch.setUint32(42, off, true);
    parts.push(new Uint8Array(lh.buffer), name, f.data);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + n;
  }
  const csize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  const all = parts.concat(central, [new Uint8Array(end.buffer)]);
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const b of all) { out.set(b, p); p += b.length; }
  return out;
}

const text = (s) => enc.encode(s);
const fill = (s, cfg) => s.split("__NAME__").join(cfg.name).split("__TAGLINE__").join(cfg.tagline);
const crlf = (s) => s.replace(/\r?\n/g, "\r\n");

// The three window apps (App, Trader, Console) share one set of source files: dlsrc:<name>.
const WINDOW_SRC = ["main.js", "preload.js", "signin.html", "signin.js", "welcome.html", "welcome.js", "README.md", "start.sh", "start.bat"];
const WINDOW_SHIP = ["main.js", "preload.js", "signin.html", "signin.js", "welcome.html", "welcome.js"];

async function buildWindow(env, cfg) {
  const SRC = WINDOW_SRC.concat(cfg.extra || []), SHIP = WINDOW_SHIP.concat(cfg.extra || []), pre = (cfg.srcset || "dlsrc") + ":";
  const got = await Promise.all(SRC.map((n) => env.PAGES.get(pre + n)));
  const icon = await env.PAGES.get("asset:" + cfg.icon, "arrayBuffer");
  if (got.some((x) => x == null) || !icon) return null;
  const src = {}; SRC.forEach((n, i) => { src[n] = fill(got[i], cfg); });
  const pkg = {
    name: cfg.slug, productName: cfg.name, version: cfg.version, description: cfg.tagline, main: "main.js", private: true,
    author: "CurrentFlo", license: "UNLICENSED", homepage: "https://novion.currentflo.com/",
    scripts: { start: "electron .", dist: "npx --yes electron-builder@26" },
    devDependencies: { electron: "^45.7.0" },
    build: {
      appId: cfg.appId, productName: cfg.name,
      files: SHIP.concat(["config.json", "icon.png", "package.json"]),
      mac: { icon: "icon.png", category: "public.app-category.productivity" }, win: { icon: "icon.png" }, linux: { icon: "icon.png", target: "AppImage", category: "Utility" },
    },
  };
  const app = { name: cfg.name, version: cfg.version, tagline: cfg.tagline, home: cfg.home, auth: cfg.auth, steps: cfg.steps, note: cfg.note || "" };
  if (cfg.srcset) Object.assign(app, { slug: cfg.slug, code: cfg.code || null, updates: "https://downloads.novion.currentflo.com/latest.json" });
  const d = cfg.slug + "/";
  const files = [
    { name: d + "README.md", data: text(src["README.md"]) },
    { name: d + "start-mac.command", data: text(src["start.sh"]), exec: true },
    { name: d + "start-linux.sh", data: text(src["start.sh"]), exec: true },
    { name: d + "start-windows.bat", data: text(crlf(src["start.bat"])) },
    { name: d + "package.json", data: text(JSON.stringify(pkg, null, 2) + "\n") },
    { name: d + "config.json", data: text(JSON.stringify(app, null, 2) + "\n") },
  ].concat(SHIP.map((n) => ({ name: d + n, data: text(src[n]) })), [{ name: d + "icon.png", data: new Uint8Array(icon) }]);
  return { cfg, files, bytes: zip(files, cfg.released) };
}

// Novion Web (the browser) ships its own source tree: dlweb:<path> for every path in cfg.files.
async function buildBrowser(env, cfg) {
  const paths = cfg.files || [];
  const [got, sh, bat, icon] = await Promise.all([
    Promise.all(paths.map((p) => env.PAGES.get("dlweb:" + p))),
    env.PAGES.get("dlsrc:start.sh"), env.PAGES.get("dlsrc:start.bat"),
    env.PAGES.get("asset:" + cfg.icon, "arrayBuffer"),
  ]);
  if (!paths.length || got.some((x) => x == null) || sh == null || bat == null || !icon) return null;
  const pkg = {
    name: cfg.slug, productName: cfg.name, version: cfg.version, description: cfg.tagline, main: "src/main.js", private: true,
    author: "CurrentFlo", license: "UNLICENSED", homepage: "https://novion.currentflo.com/web",
    scripts: { start: "electron .", dist: "npx --yes electron-builder@26" },
    devDependencies: { electron: "^45.7.0" },
    build: {
      appId: cfg.appId, productName: cfg.name, files: ["src/**", "icon.png", "package.json"],
      mac: { icon: "icon.png", category: "public.app-category.productivity", identity: null }, win: { icon: "icon.png" }, linux: { icon: "icon.png", target: "AppImage", category: "Network" },
    },
  };
  const d = cfg.slug + "/";
  const files = [
    { name: d + "start-mac.command", data: text(fill(sh, cfg)), exec: true },
    { name: d + "start-linux.sh", data: text(fill(sh, cfg)), exec: true },
    { name: d + "start-windows.bat", data: text(crlf(fill(bat, cfg))) },
    { name: d + "package.json", data: text(JSON.stringify(pkg, null, 2) + "\n") },
  ].concat(paths.map((p, i) => ({ name: d + p, data: text(fill(got[i], cfg)), exec: /\.(command|sh)$/.test(p) })), [{ name: d + "icon.png", data: new Uint8Array(icon) }]);
  return { cfg, files, bytes: zip(files, cfg.released) };
}

async function build(env, slug) {
  const raw = await env.PAGES.get("dlcfg:" + slug);
  if (!raw) return null;
  const cfg = JSON.parse(raw);
  return cfg.kind === "browser" ? buildBrowser(env, cfg) : buildWindow(env, cfg);
}

async function sha256(b) { const h = await crypto.subtle.digest("SHA-256", b); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join(""); }

async function page(env) {
  const [shell, raw] = await Promise.all([env.PAGES.get("shell"), env.PAGES.get("page:downloads")]);
  if (!shell || !raw) return new Response("Downloads are being set up.", { status: 503 });
  const p = JSON.parse(raw);
  for (const tag of ["<!--INSTALLERS-->", "<!--MAC-->"]) if (p.body.includes(tag)) { const blk = await installersBlock(env); p.body = p.body.replace(tag, () => blk); }
  const out = shell.split("{{TITLE}}").join(esc(p.title)).split("{{DESC}}").join(esc(p.desc)).split("{{KEY}}").join("downloads").replace("{{BODY}}", () => p.body);
  return new Response(out, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", ...HEAD } });
}


// ---- 1.1.2: installers (.dmg and friends) are kept in the FILES bucket. The list of official files, with the SHA-256 of
// every piece, is in KV (release:files). The publish route only ever stores bytes that match that list exactly, so it
// needs no password: a wrong or changed file is refused by the storage itself.
const PART = 33554432;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const mb = (n) => Math.round(n / 1048576) + " MB";
const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { "content-type": "application/json", "cache-control": "no-store", ...HEAD } });
async function manifest(env) { try { return JSON.parse((await env.PAGES.get("release:files")) || "{}").files || []; } catch (e) { return []; } }
const isLive = (f, hd) => !!hd && hd.size === f.bytes && !!hd.customMetadata && hd.customMetadata.sha256 === f.sha256;
async function liveFiles(env) {
  const files = await manifest(env);
  if (!env.FILES || !files.length) return [];
  const heads = await Promise.all(files.map((f) => env.FILES.head(f.name).catch(() => null)));
  return files.filter((f, i) => isLive(f, heads[i]));
}
async function serveFile(env, request, name) {
  const f = (await manifest(env)).find((x) => x.name === name);
  if (!f || !env.FILES) return new Response("Not available yet.", { status: 404, headers: HEAD });
  const base = { "content-type": f.type || "application/octet-stream", "content-disposition": "attachment; filename=\"" + f.name + "\"", "accept-ranges": "bytes", "cache-control": "public, max-age=3600", ...HEAD };
  if (request.method === "HEAD") {
    const hd = await env.FILES.head(name);
    if (!isLive(f, hd)) return new Response(null, { status: 404, headers: HEAD });
    return new Response(null, { headers: { ...base, "content-length": String(hd.size), etag: hd.httpEtag } });
  }
  const wantsRange = !!request.headers.get("range");
  const obj = await env.FILES.get(name, wantsRange ? { range: request.headers } : {});
  if (!isLive(f, obj)) return new Response("Not available yet.", { status: 404, headers: HEAD });
  const h = { ...base, etag: obj.httpEtag };
  if (wantsRange && obj.range) {
    const r = obj.range, o = r.suffix != null ? Math.max(0, obj.size - r.suffix) : (r.offset || 0), l = r.suffix != null ? Math.min(r.suffix, obj.size) : (r.length != null ? r.length : obj.size - o);
    return new Response(obj.body, { status: 206, headers: { ...h, "content-range": "bytes " + o + "-" + (o + l - 1) + "/" + obj.size, "content-length": String(l) } });
  }
  return new Response(obj.body, { headers: { ...h, "content-length": String(obj.size) } });
}
const partKey = (f, k) => "parts/" + f.sha256 + "/" + k;
const partCount = (f) => Math.ceil(f.bytes / PART);
const partSize = (f, k) => (k < partCount(f) ? PART : f.bytes - PART * (partCount(f) - 1));
async function partsHave(env, f) {
  const ls = await env.FILES.list({ prefix: "parts/" + f.sha256 + "/" }), have = [];
  for (const o of ls.objects) { const k = Number(o.key.split("/").pop()); if (Number.isInteger(k) && k >= 1 && k <= partCount(f) && o.size === partSize(f, k)) have.push(k); }
  return have.sort((a, b) => a - b);
}
async function finish(env, f) {
  const n = partCount(f);
  const up = await env.FILES.createMultipartUpload(f.name, { httpMetadata: { contentType: f.type || "application/octet-stream" }, customMetadata: { sha256: f.sha256, version: String(f.version || "") } });
  try {
    const done = [];
    for (let k = 1; k <= n; k++) { const o = await env.FILES.get(partKey(f, k)); if (!o) throw new Error("part " + k + " is missing"); done.push(await up.uploadPart(k, o.body)); }
    await up.complete(done);
  } catch (e) { try { await up.abort(); } catch (x) {} throw e; }
  await env.FILES.delete(Array.from({ length: n }, (_, i) => partKey(f, i + 1)));
}
async function publishPart(env, request, url) {
  if (!env.FILES) return J({ error: "Storage is not set up." }, 503);
  const f = (await manifest(env)).find((x) => x.name === url.searchParams.get("name"));
  if (!f) return J({ error: "That file is not on the release list." }, 404);
  if (isLive(f, await env.FILES.head(f.name))) return J({ done: true });
  const n = partCount(f);
  if (request.method === "GET") return J({ done: false, parts: n, have: await partsHave(env, f), part_bytes: PART, bytes: f.bytes });
  const k = Number(url.searchParams.get("n"));
  if (!Number.isInteger(k) || k < 1 || k > n) return J({ error: "Bad part number." }, 400);
  if (Number(request.headers.get("content-length")) !== partSize(f, k) || !request.body) return J({ error: "Part " + k + " must be exactly " + partSize(f, k) + " bytes." }, 400);
  try { await env.FILES.put(partKey(f, k), request.body, { sha256: f.parts[k - 1] }); }
  catch (e) { return J({ error: "That is not part " + k + " of the official " + f.name + ": its fingerprint does not match, so it was not saved." }, 422); }
  const have = await partsHave(env, f);
  if (have.length < n) return J({ done: false, have: have, parts: n });
  try { await finish(env, f); } catch (e) { return J({ error: "Could not put the file together: " + String((e && e.message) || e).slice(0, 200) }, 500); }
  return J({ done: true });
}
async function latest(env) {
  const out = {};
  for (const s of APPS) { const raw = await env.PAGES.get("dlcfg:" + s); if (raw) { const c = JSON.parse(raw); out[s] = { version: c.version, released: c.released }; } }
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...HEAD } });
}
// ---- 1.2.0: every app is a real installer (.dmg, Windows setup .exe, Linux .AppImage). No zips, no terminal.
const APP_INFO = {
  "Novion App": "One chat box with five effort levels: instant answers on Low, up to about 3 hours of work on one message on Extra High, with its reasoning shown. Code on this computer lets Novion build and fix code in your own folders.",
  "Novion Trader": "Penny-stock and volume-spike scanning and trading. Paper money first. High risk: you can lose money.",
  "Novion Console": "API keys, model testing and usage.",
  "Novion Web": "The desktop browser with Novion built in. Early version.",
};
const ORDER = ["Novion App", "Novion Trader", "Novion Console", "Novion Web"];
const KIND = { dmg: ["Mac", ".dmg"], exe: ["Windows", ".exe"], appimage: ["Linux", ".AppImage"] };
async function installersBlock(env) {
  const live = await liveFiles(env), by = {};
  for (const f of live) { if (!KIND[f.kind]) continue; (by[f.app] = by[f.app] || []).push(f); }
  const apps = ORDER.filter((a) => by[a]).concat(Object.keys(by).filter((a) => !ORDER.includes(a)));
  if (!apps.length) return "";
  const card = (a) => {
    const fs = by[a].sort((x, y) => Object.keys(KIND).indexOf(x.kind) - Object.keys(KIND).indexOf(y.kind));
    return "<div class=\"card\"><span class=\"pill ok\" style=\"align-self:flex-start\">Mac · Windows · Linux</span><h3>" + esc(a) + " " + esc(fs[0].version) + "</h3><p>" + esc(APP_INFO[a] || "") + "</p>" +
      fs.map((f) => "<a class=\"go\" href=\"/" + esc(f.name) + "\" download>Download for " + KIND[f.kind][0] + " (" + KIND[f.kind][1] + ", " + mb(f.bytes) + ") →</a>").join("<br>") + "</div>";
  };
  return "<section><div class=\"wrap\"><h2>Desktop apps</h2><p class=\"sub\">Real apps for Mac, Windows and Linux. Download, double-click, sign in. Nothing else to install. Each one opens on a sign-in page: a Novion account is required. The Mac download works on Apple silicon and Intel Macs (macOS 13 or newer).</p><div class=\"grid g3\">" +
    apps.map(card).join("") + "</div></div></section>\n";
}
const macBlock = installersBlock;
async function publishPage(env) {
  const files = (await manifest(env)).map((f) => ({ name: f.name, bytes: f.bytes }));
  const html = PUBLISH_HTML.replace("__FILES__", () => JSON.stringify(files).replace(/</g, "\\u003c"));
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...HEAD } });
}
const PUBLISH_HTML = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta name=\"robots\" content=\"noindex\"><title>Publish Novion downloads</title><style>*{box-sizing:border-box}body{margin:0;background:#07080b;color:#eef1f6;font:16px/1.55 ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}main{max-width:680px;margin:0 auto;padding:40px 20px}h1{font-size:28px;letter-spacing:-.02em;margin:0 0 8px}p{color:#b7bdc9;margin:0 0 18px}.row{border:1px solid #1b1f28;background:#0d0f14;border-radius:14px;padding:14px 16px;margin:0 0 10px}.name{font:14px ui-monospace,Menlo,Consolas,monospace;word-break:break-all}.st{color:#8d94a3;font-size:14px;margin-top:4px}.ok{color:#5eead4}.bad{color:#ff8f8f}.bar{height:6px;border-radius:3px;background:#1b1f28;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;width:0;background:linear-gradient(100deg,#8ec5ff,#22d3ee)}label.pick{display:inline-block;font-weight:600;background:linear-gradient(100deg,#8ec5ff,#22d3ee);color:#041019;border-radius:999px;padding:11px 20px;cursor:pointer;margin:6px 0 20px}input{position:absolute;opacity:0;width:1px;height:1px}</style></head><body><main><h1>Publish Novion downloads</h1><p>Choose the installer files to put them on the downloads page. Only the exact official files are accepted: every piece is checked against its fingerprint, and anything else is refused.</p><label class=\"pick\">Choose files<input type=\"file\" id=\"f\" multiple></label><div id=\"list\"></div></main><script>(function(){var FILES=__FILES__,rows={},busy=false;var list=document.getElementById('list');function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x)n.textContent=x;return n}function mb(n){return Math.round(n/1048576)+' MB'}FILES.forEach(function(f){var r=el('div','row'),s=el('div','st','Checking'),b=el('div','bar'),i=el('i');b.appendChild(i);r.appendChild(el('div','name',f.name+' ('+mb(f.bytes)+')'));r.appendChild(s);r.appendChild(b);list.appendChild(r);rows[f.name]={f:f,s:s,i:i};status(f.name)});function set(n,t,c,p){var r=rows[n];r.s.textContent=t;r.s.className='st'+(c?' '+c:'');if(p!=null)r.i.style.width=Math.round(p*100)+'%'}function status(n){return fetch('/publish/part?name='+encodeURIComponent(n)).then(function(r){return r.json()}).then(function(j){if(j.done)set(n,'Published. It is on the downloads page.','ok',1);else set(n,j.have&&j.have.length?'Partly uploaded ('+j.have.length+' of '+j.parts+' pieces). Choose the file to finish.':'Not published yet. Choose the file to upload it.','',j.parts?j.have.length/j.parts:0);return j}).catch(function(){set(n,'Could not check. Reload the page.','bad');return null})}async function send(file){var n=file.name;if(!rows[n]){return}var f=rows[n].f;if(file.size!==f.bytes){set(n,'That file is '+file.size+' bytes. The official one is '+f.bytes+' bytes, so this is a different file.','bad');return}var j=await status(n);if(!j||j.done)return;for(var k=1;k<=j.parts;k++){if(j.have.indexOf(k)>=0)continue;set(n,'Uploading piece '+k+' of '+j.parts,'',(k-1)/j.parts);var blob=file.slice((k-1)*j.part_bytes,Math.min(k*j.part_bytes,f.bytes));var ok=false,msg='';for(var t=0;t<3&&!ok;t++){try{var r=await fetch('/publish/part?name='+encodeURIComponent(n)+'&n='+k,{method:'PUT',body:blob});var a=await r.json();if(r.ok){ok=true}else{msg=a.error||('Error '+r.status);if(r.status===422||r.status===400)break}}catch(e){msg='The connection dropped.'}}if(!ok){set(n,msg+' Choose the file again to continue.','bad');return}}await status(n)}document.getElementById('f').onchange=async function(e){if(busy)return;busy=true;var fs=Array.prototype.slice.call(e.target.files);var known=fs.filter(function(x){return rows[x.name]});if(!known.length&&fs.length)alert('None of those files is on the release list. The names must match exactly.');for(var i=0;i<known.length;i++)await send(known[i]);busy=false;e.target.value=''}})();</script></body></html>";

export { build, zip, APPS };
const __PH_INNER = {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname;
    if (path === "/publish/part" && (request.method === "PUT" || request.method === "GET")) return publishPart(env, request, url);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    if (path === "/" || path === "/index.html") return page(env);
    if (path === "/latest.json") return latest(env);
    if (path === "/publish") return publishPage(env);
    const fm = /^\/(Novion-[A-Za-z0-9._-]+\.(?:dmg|zip|exe|AppImage))$/.exec(path);
    if (fm) return serveFile(env, request, fm[1]);
    const m = /^\/([a-z0-9-]+)\.zip$/.exec(path);
    if (m && APPS.includes(m[1])) {
      const b = await build(env, m[1]);
      if (!b) return new Response("Not available yet.", { status: 404 });
      return new Response(b.bytes, { headers: { "content-type": "application/zip", "content-disposition": "attachment; filename=\"" + m[1] + ".zip\"", "cache-control": "public, max-age=300", ...HEAD } });
    }
    if (path === "/checksums.json") {
      const out = {};
      for (const s of APPS) { const b = await build(env, s); if (b) out[s + ".zip"] = { version: b.cfg.version, bytes: b.bytes.length, sha256: await sha256(b.bytes), files: b.files.map((f) => f.name) }; }
      const liveNow = await liveFiles(env);
      for (const f of await manifest(env)) out[f.name] = { version: f.version, bytes: f.bytes, sha256: f.sha256, published: liveNow.some((x) => x.name === f.name) };
      return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...HEAD } });
    }
    return Response.redirect(url.origin + "/", 302);
  },
};

// ---- PostHog analytics (added 2026-12-15): adds the tracking snippet to HTML pages only
const __PH_SNIP = "<script>(function(){\ntry{\nif(window.__nvph)return;window.__nvph=1;\nvar SITE=\"novion-downloads\",h=location.hostname;\nif(h===\"localhost\"||h===\"127.0.0.1\")return;\nif(/^\\/optout/.test(location.pathname))return;\n!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(\".\");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement(\"script\")).type=\"text/javascript\",p.crossOrigin=\"anonymous\",p.async=!0,p.src=s.api_host.replace(\".i.posthog.com\",\"-assets.i.posthog.com\")+\"/static/array.js\",(r=t.getElementsByTagName(\"script\")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a=\"posthog\",u.people=u.people||[],Object.defineProperty(u,\"toString\",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e=\"posthog\";return\"posthog\"!==a&&(e+=\".\"+a),t||(e+=\" (stub)\"),e}}),Object.defineProperty(u.people,\"toString\",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+\".people (stub)\"}}),o=\"init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug\".split(\" \"),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);\nvar APP=/^app\\./.test(h);\nfunction cp(p,a){var s=String(p||\"/\").split(\"/\").filter(Boolean);if(a)return\"/\"+(s[0]||\"\");var o=[];for(var i=0;i<s.length&&i<4;i++){o.push(/\\d/.test(s[i])||s[i].length>40?\":id\":s[i])}return\"/\"+o.join(\"/\")}\nfunction cu(u){try{var x=new URL(u,location.href);return x.origin+cp(x.pathname,/^app\\./.test(x.hostname))}catch(e){return null}}\nfunction clean(o){if(!o||typeof o!==\"object\")return;for(var k in o){var v=o[k];if(typeof v!==\"string\")continue;if(/^https?:\\/\\//i.test(v))o[k]=cu(v);else if(/pathname/i.test(k)&&v.charAt(0)===\"/\")o[k]=cp(v,APP)}}\nposthog.init(\"phc_mxq6CpdKdytX7bLPMnAHheXhKwrkUUW7cdpYqtk8ng3f\",{api_host:\"https://us.i.posthog.com\",defaults:\"2026-08-30\",person_profiles:\"identified_only\",autocapture:false,disable_session_recording:true,disable_surveys:true,capture_heatmaps:false,capture_dead_clicks:false,capture_exceptions:false,mask_all_text:true,mask_all_element_attributes:true,before_send:function(e){if(!e)return e;try{clean(e.properties);clean(e.$set);clean(e.$set_once);if(e.properties){delete e.properties.title;clean(e.properties.$set);clean(e.properties.$set_once)}}catch(x){}return e}});\nvar UA=\"\";try{UA=navigator.userAgent||\"\"}catch(e){}\nposthog.register({site:SITE,platform:/Electron/i.test(UA)?\"desktop\":\"web\"});\nfunction cap(n,pr){try{posthog.capture(n,pr||{})}catch(e){}}\nfunction body(o){try{return o&&typeof o.body===\"string\"?JSON.parse(o.body):null}catch(e){return null}}\nfunction ident(r){try{r.clone().json().then(function(j){var u=j&&j.user;if(u&&u.id&&!u.guest)posthog.identify(String(u.id))},function(){})}catch(e){}}\nfunction ev(path,m,o,r){\nif(APP&&(path===\"/api/auth/me\"||path===\"/api/auth/login\"||path===\"/api/auth/signup\"))ident(r);\nif(m!==\"POST\")return;\nif(/\\/auth\\/signup$/.test(path))cap(\"signed_up\");\nelse if(/\\/auth\\/login$/.test(path))cap(\"logged_in\");\nelse if(/\\/auth\\/guest$/.test(path))cap(\"guest_started\");\nelse if(/\\/auth\\/logout$/.test(path)){try{posthog.reset()}catch(e){}}\nelse if(APP&&path===\"/api/chat\"){var b=body(o);if(!(b&&b.resume))cap(\"message_sent\")}\nelse if(APP&&path===\"/api/triggerbots/save\"){var b2=body(o);cap(b2&&b2.id?\"bot_updated\":\"bot_created\")}\nelse if(/\\/billing\\/checkout$/.test(path)){var b3=body(o);cap(\"checkout_started\",{plan:b3&&typeof b3.plan===\"string\"?b3.plan.slice(0,40):null})}\n}\nvar of=window.fetch;\nif(of){window.fetch=function(i,o){var p=of.apply(this,arguments);try{var u=typeof i===\"string\"?i:(i&&i.url)||\"\";var m=String((o&&o.method)||(i&&i.method)||\"GET\").toUpperCase();var x=new URL(u,location.href);if(x.origin===location.origin){var path=x.pathname;p.then(function(r){try{if(r&&r.ok)ev(path,m,o,r)}catch(e){}},function(){})}}catch(e){}return p}}\ndocument.addEventListener(\"click\",function(e){try{var a=e.target&&e.target.closest&&e.target.closest(\"a[href]\");if(!a)return;var x=new URL(a.href,location.href);if(!/^https?:$/.test(x.protocol))return;if(/\\.(dmg|zip|exe|msi|appimage|deb)$/i.test(x.pathname)){cap(\"download_clicked\",{file:x.pathname.split(\"/\").pop().slice(0,80),to_host:x.hostname});return}if(x.hostname===location.hostname)return;cap(\"link_clicked\",{to_host:x.hostname,to_path:cp(x.pathname,/^app\\./.test(x.hostname))})}catch(x){}},true);\n}catch(e){}\n})();</script>";
function __phWrap(res, req) { try { if (req.method !== "GET" || !res || res.status !== 200 || !res.body || res.webSocket) return res; const ct = res.headers.get("content-type") || ""; if (!ct.includes("text/html")) return res; return new HTMLRewriter().on("head", { element(el) { el.append(__PH_SNIP, { html: true }); } }).transform(res); } catch (e) { return res; } }
export default Object.assign({}, __PH_INNER, { async fetch(request, env, ctx) { const res = await __PH_INNER.fetch(request, env, ctx); return __phWrap(res, request); } });

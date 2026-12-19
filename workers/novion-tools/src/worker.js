// novion-tools: security.novion.currentflo.com (passive page checkup) and contact.novion.currentflo.com (contact form)
const SEC = {"content-type":"text/html; charset=utf-8","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src https://novion.currentflo.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'","strict-transport-security":"max-age=31536000","x-content-type-options":"nosniff","x-frame-options":"DENY","referrer-policy":"no-referrer","permissions-policy":"camera=(), microphone=(), geolocation=()"};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const page = (title, body, script) => new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title><style>:root{color-scheme:dark}body{margin:0;background:#07080b;color:#eef1f6;font:16px/1.6 system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:28px 18px 60px}a{color:#8ec5ff}h1{font-size:32px;line-height:1.15;margin:18px 0 8px}p{color:#b7bdc9}input,textarea{box-sizing:border-box;width:100%;background:#11141b;color:#eef1f6;border:1px solid #262b36;border-radius:12px;padding:12px;font:inherit;margin:6px 0}label.c{display:flex;gap:10px;align-items:flex-start;color:#b7bdc9;margin:8px 0}label.c input{width:auto;margin-top:6px}button{background:linear-gradient(100deg,#8ec5ff,#22d3ee);color:#041019;border:0;border-radius:99px;padding:12px 22px;font:700 15px system-ui;cursor:pointer}.card{background:#0d0f14;border:1px solid #1b1f28;border-radius:14px;padding:14px 16px;margin:10px 0;overflow-wrap:anywhere}.pass{color:#4ade80}.warn{color:#ffb86b}.fail{color:#ff6b6b}.hp{position:absolute;left:-9999px}footer{margin-top:36px;font-size:13px;color:#8d94a3}</style></head><body><main><a href="https://novion.currentflo.com/">&#8592; Novion</a>' + body + '<footer><a href="https://novion.currentflo.com/privacy">Privacy</a> &middot; <a href="https://novion.currentflo.com/terms">Terms</a> &middot; <a href="https://contact.novion.currentflo.com/">Contact</a></footer></main><script>' + script + '</script></body></html>', { headers: SEC });

const CHECK_PAGE = () => page("Novion Security Checkup",
  "<h1>Novion Security Checkup</h1><p>Checks a public website the way a browser and an email server see it: HTTPS and security headers, how strict its content policy is, cookies, visible code and its own script files, and the domain's email and DNS protection. It looks only at what the site shows the public. It is not a penetration test.</p><form id=\"f\"><input id=\"u\" placeholder=\"yourdomain.com\" autocomplete=\"url\" required><label class=\"c\"><input type=\"checkbox\" id=\"ok\" required>I own this site or have permission to test it.</label><button>Check my site</button></form><div id=\"out\" aria-live=\"polite\"></div>",
  "var f=document.getElementById(\"f\"),o=document.getElementById(\"out\");function card(c,t,d){var e=document.createElement(\"div\");e.className=\"card\";var b=document.createElement(\"b\");b.className=c;b.textContent=t;e.appendChild(b);if(d){var p=document.createElement(\"div\");p.textContent=d;e.appendChild(p)}o.appendChild(e)}function h2(t){var e=document.createElement(\"h2\");e.textContent=t;e.style.margin=\"26px 0 6px\";e.style.fontSize=\"20px\";o.appendChild(e)}f.onsubmit=function(ev){ev.preventDefault();o.textContent=\"Checking... this takes about 10 seconds.\";fetch(\"/check\",{method:\"POST\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify({url:document.getElementById(\"u\").value,permission:document.getElementById(\"ok\").checked})}).then(function(r){return r.json()}).then(function(j){o.textContent=\"\";if(j.error){card(\"fail\",\"Could not check\",j.error);return}var g=document.createElement(\"div\");g.className=\"card\";g.style.textAlign=\"center\";var big=document.createElement(\"div\");big.textContent=j.grade;big.style.fontSize=\"56px\";big.style.fontWeight=\"800\";big.className=j.grade<\"C\"?\"pass\":j.grade<\"E\"?\"warn\":\"fail\";g.appendChild(big);var s=document.createElement(\"div\");s.textContent=j.passed+\" of \"+j.results.length+\" checks passed for \"+j.url;g.appendChild(s);o.appendChild(g);var cur=\"\";j.results.forEach(function(x){if(x.group!==cur){cur=x.group;h2(cur)}card(x.status,(x.status===\"pass\"?\"OK: \":x.status===\"warn\"?\"Improve: \":\"Fix: \")+x.name,x.detail)})}).catch(function(){o.textContent=\"Something went wrong. Try again.\"})};");

const CONTACT_PAGE = () => page("Contact Novion",
  '<h1>Contact us</h1><p>Questions, support, or a request about your data. Please do not send passwords, API keys or card numbers.</p><form id="f"><input id="n" placeholder="Your name" maxlength="100" required><input id="e" type="email" placeholder="Your email" maxlength="200" required><textarea id="m" rows="6" placeholder="How can we help?" maxlength="4000" required></textarea><input class="hp" id="w" tabindex="-1" autocomplete="off" aria-hidden="true"><button>Send message</button></form><p id="out" aria-live="polite"></p>',
  'var f=document.getElementById("f"),o=document.getElementById("out"),v=function(i){return document.getElementById(i).value};f.onsubmit=function(ev){ev.preventDefault();o.textContent="Sending...";fetch("/send",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:v("n"),email:v("e"),message:v("m"),website:v("w")})}).then(function(r){return r.json()}).then(function(j){if(j.error){o.textContent=j.error;return}f.reset();o.textContent="Thanks. Your message was received."}).catch(function(){o.textContent="Something went wrong. Try again."})};');

async function limited(env, req, kind, max) {
  const ip = req.headers.get("cf-connecting-ip") || "?";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(kind + "|" + ip + "|" + new Date().toISOString().slice(0, 10)));
  const k = Array.from(new Uint8Array(h)).slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS hits (k TEXT, ts INTEGER)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, name TEXT, email TEXT, message TEXT, ts TEXT, handled INTEGER DEFAULT 0)"),
    env.DB.prepare("DELETE FROM hits WHERE ts < ?").bind(Date.now() - 3600e3),
  ]);
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM hits WHERE k=?").bind(k).first()).n;
  if (n >= max) return true;
  await env.DB.prepare("INSERT INTO hits (k,ts) VALUES (?,?)").bind(k, Date.now()).run();
  return false;
}

// Public web addresses only: a domain name on the default https port.
function safeUrl(input) {
  let s = String(input || "").trim().slice(0, 300);
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (!/^([a-z0-9-]+\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(h)) return null;
  if (/\.(local|localhost|internal|lan|home|arpa|test|invalid)$/.test(h)) return null;
  u.protocol = "https:"; u.hash = ""; u.search = "";
  return u;
}
const get = url => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "user-agent": "NovionSecurityCheckup/1.0 (+https://security.novion.currentflo.com)" } });
async function readSome(res, max) {
  if (!res.body) return "";
  const r = res.body.getReader(), d = new TextDecoder(); let out = "", size = 0;
  while (size < max) { const x = await r.read(); if (x.done) break; size += x.value.length; out += d.decode(x.value, { stream: true }); }
  r.cancel().catch(() => {});
  return out;
}
// Only the type of a match is ever reported, never the value.
const SECRETS = [["Stripe secret key", /\b[sr]k_live_[A-Za-z0-9]{20,}/], ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/], ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}/], ["Anthropic API key", /\bsk-ant-[A-Za-z0-9_-]{30,}/], ["OpenAI-style API key", /\bsk-(proj-)?[A-Za-z0-9]{32,}/], ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{20,}/], ["Private key block", /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/]];

async function checkup(start) {
  let u = start, res;
  for (let i = 0; i < 4; i++) {
    res = await get(u.toString());
    const loc = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!loc) break;
    const next = safeUrl(new URL(loc, u).toString());
    if (!next || i === 3) throw new Error("The site redirects somewhere this checker will not follow.");
    u = next;
  }
  if (res.status >= 400) throw new Error("The site answered with error " + res.status + ", so there was nothing reliable to check.");
  const h = res.headers, body = await readSome(res, 600000), out = [];
  let group = "HTTPS and headers";
  const add = (name, ok, good, bad, level) => out.push({ group, name, status: ok ? "pass" : (level || "warn"), detail: ok ? good : bad });
  let redirects = false;
  try { const p = await get("http://" + u.hostname + "/"); redirects = p.status >= 300 && p.status < 400 && /^https:/i.test(p.headers.get("location") || ""); } catch (e) {}
  add("HTTP sends visitors to HTTPS", redirects, "Plain HTTP redirects to the secure address.", "Redirect all http:// traffic to https://.");
  add("Strict-Transport-Security", !!h.get("strict-transport-security"), "Browsers are told to always use HTTPS.", "Add a Strict-Transport-Security header.", "fail");
  const csp = h.get("content-security-policy") || "";
  add("Content-Security-Policy", !!csp, "A content policy is set. Its strength was not graded.", "Add a Content-Security-Policy to limit what scripts can run.", "fail");
  if (csp) {
    const weakBits = [];
    if (/'unsafe-eval'/i.test(csp)) weakBits.push("'unsafe-eval'");
    if (/script-src[^;]*'unsafe-inline'/i.test(csp) && !/script-src[^;]*('nonce-|'sha(256|384|512)-)/i.test(csp)) weakBits.push("'unsafe-inline' scripts");
    if (/(script-src|default-src)[^;]*(\s|^)(\*|https?:)(\s|;|$)/i.test(csp)) weakBits.push("a wildcard script source");
    if (!/(default-src|script-src)/i.test(csp)) weakBits.push("no script-src or default-src");
    add("Content policy strength", weakBits.length === 0, "The policy doesn't use the common loopholes (unsafe-eval, unsafe-inline scripts, wildcards).", "The policy allows " + weakBits.join(", ") + ", which weakens its protection against injected scripts.");
  }
  add("Clickjacking protection", !!h.get("x-frame-options") || /frame-ancestors/i.test(csp), "Other sites are restricted from framing this page.", "Add frame-ancestors to your content policy, or X-Frame-Options.");
  add("X-Content-Type-Options", /nosniff/i.test(h.get("x-content-type-options") || ""), "File type guessing is turned off.", "Add X-Content-Type-Options: nosniff.");
  add("Referrer-Policy", !!h.get("referrer-policy"), "Referrer sharing is controlled.", "Add a Referrer-Policy header.");
  add("Permissions-Policy", !!h.get("permissions-policy"), "Browser features are restricted.", "Add a Permissions-Policy header.");
  const cookies = h.getSetCookie ? h.getSetCookie() : [];
  const weak = cookies.filter(c => !(/;\s*secure/i.test(c) && /;\s*httponly/i.test(c) && /;\s*samesite/i.test(c))).length;
  add("Cookie settings", weak === 0, cookies.length ? "Cookies on this page use Secure, HttpOnly and SameSite." : "No cookies were set on this page.", weak + " cookie(s) are missing Secure, HttpOnly or SameSite.");
  add("Software version hidden", !/\d+\.\d+/.test((h.get("server") || "") + " " + (h.get("x-powered-by") || "")), "No version numbers in server headers.", "Server headers reveal a software version.");
  add("No insecure resources", !/<(script|img|iframe|audio|video|source)\b[^>]*\ssrc=["']http:\/\//i.test(body), "No http:// files found in this page.", "The page loads files over http://.", "fail");
  group = "Code the site sends to visitors";
  const found = SECRETS.filter(s => s[1].test(body)).map(s => s[0]);
  const scripts = [];
  for (const m of body.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi)) { try { const su = new URL(m[1], u); if (su.hostname === u.hostname && su.protocol === "https:" && scripts.length < 6 && scripts.indexOf(su.toString()) < 0) scripts.push(su.toString()); } catch (e) {} }
  let scanned = 0;
  await Promise.all(scripts.map(async (s) => { try { const sr = await get(s); if (sr.status === 200) { const js = await readSome(sr, 800000); scanned++; SECRETS.forEach(x => { if (x[1].test(js) && found.indexOf(x[0]) < 0) found.push(x[0]); }); } } catch (e) {} }));
  add("No exposed keys in page source", found.length === 0, "No common key patterns seen in the page and " + scanned + " of its own script file" + (scanned === 1 ? "" : "s") + ".", "Possible " + found.join(", ") + " in the page source. Revoke it, replace it, and remove it from the page.", "fail");
  try { const st = await get("https://" + u.hostname + "/.well-known/security.txt"); const txt = st.status === 200 ? await readSome(st, 20000) : ""; add("security.txt", /contact:/i.test(txt), "The site publishes how to report security problems.", "Add /.well-known/security.txt with a Contact: line so researchers can report problems to you."); } catch (e) {}
  group = "Domain, email and DNS";
  const apex = u.hostname.replace(/^www\./, "");
  const dns = async (name, type) => { try { const d = await fetch("https://cloudflare-dns.com/dns-query?name=" + encodeURIComponent(name) + "&type=" + type, { headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(5000) }); return await d.json(); } catch (e) { return null; } };
  const [txt, dm, mx, caa, soa] = await Promise.all([dns(apex, "TXT"), dns("_dmarc." + apex, "TXT"), dns(apex, "MX"), dns(apex, "CAA"), dns(apex, "SOA")]);
  const recs = (j) => ((j && j.Answer) || []).map(x => String(x.data || "").replace(/"\s*"/g, "").replace(/^"|"$/g, ""));
  const spf = recs(txt).find(x => /^v=spf1/i.test(x)) || "";
  let dmarc = recs(dm).find(x => /^v=DMARC1/i.test(x)) || "";
  if (!dmarc && apex.split(".").length > 2) { const parent = apex.split(".").slice(1).join("."); dmarc = recs(await dns("_dmarc." + parent, "TXT")).find(x => /^v=DMARC1/i.test(x)) || ""; }
  const hasMx = recs(mx).length > 0;
  add("SPF (who may send your email)", !!spf && !/\+all/i.test(spf), spf ? "SPF is published" + (/-all/i.test(spf) ? " and rejects other senders." : ".") : "", spf ? "SPF uses +all, which lets anyone send as you. Change it to ~all or -all." : "No SPF record. Add one so others can't easily send email pretending to be " + apex + ".", hasMx ? "fail" : "warn");
  const pol = (dmarc.match(/;\s*p=(\w+)/i) || [])[1] || "";
  add("DMARC (what happens to fake email)", !!dmarc && /^(quarantine|reject)$/i.test(pol), "DMARC is set to " + pol + ", so mail that fails checks is blocked or flagged.", dmarc ? "DMARC is only set to p=" + (pol || "none") + ". Move to quarantine or reject once your real mail passes." : "No DMARC record. Add one at _dmarc." + apex + ".", hasMx ? "fail" : "warn");
  add("Mail servers", true, hasMx ? "Mail servers (MX) are published." : "No mail servers: if you never send email from this domain, SPF -all and DMARC reject still stop people faking it.", "");
  add("DNSSEC", !!(soa && soa.AD), "DNS answers are signed, so they're harder to tamper with.", "DNSSEC is off. Turn it on at your DNS provider (one click on Cloudflare).");
  add("CAA (who may issue certificates)", recs(caa).length > 0, "Only the certificate authorities you chose may issue HTTPS certificates.", "No CAA record. Add one so only your chosen certificate authority can issue certificates for " + apex + ".");
  const passed = out.filter(x => x.status === "pass").length;
  const fails = out.filter(x => x.status === "fail").length;
  const ratio = passed / out.length;
  const grade = fails >= 4 ? "F" : ratio >= 0.9 && fails === 0 ? "A" : ratio >= 0.75 && fails <= 1 ? "B" : ratio >= 0.6 ? "C" : ratio >= 0.45 ? "D" : "F";
  return { url: u.toString(), passed, grade, results: out };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), contact = url.hostname.startsWith("contact.");
    if (req.method === "GET" && url.pathname === "/") return contact ? CONTACT_PAGE() : CHECK_PAGE();
    if (req.method !== "POST") return new Response("Not found", { status: 404 });
    if (req.headers.get("origin") !== url.origin || !/^application\/json/.test(req.headers.get("content-type") || "")) return json({ error: "Please use the form on this site." }, 403);
    let b; try { b = JSON.parse((await req.text()).slice(0, 8000)); } catch (e) { return json({ error: "Bad request." }, 400); }
    if (!b) return json({ error: "Bad request." }, 400);
    if (contact && url.pathname === "/send") {
      if (b.website) return json({ ok: true });
      const name = String(b.name || "").trim().slice(0, 100), email = String(b.email || "").trim().slice(0, 200), message = String(b.message || "").trim().slice(0, 4000);
      if (!name || !message || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please fill in your name, a valid email and a message." }, 400);
      if (await limited(env, req, "contact", 3)) return json({ error: "Too many messages. Try again in an hour." }, 429);
      await env.DB.prepare("INSERT INTO messages (name,email,message,ts) VALUES (?,?,?,?)").bind(name, email, message, new Date().toISOString()).run();
      return json({ ok: true });
    }
    if (!contact && url.pathname === "/check") {
      if (b.permission !== true) return json({ error: "Please confirm you have permission to test this site." }, 400);
      const u = safeUrl(b.url);
      if (!u) return json({ error: "Enter a public website address, like yourdomain.com." }, 400);
      if (await limited(env, req, "check", 10)) return json({ error: "Limit reached: 10 checks an hour." }, 429);
      try { return json(await checkup(u)); } catch (e) { return json({ error: /error \d|redirects/.test(e.message) ? e.message : "That site could not be reached." }); }
    }
    return new Response("Not found", { status: 404 });
  },
};

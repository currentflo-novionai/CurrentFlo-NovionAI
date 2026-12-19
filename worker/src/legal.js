// Public pages for launch: pricing, privacy policy and terms of service.
import { PLAN_LIMITS } from "./entitlements.js";

const UPDATED = "November 8, 2026";

const CSS = [
  ":root{--bg:#0b0b0c;--panel:#151518;--line:#26262b;--text:#ececef;--muted:#9a9aa3;--accent:#a5b4fc;--accent2:#818cf8}",
  "*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif;-webkit-font-smoothing:antialiased}",
  "a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}",
  "header{display:flex;align-items:center;justify-content:space-between;max-width:1040px;margin:0 auto;padding:20px 22px}",
  ".brand{display:flex;align-items:center;gap:10px;color:var(--text);font-weight:650;font-size:18px}.brand img{width:30px;height:30px;border-radius:8px}",
  "nav a{color:var(--muted);margin-left:18px;font-size:14px}nav a.cta{color:#0b0b0c;background:var(--accent);padding:8px 14px;border-radius:999px;font-weight:600}",
  "@media(max-width:560px){nav a{margin-left:10px;font-size:13px}nav a.cta{padding:6px 10px}.hero h1{font-size:30px!important}}",
  "main{max-width:1040px;margin:0 auto;padding:10px 22px 60px}",
  ".doc{max-width:760px}.doc h1{font-size:34px;margin:18px 0 4px}.doc h2{font-size:19px;margin:30px 0 6px}.doc p,.doc li{color:#d4d4da}.doc .upd{color:var(--muted);font-size:14px}",
  ".hero{text-align:center;padding:34px 0 10px}.hero h1{font-size:40px;line-height:1.15;margin:0 0 10px}.hero p{color:var(--muted);font-size:18px;max-width:620px;margin:0 auto}",
  ".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-top:34px}",
  ".plan{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px;display:flex;flex-direction:column}",
  ".plan.pop{border-color:var(--accent2);box-shadow:0 0 0 1px var(--accent2) inset}",
  ".plan h3{margin:0;font-size:18px}.price{font-size:32px;font-weight:700;margin:8px 0 2px}.price span{font-size:14px;color:var(--muted);font-weight:500}",
  ".plan ul{list-style:none;padding:0;margin:14px 0 18px;flex:1}.plan li{padding:5px 0;color:#d4d4da;font-size:14.5px}.plan li:before{content:'✓';color:var(--accent);margin-right:8px}",
  ".plan li.no{color:var(--muted)}.plan li.no:before{content:'–';color:var(--muted)}",
  ".btn{display:block;text-align:center;padding:11px;border-radius:11px;background:#232329;color:var(--text);font-weight:600}.plan.pop .btn{background:var(--accent);color:#0b0b0c}",
  ".tag{display:inline-block;font-size:12px;color:var(--accent);border:1px solid var(--accent2);border-radius:999px;padding:1px 9px;margin-left:6px;vertical-align:middle}",
  ".note{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin-top:22px;color:#d4d4da}",
  "footer{border-top:1px solid var(--line);color:var(--muted);font-size:14px;text-align:center;padding:22px}footer a{color:var(--muted);margin:0 10px}"
].join("\n");

function shell(title, desc, body) {
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>" + title + "</title><meta name=\"description\" content=\"" + desc + "\"><meta name=\"theme-color\" content=\"#0b0b0c\">" +
    "<link rel=\"icon\" href=\"/icon-192.png\"><meta property=\"og:title\" content=\"" + title + "\"><meta property=\"og:description\" content=\"" + desc + "\"><meta property=\"og:image\" content=\"https://app.novionai.currentflo.com/og-v4.png\">" +
    "<style>" + CSS + "</style></head><body>" +
    "<header><a class=\"brand\" href=\"/\"><img src=\"/icon-192.png\" alt=\"\">Novion</a><nav><a href=\"/pricing\">Pricing</a><a href=\"/privacy\">Privacy</a><a href=\"/terms\">Terms</a><a class=\"cta\" href=\"/\">Open Novion</a></nav></header>" +
    "<main>" + body + "</main>" +
    "<footer>© 2026 CurrentFlo · Novion is operated by NK2 LLC &middot; <a href=mailto:help@novionai.currentflo.com>help@novionai.currentflo.com</a> · <a href=\"/pricing\">Pricing</a><a href=\"/privacy\">Privacy</a><a href=\"/terms\">Terms</a></footer></body></html>";
}

function money(n) { return n ? "$" + (n % 1 ? n.toFixed(2) : n) : "$0"; }
const PRICING_JS = "<script>fetch('/api/public/billing').then(function(r){return r.json()}).then(function(b){if(!b||!b.open)return;document.querySelectorAll('.tag.cs').forEach(function(e){e.remove()});document.querySelectorAll('.btn.cs').forEach(function(e){var a=document.createElement('a');a.className='btn';a.href='/?plans=1';a.textContent='Choose plan';e.replaceWith(a)});var h=document.getElementById('pcs');if(h)h.textContent='Start free and upgrade any time.'}).catch(function(){})</script>";
function pricing() {
  const order = [["free", "Try it out"], ["basic", "30 days free, then $9.99/month"], ["pro", "5x the usage of Basic"], ["premium", "10x the weekly usage of Basic"]];
  const feat = (p) => [
    [p.tok5 ? p.tok5.toLocaleString("en-US") + " tokens every 5 hours" : "No 5-hour limit", true],
    [p.tokw.toLocaleString("en-US") + " tokens a week", true],
    ["Instant answers that don't count", true],
    ["Files: Excel, Word, PowerPoint, PDF, charts", true],
    ["Memory that learns you", true],
    [(p.automations == null ? "Unlimited" : p.automations) + " automation" + (p.automations === 1 ? "" : "s"), true],
    [(p.tools == null ? "Unlimited" : p.tools) + " custom tools", true],
    ["Phone Link and Apple Calendar", p.phone],
    ["Deep research, big projects, background tasks", p.research],
    ["Wallet purchases with your approval", p.wallet]
  ];
  const cards = order.map(([k, sub]) => {
    const p = PLAN_LIMITS[k];
    return "<div class=\"plan" + (k === "pro" ? " pop" : "") + "\"><h3>" + p.name + (p.price ? "<span class=\"tag cs\">Coming soon</span>" : "") + "</h3>" +
      "<div class=\"price\">" + money(p.price) + (p.price ? "<span> / month</span>" : "") + "</div><div style=\"color:var(--muted);font-size:14px\">" + sub + "</div>" +
      "<ul>" + feat(p).map(([t, on]) => "<li" + (on ? "" : " class=\"no\"") + ">" + t + "</li>").join("") + "</ul>" +
      (p.price ? "<span class=\"btn cs\" style=\"opacity:.5\">Coming soon</span>" : "<a class=\"btn\" href=\"/\">Start free</a>") + "</div>";
  }).join("");
  return shell("Novion pricing", "Plans for Novion, the AI workspace that does the work: chat, files, memory, automations and tools you build.",
    "<section class=\"hero\"><h1>An AI that does the work, not just the talking.</h1><p>Novion researches, writes, makes real Excel, Word, PowerPoint and PDF files, remembers what matters to you and runs tasks on a schedule. <span id=\"pcs\">Start free. Paid plans are coming soon.</span> Prices are in US dollars (USD).</p></section>" +
    "<div class=\"grid\">" + cards + "</div>" +
    "<div class=\"note\"><b>How limits work.</b> Tokens are the text Novion's AI models read and write. Longer chats, bigger files and several models working together use more. The 5-hour window starts with your first message. Models you run on your own key don't count. Token limits start when paid plans open. Cancel any time from Settings → Account.</div>" + PRICING_JS);
}

function doc(title, intro, sections) {
  return "<div class=\"doc\"><h1>" + title + "</h1><div class=\"upd\">Last updated " + UPDATED + "</div><p>" + intro + "</p>" +
    sections.map(([h, ps]) => "<h2>" + h + "</h2>" + ps.map((p) => p.startsWith("<ul>") ? p : "<p>" + p + "</p>").join("")).join("") + "</div>";
}

function privacy() {
  return shell("Novion privacy policy", "How Novion collects, uses and protects your information.", doc("Privacy Policy",
    "This policy explains what information Novion (\"Novion\", \"we\", \"us\"), a product of CurrentFlo, collects when you use the app at app.novionai.currentflo.com and its mobile apps, how we use it, and the choices you have.",
    [
      ["What we collect", [
        "<ul><li><b>Account details:</b> your email address, name and a protected (hashed) password, or your Google sign-in identity.</li>" +
        "<li><b>What you put in:</b> your messages, uploaded files, files Novion makes for you, projects, artifacts, saved skills, automations and settings.</li>" +
        "<li><b>Memory:</b> short facts Novion saves so it can help you better, such as your role, your business or how you like answers. Novion is built not to save passwords, card, bank or ID numbers, API keys or health details.</li>" +
        "<li><b>Connections you choose:</b> keys for AI providers, tokens for apps you connect, and, if you turn them on, Phone Link events you send and Apple Calendar access. Keys, tokens and Apple app-specific passwords are encrypted before they are stored.</li>" +
        "<li><b>Billing:</b> payments are handled by Stripe. We receive your plan and payment status, not your full card number.</li>" +
        "<li><b>Technical data:</b> a sign-in cookie, basic request logs and usage counts (for example, messages per day) needed to run the service and enforce plan limits.</li><li><b>Analytics:</b> we use PostHog to count visits and actions such as signing up, sending a message or creating a bot, so we can improve Novion. It does not receive the content of your conversations, your keys or recordings of your screen.</li></ul>"
      ]],
      ["How we use it", [
        "To provide the service: answering your requests, running the tools and automations you set up, remembering what you asked it to, and showing your history. To keep it working and safe: preventing abuse, fixing bugs and enforcing plan limits. To bill you for the plan you choose.",
        "We do not sell your personal information and we do not use your conversations to advertise to you."
      ]],
      ["AI providers and other services", [
        "To answer you, Novion sends the relevant parts of your conversation to the AI provider you selected (for example Groq, NVIDIA, Cloudflare Workers AI or another provider you connect). Those providers process the request under their own terms and privacy policies. When you ask Novion to search the web, open a page, or use a connected app, the needed request goes to that service.",
        "Novion runs on Cloudflare's infrastructure, which stores and serves your data."
      ]],
      ["Your choices", [
        "<ul><li>See, edit or delete individual memories in Settings → Memory, or turn memory off.</li><li>Delete any chat from its menu.</li><li>Disconnect apps, remove AI keys and unlink your phone or Apple account at any time in Settings.</li><li>Ask us to delete your account and its data, and we will do so unless the law requires us to keep something.</li></ul>"
      ]],
      ["Retention and security", [
        "We keep your data while your account is open, and delete it when you delete it or close your account, apart from limited records we must keep (for example billing records). We use encryption for secrets, HTTPS for all traffic, and access controls, but no system is perfectly secure."
      ]],
      ["Children", ["Novion is not meant for anyone under 18, and we do not knowingly collect information from children."]],
      ["Changes and contact", [
        "If we change this policy we will update the date above, and tell you in the app if the change is significant. Questions or requests: contact us from inside the app or through currentflo.com."
      ]]
    ]));
}

function terms() {
  return shell("Novion terms of service", "The terms for using Novion.", doc("Terms of Service",
    "These terms are an agreement between you and CurrentFlo, the maker of Novion. By creating an account or using Novion you agree to them. If you don't agree, please don't use Novion.",
    [
      ["Your account", ["You must be 18 or older and give accurate sign-up details. Keep your password safe; you are responsible for what happens under your account. Guest sessions are stored only in your browser and can be lost."]],
      ["Plans and billing", [
        "Novion has a free plan and paid monthly plans described on the pricing page. Paid plans renew each month until you cancel, which you can do at any time in Settings → Account; you keep access until the end of the paid period. Prices can change with notice before your next renewal. Except where the law says otherwise, payments are not refundable.",
        "Novion uses AI providers you connect with your own keys. Any charges from those providers are between you and them."
      ]],
      ["What Novion does on your behalf", [
        "Novion can take actions you ask for or set up, such as sending messages, editing files, running automations, publishing content or, on plans that include it, making purchases and trades. Purchases and trades always ask for your approval first, and you can require approval for other actions in Settings. You are responsible for reviewing and approving those actions and for how you use the results."
      ]],
      ["AI output", [
        "AI can be wrong. Novion's answers, files and analysis may contain mistakes and are not professional advice. Do not rely on Novion for legal, financial, medical, tax or safety decisions without checking with a qualified person. Investment and trading features are tools you control, not recommendations, and trading involves risk of loss."
      ]],
      ["Acceptable use", [
        "Don't use Novion to break the law, harm or harass others, infringe others' rights, send spam, access systems or data you aren't allowed to, create malware, or try to overload or get around the service's limits and safeguards. We may suspend accounts that do."
      ]],
      ["Your content", [
        "You own what you put into Novion and what it makes for you, as far as the law allows. You give us permission to store and process it only to run the service for you. You are responsible for having the rights to the content and connections you use."
      ]],
      ["Connected services", ["Apps, AI providers and websites you connect are run by others under their own terms. We are not responsible for them, and they may change or stop working with Novion."]],
      ["Changes and ending", [
        "We may update Novion and these terms. If a change is significant we will tell you in the app before it takes effect. You can stop using Novion and close your account at any time. We may suspend or end access for violations of these terms."
      ]],
      ["Disclaimers and liability", [
        "Novion is provided \"as is\" without warranties of any kind. To the extent the law allows, CurrentFlo is not liable for indirect or consequential losses, lost profits or lost data, and our total liability for any claim is limited to the amount you paid us in the 3 months before the claim."
      ]],
      ["Governing law and contact", ["These terms are governed by the laws of the State of Oregon, USA. Questions: contact us from inside the app or through currentflo.com."]]
    ]));
}

export function legalPage(path) {
  const clean = path.replace(/\/+$/, "");
  if (clean === "/privacy" || clean === "/terms") return Response.redirect("https://novion.currentflo.com" + clean, 302);
  const map = { "/pricing": pricing };
  const f = map[path.replace(/\/+$/, "") || "/"];
  if (!f) return null;
  return new Response(f(), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600" } });
}

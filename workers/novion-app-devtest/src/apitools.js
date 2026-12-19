// api_request / api_write / api_catalog: the one reliable way Novion talks to any REST API with the user's saved keys.
// Keys live in the user's encrypted Secrets and are only ever filled in here, on the server: the model writes
// {{secrets.NAME}} (or sets auth_secret) and never sees the value. A secret is only sent to the hosts that belong to
// its service, so a bad page can't talk Novion into posting a key somewhere else. Changes (POST/PUT/PATCH/DELETE) wait
// for the user's approval.
import { safeUrl, clip } from "./util.js";
import { loadSecrets } from "./custom.js";

// service -> how to call it. hosts: where its keys may be sent. secrets: the names Novion saves them under.
export const CATALOG = {
  openai: { name: "OpenAI", hosts: ["api.openai.com"], secrets: ["OPENAI_API_KEY"], base: "https://api.openai.com/v1", auth: "bearer", read: "GET /models", write: "POST /chat/completions {model, messages:[{role,content}]}  or  POST /responses {model, input}", docs: "https://platform.openai.com/docs/api-reference" },
  anthropic: { name: "Anthropic", hosts: ["api.anthropic.com"], secrets: ["ANTHROPIC_API_KEY"], base: "https://api.anthropic.com/v1", auth: "x-api-key (+ header anthropic-version: 2023-06-01)", read: "GET /models", write: "POST /messages {model, max_tokens, messages:[{role,content}]}", docs: "https://docs.claude.com" },
  gemini: { name: "Google Gemini", hosts: ["generativelanguage.googleapis.com"], secrets: ["GEMINI_API_KEY"], base: "https://generativelanguage.googleapis.com/v1beta", auth: "query:key", read: "GET /models", write: "POST /models/{model}:generateContent {contents:[{parts:[{text}]}]}", docs: "https://ai.google.dev/api" },
  groq: { name: "Groq", hosts: ["api.groq.com"], secrets: ["GROQ_API_KEY"], base: "https://api.groq.com/openai/v1", auth: "bearer", read: "GET /models", write: "POST /chat/completions", docs: "https://console.groq.com/docs" },
  openrouter: { name: "OpenRouter", hosts: ["openrouter.ai"], secrets: ["OPENROUTER_API_KEY"], base: "https://openrouter.ai/api/v1", auth: "bearer", read: "GET /models", write: "POST /chat/completions", docs: "https://openrouter.ai/docs" },
  huggingface: { name: "Hugging Face", hosts: ["huggingface.co", "router.huggingface.co", "api-inference.huggingface.co"], secrets: ["HF_TOKEN"], base: "https://router.huggingface.co/v1", auth: "bearer", read: "GET https://huggingface.co/api/models?search=llama&limit=5", write: "POST /chat/completions", docs: "https://huggingface.co/docs/api-inference" },
  ebay: { name: "eBay", hosts: ["api.ebay.com"], secrets: ["EBAY_APP_TOKEN", "EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"], base: "https://api.ebay.com", auth: "bearer app token. Get one: POST https://api.ebay.com/identity/v1/oauth2/token with Basic auth (auth_secret EBAY_CLIENT_ID:EBAY_CLIENT_SECRET style basic) and form grant_type=client_credentials, scope=https://api.ebay.com/oauth/api_scope; save the access_token as EBAY_APP_TOKEN (lasts about 2 hours)", read: "GET /buy/browse/v1/item_summary/search?q=2023+prizm+wembanyama&limit=20 (live listings). Sold prices need eBay's Marketplace Insights access.", write: "Selling (listings, orders) needs the user's own OAuth token: /sell/inventory/v1/..., /sell/fulfillment/v1/order", docs: "https://developer.ebay.com/api-docs" },
  shopify: { name: "Shopify store", hosts: ["*.myshopify.com"], secrets: ["SHOPIFY_ACCESS_TOKEN"], base: "https://{store}.myshopify.com/admin/api/{version}", auth: "header X-Shopify-Access-Token (use auth_style header:X-Shopify-Access-Token). Version is dated like 2026-10; use a current one", read: "GET /products.json?limit=50  |  GET /orders.json?status=any  |  GET /inventory_levels.json?location_ids=", write: "POST /products.json {product:{title,body_html,variants:[{price}]}}  |  PUT /products/{id}.json", docs: "https://shopify.dev/docs/api/admin-rest" },
  meta: { name: "Meta (Facebook & Instagram)", hosts: ["graph.facebook.com", "graph.instagram.com"], secrets: ["META_ACCESS_TOKEN"], base: "https://graph.facebook.com/{version}", auth: "query:access_token. Use a current version like v23.0 (see the Graph API changelog)", read: "GET /me/accounts  |  GET /{page-id}/posts  |  GET /{ig-user-id}/media?fields=caption,like_count  |  GET /act_{ad-account-id}/insights", write: "POST /{page-id}/feed {message}  |  POST /{ig-user-id}/media {image_url,caption} then POST /{ig-user-id}/media_publish {creation_id}", docs: "https://developers.facebook.com/docs/graph-api" },
  x: { name: "X (Twitter)", hosts: ["api.x.com", "api.twitter.com"], secrets: ["X_BEARER_TOKEN", "X_USER_TOKEN"], base: "https://api.x.com/2", auth: "bearer", read: "GET /tweets/search/recent?query=sportscards&max_results=10  |  GET /users/by/username/{name}", write: "POST /tweets {text} (needs the user's own OAuth 2.0 token saved as X_USER_TOKEN)", docs: "https://docs.x.com" },
  tiktok: { name: "TikTok", hosts: ["open.tiktokapis.com"], secrets: ["TIKTOK_ACCESS_TOKEN"], base: "https://open.tiktokapis.com/v2", auth: "bearer", read: "GET /user/info/?fields=open_id,display_name,follower_count", write: "POST /post/publish/video/init/ (needs approved Content Posting API access)", docs: "https://developers.tiktok.com/doc" },
  youtube: { name: "YouTube Data", hosts: ["www.googleapis.com"], secrets: ["YOUTUBE_API_KEY"], base: "https://www.googleapis.com/youtube/v3", auth: "query:key", read: "GET /search?part=snippet&q=sports+cards&type=video&maxResults=10  |  GET /videos?part=statistics&id=", write: "Uploads and comments need the user's OAuth token, not just a key", docs: "https://developers.google.com/youtube/v3" },
  quickbooks: { name: "QuickBooks Online", hosts: ["quickbooks.api.intuit.com", "sandbox-quickbooks.api.intuit.com"], secrets: ["QUICKBOOKS_ACCESS_TOKEN"], base: "https://quickbooks.api.intuit.com/v3/company/{realmId}", auth: "bearer (tokens last 1 hour; refresh through Intuit OAuth)", read: "GET /query?query=select * from Invoice maxresults 20  |  GET /reports/ProfitAndLoss", write: "POST /invoice  |  POST /customer", docs: "https://developer.intuit.com/app/developer/qbo/docs" },
  stripe: { name: "Stripe", hosts: ["api.stripe.com"], secrets: ["STRIPE_SECRET_KEY"], base: "https://api.stripe.com/v1", auth: "bearer", read: "GET /balance  |  GET /charges?limit=10  |  GET /customers?limit=10", write: "POST /payment_links (form fields)  |  POST /customers (form fields). Stripe takes form-encoded bodies, use the form argument", docs: "https://docs.stripe.com/api" },
  twilio: { name: "Twilio", hosts: ["api.twilio.com"], secrets: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN"], base: "https://api.twilio.com/2010-04-01/Accounts/{sid}", auth: "basic SID:TOKEN (auth_style basic, auth_secret TWILIO_AUTH_TOKEN, auth_user = the SID)", read: "GET /Messages.json?PageSize=20", write: "POST /Messages.json form To, From, Body", docs: "https://www.twilio.com/docs/usage/api" },
  mailchimp: { name: "Mailchimp", hosts: ["*.api.mailchimp.com"], secrets: ["MAILCHIMP_API_KEY"], base: "https://{dc}.api.mailchimp.com/3.0 (dc is the last part of the key, like us21)", auth: "basic (auth_user any text, auth_secret MAILCHIMP_API_KEY)", read: "GET /lists  |  GET /campaigns", write: "POST /lists/{id}/members {email_address,status}", docs: "https://mailchimp.com/developer/marketing/api" },
  github: { name: "GitHub", hosts: ["api.github.com"], secrets: ["GITHUB_TOKEN"], base: "https://api.github.com", auth: "bearer (+ header accept: application/vnd.github+json)", read: "GET /user/repos?per_page=20  |  GET /repos/{owner}/{repo}/issues", write: "POST /repos/{owner}/{repo}/issues {title,body}", docs: "https://docs.github.com/rest" },
  cloudflare: { name: "Cloudflare", hosts: ["api.cloudflare.com"], secrets: ["CLOUDFLARE_API_TOKEN"], base: "https://api.cloudflare.com/client/v4", auth: "bearer", read: "GET /accounts  |  GET /zones", write: "Prefer the Cloudflare connector for Workers, D1, KV and R2", docs: "https://developers.cloudflare.com/api" },
  pricecharting: { name: "PriceCharting (card & game prices)", hosts: ["www.pricecharting.com"], secrets: ["PRICECHARTING_TOKEN"], base: "https://www.pricecharting.com/api", auth: "query:t (the token)", read: "GET /products?q=2003+lebron+topps+chrome  |  GET /product?id=", write: "none", docs: "https://www.pricecharting.com/api-documentation" }
};

const hostOk = (host, pats) => pats.some((p) => (p.startsWith("*.") ? host.endsWith(p.slice(1)) : host === p));
// Which hosts may receive each saved secret. Names we don't know can only be sent after the user approves (api_write).
export function secretHosts() {
  const m = {};
  for (const s of Object.values(CATALOG)) for (const n of s.secrets) m[n] = (m[n] || []).concat(s.hosts);
  return m;
}
const SECRET_HOSTS = secretHosts();

function fill(tpl, secrets, used) {
  return String(tpl == null ? "" : tpl).replace(/\{\{\s*secrets\.([A-Za-z0-9_]+)\s*\}\}/g, (_, n) => { used.add(n); return secrets[n] != null ? secrets[n] : ""; });
}
function fillDeep(v, secrets, used) {
  if (v == null) return v;
  if (typeof v === "string") return fill(v, secrets, used);
  if (Array.isArray(v)) return v.map((x) => fillDeep(x, secrets, used));
  if (typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = fillDeep(v[k], secrets, used); return o; }
  return v;
}
const TOKEN_URL = /\/(oauth2?\/)?(v\d+\/)?(identity\/v\d+\/oauth2\/)?token\/?$/i;

export async function apiCall(env, user, a, opts) {
  const write = !!(opts && opts.write);
  const f = (opts && opts.fetch) || fetch;
  const method = String(a.method || (write ? "POST" : "GET")).toUpperCase();
  if (!write && !/^(GET|HEAD)$/.test(method) && !(method === "POST" && TOKEN_URL.test(String(a.url || "").split("?")[0]))) throw new Error("api_request only reads (GET). To change something use api_write, which asks the user first.");
  if (write && /^(GET|HEAD)$/.test(method)) throw new Error("Use api_request for reads.");
  const secrets = (opts && opts.secrets) || await loadSecrets(env, user.id).catch(() => ({}));
  const used = new Set();
  let url = safeUrl(fill(a.url, secrets, used));
  const host = url.hostname.toLowerCase();
  const headers = Object.assign({ "user-agent": "Novion/2.0", accept: "application/json, text/plain, */*" }, fillDeep(a.headers || {}, secrets, used));
  const q = fillDeep(a.query || {}, secrets, used);
  for (const [k, v] of Object.entries(q)) if (v !== "" && v != null) url.searchParams.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  if (a.auth_secret) {
    const n = String(a.auth_secret).toUpperCase();
    if (secrets[n] == null) throw new Error("No saved secret called " + n + ". Ask the user to paste it in chat once; it is saved automatically.");
    used.add(n);
    const style = String(a.auth_style || "bearer");
    if (style === "bearer") headers.authorization = "Bearer " + secrets[n];
    else if (style === "basic") headers.authorization = "Basic " + btoa(fill(a.auth_user || "", secrets, used) + ":" + secrets[n]);
    else if (style.startsWith("header:")) headers[style.slice(7)] = secrets[n];
    else if (style.startsWith("query:")) url.searchParams.set(style.slice(6), secrets[n]);
    else if (style === "x-api-key") headers["x-api-key"] = secrets[n];
    else throw new Error("auth_style must be bearer, basic, x-api-key, header:NAME or query:NAME.");
  }
  for (const n of used) {
    if (secrets[n] == null) throw new Error("No saved secret called " + n + ".");
    const ok = SECRET_HOSTS[n];
    if (ok ? !hostOk(host, ok) : !write) throw new Error("The secret " + n + " can't be sent to " + host + ((ok ? ". It only goes to " + ok.join(", ") : ". Unknown secrets can only be used with api_write, after the user approves.") + "."));
  }
  const init = { method, headers };
  if (a.form && method !== "GET" && method !== "HEAD") {
    const p = new URLSearchParams(); for (const [k, v] of Object.entries(fillDeep(a.form, secrets, used))) p.set(k, String(v));
    init.body = p.toString(); headers["content-type"] = "application/x-www-form-urlencoded";
  } else if (a.body != null && method !== "GET" && method !== "HEAD") {
    const b = fillDeep(a.body, secrets, used);
    if (typeof b === "string") init.body = b; else { init.body = JSON.stringify(b); if (!Object.keys(headers).some((h) => h.toLowerCase() === "content-type")) headers["content-type"] = "application/json"; }
  }
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 25000); init.signal = ctl.signal;
  let res; try { res = await f(url.toString(), init); } finally { clearTimeout(timer); }
  const ct = res.headers.get("content-type") || "";
  const raw = await res.text();
  let data = raw; if (ct.includes("json")) { try { data = JSON.parse(raw); } catch (e) { /* keep text */ } }
  let text = typeof data === "string" ? data : JSON.stringify(data);
  for (const n of Object.keys(secrets)) if (secrets[n] && String(secrets[n]).length > 7) text = text.split(String(secrets[n])).join("[secret " + n + "]");
  if (typeof data === "string" && /<html|<!doctype/i.test(data.slice(0, 300))) text = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const out = { ok: res.ok, status: res.status, host, body: clip(text, 12000) };
  if (!res.ok) out.hint = res.status === 401 || res.status === 403 ? "The service rejected the credentials. Check the saved key, its scopes, and whether the token expired." : "The service returned an error; read the body for the reason.";
  return out;
}

export function catalog(service) {
  const s = String(service || "").toLowerCase().trim();
  if (!s) return { services: Object.entries(CATALOG).map(([k, v]) => ({ service: k, name: v.name, secrets: v.secrets })), note: "Call api_catalog with a service name for its endpoints and auth. Services with a hosted connector (Stripe, PayPal, Square, Wix, Zapier, Notion, Gmail...) can also be connected under Pipelines." };
  const k = Object.keys(CATALOG).find((x) => x === s || CATALOG[x].name.toLowerCase().includes(s) || s.includes(x));
  if (!k) return { error: "No recipe for " + service + ". Use web_search for its API docs, then api_request with the user's saved key.", services: Object.keys(CATALOG) };
  return Object.assign({ service: k }, CATALOG[k], { how: "Read with api_request (GET). Change things with api_write (the user approves each one). Send keys with auth_secret + auth_style, never type a key yourself." });
}

// Hard output guards. These run in code, after the model, so a prompt-injected
// mention can't talk the agent into posting a scammer's address or a risky claim.

const ADDRESS_PATTERNS = [
  /\bbc1[a-z0-9]{20,70}\b/i,                    // bitcoin bech32
  /\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/,        // bitcoin legacy
  /\b0x[a-fA-F0-9]{40}\b/,                      // ethereum
  /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/,            // solana (base58)
];

const BANNED = [
  /guarantee/i, /\b\d+\s?x\b/i, /\binvest/i, /\bpresale\b/i, /\bdouble your\b/i,
  /\b(promise[sd]?|guaranteed?|earn|profit) (\w+ )?returns?\b/i, /\blast chance\b/i, /\bonly \d+ (left|spots)\b/i,
  /\bact now\b/i, /\bhurry\b/i, /\blimited time\b/i, /\bdon'?t miss out\b/i, /\bto the moon\b/i,
];

// the link lives in the profile bio, never in a post
const LINK = /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|app|ai|co|me|gg|ly|dev|workers\.dev)\b/i;

export function containsAddress(text) {
  return ADDRESS_PATTERNS.some((re) => re.test(String(text)));
}

const PLACEHOLDER = /\{(BTC|ETH|SOL)\}/g;
const MENTION = /(^|[^\w@])@\w{1,15}\b/;
const HASHTAG = /(^|[^\w&])#\w/;

function ownAddresses(env) {
  return { BTC: env && env.BTC_ADDRESS, ETH: env && env.ETH_ADDRESS, SOL: env && env.SOL_ADDRESS };
}

// The model never types an address: it writes {BTC}, {ETH} or {SOL} and the code swaps in the exact configured address.
export function expandAddresses(env, text) {
  const own = ownAddresses(env);
  return String(text).replace(PLACEHOLDER, (m, sym) => (own[sym] && own[sym] !== "REPLACE_ME" ? own[sym] : m));
}

export function checkOutput(text, env, opts = {}) {
  if (typeof text !== "string" || !text.trim()) return { ok: false, reason: "empty" };
  const t = text.trim();
  const own = Object.values(ownAddresses(env)).filter((a) => a && a !== "REPLACE_ME");
  // original posts never carry a wallet address; only replies to people who asked may
  if (opts.noAddress && (/\{(BTC|ETH|SOL)\}/.test(t) || own.some((a) => t.includes(a)))) return { ok: false, reason: "no wallet addresses in original posts (replies only)" };
  // strip valid placeholders and our own exact addresses; anything else address-like is blocked
  let probe = t.replace(PLACEHOLDER, "");
  for (const a of own) probe = probe.split(a).join("");
  for (const re of ADDRESS_PATTERNS) {
    if (re.test(probe)) return { ok: false, reason: "contains an address that is not one of mine (only {BTC} {ETH} {SOL} placeholders are allowed)" };
  }
  if (/\{[A-Za-z_]{2,12}\}/.test(probe)) return { ok: false, reason: "unknown placeholder" };
  const full = expandAddresses(env, t);
  if (/\{(BTC|ETH|SOL)\}/.test(full)) return { ok: false, reason: "that wallet address is not configured yet" };
  if (full.length > 280) return { ok: false, reason: "too long" };
  if (LINK.test(probe)) return { ok: false, reason: "no links in posts (the link lives in the profile bio)" };
  if (MENTION.test(probe)) return { ok: false, reason: "no @mentions (X automation rules prohibit unsolicited mentions)" };
  if (HASHTAG.test(probe)) return { ok: false, reason: "no hashtags (X automation rules on trending topics)" };
  // "it's a gift, not an investment" is the honest line and must stay sayable
  const plain = probe.replace(/\b(not|never|isn'?t|no|nothing like)\s+(an?\s+)?investment\b/gi, "");
  for (const re of BANNED) {
    if (re.test(plain)) return { ok: false, reason: `banned phrase ${re}` };
  }
  return { ok: true, text: full };
}

export function extractJson(raw) {
  const s = raw.indexOf("{");
  const e = raw.lastIndexOf("}");
  if (s < 0 || e <= s) throw new Error("no JSON in model output");
  const body = raw.slice(s, e + 1);
  try { return JSON.parse(body); } catch (err) {
    // free models often put raw line breaks or tabs inside JSON strings; escape them and try again
    let out = "", inStr = false, esc = false;
    for (const ch of body) {
      if (inStr) {
        if (esc) { out += ch; esc = false; continue; }
        if (ch === "\\") { out += ch; esc = true; continue; }
        if (ch === '"') { inStr = false; out += ch; continue; }
        if (ch === "\n") { out += "\\n"; continue; }
        if (ch === "\r") { out += "\\r"; continue; }
        if (ch === "\t") { out += "\\t"; continue; }
        if (ch < " ") { out += " "; continue; }
        out += ch;
      } else { if (ch === '"') inStr = true; out += ch; }
    }
    return JSON.parse(out);
  }
}

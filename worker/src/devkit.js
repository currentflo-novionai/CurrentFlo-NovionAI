// Novion DevKit: coding tools that plug into the toolbox (call toolbox {tool, args}).
// All free, no API keys. Pure-compute tools run locally; the rest use public APIs.
// House rule: no template literals.
import { clip } from "./util.js";

const UA = { "user-agent": "Novion/2.0 (+https://novion.currentflo.com)", accept: "application/json, text/plain, */*" };
async function jget(url, headers) {
  const r = await fetch(url, { headers: Object.assign({}, UA, headers || {}), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return r.json();
}
async function tget(url) {
  const r = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status + " from " + new URL(url).hostname);
  return r.text();
}
const GH = { accept: "application/vnd.github+json" };
const enc = encodeURIComponent;
const num = (x, d) => { const n = Number(x); return Number.isFinite(n) ? n : d; };
const str = (x) => (x == null ? "" : typeof x === "string" ? x : JSON.stringify(x));
const repoOf = (a) => String(a.repo || "").replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/$/, "");
const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const b64url = (s) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const te = new TextEncoder();

// ---------------------------------------------------------------- JSON tools
function jsonFormat(a) {
  const v = JSON.parse(str(a.json || a.text || a.input));
  const sortKeys = (x) => Array.isArray(x) ? x.map(sortKeys) : x && typeof x === "object" ? Object.keys(x).sort().reduce((o, k) => { o[k] = sortKeys(x[k]); return o; }, {}) : x;
  const mode = String(a.mode || "pretty");
  const out = mode === "minify" ? JSON.stringify(v) : JSON.stringify(mode === "sort" ? sortKeys(v) : v, null, num(a.indent, 2));
  return { valid: true, bytes: out.length, json: clip(out, 12000) };
}
function jsonRepair(a) {
  const s = str(a.text || a.json || a.input).replace(/^\s*```[a-z]*\s*/i, "").replace(/```\s*$/, "");
  let o = "", i = 0; const stack = [];
  const ws = (j) => { while (j < s.length && /\s/.test(s[j])) j++; return j; };
  while (i < s.length) {
    const c = s[i];
    if (c === "/" && s[i + 1] === "/") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (c === "/" && s[i + 1] === "*") { const e = s.indexOf("*/", i + 2); i = e < 0 ? s.length : e + 2; continue; }
    if (c === "\"" || c === "'" || c === "`") {
      let j = i + 1, t = "";
      while (j < s.length && s[j] !== c) { if (s[j] === "\\") { t += s[j] + (s[j + 1] || ""); j += 2; } else { t += s[j] === "\"" ? "\\\"" : s[j] === "\n" ? "\\n" : s[j]; j++; } }
      o += "\"" + t.replace(/\\'/g, "'") + "\""; i = j + 1; continue;
    }
    if (c === "{" || c === "[") { stack.push(c === "{" ? "}" : "]"); o += c; i++; continue; }
    if (c === "}" || c === "]") { if (stack.length) { o = o.replace(/,\s*$/, ""); stack.pop(); } o += c; i++; continue; }
    if (c === ",") { const j = ws(i + 1); if (s[j] === "}" || s[j] === "]" || j >= s.length) { i++; continue; } o += c; i++; continue; }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i; while (j < s.length && /[\w$.-]/.test(s[j])) j++;
      const id = s.slice(i, j), k = ws(j);
      if (s[k] === ":") o += "\"" + id + "\"";
      else if (id === "true" || id === "True") o += "true";
      else if (id === "false" || id === "False") o += "false";
      else if (id === "null" || id === "None" || id === "undefined" || id === "NaN") o += "null";
      else o += "\"" + id + "\"";
      i = j; continue;
    }
    o += c; i++;
  }
  while (stack.length) o = o.replace(/,\s*$/, "") + stack.pop();
  const v = JSON.parse(o);
  return { repaired: true, json: clip(JSON.stringify(v, null, 2), 12000) };
}

// ---- JSON sample -> types (TypeScript, Python, Go, Rust, Java, Kotlin, Swift, C#, Zod, JSON Schema)
function shapeOf(v) {
  if (v === null) return { t: "null" };
  if (Array.isArray(v)) { let m = null; for (const x of v) m = m ? mergeShape(m, shapeOf(x)) : shapeOf(x); return { t: "arr", of: m || { t: "any" } }; }
  if (typeof v === "object") { const f = {}, c = {}; for (const k of Object.keys(v)) { f[k] = shapeOf(v[k]); c[k] = 1; } return { t: "obj", f, c, n: 1 }; }
  if (typeof v === "string") return { t: "str" };
  if (typeof v === "boolean") return { t: "bool" };
  return { t: Number.isInteger(v) ? "int" : "num" };
}
function mergeShape(a, b) {
  if (a.t === "null" && b.t !== "null") return Object.assign({}, b, { nullable: true });
  if (b.t === "null") return Object.assign({}, a, { nullable: true });
  if (a.t === b.t) {
    const nl = a.nullable || b.nullable;
    if (a.t === "arr") return { t: "arr", of: mergeShape(a.of, b.of), nullable: nl };
    if (a.t === "obj") {
      const f = {}, c = {};
      for (const k of new Set(Object.keys(a.f).concat(Object.keys(b.f)))) { f[k] = a.f[k] && b.f[k] ? mergeShape(a.f[k], b.f[k]) : (a.f[k] || b.f[k]); c[k] = (a.c[k] || 0) + (b.c[k] || 0); }
      return { t: "obj", f, c, n: a.n + b.n, nullable: nl };
    }
    return Object.assign({}, a, { nullable: nl });
  }
  if ((a.t === "int" && b.t === "num") || (a.t === "num" && b.t === "int")) return { t: "num", nullable: a.nullable || b.nullable };
  return { t: "any" };
}
const pascal = (s) => String(s).replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("") || "Item";
const camel = (s) => { const p = pascal(s); return p[0].toLowerCase() + p.slice(1); };
const snake = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase() || "field";
function jsonToTypes(a) {
  const sample = JSON.parse(str(a.json || a.text || a.input));
  const LM = { ts: "typescript", typescript: "typescript", py: "python", python: "python", go: "go", golang: "go", rs: "rust", rust: "rust", java: "java", kotlin: "kotlin", kt: "kotlin", swift: "swift", "c#": "csharp", cs: "csharp", csharp: "csharp", zod: "zod", jsonschema: "jsonschema", "json-schema": "jsonschema", json_schema: "jsonschema", schema: "jsonschema" };
  const lang = LM[String(a.lang || a.language || "typescript").toLowerCase()] || String(a.lang || a.language).toLowerCase();
  const root = pascal(a.name || "Root");
  const defs = [], used = new Set();
  const uniq = (n) => { let x = n, i = 2; while (used.has(x)) x = n + i++; used.add(x); return x; };
  function node(sh, hint) {
    if (sh.t === "obj") {
      const name = uniq(pascal(hint));
      const d = { name, fields: [] }; defs.push(d);
      for (const k of Object.keys(sh.f)) d.fields.push({ key: k, node: node(sh.f[k], sh.f[k].t === "arr" && /s$/.test(k) && k.length > 3 ? k.slice(0, -1) : k), opt: sh.c[k] < sh.n });
      return { t: "ref", name, nullable: sh.nullable };
    }
    if (sh.t === "arr") return { t: "arr", of: node(sh.of, hint), nullable: sh.nullable };
    return { t: sh.t, nullable: sh.nullable };
  }
  const shape = shapeOf(sample);
  const top = node(shape.t === "arr" ? shape.of : shape, shape.t === "arr" ? root + "Item" : root);
  const isArr = shape.t === "arr";
  const T = {
    typescript: { str: "string", int: "number", num: "number", bool: "boolean", null: "null", any: "unknown", arr: (x) => x + "[]", nul: (x) => x + " | null" },
    python: { str: "str", int: "int", num: "float", bool: "bool", null: "None", any: "Any", arr: (x) => "list[" + x + "]", nul: (x) => "Optional[" + x + "]" },
    go: { str: "string", int: "int64", num: "float64", bool: "bool", null: "any", any: "any", arr: (x) => "[]" + x, nul: (x) => "*" + x },
    rust: { str: "String", int: "i64", num: "f64", bool: "bool", null: "()", any: "serde_json::Value", arr: (x) => "Vec<" + x + ">", nul: (x) => "Option<" + x + ">" },
    java: { str: "String", int: "long", num: "double", bool: "boolean", null: "Object", any: "Object", arr: (x) => "List<" + x + ">", nul: (x) => x },
    kotlin: { str: "String", int: "Long", num: "Double", bool: "Boolean", null: "Any?", any: "Any", arr: (x) => "List<" + x + ">", nul: (x) => x + "?" },
    swift: { str: "String", int: "Int", num: "Double", bool: "Bool", null: "String", any: "String", arr: (x) => "[" + x + "]", nul: (x) => x + "?" },
    csharp: { str: "string", int: "long", num: "double", bool: "bool", null: "object", any: "object", arr: (x) => "List<" + x + ">", nul: (x) => x + "?" },
    zod: { str: "z.string()", int: "z.number().int()", num: "z.number()", bool: "z.boolean()", null: "z.null()", any: "z.unknown()", arr: (x) => "z.array(" + x + ")", nul: (x) => x + ".nullable()" },
  };
  const M = T[lang];
  const prim = (n, prefix) => {
    let s = n.t === "ref" ? (prefix || "") + n.name : n.t === "arr" ? M.arr(prim(n.of, prefix)) : M[n.t];
    if (n.nullable && n.t !== "null") s = M.nul(s);
    return s;
  };
  let out = "";
  if (lang === "jsonschema") {
    const js = (n) => { let s = n.t === "ref" ? { $ref: "#/$defs/" + n.name } : n.t === "arr" ? { type: "array", items: js(n.of) } : n.t === "str" ? { type: "string" } : n.t === "int" ? { type: "integer" } : n.t === "num" ? { type: "number" } : n.t === "bool" ? { type: "boolean" } : n.t === "null" ? { type: "null" } : {}; if (n.nullable) s = { anyOf: [s, { type: "null" }] }; return s; };
    const $defs = {}; for (const d of defs) { const properties = {}, required = []; for (const f of d.fields) { properties[f.key] = js(f.node); if (!f.opt) required.push(f.key); } $defs[d.name] = { type: "object", properties, required }; }
    const schema = { $schema: "https://json-schema.org/draft/2020-12/schema", $defs }; Object.assign(schema, isArr ? { type: "array", items: js(top) } : js(top));
    return { language: "jsonschema", code: clip(JSON.stringify(schema, null, 2), 12000) };
  }
  if (!M) throw new Error("lang must be typescript, python, go, rust, java, kotlin, swift, csharp, zod or jsonschema");
  if (lang === "python") out += "from __future__ import annotations\nfrom dataclasses import dataclass\nfrom typing import Any, Optional\n\n";
  if (lang === "rust") out += "use serde::{Deserialize, Serialize};\n\n";
  if (lang === "swift") out += "import Foundation\n\n";
  if (lang === "csharp") out += "using System.Collections.Generic;\nusing System.Text.Json.Serialization;\n\n";
  if (lang === "java") out += "import java.util.List;\n\n";
  if (lang === "kotlin") out += "import kotlinx.serialization.*\n\n";
  const order = defs.slice().reverse();
  for (const d of order) {
    if (lang === "typescript") out += "export interface " + d.name + " {\n" + d.fields.map((f) => "  " + (/^[A-Za-z_$][\w$]*$/.test(f.key) ? f.key : JSON.stringify(f.key)) + (f.opt ? "?" : "") + ": " + prim(f.node) + ";").join("\n") + "\n}\n\n";
    else if (lang === "python") out += "@dataclass\nclass " + d.name + ":\n" + (d.fields.length ? d.fields.map((f) => "    " + snake(f.key) + ": " + (f.opt ? "Optional[" + prim(f.node, "") + "] = None" : prim(f.node, ""))).join("\n") : "    pass") + "\n\n";
    else if (lang === "go") out += "type " + d.name + " struct {\n" + d.fields.map((f) => "\t" + pascal(f.key) + " " + prim(f.node) + " `json:\"" + f.key + (f.opt ? ",omitempty" : "") + "\"`").join("\n") + "\n}\n\n";
    else if (lang === "rust") out += "#[derive(Debug, Serialize, Deserialize)]\npub struct " + d.name + " {\n" + d.fields.map((f) => (snake(f.key) !== f.key ? "    #[serde(rename = \"" + f.key + "\")]\n" : "") + "    pub " + snake(f.key) + ": " + (f.opt && !/^Option/.test(prim(f.node)) ? "Option<" + prim(f.node) + ">" : prim(f.node)) + ",").join("\n") + "\n}\n\n";
    else if (lang === "java") out += "public record " + d.name + "(\n" + d.fields.map((f) => "    " + prim(f.node) + " " + camel(f.key)).join(",\n") + "\n) {}\n\n";
    else if (lang === "kotlin") out += "@Serializable\ndata class " + d.name + "(\n" + d.fields.map((f) => (camel(f.key) !== f.key ? "    @SerialName(\"" + f.key + "\") " : "    ") + "val " + camel(f.key) + ": " + (f.opt && !/\?$/.test(prim(f.node)) ? prim(f.node) + "?" : prim(f.node)) + (f.opt ? " = null" : "")).join(",\n") + "\n)\n\n";
    else if (lang === "swift") out += "struct " + d.name + ": Codable {\n" + d.fields.map((f) => "    var " + camel(f.key) + ": " + (f.opt && !/\?$/.test(prim(f.node)) ? prim(f.node) + "?" : prim(f.node))).join("\n") + "\n" + (d.fields.some((f) => camel(f.key) !== f.key) ? "    enum CodingKeys: String, CodingKey {\n" + d.fields.map((f) => "        case " + camel(f.key) + (camel(f.key) !== f.key ? " = \"" + f.key + "\"" : "")).join("\n") + "\n    }\n" : "") + "}\n\n";
    else if (lang === "csharp") out += "public class " + d.name + "\n{\n" + d.fields.map((f) => "    [JsonPropertyName(\"" + f.key + "\")]\n    public " + prim(f.node) + " " + pascal(f.key) + " { get; set; }").join("\n\n") + "\n}\n\n";
    else if (lang === "zod") out += "export const " + d.name + "Schema = z.object({\n" + d.fields.map((f) => "  " + (/^[A-Za-z_$][\w$]*$/.test(f.key) ? f.key : JSON.stringify(f.key)) + ": " + prim(f.node).replace(/\b([A-Z]\w*)\b(?!\()/g, (m) => (defs.some((x) => x.name === m) ? m + "Schema" : m)) + (f.opt ? ".optional()" : "") + ",").join("\n") + "\n});\n\n";
  }
  if (lang === "zod") out = "import { z } from \"zod\";\n\n" + out;
  if (isArr) out += lang === "typescript" ? "export type " + root + " = " + prim(top) + "[];\n" : "// The JSON is an array of " + prim(top) + "\n";
  return { language: lang, root: isArr ? "array of " + top.name : top.name, code: clip(out.trim(), 12000) };
}

// ---------------------------------------------------------------- encoding, crypto, ids
function encodeDecode(a) {
  const text = str(a.text || a.input), mode = String(a.mode || "url").toLowerCase(), dec = a.decode === true || a.decode === "true" || a.direction === "decode";
  let out;
  if (mode === "url") out = dec ? decodeURI(text) : encodeURI(text);
  else if (mode === "urlcomponent" || mode === "component") out = dec ? decodeURIComponent(text) : encodeURIComponent(text);
  else if (mode === "html") out = dec ? text.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => { const t = e.toLowerCase(); return t === "amp" ? "&" : t === "lt" ? "<" : t === "gt" ? ">" : t === "quot" ? "\"" : t === "apos" ? "'" : t === "nbsp" ? " " : String.fromCodePoint(t[1] === "x" ? parseInt(t.slice(2), 16) : parseInt(t.slice(1), 10)); }) : text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);
  else if (mode === "base64url") out = dec ? new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4)), (c) => c.charCodeAt(0))) : b64url(b64(te.encode(text)));
  else if (mode === "hex") out = dec ? new TextDecoder().decode(Uint8Array.from(text.replace(/\s+/g, "").match(/.{1,2}/g) || [], (h) => parseInt(h, 16))) : hex(te.encode(text));
  else if (mode === "unicode") out = dec ? text.replace(/\\u\{?([0-9a-f]{1,6})\}?/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))) : Array.from(text).map((c) => (c.codePointAt(0) > 127 ? "\\u{" + c.codePointAt(0).toString(16) + "}" : c)).join("");
  else if (mode === "rot13") out = text.replace(/[a-z]/gi, (c) => String.fromCharCode((c <= "Z" ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26));
  else if (mode === "binary") out = dec ? new TextDecoder().decode(Uint8Array.from(text.trim().split(/\s+/), (b) => parseInt(b, 2))) : Array.from(te.encode(text)).map((b) => b.toString(2).padStart(8, "0")).join(" ");
  else throw new Error("mode must be url, urlcomponent, html, base64url, hex, unicode, rot13 or binary");
  return { mode, decoded: dec, result: clip(out, 8000) };
}
async function hmacSign(a) {
  const algo = { sha1: "SHA-1", sha256: "SHA-256", sha384: "SHA-384", sha512: "SHA-512" }[String(a.algo || "sha256").toLowerCase().replace("-", "")];
  if (!algo) throw new Error("algo must be sha1, sha256, sha384 or sha512");
  const key = await crypto.subtle.importKey("raw", te.encode(str(a.key || a.secret)), { name: "HMAC", hash: algo }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, te.encode(str(a.message || a.text)));
  return { algo, hex: hex(sig), base64: b64(sig) };
}
async function jwtSign(a) {
  const payload = typeof a.payload === "string" ? JSON.parse(a.payload) : (a.payload || {});
  if (a.expires_in) payload.exp = Math.floor(Date.now() / 1000) + num(a.expires_in, 3600);
  if (!payload.iat) payload.iat = Math.floor(Date.now() / 1000);
  const h = b64url(btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }))), p = b64url(btoa(unescape(enc(JSON.stringify(payload)))));
  const key = await crypto.subtle.importKey("raw", te.encode(str(a.secret || a.key)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64url(b64(await crypto.subtle.sign("HMAC", key, te.encode(h + "." + p))));
  return { alg: "HS256", note: "For testing only. Never paste a production secret into a tool call.", token: h + "." + p + "." + sig };
}
function idGen(a) {
  const kind = String(a.kind || "uuid").toLowerCase(), n = Math.min(20, Math.max(1, num(a.count, 1))), out = [];
  const rnd = (len) => crypto.getRandomValues(new Uint8Array(len));
  const CROCK = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  for (let i = 0; i < n; i++) {
    if (kind === "uuid" || kind === "uuid4") out.push(crypto.randomUUID());
    else if (kind === "uuid7") { const b = rnd(16), t = BigInt(Date.now()); for (let j = 0; j < 6; j++) b[j] = Number((t >> BigInt(8 * (5 - j))) & 255n); b[6] = (b[6] & 15) | 112; b[8] = (b[8] & 63) | 128; const h = hex(b); out.push(h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20)); }
    else if (kind === "ulid") { let t = Date.now(), ts = ""; for (let j = 0; j < 10; j++) { ts = CROCK[t % 32] + ts; t = Math.floor(t / 32); } out.push(ts + Array.from(rnd(16), (x) => CROCK[x % 32]).join("")); }
    else if (kind === "nanoid") out.push(Array.from(rnd(21), (x) => ALPHA[x & 63]).join(""));
    else if (kind === "objectid") out.push(Math.floor(Date.now() / 1000).toString(16).padStart(8, "0") + hex(rnd(8)));
    else if (kind === "hex") out.push(hex(rnd(num(a.bytes, 16))));
    else if (kind === "token") out.push(b64url(b64(rnd(num(a.bytes, 32)))));
    else throw new Error("kind must be uuid, uuid7, ulid, nanoid, objectid, hex or token");
  }
  return { kind, ids: out };
}

// ---------------------------------------------------------------- schedules, versions, networking
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }, DOWS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
function cronField(src, lo, hi, names) {
  const set = new Set();
  for (let part of String(src).toLowerCase().split(",")) {
    let step = 1; const sp = part.split("/"); if (sp[1]) { step = num(sp[1], 1); part = sp[0]; }
    const val = (x) => (names && names[x] != null ? names[x] : Number(x));
    let from = lo, to = hi;
    if (part !== "*" && part !== "?") { const r = part.split("-"); from = val(r[0]); to = r[1] != null ? val(r[1]) : (sp[1] ? hi : from); }
    if (!Number.isFinite(from) || !Number.isFinite(to)) throw new Error("Can't read cron field '" + src + "'");
    for (let x = from; x <= to; x += step) set.add(x === 7 && hi === 6 ? 0 : x);
  }
  return set;
}
function cronNext(a) {
  const f = String(a.expr || a.cron || a.expression || "").trim().replace(/^@hourly$/, "0 * * * *").replace(/^@daily$/, "0 0 * * *").replace(/^@weekly$/, "0 0 * * 0").replace(/^@monthly$/, "0 0 1 * *").split(/\s+/);
  if (f.length !== 5) throw new Error("Use 5 fields: minute hour day-of-month month day-of-week");
  const mi = cronField(f[0], 0, 59), ho = cronField(f[1], 0, 23), dm = cronField(f[2], 1, 31), mo = cronField(f[3], 1, 12, MONTHS), dw = cronField(f[4], 0, 6, DOWS);
  const domAny = f[2] === "*" || f[2] === "?", dowAny = f[4] === "*" || f[4] === "?";
  const want = Math.min(10, Math.max(1, num(a.count, 5))), tz = a.tz || a.timezone, res = [];
  const d = new Date(); d.setUTCSeconds(0, 0); d.setUTCMinutes(d.getUTCMinutes() + 1);
  for (let guard = 0; res.length < want && guard < 800000; guard++) {
    if (!mo.has(d.getUTCMonth() + 1)) { d.setUTCMonth(d.getUTCMonth() + 1, 1); d.setUTCHours(0, 0, 0, 0); continue; }
    const dayOk = domAny && dowAny ? true : domAny ? dw.has(d.getUTCDay()) : dowAny ? dm.has(d.getUTCDate()) : (dm.has(d.getUTCDate()) || dw.has(d.getUTCDay()));
    if (!dayOk) { d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(0, 0, 0, 0); continue; }
    if (!ho.has(d.getUTCHours())) { d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0); continue; }
    if (!mi.has(d.getUTCMinutes())) { d.setUTCMinutes(d.getUTCMinutes() + 1); continue; }
    res.push({ utc: d.toISOString(), local: tz ? d.toLocaleString("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" }) : undefined });
    d.setUTCMinutes(d.getUTCMinutes() + 1);
  }
  return { expression: f.join(" "), note: "Cron times are evaluated in UTC (Cloudflare cron triggers run in UTC).", next_runs: res };
}
function chmodCalc(a) {
  const v = String(a.mode || a.perm || a.value || "").trim();
  const sym = (n) => (n & 4 ? "r" : "-") + (n & 2 ? "w" : "-") + (n & 1 ? "x" : "-");
  const word = (n) => [n & 4 ? "read" : "", n & 2 ? "write" : "", n & 1 ? "execute" : ""].filter(Boolean).join("+") || "no access";
  let oct;
  if (/^[0-7]{3,4}$/.test(v)) oct = v.slice(-3);
  else if (/^[-rwxsStT]{9,10}$/.test(v)) { const s = v.slice(-9); oct = [0, 3, 6].map((i) => (s[i] === "r" ? 4 : 0) + (s[i + 1] === "w" ? 2 : 0) + (/[xst]/.test(s[i + 2]) ? 1 : 0)).join(""); }
  else throw new Error("Give 755, 0644 or rwxr-xr-x");
  const d = oct.split("").map(Number);
  return { octal: oct, symbolic: d.map(sym).join(""), owner: word(d[0]), group: word(d[1]), others: word(d[2]), command: "chmod " + oct + " <file>", common: { "644": "files: owner writes, everyone reads", "755": "scripts and directories", "600": "private files (ssh keys)", "700": "private directories" }[oct] || undefined };
}
function cidrCalc(a) {
  const m = String(a.cidr || a.network || "").trim().match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(\d+)$/);
  if (!m) throw new Error("Give an IPv4 CIDR like 10.0.0.0/24");
  const o = m.slice(1, 5).map(Number), p = Number(m[5]);
  if (o.some((x) => x > 255) || p > 32) throw new Error("Not a valid IPv4 CIDR");
  const ip = ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0, mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0, net = (ip & mask) >>> 0, bc = (net | ~mask) >>> 0;
  const s = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  return { cidr: s(net) + "/" + p, netmask: s(mask), wildcard: s(~mask >>> 0), network: s(net), broadcast: p >= 31 ? undefined : s(bc), first_host: p >= 31 ? s(net) : s(net + 1), last_host: p >= 31 ? s(bc) : s(bc - 1), total_addresses: Math.pow(2, 32 - p), usable_hosts: p >= 31 ? Math.pow(2, 32 - p) : Math.pow(2, 32 - p) - 2 };
}
function parseVer(v) { const m = String(v).trim().replace(/^[v=]+/, "").match(/^(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(?:-([\w.-]+))?/); if (!m) return null; return { p: [Number(m[1]), m[2] == null || /[x*]/.test(m[2]) ? null : Number(m[2]), m[3] == null || /[x*]/.test(m[3]) ? null : Number(m[3])], pre: m[4] || "" }; }
function cmpVer(a, b) { for (let i = 0; i < 3; i++) { const d = (a.p[i] || 0) - (b.p[i] || 0); if (d) return d < 0 ? -1 : 1; } if (a.pre === b.pre) return 0; if (!a.pre) return 1; if (!b.pre) return -1; return a.pre < b.pre ? -1 : 1; }
function semverSatisfies(a) {
  const v = parseVer(a.version); if (!v) throw new Error("version must look like 1.2.3");
  const ok = String(a.range || "*").split("||").some((alt) => {
    let r = alt.trim().replace(/\s+-\s+/g, " - ");
    const hy = r.match(/^(\S+) - (\S+)$/); if (hy) r = ">=" + hy[1] + " <=" + hy[2];
    return r.split(/\s+/).filter(Boolean).every((c) => {
      if (c === "*" || c === "x" || c === "latest") return true;
      const m = c.match(/^(\^|~|>=|<=|>|<|=)?(.+)$/); const op = m[1] || "=", t = parseVer(m[2]); if (!t) return false;
      const full = { p: [t.p[0], t.p[1] || 0, t.p[2] || 0], pre: t.pre };
      if (op === "^") { const hi = t.p[0] > 0 ? { p: [t.p[0] + 1, 0, 0], pre: "" } : t.p[1] > 0 ? { p: [0, t.p[1] + 1, 0], pre: "" } : { p: [0, 0, (t.p[2] || 0) + 1], pre: "" }; return cmpVer(v, full) >= 0 && cmpVer(v, hi) < 0; }
      if (op === "~") { const hi = t.p[1] == null ? { p: [t.p[0] + 1, 0, 0], pre: "" } : { p: [t.p[0], t.p[1] + 1, 0], pre: "" }; return cmpVer(v, full) >= 0 && cmpVer(v, hi) < 0; }
      if (op === "=") { if (t.p[1] == null) return v.p[0] === t.p[0]; if (t.p[2] == null) return v.p[0] === t.p[0] && v.p[1] === t.p[1]; return cmpVer(v, full) === 0; }
      const k = cmpVer(v, full); return op === ">=" ? k >= 0 : op === ">" ? k > 0 : op === "<=" ? k <= 0 : k < 0;
    });
  });
  return { version: a.version, range: a.range, satisfies: ok };
}
function contrastCheck(a) {
  const rgb = (h) => { let s = String(h).replace("#", "").trim(); if (s.length === 3) s = s.split("").map((c) => c + c).join(""); if (!/^[0-9a-f]{6}$/i.test(s)) throw new Error("Use hex colors like #1a1a1a"); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
  const lum = (c) => { const f = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const l1 = lum(rgb(a.fg || a.foreground)), l2 = lum(rgb(a.bg || a.background)), r = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  return { ratio: Math.round(r * 100) / 100, AA_normal_text: r >= 4.5, AA_large_text: r >= 3, AAA_normal_text: r >= 7, AAA_large_text: r >= 4.5 };
}

// ---------------------------------------------------------------- formatters and linters
function sqlFormat(a) {
  const src = str(a.sql || a.text || a.query), parts = [], re = /('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\/)/g;
  let last = 0, m;
  while ((m = re.exec(src))) { parts.push({ code: src.slice(last, m.index) }); parts.push({ lit: m[0] }); last = m.index + m[0].length; }
  parts.push({ code: src.slice(last) });
  const KW = "select|from|where|group by|order by|having|limit|offset|join|left join|right join|inner join|full join|cross join|left outer join|right outer join|on|and|or|union all|union|insert into|values|update|set|delete from|as|in|not|null|is|like|between|case|when|then|else|end|distinct|asc|desc|with|returning|create table|alter table|drop table|primary key|references|default|exists|count|sum|avg|min|max|coalesce";
  const BREAK = /\b(select|from|where|group by|order by|having|limit|offset|left outer join|right outer join|left join|right join|inner join|full join|cross join|join|union all|union|insert into|values|update|set|delete from|returning|with)\b/gi;
  let out = parts.map((p) => p.lit != null ? p.lit : p.code.replace(/\s+/g, " ").replace(new RegExp("\\b(" + KW + ")\\b", "gi"), (k) => k.toUpperCase()).replace(BREAK, "\n$1").replace(/\b(AND|OR)\b/g, "\n  $1").replace(/\bON\b/g, "\n  ON")).join("");
  out = out.split("\n").map((l) => l.replace(/\s+$/, "")).filter((l, i, arr) => l || i === 0 || arr[i - 1]).join("\n").trim().replace(/,\s*(?=\S)/g, ", ");
  return { sql: clip(out, 12000) };
}
function dockerfileCheck(a) {
  const t = str(a.text || a.dockerfile || a.content), lines = t.split(/\r?\n/), issues = [];
  const add = (sev, line, msg) => issues.push({ severity: sev, line: line || undefined, issue: msg });
  const idx = (re) => lines.findIndex((l) => re.test(l));
  lines.forEach((l, i) => {
    const n = i + 1, s = l.trim();
    if (/^FROM\s+\S+/i.test(s)) { const img = s.split(/\s+/)[1]; if (!/^scratch$/i.test(img) && (!/[:@]/.test(img) || /:latest$/.test(img))) add("warn", n, "Pin the base image to a version or digest (" + img + ") so builds are reproducible."); }
    if (/^ADD\s+/i.test(s) && !/https?:\/\/|\.t(ar|gz)\b/i.test(s)) add("info", n, "Use COPY instead of ADD for plain files.");
    if (/apt-get install/.test(s) && !/-y|--yes|-qq/.test(s)) add("error", n, "apt-get install needs -y or the build will hang.");
    if (/apt-get install/.test(s) && !/--no-install-recommends/.test(s)) add("info", n, "Add --no-install-recommends to keep the image small.");
    if (/apt-get update/.test(s) && !/apt-get install/.test(s) && !/\\$/.test(s)) add("warn", n, "Run apt-get update and install in the same RUN so the cache layer is not stale.");
    if (/^RUN\s+.*\bcd\s+/i.test(s)) add("info", n, "Use WORKDIR instead of cd in RUN.");
    if (/(curl|wget)[^|]*\|\s*(sudo\s+)?(ba)?sh/.test(s)) add("warn", n, "Piping a download straight into a shell is risky; verify a checksum first.");
    if (/^ENV\s+\S*(PASSWORD|SECRET|TOKEN|API_?KEY|PRIVATE)\S*=/i.test(s)) add("error", n, "Don't bake secrets into ENV; pass them at runtime or use build secrets.");
    if (/^RUN\s+.*\bsudo\b/i.test(s)) add("info", n, "sudo is unnecessary in a Dockerfile.");
  });
  if (!lines.some((l) => /^\s*USER\s+(?!root)/i.test(l))) add("warn", 0, "No non-root USER set: the container runs as root.");
  if (idx(/^\s*WORKDIR\b/i) < 0) add("info", 0, "No WORKDIR set.");
  if (idx(/^\s*HEALTHCHECK\b/i) < 0) add("info", 0, "No HEALTHCHECK defined.");
  if (/apt-get install/.test(t) && !/rm -rf \/var\/lib\/apt\/lists/.test(t)) add("info", 0, "Clean up with rm -rf /var/lib/apt/lists/* after installing packages.");
  const cpAll = idx(/^\s*COPY\s+\.\s+\.?\S*/i), inst = idx(/(npm (ci|install)|yarn install|pnpm install|pip install|bundle install|go mod download|cargo (build|fetch)|composer install)/);
  if (cpAll >= 0 && inst > cpAll) add("warn", cpAll + 1, "COPY . . runs before the dependency install, so every code change reinstalls dependencies. Copy the manifest (package.json, requirements.txt...) first, install, then copy the rest.");
  if (!lines.some((l) => /^\s*FROM\b.*\bAS\b/i.test(l)) && /(npm run build|cargo build|go build|mvn |gradle )/.test(t)) add("info", 0, "Consider a multi-stage build so build tools stay out of the final image.");
  return { issues: issues.length, findings: issues.slice(0, 40), summary: issues.length ? "" : "No issues found." };
}
function shTokens(s) {
  const out = []; let cur = "", q = null, has = false;
  s = s.replace(/\\\r?\n/g, " ");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; else if (c === "\\" && q === "\"" && i + 1 < s.length) cur += s[++i]; else cur += c; continue; }
    if (c === "'" || c === "\"") { q = c; has = true; continue; }
    if (c === "$" && s[i + 1] === "'") { q = "'"; has = true; i++; continue; }
    if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ""; has = false; continue; }
    cur += c;
  }
  if (cur || has) out.push(cur);
  return out;
}
function curlConvert(a) {
  const tk = shTokens(str(a.curl || a.command || a.text)); if (tk[0] === "curl") tk.shift();
  let url = "", method = "", data = null, user = null; const headers = {};
  for (let i = 0; i < tk.length; i++) {
    const t = tk[i], nx = () => tk[++i];
    if (t === "-X" || t === "--request") method = nx().toUpperCase();
    else if (t === "-H" || t === "--header") { const h = nx(), k = h.indexOf(":"); if (k > 0) headers[h.slice(0, k).trim()] = h.slice(k + 1).trim(); }
    else if (/^(-d|--data|--data-raw|--data-binary|--data-ascii)$/.test(t)) { const d = nx(); data = data == null ? d : data + "&" + d; }
    else if (t === "--json") { const d = nx(); data = d; headers["Content-Type"] = headers["Content-Type"] || "application/json"; headers["Accept"] = headers["Accept"] || "application/json"; }
    else if (t === "--data-urlencode") { const d = nx(); data = data == null ? d : data + "&" + d; }
    else if (t === "-u" || t === "--user") user = nx();
    else if (t === "-A" || t === "--user-agent") headers["User-Agent"] = nx();
    else if (t === "-b" || t === "--cookie") headers["Cookie"] = nx();
    else if (t === "-e" || t === "--referer") headers["Referer"] = nx();
    else if (t === "--url") url = nx();
    else if (/^-/.test(t)) { if (/^(-o|-w|--connect-timeout|--max-time|-m|--retry|-x|--proxy|--cacert|--cert|--key)$/.test(t)) nx(); }
    else if (!url) url = t;
  }
  if (!url) throw new Error("No URL found in the curl command");
  if (!/^https?:/i.test(url)) url = "https://" + url;
  if (!method) method = data != null ? "POST" : "GET";
  if (user) headers["Authorization"] = "Basic " + btoa(user);
  const to = String(a.to || a.lang || "fetch").toLowerCase(), isJson = /json/i.test(headers["Content-Type"] || "") || (data && /^\s*[\[{]/.test(data));
  const J = (o) => JSON.stringify(o, null, 2);
  let code;
  if (to === "python") {
    code = "import requests\n\nresp = requests.request(\n    " + JSON.stringify(method) + ",\n    " + JSON.stringify(url) + ",\n" + (Object.keys(headers).length ? "    headers=" + J(headers).replace(/\n/g, "\n    ") + ",\n" : "") + (data != null ? (isJson && !/^\s*['"]/.test(data) ? "    json=" + data.trim() + ",\n" : "    data=" + JSON.stringify(data) + ",\n") : "") + "    timeout=30,\n)\nresp.raise_for_status()\nprint(resp.text)\n";
  } else if (to === "go") {
    code = "package main\n\nimport (\n\t\"fmt\"\n\t\"io\"\n\t\"net/http\"\n\t\"strings\"\n)\n\nfunc main() {\n\tbody := strings.NewReader(" + JSON.stringify(data || "") + ")\n\treq, _ := http.NewRequest(" + JSON.stringify(method) + ", " + JSON.stringify(url) + ", body)\n" + Object.keys(headers).map((k) => "\treq.Header.Set(" + JSON.stringify(k) + ", " + JSON.stringify(headers[k]) + ")\n").join("") + "\tresp, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer resp.Body.Close()\n\tb, _ := io.ReadAll(resp.Body)\n\tfmt.Println(string(b))\n}\n";
  } else if (to === "php") {
    code = "<?php\n$ch = curl_init(" + JSON.stringify(url) + ");\ncurl_setopt_array($ch, [\n    CURLOPT_RETURNTRANSFER => true,\n    CURLOPT_CUSTOMREQUEST => " + JSON.stringify(method) + ",\n" + (Object.keys(headers).length ? "    CURLOPT_HTTPHEADER => " + JSON.stringify(Object.keys(headers).map((k) => k + ": " + headers[k])) + ",\n" : "") + (data != null ? "    CURLOPT_POSTFIELDS => " + JSON.stringify(data) + ",\n" : "") + "]);\n$out = curl_exec($ch);\ncurl_close($ch);\necho $out;\n";
  } else {
    code = "const res = await fetch(" + JSON.stringify(url) + ", {\n  method: " + JSON.stringify(method) + ",\n" + (Object.keys(headers).length ? "  headers: " + J(headers).replace(/\n/g, "\n  ") + ",\n" : "") + (data != null ? "  body: " + (isJson && /^\s*[\[{]/.test(data) ? "JSON.stringify(" + data.trim() + ")" : JSON.stringify(data)) + ",\n" : "") + "});\nif (!res.ok) throw new Error('HTTP ' + res.status);\nconsole.log(await res.text());\n";
  }
  return { to, method, url, headers, code };
}
const MIME = { html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json", xml: "application/xml", txt: "text/plain", csv: "text/csv", md: "text/markdown", pdf: "application/pdf", zip: "application/zip", gz: "application/gzip", tar: "application/x-tar", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", avif: "image/avif", mp3: "audio/mpeg", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", wasm: "application/wasm", yaml: "application/yaml", yml: "application/yaml", toml: "application/toml", ts: "text/typescript", tsx: "text/tsx", jsx: "text/jsx", py: "text/x-python", sh: "application/x-sh", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ics: "text/calendar", sse: "text/event-stream", ndjson: "application/x-ndjson", form: "application/x-www-form-urlencoded", multipart: "multipart/form-data" };
function mimeType(a) {
  const q = String(a.ext || a.mime || a.query || a.name || "").toLowerCase().trim().replace(/^.*\./, "").replace(/^\./, "");
  if (a.mime && String(a.mime).includes("/")) { const hit = Object.keys(MIME).filter((k) => MIME[k] === String(a.mime).toLowerCase()); return { mime: a.mime, extensions: hit }; }
  if (MIME[q]) return { extension: q, mime: MIME[q] };
  return { error: "unknown extension", try: "application/octet-stream is the safe default for unknown binary data" };
}
const PORTS = { 20: "FTP data", 21: "FTP", 22: "SSH / SFTP", 23: "Telnet", 25: "SMTP", 53: "DNS", 67: "DHCP server", 80: "HTTP", 110: "POP3", 123: "NTP", 143: "IMAP", 161: "SNMP", 389: "LDAP", 443: "HTTPS", 465: "SMTPS", 587: "SMTP submission", 636: "LDAPS", 993: "IMAPS", 995: "POP3S", 1433: "Microsoft SQL Server", 1521: "Oracle DB", 2049: "NFS", 2181: "ZooKeeper", 2375: "Docker (unencrypted)", 3000: "Node/Rails dev servers", 3306: "MySQL / MariaDB", 3389: "RDP", 4222: "NATS", 5000: "Flask dev / Docker registry", 5173: "Vite dev server", 5432: "PostgreSQL", 5672: "RabbitMQ (AMQP)", 5900: "VNC", 6379: "Redis", 6443: "Kubernetes API", 8000: "Django / generic dev", 8080: "HTTP alt / proxies", 8443: "HTTPS alt", 8787: "Wrangler dev (Cloudflare Workers)", 9000: "PHP-FPM / SonarQube / MinIO", 9092: "Kafka", 9200: "Elasticsearch", 11211: "Memcached", 11434: "Ollama", 27017: "MongoDB" };
function portInfo(a) {
  const q = String(a.port || a.query || a.name || "").trim().toLowerCase();
  if (/^\d+$/.test(q)) return { port: Number(q), service: PORTS[q] || "not a well-known port", range: Number(q) < 1024 ? "system (needs root on Linux)" : Number(q) < 49152 ? "registered" : "ephemeral" };
  const hits = Object.keys(PORTS).filter((p) => PORTS[p].toLowerCase().includes(q)).map((p) => ({ port: Number(p), service: PORTS[p] }));
  return { matches: hits.length ? hits : "none" };
}
function markdownHtml(a) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s) => esc(s).replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, "<img src=\"$2\" alt=\"$1\">").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "<a href=\"$2\">$1</a>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>").replace(/~~([^~]+)~~/g, "<del>$1</del>");
  const lines = str(a.text || a.markdown).split(/\r?\n/), out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { const lang = l.slice(3).trim(), buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push("<pre><code" + (lang ? " class=\"language-" + lang + "\"" : "") + ">" + esc(buf.join("\n")) + "</code></pre>"); continue; }
    const h = l.match(/^(#{1,6})\s+(.*)$/); if (h) { out.push("<h" + h[1].length + ">" + inline(h[2]) + "</h" + h[1].length + ">"); i++; continue; }
    if (/^(---|\*\*\*|___)\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
    if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, "")); out.push("<blockquote>" + inline(buf.join(" ")) + "</blockquote>"); continue; }
    if (/^\s*[-*+]\s+/.test(l)) { const buf = []; while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) buf.push("<li>" + inline(lines[i++].replace(/^\s*[-*+]\s+/, "")) + "</li>"); out.push("<ul>" + buf.join("") + "</ul>"); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { const buf = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) buf.push("<li>" + inline(lines[i++].replace(/^\s*\d+[.)]\s+/, "")) + "</li>"); out.push("<ol>" + buf.join("") + "</ol>"); continue; }
    if (!l.trim()) { i++; continue; }
    const buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*[-*+]\s|\s*\d+[.)]\s)/.test(lines[i])) buf.push(lines[i++]); out.push("<p>" + inline(buf.join(" ")) + "</p>");
  }
  return { html: clip(out.join("\n"), 12000) };
}

// ---------------------------------------------------------------- GitHub (public, no key; 60 requests/hour)
async function githubTree(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  const ref = a.ref || (await jget("https://api.github.com/repos/" + repo, GH)).default_branch;
  const j = await jget("https://api.github.com/repos/" + repo + "/git/trees/" + enc(ref) + "?recursive=1", GH);
  const prefix = String(a.path || "").replace(/^\/|\/$/g, ""), q = a.query ? String(a.query).toLowerCase() : "";
  let items = (j.tree || []).filter((t) => t.type === "blob" && (!prefix || t.path.startsWith(prefix + "/")) && (!q || t.path.toLowerCase().includes(q)));
  return { repo, ref, total_files: (j.tree || []).filter((t) => t.type === "blob").length, shown: Math.min(items.length, 300), truncated: !!j.truncated, files: items.slice(0, 300).map((t) => t.path + (t.size ? " (" + t.size + "b)" : "")) };
}
async function githubCommits(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  const j = await jget("https://api.github.com/repos/" + repo + "/commits?per_page=" + Math.min(30, num(a.limit, 10)) + (a.path ? "&path=" + enc(a.path) : "") + (a.ref ? "&sha=" + enc(a.ref) : ""), GH);
  return { repo, commits: j.map((c) => ({ sha: c.sha.slice(0, 7), date: c.commit.author && c.commit.author.date, author: c.commit.author && c.commit.author.name, message: clip(String(c.commit.message).split("\n")[0], 140) })) };
}
async function githubIssues(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  const type = String(a.type || "issue") === "pr" ? "pr" : "issue", state = a.state === "closed" ? "closed" : a.state === "all" ? "" : "open";
  const q = "repo:" + repo + " is:" + type + (state ? " is:" + state : "") + (a.query ? " " + a.query : "");
  const j = await jget("https://api.github.com/search/issues?per_page=" + Math.min(20, num(a.limit, 10)) + "&q=" + enc(q), GH);
  return { repo, total: j.total_count, items: (j.items || []).map((i) => ({ number: i.number, title: clip(i.title, 120), state: i.state, user: i.user && i.user.login, comments: i.comments, labels: (i.labels || []).map((l) => l.name).slice(0, 5), url: i.html_url })) };
}
async function githubReleases(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  const j = await jget("https://api.github.com/repos/" + repo + "/releases?per_page=" + Math.min(10, num(a.limit, 5)), GH);
  return { repo, releases: j.map((r) => ({ tag: r.tag_name, name: r.name, date: r.published_at, prerelease: r.prerelease, notes: clip(r.body || "", 800), url: r.html_url })) };
}
async function gitignoreGen(a) {
  const names = String(a.languages || a.names || a.lang || "").split(/[,\s]+/).filter(Boolean).slice(0, 6);
  if (!names.length) { const list = await jget("https://api.github.com/gitignore/templates", GH); return { available: list.join(", ") }; }
  const list = await jget("https://api.github.com/gitignore/templates", GH), out = [];
  for (const n of names) { const hit = list.find((x) => x.toLowerCase() === n.toLowerCase()) || list.find((x) => x.toLowerCase().includes(n.toLowerCase())); if (!hit) { out.push("# no template named " + n); continue; } const j = await jget("https://api.github.com/gitignore/templates/" + enc(hit), GH); out.push("# --- " + hit + " ---\n" + j.source); }
  return { gitignore: clip(out.join("\n\n"), 12000) };
}
async function licenseText(a) {
  const key = String(a.license || "mit").toLowerCase().replace(/\s+/g, "-"), j = await jget("https://api.github.com/licenses/" + enc(key), GH);
  const body = String(j.body || "").replace(/\[year\]|\[yyyy\]|<year>/gi, String(a.year || new Date().getFullYear())).replace(/\[fullname\]|\[name of copyright owner\]|<name of author>|\[name\]/gi, String(a.name || a.holder || "[your name]"));
  return { license: j.name, spdx: j.spdx_id, permissions: j.permissions, limitations: j.limitations, text: clip(body, 10000) };
}

// ---------------------------------------------------------------- package registries beyond npm / PyPI / crates / Go / Maven
async function packageInfo(a) {
  const eco = String(a.ecosystem || a.registry || "").toLowerCase(), n = String(a.name || "").trim();
  if (!n) throw new Error("name is required");
  if (eco === "nuget" || eco === "dotnet" || eco === "csharp") { const j = await jget("https://azuresearch-usnc.nuget.org/query?take=3&q=" + enc(n)); const p = (j.data || []).find((x) => String(x.id).toLowerCase() === n.toLowerCase()) || (j.data || [])[0]; if (!p) throw new Error("not found on NuGet"); return { ecosystem: "nuget", name: p.id, latest: p.version, description: clip(p.description || "", 300), downloads: p.totalDownloads, project: p.projectUrl, install: "dotnet add package " + p.id }; }
  if (eco === "rubygems" || eco === "gem" || eco === "ruby") { const j = await jget("https://rubygems.org/api/v1/gems/" + enc(n) + ".json"); return { ecosystem: "rubygems", name: j.name, latest: j.version, description: clip(j.info || "", 300), downloads: j.downloads, licenses: j.licenses, homepage: j.homepage_uri, runtime_deps: (j.dependencies && j.dependencies.runtime || []).map((d) => d.name + " " + d.requirements), install: "gem install " + j.name }; }
  if (eco === "packagist" || eco === "composer" || eco === "php") { const j = await jget("https://repo.packagist.org/p2/" + n + ".json"); const v = (j.packages && j.packages[n] || [])[0]; if (!v) throw new Error("not found on Packagist (use vendor/package)"); return { ecosystem: "packagist", name: v.name || n, latest: v.version, description: clip(v.description || "", 300), license: v.license, requires: v.require, install: "composer require " + n }; }
  if (eco === "hex" || eco === "elixir" || eco === "erlang") { const j = await jget("https://hex.pm/api/packages/" + enc(n)); return { ecosystem: "hex", name: j.name, latest: j.latest_stable_version || j.latest_version, description: clip(j.meta && j.meta.description || "", 300), downloads: j.downloads && j.downloads.all, licenses: j.meta && j.meta.licenses, install: "{:" + j.name + ", \"~> " + (j.latest_stable_version || "").split(".").slice(0, 2).join(".") + "\"}" }; }
  if (eco === "pub" || eco === "dart" || eco === "flutter") { const j = await jget("https://pub.dev/api/packages/" + enc(n)); return { ecosystem: "pub", name: j.name, latest: j.latest.version, description: clip(j.latest.pubspec.description || "", 300), sdk: j.latest.pubspec.environment, install: "dart pub add " + j.name }; }
  if (eco === "homebrew" || eco === "brew") { const j = await jget("https://formulae.brew.sh/api/formula/" + enc(n) + ".json"); return { ecosystem: "homebrew", name: j.name, latest: j.versions && j.versions.stable, description: j.desc, homepage: j.homepage, license: j.license, install: "brew install " + j.name }; }
  throw new Error("ecosystem must be nuget, rubygems, packagist, hex, pub or homebrew (use npm_package, pypi_package, crates_package, go_package, maven_package for the others)");
}
async function npmDeps(a) {
  const n = String(a.name || "").trim(), j = await jget("https://registry.npmjs.org/" + enc(n).replace("%40", "@") + "/" + enc(a.version || "latest"));
  return { name: j.name, version: j.version, engines: j.engines, type: j.type, module: j.module, main: j.main, exports: j.exports ? Object.keys(j.exports).slice(0, 12) : undefined, types: j.types || j.typings, dependencies: j.dependencies, peerDependencies: j.peerDependencies, deprecated: j.deprecated, dependency_count: Object.keys(j.dependencies || {}).length };
}
async function eolCheck(a) {
  const p = String(a.product || a.name || "").toLowerCase().trim().replace(/\s+/g, "-").replace(/^node(\.?js)?$/, "nodejs");
  const j = await jget("https://endoflife.date/api/" + enc(p) + ".json");
  const today = new Date().toISOString().slice(0, 10);
  return { product: p, releases: j.slice(0, num(a.limit, 8)).map((r) => ({ cycle: r.cycle, latest: r.latest, released: r.releaseDate, lts: r.lts || undefined, end_of_life: r.eol, supported: r.eol === false || (typeof r.eol === "string" && r.eol > today) })) };
}
async function rfcLookup(a) {
  const n = String(a.number || a.rfc || "").replace(/\D/g, ""); if (!n) throw new Error("number is required, e.g. 9110");
  const t = await tget("https://www.rfc-editor.org/rfc/rfc" + n + ".txt");
  if (a.find) { const q = String(a.find).toLowerCase(), ls = t.split("\n"), hits = []; for (let i = 0; i < ls.length && hits.length < 12; i++) if (ls[i].toLowerCase().includes(q)) hits.push(ls.slice(Math.max(0, i - 1), i + 3).join("\n")); return { rfc: n, matches: hits.length ? hits : "no match" }; }
  return { rfc: n, text: clip(t.replace(/\n{3,}/g, "\n\n"), 7000), note: "Pass find: 'term' to search inside the RFC." };
}
async function htmlValidate(a) {
  const html = str(a.html || a.text || a.code);
  const r = await fetch("https://validator.w3.org/nu/?out=json", { method: "POST", headers: { "content-type": "text/html; charset=utf-8", "user-agent": UA["user-agent"] }, body: html, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error("W3C validator returned HTTP " + r.status);
  const j = await r.json(), m = j.messages || [];
  return { errors: m.filter((x) => x.type === "error").length, warnings: m.filter((x) => x.subType === "warning").length, messages: m.slice(0, 30).map((x) => ({ type: x.subType || x.type, line: x.lastLine, message: clip(x.message, 200) })) };
}
async function openapiSummary(a) {
  const t = await tget(String(a.url));
  let j; try { j = JSON.parse(t); } catch (e) { throw new Error("That URL isn't JSON. Give the openapi.json URL (YAML isn't supported here)."); }
  const eps = []; for (const p of Object.keys(j.paths || {})) for (const m of Object.keys(j.paths[p])) if (/^(get|post|put|patch|delete|head|options)$/.test(m)) eps.push(m.toUpperCase() + " " + p + (j.paths[p][m].summary ? " - " + clip(j.paths[p][m].summary, 80) : ""));
  const schemas = j.components && j.components.schemas ? Object.keys(j.components.schemas) : j.definitions ? Object.keys(j.definitions) : [];
  return { title: j.info && j.info.title, version: j.info && j.info.version, openapi: j.openapi || j.swagger, servers: (j.servers || []).map((s) => s.url).slice(0, 4), endpoints: eps.length, list: eps.slice(0, 150), schemas: schemas.slice(0, 60) };
}
const CE_LANG = { cpp: "c++", "c++": "c++", c: "c", rust: "rust", rs: "rust", go: "go", golang: "go", python: "python", py: "python", java: "java", kotlin: "kotlin", swift: "swift", zig: "zig", haskell: "haskell", ocaml: "ocaml", d: "d", nim: "nim", fortran: "fortran", pascal: "pascal", ada: "ada", crystal: "crystal", dart: "dart", elixir: "elixir", erlang: "erlang", julia: "julia", ruby: "ruby", scala: "scala", "c#": "csharp", csharp: "csharp", cs: "csharp", "f#": "fsharp", fsharp: "fsharp", cobol: "cobol", odin: "odin", v: "v", mojo: "mojo", cuda: "cuda", "objective-c": "objc", objc: "objc", carbon: "carbon", hylo: "hylo", typescript: "typescript", ts: "typescript", javascript: "javascript", js: "javascript", php: "php", lua: "lua", clean: "clean" };
async function compilerExplorer(a) {
  const lang = CE_LANG[String(a.language || a.lang || "c++").toLowerCase()];
  if (!lang) throw new Error("Unsupported language. Try: " + Object.keys(CE_LANG).join(", "));
  let id = a.compiler;
  if (!id) {
    const list = await jget("https://godbolt.org/api/compilers/" + lang + "?fields=id,name,semver", { accept: "application/json" });
    const clean = list.filter((c) => !/trunk|nightly|head|snapshot|experimental|assertions|beta|dev|-rc|wasm|riscv|arm|mips|sparc|power|avr|msp|s390|loong|ppc|aarch|cross|sh-|vax|hexagon/i.test(c.name + " " + c.id));
    const pool = clean.length ? clean : list, ver = (c) => String(c.semver || c.name).split(/[^0-9]+/).filter(Boolean).slice(0, 3).map(Number);
    pool.sort((x, y) => { const p = ver(x), q = ver(y); for (let i = 0; i < 3; i++) { const d = (q[i] || 0) - (p[i] || 0); if (d) return d; } return 0; });
    const pref = lang === "c++" ? pool.find((c) => /^x86-64 gcc \d/.test(c.name)) : lang === "c" ? pool.find((c) => /^x86-64 gcc \d/.test(c.name)) : lang === "rust" ? pool.find((c) => /^rustc \d/.test(c.name)) : lang === "go" ? pool.find((c) => /^x86-64 gc \d/.test(c.name)) : null;
    id = (pref || pool[0] || {}).id; if (!id) throw new Error("No compiler found for " + lang);
  }
  const run = String(a.mode || "run").toLowerCase() !== "asm";
  const body = { source: str(a.code || a.source), options: { userArguments: String(a.options || (lang === "c++" ? "-O2 -std=c++23" : lang === "c" ? "-O2" : "")), executeParameters: { args: [], stdin: String(a.stdin || "") }, compilerOptions: { executorRequest: run }, filters: { intel: true, demangle: true, labels: true, libraryCode: false, directives: true, commentOnly: true, binary: false, execute: false } }, lang, allowStoreCodeDebug: false };
  const r = await fetch("https://godbolt.org/api/compiler/" + enc(id) + "/compile", { method: "POST", headers: { "content-type": "application/json", accept: "application/json", "user-agent": UA["user-agent"] }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error("Compiler Explorer returned HTTP " + r.status);
  const j = await r.json(), lines = (x) => (x || []).map((l) => l.text).join("\n");
  if (run) { const br = j.buildResult || {}; const failed = j.didExecute === false && (j.code !== 0 || (br.code && br.code !== 0)); return { compiler: id, build_ok: !br.code, exit_code: j.code, stdout: clip(lines(j.stdout), 6000), stderr: clip(lines(j.stderr) || lines(br.stderr), 4000), ran: j.didExecute !== false && !failed }; }
  return { compiler: id, exit_code: j.code, assembly: clip(lines(j.asm), 9000), stderr: clip(lines(j.stderr), 3000) };
}

// ---- Cloudflare Workers AI helpers (lessons from the baby-novion bug)
const AI_MODELS = [
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", use: "best general chat", output: "result.response (string)" },
  { id: "@cf/meta/llama-3.1-8b-instruct", use: "fast and cheap chat", output: "result.response" },
  { id: "@cf/qwen/qwen2.5-coder-32b-instruct", use: "code generation", output: "result.response" },
  { id: "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", use: "step-by-step reasoning", output: "result.response (may include a think block)" },
  { id: "@cf/openai/gpt-oss-120b", use: "large open reasoning model", output: "different shape from Llama: check cf_docs workers-ai before parsing" },
  { id: "@cf/openai/gpt-oss-20b", use: "smaller gpt-oss", output: "same as gpt-oss-120b" },
  { id: "@cf/meta/llama-3.2-11b-vision-instruct", use: "images in, text out", output: "result.response" },
  { id: "@cf/baai/bge-base-en-v1.5", use: "text embeddings", output: "result.data (vectors)" },
  { id: "@cf/black-forest-labs/flux-1-schnell", use: "image generation", output: "result.image (base64 PNG)" },
  { id: "@cf/openai/whisper", use: "speech to text", output: "result.text" },
];
function workersAiModels(a) {
  const q = String(a.query || a.use || "").toLowerCase();
  const list = q ? AI_MODELS.filter((m) => (m.id + " " + m.use).toLowerCase().includes(q)) : AI_MODELS;
  return { models: list, rules: ["Only @cf/... ids work with env.AI.run. Names like gpt-4o-mini, gpt-4 or claude are NOT Workers AI models and fail.", "Parse the output shape that matches the model, and wrap env.AI.run in try/catch.", "Model catalogs change: confirm with toolbox cf_docs (product workers-ai) when unsure."] };
}
const WORKER_AI_LINES = ["const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'; // a REAL Workers AI id (see workers_ai_models)","const SYSTEM = 'You are a friendly, concise AI assistant.';","const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' };","const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS) });","const PAGE = '<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>AI agent</title><style>body{margin:0;background:#000;color:#eee;font:16px system-ui;display:flex;flex-direction:column;height:100dvh}#log{flex:1;overflow:auto;padding:16px}.m{margin:0 0 12px;white-space:pre-wrap}.u{color:#8ab4ff}form{display:flex;gap:8px;padding:12px;border-top:1px solid #222}input{flex:1;background:#111;color:#eee;border:1px solid #333;border-radius:10px;padding:12px;font-size:16px}button{background:#4c6fff;color:#fff;border:0;border-radius:10px;padding:0 18px;font-size:16px}</style><div id=log><p class=m>Online. Ask me anything.</p></div><form id=f><input id=i placeholder=Message autocomplete=off><button>Send</button></form><script>var h=[],log=document.getElementById(\"log\"),i=document.getElementById(\"i\");function add(t,c){var p=document.createElement(\"p\");p.className=\"m \"+(c||\"\");p.textContent=t;log.appendChild(p);log.scrollTop=1e9;return p}document.getElementById(\"f\").onsubmit=function(e){e.preventDefault();var t=i.value.trim();if(!t)return;i.value=\"\";add(t,\"u\");h.push({role:\"user\",content:t});var w=add(\"...\");fetch(\"/\",{method:\"POST\",headers:{\"content-type\":\"application/json\"},body:JSON.stringify({messages:h})}).then(function(r){return r.json()}).then(function(j){var a=j.answer||(\"Error: \"+j.error);w.textContent=a;h.push({role:\"assistant\",content:a})}).catch(function(x){w.textContent=\"Error: \"+x.message})};</script>';","export default {","  async fetch(request, env) {","    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });","    // GET is what a browser sends: NEVER parse a body here. Show the chat page, or answer ?prompt=","    if (request.method === 'GET') {","      const q = new URL(request.url).searchParams.get('prompt');","      if (!q) return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } });","      return ask(env, [{ role: 'user', content: q }]);","    }","    let body = {};","    try { body = await request.json(); } catch (e) { return json({ error: 'Send JSON like {\"prompt\":\"hi\"} or {\"messages\":[...]}' }, 400); }","    const msgs = Array.isArray(body.messages) && body.messages.length ? body.messages : [{ role: 'user', content: String(body.prompt || '') }];","    if (!msgs.some((m) => m && m.content)) return json({ error: 'Empty prompt' }, 400);","    return ask(env, msgs);","  },","};","async function ask(env, msgs) {","  try {","    const clean = msgs.slice(-20).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 8000) }));","    const r = await env.AI.run(MODEL, { messages: [{ role: 'system', content: SYSTEM }].concat(clean), max_tokens: 1024 });","    return json({ answer: r.response || r.output || '' });","  } catch (e) {","    return json({ error: e.message }, 500);","  }","}",""];
function workerScaffold(a) {
  const name = String(a.name || "my-ai-agent").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  let code = WORKER_AI_LINES.join("\n");
  if (a.model) code = code.replace(/'@cf\/[^']+'/, "'" + String(a.model).replace(/'/g, "") + "'");
  if (a.system) code = code.replace(/const SYSTEM = '[^']*';/, "const SYSTEM = " + JSON.stringify(String(a.system)) + ";");
  const day = new Date().toISOString().slice(0, 10);
  const wrangler = JSON.stringify({ name, main: "worker.js", compatibility_date: day, ai: { binding: "AI" }, observability: { enabled: true } }, null, 2);
  return { files: { "worker.js": code, "wrangler.jsonc": wrangler }, upload_metadata: { main_module: "worker.js", compatibility_date: day, bindings: [{ type: "ai", name: "AI" }] }, checklist: ["GET shows a chat page (a browser opens it), POST takes JSON: never call request.json() on GET.", "Uses a real @cf model id (workers_ai_models) and the right output field.", "After deploying: request the URL with GET and with POST, read the real response, fix and redeploy if it fails. Do not say done before a real answer came back.", "Redeploys must keep existing bindings and secrets."] };
}

// ---------------------------------------------------------------- Pull requests, compare, CI runs, repo search
async function githubPr(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  const n = num(a.number || a.pr, 0); if (!n) throw new Error("number is required (the PR number)");
  const p = await jget("https://api.github.com/repos/" + repo + "/pulls/" + n, GH);
  const files = await jget("https://api.github.com/repos/" + repo + "/pulls/" + n + "/files?per_page=100", GH);
  const want = a.file ? String(a.file) : "";
  const out = { repo, number: n, title: p.title, state: p.merged ? "merged" : p.state, draft: !!p.draft, author: p.user && p.user.login, base: p.base && p.base.ref, head: p.head && p.head.ref, commits: p.commits, additions: p.additions, deletions: p.deletions, changed_files: p.changed_files, mergeable: p.mergeable, body: clip(String(p.body || ""), 1200), files: files.slice(0, 100).map((f) => ({ file: f.filename, status: f.status, add: f.additions, del: f.deletions })) };
  if (want) { const f = files.find((x) => x.filename === want || x.filename.endsWith("/" + want)); out.patch = f ? clip(f.patch || "(binary or too large for a patch)", 6000) : "file not in this PR"; }
  else out.note = "Pass file: 'path/to/file' to read that file's diff.";
  return out;
}
async function githubCompare(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  const base = String(a.base || "").trim(), head = String(a.head || "").trim();
  if (!base || !head) throw new Error("base and head are required (branch, tag or commit)");
  const j = await jget("https://api.github.com/repos/" + repo + "/compare/" + enc(base) + "..." + enc(head), GH);
  return { repo, status: j.status, ahead_by: j.ahead_by, behind_by: j.behind_by, total_commits: j.total_commits, commits: (j.commits || []).slice(0, 25).map((c) => ({ sha: c.sha.slice(0, 7), author: c.commit.author && c.commit.author.name, message: clip(String(c.commit.message).split("\n")[0], 120) })), files: (j.files || []).slice(0, 80).map((f) => ({ file: f.filename, status: f.status, add: f.additions, del: f.deletions })), url: j.html_url };
}
async function githubActions(a) {
  const repo = repoOf(a); if (!repo.includes("/")) throw new Error("repo must look like owner/name");
  if (a.run_id) {
    const j = await jget("https://api.github.com/repos/" + repo + "/actions/runs/" + num(a.run_id, 0) + "/jobs?per_page=50", GH);
    return { repo, run_id: a.run_id, jobs: (j.jobs || []).map((jb) => ({ job: jb.name, conclusion: jb.conclusion || jb.status, failed_steps: (jb.steps || []).filter((s) => s.conclusion === "failure").map((s) => s.name), url: jb.html_url })), note: "Full logs need a GitHub login; open the job url to read them." };
  }
  const q = "per_page=" + Math.min(30, num(a.limit, 10)) + (a.branch ? "&branch=" + enc(a.branch) : "") + (a.status ? "&status=" + enc(a.status) : "");
  const j = await jget("https://api.github.com/repos/" + repo + "/actions/runs?" + q, GH);
  return { repo, total: j.total_count, runs: (j.workflow_runs || []).map((r) => ({ id: r.id, workflow: r.name, branch: r.head_branch, event: r.event, status: r.status, conclusion: r.conclusion, commit: r.head_sha && r.head_sha.slice(0, 7), message: clip(String(r.display_title || ""), 100), started: r.run_started_at })), note: "Pass run_id to see which jobs and steps failed." };
}
async function githubSearchRepos(a) {
  const q = String(a.query || "").trim(); if (!q) throw new Error("query is required");
  const full = q + (a.language ? " language:" + a.language : "") + (a.min_stars ? " stars:>=" + num(a.min_stars, 0) : "");
  const sort = a.sort === "updated" ? "updated" : a.sort === "forks" ? "forks" : "stars";
  const j = await jget("https://api.github.com/search/repositories?q=" + enc(full) + "&sort=" + sort + "&order=desc&per_page=" + Math.min(15, num(a.limit, 8)), GH);
  return { total: j.total_count, repos: (j.items || []).map((r) => ({ repo: r.full_name, stars: r.stargazers_count, language: r.language, updated: r.pushed_at && r.pushed_at.slice(0, 10), license: r.license && r.license.spdx_id, archived: r.archived, about: clip(String(r.description || ""), 120) })) };
}

// ---------------------------------------------------------------- Pure-compute coding tools
const COMMENT = { py: ["#"], python: ["#"], rb: ["#"], ruby: ["#"], sh: ["#"], bash: ["#"], yaml: ["#"], toml: ["#"], sql: ["--"], lua: ["--"], haskell: ["--"], hs: ["--"] };
function codeMetrics(a) {
  const code = str(a.code || a.text); if (!code.trim()) throw new Error("code is required");
  const lang = String(a.language || a.lang || "").toLowerCase();
  const hashLang = COMMENT[lang];
  const lines = code.split("\n"); let blank = 0, comment = 0, todo = 0, maxLen = 0, longest = 0, depth = 0, maxDepth = 0, inBlock = false;
  const fnRe = /\b(function|def|fn|func|fun|sub)\b|=>\s*[{(]|^\s*(public|private|protected|static|async)\b[^=;]*\([^)]*\)\s*(\{|:)/;
  const branchRe = /\b(if|elif|else if|for|foreach|while|case|catch|except|when)\b|&&|\|\||\?\s*[^:?]+:/g;
  let fns = 0, branches = 1;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], t = raw.trim();
    if (raw.length > maxLen) { maxLen = raw.length; longest = i + 1; }
    if (!t) { blank++; continue; }
    if (/TODO|FIXME|HACK|XXX/.test(t)) todo++;
    if (inBlock) { comment++; if (t.includes("*/")) inBlock = false; continue; }
    if (!hashLang && t.startsWith("/*")) { comment++; if (!t.includes("*/")) inBlock = true; continue; }
    if ((hashLang ? hashLang.some((c) => t.startsWith(c)) : t.startsWith("//") || t.startsWith("#!") === false && false)) { comment++; continue; }
    if (fnRe.test(t)) fns++;
    const m = t.match(branchRe); if (m) branches += m.length;
    for (const ch of t) { if (ch === "{") { depth++; if (depth > maxDepth) maxDepth = depth; } else if (ch === "}") depth = Math.max(0, depth - 1); }
    if (!lang || hashLang) { const ind = raw.match(/^[ \t]*/)[0].replace(/\t/g, "    ").length; const lvl = Math.floor(ind / (/^ {2}\S/m.test(code) ? 2 : 4)); if (hashLang && lvl > maxDepth) maxDepth = lvl; }
  }
  const total = lines.length, codeLines = total - blank - comment;
  const rating = branches > 50 ? "very high - split it up" : branches > 20 ? "high - consider extracting functions" : branches > 10 ? "moderate" : "low";
  return { lines: total, code: codeLines, blank, comment, comment_ratio: Math.round(100 * comment / Math.max(1, codeLines + comment)) + "%", functions_approx: fns, branches_approx: branches, complexity: rating, max_nesting: maxDepth, longest_line: { line: longest, chars: maxLen }, todos: todo, note: "Heuristic counts for a quick review; not a parser." };
}
function semverBump(a) {
  const v = String(a.version || "").trim().replace(/^v/, "");
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!m) throw new Error("version must look like 1.2.3 or 1.2.3-beta.1");
  let M = +m[1], mi = +m[2], p = +m[3], pre = m[4] || "";
  const kind = String(a.bump || a.type || "patch").toLowerCase(), tag = String(a.pre || a.preid || "beta").replace(/[^0-9A-Za-z-]/g, "") || "beta";
  const bumpPre = () => { const q = pre.match(/^([0-9A-Za-z-]+)\.(\d+)$/); return q && q[1] === tag ? tag + "." + (+q[2] + 1) : tag + ".0"; };
  if (kind === "major") { if (!(pre && mi === 0 && p === 0)) M++; mi = 0; p = 0; pre = ""; }
  else if (kind === "minor") { if (!(pre && p === 0)) mi++; p = 0; pre = ""; }
  else if (kind === "patch") { if (!pre) p++; pre = ""; }
  else if (kind === "premajor") { M++; mi = 0; p = 0; pre = tag + ".0"; }
  else if (kind === "preminor") { mi++; p = 0; pre = tag + ".0"; }
  else if (kind === "prepatch") { p++; pre = tag + ".0"; }
  else if (kind === "prerelease") { if (!pre) p++; pre = bumpPre(); }
  else throw new Error("bump must be major, minor, patch, premajor, preminor, prepatch or prerelease");
  const next = M + "." + mi + "." + p + (pre ? "-" + pre : "");
  return { from: v, bump: kind, to: next, tag: "v" + next, npm: "npm version " + next + " --no-git-tag-version", git: "git tag v" + next };
}
function ghaWorkflow(a) {
  const stack = String(a.stack || a.language || "node").toLowerCase(), ver = String(a.version || "").trim();
  const head = "name: CI\non:\n  push:\n    branches: [main]\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n";
  const pm = String(a.package_manager || "npm").toLowerCase();
  const S = {
    node: ["      - uses: actions/setup-node@v4\n        with:\n          node-version: " + (ver || "22") + "\n          cache: " + (pm === "pnpm" || pm === "yarn" ? pm : "npm") + "\n", pm === "pnpm" ? "      - run: corepack enable\n      - run: pnpm install --frozen-lockfile\n      - run: pnpm test\n" : pm === "yarn" ? "      - run: yarn install --frozen-lockfile\n      - run: yarn test\n" : "      - run: npm ci\n      - run: npm run build --if-present\n      - run: npm test\n"],
    python: ["      - uses: actions/setup-python@v5\n        with:\n          python-version: \"" + (ver || "3.12") + "\"\n          cache: pip\n", "      - run: pip install -r requirements.txt\n      - run: pip install pytest\n      - run: pytest\n"],
    go: ["      - uses: actions/setup-go@v5\n        with:\n          go-version: \"" + (ver || "stable") + "\"\n", "      - run: go vet ./...\n      - run: go test ./... -race\n"],
    rust: ["      - uses: dtolnay/rust-toolchain@stable\n      - uses: Swatinem/rust-cache@v2\n", "      - run: cargo fmt --check\n      - run: cargo clippy -- -D warnings\n      - run: cargo test\n"],
    java: ["      - uses: actions/setup-java@v4\n        with:\n          distribution: temurin\n          java-version: \"" + (ver || "21") + "\"\n          cache: maven\n", "      - run: mvn -B verify\n"],
    docker: ["      - uses: docker/setup-buildx-action@v3\n", "      - uses: docker/build-push-action@v6\n        with:\n          context: .\n          push: false\n          cache-from: type=gha\n          cache-to: type=gha,mode=max\n"]
  };
  const key = { js: "node", javascript: "node", typescript: "node", ts: "node", py: "python", golang: "go", rs: "rust", kotlin: "java", maven: "java" }[stack] || stack;
  if (!S[key]) throw new Error("stack must be one of: " + Object.keys(S).join(", "));
  return { stack: key, file: ".github/workflows/ci.yml", yaml: head + S[key][0] + S[key][1], note: "Save as .github/workflows/ci.yml. Pin actions to a commit SHA for stricter supply-chain safety." };
}

// ---------------------------------------------------------------- Security and project hygiene
const SECRET_RULES = [
  ["AWS access key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/], ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/], ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{50,}\b/],
  ["Stripe live key", /\b[sr]k_live_[A-Za-z0-9]{16,}\b/], ["Stripe webhook secret", /\bwhsec_[A-Za-z0-9]{24,}\b/], ["OpenAI-style key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/],
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{32,}\b/], ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/], ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ["Private key block", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/], ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ["Cloudflare API token (40 chars near 'cloudflare')", /cloudflare[^\n]{0,40}['"=: ]([A-Za-z0-9_-]{40})\b/i], ["Password in URL", /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@\/]+:[^\s:@\/]{3,}@[^\s\/]+/i],
  ["Hardcoded secret assignment", /\b(?:api[_-]?key|secret|token|passwd|password|auth)[A-Za-z_]*\s*[:=]\s*['"][^'"\s]{12,}['"]/i]
];
function secretsScan(a) {
  const text = str(a.code || a.text); if (!text.trim()) throw new Error("code is required (paste the file or diff to scan)");
  const lines = text.split("\n"), hits = [];
  for (let i = 0; i < lines.length && hits.length < 40; i++) {
    for (const r of SECRET_RULES) {
      const m = lines[i].match(r[1]); if (!m) continue;
      const v = m[0]; hits.push({ line: i + 1, type: r[0], preview: v.length > 12 ? v.slice(0, 4) + "..." + v.slice(-2) : "(short)" }); break;
    }
  }
  return { clean: hits.length === 0, findings: hits, advice: hits.length ? "Rotate anything real, move it to env vars or Worker secrets (wrangler secret put NAME), and remove it from git history. Previews are masked." : "No known secret patterns found. This is a pattern check, not proof." };
}
function packageJsonCheck(a) {
  let p; try { p = typeof a.json === "object" && a.json ? a.json : JSON.parse(str(a.json || a.text || a.code)); } catch (e) { throw new Error("That isn't valid JSON: " + e.message); }
  const issues = [], tips = [];
  for (const f of ["name", "version", "description", "license"]) if (!p[f]) issues.push("missing " + f);
  if (!p.private && !p.main && !p.exports && !p.module) issues.push("public package without main/exports");
  if (p.type !== "module" && p.type !== "commonjs") tips.push("set \"type\" explicitly (module or commonjs)");
  if (!p.engines || !p.engines.node) tips.push("add engines.node so installs warn on the wrong Node version");
  const sc = p.scripts || {}; for (const s of ["build", "test"]) if (!sc[s]) tips.push("no \"" + s + "\" script");
  for (const k of Object.keys(sc)) if (/^(pre|post)install$/.test(k)) issues.push("lifecycle script \"" + k + "\" runs on every install; users distrust it");
  const bad = [];
  for (const sec of ["dependencies", "devDependencies", "peerDependencies"]) for (const n of Object.keys(p[sec] || {})) { const v = String(p[sec][n]); if (v === "*" || v === "latest" || v === "") bad.push(n + "@" + v); else if (/^(git|github:|https?:)/.test(v)) bad.push(n + " from a URL"); }
  if (bad.length) issues.push("unpinned or URL dependencies: " + bad.join(", "));
  const dup = Object.keys(p.dependencies || {}).filter((n) => p.devDependencies && p.devDependencies[n]);
  if (dup.length) issues.push("in both dependencies and devDependencies: " + dup.join(", "));
  const types = Object.keys(p.dependencies || {}).filter((n) => n.indexOf("@types/") === 0);
  if (types.length) tips.push("move @types/* to devDependencies: " + types.join(", "));
  return { ok: issues.length === 0, issues, tips, counts: { dependencies: Object.keys(p.dependencies || {}).length, devDependencies: Object.keys(p.devDependencies || {}).length, scripts: Object.keys(sc).length } };
}
function conventionalCommit(a) {
  const TYPES = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"];
  if (a.message) {
    const first = String(a.message).split("\n")[0], m = first.match(/^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/), problems = [];
    if (!m) problems.push("format is type(scope): description");
    else { if (TYPES.indexOf(m[1]) < 0) problems.push("unknown type '" + m[1] + "'; use " + TYPES.join(", ")); if (m[4].length > 72) problems.push("description is " + m[4].length + " chars; keep it under 72"); if (/\.$/.test(m[4])) problems.push("no trailing period"); if (/^[A-Z]/.test(m[4])) problems.push("start the description in lower case"); }
    return { valid: problems.length === 0, problems, parsed: m ? { type: m[1], scope: m[2] || null, breaking: !!m[3], description: m[4] } : null };
  }
  const type = String(a.type || "").toLowerCase(), desc = String(a.description || a.desc || "").trim();
  if (TYPES.indexOf(type) < 0) throw new Error("type must be one of: " + TYPES.join(", "));
  if (!desc) throw new Error("description is required");
  const head = type + (a.scope ? "(" + String(a.scope).trim() + ")" : "") + (a.breaking ? "!" : "") + ": " + desc.charAt(0).toLowerCase() + desc.slice(1).replace(/\.$/, "");
  return { message: head + (a.body ? "\n\n" + String(a.body).trim() : "") + (a.breaking ? "\n\nBREAKING CHANGE: " + String(a.breaking === true ? desc : a.breaking) : ""), length: head.length, bump: a.breaking ? "major" : type === "feat" ? "minor" : /^(fix|perf)$/.test(type) ? "patch" : "none" };
}
function dotenvLint(a) {
  const text = str(a.text || a.code); if (!text.trim()) throw new Error("text is required (paste the .env contents)");
  const seen = {}, issues = [], keys = [];
  text.split("\n").forEach((raw, i) => {
    const l = raw.trim(); if (!l || l[0] === "#") return;
    const m = l.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) { issues.push({ line: i + 1, problem: "not KEY=value" }); return; }
    const k = m[1], v = m[2];
    if (seen[k]) issues.push({ line: i + 1, problem: k + " is already set on line " + seen[k] }); else { seen[k] = i + 1; keys.push(k); }
    if (/\s/.test(v) && !/^(['"]).*\1$/.test(v) && !/\s#/.test(v)) issues.push({ line: i + 1, problem: k + " has spaces; wrap the value in quotes" });
    if (v === "") issues.push({ line: i + 1, problem: k + " is empty" });
    if (/^(changeme|password|secret|test|xxx+|your[_-].*|todo)$/i.test(v.replace(/['"]/g, ""))) issues.push({ line: i + 1, problem: k + " looks like a placeholder" });
    if (!/^[A-Z][A-Z0-9_]*$/.test(k)) issues.push({ line: i + 1, problem: k + " should be UPPER_SNAKE_CASE" });
  });
  return { keys: keys.length, ok: issues.length === 0, issues, example: keys.map((k) => k + "=").join("\n"), tip: "Commit a .env.example with the example above; keep .env in .gitignore. On Cloudflare Workers use wrangler secret put." };
}
async function securityHeaders(a) {
  let u = String(a.url || "").trim(); if (!u) throw new Error("url is required"); if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  const r = await fetch(u, { method: "GET", redirect: "follow", headers: { "user-agent": UA["user-agent"] }, signal: AbortSignal.timeout(15000) });
  const h = (n) => r.headers.get(n);
  const checks = [
    ["strict-transport-security", "forces HTTPS", 2], ["content-security-policy", "blocks injected scripts (XSS)", 3], ["x-content-type-options", "stops MIME sniffing (want nosniff)", 1],
    ["referrer-policy", "limits referrer leakage", 1], ["permissions-policy", "restricts camera, mic, location", 1]
  ];
  const res = checks.map((c) => ({ header: c[0], present: !!h(c[0]), why: c[1], value: h(c[0]) ? String(h(c[0])).slice(0, 120) : null }));
  const frame = !!h("x-frame-options") || /frame-ancestors/i.test(h("content-security-policy") || "");
  res.push({ header: "x-frame-options or CSP frame-ancestors", present: frame, why: "stops clickjacking", value: h("x-frame-options") });
  let score = 0, max = 1; checks.forEach((c, i) => { max += c[2]; if (res[i].present) score += c[2]; }); if (frame) score += 1;
  const leaks = []; if (h("server")) leaks.push("server: " + h("server")); if (h("x-powered-by")) leaks.push("x-powered-by: " + h("x-powered-by"));
  return { url: r.url, status: r.status, score: score + "/" + max, grade: score / max >= 0.85 ? "A" : score / max >= 0.65 ? "B" : score / max >= 0.4 ? "C" : "D", headers: res, info_leaks: leaks, missing: res.filter((x) => !x.present).map((x) => x.header) };
}

// ---------------------------------------------------------------- Self-test: proves the coding tools work in the live runtime
const SELFTESTS = [
  ["semver_bump", { version: "1.2.3", bump: "minor" }, (r) => r.to === "1.3.0"],
  ["semver_bump", { version: "2.0.0-beta.1", bump: "prerelease" }, (r) => r.to === "2.0.0-beta.2"],
  ["gha_workflow", { stack: "python" }, (r) => /actions\/setup-python/.test(r.yaml) && /pytest/.test(r.yaml)],
  ["code_metrics", { language: "javascript", code: "function f(x) {\n  if (x) { return 1; }\n  // note\n  return 2;\n}\n" }, (r) => r.lines >= 5 && r.comment === 1 && r.functions_approx === 1],
  ["secrets_scan", { code: "const k = 'AKIAIOSFODNN7EXAMPLE';" }, (r) => r.clean === false && r.findings.length === 1],
  ["secrets_scan", { code: "const x = 1;" }, (r) => r.clean === true],
  ["package_json_check", { json: "{\"name\":\"x\",\"version\":\"1.0.0\",\"dependencies\":{\"a\":\"*\"}}" }, (r) => r.ok === false && r.issues.some((i) => /unpinned/.test(i))],
  ["conventional_commit", { message: "fix(auth): handle expired token" }, (r) => r.valid === true],
  ["conventional_commit", { message: "Fixed stuff." }, (r) => r.valid === false],
  ["dotenv_lint", { text: "A=1\nA=2" }, (r) => r.ok === false && r.keys === 1],
  ["json_format", { text: "{\"a\":1,\"b\":[1,2]}" }, (r) => !!r]
];
const SELFTESTS_NET = [
  ["github_pr", { repo: "octocat/Hello-World", number: 1 }, (r) => !!r.title && Array.isArray(r.files)],
  ["github_compare", { repo: "octocat/Hello-World", base: "master", head: "test" }, (r) => typeof r.ahead_by === "number"],
  ["github_actions", { repo: "actions/checkout", limit: 2 }, (r) => Array.isArray(r.runs)],
  ["github_search_repos", { query: "cloudflare workers", limit: 2 }, (r) => Array.isArray(r.repos) && r.repos.length > 0],
  ["security_headers", { url: "https://example.com" }, (r) => !!r.score]
];
async function selfTestTools(a) {
  const net = a.network === true || String(a.network) === "true" || String(a.mode) === "network" || String(a.mode) === "all";
  const list = SELFTESTS.concat(net ? SELFTESTS_NET : []);
  const results = [];
  for (const t of list) {
    const t0 = Date.now(); let ok = false, note = "";
    try { const tool = DEVKIT[t[0]]; if (!tool) throw new Error("tool missing"); const r = await tool.run(t[1]); ok = !!t[2](r); if (!ok) note = "unexpected result: " + clip(JSON.stringify(r), 160); }
    catch (e) { note = String(e && e.message || e).slice(0, 160); }
    results.push({ tool: t[0], ok, ms: Date.now() - t0, note: note || undefined });
  }
  const failed = results.filter((x) => !x.ok);
  return { passed: results.length - failed.length, failed: failed.length, total: results.length, ran_network_tests: net, failures: failed, results: results.map((x) => x.tool + (x.ok ? " ok " : " FAIL ") + x.ms + "ms"), tip: net ? undefined : "Pass network: true to also test the live GitHub and website tools." };
}

export const DEVKIT = {
  json_format: { args: "json, mode? (pretty|minify|sort), indent?", desc: "validate + pretty-print, minify or key-sort JSON", run: async (a) => jsonFormat(a) },
  json_repair: { args: "text", desc: "fix broken JSON (comments, trailing commas, single quotes, unquoted keys, Python True/None, unclosed brackets)", run: async (a) => jsonRepair(a) },
  json_to_types: { args: "json, lang (typescript|python|go|rust|java|kotlin|swift|csharp|zod|jsonschema), name?", desc: "generate types/structs/schema from a sample JSON", run: async (a) => jsonToTypes(a) },
  encode_decode: { args: "text, mode (url|urlcomponent|html|base64url|hex|unicode|rot13|binary), decode?", desc: "encode or decode text in many formats", run: async (a) => encodeDecode(a) },
  hmac_sign: { args: "message, key, algo? (sha256|sha1|sha384|sha512)", desc: "HMAC signature in hex + base64 (webhook signature testing)", run: hmacSign },
  jwt_sign: { args: "payload, secret, expires_in?", desc: "make an HS256 JWT for testing (jwt_decode reads one)", run: jwtSign },
  id_gen: { args: "kind (uuid|uuid7|ulid|nanoid|objectid|hex|token), count?, bytes?", desc: "generate unique ids and random tokens", run: async (a) => idGen(a) },
  cron_next: { args: "expr, count?, tz?", desc: "next run times for a 5-field cron expression (UTC), with local time", run: async (a) => cronNext(a) },
  chmod_calc: { args: "mode (755 | rwxr-xr-x)", desc: "unix permissions: octal <-> symbolic, explained", run: async (a) => chmodCalc(a) },
  cidr_calc: { args: "cidr, e.g. 10.0.0.0/24", desc: "IPv4 subnet calculator: netmask, range, host count", run: async (a) => cidrCalc(a) },
  semver_satisfies: { args: "version, range", desc: "does a version satisfy an npm-style range (^1.2.3, ~2.0, >=1 <3, 1.x)", run: async (a) => semverSatisfies(a) },
  contrast_check: { args: "fg, bg (hex)", desc: "WCAG color contrast ratio + AA/AAA pass/fail", run: async (a) => contrastCheck(a) },
  sql_format: { args: "sql", desc: "format SQL: uppercase keywords, one clause per line", run: async (a) => sqlFormat(a) },
  dockerfile_check: { args: "text", desc: "lint a Dockerfile: unpinned images, root user, cache order, secrets, apt mistakes", run: async (a) => dockerfileCheck(a) },
  curl_convert: { args: "curl, to (fetch|python|go|php)", desc: "turn a curl command into fetch / Python requests / Go / PHP code", run: async (a) => curlConvert(a) },
  mime_type: { args: "ext | mime", desc: "file extension <-> MIME type", run: async (a) => mimeType(a) },
  port_info: { args: "port | name", desc: "what runs on a port (22, 5432, 8787...) or which port a service uses", run: async (a) => portInfo(a) },
  markdown_html: { args: "text", desc: "convert Markdown to HTML", run: async (a) => markdownHtml(a) },
  github_tree: { args: "repo, path?, ref?, query?", desc: "list a GitHub repo's files (filter by folder or name) before reading them with github_file", run: githubTree },
  github_commits: { args: "repo, path?, ref?, limit?", desc: "recent commits of a repo or file", run: githubCommits },
  github_issues: { args: "repo, query?, state? (open|closed|all), type? (issue|pr), limit?", desc: "search a repo's issues or pull requests", run: githubIssues },
  github_releases: { args: "repo, limit?", desc: "latest releases and changelogs of a repo", run: githubReleases },
  gitignore_gen: { args: "languages (comma list, e.g. Node,Python)", desc: ".gitignore from GitHub's templates (empty list = available names)", run: gitignoreGen },
  license_text: { args: "license (mit|apache-2.0|gpl-3.0|bsd-3-clause|...), name?, year?", desc: "full license text filled in with your name and year", run: licenseText },
  package_info: { args: "ecosystem (nuget|rubygems|packagist|hex|pub|homebrew), name", desc: "latest version + install command for .NET, Ruby, PHP, Elixir, Dart and Homebrew packages", run: packageInfo },
  npm_deps: { args: "name, version?", desc: "npm package dependencies, peer deps, engines, module type and types entry", run: npmDeps },
  eol_check: { args: "product (python|nodejs|ruby|php|java|go|postgresql|ubuntu|django|react...), limit?", desc: "supported vs end-of-life versions of languages, frameworks and databases", run: eolCheck },
  rfc_lookup: { args: "number, find?", desc: "read an RFC (HTTP, JWT, OAuth, URL...) or search inside it", run: rfcLookup },
  html_validate: { args: "html", desc: "validate HTML with the W3C checker: errors with line numbers", run: htmlValidate },
  openapi_summary: { args: "url", desc: "summarize an OpenAPI/Swagger JSON: endpoints and schemas", run: openapiSummary },
  compiler_explorer: { args: "language, code, mode? (run|asm), compiler?, options?, stdin?", desc: "compile and RUN (or show assembly) in 40+ languages incl. Zig, Haskell, Fortran, Ada, COBOL, D, Nim, OCaml, Odin, Mojo, Dart, Elixir", run: compilerExplorer },
  workers_ai_models: { args: "query? (chat, code, vision, embeddings, image, speech)", desc: "REAL Workers AI model ids with their output shape; never invent a model name", run: async (a) => workersAiModels(a) },
  worker_scaffold: { args: "name?, model?, system?", desc: "verified Cloudflare Worker AI agent: browser chat page on GET, JSON API on POST, valid model, upload metadata and a test checklist", run: async (a) => workerScaffold(a) },
  github_pr: { args: "repo, number, file?", desc: "read a pull request: title, state, stats, changed files, and one file's diff", run: githubPr },
  github_compare: { args: "repo, base, head", desc: "compare two branches, tags or commits: commits ahead/behind and changed files", run: githubCompare },
  github_actions: { args: "repo, branch?, status?, run_id?, limit?", desc: "recent CI runs of a repo, or the failed jobs and steps of one run", run: githubActions },
  github_search_repos: { args: "query, language?, min_stars?, sort? (stars|updated|forks), limit?", desc: "find GitHub repositories and libraries by topic, with stars, license and last push", run: githubSearchRepos },
  code_metrics: { args: "code, language?", desc: "quick code review numbers: lines, comments, functions, branches (complexity), nesting, TODOs", run: async (a) => codeMetrics(a) },
  semver_bump: { args: "version, bump (major|minor|patch|premajor|preminor|prepatch|prerelease), pre?", desc: "next version number plus the tag and npm/git commands", run: async (a) => semverBump(a) },
  gha_workflow: { args: "stack (node|python|go|rust|java|docker), version?, package_manager?", desc: "ready-to-save GitHub Actions CI workflow for a stack", run: async (a) => ghaWorkflow(a) },
  secrets_scan: { args: "code", desc: "scan code, a diff or a config for leaked API keys, tokens, private keys and hardcoded passwords (values are masked)", run: async (a) => secretsScan(a) },
  package_json_check: { args: "json", desc: "lint a package.json: missing fields, unpinned or URL deps, risky install scripts, misplaced @types", run: async (a) => packageJsonCheck(a) },
  conventional_commit: { args: "type, description, scope?, body?, breaking?  OR  message (to validate)", desc: "write or validate a Conventional Commit message and say which semver bump it implies", run: async (a) => conventionalCommit(a) },
  dotenv_lint: { args: "text", desc: "lint .env contents: duplicates, empty or placeholder values, spaces, naming; builds a .env.example", run: async (a) => dotenvLint(a) },
  security_headers: { args: "url", desc: "grade a site's HTTP security headers (HSTS, CSP, nosniff, framing, referrer, permissions) and list what's missing", run: securityHeaders },
  selftest_tools: { args: "network? (true also tests the live GitHub and site tools)", desc: "run built-in checks on the coding tools and report which pass or fail; use after changes or when a tool misbehaves", run: async (a) => selfTestTools(a) },
};

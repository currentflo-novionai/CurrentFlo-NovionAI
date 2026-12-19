// NQL Core v0.1 (2026-12-06): Novion Query Language. A small line-based language that runs every Novion tool:
import { json, err, body, clip, uid, now } from "./util.js";
import { one, run } from "./db.js";
import { chatTurn, resolveModel, defaultModelFor, DEFAULT_MODEL, CLAUDE_DEFAULT } from "./llm.js";
import { TOOLBOX } from "./toolbox.js";
import { DIRECTORY, CATEGORIES } from "./mcp.js";
import { nqlCall, nqlToolDefs } from "./triggerbots.js";

export const NQL_VERSION = "0.1";
export const NQL_SPEC = [
  "NQL Core " + NQL_VERSION + ": one statement per line. A line ending with ':' opens a block; indent the block by 2 spaces.",
  "  # comment",
  "  set name = \"text {var}\" | 42 | [1, 2] | {\"k\": \"v\"} | $other.path",
  "  TOOL arg=\"value\" n=5 -> result        call any Novion tool by name; plain values fill its required args in order",
  "  search \"query\" -> r                   web search   (fetch \"url\", browse \"url\" open pages)",
  "  search_many queries=[\"a\", \"b\"] -> r    fetch_many urls=[...] -> pages   (several at once)",
  "  ask \"question using {r}\" -> answer    ask the AI; {var} inserts a variable",
  "  extract \"fields to pull\" from $page -> data   the AI turns text into JSON (a list or an object)",
  "  save \"Title\" $data as csv|markdown|html|code|json   save a file to the user's Code section",
  "  print \"text {var}\"                    add a line to the output",
  "  each $list as item:      for item in $list:      repeat 3:",
  "  if $x contains \"y\":   elif ...:   else:      (==, !=, >, <, >=, <=, contains, not, and, or)",
  "  parallel:                             run the indented lines at the same time",
  "  bot \"Bot name\" \"task\"                 hand a task to a bot;  newbot \"prompt\" schedule=\"daily\" creates one",
  "  wait 5      stop      return $value",
  "Variables: $input (the task given to the program), $today, $now, $_ (the last result). Paths: $r.results[0].url, $list.length.",
  "Every Novion tool works by name: web, code (run_code), files (create_artifact, read_artifact), the user's computers (device_*), connected apps, custom tools and the ToolBox (calculate, weather, stock_quote, news, ...)."
].join("\n");

class NqlError extends Error { constructor(msg, line) { super((line ? "Line " + line + ": " : "") + msg); this.line = line; } }

function logicalLines(code) {
  const src = String(code || "").replace(/\r/g, "").replace(/\t/g, "  ").split("\n");
  const out = [];
  let buf = null, depth = 0, start = 0, indent = 0;
  for (let i = 0; i < src.length; i++) {
    const line = src[i];
    if (buf === null) {
      if (!line.trim() || /^\s*#/.test(line)) continue;
      buf = line; start = i + 1; indent = line.match(/^ */)[0].length;
    } else buf += "\n" + line;
    depth = bracketDepth(buf);
    if (depth <= 0) { out.push({ text: buf.trim(), indent: indent, line: start }); buf = null; }
  }
  if (buf !== null) throw new NqlError("A bracket or quote is never closed.", start);
  return out;
}
function bracketDepth(s) {
  let d = 0, q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; }
    if (c === "\"" || c === "'") q = c;
    else if (c === "#" && (i === 0 || /\s/.test(s[i - 1])) && d === 0) break;
    else if (c === "{" || c === "[") d++;
    else if (c === "}" || c === "]") d--;
  }
  return q ? 1 : d;
}

function tokenize(s, line) {
  const toks = [];
  let i = 0;
  const n = s.length;
  function readString() {
    const q = s[i]; i++;
    let v = "";
    while (i < n && s[i] !== q) {
      if (s[i] === "\\" && i + 1 < n) { const c = s[i + 1]; v += c === "n" ? "\n" : c === "t" ? "\t" : c; i += 2; continue; }
      v += s[i++];
    }
    if (i >= n) throw new NqlError("A string is never closed.", line);
    i++;
    return v;
  }
  function readBracket() {
    const st = i; let d = 0, q = null;
    for (; i < n; i++) {
      const c = s[i];
      if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; }
      if (c === "\"" || c === "'") q = c;
      else if (c === "{" || c === "[") d++;
      else if (c === "}" || c === "]") { d--; if (d === 0) { i++; break; } }
    }
    return s.slice(st, i);
  }
  function readValue() {
    const c = s[i];
    if (c === "\"" || c === "'") return { t: "str", v: readString() };
    if (c === "{" || c === "[") return { t: "json", v: readBracket() };
    if (c === "$") { i++; const m = s.slice(i).match(/^[A-Za-z_][\w]*(?:\.[\w]+|\[\d+\]|\[-?\d+\])*/); if (!m) throw new NqlError("A $ must be followed by a variable name.", line); i += m[0].length; return { t: "ref", v: m[0] }; }
    const num = s.slice(i).match(/^-?\d+(?:\.\d+)?(?![\w.])/);
    if (num) { i += num[0].length; return { t: "num", v: Number(num[0]) }; }
    const w = s.slice(i).match(/^[A-Za-z_][\w.\-]*/);
    if (w) { i += w[0].length; return { t: "word", v: w[0] }; }
    return null;
  }
  while (i < n) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "#") break;
    if (s.startsWith("->", i)) { toks.push({ t: "arrow" }); i += 2; continue; }
    const op = s.slice(i).match(/^(==|!=|>=|<=|>|<|=|:)/);
    if (op && !(op[1] === ":" && /[\w"']/.test(s[i + 1] || ""))) {
      if (op[1] === ":" && i + 1 < n && s.slice(i + 1).trim()) throw new NqlError("Put the block's lines on new lines under the ':'.", line);
      toks.push({ t: "op", v: op[1] }); i += op[1].length; continue;
    }
    const v = readValue();
    if (!v) throw new NqlError("Unexpected '" + c + "'.", line);
    if (v.t === "word" && s[i] === "=" && s[i + 1] !== "=") {
      i++;
      while (i < n && s[i] === " ") i++;
      const val = readValue();
      if (!val) throw new NqlError("Missing a value after " + v.v + "=", line);
      toks.push({ t: "kv", k: v.v, val: val });
      continue;
    }
    toks.push(v);
  }
  return toks;
}

function parseProgram(code) {
  const lines = logicalLines(code).map((l) => Object.assign(l, { toks: tokenize(l.text, l.line) }));
  let pos = 0;
  function block(indent) {
    const out = [];
    while (pos < lines.length) {
      const l = lines[pos];
      if (l.indent < indent) break;
      if (l.indent > indent) throw new NqlError("This line is indented but nothing above it opens a block (end that line with ':').", l.line);
      pos++;
      const st = { line: l.line, text: l.text, toks: l.toks, body: null };
      const last = l.toks[l.toks.length - 1];
      if (last && last.t === "op" && last.v === ":") {
        st.toks = l.toks.slice(0, -1);
        const next = lines[pos];
        if (!next || next.indent <= indent) throw new NqlError("The block after ':' is empty: indent its lines by 2 spaces.", l.line);
        st.body = block(next.indent);
      }
      out.push(st);
    }
    return out;
  }
  const prog = block(lines.length ? lines[0].indent : 0);
  if (pos < lines.length) throw new NqlError("Indentation does not line up.", lines[pos].line);
  return prog;
}

function getPath(vars, path) {
  const parts = [];
  String(path).replace(/[^.[\]]+|\[(-?\d+)\]/g, (m, idx) => { parts.push(idx != null ? Number(idx) : m); return m; });
  let v = vars[parts[0]];
  for (let k = 1; k < parts.length; k++) {
    if (v == null) return undefined;
    let p = parts[k];
    if (typeof v === "string" && (v[0] === "{" || v[0] === "[")) { try { v = JSON.parse(v); } catch (e) {} }
    if (p === "length" && (Array.isArray(v) || typeof v === "string")) { v = v.length; continue; }
    if (typeof p === "number" && Array.isArray(v) && p < 0) p = v.length + p;
    v = v[p];
  }
  return v;
}
function show(v, max) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  let s; try { s = JSON.stringify(v); } catch (e) { s = String(v); }
  return max ? clip(s, max) : s;
}
function interp(str, vars) {
  return String(str).replace(/\{\{/g, "\u0001").replace(/\}\}/g, "\u0002")
    .replace(/\{([A-Za-z_][\w]*(?:\.[\w]+|\[-?\d+\])*)\}/g, (m, p) => { const v = getPath(vars, p); return v === undefined ? m : show(v, 12000); })
    .replace(/\u0001/g, "{").replace(/\u0002/g, "}");
}
function deepInterp(v, vars) {
  if (typeof v === "string") {
    const whole = v.match(/^\$([A-Za-z_][\w]*(?:\.[\w]+|\[-?\d+\])*)$/);
    if (whole) return getPath(vars, whole[1]);
    return interp(v, vars);
  }
  if (Array.isArray(v)) return v.map((x) => deepInterp(x, vars));
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = deepInterp(v[k], vars); return o; }
  return v;
}
function valueOf(tok, vars, line) {
  if (!tok) return undefined;
  if (tok.t === "str") return interp(tok.v, vars);
  if (tok.t === "num") return tok.v;
  if (tok.t === "ref") return getPath(vars, tok.v);
  if (tok.t === "json") {
    let j;
    try { j = JSON.parse(tok.v); }
    catch (e) { try { j = JSON.parse(tok.v.replace(/'/g, "\"")); } catch (e2) { throw new NqlError("That [ ] or { } value is not valid JSON.", line); } }
    return deepInterp(j, vars);
  }
  if (tok.t === "word") return tok.v === "true" ? true : tok.v === "false" ? false : tok.v === "null" ? null : tok.v;
  throw new NqlError("Expected a value.", line);
}
function maybeJson(v) {
  if (typeof v !== "string") return v;
  const s = v.trim();
  if ((s[0] === "{" && s[s.length - 1] === "}") || (s[0] === "[" && s[s.length - 1] === "]")) { try { return JSON.parse(s); } catch (e) {} }
  return v;
}
function truthy(v) {
  if (v == null || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v).length > 0 && !v.error;
  return true;
}
function evalCond(toks, vars, line) {
  if (!toks.length) throw new NqlError("The condition is empty.", line);
  const split = (arr, word) => { const parts = [[]]; for (const t of arr) { if (t.t === "word" && t.v === word) parts.push([]); else parts[parts.length - 1].push(t); } return parts; };
  const ors = split(toks, "or");
  if (ors.length > 1) return ors.some((p) => evalCond(p, vars, line));
  const ands = split(toks, "and");
  if (ands.length > 1) return ands.every((p) => evalCond(p, vars, line));
  if (toks[0].t === "word" && toks[0].v === "not") return !evalCond(toks.slice(1), vars, line);
  const opIdx = toks.findIndex((t) => (t.t === "op" && /^(==|!=|>=|<=|>|<|=)$/.test(t.v)) || (t.t === "word" && (t.v === "contains" || t.v === "in")));
  if (opIdx < 0) return truthy(valueOf(toks[0], vars, line));
  const a = valueOf(toks[opIdx - 1], vars, line), b = valueOf(toks[opIdx + 1], vars, line), op = toks[opIdx].v;
  if (op === "contains") return Array.isArray(a) ? a.some((x) => show(x).toLowerCase() === show(b).toLowerCase()) : show(a).toLowerCase().indexOf(show(b).toLowerCase()) >= 0;
  if (op === "in") return Array.isArray(b) ? b.some((x) => show(x) === show(a)) : show(b).toLowerCase().indexOf(show(a).toLowerCase()) >= 0;
  if (op === "==" || op === "=") return show(a) === show(b);
  if (op === "!=") return show(a) !== show(b);
  const na = Number(a), nb = Number(b);
  if (op === ">") return na > nb;
  if (op === "<") return na < nb;
  if (op === ">=") return na >= nb;
  return na <= nb;
}
function toCsv(v) {
  let rows = maybeJson(v);
  if (rows && !Array.isArray(rows) && typeof rows === "object") { const arr = Object.values(rows).find((x) => Array.isArray(x)); rows = arr || [rows]; }
  if (!Array.isArray(rows)) return show(v);
  const objs = rows.map((r) => (r && typeof r === "object" && !Array.isArray(r) ? r : { value: r }));
  const cols = [];
  for (const o of objs) for (const k of Object.keys(o)) if (cols.indexOf(k) < 0) cols.push(k);
  const cell = (x) => { const s = show(x); return /[",\n\r]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
  return [cols.join(",")].concat(objs.map((o) => cols.map((c) => cell(o[c])).join(","))).join("\n");
}
function parseAiJson(text) {
  const s = String(text || "").trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
  try { return JSON.parse(s); } catch (e) {}
  const a = s.search(/[[{]/);
  if (a < 0) return s;
  for (let end = s.length; end > a; end--) {
    const c = s[end - 1];
    if (c !== "]" && c !== "}") continue;
    try { return JSON.parse(s.slice(a, end)); } catch (e) {}
  }
  return s;
}
const SAVE_TYPES = { csv: ["code", "csv"], md: ["markdown", null], markdown: ["markdown", null], html: ["html", null], code: ["code", null], json: ["code", "json"], txt: ["markdown", null], text: ["markdown", null], svg: ["svg", null], mermaid: ["mermaid", null], python: ["code", "python"], js: ["code", "javascript"], javascript: ["code", "javascript"] };

export async function runNql(code, deps, opts) {
  opts = opts || {};
  const t0 = Date.now();
  const ctx = { vars: Object.assign({}, opts.vars || {}), out: [], trace: [], files: [], used: new Set(), steps: 0, maxSteps: opts.maxSteps || 300, done: false, ret: undefined, deadline: t0 + (opts.timeoutMs || 12 * 60000) };
  const d = new Date();
  ctx.vars.input = opts.input || "";
  ctx.vars.today = d.toISOString().slice(0, 10);
  ctx.vars.now = d.toISOString();
  let error = null, prog = null;
  try { prog = parseProgram(code); }
  catch (e) { return finish(String(e.message || e)); }
  try { await execBlock(prog, ctx, deps); }
  catch (e) { error = String((e && e.message) || e); }
  return finish(error);
  function finish(errMsg) {
    const vars = {};
    for (const k of Object.keys(ctx.vars)) if (k !== "_") vars[k] = clip(show(ctx.vars[k]), 600);
    return { ok: !errMsg, error: errMsg || null, output: ctx.out, trace: ctx.trace, files: ctx.files, used: [...ctx.used], steps: ctx.steps, vars: vars, result: ctx.ret === undefined ? null : ctx.ret, ms: Date.now() - t0 };
  }
}

async function execBlock(stmts, ctx, deps) {
  for (let k = 0; k < stmts.length; k++) {
    if (ctx.done) return;
    const st = stmts[k];
    const head = st.toks[0];
    const kw = head && head.t === "word" ? head.v.toLowerCase() : "";
    if (kw === "if") {
      const chain = [st];
      while (k + 1 < stmts.length) { const nx = stmts[k + 1].toks[0]; if (nx && nx.t === "word" && (nx.v === "elif" || nx.v === "else")) { chain.push(stmts[++k]); } else break; }
      for (const c of chain) {
        const w = c.toks[0].v;
        if (!c.body) throw new NqlError(w + " needs a block: end the line with ':'.", c.line);
        if (w === "else" || evalCond(c.toks.slice(1), ctx.vars, c.line)) { await execBlock(c.body, ctx, deps); break; }
      }
      continue;
    }
    if (kw === "elif" || kw === "else") throw new NqlError(kw + " must follow an if block.", st.line);
    await execStmt(st, kw, ctx, deps);
  }
}

async function execStmt(st, kw, ctx, deps) {
  const T = st.toks, L = st.line, V = ctx.vars;
  if (Date.now() > ctx.deadline) throw new NqlError("The program ran out of time.", L);
  if (st.body) {
    if (kw === "each" || kw === "for") {
      let listTok, name;
      if (kw === "each") { listTok = T[1]; name = T[2] && T[2].v === "as" && T[3] ? T[3].v : "item"; }
      else { name = T[1] && T[1].v; listTok = T[2] && T[2].v === "in" ? T[3] : null; }
      if (!listTok || !name) throw new NqlError("Write: each $list as item:   or   for item in $list:", L);
      let list = maybeJson(valueOf(listTok, V, L));
      if (typeof list === "string") list = list.split("\n").map((s) => s.trim()).filter(Boolean);
      else if (list && !Array.isArray(list) && typeof list === "object") list = Object.values(list).find((x) => Array.isArray(x)) || Object.values(list);
      if (!Array.isArray(list)) list = list == null ? [] : [list];
      list = list.slice(0, 200);
      for (let i = 0; i < list.length && !ctx.done; i++) { V[name] = list[i]; V.i = i + 1; await execBlock(st.body, ctx, deps); }
      return;
    }
    if (kw === "repeat") {
      const n = Math.max(0, Math.min(100, Number(valueOf(T[1], V, L)) || 0));
      for (let i = 0; i < n && !ctx.done; i++) { V.i = i + 1; await execBlock(st.body, ctx, deps); }
      return;
    }
    if (kw === "parallel") {
      await Promise.all(st.body.map((s) => execBlock([s], ctx, deps)));
      return;
    }
    throw new NqlError("Only each, for, repeat, if, elif, else and parallel open blocks.", L);
  }
  if (kw === "stop") { ctx.done = true; return; }
  if (kw === "return") { ctx.ret = T[1] ? valueOf(T[1], V, L) : null; if (ctx.ret != null) ctx.out.push(show(ctx.ret, 20000)); ctx.done = true; return; }
  if (kw === "print" || kw === "say" || kw === "log") { ctx.out.push(T.slice(1).map((t) => show(valueOf(t, V, L), 20000)).join(" ")); return; }
  if (kw === "wait") { const s = Math.max(0, Math.min(30, Number(valueOf(T[1], V, L)) || 1)); await new Promise((r) => setTimeout(r, s * 1000)); return; }
  if (kw === "set") {
    if (T[1] && T[1].t === "kv") { V[T[1].k] = valueOf(T[1].val, V, L); return; }
    if (!(T[1] && T[1].t === "word" && T[2] && T[2].t === "op" && T[2].v === "=")) throw new NqlError("Write: set name = value", L);
    V[T[1].v] = await valueOrCall(T.slice(3), st, ctx, deps);
    return;
  }
  if (T[0] && T[0].t === "word" && T[1] && T[1].t === "op" && T[1].v === "=") { V[T[0].v] = await valueOrCall(T.slice(2), st, ctx, deps); return; }
  if (T[0] && T[0].t === "kv" && T.length === 1) { V[T[0].k] = valueOf(T[0].val, V, L); return; }
  const ai = T.findIndex((t) => t.t === "arrow");
  const target = ai >= 0 ? (T[ai + 1] && T[ai + 1].v) : null;
  if (ai >= 0 && (!target || T.length > ai + 2)) throw new NqlError("After -> put one variable name.", L);
  const res = await command(ai >= 0 ? T.slice(0, ai) : T, st, ctx, deps);
  V._ = res;
  if (target) V[String(target).replace(/^\$/, "")] = res;
}

async function valueOrCall(toks, st, ctx, deps) {
  if (!toks.length) return null;
  if (toks.length === 1 && toks[0].t !== "word") return valueOf(toks[0], ctx.vars, st.line);
  if (toks[0].t === "word" && (SUGAR[toks[0].v.toLowerCase()] || deps.known(toks[0].v))) return command(toks, st, ctx, deps);
  if (toks.length === 1) return valueOf(toks[0], ctx.vars, st.line);
  return toks.map((t) => show(valueOf(t, ctx.vars, st.line))).join(" ");
}

const SUGAR = {
  search: { tool: "web_search", params: ["query"] },
  fetch: { tool: "web_fetch", params: ["url"] },
  browse: { tool: "browse", params: ["url"] },
  bot: { tool: "run_bot", params: ["bot", "task"] },
  newbot: { tool: "create_bot", params: ["prompt", "name", "schedule"] },
  ask: { special: "ask" },
  extract: { special: "extract" },
  save: { special: "save" }
};

async function command(toks, st, ctx, deps) {
  const L = st.line, V = ctx.vars;
  if (!toks.length || toks[0].t !== "word") throw new NqlError("Start the line with a command or tool name.", L);
  const name = toks[0].v;
  const low = name.toLowerCase();
  const rest = toks.slice(1);
  const pos = [], kv = {};
  let asType = null, fromVal;
  for (let k = 0; k < rest.length; k++) {
    const t = rest[k];
    if (t.t === "kv") { kv[t.k] = valueOf(t.val, V, L); continue; }
    if (t.t === "word" && t.v === "as" && rest[k + 1]) { asType = String(rest[++k].v).toLowerCase(); continue; }
    if (t.t === "word" && t.v === "from" && rest[k + 1]) { fromVal = valueOf(rest[++k], V, L); continue; }
    pos.push(valueOf(t, V, L));
  }
  const sug = SUGAR[low];
  if (sug && sug.special === "ask") {
    const prompt = pos.map((p) => show(p, 40000)).join("\n\n") + (fromVal !== undefined ? "\n\n" + show(fromVal, 40000) : "");
    return step(ctx, st, "ask", { prompt: clip(prompt, 300) }, () => deps.ask(prompt, kv.system ? String(kv.system) : null));
  }
  if (sug && sug.special === "extract") {
    const what = show(pos[0]), src = fromVal !== undefined ? fromVal : pos[1];
    const prompt = "Extract: " + what + "\n\nReturn ONLY valid JSON (a list of objects when there are several items). Use only facts found in the text; leave out what is not there.\n\nTEXT:\n" + show(src, 50000);
    return step(ctx, st, "extract", { what: what }, async () => parseAiJson(await deps.ask(prompt, "You turn text into clean JSON. Reply with JSON only.")));
  }
  if (sug && sug.special === "save") {
    const title = show(pos[0] != null ? pos[0] : kv.title) || "NQL result";
    const content = pos.length > 1 ? pos[1] : kv.content;
    const ty = SAVE_TYPES[asType || String(kv.type || "").toLowerCase()] || (typeof maybeJson(content) === "object" ? SAVE_TYPES.json : SAVE_TYPES.markdown);
    const body0 = ty[1] === "csv" ? toCsv(content) : ty[1] === "json" ? JSON.stringify(maybeJson(content), null, 2) : show(content);
    const args = { title: title, type: ty[0], content: body0 };
    if (ty[1]) args.language = ty[1];
    const r = await step(ctx, st, "create_artifact", args, () => deps.call("create_artifact", args));
    if (r && r.artifact_id) ctx.files.push({ id: r.artifact_id, title: title, type: ty[1] || ty[0] });
    return r;
  }
  const tool = sug ? sug.tool : name;
  let args = Object.assign({}, kv);
  if (pos.length === 1 && pos[0] && typeof pos[0] === "object" && !Array.isArray(pos[0]) && !Object.keys(kv).length) args = pos[0];
  else if (pos.length) {
    const order = (sug && sug.params) || deps.paramOrder(tool) || [];
    if (!order.length && pos.length) throw new NqlError("Give " + tool + " its arguments by name, like key=\"value\".", L);
    pos.forEach((p, k) => { const key = order.filter((o) => !(o in kv))[k]; if (!key) throw new NqlError("Too many values for " + tool + ".", L); args[key] = p; });
  }
  return step(ctx, st, tool, args, () => deps.call(tool, args));
}

async function step(ctx, st, tool, args, fn) {
  if (++ctx.steps > ctx.maxSteps) throw new NqlError("Step limit reached (" + ctx.maxSteps + " tool calls).", st.line);
  const t0 = Date.now();
  let res, bad = false;
  try { res = maybeJson(await fn()); }
  catch (e) { res = { error: String((e && e.message) || e).slice(0, 500) }; }
  if (res && typeof res === "object" && !Array.isArray(res) && res.error) bad = true;
  ctx.used.add(tool);
  if (ctx.trace.length < 60) ctx.trace.push({ line: st.line, tool: tool, code: "L" + st.line + "  " + clip(st.text, 600), args: clip(show(args), 400), out: clip(show(res), 500), err: bad, ms: Date.now() - t0 });
  return res;
}

async function nqlConv(env, user) {
  let c = await one(env, "SELECT id, user_id FROM convs WHERE user_id = ? AND title = 'NQL Core' ORDER BY updated DESC LIMIT 1", user.id).catch(() => null);
  if (c) return c;
  c = { id: uid("cv"), user_id: user.id };
  await run(env, "INSERT INTO convs (id, user_id, project_id, title, model, created, updated, kind) VALUES (?, ?, NULL, ?, ?, ?, ?, NULL)", c.id, user.id, "NQL Core", "nql", now(), now());
  return c;
}
async function aiTarget(env, user) {
  let id = await defaultModelFor(env, user.id).catch(() => null);
  if (!id || id === "auto" || String(id).indexOf("studio:") === 0) id = CLAUDE_DEFAULT;
  try { return await resolveModel(env, user.id, id); } catch (e) { return await resolveModel(env, user.id, DEFAULT_MODEL); }
}
export async function nqlAsk(env, user, prompt, system) {
  const target = await aiTarget(env, user);
  const msgs = [{ role: "system", content: system || "You are the ask step inside an NQL Core program. Answer directly and completely, with no preamble." }, { role: "user", content: clip(String(prompt || ""), 60000) }];
  let r;
  try { r = await chatTurn(env, target, { messages: msgs, max_tokens: 3000, effort: "low", stream: false }); }
  catch (e) { if (target.provider === "workers") throw e; r = await chatTurn(env, await resolveModel(env, user.id, DEFAULT_MODEL), { messages: msgs, max_tokens: 3000, effort: "low", stream: false }); }
  return String((r && r.text) || "").trim();
}
function paramOrderOf(d) {
  const p = (d.parameters && d.parameters.properties) || {}, req = (d.parameters && d.parameters.required) || [];
  return req.concat(Object.keys(p).filter((k) => req.indexOf(k) < 0));
}
export async function runNqlProgram(env, user, conv, code, opts) {
  opts = opts || {};
  const depth = opts.depth || 0;
  const defs = await nqlToolDefs(env, user).catch(() => []);
  const order = {};
  for (const d of defs) order[d.name] = paramOrderOf(d);
  for (const k of Object.keys(TOOLBOX)) order[k] = String(TOOLBOX[k].args || "").split(/[,|]/).map((s) => s.replace(/[?\s]/g, "")).filter(Boolean);
  if (!conv) conv = await nqlConv(env, user);
  const callCtx = { bot: opts.bot ? { id: opts.bot.id, name: opts.bot.name } : { name: "NQL" } };
  const deps = {
    call: (name, args) => {
      if (name === "run_nql") { if (depth >= 2) return Promise.resolve({ error: "NQL programs can nest only 2 levels deep." }); return runNqlProgram(env, user, conv, String((args && args.code) || ""), { input: args && args.input, depth: depth + 1 }).then(summary); }
      return nqlCall(env, user, conv, name, args, callCtx);
    },
    ask: (prompt, system) => nqlAsk(env, user, prompt, system),
    paramOrder: (name) => order[name] || null,
    known: (name) => !!order[name] || name === "run_nql"
  };
  return runNql(code, deps, { input: opts.input || "", maxSteps: opts.maxSteps, timeoutMs: opts.timeoutMs });
}
export function summary(r) {
  return { ok: r.ok, error: r.error, output: clip((r.output || []).join("\n"), 8000), files: r.files, steps: r.steps, result: r.result, trace: (r.trace || []).slice(-12).map((t) => ({ line: t.line, tool: t.tool, out: clip(t.out, 200), err: t.err })) };
}
export function nqlReport(r) {
  const outTxt = (r.output || []).join("\n").trim();
  return (outTxt || (r.ok ? "The NQL program finished (it printed nothing)." : "")) + (r.error ? (outTxt ? "\n\n" : "") + "NQL error: " + r.error : "");
}
export function isNqlText(s) { return /^\s*(NQL\s*:|#!\s*nql\b)/i.test(String(s || "")); }
export function nqlBody(s) { return String(s || "").replace(/^\s*(NQL\s*:|#!\s*nql\b)[ \t]*\r?\n?/i, ""); }

export const NQL_KEYWORDS = [
  { name: "set", syntax: "set name = value", desc: "Store a value in a variable.", example: "set city = \"Portland, OR\"" },
  { name: "print", syntax: "print value ...", desc: "Add a line to the program's output.", example: "print \"Found {top.length} products\"" },
  { name: "search", syntax: "search \"query\" -> r", desc: "Search the web.", example: "search \"best selling sports cards this week\" -> r" },
  { name: "fetch", syntax: "fetch \"url\" -> page", desc: "Read a web page as text.", example: "fetch \"https://example.com\" -> page" },
  { name: "browse", syntax: "browse \"url\" -> page", desc: "Open a page in a real browser (for JavaScript sites).", example: "browse \"https://example.com\" -> page" },
  { name: "ask", syntax: "ask \"prompt {var}\" -> answer", desc: "Ask the AI anything; insert variables with {name}.", example: "ask \"Summarize this in 3 bullets: {page}\" -> summary" },
  { name: "extract", syntax: "extract \"what\" from $value -> data", desc: "Turn messy text into clean JSON with the AI.", example: "extract \"product name, price, url\" from $page -> items" },
  { name: "save", syntax: "save \"Title\" $value as csv", desc: "Save a file to the Code section (csv, markdown, html, code, json).", example: "save \"Top products\" $items as csv" },
  { name: "each", syntax: "each $list as item:", desc: "Loop over a list (also: for item in $list:).", example: "each $items as it:\n  print \"{it.name}: {it.price}\"" },
  { name: "repeat", syntax: "repeat N:", desc: "Run a block N times ($i holds the count).", example: "repeat 3:\n  print \"pass {i}\"" },
  { name: "if", syntax: "if cond: / elif cond: / else:", desc: "Run a block only when a condition holds.", example: "if $r contains \"sold out\":\n  print \"Sold out\"\nelse:\n  print \"In stock\"" },
  { name: "parallel", syntax: "parallel:", desc: "Run the indented lines at the same time.", example: "parallel:\n  search \"AI news\" -> ai\n  search \"card market news\" -> cards" },
  { name: "bot", syntax: "bot \"name\" \"task\"", desc: "Hand a task to one of your bots (runs in the background).", example: "bot \"Morning briefing\" \"Write today's briefing\"" },
  { name: "newbot", syntax: "newbot \"prompt\" schedule=\"daily\"", desc: "Create a new bot from a prompt.", example: "newbot \"Check eBay sold prices for my top 10 cards\" schedule=\"daily\"" },
  { name: "wait", syntax: "wait seconds", desc: "Pause (up to 30 seconds).", example: "wait 2" },
  { name: "stop / return", syntax: "stop | return $value", desc: "End the program early.", example: "if $r.error:\n  stop" }
];
function exampleFor(name, params) {
  const parts = params.filter((p) => p.required).map((p) => p.name + "=" + (p.type === "array" ? "[\"…\"]" : p.type === "object" ? "{}" : p.type === "number" || p.type === "integer" ? "1" : p.type === "boolean" ? "true" : "\"…\""));
  return name + (parts.length ? " " + parts.join(" ") : "") + " -> result";
}
async function directory(env, user) {
  const defs = await nqlToolDefs(env, user).catch(() => []);
  const tools = defs.map((d) => {
    const props = (d.parameters && d.parameters.properties) || {}, req = (d.parameters && d.parameters.required) || [];
    const params = Object.keys(props).map((k) => ({ name: k, type: String((props[k] && props[k].type) || ""), required: req.indexOf(k) >= 0, desc: clip(String((props[k] && props[k].description) || ""), 140) }));
    return { name: d.name, kind: d.kind || d.group || "tool", desc: clip(String(d.description || ""), 420), params: params, example: exampleFor(d.name, params) };
  }).filter((t) => t.name !== "toolbox");
  const toolbox = Object.keys(TOOLBOX).map((k) => {
    const args = String(TOOLBOX[k].args || "").split(/[,|]/).map((s) => s.trim()).filter(Boolean);
    return { name: k, kind: "toolbox", desc: String(TOOLBOX[k].desc || ""), params: args.map((a) => ({ name: a.replace(/\?/g, ""), type: "string", required: a.indexOf("?") < 0, desc: "" })), example: k + " " + args.filter((a) => a.indexOf("?") < 0).map((a) => a.replace(/\?/g, "") + "=\"…\"").join(" ") + " -> result" };
  });
  const mine = new Set(defs.filter((d) => String(d.kind || "").indexOf("app · ") === 0).map((d) => String(d.kind).slice(6).toLowerCase()));
  const connectors = DIRECTORY.map((c) => ({ name: c.name, key: c.key, kind: "connector", cat: c.cat, desc: String(c.desc || ""), connected: mine.has(String(c.name).toLowerCase()) }));
  return { version: NQL_VERSION, spec: NQL_SPEC, keywords: NQL_KEYWORDS, tools: tools, toolbox: toolbox, connectors: connectors, categories: CATEGORIES, counts: { keywords: NQL_KEYWORDS.length, tools: tools.length, toolbox: toolbox.length, connectors: connectors.length } };
}
export async function nqlWrite(env, user, prompt, code) {
  const defs = await nqlToolDefs(env, user).catch(() => []);
  const list = defs.filter((d) => d.name !== "toolbox").map((d) => d.name + ": " + clip(String(d.description || "").replace(/\s+/g, " "), 90)).join("\n");
  const tb = Object.keys(TOOLBOX).map((k) => k + " (" + TOOLBOX[k].args + ")").join(", ");
  const sys = "You write NQL Core programs for Novion. Reply with ONLY the program: no explanation and no code fences.\n\n" + NQL_SPEC +
    "\n\nRules: call tools by their exact names with key=\"value\" arguments; use search_many / fetch_many or a parallel: block when steps are independent; use extract to turn pages into data; print the useful results and save files the user will want (reports as markdown, tables as csv). Keep it short and readable, with a # comment on top saying what it does.\n\nTOOLS:\n" + list + "\n\nTOOLBOX tools (call by name): " + tb;
  const ask = (code && code.trim() ? "Current program:\n" + clip(code, 8000) + "\n\nChange it to do this: " : "Write a program that does this: ") + String(prompt || "");
  const out = await nqlAsk(env, user, ask, sys);
  return out.replace(/^\x60\x60\x60(?:nql)?\s*\n?/i, "").replace(/\n?\x60\x60\x60\s*$/, "").trim();
}

export async function nqlRoutes(env, req, path, user) {
  const m = req.method;
  if (path === "/api/nql/directory" && m === "GET") return json(await directory(env, user));
  if (path === "/api/nql/spec" && m === "GET") return json({ version: NQL_VERSION, spec: NQL_SPEC, keywords: NQL_KEYWORDS });
  if (user.guest) return err("Sign in to run NQL.", 403);
  if (path === "/api/nql/run" && m === "POST") {
    const b = await body(req);
    const code = String(b.code || "");
    if (!code.trim()) return err("Write a program first.", 400);
    if (code.length > 50000) return err("That program is too long (50,000 characters max).", 400);
    return json(await runNqlProgram(env, user, null, code, { input: String(b.input || ""), timeoutMs: 5 * 60000 }));
  }
  if (path === "/api/nql/write" && m === "POST") {
    const b = await body(req);
    if (!String(b.prompt || "").trim()) return err("Describe what the program should do.", 400);
    return json({ code: await nqlWrite(env, user, String(b.prompt), String(b.code || "")) });
  }
  return err("Not found", 404);
}

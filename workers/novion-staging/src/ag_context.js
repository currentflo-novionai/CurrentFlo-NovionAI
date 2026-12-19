// Split out of agent.js. Behaviour unchanged.
import { clip } from "./util.js";
import { CTX_SOFT } from "./ag_limits.js";
import { history } from "./ag_chatdata.js";

export function compact(messages, hard) {
  const size = () => messages.reduce((n, m) => n + String(m.content || "").length + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0), 0);
  if (!hard && size() < CTX_SOFT) return false;
  const toolIdx = messages.map((m, i) => (m.role === "tool" ? i : -1)).filter((i) => i >= 0);
  const keep = hard ? 1 : 3;
  for (const i of toolIdx.slice(0, Math.max(0, toolIdx.length - keep))) {
    const c = String(messages[i].content || "");
    if (c.length > 1500) messages[i] = Object.assign({}, messages[i], { content: clip(c, hard ? 600 : 1500) });
  }
  for (let i = 1; i < messages.length - 2; i++) {
    const m = messages[i];
    if (m.role === "assistant" && m.tool_calls) {
      m.tool_calls = m.tool_calls.map((tc) => {
        const a = tc.function && tc.function.arguments;
        if (a && a.length > 2000) return Object.assign({}, tc, { function: { name: tc.function.name, arguments: JSON.stringify({ _note: "large arguments omitted from history (" + a.length + " chars)" }) } });
        return tc;
      });
    } else if (hard && m.role !== "tool" && String(m.content || "").length > 6000) messages[i] = Object.assign({}, m, { content: clip(m.content, 6000) });
  }
  if (hard && String(messages[0].content).length > 40000) messages[0] = Object.assign({}, messages[0], { content: clip(messages[0].content, 40000) });
  return true;
}

export const CONTEXT_ERR = /context|too (large|long)|413|maximum.*(token|length)|token limit|input.*(long|large)|5021|payload/i;

// Main entry: returns an SSE Response and does the work in the background.

const ESSENTIAL_TOOLS = new Set(["update_task", "request_tool", "toolbox", "web_search", "web_fetch", "create_artifact", "build_tool", "capability_review", "schedule_task", "load_tools"]);

export function shrinkTools(tools, wanted) {
  const keep = [], conn = [], other = [];
  for (const t of tools) {
    if (ESSENTIAL_TOOLS.has(t.name) || (wanted && wanted.has(t.name))) keep.push(t);
    else if (/^c_/.test(t.name)) conn.push(t);
    else other.push(t);
  }
  return keep.concat(conn.slice(0, 5), other.slice(0, 2)).map((t) => (t.name === "toolbox" ? t : { name: t.name, description: String(t.description || "").slice(0, /^c_/.test(t.name) ? 450 : 260), parameters: t.parameters }));
}

// Starts (once per user message) the durable background job that keeps this work going without the browser.

export function groqView(msgs) {
  if (!Array.isArray(msgs) || !msgs.length) return null;
  const mid = (s, n) => (s.length > n ? s.slice(0, Math.floor(n * 0.55)) + "\n…\n" + s.slice(-Math.floor(n * 0.45)) : s);
  const sys = msgs[0].role === "system" ? Object.assign({}, msgs[0], { content: mid(String(msgs[0].content || ""), 5200) }) : null;
  const rest = sys ? msgs.slice(1) : msgs.slice();
  const fit = (n, toolClip, textClip) => {
    let s = Math.max(0, rest.length - n);
    while (s < rest.length && rest[s].role === "tool") s++;
    const part = rest.slice(s).map((m) => {
      if (m.role === "tool") return Object.assign({}, m, { content: clip(String(m.content || ""), toolClip) });
      let o = m;
      if (typeof m.content === "string" && m.content.length > textClip) o = Object.assign({}, o, { content: clip(m.content, textClip) });
      if (m.tool_calls) o = Object.assign({}, o, { tool_calls: m.tool_calls.map((tc) => { const a = tc.function && tc.function.arguments; return a && a.length > 1200 ? Object.assign({}, tc, { function: { name: tc.function.name, arguments: JSON.stringify({ _note: "long arguments omitted (" + a.length + " chars)" }) } }) : tc; }) });
      return o;
    });
    return (sys ? [sys] : []).concat(part);
  };
  for (const [n, tc, xc] of [[14, 1500, 3000], [8, 900, 1800], [4, 500, 1000]]) { const v = fit(n, tc, xc); if (JSON.stringify(v).length / 3.6 < 3600) return v; }
  return fit(2, 400, 800);
}

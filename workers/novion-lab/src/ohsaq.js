// OHSAQ loop: Observe, Hypothesize, Synthesize, Act, Question.
// Observe, Hypothesize and Synthesize run before the tools, and the Act section steers the tool loop.
// Question runs after the answer and lists what is still uncertain or what Novion should ask the user.

export const OHSAQ_PLAN = [
  "You run the first three steps of the OHSAQ loop for the user's latest message, before any tools are used.",
  "OBSERVE: the facts you already have from the conversation, attachments and memory, and what is missing.",
  "HYPOTHESES: two or three possible readings of what the user needs, each with a one-line reason.",
  "SYNTHESIS: the most likely reading, and why.",
  "ACT: the concrete steps to take now (which tools to use and in what order, and what to produce). Keep it under 8 lines.",
  "Reply with exactly four labelled sections, in this order: OBSERVE:, HYPOTHESES:, SYNTHESIS:, ACT:. Keep each section brief.",
].join("\n");

export const OHSAQ_QUESTION = [
  "You are the Question step of the OHSAQ loop. Review the answer against the user's request.",
  "Find up to three things that are still uncertain or unverified, or that the user should decide, and at most one question the user should answer next.",
  "Return only JSON in this form: {\"questions\": [\"...\"]}. Return an empty list if the answer fully addresses the request.",
].join("\n");

// Splits the plan reply into { OBSERVE, HYPOTHESES, SYNTHESIS, ACT }.
export function parseOhsaq(text) {
  const out = {};
  let key = null;
  for (const line of String(text || "").split("\n")) {
    const m = line.match(/^\s*\**\s*(OBSERVE|HYPOTHESES|SYNTHESIS|ACT)\s*\**\s*:\s*\**\s*(.*)$/i);
    if (m) { key = m[1].toUpperCase(); out[key] = m[2] || ""; continue; }
    if (key && line.trim()) out[key] += (out[key] ? "\n" : "") + line.trim();
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim().slice(0, 1200);
  return out;
}

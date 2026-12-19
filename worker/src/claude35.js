// Novion 1.2.0 (v35): small habits that make a long job read the way Claude's does.
// 1. An approved plan becomes the task list: the steps the user said yes to are the steps Novion ticks off.
// 2. (engine.js, effort.js) The review checks the request without growing it, and the reply ends with one summary.
// House rule: no template literals.

// The steps of the plan shown in the last reply, read back from the history text that planText33 wrote.
export function planSteps35(text) {
  const s = typeof text === "string" ? text : "";
  const a = s.lastIndexOf("[Plan shown to the user for approval]");
  if (a < 0) return [];
  const z = s.indexOf("[If the user approves", a);
  if (z < 0) return [];
  const out = [];
  for (const line of s.slice(a, z).split("\n")) {
    const m = /^(\d{1,2})\. (.+)$/.exec(line.trim());
    if (m && m[2].trim()) out.push(m[2].replace(/\s+/g, " ").trim());
    if (out.length >= 15) break;
  }
  return out;
}

export const APPROVED_NOTE35 = "## Approved plan\nThe user answered the plan you showed. Its steps are already in your task list, with the first one in progress: work through them in order with your tools, and send the whole list with todo_write each time you finish a step (mark it completed and the next one in_progress). If the user asked for a change to the plan, change the list first. Do not show the plan again and do not ask whether to start.";

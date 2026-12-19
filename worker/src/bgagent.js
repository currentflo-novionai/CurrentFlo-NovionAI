// Full-autonomy background agent. Every multi-step job (and every scheduled automation) gets a durable Cloudflare Workflow
// that keeps running slice after slice on Cloudflare's servers until the plan is finished, whether or not the browser is open
// or the phone is locked. Each slice is a Workflow step, so it gets its own CPU budget and automatic retries. When the chat
// is open, the browser runs the slices live and this job just watches; the moment the browser goes away, it takes over.
// The user's Stop button ends it.
import { WorkflowEntrypoint } from "cloudflare:workers";
import { parse } from "./util.js";
import { one, run } from "./db.js";
import { runTurn } from "./agent.js";

const POLL_MS = 12000;

export class AgentWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const p = Object.assign({}, (event && event.payload) || {});
    if (p.bot_run_id) return { done: true, removed: "bots" }; // v30: Bots are removed; a bot run still in the queue ends here
    if (p.automation_id) {
      const started = await step.do("start automation", { retries: { limit: 1, delay: "30 seconds" }, timeout: "10 minutes" }, async () => startAutomation(this.env, p.automation_id));
      if (!started || !started.conv_id) return { done: true, automation: p.automation_id };
      p.user_id = started.user_id; p.conv_id = started.conv_id;
    }
    for (let i = 0; i < 150; i++) {
      const r = await step.do("slice " + i, { retries: { limit: 2, delay: "15 seconds", backoff: "linear" }, timeout: "10 minutes" }, async () => bgSlice(this.env, p.user_id, p.conv_id));
      if (r.done) return { steps: i + 1, done: true };
      if (r.waitMs > 0) await step.sleep("wait " + i, Math.min(Math.round(r.waitMs), 600000));
      // One working slice per workflow run: Cloudflare counts outbound requests for the whole run, so the next
      // slice starts in a fresh workflow with its own allowance. If that can't start, the cron trigger resumes it.
      if (r.ran) {
        const nx = await step.do("next " + i, async () => { try { await this.env.AGENT_WF.create({ id: "nv-" + p.conv_id + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), params: { user_id: p.user_id, conv_id: p.conv_id } }); return { ok: true }; } catch (e) { return { ok: false, e: String(e && e.message || e).slice(0, 200) }; } });
        return { steps: i + 1, done: false, handedOff: nx.ok };
      }
    }
    return { done: false };
  }
}

async function stoppedFlag(env, convId) {
  return one(env, "SELECT at FROM stop_flags WHERE conv_id = ?", convId).catch(() => null);
}

export async function bgSlice(env, userId, convId) {
  if (await stoppedFlag(env, convId)) return { done: true, stopped: true };
  const row = await one(env, "SELECT data FROM work_state WHERE conv_id = ? AND user_id = ?", convId, userId);
  const st = parse(row && row.data, {});
  const res = st.resume;
  if (!res) return { done: true };
  const t = Date.now();
  if (res.at > t) return { done: false, waitMs: res.owner ? Math.min(res.at - t, POLL_MS) : res.at - t + 200 };
  const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", userId);
  if (!user) return { done: true };
  st.resume = { at: t + 150000, msg_id: res.msg_id || null, owner: "bg" };
  await run(env, "UPDATE work_state SET data = ? WHERE conv_id = ?", JSON.stringify(st), convId);
  const out = { closed: false, send() { return Promise.resolve(); }, close() {} };
  await runTurn(env, user, { conv_id: convId, regenerate: true, resume: true, msg_id: res.msg_id, claimed: true, background: true }, out);
  const after = parse(((await one(env, "SELECT data FROM work_state WHERE conv_id = ?", convId)) || {}).data, {});
  if (!after.resume) return { done: true, ran: true };
  return { done: false, ran: true, waitMs: Math.max(0, after.resume.at - Date.now()) };
}

// Runs the first slice of a scheduled automation; the workflow then carries the job to completion.
export async function startAutomation(env, id) {
  const a = await one(env, "SELECT * FROM automations WHERE id = ?", id);
  if (!a || !a.enabled) return null;
  const user = await one(env, "SELECT id, email, name, guest FROM users WHERE id = ?", a.user_id);
  if (!user) return null;
  let convId = null, status = "ok";
  const out = { closed: false, send(e) { if (e.type === "conv") convId = e.id; if (e.type === "error") status = "error: " + String(e.error).slice(0, 200); return Promise.resolve(); }, close() {} };
  try { await runTurn(env, user, { text: "[Scheduled: " + a.name + "] " + a.prompt, automation: true, background: true }, out); }
  catch (e) { status = "error: " + String(e && e.message || e).slice(0, 200); }
  await run(env, "UPDATE automations SET last_run = ?, last_conv_id = ?, last_status = ? WHERE id = ?", Date.now(), convId, status, a.id);
  return convId ? { conv_id: convId, user_id: user.id } : null;
}

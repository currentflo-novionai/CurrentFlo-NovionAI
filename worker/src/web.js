// Novion Web: a cloud browser with Novion built in. Pages load in Cloudflare's headless Chrome through the browse tool,
// which respects robots.txt, refuses to type into password or card fields and doesn't get around robot checks.
// House rule: no template literals.
import { json, err, body } from "./util.js";
import { one, run } from "./db.js";
import { runBuiltin } from "./builtins.js";

const PER_HOUR = 60;
export async function webRoutes(env, req, path, user) {
  if (user.guest) return err("Create an account to use Novion Web.", 401);
  if (req.method !== "POST") return err("Use POST", 405);
  const b = await body(req);
  await run(env, "CREATE TABLE IF NOT EXISTS web_hits (user_id TEXT, ts INTEGER)");
  if (Math.random() < 0.05) await run(env, "DELETE FROM web_hits WHERE ts < ?", Date.now() - 86400000).catch(() => {});
  const n = await one(env, "SELECT COUNT(*) AS n FROM web_hits WHERE user_id = ? AND ts > ?", user.id, Date.now() - 3600000);
  if (n && n.n >= PER_HOUR) return err("Novion Web limit: " + PER_HOUR + " pages an hour. Try again a little later.", 429);
  await run(env, "INSERT INTO web_hits (user_id, ts) VALUES (?, ?)", user.id, Date.now());
  if (path === "/api/web/search") {
    const q = String(b.q || "").trim().slice(0, 300);
    if (!q) return err("Type something to search for.", 400);
    try { const r = await runBuiltin(env, user, null, "web_search", { query: q }); return json({ results: (r && r.output) || [] }); }
    catch (e) { return err("Search didn't work: " + (e.message || e), 502); }
  }
  if (path === "/api/web/open") {
    const actions = Array.isArray(b.actions) ? b.actions.slice(0, 6) : [];
    try {
      const r = await runBuiltin(env, user, null, "browse", { url: String(b.url || "").slice(0, 2000), actions: actions, screenshot: true });
      return json({ page: (r && r.output) || {}, shot: (r && r.ui && r.ui.image) || null });
    } catch (e) { return err(e.message || "Couldn't open that page.", 400); }
  }
  return err("Not found", 404);
}

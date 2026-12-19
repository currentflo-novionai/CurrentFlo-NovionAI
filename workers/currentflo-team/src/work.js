// Employee features: profiles, tasks, announcements, notifications and search.
const STATUSES = ["todo", "doing", "done"];
const dateOk = (v) => (v === "" || v === null || v === undefined ? "" : /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function workRoutes({ bad, text, optional, log, need, all, one, run, q, tell, RANK }) {
  async function notify(c, ids, what, link) {
    const to = [...new Set(ids.map(Number))].filter((x) => x && x !== c.user.id);
    if (!to.length) return;
    const at = Date.now();
    for (let i = 0; i < to.length; i += 50) await c.env.DB.batch(to.slice(i, i + 50).map((u) => q(c, "INSERT INTO notices (user_id, text, link, at) VALUES (?,?,?,?)", u, c.user.name + " " + what, link, at)));
    tell(c, { type: "notice", to });
  }
  const person = async (c, id) => { if (!id) return null; const u = await one(c, "SELECT id, name FROM users WHERE id = ? AND active = 1", Number(id)); if (!u) bad("That person wasn't found."); return u; };
  const taskSql = "SELECT t.*, a.name AS assignee_name, b.name AS by_name FROM tasks t LEFT JOIN users a ON a.id = t.assignee LEFT JOIN users b ON b.id = t.created_by";
  const taskInput = (b, partial) => {
    const o = {};
    if (!partial || b.title !== undefined) o.title = text(b.title, "Title", 140);
    if (!partial || b.notes !== undefined) o.notes = optional(b.notes, "Notes", 4000);
    if (!partial || b.due !== undefined) { o.due = dateOk(b.due); if (o.due === null) bad("Pick a due date from the calendar."); }
    if (!partial || b.priority !== undefined) { o.priority = Number(b.priority ?? 1); if (![0, 1, 2].includes(o.priority)) bad("Pick a priority."); }
    if (!partial || b.status !== undefined) { o.status = b.status || "todo"; if (!STATUSES.includes(o.status)) bad("Pick a status."); }
    return o;
  };

  return [
    // Profile
    ["PATCH", "/api/profile", "viewer", async (c, b) => {
      await run(c, "UPDATE users SET name = ?, title = ?, dept = ?, phone = ?, bio = ? WHERE id = ?", text(b.name, "Name", 60), optional(b.title, "Job title", 80), optional(b.dept, "Department", 60), optional(b.phone, "Phone", 30), optional(b.bio, "About you", 500), c.user.id);
      return { ok: true };
    }],
    ["POST", "/api/sessions/others", "viewer", async (c) => {
      const r = await run(c, "DELETE FROM sessions WHERE user_id = ? AND token <> ?", c.user.id, c.user.token);
      return { ended: r.changes };
    }],
    ["PATCH", "/api/people/(\\d+)", "admin", async (c, b, id) => {
      const u = await need(c, "That person", "SELECT * FROM users WHERE id = ?", id);
      if (u.id !== c.user.id && RANK[u.role] >= RANK[c.user.role]) bad("You can't change someone with the same or higher role.", 403);
      await run(c, "UPDATE users SET title = ?, dept = ? WHERE id = ?", optional(b.title, "Job title", 80), optional(b.dept, "Department", 60), id);
      return { ok: true };
    }],

    // Home: the parts of the dashboard that are about you
    ["GET", "/api/dash", "viewer", async (c) => {
      const today = new Date().toISOString().slice(0, 10);
      const [mine, counts, news] = await Promise.all([
        all(c, taskSql + " WHERE t.assignee = ? AND t.status <> 'done' ORDER BY (t.due = ''), t.due, t.priority DESC, t.id LIMIT 6", c.user.id),
        one(c, "SELECT (SELECT COUNT(*) FROM tasks WHERE assignee = ?1 AND status <> 'done') AS open, (SELECT COUNT(*) FROM tasks WHERE assignee = ?1 AND status <> 'done' AND due <> '' AND due < ?2) AS late, (SELECT COUNT(*) FROM tasks WHERE status = 'done' AND done_at > ?3) AS done_week", c.user.id, today, Date.now() - 7 * 864e5),
        all(c, "SELECT n.id, n.title, n.body, n.pinned, n.at, u.name AS who, n.user_id FROM announcements n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.pinned DESC, n.id DESC LIMIT 3"),
      ]);
      return { mine, ...counts, news };
    }],

    // Tasks
    ["GET", "/api/tasks", "viewer", async (c) => {
      const w = c.url.searchParams.get("who"), cut = Date.now() - 30 * 864e5;
      const where = w === "me" ? "t.assignee = " + c.user.id : w === "by" ? "t.created_by = " + c.user.id : "1";
      return all(c, taskSql + " WHERE " + where + " AND (t.status <> 'done' OR t.done_at > ?) ORDER BY t.priority DESC, (t.due = ''), t.due, t.id DESC LIMIT 300", cut);
    }],
    ["POST", "/api/tasks", "developer", async (c, b) => {
      const t = taskInput(b), who = await person(c, b.assignee), now = Date.now();
      const r = await run(c, "INSERT INTO tasks (title, notes, status, priority, assignee, due, created_by, at, updated, done_at) VALUES (?,?,?,?,?,?,?,?,?,?)", t.title, t.notes, t.status, t.priority, who ? who.id : null, t.due, c.user.id, now, now, t.status === "done" ? now : null);
      if (who) await notify(c, [who.id], "gave you a task: " + t.title, "tasks");
      await log(c, "added the task " + t.title, "tasks");
      tell(c, { type: "tasks" });
      return { id: r.last_row_id };
    }],
    ["PATCH", "/api/tasks/(\\d+)", "viewer", async (c, b, id) => {
      const old = await need(c, "That task", "SELECT * FROM tasks WHERE id = ?", id);
      const mineToRun = old.assignee === c.user.id, made = old.created_by === c.user.id, boss = RANK[c.user.role] >= 2;
      if (!mineToRun && !made && !boss) bad("Only the person it's assigned to, whoever made it, or an admin can change this task.", 403);
      const onlyStatus = Object.keys(b).every((k) => k === "status");
      if (!onlyStatus && (RANK[c.user.role] < 1 || (!made && !boss && !mineToRun))) bad("You can only move this task.", 403);
      const t = taskInput(b, true), sets = [], vals = [];
      for (const k of Object.keys(t)) { sets.push(k + " = ?"); vals.push(t[k]); }
      let who;
      if (b.assignee !== undefined) { who = await person(c, b.assignee); sets.push("assignee = ?"); vals.push(who ? who.id : null); }
      if (t.status) { sets.push("done_at = ?"); vals.push(t.status === "done" ? (old.status === "done" ? old.done_at : Date.now()) : null); }
      if (!sets.length) return { ok: true };
      await run(c, "UPDATE tasks SET " + sets.join(", ") + ", updated = ? WHERE id = ?", ...vals, Date.now(), id);
      if (who && who.id !== old.assignee) await notify(c, [who.id], "gave you a task: " + (t.title || old.title), "tasks");
      if (t.status === "done" && old.status !== "done") { await notify(c, [old.created_by], "finished " + old.title, "tasks"); await log(c, "finished the task " + old.title, "tasks"); }
      tell(c, { type: "tasks" });
      return { ok: true };
    }],
    ["DELETE", "/api/tasks/(\\d+)", "developer", async (c, b, id) => {
      const t = await need(c, "That task", "SELECT * FROM tasks WHERE id = ?", id);
      if (t.created_by !== c.user.id && RANK[c.user.role] < 2) bad("Only whoever made this task or an admin can delete it.", 403);
      await run(c, "DELETE FROM tasks WHERE id = ?", id);
      tell(c, { type: "tasks" });
      return { ok: true };
    }],

    // Announcements
    ["GET", "/api/news", "viewer", (c) => all(c, "SELECT n.id, n.title, n.body, n.pinned, n.at, n.user_id, u.name AS who FROM announcements n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.pinned DESC, n.id DESC LIMIT 50")],
    ["POST", "/api/news", "admin", async (c, b) => {
      const t = text(b.title, "Headline", 120), body = text(b.body, "Message", 4000);
      const r = await run(c, "INSERT INTO announcements (title, body, pinned, user_id, at) VALUES (?,?,?,?,?)", t, body, b.pinned ? 1 : 0, c.user.id, Date.now());
      await notify(c, (await all(c, "SELECT id FROM users WHERE active = 1")).map((u) => u.id), "posted an announcement: " + t, "news");
      await log(c, "posted the announcement " + t, "news");
      return { id: r.last_row_id };
    }],
    ["PATCH", "/api/news/(\\d+)", "admin", async (c, b, id) => { await need(c, "That announcement", "SELECT id FROM announcements WHERE id = ?", id); await run(c, "UPDATE announcements SET pinned = ? WHERE id = ?", b.pinned ? 1 : 0, id); return { ok: true }; }],
    ["DELETE", "/api/news/(\\d+)", "admin", async (c, b, id) => { await run(c, "DELETE FROM announcements WHERE id = ?", id); return { ok: true }; }],

    // Notifications
    ["GET", "/api/notices", "viewer", async (c) => {
      const seen = (await one(c, "SELECT seen_at FROM users WHERE id = ?", c.user.id)).seen_at;
      const items = await all(c, "SELECT id, text, link, at FROM notices WHERE user_id = ? ORDER BY id DESC LIMIT 30", c.user.id);
      const unread = (await one(c, "SELECT COUNT(*) AS n FROM notices WHERE user_id = ? AND at > ?", c.user.id, seen)).n;
      if (Math.random() < 0.05) await run(c, "DELETE FROM notices WHERE at < ?", Date.now() - 90 * 864e5);
      return { items, unread, seen };
    }],
    ["POST", "/api/notices/seen", "viewer", async (c) => { await run(c, "UPDATE users SET seen_at = ? WHERE id = ?", Date.now(), c.user.id); return { ok: true }; }],

    // Search across the workspace
    ["GET", "/api/search", "viewer", async (c) => {
      const s = String(c.url.searchParams.get("q") || "").trim().toLowerCase().slice(0, 80);
      if (s.length < 2) return { results: [] };
      const look = (sql) => all(c, sql + " LIMIT 5", s);
      const [p, u, m, f, ch, t] = await Promise.all([
        look("SELECT id, name, about AS sub FROM projects WHERE instr(lower(name), ?)"),
        look("SELECT id, name, COALESCE(NULLIF(title, ''), role) AS sub FROM users WHERE active = 1 AND instr(lower(name || ' ' || title || ' ' || dept || ' ' || email), ?)"),
        look("SELECT id, name, about AS sub FROM models WHERE instr(lower(name), ?)"),
        look("SELECT id, name, folder AS sub FROM files WHERE ready = 1 AND instr(lower(name), ?)"),
        look("SELECT id, name, '' AS sub FROM channels WHERE instr(lower(name), ?)"),
        look("SELECT id, title AS name, status AS sub FROM tasks WHERE instr(lower(title), ?)"),
      ]);
      const tag = (kind, link, rows) => rows.map((r) => ({ kind, link: link(r), name: r.name, sub: r.sub || "" }));
      return { results: [...tag("Project", (r) => "code/" + r.id, p), ...tag("Person", (r) => "team/" + r.id, u), ...tag("Model", (r) => "models/" + r.id, m), ...tag("Task", () => "tasks", t), ...tag("Channel", (r) => "chat/" + r.id, ch), ...tag("File", () => "files", f)] };
    }],
  ];
}

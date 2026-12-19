// Novion data controls. Works directly on the live brain database, so changes here are what Novion uses.
// Bindings: BRAIN (D1 currentflo-brain), CONSOLE (D1, read only: api_chats), LIB (Vectorize novion-library), AI
const OWN = 9e12; // passages written by the team get ids from here up; lower ids are Wikipedia page ids
const LIB_MAX = 13000; // the free search index holds about 13,000 passages
const TOPICS = ["CurrentFlo and Novion", "Markets and economics", "Coding and tech", "Business and sales", "General knowledge"];
const PAIRABLE = ["api_chats", "inf_memories", "nova_thoughts"];
const PAGE = 50;

// Same clean-up the brain applies: keys, passwords and card or ID numbers never reach a training set.
export const scrub = (s) => String(s ?? "")
  .replace(/\b(sk|pk|rk|gsk|nv|nvn|xai|ghp|gho|whsec|AIza|AKIA)[-_]?[A-Za-z0-9_\-]{14,}/g, "[key]")
  .replace(/\bBearer\s+[A-Za-z0-9._\-]{12,}/gi, "Bearer [key]")
  .replace(/\b(password|passcode|secret|token|api[_ ]?key)(\s*(is|[:=])\s*)\S{6,}/gi, "$1$2[hidden]")
  .replace(/\b(?:\d[ -]?){13,19}\b/g, "[number]")
  .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[number]");

export function novionRoutes({ bad, text, optional, log, need, batches }) {
  const bq = (c, sql, ...a) => c.env.BRAIN.prepare(sql).bind(...a);
  const ball = async (c, sql, ...a) => (await bq(c, sql, ...a).all()).results;
  const owner = (c) => c.user.role === "owner";
  const guard = (fn) => (c, ...a) => { if (!owner(c) && !c.user.data) bad("Ask the owner to give you access to Novion's data.", 403); return fn(c, ...a); };
  // Staff only ever see projects the owner has shared. The owner sees all of them.
  const seen = (c, col = "project") => (owner(c) ? "1" : col + " IN (SELECT project FROM data_controls WHERE shared = 1)");
  const canSee = async (c, project) => { if (!owner(c) && !(await bq(c, "SELECT 1 AS x FROM data_controls WHERE project = ? AND shared = 1", project).first())) bad("That data isn't shared with staff.", 403); };
  const ids = (b) => { const l = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger) : []; if (!l.length) bad("Pick at least one item."); if (l.length > PAGE) bad("Pick up to " + PAGE + " items at a time."); return l; };
  const low = (s) => String(s || "").slice(0, 100).toLowerCase();
  const before = (c) => Number(c.url.searchParams.get("before")) || Number.MAX_SAFE_INTEGER;
  const param = (c, k) => c.url.searchParams.get(k) || "";

  // Turns question-and-answer records into pairs. API chats are read in full, because the brain only keeps a shortened copy.
  async function toPairs(c, rows) {
    const chat = rows.filter((r) => r.source === "api_chats").map((r) => r.src_id), full = new Map();
    if (chat.length) {
      const got = await c.env.CONSOLE.prepare("SELECT c.id, c.reply, (SELECT json_extract(j.value, '$.content') FROM json_each(c.messages) j WHERE json_extract(j.value, '$.role') = 'user' ORDER BY j.key DESC LIMIT 1) AS q FROM api_chats c WHERE c.id IN (" + chat.map(() => "?").join(",") + ")").bind(...chat).all();
      for (const r of got.results) full.set(r.id, [r.q, r.reply]);
    }
    return rows.map((r) => {
      if (r.source === "api_chats") return full.get(r.src_id) || null;
      const m = PAIRABLE.includes(r.source) && r.text.match(/^Q: ([\s\S]*?) A: ([\s\S]+)$/);
      return m ? [m[1], m[2]] : null;
    }).map((p) => (p && p[0] && p[1] ? [scrub(p[0]).trim(), scrub(p[1]).trim()] : null));
  }
  async function addPairs(c, dataset, pairs) {
    await need(c, "That training set", "SELECT id FROM datasets WHERE id = ?", dataset);
    const n = (await c.env.DB.prepare("SELECT COUNT(*) AS n FROM pairs WHERE dataset_id = ?").bind(dataset).first()).n;
    const good = []; let skipped = 0; const had = new Set();
    for (const p of pairs) { if (!p || !p[0] || !p[1] || p[0].length > 4000 || p[1].length > 4000 || had.has(p[0])) { skipped++; continue; } had.add(p[0]); good.push(p); }
    if (n + good.length > 5000) bad("That training set is full. It can hold 5,000 pairs.");
    const res = []; for (let i = 0; i < good.length; i += 50) res.push(...await c.env.DB.batch(good.slice(i, i + 50).map((p) => c.env.DB.prepare("INSERT INTO pairs (dataset_id, q, a) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM pairs WHERE dataset_id = ?1 AND q = ?2)").bind(dataset, p[0], p[1]))));
    const added = res.reduce((s, r) => s + r.meta.changes, 0);
    return { added, skipped: skipped + good.length - added };
  }
  async function embed(c, title, body) {
    try { return (await c.env.AI.run("@cf/baai/bge-small-en-v1.5", { text: [(title + ". " + body).slice(0, 1500)] })).data[0]; }
    catch (e) { console.error("embed", e); bad("The library couldn't index that right now. Try again in a minute.", 502); }
  }
  const passage = (b) => ({ title: text(b.title, "Title", 150), body: scrub(text(b.text, "Text", 1500, 40)), topic: TOPICS.includes(b.topic) ? b.topic : TOPICS[0] });

  return [
    ["GET", "/api/novion", async (c) => {
      const [projects, n, runs, out] = await Promise.all([
        ball(c, "SELECT e.project, COUNT(*) AS items, SUM(e.thought) AS studied, MAX(e.added) AS latest, COALESCE(d.paused, 0) AS paused, COALESCE(d.shared, 0) AS shared, GROUP_CONCAT(DISTINCT e.kind) AS kinds FROM events e LEFT JOIN data_controls d ON d.project = e.project WHERE " + seen(c, "e.project") + " GROUP BY e.project ORDER BY items DESC"),
        bq(c, "SELECT COUNT(*) AS library, (SELECT COUNT(*) FROM library WHERE id >= ?) AS own FROM library", OWN).first(),
        ball(c, "SELECT ts FROM runs WHERE kind = 'think' AND ok = 1 ORDER BY id DESC LIMIT 1"),
        ball(c, "SELECT e.project, COUNT(*) AS n FROM excluded x CROSS JOIN events e ON e.id = x.event_id GROUP BY e.project"),
      ]);
      for (const p of projects) p.left_out = (out.find((x) => x.project === p.project) || { n: 0 }).n;
      return { projects, library: n.library, own: n.own, max: LIB_MAX, topics: TOPICS, studied: runs[0] ? runs[0].ts : null };
    }],
    ["POST", "/api/novion/project", async (c, b) => {
      const p = text(b.project, "Project", 100); await canSee(c, p);
      if (!(await bq(c, "SELECT 1 AS x FROM events WHERE project = ? LIMIT 1", p).first())) bad("That project wasn't found.", 404);
      if (b.shared !== undefined) {
        if (!owner(c)) bad("Only the owner can choose what staff see.", 403);
        await bq(c, "INSERT INTO data_controls (project, shared) VALUES (?1, ?2) ON CONFLICT(project) DO UPDATE SET shared = ?2", p, b.shared ? 1 : 0).run();
        await log(c, (b.shared ? "shared " : "stopped sharing ") + p + " data with staff", "data");
      }
      if (b.paused !== undefined) {
        await bq(c, "INSERT INTO data_controls (project, paused) VALUES (?1, ?2) ON CONFLICT(project) DO UPDATE SET paused = ?2", p, b.paused ? 1 : 0).run();
        await log(c, (b.paused ? "paused" : "turned on") + " learning from " + p, "data");
      }
      return { ok: true };
    }],

    // Library: what Novion looks up when it answers people
    ["GET", "/api/novion/library", async (c) => {
      const s = param(c, "q"), t = param(c, "topic");
      return ball(c, "SELECT id, topic, title, text, added, id >= " + OWN + " AS own FROM library WHERE id < ? AND (? = '' OR topic = ?) AND (? = '' OR instr(lower(title), ?) OR instr(lower(text), ?)) ORDER BY id DESC LIMIT " + PAGE, before(c), t, t, s, low(s), low(s));
    }],
    ["POST", "/api/novion/library", async (c, b) => {
      const p = passage(b), n = (await bq(c, "SELECT COUNT(*) AS n FROM library").first()).n;
      if (n >= LIB_MAX) bad("The library is full. Remove an article you don't need, then add this one.", 413);
      const id = OWN + Date.now() * 4 % 1e12 + Math.floor(Math.random() * 4), v = await embed(c, p.title, p.body);
      await bq(c, "INSERT INTO library (id, topic, title, text, added) VALUES (?,?,?,?,?)", id, p.topic, p.title, p.body, Date.now()).run();
      try { await c.env.LIB.upsert([{ id: String(id), values: v }]); } catch (e) { console.error("index", e); await bq(c, "DELETE FROM library WHERE id = ?", id).run(); bad("The library couldn't index that right now. Try again in a minute.", 502); }
      await log(c, "added " + p.title + " to Novion's library", "data");
      return { id };
    }],
    ["PATCH", "/api/novion/library/(\\d+)", async (c, b, id) => {
      if (id < OWN) bad("Wikipedia articles can't be edited, because Novion credits them to Wikipedia. Remove it and add your own instead.");
      const p = passage(b), v = await embed(c, p.title, p.body);
      if (!(await bq(c, "UPDATE library SET topic = ?, title = ?, text = ? WHERE id = ?", p.topic, p.title, p.body, id).run()).meta.changes) bad("That article wasn't found.", 404);
      await c.env.LIB.upsert([{ id: String(id), values: v }]);
      await log(c, "updated " + p.title + " in Novion's library", "data");
      return { ok: true };
    }],
    ["DELETE", "/api/novion/library/(\\d+)", async (c, b, id) => {
      const r = await bq(c, "DELETE FROM library WHERE id = ? RETURNING title", id).first();
      if (!r) bad("That article wasn't found.", 404);
      await c.env.LIB.deleteByIds([String(id)]);
      await log(c, "removed " + r.title + " from Novion's library", "data");
      return { ok: true };
    }],

    // Collected items: what the brain studies
    ["GET", "/api/novion/items", async (c) => {
      const p = param(c, "project"), s = param(c, "q"), out = param(c, "out");
      if (p) await canSee(c, p);
      return ball(c, "SELECT e.id, e.project, e.kind, e.source IN ('" + PAIRABLE.join("','") + "') AS pair, e.text, e.added, e.thought, x.event_id IS NOT NULL AS out FROM events e LEFT JOIN excluded x ON x.event_id = e.id WHERE e.id < ? AND (? = '' OR e.project = ?) AND (? = '' OR instr(lower(e.text), ?)) AND (? = '' OR x.event_id IS NOT NULL) AND " + seen(c, "e.project") + " ORDER BY e.id DESC LIMIT " + PAGE, before(c), p, p, s, low(s), out);
    }],
    ["POST", "/api/novion/items/out", async (c, b) => {
      const l = ids(b), marks = l.map(() => "?").join(","), now = Date.now();
      const ok = (await ball(c, "SELECT id FROM events WHERE id IN (" + marks + ") AND " + seen(c), ...l)).map((r) => r.id);
      if (!ok.length) bad("Those items weren't found.", 404);
      const m = ok.map(() => "?").join(",");
      if (b.out) await c.env.BRAIN.batch([
        bq(c, "INSERT OR IGNORE INTO excluded (event_id, was, at) SELECT id, thought, " + now + " FROM events WHERE id IN (" + m + ")", ...ok),
        bq(c, "UPDATE events SET thought = 1 WHERE id IN (" + m + ")", ...ok)]);
      else await c.env.BRAIN.batch([
        bq(c, "UPDATE events SET thought = (SELECT was FROM excluded WHERE event_id = events.id) WHERE id IN (SELECT event_id FROM excluded WHERE event_id IN (" + m + "))", ...ok),
        bq(c, "DELETE FROM excluded WHERE event_id IN (" + m + ")", ...ok)]);
      await log(c, (b.out ? "left out " : "put back ") + ok.length + (ok.length === 1 ? " item" : " items") + " of Novion's data", "data");
      return { changed: ok.length };
    }],
    ["POST", "/api/novion/items/to-set", async (c, b) => {
      const l = ids(b);
      const rows = await ball(c, "SELECT source, src_id, text FROM events WHERE id IN (" + l.map(() => "?").join(",") + ") AND id NOT IN (SELECT event_id FROM excluded) AND " + seen(c), ...l);
      const r = await addPairs(c, Number(b.dataset), await toPairs(c, rows));
      r.skipped += l.length - rows.length;
      if (r.added) await log(c, "added " + r.added + " Novion chats to a training set", "models");
      return r;
    }],
    // One page of a bulk import. The dashboard calls this until it has enough pairs or runs out.
    ["POST", "/api/novion/import", async (c, b) => {
      const p = text(b.project, "Project", 100); await canSee(c, p);
      const s = optional(b.q, "Search", 100);
      const rows = await ball(c, "SELECT id, source, src_id, text FROM events WHERE project = ? AND source IN ('" + PAIRABLE.join("','") + "') AND id < ? AND (? = '' OR instr(lower(text), ?)) AND id NOT IN (SELECT event_id FROM excluded) ORDER BY id DESC LIMIT " + PAGE, p, Number(b.before) || Number.MAX_SAFE_INTEGER, s, low(s));
      if (!rows.length) return { added: 0, skipped: 0, next: null };
      // Automated jobs send raw data instead of a question, which makes poor training pairs.
      const pairs = (await toPairs(c, rows)).map((x) => (x && /^[{[]/.test(x[0]) ? null : x));
      const r = await addPairs(c, Number(b.dataset), pairs);
      return { ...r, next: rows.length < PAGE ? null : rows[rows.length - 1].id };
    }],

    // What the brain has learned
    ["GET", "/api/novion/learned", async (c) => {
      const p = param(c, "project"), s = param(c, "q"), off = param(c, "off");
      if (p) await canSee(c, p);
      return ball(c, "SELECT id, project, content, confidence, hits, active, updated FROM memories WHERE id < ? AND active = ? AND (? = '' OR project = ?) AND (? = '' OR instr(lower(content), ?)) AND " + seen(c) + " ORDER BY id DESC LIMIT " + PAGE, before(c), off ? 0 : 1, p, p, s, low(s));
    }],
    ["POST", "/api/novion/learned", async (c, b) => {
      const p = text(b.project, "Project", 100); await canSee(c, p);
      const t = scrub(text(b.content, "Fact", 500)), now = Date.now();
      await bq(c, "INSERT INTO memories (project, content, confidence, created, updated) VALUES (?,?,1,?,?) ON CONFLICT(project, content) DO UPDATE SET active = 1, confidence = 1, updated = excluded.updated", p, t, now, now).run();
      await log(c, "taught the Novion brain a fact about " + p, "data");
      return { ok: true };
    }],
    ["PATCH", "/api/novion/learned/(\\d+)", async (c, b, id) => {
      const m = await bq(c, "SELECT project FROM memories WHERE id = ?", id).first();
      if (!m) bad("That fact wasn't found.", 404);
      await canSee(c, m.project);
      if (b.content !== undefined) {
        try { await bq(c, "UPDATE memories SET content = ?, confidence = 1, updated = ? WHERE id = ?", scrub(text(b.content, "Fact", 500)), Date.now(), id).run(); }
        catch (e) { if (/UNIQUE/i.test(String(e))) bad("The brain already knows that.", 409); throw e; }
      }
      if (b.active !== undefined) await bq(c, "UPDATE memories SET active = ?, updated = ? WHERE id = ?", b.active ? 1 : 0, Date.now(), id).run();
      await log(c, "corrected what the Novion brain knows about " + m.project, "data");
      return { ok: true };
    }],
  ].map(([m, p, fn]) => [m, p, "developer", guard(fn)]);
}

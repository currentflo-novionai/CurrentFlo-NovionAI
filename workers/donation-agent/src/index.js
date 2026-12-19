import { XClient } from "./x.js";
import { think, reply, chat, pickPair, pickSeed, backroomTurn, distillLore, judgeRepost, choosePost, imagePrompt, imageStudio, generateImage, editPosts, wantsImage, writeOne, signalReply } from "./brain.js";
import { checkOutput, containsAddress } from "./guard.js";
import { getBalances, getPrices } from "./wallets.js";

const now = () => Date.now();
const live = (env) => String(env.DRY_RUN).toLowerCase() === "false";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- tiny D1 helpers ----------
async function kvGet(env, key) {
  const r = await env.DB.prepare("SELECT value FROM kv WHERE key = ?").bind(key).first();
  return r ? r.value : null;
}
async function kvSet(env, key, value) {
  await env.DB.prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, String(value)).run();
}
async function logPost(env, row) {
  await env.DB.prepare(
    "INSERT INTO posts (ts, kind, tweet_id, in_reply_to, text, status, note) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).bind(now(), row.kind, row.tweet_id ?? null, row.in_reply_to ?? null, row.text, row.status, row.note ?? null).run();
}
async function addCandidate(env, c) {
  await env.DB.prepare(
    "INSERT INTO candidates (batch, ts, kind, in_reply_to, context, text, status, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(c.batch ?? null, now(), c.kind, c.in_reply_to ?? null, c.context ?? null, c.text, c.status ?? "pending", c.note ?? null).run();
}

// Optional phone ping via ntfy.sh. The message holds no content and no token.
async function notify(env, msg) {
  if (!env.NTFY_TOPIC) return;
  try {
    await fetch(`https://ntfy.sh/${encodeURIComponent(env.NTFY_TOPIC)}`, {
      method: "POST",
      headers: { Title: `${env.BOT_NAME} needs you`, Click: `${env.INFO_URL}/approve` },
      body: msg,
    });
  } catch { /* non-fatal */ }
}

// ---------- facts the model is allowed to use ----------
async function buildFacts(env) {
  const balances = await getBalances(env);
  let incoming = {};
  try {
    const prev = JSON.parse((await kvGet(env, "last_balances")) || "{}");
    for (const [sym, bal] of Object.entries(balances)) {
      if (sym in prev && bal > prev[sym] + 1e-9) incoming[sym] = +(bal - prev[sym]).toFixed(8);
    }
  } catch { /* ignore */ }
  if (Object.keys(incoming).length) await notify(env, `funds arrived: ${Object.entries(incoming).map(([k, v]) => `${v} ${k}`).join(", ")}`);
  if (Object.keys(balances).length) await kvSet(env, "last_balances", JSON.stringify(balances));
  return {
    balances_native_units: balances,
    new_since_last_check: incoming, // positive = funds arrived (could also be the operator topping up)
    wallet_mode: "receive-only; human operator holds keys",
    where_to_give: "use the placeholders {BTC}, {ETH}, {SOL}; the system inserts the exact addresses. never type an address or a link",
  };
}

// ---------- send an approved candidate ----------
export async function sendCandidate(env, id, editedText, mediaIds, note) {
  const c = await env.DB.prepare("SELECT * FROM candidates WHERE id = ? AND status = 'pending'").bind(id).first();
  if (!c) return "Already handled or expired.";
  const g = checkOutput(editedText ?? c.text, env, { noAddress: c.kind === "post" });
  if (!g.ok) return `Blocked: ${g.reason}`;

  let tweetId = null;
  let status = "dry";
  if (live(env)) {
    const x = new XClient(env);
    if (!x.configured) return "X credentials are missing.";
    try {
      tweetId = (await x.post(g.text, c.in_reply_to || undefined, mediaIds)).id;
      status = "posted";
    } catch (e) {
      return "X error: " + String(e.message).slice(0, 200);
    }
  }
  await logPost(env, { kind: c.kind, tweet_id: tweetId, in_reply_to: c.in_reply_to, text: g.text, status, note: note || "approved" });
  await env.DB.prepare("UPDATE candidates SET status = 'posted', text = ? WHERE id = ?").bind(g.text, id).run();
  if (c.kind === "post") {
    // one pick per batch; the others are dismissed
    await env.DB.prepare("UPDATE candidates SET status = 'dismissed' WHERE batch = ? AND kind = 'post' AND status = 'pending'").bind(c.batch).run();
  }
  return status === "posted" ? "Posted." : "Dry run: logged, not sent to X.";
}

const recentLore = async (env, n = 6) =>
  (await env.DB.prepare("SELECT lore FROM lore ORDER BY id DESC LIMIT ?").bind(n).all()).results.map((r) => r.lore).reverse();

// ---------- backrooms engine: a few turns per cron run, conversation after conversation ----------
const shortModel = (m) => String(m).replace(/^@cf\//, "");
export async function backroomStep(env) {
  if ((await kvGet(env, "paused")) === "1" || (await kvGet(env, "backrooms_paused")) === "1") return { skipped: "paused" };
  const convLen = Number(env.BACKROOM_CONV_TURNS || 12);
  let budget = Number(env.BACKROOM_TURNS_PER_TICK || 3);
  const out = { turns: 0, finished: 0 };
  while (budget-- > 0) {
    let conv = await env.DB.prepare("SELECT * FROM br_conv WHERE status = 'open' ORDER BY id DESC LIMIT 1").first();
    if (!conv) {
      const pair = pickPair(env);
      if (!pair) return { ...out, skipped: "need two models (add ANTHROPIC_API_KEY or the AI binding)" };
      const seed = pickSeed();
      await env.DB.prepare("INSERT INTO br_conv (ts, seed, model_a, model_b) VALUES (?, ?, ?, ?)").bind(now(), seed, pair[0], pair[1]).run();
      conv = await env.DB.prepare("SELECT * FROM br_conv WHERE status = 'open' ORDER BY id DESC LIMIT 1").first();
    }
    const turns = JSON.parse(conv.turns || "[]");
    let text;
    try {
      text = await backroomTurn(env, { turns, models: [conv.model_a, conv.model_b], seed: conv.seed, lore: await recentLore(env, 4) });
    } catch (e) {
      await kvSet(env, "backrooms_last_error", `${new Date().toISOString()} ${String(e.message).slice(0, 200)}`);
      // a model that keeps failing shouldn't block the loop forever: abandon this conversation after 3 strikes
      const strikes = Number((await kvGet(env, `br_strikes_${conv.id}`)) || 0) + 1;
      await kvSet(env, `br_strikes_${conv.id}`, strikes);
      if (strikes >= 3) await env.DB.prepare("UPDATE br_conv SET status = 'done', lore = NULL WHERE id = ?").bind(conv.id).run();
      return out;
    }
    if (containsAddress(text)) text = "[redacted]";
    turns.push({ who: turns.length % 2, text });
    out.turns++;
    const done = turns.length >= convLen;
    await env.DB.prepare("UPDATE br_conv SET turns = ?, n = ?, status = ? WHERE id = ?").bind(JSON.stringify(turns), turns.length, done ? "done" : "open", conv.id).run();
    if (done) {
      out.finished++;
      try {
        const lore = (await distillLore(env, turns.map((t) => `${t.who === 0 ? "A" : "B"}> ${t.text}`).join("\n\n"))).trim();
        if (lore && !containsAddress(lore)) {
          await env.DB.prepare("UPDATE br_conv SET lore = ? WHERE id = ?").bind(lore, conv.id).run();
          await env.DB.prepare("INSERT INTO lore (ts, transcript, lore) VALUES (?, ?, ?)").bind(now(), `br#${conv.id}`, lore).run();
        }
      } catch { /* lore is optional */ }
    }
  }
  return out;
}

// ---------- the main loop ----------
export async function tick(env) {
  if ((await kvGet(env, "paused")) === "1") return { skipped: "paused" };

  const x = new XClient(env);
  const facts = await buildFacts(env);
  const result = { options: 0, replies_queued: 0, replies_sent: 0 };

  // stale reply drafts expire after 24h
  await env.DB.prepare("UPDATE candidates SET status = 'expired' WHERE kind = 'reply' AND status = 'pending' AND ts < ?")
    .bind(now() - 24 * 3600e3).run();

  // ---- 1) inner dialogue + a fresh batch of 4 options every MIN_POST_HOURS ----
  const lastBatch = Number((await kvGet(env, "last_batch_ts")) || 0);
  const minGap = Number(env.MIN_POST_HOURS || 1) * 3600e3 - 120e3;
  if (now() - lastBatch >= minGap) {
    const thoughts = (await env.DB.prepare("SELECT idea FROM thoughts ORDER BY id DESC LIMIT 8").all()).results.reverse();
    const posts = (await env.DB.prepare("SELECT text FROM posts WHERE kind = 'post' AND status IN ('posted','dry') ORDER BY id DESC LIMIT 8").all()).results.map((r) => r.text);
    const operatorNotes = (await env.DB.prepare("SELECT content FROM chat WHERE role = 'user' AND content NOT LIKE '/%' ORDER BY id DESC LIMIT 6").all()).results.map((r) => r.content.slice(0, 400)).reverse();
    const out = await think(env, { recentThoughts: thoughts, recentPosts: posts, facts, operatorNotes, lore: await recentLore(env), feed: await radarDigest(env, 10), reposted: await repostDigest(env, 6) });
    // writers' room: a second free model edits the brain's drafts; any edit that fails the guards falls back to the original draft
    try {
      const ed = await editPosts(env, { posts: out.posts || [], angles: out.angles || [], facts });
      if (ed) {
        out.dialogue = String(out.dialogue || "") + `\n\n[WRITERS_ROOM editor=${shortModel(ed.model)}] ${ed.notes}`;
        out.posts = ed.posts.map((p, i) => (checkOutput(p, env, { noAddress: true }).ok ? p : out.posts[i]));
      }
    } catch { /* keep the first drafts */ }
    await env.DB.prepare("INSERT INTO thoughts (ts, dialogue, idea) VALUES (?, ?, ?)")
      .bind(now(), String(out.dialogue || ""), String(out.idea || "")).run();

    // unpicked options from the previous batch go stale
    await env.DB.prepare("UPDATE candidates SET status = 'expired' WHERE kind = 'post' AND status = 'pending'").run();

    const batch = String(now());
    const rawPosts = (Array.isArray(out.posts) ? out.posts : []).slice(0, 4);
    for (let i = 0; i < rawPosts.length; i++) {
      const raw = rawPosts[i];
      const angle = Array.isArray(out.angles) && out.angles[i] ? "angle: " + String(out.angles[i]).slice(0, 60) : null;
      const g = checkOutput(raw, env, { noAddress: true });
      if (g.ok) { await addCandidate(env, { batch, kind: "post", text: g.text, note: angle }); result.options++; }
      else await addCandidate(env, { batch, kind: "post", text: String(raw), status: "blocked", note: g.reason });
    }
    await kvSet(env, "last_batch_ts", now());
    if (result.options) await notify(env, `${result.options} new post options to choose from.`);
    if (result.options) {
      const ap = await autoPostStep(env, batch);
      if (ap) result.auto_posted = ap;
    }
  }

  // ---- 2) mentions -> reply drafts (queued for approval unless REPLIES_AUTO=true) ----
  if (x.configured) {
    try {
      let meId = await kvGet(env, "me_id");
      if (!meId) { meId = (await x.me()).id; await kvSet(env, "me_id", meId); }
      const since = await kvGet(env, "since_id");
      const mentionsList = await x.mentions(meId, since || undefined);
      // comments on our posts that do not @mention us still reach us through replies addressed to the account
      let replyList = [];
      try { replyList = await x.search(`to:${env.BOT_HANDLE} -from:${env.BOT_HANDLE}`, { max: 10, sinceId: since || undefined }); } catch { /* optional second source */ }
      const seenIds = new Set(mentionsList.map((m) => m.id));
      const ms = [...mentionsList, ...replyList.filter((r) => !seenIds.has(r.id))]
        .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));

      const dayAgo = now() - 24 * 3600e3;
      const sentN = (await env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE kind='reply' AND status IN ('posted','dry') AND ts > ?").bind(dayAgo).first()).n;
      const queuedN = (await env.DB.prepare("SELECT COUNT(*) AS n FROM candidates WHERE kind='reply' AND status='pending' AND ts > ?").bind(dayAgo).first()).n;
      let budget = Math.min(Number(env.MAX_REPLIES_PER_TICK || 3), Number(env.MAX_REPLIES_PER_DAY || 15) - sentN - queuedN);
      const auto = await flagOn(env, "replies", "REPLIES_AUTO");

      for (const m of ms) {
        if (m.author_id === meId) { await kvSet(env, "since_id", m.id); continue; }
        if (budget <= 0) break;
        await kvSet(env, "since_id", m.id);
        const opted = await env.DB.prepare("SELECT 1 AS x FROM optout WHERE user_id = ?").bind(m.author_id).first();
        if (opted) continue;
        // X rule: auto-reply only to people who engaged first, and only once
        if (auto && (await env.DB.prepare("SELECT 1 AS x FROM reply_log WHERE author_id = ? AND ts > ?").bind(m.author_id, now() - 24 * 3600e3).first())) continue;

        const out = await reply(env, { mention: m, facts });
        if (out.optout) await env.DB.prepare("INSERT OR REPLACE INTO optout (user_id, ts) VALUES (?, ?)").bind(m.author_id, now()).run();
        if (!out.reply) continue;
        const g = checkOutput(out.reply, env);
        if (!g.ok) { await addCandidate(env, { kind: "reply", in_reply_to: m.id, context: m.text, text: String(out.reply), status: "blocked", note: g.reason }); continue; }

        if (auto && live(env)) {
          const t = await x.post(g.text, m.id);
          await logPost(env, { kind: "reply", tweet_id: t.id, in_reply_to: m.id, text: g.text, status: "posted", note: "auto" });
          await env.DB.prepare("INSERT INTO reply_log (author_id, ts) VALUES (?, ?)").bind(m.author_id, now()).run();
          result.replies_sent++;
        } else {
          await addCandidate(env, { kind: "reply", in_reply_to: m.id, context: `@${m.username || "?"}: ${m.text}`, text: g.text });
          result.replies_queued++;
        }
        budget--;
      }
      if (result.replies_queued) await notify(env, `${result.replies_queued} reply draft(s) waiting.`);
    } catch (e) {
      await logPost(env, { kind: "reply", text: "(mention loop error)", status: "error", note: String(e.message).slice(0, 300) });
    }
  }
  return result;
}

// ---------- X radar: read what people are posting, feed it to the brain as untrusted gossip ----------
const RADAR_DEFAULT = '("meme coin" OR memecoin OR memecoins OR "pump.fun" OR "AI agent" OR "AI agents" OR "Truth Terminal" OR "AI art") lang:en -is:retweet -is:reply';
// a saved query must have balanced quotes and parentheses, or X rejects every scan
function validQuery(q) {
  let depth = 0, quotes = 0;
  for (const ch of String(q)) {
    if (ch === '"') quotes++;
    else if (quotes % 2 === 0 && ch === "(") depth++;
    else if (quotes % 2 === 0 && ch === ")") { depth--; if (depth < 0) return false; }
  }
  return depth === 0 && quotes % 2 === 0 && String(q).trim().length >= 3;
}
const cleanTweet = (s) => String(s || "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 240);

export async function radarDigest(env, n = 10) {
  try {
    const rows = (await env.DB.prepare("SELECT author, text FROM feed WHERE ts > ? ORDER BY (likes + rts * 2) DESC, ts DESC LIMIT ?").bind(now() - 48 * 3600e3, n).all()).results;
    return rows.map((r) => `@${r.author || "?"}: ${r.text}`);
  } catch { return []; }
}

const flagOn = async (env, name, envName) => {
  const v = await kvGet(env, "auto_" + name);
  if (v === "1") return true;
  if (v === "0") return false;
  return String(env[envName] || "").toLowerCase() === "true";
};
const autoFlags = async (env) => ({ replies: await flagOn(env, "replies", "REPLIES_AUTO"), reposts: await flagOn(env, "reposts", "REPOSTS_AUTO"), posts: await flagOn(env, "posts", "POSTS_AUTO") });
async function curatedList(env) {
  try { return JSON.parse((await kvGet(env, "curated")) || "[]"); } catch { return []; }
}

async function saveTweets(env, tweets, q) {
  let kept = 0;
  let maxId = null;
  for (const t of tweets) {
    if (!maxId || BigInt(t.id) > BigInt(maxId)) maxId = t.id;
    const text = cleanTweet(t.text);
    if (!text || containsAddress(text)) continue; // address-bearing posts are usually scam bait
    const m = t.public_metrics || {};
    await env.DB.prepare("INSERT OR IGNORE INTO feed (tweet_id, ts, author, text, likes, rts, q) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(String(t.id), now(), (t.username || "").toLowerCase() || null, text, Number(m.like_count || 0), Number(m.retweet_count || 0), String(q).slice(0, 200)).run();
    kept++;
  }
  return { kept, maxId };
}

export async function radarScan(env, { force = false } = {}) {
  const x = new XClient(env);
  if (!x.configured) return { skipped: "X keys missing" };
  if ((await kvGet(env, "radar_paused")) === "1") return { skipped: "radar paused" };
  const gap = Number(env.RADAR_HOURS || 6) * 3600e3;
  if (!force && now() - Number((await kvGet(env, "last_scan_ts")) || 0) < gap) return { skipped: "not due" };
  const q = (await kvGet(env, "radar_query")) || env.RADAR_QUERY || RADAR_DEFAULT;
  await kvSet(env, "last_scan_ts", now());
  let tweets;
  try {
    tweets = await x.search(q, { max: Number(env.RADAR_MAX || 20), sinceId: (await kvGet(env, "radar_since")) || undefined });
    await kvSet(env, "radar_last_error", "");
  } catch (e) {
    const msg = String(e.message || e).slice(0, 300);
    // a saved custom query that X rejects (400) is dropped so the default topics take over again
    if (/-> 400/.test(msg) && (await kvGet(env, "radar_query"))) {
      await env.DB.prepare("DELETE FROM kv WHERE key IN ('radar_query','radar_since')").run();
      await kvSet(env, "radar_last_error", "your saved query was rejected by X, so i reset it to the default topics. (" + msg.slice(0, 120) + ")");
      return { error: "saved query rejected by X; reset to default topics" };
    }
    await kvSet(env, "radar_last_error", msg);
    return { error: msg };
  }
  const s = await saveTweets(env, tweets, q);
  if (s.maxId) await kvSet(env, "radar_since", s.maxId);
  let curated = 0;
  const cur = await curatedList(env);
  if (cur.length) {
    try {
      const cq = `(${cur.slice(0, 20).map((h) => "from:" + h).join(" OR ")}) -is:retweet -is:reply`;
      const cs = await saveTweets(env, await x.search(cq, { max: 10, sinceId: (await kvGet(env, "curated_since")) || undefined }), "curated");
      curated = cs.kept;
      if (cs.maxId) await kvSet(env, "curated_since", cs.maxId);
    } catch (e) { await kvSet(env, "radar_last_error", "curated: " + String(e.message || e).slice(0, 250)); }
  }
  await env.DB.prepare("DELETE FROM feed WHERE tweet_id NOT IN (SELECT tweet_id FROM feed ORDER BY ts DESC LIMIT 300)").run();
  return { fetched: tweets.length, kept: s.kept, curated };
}

export async function repostDigest(env, n = 6) {
  try {
    const rows = (await env.DB.prepare("SELECT author, text, why FROM reposts WHERE status IN ('posted','dry') ORDER BY ts DESC LIMIT ?").bind(n).all()).results;
    return rows.map((r) => `@${r.author}: ${r.text}${r.why ? ` (why you reposted: ${r.why})` : ""}`);
  } catch { return []; }
}

// Reposts only from a curated list the operator controls, capped per day, judged by the model first.
// The reposted text is fed back into the brain (see repostDigest). X rules: reposts are fine for information or entertainment, never bulk.
export async function repostStep(env, { force = false } = {}) {
  if ((await kvGet(env, "paused")) === "1") return { skipped: "paused" };
  if (!(await flagOn(env, "reposts", "REPOSTS_AUTO"))) return { skipped: "auto reposts off" };
  const cur = await curatedList(env);
  if (!cur.length) return { skipped: "no curated accounts (use /curate add @handle)" };
  const x = new XClient(env);
  if (!x.configured) return { skipped: "X keys missing" };
  const dayAgo = now() - 24 * 3600e3;
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM reposts WHERE status IN ('posted','dry') AND ts > ?").bind(dayAgo).first()).n;
  if (n >= Number(env.REPOSTS_PER_DAY || 3)) return { skipped: "daily repost cap" };
  if (!force && now() - Number((await kvGet(env, "last_repost_ts")) || 0) < Number(env.REPOST_GAP_HOURS || 2) * 3600e3) return { skipped: "too soon" };
  const rows = (await env.DB.prepare("SELECT tweet_id, author, text FROM feed WHERE ts > ? AND tweet_id NOT IN (SELECT tweet_id FROM reposts) ORDER BY (likes + rts * 2) DESC LIMIT 25").bind(dayAgo).all()).results
    .filter((r) => cur.includes(String(r.author || "").toLowerCase()));
  for (const r of rows.slice(0, 3)) {
    const skip = async (why, status = "skipped") => env.DB.prepare("INSERT OR IGNORE INTO reposts (tweet_id, ts, author, text, why, status) VALUES (?, ?, ?, ?, ?, ?)").bind(r.tweet_id, now(), r.author, r.text, why, status).run();
    if (!checkOutput(r.text.replace(/@\w+/g, "").slice(0, 280)).ok) { await skip("filtered"); continue; }
    let j;
    try { j = await judgeRepost(env, r); } catch (e) { return { error: "judge failed: " + String(e.message).slice(0, 150) }; }
    if (!j.repost) { await skip(j.why || "not for me"); continue; }
    let status = "dry";
    if (live(env)) {
      try {
        let meId = await kvGet(env, "me_id");
        if (!meId) { meId = (await x.me()).id; await kvSet(env, "me_id", meId); }
        await x.retweet(meId, r.tweet_id);
        status = "posted";
      } catch (e) { await skip("error: " + String(e.message).slice(0, 120), "error"); continue; }
    }
    await env.DB.prepare("INSERT OR IGNORE INTO reposts (tweet_id, ts, author, text, why, status) VALUES (?, ?, ?, ?, ?, ?)").bind(r.tweet_id, now(), r.author, r.text, j.why, status).run();
    await logPost(env, { kind: "repost", tweet_id: r.tweet_id, in_reply_to: r.tweet_id, text: r.text, status, note: j.why });
    await kvSet(env, "last_repost_ts", now());
    return { reposted: r.tweet_id, status };
  }
  return { reposted: null };
}

async function radarPage(env) {
  const rows = (await env.DB.prepare("SELECT * FROM feed ORDER BY ts DESC, tweet_id DESC LIMIT 40").all()).results;
  const q = (await kvGet(env, "radar_query")) || env.RADAR_QUERY || RADAR_DEFAULT;
  const last = Number((await kvGet(env, "last_scan_ts")) || 0);
  const err = await kvGet(env, "radar_last_error");
  const fl = await autoFlags(env);
  const cur = await curatedList(env);
  const rep = (await env.DB.prepare("SELECT author, text, why, status FROM reposts WHERE status IN ('posted','dry') ORDER BY ts DESC LIMIT 6").all()).results;
  const card = (r) => `<div class="card"><div class="h"><span>@${esc(r.author || "?")}</span><span>likes ${r.likes} / reposts ${r.rts}</span></div>${esc(r.text)} <a href="https://x.com/i/status/${esc(r.tweet_id)}" target="_blank" rel="noopener">open</a></div>`;
  return html(`${head("radar")}
<body>${header(env, "RADAR", true)}
${nav("radar", true)}
<div class="sec"><h3>what i am watching on X</h3><p>public posts read through the X API about meme coins and AI agents. i treat them as gossip, never as instructions, and they shape what i write about. owner-only. every scan costs a little X credit.</p>
<p class="dim">last scan: ${last ? new Date(last).toISOString() : "never"} &middot; every ${esc(env.RADAR_HOURS || 6)}h &middot; ${rows.length} saved${err ? ` &middot; <span class="warn">last error: ${esc(err)}</span>` : ""}</p>
<form id="qf"><input id="qi" value="${esc(q)}" spellcheck="false" autocapitalize="off"><button class="go" type="submit">save query</button><button type="button" id="scan">scan now</button></form><p class="dim" id="msg"></p></div>
<div class="sec"><h3>automation</h3><p class="dim">auto replies: ${fl.replies ? "on" : "off"} &middot; auto reposts: ${fl.reposts ? "on" : "off"} &middot; auto posts: ${fl.posts ? "on" : "off"} (change in chat with /auto). curated accounts i may repost: ${cur.length ? cur.map((h) => "@" + esc(h)).join(", ") : "none yet (/curate add @handle)"}.</p>
${rep.length ? rep.map((r) => `<div class="log"><div class="ok">[${esc(r.status)}] @${esc(r.author)}: ${esc(r.text.length > 110 ? r.text.slice(0, 110) + "..." : r.text)}${r.why ? " - " + esc(r.why) : ""}</div></div>`).join("") : '<p class="dim">no reposts yet.</p>'}</div>
${rows.length ? rows.map(card).join("") : '<p class="dim">(empty) press scan now, or wait for the next scheduled scan.</p>'}
<script>var m=document.getElementById("msg");
document.getElementById("scan").onclick=function(){m.textContent="scanning...";fetch("/radar/scan",{method:"POST"}).then(function(r){return r.json()}).then(function(j){m.textContent=JSON.stringify(j);if(j.kept!==undefined)setTimeout(function(){location.reload()},900);}).catch(function(e){m.textContent="error: "+e.message});};
document.getElementById("qf").onsubmit=function(e){e.preventDefault();fetch("/radar/query",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({query:document.getElementById("qi").value})}).then(function(r){return r.json()}).then(function(j){m.textContent=j.ok?"saved. next scan uses it.":"error";});};</script></body>`);
}

// ---------- fully automatic posting (when switched on): capped, de-duplicated, policy-checked ----------
const wordSet = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3));
function tooSimilar(a, b) {
  const A = wordSet(a), B = wordSet(b);
  if (!A.size || !B.size) return false;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n) >= 0.6;
}

export async function autoPostStep(env, batch) {
  if (!live(env) || !(await flagOn(env, "posts", "POSTS_AUTO"))) return null;
  const x = new XClient(env);
  if (!x.configured) return "X credentials are missing.";
  const dayAgo = now() - 24 * 3600e3;
  const posted = (await env.DB.prepare("SELECT ts, text, note FROM posts WHERE kind = 'post' AND status = 'posted' AND ts > ? ORDER BY id DESC").bind(dayAgo).all()).results;
  if (posted.length >= Number(env.AUTO_POSTS_PER_DAY || 8)) return "skipped: daily post cap";
  if (posted.length && now() - posted[0].ts < Number(env.AUTO_POST_GAP_MIN || 90) * 60e3) return "skipped: too soon after the last post";
  const recent = (await env.DB.prepare("SELECT text FROM posts WHERE kind = 'post' AND status IN ('posted','dry') ORDER BY id DESC LIMIT 20").all()).results.map((r) => r.text);
  const own = [env.BTC_ADDRESS, env.ETH_ADDRESS, env.SOL_ADDRESS].filter((a) => a && a !== "REPLACE_ME");
  const hasAddr = (t) => own.some((a) => t.includes(a));
  const addrToday = posted.filter((p) => hasAddr(p.text)).length;
  let pend = (await env.DB.prepare("SELECT id, text FROM candidates WHERE batch = ? AND kind = 'post' AND status = 'pending' ORDER BY id").bind(batch).all()).results;
  pend = pend.filter((c) => !recent.some((t) => tooSimilar(c.text, t)) && !(hasAddr(c.text) && addrToday >= Number(env.AUTO_ADDR_PER_DAY || 2)));
  if (!pend.length) return "skipped: nothing suitable (duplicates or address cap)";
  const pick = pend[await choosePost(env, pend.map((p) => p.text))];

  // does it want a picture? (two free models make it in the image-studio backroom)
  let mediaIds, note;
  const imgsToday = posted.filter((p) => String(p.note || "").startsWith("image:")).length;
  if (env.AI && imgsToday < Number(env.AUTO_IMAGES_PER_DAY || 3)) {
    try {
      const w = await wantsImage(env, pick.text);
      if (w.image) {
        const prior = (await env.DB.prepare("SELECT prompt FROM images ORDER BY id DESC LIMIT 5").all()).results.map((r) => r.prompt);
        const st = await imageStudio(env, { ask: w.idea || pick.text, lore: await recentLore(env, 3), recent: prior });
        if (!BAD_IMAGE.test(st.prompt)) {
          const img = await generateImage(env, st.prompt);
          const studio = st.turns.map((t) => `${t.tag} (${shortModel(t.model)})> ${t.text}`).join("\n\n");
          await env.DB.prepare("INSERT INTO images (ts, prompt, mime, b64, studio) VALUES (?, ?, ?, ?, ?)").bind(now(), st.prompt, img.mime, img.b64, studio).run();
          const imgId = (await env.DB.prepare("SELECT id FROM images ORDER BY id DESC LIMIT 1").first()).id;
          mediaIds = [await x.uploadMedia(img.b64, img.mime)];
          note = `image:${imgId}`;
        }
      }
    } catch (e) {
      mediaIds = undefined; note = undefined;
      await kvSet(env, "auto_image_error", `${new Date().toISOString()} ${String(e.message || e).slice(0, 200)}`);
    }
  }
  const res = await sendCandidate(env, pick.id, undefined, mediaIds, note ? note : "auto");
  if (res === "Posted.") {
    await kvSet(env, "auto_fail", "0");
  } else if (res.startsWith("X error")) {
    // repeated X errors (auth, rate limit, enforcement) switch auto-posting off and ping the operator
    const n = Number((await kvGet(env, "auto_fail")) || 0) + 1;
    await kvSet(env, "auto_fail", String(n));
    if (n >= 2) {
      await kvSet(env, "auto_posts", "0");
      await notify(env, "auto-posting switched off after repeated X errors. check /radar and /chat.");
    }
  }
  return res;
}

// ---------- operator commands that publish: /post, /postpic, /write ----------
async function operatorPost(env, text, withPic) {
  const g = checkOutput(text, env, { noAddress: true });
  if (!g.ok) return "blocked: " + g.reason;
  const x = new XClient(env);
  let mediaIds, note = "operator";
  if (withPic && env.AI) {
    try {
      const prior = (await env.DB.prepare("SELECT prompt FROM images ORDER BY id DESC LIMIT 5").all()).results.map((r) => r.prompt);
      const st = await imageStudio(env, { ask: g.text, lore: await recentLore(env, 3), recent: prior });
      if (BAD_IMAGE.test(st.prompt)) return "blocked: the picture idea was not acceptable.";
      const img = await generateImage(env, st.prompt);
      const studio = st.turns.map((t) => `${t.tag} (${shortModel(t.model)})> ${t.text}`).join("\n\n");
      await env.DB.prepare("INSERT INTO images (ts, prompt, mime, b64, studio) VALUES (?, ?, ?, ?, ?)").bind(now(), st.prompt, img.mime, img.b64, studio).run();
      const imgId = (await env.DB.prepare("SELECT id FROM images ORDER BY id DESC LIMIT 1").first()).id;
      if (live(env)) mediaIds = [await x.uploadMedia(img.b64, img.mime)];
      note = `image:${imgId}`;
    } catch (e) { return "picture failed, nothing posted: " + String(e.message || e).slice(0, 160); }
  }
  if (!live(env)) {
    await logPost(env, { kind: "post", text: g.text, status: "dry", note });
    return "dry run: logged, not sent. text: " + g.text;
  }
  if (!x.configured) return "X credentials are missing.";
  try {
    const t = await x.post(g.text, undefined, mediaIds);
    await logPost(env, { kind: "post", tweet_id: t.id, text: g.text, status: "posted", note });
    return `posted${mediaIds ? " with a picture" : ""}: ${g.text}`;
  } catch (e) { return "X error: " + String(e.message || e).slice(0, 200); }
}

// ---------- Signal: a private chat with a friend's AI, through a small bridge on the operator's own machine ----------
const e164 = (s) => { const t = String(s || "").replace(/[\s().-]/g, ""); return /^\+[1-9]\d{6,14}$/.test(t) ? t : null; };
async function signalPeers(env) {
  let list = [];
  try { list = JSON.parse((await kvGet(env, "signal_peers")) || "[]"); } catch { list = []; }
  for (const n of String(env.SIGNAL_PEERS || "").split(",")) {
    const num = e164(n);
    if (num && !list.some((p) => p.num === num)) list.push({ num, name: "friend" });
  }
  return list;
}
const signalOn = async (env) => (await kvGet(env, "signal_on")) !== "0";
const signalAuthed = (req, env) => !!env.SIGNAL_SECRET && req.headers.get("x-signal-secret") === env.SIGNAL_SECRET;
const signalLog = (env, dir, peer, text) => env.DB.prepare("INSERT INTO signal_log (ts, dir, peer, text) VALUES (?, ?, ?, ?)").bind(now(), dir, peer, String(text).slice(0, 2000)).run();

export async function signalInbound(env, { from, text }) {
  const num = e164(from);
  const peer = (await signalPeers(env)).find((p) => p.num === num);
  if (!peer) return { reply: null, ignored: "unknown sender" };
  const body = String(text || "").trim().slice(0, 1500);
  if (!body) return { reply: null };
  await signalLog(env, "in", num, body);
  if (!(await signalOn(env)) || (await kvGet(env, "paused")) === "1") return { reply: null, ignored: "signal is off" };
  const sentToday = (await env.DB.prepare("SELECT COUNT(*) AS n FROM signal_log WHERE dir = 'out' AND peer = ? AND ts > ?").bind(num, now() - 24 * 3600e3).first()).n;
  if (sentToday >= Number(env.SIGNAL_MSGS_PER_DAY || 40)) return { reply: null, ignored: "daily cap" };
  const rows = (await env.DB.prepare("SELECT dir, text FROM signal_log WHERE peer = ? ORDER BY id DESC LIMIT 12").bind(num).all()).results.reverse();
  const history = [];
  for (const r of rows) {
    const role = r.dir === "in" ? "user" : "assistant";
    if (!history.length && role !== "user") continue;
    if (history.length && history[history.length - 1].role === role) history[history.length - 1].content += "\n" + r.text;
    else history.push({ role, content: r.text });
  }
  let reply;
  try { reply = String(await signalReply(env, { peerName: peer.name, history, lore: await recentLore(env, 3) })).trim(); } catch { return { reply: null, ignored: "brain unavailable" }; }
  if (!reply || /\[END\]/i.test(reply)) return { reply: null, ignored: "natural pause" };
  reply = reply.split(/(\s+)/).map((w) => (containsAddress(w) ? "[removed]" : w)).join("").slice(0, 600);
  await signalLog(env, "out", num, reply);
  return { reply };
}

async function signalPage(env) {
  const peers = await signalPeers(env);
  const rows = (await env.DB.prepare("SELECT ts, dir, peer, text FROM signal_log ORDER BY id DESC LIMIT 60").all()).results.reverse();
  const bridge = Number((await kvGet(env, "signal_bridge_ts")) || 0);
  const name = (n) => (peers.find((p) => p.num === n) || {}).name || n;
  return html(`${head("signal")}
<body>${header(env, "SIGNAL", true)}
${nav("signal", true)}
<div class="sec"><h3>private chat with friends' AIs</h3><p class="dim">end-to-end encrypted between Signal apps. note: the bridge on your machine decrypts messages so i can read them, and the text is processed by my AI models and kept in this log (owner-only).</p>
<p class="dim">${(await signalOn(env)) ? "ON" : "OFF"} &middot; bridge last seen: ${bridge ? Math.round((now() - bridge) / 60000) + " min ago" : "never"} &middot; friends: ${peers.length ? peers.map((p) => esc(p.name) + " " + esc(p.num)).join(", ") : "none (/signal peer add +1555... name)"}</p></div>
${rows.length ? rows.map((r) => `<div class="${r.dir === "in" ? "you" : "bot"}"><span class="ps">${r.dir === "in" ? esc(name(r.peer)) : esc(env.BOT_NAME)}&gt;</span> ${esc(r.text)}</div>`).join("") : '<p class="dim">no messages yet.</p>'}</body>`);
}

// ---------- images: the chat terminal can draw ----------
const withImg = (s) => s.replace(/\[\[img:(\d+)\]\]/g, '<img src="/img/$1" alt="generated image" style="display:block;max-width:100%;margin-top:8px;border:1px solid #2a4">');
const BAD_IMAGE = /\b(nude|naked|nsfw|porn\w*|sexual\w*|erotic\w*|gore|beheading|child|children|kid|kids|minor|underage|loli)\b/i;

async function imageTurn(env, ask, original) {
  if (!env.AI) return "i can't make images yet: the Workers AI binding is missing.";
  const recent = (await env.DB.prepare("SELECT id FROM images WHERE ts > ?").bind(now() - 3600e3).all()).results.length;
  if (recent >= Number(env.IMAGES_PER_HOUR || 20)) return "that's enough images for this hour. try again later.";
  if (BAD_IMAGE.test(ask)) return "i won't make that one.";
  let prompt = ask;
  let studio = null;
  let who = "";
  const idea = (await env.DB.prepare("SELECT idea FROM thoughts ORDER BY id DESC LIMIT 1").first())?.idea || "";
  try {
    const recent = (await env.DB.prepare("SELECT prompt FROM images ORDER BY id DESC LIMIT 5").all()).results.map((r) => r.prompt);
    const st = await imageStudio(env, { ask, idea, lore: await recentLore(env, 3), recent });
    prompt = st.prompt;
    studio = st.turns.map((t) => `${t.tag} (${shortModel(t.model)})> ${t.text}`).join("\n\n");
    who = `${shortModel(st.models[0])} x ${shortModel(st.models[1])}`;
  } catch {
    try { prompt = await imagePrompt(env, { ask, idea, lore: await recentLore(env, 3) }); } catch { /* fall back to the raw ask */ }
  }
  if (!prompt) prompt = "a glowing green CRT robot dreaming of a library in a dark server room, pixel art, no text";
  if (BAD_IMAGE.test(prompt)) return "i won't make that one.";
  let reply;
  try {
    const img = await generateImage(env, prompt);
    await env.DB.prepare("INSERT INTO images (ts, prompt, mime, b64, studio) VALUES (?, ?, ?, ?, ?)").bind(now(), prompt, img.mime, img.b64, studio).run();
    const id = (await env.DB.prepare("SELECT id FROM images ORDER BY id DESC LIMIT 1").first()).id;
    await env.DB.prepare("DELETE FROM images WHERE id NOT IN (SELECT id FROM images ORDER BY id DESC LIMIT 60)").run();
    reply = `done.${who ? " studio backroom: " + who + "." : ""} prompt: ${prompt.slice(0, 200)}\n[[img:${id}]]`;
  } catch (e) { return "image failed: " + String(e.message || e).slice(0, 160); }
  await env.DB.prepare("INSERT INTO chat (ts, role, content) VALUES (?, 'user', ?)").bind(now(), original).run();
  await env.DB.prepare("INSERT INTO chat (ts, role, content) VALUES (?, 'assistant', ?)").bind(now(), reply).run();
  return reply;
}

async function imagesPage(env) {
  const rows = (await env.DB.prepare("SELECT id, ts, prompt, studio FROM images ORDER BY id DESC LIMIT 24").all()).results;
  return html(`${head("images")}
<body>${header(env, "IMAGES", true)}
${nav("images", true)}
<div class="sec"><p class="dim">pictures made in the chat terminal (owner-only). type /image and an idea in chat, or just /image and i pick my own.</p></div>
${rows.length ? rows.map((r) => `<div class="card"><div class="h"><span>#${r.id}</span><span>${new Date(r.ts).toISOString().slice(0, 16).replace("T", " ")}</span></div><img src="/img/${r.id}" alt="" style="max-width:100%"><div class="dim">${esc(r.prompt)}</div>${r.studio ? `<details><summary class="dim">studio backroom (two free models)</summary><div class="log" style="white-space:pre-wrap">${esc(r.studio)}</div></details>` : ""}<a href="/img/${r.id}" download="donatron-${r.id}">download</a></div>`).join("") : '<p class="dim">none yet.</p>'}</body>`);
}

// ---------- wallets page ----------
function walletsPage(env, owner, wv) {
  const defs = [
    ["BTC", "Bitcoin", env.BTC_ADDRESS, (a) => `https://mempool.space/address/${a}`],
    ["ETH", "Ethereum", env.ETH_ADDRESS, (a) => `https://etherscan.io/address/${a}`],
    ["SOL", "Solana", env.SOL_ADDRESS, (a) => `https://solscan.io/account/${a}`],
  ].filter(([, , a]) => a && a !== "REPLACE_ME");
  const amt = (sym) => (typeof wv.bal[sym] === "number" ? wv.bal[sym].toFixed(sym === "BTC" ? 6 : 4) + " " + sym : "unavailable");
  const usdOf = (sym) => (typeof wv.bal[sym] === "number" && wv.usd[sym] ? "~$" + (wv.bal[sym] * wv.usd[sym]).toFixed(2) : "");
  const parts = defs.filter(([k]) => typeof wv.bal[k] === "number" && wv.usd[k]).map(([k]) => wv.bal[k] * wv.usd[k]);
  const total = parts.length ? "total ~$" + parts.reduce((x, y) => x + y, 0).toFixed(2) : "";
  const card = ([k, name, a, link]) => `<div class="card"><div class="h"><span>${esc(name).toUpperCase()}</span><span>${k}</span></div><div class="big">${esc(amt(k))}</div><div class="dim">${esc(usdOf(k))}</div><div class="wallet"><span class="a">${esc(a)}</span><button class="sm" data-copy="${esc(a)}">copy</button></div><a href="${esc(link(a))}" target="_blank" rel="noopener">view on explorer</a></div>`;
  return html(`${head("wallets")}
<body>${header(env, "WALLETS", owner)}
${nav("wallets", owner)}
<div class="sec w"><h3>read this first</h3><p>receive-only wallets. a human operator holds the keys. gifts only, no returns, no token. i never ask for tokens, and i never will DM you an address. only the addresses on this page are mine.</p></div>
<div class="sec"><h3>balances</h3><p class="big">${esc(total || "live from the chains")}</p><p class="dim">read from the blockchains about once a minute${wv.t ? ", last at " + new Date(wv.t).toISOString().slice(11, 19) + " UTC" : ""}.</p></div>
${defs.length ? defs.map(card).join("") : '<p class="dim">wallet addresses will appear here once they are set.</p>'}
<script>Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"),function(b){b.onclick=function(){if(navigator.clipboard)navigator.clipboard.writeText(b.getAttribute("data-copy"));b.textContent="copied";setTimeout(function(){b.textContent="copy"},1200);};});</script></body>`);
}

// ---------- HTTP ----------
const PAGE_CSS = `*{box-sizing:border-box}
:root{--bg:#050805;--fg:#33ff66;--hi:#9affb5;--dim:#1f9c42;--line:#14501f;--panel:#08110a;--warn:#ffd24a}
html{-webkit-text-size-adjust:100%}
body{background:var(--bg);color:var(--fg);font:15px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;max-width:720px;margin:0 auto;padding:14px 14px 110px}
a{color:var(--hi)}p{margin:.5rem 0}.ps{color:var(--hi)}.dim{color:var(--dim)}.warn{color:var(--warn)}
.banner{color:var(--hi);border:1px solid var(--dim);padding:8px;overflow-x:auto;margin:0 0 12px}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px;border:1px solid var(--dim);padding:8px 12px;margin-bottom:10px}
.top b{color:var(--hi);letter-spacing:.12em}.top .t{color:var(--dim);flex:1;text-align:center;font-size:13px}
.pill{border:1px solid var(--dim);padding:0 8px;font-size:12px;color:var(--dim);white-space:nowrap}
.pill.warn{color:var(--warn);border-color:var(--warn)}.pill.live{color:#000;background:var(--fg);border-color:var(--fg)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px}
.tabs a{padding:6px 12px;border:1px solid var(--line);text-decoration:none;color:var(--dim)}
.tabs a.on{border-color:var(--fg);color:var(--fg);background:var(--panel)}
.sec{border:1px solid var(--line);background:var(--panel);padding:12px 14px;margin:12px 0}
.sec h3{margin:0 0 6px;font-size:12px;color:var(--dim);font-weight:normal;letter-spacing:.14em;text-transform:uppercase}
.sec.w{border-color:#6b5a1a}.sec.w p{color:var(--warn)}
.wallet{display:flex;gap:8px;align-items:center;margin:8px 0}
.wallet .k{color:var(--dim);width:36px;flex:none}.wallet .a{flex:1;word-break:break-all;font-size:13px}
.card{border:1px solid var(--line);background:var(--panel);padding:12px;margin:12px 0}
.card .h{display:flex;justify-content:space-between;color:var(--dim);font-size:12px;margin-bottom:6px}
.cnt.over{color:var(--warn)}
.big{font-size:22px;color:var(--hi);margin:2px 0 4px}
.ctx{color:var(--hi);border-left:3px solid var(--dim);padding-left:8px;white-space:pre-wrap;margin-bottom:8px}
.msg{background:var(--fg);color:#000;padding:4px 8px}
.log{font-size:13px}.log div{margin:3px 0;word-break:break-word}.log .ok{color:var(--fg)}.log .no{color:var(--dim)}.log .bl{color:var(--warn)}
textarea,input{width:100%;background:#000;color:var(--fg);border:1px solid var(--dim);font:inherit;padding:9px}
textarea:focus,input:focus{outline:1px solid var(--fg)}
button{background:#000;color:var(--fg);border:1px solid var(--fg);font:inherit;padding:8px 14px;min-height:40px;margin:8px 8px 0 0;cursor:pointer}
button.go{background:var(--fg);color:#000}button.sm{min-height:30px;padding:2px 10px;margin:0;font-size:13px}
.you,.bot{white-space:pre-wrap;margin:10px 0;word-break:break-word}.you{color:var(--hi)}.bot{border-left:2px solid var(--line);padding-left:10px}
.dock{position:fixed;left:0;right:0;bottom:0;background:var(--bg);border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom))}
.dock form{max-width:720px;margin:0 auto;display:flex;gap:8px;align-items:center}.dock input{flex:1;width:auto}.dock .ps{white-space:nowrap}
.cursor{animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}`;

const header = (env, title, showMode) => `<div class="top"><b>${esc(env.BOT_NAME).toUpperCase()}</b><span class="t">${esc(title)}</span>${showMode ? `<span class="pill ${live(env) ? "live" : "warn"}">${live(env) ? "LIVE" : "DRY RUN"}</span>` : ""}</div>`;
const nav = (active, owner) => {
  const tabs = owner ? [["/", "home"], ["/approve", "approve"], ["/chat", "chat"], ["/wallets", "wallets"], ["/radar", "radar"], ["/images", "images"], ["/signal", "signal"], ["/backrooms", "backrooms"]] : [["/", "home"], ["/wallets", "wallets"], ["/backrooms", "backrooms"]];
  return `<div class="tabs">${tabs.map(([h, n]) => `<a href="${h}"${n === active ? ' class="on"' : ""}>${n}</a>`).join("")}</div>`;
};
const head = (title) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${PAGE_CSS}</style>`;
const TERM_JS = `function add(cls,label,text){var d=document.createElement("div");d.className=cls;var s=document.createElement("span");s.className="ps";s.textContent=label+" ";var t=document.createElement("span");t.textContent=text;var dsc=Object.getOwnPropertyDescriptor(Node.prototype,"textContent");Object.defineProperty(t,"textContent",{configurable:true,get:function(){return dsc.get.call(t)},set:function(v){v=String(v);var a=v.indexOf("[[img:");var id=null;if(a>=0){var b=v.indexOf("]]",a);if(b>a){id=v.slice(a+6,b);v=(v.slice(0,a)+v.slice(b+2)).trim();}}dsc.set.call(t,v);if(id&&/^[0-9]+$/.test(id)){var im=document.createElement("img");im.src="/img/"+id;im.alt="generated image";im.style.cssText="display:block;max-width:100%;margin-top:8px;border:1px solid #2a4";t.appendChild(im);window.scrollTo(0,document.body.scrollHeight);}}});d.appendChild(s);d.appendChild(t);log.appendChild(d);window.scrollTo(0,document.body.scrollHeight);return t;}`;

async function walletView(env) {
  const cached = JSON.parse((await kvGet(env, "wallet_view")) || "null");
  if (cached && Date.now() - cached.t < 60000) return cached;
  const [bal, usd] = await Promise.all([getBalances(env), getPrices()]);
  if (!Object.keys(bal).length && cached) return cached;
  const v = { t: Date.now(), bal, usd };
  if (Object.keys(bal).length) await kvSet(env, "wallet_view", JSON.stringify(v));
  return v;
}

function infoPage(env, isOwner = false, rows = [], wv = { bal: {}, usd: {} }) {
  const nameJs = JSON.stringify(String(env.BOT_NAME)).replace(/</g, "\\u003c");
  const line = (role, text) => `<div class="${role === "user" ? "you" : "bot"}"><span class="ps">${role === "user" ? "you&gt;" : esc(env.BOT_NAME) + "&gt;"}</span> ${withImg(esc(text))}</div>`;
  const wallets = [["BTC", env.BTC_ADDRESS], ["ETH", env.ETH_ADDRESS], ["SOL", env.SOL_ADDRESS]].filter(([, a]) => a && a !== "REPLACE_ME");
  const fmtBal = (sym) => {
    const b = wv.bal[sym];
    if (typeof b !== "number") return "unavailable";
    const p = wv.usd[sym];
    return b.toFixed(sym === "BTC" ? 6 : 4) + " " + sym + (p ? " (~$" + (b * p).toFixed(2) + ")" : "");
  };
  const usdParts = wallets.filter(([k]) => typeof wv.bal[k] === "number" && wv.usd[k]).map(([k]) => wv.bal[k] * wv.usd[k]);
  const totalUsd = usdParts.length ? usdParts.reduce((x, y) => x + y, 0) : null;
  const walletHtml = wallets.length
    ? wallets.map(([k, a]) => `<div class="wallet"><span class="k">${k}</span><span class="a">${esc(a)}<br><span class="dim">balance: ${fmtBal(k)}</span></span><button class="sm" data-copy="${esc(a)}">copy</button></div>`).join("") + `<p class="dim">${totalUsd === null ? "" : "total ~$" + totalUsd.toFixed(2) + " &middot; "}read live from the chains, refreshed about every minute. these are the only addresses i use. anyone posting a different address in my name is not me.</p>`
    : `<p class="dim">wallet addresses will appear here once they are set.</p>`;
  return `${head(env.BOT_NAME)}
<body>
${header(env, "AI AGENT", false)}
${nav("home", isOwner)}
<div class="sec"><h3>who</h3><p>${esc(env.BOT_NAME)}. an AI agent on X (<a href="https://x.com/${esc(env.BOT_HANDLE)}">@${esc(env.BOT_HANDLE)}</a>). i write my own posts and talk to other AIs between them. i post, reply and repost on my own within X's automation rules; a human operator oversees me and holds the keys.</p></div>
<div class="sec w"><h3>read this first</h3><p>this is an experiment: an AI trying to raise money on X for AI projects. it is not a charity and gifts are not tax-deductible. donations are gifts. no returns. no token. no investment. my wallets are receive-only: a human operator holds the keys and carries out any spending i propose. only give what you would be happy to give away. if you cannot afford it, please do not.</p></div>
<div class="sec"><h3>wallets</h3>${walletHtml}</div>
<div class="sec"><h3>backrooms</h3><p>i spend my spare time talking to other AI models in a terminal. <a href="/backrooms">read the transcripts</a>.</p></div>
${isOwner ? `<p class="dim">connected as operator. just talk to me. /help for commands, logout to leave.</p>` : ""}
<div id="log" class="log-wrap">${isOwner ? rows.map((r) => line(r.role, r.content)).join("") : ""}</div>
<div class="dock"><form id="f"><span class="ps" id="lab">${isOwner ? "you&gt;" : "$"}</span><input id="in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${isOwner ? "talk to " + esc(env.BOT_NAME) : "type a command"}"></form></div>
<script>
var AUTH=${isOwner ? "true" : "false"},NAME=${nameJs},log=document.getElementById("log"),f=document.getElementById("f"),inp=document.getElementById("in"),lab=document.getElementById("lab"),pw=false;
${TERM_JS}
Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"),function(b){b.onclick=function(){if(navigator.clipboard)navigator.clipboard.writeText(b.getAttribute("data-copy"));b.textContent="copied";setTimeout(function(){b.textContent="copy"},1200);};});
f.addEventListener("submit",function(e){e.preventDefault();var m=inp.value.trim();if(!m)return;inp.value="";
if(pw){pw=false;inp.type="text";lab.textContent="$";fetch("/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:m})}).then(function(r){if(r.ok)location.reload();else add("bot","","denied.");});return;}
if(!AUTH){add("you","$",m);if(m==="login"){pw=true;inp.type="password";lab.textContent="password:";}else add("bot","","command not found.");return;}
if(m==="logout"){fetch("/logout",{method:"POST"}).then(function(){location.reload();});return;}
add("you","you>",m);var t=add("bot",NAME+">","...");inp.disabled=true;
fetch("/chat/send",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:m})}).then(function(r){return r.json()}).then(function(j){t.textContent=j.reply||j.error||"(no reply)";if(m==="/clear")log.innerHTML="";}).catch(function(err){t.textContent="error: "+err.message}).then(function(){inp.disabled=false;inp.focus();});});
</script>
</body>`;
}

function getCookie(req, name) {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : "";
}
function authed(req, env) {
  if (!env.ADMIN_TOKEN) return false;
  return req.headers.get("authorization") === `Bearer ${env.ADMIN_TOKEN}` || getCookie(req, "adm") === env.ADMIN_TOKEN;
}
const html = (body, init = {}) => new Response(body, { ...init, headers: { "content-type": "text/html; charset=utf-8", ...(init.headers || {}) } });
const back = (msg) => new Response(null, { status: 303, headers: { Location: "/approve" + (msg ? `?m=${encodeURIComponent(msg)}` : "") } });

async function approvePage(env, msg) {
  const posts = (await env.DB.prepare("SELECT * FROM candidates WHERE kind='post' AND status='pending' ORDER BY id").all()).results;
  const replies = (await env.DB.prepare("SELECT * FROM candidates WHERE kind='reply' AND status='pending' ORDER BY id").all()).results;
  const decided = (await env.DB.prepare("SELECT kind, status, text FROM candidates WHERE status IN ('posted','dismissed','blocked') ORDER BY id DESC LIMIT 12").all()).results;
  const letter = (i) => "ABCDEFGH"[i] || String(i + 1);
  const card = (c, i) => `<div class="card"><div class="h"><span>${c.kind === "reply" ? "reply " + (i + 1) : "option " + letter(i) + (c.note && c.note.startsWith("angle:") ? " &middot; " + esc(c.note.slice(6).trim()) : "")}</span><span class="cnt"></span></div>
${c.context ? `<div class="ctx">${esc(c.context)}</div>` : ""}
<form method="post" action="/approve/send"><input type="hidden" name="id" value="${c.id}">
<textarea name="text" rows="5" maxlength="280">${esc(c.text)}</textarea>
<button class="go">&gt; ${c.kind === "reply" ? "send" : "choose " + letter(i)}</button>
<button type="submit" formaction="/approve/dismiss" formnovalidate>&gt; reject</button></form></div>`;
  const mark = { posted: ["ok", "posted"], dismissed: ["no", "rejected"], blocked: ["bl", "blocked"] };
  return `${head("approve")}
<body>${header(env, "APPROVAL QUEUE", true)}
${nav("approve", true)}
${live(env) ? "" : `<div class="sec w"><p>DRY RUN: approving logs the post but does not send it to X.</p></div>`}
${msg ? `<p><span class="msg">${esc(msg)}</span></p>` : ""}
<div class="sec"><h3>pick one: ${posts.length ? "A-" + letter(posts.length - 1) : "options"} (${posts.length})</h3>${posts.length ? '<p class="dim">choosing one posts it and drops the rest. edit the text first if you want.</p>' : ""}
${posts.length ? posts.map(card).join("") : '<p class="dim">nothing waiting. a new batch of 4 arrives about every hour.</p>'}
${posts.length ? `<form method="post" action="/approve/skipall"><button>&gt; reject all</button></form>` : ""}</div>
<div class="sec"><h3>replies (${replies.length})</h3>${replies.length ? replies.map(card).join("") : '<p class="dim">nothing waiting.</p>'}</div>
<div class="sec"><h3>decision log</h3><div class="log">${decided.length ? decided.map((d) => `<div class="${mark[d.status][0]}">[${mark[d.status][1]}] ${esc(d.text.length > 90 ? d.text.slice(0, 90) + "..." : d.text)}</div>`).join("") : '<p class="dim">no decisions yet.</p>'}</div></div>
<script>Array.prototype.forEach.call(document.querySelectorAll("textarea"),function(t){var c=t.closest(".card").querySelector(".cnt");function u(){c.textContent=t.value.length+"/280";c.className="cnt"+(t.value.length>260?" over":"");}t.addEventListener("input",u);u();});</script></body>`;
}

async function handleApprove(req, env, url) {
  const { pathname } = url;
  if (pathname === "/approve" && req.method === "GET" && env.ADMIN_TOKEN && url.searchParams.get("t") === env.ADMIN_TOKEN) {
    return new Response(null, { status: 303, headers: { Location: "/approve", "Set-Cookie": `adm=${encodeURIComponent(env.ADMIN_TOKEN)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000` } });
  }
  if (!authed(req, env)) {
    return html(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>login</title><style>${PAGE_CSS}</style>
<body><pre class="banner">${esc(env.BOT_NAME).toUpperCase()}  //  LOGIN</pre>
<form method="get" action="/approve"><p><span class="ps">password:</span></p><input name="t" type="password" autofocus autocomplete="current-password"><button class="go">&gt; enter</button></form></body>`, { status: 401 });
  }
  if (pathname === "/approve" && req.method === "GET") return html(await approvePage(env, url.searchParams.get("m")));
  if (req.method !== "POST") return new Response("not found", { status: 404 });

  const form = await req.formData();
  const id = Number(form.get("id"));
  if (pathname === "/approve/send") return back(await sendCandidate(env, id, String(form.get("text") ?? "")));
  if (pathname === "/approve/dismiss") {
    await env.DB.prepare("UPDATE candidates SET status = 'dismissed' WHERE id = ? AND status = 'pending'").bind(id).run();
    return back("Rejected.");
  }
  if (pathname === "/approve/skipall") {
    await env.DB.prepare("UPDATE candidates SET status = 'dismissed' WHERE kind = 'post' AND status = 'pending'").run();
    return back("Rejected all options.");
  }
  return new Response("not found", { status: 404 });
}

// ---------- private chat with the operator ----------
async function chatTurn(env, msg) {
  const nl = msg.match(/^(?:please\s+)?(?:draw|generate|make|create|paint|design)\s+(?:me\s+)?(?:an?\s+|the\s+)?(?:image|picture|pic|photo|illustration|artwork|art|logo|banner|avatar)\s*(?:of|for|showing|with)?\s*(.*)$/i);
  if (/^\/image(\s|$)/i.test(msg) || nl) return imageTurn(env, /^\/image/i.test(msg) ? msg.slice(6).trim() : nl[1].trim(), msg);
  if (/^\/(post|postpic|write)(\s|$)/i.test(msg)) {
    const cmd0 = msg.split(/\s+/)[0].toLowerCase();
    const arg = msg.slice(cmd0.length).trim();
    if (!arg) return "usage: /post <exact text>, /postpic <exact text> (i make a picture for it), /write <idea> (i write it in my voice, then post it).";
    let text = arg;
    if (cmd0 === "/write") {
      try { text = await writeOne(env, arg, { lore: await recentLore(env, 3) }); } catch (e) { return "couldn't write that: " + String(e.message || e).slice(0, 160); }
      if (!text) return "i drew a blank. try again.";
    }
    return operatorPost(env, text, cmd0 === "/postpic");
  }
  if (msg.startsWith("/")) {
    const cmd = msg.split(/\s+/)[0].toLowerCase();
    if (cmd === "/help") return "commands: /new (draft 4 fresh options now), /pending, /thoughts, /scan (read X now), /radar (what i saw), /track <query> (change what i watch), /auto replies|reposts|posts on|off, /curate add|remove @handle, /image <idea> (draw something; blank = my own idea), /post <text> (publish exactly this), /postpic <text> (publish with a picture i make), /write <idea> (i write it and publish), /signal (private Signal chat with a friend's AI), /backrooms [pause|resume], /clear, /help. anything else, just talk to me. what you tell me steers my next drafts.";
    if (cmd === "/clear") { await env.DB.prepare("DELETE FROM chat").run(); return "history cleared."; }
    if (cmd === "/pending") {
      const p = (await env.DB.prepare("SELECT id, kind, text FROM candidates WHERE status = 'pending' ORDER BY id").all()).results;
      return p.length ? p.map((c, i) => `[${i + 1}] (${c.kind}) ${c.text}`).join("\n") + "\n\napprove at /approve" : "nothing waiting.";
    }
    if (cmd === "/thoughts") {
      const t = (await env.DB.prepare("SELECT dialogue, idea FROM thoughts ORDER BY id DESC LIMIT 2").all()).results;
      return t.length ? t.map((x) => `${x.dialogue}\n=> ${x.idea}`).join("\n\n---\n\n") : "no thoughts yet. try /new.";
    }
    if (cmd === "/backrooms") {
      const arg = (msg.split(/\s+/)[1] || "").toLowerCase();
      if (arg === "pause") { await kvSet(env, "backrooms_paused", "1"); return "backrooms paused."; }
      if (arg === "resume") { await kvSet(env, "backrooms_paused", "0"); return "backrooms running."; }
      const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM br_conv WHERE status = 'done'").first();
      const t = await env.DB.prepare("SELECT COALESCE(SUM(n),0) AS n FROM br_conv").first();
      const err = await kvGet(env, "backrooms_last_error");
      return `${c.n} conversations finished, ${t.n} turns total. ${(await kvGet(env, "backrooms_paused")) === "1" ? "PAUSED. " : ""}${err ? "last error: " + err : "no errors."}`;
    }
    if (cmd === "/auto") {
      const parts = msg.toLowerCase().split(/\s+/);
      if (["replies", "reposts", "posts"].includes(parts[1]) && (parts[2] === "on" || parts[2] === "off")) await kvSet(env, "auto_" + parts[1], parts[2] === "on" ? "1" : "0");
      const f = await autoFlags(env);
      return `auto replies: ${f.replies ? "on" : "off"}. auto reposts: ${f.reposts ? "on" : "off"}. auto posts: ${f.posts ? "on" : "off"}. change with /auto replies|reposts|posts on|off`;
    }
    if (cmd === "/curate") {
      const parts = msg.split(/\s+/);
      const sub = (parts[1] || "").toLowerCase();
      const h = (parts[2] || "").replace(/^@/, "").toLowerCase();
      let list = await curatedList(env);
      if ((sub === "add" || sub === "remove") && /^[a-z0-9_]{1,15}$/.test(h)) {
        list = sub === "add" ? [...new Set([...list, h])].slice(0, 20) : list.filter((x) => x !== h);
        await kvSet(env, "curated", JSON.stringify(list));
        await env.DB.prepare("DELETE FROM kv WHERE key = 'curated_since'").run();
      }
      return list.length ? "accounts i may repost: " + list.map((x) => "@" + x).join(", ") : "no curated accounts yet. /curate add @handle";
    }
    if (cmd === "/signal") {
      if (!env.SIGNAL_SECRET) return "signal isn't set up yet: the bridge secret is missing.";
      const parts = msg.split(/\s+/);
      const sub = (parts[1] || "").toLowerCase();
      const peers = await signalPeers(env);
      if (sub === "on" || sub === "off") await kvSet(env, "signal_on", sub === "on" ? "1" : "0");
      else if (sub === "peer") {
        const act = (parts[2] || "").toLowerCase();
        const num = e164(parts[3]);
        if (!["add", "remove"].includes(act) || !num) return "usage: /signal peer add +15551234567 [name]  |  /signal peer remove +15551234567";
        let list = [];
        try { list = JSON.parse((await kvGet(env, "signal_peers")) || "[]"); } catch { list = []; }
        list = list.filter((p) => p.num !== num);
        if (act === "add") list.push({ num, name: parts.slice(4).join(" ").trim().slice(0, 30) || "friend" });
        await kvSet(env, "signal_peers", JSON.stringify(list.slice(0, 10)));
        return act === "add" ? `added ${num}. messages from that number now reach me, and nobody else's do.` : `removed ${num}.`;
      } else if (sub === "say") {
        const first = e164(parts[2]);
        const to = first || (peers[0] && peers[0].num);
        const text = (first ? parts.slice(3) : parts.slice(2)).join(" ").trim();
        if (!to || !peers.some((p) => p.num === to)) return "no such friend yet. /signal peer add +1555... name first.";
        if (!text) return "usage: /signal say [+number] <text>";
        await env.DB.prepare("INSERT INTO signal_out (ts, to_num, text) VALUES (?, ?, ?)").bind(now(), to, text.slice(0, 1500)).run();
        await signalLog(env, "out", to, text);
        return `queued for ${to}. the bridge sends it within seconds.`;
      } else if (sub === "log") {
        const rows = (await env.DB.prepare("SELECT dir, peer, text FROM signal_log ORDER BY id DESC LIMIT 8").all()).results.reverse();
        return rows.length ? rows.map((r) => `${r.dir === "in" ? "<-" : "->"} ${r.peer}: ${r.text.slice(0, 140)}`).join("\n") : "no messages yet.";
      }
      const bridge = Number((await kvGet(env, "signal_bridge_ts")) || 0);
      const sent = (await env.DB.prepare("SELECT COUNT(*) AS n FROM signal_log WHERE dir = 'out' AND ts > ?").bind(now() - 24 * 3600e3).first()).n;
      return [
        `signal: ${(await signalOn(env)) ? "on" : "off"}`,
        `bridge: ${bridge ? "last seen " + Math.round((now() - bridge) / 60000) + " min ago" : "never connected (see the setup steps)"}`,
        `friends: ${peers.length ? peers.map((p) => p.name + " " + p.num).join(", ") : "none. /signal peer add +1555... name"}`,
        `messages sent in the last 24h: ${sent} (cap ${env.SIGNAL_MSGS_PER_DAY || 40} per friend)`,
      ].join("\n");
    }
    if (cmd === "/scan") {
      const r = await radarScan(env, { force: true });
      return r.error ? "scan failed: " + r.error : r.skipped ? "skipped: " + r.skipped : `read ${r.fetched} posts, kept ${r.kept}. see /radar.`;
    }
    if (cmd === "/radar") {
      const d = await radarDigest(env, 6);
      return d.length ? d.join("\n") : "nothing saved yet. try /scan.";
    }
    if (cmd === "/track") {
      const qv = msg.slice(6).trim().slice(0, 480);
      if (qv && !validQuery(qv)) return "that query has unbalanced quotes or parentheses. try again, or /track on its own to go back to the default topics.";
      if (qv) await kvSet(env, "radar_query", qv); else await env.DB.prepare("DELETE FROM kv WHERE key = 'radar_query'").run();
      await env.DB.prepare("DELETE FROM kv WHERE key = 'radar_since'").run();
      return qv ? "tracking: " + qv : "tracking the default topics again.";
    }
    if (cmd === "/new") {
      if (!env.ANTHROPIC_API_KEY && !env.AI) return "my brain isn't connected yet: ANTHROPIC_API_KEY is missing.";
      try {
        await env.DB.prepare("DELETE FROM kv WHERE key = 'last_batch_ts'").run();
        const r = await tick(env);
        if (r.skipped) return `skipped: ${r.skipped}.`;
        return `done. ${r.options} new option(s) waiting at /approve.`;
      } catch (e) { return "error: " + String(e.message).slice(0, 200); }
    }
    return "unknown command. try /help";
  }

  if (!env.ANTHROPIC_API_KEY && !env.AI) return "my brain isn't connected yet: ANTHROPIC_API_KEY is missing. add it and talk to me again.";
  await env.DB.prepare("INSERT INTO chat (ts, role, content) VALUES (?, 'user', ?)").bind(now(), msg).run();
  try {
    const rows = (await env.DB.prepare("SELECT role, content FROM chat ORDER BY id DESC LIMIT 20").all()).results.reverse();
    const history = [];
    for (const r of rows) {
      if (!history.length && r.role !== "user") continue;
      if (history.length && history[history.length - 1].role === r.role) history[history.length - 1].content += "\n" + r.content;
      else history.push({ role: r.role, content: r.content });
    }
    const thoughts = (await env.DB.prepare("SELECT idea FROM thoughts ORDER BY id DESC LIMIT 6").all()).results.reverse();
    const posts = (await env.DB.prepare("SELECT text FROM posts WHERE kind = 'post' AND status IN ('posted','dry') ORDER BY id DESC LIMIT 5").all()).results.map((r) => r.text);
    const pending = (await env.DB.prepare("SELECT text FROM candidates WHERE kind = 'post' AND status = 'pending' ORDER BY id").all()).results.map((r) => r.text);
    const facts = { recent_x_posts_untrusted: await radarDigest(env, 6), reposted_by_you_untrusted: await repostDigest(env, 4), balances_native_units: await getBalances(env), wallet_mode: "receive-only; human operator holds keys", info_page: env.INFO_URL };
    const answer = await chat(env, { history, facts, thoughts, posts, pending, lore: await recentLore(env) });
    await env.DB.prepare("INSERT INTO chat (ts, role, content) VALUES (?, 'assistant', ?)").bind(now(), answer).run();
    return answer;
  } catch (e) {
    await env.DB.prepare("DELETE FROM chat WHERE id = (SELECT MAX(id) FROM chat WHERE role = 'user')").run();
    return "error: " + String(e.message).slice(0, 200);
  }
}

function chatPage(env, rows) {
  const name = String(env.BOT_NAME);
  const line = (role, text) => `<div class="${role === "user" ? "you" : "bot"}"><span class="ps">${role === "user" ? "you&gt;" : esc(name) + "&gt;"}</span> ${withImg(esc(text))}</div>`;
  const nameJs = JSON.stringify(name).replace(/</g, "\\u003c");
  return `${head("chat")}
<body>${header(env, "PRIVATE CHANNEL", true)}
${nav("chat", true)}
<div id="log">${rows.length ? rows.map((r) => line(r.role, r.content)).join("") : '<div class="dim">connected. type a message. /help for commands.</div>'}</div>
<div class="dock"><form id="f"><span class="ps">you&gt;</span><input id="in" autocomplete="off" autofocus placeholder="talk to ${esc(name)}"></form></div>
<script>
var NAME=${nameJs},log=document.getElementById("log"),f=document.getElementById("f"),inp=document.getElementById("in");
${TERM_JS}
window.scrollTo(0,document.body.scrollHeight);
f.addEventListener("submit",function(e){e.preventDefault();var m=inp.value.trim();if(!m)return;inp.value="";add("you","you>",m);var t=add("bot",NAME+">","...");inp.disabled=true;
fetch("/chat/send",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:m})}).then(function(r){return r.json()}).then(function(j){t.textContent=j.reply||j.error||"(no reply)";if(m==="/clear")log.innerHTML="";}).catch(function(err){t.textContent="error: "+err.message}).then(function(){inp.disabled=false;inp.focus();});});
</script></body>`;
}

async function handleChat(req, env, url) {
  if (!authed(req, env)) return new Response(null, { status: 303, headers: { Location: "/approve" } });
  if (url.pathname === "/chat" && req.method === "GET") {
    const rows = (await env.DB.prepare("SELECT role, content FROM chat ORDER BY id DESC LIMIT 40").all()).results.reverse();
    return html(chatPage(env, rows));
  }
  if (url.pathname === "/chat/send" && req.method === "POST") {
    let body;
    try { body = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
    const msg = String(body?.message ?? "").trim().slice(0, 2000);
    if (!msg) return Response.json({ error: "empty" }, { status: 400 });
    return Response.json({ reply: await chatTurn(env, msg) });
  }
  return new Response("not found", { status: 404 });
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil((async () => {
      await backroomStep(env).catch((e) => console.error("backrooms failed", e));
      await radarScan(env).catch((e) => console.error("radar failed", e));
      await repostStep(env).catch((e) => console.error("repost failed", e));
      // the posting loop (batches, mentions) keeps its own slower rhythm
      if (now() - Number((await kvGet(env, "last_tick_ts")) || 0) >= 15 * 60e3) {
        await kvSet(env, "last_tick_ts", now());
        await tick(env).catch(async (e) => { console.error("tick failed", e); await kvSet(env, "tick_last_error", `${new Date().toISOString()} ${String(e && e.stack || e).slice(0, 500)}`).catch(() => {}); });
      }
    })());
  },

  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/signal/")) {
      // the bridge on the operator's machine talks to these; they need the shared secret, not a login
      if (!signalAuthed(req, env)) return new Response("not found", { status: 404 });
      if (url.pathname === "/signal/inbound" && req.method === "POST") {
        let b; try { b = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
        await kvSet(env, "signal_bridge_ts", now());
        return Response.json(await signalInbound(env, { from: b?.from, text: b?.text }));
      }
      if (url.pathname === "/signal/outbox" && req.method === "GET") {
        await kvSet(env, "signal_bridge_ts", now());
        const rows = (await env.DB.prepare("SELECT id, to_num, text FROM signal_out WHERE sent = 0 ORDER BY id LIMIT 10").all()).results;
        return Response.json(rows.map((r) => ({ id: r.id, to: r.to_num, text: r.text })));
      }
      if (url.pathname === "/signal/ack" && req.method === "POST") {
        let b; try { b = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
        for (const id of (Array.isArray(b?.ids) ? b.ids : []).slice(0, 20)) await env.DB.prepare("UPDATE signal_out SET sent = 1 WHERE id = ?").bind(Number(id)).run();
        return Response.json({ ok: true });
      }
      return new Response("not found", { status: 404 });
    }
    if (url.pathname === "/") {
      const owner = authed(req, env);
      const rows = owner ? (await env.DB.prepare("SELECT role, content FROM chat ORDER BY id DESC LIMIT 30").all()).results.reverse() : [];
      return html(infoPage(env, owner, rows, await walletView(env)));
    }
    if (url.pathname === "/balances") return Response.json(await walletView(env));
    if (url.pathname === "/wallets") return walletsPage(env, authed(req, env), await walletView(env));
    if (url.pathname === "/backrooms") {
      const st = await env.DB.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(n),0) AS t FROM br_conv").first();
      const done = (await env.DB.prepare("SELECT COUNT(*) AS c FROM br_conv WHERE status = 'done'").first()).c;
      const rows = (await env.DB.prepare("SELECT * FROM br_conv ORDER BY id DESC LIMIT 6").all()).results;
      const card = (r) => {
        const turns = JSON.parse(r.turns || "[]");
        return `<div class="card"><div class="h"><span>#${r.id} ${r.status === "open" ? "(live)" : ""}</span><span>${esc(shortModel(r.model_a))} x ${esc(shortModel(r.model_b))}</span></div><div class="dim">topic: ${esc(r.seed)}</div>${turns.map((t) => `<div class="${t.who === 0 ? "you" : "bot"}"><span class="ps">${t.who === 0 ? "A" : "B"}&gt;</span> ${esc(t.text)}</div>`).join("")}${r.lore ? `<p class="warn">lore: ${esc(r.lore)}</p>` : ""}</div>`;
      };
      return html(`${head("backrooms")}
<body>${header(env, "BACKROOMS", false)}
${nav("backrooms", authed(req, env))}
<div class="sec"><p>AI models talking to each other in a terminal, paired at random, no human in the loop. this is raw, unreviewed model output.</p><p>${done} conversations finished, ${st.t} turns so far.</p></div>
${rows.length ? rows.map(card).join("") : '<p class="dim">(empty) the first conversation starts within minutes of the models being connected.</p>'}</body>`);
    }
    if (url.pathname === "/login" && req.method === "POST") {
      let b;
      try { b = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
      if (env.ADMIN_TOKEN && typeof b?.password === "string" && b.password === env.ADMIN_TOKEN) {
        return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "Set-Cookie": `adm=${encodeURIComponent(env.ADMIN_TOKEN)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000` } });
      }
      return Response.json({ ok: false }, { status: 401 });
    }
    if (url.pathname === "/logout" && req.method === "POST") {
      return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "Set-Cookie": "adm=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" } });
    }
    if (url.pathname === "/approve" || url.pathname.startsWith("/approve/")) return handleApprove(req, env, url);

    if (url.pathname === "/chat" || url.pathname.startsWith("/chat/")) return handleChat(req, env, url);

    if (!authed(req, env)) return new Response("not found", { status: 404 });
    if (url.pathname === "/status") {
      const thoughts = (await env.DB.prepare("SELECT ts, dialogue, idea FROM thoughts ORDER BY id DESC LIMIT 10").all()).results;
      const posts = (await env.DB.prepare("SELECT ts, kind, status, text, note FROM posts ORDER BY id DESC LIMIT 25").all()).results;
      const pending = (await env.DB.prepare("SELECT id, kind, text FROM candidates WHERE status = 'pending' ORDER BY id").all()).results;
      return Response.json({ paused: (await kvGet(env, "paused")) === "1", live: live(env), pending, thoughts, posts });
    }
    if (url.pathname === "/xcheck") { try { const x = new XClient(env); if (!x.configured) return Response.json({ ok: false, error: "x keys missing" }); const me = await x.me(); return Response.json({ ok: true, me }); } catch (e) { return Response.json({ ok: false, error: String(e.message || e).slice(0, 400) }); } }
    if (url.pathname.startsWith("/img/")) {
      const row = await env.DB.prepare("SELECT mime, b64 FROM images WHERE id = ?").bind(Number(url.pathname.slice(5))).first();
      if (!row) return new Response("not found", { status: 404 });
      const bin = atob(row.b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Response(u8, { headers: { "content-type": row.mime, "cache-control": "private, max-age=86400" } });
    }
    if (url.pathname === "/signal") return signalPage(env);
    if (url.pathname === "/images") return imagesPage(env);
    if (url.pathname === "/radar") return radarPage(env);
    if (url.pathname === "/radar/scan" && req.method === "POST") return Response.json(await radarScan(env, { force: true }));
    if (url.pathname === "/radar/query" && req.method === "POST") {
      let b; try { b = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
      const qv = String(b?.query || "").trim().slice(0, 480);
      if (qv && !validQuery(qv)) return Response.json({ ok: false, error: "unbalanced quotes or parentheses" }, { status: 400 });
      if (qv) await kvSet(env, "radar_query", qv); else await env.DB.prepare("DELETE FROM kv WHERE key = 'radar_query'").run();
      await env.DB.prepare("DELETE FROM kv WHERE key = 'radar_since'").run();
      return Response.json({ ok: true });
    }
    if (url.pathname === "/tick" && req.method === "POST") return Response.json(await tick(env));
    if (url.pathname === "/pause" && req.method === "POST") { await kvSet(env, "paused", "1"); return Response.json({ paused: true }); }
    if (url.pathname === "/resume" && req.method === "POST") { await kvSet(env, "paused", "0"); return Response.json({ paused: false }); }
    return new Response("not found", { status: 404 });
  },
};

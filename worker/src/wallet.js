import { planOf as __planOf, limitsFor as __limitsFor } from "./entitlements.js";
// Wallet: one saved payment card (encrypted with VAULT_KEY), spending limits, and purchase requests.
// The AI never sees card details. Every purchase waits for the user's Approve tap, and the user finishes checkout.
import { json, err, body, uid, now, seal, unseal } from "./util.js";
import { all, one, run } from "./db.js";

let ready = false;
async function tables(env) {
  if (ready) return;
  await run(env, "CREATE TABLE IF NOT EXISTS wallet (user_id TEXT PRIMARY KEY, card TEXT, last4 TEXT, brand TEXT, exp TEXT, holder TEXT, per_limit REAL DEFAULT 50, month_limit REAL DEFAULT 200, updated INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, item TEXT, merchant TEXT, url TEXT, amount REAL, reason TEXT, status TEXT, created INTEGER, decided INTEGER)");
  ready = true;
}
const luhn = (n) => { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = n.charCodeAt(i) - 48; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return s % 10 === 0; };
const brandOf = (n) => /^4/.test(n) ? "Visa" : /^(5[1-5]|2[2-7])/.test(n) ? "Mastercard" : /^3[47]/.test(n) ? "Amex" : /^6(011|5)/.test(n) ? "Discover" : "Card";
const monthStart = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
async function spentThisMonth(env, userId) {
  const r = await one(env, "SELECT COALESCE(SUM(amount), 0) AS s FROM purchases WHERE user_id = ? AND status = 'approved' AND decided >= ?", userId, monthStart());
  return Math.round(((r && r.s) || 0) * 100) / 100;
}

// The AI's tool: proposes a purchase. Nothing is bought until the user approves it.
export async function requestPurchase(env, user, convId, a) {
  await tables(env);
  if (!__limitsFor(await __planOf(env, user), user).wallet) return { output: { error: "Wallet purchases are included in Pro and Premium. Tell the user they can upgrade in Settings → Account." } };
  const w = await one(env, "SELECT last4, brand, per_limit, month_limit FROM wallet WHERE user_id = ? AND card IS NOT NULL", user.id);
  if (!w) return { output: { error: "No payment card saved. Ask the user to add one in Settings → Wallet (a capped virtual card is safest)." } };
  const amount = Math.round(Number(String(a.amount == null ? "" : a.amount).replace(/[$,]/g, "")) * 100) / 100;
  const item = String(a.item || "").trim().slice(0, 200), merchant = String(a.merchant || "").trim().slice(0, 120), url = String(a.url || "").trim().slice(0, 600);
  if (!item || !(amount > 0)) return { output: { error: "Give item and amount (total in USD, including shipping and tax if known)." } };
  if (url && !/^https:[/][/]/i.test(url)) return { output: { error: "The checkout link must be an https URL." } };
  if (amount > w.per_limit) return { output: { error: "$" + amount.toFixed(2) + " is over the user's per-purchase limit of $" + w.per_limit.toFixed(2) + ". Tell the user; they can raise it in Settings → Wallet." } };
  const spent = await spentThisMonth(env, user.id);
  if (spent + amount > w.month_limit) return { output: { error: "This would put the month at $" + (spent + amount).toFixed(2) + ", over the $" + w.month_limit.toFixed(2) + " monthly limit ($" + spent.toFixed(2) + " spent so far). Tell the user." } };
  const id = uid("pu");
  await run(env, "INSERT INTO purchases (id, user_id, conv_id, item, merchant, url, amount, reason, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)", id, user.id, convId || null, item, merchant, url, amount, String(a.reason || "").slice(0, 400), now());
  const p = { id, item, merchant, url, amount, reason: String(a.reason || "").slice(0, 400), card: w.brand + " •••• " + w.last4, status: "pending" };
  return { output: { status: "awaiting_approval", purchase_id: id, note: "The user sees an Approve / Decline card in chat. Nothing is charged until they approve and finish checkout. Do not call request_purchase again for this item; tell the user it's ready for their OK." }, ui: { purchase: p } };
}

export async function walletRoutes(env, req, path, user) {
  await tables(env);
  if (path === "/api/wallet" && req.method === "GET") {
    const w = await one(env, "SELECT last4, brand, exp, holder, per_limit, month_limit, card IS NOT NULL AS has FROM wallet WHERE user_id = ?", user.id);
    const purchases = await all(env, "SELECT id, item, merchant, url, amount, status, created, decided FROM purchases WHERE user_id = ? ORDER BY created DESC LIMIT 30", user.id);
    return json({ card: w && w.has ? { last4: w.last4, brand: w.brand, exp: w.exp, holder: w.holder } : null, per_limit: w ? w.per_limit : 50, month_limit: w ? w.month_limit : 200, spent_month: await spentThisMonth(env, user.id), purchases });
  }
  const b = await body(req);
  if (path === "/api/wallet/card" && req.method === "POST") {
    const number = String(b.number || "").replace(/[\s-]/g, "");
    const exp = String(b.exp || "").replace(/\s/g, ""), cvc = String(b.cvc || "").trim();
    if (!/^\d{13,19}$/.test(number) || !luhn(number)) return err("That card number doesn't look right.", 400);
    const m = exp.match(/^(\d{1,2})[/-]?(\d{2}|\d{4})$/);
    if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return err("Expiry should look like MM/YY.", 400);
    const yy = m[2].length === 4 ? Number(m[2]) : 2000 + Number(m[2]);
    if (Date.UTC(yy, Number(m[1]), 1) < Date.now()) return err("That card has expired.", 400);
    if (!/^\d{3,4}$/.test(cvc)) return err("Security code should be 3 or 4 digits.", 400);
    const expS = String(m[1]).padStart(2, "0") + "/" + String(yy).slice(2);
    const sealed = await seal(env, JSON.stringify({ number, exp: expS, cvc, holder: String(b.holder || "").slice(0, 80), zip: String(b.zip || "").slice(0, 12) }));
    await run(env, "INSERT INTO wallet (user_id, card, last4, brand, exp, holder, updated) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET card = excluded.card, last4 = excluded.last4, brand = excluded.brand, exp = excluded.exp, holder = excluded.holder, updated = excluded.updated", user.id, sealed, number.slice(-4), brandOf(number), expS, String(b.holder || "").slice(0, 80), now());
    return json({ ok: true, last4: number.slice(-4), brand: brandOf(number) });
  }
  if (path === "/api/wallet/limits" && req.method === "POST") {
    const per = Math.max(1, Math.min(100000, Number(b.per_limit) || 50)), mon = Math.max(1, Math.min(1000000, Number(b.month_limit) || 200));
    await run(env, "INSERT INTO wallet (user_id, per_limit, month_limit, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET per_limit = excluded.per_limit, month_limit = excluded.month_limit, updated = excluded.updated", user.id, per, mon, now());
    return json({ ok: true, per_limit: per, month_limit: mon });
  }
  if (path === "/api/wallet/remove" && req.method === "POST") {
    await run(env, "UPDATE wallet SET card = NULL, last4 = NULL, brand = NULL, exp = NULL, holder = NULL, updated = ? WHERE user_id = ?", now(), user.id);
    return json({ ok: true });
  }
  // The signed-in user (never the AI) can show the card once to copy it into an approved checkout.
  if (path === "/api/wallet/reveal" && req.method === "POST") {
    const p = await one(env, "SELECT id FROM purchases WHERE id = ? AND user_id = ? AND status = 'approved'", String(b.purchase_id || ""), user.id);
    if (!p) return err("Approve a purchase first.", 403);
    const w = await one(env, "SELECT card FROM wallet WHERE user_id = ? AND card IS NOT NULL", user.id);
    if (!w) return err("No card saved.", 404);
    return json(JSON.parse(await unseal(env, w.card)));
  }
  if (path === "/api/purchases/resolve" && req.method === "POST") {
    const p = await one(env, "SELECT * FROM purchases WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!p) return err("That purchase request is gone.", 404);
    if (p.status !== "pending") return json({ ok: true, status: p.status });
    if (now() - p.created > 86400000) { await run(env, "UPDATE purchases SET status = 'expired', decided = ? WHERE id = ?", now(), p.id); return json({ ok: true, status: "expired" }); }
    if (b.approve) {
      const w = await one(env, "SELECT per_limit, month_limit FROM wallet WHERE user_id = ?", user.id);
      const spent = await spentThisMonth(env, user.id);
      if (w && spent + p.amount > w.month_limit) return err("Approving this would go over your monthly limit ($" + w.month_limit + "). Raise it in Settings → Wallet first.", 400);
    }
    const status = b.approve ? "approved" : "declined";
    await run(env, "UPDATE purchases SET status = ?, decided = ? WHERE id = ?", status, now(), p.id);
    return json({ ok: true, status, url: p.url });
  }
  return err("Not found", 404);
}

// ---------------- Investing through Alpaca. Practice (paper) account by default; every trade waits for Approve.
let investReady = false;
async function investTables(env) {
  if (investReady) return;
  await run(env, "CREATE TABLE IF NOT EXISTS invest (user_id TEXT PRIMARY KEY, keys TEXT, mode TEXT DEFAULT 'paper', per_trade REAL DEFAULT 100, updated INTEGER)");
  await run(env, "CREATE TABLE IF NOT EXISTS trades (id TEXT PRIMARY KEY, user_id TEXT, conv_id TEXT, symbol TEXT, side TEXT, notional REAL, qty REAL, mode TEXT, reason TEXT, status TEXT, result TEXT, created INTEGER, decided INTEGER)");
  investReady = true;
}
const ALP = (mode) => mode === "live" ? "https://api.alpaca.markets" : "https://paper-api.alpaca.markets";
async function alpRaw(base, k, method, p, bodyObj) {
  const res = await fetch(base + p, { method, headers: { "APCA-API-KEY-ID": k.key, "APCA-API-SECRET-KEY": k.secret, "content-type": "application/json", accept: "application/json" }, body: bodyObj ? JSON.stringify(bodyObj) : undefined });
  const t = await res.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!res.ok) throw new Error("Alpaca " + res.status + ": " + String(j.message || t).slice(0, 200));
  return j;
}
async function alp(env, userId, method, p, bodyObj) {
  await investTables(env);
  const r = await one(env, "SELECT keys, mode FROM invest WHERE user_id = ? AND keys IS NOT NULL", userId);
  if (!r) throw new Error("Investing isn't connected. Add Alpaca API keys in Settings → Wallet.");
  return { j: await alpRaw(ALP(r.mode), JSON.parse(await unseal(env, r.keys)), method, p, bodyObj), mode: r.mode };
}
const n2 = (x) => Math.round(Number(x || 0) * 100) / 100;
async function portfolioView(env, userId) {
  const [{ j: a, mode }, { j: pos }] = await Promise.all([alp(env, userId, "GET", "/v2/account"), alp(env, userId, "GET", "/v2/positions")]);
  return { account: mode === "live" ? "LIVE (real money)" : "Practice (paper money)", equity: n2(a.equity), cash: n2(a.cash), buying_power: n2(a.buying_power), day_change: n2(Number(a.equity) - Number(a.last_equity)), positions: (pos || []).slice(0, 25).map((p) => ({ symbol: p.symbol, qty: Number(p.qty), value: n2(p.market_value), avg_cost: n2(p.avg_entry_price), price: n2(p.current_price), gain: n2(p.unrealized_pl), gain_pct: n2(Number(p.unrealized_plpc) * 100) })) };
}
export async function investPortfolio(env, user) {
  try { return { output: await portfolioView(env, user.id) }; } catch (e) { return { output: { error: e.message } }; }
}
export async function requestTrade(env, user, convId, a) {
  await investTables(env);
  const s = await one(env, "SELECT mode, per_trade FROM invest WHERE user_id = ? AND keys IS NOT NULL", user.id);
  if (!s) return { output: { error: "Investing isn't connected. Ask the user to add Alpaca API keys in Settings → Wallet (practice account is the default)." } };
  const symbol = String(a.symbol || "").trim().toUpperCase().replace(/[^A-Z0-9./]/g, "");
  const side = String(a.side || "buy").toLowerCase() === "sell" ? "sell" : "buy";
  const notional = a.amount_usd != null && a.amount_usd !== "" ? n2(String(a.amount_usd).replace(/[$,]/g, "")) : null;
  const qty = a.qty != null && a.qty !== "" ? Number(a.qty) : null;
  if (!symbol) return { output: { error: "Give a ticker symbol (e.g. VOO, AAPL, BTC/USD)." } };
  if (!(notional > 0) && !(qty > 0)) return { output: { error: "Give amount_usd (dollars to buy/sell) or qty (shares)." } };
  if (side === "buy" && !(notional > 0)) return { output: { error: "For buys, give amount_usd so the user's per-trade limit can be checked." } };
  if (notional > s.per_trade) return { output: { error: "$" + notional + " is over the user's per-trade limit of $" + s.per_trade + ". Tell them; they can change it in Settings → Wallet." } };
  const id = uid("tr");
  await run(env, "INSERT INTO trades (id, user_id, conv_id, symbol, side, notional, qty, mode, reason, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)", id, user.id, convId || null, symbol, side, notional, qty, s.mode, String(a.reason || "").slice(0, 400), now());
  const t = { id, symbol, side, notional, qty, mode: s.mode, reason: String(a.reason || "").slice(0, 400), status: "pending" };
  return { output: { status: "awaiting_approval", trade_id: id, account: s.mode === "live" ? "live" : "practice", note: "The user sees an Approve / Decline card. The order is only placed if they approve. Don't request it again; tell them it's ready." }, ui: { trade: t } };
}
export async function investRoutes(env, req, path, user) {
  await investTables(env);
  if (path === "/api/invest" && req.method === "GET") {
    const s = await one(env, "SELECT mode, per_trade, keys IS NOT NULL AS has FROM invest WHERE user_id = ?", user.id);
    const trades = await all(env, "SELECT id, symbol, side, notional, qty, mode, status, result, created FROM trades WHERE user_id = ? ORDER BY created DESC LIMIT 20", user.id);
    let pf = null, error = null;
    if (s && s.has) { try { pf = await portfolioView(env, user.id); } catch (e) { error = e.message; } }
    return json({ connected: !!(s && s.has), mode: s ? s.mode : "paper", per_trade: s ? s.per_trade : 100, portfolio: pf, error, trades });
  }
  const b = await body(req);
  if (path === "/api/invest/keys" && req.method === "POST") {
    const k = { key: String(b.key || "").trim(), secret: String(b.secret || "").trim() };
    const mode = b.mode === "live" ? "live" : "paper";
    if (!k.key || !k.secret) return err("Paste both the API key ID and the secret key.", 400);
    try { await alpRaw(ALP(mode), k, "GET", "/v2/account"); } catch (e) { return err("Alpaca didn't accept those keys for the " + (mode === "live" ? "live" : "paper") + " account: " + e.message, 400); }
    await run(env, "INSERT INTO invest (user_id, keys, mode, updated) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET keys = excluded.keys, mode = excluded.mode, updated = excluded.updated", user.id, await seal(env, JSON.stringify(k)), mode, now());
    return json({ ok: true, mode });
  }
  if (path === "/api/invest/settings" && req.method === "POST") {
    const per = Math.max(1, Math.min(1000000, Number(b.per_trade) || 100));
    await run(env, "UPDATE invest SET per_trade = ?, updated = ? WHERE user_id = ?", per, now(), user.id);
    return json({ ok: true, per_trade: per });
  }
  if (path === "/api/invest/remove" && req.method === "POST") {
    await run(env, "UPDATE invest SET keys = NULL, updated = ? WHERE user_id = ?", now(), user.id);
    return json({ ok: true });
  }
  if (path === "/api/trades/resolve" && req.method === "POST") {
    const t = await one(env, "SELECT * FROM trades WHERE id = ? AND user_id = ?", String(b.id || ""), user.id);
    if (!t) return err("That trade request is gone.", 404);
    if (t.status !== "pending") return json({ ok: true, status: t.status, result: t.result });
    if (now() - t.created > 6 * 3600000) { await run(env, "UPDATE trades SET status = 'expired', decided = ? WHERE id = ?", now(), t.id); return json({ ok: true, status: "expired" }); }
    if (!b.approve) { await run(env, "UPDATE trades SET status = 'declined', decided = ? WHERE id = ?", now(), t.id); return json({ ok: true, status: "declined" }); }
    const cur = await one(env, "SELECT mode FROM invest WHERE user_id = ?", user.id);
    if (!cur || cur.mode !== t.mode) { await run(env, "UPDATE trades SET status = 'expired', decided = ? WHERE id = ?", now(), t.id); return err("The account switched between practice and live since this was proposed. Ask Novion again.", 400); }
    const crypto = t.symbol.includes("/");
    const order = { symbol: t.symbol, side: t.side, type: "market", time_in_force: crypto ? "gtc" : "day" };
    if (t.notional > 0) order.notional = String(t.notional); else order.qty = String(t.qty);
    let status = "failed", result = "";
    try { const { j } = await alp(env, user.id, "POST", "/v2/orders", order); status = "placed"; result = "Order " + j.status + " (" + j.id + ")"; }
    catch (e) { result = e.message; }
    await run(env, "UPDATE trades SET status = ?, result = ?, decided = ? WHERE id = ?", status, result, now(), t.id);
    return json({ ok: true, status, result });
  }
  return err("Not found", 404);
}

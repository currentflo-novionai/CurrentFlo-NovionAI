// Novion 1.1.4 in a real browser, against the real worker code (test/serve30.mjs).
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const B = "http://localhost:" + (process.env.PORT || 8730), O = new URL("../out/", import.meta.url).pathname; (await import("node:fs")).mkdirSync(O, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);
const calls = async () => (await fetch(B + "/__test/calls")).json();
const sql = async (q) => (await fetch(B + "/__test/sql?q=" + encodeURIComponent(q))).json();
async function open(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|posthog|net::ERR|favicon|manifest|service worker|sw\.js/i.test(m.text())) errs.push("console: " + m.text()); });
  return { ctx, page, errs };
}
const pill = (page, scope) => page.locator((scope || "") + " .pillbtn.eff30");
const menuItems = async (page) => page.locator(".menu .mi").evaluateAll((els) => els.map((e) => { const s = e.querySelector("small"), d = e.querySelector("div"); const lab = d && d.childNodes[0] ? d.childNodes[0].textContent : e.textContent; return (lab + " " + (s ? s.textContent : "")).replace(/\s+/g, " ").trim(); }));
const pick = async (page, scope, label) => { await pill(page, scope).click(); await page.locator(".menu .mi", { hasText: new RegExp("^" + label + "(?! High)") }).first().click(); };
const sendMsg = async (page, text) => { await page.locator(".composer textarea").fill(text); await page.locator(".composer textarea").press("Enter"); };
const idle = async (page, ms) => page.waitForFunction(() => !document.querySelector(".msg.ai .body.cursor") && document.querySelectorAll(".msg.ai .actions").length > 0, null, { timeout: ms || 30000 });

// ---- A. Front door: the effort picker sits next to Start; the two long levels need an account.
const d = await open(1280, 900); let page = d.page;
await fetch(B + "/__test/reset");
await page.goto(B + "/"); await page.waitForSelector(".front .fd-box");
assert.equal(await pill(page, ".front .fd-box").count(), 1); assert.equal((await pill(page, ".front").textContent()).trim(), "Medium");
await pill(page, ".front").click();
let items = await menuItems(page);
assert.equal(items.length, 6); assert.match(items[5], /^Plan first/); assert.match(items[0], /^Low Instant answers$/); assert.match(items[1], /^Medium Balanced/); assert.match(items[2], /^High Thinks harder/);
assert.match(items[3], /^Extra Long jobs, up to 90 minutes · free account$/); assert.match(items[4], /^Extra High Deepest work, up to 3 hours · free account$/);
await page.waitForTimeout(400); await page.screenshot({ path: O + "a1-frontdoor-menu.png" });
await page.locator(".menu .mi", { hasText: /^High/ }).click();
assert.equal((await pill(page, ".front").textContent()).trim(), "High");
await pill(page, ".front").click(); await page.locator(".menu .mi", { hasText: /^Extra High/ }).click();
await page.waitForSelector(".toast"); assert.match(await page.locator(".toast").last().textContent(), /Extra High needs a free Novion account/);
assert.equal((await pill(page, ".front").textContent()).trim(), "High");
ok("front door: five levels, High picked, Extra High asks for a free account");

// ---- B. Sending from the front door uses the picked level; the reasoning shows live, then collapses to "Thought for Ns".
await page.locator(".fd-in").fill("Think slowly about why the sky is blue."); await page.locator(".fd-in").press("Enter");
await page.waitForSelector(".msg.ai details.think30.live", { timeout: 20000 });
await page.waitForFunction(() => { const p = document.querySelector(".think30 .tp30"); return p && p.textContent.length > 8; }, null, { timeout: 10000 });
const liveLbl = await page.locator(".think30 .tl30").textContent(); assert.match(liveLbl, /^Thinking…/);
assert.equal(await page.locator(".msg.ai .live-status:visible").count(), 0, "no second Thinking line while the thought is streaming");
assert.equal(await page.locator(".msg.ai .body").last().evaluate((e) => getComputedStyle(e, "::before").content), "none");
assert.equal(await page.locator(".msg.ai details.think30").evaluate((e) => e.open), false, "collapsed while thinking");
assert.equal(await page.locator(".msg.ai details.think30").evaluate((e) => getComputedStyle(e).display), "block");
await page.screenshot({ path: O + "b1-thinking-live.png" });
await idle(page);
assert.match(await page.locator(".think30 .tl30").textContent(), /^Thought for \d+s$/);
assert.equal(await page.locator(".think30").evaluate((e) => e.classList.contains("live")), false);
await page.locator(".think30 > summary").click();
assert.match(await page.locator(".think30 .tx").textContent(), /weigh the options one by one/);
assert.match(await page.locator(".msg.ai .body").last().textContent(), /Here is the careful answer\./);
let c = await calls(); assert.equal(c[c.length - 1].level, "High"); assert.equal(c[c.length - 1].effort, "high"); assert.equal(c[c.length - 1].model, "@cf/openai/gpt-oss-120b");
await page.screenshot({ path: O + "b2-thought-open.png" });
ok("reasoning: live 'Thinking…' line with the newest thought, then 'Thought for Ns', expandable; sent at High on the bigger free model");

// ---- C. No Bots, Tasks or Autopilot anywhere; the picker is in the chat box, once, and remembers the level.
const nav = await page.locator(".side .navitem, #side .navitem, .navitem").evaluateAll((els) => els.map((e) => e.textContent.trim()));
assert.ok(nav.includes("Code") && nav.includes("Pipelines") && !nav.includes("Arcade"), nav.join(","));
assert.ok(!nav.some((t) => /^(Bots|Autopilot|Tasks)/.test(t)), nav.join(","));
assert.equal(await pill(page, ".composer").count(), 1); assert.equal((await pill(page, ".composer").textContent()).trim(), "High");
const box = await pill(page, ".composer").boundingBox(), sb = await page.locator(".composer .send").boundingBox();
assert.ok(box.x + box.width <= sb.x + 2 && Math.abs((box.y + box.height / 2) - (sb.y + sb.height / 2)) < 8, "the picker sits just left of Send");
ok("menus: Code, Pipelines; no Arcade (its own site since 1.2.0), Bots, Tasks or Autopilot; picker next to Send");

// ---- D. Low: instant answer on the light model; the level is saved for the account and survives a reload.
await pick(page, ".composer", "Low");
await sendMsg(page, "What is 2+2?"); await page.waitForFunction(() => document.querySelectorAll(".msg.ai").length >= 2); await idle(page);
c = await calls(); assert.equal(c[c.length - 1].level, "Low"); assert.equal(c[c.length - 1].effort, "low"); assert.equal(c[c.length - 1].model, "@cf/openai/gpt-oss-20b");
await page.waitForTimeout(300);
let st = await sql("SELECT data FROM settings"); assert.equal(JSON.parse(st[0].data).effort, "low");
await page.reload(); await page.waitForSelector(".composer .pillbtn.eff30");
assert.equal((await pill(page, ".composer").textContent()).trim(), "Low");
assert.match(await page.locator(".msg.ai .think30 .tl30").first().textContent(), /^Thought (for \d+s|process)$/);
ok("Low answers on the light model; the level is saved and survives a reload; saved reasoning is still there");

// ---- E. The "+" menu has no Extended thinking; Settings has one Effort field and no model to pick.
await page.locator(".composer .plusb").click();
items = await menuItems(page); assert.ok(items.some((t) => /^Research/.test(t)), items.join(" | ")); assert.ok(!items.some((t) => /Extended thinking|Think harder/.test(t)), items.join(" | "));
await page.keyboard.press("Escape"); await page.mouse.click(5, 5);
ok("the + menu has no Extended thinking");

// ---- F. With an account, Extra High works: a long job that hands off, shows its clock, is reviewed, and reports how long it worked.
await fetch(B + "/__test/promote"); await fetch(B + "/__test/reset");
await page.goto(B + "/"); await page.waitForSelector(".composer .pillbtn.eff30");
await pill(page, ".composer").click(); items = await menuItems(page); assert.ok(!items.some((t) => /free account/.test(t)), items.join(" | "));
await page.locator(".menu .mi", { hasText: /^Extra High/ }).click();
assert.equal((await pill(page, ".composer").textContent()).trim(), "Extra High"); assert.equal(await pill(page, ".composer").getAttribute("data-e"), "xhigh");
await sendMsg(page, "Long job please: work through every part.");
await page.waitForFunction(() => { const t = document.querySelector(".live-status .lt30"); return t && /\dm \d+s · Extra High/.test(t.textContent); }, null, { timeout: 60000 });
const clock = await page.locator(".live-status .lt30").textContent();
await page.screenshot({ path: O + "f1-long-job-clock.png" });
await idle(page, 90000);
assert.match(await page.locator(".msg.ai .body").last().textContent(), /The long job is finished: 14 parts done and checked\./);
const worked = await page.locator(".msg.ai .actions .worked30").last().textContent(); assert.match(worked, /^Worked for 2m \d+s · Extra High$/);
c = await calls(); assert.ok(c.length >= 17, "calls: " + c.length); assert.ok(c.every((x) => x.level === "Extra High" && x.effort === "high" && x.model === "@cf/openai/gpt-oss-120b"), JSON.stringify(c.slice(0, 3)));
assert.equal(c.filter((x) => x.review).length, 2, "two reviews");
const m = JSON.parse((await sql("SELECT content FROM msgs WHERE role = 'assistant' ORDER BY id DESC LIMIT 1"))[0].content);
assert.equal(m.tools.length, 14); assert.equal(m.effort, "xhigh"); assert.ok(m.ms >= 130000); assert.ok(!m.pending);
await page.screenshot({ path: O + "f2-long-job-done.png" });
ok("Extra High: " + c.length + " model calls across a hand-off, clock '" + clock + "', two reviews, '" + worked + "'");

// ---- G. Settings: one Effort field with the five levels, no default model; saving moves the picker.
await page.locator(".me").click(); await page.waitForTimeout(250);
await page.locator("text=General").first().click(); await page.waitForSelector("select.sel");
const fields = await page.locator(".field label").evaluateAll((els) => els.map((e) => e.textContent.trim()));
assert.ok(fields.includes("Effort"), fields.join(",")); assert.ok(!fields.includes("Default model") && !fields.includes("Reasoning effort"), fields.join(","));
const effSel = page.locator(".field", { hasText: "Effort" }).locator("select");
const opts = await effSel.locator("option").evaluateAll((els) => els.map((e) => e.value + "=" + e.textContent));
assert.deepEqual(opts.map((o) => o.split("=")[0]), ["low", "medium", "high", "extra", "xhigh"]); assert.equal(await effSel.inputValue(), "xhigh");
await page.screenshot({ path: O + "g1-settings-general.png" });
await effSel.selectOption("medium"); await page.locator("button.btn", { hasText: /^Save$/ }).first().click(); await page.waitForSelector(".toast");
st = await sql("SELECT data FROM settings"); assert.equal(JSON.parse(st[0].data).effort, "medium");
assert.equal(await page.evaluate(() => localStorage.getItem("novion_effort30")), "medium");
ok("Settings: one Effort field with five levels, no model to pick; saving moves the picker");
assert.deepEqual(d.errs, [], d.errs.join("\n")); await d.ctx.close();

// ---- H. Phone: the picker fits in the box, and the tab bar has no Bots tab.
const p = await open(390, 844); page = p.page;
await page.goto(B + "/"); await page.waitForSelector(".front .fd-box");
let fb = await pill(page, ".front").boundingBox(); assert.ok(fb.x >= 0 && fb.x + fb.width <= 390);
await page.screenshot({ path: O + "h1-phone-frontdoor.png" });
await page.locator(".fd-in").fill("Hello from a phone"); await page.locator(".fd-go").click();
await page.waitForSelector(".msg.ai"); await idle(page);
const tabs = await page.locator(".tabbar button").evaluateAll((els) => els.map((e) => e.textContent.trim()));
assert.ok(tabs.includes("Chat") && !tabs.includes("Arcade"), tabs.join(",")); assert.ok(!tabs.some((t) => /Bots|Tasks|Autopilot/.test(t)), tabs.join(","));
const row = await page.locator(".composer .row").boundingBox(), pb = await pill(page, ".composer").boundingBox(), s2 = await page.locator(".composer .send").boundingBox();
assert.ok(pb.x >= row.x && s2.x + s2.width <= 390 && pb.x + pb.width <= s2.x + 2, JSON.stringify({ row, pb, s2 }));
await pill(page, ".composer").click(); await page.waitForSelector(".menu");
const mb = await page.locator(".menu").boundingBox(); assert.ok(mb.x >= 0 && mb.x + mb.width <= 390 && mb.y >= 0);
await page.screenshot({ path: O + "h2-phone-chat-menu.png" });
ok("phone: picker fits on the front door and in the chat box; tabs are " + tabs.join(", "));
assert.deepEqual(p.errs, [], p.errs.join("\n")); await p.ctx.close();

// ---- I. The homepage demo still plays, with the same menus.
const e = await open(1100, 720); page = e.page;
await page.goto(B + "/demo"); await page.waitForSelector(".composer", { timeout: 20000 }); await page.waitForTimeout(4000);
const dnav = await page.locator(".navitem").evaluateAll((els) => els.map((x) => x.textContent.trim()));
assert.ok(!dnav.some((t) => /^(Bots|Autopilot|Tasks)/.test(t)), dnav.join(","));
await page.screenshot({ path: O + "i1-demo.png" });
assert.deepEqual(e.errs, [], e.errs.join("\n")); await e.ctx.close();
ok("the homepage demo plays without errors");
await browser.close();
console.log("BROWSER30 PASSED (" + n + " checks)");

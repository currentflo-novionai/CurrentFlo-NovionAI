// Novion 1.2.0 (v35) in a real browser: no Arcade in the app, an approved plan shown as the task list, one card per file.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const B = "http://localhost:" + (process.env.PORT || 8735), O = new URL("../out/", import.meta.url).pathname; (await import("node:fs")).mkdirSync(O, { recursive: true });
fs.mkdirSync(O, { recursive: true });
const sql = async (q) => (await fetch(B + "/__test/sql?q=" + encodeURIComponent(q))).json();
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("novion_effort30", "medium"); } catch (e) {} });
const page = await ctx.newPage(); const errs = [];
page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|posthog|net::ERR|favicon|manifest|service worker|sw\.js/i.test(m.text())) errs.push("console: " + m.text()); });
const reqs = []; page.on("request", (r) => { if (/\/api\/(chat|steer)$/.test(r.url())) reqs.push({ url: r.url(), body: r.postData() }); });
const idle = () => page.waitForFunction(() => !document.querySelector(".msg.ai .body.cursor") && document.querySelectorAll(".msg.ai .actions").length > 0, null, { timeout: 60000 });
await fetch(B + "/__test/reset?fail=0");
await page.goto(B + "/"); await page.waitForSelector(".front .fd-box");

// 1. Plan first, then Build it: the approved steps are the task list while the work runs
await page.locator(".front .eff30").click();
await page.locator(".menu .mi", { hasText: "Plan first" }).click();
await page.locator(".fd-in").fill("Plan a dice app in Python with tests"); await page.locator(".fd-in").press("Enter");
await page.waitForSelector(".msg.ai .plan33 .pl33-go", { timeout: 30000 }); await idle();
assert.equal(await page.locator(".msg.ai details.todos32").count(), 0, "no task list while planning");
await page.locator(".pl33-go").click();
await page.waitForSelector(".msg.ai details.todos32", { timeout: 20000 });
const early = await page.evaluate(() => { const d = document.querySelectorAll(".msg.ai details.todos32"), last = d[d.length - 1]; return { items: Array.from(last.querySelectorAll("li")).map((l) => l.textContent.trim()), working: !!document.querySelector(".msg.ai .body.cursor") || !document.querySelectorAll(".msg.ai")[1].querySelector(".actions") }; });
assert.deepEqual(early.items, ["Write dice.py with roll(sides, seed)", "Write tests/test_dice.py", "Run python -m pytest -q"]);
assert.ok(early.working, "the list is up while Novion is still working");
await page.locator(".msg.ai details.todos32").last().screenshot({ path: O + "v35-plan-tasks.png" });
await idle();
const done = await page.evaluate(() => { const d = document.querySelectorAll(".msg.ai details.todos32"), last = d[d.length - 1]; return { n: d.length, label: last.querySelector("summary").textContent.replace(/\s+/g, " ").trim() }; });
assert.equal(done.n, 1, "one task list, not two"); assert.match(done.label, /3 of 3/);
const calls = await (await fetch(B + "/__test/calls")).json();
assert.ok(calls.some((c) => c.approved), "the model was told the plan is approved and already in its list");
ok("Build it: the plan's three steps are the task list from the start and end at 3 of 3");

await page.reload(); await page.waitForSelector(".msg.ai details.todos32");
assert.equal(await page.locator(".msg.ai details.todos32").count(), 1);
ok("after a reload the task list is still there once");

// 2. one card per file, however many times it was edited
await page.getByRole("button", { name: "New chat" }).first().click();
await page.waitForFunction(() => !document.querySelector(".msg.ai"));
const ta = page.locator(".composer textarea").first();
await ta.fill("Write a unit converter in Python with a test"); await ta.press("Enter");
await page.waitForSelector(".msg.ai .actions", { timeout: 60000 }); await idle();
const cards = await page.evaluate(() => Array.from(document.querySelectorAll(".msg.ai .card[data-art35] .t b")).map((b) => b.textContent));
assert.deepEqual(cards.slice().sort(), ["conv.py", "tests/test_conv.py"], "cards: " + cards.join(", "));
const conv = (await sql("SELECT version FROM artifacts WHERE title = 'conv.py'"))[0];
assert.ok(conv.version >= 3, "conv.py really was edited more than once (version " + conv.version + ")");
await page.locator(".msg.ai").last().screenshot({ path: O + "v35-cards.png" });
ok("a file written once and edited twice shows one card, and so does its test file");
await page.reload(); await page.waitForSelector(".msg.ai .card[data-art35]");
const again = await page.evaluate(() => Array.from(document.querySelectorAll(".msg.ai .card[data-art35] .t b")).map((b) => b.textContent));
assert.deepEqual(again.slice().sort(), ["conv.py", "tests/test_conv.py"], "after reload: " + again.join(", "));
ok("the same holds after a reload");

// 3. the Arcade is not in the app any more
const nav = await page.evaluate(() => Array.from(document.querySelectorAll(".side .navitem")).map((b) => b.textContent.trim()));
assert.ok(nav.includes("Code") && nav.includes("Pipelines") && !nav.includes("Arcade"), nav.join(","));
assert.equal(await page.locator("iframe.arc27").count(), 0);
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const pp = await phone.newPage(); await pp.goto(B + "/"); await pp.waitForSelector(".front .fd-box");
await pp.locator(".fd-in").fill("Hello from a phone"); await pp.locator(".fd-go").click();
await pp.waitForSelector(".msg.ai .actions", { timeout: 60000 });
const tabs = await pp.locator(".tabbar button").evaluateAll((els) => els.map((e) => e.textContent.trim()));
assert.ok(tabs.includes("Chat") && tabs.includes("Code") && !tabs.includes("Arcade"), "phone tabs: " + tabs.join(","));
await pp.screenshot({ path: O + "v35-phone.png" });
ok("no Arcade item in the menu and no Arcade tab on a phone");

assert.deepEqual(errs, [], errs.join("\n"));
ok("no page errors");
await browser.close();
console.log("BROWSER35 PASSED (" + n + " checks)");

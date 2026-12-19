// Novion v32 in a real browser: the live task list (todo_write) and Undo / Redo of a reply's file changes.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const B = "http://localhost:" + (process.env.PORT || 8732), O = new URL("../out/", import.meta.url).pathname; (await import("node:fs")).mkdirSync(O, { recursive: true });
fs.mkdirSync(O, { recursive: true });
const sql = async (q) => (await fetch(B + "/__test/sql?q=" + encodeURIComponent(q))).json();
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => {
  try { localStorage.setItem("novion_effort30", "medium"); } catch (e) {}
  window.__td = [];
  const rec = () => { const d = document.querySelector(".msg.ai details.todos32"); if (!d) return; const s = { open: d.open, head: d.querySelector(".tdh32").textContent, meta: d.querySelector(".tdm32").textContent, items: Array.from(d.querySelectorAll("li.td32")).map((l) => l.className.replace("td32 ", "") + ":" + l.textContent) }; const k = JSON.stringify(s); if (!window.__td.length || JSON.stringify(window.__td[window.__td.length - 1]) !== k) window.__td.push(s); };
  addEventListener("DOMContentLoaded", () => new MutationObserver(rec).observe(document.body, { childList: true, subtree: true, attributes: true }));
});
const page = await ctx.newPage(); const errs = [];
page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|posthog|net::ERR|favicon|manifest|service worker|sw\.js/i.test(m.text())) errs.push("console: " + m.text()); });
await fetch(B + "/__test/reset?fail=0");
await page.goto(B + "/"); await page.waitForSelector(".front .fd-box");
await page.locator(".fd-in").fill("Build a tip calculator in Python with tests"); await page.locator(".fd-in").press("Enter");

// live: the card shows up, the current item spins, and the header names what is being worked on
await page.waitForSelector(".msg.ai details.todos32", { timeout: 20000 });
await page.waitForFunction(() => document.querySelector(".msg.ai details.todos32 li.td32.in_progress") && /Run the tests/.test(document.querySelector(".msg.ai details.todos32 li.td32.in_progress").textContent), null, { timeout: 30000 });
await page.screenshot({ path: O + "v32-live.png" });
const spin = await page.locator(".msg.ai li.td32.in_progress .box32").evaluate((e) => getComputedStyle(e).animationName);
assert.equal(spin, "spin32");
await page.waitForFunction(() => !document.querySelector(".msg.ai .body.cursor") && document.querySelectorAll(".msg.ai .actions").length > 0, null, { timeout: 60000 });
const snaps = await page.evaluate(() => window.__td);
console.log("  card states: " + JSON.stringify(snaps.map((s) => s.head + " | " + s.meta)));
assert.ok(snaps.some((s) => s.meta === "0 of 3 done" && s.head === "Write the tip calculator" && s.open), "first state: open, working on the first item");
assert.ok(snaps.some((s) => s.meta === "2 of 3 done" && s.head === "Run the tests"));
const fin = snaps[snaps.length - 1];
assert.equal(fin.meta, "3 of 3 done"); assert.equal(fin.head, "Tasks done"); assert.equal(fin.open, false, "a finished list folds away");
assert.deepEqual(fin.items, ["completed:Write the tip calculator", "completed:Write the tests", "completed:Run the tests"]);
ok("the task list appears live, the current item spins and names the work, and it folds away once every item is done");

// the steps don't list the task-list updates as work, and the card sits above them
const order = await page.locator(".msg.ai").first().evaluate((w) => Array.from(w.children[1].children).map((c) => c.className.split(" ")[0]));
assert.ok(order.indexOf("todos32") >= 0 && order.indexOf("todos32") < order.indexOf("steps"), JSON.stringify(order));
const head = (await page.locator(".msg.ai .steps .slbl").textContent()).trim();
assert.equal(head, "Wrote 2 files and ran the tests"); assert.match(await page.locator(".msg.ai .steps .smeta").textContent(), /^2 steps/);
ok("the steps show only the real work (Wrote 2 files and ran the tests, 2 steps), under the task list");

// reload: drawn the same from the saved reply
await page.reload(); await page.waitForSelector(".msg.ai details.todos32");
const re = await page.locator(".msg.ai details.todos32").evaluate((d) => ({ open: d.open, meta: d.querySelector(".tdm32").textContent, n: d.querySelectorAll("li.td32.completed").length }));
assert.deepEqual(re, { open: false, meta: "3 of 3 done", n: 3 });
await page.locator(".msg.ai details.todos32 > summary").click();
await page.locator(".msg.ai details.todos32").screenshot({ path: O + "v32-tasks.png" });
ok("after a reload the saved task list draws the same");

// undo / redo
const cv = (await sql("SELECT id FROM convs ORDER BY created DESC LIMIT 1"))[0].id;
const files = async () => (await sql("SELECT title, version, content FROM artifacts WHERE conv_id = '" + cv + "' ORDER BY title")).map((r) => r.title + "@" + r.version);
assert.deepEqual(await files(), ["tests/test_tip.py@1", "tip.py@1"]);
const btn = page.locator(".msg.ai .actions .undo32").last();
assert.equal(await btn.textContent(), "Undo changes");
await btn.click(); assert.equal(await btn.textContent(), "Tap again to undo this reply's file changes");
assert.deepEqual(await files(), ["tests/test_tip.py@1", "tip.py@1"], "one tap does nothing yet");
await btn.click();
await page.waitForFunction(() => /Undone/.test((document.querySelector(".toast") || document.body).textContent), null, { timeout: 10000 }).catch(() => {});
await page.waitForSelector(".msg.ai .actions .undone32", { timeout: 10000 });
assert.deepEqual(await files(), [], "the files this reply created are taken away");
assert.equal(await page.locator(".msg.ai .actions .undo32").last().textContent(), "Redo changes");
await page.locator(".msg.ai .actions").last().screenshot({ path: O + "v32-undone.png" });
ok("Undo changes asks for a second tap, then removes the reply's new files and offers Redo");
await page.locator(".msg.ai .actions .undo32").last().click(); await page.locator(".msg.ai .actions .undo32").last().click();
await page.waitForFunction(() => !document.querySelector(".msg.ai .actions .undone32") && /Undo changes/.test((document.querySelector(".msg.ai .actions .undo32") || {}).textContent || ""), null, { timeout: 10000 });
assert.deepEqual(await files(), ["tests/test_tip.py@1", "tip.py@1"]);
ok("Redo brings the files back");

// a second reply that edits a file: undo puts the old text back as a new version
await page.locator("textarea").first().fill("Now edit the tip function to divide by 100.0"); await page.keyboard.press("Enter");
await page.waitForFunction(() => document.querySelectorAll(".msg.ai").length >= 2 && !document.querySelector(".msg.ai .body.cursor") && document.querySelectorAll(".msg.ai .actions .undo32").length >= 2, null, { timeout: 60000 });
const tip = async () => (await sql("SELECT content, version FROM artifacts WHERE conv_id = '" + cv + "' AND title = 'tip.py'"))[0];
assert.match((await tip()).content, /100\.0/);
const b2 = page.locator(".msg.ai").last().locator(".actions .undo32"); await b2.click(); await b2.click();
await page.waitForFunction(() => !!document.querySelector(".msg.ai:last-of-type .actions .undone32") || document.querySelectorAll(".msg.ai .actions .undone32").length > 0, null, { timeout: 10000 });
const t2 = await tip(); assert.doesNotMatch(t2.content, /100\.0/); assert.equal(t2.version, 3);
ok("undoing an edit puts the earlier text back as a new version (nothing is lost)");

// phone width
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
const spill = await page.evaluate(() => Array.from(document.querySelectorAll(".todos32, .undo32w")).some((b) => b.getBoundingClientRect().right > window.innerWidth + 1));
assert.equal(spill, false); await page.screenshot({ path: O + "v32-phone.png" });
ok("phone width: the task list and the undo button stay on screen");
const calls = await (await fetch(B + "/__test/calls")).json();
assert.ok(calls.some((c) => (c.tools || []).includes("todo_write")), "the model was offered todo_write");
assert.deepEqual(errs, [], errs.join("\n"));
await browser.close();
console.log("BROWSER32 PASSED (" + n + " checks)");

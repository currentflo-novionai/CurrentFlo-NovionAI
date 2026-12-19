// Novion v31 in a real browser: code steps drawn like Claude Code (file view, diff, terminal), against the real worker code.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const B = "http://localhost:" + (process.env.PORT || 8731), O = new URL("../out/", import.meta.url).pathname; (await import("node:fs")).mkdirSync(O, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let n = 0; const ok = (s) => console.log("ok " + (++n) + " " + s);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage(); const errs = [];
page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|posthog|net::ERR|favicon|manifest|service worker|sw\.js/i.test(m.text())) errs.push("console: " + m.text()); });
await fetch(B + "/__test/reset");
await page.goto(B + "/"); await page.waitForSelector(".front .fd-box");
await page.locator(".fd-in").fill("Build a Python expense tracker with tests"); await page.locator(".fd-in").press("Enter");
await page.waitForSelector(".msg.ai .steps", { timeout: 20000 });
// live: while running, the label says what is happening right now
const seen = []; const iv = setInterval(async () => { try { const t = await page.locator(".msg.ai .steps .slbl").first().textContent({ timeout: 200 }); if (t && seen[seen.length - 1] !== t) seen.push(t); } catch (e) {} }, 60);
await page.waitForFunction(() => !document.querySelector(".msg.ai .body.cursor") && document.querySelectorAll(".msg.ai .actions").length > 0, null, { timeout: 60000 });
clearInterval(iv); console.log("  labels seen while working: " + JSON.stringify(seen));
const head = (await page.locator(".msg.ai .steps .slbl").textContent()).trim();
assert.equal(head, "Wrote 2 files, ran the tests, edited tests/test_tracker.py and more");
await page.locator(".msg.ai .steps > summary").click();
const steps = await page.locator(".msg.ai .steps .tl .step").evaluateAll((els) => els.map((e) => ({ ed: (e.querySelector(".ed") || {}).textContent, sub: (e.querySelector(".sub") || {}).textContent || "", failed: e.classList.contains("failed"), code: e.classList.contains("cstep31") })));
console.log("  " + JSON.stringify(steps));
assert.equal(steps.length, 5);
assert.deepEqual(steps.map((s) => s.ed), ["Wrote 2 files", "Ran python -m pytest -q", "Edited tests/test_tracker.py", "Ran python -m pytest -q and 1 more command", "Searched the files for “def total”"]);
assert.match(steps[0].sub, /^16 lines · tracker\.py, tests\/test_tracker\.py$/); assert.equal(steps[1].sub, "1 failed, 1 passed"); assert.equal(steps[2].sub, "+4 −1"); assert.equal(steps[3].sub, "3 passed"); assert.equal(steps[4].sub, "1 match");
assert.ok(steps.every((s) => s.code));
ok("labels read like Claude Code: Wrote 2 files · Ran python -m pytest -q (1 failed, 1 passed) · Edited tests/test_tracker.py (+4 −1) · 3 passed");
const all = page.locator(".msg.ai .steps .tl .step");
// the write step: both files with line numbers
await all.nth(0).locator("summary").click();
const w = await all.nth(0).evaluate((e) => ({ heads: Array.from(e.querySelectorAll(".fh31 .fn31")).map((x) => x.textContent), first: e.querySelector(".cv31 .cl31 .ln31").textContent, line1: e.querySelector(".cv31 .cl31 .lt31").textContent, raw: getComputedStyle(e.querySelector("pre")).display }));
assert.deepEqual(w.heads, ["tracker.py", "tests/test_tracker.py"]); assert.equal(w.first, "1"); assert.equal(w.line1, "import json"); assert.equal(w.raw, "none");
// the failing run: terminal with the command, its output and a red exit mark
await all.nth(1).locator("summary").click();
const t1 = await all.nth(1).evaluate((e) => ({ cmd: e.querySelector(".term31 .tc31").textContent, out: e.querySelector(".term31 .to31").textContent, mark: e.querySelector(".term31 .tx31").textContent, bad: e.querySelector(".term31 .tx31").classList.contains("bad") }));
assert.equal(t1.cmd, "$python -m pytest -q"); assert.match(t1.out, /AssertionError: assert 2 == 3/); assert.equal(t1.mark, "✗ exit 1"); assert.ok(t1.bad);
// the edit: a diff with the removed line in red and the added lines in green
await all.nth(2).locator("summary").click();
const d = await all.nth(2).evaluate((e) => ({ head: e.querySelector(".fh31").textContent, del: Array.from(e.querySelectorAll(".del31 .lt31")).map((x) => x.textContent), add: Array.from(e.querySelectorAll(".add31 .lt31")).map((x) => x.textContent) }));
assert.equal(d.head, "tests/test_tracker.py+4 −1"); assert.deepEqual(d.del, ["    assert total(add([], 2, 'food')) == 3"]); assert.deepEqual(d.add, ["    assert total(add([], 2, 'food')) == 2", " ", "def test_empty():", "    assert total([]) == 0"]);
// the passing run: two commands, both green
await all.nth(3).locator("summary").click();
const t2 = await all.nth(3).evaluate((e) => Array.from(e.querySelectorAll(".term31")).map((x) => x.querySelector(".tc31").textContent + " | " + x.querySelector(".tx31").textContent));
assert.deepEqual(t2, ["$python -m pytest -q | ✓ exit 0 · 0.4s", "$python tracker.py | ✓ exit 0 · 0.1s"]);
await all.nth(4).locator("summary").click();
const sr = await all.nth(4).evaluate((e) => e.querySelector(".cb31 .cl31").textContent);
assert.match(sr, /^\d+tracker\.py: def total\(items\):$/);
await page.locator(".art .iconbtn[title=Close], .art button[aria-label=Close]").first().click().catch(() => {}); await page.waitForTimeout(300); await page.screenshot({ path: O + "v31-desktop.png" }); await page.locator(".msg.ai .steps").screenshot({ path: O + "v31-steps-open.png" });
ok("bodies: file view with line numbers, red/green diff, terminal output with ✗ exit 1 then ✓ exit 0, search matches");
// after a reload the saved message draws the same way
await page.reload(); await page.waitForSelector(".msg.ai .steps");
const head2 = (await page.locator(".msg.ai .steps .slbl").textContent()).trim(); assert.equal(head2, head);
await page.locator(".msg.ai .steps > summary").click(); await page.locator(".msg.ai .steps .tl .step").nth(2).locator("summary").click();
assert.equal(await page.locator(".msg.ai .steps .tl .step").nth(2).locator(".add31").count(), 4);
ok("a saved reply draws the same steps after a reload");
// phone width: nothing spills sideways
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
const overflow = await page.evaluate(() => Array.from(document.querySelectorAll(".cb31")).some((b) => b.getBoundingClientRect().right > window.innerWidth + 1));
assert.equal(overflow, false); await page.screenshot({ path: O + "v31-phone.png" });
ok("phone width: the step views stay inside the screen");
assert.deepEqual(errs, [], errs.join("\n"));
await browser.close();
console.log("BROWSER31 PASSED (" + n + " checks)");

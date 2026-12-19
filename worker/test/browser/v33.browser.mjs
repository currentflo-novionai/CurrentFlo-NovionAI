// Novion v33 in a real browser: Plan mode with Build it, steering while it works, and the new slash commands.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const B = "http://localhost:" + (process.env.PORT || 8733), O = new URL("../out/", import.meta.url).pathname; (await import("node:fs")).mkdirSync(O, { recursive: true });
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

// 1. Plan mode from the effort menu
await page.locator(".front .eff30").click();
await page.locator(".menu .mi", { hasText: "Plan first" }).click();
await page.waitForFunction(() => /· Plan$/.test(document.querySelector(".eff30 .eff30-l").textContent));
await page.locator(".fd-in").fill("Plan a quote app in Python with tests"); await page.locator(".fd-in").press("Enter");
await page.waitForSelector(".msg.ai .plan33", { timeout: 30000 }); await idle();
const card = await page.locator(".msg.ai .plan33").evaluate((c) => ({ sum: c.querySelector(".pl33-sum").textContent, steps: Array.from(c.querySelectorAll(".pl33-s li")).map((l) => l.textContent), q: c.querySelector(".pl33-q") ? c.querySelector(".pl33-q li").textContent : "", btns: Array.from(c.querySelectorAll("button")).map((b) => b.textContent) }));
assert.deepEqual(card, { sum: "A random quote picker with tests.", steps: ["Write quotes.py with pick(seed)", "Write tests/test_quotes.py", "Run python -m pytest -q"], q: "Should quotes repeat?", btns: ["Build it", "Change it"] });
assert.equal(JSON.parse(reqs[0].body).plan, true);
await page.locator(".msg.ai .plan33").screenshot({ path: O + "v33-plan.png" });
ok("Plan first (effort menu) sends a plan request; the plan card shows the summary, steps, question, Build it and Change it");

await page.reload(); await page.waitForSelector(".msg.ai .plan33 .pl33-go");
ok("after a reload the plan card and its buttons are still there");
await page.locator(".pl33-go").click();
await page.waitForFunction(() => document.querySelectorAll(".msg.ai").length >= 2, null, { timeout: 20000 }); await idle();
const appr = JSON.parse(reqs[reqs.length - 1].body);
assert.equal(appr.plan, false); assert.equal(appr.text, "Approved. Build it as planned.");
const st33 = await page.evaluate(() => Array.from(document.querySelectorAll(".msg.ai")).map((w, i) => i + ":" + (w.querySelector(".plan33") ? "card" + (w.querySelector(".pl33-go") ? "+go" : "") + (w.querySelector(".pl33-ok") ? "+ok" : "") : "-")));
console.log("  ", JSON.stringify(st33));
assert.ok(!(await page.locator(".plan33 .pl33-go").count()), "the first card no longer offers Build it");
assert.doesNotMatch(await page.locator(".eff30 .eff30-l").first().textContent(), /Plan/, "Build it turns Plan mode off");
const files = (await sql("SELECT title FROM artifacts ORDER BY created DESC LIMIT 3")).map((r) => r.title);
assert.ok(files.includes("quotes.py"), files.join(","));
const calls = await (await fetch(B + "/__test/calls")).json();
const planCall = calls.find((c) => (c.tools || []).includes("present_plan"));
assert.ok(planCall && !planCall.tools.includes("write_files"), "while planning, write_files is not offered");
ok("Build it approves without Plan mode, turns Plan mode off, and the files get written");

// 2. steering while it works
await page.getByRole("button", { name: "New chat" }).first().click();
await page.waitForFunction(() => !document.querySelector(".msg.ai"));
const nta = page.locator(".composer textarea").first();
await nta.fill("Count slowly from 1 with the calculator"); await nta.press("Enter");
await page.waitForSelector(".msg.ai .steps", { timeout: 30000 });
const ta = page.locator(".composer textarea").first();
await ta.fill("Switch to counting by tens");
const icon = await page.locator(".composer .send").first().evaluate((b) => ({ stop: b.classList.contains("stop"), title: b.title }));
assert.deepEqual(icon, { stop: false, title: "Send this to Novion while it works" });
assert.equal(await ta.getAttribute("placeholder"), "Add to what Novion is doing…");
await ta.press("Enter");
await page.waitForSelector(".msg.ai .st33", { timeout: 5000 });
await page.waitForFunction(() => /Novion read this/.test((document.querySelector(".msg.ai .st33 .st33-s") || {}).textContent || ""), null, { timeout: 30000 });
await idle();
assert.match(await page.locator(".msg.ai .body").last().textContent(), /saw your note and switched to tens/);
assert.ok(reqs.some((r) => /\/api\/steer$/.test(r.url) && JSON.parse(r.body).text === "Switch to counting by tens"));
await page.locator(".msg.ai").last().screenshot({ path: O + "v33-steer.png" });
await page.reload(); await page.waitForSelector(".msg.ai .st33.read33");
ok("typing while it works turns Stop into Send; the note shows, Novion reads it at its next step and changes course; it survives a reload");

// 3. slash commands
await ta.fill("/te");
await page.waitForSelector(".slashpop .sp-i");
const pop = await page.locator(".slashpop .sp-i").allTextContents();
assert.ok(pop.some((t) => /\/test/.test(t) && /Run the tests/.test(t)), pop.join(" | "));
await ta.fill("/effort high"); await ta.press("Enter");
await page.waitForFunction(() => /High/.test(document.querySelector(".composer .eff30 .eff30-l").textContent));
await ta.fill("/"); await page.waitForSelector(".slashpop .sp-i");
const all = await page.locator(".slashpop .sp-i b").allTextContents();
for (const c of ["/plan", "/test", "/review", "/init", "/explain", "/undo", "/effort", "/new"]) assert.ok(all.includes(c), c + " in " + all.join(","));
await ta.fill(""); await page.keyboard.press("Escape");
ok("the slash menu lists /plan /test /review /init /explain /undo /effort /new, and /effort high sets the effort");

// phone width
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
const spill = await page.evaluate(() => Array.from(document.querySelectorAll(".st33, .plan33")).some((b) => b.getBoundingClientRect().right > window.innerWidth + 1));
assert.equal(spill, false); await page.screenshot({ path: O + "v33-phone.png" });
ok("phone width: notes and plan cards stay on screen");
assert.deepEqual(errs, [], errs.join("\n"));
await browser.close();
console.log("BROWSER33 PASSED (" + n + " checks)");

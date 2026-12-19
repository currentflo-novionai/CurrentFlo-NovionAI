// Runs the Worker test suites. Unit suites run the real engine against an in-memory database and a scripted model.
// With --browser, also drives the real client in Chrome against a local copy of the Worker.
//   node scripts/run-tests.mjs            unit suites
//   node scripts/run-tests.mjs --browser  unit suites, then browser suites (needs Chrome; set CHROME to its path)
import { readdirSync } from "node:fs";
import { spawn } from "node:child_process";
const root = new URL("../", import.meta.url).pathname, loader = root + "test/cf-loader.mjs";
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const want = (f) => !only.length || only.some((o) => f.includes(o));
const env = Object.assign({}, process.env, { V321: "1", V322: "1" });
const node = (file, extra) => new Promise((done) => {
  const p = spawn(process.execPath, ["--import", loader, file], { cwd: root, env: Object.assign({}, env, extra || {}), stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
  const t = setTimeout(() => p.kill("SIGKILL"), 600000);
  p.on("close", (code) => { clearTimeout(t); done({ code, out }); });
});
let failed = 0;
const report = (name, r) => {
  const last = r.out.trim().split("\n").filter((l) => /PASSED|passed|FAILED|Error|assert/i.test(l)).slice(-1)[0] || r.out.trim().split("\n").slice(-1)[0] || "";
  console.log((r.code === 0 ? "ok   " : "FAIL ") + name + "  " + last.slice(0, 140));
  if (r.code !== 0) { failed++; console.log(r.out.split("\n").slice(-25).join("\n")); }
};
for (const f of readdirSync(root + "test").filter((f) => f.endsWith(".test.mjs") && want(f)).sort()) report(f, await node("test/" + f));
if (process.argv.includes("--browser")) {
  let port = 8740;
  for (const f of readdirSync(root + "test/browser").filter((f) => f.endsWith(".browser.mjs") && want(f)).sort()) {
    const v = f.split(".")[0], PORT = String(port++);
    const srv = spawn(process.execPath, ["--import", loader, "test/browser/serve-" + v + ".mjs"], { cwd: root, env: Object.assign({}, env, { PORT }), stdio: ["ignore", "pipe", "pipe"] });
    await new Promise((up) => { let o = ""; const t = setTimeout(up, 20000); srv.stdout.on("data", (d) => { o += d; if (o.includes("up ")) { clearTimeout(t); up(); } }); });
    report(f, await node("test/browser/" + f, { PORT }));
    srv.kill("SIGKILL");
  }
}
console.log(failed ? failed + " suite(s) failed" : "all suites passed");
process.exit(failed ? 1 : 0);

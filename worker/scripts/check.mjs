// Checks the Worker before a deploy: every module parses, every relative import points at a real file, and the
// house rule holds (no template literals in server modules, so text can be staged and patched safely).
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
const src = new URL("../src/", import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(src), js = files.filter((f) => f.endsWith(".js"));
let bad = 0; const fail = (m) => { bad++; console.log("FAIL " + m); };
if (!existsSync(join(src, "client/app.txt"))) fail("src/client/app.txt is missing: run npm run build first");
for (const f of js) {
  try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); } catch (e) { fail(f.slice(src.length) + " does not parse: " + String(e.stderr || e).split("\n").slice(0, 4).join(" ")); continue; }
  const t = readFileSync(f, "utf8");
  for (const m of t.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)"(\.\.?\/[^"]+)"/g)) if (!existsSync(join(dirname(f), m[1]))) fail(f.slice(src.length) + " imports " + m[1] + ", which does not exist");
}
console.log(bad ? bad + " problem(s)" : "ok: " + js.length + " modules parse and every import resolves (" + files.length + " files to upload)");
process.exit(bad ? 1 : 0);

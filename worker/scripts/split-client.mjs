// Splits the single-file browser app (src/client/app.txt) into the ordered parts under client/.
// Used after pulling the live Worker: a change made to the live file lands in the right part.
// Sections are told apart by their header line ("// ---------- name"), so existing part files keep their names
// and a brand-new section gets a new file placed after the one before it.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url);
const dir = new URL("client/", root);
const src = readFileSync(new URL("src/client/app.txt", root), "utf8");
const TAIL = "boot();\n})();\n";
if (!src.endsWith(TAIL)) throw new Error("app.txt does not end with the boot call");
const isMark = (l) => /^\/\/ -{20,} /.test(l);
const lines = src.slice(0, -TAIL.length).split("\n");
const chunks = [];
let cur = { head: "", body: [] };
for (const l of lines) { if (isMark(l)) { chunks.push(cur); cur = { head: l, body: [l] }; } else cur.body.push(l); }
chunks.push(cur);
mkdirSync(dir, { recursive: true });
const have = readdirSync(dir).filter((f) => /^\d{3}-.*\.js$/.test(f) && f !== "990-boot.js").sort();
const byHead = new Map();
for (const f of have) { const first = readFileSync(new URL(f, dir), "utf8").split("\n")[0]; byHead.set(isMark(first) ? first : "", f); }
const slug = (l) => (l.replace(/^\/\/ -+ /, "").replace(/\(\d{4}-\d\d-\d\d\)/g, "").replace(/^Novion\s+(?=UI|v\d|\d)/, "").split(":")[0].toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "part");
let lastNum = -10, added = 0;
const used = new Set();
chunks.forEach((c, i) => {
  let name = byHead.get(c.head);
  if (!name || used.has(name)) {
    let n = lastNum + 5; while (have.concat(Array.from(used)).some((f) => f.startsWith(String(n).padStart(3, "0") + "-"))) n++;
    name = String(n).padStart(3, "0") + "-" + (c.head ? slug(c.head) : "prelude") + ".js"; added++;
  }
  used.add(name); lastNum = Number(name.slice(0, 3));
  writeFileSync(new URL(name, dir), c.body.join("\n") + (i < chunks.length - 1 ? "\n" : ""));
});
writeFileSync(new URL("990-boot.js", dir), TAIL);
const gone = have.filter((f) => !used.has(f));
console.log(chunks.length + 1, "parts written" + (added ? ", " + added + " new" : "") + (gone.length ? "; no longer in the live file (delete if not needed): " + gone.join(", ") : ""));

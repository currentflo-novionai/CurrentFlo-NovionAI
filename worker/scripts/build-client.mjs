// Builds the browser app: joins client/*.js in name order into src/client/app.txt (the file the Worker serves).
// Run: node scripts/build-client.mjs   (npm run build does this)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const root = new URL("../", import.meta.url);
const dir = new URL("client/", root);
const parts = readdirSync(dir).filter((f) => /^\d{3}-.*\.js$/.test(f)).sort();
if (!parts.length) throw new Error("no client parts found in worker/client");
const out = parts.map((f) => readFileSync(new URL(f, dir), "utf8")).join("");
if (/`|\$\{/.test(out.replace(/\/\/[^\n]*/g, ""))) console.warn("warning: the client has a template literal; the house rule is plain strings only");
writeFileSync(new URL("src/client/app.txt", root), out);
const h = createHash("sha256").update(out.replace(/\n+$/, "")).digest("hex").slice(0, 16);
console.log("client/app.txt", out.length, "bytes from", parts.length, "parts, fingerprint", h);

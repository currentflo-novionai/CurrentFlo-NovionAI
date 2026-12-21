// Builds a small "patch set" that turns the live Worker into what this repo builds, for deploys that can only send
// a little text at a time (for example through a Cloudflare connector instead of wrangler).
//
//   node tools/patchset.mjs --from-file <saved live worker code> [--out patchset.json]
//
// The patch set is JSON: { base: {file: fingerprint}, want: {file: fingerprint}, ops: [...] } where each op is
//   { file, add: text }                 a file that is new
//   { file, remove: true }              a file to drop
//   { file, a: anchor, r: replacement } replace the one place the anchor text occurs
// The deploy side checks every base fingerprint before applying and every wanted fingerprint after, so a patch set
// can never be applied to a Worker that changed in the meantime, and never uploads something other than the build.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { parseMultipart } from "./live.mjs";

const root = new URL("../", import.meta.url).pathname, SRC = join(root, "worker/src");
const fp = (t) => createHash("sha256").update(String(t).replace(/\n+$/, "")).digest("hex").slice(0, 16);
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ""; };
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

// Replace-ops for old -> new: each changed region is widened line by line until its old text occurs exactly once.
export function diffOps(file, oldT, newT) {
  const a = oldT.split("\n"), b = newT.split("\n");
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  // Split the middle into separate regions where long runs of equal lines sit between changes (LCS on the middle).
  const A = a.slice(s, ea), B = b.slice(s, eb), regions = [];
  if (A.length * B.length > 4e6) regions.push([s, ea, s, eb]);
  else {
    const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0, cur = null;
    const flush = () => { if (cur) { regions.push(cur); cur = null; } };
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { flush(); i++; j++; continue; }
      if (!cur) cur = [s + i, s + i, s + j, s + j];
      if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { j++; cur[3] = s + j; } else { i++; cur[1] = s + i; }
    }
    flush();
  }
  const ops = [];
  for (const [i1, i2, j1, j2] of regions) {
    let lo = i1, hi = i2, nlo = j1, nhi = j2;
    for (;;) {
      const anchor = a.slice(lo, hi).join("\n");
      const count = anchor ? oldT.split(anchor).length - 1 : 0;
      if (anchor.length >= 12 && count === 1) break;
      if (lo > 0) { lo--; nlo--; } if (hi < a.length) { hi++; nhi++; }
      if (lo === 0 && hi === a.length) break;
    }
    let A1 = a.slice(lo, hi).join("\n"), R1 = b.slice(nlo, nhi).join("\n");
    if (nhi === nlo && hi > lo) { if (hi < a.length) A1 += "\n"; else A1 = "\n" + A1; } // whole lines removed: take their line break too
    else if (hi === lo && nhi > nlo) { R1 += "\n"; } // pure insertion (cannot happen after widening, kept for safety)
    ops.push({ file, a: A1, r: R1 });
  }
  // Regions widened into each other: merge by re-diffing as one block.
  for (let k = 1; k < ops.length; k++) if (oldT.indexOf(ops[k].a) < oldT.indexOf(ops[k - 1].a) + ops[k - 1].a.length) return [{ file, a: oldT.replace(/\n+$/, ""), r: newT.replace(/\n+$/, "") }];
  return ops;
}

if (import.meta.url === "file://" + process.argv[1]) {
  const live = parseMultipart(readFileSync(arg("--from-file")));
  const repo = {}; for (const p of walk(SRC)) repo[p.slice(SRC.length + 1)] = readFileSync(p, "utf8").replace(/\n+$/, "");
  const base = {}, want = {}, ops = [];
  for (const f of Object.keys(live)) base[f] = fp(live[f]);
  for (const f of Object.keys(repo)) want[f] = fp(repo[f]);
  for (const f of Object.keys(repo).sort()) {
    if (!(f in live)) { ops.push({ file: f, add: repo[f] }); continue; }
    const o = live[f].replace(/\n+$/, "");
    if (o !== repo[f]) ops.push(...diffOps(f, o, repo[f]));
  }
  for (const f of Object.keys(live)) if (!(f in repo)) ops.push({ file: f, remove: true });
  const out = JSON.stringify({ worker: "novion-app", base, want, ops });
  writeFileSync(arg("--out") || "patchset.json", out);
  console.log(ops.length + " ops over " + new Set(ops.map((o) => o.file)).size + " files, " + out.length + " bytes");
  for (const o of ops) console.log("  " + o.file + "  " + (o.add != null ? "new" : o.remove ? "remove" : "replace " + o.a.length + " -> " + o.r.length));
}

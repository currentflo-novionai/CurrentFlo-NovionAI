import { registerHooks } from "node:module";
import fs from "node:fs"; import { fileURLToPath } from "node:url";
const STUB = "export class WorkflowEntrypoint { constructor(c, e) { this.ctx = c; this.env = e; } } export class DurableObject { constructor(c, e) { this.ctx = c; this.env = e; } } export class WorkerEntrypoint { constructor(c, e) { this.ctx = c; this.env = e; } } export const env = {};";
registerHooks({
  resolve(spec, context, next) { if (spec.startsWith("cloudflare:")) return { url: "data:text/javascript," + encodeURIComponent(STUB), shortCircuit: true }; return next(spec, context); },
  load(url, context, next) { if (/\.(txt|html|css)$/.test(url)) return { format: "module", shortCircuit: true, source: "export default " + JSON.stringify(fs.readFileSync(fileURLToPath(url), "utf8")) + ";" }; return next(url, context); }
});

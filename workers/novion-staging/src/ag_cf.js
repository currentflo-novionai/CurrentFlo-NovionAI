// Split out of agent.js. Behaviour unchanged.

export const CF_GUIDE = "\n\nCLOUDFLARE CONNECTOR (c_cloudflare__execute): the code argument must be ONE JavaScript async arrow function, like async () => { ... return result; }. Inside it call the API only with await cloudflare.request({ method: 'GET', path: '/accounts/' + accountId + '/workers/scripts' }): the object form; the path starts at /accounts, /zones or /user (no https://api.cloudflare.com/client/v4); JSON bodies are plain objects (body: { ... }), not JSON strings; accountId is already defined. Never use fetch(), API tokens or Authorization headers: the connector is already signed in as the user. The result is the API's JSON envelope ({ success, result, errors }); a failed request throws, so wrap risky calls in try/catch and return the error message. Return small results (pick the fields you need). To DEPLOY A WORKER: const form = new FormData(); form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2025-01-01', bindings: [] })], { type: 'application/json' })); form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js'); then await cloudflare.request({ method: 'PUT', path: '/accounts/' + accountId + '/workers/scripts/NAME', body: form }) (put the worker source in a normal string; for Workers AI add a binding { type: 'ai', name: 'AI' }). Then turn on its URL: POST /accounts/{id}/workers/scripts/NAME/subdomain with body { enabled: true }, and read the account subdomain with GET /accounts/{id}/workers/subdomain; the live URL is https://NAME.SUBDOMAIN.workers.dev. For a custom domain: find the zone with GET /zones?name=example.com, then PUT /accounts/{id}/workers/domains with { hostname, service: NAME, zone_id, environment: 'production' }; the domain must be a zone on this account, otherwise say so and give the workers.dev URL. Look up any endpoint you don't know with c_cloudflare__search (code: async () => { ... search spec.paths ... }). After deploying, verify with GET /accounts/{id}/workers/scripts/NAME/settings before telling the user it's live.";

function cfFixFn(code) {
  let s = String(code || "").trim().replace(/^\x60\x60\x60[a-zA-Z]*\s*\n?/, "").replace(/\n?\x60\x60\x60\s*$/, "").trim();
  s = s.replace(/^async\s*\(\s*\{[^}]*\}\s*\)\s*=>/, "async () =>").replace(/^async\s*\(\s*[A-Za-z_$][\w$]*\s*\)\s*=>/, "async () =>");
  const isFn = /^(async\s*)?(\(\s*\)|[A-Za-z_$][\w$]*)\s*=>/.test(s) || /^(async\s+)?function\b/.test(s);
  if (isFn) return s;
  const lines = s.split("\n");
  let i = lines.length - 1; while (i >= 0 && !lines[i].trim()) i--;
  if (i >= 0 && !/\breturn\b/.test(s)) { const L = lines[i].trim(); if (!/^(const|let|var|if|for|while|try|catch|function|class|\}|\/\/)/.test(L)) lines[i] = lines[i].replace(/^(\s*)/, "$1return "); }
  return "async () => {\n" + lines.join("\n") + "\n}";
}

export function cfWrapCode(code, tool) {
  const fn = cfFixFn(code);
  if (tool !== "execute") return fn;
  return "async () => {\n" +
    "  const __cf = cloudflare;\n" +
    "  const __norm = (p) => { p = String(p || ''); p = p.replace(/^https?:\\/\\/api\\.cloudflare\\.com\\/client\\/v4/i, ''); if (p && p[0] !== '/') p = '/' + p; return p; };\n" +
    "  const __req = (a, b) => { let o; if (typeof a === 'string') { o = Object.assign({}, b || {}); o.path = __norm(a); } else { o = Object.assign({}, a || {}); if (o.url && !o.path) { o.path = o.url; delete o.url; } o.path = __norm(o.path); } o.method = String(o.method || 'GET').toUpperCase(); if (typeof o.body === 'string' && !o.contentType) { try { o.body = JSON.parse(o.body); } catch (e) {} } delete o.headers; delete o.truncate; return __cf.request(o); };\n" +
    "  return await (async () => {\n" +
    "    const cloudflare = { request: __req };\n" +
    "    const fetch = async (u, o) => { u = String((u && u.url) || u); if (!/api\\.cloudflare\\.com\\/client\\/v4/i.test(u)) throw new Error('fetch() cannot reach the internet here. Use cloudflare.request({ method, path, body }) for the Cloudflare API.'); o = o || {}; try { const res = await __req(u, { method: o.method || 'GET', body: o.body }); return { ok: true, status: 200, json: async () => res, text: async () => (typeof res === 'string' ? res : JSON.stringify(res)) }; } catch (e) { const m = String((e && e.message) || e); const st = Number((m.match(/HTTP (\\d{3})/) || [])[1]) || 400; const j = { success: false, errors: [{ message: m }] }; return { ok: false, status: st, json: async () => j, text: async () => JSON.stringify(j) }; } };\n" +
    "    const __fn = (" + fn + ");\n" +
    "    return await __fn({});\n" +
    "  })();\n" +
    "}";
}

export function isCfConn(conn) { return /cloudflare/i.test(String((conn && (conn.preset + " " + conn.url + " " + conn.name)) || "")); }

// Every message runs through the Claude-style engine (engine.js). Set the setting engine to "legacy"
// (or send engine: "legacy" with the request) to use the old plan/verify engine below instead.
// Which brain runs a message:
//  - Claude's engine (engine.js) when the model is Claude and Claude is answering today.
//  - The Novion engine (runTurnLegacy below) otherwise: it rotates through every free model when one
//    hits its cap, trims requests for small-limit providers, and has the fast Wix site path.
// A Claude turn that can't start (no credit, outage) hands the same message to the Novion engine at once.
// The setting engine ("claude" / "legacy") forces one.
